import { translate } from './translations'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ChecklistItem, GoalSettings, Mode, SessionSnapshotV2, Settings, StatsV2 } from '../types'
import {
  isChecklist,
  loadGoals,
  loadLastSyncedUid,
  loadLastSyncedProjectId,
  loadLang,
  systemLang,
  loadSession,
  loadSettings,
  loadStats,
  loadWebhookSettings,
  saveGoals,
  saveSession,
  saveSettings,
} from './storage'
import {
  PENDING_PAUSE_PREFIX, clearObsoletePause, recordPendingPause, sessionId, settlePendingPause,
} from './timerPause'
import { detectPlatform } from './platform'
import { isRemoteWrite } from './sync/outbox'
import { FocusStore } from './store'
import { audio } from './audio'
import { getNotificationPermission, requestNotificationPermission } from './notifications'
import { createTimerTicker } from './timerWorker'
import { reconcileExpiredSession } from './wakeReconciliation'
import { createWebhookPayload, dispatchWebhook } from './webhook'

export interface TimerEvent {
  kind: 'focus' | 'break'
  at: number
}

export interface TimerEngine {
  settings: Settings
  updateSettings: (next: Settings) => void | Promise<void>
  mode: Mode
  round: number
  running: boolean
  remainingMs: number
  totalMs: number
  task: string
  taskDone: boolean
  stats: StatsV2
  lastEvent: TimerEvent | null
  start: () => void
  pause: () => void
  toggle: () => void
  reset: () => void
  skip: () => void
  switchMode: (mode: Mode) => void
  setTask: (task: string) => void
  checklist: ChecklistItem[]
  setChecklist: (items: ChecklistItem[]) => void
  addChecklistItem: (text: string) => void
  toggleChecklistItem: (id: string) => void
  removeChecklistItem: (id: string) => void
  goals: GoalSettings
  updateGoals: (next: GoalSettings) => void
  goalCelebration: boolean
  refreshStats: () => void
  setStats: (next: StatsV2) => void
  wakeNotice: string | null
  dismissWakeNotice: () => void
}

const TICK_MS = 250
const AUTO_START_ID = /^auto_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

import { calculateNextPhase, durationOfMode } from './timerCore'
const durationOf = durationOfMode

export function useTimerEngine(): TimerEngine {
  const [snapshot] = useState(loadSession)
  const [settings, setSettings] = useState<Settings>(() => snapshot?.phaseSettings ?? loadSettings())
  const [stats, setStats] = useState(loadStats)
  const [wakeNotice, setWakeNotice] = useState<string | null>(null)
  const [mode, setMode] = useState<Mode>(() => snapshot?.mode ?? 'focus')
  const [round, setRound] = useState<number>(() => snapshot?.round ?? 0)
  const [task, setTaskState] = useState<string>(() => snapshot?.task ?? '')
  const [taskDone, setTaskDone] = useState<boolean>(() => snapshot?.taskDone ?? false)
  const [checklist, setChecklistState] = useState<ChecklistItem[]>(() => snapshot?.checklist ?? [])
  const [goals, setGoals] = useState<GoalSettings>(loadGoals)
  const [goalCelebration, setGoalCelebration] = useState<boolean>(false)
  const [lastEvent, setLastEvent] = useState<TimerEvent | null>(null)

  // `remainingMs` is the single source of truth while paused; while running it is
  // derived from endTs so a throttled background tab never drifts.
  const [remainingMs, setRemainingMs] = useState<number>(() => {
    if (!snapshot) return durationOf(loadSettings(), 'focus')
    if (snapshot.running && snapshot.endTs !== null) {
      return Math.max(0, snapshot.endTs - Date.now())
    }
    return snapshot.remainingMs
  })
  const [running, setRunning] = useState<boolean>(() => snapshot?.running === true && snapshot.endTs !== null)

  const endTsRef = useRef<number | null>(running && snapshot?.endTs ? snapshot.endTs : null)
  const remainingRef = useRef<number>(remainingMs)
  const runningRef = useRef<boolean>(running)
  const modeRef = useRef<Mode>(mode)
  const roundRef = useRef<number>(round)
  const settingsRef = useRef<Settings>(settings)
  const loadNextPhaseSettings = useCallback(() => {
    const next = loadSettings()
    settingsRef.current = next
    setSettings(next)
  }, [])
  const taskRef = useRef<string>(task)
  const taskDoneRef = useRef<boolean>(taskDone)
  const checklistRef = useRef<ChecklistItem[]>(checklist)
  const goalsRef = useRef<GoalSettings>(goals)
  const [autoStartId, setAutoStartId] = useState<string | null>(null)
  const celebrationTimer = useRef<number | null>(null)
  const sessionIdRef = useRef<string | null>(sessionId(snapshot))

  const lastSnapshot = useRef(snapshot)
  const mounted = useRef(true)
  const [web] = useState(() => detectPlatform() !== 'tauri')
  const syncSnapshot = useCallback((settled?: SessionSnapshotV2 | null, saved = loadSession()) => {
    if (!settled && JSON.stringify(lastSnapshot.current) === JSON.stringify(saved)) return
    const next = settled ?? saved
    const previous = lastSnapshot.current
    lastSnapshot.current = saved
    const savedSettings = loadSettings()
    const phaseSettings = next?.phaseSettings ?? savedSettings
    const nextMode = next?.mode ?? 'focus'
    const deadline = next?.running ? next.endTs : null
    const remaining = deadline !== null ? Math.max(0, deadline - Date.now())
      : next?.remainingMs ?? durationOf(phaseSettings, nextMode)
    if (next?.id !== previous?.id || next?.running !== previous?.running) {
      // Only a tab that saw the live transition may take over its delayed start.
      const warmTransition = previous?.running && previous.mode !== nextMode
      setAutoStartId(warmTransition && !next?.running && next?.id && AUTO_START_ID.test(next.id) ? next.id : null)
    }
    settingsRef.current = phaseSettings
    sessionIdRef.current = sessionId(next)
    endTsRef.current = deadline
    runningRef.current = deadline !== null
    remainingRef.current = remaining
    modeRef.current = nextMode
    roundRef.current = next?.round ?? 0
    taskRef.current = next?.task ?? ''
    checklistRef.current = next?.checklist ?? []
    taskDoneRef.current = next?.taskDone ?? false
    setSettings(phaseSettings)
    setRunning(runningRef.current)
    setRemainingMs(remaining)
    setMode(nextMode)
    setRound(roundRef.current)
    setTaskState(taskRef.current)
    setChecklistState(checklistRef.current)
    setTaskDone(taskDoneRef.current)
  }, [])

  const triggerWebhook = useCallback(
    (event: 'start' | 'pause' | 'complete', overrideSessionId?: string, overrideMode?: Mode) => {
      try {
        const webhookSettings = loadWebhookSettings()
        if (!webhookSettings.enabled || !webhookSettings.url) return

        const activeMode = overrideMode ?? modeRef.current
        const activeSettings = settingsRef.current
        const durationMinutes =
          activeMode === 'focus'
            ? activeSettings.focus
            : activeMode === 'short'
              ? activeSettings.short
              : activeSettings.long

        const sid =
          overrideSessionId ??
          sessionIdRef.current ??
          `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`

        const payload = createWebhookPayload(event, {
          id: sid,
          mode: activeMode,
          durationMinutes,
          task: taskRef.current.trim() !== '' ? taskRef.current.trim() : null,
          checklist: checklistRef.current.length > 0 ? [...checklistRef.current] : undefined,
        })

        void dispatchWebhook(webhookSettings, payload)
      } catch {
        // Non-blocking silent error handling
      }
    },
    [],
  )

  // Keep the lock only for the synchronous read/change/write. Closing a tab
  // releases its requests; another open tab can perform the next transition.
  const transact = useCallback((change: () => void): void | Promise<void> => {
    const run = () => {
      if (!mounted.current) return
      if (web) {
        const saved = loadSession()
        const paused = settlePendingPause(saved)
        if (paused) {
          syncSnapshot(paused.snapshot, paused.persisted ? paused.snapshot : saved)
          if (paused.persisted) triggerWebhook('pause', paused.snapshot.id, paused.snapshot.mode)
        } else {
          syncSnapshot(undefined, saved)
        }
      }
      change()
    }
    if (!web) return run()
    let acquired = false
    const handleDenied = (error: unknown) => {
      // Privacy settings can deny the lock manager even on a secure origin.
      if (acquired || !(error instanceof DOMException) || error.name !== 'SecurityError') throw error
      run()
    }
    try {
      if (navigator.locks) {
        return navigator.locks.request('focus-flow:timer', () => {
          acquired = true
          run()
        }).catch(handleDenied)
      }
    } catch (error) {
      handleDenied(error)
      return
    }
    run()
  }, [web, syncSnapshot, triggerWebhook])

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  const totalMs = useMemo(() => durationOfMode(settings, mode), [settings, mode])

  const persist = useCallback(() => {
    saveSession({
      id: sessionIdRef.current ?? undefined,
      phaseSettings: settingsRef.current,
      mode: modeRef.current,
      round: roundRef.current,
      running: runningRef.current,
      endTs: endTsRef.current,
      remainingMs: remainingRef.current,
      task: taskRef.current,
      taskDone: taskDoneRef.current,
      checklist: checklistRef.current,
    })
    lastSnapshot.current = loadSession()
  }, [])

  useEffect(() => {
    const changed = (event: Event) => {
      if (!isRemoteWrite()) return
      const key = (event as CustomEvent).detail
      if (key === 'ff2_session') {
        const local = loadSession()
        if (local) {
          taskRef.current = local.task; setTaskState(local.task)
          taskDoneRef.current = local.taskDone; setTaskDone(local.taskDone)
          checklistRef.current = local.checklist ?? []; setChecklistState(checklistRef.current)
        }
      }
      if (key === 'ff2_stats') setStats(loadStats())
      if (key === 'ff2_settings') transact(() => {
        const next = loadSettings()
        if (!runningRef.current && remainingRef.current === durationOf(settingsRef.current, modeRef.current)) {
          settingsRef.current = next
          setSettings(next)
          remainingRef.current = durationOf(next, modeRef.current)
          setRemainingMs(remainingRef.current)
        }
        persist()
      })
      if (key === 'ff2_goals') {const next = loadGoals(); goalsRef.current = next; setGoals(next)}
      // Keep this device's running/paused timer, deadline and active task unchanged.
    }
    window.addEventListener('focus-flow:storage', changed)
    return () => window.removeEventListener('focus-flow:storage', changed)
  }, [transact, persist])

  const startPhase = useCallback(() => {
    if (runningRef.current) return
    const endTs = Date.now() + Math.max(1000, remainingRef.current)
    endTsRef.current = endTs
    remainingRef.current = endTs - Date.now()
    setTaskDone(false)
    taskDoneRef.current = false
    setRunning(true)
    runningRef.current = true
    setRemainingMs(endTs - Date.now())
    if (sessionIdRef.current && AUTO_START_ID.test(sessionIdRef.current)) {
      sessionIdRef.current = sessionIdRef.current.slice('auto_'.length)
    } else if (!sessionIdRef.current) {
      sessionIdRef.current = crypto.randomUUID()
    }
    setAutoStartId(null)
    persist()
    triggerWebhook('start', sessionIdRef.current)
  }, [persist, triggerWebhook])

  const start = useCallback(() => {
    if (getNotificationPermission() === 'default') void requestNotificationPermission()
    transact(startPhase)
  }, [transact, startPhase])

  const pause = useCallback(() => {
    const id = sessionIdRef.current
    const deadline = endTsRef.current
    if (!runningRef.current || deadline === null) return
    const at = Date.now()
    // Navigation can discard a queued Web Lock request before its callback runs.
    const key = web && id ? recordPendingPause(id, deadline, at) : null
    if (key) {
      void transact(() => clearObsoletePause(key))
      return
    }
    void transact(() => {
      if (!runningRef.current || sessionIdRef.current !== id || endTsRef.current !== deadline) return
      const remaining = Math.max(0, deadline - at)
      endTsRef.current = null
      setRunning(false)
      runningRef.current = false
      setRemainingMs(remaining)
      remainingRef.current = remaining
      persist()
      triggerWebhook('pause', id ?? undefined)
    })
  }, [web, transact, persist, triggerWebhook])

  /** Fires when the countdown reaches zero: chime, stats, phase advance. */
  const complete = useCallback(() => {
    const currentMode = modeRef.current
    const currentSettings = settingsRef.current
    const currentSessionId =
      sessionIdRef.current ?? `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`

    if (currentMode === 'focus') {
      const todayKey = new Date().toDateString()
      const currentStats = loadStats()
      const prevTodayMinutes = currentStats.history[todayKey] ?? 0
      const completedAt = endTsRef.current ?? Date.now()
      const result = FocusStore.recordSession({
        id: currentSessionId,
        date: new Date(completedAt).toISOString(),
        minutes: currentSettings.focus,
        task: taskRef.current.trim() !== '' ? taskRef.current.trim() : null,
        checklist: checklistRef.current.length > 0 ? [...checklistRef.current] : undefined,
      }, currentStats)
      const nextStats = result.stats
      setStats(nextStats)

      if (taskRef.current.trim() !== '') {
        setTaskDone(true)
        taskDoneRef.current = true
      }

      // Check daily target goal celebration
      const currentGoals = goalsRef.current
      const newTodayMinutes = nextStats.history[todayKey] ?? 0
      if (
        currentGoals.enabled &&
        currentGoals.dailyTargetMinutes > 0 &&
        prevTodayMinutes < currentGoals.dailyTargetMinutes &&
        newTodayMinutes >= currentGoals.dailyTargetMinutes
      ) {
        setGoalCelebration(true)
        audio.playChime()
        if (celebrationTimer.current !== null) {
          window.clearTimeout(celebrationTimer.current)
        }
        celebrationTimer.current = window.setTimeout(() => {
          setGoalCelebration(false)
          celebrationTimer.current = null
        }, 3000)
      }

      // Reset micro-steps checklist for the next session
      setChecklistState([])
      checklistRef.current = []
    }

    // Trigger complete webhook before resetting sessionId
    triggerWebhook('complete', currentSessionId, currentMode)
    sessionIdRef.current = null

    const finishedKind: 'focus' | 'break' = currentMode === 'focus' ? 'focus' : 'break'
    setLastEvent({ kind: finishedKind, at: Date.now() })

    loadNextPhaseSettings()
    const { nextMode, nextRound } = calculateNextPhase(currentMode, roundRef.current, settingsRef.current.rounds)
    roundRef.current = nextRound
    setRound(nextRound)
    modeRef.current = nextMode
    setMode(nextMode)

    const nextRemaining = durationOfMode(settingsRef.current, nextMode)
    setRunning(false)
    runningRef.current = false
    setRemainingMs(nextRemaining)
    remainingRef.current = nextRemaining
    endTsRef.current = null
    // Reserve the upcoming session ID so another live tab can start it if the
    // finishing tab closes. Reset and manual start invalidate the reservation.
    const reservedId = settingsRef.current.autoStart ? `auto_${crypto.randomUUID()}` : null
    sessionIdRef.current = reservedId
    setAutoStartId(reservedId)
    persist()
  }, [persist, triggerWebhook, loadNextPhaseSettings])

  useEffect(() => {
    if (!autoStartId) return
    const timeout = window.setTimeout(() => {
      transact(() => {
        if (!runningRef.current && sessionIdRef.current === autoStartId) startPhase()
      })
    }, 1200)
    return () => window.clearTimeout(timeout)
  }, [autoStartId, transact, startPhase])

  const finishDue = useCallback((wake: boolean) => {
    const id = sessionIdRef.current
    const deadline = endTsRef.current
    transact(() => {
      if (!runningRef.current || deadline === null || deadline !== endTsRef.current || id !== sessionIdRef.current || deadline > Date.now()) return
      if (wake && modeRef.current === 'focus') setWakeNotice(translate(loadLang() ?? systemLang(), 'wakeReconciled'))
      complete()
    })
  }, [transact, complete])

  useEffect(() => {
    if (!running) return
    const ticker = createTimerTicker(() => {
      if (endTsRef.current === null) return
      const remaining = endTsRef.current - Date.now()
      if (remaining <= 0) {
        finishDue(false)
      } else {
        remainingRef.current = remaining
        setRemainingMs(remaining)
      }
    })
    ticker.start(TICK_MS)
    return () => ticker.stop()
  }, [running, finishDue])

  useEffect(() => {
    // Cold start settles an expired phase silently, leaving the next phase idle.
    transact(() => {
      const current = loadSession()
      if (!runningRef.current || !current?.running || current.endTs === null || current.endTs > Date.now()) return
      const result = reconcileExpiredSession(current, loadSettings(), loadStats(), Date.now(), loadLang() ?? systemLang())
      // Preserve the recovered in-memory phase even if web storage is full.
      syncSnapshot(result.newSnapshot)
      setStats(result.newStats)
      setWakeNotice(result.notice)
    })
  }, [transact, syncSnapshot])

  useEffect(() => {
    const wake = () => {
      if (web) syncSnapshot()
      if (endTsRef.current !== null && endTsRef.current <= Date.now()) finishDue(true)
    }
    const visible = () => { if (document.visibilityState === 'visible') wake() }
    const storage = (event: StorageEvent) => {
      if (!web || (event.storageArea && event.storageArea !== localStorage)) return
      const key = event.key
      if (key?.startsWith(PENDING_PAUSE_PREFIX) && event.newValue !== null) {
        void transact(() => clearObsoletePause(key))
      }
      if (event.key === null || event.key === 'ff2_session') syncSnapshot()
      if (event.key === null || event.key === 'ff2_stats') {
        setStats(loadStats())
      }
      if (event.key === null || event.key === 'ff2_goals') {
        goalsRef.current = loadGoals()
        setGoals(goalsRef.current)
      }
    }
    window.addEventListener('storage', storage)
    window.addEventListener('focus', wake)
    window.addEventListener('pageshow', wake)
    document.addEventListener('visibilitychange', visible)
    return () => {
      window.removeEventListener('storage', storage)
      window.removeEventListener('focus', wake)
      window.removeEventListener('pageshow', wake)
      document.removeEventListener('visibilitychange', visible)
    }
  }, [web, syncSnapshot, finishDue, transact])

  const reset = useCallback(() => void transact(() => {
    setAutoStartId(null)
    sessionIdRef.current = null
    loadNextPhaseSettings()
    const next = durationOf(settingsRef.current, modeRef.current)
    endTsRef.current = null
    setRunning(false)
    runningRef.current = false
    setRemainingMs(next)
    remainingRef.current = next
    setTaskDone(false)
    taskDoneRef.current = false
    persist()
  }), [transact, persist, loadNextPhaseSettings])

  const switchMode = useCallback(
    (nextMode: Mode) => void transact(() => {
      if (nextMode === modeRef.current && !runningRef.current) return
      loadNextPhaseSettings()
      setAutoStartId(null)
      sessionIdRef.current = null
      if (nextMode === 'focus' && roundRef.current >= settingsRef.current.rounds) {
        roundRef.current = 0
        setRound(0)
      }
      modeRef.current = nextMode
      setMode(nextMode)
      const next = durationOf(settingsRef.current, nextMode)
      endTsRef.current = null
      setRunning(false)
      runningRef.current = false
      setRemainingMs(next)
      remainingRef.current = next
      setTaskDone(false)
      taskDoneRef.current = false
      persist()
    }),
    [transact, persist, loadNextPhaseSettings],
  )

  const skip = useCallback(() => void transact(() => {
    setAutoStartId(null)
    sessionIdRef.current = null
    loadNextPhaseSettings()
    const { nextMode, nextRound } = calculateNextPhase(modeRef.current, roundRef.current, settingsRef.current.rounds)
    modeRef.current = nextMode; roundRef.current = nextRound
    setMode(nextMode); setRound(nextRound)
    const remaining = durationOf(settingsRef.current, nextMode)
    endTsRef.current = null; runningRef.current = false; remainingRef.current = remaining
    setRunning(false); setRemainingMs(remaining); setTaskDone(false); taskDoneRef.current = false
    persist()
  }), [transact, persist, loadNextPhaseSettings])

  const updateSettings = useCallback(
    (next: Settings) => transact(() => {
      setAutoStartId(null)
      sessionIdRef.current = null
      setSettings(next)
      settingsRef.current = next
      saveSettings(next)
      // Match the original behavior: saving settings resets the current phase.
      const nextRemaining = durationOf(next, modeRef.current)
      endTsRef.current = null
      setRunning(false)
      runningRef.current = false
      setRemainingMs(nextRemaining)
      remainingRef.current = nextRemaining
      persist()
    }),
    [transact, persist],
  )

  const editPrivateContent = useCallback((edit: () => void) => {
    const uid = loadLastSyncedUid()
    const project = loadLastSyncedProjectId()
    transact(() => {
      if (uid === loadLastSyncedUid() && project === loadLastSyncedProjectId()) edit()
      else setTaskState(taskRef.current)
    })
  }, [transact])

  const latestTaskEdit = useRef(0)
  const setTask = useCallback((value: string) => {
    const trimmed = value.slice(0, 200)
    const edit = ++latestTaskEdit.current
    // React's controlled input must echo the keystroke during its change event.
    setTaskState(trimmed)
    editPrivateContent(() => {
      if (latestTaskEdit.current !== edit) return
      taskRef.current = trimmed
      setTaskState(trimmed)
      persist()
    })
  }, [editPrivateContent, persist])

  const editChecklist = useCallback((edit: (items: ChecklistItem[]) => ChecklistItem[]) => {
    editPrivateContent(() => {
      const next = edit(checklistRef.current)
      setChecklistState(next)
      checklistRef.current = next
      persist()
    })
  }, [editPrivateContent, persist])

  const setChecklist = useCallback((items: ChecklistItem[]) => {
    editChecklist(() => (isChecklist(items) ?? []).slice(0, 3))
  }, [editChecklist])

  const addChecklistItem = useCallback((text: string) => {
    const trimmed = text.trim().slice(0, 140)
    if (!trimmed) return
    const item = { id: `chk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`, text: trimmed, completed: false }
    editChecklist(items => items.length < 3 ? [...items, item] : items)
  }, [editChecklist])

  const toggleChecklistItem = useCallback((id: string) => {
    editChecklist(items => items.map(item => item.id === id ? { ...item, completed: !item.completed } : item))
  }, [editChecklist])

  const removeChecklistItem = useCallback((id: string) => {
    editChecklist(items => items.filter(item => item.id !== id))
  }, [editChecklist])

  const updateGoals = useCallback((next: GoalSettings) => {
    setGoals(next)
    goalsRef.current = next
    saveGoals(next)
  }, [])

  const toggle = useCallback(() => {
    if (runningRef.current) pause()
    else start()
  }, [pause, start])

  useEffect(() => {
    return () => {
      if (celebrationTimer.current !== null) window.clearTimeout(celebrationTimer.current)
      audio.dispose()
    }
  }, [])

  const refreshStats = useCallback(() => {
    const loaded = loadStats()
    setStats(loaded)
  }, [])

  const dismissWakeNotice = useCallback((): void => {
    setWakeNotice(null)
  }, [])

  return {
    settings,
    updateSettings,
    mode,
    round,
    running,
    remainingMs,
    totalMs,
    task,
    taskDone,
    stats,
    lastEvent,
    start,
    pause,
    toggle,
    reset,
    skip,
    switchMode,
    setTask,
    checklist,
    setChecklist,
    addChecklistItem,
    toggleChecklistItem,
    removeChecklistItem,
    goals,
    updateGoals,
    goalCelebration,
    refreshStats,
    setStats,
    wakeNotice,
    dismissWakeNotice,
  }
}

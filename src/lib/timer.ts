import { translate } from './translations'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ChecklistItem, GoalSettings, Mode, SessionSnapshotV2, Settings, StatsV2 } from '../types'
import {
  MAX_CHECKLIST_ITEMS,
  MAX_CHECKLIST_TEXT_LENGTH,
  MAX_TASK_LENGTH,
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
  PENDING_PAUSE_PREFIX, clearObsoletePause, recordPendingPause, settlePendingPause,
} from './timerPause'
import { detectPlatform } from './platform'
import { isRemoteWrite } from './sync/outbox'
import { FocusStore } from './store'
import { audio } from './audio'
import { getNotificationPermission, requestNotificationPermission } from './notifications'
import { durationOfMode, durationOnStart } from './timerCore'
import { advancePhase, refreshIdlePhase, resetPhase, restoreSession, type LiveSession } from './timerSession'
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
  refreshPreferences: () => void
  setStats: (next: StatsV2) => void
  wakeNotice: string | null
  dismissWakeNotice: () => void
}

const TICK_MS = 250
const AUTO_START_ID = /^auto_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

function triggerWebhook(event: 'start' | 'pause' | 'complete', session: LiveSession): void {
  if (!session.id) return
  const settings = loadWebhookSettings()
  if (!settings.enabled || !settings.url) return

  const payload = createWebhookPayload(event, {
    id: session.id,
    mode: session.mode,
    durationMinutes: session.phaseSettings[session.mode],
    task: session.task.trim() || null,
    checklist: session.checklist.length ? [...session.checklist] : undefined,
  })
  void dispatchWebhook(settings, payload)
}

// Hold the lock only for a synchronous read/change/write. Closing a tab releases
// its requests and leaves another tab free to perform the next transition.
function withTimerLock(run: () => void): void | Promise<void> {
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
    return handleDenied(error)
  }
  run()
}

export function useTimerEngine(): TimerEngine {
  const [snapshot] = useState(loadSession)
  const [session, renderSession] = useState(() => restoreSession(snapshot, loadSettings(), Date.now()))
  const { phaseSettings: settings, mode, round, remainingMs, checklist, taskDone } = session
  const running = session.endTs !== null
  const totalMs = durationOfMode(settings, mode)
  const [stats, setStats] = useState(loadStats)
  const [wakeNotice, setWakeNotice] = useState<string | null>(null)
  // Keystrokes must render immediately, even while the next write waits for a lock.
  const [task, setTaskState] = useState(session.task)
  const [goals, setGoals] = useState<GoalSettings>(loadGoals)
  const [goalCelebration, setGoalCelebration] = useState(false)
  const [lastEvent, setLastEvent] = useState<TimerEvent | null>(null)
  const [autoStartId, setAutoStartId] = useState<string | null>(null)
  const celebrationTimer = useRef<number | null>(null)

  // A second transaction can arrive before React commits the first render.
  // Every transition replaces the whole session in both places together.
  const live = useRef(session)
  const publish = useCallback((next: LiveSession) => {
    live.current = next
    renderSession(next)
  }, [])

  const lastSnapshot = useRef(snapshot)
  const persist = useCallback((next: LiveSession) => {
    publish(next)
    saveSession({ ...next, running: next.endTs !== null })
    lastSnapshot.current = loadSession()
  }, [publish])

  const syncSnapshot = useCallback((settled?: SessionSnapshotV2 | null, saved = loadSession()) => {
    const previous = lastSnapshot.current
    if (!settled && JSON.stringify(previous) === JSON.stringify(saved)) return
    const next = restoreSession(settled ?? saved, loadSettings(), Date.now())
    lastSnapshot.current = saved
    if (next.id !== previous?.id || (next.endTs !== null) !== previous?.running) {
      // Only a tab that saw the live transition may take over its delayed start.
      const warmTransition = previous?.running && previous.mode !== next.mode
      setAutoStartId(warmTransition && next.endTs === null && next.id && AUTO_START_ID.test(next.id) ? next.id : null)
    }
    publish(next)
    setTaskState(next.task)
  }, [publish])

  const mounted = useRef(true)
  const [web] = useState(() => detectPlatform() !== 'tauri')
  const transact = useCallback((change: () => void): void | Promise<void> => {
    const run = () => {
      if (!mounted.current) return
      if (web) {
        const saved = loadSession()
        const paused = settlePendingPause(saved)
        if (paused) {
          syncSnapshot(paused.snapshot, paused.persisted ? paused.snapshot : saved)
          if (paused.persisted) triggerWebhook('pause', live.current)
        } else {
          syncSnapshot(undefined, saved)
        }
      }
      change()
    }
    return web ? withTimerLock(run) : run()
  }, [web, syncSnapshot])

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  const refreshTiming = useCallback(() => void transact(() => {
    // Freeze the original duration of legacy running/paused snapshots on disk.
    persist(refreshIdlePhase(live.current, loadSettings()))
  }), [transact, persist])

  const refreshPreferences = useCallback(() => {
    setGoals(loadGoals())
    refreshTiming()
  }, [refreshTiming])

  useEffect(() => {
    const changed = (event: Event) => {
      if (!isRemoteWrite()) return
      const key = (event as CustomEvent).detail
      if (key === 'ff2_session') {
        const local = loadSession()
        if (local) {
          // A change of account can clear private content during an active timer.
          publish({ ...live.current, task: local.task, taskDone: local.taskDone, checklist: local.checklist ?? [] })
          setTaskState(local.task)
        }
      }
      if (key === 'ff2_stats') setStats(loadStats())
      if (key === 'ff2_settings') refreshTiming()
      if (key === 'ff2_goals') setGoals(loadGoals())
    }
    window.addEventListener('focus-flow:storage', changed)
    return () => window.removeEventListener('focus-flow:storage', changed)
  }, [publish, refreshTiming])

  const startPhase = useCallback(() => {
    const current = live.current
    if (current.endTs !== null) return
    const remaining = durationOnStart(current.remainingMs)
    const id = current.id && AUTO_START_ID.test(current.id)
      ? current.id.slice('auto_'.length)
      : current.id ?? crypto.randomUUID()
    const next = { ...current, id, remainingMs: remaining, endTs: Date.now() + remaining, taskDone: false }
    setAutoStartId(null)
    persist(next)
    triggerWebhook('start', next)
  }, [persist])

  const start = useCallback(() => {
    if (getNotificationPermission() === 'default') void requestNotificationPermission()
    void transact(startPhase)
  }, [transact, startPhase])

  const complete = useCallback((current: LiveSession) => {
    const focus = current.mode === 'focus'
    if (focus) {
      const result = FocusStore.recordSession({
        id: current.id,
        date: new Date(current.endTs ?? Date.now()).toISOString(),
        minutes: current.phaseSettings.focus,
        task: current.task,
        checklist: current.checklist,
      })
      setStats(result.stats)
      if (result.goalReached) {
        setGoalCelebration(true)
        audio.playChime()
        if (celebrationTimer.current !== null) window.clearTimeout(celebrationTimer.current)
        celebrationTimer.current = window.setTimeout(() => {
          setGoalCelebration(false)
          celebrationTimer.current = null
        }, 3000)
      }
    }

    // Completed focus steps belong to the history record only.
    const finished = focus ? { ...current, checklist: [] } : current
    triggerWebhook('complete', finished)
    setLastEvent({ kind: focus ? 'focus' : 'break', at: Date.now() })

    const next = advancePhase(finished, loadSettings())
    // Another live tab can take over the delayed start if this tab closes.
    const reservedId = next.phaseSettings.autoStart ? `auto_${crypto.randomUUID()}` : null
    setAutoStartId(reservedId)
    persist({ ...next, id: reservedId ?? undefined, taskDone: focus && !!current.task.trim() })
  }, [persist])

  useEffect(() => {
    if (!autoStartId) return
    const timeout = window.setTimeout(() => {
      void transact(() => {
        if (live.current.id === autoStartId) startPhase()
      })
    }, 1200)
    return () => window.clearTimeout(timeout)
  }, [autoStartId, transact, startPhase])

  const tick = useCallback((wake: boolean) => {
    const current = live.current
    if (current.endTs === null) return
    const remaining = current.endTs - Date.now()
    if (remaining > 0) {
      if (remaining !== current.remainingMs) publish({ ...current, remainingMs: remaining })
      return
    }
    void transact(() => {
      // A pause, reset or newer run may have won the lock.
      const latest = live.current
      if (latest.endTs === null || latest.endTs !== current.endTs || latest.id !== current.id || latest.endTs > Date.now()) return
      if (wake && latest.mode === 'focus') setWakeNotice(translate(loadLang() ?? systemLang(), 'wakeReconciled'))
      complete(latest)
    })
  }, [transact, complete, publish])

  const pause = useCallback(() => {
    const { id, endTs } = live.current
    if (endTs === null) return
    const at = Date.now()
    if (at >= endTs) return tick(false)
    // Navigation can discard a queued Web Lock request before its callback runs.
    const key = web && id ? recordPendingPause(id, endTs, at) : null
    if (key) {
      void transact(() => clearObsoletePause(key))
      return
    }
    void transact(() => {
      const current = live.current
      if (current.id !== id || current.endTs !== endTs) return
      const next = { ...current, endTs: null, remainingMs: endTs - at }
      persist(next)
      triggerWebhook('pause', next)
    })
  }, [web, transact, persist, tick])

  useEffect(() => {
    if (!running) return
    const ticker = createTimerTicker(() => tick(false))
    ticker.start(TICK_MS)
    return () => ticker.stop()
  }, [running, tick])

  useEffect(() => {
    // Cold start settles an expired phase silently, leaving the next phase idle.
    void transact(() => {
      const current = loadSession()
      if (live.current.endTs === null || !current?.running || current.endTs === null || current.endTs > Date.now()) return
      const result = reconcileExpiredSession(current, loadSettings(), loadStats(), Date.now(), loadLang() ?? systemLang())
      // Preserve the recovered in-memory phase even if web storage is full.
      syncSnapshot(result.newSnapshot)
      setStats(result.newStats)
      setWakeNotice(result.notice)
    })
  }, [transact, syncSnapshot])

  useEffect(() => {
    // Use local midnight instead of a fixed 24 hours across daylight saving changes.
    let midnight: number
    const scheduleMidnight = () => {
      window.clearTimeout(midnight)
      const now = new Date()
      const next = new Date(now)
      next.setHours(24, 0, 0, 0)
      midnight = window.setTimeout(() => {
        setStats(loadStats())
        scheduleMidnight()
      }, next.getTime() - now.getTime())
    }
    scheduleMidnight()
    const wake = () => {
      if (web) syncSnapshot()
      if (stats.date !== new Date().toDateString()) setStats(loadStats())
      scheduleMidnight()
      tick(true)
    }
    const visible = () => { if (document.visibilityState === 'visible') wake() }
    const storage = (event: StorageEvent) => {
      if (!web || (event.storageArea && event.storageArea !== localStorage)) return
      const key = event.key
      if (key?.startsWith(PENDING_PAUSE_PREFIX) && event.newValue !== null) {
        void transact(() => clearObsoletePause(key))
      }
      if (key === null || key === 'ff2_session') syncSnapshot()
      if (key === null || key === 'ff2_stats') setStats(loadStats())
      if (key === null || key === 'ff2_goals') setGoals(loadGoals())
    }
    window.addEventListener('storage', storage)
    window.addEventListener('focus', wake)
    window.addEventListener('pageshow', wake)
    document.addEventListener('visibilitychange', visible)
    return () => {
      window.clearTimeout(midnight)
      window.removeEventListener('storage', storage)
      window.removeEventListener('focus', wake)
      window.removeEventListener('pageshow', wake)
      document.removeEventListener('visibilitychange', visible)
    }
  }, [web, syncSnapshot, tick, transact, stats.date])

  const reset = useCallback(() => void transact(() => {
    setAutoStartId(null)
    persist(resetPhase(live.current, loadSettings()))
  }), [transact, persist])

  const switchMode = useCallback((nextMode: Mode) => void transact(() => {
    if (nextMode === live.current.mode) return
    setAutoStartId(null)
    persist(resetPhase(live.current, loadSettings(), nextMode))
  }), [transact, persist])

  const skip = useCallback(() => void transact(() => {
    setAutoStartId(null)
    persist(advancePhase(live.current, loadSettings()))
  }), [transact, persist])

  const updateSettings = useCallback((next: Settings) => transact(() => {
    setAutoStartId(null)
    saveSettings(next)
    const current = live.current
    persist({ ...resetPhase(current, next), taskDone: current.taskDone })
  }), [transact, persist])

  const editPrivateContent = useCallback((edit: () => void) => {
    const uid = loadLastSyncedUid()
    const project = loadLastSyncedProjectId()
    transact(() => {
      if (uid === loadLastSyncedUid() && project === loadLastSyncedProjectId()) edit()
      else setTaskState(live.current.task)
    })
  }, [transact])

  const latestTaskEdit = useRef(0)
  const setTask = useCallback((value: string) => {
    const trimmed = value.slice(0, MAX_TASK_LENGTH)
    const edit = ++latestTaskEdit.current
    // React's controlled input must echo the keystroke during its change event.
    setTaskState(trimmed)
    editPrivateContent(() => {
      if (latestTaskEdit.current !== edit) return
      setTaskState(trimmed)
      persist({ ...live.current, task: trimmed })
    })
  }, [editPrivateContent, persist])

  const editChecklist = useCallback((edit: (items: ChecklistItem[]) => ChecklistItem[]) => {
    editPrivateContent(() => {
      const current = live.current
      const items = edit(current.checklist)
      if (items !== current.checklist) persist({ ...current, checklist: items })
    })
  }, [editPrivateContent, persist])

  const setChecklist = useCallback((items: ChecklistItem[]) => {
    editChecklist(() => isChecklist(items) ?? [])
  }, [editChecklist])

  const addChecklistItem = useCallback((text: string) => {
    const trimmed = text.trim().slice(0, MAX_CHECKLIST_TEXT_LENGTH)
    if (!trimmed) return
    const item = { id: `chk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`, text: trimmed, completed: false }
    editChecklist(items => items.length < MAX_CHECKLIST_ITEMS ? [...items, item] : items)
  }, [editChecklist])

  const toggleChecklistItem = useCallback((id: string) => {
    editChecklist(items => items.map(item => item.id === id ? { ...item, completed: !item.completed } : item))
  }, [editChecklist])

  const removeChecklistItem = useCallback((id: string) => {
    editChecklist(items => items.filter(item => item.id !== id))
  }, [editChecklist])

  const updateGoals = useCallback((next: GoalSettings) => {
    setGoals(next)
    saveGoals(next)
  }, [])

  const toggle = useCallback(() => {
    if (live.current.endTs !== null) pause()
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
    refreshPreferences,
    setStats,
    wakeNotice,
    dismissWakeNotice,
  }
}

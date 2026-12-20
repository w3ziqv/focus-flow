import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useTimerEngine } from './timer'
import { applyRemote } from './sync/outbox'
import {
  DEFAULT_SETTINGS, loadSessions, loadStats, saveGoals, saveSettings, saveStats,
  saveSession, loadSession, saveLastSyncedUid, saveLastSyncedProjectId,
} from './storage'
import { audio } from './audio'
import type { Settings } from '../types'

const MIN = 60_000

function fastSettings(overrides?: Partial<Settings>): Settings {
  return { focus: 1, short: 1, long: 1, rounds: 2, autoStart: false, ...overrides }
}

beforeEach(() => {
  vi.useFakeTimers()
  localStorage.clear()
})

describe('useTimerEngine', () => {
  it.each([false, true])('recovers a queued pause after reload without stopping a newer run (replaced=%s)', replaced => {
    const deadline = Date.now() + MIN
    const running = {
      mode: 'focus' as const, round: 0, running: true, endTs: deadline, remainingMs: MIN,
      task: 'Original task', taskDone: false,
    }
    saveSession(running)
    const queue: Array<() => void> = []
    const original = Object.getOwnPropertyDescriptor(navigator, 'locks')
    Object.defineProperty(navigator, 'locks', { configurable: true, value: {
      request: (_: string, run: () => void) => { queue.push(run); return Promise.resolve() },
    } })
    try {
      const first = renderHook(() => useTimerEngine())
      act(() => { queue.splice(0).forEach(run => run()) })
      act(() => vi.advanceTimersByTime(10_000))
      act(() => first.result.current.pause())
      first.unmount()
      queue.length = 0 // The browser discarded the unloaded document's request.
      if (replaced) saveSession({ ...running, id: 'later-run', endTs: deadline + MIN })
      vi.setSystemTime(deadline + 1)
      const next = renderHook(() => useTimerEngine())
      act(() => { queue.splice(0).forEach(run => run()) })
      expect(next.result.current.running).toBe(replaced)
      expect(next.result.current.mode).toBe('focus')
      if (replaced) expect(loadSession()?.id).toBe('later-run')
      else expect(loadSession()).toMatchObject({ running: false, remainingMs: 50_000, id: `wake_${deadline.toString(36)}` })
      expect(loadSessions()).toHaveLength(0)
    } finally {
      if (original) Object.defineProperty(navigator, 'locks', original)
      else Reflect.deleteProperty(navigator, 'locks')
    }
  })

  it.each(['pageshow', 'tick'])('honors a pause from another tab before a stale %s can complete', wake => {
    const { result } = renderHook(() => useTimerEngine())
    act(() => result.current.updateSettings(fastSettings()))
    act(() => result.current.start())
    const original = loadSession()!
    saveSession({ ...original, running: false, endTs: null, remainingMs: 42_000 })
    act(() => {
      vi.setSystemTime(original.endTs! + 1)
      if (wake === 'pageshow') window.dispatchEvent(new Event('pageshow'))
      else vi.advanceTimersByTime(250)
    })
    expect(result.current.running).toBe(false)
    expect(result.current.remainingMs).toBe(42_000)
    expect(result.current.mode).toBe('focus')
    expect(loadSessions()).toHaveLength(0)
    expect(loadStats().minutes).toBe(0)
  })

  it.each(['account', 'project'])('drops queued private edits when the %s changes before the lock is acquired', changed => {
    const queued: Array<() => void> = []
    const request = (_: string, callback: () => void) => {
      queued.push(callback)
      return Promise.resolve()
    }
    const original = Object.getOwnPropertyDescriptor(navigator, 'locks')
    Object.defineProperty(navigator, 'locks', { configurable: true, value: { request } })
    try {
      saveLastSyncedUid('owner-a')
      saveLastSyncedProjectId('project-a')
      const { result } = renderHook(() => useTimerEngine())
      act(() => { queued.splice(0).forEach(run => run()) })
      act(() => {
        result.current.setTask('Private draft')
        result.current.addChecklistItem('Private step')
      })
      expect(result.current.task).toBe('Private draft')
      if (changed === 'account') saveLastSyncedUid('owner-b')
      else saveLastSyncedProjectId('project-b')
      act(() => { queued.splice(0).forEach(run => run()) })
      expect(result.current.task).toBe('')
      expect(result.current.checklist).toEqual([])
      expect(loadSession()).toBeNull()
    } finally {
      if (original) Object.defineProperty(navigator, 'locks', original)
      else Reflect.deleteProperty(navigator, 'locks')
    }
  })

  it('keeps single-tab controls working when the browser denies the lock request', async () => {
    const original = Object.getOwnPropertyDescriptor(navigator, 'locks')
    Object.defineProperty(navigator, 'locks', { configurable: true, value: {
      request: () => Promise.reject(new DOMException('Storage access denied', 'SecurityError')),
    } })
    try {
      const { result } = renderHook(() => useTimerEngine())
      await act(async () => result.current.start())
      expect(result.current.running).toBe(true)
      await act(async () => result.current.pause())
      expect(loadSession()?.running).toBe(false)
    } finally {
      if (original) Object.defineProperty(navigator, 'locks', original)
      else Reflect.deleteProperty(navigator, 'locks')
    }
  })

  it('resumes a stored custom ID that shares the prefix of an automatic start', () => {
    saveSession({ id: 'auto_imported', mode: 'focus', round: 0, running: false, endTs: null, remainingMs: 42_000, task: '', taskDone: false })
    const { result } = renderHook(() => useTimerEngine())
    act(() => result.current.start())
    expect(loadSession()?.id).toBe('auto_imported')
  })

  it('uses the newest snapshot when queued storage events arrive out of order', () => {
    const { result } = renderHook(() => useTimerEngine())
    const expires = Date.now() + MIN
    const legacy = { mode: 'focus' as const, round: 0, running: true, endTs: expires, remainingMs: MIN, task: 'Peer task', taskDone: false }
    saveSession(legacy)
    act(() => window.dispatchEvent(new StorageEvent('storage', { key: 'ff2_session', newValue: 'stale event' })))
    expect(result.current.running).toBe(true)
    expect(result.current.task).toBe('Peer task')
    act(() => result.current.pause())
    expect(loadSession()?.id).toBe(`wake_${expires.toString(36)}`)
  })

  it('refreshes cloud settings/history while preserving the device timer and task', () => {
    const {result} = renderHook(() => useTimerEngine())
    act(() => result.current.setTask('Local active task'))
    act(() => result.current.start())
    act(() => vi.advanceTimersByTime(5_000))
    const remaining = result.current.remainingMs
    act(() => applyRemote(() => {
      saveSettings({...DEFAULT_SETTINGS, focus: 45})
      saveStats({...loadStats(), minutes: 125})
    }))
    expect(result.current.settings.focus).toBe(DEFAULT_SETTINGS.focus)
    expect(result.current.totalMs).toBe(DEFAULT_SETTINGS.focus * MIN)
    expect(result.current.stats.minutes).toBe(125)
    expect(result.current.running).toBe(true)
    expect(result.current.remainingMs).toBe(remaining)
    expect(result.current.task).toBe('Local active task')
  })
  it.each(['running', 'paused'])('retains %s phase duration across cloud changes and restart, and credits the original minutes', state => {
    const first = renderHook(() => useTimerEngine())
    act(() => first.result.current.start())
    act(() => vi.advanceTimersByTime(5_000))
    act(() => applyRemote(() => saveSettings({...DEFAULT_SETTINGS, focus: 45, short: 11})))
    if (state === 'paused') act(() => first.result.current.pause())
    first.unmount()
    const {result} = renderHook(() => useTimerEngine())
    expect(result.current.totalMs).toBe(DEFAULT_SETTINGS.focus * MIN)
    if (state === 'paused') act(() => result.current.start())
    act(() => vi.advanceTimersByTime(DEFAULT_SETTINGS.focus * MIN - 5_000))
    expect(loadSessions().at(-1)?.minutes).toBe(DEFAULT_SETTINGS.focus)
    expect(result.current.settings.focus).toBe(45)
    expect(result.current.totalMs).toBe(11 * MIN)
  })

  it('uses the latest stored settings for the next phase even with an undelivered peer event', () => {
    saveSettings(fastSettings())
    const { result } = renderHook(() => useTimerEngine())
    act(() => result.current.start())
    saveSettings(fastSettings({ focus: 45, short: 11 }))
    act(() => vi.advanceTimersByTime(MIN))
    expect(result.current.mode).toBe('short')
    expect(result.current.totalMs).toBe(11 * MIN)
    expect(loadStats().minutes).toBe(1)
  })

  it('credits the frozen duration after expiry while the app is closed', () => {
    const first = renderHook(() => useTimerEngine())
    act(() => first.result.current.start())
    act(() => applyRemote(() => saveSettings({...DEFAULT_SETTINGS, focus: 45, short: 11})))
    first.unmount()
    act(() => vi.advanceTimersByTime(DEFAULT_SETTINGS.focus * MIN + 1_000))
    const {result} = renderHook(() => useTimerEngine())
    expect(loadSessions().at(-1)?.minutes).toBe(DEFAULT_SETTINGS.focus)
    expect(result.current.settings.focus).toBe(45)
    expect(result.current.totalMs).toBe(11 * MIN)
  })

  it('applies cloud settings immediately to an idle full phase and preserves them after restart', () => {
    const first = renderHook(() => useTimerEngine())
    act(() => applyRemote(() => saveSettings({...DEFAULT_SETTINGS, focus: 45})))
    expect(first.result.current.remainingMs).toBe(45 * MIN)
    first.unmount()
    const {result} = renderHook(() => useTimerEngine())
    expect(result.current.totalMs).toBe(45 * MIN)
    expect(result.current.remainingMs).toBe(45 * MIN)
  })

  it('upgrades a legacy active snapshot before remote settings can change its duration on restart', () => {
    saveSession({mode: 'focus', round: 0, running: true, endTs: Date.now() + DEFAULT_SETTINGS.focus * MIN, remainingMs: DEFAULT_SETTINGS.focus * MIN, task: 'Legacy task', taskDone: false})
    const first = renderHook(() => useTimerEngine())
    act(() => applyRemote(() => saveSettings({...DEFAULT_SETTINGS, focus: 45})))
    first.unmount()
    const {result} = renderHook(() => useTimerEngine())
    expect(result.current.totalMs).toBe(DEFAULT_SETTINGS.focus * MIN)
    expect(result.current.task).toBe('Legacy task')
  })

  it('clears account-owned active content without resetting the device countdown', () => {
    const {result} = renderHook(() => useTimerEngine())
    act(() => result.current.setTask('Private task'))
    act(() => result.current.start())
    act(() => vi.advanceTimersByTime(5_000))
    const remaining = result.current.remainingMs
    act(() => applyRemote(() => saveSession({...loadSession()!, task: '', taskDone: false, checklist: []})))
    expect(result.current.task).toBe('')
    expect(result.current.running).toBe(true)
    expect(result.current.remainingMs).toBe(remaining)
  })

  it('starts idle in focus mode with a full duration', () => {
    const { result } = renderHook(() => useTimerEngine())
    expect(result.current.mode).toBe('focus')
    expect(result.current.running).toBe(false)
    expect(result.current.remainingMs).toBe(DEFAULT_SETTINGS.focus * MIN)
    expect(result.current.totalMs).toBe(DEFAULT_SETTINGS.focus * MIN)
  })

  it('counts down from the wall clock while running', () => {
    const { result } = renderHook(() => useTimerEngine())
    act(() => result.current.start())
    expect(result.current.running).toBe(true)
    act(() => vi.advanceTimersByTime(5_000))
    expect(result.current.remainingMs).toBe(DEFAULT_SETTINGS.focus * MIN - 5_000)
  })

  it('pause keeps the remaining time and stops the countdown', () => {
    const { result } = renderHook(() => useTimerEngine())
    act(() => {
      result.current.start()
      vi.advanceTimersByTime(10_000)
      result.current.pause()
    })
    const atPause = result.current.remainingMs
    act(() => vi.advanceTimersByTime(30_000))
    expect(result.current.remainingMs).toBe(atPause)
    expect(result.current.running).toBe(false)
  })

  it.each(['focus', 'short'] as const)('settles an expired %s instead of persisting a pause at zero', mode => {
    saveSettings(fastSettings())
    const { result } = renderHook(() => useTimerEngine())
    act(() => result.current.switchMode(mode))
    act(() => result.current.start())
    const deadline = loadSession()!.endTs!
    // The deadline arrived between heartbeats, before the next worker tick.
    vi.setSystemTime(deadline)
    act(() => result.current.pause())
    const nextMode = mode === 'focus' ? 'short' : 'focus'
    expect(result.current.lastEvent?.kind).toBe(mode === 'focus' ? 'focus' : 'break')
    expect(result.current.mode).toBe(nextMode)
    expect(loadSession()).toMatchObject({ mode: nextMode, running: false, remainingMs: MIN })
    act(() => window.dispatchEvent(new Event('pageshow')))
    expect(loadSessions()).toHaveLength(mode === 'focus' ? 1 : 0)
  })

  it('resumes with the exact remaining fraction of the last second', () => {
    saveSettings(fastSettings())
    const { result } = renderHook(() => useTimerEngine())
    act(() => result.current.start())
    const original = loadSession()!
    vi.setSystemTime(original.endTs! - 125)
    act(() => result.current.pause())
    expect(result.current.remainingMs).toBe(125)
    vi.setSystemTime(original.endTs! + 1_000)
    act(() => result.current.start())
    const newDeadline = Date.now() + 125
    expect(loadSession()).toMatchObject({ id: original.id, endTs: newDeadline, remainingMs: 125 })
    act(() => vi.advanceTimersByTime(250))
    expect(loadSessions()[0]).toMatchObject({ id: original.id, date: new Date(newDeadline).toISOString() })
  })

  it('refreshes the time immediately on wake before the next tick', () => {
    saveSettings(fastSettings())
    const { result } = renderHook(() => useTimerEngine())
    act(() => result.current.start())
    vi.setSystemTime(loadSession()!.endTs! - 7_123)
    act(() => window.dispatchEvent(new Event('pageshow')))
    expect(result.current.remainingMs).toBe(7_123)
    expect(result.current.running).toBe(true)
  })

  it('keeps progress when the running mode is selected again', () => {
    const { result } = renderHook(() => useTimerEngine())
    act(() => result.current.start())
    const original = loadSession()
    act(() => vi.advanceTimersByTime(5_000))
    act(() => result.current.switchMode('focus'))
    expect(result.current.running).toBe(true)
    expect(result.current.remainingMs).toBe(DEFAULT_SETTINGS.focus * MIN - 5_000)
    expect(loadSession()).toEqual(original)
  })

  it.each(['idle', 'running', 'paused'])('restores preferences from a backup while %s', state => {
    saveSettings(fastSettings())
    const { result, unmount } = renderHook(() => useTimerEngine())
    act(() => result.current.setTask('Ongoing work'))
    if (state !== 'idle') act(() => result.current.start())
    act(() => vi.advanceTimersByTime(5_000))
    if (state === 'paused') act(() => result.current.pause())
    const original = loadSession()!
    const imported = fastSettings({ focus: 41, short: 7 })
    const goals = { enabled: true, dailyTargetMinutes: 82 }
    saveSettings(imported)
    saveGoals(goals)
    act(() => result.current.refreshPreferences())
    expect(result.current.goals).toEqual(goals)
    expect(result.current.remainingMs).toBe(state === 'idle' ? 41 * MIN : MIN - 5_000)
    expect(loadSession()).toMatchObject({ endTs: original.endTs, running: original.running, task: original.task })
    if (state !== 'idle') expect(loadSession()!.id).toBe(original.id)

    unmount()
    const restored = renderHook(() => useTimerEngine())
    expect(restored.result.current.totalMs).toBe(state === 'idle' ? 41 * MIN : MIN)
    if (state === 'paused') act(() => restored.result.current.start())
    if (state === 'idle') return
    act(() => vi.advanceTimersByTime(MIN))
    expect(loadSessions()[0]).toMatchObject({ minutes: 1, task: 'Ongoing work' })
    expect(restored.result.current.settings).toEqual(imported)
    expect(restored.result.current.remainingMs).toBe(7 * MIN)
  })

  it('starts a new cycle when fewer rounds are selected than have already elapsed', () => {
    saveSettings(fastSettings())
    const { result } = renderHook(() => useTimerEngine())
    act(() => result.current.skip())
    act(() => result.current.skip())
    expect(result.current.round).toBe(1)
    act(() => result.current.updateSettings(fastSettings({ rounds: 1 })))
    expect(result.current.round).toBe(0)
    expect(loadSession()?.round).toBe(0)
  })

  it('completing a focus session records stats and moves to a short break', () => {
    const { result } = renderHook(() => useTimerEngine())
    act(() => result.current.updateSettings(fastSettings()))
    act(() => {
      result.current.setTask('write report')
      result.current.start()
    })
    act(() => vi.advanceTimersByTime(MIN + 1_000))
    expect(result.current.mode).toBe('short')
    expect(result.current.round).toBe(1)
    expect(result.current.taskDone).toBe(true)
    expect(result.current.stats.today).toBe(1)
    expect(result.current.stats.minutes).toBe(1)
    expect(result.current.running).toBe(false)
  })

  it('goes to a long break and resets the round after the configured rounds', () => {
    const { result } = renderHook(() => useTimerEngine())
    act(() => result.current.updateSettings(fastSettings({ rounds: 2 })))
    act(() => result.current.start())
    act(() => vi.advanceTimersByTime(MIN + 1_000))
    expect(result.current.mode).toBe('short')
    act(() => result.current.switchMode('focus'))
    act(() => result.current.start())
    act(() => vi.advanceTimersByTime(MIN + 1_000))
    expect(result.current.mode).toBe('long')
    expect(result.current.round).toBe(0)
    expect(result.current.stats.today).toBe(2)
  })

  it('returns to focus after a break completes', () => {
    const { result } = renderHook(() => useTimerEngine())
    act(() => result.current.updateSettings(fastSettings()))
    act(() => result.current.switchMode('short'))
    act(() => result.current.start())
    act(() => vi.advanceTimersByTime(MIN + 1_000))
    expect(result.current.mode).toBe('focus')
    expect(result.current.stats.today).toBe(0)
  })

  it.each(['close', 'reset', 'reload'])('handles peer %s during the automatic phase transition', action => {
    saveSettings(fastSettings({ autoStart: true }))
    const first = renderHook(() => useTimerEngine())
    act(() => first.result.current.start())
    const peer = renderHook(() => useTimerEngine())
    act(() => {
      vi.setSystemTime(loadSession()!.endTs! + 1)
      window.dispatchEvent(new Event('pageshow'))
      window.dispatchEvent(new StorageEvent('storage', { key: 'ff2_session' }))
    })
    expect(peer.result.current.mode).toBe('short')
    if (action === 'reset') act(() => peer.result.current.reset())
    first.unmount()
    if (action === 'reload') {
      peer.unmount()
      renderHook(() => useTimerEngine())
    }
    act(() => vi.advanceTimersByTime(1_250))
    expect(loadSession()?.running).toBe(action === 'close')
    expect(loadSessions()).toHaveLength(1)
    expect(loadStats().minutes).toBe(1)
  })

  it('auto-starts the next phase 1.2s after completion', () => {
    const { result } = renderHook(() => useTimerEngine())
    act(() => result.current.updateSettings(fastSettings({ autoStart: true })))
    act(() => result.current.start())
    act(() => vi.advanceTimersByTime(MIN + 1_000))
    expect(result.current.running).toBe(false)
    act(() => vi.advanceTimersByTime(1_200))
    expect(result.current.running).toBe(true)
  })

  it('a manual mode switch during the auto-start window cancels it', () => {
    const { result } = renderHook(() => useTimerEngine())
    act(() => result.current.updateSettings(fastSettings({ autoStart: true })))
    act(() => {
      result.current.start()
      vi.advanceTimersByTime(MIN + 1_000)
    })
    act(() => result.current.switchMode('long'))
    act(() => vi.advanceTimersByTime(2_000))
    expect(result.current.running).toBe(false)
    expect(result.current.mode).toBe('long')
  })

  it('resets the round counter when switching back to focus after the cycle', () => {
    const { result } = renderHook(() => useTimerEngine())
    act(() => result.current.updateSettings(fastSettings({ rounds: 2 })))
    act(() => result.current.start())
    act(() => vi.advanceTimersByTime(MIN + 1_000))
    expect(result.current.mode).toBe('short')
    act(() => result.current.switchMode('focus'))
    act(() => result.current.start())
    act(() => vi.advanceTimersByTime(MIN + 1_000))
    expect(result.current.mode).toBe('long')
    expect(result.current.round).toBe(0)
    act(() => result.current.switchMode('focus'))
    expect(result.current.round).toBe(0)
  })

  it('restores a persisted running session across a remount', () => {
    const first = renderHook(() => useTimerEngine())
    act(() => first.result.current.updateSettings(fastSettings()))
    act(() => first.result.current.start())
    act(() => vi.advanceTimersByTime(20_000))
    first.unmount()

    const second = renderHook(() => useTimerEngine())
    expect(second.result.current.running).toBe(true)
    act(() => vi.advanceTimersByTime(5_000))
    expect(second.result.current.remainingMs).toBe(MIN - 25_000)
  })

  it('reset restores the full duration and clears the done flag', () => {
    const { result } = renderHook(() => useTimerEngine())
    act(() => result.current.updateSettings(fastSettings()))
    act(() => {
      result.current.start()
      vi.advanceTimersByTime(MIN + 1_000)
    })
    act(() => result.current.reset())
    expect(result.current.remainingMs).toBe(MIN)
    expect(result.current.taskDone).toBe(false)
  })

  describe('Milestone 2: Ephemeral Micro-Steps & Daily Goal Sanctuary', () => {
    it('manages active micro-steps checklist with max 3 items and 140 char clamp', () => {
      const { result } = renderHook(() => useTimerEngine())
      expect(result.current.checklist).toEqual([])

      act(() => {
        result.current.addChecklistItem('Step 1')
        result.current.addChecklistItem('Step 2')
        result.current.addChecklistItem('Step 3')
        result.current.addChecklistItem('Step 4 should be ignored')
      })
      expect(result.current.checklist).toHaveLength(3)
      expect(result.current.checklist[0].text).toBe('Step 1')
      expect(result.current.checklist[1].text).toBe('Step 2')
      expect(result.current.checklist[2].text).toBe('Step 3')

      // Toggling step
      const step1Id = result.current.checklist[0].id
      act(() => {
        result.current.toggleChecklistItem(step1Id)
      })
      expect(result.current.checklist[0].completed).toBe(true)

      // Removing step
      const step2Id = result.current.checklist[1].id
      act(() => {
        result.current.removeChecklistItem(step2Id)
      })
      expect(result.current.checklist).toHaveLength(2)
      expect(result.current.checklist.some((i) => i.id === step2Id)).toBe(false)
    })

    it('clamps micro-step text to 140 characters', () => {
      const { result } = renderHook(() => useTimerEngine())
      const longText = 'a'.repeat(200)
      act(() => {
        result.current.addChecklistItem(longText)
      })
      expect(result.current.checklist[0].text).toBe('a'.repeat(140))
    })

    it('captures micro-steps into session record on completion and immediately resets checklist to empty', () => {
      const { result } = renderHook(() => useTimerEngine())
      act(() => result.current.updateSettings(fastSettings({ focus: 1 })))

      act(() => {
        result.current.setTask('Implement Sanctuary integration')
        result.current.addChecklistItem('Micro-step A')
        result.current.addChecklistItem('Micro-step B')
      })

      // Toggle first item completed
      const itemAId = result.current.checklist[0].id
      act(() => {
        result.current.toggleChecklistItem(itemAId)
      })

      // Complete the focus session
      act(() => {
        result.current.start()
      })
      act(() => {
        vi.advanceTimersByTime(MIN + 1_000)
      })

      // Active checklist must be reset immediately (ephemeral lifecycle: no backlog debt)
      expect(result.current.checklist).toEqual([])

      // The completed session must contain the captured micro-steps
      const sessions = loadSessions()
      expect(sessions.length).toBeGreaterThanOrEqual(1)
      const lastSession = sessions[0]
      expect(lastSession.task).toBe('Implement Sanctuary integration')
      expect(lastSession.checklist).toHaveLength(2)
      expect(lastSession.checklist?.[0].completed).toBe(true)
      expect(lastSession.checklist?.[0].text).toBe('Micro-step A')
      expect(lastSession.checklist?.[1].completed).toBe(false)
      expect(lastSession.checklist?.[1].text).toBe('Micro-step B')
    })

    it('triggers calm 3-second goal celebration and chime when crossing dailyTargetMinutes', () => {
      const chimeSpy = vi.spyOn(audio, 'playChime').mockImplementation(() => {})
      const { result } = renderHook(() => useTimerEngine())
      act(() => result.current.updateSettings(fastSettings({ focus: 25 })))
      act(() => {
        result.current.updateGoals({
          enabled: true,
          dailyTargetMinutes: 25,
        })
      })

      expect(result.current.goalCelebration).toBe(false)

      // Start and complete session (25 minutes)
      act(() => {
        result.current.start()
      })
      act(() => {
        vi.advanceTimersByTime(25 * MIN + 1_000)
      })

      // Celebration triggered
      expect(result.current.goalCelebration).toBe(true)
      expect(chimeSpy).toHaveBeenCalled()

      // After 3 seconds, celebration resets to false
      act(() => {
        vi.advanceTimersByTime(3_000)
      })
      expect(result.current.goalCelebration).toBe(false)
      chimeSpy.mockRestore()
    })

    it('does not trigger goal celebration if daily focus goal is disabled', () => {
      const chimeSpy = vi.spyOn(audio, 'playChime').mockImplementation(() => {})
      const { result } = renderHook(() => useTimerEngine())
      act(() => result.current.updateSettings(fastSettings({ focus: 25 })))
      act(() => {
        result.current.updateGoals({
          enabled: false,
          dailyTargetMinutes: 25,
        })
      })

      act(() => {
        result.current.start()
      })
      act(() => {
        vi.advanceTimersByTime(25 * MIN + 1_000)
      })

      expect(result.current.goalCelebration).toBe(false)
      chimeSpy.mockRestore()
    })
  })
})


describe('desktop skip phase', () => {
  it('advances rounds and long breaks without crediting unfinished work', () => {
    const { result } = renderHook(() => useTimerEngine())
    act(() => result.current.updateSettings(fastSettings({rounds: 2})))
    act(() => result.current.start())
    act(() => vi.advanceTimersByTime(5_000))
    act(() => result.current.skip())
    expect(result.current.mode).toBe('short')
    expect(result.current.round).toBe(1)
    expect(result.current.running).toBe(false)
    expect(loadSessions()).toHaveLength(0)
    act(() => result.current.skip())
    expect(result.current.mode).toBe('focus')
    act(() => result.current.skip())
    expect(result.current.mode).toBe('long')
    expect(result.current.round).toBe(0)
    expect(loadSessions()).toHaveLength(0)
    expect(result.current.lastEvent).toBeNull()
  })
})

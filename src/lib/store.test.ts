import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FocusStore } from './store'
import { saveGoals } from './storage'

describe('FocusStore (Unified Domain Repository Seam)', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('atomically records a completed session, adjusts stats, and checks goals', () => {
    saveGoals({ dailyTargetMinutes: 25, enabled: true })

    const result = FocusStore.recordSession({
      minutes: 25,
      task: 'Deep Focus Work',
      checklist: [{ id: 'c1', text: 'Step 1', completed: true }],
    })

    expect(result.session.task).toBe('Deep Focus Work')
    expect(result.session.minutes).toBe(25)
    expect(result.stats.minutes).toBe(25)
    expect(result.stats.today).toBe(1)
    expect(result.goalReached).toBe(true)

    // Milestones must include the first step
    expect(result.milestones.some((m) => m.id === 'the_first_step')).toBe(true)

    // Verify stored state matches
    const storedSessions = FocusStore.getSessions()
    expect(storedSessions).toHaveLength(1)
    expect(storedSessions[0].id).toBe(result.session.id)
  })

  it('atomically deletes a session and decrements aggregate statistics', () => {
    const rec = FocusStore.recordSession({
      minutes: 50,
      task: 'To be deleted',
    })

    expect(FocusStore.getStats().minutes).toBe(50)

    const delResult = FocusStore.deleteSession(rec.session.id)
    expect(delResult.deleted?.id).toBe(rec.session.id)
    expect(delResult.sessions).toHaveLength(0)
    expect(delResult.stats.minutes).toBe(0)
    expect(delResult.stats.today).toBe(0)
  })

  it('updates preferences bundle in a unified transaction', () => {
    const prefs = FocusStore.getPreferences()
    expect(prefs.theme).toBe('light')

    const updated = FocusStore.updatePreferences({
      theme: 'dark',
      volume: 0.9,
    })

    expect(updated.theme).toBe('dark')
    expect(updated.volume).toBe(0.9)
    expect(FocusStore.getPreferences().theme).toBe('dark')
  })
})

describe('history commit failures', () => {
  afterEach(() => vi.restoreAllMocks())

  function snapshot() {
    const values = new Map<string, string | null>()
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)!
      values.set(key, localStorage.getItem(key))
    }
    return values
  }

  function blockWrites(keyToFail: string) {
    const setItem = Storage.prototype.setItem
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
      if (key === keyToFail) throw new DOMException('No space left', 'QuotaExceededError')
      return setItem.call(this, key, value)
    })
  }

  it.each(['ff2_sessions', 'ff2_stats', 'ff2_milestones', 'ff3_cloud_outbox'])(
    'retains the previous history, counters and outbox when %s rejects a completion', key => {
      FocusStore.getStats()
      saveGoals({ dailyTargetMinutes: 25, enabled: true })
      const before = snapshot()
      const notify = vi.fn()
      const changed = vi.fn()
      window.addEventListener('focus-flow:persistence', notify)
      window.addEventListener('focus-flow:storage', changed)
      blockWrites(key)
      try {
        const result = FocusStore.recordSession({ id: 'to-retry', minutes: 25 })
        expect(result.goalReached).toBe(false)
        expect(result.stats.minutes).toBe(0)
        expect(result.milestones).toEqual([])
        expect(snapshot()).toEqual(before)
        expect(changed).not.toHaveBeenCalled()
        expect(notify).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ detail: 'history-write-failed' }))
      } finally {
        window.removeEventListener('focus-flow:persistence', notify)
        window.removeEventListener('focus-flow:storage', changed)
      }

      vi.restoreAllMocks()
      const retry = FocusStore.recordSession({ id: 'to-retry', minutes: 25 })
      expect(retry.goalReached).toBe(true)
      expect(FocusStore.getSessions()).toHaveLength(1)
      expect(FocusStore.getStats().minutes).toBe(25)
    },
  )

  it.each(['ff2_sessions', 'ff2_session_tombstones', 'ff2_stats', 'ff3_cloud_outbox'])(
    'retains history and peer records when %s rejects a deletion', key => {
      const { session } = FocusStore.recordSession({ id: 'preserve', minutes: 25 })
      localStorage.setItem('ff3_device', 'test-device')
      localStorage.setItem('ff3_replica_local_default', JSON.stringify({ version: 3, records: {} }))
      const before = snapshot()
      blockWrites(key)
      const result = FocusStore.deleteSession(session.id)
      expect(result.deleted).toBeNull()
      expect(result.sessions).toEqual([session])
      expect(result.stats.minutes).toBe(25)
      expect(snapshot()).toEqual(before)
    },
  )

  it('keeps an unsaved edit out of the visible log and pending sync payload', () => {
    const { session } = FocusStore.recordSession({ id: 'edit', task: 'Original', minutes: 25 })
    const before = snapshot()
    blockWrites('ff2_sessions')
    const result = FocusStore.updateSessionTask(session.id, 'Changed')
    expect(result).toEqual([session])
    expect(snapshot()).toEqual(before)
  })

  it('publishes the new session, counters and milestones together', () => {
    FocusStore.getStats()
    const observed: number[][] = []
    const inspect = () => observed.push([
      FocusStore.getSessions().length,
      FocusStore.getStats().minutes,
      FocusStore.getMilestones().length,
    ])
    window.addEventListener('focus-flow:storage', inspect)
    try {
      FocusStore.recordSession({ id: 'consistent', minutes: 25 })
      expect(observed.length).toBeGreaterThan(0)
      for (const state of observed) expect(state).toEqual([1, 25, 1])
    } finally {
      window.removeEventListener('focus-flow:storage', inspect)
    }
  })

  it('compares the same normalized identity that the log persists', () => {
    FocusStore.recordSession({ id: ' session ', minutes: 25 })
    FocusStore.recordSession({ id: ' session ', minutes: 25 })
    expect(FocusStore.getSessions()).toHaveLength(1)
    expect(FocusStore.getStats().minutes).toBe(25)
  })
})

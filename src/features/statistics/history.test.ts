import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SessionLogEntry, Stats } from '../../types'
import { filterSessions, localDateValue, weeklySummary } from './history'

describe('statistics calendar days', () => {
  afterEach(() => vi.useRealTimers())

  it('filters by local date and searches checklist text across the log', () => {
    const instant = new Date(2026, 3, 5, 0, 15)
    const entry: SessionLogEntry = {
      id: 'checklist', task: null, date: instant.toISOString(), minutes: 25,
      checklist: [{ id: '1', text: 'Write introduction', completed: false }],
    }
    expect(localDateValue(instant)).toBe('2026-04-05')
    expect(filterSessions([entry], { query: 'WRITE', date: '2026-04-05' })).toEqual([entry])
    expect(filterSessions([entry], { query: '', date: '2026-04-04' })).toEqual([])
  })

  it('limits exported tasks to the seven displayed days and hides names by default', () => {
    const now = new Date(2026, 0, 4, 12)
    vi.useFakeTimers().setSystemTime(now)
    const entries = [-7, -6, 0, 1].map(offset => ({
      id: String(offset), date: new Date(2026, 0, 4 + offset).toISOString(),
      minutes: 25, task: `private ${offset}`,
    }))
    const stats: Stats = {
      date: now.toDateString(), weekStart: '', lastDate: null, streak: 1, today: 1, week: 2,
      minutes: 100, history: Object.fromEntries(entries.map(entry => [new Date(entry.date).toDateString(), 25])),
    }
    const card = weeklySummary(stats, entries, 'en', false)
    expect(card.totalMinutes).toBe(50)
    expect(card.activeDaysCount).toBe(2)
    expect(JSON.stringify(card)).not.toContain('private')
    expect(weeklySummary(stats, entries, 'en', true).topTasks.map(item => item.name)).toEqual(['private -6', 'private 0'])
  })
})

import { calendarDayNumber } from '../../domain/calendar'
import { localeFor } from '../../domain/language'
import type { WeeklyCardData } from '../../lib/cardExport'
import { aggregateTaskBreakdown, last7Days, sumMinutes } from '../../lib/stats'
import { formatNumber, translate } from '../../lib/translations'
import type { Lang, SessionLogEntry, Stats } from '../../types'
import { statisticsCopy } from './copy'

export interface HistoryFilters {
  query: string
  date: string
}

// The date input uses local civil dates, while a session stores an ISO instant.
export function localDateValue(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function filterSessions(sessions: SessionLogEntry[], filters: HistoryFilters): SessionLogEntry[] {
  const query = filters.query.trim().toLowerCase()
  if (!query && !filters.date) return sessions
  return sessions.filter(entry => {
    const day = localDateValue(new Date(entry.date))
    if (filters.date && day !== filters.date) return false
    return !query || day.includes(query) || entry.task?.toLowerCase().includes(query)
      || entry.checklist?.some(item => item.text.toLowerCase().includes(query))
  })
}

export function weeklySummary(
  stats: Stats,
  sessions: SessionLogEntry[],
  lang: Lang,
  includeTaskNames: boolean,
): WeeklyCardData {
  const end = new Date()
  const start = new Date(end)
  start.setDate(start.getDate() - 6)
  const firstDay = calendarDayNumber(start)
  const lastDay = calendarDayNumber(end)
  const recent = sessions.filter(entry => {
    const day = calendarDayNumber(new Date(entry.date))
    return day >= firstDay && day <= lastDay
  })

  const chartDays = last7Days(stats, lang)
  const topTasks = aggregateTaskBreakdown(recent, translate(lang, 'log.noTask'), 4)
  const dates = new Intl.DateTimeFormat(localeFor(lang), { day: 'numeric', month: 'short', year: 'numeric' })
  return {
    lang,
    totalMinutes: sumMinutes(chartDays),
    chartDays,
    topTasks: includeTaskNames ? topTasks : topTasks.map((task, index) => ({
      ...task,
      name: `${statisticsCopy[lang].anonymousTask} ${formatNumber(lang, index + 1)}`,
    })),
    activeDaysCount: chartDays.filter(day => day.minutes > 0).length,
    dateRangeLabel: dates.formatRange(start, end),
  }
}

import { useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { localeFor } from '../../domain/language'
import { useI18n } from '../../lib/i18n'
import { generateHeatmap, type HeatmapDay } from '../../lib/stats'
import { formatNumber } from '../../lib/translations'
import type { Stats } from '../../types'
import { statisticsCopy } from './copy'
import { localDateValue } from './history'

interface ActivityHeatmapProps {
  stats: Stats
  onDay: (date: string) => void
}

const levels: Record<HeatmapDay['level'], string> = {
  0: 'bg-sunken text-ink-2',
  1: 'bg-[var(--ac)]/15 text-ink',
  2: 'bg-[var(--ac)]/30 text-ink',
  3: 'bg-[var(--ac-fill)] text-on-accent',
  4: 'bg-[var(--ac-strong)] text-on-accent',
}

const moves: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 7, ArrowUp: -7 }

export function ActivityHeatmap({ stats, onDay }: ActivityHeatmapProps): React.JSX.Element {
  const { t, lang } = useI18n()
  const days = useMemo(() => generateHeatmap(stats, lang, 30), [stats, lang])
  const total = days.reduce((sum, day) => sum + day.minutes, 0)
  const offset = (new Date(days[0].dateKey).getDay() + 6) % 7
  const weekdays = useMemo(() => {
    const weekday = new Intl.DateTimeFormat(localeFor(lang), { weekday: 'narrow' })
    // 1 January 2024 was a Monday, the first column in the calendar.
    return Array.from({ length: 7 }, (_, index) => weekday.format(new Date(2024, 0, index + 1)))
  }, [lang])
  const cells = useRef<Array<HTMLButtonElement | null>>([])
  const [cursor, setCursor] = useState(days.length - 1)
  const [hovered, setHovered] = useState<number | null>(null)
  const [focused, setFocused] = useState(false)
  const highlightedDay = hovered ?? (focused ? cursor : null)

  function handleKey(event: KeyboardEvent, index: number) {
    const { key } = event
    if (key !== 'Home' && key !== 'End' && !Object.hasOwn(moves, key)) return
    event.preventDefault()
    const target = key === 'Home' ? 0 : key === 'End' ? days.length - 1 : index + moves[key]
    setHovered(null)
    cells.current[target]?.focus()
  }

  return (
    <section className="flex min-w-0 flex-col rounded-panel border border-line bg-card p-4 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 className="text-lg font-medium text-ink">{t('stats.heatmapTitle')}</h2>
        <span className="tnum text-caption text-ink-2">{formatNumber(lang, total)} {t('unit.minuteShort')}</span>
      </div>
      <div
        role="group"
        aria-label={t('stats.heatmapAria', { total })}
        className="mt-4 grid flex-1 grid-cols-7 gap-1.5 sm:gap-2"
        onMouseLeave={() => setHovered(null)}
        onBlur={() => setFocused(false)}
      >
        {weekdays.map((name, index) => (
          <span key={index} aria-hidden="true" className="text-center text-xs text-ink-2">{name}</span>
        ))}
        {days.map((day, index) => {
          const date = new Date(day.dateKey)
          return (
            <button
              type="button"
              key={day.dateKey}
              ref={node => { cells.current[index] = node }}
              aria-label={t('stats.heatmapDay', { date: day.dateLabel, minutes: day.minutes })}
              aria-current={day.isToday ? 'date' : undefined}
              onMouseEnter={() => setHovered(index)}
              onFocus={() => { setCursor(index); setFocused(true) }}
              onKeyDown={event => handleKey(event, index)}
              onClick={() => onDay(localDateValue(date))}
              tabIndex={index === cursor ? 0 : -1}
              style={index === 0 ? { gridColumnStart: offset + 1 } : undefined}
              className={`tnum min-h-8 rounded-lg text-xs font-medium hover:ring-2 hover:ring-[var(--ac)] ${levels[day.level]} ${
                day.isToday ? 'ring-1 ring-[var(--ac-strong)] ring-offset-2 ring-offset-card' : ''
              }`}
            >
              {date.getDate()}
            </button>
          )
        })}
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs text-ink-2">
        <span>
          {highlightedDay === null
            ? statisticsCopy[lang].activityHint
            : t('chart.day', { day: days[highlightedDay].dateLabel, minutes: days[highlightedDay].minutes })}
        </span>
        <span className="flex items-center gap-1" aria-hidden="true">
          {t('stats.heatmapLess')}
          {Object.values(levels).map(level => <span key={level} className={`size-2.5 rounded-xs ${level}`} />)}
          {t('stats.heatmapMore')}
        </span>
      </div>
    </section>
  )
}

import { useId, useMemo, useState } from 'react'
import { useI18n } from '../../lib/i18n'
import { lastNDays, sumMinutes } from '../../lib/stats'
import { formatNumber } from '../../lib/translations'
import type { Stats } from '../../types'
import { SegmentedTabs } from '../../ui/SegmentedTabs'
import { statisticsCopy } from './copy'

type Range = '7' | '30'

function previousMinutes(stats: Stats, count: number): number {
  const date = new Date()
  date.setDate(date.getDate() - count)
  let minutes = 0
  for (let i = 0; i < count; i++) {
    minutes += Math.round(stats.history[date.toDateString()] ?? 0)
    date.setDate(date.getDate() - 1)
  }
  return minutes
}

export function WeekChart({ stats }: { stats: Stats }): React.JSX.Element {
  const { t, lang } = useI18n()
  const copy = statisticsCopy[lang]
  const [range, setRange] = useState<Range>('7')
  const descriptionId = useId()
  const days = useMemo(() => lastNDays(stats, lang, Number(range)), [stats, lang, range])
  const total = sumMinutes(days)
  const max = Math.max(...days.map(day => day.minutes), 1)
  const previous = previousMinutes(stats, days.length)
  const monthly = range === '30'
  const title = t(monthly ? 'stats.chart30Title' : 'stats.chart7Title')
  const unit = t('unit.minuteShort')

  return (
    <section className="flex min-w-0 flex-col rounded-panel border border-line bg-card p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-medium text-ink">{copy.focusTime}</h2>
        <div className="w-40 max-w-full">
          <SegmentedTabs<Range>
            tabs={[{ id: '7', label: t('stats.range7') }, { id: '30', label: t('stats.range30') }]}
            value={range}
            onChange={setRange}
            ariaLabel={copy.focusTime}
          />
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <p className="tnum font-serif text-3xl text-[var(--ac-strong)]">
          {formatNumber(lang, total)} <span className="text-xl">{unit}</span>
        </p>
        <p className="text-caption text-ink-2">
          {copy.activeDays} · {days.filter(day => day.minutes > 0).length}/{range}
        </p>
      </div>
      <div
        role="img"
        aria-label={`${title} · ${formatNumber(lang, total)} ${unit}`}
        aria-describedby={descriptionId}
        className="relative mt-8 flex min-h-32 flex-1 items-end justify-between border-y border-dashed border-line"
      >
        <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-line" />
        {days.map((day, index) => (
          <div
            key={day.label}
            className="relative flex min-w-0 flex-1 items-end justify-center self-stretch"
            title={t('chart.day', { day: day.label, minutes: day.minutes })}
          >
            <div
              className={`chart-bar relative rounded-t-md ${monthly ? 'w-2/3 max-w-3' : 'w-3/5 max-w-12'} ${
                !day.minutes ? 'bg-line' : day.isToday ? 'bg-[var(--ac-fill)]' : 'bg-[var(--ac)]/55'
              }`}
              style={{ height: `max(${day.minutes ? 4 : 2}px, ${day.minutes / max * 100}%)`, animationDelay: `${Math.min(index * 8, 120)}ms` }}
            >
              {!monthly && (
                <span className="tnum absolute bottom-full left-1/2 mb-1 -translate-x-1/2 whitespace-nowrap text-[11px] font-medium text-ink-2 sm:text-xs">
                  {formatNumber(lang, day.minutes)}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
      <span id={descriptionId} className="sr-only">
        {days.map(day => t('chart.day', { day: day.label, minutes: day.minutes })).join(', ')}
      </span>
      <div aria-hidden="true" className="mt-2 flex justify-between text-xs text-ink-2">
        {(monthly ? [days[0], days[14], days[29]] : days).map(day => (
          <span key={day.label} className={`${monthly ? '' : 'min-w-0 flex-1 text-center'} ${day.isToday ? 'font-semibold text-ink' : ''}`}>
            {day.label}
          </span>
        ))}
      </div>
      <p className="mt-5 text-caption text-ink-2">
        {copy.previousPeriod} · {formatNumber(lang, previous)} {unit}
      </p>
    </section>
  )
}

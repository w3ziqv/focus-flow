import type { TaskBreakdownItem } from '../../lib/stats'
import { formatNumber } from '../../lib/translations'
import { useI18n } from '../../lib/i18n'
import { statisticsCopy } from './copy'

interface TaskBreakdownProps {
  items: TaskBreakdownItem[]
}

export function TaskBreakdown({ items }: TaskBreakdownProps): React.JSX.Element {
  const { t, lang } = useI18n()

  return (
    <section className="min-w-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 className="text-lg font-medium text-ink">{t('stats.tasksTitle')}</h2>
        <span className="text-caption text-ink-2">{statisticsCopy[lang].allSessions}</span>
      </div>
      {items.length === 0 && <p className="mt-4 text-body-sm text-ink-2">{t('stats.tasksEmpty')}</p>}
      <ol className="mt-4 space-y-3">
        {items.map(item => (
          <li key={item.name} className="space-y-1.5">
            <div className="flex items-center justify-between gap-3 text-body-sm">
              <span className="truncate font-medium text-ink" title={item.name}>{item.name}</span>
              <span className="tnum text-right text-caption text-ink-2">
                <span className="text-ink">{formatNumber(lang, item.minutes)} {t('unit.minuteShort')}</span>
                {' · '}{formatNumber(lang, item.percentage)}%
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-sunken">
              <div
                className="h-full rounded-full bg-[var(--ac)] transition-[width] duration-300"
                style={{ width: `${Math.max(0, Math.min(100, item.percentage))}%` }}
              />
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}

import { useMemo } from 'react'
import { Clock, Sunrise, Timer } from 'lucide-react'
import { calculateInsights, type TimeOfDay } from '../../lib/stats'
import { formatNumber, type TranslationKey } from '../../lib/translations'
import { useI18n } from '../../lib/i18n'
import type { SessionLogEntry } from '../../types'
import { statisticsCopy } from './copy'

const TIME_LABEL_KEYS: Record<TimeOfDay, TranslationKey> = {
  morning: 'stats.timeMorning',
  afternoon: 'stats.timeAfternoon',
  evening: 'stats.timeEvening',
  night: 'stats.timeNight',
}

export function ProductivityInsights({ sessions }: { sessions: SessionLogEntry[] }): React.JSX.Element | null {
  const { t, lang } = useI18n()
  const insights = useMemo(() => calculateInsights(sessions), [sessions])
  if (!insights.totalSessions) return null

  const total = sessions.reduce((sum, entry) => sum + entry.minutes, 0)
  const average = Math.round(total / insights.totalSessions)
  const metrics = [
    { icon: Clock, label: t('stats.avgDaily'), value: t('stats.avgDailyDesc', { minutes: insights.avgMinutesPerActiveDay }) },
    { icon: Timer, label: statisticsCopy[lang].perSession, value: `${formatNumber(lang, average)} ${t('unit.minuteShort')}` },
    { icon: Sunrise, label: t('stats.peakTime'), value: insights.peakTime && t(TIME_LABEL_KEYS[insights.peakTime]) },
  ]

  return (
    <section className="min-w-0 border-t border-line pt-5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
      <h2 className="text-lg font-medium text-ink">{t('stats.insightsTitle')}</h2>
      <dl className="mt-4 grid gap-4">
        {metrics.map(({ icon: Icon, label, value }) => (
          <div key={label} className="grid grid-cols-[auto_1fr] items-center gap-x-3">
            <dt className="contents">
              <span className="row-span-2 grid size-10 place-items-center rounded-full bg-[var(--ac-soft)] text-[var(--ac-strong)]">
                <Icon size={18} aria-hidden="true" />
              </span>
              <span className="text-caption text-ink-2">{label}</span>
            </dt>
            <dd className="text-body-sm font-medium text-ink">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

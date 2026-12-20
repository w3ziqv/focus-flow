import { useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react'
import { ArrowDown } from 'lucide-react'
import { useI18n } from '../../lib/i18n'
import { groupByDay } from '../../lib/sessions'
import { formatNumber } from '../../lib/translations'
import type { SessionLogEntry } from '../../types'
import { PillButton } from '../../ui/PillButton'
import { statisticsCopy } from './copy'
import { filterSessions, type HistoryFilters } from './history'
import { SearchFilterWell } from './SearchFilterWell'
import { SessionRow } from './SessionRow'

const PAGE_SIZE = 50

export interface HistoryHandle {
  focus: (date?: string) => void
}

interface SessionHistoryProps {
  ref: Ref<HistoryHandle>
  sessions: SessionLogEntry[]
  onRename: (id: string, value: string) => void
  onDelete: (id: string) => void
}

export function SessionHistory({ ref, sessions, onRename, onDelete }: SessionHistoryProps): React.JSX.Element {
  const { lang, t } = useI18n()
  const heading = useRef<HTMLHeadingElement>(null)
  const [filters, setFilters] = useState<HistoryFilters>({ query: '', date: '' })
  const [limit, setLimit] = useState(PAGE_SIZE)
  const filtered = useMemo(() => filterSessions(sessions, filters), [sessions, filters])
  const minutes = useMemo(() => filtered.reduce((sum, entry) => sum + entry.minutes, 0), [filtered])
  const days = useMemo(() => groupByDay(filtered.slice(0, limit), lang), [filtered, lang, limit])
  const hasFilters = Boolean(filters.query.trim() || filters.date)

  function changeFilters(next: HistoryFilters) {
    setFilters(next)
    setLimit(PAGE_SIZE)
  }

  useImperativeHandle(ref, () => ({
    focus(date) {
      if (date) changeFilters({ query: '', date })
      heading.current?.focus({ preventScroll: true })
      heading.current?.scrollIntoView?.({ block: 'start' })
    },
  }), [])

  return (
    <section className="space-y-4" aria-label={t('log.title')}>
      <h2 ref={heading} tabIndex={-1} className="font-serif text-2xl font-medium text-ink">
        {t('log.title')}
      </h2>
      <SearchFilterWell filters={filters} onChange={changeFilters} />
      <div role="status" className="flex flex-wrap items-center justify-between gap-2 text-caption text-ink-2">
        <span>
          {hasFilters
            ? t('log.filterResults', { filtered: filtered.length, total: sessions.length })
            : t('log.totalSessions', { count: sessions.length })}
        </span>
        <span className="tnum">{formatNumber(lang, minutes)} {t('unit.minuteShort')}</span>
      </div>
      {days.length === 0 ? (
        <p className="rounded-panel border border-line bg-card px-4 py-8 text-center text-body-sm text-ink-2">
          {sessions.length === 0 ? statisticsCopy[lang].emptyHistory : t('log.noMatches')}
        </p>
      ) : (
        <div className="space-y-5">
          {days.map(day => (
            <section key={day.key}>
              <h3 className="border-b border-line pb-2 text-body-sm font-semibold text-ink">{day.label}</h3>
              <ul className="divide-y divide-line">
                {day.entries.map(entry => (
                  <SessionRow key={entry.id} entry={entry} onRename={onRename} onDelete={onDelete} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
      {filtered.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-caption text-ink-2">
            {t('log.shown', { shown: Math.min(limit, filtered.length), total: filtered.length })}
          </p>
          {limit < filtered.length && (
            <PillButton onClick={() => setLimit(count => count + PAGE_SIZE)}>
              <ArrowDown size={16} aria-hidden="true" />
              {t('log.showMore')}
            </PillButton>
          )}
        </div>
      )}
    </section>
  )
}

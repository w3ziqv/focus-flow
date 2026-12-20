import { Search, X } from 'lucide-react'
import { useI18n } from '../../lib/i18n'
import type { HistoryFilters } from './history'

interface SearchFilterWellProps {
  filters: HistoryFilters
  onChange: (filters: HistoryFilters) => void
}

const field = 'min-h-target min-w-0 rounded-control border border-line bg-card py-2 text-base text-ink focus:border-[var(--ac)] sm:text-body-sm'

export function SearchFilterWell({ filters, onChange }: SearchFilterWellProps): React.JSX.Element {
  const { t } = useI18n()
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="relative min-w-0 basis-full sm:flex-1">
        <span className="sr-only">{t('log.searchPlaceholder')}</span>
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-2"
          aria-hidden="true"
        />
        <input
          type="search"
          value={filters.query}
          placeholder={t('log.searchPlaceholder')}
          onChange={event => onChange({ ...filters, query: event.target.value })}
          className={`${field} w-full pr-3 pl-10 placeholder:text-ink-2`}
        />
      </label>
      <label className="min-w-0 flex-1 sm:flex-none">
        <span className="sr-only">{t('log.dateFilter')}</span>
        <input
          type="date"
          value={filters.date}
          onChange={event => onChange({ ...filters, date: event.target.value })}
          className={`${field} w-full px-3`}
        />
      </label>
      {(filters.query || filters.date) && (
        <button
          type="button"
          aria-label={t('log.clearFilter')}
          title={t('log.clearFilter')}
          onClick={() => onChange({ query: '', date: '' })}
          className="inline-flex min-h-target min-w-target items-center justify-center gap-2 rounded-control text-body-sm font-medium text-ink-2 hover:bg-sunken md:px-3"
        >
          <X size={16} aria-hidden="true" />
          <span className="hidden md:inline">{t('log.clearFilter')}</span>
        </button>
      )}
    </div>
  )
}

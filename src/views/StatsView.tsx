import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, CalendarDays, Clock3, Play, Share2, Sun, Zap } from 'lucide-react'
import type { Lang, StatsV2 } from '../types'
import { useI18n } from '../lib/i18n'
import { loadSessions } from '../lib/sessions'
import { loadLastSyncedProjectId, loadLastSyncedUid, updateSessionTask } from '../lib/storage'
import { aggregateTaskBreakdown, deleteSessionWithStats } from '../lib/stats'
import { StatCard } from '../features/statistics/StatCard'
import { WeekChart } from '../features/statistics/WeekChart'
import { ActivityHeatmap } from '../features/statistics/ActivityHeatmap'
import { TaskBreakdown } from '../features/statistics/TaskBreakdown'
import { ProductivityInsights } from '../features/statistics/ProductivityInsights'
import { ZenMilestones } from '../features/statistics/ZenMilestones'
import { SessionHistory, type HistoryHandle } from '../features/statistics/SessionHistory'
import { ExportCardModal } from '../features/statistics/ExportCardModal'
import { statisticsCopy } from '../features/statistics/copy'
import { PillButton } from '../ui/PillButton'
import '../features/statistics/statistics.css'

interface StatsViewProps {
  stats: StatsV2
  lang: Lang
  onStartSession?: () => void
  onStatsChange?: (next: StatsV2) => void
}

function historyOwner(): string {
  return JSON.stringify([loadLastSyncedProjectId(), loadLastSyncedUid()])
}

export function StatsView({ stats: propStats, lang, onStatsChange, onStartSession }: StatsViewProps): React.JSX.Element {
  const { t } = useI18n()
  const copy = statisticsCopy[lang]
  const [sessions, setSessions] = useState(loadSessions)
  const [owner, setOwner] = useState(historyOwner)
  const [exportOpen, setExportOpen] = useState(false)
  const [localEdit, setLocalEdit] = useState<{ source: StatsV2; next: StatsV2 } | null>(null)
  const stats = localEdit?.source === propStats ? localEdit.next : propStats
  const history = useRef<HistoryHandle>(null)

  useEffect(() => {
    const refresh = (event: Event) => {
      const key = event instanceof StorageEvent ? event.key : (event as CustomEvent<string>).detail
      const isHistory = key === 'ff2_sessions' || key === null
      if (!isHistory && key !== 'ff2_last_synced_uid' && key !== 'ff2_last_synced_project_id'
        && event.type !== 'focus-flow:sync-state') return

      const currentOwner = historyOwner()
      if (currentOwner !== owner) {
        // Drafts, filters and permission to show task names belong to one account.
        setOwner(currentOwner)
        setExportOpen(false)
      }
      if (isHistory || currentOwner !== owner) {
        setSessions(loadSessions())
        setLocalEdit(null)
      }
    }
    window.addEventListener('focus-flow:storage', refresh)
    window.addEventListener('focus-flow:sync-state', refresh)
    window.addEventListener('storage', refresh)
    return () => {
      window.removeEventListener('focus-flow:storage', refresh)
      window.removeEventListener('focus-flow:sync-state', refresh)
      window.removeEventListener('storage', refresh)
    }
  }, [owner])

  const tasks = useMemo(() => aggregateTaskBreakdown(sessions, t('log.noTask')), [sessions, t])

  function removeSession(id: string) {
    if (!window.confirm(t('log.deleteConfirm'))) return
    const result = deleteSessionWithStats(id)
    setSessions(result.sessions)
    if (!result.deleted) return
    if (onStatsChange) onStatsChange(result.stats)
    else setLocalEdit({ source: propStats, next: result.stats })
  }

  // Aggregates can outlive the capped session log or come from a legacy backup.
  const hasRecordedFocus = stats.minutes > 0 || sessions.length > 0

  return (
    <div className="mx-auto w-full max-w-[1100px] space-y-6 px-4 pt-5 pb-12 md:space-y-8 md:pt-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-serif text-[clamp(2rem,4vw,2.75rem)] font-medium tracking-[-.035em] text-ink">
          {t('stats.view')}
        </h1>
        {hasRecordedFocus && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => history.current?.focus()}
              aria-label={t('log.title')}
              title={t('log.title')}
              className="flex min-h-target min-w-target items-center justify-center gap-2 rounded-control text-body-sm font-medium text-ink-2 hover:bg-sunken sm:px-3"
            >
              <ArrowDown size={16} aria-hidden="true" />
              <span className="hidden sm:inline">{t('log.title')}</span>
            </button>
            <PillButton
              variant="secondary"
              onClick={() => setExportOpen(true)}
              aria-label={t('stats.exportCard')}
              title={t('stats.exportCard')}
              className="max-sm:size-target max-sm:p-0!"
            >
              <Share2 size={16} aria-hidden="true" />
              <span className="hidden sm:inline">{t('stats.exportCard')}</span>
            </PillButton>
          </div>
        )}
      </div>

      {!hasRecordedFocus ? (
        <section className="stats-empty" aria-labelledby="stats-empty-title">
          <div className="stats-empty-art" aria-hidden="true" />
          <div>
            <h2 id="stats-empty-title" className="font-serif text-2xl font-medium text-ink sm:text-3xl">
              {t('stats.emptyTitle')}
            </h2>
            <p className="mt-3 max-w-[40ch] text-base leading-relaxed text-ink-2">{t('stats.emptyDescription')}</p>
            {onStartSession && (
              <PillButton variant="primary" className="mt-6" onClick={onStartSession}>
                <Play size={16} aria-hidden="true" />
                {t('stats.begin')}
              </PillButton>
            )}
          </div>
        </section>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-6 border-y border-line py-5 sm:grid-cols-4">
            <StatCard value={stats.today} label={copy.today} icon={Sun} />
            <StatCard value={stats.week} label={copy.thisWeek} icon={CalendarDays} />
            <StatCard value={stats.streak} label={copy.streak} icon={Zap} />
            <StatCard value={stats.minutes} label={copy.totalMinutes} icon={Clock3} />
          </dl>

          <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
            <WeekChart stats={stats} />
            <ActivityHeatmap stats={stats} onDay={date => history.current?.focus(date)} />
          </div>

          {sessions.length > 0 && (
            <div className="grid gap-6 rounded-panel border border-line bg-card p-4 sm:p-6 lg:grid-cols-[1.4fr_1fr]">
              <TaskBreakdown items={tasks} />
              <ProductivityInsights sessions={sessions} />
            </div>
          )}

          <SessionHistory
            ref={history}
            key={owner}
            sessions={sessions}
            onRename={(id, value) => setSessions(updateSessionTask(id, value))}
            onDelete={removeSession}
          />

          <details className="rounded-panel border border-line bg-card px-5 py-3">
            <summary className="min-h-target cursor-pointer content-center font-medium text-ink">
              {t('milestones.title')}
            </summary>
            <ZenMilestones stats={stats} sessions={sessions} />
          </details>

          {exportOpen && (
            <ExportCardModal stats={stats} sessions={sessions} onClose={() => setExportOpen(false)} />
          )}
        </>
      )}
    </div>
  )
}

const MemoizedStatsView: React.NamedExoticComponent<StatsViewProps> = memo(StatsView)
export default MemoizedStatsView

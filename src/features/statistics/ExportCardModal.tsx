import { useEffect, useMemo, useState } from 'react'
import { Download, Copy } from 'lucide-react'
import { useI18n } from '../../lib/i18n'
import { Modal } from '../../ui/Modal'
import { PillButton } from '../../ui/PillButton'
import { Switch } from '../../ui/Switch'
import type { SessionLogEntry, Stats } from '../../types'
import { downloadWeeklyCard, copyWeeklyCardToClipboard, generateWeeklyCardBlob, type WeeklyCardData } from '../../lib/cardExport'
import { statisticsCopy } from './copy'
import { weeklySummary } from './history'

interface ExportCardModalProps {
  stats: Stats
  sessions: SessionLogEntry[]
  onClose: () => void
}

interface Preview {
  data: WeeklyCardData
  image: { url: string; blob: Blob } | null
}

function usePreview(data: WeeklyCardData): Preview | null {
  const [preview, setPreview] = useState<Preview | null>(null)
  useEffect(() => {
    let cancelled = false
    let url: string | undefined
    void generateWeeklyCardBlob(data).then(blob => {
      if (cancelled) return
      url = URL.createObjectURL(blob)
      setPreview({ data, image: { url, blob } })
    }).catch(() => {
      if (!cancelled) setPreview({ data, image: null })
    })
    return () => {
      cancelled = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [data])
  // A change in privacy settings invalidates the old preview immediately.
  return preview?.data === data ? preview : null
}

export function ExportCardModal({ stats, sessions, onClose }: ExportCardModalProps): React.JSX.Element {
  const { t, lang } = useI18n()
  const [includeNames, setIncludeNames] = useState(false)
  const [status, setStatus] = useState<'copied' | 'downloaded' | 'failed' | 'busy' | null>(null)
  const data = useMemo(() => weeklySummary(stats, sessions, lang, includeNames), [stats, sessions, lang, includeNames])
  const preview = usePreview(data)
  const image = preview?.image
  const summary = t('card.summary', { minutes: data.totalMinutes, days: data.activeDaysCount })
  const busy = status === 'busy'

  async function save(copy: boolean) {
    if (!image) return
    setStatus('busy')
    try {
      if (copy) {
        setStatus(await copyWeeklyCardToClipboard(image.blob) ? 'copied' : 'failed')
      } else {
        await downloadWeeklyCard(image.blob)
        setStatus('downloaded')
      }
    } catch {
      setStatus('failed')
    }
  }

  return (
    <Modal open onClose={onClose} title={t('stats.exportCardTitle')} className="stats-card-dialog">
      <div className="aspect-[1200/630] overflow-hidden rounded-control border border-line bg-sunken">
        {image ? (
          <img src={image.url} alt={data.topTasks.map(task => task.name).join(', ')} />
        ) : !preview && (
          <p role="status" className="grid h-full place-items-center text-caption text-ink-2">{t('stats.exportCardGenerating')}</p>
        )}
      </div>
      <p className="mt-4 text-caption text-ink-2">{data.dateRangeLabel} · {summary}</p>
      {data.topTasks.length > 0 && (
        <Switch
          checked={includeNames}
          disabled={busy}
          label={statisticsCopy[lang].includeNames}
          onChange={next => { setIncludeNames(next); setStatus(null) }}
        />
      )}
      {(status === 'failed' || preview?.image === null) && <p role="alert" className="text-body-sm text-ink">{t('stats.cardError')}</p>}
      {(status === 'copied' || status === 'downloaded') && (
        <p role="status" className="text-body-sm text-[var(--ac-strong)]">
          {t(status === 'copied' ? 'stats.cardCopied' : 'stats.cardDownloaded')}
        </p>
      )}
      <div className="mt-5 flex flex-wrap justify-end gap-3">
        <PillButton variant="secondary" onClick={() => void save(true)} disabled={!image || busy}>
          <Copy size={16} aria-hidden="true" />
          {t('stats.exportCardClipboard')}
        </PillButton>
        <PillButton variant="primary" onClick={() => void save(false)} disabled={!image || busy}>
          <Download size={16} aria-hidden="true" />
          {t('stats.exportCardDownload')}
        </PillButton>
      </div>
    </Modal>
  )
}

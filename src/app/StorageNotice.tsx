import { useEffect, useState } from 'react'
import { useI18n } from '../lib/i18n'
import { detectPlatform } from '../lib/platform'

export function StorageNotice(): React.JSX.Element | null {
  const { t } = useI18n()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (detectPlatform() === 'tauri') return
    const notify = (event: Event) => {
      if ((event as CustomEvent<unknown>).detail === 'history-write-failed') setFailed(true)
    }
    window.addEventListener('focus-flow:persistence', notify)
    return () => window.removeEventListener('focus-flow:persistence', notify)
  }, [])
  if (!failed) return null
  return (
    <div role="alert" className="safe-notice fixed left-4 z-50 max-w-sm rounded-panel border border-line bg-card p-4 text-body-sm shadow-whisper">
      <p>{t('history.saveError')}</p>
      <button className="min-h-target font-medium text-accent-strong" type="button" onClick={() => setFailed(false)}>
        {t('wakeDismiss')}
      </button>
    </div>
  )
}

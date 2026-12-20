import { memo } from 'react'
import { Download, Settings } from 'lucide-react'
import { useI18n } from '../lib/i18n'
import { SyncStatusIndicator } from '../features/sync/SyncStatusIndicator'
import { NavPill } from './NavPill'
import { OnboardingButton } from './OnboardingButton'
import type { View } from './useViewNavigation'

interface Props {
  view: View
  onView: (view: View) => void
  onOpenSettings: () => void
  onOpenCloud: () => void
  onOpenData: () => void
  onOpenTour: () => void
}

/** Stable commands and status, independent of timer ticks. */
export const AppHeader: React.NamedExoticComponent<Props> = memo(function AppHeader(props: Props): React.JSX.Element {
  const { t } = useI18n()
  return (
    <header className="app-header">
      <span className="app-brand font-serif">
        <svg width="36" height="36" viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <circle cx="18" cy="18" r="16" fill="currentColor" />
          <circle cx="20" cy="13" r="5" fill="#ffc47d" />
          <path d="M5 19q5-6 13-1t13-1M7 23q5-5 11-1t11-1M11 26q3-2 7 0t7 0" stroke="var(--color-on-accent)" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
        {t('app.name')}
      </span>
      <NavPill view={props.view} onView={props.onView} />
      <div className="app-utilities">
        <SyncStatusIndicator onClick={props.onOpenCloud} className="app-sync" />
        <button type="button" onClick={props.onOpenData} title={t('data.export')} aria-label={t('data.export')}>
          <Download size={18} aria-hidden="true" />
        </button>
        <OnboardingButton onClick={props.onOpenTour} />
        <button type="button" onClick={props.onOpenSettings} title={t('settings.app')} aria-label={t('settings.app')}>
          <Settings size={19} aria-hidden="true" />
        </button>
      </div>
    </header>
  )
})

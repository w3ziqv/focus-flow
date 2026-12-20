import type { ReactNode } from 'react'
import {
  Bell, ChevronRight, Cloud, Download, Globe, Keyboard, Link2, Monitor, Palette,
  Radio, Volume2, type LucideIcon,
} from 'lucide-react'
import { LANGUAGE_META } from '../../domain/language'
import { useI18n } from '../../lib/i18n'
import type { Platform } from '../../lib/platform'
import { THEME_TOKENS } from '../../lib/theme'
import type { TranslationKey } from '../../lib/translations'
import { DEFAULT_SHORTCUTS, type InterfacePrefs, type Theme } from '../../types'
import type { SettingsSection } from './AppSettingsModal'

const platformLabels = {
  tauri: 'platform.tauri',
  electron: 'platform.electron',
  pwa: 'platform.pwa',
  browser: 'platform.browser',
} as const

interface RowProps {
  section?: SettingsSection
  icon: LucideIcon
  title: string
  description?: string
  trailing?: ReactNode
  onClick: () => void
}

function Row({ section, icon: Icon, title, description, trailing, onClick }: RowProps): React.JSX.Element {
  return (
    <button type="button" className="settings-row" data-settings={section} onClick={onClick}>
      <Icon size={18} strokeWidth={1.7} className="settings-row-icon" aria-hidden="true" />
      <span className="min-w-0 grow">
        <span className="block">{title}</span>
        {description && <span className="settings-row-description">{description}</span>}
      </span>
      {trailing}
      <ChevronRight className="shrink-0 text-ink-2" size={15} aria-hidden="true" />
    </button>
  )
}

interface Props {
  platform: Platform
  theme: Theme
  interfacePrefs: InterfacePrefs
  permissionLabel: string
  webhookEnabled: boolean
  showAdvanced: boolean
  navigate: (section: SettingsSection) => void
  onOpenShortcuts?: () => void
  onOpenCloudSync?: () => void
}

export function SettingsOverview({
  platform, theme, interfacePrefs, permissionLabel, webhookEnabled, showAdvanced, navigate, onOpenShortcuts, onOpenCloudSync,
}: Props): React.JSX.Element {
  const { t, lang } = useI18n()
  const colors = THEME_TOKENS[theme]
  const shortcut = (interfacePrefs.shortcuts ?? DEFAULT_SHORTCUTS).openSettings
  const desktop = platform === 'tauri'

  return (
    <div className="settings-overview settings-groups">
      <section>
        <h3 className="settings-label">{t('settings.appearance')}</h3>
        <div className="settings-appearance">
          <Row
            section="theme"
            icon={Palette}
            title={t('settings.theme')}
            description={t(colors.nameKey as TranslationKey)}
            onClick={() => navigate('theme')}
          />
          <Row
            section="language"
            icon={Globe}
            title={t('settings.language')}
            description={LANGUAGE_META[lang].name}
            onClick={() => navigate('language')}
          />
        </div>
      </section>
      <section>
        <h3 className="settings-label">{t('settings.comfort')}</h3>
        <div className="settings-group-rows">
          <Row section="a11y" icon={Volume2} title={t('a11y.title')} onClick={() => navigate('a11y')} />
          <Row
            section="shortcuts"
            icon={Keyboard}
            title={t('shortcuts.title')}
            trailing={<kbd>{shortcut === ' ' ? t('shortcuts.space') : shortcut.toUpperCase()}</kbd>}
            onClick={onOpenShortcuts ?? (() => navigate('shortcuts'))}
          />
          <Row
            section="notifications"
            icon={Bell}
            title={t('settings.notifications')}
            trailing={<span className="text-caption text-ink-2">{permissionLabel}</span>}
            onClick={() => navigate('notifications')}
          />
        </div>
      </section>
      <section>
        <h3 className="settings-label">{t('settings.storage')}</h3>
        <div className="settings-group-rows">
          {onOpenCloudSync && (
            <Row icon={Cloud} title={t('sync.title')} description={t('settings.syncSummary')} onClick={onOpenCloudSync} />
          )}
          <Row
            section="data"
            icon={Download}
            title={t('data.title')}
            description={t('settings.dataSummary')}
            onClick={() => navigate('data')}
          />
          {desktop && (
            <Row
              section="desktop"
              icon={Monitor}
              title={t('desktop.title')}
              description={t('desktop.summary')}
              onClick={() => navigate('desktop')}
            />
          )}
        </div>
      </section>
      <details className="settings-advanced" open={showAdvanced}>
        <summary>{t('settings.advanced')}</summary>
        <div className="settings-group-rows">
          {desktop && (
            <Row section="peer" icon={Link2} title={t('peer.title')} description={t('peer.summary')} onClick={() => navigate('peer')} />
          )}
          <Row
            section="webhook"
            icon={Radio}
            title={t('webhookTitle')}
            description={webhookEnabled ? t('webhook.active') : undefined}
            onClick={() => navigate('webhook')}
          />
        </div>
      </details>
      <div className="settings-footer">
        <span>Focus Flow {__APP_VERSION__}</span>
        <span>{t(platformLabels[platform])}</span>
      </div>
    </div>
  )
}

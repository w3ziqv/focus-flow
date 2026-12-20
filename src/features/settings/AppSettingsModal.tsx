import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ChevronLeft } from 'lucide-react'
import type { InterfacePrefs, Theme } from '../../types'
import { useI18n } from '../../lib/i18n'
import { getNotificationPermission } from '../../lib/notifications'
import { detectPlatform } from '../../lib/platform'
import { loadWebhookSettings } from '../../lib/storage'
import { Modal } from '../../ui/Modal'
import { MotionSurface } from '../../ui/motion/MotionSurface'
import { PillButton } from '../../ui/PillButton'
import { LanguageSettings, ThemeSettings } from './AppearanceSettings'
import { BackupSettings } from './BackupSettings'
import { useBackupActions } from './useBackupActions'
import { AccessibilitySettings, NotificationSettings } from './ComfortSettings'
import { SettingsOverview } from './SettingsOverview'
import { ShortcutList } from './ShortcutList'
import { WebhookSettings } from './WebhookSettings'
import './settings.css'

const DesktopSettings = lazy(() => import('../desktop/DesktopSettings'))

const titles = {
  main: 'settings.appTitle',
  theme: 'settings.theme',
  language: 'settings.language',
  a11y: 'a11y.title',
  shortcuts: 'shortcuts.title',
  data: 'data.title',
  webhook: 'webhookTitle',
  notifications: 'settings.notifications',
  desktop: 'desktop.title',
  peer: 'peer.title',
} as const

export type SettingsSection = keyof typeof titles

interface AppSettingsModalProps {
  open: boolean
  theme: Theme
  onTheme: (theme: Theme) => void
  interfacePrefs: InterfacePrefs
  onInterfaceChange: (patch: Partial<InterfacePrefs>) => void
  onClose: () => void
  onOpenShortcuts?: () => void
  onOpenCloudSync?: () => void
  onImportSuccess?: () => void
  initialSection?: SettingsSection
}

interface Navigation {
  section: SettingsSection
  previous?: SettingsSection
}

export function AppSettingsModal({ open, ...props }: AppSettingsModalProps): React.JSX.Element | null {
  return open ? <SettingsPanel {...props} /> : null
}

function SettingsPanel({
  theme, onTheme, interfacePrefs, onInterfaceChange, onClose, onOpenShortcuts,
  onOpenCloudSync, onImportSuccess, initialSection = 'main',
}: Omit<AppSettingsModalProps, 'open'>): React.JSX.Element {
  const { t } = useI18n()
  const [{ section, previous }, setNavigation] = useState<Navigation>({ section: initialSection })
  const navigate = (next: SettingsSection) => setNavigation({ section: next, previous: section })
  const content = useRef<HTMLDivElement>(null)
  const [webhook, setWebhook] = useState(loadWebhookSettings)
  const [permission, setPermission] = useState(getNotificationPermission)
  const backup = useBackupActions(onImportSuccess)
  const platform = detectPlatform()
  const permissionLabel = t(permission === 'unsupported' ? 'perms.default' : `perms.${permission}`)

  useEffect(() => {
    const refresh = () => setPermission(getNotificationPermission())
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [])

  // MotionSurface keeps a non-interactive snapshot next to the live content.
  // Limit focus restoration to controls in the new section.
  useLayoutEffect(() => {
    if (!previous || !content.current) return
    const returning = section === 'main'
    const selector = returning ? `[data-settings="${previous}"]` : '.settings-subview-back'
    const target = content.current.querySelector<HTMLButtonElement>(selector)
    const panel = content.current.closest('[role="dialog"]')
    if (!returning && panel) panel.scrollTop = 0
    target?.focus({ preventScroll: !returning })
  }, [previous, section])

  return (
    <Modal open onClose={onClose} title={t(titles[section])} className="settings-dialog settings-panel">
      <MotionSurface value={section} direction={section === 'main' ? 'backward' : 'forward'} resize>
        <div ref={content}>
          {section !== 'main' && (
            <button type="button" onClick={() => navigate('main')} className="settings-subview-back">
              <ChevronLeft size={16} aria-hidden="true" />
              {t('common.back')}
            </button>
          )}
          {section === 'main' && (
            <SettingsOverview
              platform={platform}
              theme={theme}
              interfacePrefs={interfacePrefs}
              permissionLabel={permissionLabel}
              webhookEnabled={webhook.enabled}
              showAdvanced={previous === 'peer' || previous === 'webhook'}
              navigate={navigate}
              onOpenShortcuts={onOpenShortcuts}
              onOpenCloudSync={onOpenCloudSync}
            />
          )}
          {section === 'theme' && (
            <ThemeSettings
              theme={theme}
              onTheme={onTheme}
              landscape={interfacePrefs.landscape !== false}
              onLandscape={landscape => onInterfaceChange({ landscape })}
            />
          )}
          {section === 'language' && <LanguageSettings />}
          {section === 'a11y' && <AccessibilitySettings prefs={interfacePrefs} update={onInterfaceChange} />}
          {section === 'shortcuts' && (
            <>
              <ShortcutList shortcuts={interfacePrefs.shortcuts} />
              {onOpenShortcuts && (
                <PillButton className="mt-4 w-full" onClick={onOpenShortcuts}>{t('shortcuts.openButton')}</PillButton>
              )}
            </>
          )}
          {section === 'data' && <BackupSettings {...backup} />}
          {section === 'webhook' && <WebhookSettings value={webhook} onChange={setWebhook} />}
          {section === 'notifications' && (
            <NotificationSettings permission={permission} label={permissionLabel} update={setPermission} />
          )}
          {platform === 'tauri' && (section === 'desktop' || section === 'peer') && (
            <Suspense fallback={<p role="status">{t('common.loading')}</p>}>
              <DesktopSettings section={section} />
            </Suspense>
          )}
        </div>
      </MotionSurface>
    </Modal>
  )
}

import { useState } from 'react'
import { Volume2 } from 'lucide-react'
import { useI18n } from '../../lib/i18n'
import { speakNarration } from '../../lib/speech'
import { DEFAULT_NARRATION, type InterfacePrefs, type NarrationVerbosity } from '../../types'
import { PillButton } from '../../ui/PillButton'
import { SegmentedTabs } from '../../ui/SegmentedTabs'
import { Switch } from '../../ui/Switch'
import { getNotificationPermission, requestNotificationPermission, type NotificationPermissionState } from '../../lib/notifications'
import { settingsCopy } from './copy'

interface AccessibilityProps {
  prefs: InterfacePrefs
  update: (patch: Partial<InterfacePrefs>) => void
}

function VoiceTest(): React.JSX.Element {
  const { t, lang } = useI18n()
  const [status, setStatus] = useState<'idle' | 'testing' | 'success' | 'no-voices'>('idle')
  function testVoice() {
    setStatus('testing')
    speakNarration(
      t('narration.testPhrase'), lang, true,
      () => setStatus('success'),
      () => setStatus('no-voices'),
    )
  }
  return (
    <div className="rounded-control bg-sunken p-3">
      <div className="flex flex-wrap items-center gap-3">
        <p className="flex-[1_1_10rem] text-body-sm text-ink-2">{t('narration.voiceAlertsDesc')}</p>
        <button
          type="button"
          onClick={testVoice}
          disabled={status === 'testing'}
          className="inline-flex min-h-target items-center gap-2 rounded-control border border-line bg-elevated px-3 text-caption"
        >
          <Volume2 size={15} aria-hidden="true" />
          {status === 'testing' ? t('narration.testing') : t('narration.testVoice')}
        </button>
      </div>
      {status === 'success' && <p role="status" className="settings-success">{t('narration.testSuccess')}</p>}
      {status === 'no-voices' && <p role="alert" className="settings-error">{t('narration.noVoices')}</p>}
    </div>
  )
}

export function AccessibilitySettings({ prefs, update }: AccessibilityProps): React.JSX.Element {
  const { t } = useI18n()
  const narration = prefs.narration ?? DEFAULT_NARRATION

  return (
    <div className="settings-groups">
      <section>
        <h3 className="settings-label">{t('interface.title')}</h3>
        <div className="settings-switches">
          <Switch
            checked={prefs.reduceMotion}
            onChange={reduceMotion => update({ reduceMotion })}
            label={t('interface.reduceMotion')}
          />
          <Switch
            checked={prefs.showGreeting}
            onChange={showGreeting => update({ showGreeting })}
            label={t('interface.showGreeting')}
          />
        </div>
      </section>
      <section className="settings-narration">
        <h3 className="settings-label">{t('narration.verbosity')}</h3>
        <SegmentedTabs<NarrationVerbosity>
          tabs={[
            { id: 'minimal', label: t('narration.minimal') },
            { id: 'standard', label: t('narration.standard') },
            { id: 'detailed', label: t('narration.detailed') },
          ]}
          value={narration.verbosity}
          onChange={verbosity => update({ narration: { ...narration, verbosity } })}
          ariaLabel={t('narration.verbosity')}
        />
      </section>
      <div className="settings-switches">
        <Switch
          checked={narration.voiceAlertsEnabled}
          onChange={voiceAlertsEnabled => update({ narration: { ...narration, voiceAlertsEnabled } })}
          label={t('narration.voiceAlerts')}
        />
        {narration.voiceAlertsEnabled && <VoiceTest />}
      </div>
    </div>
  )
}

interface NotificationProps {
  label: string
  permission: NotificationPermissionState
  update: (permission: NotificationPermissionState) => void
}

export function NotificationSettings({ label, permission, update }: NotificationProps): React.JSX.Element {
  const { t, lang } = useI18n()
  const [pending, setPending] = useState(false)
  const request = async () => {
    setPending(true)
    try {
      update(await requestNotificationPermission())
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="settings-groups">
      <div role="status" className="flex flex-wrap items-center justify-between gap-3 text-body-sm">
        {permission === 'unsupported' ? settingsCopy[lang].notificationsUnavailable : (
          <>
            <span>{t('perms.notifications')}</span>
            <span className="rounded-full bg-sunken px-3 py-1 font-medium">{label}</span>
          </>
        )}
      </div>
      {permission === 'default' && (
        <PillButton variant="primary" disabled={pending} onClick={request}>{t('perms.request')}</PillButton>
      )}
      {permission === 'denied' && (
        <>
          <p className="text-body-sm text-ink-2">{t('perms.howTo')}</p>
          <PillButton onClick={() => update(getNotificationPermission())}>{t('perms.recheck')}</PillButton>
        </>
      )}
    </div>
  )
}

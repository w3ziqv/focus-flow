import { useRef, useState } from 'react'
import { useI18n } from '../../lib/i18n'
import { saveWebhookSettings } from '../../lib/storage'
import { testWebhook, type WebhookSettings as WebhookPrefs } from '../../lib/webhook'
import { PillButton } from '../../ui/PillButton'
import { Switch } from '../../ui/Switch'
import { settingsCopy } from './copy'

interface Props {
  value: WebhookPrefs
  onChange: (value: WebhookPrefs) => void
}

export function WebhookSettings({ value, onChange }: Props): React.JSX.Element {
  const { t, lang } = useI18n()
  const [status, setStatus] = useState<'idle' | 'testing' | 'success' | 'error'>('idle')
  const revision = useRef(0)

  function update(patch: Partial<WebhookPrefs>) {
    ++revision.current
    setStatus('idle')
    const next = { ...value, ...patch }
    saveWebhookSettings(next)
    onChange(next)
  }

  async function sendTest() {
    const request = ++revision.current
    setStatus('testing')
    // An earlier URL's response must never confirm the current URL.
    try {
      const result = await testWebhook(value.url)
      if (request === revision.current) setStatus(result.success ? 'success' : 'error')
    } catch {
      if (request === revision.current) setStatus('error')
    }
  }

  return (
    <>
      <p className="settings-intro">{t('webhookDesc')} {settingsCopy[lang].webhookPrivacy}</p>
      <div className="settings-switches">
        <Switch checked={value.enabled} onChange={enabled => update({ enabled })} label={t('webhookEnabled')} />
      </div>
      <label htmlFor="webhook-url-input" className="mt-4 block text-body-sm font-medium">{t('webhookUrl')}</label>
      <input
        type="url"
        id="webhook-url-input"
        className="mt-2 min-h-target w-full rounded-control border border-line bg-elevated px-3 py-2 text-base"
        autoComplete="off"
        spellCheck={false}
        maxLength={2048}
        value={value.url}
        placeholder={t('webhookPlaceholder')}
        onChange={event => update({ url: event.target.value })}
      />
      <div className="settings-actions">
        <PillButton disabled={status === 'testing'} onClick={sendTest}>
          {status === 'testing' ? t('webhookTesting') : t('webhookTest')}
        </PillButton>
      </div>
      {status === 'success' && <p role="status" className="settings-success">{t('webhookSuccess')}</p>}
      {status === 'error' && <p role="alert" className="settings-error">{t('webhookError')}</p>}
    </>
  )
}

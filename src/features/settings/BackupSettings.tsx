import { useRef } from 'react'
import { Calendar, Download, FileText, Table, Upload } from 'lucide-react'
import type { BackupActions, BackupError } from './useBackupActions'
import { useI18n } from '../../lib/i18n'
import { PillButton } from '../../ui/PillButton'
import { settingsCopy } from './copy'

const historyFormats = [
  { id: 'markdown', label: 'exportMarkdown', icon: FileText },
  { id: 'csv', label: 'exportCsv', icon: Table },
  { id: 'ics', label: 'exportICal', icon: Calendar },
] as const

export function BackupSettings({ pending, result, restore, download }: BackupActions): React.JSX.Element {
  const { t, lang } = useI18n()
  const fileRef = useRef<HTMLInputElement>(null)
  const copy = settingsCopy[lang]
  const errors: Record<BackupError, string> = {
    export: copy.exportFailed,
    invalid: t('importInvalid'),
    storage: t('importStorageError'),
    size: copy.importTooLarge,
    owner: copy.accountChanged,
  }

  return (
    <>
      <p className="settings-intro">{t('data.description')}</p>
      <fieldset disabled={pending !== null} aria-busy={pending !== null} className="settings-groups">
        <PillButton variant="primary" onClick={() => download('json')}>
          <Download size={17} aria-hidden="true" />
          {pending === 'json' ? t('common.loading') : t('exportJson')}
        </PillButton>

        <section>
          <h3 className="settings-label">{t('log.title')}</h3>
          <div className="settings-group-rows">
            {historyFormats.map(({ id, label, icon: Icon }) => (
              <button type="button" className="settings-row" key={id} onClick={() => download(id)}>
                <Icon size={17} aria-hidden="true" className="settings-row-icon" />
                <span className="grow">{t(label)}</span>
                <Download size={15} aria-hidden="true" className="text-ink-2" />
              </button>
            ))}
          </div>
        </section>

        <div className="border-t border-line pt-4">
          <p className="mb-3 text-body-sm text-ink-2" id="backup-warning">{copy.restoreWarning}</p>
          <PillButton className="w-full" aria-describedby="backup-warning" onClick={() => fileRef.current?.click()}>
            <Upload size={16} aria-hidden="true" />
            {pending === 'import' ? t('common.loading') : t('data.import')}
          </PillButton>
          <input
            ref={fileRef}
            hidden
            type="file"
            accept=".json,application/json"
            data-testid="backup-file-input"
            onChange={event => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (file) void restore(file)
            }}
          />
        </div>
      </fieldset>
      {result === 'restored' && <p role="status" className="settings-success">{t('importSuccess')}</p>}
      {result && result !== 'restored' && <div role="alert" className="settings-error"><span>{errors[result]}</span></div>}
    </>
  )
}

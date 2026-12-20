import { RotateCcw } from 'lucide-react'
import { useI18n } from '../../lib/i18n'
import { DEFAULT_SHORTCUTS, type ShortcutKeymap } from '../../types'
import { Modal } from '../../ui/Modal'
import { PillButton } from '../../ui/PillButton'
import { ShortcutList } from './ShortcutList'
import './settings.css'

export interface ShortcutsModalProps {
  open: boolean
  shortcuts?: ShortcutKeymap
  onSaveShortcuts: (shortcuts: ShortcutKeymap) => void
  onClose: () => void
}

export function ShortcutsModal({
  open,
  shortcuts,
  onSaveShortcuts,
  onClose,
}: ShortcutsModalProps): React.JSX.Element {
  const { t } = useI18n()
  return (
    <Modal open={open} onClose={onClose} title={t('shortcuts.title')} className="settings-dialog">
      <p className="settings-intro">{t('shortcuts.desc')}</p>
      <ShortcutList shortcuts={shortcuts} onSave={onSaveShortcuts} />
      <div className="settings-actions">
        <button
          type="button"
          className="mr-auto inline-flex min-h-target items-center gap-2 rounded-control px-2 text-caption text-ink-2 hover:bg-sunken hover:text-ink"
          onClick={() => onSaveShortcuts({ ...DEFAULT_SHORTCUTS })}
        >
          <RotateCcw size={15} aria-hidden="true" />
          {t('shortcuts.resetDefaults')}
        </button>
        <PillButton variant="primary" onClick={onClose}>{t('common.done')}</PillButton>
      </div>
    </Modal>
  )
}

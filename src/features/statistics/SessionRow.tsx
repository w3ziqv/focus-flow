import { memo, useId, useLayoutEffect, useRef, useState } from 'react'
import { Check, Circle, CircleCheck, Pencil, Trash2, X } from 'lucide-react'
import { useI18n } from '../../lib/i18n'
import { timeLabel } from '../../lib/sessions'
import { MAX_TASK_LENGTH } from '../../lib/storage'
import { formatNumber } from '../../lib/translations'
import type { SessionLogEntry } from '../../types'
import { statisticsCopy } from './copy'

interface SessionRowProps {
  entry: SessionLogEntry
  onRename: (id: string, value: string) => void
  onDelete: (id: string) => void
}

export const SessionRow: React.NamedExoticComponent<SessionRowProps> = memo(function SessionRow({ entry, onRename, onDelete }: SessionRowProps): React.JSX.Element {
  const { t, lang } = useI18n()
  const copy = statisticsCopy[lang]
  const [draft, setDraft] = useState<string | null>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const restoreFocus = useRef(false)
  const labelId = useId()
  const editing = draft !== null
  const checklist = entry.checklist ?? []

  useLayoutEffect(() => {
    if (!editing && restoreFocus.current) {
      trigger.current?.focus({ preventScroll: true })
      restoreFocus.current = false
    }
  }, [editing])

  function finishEdit(save: boolean, returnToButton = true) {
    if (draft === null) return
    if (save && draft.trim() !== (entry.task ?? '')) onRename(entry.id, draft)
    restoreFocus.current = returnToButton
    setDraft(null)
  }

  return (
    <li className={`flex gap-2 py-3 sm:flex-row sm:items-start sm:gap-6 ${editing ? 'flex-col' : 'items-start'}`}>
      <div className="min-w-0 flex-1 self-stretch">
        {editing ? (
          <form
            className="flex items-center gap-1"
            onSubmit={event => {
              event.preventDefault()
              finishEdit(true)
            }}
            onKeyDown={event => {
              if (event.key !== 'Escape' || event.nativeEvent.isComposing) return
              event.preventDefault()
              event.stopPropagation()
              finishEdit(false)
            }}
            onBlur={event => {
              // Save on leaving the whole editor, never while tabbing between its controls.
              if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) return
              finishEdit(true, false)
            }}
          >
            <input
              autoFocus
              aria-label={t('log.editTask')}
              value={draft}
              maxLength={MAX_TASK_LENGTH}
              onFocus={event => event.currentTarget.select()}
              onKeyDown={event => {
                if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                  event.preventDefault()
                  finishEdit(true)
                }
              }}
              onChange={event => setDraft(event.currentTarget.value)}
              className="min-h-target min-w-0 flex-1 rounded-control border border-[var(--ac)] bg-elevated px-3 text-base text-ink"
            />
            <button
              type="submit"
              onMouseDown={event => event.preventDefault()}
              className="grid size-target shrink-0 place-items-center rounded-control text-[var(--ac-strong)] hover:bg-sunken"
              aria-label={t('log.saveTask')}
            >
              <Check size={17} aria-hidden="true" />
            </button>
            <button
              type="button"
              onMouseDown={event => event.preventDefault()}
              onClick={() => finishEdit(false)}
              className="grid size-target shrink-0 place-items-center rounded-control text-ink-2 hover:bg-sunken"
              aria-label={t('log.cancelEdit')}
            >
              <X size={17} aria-hidden="true" />
            </button>
          </form>
        ) : (
          <div className="flex items-center gap-1">
            <span id={labelId} className="min-w-0 text-control font-medium text-ink">
              {entry.task ?? t('log.noTask')}
            </span>
            <button
              ref={trigger}
              type="button"
              onClick={() => setDraft(entry.task ?? '')}
              className="grid size-target shrink-0 place-items-center rounded-control text-ink-2 hover:bg-sunken hover:text-ink"
              aria-label={t('log.editTask')}
              aria-describedby={labelId}
            >
              <Pencil size={14} aria-hidden="true" />
            </button>
          </div>
        )}
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-caption text-ink-2">
          <time dateTime={entry.date} className="tnum">{timeLabel(entry.date, lang)}</time>
          {checklist.length > 0 && (
            <span>{t('log.microstepsCount', {
              completed: checklist.filter(item => item.completed).length,
              total: checklist.length,
            })}</span>
          )}
        </div>
        {checklist.length > 0 && (
          <ul className="mt-2 space-y-1">
            {checklist.map(item => {
              const Marker = item.completed ? CircleCheck : Circle
              return (
                <li key={item.id} className="flex items-start gap-2 text-caption text-ink-2">
                  <Marker size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
                  <span className="sr-only">{item.completed ? copy.completed : copy.incomplete}</span>
                  <span className={item.completed ? 'line-through' : undefined}>{item.text}</span>
                </li>
              )
            })}
          </ul>
        )}
      </div>
      <div className={`flex max-w-[42%] items-center gap-1 sm:gap-4 ${editing ? 'self-end sm:self-auto' : ''}`}>
        <span className="tnum text-right text-body-sm font-medium text-[var(--ac-strong)]">
          {formatNumber(lang, entry.minutes)} {t('unit.minuteShort')}
        </span>
        <button
          type="button"
          onClick={() => onDelete(entry.id)}
          className="grid size-target shrink-0 place-items-center rounded-control text-ink-2 hover:bg-sunken hover:text-danger"
          aria-label={t('log.deleteSession')}
          aria-describedby={editing ? undefined : labelId}
        >
          <Trash2 size={16} aria-hidden="true" />
        </button>
      </div>
    </li>
  )
})

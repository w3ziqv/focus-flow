import { memo, useEffect, useRef, useState } from 'react'
import { Check, CheckCircle2, ListPlus, PencilLine, X } from 'lucide-react'
import { useI18n } from '../../lib/i18n'
import { loadPresets, MAX_CHECKLIST_ITEMS, MAX_CHECKLIST_TEXT_LENGTH, MAX_TASK_LENGTH } from '../../lib/storage'
import type { ChecklistItem, TaskPreset } from '../../types'

export interface TaskFieldProps {
  phase: 'draft' | 'running' | 'done'
  value: string
  greeting: string
  onChange: (value: string) => void
  checklist?: ChecklistItem[]
  onChecklistChange?: (checklist: ChecklistItem[]) => void
  onAddChecklistItem?: (text: string) => void
  onToggleChecklistItem?: (id: string) => void
  onRemoveChecklistItem?: (id: string) => void
  presets?: TaskPreset[]
  onSelectPreset?: (preset: TaskPreset) => void
}

export const TaskField: React.NamedExoticComponent<TaskFieldProps> = memo(function TaskField({
  phase, value, greeting, onChange, checklist: externalChecklist, onChecklistChange,
  onAddChecklistItem, onToggleChecklistItem, onRemoveChecklistItem, presets, onSelectPreset,
}: TaskFieldProps): React.JSX.Element {
  const { t } = useI18n()
  const [internalChecklist, setInternalChecklist] = useState<ChecklistItem[]>([])
  const [draft, setDraft] = useState<string | null>(null)
  const [suggestions, setSuggestions] = useState<TaskPreset[]>([])
  const editor = useRef<HTMLDivElement>(null)
  const taskInput = useRef<HTMLInputElement>(null)
  const checklist = externalChecklist ?? internalChecklist
  const update = onChecklistChange ?? setInternalChecklist
  const editable = phase === 'draft' || !value.trim()
  const showPresets = suggestions.length > 0 && !value.trim() && draft === null

  // Closing on blur moves the centered controls between pointerdown and click.
  // Wait for activation, or for keyboard focus to leave the editor via Tab.
  useEffect(() => {
    if (!showPresets) return
    const dismissOutside = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent && event.key !== 'Tab') return
      if (event.target instanceof Node && !editor.current?.contains(event.target)) setSuggestions([])
    }
    document.addEventListener('click', dismissOutside, true)
    document.addEventListener('keyup', dismissOutside, true)
    return () => {
      document.removeEventListener('click', dismissOutside, true)
      document.removeEventListener('keyup', dismissOutside, true)
    }
  }, [showPresets])

  function remove(id: string) {
    if (onRemoveChecklistItem) onRemoveChecklistItem(id)
    else update(checklist.filter(item => item.id !== id))
  }

  function toggle(id: string) {
    if (onToggleChecklistItem) onToggleChecklistItem(id)
    else update(checklist.map(item => item.id === id ? { ...item, completed: !item.completed } : item))
  }

  function commitStep(keepEditing: boolean) {
    const text = draft?.trim()
    if (text && checklist.length < MAX_CHECKLIST_ITEMS) {
      if (onAddChecklistItem) onAddChecklistItem(text)
      else update([...checklist, { id: crypto.randomUUID(), text, completed: false }])
    }
    setDraft(text && keepEditing && checklist.length + 1 < MAX_CHECKLIST_ITEMS ? '' : null)
  }

  return (
    <div className="task-field">
      {editable ? (
        <div
          ref={editor}
          onKeyDown={event => {
            if (event.key === 'Escape') setSuggestions([])
          }}
        >
          <div className="task-line">
            <PencilLine size={17} aria-hidden="true" />
            <input
              ref={taskInput}
              type="text"
              value={value}
              maxLength={MAX_TASK_LENGTH}
              autoComplete="off"
              aria-label={t('task.placeholder')}
              placeholder={t('task.placeholder')}
              onChange={event => onChange(event.target.value)}
              onFocus={() => setSuggestions(presets?.length ? presets : loadPresets())}
              onKeyDown={event => {
                if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                  setSuggestions([])
                  event.currentTarget.blur()
                }
              }}
            />
            {checklist.length < MAX_CHECKLIST_ITEMS && draft === null && (
              <button type="button" className="task-add" title={t('microstep.add')} aria-label={t('microstep.add')} onClick={() => { setSuggestions([]); setDraft('') }}>
                <ListPlus size={20} aria-hidden="true" />
              </button>
            )}
          </div>
          <div role="group" aria-label={t('task.presets')} hidden={!showPresets} inert={!showPresets} className="task-presets">
            {greeting && <p>{greeting}</p>}
            {suggestions.map((preset, index) => (
              <button
                type="button"
                key={`${preset.id}-${index}`}
                onMouseDown={event => event.preventDefault()}
                onClick={() => {
                  onChange(preset.label.slice(0, MAX_TASK_LENGTH))
                  onSelectPreset?.(preset)
                  taskInput.current?.focus()
                  setSuggestions([])
                }}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="task-line">
          {phase === 'done' ? <CheckCircle2 size={18} aria-hidden="true" /> : <span className="size-2 rounded-full bg-accent" />}
          <span className="sr-only">{t(phase === 'done' ? 'task.done' : 'task.committed')}</span>
          <span className="min-w-0 font-medium">{value}</span>
        </div>
      )}

      {checklist.length > 0 && (
        <ul className="task-steps" aria-label={t('microstep.aria')}>
          {checklist.map(item => (
            <li key={item.id}>
              <button type="button" role="checkbox" aria-checked={item.completed} aria-label={item.text}
                disabled={phase === 'done'} onClick={() => toggle(item.id)}>
                <span aria-hidden="true">{item.completed && <Check size={12} strokeWidth={3} className="motion-check" />}</span>
                {item.text}
              </button>
              {editable && (
                <button type="button" aria-label={t('microstep.delete')} onClick={() => remove(item.id)}>
                  <X size={15} aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {editable && draft !== null && checklist.length < MAX_CHECKLIST_ITEMS && (
        <div className="task-line task-draft">
          <input
            autoFocus
            value={draft}
            aria-label={t('microstep.placeholder')}
            placeholder={t('microstep.placeholder')}
            maxLength={MAX_CHECKLIST_TEXT_LENGTH}
            onChange={event => setDraft(event.target.value)}
            onBlur={() => commitStep(false)}
            onKeyDown={event => {
              if (event.nativeEvent.isComposing) return
              if (event.key === 'Enter') {
                event.preventDefault()
                commitStep(true)
              } else if (event.key === 'Escape') {
                event.stopPropagation()
                setDraft(null)
              } else if (event.key === 'Backspace' && !draft && !event.repeat) {
                event.preventDefault()
                const last = checklist.at(-1)
                if (last) remove(last.id)
                else setDraft(null)
              }
            }}
          />
        </div>
      )}
    </div>
  )
})

import { useEffect, useRef, useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import type { GoalSettings, Settings } from '../../types'
import { useI18n } from '../../lib/i18n'
import { Modal } from '../../ui/Modal'
import { PillButton } from '../../ui/PillButton'
import { Switch } from '../../ui/Switch'
import '../settings/dialog.css'

export interface TimerSettingsModalProps {
  open: boolean
  settings: Settings
  goals: GoalSettings
  onSave: (settings?: Settings, goals?: GoalSettings) => void | Promise<void>
  onClose: () => void
}

interface StepperProps {
  field: 'focus' | 'short' | 'long' | 'rounds' | 'goal'
  label: string
  value: number
  min?: number
  max: number
  step?: number
  onChange: (value: number) => void
}

function Stepper({ field, label, value, min = 1, max, step = 1, onChange }: StepperProps): React.JSX.Element {
  const { t } = useI18n()
  const [empty, setEmpty] = useState(false)
  const id = `timer-settings-${field}`
  const bump = (delta: number) => onChange(Math.min(max, Math.max(min, value + delta)))
  const button = 'grid size-target shrink-0 place-items-center rounded-control text-ink-2 hover:bg-sunken disabled:opacity-30'

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 py-2">
      <label htmlFor={id} className="flex-[1_1_7rem] text-body-sm font-medium">{label}</label>
      <div className="flex items-center rounded-control border border-line bg-elevated">
        <button
          type="button"
          aria-label={`${t('settings.decrease')} — ${label}`}
          className={button}
          disabled={value <= min}
          onClick={() => bump(-step)}
        >
          <Minus size={15} aria-hidden="true" />
        </button>
        <input
          id={id}
          type="number"
          inputMode="numeric"
          className="no-spin tnum min-h-target w-14 text-center text-base font-medium"
          min={min}
          max={max}
          value={empty ? '' : value}
          onChange={event => {
            const next = event.target.valueAsNumber
            setEmpty(!Number.isFinite(next))
            if (Number.isFinite(next)) onChange(Math.round(next))
          }}
          onBlur={() => {
            setEmpty(false)
            bump(0)
          }}
        />
        <button
          type="button"
          aria-label={`${t('settings.increase')} — ${label}`}
          className={button}
          disabled={value >= max}
          onClick={() => bump(step)}
        >
          <Plus size={15} aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}

export function TimerSettingsModal({
  open,
  settings,
  goals,
  onSave,
  onClose,
}: TimerSettingsModalProps): React.JSX.Element | null {
  const { t } = useI18n()
  const [draft, setDraft] = useState<Settings>(settings)
  const [goalDraft, setGoalDraft] = useState<GoalSettings>(goals)
  const [initial, setInitial] = useState<{ settings: Settings; goals: GoalSettings } | null>(null)
  const [saveState, setSaveState] = useState<'idle' | 'pending' | 'failed'>('idle')
  const panelRef = useRef<HTMLFieldSetElement>(null)

  if (open && !initial) {
    setSaveState('idle')
    setInitial({ settings, goals })
    setDraft(settings)
    setGoalDraft(goals)
  }
  if (!open && initial) {
    setInitial(null)
  }

  useEffect(() => {
    if (open) {
      const first = panelRef.current?.querySelector<HTMLInputElement>('input')
      first?.focus()
    }
  }, [open])

  if (!open || !initial) return null

  const numberField = (field: 'focus' | 'short' | 'long' | 'rounds', max: number) => (
    <Stepper
      field={field}
      label={t(`settings.${field}`)}
      max={max}
      value={draft[field]}
      onChange={value => setDraft(prev => ({ ...prev, [field]: value }))}
    />
  )

  const clampDraft = (): Settings => ({
    focus: Math.min(120, Math.max(1, Math.round(draft.focus) || 1)),
    short: Math.min(60, Math.max(1, Math.round(draft.short) || 1)),
    long: Math.min(120, Math.max(1, Math.round(draft.long) || 1)),
    rounds: Math.min(20, Math.max(1, Math.round(draft.rounds) || 1)),
    autoStart: draft.autoStart,
  })

  const clampGoal = (): GoalSettings => {
    const target = Math.min(720, Math.max(15, Math.round(goalDraft.dailyTargetMinutes) || 100))
    return {
      enabled: goalDraft.enabled,
      dailyTargetMinutes: target,
    }
  }

  const handleSave = async (): Promise<void> => {
    const panel = panelRef.current
    if (!panel || saveState === 'pending') return
    const finalSettings = clampDraft()
    // Sync can update the settings while this draft is open.
    const phaseChanged = (Object.keys(finalSettings) as (keyof Settings)[])
      .some(key => finalSettings[key] !== initial.settings[key])
    const goalChanged = goalDraft.enabled !== initial.goals.enabled
      || goalDraft.dailyTargetMinutes !== initial.goals.dailyTargetMinutes
    try {
      const pending = onSave(phaseChanged ? finalSettings : undefined, goalChanged ? clampGoal() : undefined)
      if (pending) {
        setSaveState('pending')
        await pending
      }
    } catch {
      if (panelRef.current === panel) setSaveState('failed')
      return
    }
    // A dismissed form's write can finish after a different dialog is opened.
    if (panelRef.current !== panel) return
    setSaveState('idle')
    if (!panel.closest('[inert]')) onClose()
  }

  return (
    <Modal open={open} onClose={onClose} title={t('settings.timer')} className="settings-dialog">
      <fieldset ref={panelRef} disabled={saveState === 'pending'} aria-busy={saveState === 'pending'} className="space-y-3">
        <div className="divide-y divide-line">
          {numberField('focus', 120)}
          {numberField('short', 60)}
          {numberField('long', 120)}
          {numberField('rounds', 20)}
        </div>
        <div className="settings-switches">
          <Switch
            checked={draft.autoStart}
            onChange={autoStart => setDraft(prev => ({ ...prev, autoStart }))}
            label={t('settings.autoStart')}
          />
          <Switch
            checked={goalDraft.enabled}
            onChange={enabled => setGoalDraft(prev => ({
              ...prev, enabled, dailyTargetMinutes: prev.dailyTargetMinutes > 0 ? prev.dailyTargetMinutes : 100,
            }))}
            label={t('goal.title')}
          />
        </div>
        {goalDraft.enabled && (
          <Stepper
            field="goal"
            label={t('goal.targetMinutes')}
            min={15}
            max={720}
            step={15}
            value={goalDraft.dailyTargetMinutes}
            onChange={dailyTargetMinutes => setGoalDraft(prev => ({ ...prev, dailyTargetMinutes }))}
          />
        )}
      </fieldset>
      {saveState === 'failed' && <p role="alert">{t('desktop.error.operation')}</p>}
      <div className="settings-actions">
        <PillButton variant="secondary" onClick={onClose}>
          {t('settings.cancel')}
        </PillButton>
        <PillButton variant="primary" disabled={saveState === 'pending'} onClick={handleSave}>
          {t('settings.save')}
        </PillButton>
      </div>
    </Modal>
  )
}

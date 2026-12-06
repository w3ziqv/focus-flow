import { useEffect, useRef, useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import type { GoalSettings, Settings } from '../../types'
import { useI18n } from '../../lib/i18n'
import { Modal } from '../../ui/Modal'
import { PillButton } from '../../ui/PillButton'
import { Switch } from '../../ui/Switch'

export interface TimerSettingsModalProps {
  open: boolean
  settings: Settings
  goals: GoalSettings
  onSave: (settings?: Settings, goals?: GoalSettings) => void | Promise<void>
  onClose: () => void
}

const fieldClass =
  'no-spin w-full rounded-xl border border-line bg-card px-3 py-2 text-center text-base text-ink tnum outline-none transition-colors duration-150 focus:border-[var(--ac)]'

const stepButtonClass =
  'flex size-9 shrink-0 items-center justify-center rounded-full text-ink-2 transition-colors duration-150 [transition-timing-function:var(--ease-micro)] hover:bg-sunken hover:text-ink disabled:pointer-events-none disabled:opacity-30'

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

  const numberField = (key: 'focus' | 'short' | 'long' | 'rounds', label: string, min: number, max: number): React.JSX.Element => {
    const bump = (delta: number): void => {
      setDraft((prev) => ({ ...prev, [key]: Math.min(max, Math.max(min, prev[key] + delta)) }))
    }
    return (
      <div className="flex flex-col gap-1">
        <label htmlFor={`timer-settings-${key}`} className="text-caption text-ink-2">
          {label}
        </label>
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label={`${t('settings.decrease')} — ${label}`}
            onClick={() => bump(-1)}
            disabled={draft[key] <= min}
            className={stepButtonClass}
          >
            <Minus size={14} aria-hidden="true" />
          </button>
          <input
            id={`timer-settings-${key}`}
            type="number"
            inputMode="numeric"
            min={min}
            max={max}
            value={draft[key]}
            onChange={(event) => {
              const parsed = Number.parseInt(event.target.value, 10)
              setDraft((prev) => ({ ...prev, [key]: Number.isFinite(parsed) ? parsed : min }))
            }}
            className={fieldClass}
          />
          <button
            type="button"
            aria-label={`${t('settings.increase')} — ${label}`}
            onClick={() => bump(1)}
            disabled={draft[key] >= max}
            className={stepButtonClass}
          >
            <Plus size={14} aria-hidden="true" />
          </button>
        </div>
      </div>
    )
  }

  const bumpGoal = (delta: number): void => {
    setGoalDraft((prev) => {
      const current = prev.dailyTargetMinutes > 0 ? prev.dailyTargetMinutes : 100
      const next = Math.min(720, Math.max(15, current + delta))
      return { ...prev, dailyTargetMinutes: next }
    })
  }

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
    <Modal open={open} onClose={onClose} title={t('settings.timer')}>
      <fieldset ref={panelRef} disabled={saveState === 'pending'} aria-busy={saveState === 'pending'} className="flex flex-col gap-4">
        {numberField('focus', t('settings.focus'), 1, 120)}
        {numberField('short', t('settings.short'), 1, 60)}
        {numberField('long', t('settings.long'), 1, 120)}
        {numberField('rounds', t('settings.rounds'), 1, 20)}
        <Switch
          checked={draft.autoStart}
          onChange={(autoStart) => setDraft((prev) => ({ ...prev, autoStart }))}
          label={t('settings.autoStart')}
        />

        <div className="mt-2 border-t border-line pt-4 flex flex-col gap-3">
          <Switch
            checked={goalDraft.enabled}
            onChange={(enabled) =>
              setGoalDraft((prev) => ({
                ...prev,
                enabled,
                dailyTargetMinutes: prev.dailyTargetMinutes > 0 ? prev.dailyTargetMinutes : 100,
              }))
            }
            label={t('goal.title')}
          />

          {goalDraft.enabled && (
            <div className="flex flex-col gap-1">
              <label htmlFor="timer-settings-goal" className="text-caption text-ink-2">
                {t('goal.targetMinutes')}
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label={`${t('settings.decrease')} — ${t('goal.targetMinutes')}`}
                  onClick={() => bumpGoal(-15)}
                  disabled={goalDraft.dailyTargetMinutes <= 15}
                  className={stepButtonClass}
                >
                  <Minus size={14} aria-hidden="true" />
                </button>
                <input
                  id="timer-settings-goal"
                  type="number"
                  inputMode="numeric"
                  min={15}
                  max={720}
                  step={15}
                  value={goalDraft.dailyTargetMinutes}
                  onChange={(event) => {
                    const parsed = Number.parseInt(event.target.value, 10)
                    setGoalDraft((prev) => ({
                      ...prev,
                      dailyTargetMinutes: Number.isFinite(parsed) ? parsed : 15,
                    }))
                  }}
                  className={fieldClass}
                />
                <button
                  type="button"
                  aria-label={`${t('settings.increase')} — ${t('goal.targetMinutes')}`}
                  onClick={() => bumpGoal(15)}
                  disabled={goalDraft.dailyTargetMinutes >= 720}
                  className={stepButtonClass}
                >
                  <Plus size={14} aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </div>
      </fieldset>
      {saveState === 'failed' && <p role="alert">{t('desktop.error.operation')}</p>}
      <div className="mt-6 flex items-center justify-end gap-2">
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

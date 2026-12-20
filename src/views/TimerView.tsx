import { useMemo } from 'react'
import { AudioLines, Maximize2, Pause, Play, RotateCcw, SlidersHorizontal, Target } from 'lucide-react'
import { randomBreakTip } from '../lib/breakTips'
import { taskGreeting } from '../lib/placeholders'
import { useI18n } from '../lib/i18n'
import { SessionDial } from '../features/timer/Dial'
import { SegmentedTabs } from '../ui/SegmentedTabs'
import { TaskField } from '../features/timer/TaskField'
import type { AmbientSound, BinauralMode, Mode } from '../types'
import type { TimerEngine } from '../lib/timer'

interface TimerViewProps {
  engine: TimerEngine
  ambient: AmbientSound
  binaural?: BinauralMode
  onOpenSettings: () => void
  onOpenSoundSettings: () => void
  onEnterFocus: () => void
  onShowStats: () => void
  showGreeting: boolean
}

export function TimerView({
  engine,
  ambient,
  binaural = 'off',
  onOpenSettings,
  onOpenSoundSettings,
  onEnterFocus,
  onShowStats,
  showGreeting,
}: TimerViewProps): React.JSX.Element {
  const { t, lang } = useI18n()
  const breakTip = useMemo(() => (engine.mode === 'focus' ? null : randomBreakTip()), [engine.mode])
  const greeting = useMemo(() => (showGreeting ? taskGreeting(lang) : ''), [lang, showGreeting])
  const tabs: Array<{ id: Mode; label: string }> = [
    { id: 'focus', label: t('mode.focus') },
    { id: 'short', label: t('mode.short') },
    { id: 'long', label: t('mode.long') },
  ]
  const StartIcon = engine.running ? Pause : Play
  const todayMinutes = engine.stats.history[new Date().toDateString()] ?? 0
  const isSoundActive = ambient !== 'none' || binaural !== 'off'

  return (
    <div className="timer-workspace">
      <h1 className="sr-only">{t('app.name')} — {t('nav.timer')}</h1>
      <div className="timer-session">
        <div className="timer-modes">
          <SegmentedTabs tabs={tabs} value={engine.mode} onChange={engine.switchMode} ariaLabel={t('timer.modes')} />
        </div>
        <div className="timer-dial">
          <SessionDial engine={engine} />
        </div>
        <div className="timer-actions">
          <button type="button" className="motion-press timer-tool" onClick={engine.reset} title={t('timer.reset')} aria-label={t('timer.reset')}>
            <RotateCcw size={20} aria-hidden="true" />
          </button>
          <button type="button" className="motion-press timer-start" onClick={engine.toggle}>
            <StartIcon size={18} fill="currentColor" aria-hidden="true" />
            {t(engine.running ? 'timer.pause' : 'timer.start')}
          </button>
          <button type="button" className="motion-press timer-tool" onClick={onOpenSettings} title={t('settings.timer')} aria-label={t('settings.timer')}>
            <SlidersHorizontal size={19} aria-hidden="true" />
          </button>
        </div>
        <TaskField
          phase={engine.running ? 'running' : engine.taskDone ? 'done' : 'draft'}
          value={engine.task}
          greeting={greeting}
          onChange={engine.setTask}
          checklist={engine.checklist}
          onChecklistChange={engine.setChecklist}
          onAddChecklistItem={engine.addChecklistItem}
          onToggleChecklistItem={engine.toggleChecklistItem}
          onRemoveChecklistItem={engine.removeChecklistItem}
        />
        {breakTip && (
          <aside className="break-tip">
            <h2 className="font-serif font-medium">{breakTip.title[lang]}</h2>
            <p className="text-body-sm text-ink-2">{breakTip.description[lang]}</p>
          </aside>
        )}
      </div>
      <div className="timer-tools">
        <button type="button" onClick={onOpenSoundSettings} data-active={isSoundActive}>
          <AudioLines size={18} aria-hidden="true" />
          {t('sound.settings')}
        </button>
        <button type="button" onClick={onShowStats} title={t('stats.view')} className="timer-today">
          <Target size={17} aria-hidden="true" />
          <span>{t('goal.targetUnit', { n: todayMinutes })} {t('stat.today')}</span>
        </button>
        <button type="button" onClick={onEnterFocus}>
          <Maximize2 size={17} aria-hidden="true" />
          {t('focus.enter')}
        </button>
      </div>
    </div>
  )
}

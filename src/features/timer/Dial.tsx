import type { GoalSettings, Mode } from '../../types'
import { useI18n } from '../../lib/i18n'
import type { TimerEngine } from '../../lib/timer'
import { Coffee, Leaf, Trees } from 'lucide-react'

export interface DialProps {
  mode: Mode
  remainingMs: number
  totalMs: number
  running: boolean
  round: number
  rounds: number
  onToggle: () => void
  /** Today's accumulated focus minutes. Defaults to 0. */
  todayMinutes?: number
  /** Daily focus goal settings. */
  goalSettings?: GoalSettings
  /** Direct override for daily target minutes (0 = disabled, max 720). */
  dailyTargetMinutes?: number
  /** Direct override for whether daily goal ring is enabled. */
  goalEnabled?: boolean
  /** Whether the calm 3-second goal completion checkmark indicator is visible. */
  goalCelebration?: boolean
}

const RADIUS = 162
const CIRCUMFERENCE = 2 * Math.PI * RADIUS
export const GOAL_RADIUS = 175
export const GOAL_CIRCUMFERENCE: number = 2 * Math.PI * GOAL_RADIUS

const marks = Array.from({ length: 60 }, (_, i) => (
  <line key={i} x1={180} x2={180} y1={30} y2={i % 5 === 0 ? 41 : 35}
    transform={`rotate(${i * 6} 180 180)`} stroke="currentColor"
    strokeLinecap="round" strokeWidth={i % 5 === 0 ? 2 : 1.25} opacity={i % 5 === 0 ? .7 : .36} />
))

export function SessionDial({ engine }: { engine: TimerEngine }): React.JSX.Element {
  return (
    <Dial
      mode={engine.mode}
      remainingMs={engine.remainingMs}
      totalMs={engine.totalMs}
      running={engine.running}
      round={engine.round}
      rounds={engine.settings.rounds}
      onToggle={engine.toggle}
      goalSettings={engine.goals}
      todayMinutes={engine.stats.history[new Date().toDateString()] ?? 0}
      goalCelebration={engine.goalCelebration}
    />
  )
}

export function Dial({
  mode,
  remainingMs,
  totalMs,
  running,
  round,
  rounds,
  onToggle,
  todayMinutes = 0,
  goalSettings,
  dailyTargetMinutes,
  goalEnabled,
  goalCelebration = false,
}: DialProps): React.JSX.Element {
  const { t } = useI18n()
  const secondsLeft = Math.ceil(remainingMs / 1000)
  const minutes = Math.floor(secondsLeft / 60)
  const seconds = secondsLeft % 60
  const time = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
  const modeLabel = t(mode === 'focus' ? 'mode.focus' : mode === 'short' ? 'mode.short' : 'mode.long')

  const progress = totalMs > 0 ? Math.max(0, Math.min(1, remainingMs / totalMs)) : 0
  const dashOffset = CIRCUMFERENCE * (1 - progress)
  const accent = mode === 'focus' ? 'var(--color-accent)' : 'var(--color-break)'
  const paused = !running && remainingMs < totalMs && remainingMs > 0
  const complete = remainingMs === 0

  // Goal ring logic
  const targetMinutes = Math.max(0, Math.min(720, dailyTargetMinutes ?? goalSettings?.dailyTargetMinutes ?? 0))
  const isEnabled = goalEnabled ?? goalSettings?.enabled ?? false
  const showGoalRing = isEnabled && targetMinutes > 0

  const safeTodayMinutes = typeof todayMinutes === 'number' && Number.isFinite(todayMinutes) ? Math.max(0, todayMinutes) : 0
  const goalProgress = targetMinutes > 0 ? Math.max(0, Math.min(1, safeTodayMinutes / targetMinutes)) : 0
  const goalDashOffset = GOAL_CIRCUMFERENCE * (1 - goalProgress)

  const goalLabel = showGoalRing
    ? t('goals.ringAria', { current: Math.round(safeTodayMinutes), target: targetMinutes, percent: Math.round(goalProgress * 100) })
    : ''
  const celebrationLabel = t('goals.reachedAria', { minutes: Math.round(safeTodayMinutes || targetMinutes) })
  const currentRound = Math.min(round + 1, rounds)
  const roundLabel = t('timer.round', { n: currentRound, total: rounds })
  const ModeIcon = mode === 'focus' ? Leaf : mode === 'short' ? Coffee : Trees

  return (
    <div className={`dial-face${complete ? ' dial-complete' : ''}`}>
      <svg aria-hidden="true" viewBox="0 0 360 360" className="absolute inset-0 h-full w-full -rotate-90">
        {marks}
        {showGoalRing && (
          <g data-testid="dial-goal-ring">
            {/* Subtle hairline background track */}
            <circle
              data-testid="dial-goal-track"
              cx="180"
              cy="180"
              r={GOAL_RADIUS}
              fill="none"
              stroke="var(--color-line)"
              strokeWidth="1"
              opacity="0.6"
            />
            {/* Hairline progress arc */}
            <circle
              data-testid="dial-goal-arc"
              cx="180"
              cy="180"
              r={GOAL_RADIUS}
              fill="none"
              stroke="var(--accent-focus, var(--color-accent))"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeDasharray={GOAL_CIRCUMFERENCE}
              strokeDashoffset={goalDashOffset}
              style={{
                transition: 'stroke-dashoffset 600ms var(--ease-emphasis), opacity 200ms var(--ease-standard)',
              }}
            />
          </g>
        )}

        {/* Main Countdown Timer Track & Progress Arc */}
        <circle cx="180" cy="180" r={RADIUS} fill="none" stroke="var(--color-line)" strokeWidth="2" />
        <circle
          cx="180"
          cy="180"
          r={RADIUS}
          fill="none"
          stroke={accent}
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={dashOffset}
          opacity={paused ? 0.55 : 1}
          style={{ transition: 'stroke-dashoffset 250ms linear, opacity 200ms var(--ease-standard)' }}
        />
        <circle cx={180 + RADIUS} cy={180} r={6} fill={accent} stroke="var(--color-card)" strokeWidth="2"
          transform={`rotate(${progress * 360} 180 180)`} />
      </svg>

      <div
        aria-hidden="true"
        data-testid="dial-center-digits"
        className={`absolute inset-0 flex flex-col items-center justify-center gap-1 transition-all duration-120 ease-[var(--ease-micro)] ${
          goalCelebration ? 'opacity-0 scale-95 pointer-events-none' : 'opacity-100 scale-100'
        }`}
      >
        <ModeIcon className="dial-symbol" strokeWidth={1.6} />
        <span className={`tnum dial-time${minutes >= 100 ? ' dial-time-long' : ''}`}>{time}</span>
        <span className="dial-round">{roundLabel}</span>
        {rounds <= 12 && <span className="dial-rounds">
          {Array.from({ length: rounds }, (_, i) => <i key={i} data-filled={i < currentRound} />)}
        </span>}
      </div>

      <div
        aria-hidden="true"
        data-testid="dial-goal-celebration"
        className={`absolute inset-0 flex flex-col items-center justify-center gap-2 transition-all duration-120 ease-[var(--ease-micro)] ${
          goalCelebration ? 'opacity-100 scale-100' : 'opacity-0 scale-95 pointer-events-none'
        }`}
      >
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent)] ring-1 ring-[var(--color-accent)]/20">
          <svg
            width="28"
            height="28"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="transition-transform duration-120 ease-[var(--ease-micro)]"
          >
            <polyline points="20 6 9 17 4 12" />
          </svg>
        </div>
        <span className="text-overline text-ink font-medium">
          {t('goals.completed')}
        </span>
        <span className="text-caption text-ink-2">
          {showGoalRing
            ? `${Math.round(safeTodayMinutes)} / ${targetMinutes} min`
            : t('goals.celebrationSubtitle')}
        </span>
      </div>

      <button
        type="button"
        onClick={onToggle}
        aria-label={
          (goalCelebration ? `${celebrationLabel}. ` : '') +
          t('timer.aria', { time, mode: modeLabel }) + ' ' + roundLabel + ' ' + goalLabel +
          ' ' +
          t(running ? 'timer.pause' : 'timer.start')
        }
        className="absolute inset-0 cursor-pointer rounded-full opacity-0 focus-visible:opacity-100 focus-visible:outline-2"
      />
      <span aria-live="polite" className="sr-only">
        {goalCelebration ? celebrationLabel : ''}
      </span>
    </div>
  )
}

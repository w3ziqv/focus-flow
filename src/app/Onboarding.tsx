import { useId, useRef, useState } from 'react'
import { useI18n } from '../lib/i18n'
import { detectOS, detectPlatform } from '../lib/platform'
import { loadInterface, saveOnboardingDone } from '../lib/storage'
import { DEFAULT_SHORTCUTS } from '../types'
import { MotionSurface } from '../ui/motion/MotionSurface'
import { Modal } from '../ui/Modal'
import { PillButton } from '../ui/PillButton'

interface OnboardingProps {
  open: boolean
  onDone: () => void
}

const timerActions = ['toggleTimer', 'resetTimer', 'toggleFullscreen'] as const

export function Onboarding({ open, onDone }: OnboardingProps): React.JSX.Element | null {
  // Start each visit on the first slide, including after an early dismissal.
  return open ? <Tour onDone={onDone} /> : null
}

function Tour({ onDone }: Pick<OnboardingProps, 'onDone'>): React.JSX.Element {
  const { t } = useI18n()
  const descriptionId = useId()
  const next = useRef<HTMLButtonElement>(null)
  const [step, setStep] = useState(0)
  const [direction, setDirection] = useState<'forward' | 'backward'>('forward')
  const [shortcuts] = useState(() => loadInterface().shortcuts ?? DEFAULT_SHORTCUTS)
  const os = detectOS()
  const customKeys = os === 'desktop' && timerActions.some(action => shortcuts[action] !== DEFAULT_SHORTCUTS[action])

  const slides = [
    { title: t('onboarding.timer.title'), body: t('onboarding.timer.body') },
    {
      title: t('onboarding.local.title'),
      body: t(os === 'desktop' && !customKeys ? 'onboarding.local.body' : 'onboarding.local.body.touch'),
    },
  ]
  if (detectPlatform() === 'browser') {
    slides.push({ title: t('onboarding.install.title'), body: t(`onboarding.install.body.${os}`) })
  }

  const total = slides.length
  const index = Math.min(step, total - 1)
  const slide = slides[index]
  const last = index === total - 1

  const complete = () => {
    saveOnboardingDone()
    onDone()
  }

  function goBack() {
    // The Back button goes away on the first slide.
    if (index === 1) next.current?.focus()
    setDirection('backward')
    setStep(index - 1)
  }

  function goForward() {
    if (last) return complete()
    setDirection('forward')
    setStep(index + 1)
  }

  return (
    <Modal open title={slide.title} descriptionId={descriptionId} onClose={complete}>
      <MotionSurface value={String(index)} direction={direction} resize>
        <div id={descriptionId} role="status" aria-atomic="true">
          <div className="mb-4 flex items-center gap-3 text-caption text-ink-2">
            {t('onboarding.step', { n: index + 1, total })}
            <span className="flex flex-1 gap-1" aria-hidden="true">
              {slides.map(({ title }, position) => (
                <span key={title} className={`h-1 flex-1 rounded-full ${position <= index ? 'bg-[var(--ac)]' : 'bg-line'}`} />
              ))}
            </span>
          </div>
          <p className="text-control leading-relaxed text-ink-2">{slide.body}</p>
          {index === 1 && customKeys && (
            <dl className="mt-4 grid gap-2 text-body-sm">
              {timerActions.map(action => (
                <div key={action} className="flex items-center justify-between gap-3">
                  <dt>{t(`shortcuts.${action}`)}</dt>
                  <dd><kbd className="rounded border border-line bg-sunken px-2 py-1">
                    {shortcuts[action] === ' ' ? t('shortcuts.space') : shortcuts[action].toUpperCase()}
                  </kbd></dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </MotionSurface>
      <div className="mt-6 flex flex-wrap items-center justify-end gap-2">
        {index > 0 && (
          <PillButton variant="secondary" onClick={goBack}>{t('onboarding.back')}</PillButton>
        )}
        <PillButton ref={next} variant="primary" onClick={goForward}>
          {last ? t('onboarding.done') : t('onboarding.next')}
        </PillButton>
      </div>
    </Modal>
  )
}

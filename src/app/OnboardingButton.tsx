import { CircleHelp } from 'lucide-react'
import { useI18n } from '../lib/i18n'
import type { Lang } from '../types'

const labels: Record<Lang, string> = {
  en: 'Quick tour',
  pl: 'Krótkie wprowadzenie',
  es: 'Guía rápida',
  zh: '快速入门',
}

interface OnboardingButtonProps {
  onClick: () => void
  className?: string
}

export function OnboardingButton({ onClick, className = '' }: OnboardingButtonProps): React.JSX.Element {
  const { lang } = useI18n()
  return (
    <button
      type="button"
      onClick={onClick}
      aria-haspopup="dialog"
      aria-label={labels[lang]}
      title={labels[lang]}
      className={`inline-flex size-target items-center justify-center rounded-control text-ink-2 hover:bg-sunken hover:text-ink ${className}`}
    >
      <CircleHelp size={18} aria-hidden="true" />
    </button>
  )
}

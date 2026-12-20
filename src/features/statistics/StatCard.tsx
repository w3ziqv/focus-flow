import type { LucideIcon } from 'lucide-react'
import { useI18n } from '../../lib/i18n'
import { formatNumber } from '../../lib/translations'

interface StatCardProps {
  value: number
  label: string
  icon: LucideIcon
}

export function StatCard({ value, label, icon: Icon }: StatCardProps): React.JSX.Element {
  const { lang } = useI18n()
  const number = formatNumber(lang, value)
  return (
    <div className="flex min-w-0 flex-col gap-2 sm:not-first:border-l sm:not-first:border-line sm:not-first:pl-5 lg:not-first:pl-8">
      <dt className="flex items-start gap-2 text-caption text-ink-2">
        <Icon size={16} aria-hidden="true" className="mt-px shrink-0 text-[var(--ac-strong)]" />
        {label}
      </dt>
      <dd className={`tnum mt-auto font-serif leading-none text-ink ${number.length > 7 ? 'text-xl md:text-2xl' : 'text-3xl md:text-4xl'}`}>
        {number}
      </dd>
    </div>
  )
}

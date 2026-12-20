import { BookOpen, ChartNoAxesColumn, Timer } from 'lucide-react'
import { useI18n } from '../lib/i18n'
import type { View } from './useViewNavigation'

interface NavPillProps {
  view: View
  onView: (view: View) => void
}

const pages = [
  { id: 'timer', label: 'nav.timer', icon: Timer },
  { id: 'stats', label: 'stats.view', icon: ChartNoAxesColumn },
  { id: 'tips', label: 'nav.tips', icon: BookOpen },
] as const

export function NavPill({ view, onView }: NavPillProps): React.JSX.Element {
  const { t } = useI18n()
  return (
    <nav aria-label={t('app.name')} className="app-nav">
      <div className="app-nav-controls">
        {pages.map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" aria-current={id === view ? 'page' : undefined} onClick={() => onView(id)}>
            <Icon size={18} aria-hidden="true" />
            {t(label)}
          </button>
        ))}
      </div>
    </nav>
  )
}

import { useCallback, useEffect, useRef, useState } from 'react'

const views = ['timer', 'stats', 'tips'] as const
export type View = typeof views[number]

const loaders = {
  stats: () => import('../views/StatsView'),
  tips: () => import('../views/GuidesView'),
}
interface ViewNavigation {
  view: View
  selected: View
  changeView: (next: View) => void
  direction: 'forward' | 'backward'
  restoreScroll: number
  loaded: {
    tips?: typeof import('../views/GuidesView').default
    stats?: typeof import('../views/StatsView').default
  }
}

/** Keep the current view interactive until its destination has loaded. */
export function useViewNavigation(): ViewNavigation {
  const [view, setView] = useState<View>('timer')
  const [pending, setPending] = useState<View | null>(null)
  const [loaded, setLoaded] = useState<ViewNavigation['loaded']>({})
  const [error, setError] = useState<unknown>(null)
  const [restoreScroll, setRestoreScroll] = useState(0)
  const [direction, setDirection] = useState<'forward' | 'backward'>('forward')
  const positions = useRef<Record<View, number>>({ timer: 0, stats: 0, tips: 0 })
  const requestId = useRef(0)

  useEffect(() => () => { ++requestId.current }, [])

  const changeView = useCallback((next: View) => {
    const id = ++requestId.current
    setPending(null)
    if (next === view) return
    const commit = () => {
      positions.current[view] = window.scrollY
      setRestoreScroll(positions.current[next])
      setDirection(views.indexOf(next) > views.indexOf(view) ? 'forward' : 'backward')
      setView(next)
      setPending(null)
    }
    if (next === 'timer' || loaded[next]) {
      commit()
      return
    }
    setPending(next)
    void loaders[next]().then(module => {
      if (id !== requestId.current) return
      setLoaded(current => ({ ...current, [next]: module.default }))
      commit()
    }).catch(reason => {
      if (id === requestId.current) setError(reason)
    })
  }, [view, loaded])

  if (error) throw error
  return { view, selected: pending ?? view, changeView, direction, restoreScroll, loaded }
}

import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { GuideBookmarkButton } from '../features/guides/GuideArticleRow'
import { useGuideBookmarks, type GuideBookmarks } from '../features/guides/useGuideBookmarks'
import type { Article } from '../lib/articles'
import type { TopicId } from '../types'
import { MotionSurface } from '../ui/motion/MotionSurface'
import ArticleView from './ArticleView'
import TopicsIndex from './TopicsIndex'
import TopicView from './TopicView'

type Route = { kind: 'topic'; id: TopicId } | { kind: 'article'; article: Article }

interface Navigation {
  stack: Array<{ route: Route; parentScroll: number }>
  direction: 'forward' | 'backward'
  scrollTop: number
  returnTo?: string
}

const routeId = (route: Route) => route.kind === 'topic' ? route.id : route.article.id

/** Switching app views preserves the current guide. Changing owner starts a fresh search. */
function GuidesView({ active }: { active: boolean }): React.JSX.Element {
  const bookmarks = useGuideBookmarks()
  return <GuideSession key={bookmarks.scope} active={active} bookmarks={bookmarks} />
}

function GuideSession({ active, bookmarks }: { active: boolean; bookmarks: GuideBookmarks }) {
  const [filter, setFilter] = useState({ query: '', savedOnly: false })
  const [navigation, setNavigation] = useState<Navigation>({ stack: [], direction: 'forward', scrollTop: 0 })
  const root = useRef<HTMLDivElement>(null)
  const current = navigation.stack.at(-1)?.route

  function open(route: Route) {
    const entry = { route, parentScroll: window.scrollY }
    setNavigation(({ stack }) => ({ stack: [...stack, entry], direction: 'forward', scrollTop: 0 }))
  }
  const openArticle = (article: Article) => open({ kind: 'article', article })

  const back = useCallback(() => {
    setNavigation(previous => {
      const entry = previous.stack.at(-1)
      if (!entry) return previous
      return {
        stack: previous.stack.slice(0, -1),
        direction: 'backward',
        scrollTop: entry.parentScroll,
        returnTo: routeId(entry.route),
      }
    })
  }, [])

  useEffect(() => {
    if (!active || !current) return
    const handleKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return
      if (!document.querySelector('[role="dialog"][aria-modal="true"]')) back()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [active, current, back])

  useLayoutEffect(() => {
    const { returnTo } = navigation
    if (!returnTo && !current) return
    const trigger = returnTo && root.current?.querySelector<HTMLElement>(`[data-guide-id="${returnTo}"]`)
    // The trigger may have disappeared if the reader just removed a bookmark.
    if (trigger) trigger.focus({ preventScroll: true })
    else root.current?.querySelector('h1')?.focus({ preventScroll: !returnTo })
  }, [current, navigation])

  let view
  if (current?.kind === 'article') {
    const { article } = current
    view = <ArticleView
      topicId={article.topicId}
      articleId={article.id}
      onBack={back}
      fromResults={navigation.stack.length === 1}
      action={<GuideBookmarkButton article={article} bookmarks={bookmarks} />}
    />
  } else if (current?.kind === 'topic') {
    view = <TopicView topicId={current.id} bookmarks={bookmarks} onBack={back} onOpenArticle={openArticle} />
  } else {
    view = <TopicsIndex
      filter={filter}
      onFilter={setFilter}
      bookmarks={bookmarks}
      onOpenTopic={id => open({ kind: 'topic', id })}
      onOpenArticle={openArticle}
    />
  }

  return (
    <MotionSurface value={current ? routeId(current) : 'index'} direction={navigation.direction} scrollTop={navigation.scrollTop}>
      <div ref={root}>{view}</div>
    </MotionSurface>
  )
}

const MemoGuidesView: React.NamedExoticComponent<{ active: boolean }> = memo(GuidesView)
export default MemoGuidesView

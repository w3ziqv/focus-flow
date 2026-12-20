import { useRef } from 'react'
import { ArrowRight, ArrowUpRight, Bookmark, Clock3, Search, X } from 'lucide-react'
import { GuideArticleRow } from '../features/guides/GuideArticleRow'
import { libraryCopy } from '../features/guides/libraryCopy'
import { guides, searchGuides } from '../features/guides/search'
import type { GuideBookmarks } from '../features/guides/useGuideBookmarks'
import { articlesForTopic, totalReadMinutesForTopic, type Article } from '../lib/articles'
import { useI18n } from '../lib/i18n'
import { TOPICS, topicCover } from '../lib/topics'
import { articleCount, formatNumber } from '../lib/translations'
import type { TopicId } from '../types'

interface GuideFilter {
  query: string
  savedOnly: boolean
}

interface TopicsIndexProps {
  filter: GuideFilter
  onFilter: (filter: GuideFilter) => void
  bookmarks: GuideBookmarks
  onOpenTopic: (id: TopicId) => void
  onOpenArticle: (article: Article) => void
}

export default function TopicsIndex({ filter, onFilter, bookmarks, onOpenTopic, onOpenArticle }: TopicsIndexProps): React.JSX.Element {
  const { t, lang } = useI18n()
  const copy = libraryCopy[lang]
  const search = useRef<HTMLInputElement>(null)
  const { query, savedOnly } = filter
  const results = query.trim() || savedOnly ? searchGuides(lang, query, savedOnly ? bookmarks.ids : undefined) : null
  const clear = (keepSaved: boolean) => {
    onFilter({ query: '', savedOnly: keepSaved })
    search.current?.focus()
  }

  return (
    <div className="guide-library">
      <header className="guide-library-heading">
        <div>
          <h1 tabIndex={-1}>{t('tips.title')}</h1>
          <p>{articleCount(lang, guides.length)} · {t('guides.libraryNote')}</p>
        </div>
        <div role="search" aria-label={copy.search} className="guide-filters">
          <div className="guide-search">
            <Search size={18} aria-hidden="true" />
            <input
              ref={search}
              type="search"
              placeholder={copy.search}
              aria-label={copy.search}
              autoComplete="off"
              maxLength={128}
              value={query}
              onChange={event => onFilter({ query: event.target.value, savedOnly })}
              onKeyDown={event => {
                if (event.key === 'Escape' && query && !event.nativeEvent.isComposing) {
                  event.stopPropagation()
                  event.preventDefault()
                  clear(savedOnly)
                }
              }}
            />
            {query && <button type="button" aria-label={copy.clear} onClick={() => clear(savedOnly)}><X size={17} aria-hidden="true" /></button>}
          </div>
          <label className="guide-saved-filter" title={copy.local}>
            <input type="checkbox" checked={savedOnly} onChange={event => onFilter({ query, savedOnly: event.target.checked })} />
            <span>
              <Bookmark size={17} aria-hidden="true" fill={savedOnly ? 'currentColor' : 'none'} />
              {copy.saved}
              {bookmarks.ids.size > 0 && <span className="guide-saved-count">{formatNumber(lang, bookmarks.ids.size)}</span>}
            </span>
          </label>
        </div>
      </header>

      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {results && articleCount(lang, results.length)}
      </div>
      {results ? (
        <section className="guide-results">
          <div className="guide-section-heading">
            <h2>{savedOnly && !query.trim() ? copy.saved : copy.results}</h2>
            <span>{articleCount(lang, results.length)}</span>
          </div>
          {savedOnly && <p className="guide-local-note">{copy.local}</p>}
          {results.length > 0 ? (
            <ul className="guide-article-list">
              {results.map(({ article, excerpt }) => (
                <GuideArticleRow key={article.id} article={article} excerpt={excerpt} bookmarks={bookmarks} onOpen={onOpenArticle} />
              ))}
            </ul>
          ) : (
            <div className="guide-empty">
              <p>{savedOnly && !bookmarks.ids.size ? copy.noBookmarks : copy.noMatches}</p>
              <button type="button" onClick={() => clear(false)}>{copy.browse}</button>
            </div>
          )}
        </section>
      ) : <Categories onOpenTopic={onOpenTopic} />}
    </div>
  )
}

function Categories({ onOpenTopic }: Pick<TopicsIndexProps, 'onOpenTopic'>) {
  const { t, lang } = useI18n()
  const [featured, ...topics] = TOPICS

  return <>
    <button type="button" data-guide-id={featured.id} onClick={() => onOpenTopic(featured.id)} className="guide-feature group">
      <img src={topicCover(featured.id)} width="1200" height="800" alt="" fetchPriority="high" className="guide-cover" />
      <span className="guide-feature-content">
        <span className="guide-cover-label">{t('guides.featured')}</span>
        <span className="guide-feature-title">{featured.copy[lang].title}</span>
        <span className="guide-feature-description">{featured.copy[lang].description}</span>
        <span className="guide-feature-bottom">
          <span className="guide-cover-action">{t('guides.explore')}<ArrowRight size={17} aria-hidden="true" /></span>
          <span>{articleCount(lang, articlesForTopic(featured.id).length)}</span>
        </span>
      </span>
    </button>

    <div className="guide-section-heading"><h2>{t('guides.categories')}</h2></div>
    <div className="guide-topics-grid">
      {topics.map(topic => (
        <button key={topic.id} type="button" data-guide-id={topic.id} onClick={() => onOpenTopic(topic.id)} className="guide-topic-card group">
          <span className="guide-topic-image"><img src={topicCover(topic.id, true)} alt="" width="400" height="267" loading="lazy" /></span>
          <span className="guide-topic-copy">
            <span className="guide-topic-title">{topic.copy[lang].title}<ArrowUpRight size={17} aria-hidden="true" /></span>
            <span className="guide-topic-description">{topic.copy[lang].description}</span>
            <span className="guide-topic-count">
              {articleCount(lang, articlesForTopic(topic.id).length)}
              <span><Clock3 size={14} aria-hidden="true" />{t('goal.targetUnit', { n: totalReadMinutesForTopic(topic.id, lang) })}</span>
            </span>
          </span>
        </button>
      ))}
    </div>
  </>
}

import { useState } from 'react'
import { Bookmark, Clock3 } from 'lucide-react'
import { useI18n } from '../../lib/i18n'
import { readMinutes, type Article } from '../../lib/articles'
import { topicById, topicCover } from '../../lib/topics'
import { formatNumber } from '../../lib/translations'
import { libraryCopy } from './libraryCopy'
import type { GuideBookmarks } from './useGuideBookmarks'

interface BookmarkProps {
  article: Article
  bookmarks: GuideBookmarks
}

export function GuideBookmarkButton({ article, bookmarks }: BookmarkProps): React.JSX.Element {
  const { lang } = useI18n()
  const [failed, setFailed] = useState(false)
  const saved = bookmarks.ids.has(article.id)
  const copy = libraryCopy[lang]
  const action = saved ? copy.remove : copy.save

  return <>
    <button
      type="button"
      className="guide-bookmark motion-press"
      aria-label={`${action} — ${article.content[lang].title}`}
      title={action}
      onClick={() => setFailed(!bookmarks.toggle(article.id))}
      data-saved={saved}
    >
      <Bookmark size={19} aria-hidden="true" fill={saved ? 'currentColor' : 'none'} />
    </button>
    {failed && <p className="guide-bookmark-error" role="alert">{copy.failed}</p>}
  </>
}

interface GuideArticleRowProps extends BookmarkProps {
  onOpen: (article: Article) => void
  number?: number
  excerpt?: string
}

export function GuideArticleRow({ article, number, onOpen, bookmarks, excerpt }: GuideArticleRowProps): React.JSX.Element {
  const { t, lang } = useI18n()
  const copy = article.content[lang]

  return (
    <li className="guide-article-item">
      <button type="button" onClick={() => onOpen(article)} data-guide-id={article.id} className="guide-article-row group">
        {number === undefined
          ? <img src={topicCover(article.topicId, true)} alt="" width="400" height="267" className="guide-result-image" loading="lazy" />
          : <span className="guide-article-number" aria-hidden="true">{formatNumber(lang, number)}</span>}
        <span className="guide-article-row-copy">
          <span className="guide-article-row-title">{copy.title}</span>
          <span className="guide-article-excerpt">{excerpt ?? copy.intro}</span>
          <span className="guide-reading-time">
            {number === undefined && <span>{topicById(article.topicId).copy[lang].title}</span>}
            <span><Clock3 size={14} aria-hidden="true" />{t('topic.read', { n: readMinutes(article, lang) })}</span>
          </span>
        </span>
      </button>
      <GuideBookmarkButton article={article} bookmarks={bookmarks} />
    </li>
  )
}

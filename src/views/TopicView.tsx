import { ArrowLeft } from 'lucide-react'
import { GuideArticleRow } from '../features/guides/GuideArticleRow'
import type { GuideBookmarks } from '../features/guides/useGuideBookmarks'
import { accentStyle } from '../lib/accent'
import { articlesForTopic, totalReadMinutesForTopic, type Article } from '../lib/articles'
import { useI18n } from '../lib/i18n'
import { topicById, topicCover } from '../lib/topics'
import { articleCount } from '../lib/translations'
import type { TopicId } from '../types'

interface TopicViewProps {
  topicId: TopicId
  bookmarks: GuideBookmarks
  onBack: () => void
  onOpenArticle: (article: Article) => void
}

export function TopicView({ topicId, bookmarks, onBack, onOpenArticle }: TopicViewProps): React.JSX.Element {
  const { t, lang } = useI18n()
  const topic = topicById(topicId)
  const articles = articlesForTopic(topic.id)

  return (
    <div className="guide-category" style={accentStyle(topic.accent)}>
      <div className="guide-return">
        <button type="button" onClick={onBack} aria-label={`${t('topic.back')}: ${t('nav.tips')}`} className="guide-back">
          <ArrowLeft size={18} aria-hidden="true" /><span>{t('nav.tips')}</span>
        </button>
      </div>
      <header className="guide-category-hero">
        <img src={topicCover(topic.id)} width="1200" height="800" alt="" className="guide-cover" fetchPriority="high" />
        <div className="guide-category-heading">
          <span className="guide-cover-label">{t('guides.category')}</span>
          <h1 tabIndex={-1}>{topic.copy[lang].title}</h1>
          <p>{topic.copy[lang].description}</p>
          <span className="guide-category-meta">{t('topic.meta', { articles: articleCount(lang, articles.length), minutes: totalReadMinutesForTopic(topic.id, lang) })}</span>
        </div>
      </header>

      <div className="guide-section-heading"><h2>{t('guides.inCategory')}</h2></div>
      <ol className="guide-article-list">
        {articles.map((article, index) => (
          <GuideArticleRow key={article.id} article={article} number={index + 1} bookmarks={bookmarks} onOpen={onOpenArticle} />
        ))}
      </ol>
    </div>
  )
}
export default TopicView

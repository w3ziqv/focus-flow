import type { Lang } from '../../domain/language'
import { ARTICLES, type Article } from '../../lib/articles'
import { topicById } from '../../lib/topics'

export const guides: readonly Article[] = Object.values(ARTICLES)

export interface GuideResult {
  article: Article
  excerpt: string
}

function normalize(text: string): string {
  // Polish ł does not decompose under Unicode normalization.
  return text.toLowerCase().normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replaceAll('ł', 'l')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

/** Search the selected translation and the shared source labels. Keep catalog order for ties. */
export function searchGuides(lang: Lang, query: string, saved?: ReadonlySet<string>): GuideResult[] {
  const phrase = normalize(query)
  if (query.trim() && !phrase) return []
  const terms = phrase.split(' ')
  const hits: Array<GuideResult & { rank: number }> = []

  for (const article of guides) {
    if (saved && !saved.has(article.id)) continue
    const copy = article.content[lang]
    if (!phrase) {
      hits.push({ article, excerpt: copy.intro, rank: 0 })
      continue
    }

    const title = normalize(copy.title)
    const category = normalize(topicById(article.topicId).copy[lang].title)
    const passages = [copy.intro, copy.evidence, ...copy.steps, copy.limits, ...article.sources.map(source => source.label)]
    const normalized = passages.map(normalize)
    const text = [title, category, ...normalized].join(' ')
    if (!terms.every(term => text.includes(term))) continue

    // A phrase in a title beats a category or body match. Show where a less obvious match came from.
    const rank = title.includes(phrase) ? 0 : category.includes(phrase) ? 1 : normalized[0].includes(phrase) ? 2 : 3
    const match = normalized.findIndex(passage => terms.every(term => passage.includes(term)))
    hits.push({ article, excerpt: rank === 3 && match > 0 ? passages[match] : copy.intro, rank })
  }

  return hits.sort((a, b) => a.rank - b.rank)
}

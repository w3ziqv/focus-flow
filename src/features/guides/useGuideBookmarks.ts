import { useMemo, useSyncExternalStore } from 'react'
import { getPersistence } from '../../lib/desktop/runtime'
import { loadLastSyncedProjectId, loadLastSyncedUid } from '../../lib/storage'
import { GUIDE_CATALOG, type ArticleId } from '../../lib/guides/catalog'

export interface GuideBookmarks {
  scope: string
  ids: ReadonlySet<ArticleId>
  toggle: (id: ArticleId) => boolean
}

// Device-only. Keep owners separate even if two Firebase projects issue the same UID.
function bookmarkKey(): string {
  return `ff3_guide_bookmarks_${JSON.stringify([loadLastSyncedProjectId(), loadLastSyncedUid()])}`
}

function parseIds(raw: string | null): Set<ArticleId> {
  const ids = new Set<ArticleId>()
  if (!raw) return ids
  try {
    const items: unknown = JSON.parse(raw)
    if (Array.isArray(items)) {
      for (const id of items) {
        if (typeof id === 'string' && Object.hasOwn(GUIDE_CATALOG, id)) ids.add(id as ArticleId)
      }
    }
  } catch { /* Invalid bookmarks should never prevent access to guides. */ }
  return ids
}

function read(scope: string): string | null {
  try { return getPersistence().getItem(scope) } catch { return null }
}

function subscribe(refresh: () => void): () => void {
  window.addEventListener('storage', refresh)
  window.addEventListener('focus-flow:sync-state', refresh)
  window.addEventListener('focus-flow:guide-bookmarks', refresh)
  return () => {
    window.removeEventListener('storage', refresh)
    window.removeEventListener('focus-flow:sync-state', refresh)
    window.removeEventListener('focus-flow:guide-bookmarks', refresh)
  }
}

export function useGuideBookmarks(): GuideBookmarks {
  const scope = useSyncExternalStore(subscribe, bookmarkKey)
  const raw = useSyncExternalStore(subscribe, () => read(scope))
  const ids = useMemo(() => parseIds(raw), [raw])

  function toggle(id: ArticleId): boolean {
    if (scope !== bookmarkKey()) return false
    try {
      // Read again before writing so an update from another tab is not dropped.
      const storage = getPersistence()
      const next = parseIds(storage.getItem(scope))
      if (ids.has(id)) next.delete(id)
      else next.add(id)
      if (next.size) storage.setItem(scope, JSON.stringify([...next]))
      else storage.removeItem(scope)
    } catch { return false }
    window.dispatchEvent(new Event('focus-flow:guide-bookmarks'))
    return true
  }

  return { scope, ids, toggle }
}

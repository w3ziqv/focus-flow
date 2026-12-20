import type { SessionSnapshotV2 } from '../types'
import { loadSession, saveSession } from './storage'
import { sessionId } from './timerSession'

// Local to the origin and separate from the session or backup format. A stale
// request for one run must never overwrite the request for a newer deadline.
export const PENDING_PAUSE_PREFIX = 'focus-flow:pending-pause:'

function pauseKey(snapshot: SessionSnapshotV2 | null): string | null {
  return snapshot?.running && snapshot.endTs !== null
    ? `${PENDING_PAUSE_PREFIX}${snapshot.endTs}:${sessionId(snapshot)}`
    : null
}

export function recordPendingPause(id: string, deadline: number, at: number): string | null {
  if (at >= deadline) return null
  const snapshot = loadSession()
  const key = pauseKey(snapshot)
  if (!key || snapshot?.endTs !== deadline || sessionId(snapshot) !== id) return null
  try {
    if (localStorage.getItem(key) === null) localStorage.setItem(key, String(at))
    return key
  } catch {
    // When storage is unavailable, the live timer still accepts the click.
    return null
  }
}

export function clearObsoletePause(key: string): void {
  if (key !== pauseKey(loadSession())) {
    try { localStorage.removeItem(key) } catch { /* Storage may be disabled. */ }
  }
}

/** Called under the same lock as start, wake, completion and session edits. */
export function settlePendingPause(
  current: SessionSnapshotV2 | null,
): { snapshot: SessionSnapshotV2; persisted: boolean } | null {
  const key = pauseKey(current)
  if (!key || !current || current.endTs === null) return null
  let value: string | null
  try { value = localStorage.getItem(key) } catch { return null }
  if (value === null) return null
  const requestedAt = Number(value)
  // Old clients could leave a pause at or after expiry. It must not swallow a completion.
  if (!Number.isSafeInteger(requestedAt) || requestedAt <= 0 || requestedAt >= current.endTs) {
    try { localStorage.removeItem(key) } catch { /* An invalid request is ignored on every read. */ }
    return null
  }

  const snapshot = {
    ...current,
    id: sessionId(current) ?? undefined,
    running: false,
    endTs: null,
    remainingMs: current.endTs - requestedAt,
  }
  const persisted = saveSession(snapshot)
  if (persisted) {
    try { localStorage.removeItem(key) } catch { /* The paused snapshot is already durable. */ }
  }
  return { snapshot, persisted }
}

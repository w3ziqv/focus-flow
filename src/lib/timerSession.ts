import type { ChecklistItem, Mode, SessionSnapshotV2, Settings } from '../types'
import { calculateNextPhase, durationOfMode, roundInCycle } from './timerCore'

/** A deadline is the only running flag in memory. Persist the flag for older clients. */
export interface LiveSession extends Omit<SessionSnapshotV2, 'running'> {
  phaseSettings: Settings
  checklist: ChecklistItem[]
}

export function sessionId(snapshot: SessionSnapshotV2 | null): string | null {
  // Older running snapshots have no ID. Use the same key as cold-start recovery.
  return snapshot?.id ?? (snapshot?.running && snapshot.endTs !== null ? `wake_${snapshot.endTs.toString(36)}` : null)
}

export function restoreSession(snapshot: SessionSnapshotV2 | null, settings: Settings, now: number): LiveSession {
  const phaseSettings = snapshot?.phaseSettings ?? settings
  const mode = snapshot?.mode ?? 'focus'
  const endTs = snapshot?.running ? snapshot.endTs : null
  return {
    id: sessionId(snapshot) ?? undefined,
    phaseSettings,
    mode,
    round: roundInCycle(snapshot?.round ?? 0, phaseSettings.rounds),
    endTs,
    remainingMs: endTs === null
      ? snapshot?.remainingMs ?? durationOfMode(phaseSettings, mode)
      : Math.max(0, endTs - now),
    task: snapshot?.task ?? '',
    taskDone: snapshot?.taskDone ?? false,
    checklist: snapshot?.checklist ?? [],
  }
}

/** Reset, mode changes and manual settings saves all cancel a reserved start. */
export function resetPhase(session: LiveSession, phaseSettings: Settings, mode: Mode = session.mode): LiveSession {
  return {
    ...session,
    phaseSettings,
    mode,
    round: roundInCycle(session.round, phaseSettings.rounds),
    id: undefined,
    endTs: null,
    remainingMs: durationOfMode(phaseSettings, mode),
    taskDone: false,
  }
}

export function advancePhase(session: LiveSession, settings: Settings): LiveSession {
  const { nextMode, nextRound } = calculateNextPhase(session.mode, session.round, settings.rounds)
  return { ...resetPhase(session, settings, nextMode), round: nextRound }
}

export function refreshIdlePhase(session: LiveSession, settings: Settings): LiveSession {
  // A pause immediately after Start can still have the full duration left.
  if (session.id || session.endTs !== null || session.remainingMs !== durationOfMode(session.phaseSettings, session.mode)) {
    return session
  }
  return { ...resetPhase(session, settings), taskDone: session.taskDone }
}

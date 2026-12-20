import type {
  GoalSettings,
  InterfacePrefs,
  Lang,
  MilestoneRecord,
  SessionLogEntryV2,
  Settings,
  SoundPreferences,
  StatsV2,
  TaskPreset,
  Theme,
  WebhookSettings,
} from '../types'
import {
  commitHistory,
  MAX_SESSIONS,
  loadGoals,
  loadInstallDismissed,
  loadInterface,
  loadLang,
  systemLang,
  loadMilestones,
  loadOnboardingDone,
  loadPresets,
  loadSessions,
  loadSettings,
  loadSoundPreferences,
  loadStats,
  loadTombstones,
  loadTheme,
  loadVolume,
  loadWebhookSettings,
  sanitizeSessionEntry,
  saveGoals,
  saveInstallDismissed,
  saveInterface,
  saveLang,
  saveOnboardingDone,
  savePresets,
  saveSessions,
  saveSettings,
  saveSoundPreferences,
  saveStats,
  saveTheme,
  saveVolume,
  saveWebhookSettings,
  updateSessionTask as storageUpdateSessionTask,
} from './storage'
import { deleteSessionWithStats, evaluateMilestones } from './stats'
import { creditFocusSession } from '../domain/sessionStatistics'

export interface RecordSessionResult {
  session: SessionLogEntryV2
  stats: StatsV2
  goalReached: boolean
  milestones: MilestoneRecord[]
}

export interface UserPreferences {
  lang: Lang
  theme: Theme
  volume: number
  sound: SoundPreferences
  interface: InterfacePrefs
  webhook: WebhookSettings
  goals: GoalSettings
}

/** Coordinates local sessions, aggregate statistics and user preferences. */
export class FocusStore {
  // --- Session coordination ---

  public static getSessions(): SessionLogEntryV2[] {
    return loadSessions()
  }

  /**
   * Records a completed focus session once per visible session identity:
   * 1. Appends session to log with sanitized fields.
   * 2. Increments aggregate statistics and daily history.
   * 3. Checks if the session crossed the daily target goal threshold.
   * 4. Evaluates Zen milestone seals idempotently.
   */
  public static recordSession(entry: {
    id?: string
    date?: string
    minutes: number
    task?: string | null
    checklist?: SessionLogEntryV2['checklist']
  }, currentStats: StatsV2 = loadStats(), now: Date = new Date()): RecordSessionResult {
    const requested: SessionLogEntryV2 = {
      id: entry.id || crypto.randomUUID(),
      date: entry.date || now.toISOString(),
      minutes: Math.max(1, Math.round(entry.minutes)),
      task: entry.task ?? null,
      checklist: entry.checklist,
    }
    const unchanged = (session: SessionLogEntryV2): RecordSessionResult => ({
      session, stats: loadStats(), goalReached: false, milestones: loadMilestones(),
    })

    const session = sanitizeSessionEntry(requested)
    if (!session) return unchanged(requested)
    const previous = loadSessions()
    const existing = previous.find(candidate => candidate.id === session.id)
    if (existing) return unchanged(existing)
    if (loadTombstones().some(tombstone => tombstone.id === session.id)) return unchanged(session)

    const sessions = [session, ...previous].slice(0, MAX_SESSIONS)
    const updated = creditFocusSession(currentStats, session.minutes, new Date(session.date), now)
    const milestones = evaluateMilestones(loadMilestones(), updated, sessions)
    const stats = { ...updated, milestones }
    const goals = loadGoals()
    const today = now.toDateString()
    const goalReached = goals.enabled && goals.dailyTargetMinutes > 0 &&
      (currentStats.history[today] ?? 0) < goals.dailyTargetMinutes &&
      (stats.history[today] ?? 0) >= goals.dailyTargetMinutes

    const saved = commitHistory(() => {
      saveSessions(sessions)
      saveStats(stats)
    })
    return saved ? { session, stats, goalReached, milestones } : unchanged(session)
  }

  /**
   * Deletes a session record and adjusts aggregate statistics through the storage facade.
   */
  public static deleteSession(sessionId: string): {
    sessions: SessionLogEntryV2[]
    stats: StatsV2
    deleted: SessionLogEntryV2 | null
  } {
    return deleteSessionWithStats(sessionId)
  }

  public static updateSessionTask(id: string, task: string | null): SessionLogEntryV2[] {
    return storageUpdateSessionTask(id, task)
  }

  // --- Stats & Milestones ---

  public static getStats(): StatsV2 {
    return loadStats()
  }

  public static updateStats(patch: Partial<StatsV2>): StatsV2 {
    const current = loadStats()
    const updated = { ...current, ...patch }
    saveStats(updated)
    return updated
  }

  public static getMilestones(): MilestoneRecord[] {
    return loadMilestones()
  }

  // --- Settings ---

  public static getSettings(): Settings {
    return loadSettings()
  }

  public static updateSettings(patch: Partial<Settings>): Settings {
    const current = loadSettings()
    const updated = { ...current, ...patch }
    saveSettings(updated)
    return updated
  }

  // --- Task Presets ---

  public static getPresets(): TaskPreset[] {
    return loadPresets()
  }

  public static savePresets(presets: TaskPreset[]): void {
    savePresets(presets)
  }

  // --- User Preferences Bundle ---

  public static getPreferences(): UserPreferences {
    return {
      lang: loadLang() ?? systemLang(),
      theme: loadTheme() ?? 'light',
      volume: loadVolume(),
      sound: loadSoundPreferences(),
      interface: loadInterface(),
      webhook: loadWebhookSettings(),
      goals: loadGoals(),
    }
  }

  public static updatePreferences(patch: Partial<UserPreferences>): UserPreferences {
    if (patch.lang !== undefined) saveLang(patch.lang)
    if (patch.theme !== undefined) saveTheme(patch.theme)
    if (patch.volume !== undefined) saveVolume(patch.volume)
    if (patch.sound !== undefined) saveSoundPreferences(patch.sound)
    if (patch.interface !== undefined) saveInterface(patch.interface)
    if (patch.webhook !== undefined) saveWebhookSettings(patch.webhook)
    if (patch.goals !== undefined) saveGoals(patch.goals)
    return this.getPreferences()
  }

  // --- Onboarding & Install Flags ---

  public static isOnboardingDone(): boolean {
    return loadOnboardingDone()
  }

  public static setOnboardingDone(): void {
    saveOnboardingDone()
  }

  public static isInstallDismissed(): boolean {
    return loadInstallDismissed()
  }

  public static setInstallDismissed(): void {
    saveInstallDismissed()
  }
}

import type {
  BackupFile,
  BackupFileAny,
  BackupFileV2,
  BackupSound,
  CustomSound,
  ImportError,
  ImportResult,
  ImportSuccess,
  SessionLogEntryV2,
  TaskPreset,
} from '../types'
import {
  isInterface,
  isSettings,
  isStats,
  isTaskPreset,
  loadInterface,
  loadLang,
  loadLastSyncedProjectId,
  loadLastSyncedUid,
  loadPresets,
  loadSessions,
  loadSettings,
  loadSoundPreferences,
  loadStats,
  loadTheme,
  loadVolume,
  sanitizeSessionEntry,
  saveCustomSounds,
  saveInterface,
  saveLang,
  savePresets,
  saveSessions,
  saveSettings,
  saveSoundPreferences,
  saveStats,
  saveTheme,
  saveVolume,
  systemLang,
  withStorageTransaction,
} from './storage'
import { discardStagedSounds, exportSounds, stageSounds } from './dataPortAudio'
import { isValidTheme } from './theme'
import { isLang } from '../domain/language'

export type {
  BackupSound,
  BackupFile,
  BackupFileV2,
  BackupFileAny,
  ImportResult,
  ImportSuccess,
  ImportError,
}

function captureOwner(): () => boolean {
  const uid = loadLastSyncedUid()
  const project = loadLastSyncedProjectId()
  return () => loadLastSyncedUid() === uid && loadLastSyncedProjectId() === project
}

/** Read the core snapshot together, before waiting for any audio files. */
export async function exportData(): Promise<BackupFileV2> {
  const sameOwner = captureOwner()
  const backup: BackupFileV2 = {
    app: 'focus-flow',
    version: 2,
    exportedAt: new Date().toISOString(),
    data: {
      settings: loadSettings(),
      stats: loadStats(),
      sessions: loadSessions(),
      presets: loadPresets(),
      lang: loadLang() ?? systemLang(),
      theme: loadTheme() ?? 'light',
      volume: loadVolume(),
      interface: loadInterface(),
      sounds: await exportSounds(),
    },
  }
  if (!sameOwner()) throw new Error('Backup owner changed during export')
  return backup
}

export async function exportDataString(): Promise<string> {
  return JSON.stringify(await exportData(), null, 2)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isVolume(value: unknown): value is number {
  return typeof value === 'number' && value >= 0 && value <= 1
}

/** Checks the envelope. Import validates individual records before writing. */
export function isBackupFile(val: unknown): val is BackupFileAny {
  if (!isRecord(val) || val.app !== 'focus-flow') return false
  if (typeof val.exportedAt !== 'string' || Number.isNaN(Date.parse(val.exportedAt))) return false
  const { data } = val
  if (!isRecord(data) || !isRecord(data.settings) || !isRecord(data.stats)) return false
  if (val.version === 1) {
    return (data.sounds === undefined || Array.isArray(data.sounds)) &&
      (data.lang === undefined || isLang(data.lang)) &&
      (data.theme === undefined || isValidTheme(data.theme)) &&
      (data.volume === undefined || isVolume(data.volume))
  }
  return val.version === 2 &&
    Array.isArray(data.sessions) && Array.isArray(data.presets) && Array.isArray(data.sounds) &&
    isLang(data.lang) && isValidTheme(data.theme) && isVolume(data.volume) && isRecord(data.interface)
}

export const MAX_BACKUP_SIZE_BYTES: number = 250 * 1024 * 1024

function sizeError(): ImportError {
  return { success: false, reason: 'size', error: 'Backup file exceeds maximum allowed size (250 MB)' }
}

function ownerError(): ImportError {
  return { success: false, reason: 'owner', error: 'Backup owner changed during import' }
}

export async function importBackupFile(file: File): Promise<ImportResult> {
  if (file.size > MAX_BACKUP_SIZE_BYTES) return sizeError()
  const sameOwner = captureOwner()
  let text: string
  try {
    text = await file.text()
  } catch {
    return { success: false, error: 'Backup file could not be read' }
  }
  if (!sameOwner()) return ownerError()
  return importData(text)
}

/** Reconcile the legacy volume key with the preferences the player actually reads. */
function restoreAudio(volume: number | undefined, sounds: CustomSound[] | null): void {
  if (volume === undefined && sounds === null) return
  const prefs = loadSoundPreferences()
  if (sounds !== null) {
    saveCustomSounds(sounds)
    // The replacement library has fresh IDs. A previous selection is now stale.
    if (prefs.baseTexture.startsWith('custom:')) prefs.baseTexture = 'none'
  }
  if (volume !== undefined) prefs.volume = volume
  saveSoundPreferences(prefs)
  if (volume !== undefined) saveVolume(volume)
}

async function commitBackup(
  sounds: unknown[] | null,
  volume: number | undefined,
  count: number,
  apply: () => void,
): Promise<ImportResult> {
  const sameOwner = captureOwner()
  const staged: CustomSound[] = []
  let saved = false
  try {
    if (sounds?.length) await stageSounds(sounds, staged)
    if (!sameOwner()) return ownerError()
    saved = withStorageTransaction(() => {
      restoreAudio(volume, sounds === null ? null : staged)
      apply()
    })
    if (saved) return { success: true, count }
  } catch {
    // A failed recording write must also roll back earlier staged files.
  } finally {
    if (!saved) await discardStagedSounds(staged)
  }
  return { success: false, reason: 'storage', error: 'Backup could not be saved: storage is unavailable or full' }
}

/**
 * Safely parses JSON with strict boundary validation, prototype pollution detection,
 * and version detection (v1 backward-compatible migration vs v2 full snapshot restore).
 * Returns { success: true, count: number } on success, or { success: false, error: string } on failure.
 */
export async function importData(raw: string, maxSizeBytes: number = MAX_BACKUP_SIZE_BYTES): Promise<ImportResult> {
  if (typeof raw !== 'string') {
    return { success: false, error: 'Invalid input: backup payload must be a string' }
  }

  // Guard against massive JSON files crashing the thread (max 250 MB)
  if (raw.length > maxSizeBytes || new Blob([raw]).size > maxSizeBytes) {
    return sizeError()
  }

  let protoPollutionDetected = false
  let parsed: unknown
  try {
    parsed = JSON.parse(raw, (key, value) => {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
        protoPollutionDetected = true
        return undefined
      }
      return value
    })
  } catch {
    return { success: false, error: 'Malformed JSON: unable to parse backup file' }
  }

  if (protoPollutionDetected) {
    return { success: false, error: 'Security violation: prototype pollution payload detected' }
  }

  if (!isRecord(parsed)) {
    return { success: false, error: 'Invalid backup file: root must be an object' }
  }

  const file = parsed

  if (file.app !== 'focus-flow') {
    return { success: false, error: "Unsupported application: expected 'focus-flow'" }
  }

  if (file.version !== 1 && file.version !== 2) {
    const version = typeof file.version === 'number' || typeof file.version === 'string' ? String(file.version).slice(0, 80) : 'invalid'
    return { success: false, error: `Unsupported backup version: ${version}` }
  }

  if (typeof file.exportedAt !== 'string' || Number.isNaN(Date.parse(file.exportedAt))) {
    return { success: false, error: 'Invalid backup file: missing or invalid exportedAt timestamp' }
  }

  if (!isRecord(file.data)) {
    return { success: false, error: 'Invalid backup file: missing or malformed data payload' }
  }

  const data = file.data

  // Legacy files can contain only a subset of settings and no history.
  if (file.version === 1) {
    const sounds = Array.isArray(data.sounds) ? data.sounds : null
    const volume = typeof data.volume === 'number' && Number.isFinite(data.volume)
      ? Math.min(1, Math.max(0, data.volume))
      : undefined
    return commitBackup(sounds, volume, 0, () => {
      const settings = isRecord(data.settings) && isSettings(data.settings)
      const stats = isStats(data.stats)
      if (settings) saveSettings(settings)
      if (stats) saveStats(stats)
      if (isLang(data.lang)) saveLang(data.lang)
      if (isValidTheme(data.theme)) saveTheme(data.theme)
    })
  }

  // Version 2: validates and sanitizes all fields and persists to storage
  if (!isRecord(data.settings)) {
    return { success: false, error: 'Invalid backup file: missing or invalid settings' }
  }
  const settings = isSettings(data.settings)
  if (!settings) {
    return { success: false, error: 'Invalid backup file: settings failed validation' }
  }

  if (!isRecord(data.stats)) {
    return { success: false, error: 'Invalid backup file: missing or invalid stats' }
  }
  const stats = isStats(data.stats)
  if (!stats) {
    return { success: false, error: 'Invalid backup file: stats failed validation' }
  }

  if (!Array.isArray(data.sessions)) {
    return { success: false, error: 'Invalid backup file: sessions must be an array' }
  }
  const sanitizedSessions: SessionLogEntryV2[] = []
  const sessionIds = new Set<string>()
  for (const item of data.sessions) {
    const sanitized = sanitizeSessionEntry(item)
    if (!sanitized) {
      return { success: false, error: 'Invalid backup file: corrupted session entry detected' }
    }
    if (sessionIds.has(sanitized.id)) {
      return { success: false, error: 'Invalid backup file: duplicate session ID' }
    }
    sessionIds.add(sanitized.id)
    sanitizedSessions.push(sanitized)
  }

  if (!Array.isArray(data.presets)) {
    return { success: false, error: 'Invalid backup file: presets must be an array' }
  }
  const sanitizedPresets: TaskPreset[] = []
  for (const item of data.presets) {
    const sanitized = isTaskPreset(item)
    if (!sanitized) {
      return { success: false, error: 'Invalid backup file: corrupted task preset detected' }
    }
    sanitizedPresets.push(sanitized)
  }

  if (!isRecord(data.interface)) {
    return { success: false, error: 'Invalid backup file: interface must be an object' }
  }
  const interfacePrefs = isInterface(data.interface)
  if (!interfacePrefs) {
    return { success: false, error: 'Invalid backup file: interface failed validation' }
  }
  if (!Array.isArray(data.sounds)) {
    return { success: false, error: 'Invalid backup file: sounds must be an array' }
  }
  if (!isLang(data.lang)) {
    return { success: false, error: 'Invalid backup file: unsupported language' }
  }

  if (!isValidTheme(data.theme)) {
    return { success: false, error: 'Invalid backup file: theme must be "light" or "dark" (or obsidian, sage, eink)' }
  }
  if (!isVolume(data.volume)) {
    return { success: false, error: 'Invalid backup file: volume must be a number between 0 and 1' }
  }

  const { lang, theme } = data
  return commitBackup(data.sounds, data.volume, sanitizedSessions.length, () => {
    // Only an explicit preference change may turn masking off. Check again
    // at commit time in case the user enabled it while files were loading.
    const maskTaskTitlesInCloud = loadInterface().maskTaskTitlesInCloud === true || interfacePrefs.maskTaskTitlesInCloud === true
    saveSettings(settings)
    saveStats(stats)
    saveSessions(sanitizedSessions)
    savePresets(sanitizedPresets)
    saveInterface({ ...interfacePrefs, maskTaskTitlesInCloud })
    saveLang(lang)
    saveTheme(theme)
  })
}

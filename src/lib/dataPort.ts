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
  MAX_SOUND_SIZE,
  isInterface,
  isSettings,
  isStats,
  isTaskPreset,
  loadCustomSounds,
  loadInterface,
  loadLang,
  systemLang,
  loadPresets,
  loadSessions,
  loadSettings,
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
  saveStats,
  saveTheme,
  saveVolume,
  withStorageTransaction,
} from './storage'
import { getSoundBlob, isAudioUpload, probeAudio, putSound, deleteSound } from './soundStore'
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


function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error ?? new Error('Blob read failed'))
    reader.readAsDataURL(blob)
  })
}

/**
 * Snapshot of complete user state as Schema v2 portable JSON document.
 * Captures settings, stats, sessions, presets, custom sound audio, language, theme, volume, and interface prefs.
 */
export async function exportData(): Promise<BackupFileV2> {
  const sounds: BackupSound[] = []
  for (const sound of loadCustomSounds()) {
    if (sound.dataUrl !== undefined) {
      sounds.push({ id: sound.id, name: sound.name, audio: sound.dataUrl })
      continue
    }
    try {
      const blob = await getSoundBlob(sound.id)
      if (blob) sounds.push({ id: sound.id, name: sound.name, audio: await blobToDataUrl(blob) })
    } catch {
      // Unreadable blob — the rest of the backup is worth saving without this audio.
    }
  }
  return {
    app: 'focus-flow',
    version: 2,
    exportedAt: new Date().toISOString(),
    data: {
      settings: loadSettings(),
      stats: loadStats(),
      sessions: loadSessions(),
      presets: loadPresets(),
      sounds,
      lang: loadLang() ?? systemLang(),
      theme: loadTheme() ?? 'light',
      volume: loadVolume(),
      interface: loadInterface(),
    },
  }
}

/** Formatted JSON string of exportData(). */
export async function exportDataString(): Promise<string> {
  const backup = await exportData()
  return JSON.stringify(backup, null, 2)
}

/** Type predicate validating if value has the envelope shape of a Focus Flow backup file (v1 or v2). */
export function isBackupFile(val: unknown): val is BackupFileAny {
  if (typeof val !== 'object' || val === null || Array.isArray(val)) {
    return false
  }
  const obj = val as Record<string, unknown>
  if (obj.app !== 'focus-flow') {
    return false
  }
  if (typeof obj.exportedAt !== 'string' || Number.isNaN(Date.parse(obj.exportedAt))) {
    return false
  }
  if (typeof obj.data !== 'object' || obj.data === null || Array.isArray(obj.data)) {
    return false
  }
  const data = obj.data as Record<string, unknown>

  if (obj.version === 1) {
    if (typeof data.settings !== 'object' || data.settings === null) return false
    if (typeof data.stats !== 'object' || data.stats === null) return false
    if (data.sounds !== undefined && !Array.isArray(data.sounds)) return false
    if (data.lang !== undefined && !isLang(data.lang)) return false
    if (
      data.theme !== undefined &&
      data.theme !== 'light' &&
      data.theme !== 'dark' &&
      data.theme !== 'obsidian' &&
      data.theme !== 'sage' &&
      data.theme !== 'eink'
    )
      return false
    if (data.volume !== undefined && (typeof data.volume !== 'number' || data.volume < 0 || data.volume > 1)) return false
    return true
  }

  if (obj.version === 2) {
    if (typeof data.settings !== 'object' || data.settings === null) return false
    if (typeof data.stats !== 'object' || data.stats === null) return false
    if (!Array.isArray(data.sessions)) return false
    if (!Array.isArray(data.presets)) return false
    if (!Array.isArray(data.sounds)) return false
    if (!isLang(data.lang)) return false
    if (
      data.theme !== 'light' &&
      data.theme !== 'dark' &&
      data.theme !== 'obsidian' &&
      data.theme !== 'sage' &&
      data.theme !== 'eink'
    )
      return false
    if (typeof data.volume !== 'number' || data.volume < 0 || data.volume > 1) return false
    if (typeof data.interface !== 'object' || data.interface === null) return false
    return true
  }

  return false
}

async function restoreSounds(sounds: unknown[]): Promise<CustomSound[]> {
  const metas: CustomSound[] = []
  for (const entry of sounds) {
    if (typeof entry !== 'object' || entry === null) continue
    const v = entry as Record<string, unknown>
    if (typeof v.id !== 'string' || !v.id.trim() || v.id.length > 64 || typeof v.name !== 'string' || v.name.length > 200) continue
    const audio = typeof v.audio === 'string' ? v.audio : typeof v.dataUrl === 'string' ? v.dataUrl : null
    if (audio !== null && !audio.startsWith('data:audio/')) continue
    // Never write over an id that may exist locally: a partially failed
    // import must not replace existing audio. Metadata switches to the fresh
    // ids only when the whole import commits.
    const id = crypto.randomUUID()
    if (audio !== null) {
      try {
        const blob = await (await fetch(audio)).blob()
        if (blob.size > MAX_SOUND_SIZE || !isAudioUpload({ type: blob.type, name: v.name })) continue
        if (!(await probeAudio(blob))) continue
        await putSound(id, v.name, blob)
      } catch {
        continue
      }
    }
    metas.push({ id, name: v.name })
  }
  return metas
}

/** Remove blobs staged by an import whose core commit failed. */
async function discardImportedSounds(sounds: CustomSound[]): Promise<void> {
  await Promise.allSettled(sounds.map(sound => deleteSound(sound.id)))
}

export const MAX_BACKUP_SIZE_BYTES: number = 250 * 1024 * 1024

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
    return { success: false, error: 'Backup file exceeds maximum allowed size (250 MB)' }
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

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { success: false, error: 'Invalid backup file: root must be an object' }
  }

  const file = parsed as Record<string, unknown>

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

  if (typeof file.data !== 'object' || file.data === null || Array.isArray(file.data)) {
    return { success: false, error: 'Invalid backup file: missing or malformed data payload' }
  }

  const data = file.data as Record<string, unknown>

  // Version 1: restores settings, stats, sounds, lang, theme, volume
  // Preserves existing sessions, presets, and interface without data loss or exceptions.
  if (file.version === 1) {
    const sounds = Array.isArray(data.sounds) ? await restoreSounds(data.sounds) : null
    const saved = withStorageTransaction(() => {
      if (data.settings !== undefined) {
        const sanitizedSettings = isSettings(data.settings)
        if (sanitizedSettings) {
          saveSettings(sanitizedSettings)
        }
      }

      if (data.stats !== undefined) {
        const sanitizedStats = isStats(data.stats)
        if (sanitizedStats) {
          saveStats(sanitizedStats)
        }
      }

      if (isLang(data.lang)) {
        saveLang(data.lang)
      }

      if (
        data.theme === 'dark' ||
        data.theme === 'light' ||
        data.theme === 'obsidian' ||
        data.theme === 'sage' ||
        data.theme === 'eink'
      ) {
        saveTheme(data.theme)
      }

      if (typeof data.volume === 'number' && Number.isFinite(data.volume)) {
        saveVolume(Math.min(1, Math.max(0, data.volume)))
      }
      if (sounds !== null) saveCustomSounds(sounds)
    })
    if (!saved) {
      await discardImportedSounds(sounds ?? [])
      return { success: false, reason: 'storage', error: 'Backup could not be saved: storage is unavailable or full' }
    }
    return { success: true, count: 0 }
  }

  // Version 2: validates and sanitizes all fields and persists to storage
  if (typeof data.settings !== 'object' || data.settings === null || Array.isArray(data.settings)) {
    return { success: false, error: 'Invalid backup file: missing or invalid settings' }
  }
  const settings = isSettings(data.settings)
  if (!settings) {
    return { success: false, error: 'Invalid backup file: settings failed validation' }
  }

  if (typeof data.stats !== 'object' || data.stats === null || Array.isArray(data.stats)) {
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
  for (const item of data.sessions) {
    const sanitized = sanitizeSessionEntry(item)
    if (!sanitized) {
      return { success: false, error: 'Invalid backup file: corrupted session entry detected' }
    }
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

  if (typeof data.interface !== 'object' || data.interface === null || Array.isArray(data.interface)) {
    return { success: false, error: 'Invalid backup file: interface must be an object' }
  }
  const interfacePrefs = isInterface(data.interface)
  if (!interfacePrefs) {
    return { success: false, error: 'Invalid backup file: interface failed validation' }
  }
  // Importing a backup may enable the task-title mask but never disable it:
  // only an explicit decision in settings can turn protection off.
  const safeInterface = { ...interfacePrefs, maskTaskTitlesInCloud: loadInterface().maskTaskTitlesInCloud || interfacePrefs.maskTaskTitlesInCloud === true }

  if (!Array.isArray(data.sounds)) {
    return { success: false, error: 'Invalid backup file: sounds must be an array' }
  }
  if (!isLang(data.lang)) {
    return { success: false, error: 'Invalid backup file: unsupported language' }
  }

  if (
    data.theme !== 'light' &&
    data.theme !== 'dark' &&
    data.theme !== 'obsidian' &&
    data.theme !== 'sage' &&
    data.theme !== 'eink'
  ) {
    return { success: false, error: 'Invalid backup file: theme must be "light" or "dark" (or obsidian, sage, eink)' }
  }

  if (typeof data.volume !== 'number' || !Number.isFinite(data.volume) || data.volume < 0 || data.volume > 1) {
    return { success: false, error: 'Invalid backup file: volume must be a number between 0 and 1' }
  }

  // Commit core fields together, including the outbox. Failed writes must not
  // publish a partially imported snapshot or report success.
  const lang = data.lang, theme = data.theme, volume = data.volume
  const sounds = await restoreSounds(data.sounds)
  const saved = withStorageTransaction(() => {
    saveSettings(settings)
    saveStats(stats)
    saveSessions(sanitizedSessions)
    savePresets(sanitizedPresets)
    saveInterface(safeInterface)
    saveLang(lang)
    saveTheme(theme)
    saveVolume(volume)
    saveCustomSounds(sounds)
  })
  if (!saved) {
    await discardImportedSounds(sounds)
    return { success: false, reason: 'storage', error: 'Backup could not be saved: storage is unavailable or full' }
  }

  return { success: true, count: sanitizedSessions.length }
}


import type { BackupSound, CustomSound } from '../types'
import { deleteSound, getSoundBlob, probeAudio, putSound } from './soundStore'
import { loadCustomSounds, MAX_SOUND_SIZE } from './storage'

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error ?? new Error('Blob read failed'))
    reader.onabort = () => reject(new Error('Blob read cancelled'))
    reader.readAsDataURL(blob)
  })
}

export async function exportSounds(): Promise<BackupSound[]> {
  const sounds: BackupSound[] = []
  for (const { id, name, dataUrl } of loadCustomSounds()) {
    if (dataUrl !== undefined) {
      sounds.push({ id, name, audio: dataUrl })
      continue
    }
    try {
      const blob = await getSoundBlob(id)
      if (blob) sounds.push({ id, name, audio: await blobToDataUrl(blob) })
    } catch {
      // Keep the rest of the backup if a local recording is unreadable.
    }
  }
  return sounds
}

// The deployed CSP blocks fetch(data:...). Decode FileReader's data URLs locally.
// Native recordings saved as raw bytes can have no MIME type. All recordings,
// including those from desktop, pass through the browser's audio decoder below.
function decodeRecording(url: string): Blob | null {
  const comma = url.indexOf(',')
  if (comma < 0 || !url.startsWith('data:')) return null
  const metadata = url.slice(5, comma).toLowerCase().split(';')
  if (metadata.at(-1) !== 'base64') return null
  let type = metadata[0]
  if (!type || type === 'application/octet-stream') type = 'audio/unknown'
  if (!type.startsWith('audio/')) return null

  // Keep the temporary binary string small, even for large recordings.
  const chunkSize = 64 * 1024 // divisible by four base64 characters
  const parts: BlobPart[] = []
  let bytes = 0
  try {
    for (let i = comma + 1; i < url.length; i += chunkSize) {
      const raw = atob(url.slice(i, i + chunkSize))
      bytes += raw.length
      if (bytes > MAX_SOUND_SIZE) return null
      const part = new Uint8Array(raw.length)
      for (let j = 0; j < raw.length; j++) part[j] = raw.charCodeAt(j)
      parts.push(part)
    }
  } catch {
    return null
  }
  return bytes ? new Blob(parts, { type }) : null
}

/** Use fresh IDs so a failed import never overwrites a local recording. */
export async function stageSounds(entries: unknown[], staged: CustomSound[]): Promise<void> {
  for (const entry of entries) {
    if (typeof entry !== 'object' || entry === null) continue
    const { id, name, audio, dataUrl } = entry as Record<string, unknown>
    if (typeof id !== 'string' || !id.trim() || id.length > 64 || typeof name !== 'string' || name.length > 200) continue
    const url = typeof audio === 'string' ? audio : dataUrl
    if (typeof url !== 'string') continue
    const blob = decodeRecording(url)
    if (!blob || !(await probeAudio(blob))) continue
    const sound = { id: crypto.randomUUID(), name }
    staged.push(sound)
    await putSound(sound.id, sound.name, blob)
  }
}

export async function discardStagedSounds(sounds: CustomSound[]): Promise<void> {
  await Promise.allSettled(sounds.map(sound => deleteSound(sound.id)))
}

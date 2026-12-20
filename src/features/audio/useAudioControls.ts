import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { audioSubsystem } from '../../lib/audioSubsystem'
import { useI18n } from '../../lib/i18n'
import { isRemoteWrite } from '../../lib/sync/outbox'
import type { Lang } from '../../domain/language'
import type { AmbientSound, BaseSoundTexture, BinauralMode, CustomSound, SoundPreferences } from '../../types'

const removalFailed: Record<Lang, string> = {
  pl: 'Nie udało się całkowicie usunąć nagrania z tego urządzenia.',
  en: 'Could not fully remove the recording from this device.',
  es: 'No se pudo eliminar por completo la grabación de este dispositivo.',
  zh: '未能从此设备完全删除录音。',
}

export interface AudioControls {
  sounds: CustomSound[]
  prefs: SoundPreferences
  message: string | null
  reload: () => Promise<void>
  addFile: (file: File) => Promise<void>
  remove: (id: string) => void
  setAmbient: (sound: AmbientSound) => void
  setBinaural: (mode: BinauralMode) => void
  setWarmth: (warmth: number) => void
  setVolume: (volume: number) => void
}

/** React snapshots of the audio subsystem; the subsystem owns playback and files. */
export function useAudioControls(): AudioControls {
  const { t, lang } = useI18n()
  const [sounds, setSounds] = useState(() => audioSubsystem.getCustomSounds())
  const [prefs, setPrefs] = useState(() => audioSubsystem.getPreferences())
  const [message, setMessage] = useState<string | null>(null)
  const messageTimer = useRef<number | undefined>(undefined)
  const reload = useCallback(async () => {
    await audioSubsystem.reload()
  }, [])
  useEffect(() => {
    void audioSubsystem.init()
    const unsubscribe = audioSubsystem.subscribe(() => {
      setPrefs(audioSubsystem.getPreferences())
      setSounds(audioSubsystem.getCustomSounds())
    })
    const changed = (event: Event) => {
      if (isRemoteWrite() && (event as CustomEvent<string>).detail === 'ff2_sound_prefs') audioSubsystem.reloadPreferences()
    }
    window.addEventListener('focus-flow:storage', changed)
    return () => { unsubscribe(); window.removeEventListener('focus-flow:storage', changed); window.clearTimeout(messageTimer.current) }
  }, [])
  const flash = useCallback((text: string) => {
    window.clearTimeout(messageTimer.current)
    setMessage(text)
    messageTimer.current = window.setTimeout(() => setMessage(null), 4000)
  }, [])
  const addFile = useCallback(async (file: File) => {
    const result = await audioSubsystem.addCustomSound(file, t('sound.unnamed'))
    if (!result.ok) {
      if (result.errorKey) flash(t(result.errorKey))
      return
    }
    flash(t('sound.added', { name: result.sound?.name ?? '' }))
  }, [flash, t])
  const remove = useCallback((id: string) => {
    void audioSubsystem.removeCustomSound(id).catch(() => flash(removalFailed[lang]))
  }, [flash, lang])
  const setAmbient = useCallback((sound: AmbientSound) => audioSubsystem.setBaseTexture(sound as BaseSoundTexture), [])
  const setBinaural = useCallback((mode: BinauralMode) => audioSubsystem.setBinaural(mode), [])
  const setWarmth = useCallback((warmth: number) => audioSubsystem.setToneWarmth(warmth), [])
  const setVolume = useCallback((volume: number) => audioSubsystem.setVolume(volume), [])
  return useMemo(() => ({ sounds, prefs, message, reload, addFile, remove, setAmbient, setBinaural, setWarmth, setVolume }), [sounds, prefs, message, reload, addFile, remove, setAmbient, setBinaural, setWarmth, setVolume])
}

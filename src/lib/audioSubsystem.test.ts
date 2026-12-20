import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AudioSubsystem } from './audioSubsystem'
import { AudioEngine } from './audio'
import { DEFAULT_SOUND_PREFERENCES, loadCustomSounds, saveCustomSounds, saveSoundPreferences } from './storage'
import { applyRemote } from './sync/outbox'
import * as soundStore from './soundStore'

describe('AudioSubsystem (Ambient Audio Facade)', () => {
  let mockEngine: AudioEngine
  let subsystem: AudioSubsystem

  beforeEach(() => {
    localStorage.clear()
    vi.restoreAllMocks()

    mockEngine = new AudioEngine()
    vi.spyOn(mockEngine, 'setVolume').mockImplementation(() => {})
    vi.spyOn(mockEngine, 'setToneWarmth').mockImplementation(() => {})
    vi.spyOn(mockEngine, 'setAmbient').mockImplementation(() => {})
    vi.spyOn(mockEngine, 'setBinaural').mockImplementation(() => {})
    vi.spyOn(mockEngine, 'startSession').mockImplementation(() => {})
    vi.spyOn(mockEngine, 'pauseSession').mockImplementation(() => {})
    vi.spyOn(mockEngine, 'playChime').mockImplementation(() => {})

    subsystem = new AudioSubsystem(mockEngine)
  })

  it('updates volume, persists to storage, and notifies listeners', () => {
    let notified = false
    subsystem.subscribe(() => {
      notified = true
    })

    subsystem.setVolume(0.85)
    expect(subsystem.getPreferences().volume).toBe(0.85)
    expect(mockEngine.setVolume).toHaveBeenCalledWith(0.85)
    expect(notified).toBe(true)
  })

  it('updates tone warmth cutoff and sets on engine', () => {
    subsystem.setToneWarmth(500)
    expect(subsystem.getPreferences().toneWarmthCutoff).toBe(500)
    expect(mockEngine.setToneWarmth).toHaveBeenCalledWith(500)
  })

  it('delegates ambient texture changes', () => {
    subsystem.setBaseTexture('rain')
    expect(subsystem.getPreferences().baseTexture).toBe('rain')
    expect(mockEngine.setAmbient).toHaveBeenCalledWith('rain', expect.any(Array))
  })

  it('delegates binaural mode changes', () => {
    subsystem.setBinaural('alpha')
    expect(subsystem.getPreferences().binauralMode).toBe('alpha')
    expect(mockEngine.setBinaural).toHaveBeenCalledWith('alpha')
  })

  it('delegates session start, pause, and chime calls', () => {
    subsystem.startSession()
    expect(mockEngine.startSession).toHaveBeenCalled()

    subsystem.pauseSession()
    expect(mockEngine.pauseSession).toHaveBeenCalled()

    subsystem.playChime()
    expect(mockEngine.playChime).toHaveBeenCalled()
  })

  it('rejects invalid non-audio file uploads with error key', async () => {
    const textFile = new File(['hello'], 'test.txt', { type: 'text/plain' })
    const result = await subsystem.addCustomSound(textFile)
    expect(result.ok).toBe(false)
    expect(result.errorKey).toBe('sound.notAudio')
  })
  it('applies synchronized preferences immediately without another cloud write', () => {
    const preferences = {...DEFAULT_SOUND_PREFERENCES, volume: 0.85, baseTexture: 'rain' as const}
    const notify = vi.fn()
    subsystem.subscribe(notify)
    applyRemote(() => saveSoundPreferences(preferences))
    const queue = localStorage.getItem('ff3_cloud_outbox')
    subsystem.reloadPreferences()
    expect(subsystem.getPreferences()).toEqual(preferences)
    expect(mockEngine.setVolume).toHaveBeenCalledWith(0.85)
    expect(mockEngine.setAmbient).toHaveBeenCalledWith('rain', expect.any(Array))
    expect(notify).toHaveBeenCalledOnce()
    expect(localStorage.getItem('ff3_cloud_outbox')).toBe(queue)
  })

})

describe('restored custom recordings', () => {
  const original = { id: 'old', name: 'Old recording' }
  const replacement = { id: 'new', name: 'New recording' }
  const create = vi.fn()
  const revoke = vi.fn()
  let engine: AudioEngine
  let subsystem: AudioSubsystem

  beforeEach(() => {
    create.mockReset()
    revoke.mockReset()
    vi.stubGlobal('URL', class extends URL {
      static createObjectURL = create
      static revokeObjectURL = revoke
    })
    vi.spyOn(soundStore, 'migrateLegacySounds').mockResolvedValue()
    vi.spyOn(soundStore, 'getSoundBlob').mockResolvedValue(new Blob(['recording']))
    engine = new AudioEngine()
    vi.spyOn(engine, 'applyPreferences').mockImplementation(() => {})
    saveCustomSounds([original])
    subsystem = new AudioSubsystem(engine)
  })

  afterEach(() => {
    subsystem.dispose()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('updates the live player and releases old URLs after an import', async () => {
    create.mockReturnValueOnce('blob:old').mockReturnValueOnce('blob:new')
    await subsystem.init()
    const listener = vi.fn()
    subsystem.subscribe(listener)
    saveCustomSounds([replacement])
    const prefs = { ...DEFAULT_SOUND_PREFERENCES, volume: 0.41 }
    saveSoundPreferences(prefs)
    await subsystem.reload()
    expect(subsystem.getCustomSounds()).toEqual([replacement])
    expect(subsystem.getPreferences()).toEqual(prefs)
    expect(revoke).toHaveBeenCalledExactlyOnceWith('blob:old')
    expect(engine.applyPreferences).toHaveBeenLastCalledWith(prefs, [{ ...replacement, url: 'blob:new' }])
    expect(listener).toHaveBeenCalledOnce()
  })

  it('ignores a late blob from before the restore', async () => {
    let finish!: (value: Blob) => void
    const pending = new Promise<Blob>(resolve => { finish = resolve })
    vi.mocked(soundStore.getSoundBlob).mockReturnValueOnce(pending)
    create.mockReturnValue('blob:new')
    const init = subsystem.init()
    await vi.waitFor(() => expect(soundStore.getSoundBlob).toHaveBeenCalledWith(original.id))
    saveCustomSounds([replacement])
    await subsystem.reload()
    finish(new Blob(['obsolete']))
    await init
    expect(subsystem.getPlayableSounds()).toEqual([{ ...replacement, url: 'blob:new' }])
    expect(create).toHaveBeenCalledOnce()
    expect(engine.applyPreferences).toHaveBeenCalledOnce()
  })

  it('leaves recordings playable when their metadata cannot be deleted', async () => {
    create.mockReturnValueOnce('blob:old')
    const remove = vi.spyOn(soundStore, 'deleteSound').mockResolvedValue()
    await subsystem.init()
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Storage unavailable', 'QuotaExceededError')
    })
    await expect(subsystem.removeCustomSound(original.id)).rejects.toThrow()
    expect(loadCustomSounds()).toEqual([original])
    expect(subsystem.getPlayableSounds()).toEqual([{ ...original, url: 'blob:old' }])
    expect(remove).not.toHaveBeenCalled()
    expect(revoke).not.toHaveBeenCalled()
  })

  it('keeps new metadata if removing a recording from an older library', async () => {
    const remove = vi.spyOn(soundStore, 'deleteSound').mockResolvedValue()
    await subsystem.init()
    saveCustomSounds([replacement])
    await subsystem.removeCustomSound(original.id)
    expect(loadCustomSounds()).toEqual([replacement])
    expect(remove).not.toHaveBeenCalled()
  })
})

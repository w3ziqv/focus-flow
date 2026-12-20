import { useRef } from 'react'
import { AudioLines, CloudRain, Plus, VolumeX, Waves, X } from 'lucide-react'
import type { AmbientSound, CustomSound } from '../../types'
import { useI18n } from '../../lib/i18n'

interface SoundChipRowProps {
  current: AmbientSound
  sounds: CustomSound[]
  message: string | null
  onChange: (sound: AmbientSound) => void
  onAddFile: (file: File) => void
  onRemove: (id: string) => void
}

const builtIns = [
  { id: 'none', label: 'sound.off', icon: VolumeX },
  { id: 'rain', label: 'sound.softRain', icon: CloudRain },
  { id: 'waves', label: 'sound.oceanWaves', icon: Waves },
  { id: 'brown', label: 'sound.brown', icon: AudioLines },
  { id: 'pink', label: 'sound.pink', icon: AudioLines },
] as const

export function SoundChipRow({ current, sounds, message, onChange, onAddFile, onRemove }: SoundChipRowProps): React.JSX.Element {
  const { t } = useI18n()
  const fileRef = useRef<HTMLInputElement>(null)

  const addRef = useRef<HTMLButtonElement>(null)

  return (
    <div role="group" aria-label={t('sound.group')}>
      <div className="sound-options">
        {builtIns.map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" aria-pressed={current === id} onClick={() => onChange(id)}>
            <Icon size={20} aria-hidden="true" />
            {t(label)}
          </button>
        ))}
        <button ref={addRef} type="button" onClick={() => fileRef.current?.click()} title={t('sound.choose')}>
          <Plus size={20} aria-hidden="true" />
          {t('sound.add')}
        </button>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="audio/*"
        hidden
        onChange={event => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) onAddFile(file)
        }}
      />
      {sounds.map(sound => (
        <div key={sound.id} className="sound-custom mt-2 flex gap-2">
          <button
            type="button"
            aria-pressed={current === `custom:${sound.id}`}
            className="min-w-0 flex-1 truncate"
            onClick={() => onChange(`custom:${sound.id}`)}
          >
            {sound.name}
          </button>
          <button
            type="button"
            className="grid size-target place-items-center rounded-control hover:bg-sunken hover:text-danger"
            aria-label={t('sound.remove', { name: sound.name })}
            onClick={() => {
              addRef.current?.focus()
              onRemove(sound.id)
            }}
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      ))}
      <p role="status" className="text-caption text-ink-2 not-empty:mt-2">{message}</p>
    </div>
  )
}

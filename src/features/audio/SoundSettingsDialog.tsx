import { Headphones } from 'lucide-react'
import { useI18n } from '../../lib/i18n'
import type { AmbientSound, BinauralMode, CustomSound } from '../../types'
import { Modal } from '../../ui/Modal'
import { PillButton } from '../../ui/PillButton'
import { SoundChipRow } from './SoundChipRow'
import '../settings/dialog.css'
import './sound.css'

interface SoundSettingsDialogProps {
  open: boolean
  current: AmbientSound
  binaural?: BinauralMode
  toneWarmth?: number
  volume: number
  sounds: CustomSound[]
  message: string | null
  onChange: (sound: AmbientSound) => void
  onBinauralChange?: (mode: BinauralMode) => void
  onToneWarmthChange?: (warmth: number) => void
  onVolumeChange: (volume: number) => void
  onAddFile: (file: File) => void
  onRemove: (id: string) => void
  onClose: () => void
}

export function SoundSettingsDialog({
  open,
  current,
  binaural = 'off',
  toneWarmth = 800,
  volume,
  sounds,
  message,
  onChange,
  onBinauralChange,
  onToneWarmthChange,
  onVolumeChange,
  onAddFile,
  onRemove,
  onClose,
}: SoundSettingsDialogProps): React.JSX.Element {
  const { t } = useI18n()

  const binauralChips: Array<{ id: BinauralMode; label: string }> = [
    { id: 'off', label: t('sound.binauralOff') },
    { id: 'alpha', label: t('sound.binauralAlpha') },
    { id: 'theta', label: t('sound.binauralTheta') },
  ]

  return (
    <Modal open={open} onClose={onClose} title={t('sound.settings')} className="settings-dialog sound-dialog">
      <section className="mb-4">
        <h3 className="settings-label">
          {t('sound.baseTexture')}
        </h3>
        <SoundChipRow
          current={current}
          sounds={sounds}
          message={message}
          onChange={onChange}
          onAddFile={onAddFile}
          onRemove={onRemove}
        />
      </section>

      <section className="border-t border-line pt-4">
        <h3 className="mb-1 text-body-sm font-medium">
          {t('sound.entrainment')}
        </h3>
        <p className="mb-3 flex items-center gap-1.5 text-caption text-ink-2">
          <Headphones size={13} aria-hidden="true" />
          {t('sound.binauralHeadphones')}
        </p>
        <div className="sound-beats mb-4" role="group" aria-label={t('sound.entrainment')}>
          {binauralChips.map((chip) => {
            const active = binaural === chip.id
            return (
              <button
                key={chip.id}
                type="button"
                aria-pressed={active}
                onClick={() => onBinauralChange?.(chip.id)}
              >
                {chip.label}
              </button>
            )
          })}
        </div>
      </section>

      <section className="border-t border-line pt-4">
        <label htmlFor="sound-tone-warmth" className="flex items-center justify-between gap-3 text-[14px] text-ink">
          <span>{t('sound.toneWarmth')}</span>
          <span className="tnum text-caption text-ink-2">
            {t('sound.toneWarmthUnit', { hz: toneWarmth })}
          </span>
        </label>
        <input
          id="sound-tone-warmth"
          type="range"
          min={200}
          max={1200}
          step={25}
          value={toneWarmth}
          aria-label={t('sound.toneWarmth')}
          aria-valuetext={t('sound.toneWarmthUnit', { hz: toneWarmth })}
          onChange={(event) => onToneWarmthChange?.(Number(event.target.value))}
          className="sound-volume w-full"
        />
        <div className="flex justify-between gap-2 text-xs text-ink-2">
          <span>{t('sound.warmthWarm')} (200 Hz)</span>
          <span>{t('sound.warmthBright')} (1200 Hz)</span>
        </div>
      </section>

      <section className="mt-3">
        <label htmlFor="sound-volume-dialog" className="flex items-center justify-between gap-3 text-[14px] text-ink">
          <span>{t('sound.masterVolume')}</span>
          <span className="tnum text-caption text-ink-2">{Math.round(volume * 100)}%</span>
        </label>
        <input
          id="sound-volume-dialog"
          type="range"
          min={0}
          max={100}
          value={Math.round(volume * 100)}
          aria-label={t('sound.masterVolume')}
          aria-valuetext={`${Math.round(volume * 100)}%`}
          onChange={(event) => onVolumeChange(Number(event.target.value) / 100)}
          className="sound-volume w-full"
        />
      </section>

      <div className="mt-2 flex flex-wrap items-start justify-between gap-2">
        <details className="text-caption text-ink-2">
          <summary className="min-h-target cursor-pointer py-3">{t('sound.recordingsLicense')}</summary>
          <p className="mt-2">{t('sound.recordingsCredit')} Moodist (moodist.mvze.net).</p>
          <p className="mt-1">{t('sound.recordingsTerms')}</p>
        </details>
        <PillButton variant="primary" onClick={onClose}>{t('settings.save')}</PillButton>
      </div>
    </Modal>
  )
}

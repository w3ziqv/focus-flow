import { useState, useEffect } from 'react'
import { useI18n } from '../../lib/i18n'
import { DEFAULT_SHORTCUTS, type ShortcutKeymap } from '../../types'
import { settingsCopy } from './copy'

type Action = keyof ShortcutKeymap
type KeyError = 'singleKey' | 'keyInUse'

interface ShortcutListProps {
  shortcuts?: ShortcutKeymap
  onSave?: (shortcuts: ShortcutKeymap) => void
}

export function ShortcutList({ shortcuts = DEFAULT_SHORTCUTS, onSave }: ShortcutListProps): React.JSX.Element {
  const { t, lang } = useI18n()
  const [capture, setCapture] = useState<Action | null>(null)
  const [error, setError] = useState<KeyError | null>(null)

  useEffect(() => {
    if (!capture || !onSave) return
    const handleKey = (event: KeyboardEvent) => {
      if (event.isComposing || event.repeat) return
      if (event.key === 'Tab') {
        setCapture(null)
        return
      }
      if (event.key === 'Shift' || event.key === 'AltGraph') return
      event.preventDefault()
      event.stopPropagation()
      if (['Escape', 'Control', 'Alt', 'Meta'].includes(event.key)) {
        setCapture(null)
        return
      }

      const key = event.key.toLowerCase()
      if (event.altKey || event.ctrlKey || event.metaKey || [...key].length !== 1) {
        setError('singleKey')
        return
      }
      // The global help shortcut always accepts "?", even after rebinding.
      const duplicate = Object.entries(shortcuts).some(([action, value]) =>
        action !== capture && String(value).toLowerCase() === key,
      )
      if (duplicate || (key === '?' && capture !== 'openSettings')) {
        setError('keyInUse')
        return
      }
      onSave({ ...shortcuts, [capture]: key })
      setCapture(null)
    }
    window.addEventListener('keydown', handleKey, true)
    return () => window.removeEventListener('keydown', handleKey, true)
  }, [capture, shortcuts, onSave])

  const binding = (action: Action) => {
    const key = shortcuts[action]
    const display = key === ' ' ? t('shortcuts.space') : key.toUpperCase()
    const label = t(`shortcuts.${action}`)
    const listening = capture === action
    return (
      <div className="settings-binding">
        <span>{label}</span>
        {onSave ? (
          <button
            type="button"
            aria-label={`${label} (${listening ? t('shortcuts.pressKey') : display})`}
            aria-pressed={listening}
            onClick={() => {
              setError(null)
              setCapture(listening ? null : action)
            }}
            onBlur={() => { if (listening) setCapture(null) }}
          >
            {listening ? t('shortcuts.pressKey') : display}
          </button>
        ) : <kbd>{display}</kbd>}
        {listening && error && (
          <span role="alert" className="w-full text-caption text-danger">{settingsCopy[lang][error]}</span>
        )}
      </div>
    )
  }

  return (
    <div className="settings-groups">
      <section>
        <h3 className="settings-label">{t('shortcuts.timerSection')}</h3>
        <div className="settings-group-rows">
          {binding('toggleTimer')}
          {binding('resetTimer')}
          {binding('toggleFullscreen')}
        </div>
      </section>
      <section>
        <h3 className="settings-label">{t('shortcuts.generalSection')}</h3>
        <div className="settings-group-rows">
          {binding('openSettings')}
          <div className="settings-binding"><span>{t('shortcuts.closeModal')}</span><kbd>Esc</kbd></div>
          <div className="settings-binding"><span>{t('shortcuts.steppers')}</span><kbd>↑ / ↓</kbd></div>
        </div>
      </section>
    </div>
  )
}

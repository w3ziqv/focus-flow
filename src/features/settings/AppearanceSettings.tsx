import { useRef } from 'react'
import { Check } from 'lucide-react'
import { LANGUAGE_CODES, LANGUAGE_META } from '../../domain/language'
import { useI18n } from '../../lib/i18n'
import { THEMES } from '../../lib/theme'
import type { TranslationKey } from '../../lib/translations'
import type { Theme, ThemeTokens } from '../../types'
import { Switch } from '../../ui/Switch'
import { settingsCopy } from './copy'

interface ThemeProps {
  theme: Theme
  onTheme: (theme: Theme) => void
  landscape: boolean
  onLandscape: (enabled: boolean) => void
}

function ThemePreview({ colors, landscape }: { colors: ThemeTokens; landscape: boolean }): React.JSX.Element {
  return (
    <svg aria-hidden="true" viewBox="0 0 76 48" className="settings-theme-preview" style={{ backgroundColor: colors.surfacePage }}>
      {landscape && (
        <g fill={colors.accentFocus}>
          <path opacity=".13" d="M0 16 15 26 23 22 43 33 60 17 76 24V48H0Z" />
          <path opacity=".25" d="M0 27 18 31 27 29 44 38 57 30 63 32 76 24V48H0Z" />
        </g>
      )}
      <circle cx="38" cy="21" r="13" fill={colors.surfaceCard} stroke={colors.accentFocus} strokeWidth="2" />
      <path d="M32 21h12" stroke={colors.textPrimary} strokeWidth="2" strokeLinecap="round" />
      <rect x="30" y="38" width="16" height="4" rx="2" fill={colors.accentFocus} />
    </svg>
  )
}

export function ThemeSettings({ theme, onTheme, landscape, onLandscape }: ThemeProps): React.JSX.Element {
  const { t, lang } = useI18n()
  const items = useRef<Array<HTMLButtonElement | null>>([])

  return (
    <>
      <div role="radiogroup" aria-label={t('settings.theme')} className="settings-theme-options">
        {THEMES.map((colors, index) => {
          const selected = colors.id === theme
          return (
            <button
              type="button"
              role="radio"
              tabIndex={selected ? 0 : -1}
              aria-checked={selected}
              key={colors.id}
              ref={node => { items.current[index] = node }}
              onClick={() => onTheme(colors.id)}
              onKeyDown={event => {
                let next: number
                switch (event.key) {
                  case 'ArrowDown':
                  case 'ArrowRight': next = (index + 1) % THEMES.length; break
                  case 'ArrowUp':
                  case 'ArrowLeft': next = (index + THEMES.length - 1) % THEMES.length; break
                  case 'Home': next = 0; break
                  case 'End': next = THEMES.length - 1; break
                  default: return
                }
                event.preventDefault()
                items.current[next]?.focus()
                onTheme(THEMES[next].id)
              }}
              className="settings-theme-option"
            >
              <ThemePreview colors={colors} landscape={landscape} />
              <span className="grow">
                <span className="block font-medium">{t(colors.nameKey as TranslationKey)}</span>
                <span className="settings-row-description">{t(colors.descKey as TranslationKey)}</span>
              </span>
              <span aria-hidden="true" className="settings-check">{selected && <Check size={14} />}</span>
            </button>
          )
        })}
      </div>
      <div className="settings-switches mt-3">
        <Switch label={settingsCopy[lang].landscape} checked={landscape} onChange={onLandscape} />
      </div>
    </>
  )
}

export function LanguageSettings(): React.JSX.Element {
  const { lang, setLang } = useI18n()
  return (
    <div className="settings-group-rows">
      {LANGUAGE_CODES.map(code => (
        <button
          key={code}
          type="button"
          className="settings-row"
          lang={LANGUAGE_META[code].htmlLang}
          aria-pressed={lang === code}
          onClick={() => setLang(code)}
        >
          <span className="grow">{LANGUAGE_META[code].name}</span>
          {lang === code && <span aria-hidden="true" className="settings-check"><Check size={14} /></span>}
        </button>
      ))}
    </div>
  )
}

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { I18nProvider } from '../lib/i18n'
import { saveInterface } from '../lib/storage'
import { DEFAULT_SHORTCUTS } from '../types'
import { Onboarding } from './Onboarding'
import { OnboardingButton } from './OnboardingButton'

function TourHarness(): React.JSX.Element {
  const [open, setOpen] = useState(false)
  return (
    <I18nProvider>
      <OnboardingButton onClick={() => setOpen(true)} />
      <Onboarding open={open} onDone={() => setOpen(false)} />
    </I18nProvider>
  )
}

const stubNavigator = (overrides: Partial<{ userAgent: string; maxTouchPoints: number }>): void => {
  for (const [key, value] of Object.entries(overrides)) {
    Object.defineProperty(window.navigator, key, { value, configurable: true })
  }
}

const stubStandaloneDisplay = (standalone: boolean): void => {
  window.matchMedia = (query: string) =>
    ({ matches: standalone && query.includes('standalone') }) as MediaQueryList
}

const renderOnboarding = (onDone: () => void): void => {
  render(
    <I18nProvider>
      <Onboarding open onDone={onDone} />
    </I18nProvider>,
  )
}

const goForward = (times: number): void => {
  for (let i = 0; i < times; i += 1) {
    const button = screen.getByRole('button', { name: /Dalej|Zaczynajmy/ })
    if (button.textContent === 'Zaczynajmy') return
    fireEvent.click(button)
  }
}

beforeEach(() => {
  stubNavigator({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36',
    maxTouchPoints: 0,
  })
  stubStandaloneDisplay(false)
})

afterEach(() => {
  Reflect.deleteProperty(window.navigator, 'userAgent')
  Reflect.deleteProperty(window.navigator, 'maxTouchPoints')
  Reflect.deleteProperty(window, 'matchMedia')
})

describe('Onboarding', () => {
  it('only opens on demand, returns focus on close and starts each visit from step one', () => {
    render(<TourHarness />)
    const opener = screen.getByRole('button', { name: 'Krótkie wprowadzenie' })
    expect(screen.queryByRole('dialog')).toBeNull()
    opener.focus()
    fireEvent.click(opener)
    expect(screen.getByRole('dialog', { description: /Krok 1 z 3/ })).toBeTruthy()
    goForward(1)
    expect(screen.getByRole('status').textContent).toContain('Krok 2 z 3')
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    expect(localStorage.getItem('ff2_onboardingDone')).toBe('true')
    expect(document.activeElement).toBe(opener)
    fireEvent.click(opener)
    expect(screen.getByRole('status').textContent).toContain('Krok 1 z 3')
  })

  it('keeps focus on Next when Back disappears on the first step', () => {
    renderOnboarding(vi.fn())
    goForward(1)
    const back = screen.getByRole('button', { name: 'Wstecz' })
    back.focus()
    fireEvent.click(back)
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Dalej' }))
  })

  it('shows the saved desktop bindings instead of teaching a remapped default', () => {
    saveInterface({
      showGreeting: true,
      reduceMotion: false,
      shortcuts: { ...DEFAULT_SHORTCUTS, toggleTimer: 'x' },
    })
    renderOnboarding(vi.fn())
    goForward(1)
    expect(screen.queryByText(/Spacja: start/)).toBeNull()
    expect(screen.getByText('X').tagName).toBe('KBD')
  })

  it('shows keyboard shortcuts and the desktop install hint on a desktop browser', () => {
    renderOnboarding(vi.fn())

    fireEvent.click(screen.getByRole('button', { name: 'Dalej' }))
    expect(screen.getByText(/Spacja: start/)).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Dalej' }))
    expect(screen.getByText(/ikonę instalacji w pasku adresu/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Zaczynajmy' })).toBeTruthy()
  })

  it('drops the shortcut sentence on a touchscreen phone', () => {
    stubNavigator({
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15',
      maxTouchPoints: 5,
    })
    renderOnboarding(vi.fn())

    fireEvent.click(screen.getByRole('button', { name: 'Dalej' }))
    expect(screen.getByText(/Konto nie jest wymagane/)).toBeTruthy()
    expect(screen.queryByText(/Spacja: start/)).toBeNull()
  })

  it('guides iPhone users through the share sheet', () => {
    stubNavigator({
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15',
      maxTouchPoints: 5,
    })
    renderOnboarding(vi.fn())

    goForward(2)
    expect(screen.getByText(/dotknij „Udostępnij”/)).toBeTruthy()
  })

  it('guides Android users through the browser menu', () => {
    stubNavigator({
      userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126.0 Mobile Safari/537.36',
      maxTouchPoints: 5,
    })
    renderOnboarding(vi.fn())

    goForward(2)
    expect(screen.getByText(/menu przeglądarki/)).toBeTruthy()
  })

  it('skips the install slide inside the installed PWA', () => {
    stubNavigator({
      userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126.0 Mobile Safari/537.36',
      maxTouchPoints: 5,
    })
    stubStandaloneDisplay(true)
    renderOnboarding(vi.fn())

    fireEvent.click(screen.getByRole('button', { name: 'Dalej' }))
    expect(screen.getByRole('button', { name: 'Zaczynajmy' })).toBeTruthy()
    expect(screen.queryByText(/Zainstaluj jako aplikację/)).toBeNull()
  })

  it('marks onboarding done on the final button', () => {
    const onDone = vi.fn()
    renderOnboarding(onDone)

    goForward(2)
    fireEvent.click(screen.getByRole('button', { name: 'Zaczynajmy' }))
    expect(onDone).toHaveBeenCalledTimes(1)
    expect(localStorage.getItem('ff2_onboardingDone')).toBe('true')
  })
})

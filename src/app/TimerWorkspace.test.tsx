import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { saveInterface, saveLang, savePresets } from '../lib/storage'

beforeEach(() => {
  vi.stubGlobal('matchMedia', (media: string) => ({ media, matches: false, addEventListener() {}, removeEventListener() {} }))
  saveLang('en')
})

afterEach(() => { vi.unstubAllGlobals() })

describe('timer workspace', () => {
  it('starts on the timer and applies a saved landscape choice without remounting the task', () => {
    const { container } = render(<App />)
    const shell = container.querySelector('.app-shell')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(shell?.getAttribute('data-landscape')).toBe('true')
    const field = screen.getByRole('textbox', { name: 'What are you working on?' })
    fireEvent.change(field, { target: { value: 'Plan the next chapter' } })
    act(() => { saveInterface({ reduceMotion: false, showGreeting: true, landscape: false }) })
    expect(shell?.getAttribute('data-landscape')).toBe('false')
    expect(screen.getByDisplayValue('Plan the next chapter')).toBe(field)
  })

  it('offers restored task presets when the task field receives focus', () => {
    savePresets([{ id: 'my-task', label: 'Sketch the cover' }])
    render(<App />)
    const field = screen.getByRole('textbox', { name: 'What are you working on?' })
    expect(screen.queryByRole('button', { name: 'Sketch the cover' })).toBeNull()
    fireEvent.focus(field)
    fireEvent.click(screen.getByRole('button', { name: 'Sketch the cover' }))
    expect(screen.getByDisplayValue('Sketch the cover')).toBe(field)
  })

  it('lets the user dismiss a failed local history write without closing the timer', () => {
    render(<App />)
    act(() => { window.dispatchEvent(new CustomEvent('focus-flow:persistence', { detail: 'history-write-failed' })) })
    const notice = screen.getByRole('alert')
    expect(notice.textContent).toContain('Could not save your history')
    fireEvent.click(notice.querySelector('button')!)
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByRole('button', { name: 'Start' })).toBeTruthy()
  })
})

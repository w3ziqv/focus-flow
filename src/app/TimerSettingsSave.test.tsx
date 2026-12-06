import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import {
  DEFAULT_GOAL_SETTINGS, DEFAULT_SETTINGS, loadGoals, loadSession, loadSettings,
  saveLang, saveOnboardingDone, saveSession, saveSettings,
} from '../lib/storage'
import { applyRemote } from '../lib/sync/outbox'
import type { Mode } from '../types'

function seedSession(running: boolean, mode: Mode) {
  const remainingMs = 62_000
  saveSession({
    id: 'existing-session',
    mode,
    round: 2,
    running,
    task: 'Read chapter two',
    taskDone: false,
    remainingMs,
    endTs: running ? Date.now() + remainingMs : null,
    phaseSettings: DEFAULT_SETTINGS,
  })
}

async function openSettings() {
  fireEvent.click(screen.getByRole('button', { name: 'Timer settings' }))
  return within(await screen.findByRole('dialog', { name: 'Timer settings' }))
}

beforeEach(() => {
  vi.stubGlobal('matchMedia', (media: string) => ({ media, matches: false, addEventListener() {}, removeEventListener() {} }))
  vi.useFakeTimers({ toFake: ['Date'] })
  saveLang('en')
  saveOnboardingDone()
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('saving timer settings', () => {
  it.each([
    { running: true, mode: 'focus', changeGoal: true },
    { running: false, mode: 'short', changeGoal: true },
    { running: true, mode: 'long', changeGoal: false },
    { running: false, mode: 'focus', changeGoal: false },
  ] as const)('preserves $mode progress across reload (running=$running, changeGoal=$changeGoal)', async ({ running, mode, changeGoal }) => {
    seedSession(running, mode)
    const snapshot = loadSession()
    const first = render(<App />)
    const dialog = await openSettings()
    if (changeGoal) fireEvent.click(dialog.getByRole('switch', { name: 'Daily focus goal' }))
    fireEvent.click(dialog.getByRole('button', { name: 'Save' }))

    expect(loadSession()).toEqual(snapshot)
    first.unmount()
    render(<App />)
    expect(screen.getByRole('button', { name: running ? 'Pause' : 'Start' })).toBeTruthy()
    expect(screen.getByText('01:02', { exact: true })).toBeTruthy()
    expect(loadSession()).toEqual(snapshot)
    expect(loadGoals()).toEqual(changeGoal ? { enabled: true, dailyTargetMinutes: 100 } : DEFAULT_GOAL_SETTINGS)
  })

  it.each([true, false])('keeps new cloud durations received while the form is open (changeGoal=%s)', async (changeGoal) => {
    render(<App />)
    const dialog = await openSettings()
    act(() => applyRemote(() => saveSettings({ ...DEFAULT_SETTINGS, focus: 45 })))
    if (changeGoal) fireEvent.click(dialog.getByRole('switch', { name: 'Daily focus goal' }))
    fireEvent.click(dialog.getByRole('button', { name: 'Save' }))

    expect(loadSettings().focus).toBe(45)
    expect(loadGoals().enabled).toBe(changeGoal)
  })

  it.each([false, true])('waits for the duration write before confirming it (reopen=%s)', async (reopen) => {
    let release!: () => void
    const heldLock = new Promise<void>(resolve => { release = resolve })
    const originalLocks = Object.getOwnPropertyDescriptor(navigator, 'locks')
    Object.defineProperty(navigator, 'locks', { configurable: true, value: {
      request: (_name: string, commit: () => void) => heldLock.then(commit),
    } })
    try {
      const first = render(<App />)
      const dialog = await openSettings()
      fireEvent.change(dialog.getByRole('spinbutton', { name: 'Focus (min)' }), { target: { value: '1' } })
      fireEvent.click(dialog.getByRole('button', { name: 'Save' }))
      expect(loadSettings().focus).toBe(25)
      expect(screen.queryByRole('dialog', { name: 'Timer settings' })).not.toBeNull()

      if (reopen) {
        fireEvent.click(dialog.getByRole('button', { name: 'Close' }))
        await openSettings()
      }
      await act(async () => release())
      expect(loadSettings().focus).toBe(1)
      expect(Boolean(screen.queryByRole('dialog', { name: 'Timer settings' }))).toBe(reopen)
      first.unmount()
      render(<App />)
      expect(screen.getByText('01:00')).toBeTruthy()
    } finally {
      if (originalLocks) Object.defineProperty(navigator, 'locks', originalLocks)
      else Reflect.deleteProperty(navigator, 'locks')
    }
  })

  it('applies an edited duration and resets the current phase', async () => {
    seedSession(true, 'focus')
    render(<App />)
    const dialog = await openSettings()
    fireEvent.change(dialog.getByRole('spinbutton', { name: 'Focus (min)' }), { target: { value: '40' } })
    fireEvent.click(dialog.getByRole('button', { name: 'Save' }))

    expect(loadSettings().focus).toBe(40)
    expect(loadSession()).toMatchObject({ running: false, endTs: null, remainingMs: 40 * 60_000 })
  })
})

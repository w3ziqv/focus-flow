import { AppDialogs } from './AppDialogs'
import { useDialogStack } from './useDialogStack'
import { useAudioControls } from '../features/audio/useAudioControls'
import { useTimerFeedback } from '../features/timer/useTimerFeedback'
import { getCloudSyncAdapter } from '../lib/sync/adapter'
import { useDesktopBridge } from '../lib/desktop/bridge'
import { flushPersistence } from '../lib/desktop/runtime'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { GoalSettings, InterfacePrefs, Settings, Theme } from '../types'
import { useI18n } from '../lib/i18n'
import { useTimerEngine } from '../lib/timer'
import { useShortcuts } from '../lib/useShortcuts'
import { useWakeLock } from '../lib/useWakeLock'
import { audioSubsystem } from '../lib/audioSubsystem'
import { accentStyle } from '../lib/accent'
import {
  loadInterface,
  loadTheme,
  saveInterface,
  saveTheme,
  systemTheme,
} from '../lib/storage'
import { captureInstallPrompt } from '../lib/installPrompt'
import { AppHeader } from './AppHeader'
import { A11yLiveAnnouncer } from './A11yLiveAnnouncer'
import { FocusOverlay } from '../features/timer/FocusOverlay'
import { InstallPrompt } from './InstallPrompt'
import { Onboarding } from './Onboarding'
import { PillButton } from '../ui/PillButton'
import { SessionDial } from '../features/timer/Dial'
import { TimerView } from '../views/TimerView'
import { MotionSurface } from '../ui/motion/MotionSurface'
import { applyTheme } from '../lib/theme'
import { useViewNavigation } from './useViewNavigation'
import { StorageNotice } from './StorageNotice'

export function Shell(): React.JSX.Element {
  useEffect(() => getCloudSyncAdapter().startBackground(), [])
  const engine = useTimerEngine()
  const { t, lang } = useI18n()
  const { view, selected, changeView, direction, restoreScroll, loaded } = useViewNavigation()
  const { tips: GuidesView, stats: StatsView } = loaded
  const [theme, setTheme] = useState<Theme>(() => loadTheme() ?? systemTheme())
  const [syncToastMessage, setSyncToastMessage] = useState<string | null>(null)
  const [interfacePrefs, setInterfacePrefs] = useState(loadInterface)
  const [focusOpen, setFocusOpen] = useState(false)
  const audioControls = useAudioControls()
  const dialogs = useDialogStack()
  const [tourOpen, setTourOpen] = useState(false)
  const openTour = useCallback(() => setTourOpen(true), [])
  const { error: desktopError, nativeError, dismiss: dismissNativeError } = useDesktopBridge(engine, theme, lang, t, dialogs.desktopPreferences)

  useEffect(() => {
    captureInstallPrompt()
  }, [])

  useEffect(() => {
    const changed = (event: Event) => {
      if ((event as CustomEvent<string>).detail === 'ff2_interface') setInterfacePrefs(loadInterface())
    }
    window.addEventListener('focus-flow:storage', changed)
    return () => window.removeEventListener('focus-flow:storage', changed)
  }, [])

  // PWA app-shortcut target (/?start=focus): launch straight into a session.
  const { start: startSession } = engine
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('start') !== 'focus') return
    window.history.replaceState(null, '', window.location.pathname)
    startSession()
  }, [startSession])

  useEffect(() => {
    applyTheme(theme)
  }, [theme])

  const isFirstMount = useRef(true)
  useEffect(() => {
    if (isFirstMount.current) {
      isFirstMount.current = false
      return
    }
    if (engine.running) {
      audioSubsystem.startSession()
    } else {
      audioSubsystem.pauseSession()
    }
  }, [engine.running])

  useEffect(() => {
    document.documentElement.classList.toggle('reduce-motion', interfacePrefs.reduceMotion)
  }, [interfacePrefs.reduceMotion])

  useWakeLock(engine.running)

  const setThemeAndPersist = useCallback((next: Theme) => {
    setTheme(next)
    saveTheme(next)
  }, [])

  const startFromStats = useCallback(() => {
    changeView('timer')
    startSession()
  }, [startSession, changeView])

  useTimerFeedback(engine, interfacePrefs)

  const enterFocus = useCallback(() => setFocusOpen(true), [])
  const { toggle, reset } = engine
  const { openShortcuts } = dialogs
  // The keyboard listener only needs to change when its commands or keymap do.
  const shortcuts = useMemo(() => ({
    toggle,
    reset,
    focusMode: enterFocus,
    openShortcuts,
    escape: () => { /* The active dialog or guide handles Escape. */ },
  }), [toggle, reset, enterFocus, openShortcuts])
  useShortcuts(shortcuts, interfacePrefs.shortcuts)

  const changeInterface = useCallback((patch: Partial<InterfacePrefs>) => {
    const next = { ...loadInterface(), ...patch }
    saveInterface(next)
    setInterfacePrefs(next)
  }, [])
  const { refreshStats, refreshPreferences, updateSettings, updateGoals } = engine
  const reloadAudio = audioControls.reload
  const afterImport = useCallback(() => {
    setTheme(loadTheme() ?? systemTheme())
    setInterfacePrefs(loadInterface())
    refreshPreferences()
    void reloadAudio()
    refreshStats()
  }, [refreshStats, refreshPreferences, reloadAudio])
  const saveTimerSettings = useCallback((settings?: Settings, goals?: GoalSettings) => {
    if (goals) updateGoals(goals)
    if (settings) return updateSettings(settings)
  }, [updateSettings, updateGoals])
  const toastTimer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(toastTimer.current), [])
  const afterSync = useCallback((message: string) => {
    setSyncToastMessage(message)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setSyncToastMessage(null), 3500)
    refreshStats()
  }, [refreshStats])

  return (
    <div style={accentStyle(engine.mode === 'focus' ? 'focus' : 'break')} className="app-shell" data-landscape={view === 'timer' && interfacePrefs.landscape !== false}>
      <StorageNotice />
      {desktopError && <div role="alert" className="safe-notice fixed left-4 z-50 max-w-sm rounded-2xl border border-line bg-card p-4 text-body-sm text-ink">
        <p>{t('desktop.error')}</p><p className="break-words text-caption">{desktopError}</p>
        <button className="min-h-11 rounded-full px-4 hover:bg-sunken" onClick={nativeError ? dismissNativeError : () => { void flushPersistence().catch(() => {}) }}>{t(nativeError ? 'desktop.dismiss' : 'desktop.retry')}</button>
      </div>}
      {engine.wakeNotice && (
        <div
          role="status"
          aria-live="polite"
          className="safe-notice fixed left-1/2 -translate-x-1/2 z-50 flex max-w-md items-center justify-between gap-4 rounded-2xl border border-line bg-card/95 px-4 py-3 text-caption text-ink shadow-elevated backdrop-blur-sm"
        >
          <p className="text-[13px] leading-snug">{engine.wakeNotice}</p>
          <button
            type="button"
            onClick={engine.dismissWakeNotice}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl px-3 text-[13px] font-medium text-ink-2 hover:text-ink hover:bg-sunken transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            aria-label={t('wakeDismiss')}
          >
            {t('wakeDismiss')}
          </button>
        </div>
      )}

      <AppHeader view={selected} onOpenTour={openTour} onView={changeView} onOpenSettings={dialogs.openApp} onOpenCloud={dialogs.openCloud} onOpenData={dialogs.openData} />

      <MotionSurface as="main" value={view} direction={direction} kind="tab" target="[data-motion-view]:not([hidden])" scrollTop={restoreScroll} className={view === 'tips' ? 'guides-main' : undefined}>
        <div data-motion-view className="timer-page" hidden={view !== 'timer'}>
          <TimerView
            engine={engine}
            ambient={audioControls.prefs.baseTexture}
            binaural={audioControls.prefs.binauralMode}
            onOpenSettings={dialogs.openTimer}
            onOpenSoundSettings={dialogs.openSound}
            onEnterFocus={enterFocus}
            onShowStats={() => changeView('stats')}
            showGreeting={interfacePrefs.showGreeting}
          />
        </div>
        <div data-motion-view hidden={view !== 'stats'}>{StatsView && (
            <StatsView
              onStartSession={startFromStats}
              stats={engine.stats}
              lang={lang}
              onStatsChange={engine.setStats}
            />
        )}</div>
        <div data-motion-view hidden={view !== 'tips'}>{GuidesView && <GuidesView active={view === 'tips'} />}</div>

      </MotionSurface>

      {view !== 'timer' && (
        <footer className="footer-safe-bottom pb-28 text-center text-caption text-ink-3 md:pb-10">
          {t('footer', { year: String(new Date().getFullYear()) })}
        </footer>
      )}

      {tourOpen && <Onboarding open onDone={() => setTourOpen(false)} />}

      <AppDialogs stack={dialogs.stack} close={dialogs.close} openShortcuts={dialogs.openShortcuts} openCloud={dialogs.openCloud}
        theme={theme} onTheme={setThemeAndPersist} interfacePrefs={interfacePrefs} onInterfaceChange={changeInterface}
        onImportSuccess={afterImport} settings={engine.settings} goals={engine.goals} onSaveTimer={saveTimerSettings}
        onSyncComplete={afterSync} audio={audioControls} />
      <A11yLiveAnnouncer message={null} />
      {syncToastMessage && <div role="status" className="safe-toast fixed right-4 z-50 rounded-panel border border-line bg-card px-4 py-3 text-body-sm text-ink">{syncToastMessage}</div>}

      <InstallPrompt
        focusCompleted={engine.lastEvent?.kind === 'focus'}
        onboardingOpen={tourOpen}
      />

      {focusOpen && (
        <FocusOverlay open onClose={() => setFocusOpen(false)}>
          <SessionDial engine={engine} />
          <div className="flex items-center gap-3">
            <PillButton variant="primary" className="min-w-[132px]" onClick={engine.toggle}>
              {engine.running ? t('timer.pause') : t('timer.start')}
            </PillButton>
            <PillButton variant="secondary" onClick={engine.reset}>
              {t('timer.reset')}
            </PillButton>
          </div>
        </FocusOverlay>
      )}
    </div>
  )
}

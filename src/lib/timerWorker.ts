/**
 * Background heartbeat using a dedicated Web Worker. Browsers and operating
 * systems can still throttle or suspend it; deadlines and wake reconciliation
 * determine elapsed time independently of heartbeat delivery.
 */

export interface WorkerStartMessage {
  type: 'start'
  intervalMs?: number
}

export interface WorkerStopMessage {
  type: 'stop'
}

export type WorkerInMessage = WorkerStartMessage | WorkerStopMessage

export interface WorkerTickMessage {
  type: 'tick'
}

export type WorkerOutMessage = WorkerTickMessage

export interface TimerTicker {
  start: (intervalMs?: number) => void
  stop: () => void
}

function tickInterval(value?: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 250
}

const isDedicatedWorker =
  typeof window === 'undefined' &&
  typeof document === 'undefined' &&
  typeof self !== 'undefined' &&
  typeof (self as unknown as Worker).postMessage === 'function'

if (isDedicatedWorker) {
  let intervalId: ReturnType<typeof setInterval> | null = null

  self.onmessage = (event: MessageEvent<WorkerInMessage>): void => {
    const data = event.data
    if (!data || typeof data !== 'object') return

    if (data.type === 'start') {
      if (intervalId !== null) {
        clearInterval(intervalId)
      }
      intervalId = setInterval(() => {
        // SAFETY: self is a dedicated Worker instance in worker scope
        const workerSelf = self as unknown as Worker
        workerSelf.postMessage({ type: 'tick' } satisfies WorkerOutMessage)
      }, tickInterval(data.intervalMs))
    } else if (data.type === 'stop') {
      if (intervalId !== null) {
        clearInterval(intervalId)
        intervalId = null
      }
    }
  }
}

/** One heartbeat per ticker, even if a worker fails after construction. */
export function createTimerTicker(onTick: () => void): TimerTicker {
  let worker: Worker | null = null
  let fallbackId: ReturnType<typeof setInterval> | null = null

  const stopWorker = () => {
    const current = worker
    if (!current) return
    worker = null
    current.onmessage = current.onerror = current.onmessageerror = null
    try {
      current.postMessage({ type: 'stop' } satisfies WorkerInMessage)
    } catch { /* A closed worker may reject its final message. */ }
    try { current.terminate() } catch { /* Handlers are already detached. */ }
  }

  const start = (intervalMs?: number): void => {
    if (worker || fallbackId !== null) return
    const interval = tickInterval(intervalMs)
    const startFallback = () => {
      stopWorker()
      if (fallbackId === null) fallbackId = setInterval(onTick, interval)
    }

    if (typeof Worker === 'undefined') return startFallback()
    try {
      const current = new Worker(new URL('./timerWorker.ts', import.meta.url), { type: 'module' })
      worker = current
      // An old worker may still have events queued after a stop and restart.
      current.onmessage = (event: MessageEvent<WorkerOutMessage>) => {
        if (worker === current && event.data?.type === 'tick') onTick()
      }
      current.onerror = current.onmessageerror = () => {
        if (worker === current) startFallback()
      }
      current.postMessage({ type: 'start', intervalMs: interval } satisfies WorkerInMessage)
    } catch {
      startFallback()
    }
  }

  const stop = (): void => {
    stopWorker()
    if (fallbackId !== null) {
      clearInterval(fallbackId)
      fallbackId = null
    }
  }

  return { start, stop }
}

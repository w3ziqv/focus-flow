import assert from 'node:assert/strict'

const button = (page, name) => page.getByRole('button', { name, exact: true })
const snapshot = page => page.evaluate(() => JSON.parse(localStorage.getItem('ff2_session')))
const wake = page => page.evaluate(() => window.dispatchEvent(new Event('pageshow')))

async function credits(page) {
  return page.evaluate(() => ({
    ids: JSON.parse(localStorage.getItem('ff2_sessions') ?? '[]').map(entry => entry.id),
    minutes: JSON.parse(localStorage.getItem('ff2_stats'))?.minutes ?? 0,
  }))
}

export async function testSharedTimer(browser, url) {
  const context = await browser.newContext({ locale: 'en-US', reducedMotion: 'reduce' })
  try {
    await context.addInitScript(() => {
      localStorage.setItem('ff2_onboardingDone', 'true')
    })
    const first = await context.newPage()
    await first.goto(url)
    await button(first, 'Timer settings').click()
    await first.getByRole('spinbutton', { name: 'Focus (min)', exact: true }).fill('1')
    await button(first, 'Save').click()

    const startTime = new Date('2026-03-16T12:00:00Z').getTime()
    await context.clock.setFixedTime(new Date(startTime))
    await button(first, 'Start').click()
    await button(first, 'Pause').waitFor()
    const initial = await snapshot(first)
    assert.ok(initial.id)
    assert.equal(initial.endTs, startTime + 60_000)

    const second = await context.newPage()
    await second.goto(url)
    await context.clock.setFixedTime(new Date(startTime + 10_000))
    // Hold the origin lock so the page reloads before its pause can acquire it.
    await first.evaluate(() => new Promise(resolve => {
      void navigator.locks.request('focus-flow:timer', () => new Promise(release => {
        window.releaseTimerLock = release
        resolve()
      }))
    }))
    await button(second, 'Pause').click()
    await context.clock.setFixedTime(new Date(initial.endTs + 1_000))
    await second.reload()
    await first.evaluate(() => window.releaseTimerLock())
    await button(second, 'Start').waitFor()
    const paused = await snapshot(second)
    assert.equal(paused.running, false)
    assert.equal(paused.remainingMs, 50_000)
    assert.equal(paused.id, initial.id)

    await wake(first)
    await button(first, 'Start').waitFor()
    assert.deepEqual(await credits(first), { ids: [], minutes: 0 }, 'The old deadline must not credit a paused session')
    assert.deepEqual(await snapshot(first), paused)
    await first.getByRole('tab', { name: 'Focus', selected: true }).waitFor()

    await button(first, 'Start').click()
    await button(second, 'Pause').waitFor()
    const resumed = await snapshot(second)
    assert.equal(resumed.id, initial.id)
    assert.equal(resumed.endTs, initial.endTs + 1_000 + 50_000)
    await first.close()

    // Both remaining pages can observe expiry, including after the starter closes.
    const reopened = await context.newPage()
    await reopened.goto(url)
    await button(reopened, 'Pause').waitFor()
    await context.clock.setFixedTime(new Date(resumed.endTs + 1_000))
    await Promise.all([wake(second), wake(reopened)])
    for (const page of [second, reopened]) {
      await page.getByRole('tab', { name: 'Short break', selected: true }).waitFor()
      await button(page, 'Start').waitFor()
    }
    assert.deepEqual(await credits(second), { ids: [initial.id], minutes: 1 })
    await reopened.close()
    await button(second, 'Start').click()
    await button(second, 'Pause').waitFor()
    assert.equal((await snapshot(second)).mode, 'short')
  } finally {
    await context.close()
  }
}

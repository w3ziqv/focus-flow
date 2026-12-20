import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { spawn } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'
import { readConstant } from './read-typescript-constant.mjs'

const topics = await readConstant('src/lib/topics.ts', 'TOPICS')
const catalog = await readConstant('src/lib/guides/catalog.ts', 'catalog')
const guides = await readConstant('src/lib/guides/en.ts', 'en')
const featuredArticle = Object.entries(catalog).filter(([, meta]) => meta.topicId === topics[0].id).at(-1)[0]
const url = process.env.FOCUS_FLOW_WEB_URL ?? 'http://127.0.0.1:4173'
const server = process.env.FOCUS_FLOW_WEB_URL ? null : spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4173', '--strictPort'], { stdio: 'pipe' })
let browser
try {
  for (let i=0; i<100; i++) {
    try { if ((await fetch(url)).ok) break } catch {}
    if (i === 99) throw Error('Preview did not start')
    await delay(100)
  }
  browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:process.env.CHROMIUM_NO_SANDBOX ? ['--no-sandbox'] : []})
  const context = await browser.newContext()
  const page = await context.newPage()
  const errors=[]
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(url)
  await page.getByRole('button', {name: 'Start', exact: true}).waitFor()
  // A failed installation must fail the test instead of waiting forever on ready.
  await page.waitForFunction(async () => Boolean((await navigator.serviceWorker.getRegistration())?.active), null, {timeout:30_000})
  await page.reload()
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true)
  await page.reload()
  await page.getByRole('button', {name: 'Quick tour'}).click()
  await page.getByRole('dialog', {name: 'Time for one task'}).waitFor()
  await page.getByRole('button', {name: 'Close', exact: true}).click()
  const recordings = await page.evaluate(async () => {
    const ctx = new AudioContext()
    try {
      const results = []
      for (const sound of ['rain', 'waves']) {
        const response = await fetch(`/sounds/moodist/${sound}.mp3`)
        if (!response.ok) throw Error(`Missing offline recording: ${sound}`)
        const decoded = await ctx.decodeAudioData(await response.arrayBuffer())
        results.push({ sound, duration: decoded.duration, channels: decoded.numberOfChannels })
      }
      const notice = await fetch('/sounds/moodist/NOTICE.txt')
      if (!notice.ok || !(await notice.text()).includes('Pixabay')) throw Error('Missing offline attribution')
      return results
    } finally { await ctx.close() }
  })
  for (const recording of recordings) {
    assert.ok(Math.abs(recording.duration - 58) < 0.1, `${recording.sound} must decode completely offline`)
    assert.equal(recording.channels, 2)
  }
  await page.getByRole('button', {name: 'Guides', exact: true}).click()
  await page.locator('.guide-library h1').waitFor()
  const covers = await page.evaluate(async topics => {
    let decoded = 0
    for (const topic of topics) for (const size of ['', '-small']) {
      const response = await fetch(`/images/guides/${topic}${size}.webp`)
      if (!response.ok) throw Error(`Missing offline guide cover: ${topic}${size}`)
      const bitmap = await createImageBitmap(await response.blob())
      if (!bitmap.width || !bitmap.height) throw Error('Invalid offline guide cover')
      bitmap.close()
      decoded++
    }
    return decoded
  }, topics.map(topic => topic.id))
  assert.equal(covers, topics.length * 2, 'Every category cover and thumbnail must decode offline before being visited')
  await page.locator('.guide-feature').click()
  await page.locator('.guide-category h1').waitFor()
  await page.locator('.guide-article-row').last().click()
  await page.locator('.guide-article h1').waitFor()
  assert.equal(await page.locator('.guide-article h1').textContent(), guides[featuredArticle].title)
  assert.equal(await page.locator('.guide-article ol li').count(), guides[featuredArticle].steps.length)
  await page.getByRole('button', {name: 'Timer', exact: true}).click()
  await page.getByRole('button',{name:'Start',exact:true}).waitFor()
  const task = page.getByRole('textbox', {name:'What are you working on?'})
  await task.fill('TEST offline intention')
  await task.blur()
  await page.getByRole('button', {name:'Start',exact:true}).click()
  await page.getByRole('button', {name:'Pause',exact:true}).waitFor()
  const offlineId = await page.evaluate(() => JSON.parse(localStorage.getItem('ff2_session')).id)
  assert.ok(offlineId, 'Running timer must persist its identity')
  await page.reload()
  await page.getByRole('button', {name:'Pause',exact:true}).waitFor()
  await page.getByText('TEST offline intention', {exact:true}).waitFor()
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('ff2_session')).task), 'TEST offline intention')
  await context.setOffline(false)
  await page.getByRole('button', {name:'Pause',exact:true}).click()
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('ff2_session')).id), offlineId, 'Reconnection must keep the same timer identity')
  await page.getByRole('button',{name:'Statistics',exact:true}).click()
  await page.getByRole('button',{name:'Guides',exact:true}).click()
  await page.getByRole('button',{name:'App',exact:true}).click()
  assert.deepEqual(errors,[])
  console.log(`PASS: production PWA reload, timer/navigation/settings, rain/wave decoding, ${covers} catalog covers, guide content and attribution offline, no page errors`)

  // Reproduce a retired deployment asset without SW precache hiding the 404.
  const recoveryContext = await browser.newContext({serviceWorkers: 'block'})
  const recovery = await recoveryContext.newPage()
  await recovery.goto(url)
  const recoveryTask = recovery.getByRole('textbox', {name: 'What are you working on?'})
  await recoveryTask.fill('TEST retained during chunk recovery')
  await recoveryTask.blur()
  await recovery.evaluate(() => localStorage.setItem('ff2_sessions', JSON.stringify([{id: 'chunk-fixture', date: '2026-10-10T10:00:00Z', minutes: 25, task: 'TEST history'}])))
  const retired = '**/assets/StatsView-*.js'
  await recovery.route(retired, route => route.fulfill({status: 404, body: 'Retired test asset'}))
  let reloads = 0
  recovery.on('framenavigated', frame => {if (frame === recovery.mainFrame()) reloads++})
  const reloaded = recovery.waitForEvent('framenavigated', {predicate: frame => frame === recovery.mainFrame()})
  await recovery.getByRole('button', {name: 'Statistics', exact: true}).click()
  await reloaded
  await recoveryTask.waitFor()
  assert.equal(await recoveryTask.inputValue(), 'TEST retained during chunk recovery')
  assert.equal(reloads, 1, 'Retired chunk must recover with one reload')
  await recovery.getByRole('button', {name: 'Statistics', exact: true}).click()
  await recovery.getByRole('alert').waitFor()
  assert.match(await recovery.getByRole('alert').innerText(), /saved local data has not been removed/)
  await delay(500)
  assert.equal(reloads, 1, 'Repeated asset failure must not cause a reload loop')
  await recovery.unroute(retired)
  await recovery.getByRole('button', {name: 'Reload application', exact: true}).click()
  await recoveryTask.waitFor()
  await recovery.getByRole('button', {name: 'Statistics', exact: true}).click()
  await recovery.getByRole('heading', {name: 'Statistics', exact: true}).waitFor()
  assert.equal(await recovery.getByText('Total sessions: 1', {exact: true}).isVisible(), true)
  await recoveryContext.close()
  console.log('PASS: retired asset 404, bounded automatic reload, manual retry, retained timer task and history')
} finally { await browser?.close(); server?.kill() }

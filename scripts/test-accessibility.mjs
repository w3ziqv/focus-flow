import assert from 'node:assert/strict'
import {mkdir, writeFile} from 'node:fs/promises'
import {chromium} from 'playwright-core'
import axe from 'axe-core'
import {spawn} from 'node:child_process'
import {setTimeout as delay} from 'node:timers/promises'
const url = process.env.FOCUS_FLOW_TEST_URL ?? 'http://127.0.0.1:1452'
const server = process.env.FOCUS_FLOW_TEST_URL ? null : spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--mode', 'test', '--host', '127.0.0.1', '--port', '1452', '--strictPort'], {stdio: 'pipe'})
const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH, headless: true, args: process.env.CHROMIUM_NO_SANDBOX ? ['--no-sandbox'] : []})
const directory = process.env.FOCUS_FLOW_A11Y_OUTPUT ?? '/tmp/focus-flow-ux-audit'
await mkdir(directory, {recursive: true})
const context = await browser.newContext({locale: 'pl-PL', viewport: {width: 1280, height: 900}})
const page = await context.newPage()
const reports = []
async function audit(name) {
  await page.evaluate(async () => {
    await document.fonts.ready
    await Promise.all(document.getAnimations().filter(animation => animation.effect?.getTiming().iterations !== Infinity).map(animation => animation.finished.catch(() => {})))
  })
  await page.evaluate(axe.source)
  const results = await page.evaluate(async () => window.axe.run(document, {runOnly: {type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']}}))
  reports.push({name, violations: results.violations.map(item => ({id: item.id, impact: item.impact, nodes: item.nodes.map(node => ({target: node.target, summary: node.failureSummary}))})), incomplete: results.incomplete.map(item => item.id)})
  await page.screenshot({path: `${directory}/${name}.png`, fullPage: true})
}
try {
  for (let attempt=0; attempt<100; attempt++) {
    try { if ((await fetch(url)).ok) break } catch {}
    if (attempt===99) throw Error('Accessibility test server did not start')
    await delay(100)
  }
  await page.goto(url)
  await page.getByRole('button', {name: 'Start', exact: true}).waitFor()
  assert.equal(await page.getByRole('dialog').count(), 0, 'First launch must leave the timer available')
  await audit('timer-pl')
  const tourTrigger = page.getByRole('button', {name: 'Krótkie wprowadzenie'})
  await tourTrigger.focus()
  await page.keyboard.press('Enter')
  const tour = page.getByRole('dialog', {name: 'Czas na jedną rzecz'})
  await tour.waitFor()
  await audit('tour-pl')
  await page.keyboard.press('Shift+Tab')
  const next = page.getByRole('button', {name: 'Dalej'})
  assert.ok(await next.evaluate(button => button === document.activeElement), 'Shift+Tab should wrap to Next')
  await page.keyboard.press('Enter')
  await page.getByRole('dialog', {name: 'Twoje dane zostają u Ciebie'}).waitFor()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Enter')
  await tour.waitFor()
  assert.ok(await next.evaluate(button => button === document.activeElement), 'Back lost focus on the first step')
  await page.keyboard.press('Escape')
  await tour.waitFor({state: 'hidden'})
  assert.ok(await tourTrigger.evaluate(button => button === document.activeElement), 'Tour did not return focus')
  await page.getByRole('button', {name: /Statystyki/}).click()
  await page.getByRole('button', {name: 'Rozpocznij pierwszą sesję'}).waitFor()
  await audit('empty-statistics-pl')
  await page.getByRole('button', {name: 'Rozpocznij pierwszą sesję'}).click()
  const cloud = page.getByRole('button', {name: /^Synchronizacja w chmurze:/})
  await cloud.focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', {name: 'Synchronizacja w chmurze'})
  await dialog.waitFor()
  await page.getByRole('button', {name: 'Chmura niedostępna w tym wydaniu'}).waitFor()
  assert.ok(await page.getByRole('button', {name: 'Chmura niedostępna w tym wydaniu'}).isDisabled())
  await page.waitForFunction(() => document.querySelector('[role=dialog]').contains(document.activeElement))
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Tab')
    assert.equal(await page.evaluate(() => document.querySelector('[role=dialog]').contains(document.activeElement)), true, 'Focus escaped cloud dialog')
  }
  await audit('cloud-pl')
  await page.keyboard.press('Escape')
  await dialog.waitFor({state: 'hidden'})
  assert.equal(await cloud.evaluate(button => button === document.activeElement), true, 'Focus did not return to cloud trigger')
  // A CSS zoom check exercises the real layout at 200%; it does not certify
  // every browser's page-zoom implementation or replace a screen reader test.
  await page.evaluate(() => {document.documentElement.style.zoom = '2'})
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, '200% timer layout overflows')
  await audit('zoom-200-pl')
  await page.evaluate(() => {document.documentElement.style.zoom = ''})
  for (const theme of ['light', 'dark', 'obsidian', 'sage', 'eink']) {
    await page.evaluate(theme => localStorage.setItem('ff2_theme', JSON.stringify(theme)), theme)
    await page.reload()
    await page.getByRole('heading', {name: /Focus Flow/}).waitFor()
    for (const width of [1440, 390]) {
      await page.setViewportSize({width, height: 900})
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${theme} overflows at ${width}px`)
      await audit(`${theme}-${width}`)
    }
  }
  await page.setViewportSize({width: 320, height: 740})
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, '320px timer layout overflows')
  await writeFile(`${directory}/accessibility-results.json`, JSON.stringify(reports, null, 2))
  assert.deepEqual(reports.flatMap(report => report.violations), [], 'Automated accessibility violations; inspect accessibility-results.json')
  console.log('PASS: Polish timer/tour/statistics/cloud, axe WCAG A/AA checks, modal keyboard trap/restore, 200% CSS zoom. Screen-reader acceptance remains manual.')
} finally {
  await writeFile(`${directory}/accessibility-results.json`, JSON.stringify(reports, null, 2))
  await browser.close()
  server?.kill()
}

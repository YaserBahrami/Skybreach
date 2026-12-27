// Full input-level verification. Run against a production preview or the deployed game.
// No test hooks, profile edits, clock overrides or direct calls into the game's simulation.
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { solutions } from '../src/campaign/solutions.ts'
const base = process.env.SKYBREACH_URL || 'http://127.0.0.1:4173/'
const out = process.env.SKYBREACH_CAPTURES || 'test-results/voyage'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ channel: process.env.SKYBREACH_BROWSER || undefined })
const width = 1280,
  height = 800
const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' })
const errors = [],
  tracks = new Set()
page.on('pageerror', (e) => errors.push(e.message))
page.on('response', (r) => {
  if (r.status() >= 400) errors.push(r.status() + ' ' + r.url())
  if (r.ok() && r.url().includes('/music/')) tracks.add(r.url().split('/').at(-1))
})
page.setDefaultTimeout(22000)
const button = (a, v) =>
  page.locator('[data-act="' + a + '"]' + (v != null ? '[data-value="' + v + '"]' : '')).first()
const press = (a, v) => button(a, v).click()
const capture = async (name) => {
  await page.screenshot({ path: out + '/' + name + '.jpg', quality: 90 })
}
try {
  await page.goto(base)
  await press('chart')
  await page.locator('.atlas img').evaluateAll((images) => Promise.all(images.map((img) => img.decode())))
  await capture('map')
  for (const [id, actions] of Object.entries(solutions)) {
    await press('brief', id)
    await press('sail')
    await page.waitForSelector('main[data-mission="' + id + '"][data-phase=aim]')
    const defend = await page.locator('.guard-row').count()
    const bottom = defend ? 195 : 141
    const pixels = Math.min(width / 22, (height - 94 - bottom) / 10.35)
    let count = 0
    for (const a of actions) {
      await page.waitForSelector('[data-phase=aim]')
      if (a.guard) await press('screen', a.guard)
      if (a.repair) await press('fix')
      if ((await button('load', a.weapon).getAttribute('aria-pressed')) !== 'true')
        await press('load', a.weapon)
      if ((await button('loft').getAttribute('aria-pressed')) !== String(!!a.high)) await press('loft')
      await page.mouse.click(
        width / 2 + a.x * pixels,
        height / 2 + ((4 - a.y) * pixels + (94 - bottom) * 0.5) * Math.cos(0.13),
      )
      if (count === 0 || Number(id) % 8 === 0) {
        await page.evaluate(
          () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
        )
        await capture(id + '-' + count)
      }
      await press('shoot')
      count++
      await page.waitForSelector(
        '[data-shots="' + count + '"]:is([data-phase=aim],[data-phase=won],[data-phase=lost])',
      )
      const phase = await page.locator('main').getAttribute('data-phase')
      assert.equal(
        phase,
        count === actions.length ? 'won' : 'aim',
        'Mission ' + id + ' shot ' + count + ' got ' + phase,
      )
    }
    await button('retry').waitFor()
    const stars = await page.locator('#panel .lit').count()
    assert.equal(stars, 3, 'Mission ' + id)
    assert.deepEqual(errors, [])
    console.log('Mission', id, stars, 'stars in', count, count === 1 ? 'shot' : 'shots')
  }
  await capture('final')
  await press('chart')
  await page.reload()
  await press('chart')
  await page.locator('.at-wallet').getByText('120/120').waitFor()
  await page.locator('.atlas img').evaluateAll((images) => Promise.all(images.map((img) => img.decode())))
  await capture('all-stars')
  assert.equal(tracks.size, 6, 'World and boss tracks')
  assert.deepEqual(errors, [])
  console.log('All missions passed, 120 stars restored after reload, music loaded', [...tracks])
} catch (error) {
  await capture('failure')
  console.error(errors, await page.locator('body').innerText())
  throw error
} finally {
  await browser.close()
}

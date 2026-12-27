// Run with SKYBREACH_URL pointing at the directory containing the hosted build.
// Use a disposable profile for gameplay and compare every static asset with this checkout.
import { chromium } from 'playwright'
import { mkdir, readdir, readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { join, relative, sep } from 'node:path'

const url = new URL(process.env.SKYBREACH_URL || 'http://127.0.0.1:4173/')
const out = process.env.SKYBREACH_CAPTURES || 'test-results/hosted'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ channel: process.env.SKYBREACH_BROWSER || undefined })
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
const errors = []
const bundles = new Set()
page.on('pageerror', (err) => errors.push(err.message))
page.on('response', (r) => {
  if (r.status() >= 400) errors.push(r.status() + ' ' + r.url())
  if (r.ok() && r.url().includes('/assets/')) bundles.add(r.url().split('/').at(-1))
})
const control = (act, value) =>
  page.locator('[data-act="' + act + '"]' + (value ? '[data-value="' + value + '"]' : '')).first()
const press = (act, value) => control(act, value).click()
const capture = async (name) => page.screenshot({ path: join(out, name + '.jpg'), quality: 90 })
try {
  const response = await page.goto(url.href)
  assert.ok(response?.ok())
  assert.match(await page.title(), /Skybreach 2\.0/)
  await control('chart').waitFor()
  await capture('home')
  await press('chart')
  await press('brief', '1')
  await press('sail')
  await control('shoot').waitFor()
  await capture('signal-hill')
  const unit = (800 - 235) / 10.35
  for (const [x, y] of [
    [1, 1.5],
    [6, 3.5],
  ]) {
    await page.mouse.click(640 + x * unit, 400 + ((4 - y) * unit - 23.5) * Math.cos(0.13))
    await press('shoot')
    await page.waitForSelector('main:is([data-phase=aim],[data-phase=won])')
  }
  await control('retry').waitFor()
  assert.equal(await page.locator('#panel .lit').count(), 3)
  await press('workshop')
  await press('forge', 'Ball')
  await capture('workshop')
  await page.reload()
  await press('chart')
  assert.ok(await control('brief', '2').isEnabled())
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('skybreach.v2.campaign')))
  assert.deepEqual(saved.records[1], { stars: 3, shots: 2 })
  assert.equal(saved.upgrades.Ball, 1)
  await press('home')
  await press('training')
  for (let turn = 1; turn <= 20; turn++) {
    await page.waitForSelector('main[data-phase=aim][data-turn="' + turn + '"]')
    if (turn === 2) await press('ammo', 'Bomb')
    await page.mouse.click(1280 * 0.82, 800 * 0.52)
    await press('fire')
    await page.waitForSelector('main[data-phase=over], main[data-phase=aim][data-turn="' + (turn + 1) + '"]')
    if (await page.locator('main[data-phase=over]').count()) break
  }
  await control('rematch').waitFor()
  assert.match(await page.locator('dialog h2').innerText(), /Training complete/)
  await capture('training')
  console.log(url.href, 'Mission 1, workshop, reload and training passed. Bundles loaded:', [...bundles])
  assert.ok(bundles.size >= 6)
  const files = (await readdir('public', { recursive: true, withFileTypes: true })).filter((entry) =>
    entry.isFile(),
  )
  for (let i = 0; i < files.length; i += 4) {
    await Promise.all(
      files.slice(i, i + 4).map(async (entry) => {
        const local = join(entry.parentPath, entry.name)
        const path = relative('public', local).split(sep).join('/')
        const asset = await page.request.get(new URL(path, url).href, { maxRetries: 2 })
        assert.equal(asset.status(), 200, path)
        assert.ok((await readFile(local)).equals(await asset.body()), 'Asset mismatch: ' + path)
        await asset.dispose()
      }),
    )
  }
  assert.deepEqual(errors, [])
  console.log(files.length, 'static files match local copies. No HTTP or page errors.')
} catch (error) {
  await capture('failure')
  console.error(errors, await page.locator('body').innerText())
  throw error
} finally {
  await browser.close()
}

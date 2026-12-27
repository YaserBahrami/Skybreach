import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'

const btn = (page: Page, a: string, v?: string) =>
  page.locator('[data-act="' + a + '"]' + (v ? '[data-value="' + v + '"]' : '')).first()
const key = 'skybreach.v2.campaign'

async function shoot(page: Page, x: number, y: number, touch = false) {
  const { width: w, height: h } = page.viewportSize()!
  const short = h <= 530 && w > h
  const base = short ? 87 : w <= 670 ? 199 : 141,
    top = short ? 55 : 94
  const bottom = base + (!short && (await page.locator('.guard-row').count()) ? 54 : 0)
  const unit = Math.min(w / 22, Math.max(170, h - top - bottom) / 10.35)
  const position = {
    x: w * 0.5 + x * unit,
    y: h * 0.5 + ((4 - y) * unit + (top - bottom) * 0.5) * Math.cos(0.13),
  }
  const board = page.locator('#world')
  if (touch) {
    await board.tap({ position })
    await btn(page, 'shoot').tap()
  } else {
    await board.click({ position })
    await btn(page, 'shoot').click()
  }
  await expect(page.locator('main')).toHaveAttribute('data-phase', /aim|won|lost/, { timeout: 25000 })
}
test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await btn(page, 'chart').waitFor()
})
test.afterEach(async ({ page }) => expect(await page.pageErrors()).toEqual([]))

test(
  'campaign saves through the map, retry, touch aiming and workshop',
  { tag: '@campaign' },
  async ({ page, hasTouch }) => {
    const tap = async (a: string, v?: string) => (hasTouch ? btn(page, a, v).tap() : btn(page, a, v).click())
    await tap('battle')
    await tap('mode', 'Sandbox')
    await tap('start')
    await tap('pause')
    await tap('home')
    const previous = await page.evaluate(() => localStorage.getItem('skybreach.v1.battle'))
    expect(previous).toBeTruthy()
    await tap('chart')
    await expect(btn(page, 'brief', '2')).toBeDisabled()
    await tap('chart', '1')
    await expect(btn(page, 'brief', '9')).toBeDisabled()
    await tap('chart', '0')
    await tap('brief', '1')
    await tap('sail')
    await expect(btn(page, 'shoot')).toBeVisible()
    await tap('leaveFlight')
    await tap('retry')
    await expect(page.locator('main')).toHaveAttribute('data-shots', '0')
    await shoot(page, 1, 1.5, hasTouch)
    await shoot(page, 6, 3.5, hasTouch)
    await expect(page.locator('#panel .lit')).toHaveCount(3)
    await tap('brief', '2')
    await tap('sail')
    await expect(page.locator('main')).toHaveAttribute('data-mission', '2')
    if (hasTouch) {
      const { width, height } = page.viewportSize()!
      for (const [w, h] of [
        [height, width],
        [768, 1024],
      ]) {
        await page.setViewportSize({ width: w, height: h })
        for (const a of ['shoot', 'inspect', 'leaveFlight', 'loft'])
          await expect(btn(page, a)).toBeInViewport({ ratio: 0.94 })
      }
    }
    await tap('leaveFlight')
    await tap('chart')
    await tap('workshop')
    await tap('forge', 'Ball')
    await page.reload()
    await tap('chart')
    await expect(btn(page, 'brief', '2')).toBeEnabled()
    const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), key)
    expect(saved.upgrades.Ball).toBe(1)
    expect(saved.records['1']).toEqual({ stars: 3, shots: 2 })
    expect(await page.evaluate(() => localStorage.getItem('skybreach.v1.battle'))).toBe(previous)
    await tap('home')
    await tap('continue')
    await expect(page.locator('main')).toHaveAttribute('data-phase', 'aim')
  },
)

test('editor tests, verifies, exports and reopens a solution without earning campaign rewards', async ({
  page,
}) => {
  const tool = (a: string, v?: string) =>
    page.locator('[data-tool="' + a + '"]' + (v ? '[data-key="' + v + '"]' : '')).first()
  await btn(page, 'chart').click()
  await btn(page, 'workshop').click()
  await btn(page, 'author').click()
  await tool('clear').click()
  await expect(tool('run')).toBeDisabled()
  await tool('brush', 'Crown').click()
  await tool('place', '89').click()
  await tool('move').click()
  await expect(page.locator('[data-field=period]')).toHaveValue('5')
  await tool('move').click()
  await tool('run').click()
  await expect(btn(page, 'shoot')).toBeVisible()
  await shoot(page, 1, 1.5)
  await expect(page.locator('#panel')).toContainText('Solution recorded')
  await btn(page, 'author').click()
  const downloading = page.waitForEvent('download')
  await tool('export').click()
  const file = await downloading
  expect(file.suggestedFilename()).toMatch(/verified/)
  const buffer = await readFile(await file.path())
  const input = page.locator('input[type=file]')
  await tool('clear').click()
  await input.setInputFiles({ name: 'example.json', mimeType: 'application/json', buffer })
  await expect(page.locator('.draw-status')).toContainText('Verified')
  await input.setInputFiles({
    name: 'bad.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"level":null}'),
  })
  await expect(page.locator('#toast')).toContainText('Expected')
  await expect(tool('run')).toBeEnabled()
  expect(await page.evaluate((k) => localStorage.getItem(k), key)).toBeNull()
})

test('failed rescue can restart and the reward is paid only once', async ({ page }) => {
  await page.evaluate(
    (k) =>
      localStorage.setItem(
        k,
        JSON.stringify({ version: 2, records: { 1: { stars: 3, shots: 2 }, 2: { stars: 3, shots: 2 } } }),
      ),
    key,
  )
  await btn(page, 'chart').click()
  await btn(page, 'brief', '3').click()
  await btn(page, 'sail').click()
  await btn(page, 'load', 'Bomb').click()
  await shoot(page, 2, 0.5)
  await expect(page.locator('#panel')).toContainText('ally')
  for (let i = 0; i < 2; i++) {
    await btn(page, 'retry').click()
    await shoot(page, 1, 2.5)
    await shoot(page, 6, 4.5)
    await expect(page.locator('#panel')).toContainText('+' + (i ? 0 : 3) + ' ore')
  }
})

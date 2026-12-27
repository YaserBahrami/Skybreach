import { expect, test, type Locator, type Page } from '@playwright/test'

const action = (page: Page, name: string) => page.locator(`[data-act="${name}"]`)
const choice = (page: Page, name: string, value: string) =>
  page.locator(`[data-act="${name}"][data-value="${value}"]`)
type Match = 'Local duel' | 'Skirmish' | 'Training'

async function press(control: Locator, touch: boolean, position?: { x: number; y: number }) {
  if (touch) await control.tap({ position })
  else await control.click({ position })
}

async function checkHud(page: Page) {
  await expect(page.locator('body')).toHaveAttribute('data-scene', 'battle')
  await expect(page.locator('#app')).toHaveAttribute('data-phase', 'aim')
  for (const control of [
    action(page, 'fire'),
    action(page, 'pause'),
    page.locator('#angle'),
    page.locator('#power'),
  ]) {
    await expect(control).toBeInViewport({ ratio: 0.95 })
  }
}

async function start(page: Page, mode: 'Local duel' | 'Skirmish', touch = false) {
  await press(action(page, 'battle'), touch)
  await expect(page.locator('#panel')).toBeVisible()
  if (mode !== 'Skirmish') {
    await press(choice(page, 'mode', mode), touch)
  }
  await press(action(page, 'start'), touch)
  await checkHud(page)
  await expect(page.locator('#app')).toHaveAttribute('data-turn', '1')
}

/** Use the visible canvas and HUD, with no direct calls into the simulation. */
async function takeShot(page: Page, turn: number, touch: boolean, mode: Match) {
  const world = page.locator('#world')
  const bounds = await world.boundingBox()
  if (!bounds) throw new Error('Missing battlefield')
  const right = mode !== 'Local duel' || turn % 2 === 1
  await expect(page.locator('#app')).toHaveAttribute('data-active', right ? '0' : '1')
  const x = right ? 0.82 : 0.18
  const y = bounds.width < bounds.height ? 0.51 : 0.52
  const fire = action(page, 'fire')
  await expect(fire).toBeEnabled()
  if (mode === 'Training' && turn === 2) {
    await expect(page.locator('.hint')).toContainText('Bomb')
    await choice(page, 'ammo', 'Bomb').click()
    await expect(choice(page, 'ammo', 'Bomb')).toHaveClass(/selected/)
  }
  await press(world, touch, { x: bounds.width * x, y: bounds.height * y })
  if (mode === 'Training' && turn === 1) await expect(page.locator('.hint')).toContainText('Fire')
  await press(fire, touch)
  await expect(page.locator('#app')).toHaveAttribute('data-phase', /^(flight|settling)$/)
  const next = turn + (mode === 'Skirmish' ? 2 : 1)
  await expect(
    page.locator(`#app[data-phase="aim"][data-turn="${next}"], #app[data-phase="over"]`),
  ).toHaveCount(1, { timeout: 25_000 })
  return (await page.locator('#app').getAttribute('data-phase')) === 'over'
}

async function finish(page: Page, mode: Match, touch = false) {
  for (let turn = 1; turn <= 20; turn += mode === 'Skirmish' ? 2 : 1) {
    if (await takeShot(page, turn, touch, mode)) break
  }
  await expect(page.locator('#app')).toHaveAttribute('data-phase', 'over')
  await expect(action(page, 'rematch')).toBeVisible()
  const title = {
    'Local duel': /Player [12] wins/,
    Skirmish: /Victory|Defeat/,
    Training: /Training complete/,
  }
  await expect(page.locator('#panel h2')).toHaveText(title[mode])
}

test.beforeEach(async ({ page }) => {
  const models = new Set<string>()
  page.on('response', (response) => {
    const url = new URL(response.url())
    if (response.ok() && url.pathname.endsWith('.glb')) models.add(url.pathname)
  })
  await page.goto('/')
  await expect(action(page, 'battle')).toBeVisible()
  expect(models).toEqual(new Set(['/fortress.glb', '/islands.glb']))
  await expect(page.locator('#world')).toBeVisible()
})

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
})

test('local duel reaches the results screen and rematches', { tag: '@duel' }, async ({ page, hasTouch }) => {
  await start(page, 'Local duel', hasTouch)
  await finish(page, 'Local duel', hasTouch)
  await press(action(page, 'rematch'), hasTouch)
  await checkHud(page)
  await expect(page.locator('#app')).toHaveAttribute('data-turn', '1')
  if (hasTouch) {
    const size = page.viewportSize()!
    await page.setViewportSize({ width: size.height, height: size.width })
    await checkHud(page)
    await page.setViewportSize({ width: 768, height: 1024 })
    await checkHud(page)
  }
  await press(action(page, 'pause'), hasTouch)
  await press(action(page, 'home'), hasTouch)
  await expect(action(page, 'battle')).toBeVisible()
})

test('AI takes alternating turns and the match earns persistent XP', async ({ page }) => {
  await start(page, 'Skirmish')
  await finish(page, 'Skirmish')
  await page.reload()
  await expect(action(page, 'battle')).toBeVisible()
  const stats = await page.evaluate(() => JSON.parse(localStorage.getItem('skybreach.v1')!).stats)
  expect(stats.battles).toBe(1)
  expect(stats.xp).toBeGreaterThan(0)
  expect(await page.evaluate(() => localStorage.getItem('skybreach.v1.battle'))).toBeNull()
})

test('the fortress editor supports undo and keeps player designs separate', async ({ page }) => {
  await action(page, 'editor').click()
  const square = choice(page, 'place', '0-4')
  await expect(square).toHaveAccessibleName(/Empty/)
  await choice(page, 'tool', 'Wood').click()
  await square.click()
  await expect(square).toHaveAccessibleName(/Wood/)
  await action(page, 'undo').click()
  await expect(square).toHaveAccessibleName(/Empty/)
  await choice(page, 'tool', 'Turret').click()
  await square.click()
  await action(page, 'save').click()
  await page.reload()
  await action(page, 'editor').click()
  await expect(square).toHaveAccessibleName(/Turret/)
  await choice(page, 'side', '1').click()
  await expect(square).toHaveAccessibleName(/Empty/)
})

test('keyboard controls and shields survive the handoff to the next player', async ({ page }) => {
  await start(page, 'Local duel')
  await page.locator('#angle').press('Home')
  await expect(page.locator('#angle')).toHaveValue('5')
  await page.locator('#power').press('End')
  await expect(page.locator('#power')).toHaveValue('100')
  await action(page, 'ability').click()
  await expect(action(page, 'ability')).toBeDisabled()
  await action(page, 'fire').press('Enter')
  await expect(page.locator('#app')).toHaveAttribute('data-turn', '2')
  await page.reload()
  await action(page, 'continue').click()
  await checkHud(page)
  await expect(page.locator('#app')).toHaveAttribute('data-turn', '2')
  await expect(page.locator('#app')).toHaveAttribute('data-active', '1')
  await expect(page.locator('.hp0 svg')).toBeVisible()
  await action(page, 'pause').click()
  await action(page, 'restart').click()
  await checkHud(page)
  await expect(page.locator('#app')).toHaveAttribute('data-turn', '1')
  await expect(action(page, 'ability')).toBeEnabled()
})

test('training teaches the controls and unlocks Ranger', async ({ page }) => {
  await action(page, 'training').click()
  await checkHud(page)
  await expect(page.locator('.hint')).toBeVisible()
  await finish(page, 'Training')
  await action(page, 'home').click()
  await expect(action(page, 'rank')).toContainText('Wing Scout')
  await action(page, 'crew').click()
  await choice(page, 'unit', 'Ranger').click()
  await expect(page.locator('#panel')).toContainText('Deadeye')
})

test('motion, graphics and independent volume preferences persist', async ({ page }) => {
  const setting = (name: string) => page.locator(`[data-setting="${name}"]`)
  await action(page, 'settings').click()
  await setting('music').press('Home')
  await setting('effects').press('End')
  await setting('reduced').check()
  await choice(page, 'quality', 'Low').click()
  await page.getByRole('button', { name: 'Done' }).click()
  await page.reload()
  await action(page, 'settings').click()
  await expect(setting('music')).toHaveValue('0')
  await expect(setting('effects')).toHaveValue('100')
  await expect(setting('reduced')).toBeChecked()
  await expect(choice(page, 'quality', 'Low')).toHaveAttribute('aria-pressed', 'true')
})

test('testing a draft keeps the saved match intact and returns to the editor', async ({ page }) => {
  await start(page, 'Skirmish')
  await action(page, 'pause').click()
  await action(page, 'home').click()
  const stored = () => page.evaluate(() => localStorage.getItem('skybreach.v1.battle'))
  const before = await stored()
  expect(before).toBeTruthy()
  await action(page, 'editor').click()
  await choice(page, 'tool', 'Wood').click()
  await choice(page, 'place', '0-4').click()
  await choice(page, 'side', '1').click()
  await choice(page, 'tool', 'Turret').click()
  await choice(page, 'place', '0-4').click()
  await action(page, 'test').click()
  await checkHud(page)
  await action(page, 'zoom').click()
  await expect(action(page, 'zoom')).toHaveAccessibleName('View battlefield')
  await action(page, 'pause').click()
  await action(page, 'home').click()
  await expect(choice(page, 'place', '0-4')).toHaveAccessibleName(/Turret/)
  await choice(page, 'side', '0').click()
  await expect(choice(page, 'place', '0-4')).toHaveAccessibleName(/Wood/)
  await action(page, 'save').click()
  expect(await stored()).toEqual(before)
})

test('Tempest unlock applies strong winds, an armored boss and manual targeting', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('skybreach.v1', JSON.stringify({ stats: { xp: 220 } })))
  await page.reload()
  await action(page, 'battle').click()
  await choice(page, 'mode', 'Tempest').click()
  await action(page, 'start').click()
  await checkHud(page)
  await expect(page.locator('.hp1')).toContainText('160')
  await expect(page.locator('.hint')).toContainText('Manual aim')
  const before = await page.locator('#angle').inputValue()
  await page.locator('#world').click({ position: { x: 1050, y: 330 } })
  await expect(page.locator('#angle')).toHaveValue(before)
  await page.keyboard.press('ArrowUp')
  await expect(page.locator('#angle')).toHaveValue(String(Number(before) + 1))
})

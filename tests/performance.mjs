// Diagnostic only. Frame rate depends on the GPU and headless browser backend.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'

const browser = await chromium.launch({ channel: process.env.SKYBREACH_BROWSER || undefined })
const width = 1280,
  height = 768
const page = await browser.newPage({ viewport: { width, height } })
const cdp = await page.context().newCDPSession(page)
const press = (a, v) =>
  page
    .locator('[data-act="' + a + '"]' + (v ? '[data-value="' + v + '"]' : ''))
    .first()
    .click()
const wait = () => page.waitForSelector('main[data-phase=aim]')
const shoot = async (x, y) => {
  const scale = Math.min(width / 22, (height - 235) / 10.35)
  await page.mouse.click(width / 2 + x * scale, height / 2 + ((4 - y) * scale - 23.5) * Math.cos(0.13))
  await press('shoot')
}
const snapshot = async () => {
  await cdp.send('HeapProfiler.collectGarbage')
  const { usedSize } = await cdp.send('Runtime.getHeapUsage')
  const { nodes, jsEventListeners } = await cdp.send('Memory.getDOMCounters')
  return {
    heapMiB: +(usedSize / 2 ** 20).toFixed(2),
    nodes,
    jsEventListeners,
    resources: await page.evaluate(() => window.resources),
  }
}
const sample = () =>
  page.evaluate(
    () =>
      new Promise((resolve) => {
        const times = []
        function frame(t) {
          times.push(t)
          if (t - times[0] < 2200) return requestAnimationFrame(frame)
          const deltas = times
            .slice(1)
            .map((t, i) => t - times[i])
            .sort((a, b) => a - b)
          resolve({
            fps: +((1000 * deltas.length) / (t - times[0])).toFixed(1),
            p95ms: +deltas[Math.floor(deltas.length * 0.95)].toFixed(1),
          })
        }
        requestAnimationFrame(frame)
      }),
  )
try {
  await page.addInitScript(() => {
    window.resources = {}
    const gl = WebGL2RenderingContext.prototype
    for (const type of ['Texture', 'Buffer', 'Program', 'Framebuffer', 'VertexArray', 'Renderbuffer']) {
      window.resources[type] = 0
      for (const verb of ['create', 'delete']) {
        const original = gl[verb + type]
        gl[verb + type] = function (...args) {
          const result = original.apply(this, args)
          if (verb === 'create' && result) window.resources[type]++
          if (verb === 'delete' && args[0]) window.resources[type]--
          return result
        }
      }
    }
  })
  await page.goto(process.env.SKYBREACH_URL || 'http://127.0.0.1:4173/')
  await press('chart')
  await press('brief', '1')
  await press('sail')
  await wait()
  await shoot(1, 1.5)
  await wait()
  await shoot(6, 3.5)
  await press('brief', '2')
  await press('sail')
  await wait()
  console.log(
    'renderer',
    await page.evaluate(() => {
      const gl = document.querySelector('#world').getContext('webgl2')
      const ext = gl.getExtension('WEBGL_debug_renderer_info')
      return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)
    }),
  )
  console.log('aim', await sample())
  await shoot(0, 0.5)
  await wait()
  await shoot(6, 0.5)
  console.log('bridge collapse', await sample())
  await press('retry')
  await wait()
  const retry = async () => {
    await press('leaveFlight')
    await press('retry')
    await wait()
  }
  for (let i = 0; i < 3; i++) await retry()
  const first = await snapshot()
  console.log('warm', first)
  for (let i = 0; i < 20; i++) await retry()
  const last = await snapshot()
  console.log('after 20 more retries', last)
  assert.deepEqual(last.resources, first.resources)
  assert.ok(last.heapMiB < first.heapMiB + 5)
  assert.ok(last.nodes < first.nodes + 150)
  assert.deepEqual(await page.pageErrors(), [])
} finally {
  await browser.close()
}

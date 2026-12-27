import { levels } from './levels'
import { solutions } from './solutions'
import { replay } from './verify'
import { expect, test } from 'vitest'
test('every mission tolerates small cursor errors with basic and fully upgraded equipment', () => {
  expect(levels.length).toBeGreaterThanOrEqual(40)
  expect(new Set(levels.map((l) => l.id)).size).toBe(levels.length)
  expect(new Set(levels.map((l) => l.kind)).size).toBeGreaterThanOrEqual(8)
  expect(levels.filter((l) => l.kind === 'Boss' && l.waves.length >= 3).map((l) => l.world)).toEqual([
    0, 1, 2, 3, 4,
  ])
  for (const l of levels)
    for (const u of [{}, { Ball: 2, Bolt: 2, Bomb: 2, Frost: 2, Flare: 2, Storm: 2, crew: 2, fort: 2 }]) {
      for (const x of [0, -0.08, 0.08])
        for (const y of [0, -0.08, 0.08]) {
          const m = replay(
            l,
            solutions[l.id].map((a) => ({ ...a, x: a.x + x, y: a.y + y })),
            u,
          )
          expect(m.stars, l.name + ' ' + x + ',' + y).toBe(3)
          expect(m.wave).toBe(l.waves.length)
        }
    }
})

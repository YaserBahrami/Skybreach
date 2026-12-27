import { expect, test } from 'vitest'
import { levels } from './levels'
import { solutions } from './solutions'
import { replay } from './verify'
import { validateLevel } from './validation'
import { Mission } from './engine'
import type { Action, Level } from './types'

test.each(levels)('$id · $name can earn three stars without upgrades', (level) => {
  expect(validateLevel(level)).toBeNull()
  const m = replay(level, solutions[level.id])
  expect(m.phase).toBe('won')
  expect(m.stars).toBe(3)
})

const miss: Action = { weapon: 'Ball', x: -4, y: 0 }
test('ballistic dots agree with the eventual moving contact at several frame rates', () => {
  const inputs = solutions[5]
  for (const hz of [15, 29, 60, 144]) {
    const m = new Mission(levels[4])
    for (const action of inputs) {
      const end = m.preview(action.weapon, action, action.high).at(-1)!
      expect(m.fire(action.weapon, action, action.high)).toBe(true)
      expect(m.fire(action.weapon, action)).toBe(false)
      for (let i = 0; i < hz * 8 && ['flight', 'settling'].includes(m.phase); i++) m.step(1 / hz, true)
      const hit = m.events().find((e) => e.type === 'impact')!
      expect(hit.x).toBeCloseTo(end.x)
      expect(hit.y).toBeCloseTo(end.y)
      expect(m.shot).toBeNull()
    }
    expect(m.phase).toBe('won')
    expect(m.fire('Ball', miss)).toBe(false)
    expect(replay(m.level, m.history).stars).toBe(m.stars)
  }
})

test('hold stops the motion clock without changing the trajectory', () => {
  const m = new Mission(levels[4])
  const start = m.pieces[0].x
  m.step(2, true)
  expect(m.pieces[0].x).toBe(start)
  m.step(1.5)
  expect(m.pieces[0].x).not.toBe(start)
  m.fire('Ball', miss)
  m.step(3, true)
  expect(m.phase).toBe('aim')
  expect(m.history[0].wait).toBe(90)
  expect(replay(m.level, m.history).pieces).toEqual(m.pieces)
})

test('stars, strict deadlines and ammunition exhaustion are evaluated after damage', () => {
  for (let n = 0; n <= 2; n++) {
    const m = replay(levels[0], [...Array(n).fill(miss), ...solutions[1]])
    expect(m.stars).toBe(3 - n)
    expect(m.phase).toBe('won')
  }
  const empty = replay(levels[3], [miss])
  expect(empty.reason).toBe('Out of ammunition')
  expect(empty.stars).toBe(0)
  const timed = replay({ ...levels[0], deadline: 2 }, [miss, miss])
  expect(timed.reason).toBe('Out of turns')
  expect(timed.ammo.Ball).toBe(2)
  expect(timed.phase).toBe('lost')
})

test('a span carries load until both piers fail, then every loose piece lands', () => {
  const partial = replay(levels[1], [solutions[2][0]])
  expect(partial.pieces.filter((p) => p.target)).toHaveLength(2)
  expect(partial.pieces.some((p) => p.falling)).toBe(false)
  const cleared = replay(levels[1], solutions[2])
  expect(cleared.pieces).toHaveLength(0)
  expect(cleared.events().filter((c) => c.type === 'fall').length).toBeGreaterThan(12)
})

test('a direct hit and indirect damage both fail a rescue', () => {
  const rescue = levels[2]
  for (const action of [
    { weapon: 'Ball', x: 3, y: 1.5, high: true },
    { weapon: 'Bomb', x: 2, y: 0.5 },
  ] as Action[]) {
    const m = replay(rescue, [action])
    expect(m.phase).toBe('lost')
    expect(m.reason).toMatch(/ally/)
  }
})

test('a chain is finite and each keg contributes exactly one impulse', () => {
  const m = replay(levels[3], solutions[4])
  const kegs = levels[3].waves[0].filter((p) => p.type === 'Powder')
  expect(m.events().filter((c) => c.type === 'blast')).toHaveLength(kegs.length)
  expect(m.events()).toEqual([])
})

test('malformed editor data cannot create unbounded graphs, body counts or replays', () => {
  const level = levels[0]
  const body = level.waves[0][0]
  for (const data of [
    null,
    {},
    { ...level, ammo: {}, par: 1 },
    { ...level, kind: 'Future' },
    { ...level, name: '<input>' },
    { ...level, waves: [null] },
    { ...level, waves: [[null]] },
    { ...level, waves: [Array(65).fill(body)] },
    { ...level, waves: [[{ ...body, motion: { dx: 1, dy: 1, period: 0 } }]] },
    {
      ...level,
      waves: [
        [
          { ...body, supports: [1] },
          { ...body, x: 2, target: true, supports: [0] },
        ],
      ],
    },
    { ...level, waves: [[{ ...body, supports: [3] }]] },
    { ...level, waves: [[body, { ...body, target: true }]] },
    { ...level, kind: 'Rescue' },
    { ...level, kind: 'Chain' },
    { ...level, par: 5 },
    { ...level, deadline: 1 },
    { ...level, waves: [[{ ...body, type: 'Ally', target: true }]] },
  ])
    expect(validateLevel(data)).toBeTruthy()
  for (const action of [
    { ...miss, wait: Infinity },
    { ...miss, weapon: 'Bomb' },
    { ...miss, x: NaN },
    { ...miss, guard: 'high' },
    { ...miss, repair: true },
    { ...miss, y: 12 },
  ] as Action[])
    expect(() => replay(level, [action])).toThrow()
  expect(() => replay(level, [...solutions[1], miss])).toThrow()
})

test('challenge stars are independent from par, clear and current health', () => {
  const l: Level = { ...levels[0], challenge: 'No misses', par: 3 }
  expect(replay(l, [miss, ...solutions[1]]).stars).toBe(2)
  expect(replay({ ...l, challenge: 'No bombs' }, [miss, ...solutions[1]]).stars).toBe(3)
  const defense: Level = { ...l, kind: 'Defense', challenge: 'Unscathed' }
  const [first, last] = solutions[1]
  const healed = replay(defense, [first, { ...last, repair: true }])
  expect(healed.hp).toBe(healed.maxHp)
  expect(healed.challengeMet).toBe(false)
  expect(healed.stars).toBe(2)
  expect(replay(defense, [{ ...first, guard: 'high' }, last]).stars).toBe(3)
  expect(replay({ ...defense, challenge: 'No repairs' }, [first, { ...last, repair: true }]).stars).toBe(2)
})

test('crew, fortress and gun improvements affect distinct decisions', () => {
  const l: Level = { ...levels[0], kind: 'Defense' }
  const improved = new Mission(l, { crew: 2, fort: 1 })
  expect(improved.repairs).toBe(3)
  expect(improved.hp).toBe(new Mission(l).hp + 1)
  expect(improved.repair()).toBe(false)
  expect(improved.guard('high')).toBe(true)
  expect(improved.guard('low')).toBe(false)
  expect(improved.repairs).toBe(2)
  const plated: Level = { ...l, waves: [[{ x: 1, y: 1.5, type: 'Armor', hp: 117, target: true }]] }
  expect(replay(plated, [solutions[1][0]], { Ball: 1 }).phase).toBe('aim')
  expect(replay(plated, [solutions[1][0]], { Ball: 2 }).phase).toBe('won')
})

test('relay order, failed protection and screens have real consequences', () => {
  const ordered: Level = { ...levels[0], kind: 'Relay' }
  expect(replay(ordered, [solutions[1][1]]).reason).toContain('out of order')
  const fragile: Level = { ...ordered, kind: 'Defense', hp: 1 }
  expect(replay(fragile, [solutions[1][0]]).reason).toContain('Fortress')
  const [first, last] = solutions[1]
  expect(replay(fragile, [{ ...first, guard: 'high' }, last]).phase).toBe('won')
  expect(replay(fragile, [{ ...first, guard: 'low' }]).reason).toContain('Fortress')
})

test('a Storm can cross four links and salt water changes its damage', () => {
  const fleet = levels[8]
  const salt = replay(fleet, solutions[9])
  expect(salt.events().filter((e) => e.type === 'arc')).toHaveLength(4)
  expect(salt.phase).toBe('won')
  const dry = replay({ ...fleet, world: 0 }, solutions[9])
  expect(dry.pieces.filter((p) => p.type === 'Ship').map((p) => p.hp)).toEqual([6, 6, 6])
  expect(dry.phase).toBe('aim')
})

test('frost stops spreading fire before it reaches the powder and the ally', () => {
  const [freeze, spark] = solutions[26]
  const unprotected = replay(levels[25], [spark])
  expect(unprotected.reason).toContain('ally')
  expect(unprotected.events().some((e) => e.type === 'blast')).toBe(true)
  const protectedRun = replay(levels[25], [freeze, spark])
  expect(protectedRun.phase).toBe('won')
  expect(protectedRun.pieces.some((p) => p.type === 'Powder')).toBe(true)
  expect(protectedRun.events().some((e) => e.type === 'blast')).toBe(false)
})

test('an ice seam fractures once per piece and the three falling weights destroy the marks', () => {
  const seam = levels[17]
  const hit = replay(seam, [{ weapon: 'Ball', x: 1, y: 0.5 }])
  expect(hit.pieces.filter((p) => p.target)).toHaveLength(3)
  const events = replay(seam, solutions[18]).events()
  expect(events.filter((e) => e.type === 'break' && e.piece === 'Ice')).toHaveLength(7)
  expect(events.filter((e) => e.type === 'fall')).toHaveLength(3)
  expect(events.filter((e) => e.type === 'break' && e.piece === 'Crown')).toHaveLength(3)
})

test('a convoy can sink from return fire even with the pilot untouched', () => {
  const sunk = replay(levels[11], [miss])
  expect(sunk.phase).toBe('lost')
  expect(sunk.reason).toBe('Convoy sunk')
  expect(sunk.pieces.find((p) => p.type === 'Ally')?.hp).toBe(28)
})

test('boss volleys use heavy feet, alternating lanes, charged fists, last vent and a shield cycle', () => {
  const at = (id: number, n = 0) => replay(levels[id - 1], solutions[id].slice(0, n))
  expect(at(8).threats.map((t) => [t.lane, t.damage])).toEqual([
    ['low', 2],
    ['low', 2],
  ])
  expect(at(16).threats.every((t) => t.lane === 'low' && t.damage === 2)).toBe(true)
  expect(at(16, 1).threats.map((t) => t.lane)).toEqual(['high', 'high'])
  expect(at(24, 2).threats.map((t) => t.damage)).toEqual([3])
  expect(at(32, 3).threats.map((t) => t.damage)).toEqual([2])
  const shielded = at(40)
  expect(shielded.threats.map((t) => t.lane)).toEqual(['high', 'high'])
  const blocked = replay(levels[39], [solutions[40][2]])
  expect(blocked.events().some((e) => e.type === 'shield')).toBe(true)
  expect(blocked.pieces.filter((p) => p.target)).toHaveLength(3)
  expect(blocked.threats.map((t) => t.lane)).toEqual(['low', 'low'])
  expect(at(40, 1).threats.map((t) => t.lane)).toEqual(['low', 'high'])
  expect(at(40, 1).hp).toBe(6)
})

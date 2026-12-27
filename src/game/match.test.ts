import { afterEach, beforeAll, describe, expect, test } from 'vitest'
import { DEFAULT_AIM, Match, aimAt, defaultFort, initPhysics, layout, validateFort } from './index'
import type { Aim, Difficulty, Fort, MatchOptions, Side, Tile, Unit } from './types'
import { trace } from './trajectory'

const live = new Set<Match>()
beforeAll(initPhysics)
afterEach(() => {
  for (const game of live) game.dispose()
  live.clear()
})

function create(options: Partial<MatchOptions> = {}) {
  const game = new Match({
    seed: 778,
    units: ['Knight', 'Mage'],
    forts: [defaultFort(), defaultFort()],
    ...options,
  })
  live.add(game)
  return game
}

function core(game: Match, side: Side) {
  return game.state.blocks.find((b) => b.side === side && b.tile === 'Crown')!
}

function resolve(game: Match, rate = 60) {
  for (let i = 0; i < rate * 6; i++) {
    game.step(1 / rate)
    if (game.state.phase === 'over' || game.state.phase === 'aim') return game.events()
  }
  throw new Error('Turn did not finish after six seconds')
}

function shoot(game: Match, aim: Aim = DEFAULT_AIM) {
  expect(game.fire(aim)).toBe(true)
  return resolve(game)
}

describe('Construction', () => {
  test('presets are independent, legal, and mirrored with level gun decks', () => {
    for (let i = 0; i < 3; i++) {
      const fort = defaultFort(i)
      expect(validateFort(fort)).toBeNull()
      const blocks = layout([fort, fort])
      const left = blocks.filter((b) => !b.side)
      const right = blocks.filter((b) => b.side)
      expect(left.filter((b) => b.top === 'Roof').length).toBeGreaterThanOrEqual(2)
      left.forEach(({ x, y, tile, top }, index) => {
        expect(right[index]).toMatchObject({ x: -x, y, tile, top })
        if (x === -7) expect(top).toBeNull()
      })
      fort[0].pop()
      expect(defaultFort(i)).not.toEqual(fort)
    }
  })

  test('rejects unsafe saves, impossible columns and invalid Crown counts', () => {
    const fort = defaultFort()
    const invalid = [
      null,
      {},
      [],
      fort.slice(1),
      [null, ...fort.slice(1)],
      Array(7).fill([]),
      [['Wall', 'Crown'], ...fort.slice(1)],
      [['Mystery'], ...fort.slice(1)],
      [Array(6).fill('Wood'), ...fort.slice(1)],
      [['Crown'], ...Array(6).fill(Array(4).fill('Wall'))],
    ]
    for (const value of invalid) expect(validateFort(value)).toBeTruthy()
    expect(() => create({ forts: [[], fort] })).toThrow()
  })

  test('a builder can distribute exactly six Armor blocks', () => {
    const fort: Fort = [['Crown'], ['Armor', 'Armor'], ['Armor'], [], ['Armor'], [], ['Armor', 'Armor']]
    expect(validateFort(fort)).toBeNull()
    fort[3].push('Armor')
    expect(validateFort(fort)).toContain('6 Armor')
  })
})

describe('Ballistics and collapse', () => {
  test('wind-corrected point shots agree with their displayed impacts on both sides', () => {
    const game = create({ windScale: 2 })
    for (const side of [1, 0] as const) {
      const target = core(game, side)
      const aim = aimAt(game.state, target, 'Ball')
      const dots = game.preview(aim)
      expect(dots.length).toBeGreaterThan(20)
      const events = shoot(game, aim)
      const impact = events.find((e) => e.type === 'impact')!
      expect(impact.x).toBeCloseTo(dots.at(-1)!.x, 5)
      expect(impact.y).toBeCloseTo(dots.at(-1)!.y, 5)
      expect(game.state.players[side].hp).toBeLessThan(140)
      expect(game.state.wind).not.toBe(0)
      expect(game.state.active).toBe(side)
    }
  })

  test('each Powder charges its owner once, even when the opponent set it off', () => {
    const game = create()
    const aim = aimAt(game.state, core(game, 1), 'Ball')
    const events = shoot(game, aim)
    expect(events.filter((e) => e.type === 'powder')).toHaveLength(1)
    expect(events.filter((e) => e.type === 'break').length).toBeGreaterThan(1)
    expect(game.state.players[1].hp).toBeGreaterThan(0)
    expect(game.state.players[1].energy).toBe(3)
    expect(game.state.players[0].energy).toBe(2)
  })

  test('Bolt crosses the first obstacle while Ball stops on its surface', () => {
    const game = create()
    const ball = trace(game.state, DEFAULT_AIM)
    const piercing = { ...DEFAULT_AIM, ammo: 'Bolt' as const }
    const bolt = trace(game.state, piercing)
    expect(ball.hits.length).toBe(1)
    expect(bolt.hits.length).toBe(2)
    expect(bolt.hits[0]).toEqual(ball.hits[0])
    expect(bolt.hits[1].block).not.toBe(bolt.hits[0].block)
    const events = shoot(game, piercing)
    expect(events.filter((e) => e.type === 'impact')).toHaveLength(2)
    expect(game.state.players[0].energy).toBe(0)
  })

  test('support failure launches tumbling rigid bodies, then re-anchors a falling Crown', () => {
    const enemy: Fort = [[], [], [], ['Wood', 'Crown', 'Turret', 'Turret', 'Turret'], [], [], []]
    const game = create({ forts: [defaultFort(), enemy] })
    const aim = aimAt(game.state, { x: 10, y: 0.5 }, 'Ball')
    expect(game.fire(aim)).toBe(true)
    let spun = false,
      dropped = false
    for (let f = 0; f < 240 && game.state.phase !== 'aim'; f++) {
      game.step(1 / 60)
      spun ||= game.state.blocks.some((b) => b.falling && b.rotation !== 0 && b.z !== 0)
      dropped ||= core(game, 1).y < 1.5 && core(game, 1).falling
    }
    expect(spun && dropped).toBe(true)
    expect(core(game, 1)).toMatchObject({ y: 0.5, x: 10, falling: false })
    expect(game.state.blocks.some((b) => b.falling)).toBe(false)
    expect(game.events().filter((e) => e.type === 'fall')).toHaveLength(4)
    const restored = Match.resume(game.checkpoint())
    expect(restored?.state).toEqual(game.state)
    restored?.dispose()
  })

  test('overlapping blast chain is finite across a packed 24-tile fortress', () => {
    const enemy: Fort = [
      ['Crown'],
      ...Array.from({ length: 5 }, () => Array<Tile>(4).fill('Powder')),
      ['Powder', 'Powder', 'Powder'],
    ]
    const game = create({ sandbox: true, forts: [defaultFort(), enemy] })
    const events = shoot(game, { ...DEFAULT_AIM, ammo: 'Bomb' })
    expect(events.filter((e) => e.type === 'powder')).toHaveLength(23)
    expect(game.state.blocks.filter((b) => b.tile === 'Powder' && b.side)).toHaveLength(0)
    expect(game.state.phase).toBe('aim')
    expect(game.state.players[0].energy).toBe(5)
    expect(game.state.active).toBe(0)
    const liveGame = create({ forts: [defaultFort(), enemy], perks: ['Capacitor', 'None'] })
    shoot(liveGame, { ...DEFAULT_AIM, ammo: 'Bomb' })
    expect(liveGame.state.players[1].energy).toBe(5)
  })
})

describe('Turn commands and abilities', () => {
  test('denies invalid aim, insufficient energy, double fire, mid-turn skills and disposed commands', () => {
    const game = create()
    for (const change of [{ angle: NaN }, { angle: 90 }, { power: 101 }, { power: 0 }]) {
      const aim = { ...DEFAULT_AIM, ...change }
      expect(game.fire(aim)).toBe(false)
      expect(game.preview(aim)).toEqual([])
    }
    expect(game.fire({ ...DEFAULT_AIM, ammo: 'Bomb' })).toBe(false)
    expect(game.fire(DEFAULT_AIM)).toBe(true)
    expect(game.ability()).toBe(false)
    expect(game.fire(DEFAULT_AIM)).toBe(false)
    expect(game.checkpoint()).toBeNull()
    for (const elapsed of [NaN, Infinity, -1]) game.step(elapsed)
    expect(game.state.phase).toBe('flight')
    resolve(game)
    expect(game.state.turn).toBe(2)
    game.dispose()
    expect(game.fire(DEFAULT_AIM)).toBe(false)
    game.step(1)
  })

  test('shield lasts through the reply, then expires. Repair is capped and single-use', () => {
    const game = create({ windScale: 0 })
    const miss = { ...DEFAULT_AIM, angle: 26, power: 10 }
    expect(game.ability()).toBe(true)
    expect(game.ability()).toBe(false)
    shoot(game, miss)
    expect(game.state.players[0].shield).toBe(true)
    expect(game.ability()).toBe(false)
    const hit = aimAt(game.state, core(game, 0), 'Ball')
    shoot(game, hit)
    expect(game.state.players[0].shield).toBe(false)
    expect(game.state.players[0].hp).toBeGreaterThanOrEqual(100)
    expect(game.state.players[0].hp).toBeLessThan(140)
    expect(game.state.players[0].energy).toBe(4) // base 2, new turn, Powder
    shoot(game, hit)
    const prior = game.state.players[1].hp
    expect(game.ability()).toBe(true)
    expect(game.state.players[1].hp).toBe(Math.min(prior + 35, 140))
    expect(core(game, 1).hp).toBe(game.state.players[1].hp)
    expect(game.ability()).toBe(false)
  })

  test('perks change initial limits. Precision cancels gusts and increases damage', () => {
    const defender: Fort = [[], [], [], ['Crown'], [], [], []]
    const game = create({
      units: ['Ranger', 'Knight'],
      forts: [defaultFort(), defender],
      perks: ['Capacitor', 'Plating'],
    })
    expect(game.state.players[0].energy).toBe(3)
    expect(game.state.players[1].maxHp).toBe(160)
    const aim = aimAt(game.state, core(game, 1), 'Ball')
    const calm = game.preview(aim)
    const miss = { ...DEFAULT_AIM, power: 10 }
    shoot(game, miss)
    shoot(game, miss)
    expect(game.preview(aim)).not.toEqual(calm)
    expect(game.ability()).toBe(true)
    expect(game.preview(aim)).toEqual(calm)
    shoot(game, aim)
    expect(game.state.players[1].hp).toBe(99)
    expect(game.state.players[0].precision).toBe(false)
  })

  test('resuming reproduces motion, damage and the next gust across frame rates', () => {
    const game = create()
    game.ability()
    const save = JSON.parse(JSON.stringify(game.checkpoint()))
    const copy = Match.resume(save)!
    live.add(copy)
    save.state.blocks[0].hp = -9
    expect(Match.resume(save)).toBeNull()
    expect(Match.resume({ version: 99 })).toBeNull()
    expect(Match.resume(null)).toBeNull()
    const plan = game.plan('Hard')
    expect(copy.plan('Hard')).toEqual(plan)
    game.events()
    game.fire(plan)
    copy.fire(plan)
    expect(resolve(game, 30)).toEqual(resolve(copy, 144))
    expect(copy.checkpoint()).toEqual(game.checkpoint())
  })
})

test('seeded AI tournaments finish across arenas and crews and lock the winner', { timeout: 20_000 }, () => {
  const results = new Set<Side | null>()
  const weapons = new Set()
  const difficulties: Difficulty[] = ['Easy', 'Normal', 'Hard']
  const units: Unit[] = ['Knight', 'Ranger', 'Mage']
  for (let seed = 0; seed < 27; seed++) {
    const game = create({
      forts: [defaultFort(seed % 3), defaultFort(Math.floor(seed / 3) % 3)],
      units: [units[seed % 3], units[(2 + Math.floor(seed / 3)) % 3]],
      windScale: Math.floor(seed / 9),
      seed: 7919 * seed,
    })
    const state = game.state
    for (let i = 0; state.phase !== 'over' && i < 40; i++) {
      const ai = difficulties[(seed + state.active) % 3]
      const plan = game.plan(ai)
      weapons.add(plan.ammo)
      if (plan.ability) expect(game.ability()).toBe(true)
      const events = shoot(game, plan)
      expect(events.some((e) => e.type === 'turn' || e.type === 'win')).toBe(true)
      const win = events.find((e) => e.type === 'win')
      if (win) {
        expect(win.side).toBe(state.winner)
        expect(events).toContainEqual({
          type: 'break',
          tile: 'Crown',
          side: 1 - win.side,
          x: win.x,
          y: win.y,
        })
      }
      expect(state.blocks.some((b) => b.falling || b.hp <= 0)).toBe(false)
      expect(state.projectile).toBeNull()
      expect(state.players.every((p) => p.energy >= 0 && p.energy <= 5)).toBe(true)
    }
    expect(state.phase).toBe('over')
    expect(state.winner).not.toBeNull()
    results.add(state.winner)
    expect(state.players[state.winner!].hp).toBeGreaterThan(0)
    expect(state.players[1 - state.winner!].hp).toBe(0)
    expect(game.fire(DEFAULT_AIM)).toBe(false)
    expect(game.ability()).toBe(false)
    expect(game.checkpoint()).toBeNull()
    game.dispose()
    live.delete(game)
  }
  expect(results).toEqual(new Set([0, 1]))
  expect(weapons).toEqual(new Set(['Ball', 'Bomb', 'Bolt']))
})

test('even an Easy crew can breach a full fortress shielding a rear Crown in strong gusts', () => {
  const keep: Fort = [['Crown'], ['Armor', 'Wall', 'Wall']]
  for (let i = 0; i < 5; i++) keep.push(['Armor', 'Wall', 'Wall', 'Wall'])
  const game = create({
    forts: [keep, defaultFort()],
    units: ['Mage', 'Knight'],
    perks: ['Plating', 'None'],
    windScale: 2,
    seed: 5 * 9535181,
  })
  const state = game.state
  for (let i = 0; state.phase !== 'over' && i < 60; i++) {
    if (state.active === 0) {
      if (state.players[0].hp < 120) game.ability()
      shoot(game, { ...DEFAULT_AIM, angle: 35, power: 10 })
    } else {
      const shot = game.plan('Easy')
      if (shot.ability) game.ability()
      shoot(game, shot)
    }
  }
  expect(state.winner).toBe(1)
})

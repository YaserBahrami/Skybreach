import { afterEach, describe, expect, it, vi } from 'vitest'
import { BATTLE, SAVE } from '../profile'
import { levels } from './levels'
import { atlas, workshop } from './atlas'
import { weapons } from './types'
import {
  CAMPAIGN,
  current,
  honors,
  loadProgress,
  saveProgress,
  stars,
  trailColor,
  trails,
  unlocked,
  win,
  workshopAction,
} from './progress'

afterEach(() => vi.unstubAllGlobals())

function storage() {
  const data = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem(key: string) {
      return data.get(key) ?? null
    },
    setItem(key: string, value: string) {
      data.set(key, value)
    },
  })
  return data
}

describe('campaign saves', () => {
  it('migrates v1 victories once without replacing the original forts, choices or active match', () => {
    const data = storage()
    const old = JSON.stringify({ stats: { training: true }, teams: [{ unit: 'Ranger' }] })
    const checkpoint = JSON.stringify({ checkpoint: { version: 1 } })
    data.set(SAVE, old)
    data.set(BATTLE, checkpoint)
    const p = loadProgress()
    expect(p.ore).toBe(3)
    expect(workshopAction(p, 'forge', 'Ball')).toBe(true)
    expect(saveProgress(p)).toBe(true)
    expect(loadProgress()).toEqual(p)
    expect(p.ore).toBe(0)
    expect(data.get(SAVE)).toBe(old)
    expect(data.get(BATTLE)).toBe(checkpoint)
    expect(loadProgress(null, { stats: { wins: 2 } }).ore).toBe(3)
    expect(loadProgress(null, { stats: { wins: -1 } }).ore).toBe(0)
  })

  it('keeps good records, rejects invalid counters and preserves newer versions', () => {
    const data = storage()
    const p = loadProgress({
      version: 2,
      ore: -12,
      trail: 4,
      upgrades: { Bomb: 3, Ball: 1, crew: 1.5, fort: -1, bogus: 2 },
      records: {
        1: { stars: 2, shots: 3 },
        2: { stars: 0, shots: 1 },
        3: { stars: 4, shots: 2 },
        4: { stars: 3, shots: NaN },
        100000: { stars: 3, shots: 4 },
      },
    })
    expect(p).toEqual({
      version: 2,
      records: { 1: { stars: 2, shots: 3 } },
      ore: 0,
      upgrades: { Ball: 1 },
      trail: 0,
    })
    expect(current(p)).toBe(2)
    data.set(CAMPAIGN, '{"version":3}')
    expect(saveProgress(p)).toBe(false)
    expect(data.get(CAMPAIGN)).toBe('{"version":3}')
    data.set(CAMPAIGN, '{bad')
    expect(current(loadProgress())).toBe(1)
  })

  it('allows play and reports failed writes when storage is denied', () => {
    vi.stubGlobal('localStorage', {
      getItem() {
        throw new Error('offline')
      },
      setItem() {
        throw new Error('offline')
      },
    })
    const p = loadProgress()
    win(p, 1, 3, 2)
    expect(saveProgress(p)).toBe(false)
    expect(current(p)).toBe(2)
  })
})

describe('campaign rewards', () => {
  it('rejects locked victories and only pays new stars, retaining best shot counts on replay', () => {
    const p = loadProgress(null, null)
    for (const [id, rating, shots] of [
      [3, 3, 2],
      [1, 4, 2],
      [1, 3, 0],
    ]) {
      expect(win(p, id, rating, shots)).toEqual({ ore: 0, rewards: [] })
    }
    expect(stars(p)).toBe(0)
    expect(win(p, 1, 1, 4).ore).toBe(1)
    expect(win(p, 1, 3, 2).ore).toBe(2)
    expect(win(p, 1, 2, 3).ore).toBe(0)
    expect(p.records[1]).toEqual({ stars: 3, shots: 2 })
    expect(p.ore).toBe(3)
    expect(unlocked(p, 2)).toBe(true)
    expect(unlocked(p, 3)).toBe(false)
  })

  it('enforces item unlocks, ore costs, and the two-tier limit even outside the interface', () => {
    const p = loadProgress(null, null)
    expect(workshopAction(p, 'forge', 'Ball')).toBe(false)
    p.ore = 15
    for (const key of ['Storm', 'crew', 'ghost', 'constructor']) {
      expect(workshopAction(p, 'forge', key)).toBe(false)
    }
    expect(workshopAction(p, 'trail', '1')).toBe(false)
    expect(workshopAction(p, 'trail', '')).toBe(false)
    expect(workshopAction(p, 'forge', 'Ball')).toBe(true)
    expect(p.ore).toBe(12)
    expect(workshopAction(p, 'forge', 'Ball')).toBe(true)
    expect(workshopAction(p, 'forge', 'Ball')).toBe(false)
    expect(p.ore).toBe(6)
    expect(p.upgrades.Ball).toBe(2)
  })

  it('opens each mission, awards each boss once and restores unlocked trails', () => {
    storage()
    const p = loadProgress()
    for (const level of levels) {
      expect(current(p)).toBe(level.id)
      expect(unlocked(p, level.id)).toBe(true)
      const first = win(p, level.id, 3, level.par)
      expect(first.ore).toBe(level.kind === 'Boss' ? 7 : 3)
      expect(win(p, level.id, 3, level.par)).toEqual({ ore: 0, rewards: [] })
      if (level.kind === 'Boss') {
        const index = level.world + 1
        expect(workshopAction(p, 'trail', String(index))).toBe(true)
        expect(trailColor(p)).toBe(trails[index][1])
      }
      expect(saveProgress(p)).toBe(true)
      expect(loadProgress()).toEqual(p)
    }
    expect(current(p)).toBe(levels[levels.length - 1].id)
    expect(stars(p)).toBe(levels.length * 3)
    if (levels.length >= 40) {
      expect(honors(p).every((h) => h.count >= h.total)).toBe(true)
      for (const item of [...weapons, 'crew', 'fort']) {
        expect(workshopAction(p, 'forge', item)).toBe(true)
        expect(workshopAction(p, 'forge', item)).toBe(true)
      }
    }
  })
})

describe('campaign navigation', () => {
  it('previews locked regions and keeps the default destination on the next open mission', () => {
    const p = loadProgress(null, null)
    const next = levels.find((level) => level.world === 1)!
    expect(atlas(p, 1)).toContain('Win mission ' + (next.id - 1))
    expect(atlas(p, 1)).not.toContain('at-go gold')
    expect(workshop(p)).toContain('Unlock at mission')
    for (const level of levels.filter((level) => level.world === 0)) win(p, level.id, 3, level.par)
    expect(atlas(p)).toContain('at-go gold" data-act="brief" data-value="' + next.id + '"')
    expect(atlas(p, 0)).toContain('3/3 stars')
    expect(workshopAction(p, 'trail', '1')).toBe(true)
  })

  it('can split a longer future world into short routes and navigate to the last mission', () => {
    const p = loadProgress(null, null)
    const original = levels.slice()
    const extended = Array.from({ length: 17 }, (_, i) => ({ ...original[0], id: i + 1 }))
    try {
      levels.splice(0, levels.length, ...extended)
      for (const l of extended.slice(0, 16)) win(p, l.id, 3, l.par)
      expect(atlas(p)).toContain('Route 3 / 3')
      expect(atlas(p)).toContain('Mission 17 ·')
      expect(atlas(p, 10)).toContain('Route 2 / 3')
      expect(atlas(p, 10)).toContain('Mission 9 ·')
      expect(atlas(p, 5)).toContain('Mission 1 ·')
    } finally {
      levels.splice(0, levels.length, ...original)
    }
  })
})

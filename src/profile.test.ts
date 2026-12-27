import { describe, expect, it } from 'vitest'
import { defaults, load, rankOf, reward } from './profile'
import { Blueprint } from './editor'
import { prepare } from './session'
import { validateFort } from './game'

describe('Captain records', () => {
  it('recovers from malformed ratings, loadouts and volume data', () => {
    const p = load({
      stats: { xp: -20 },
      settings: { effects: 'loud', music: 120, quality: 'huge' },
      teams: [{ fort: [['Crown']], unit: 'Unknown', perk: 'toString', color: -2 }],
    })
    expect(p).toEqual({ ...defaults(), settings: { ...defaults().settings, music: 100 } })
  })
  it('unlocks crew, armor, challenges and colors in sequence with one-time rewards', () => {
    const p = defaults()
    const earn = () => reward(p.stats, 'Training', true, 2, 'Normal')
    expect(earn().earned).toBe(50)
    expect(earn().earned).toBe(0)
    expect(rankOf(p.stats.xp)).toBe(1)
    for (const m of ['Sandbox', 'Local duel'] as const)
      expect(reward(p.stats, m, true, 3, 'Normal').earned).toBe(0)
    expect(reward(p.stats, 'Skirmish', true, 4, 'Normal').unlock[0].name).toBe('Sentinel')
    expect(reward(p.stats, 'Skirmish', false, 6, 'Normal').earned).toBe(20)
    expect(reward(p.stats, 'Skirmish', true, 5, 'Hard').unlock[0].name).toBe('Stormcaller')
    expect(reward(p.stats, 'Tempest', true, 4, 'Hard').earned).toBe(150)
    expect(reward(p.stats, 'Tempest', true, 4, 'Hard').earned).toBe(95)
    expect(rankOf(p.stats.xp)).toBe(4)
    expect(reward(p.stats, 'Skirmish', true, 5, 'Normal').unlock[0].name).toBe('Sky Marshal')
    expect(p.stats.best).toBe(4)
  })
  it('isolates AI strategies, training defaults and local teams', () => {
    const p = defaults()
    p.teams[1].unit = 'Ranger'
    p.teams[0].perk = 'Plating'
    expect(prepare(p, 'Training').teams[0].perk).toBe('None')
    expect(prepare(p, 'Local duel').teams[1].unit).toBe('Ranger')
    const boss = prepare(p, 'Tempest')
    expect(boss.difficulty).toBe('Hard')
    expect(boss.teams[1]).toMatchObject({ unit: 'Mage', perk: 'Plating' })
    expect(p.teams[1].unit).toBe('Ranger')
  })
})

describe('Fortress drafts', () => {
  it('moves the only Crown, undoes a move in one action and compacts erased columns', () => {
    const p = defaults(),
      draft = new Blueprint(p, 0)
    draft.tile = 'Crown'
    expect(draft.place(2, 0)).toBe('')
    expect(draft.fort[2][0]).toBe('Crown')
    expect(validateFort(draft.fort)).toBeNull()
    draft.tile = 'Erase'
    expect(draft.place(2, 0)).toContain('move')
    draft.undo()
    expect(draft.fort).toEqual(p.teams[0].fort)
    draft.place(3, 0)
    expect(draft.fort[3]).toEqual(['Wall', 'Crown'])
    expect(p.teams[0].fort[3]).toHaveLength(3)
  })
})

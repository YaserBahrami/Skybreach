import { load, read, write, SAVE } from '../profile'
import { weapons, type Upgrades } from './types'
import { levels } from './levels'

export const CAMPAIGN = 'skybreach.v2.campaign'
export type Progress = {
  version: 2
  records: Record<number, { stars: number; shots: number }>
  upgrades: Upgrades
  ore: number
  trail: number
}

export const trails = [
  ['Sunlight', '#ffdb5b'],
  ['Clover', '#66ff99'],
  ['Seafoam', '#32e6ff'],
  ['Glacier', '#e7fbff'],
  ['Wildfire', '#ff6533'],
  ['Stardust', '#dc91ff'],
]
const equipment = [...weapons, 'crew', 'fort'] as const
export type Gear = keyof Upgrades

export const trailColor = (p: Progress) => trails[p.trail][1]
export const beaten = (p: Progress, world: number) =>
  levels.some((l) => l.world === world && l.kind === 'Boss' && p.records[l.id])

/** A v1 profile is still authoritative for duels. Migrate additively and leave the
 * original profile and checkpoint intact, including on storage failures. */
export function loadProgress(raw: unknown = read(CAMPAIGN), legacy: unknown = read(SAVE)): Progress {
  const p: Progress = { version: 2, records: {}, upgrades: {}, ore: 0, trail: 0 }
  if (raw == null) {
    const { stats } = load(legacy)
    if (stats.wins || stats.training) p.ore = 3
    return p
  }
  const data = raw as Partial<Progress>
  if (data.version !== 2) return p
  for (const { id } of levels) {
    const r = data.records?.[id]
    if (r && Number.isSafeInteger(r.shots) && r.shots > 0 && [1, 2, 3].includes(r.stars)) {
      p.records[id] = { stars: r.stars, shots: r.shots }
    }
  }
  for (const key of equipment) {
    const tier = data.upgrades?.[key]
    if (tier === 1 || tier === 2) p.upgrades[key] = tier
  }
  const { trail = 0, ore = 0 } = data
  if (Number.isSafeInteger(ore) && ore >= 0) p.ore = ore
  if (Number.isInteger(trail) && trails[trail] && beaten(p, trail - 1)) p.trail = trail
  return p
}

export function saveProgress(p: Progress) {
  const stored = read(CAMPAIGN)
  if (stored?.version > p.version) return false
  return write(CAMPAIGN, p)
}

export const current = (p: Progress) => (levels.find((l) => !p.records[l.id]) ?? levels[levels.length - 1]).id

export function unlocked(p: Progress, id: number) {
  return levels.some((l) => l.id === id) && id <= current(p)
}

export const stars = (p: Progress) => Object.values(p.records).reduce((sum, r) => sum + r.stars, 0)
export function honors(p: Progress) {
  const records = Object.values(p.records)
  return [
    { name: 'Deadeye', goal: 'Win in one shot', count: records.some((r) => r.shots === 1) ? 1 : 0, total: 1 },
    {
      name: 'High marks',
      goal: 'Earn three stars',
      count: records.filter((r) => r.stars === 3).length,
      total: 10,
    },
    { name: 'Star sailor', goal: 'Collect stars', count: stars(p), total: levels.length * 3 },
    {
      name: 'Skybreaker',
      goal: 'Defeat every boss',
      count: levels.filter((l) => l.kind === 'Boss' && p.records[l.id]).length,
      total: 5,
    },
  ]
}

/** Highest stars and fewest shots are separate records. A better replay only
 * awards the difference so a single level can't be farmed for endless ore. */
export function win(p: Progress, id: number, rating: number, shots: number) {
  const rewards: string[] = []
  const level = levels.find((l) => l.id === id)
  if (!level || !unlocked(p, id) || ![1, 2, 3].includes(rating) || !Number.isSafeInteger(shots) || shots < 1)
    return { ore: 0, rewards }
  const old = p.records[id]
  const before = honors(p)
  let ore = Math.max(0, rating - (old?.stars ?? 0))
  p.records[id] = { stars: Math.max(rating, old?.stars ?? 0), shots: Math.min(shots, old?.shots ?? shots) }
  if (old && shots < old.shots) rewards.push('New best shot count')
  if (!old && level.kind === 'Boss') {
    ore += 4
    rewards.push(trails[level.world + 1][0] + ' trail unlocked')
  }
  for (const medal of honors(p)) {
    if (medal.count >= medal.total && before.some((b) => b.name === medal.name && b.count < b.total))
      rewards.push(medal.name + ' medal')
  }
  p.ore += ore
  return { ore, rewards }
}

export function unlockAt(key: Gear) {
  if (key === 'crew' || key === 'fort')
    return levels.find((l) => ['Defense', 'Boss', 'Escort'].includes(l.kind))?.id
  return levels.find((l) => l.ammo[key])?.id
}

export const price = (tier: number) => [3, 6][tier]

export function workshopAction(p: Progress, action: string, value: string) {
  if (action === 'trail') {
    const index = Number(value)
    if (String(index) !== value) return false
    if (index !== 0 && (!Number.isInteger(index) || !trails[index] || !beaten(p, index - 1))) return false
    p.trail = index
    return true
  }
  if (action !== 'forge') return false
  const key = equipment.find((k) => k === value)
  if (!key || !unlocked(p, unlockAt(key) ?? -1)) return false
  const tier = p.upgrades[key] ?? 0
  if (tier >= 2 || p.ore < price(tier)) return false
  p.ore -= price(tier)
  p.upgrades[key] = tier + 1
  return true
}

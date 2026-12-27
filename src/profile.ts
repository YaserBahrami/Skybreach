import { defaultFort, validateFort } from './game/fort'
import type { Pair, Unit, Fort, Perk, Difficulty } from './game/types'

export const ranks = [
  { xp: 0, name: 'Sky Cadet', item: 'Knight · Siege bomb' },
  { xp: 50, name: 'Wing Scout', item: 'Ranger · Piercing bolt' },
  { xp: 120, name: 'Sentinel', item: 'Armor blocks · Plating' },
  { xp: 220, name: 'Stormcaller', item: 'Mage · Tempest challenge' },
  { xp: 340, name: 'Commodore', item: 'Capacitor · Jade colors' },
  { xp: 500, name: 'Sky Marshal', item: 'Amethyst colors' },
]
export const arenas = [
  { name: 'Sunspire', desc: 'Steady breeze', wind: 1, color: '#6fd6ff' },
  { name: 'Emberfall', desc: 'Calm winds', wind: 0, color: '#ff9964' },
  { name: 'Stormwatch', desc: 'Strong gusts', wind: 2, color: '#8f8ddc' },
]
export const crews = {
  Knight: { skill: 'Bulwark', info: 'Halve incoming damage for one shot.', rank: 0 },
  Ranger: { skill: 'Deadeye', info: 'Ignore wind and hit 50% harder this turn.', rank: 1 },
  Mage: { skill: 'Mend', info: 'Restore up to 35 Crown health.', rank: 3 },
}
export const dyes = [
  { name: 'Azure', color: '#206eff', rank: 0 },
  { name: 'Scarlet', color: '#ff3a2c', rank: 0 },
  { name: 'Jade', color: '#00bc90', rank: 4 },
  { name: 'Amethyst', color: '#aa50ff', rank: 5 },
]
export const perks = {
  None: { info: 'Standard issue', rank: 0 },
  Plating: { info: '+20 Crown health', rank: 2 },
  Capacitor: { info: '+1 starting energy', rank: 4 },
}
export const modes = ['Skirmish', 'Local duel', 'Sandbox', 'Training', 'Tempest'] as const
export type Mode = (typeof modes)[number]
export type Quality = 'Low' | 'High' | 'Auto'
export type Options = { music: number; effects: number; muted: boolean; reduced: boolean; quality: Quality }
export type Loadout = { fort: Fort; unit: Unit; color: number; perk: Perk }
export type RecordBook = {
  xp: number
  wins: number
  battles: number
  best: number
  training: boolean
  tempest: boolean
}
export type Profile = {
  stats: RecordBook
  teams: Pair<Loadout>
  settings: Options
  difficulty: Difficulty
  arena: number
}
export const rankOf = (xp: number) => ranks.reduce((a, b, i) => (xp >= b.xp ? i : a), 0)
export const SAVE = 'skybreach.v1'
export const BATTLE = SAVE + '.battle'
export function read(key: string) {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null')
  } catch {
    return null
  }
}
export function write(key: string, data: unknown) {
  try {
    if (data == null) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(data))
    return true
  } catch {
    return false
  }
}
export function defaults(): Profile {
  return {
    stats: { xp: 0, wins: 0, battles: 0, best: 0, training: false, tempest: false },
    teams: [0, 1].map((i) => ({
      fort: defaultFort(),
      unit: 'Knight',
      color: i,
      perk: 'None',
    })) as Pair<Loadout>,
    settings: {
      music: 38,
      effects: 70,
      muted: false,
      reduced: typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches,
      quality: 'Auto',
    },
    difficulty: 'Normal',
    arena: 0,
  }
}
export function load(raw: unknown = read(SAVE)): Profile {
  const p = defaults()
  if (!raw || typeof raw !== 'object') return p
  const r = raw as Profile
  if ([0, 1, 2].includes(r.arena)) p.arena = r.arena
  if (['Easy', 'Normal', 'Hard'].includes(r.difficulty)) p.difficulty = r.difficulty
  for (const key of ['xp', 'wins', 'battles', 'best'] as const) {
    if (Number.isSafeInteger(r.stats?.[key]) && r.stats[key] >= 0) p.stats[key] = r.stats[key]
  }
  for (const key of ['training', 'tempest'] as const) p.stats[key] = r.stats?.[key] === true
  p.teams.forEach((team, i) => {
    const t = r.teams?.[i]
    if (!t) return
    if (!validateFort(t.fort)) team.fort = t.fort
    if (typeof t.unit === 'string' && Object.hasOwn(crews, t.unit)) team.unit = t.unit
    if (typeof t.perk === 'string' && Object.hasOwn(perks, t.perk)) team.perk = t.perk
    if (Number.isInteger(t.color) && dyes[t.color]) team.color = t.color
  })
  const s = r.settings
  for (const k of ['muted', 'reduced'] as const) if (typeof s?.[k] === 'boolean') p.settings[k] = s[k]
  for (const k of ['effects', 'music'] as const)
    if (Number.isFinite(s?.[k])) p.settings[k] = Math.min(100, Math.max(0, s[k]))
  if (['Low', 'High', 'Auto'].includes(s?.quality)) p.settings.quality = s.quality
  return p
}
export function reward(stats: RecordBook, mode: Mode, won: boolean, shots: number, difficulty: Difficulty) {
  const old = rankOf(stats.xp)
  let earned = 0
  if (mode === 'Training' && won && !stats.training) {
    earned = 50
    stats.training = true
  }
  if (mode === 'Skirmish' || mode === 'Tempest') {
    stats.battles++
    if (won) {
      stats.wins++
      if (!stats.best || shots < stats.best) stats.best = shots
      earned = { Easy: 45, Normal: 60, Hard: 85 }[difficulty] + (shots <= 4 ? 10 : 0)
      if (mode === 'Tempest' && !stats.tempest) {
        earned += 55
        stats.tempest = true
      }
    } else earned = 20
  }
  stats.xp += earned
  return { earned, unlock: ranks.slice(old + 1, rankOf(stats.xp) + 1) }
}

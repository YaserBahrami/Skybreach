import { damage, dropDamage } from './combat'
import { AMMO, candidates, COST, DEFAULT_AIM, obstacles, trace } from './trajectory'
import type { Aim, Block, Difficulty, Plan, State } from './types'

/** Score actual contacts and potential column failures. No CPU-only aim or damage rules. */
function value(state: State, wounds: ReturnType<typeof damage>, enemy: Block[], crown: Block) {
  const player = state.players[state.active]
  let score = 0
  const bottom = new Map<number, number>()
  for (const { block, amount } of wounds) {
    if (block.side === state.active) return -1000
    if (block === crown) {
      score += amount >= block.hp ? 500 : amount
    } else {
      score += Math.min(amount, block.hp) * 0.055
      if (amount >= block.hp) {
        bottom.set(block.x, Math.min(block.y, bottom.get(block.x) ?? Infinity))
      }
    }
  }
  for (const block of enemy) {
    const y = bottom.get(block.x)
    if (y === undefined || y > block.y) continue
    if (block === crown) {
      score += dropDamage(state, block, block.y - y)
    } else {
      score += (player.unit === 'Knight' ? 13 : 8) / (1 + 0.18 * Math.abs(crown.x - block.x))
    }
  }
  return score
}

export function decide(state: State, difficulty: Difficulty, random: () => number): Plan {
  const enemy = state.blocks.filter((b) => b.side !== state.active)
  const crown = enemy.find((b) => b.tile === 'Crown')
  if (!crown || state.phase !== 'aim') return { ...DEFAULT_AIM, ability: false }
  const player = state.players[state.active]
  const easy = difficulty === 'Easy'
  const hard = difficulty === 'Hard'
  const ability =
    player.abilityReady &&
    (player.unit === 'Mage'
      ? player.hp <= player.maxHp - 35
      : player.unit === 'Knight'
        ? state.players[crown.side].energy >= 2 || player.hp <= 100
        : hard || state.turn > 2)
  const precision = player.precision || (player.unit === 'Ranger' && ability)
  const solids = obstacles(state)
  // Sample both shallow shots and plunging arcs, prioritizing keystones and volatile stacks.
  const targets = enemy.filter((b) => b === crown || b.tile === 'Powder' || b.y === 0.5)
  const options: { aim: Aim; score: number }[] = []
  let best = -Infinity
  for (const target of targets) {
    for (const shot of candidates(state, target, hard ? 4 : easy ? 11 : 7, precision)) {
      for (const ammo of AMMO) {
        if (COST[ammo] > player.energy) continue
        if (ammo === 'Bolt' && easy) continue
        const aim = { ...shot, ammo }
        const path = trace(state, aim, solids, precision)
        const wounds = damage(state, path.hits, ammo, precision)
        if (!wounds.length) continue
        const reserve = player.unit === 'Mage' && ammo === 'Bolt' ? 10 : 4
        const score =
          value(state, wounds, enemy, crown) -
          COST[ammo] * reserve -
          path.duration * 2 +
          random() * (hard ? 2 : 7)
        options.push({ aim, score })
        best = Math.max(score, best)
      }
    }
  }
  const shortlist = options.filter((option) => option.score >= best - (hard ? 0 : easy ? 32 : 15))
  const plan = shortlist[Math.floor(random() * shortlist.length)]?.aim ?? { ...DEFAULT_AIM }
  // A novice is less precise. Tighten the spread late in a match to prevent stalemates.
  const error = (hard ? 0 : easy ? 5 : 1.75) * Math.max(0.4, 1 - state.turn / 55)
  const angle = Math.min(80, Math.max(5, plan.angle + error * (random() - 0.5)))
  const power = Math.min(100, Math.max(10, plan.power + error * (2 * random() - 1)))
  return { ...plan, angle, power, ability }
}

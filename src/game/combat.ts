import type { Ammo, Block, Point, State } from './types'

export type Source = Ammo | 'Powder' | 'Rubble'
interface Blast extends Point {
  block: Block | null
}
interface Wound {
  block: Block
  amount: number
}
const profiles = {
  Ball: { point: 102, splash: 77, radius: 1.95 },
  Bomb: { point: 126, splash: 145, radius: 3.4 },
  Bolt: { point: 112, splash: 0, radius: 0 },
  Powder: { point: 0, splash: 143, radius: 2.8 },
  Rubble: { point: 35, splash: 22, radius: 1.55 },
}

/** Predict one or more consecutive hits, including secondary explosions, without mutating the scene. */
export function damage(state: State, hits: Blast[], source: Source, precision: boolean): Wound[] {
  const wounded = new Map<Block, number>()
  const chain = hits.map((hit) => ({ hit, source }))
  for (const blast of chain) {
    const { hit, source } = blast
    const profile = profiles[source]
    for (const block of state.blocks) {
      const prior = wounded.get(block) ?? 0
      if (prior >= block.hp) continue // each Powder tile can ignite at most once
      let strength = 0
      if (hit.block === block) {
        strength = profile.point
      } else {
        if (!profile.radius) continue
        const distance = Math.hypot(block.x - hit.x, block.y - hit.y)
        if (distance >= profile.radius) continue
        strength = profile.splash * (1 - distance / profile.radius)
      }
      if (block.tile === 'Crown') strength *= 0.4
      if (state.players[block.side].shield) strength *= 0.5
      if (precision && source !== 'Powder' && source !== 'Rubble') strength *= 1.5
      const total = Math.min(block.hp, prior + Math.round(strength))
      if (total > prior) wounded.set(block, total)
      if (total === block.hp && block.tile === 'Powder') {
        chain.push({ hit: { x: block.x, y: block.y, block: null }, source: 'Powder' })
      }
    }
  }
  return Array.from(wounded, ([block, amount]) => ({ block, amount }))
}

export function dropDamage(state: State, block: Block, distance: number): number {
  return Math.round(distance * (state.players[block.side].shield ? 6 : 12))
}

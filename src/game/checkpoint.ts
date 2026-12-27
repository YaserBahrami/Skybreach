import { layout, SIDES, station, validateFort } from './fort'
import type { Checkpoint, MatchOptions, Player, Side, State } from './types'

function pair(value: unknown): value is [unknown, unknown] {
  return Array.isArray(value) && value.length === 2
}

export function validOptions(options: MatchOptions) {
  return (
    !!options &&
    pair(options.forts) &&
    pair(options.units) &&
    (options.perks === undefined || pair(options.perks)) &&
    (options.seed === undefined || Number.isFinite(options.seed)) &&
    (options.sandbox === undefined || typeof options.sandbox === 'boolean') &&
    (options.windScale === undefined ||
      (Number.isFinite(options.windScale) && options.windScale >= 0 && options.windScale <= 2)) &&
    SIDES.every(
      (side) =>
        !validateFort(options.forts[side]) &&
        ['Knight', 'Mage', 'Ranger'].includes(options.units[side]) &&
        (!options.perks || ['None', 'Plating', 'Capacitor'].includes(options.perks[side])),
    )
  )
}

export function initialState(options: MatchOptions): State {
  const blocks = layout(options.forts)
  function player(side: Side): Player {
    const crown = blocks.find((b) => b.side === side && b.tile === 'Crown')!
    const perk = options.perks?.[side]
    if (perk === 'Plating') {
      crown.maxHp += 20
      crown.hp = crown.maxHp
    }
    return {
      unit: options.units[side],
      hp: crown.hp,
      maxHp: crown.maxHp,
      energy: options.sandbox ? 5 : perk === 'Capacitor' ? 3 : 2,
      shield: false,
      precision: false,
      abilityReady: true,
      cannon: station(blocks, side),
    }
  }
  return {
    turn: 1,
    wind: 0,
    blocks,
    active: 0,
    phase: 'aim',
    winner: null,
    players: [player(0), player(1)],
    projectile: null,
  }
}

// Storage can be stale or user-edited. Re-derive topology and limits before constructing WASM bodies.
export function validCheckpoint(data: unknown): data is Checkpoint {
  const saved = data as Checkpoint
  if (
    !saved ||
    saved.version !== 1 ||
    !validOptions(saved.options) ||
    !Number.isInteger(saved.rng) ||
    saved.rng < 0 ||
    saved.rng > 0xffffffff
  )
    return false
  const { state, options } = saved
  if (
    !state ||
    state.phase !== 'aim' ||
    state.winner !== null ||
    state.projectile !== null ||
    !Number.isSafeInteger(state.turn) ||
    state.turn < 1 ||
    state.active !== (options.sandbox ? 0 : (state.turn - 1) % 2) ||
    !Number.isFinite(state.wind) ||
    Math.abs(state.wind) > 4.6 ||
    !pair(state.players) ||
    !Array.isArray(state.blocks)
  )
    return false
  const original = initialState(options)
  const floors = new Map<number, number>()
  let last = -1
  for (const block of state.blocks) {
    if (!block || !Number.isInteger(block.id) || block.id <= last) return false
    const base = original.blocks[block.id]
    if (
      !base ||
      base.tile !== block.tile ||
      base.x !== block.x ||
      base.side !== block.side ||
      (base.tile !== 'Crown' && base.y !== block.y) ||
      block.y > base.y ||
      block.y !== (floors.get(block.x) ?? 0.5) ||
      block.z !== 0 ||
      block.rotation !== 0 ||
      block.falling !== false ||
      !Number.isInteger(block.hp) ||
      block.hp <= 0 ||
      block.hp > base.maxHp ||
      block.maxHp !== base.maxHp
    )
      return false
    last = block.id
    floors.set(block.x, block.y + 1)
  }
  for (const side of SIDES) {
    const crown = state.blocks.find((b) => b.side === side && b.tile === 'Crown')
    const player = state.players[side]
    if (
      !crown ||
      !player ||
      player.unit !== options.units[side] ||
      crown.hp !== player.hp ||
      crown.maxHp !== player.maxHp ||
      !Number.isInteger(player.energy) ||
      player.energy < 0 ||
      player.energy > 5 ||
      typeof player.shield !== 'boolean' ||
      typeof player.precision !== 'boolean' ||
      typeof player.abilityReady !== 'boolean'
    )
      return false
  }
  return true
}

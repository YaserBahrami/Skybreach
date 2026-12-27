import { decide } from './ai'
import { initialState, validCheckpoint, validOptions } from './checkpoint'
import { damage, dropDamage } from './combat'
import { SIDES, station } from './fort'
import { STEP, Structure } from './physics'
import { COST, dots, trace, validAim } from './trajectory'
import type { Trajectory } from './trajectory'
import type {
  Aim,
  Battle,
  BattleEvent,
  Block,
  Checkpoint,
  Difficulty,
  MatchOptions,
  Point,
  Side,
  State,
} from './types'

export class Match implements Battle {
  readonly state: State
  private options: MatchOptions
  private structure: Structure
  private rng: number
  private pending: BattleEvent[] = []
  private path: Trajectory | null = null
  private hitIndex = 0
  private shieldFlash = new Set<Side>()
  private shattered: (Point & { side: Side }) | null = null
  private elapsed = 0
  private accumulator = 0
  private disposed = false

  constructor(options: MatchOptions, save?: Checkpoint) {
    if (!validOptions(options)) throw new Error('Invalid battle setup')
    this.options = structuredClone(options)
    this.state = save?.state ?? initialState(options)
    this.rng = save?.rng ?? (options.seed ?? Math.random() * 0x100000000) >>> 0
    this.structure = new Structure(this.state.blocks)
    this.refresh()
  }

  static resume(data: unknown): Match | null {
    if (!validCheckpoint(data)) return null
    return new Match(data.options, structuredClone(data))
  }

  checkpoint(): Checkpoint | null {
    if (this.disposed || this.state.phase !== 'aim') return null
    return structuredClone({ version: 1, state: this.state, rng: this.rng, options: this.options })
  }

  private random() {
    this.rng = (Math.imul(this.rng, 1664525) + 1013904223) >>> 0
    return this.rng / 0x100000000
  }

  private refresh() {
    for (const side of SIDES) this.state.players[side].cannon = station(this.state.blocks, side)
  }

  plan(difficulty: Difficulty) {
    return decide(this.state, difficulty, () => this.random())
  }

  events() {
    const events = this.pending
    this.pending = []
    return events
  }

  preview(aim: Aim) {
    return !this.disposed && this.state.phase === 'aim' && validAim(aim) ? dots(trace(this.state, aim)) : []
  }

  ability() {
    const { active, players, phase, blocks } = this.state
    const player = players[active]
    if (this.disposed || phase !== 'aim' || !player.abilityReady) return false
    const { unit } = player
    const core = blocks.find((b) => b.side === active && b.tile === 'Crown')!
    if (unit === 'Knight') player.shield = true
    if (unit === 'Ranger') player.precision = true
    if (unit === 'Mage') {
      if (player.hp >= player.maxHp) return false
      core.hp = player.hp = Math.min(player.maxHp, player.hp + 35)
    }
    player.abilityReady = false
    this.pending.push({ type: 'ability', unit, side: active, x: core.x, y: core.y })
    return true
  }

  fire(aim: Aim) {
    const state = this.state
    const player = state.players[state.active]
    if (this.disposed || state.phase !== 'aim' || !validAim(aim) || COST[aim.ammo] > player.energy)
      return false
    if (!this.options.sandbox) player.energy -= COST[aim.ammo]
    this.elapsed = this.accumulator = 0
    this.hitIndex = 0
    this.shieldFlash.clear()
    this.path = trace(state, { ...aim })
    state.phase = 'flight'
    state.projectile = this.path.at(0)
    const { x, y } = state.projectile
    this.pending.push({ type: 'launch', ammo: aim.ammo, side: state.active, x, y })
    return true
  }

  step(seconds: number) {
    if (this.disposed || !Number.isFinite(seconds) || seconds <= 0) return
    // Clamp catch-up when a browser tab resumes, and never advance an idle world.
    this.accumulator += Math.min(0.25, seconds)
    while (this.accumulator + 1e-10 >= STEP) {
      this.accumulator -= STEP
      if (this.state.phase === 'flight') this.flight()
      else if (this.state.phase === 'settling') this.settle()
      else {
        this.accumulator = 0
        break
      }
    }
  }

  private flight() {
    const state = this.state
    const path = this.path!
    this.elapsed += STEP
    const shot = (state.projectile = path.at(Math.min(this.elapsed, path.duration)))
    const { x, y, ammo } = shot
    const side = state.active
    while (this.hitIndex < path.hits.length && path.hits[this.hitIndex].time <= this.elapsed) {
      const hit = path.hits[this.hitIndex++]
      if (hit.block && hit.block.hp <= 0) continue
      this.pending.push({ type: 'impact', side, ammo, x: hit.x, y: hit.y })
      this.apply(damage(state, [hit], ammo, state.players[side].precision))
    }
    if (this.elapsed < path.duration) return
    if (!path.hits.length) this.pending.push({ type: 'miss', side, ammo, x, y })
    state.projectile = null
    state.phase = 'settling'
    this.elapsed = 0
    this.path = null
    this.collapse(shot)
  }

  private apply(wounds: ReturnType<typeof damage>) {
    for (const { block, amount } of wounds) {
      const { tile, side, x, y } = block
      if (block.hp <= 0) continue
      if (this.state.players[side].shield && !this.shieldFlash.has(side)) {
        this.shieldFlash.add(side)
        this.pending.push({ type: 'shield', side, x, y })
      }
      block.hp = Math.max(0, block.hp - amount)
      if (tile === 'Crown') {
        this.state.players[side].hp = block.hp
        this.pending.push({ type: 'damage', side, x, y, amount })
      }
      if (block.hp === 0) this.break(block)
    }
  }

  private break(block: Block) {
    const { tile, side, x, y } = block
    if (tile === 'Crown') this.shattered = { x, y, side }
    this.pending.push({ type: 'break', side, tile, x, y })
    if (tile === 'Powder') {
      const owner = this.state.players[side]
      owner.energy = Math.min(5, owner.energy + 1)
      this.pending.push({ type: 'powder', side, x, y })
    }
    block.hp = 0
    this.structure.remove(block)
    this.state.blocks.splice(this.state.blocks.indexOf(block), 1)
  }

  private collapse(point: Point) {
    for (const { x, y, side, tile } of this.structure.detach(point)) {
      this.pending.push({ type: 'fall', x, y, side, tile })
    }
    this.refresh()
  }

  private settle() {
    this.elapsed += STEP
    const landed = this.structure.step(this.elapsed > 1.8)
    for (const { block, struck, distance } of landed) {
      if (block.hp <= 0) continue
      if (block.tile === 'Crown') {
        const amount = Math.min(block.hp, dropDamage(this.state, block, distance))
        if (amount > 0) this.apply([{ block, amount }])
      } else {
        this.break(block)
        if (block.tile === 'Powder' || distance > 0.5) {
          const source = block.tile === 'Powder' ? 'Powder' : 'Rubble'
          const hit = { x: block.x, y: block.y, block: source === 'Powder' ? null : struck }
          this.apply(damage(this.state, [hit], source, false))
        }
      }
    }
    if (landed.length) this.collapse(landed[0].block)
    if (!this.structure.moving && this.elapsed >= 0.45) this.endTurn()
  }

  private endTurn() {
    const state = this.state
    const { players, active } = state
    const enemy: Side = active === 0 ? 1 : 0
    if (this.shattered) {
      const { x, y } = this.shattered
      const side = (state.winner = this.shattered.side === active ? enemy : active)
      state.phase = 'over'
      this.pending.push({ type: 'win', side, x, y })
      return
    }
    players[active].precision = false
    players[enemy].shield = false
    if (this.options.sandbox) {
      players[active].shield = false
      players[active].abilityReady = true
    } else {
      state.active = enemy
      players[enemy].energy = Math.min(5, players[enemy].energy + (state.turn === 1 ? 0 : 1))
    }
    state.wind = Math.round((this.random() * 4.6 - 2.3) * (this.options.windScale ?? 1) * 10) / 10
    state.phase = 'aim'
    state.turn++
    this.pending.push({ type: 'turn', side: state.active, ...players[state.active].cannon })
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    this.structure.dispose()
    this.pending = []
    this.path = null
  }
}

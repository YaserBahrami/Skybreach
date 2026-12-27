import {
  cannon,
  type Action,
  type Cue,
  type Lane,
  type Level,
  type Phase,
  type Piece,
  type Placement,
  type Point,
  type Shot,
  type Threat,
  type Upgrades,
  type Weapon,
} from './types'

const hp = {
  Wood: 45,
  Wall: 95,
  Armor: 174,
  Powder: 20,
  Crown: 90,
  Turret: 85,
  Ice: 60,
  Ally: 28,
  Ship: 90,
  Drone: 50,
  Shield: 80,
  Rope: 25,
}
const power = { Ball: 102, Bomb: 105, Bolt: 94, Frost: 28, Flare: 56, Storm: 84 }
const speed = { Ball: 18, Bomb: 15, Bolt: 24, Frost: 16, Flare: 17, Storm: 21 }
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const limit = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))
const position = ({ x, y }: Point) => ({ x, y })
const STEP = 1 / 60

export function move(p: Piece, t: number): Point {
  if (!p.motion || p.frozen || p.falling) return p
  const { dx, dy, period, phase = 0 } = p.motion
  const theta = (t * Math.PI * 2) / period + phase
  return { x: p.origin.x + dx * Math.sin(theta), y: p.origin.y + dy * Math.cos(theta) }
}

/** Both trajectories pass through the aiming cursor. The lofted shot trades travel time
 * for clearance; its apex stays within a predictable camera range. */
function trajectory(weapon: Weapon, target: Point, high: boolean) {
  const dx = target.x - cannon.x,
    dy = target.y - cannon.y
  const g = 18
  const time = high
    ? (Math.sqrt(2 * g * (Math.max(dy, 0) + 2.8)) + Math.sqrt(2 * g * (Math.max(-dy, 0) + 2.8))) / g
    : Math.max(0.35, dx / speed[weapon])
  const vx = dx / time,
    vy = dy / time + 0.5 * g * time
  return (t: number): Shot => ({
    weapon,
    x: cannon.x + vx * t,
    y: cannon.y + vy * t - 0.5 * g * t * t,
    rotation: Math.atan2(vy - g * t, vx),
  })
}

function contact(a: Shot, b: Point) {
  return Math.abs(a.x - b.x) <= 0.56 && Math.abs(a.y - b.y) <= 0.56
}
const outside = (p: Point) => p.x > 10.25 || p.y < 0
type Source = Weapon | 'Debris' | 'Blast' | 'Burn' | 'Fracture'
interface Falling {
  piece: Piece
  vx: number
  vy: number
  age: number
}
interface Pulse {
  at: number
  from: Point
  kind: 'Blast' | 'Burn' | 'Fracture'
}

/** A firing cycle comprises flight, secondary impulses and gravity, then return fire.
 * Game logic is independent of wall clock, rendering and browser storage. */
export class Mission {
  readonly ammo
  readonly maxHp: number
  readonly history: Action[] = []
  hp: number
  wave = 1
  shots = 0
  stars = 0
  repairs = 0
  reason = ''
  phase: Phase = 'aim'
  pieces: Piece[] = []
  shot: Shot | null = null
  screen: Lane | null = null
  threats: Threat[] = []
  private queue: Cue[] = []
  private pulses: Pulse[] = []
  private falling: Falling[] = []
  private path?: ReturnType<typeof trajectory>
  private contacts = new Set<number>()
  private ticks = 0
  private rest = 0
  private waits = 0
  private flight = 0
  private quiet = 0
  private replied = false
  private repaired = false
  private hitTaken = false
  private missed = false

  readonly level: Level
  readonly upgrades: Upgrades

  constructor(level: Level, upgrades: Upgrades = {}) {
    this.level = level
    this.upgrades = upgrades
    this.ammo = { ...level.ammo }
    this.maxHp = this.hp = (level.hp ?? 4) + (upgrades.fort ?? 0)
    this.repairs = this.defending ? 1 + (upgrades.crew ?? 0) : 0
    this.spawn(level.waves[0])
  }
  get time() {
    return this.ticks * STEP
  }
  get defending() {
    return ['Defense', 'Escort', 'Boss'].includes(this.level.kind)
  }
  get bonus() {
    const { par, challenge } = this.level
    return 'Win in ' + par + (par === 1 ? ' shot' : ' shots') + (challenge ? ' · ' + challenge : '')
  }
  get challengeMet() {
    switch (this.level.challenge) {
      case 'Unscathed':
        return !this.hitTaken
      case 'No repairs':
        return !this.history.some((a) => a.repair)
      case 'No bombs':
        return !this.history.some((a) => a.weapon === 'Bomb')
      case 'No misses':
        return !this.missed
      default:
        return this.shots <= this.level.par + 1
    }
  }
  get objective() {
    const n = this.pieces.filter((p) => p.target).length
    const { kind, waves } = this.level
    const labels = {
      Precision: 'Break the marks',
      Collapse: 'Drop the marks',
      Rescue: 'Save the ally',
      Hunt: 'Intercept',
      Defense: 'Hold the fort',
      Chain: 'Blast the marks',
      Escort: 'Guard the convoy',
      Relay: 'Break in order',
      Boss: 'Strike weak points',
      Demolition: 'Clear the site',
      Avalanche: 'Crush with debris',
      Kindle: 'Spread the fire',
    }
    const group =
      waves.length > 1 ? (kind === 'Boss' ? 'Phase ' : 'Wave ') + this.wave + '/' + waves.length + ' · ' : ''
    return group + labels[kind] + ' · ' + n + ' left'
  }
  get canRepair() {
    return this.canGuard && this.hp < this.maxHp
  }
  get canGuard() {
    return this.phase === 'aim' && this.repairs > 0 && !this.screen && !this.repaired
  }
  events() {
    return this.queue.splice(0)
  }
  private emit(type: Cue['type'], at: Point, extra: Partial<Cue> = {}) {
    this.queue.push({ type, ...position(at), ...extra })
  }
  private spawn(wave: Placement[]) {
    this.pieces = wave.map((item, id): Piece => {
      const maxHp = item.hp ?? hp[item.type]
      const p = {
        ...position(item),
        id,
        type: item.type,
        origin: position(item),
        motion: item.motion,
        target: !!item.target || this.level.kind === 'Demolition',
        active: false,
        supports: item.supports ?? [],
        hp: maxHp,
        maxHp,
        rotation: 0,
        frozen: false,
        falling: false,
        burning: false,
      }
      Object.assign(p, move(p, this.time))
      return p
    })
    this.mark()
    this.warn()
  }
  private mark() {
    const shield = this.pieces.some((p) => p.type === 'Shield')
    const next = this.pieces.find((p) => p.target)
    for (const p of this.pieces) {
      p.active = p.target && (p.type === 'Shield' || !shield) && (this.level.kind !== 'Relay' || p === next)
    }
  }
  private warn() {
    this.threats = []
    if (!this.defending) return
    for (const p of this.pieces) {
      if (!p.frozen && p.target && ['Turret', 'Ship', 'Drone', 'Crown'].includes(p.type)) {
        // Lock the lane and telegraph it before the shot, even for moving weapons.
        let lane: Lane = p.y >= 3 ? 'high' : 'low'
        let damage = 1
        if (this.level.kind === 'Boss') {
          switch (this.level.world) {
            case 0: // Walking keep. Heavy stomps from the feet.
              if (lane === 'low') damage = 2
              break
            case 1: // Warship. Alternating high and low broadside.
              lane = this.shots % 2 ? 'high' : 'low'
              if (p.type === 'Ship') damage = 2
              break
            case 2: // Golem. Charged third swing.
              if (this.shots % 3 === 2) damage = 3
              break
            case 3: // Furnace. The last surviving gun vents twice.
              if (this.pieces.filter((q) => q.target).length === 1) damage = 2
              break
            case 4: // Orrery. Shielded batteries fire together along one rotating lane.
              if (!p.active) lane = this.shots % 2 ? 'low' : 'high'
              else if (p.type === 'Crown') damage = 2
              break
          }
        }
        this.threats.push({ id: p.id, lane, damage })
      }
    }
  }
  guard(lane: Lane) {
    if (!this.canGuard || !['high', 'low'].includes(lane)) return false
    this.screen = lane
    this.repairs--
    this.emit('shield', cannon)
    return true
  }
  repair() {
    if (!this.canRepair) return false
    this.hp = Math.min(this.hp + 2, this.maxHp)
    this.repairs--
    this.repaired = true
    this.emit('repair', cannon)
    return true
  }
  preview(weapon: Weapon, point: Point, high = false): Point[] {
    const path = trajectory(weapon, this.aim(point), high),
      points: Point[] = []
    for (let i = 0; i <= 180; i++) {
      const p = path(i * STEP)
      const hit = outside(p) || this.pieces.some((b) => contact(p, move(b, this.time + i * STEP)))
      if (i % 2 === 0 || hit) points.push(position(p))
      if (hit) break
    }
    return points
  }
  private aim({ x, y }: Point) {
    return { x: limit(x, -5, 10), y: limit(y, 0, 8) }
  }
  fire(weapon: Weapon, point: Point, high = false) {
    if (
      this.phase !== 'aim' ||
      !(Number(this.ammo[weapon]) > 0) ||
      !Number.isFinite(point.x) ||
      !Number.isFinite(point.y)
    )
      return false
    const target = this.aim(point)
    this.history.push({
      ...target,
      weapon,
      high,
      wait: this.waits,
      guard: this.screen ?? undefined,
      repair: this.repaired,
    })
    this.shots++
    this.ammo[weapon]!--
    this.path = trajectory(weapon, target, high)
    this.shot = this.path(0)
    this.emit('launch', cannon, { weapon })
    this.phase = 'flight'
    this.flight = this.quiet = this.waits = 0
    this.replied = false
    this.contacts.clear()
    return true
  }
  step(seconds: number, hold = false) {
    if (!Number.isFinite(seconds) || seconds <= 0) return
    this.rest += Math.min(seconds, 600)
    // Movement during aim is analytic, with no impacts or damage until launch.
    // Skip straight to the final pose, including for imported editor recordings.
    if (this.phase === 'aim' && !hold) {
      const ticks = Math.floor((this.rest + 1e-10) / STEP)
      this.ticks += ticks
      this.waits += ticks
      this.rest -= ticks * STEP
      for (const p of this.pieces) if (p.motion) Object.assign(p, move(p, this.time))
      return
    }
    while (this.rest + 1e-10 >= STEP) {
      this.rest -= STEP
      if (this.phase === 'lost' || this.phase === 'won' || (hold && this.phase === 'aim')) {
        this.rest = 0
        break
      }
      this.tick()
    }
  }
  private tick() {
    this.ticks++
    for (const p of this.pieces) if (p.motion) Object.assign(p, move(p, this.time))
    if (this.phase === 'aim') {
      this.waits++
      return
    }
    if (this.phase === 'flight') this.fly()
    const due = this.pulses.filter((p) => p.at <= this.ticks)
    if (due.length) {
      this.pulses = this.pulses.filter((p) => p.at > this.ticks)
      for (const pulse of due) this.spread(pulse)
    }
    if (this.falling.length) this.gravity()
    if (this.phase !== 'settling' || this.falling.length || this.pulses.length) return
    this.quiet++
    if (this.quiet === 13) this.reply()
    if (this.quiet >= (this.replied ? 44 : 24)) this.advance()
  }
  private fly() {
    const shot = (this.shot = this.path!(++this.flight * STEP))
    const weapon = shot.weapon
    const hit = this.pieces.find((p) => !this.contacts.has(p.id) && !p.falling && contact(shot, p))
    if (hit) {
      this.contacts.add(hit.id)
      this.emit('impact', shot, { piece: hit.type, weapon })
      this.strike(hit, weapon)
      if (weapon === 'Bolt' && this.contacts.size < 3 && hit.type !== 'Shield') return
    } else {
      if (!outside(shot) && this.flight < 180) return
      if (!this.contacts.size) {
        this.missed = true
        this.emit('miss', shot, { weapon })
      }
    }
    this.shot = null
    this.phase = 'settling'
  }
  private strike(hit: Piece, weapon: Weapon) {
    const strength = power[weapon] * (1 + 0.1 * (this.upgrades[weapon] ?? 0))
    if (weapon === 'Frost') {
      for (const p of this.pieces)
        if (distance(p, hit) <= 1.65) {
          p.frozen = true
          this.emit('freeze', p)
        }
    }
    this.damage(hit, strength, weapon)
    if (weapon === 'Bomb') {
      this.emit('blast', hit, { weapon })
      for (const p of [...this.pieces]) {
        if (p !== hit) this.damage(p, 135 * (1 - distance(hit, p) / 3.6), weapon)
      }
    }
    if (weapon === 'Storm') {
      const struck = new Set([hit])
      let source = hit
      for (let i = 0; i < 4; i++) {
        const next = this.pieces
          .filter((p) => !struck.has(p) && !p.falling && !['Wall', 'Wood', 'Rope', 'Ice'].includes(p.type))
          .sort((a, b) => distance(a, source) - distance(b, source))[0]
        if (!next || distance(source, next) > 2.7) break
        struck.add(next)
        this.emit('arc', source, { to: position(next), weapon })
        this.damage(next, strength, weapon)
        source = next
      }
    }
  }
  private damage(p: Piece, amount: number, source: Source) {
    if (amount <= 0 || p.hp <= 0 || p.falling) return
    if (p.target && !p.active) {
      if (this.level.kind === 'Relay') this.reason = 'Relay broken out of order'
      this.emit('shield', p)
      return
    }
    if (
      p.target &&
      ((['Collapse', 'Avalanche'].includes(this.level.kind) && source !== 'Debris') ||
        (this.level.kind === 'Chain' && source !== 'Blast') ||
        (this.level.kind === 'Kindle' && source !== 'Burn'))
    ) {
      this.emit('shield', p)
      return
    }
    if ((source === 'Flare' || source === 'Burn') && !p.frozen) {
      if (['Wood', 'Rope', 'Powder'].includes(p.type)) {
        p.burning = true
        this.emit('fire', p)
        amount += 80
      }
      if (p.type === 'Ice') amount *= 2
    }
    if (source === 'Storm' && (p.type === 'Armor' || this.level.world === 1)) amount *= 1.5
    if (p.frozen && source !== 'Frost') amount *= 2
    p.hp = Math.max(0, p.hp - Math.round(amount))
    if (!p.hp) this.break(p)
  }
  private break(p: Piece) {
    this.pieces.splice(this.pieces.indexOf(p), 1)
    p.hp = 0
    this.emit('break', p, { piece: p.type })
    if (p.type === 'Ally') this.reason = 'An ally was hit'
    if (this.level.kind === 'Relay' && p.target && !p.active) this.reason = 'Relay broken out of order'
    if (p.type === 'Powder' || p.burning || p.type === 'Ice') {
      const kind = p.type === 'Powder' ? 'Blast' : p.burning ? 'Burn' : 'Fracture'
      this.pulses.push({ at: this.ticks + (kind === 'Burn' ? 10 : 5), from: position(p), kind })
    }
    this.mark()
    // Support dependencies form a directed graph. Iterate to closure so a span
    // with two anchors can survive one break, even with children authored first.
    let releases = 0
    do {
      releases = 0
      for (const child of this.pieces) {
        if (
          child.falling ||
          !child.supports.length ||
          this.pieces.some((other) => !other.falling && child.supports.includes(other.id))
        )
          continue
        child.falling = true
        const vx = limit((child.x - p.x) * 0.32, -1.3, 1.3)
        this.falling.push({ piece: child, vx, vy: 0, age: 0 })
        this.emit('fall', child, { piece: child.type })
        releases++
      }
    } while (releases)
  }
  private spread({ from, kind }: Pulse) {
    if (kind === 'Blast') this.emit('blast', from)
    for (const p of [...this.pieces]) {
      const d = distance(from, p)
      if (kind === 'Blast') this.damage(p, 188 * (1 - d / 2.9), kind)
      if (kind === 'Burn' && d <= (this.level.world === 3 ? 2.05 : 1.46)) this.damage(p, 30, kind)
      if (kind === 'Fracture' && p.type === 'Ice' && d <= 1.1) this.damage(p, 75, kind)
    }
  }
  private gravity() {
    for (const body of [...this.falling]) {
      const p = body.piece
      body.age++
      body.vy -= 19 * STEP
      p.y += body.vy * STEP
      p.x += body.vx * STEP
      p.rotation += (body.vx || 0.5) * 2 * STEP
      const below = this.pieces.find(
        (q) => !q.falling && Math.abs(q.x - p.x) < 0.82 && p.y > q.y && p.y - q.y < 0.94,
      )
      if (!below && p.y > 0.4 && body.age < 80) continue
      this.falling.splice(this.falling.indexOf(body), 1)
      this.break(p)
      if (below) this.damage(below, 45 + Math.abs(body.vy) * 12, 'Debris')
    }
  }
  private reply() {
    if (this.reason) return
    for (const threat of this.threats) {
      const attacker = this.pieces.find((p) => p.id === threat.id)
      if (!attacker || attacker.frozen) continue
      const blocked = this.screen === threat.lane
      const to = this.pieces.find((p) => p.type === 'Ally') ?? cannon
      this.replied = true
      this.emit('attack', attacker, { to: position(to), amount: blocked ? 0 : threat.damage })
      if (!blocked) {
        this.hitTaken = true
        this.hp = Math.max(0, this.hp - threat.damage)
      }
    }
    if (!this.hp) this.reason = this.level.kind === 'Escort' ? 'Convoy sunk' : 'Fortress lost'
  }
  private advance() {
    const clear = !this.pieces.some((p) => p.target)
    if (!this.reason && clear && this.wave === this.level.waves.length) {
      this.phase = 'won'
      this.stars = 1 + Number(this.shots <= this.level.par) + Number(this.challengeMet)
      this.emit('win', { x: 5, y: 3 })
      return
    }
    if (!this.reason && this.shots >= (this.level.deadline ?? Infinity)) this.reason = 'Out of turns'
    if (!this.reason && !Object.values(this.ammo).some((n) => n > 0)) this.reason = 'Out of ammunition'
    if (this.reason) {
      this.phase = 'lost'
      this.emit('loss', cannon)
      return
    }
    this.screen = null
    this.repaired = false
    if (clear) {
      this.wave++
      this.spawn(this.level.waves[this.wave - 1])
      this.emit('wave', { x: 5, y: 3 })
    }
    this.phase = 'aim'
    this.warn()
  }
}

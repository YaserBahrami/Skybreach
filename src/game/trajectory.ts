import { SIDES, center, direction } from './fort'
import type { Aim, Ammo, Block, Point, Shot, State } from './types'

export const AMMO = ['Ball', 'Bomb', 'Bolt'] as const
export const COST = { Ball: 0, Bomb: 3, Bolt: 2 }
export const DEFAULT_AIM: Aim = { ammo: 'Ball', angle: 34, power: 56 }
export const GRAVITY = 18
const MUZZLE = 0.86
const RADIUS = 0.14
const RAD = Math.PI / 180
const BASE_SPEED = 9
const SCALE = 0.155
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))

export function validAim(aim: Aim) {
  return (
    !!aim &&
    AMMO.includes(aim.ammo) &&
    Number.isFinite(aim.angle) &&
    aim.angle >= 5 &&
    aim.angle <= 80 &&
    Number.isFinite(aim.power) &&
    aim.power >= 10 &&
    aim.power <= 100
  )
}

interface Box {
  x0: number
  x1: number
  y0: number
  y1: number
  block: Block | null
}
export interface Contact extends Point {
  block: Block | null
  time: number
}
export interface Trajectory {
  at(time: number): Shot
  hits: Contact[]
  duration: number
}

/** Static during aiming. Sweep projectile center against solids expanded by projectile radius. */
export function obstacles(state: State): Box[] {
  const solids: Box[] = []
  const add = (block: Block | null, x: number, width: number, floor: number, top: number) => {
    solids.push({
      block,
      x0: x - width - RADIUS,
      x1: x + width + RADIUS,
      y0: floor - RADIUS,
      y1: top + RADIUS,
    })
  }
  for (const side of SIDES) add(null, center(side), 5, -5.5, 0)
  for (const block of state.blocks) {
    if (block.falling) continue
    const { x, y, top } = block
    const gun = state.players[block.side].cannon
    add(block, x, 0.5, y - 0.5, y + (top === 'Parapet' ? 0.75 : 0.5))
    if (x === gun.x && y + 0.9 === gun.y) add(block, x, 0.48, y + 0.5, y + 1.15)
    if (top === 'Roof') {
      add(block, x, 0.58, y + 0.5, y + 0.9)
      add(block, x, 0.37, y + 0.9, y + 1.37)
      add(block, x, 0.18, y + 1.37, y + 1.8)
    }
  }
  return solids
}

// Return the fraction along the swept segment where it first enters the rectangle.
function entry(box: Box, x: number, y: number, dx: number, dy: number): number {
  if (
    x + Math.max(0, dx) < box.x0 ||
    x + Math.min(0, dx) > box.x1 ||
    y + Math.max(0, dy) < box.y0 ||
    y + Math.min(0, dy) > box.y1
  )
    return Infinity
  const tx = dx ? ((dx > 0 ? box.x0 : box.x1) - x) / dx : 0
  const ty = dy ? ((dy > 0 ? box.y0 : box.y1) - y) / dy : 0
  const start = Math.max(0, tx, ty)
  if (
    (dx && start > ((dx > 0 ? box.x1 : box.x0) - x) / dx) ||
    (dy && start > ((dy > 0 ? box.y1 : box.y0) - y) / dy)
  )
    return Infinity
  return start
}

/** One continuous trajectory supplies the preview, CPU shot evaluation, and live contacts. */
export function trace(
  state: State,
  aim: Aim,
  solids = obstacles(state),
  precision = state.players[state.active].precision,
): Trajectory {
  const { cannon } = state.players[state.active]
  const dx = Math.cos(aim.angle * RAD) * direction(state.active)
  const dy = Math.sin(aim.angle * RAD)
  const startX = cannon.x + MUZZLE * dx,
    startY = cannon.y + MUZZLE * dy
  const vx = (BASE_SPEED + SCALE * aim.power) * dx,
    vy = (BASE_SPEED + SCALE * aim.power) * dy
  const wind = precision ? 0 : state.wind
  const at = (time: number): Shot => ({
    x: startX + time * (vx + (wind * time) / 2),
    y: startY + time * (vy - (GRAVITY * time) / 2),
    rotation: Math.atan2(vy - GRAVITY * time, vx + wind * time),
    ammo: aim.ammo,
  })
  const hits: Contact[] = []
  let x = startX,
    y = startY
  const steps = 40
  for (let i = 1; i <= 4 * steps; i++) {
    const t = i / steps
    const nextX = startX + t * (vx + (wind * t) / 2)
    const nextY = startY + t * (vy - (GRAVITY * t) / 2)
    // Small timestep alone isn't enough at a seam, where a bolt can meet two tiles.
    for (;;) {
      let first = Infinity,
        block: Block | null = null
      for (const box of solids) {
        if (hits.length && hits[0].block === box.block) continue
        const u = entry(box, x, y, nextX - x, nextY - y)
        if (u < first) {
          first = u
          block = box.block
        } else if (u === first && first <= 1 && block && box.block) {
          // Adjacent faces overlap after expansion. A seam should favor the nearer tile.
          const px = x + (nextX - x) * u,
            py = y + (nextY - y) * u
          if (Math.hypot(px - box.block.x, py - box.block.y) < Math.hypot(px - block.x, py - block.y)) {
            block = box.block
          }
        }
      }
      if (first > 1) break
      const time = (i - 1 + first) / steps
      const point = at(time)
      hits.push({ time, x: point.x, y: point.y, block })
      if (aim.ammo !== 'Bolt' || !block || block.tile === 'Crown' || hits.length === 2) {
        return { at, hits, duration: time }
      }
    }
    if (Math.abs(nextX) > 18 || nextY < -5) return { at, hits, duration: t }
    x = nextX
    y = nextY
  }
  return { at, hits, duration: 4 }
}

export function dots(path: Trajectory): Point[] {
  const points: Point[] = []
  // Resample by travel distance, so steep arcs don't bunch dots at the apex.
  let distance = 0,
    previous = path.at(0)
  points.push(previous)
  for (let t = 1 / 100; t < path.duration; t += 1 / 100) {
    const sample = path.at(t)
    distance += Math.hypot(sample.x - previous.x, sample.y - previous.y)
    if (distance >= 0.48) {
      points.push(sample)
      distance -= 0.48
    }
    previous = sample
  }
  if (distance < 0.24 && points.length > 1) points.pop()
  points.push(path.at(path.duration))
  return points
}

/** Invert the parabola at a chosen elevation, including muzzle displacement and wind. */
function requiredPower(state: State, target: Point, angle: number, precision: boolean) {
  const dir = direction(state.active)
  const { cannon } = state.players[state.active]
  const distance = (target.x - cannon.x) * dir
  const height = target.y - cannon.y
  const slope = Math.tan(angle * RAD)
  const wind = precision ? 0 : state.wind * dir
  const t2 = (2 * (distance * slope - height)) / (GRAVITY + wind * slope)
  const range = (distance - 0.5 * wind * t2) / Math.cos(angle * RAD)
  if (!(t2 > 0) || range < MUZZLE) return Infinity
  return ((range - MUZZLE) / Math.sqrt(t2) - BASE_SPEED) / SCALE
}

export function* candidates(state: State, target: Point, step: number, precision: boolean) {
  for (let angle = 5; angle <= 80; angle += step) {
    const power = requiredPower(state, target, angle, precision)
    if (power >= 10 && power <= 100) yield { angle, power: Math.round(power * 10) / 10 }
  }
}

export function aimAt(state: State, target: Point, ammo: Ammo, high = false): Aim {
  const solids = obstacles(state)
  let best = Infinity,
    aim = { ...DEFAULT_AIM, ammo }
  for (const shot of candidates(state, target, 1, state.players[state.active].precision)) {
    const path = trace(state, { ...shot, ammo }, solids)
    const contact = path.hits.at(-1) ?? path.at(path.duration)
    const miss = Math.hypot(contact.x - target.x, contact.y - target.y)
    const score = miss + 0.012 * Math.abs(shot.angle - (high ? 66 : 32))
    if (score < best) {
      aim = { ...shot, ammo }
      best = score
    }
  }
  if (!Number.isFinite(best)) {
    const power = requiredPower(state, target, 45, state.players[state.active].precision)
    aim = { angle: 45, power: clamp(power, 10, 100), ammo }
  }
  return aim
}

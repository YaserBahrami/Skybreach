import RAPIER from '@dimforge/rapier3d-compat'
import { center, SIDES } from './fort'
import { GRAVITY } from './trajectory'
import type { Block, Point } from './types'

let ready: Promise<void> | undefined
export function initPhysics(): Promise<void> {
  return (ready ??= RAPIER.init())
}
export const STEP = 1 / 60

interface Flight {
  body: RAPIER.RigidBody
  age: number
  startY: number
}
interface Landing {
  block: Block
  struck: Block | null
  distance: number
}

/**
 * Bonded courses transfer their load straight down. Once support breaks,
 * Rapier takes over motion and collision response for the entire loose stack.
 */
export class Structure {
  private world = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 })
  private queue = new RAPIER.EventQueue(true)
  private bodies = new Map<Block, RAPIER.RigidBody>()
  private colliders = new Map<number, Block>()
  private loose = new Map<Block, Flight>()

  constructor(blocks: Block[]) {
    this.world.timestep = STEP
    for (const side of SIDES) {
      this.world.createCollider(RAPIER.ColliderDesc.cuboid(5, 0.8, 3.2).setTranslation(center(side), -0.8, 0))
    }
    for (const block of blocks) {
      const core = block.tile === 'Crown'
      const body = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.fixed()
          .setTranslation(block.x, block.y, 0)
          .enabledRotations(false, false, !core)
          .enabledTranslations(!core, true, !core)
          .setCanSleep(true),
      )
      const collider = this.world.createCollider(
        RAPIER.ColliderDesc.cuboid(0.48, 0.49, 0.6)
          .setDensity(block.tile === 'Wood' ? 0.5 : 1)
          .setFriction(0.42)
          .setRestitution(0.15)
          .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS),
        body,
      )
      this.bodies.set(block, body)
      this.colliders.set(collider.handle, block)
    }
  }

  get moving() {
    return this.loose.size > 0
  }

  remove(block: Block) {
    const body = this.bodies.get(block)
    if (!body) return
    this.loose.delete(block)
    this.bodies.delete(block)
    this.colliders.delete(body.collider(0).handle)
    this.world.removeRigidBody(body)
  }

  detach(origin: Point): Block[] {
    const fallen: Block[] = []
    const floors = new Map<number, number>()
    // Map insertion follows layout's bottom-up order. A detached piece never supports another.
    for (const [block, body] of this.bodies) {
      if (block.falling) continue
      const expected = floors.get(block.x) ?? 0.5
      if (block.y === expected) {
        floors.set(block.x, expected + 1)
        continue
      }
      block.falling = true
      this.loose.set(block, { body, age: 0, startY: block.y })
      fallen.push(block)
      body.setBodyType(RAPIER.RigidBodyType.Dynamic, true)
      if (block.tile === 'Crown') continue
      // Break symmetry to make towers tumble away from the blast instead of restacking.
      const spin = block.id % 2 === 0 ? -1 : 1
      const dx = Math.sign(block.x - origin.x) || spin
      const height = Math.max(0, block.y - origin.y)
      body.setLinvel(
        { x: dx * (1.5 + height * 0.6), y: 0.7 + height * 0.2, z: spin * (1.7 + height * 0.55) },
        true,
      )
      body.setAngvel({ x: 0, y: 0, z: -dx * (2 + height) }, true)
    }
    return fallen
  }

  private floor(block: Block) {
    let floor = 0.5
    for (const other of this.bodies.keys()) {
      if (!other.falling && other.x === block.x && other.y < block.y + 0.25) {
        floor = Math.max(floor, other.y + 1)
      }
    }
    return floor
  }

  /** Shatter loose masonry on contact. The suspended Crown slides down its shaft and re-anchors. */
  step(expire = false): Landing[] {
    if (!this.moving) return []
    this.world.step(this.queue)
    const impacts = new Map<Block, Block | null>()
    this.queue.drainCollisionEvents((a, b, started) => {
      if (!started) return
      const first = this.colliders.get(a),
        second = this.colliders.get(b)
      if (first?.falling && !second?.falling) impacts.set(first, second ?? null)
      if (second?.falling && !first?.falling) impacts.set(second, first ?? null)
    })
    const landed: Landing[] = []
    for (const [block, flight] of this.loose) {
      const { body, startY } = flight
      const { x, y, z } = body.translation()
      const rotation = body.rotation()
      Object.assign(block, { x, y, z, rotation: 2 * Math.atan2(rotation.z, rotation.w) })
      flight.age += STEP
      if (block.tile === 'Crown') {
        const floor = this.floor(block)
        if (y > floor + 0.045 && flight.age < 1 && !expire) continue
        Object.assign(block, { y: floor, falling: false })
        body.setBodyType(RAPIER.RigidBodyType.Fixed, true)
        body.setTranslation({ x, y: floor, z: 0 }, true)
      } else if (
        !expire &&
        flight.age < 1 &&
        !body.isSleeping() &&
        y > -4 &&
        !(impacts.has(block) && flight.age > 0.16)
      ) {
        continue
      }
      this.loose.delete(block)
      landed.push({ block, struck: impacts.get(block) ?? null, distance: startY - block.y })
    }
    return landed
  }

  dispose() {
    this.bodies.clear()
    this.colliders.clear()
    this.loose.clear()
    this.queue.free()
    this.world.free()
  }
}

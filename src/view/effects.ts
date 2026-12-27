import * as T from 'three'
import type { BattleEvent, Point } from '../game/types'

const random = (n: number) => n * (Math.random() - 0.5)
const chips = ['#ffefbf', '#f8b878', '#ad7352', '#80594a', '#52475a']
const fire = ['#ff8f26', '#ffffbd', '#fff494', '#ff5315', '#ffab13']
const debris = new T.DodecahedronGeometry(1, 0)
const tmp = new T.Object3D(),
  color = new T.Color()
type Particle = {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  size: number
  life: number
  ttl: number
  gravity: number
  color: string
  smoke: boolean
}
const LIMIT = 500

/** Fixed buffers for fire, puffs, flying shards and falling water. */
export class Effects {
  private parts: Particle[] = []
  private pool: Particle[] = []
  private stones = new T.InstancedMesh(debris, new T.MeshLambertMaterial(), LIMIT)
  private sparks = new T.InstancedMesh(new T.IcosahedronGeometry(1), new T.MeshBasicMaterial(), LIMIT)
  private flash = new T.PointLight(0xffc349, 0, 6)
  private shock = new T.Mesh(
    new T.RingGeometry(0.93, 1, 36),
    new T.MeshBasicMaterial({ color: 0xfffbd0, transparent: true, depthWrite: false }),
  )
  private hit = 0
  shake = 0
  reduced = false
  constructor(scene: T.Scene) {
    for (const m of [this.stones, this.sparks]) {
      // Allocate the color attributes before the first render, avoiding new
      // shader variants when the first shot makes contact.
      m.setColorAt(0, color.set('#ffffff'))
      m.frustumCulled = false
      m.count = 0
      m.instanceMatrix.setUsage(T.DynamicDrawUsage)
    }
    scene.add(this.stones, this.sparks, this.flash, this.shock)
    this.shock.visible = false
  }
  reset() {
    this.pool.push(...this.parts)
    this.parts.length = 0
    this.hit = this.shake = 0
    this.flash.intensity = 0.001
  }
  private spawn(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    size: number,
    life: number,
    gravity: number,
    c: string,
    smoke = false,
  ) {
    if (this.parts.length >= LIMIT) return
    this.parts.push(
      Object.assign(this.pool.pop() ?? ({} as Particle), {
        x,
        y,
        z,
        vx,
        vy,
        vz,
        size,
        life,
        ttl: life,
        gravity,
        color: c,
        smoke,
      }),
    )
  }
  trail(p: Point, tint = '#fff4ce') {
    if (!this.reduced) this.spawn(p.x, p.y, 0.5, random(0.2), 0.5, 0, 0.095, 0.42, 0, tint, true)
  }
  spray(v: T.Vector3, scale: number) {
    if (!this.reduced)
      this.spawn(
        v.x + random(0.85 * scale),
        v.y,
        v.z,
        -0.25 * scale,
        -2.5 * scale,
        scale * 0.7,
        0.038 * scale,
        0.83,
        11 * scale,
        '#d7fcff',
      )
  }
  event(e: BattleEvent, tint?: string) {
    const { x, y, type } = e
    if (type === 'turn') return
    const launch = type === 'launch',
      impact = type === 'impact' || type === 'powder' || type === 'win'
    const ability = type === 'shield' || type === 'ability'
    const size =
      type === 'win'
        ? 2
        : type === 'powder' || (type === 'impact' && e.ammo === 'Bomb')
          ? 1.34
          : impact
            ? 1
            : launch
              ? 0.61
              : 0.47
    if (launch || impact || ability) {
      this.shake = this.reduced ? 0 : 0.24 * size
      this.flash.position.set(x, y, 1.5)
      this.flash.color.set(tint ?? (ability ? '#50cfff' : '#ffbf49'))
      this.flash.intensity = 22 * size
      this.shock.position.set(x, y, 1.45)
      this.hit = size
    }
    const amount = this.reduced ? 5 : impact ? 56 : launch ? 24 : 15
    for (let i = 0; i < amount; i++) {
      const angle = random(2 * Math.PI),
        v = (2 + Math.random() * 9) * size
      const stone = i % 3 === 0 && !launch && !ability,
        smoke = i % 4 === 1 && !ability
      const c = stone
        ? chips[i % 5]
        : smoke
          ? '#e7dcd5'
          : tint && i % 2
            ? tint
            : ability
              ? '#8cffff'
              : fire[i % 5]
      this.spawn(
        x,
        y,
        0.85 + Math.random() * 0.25,
        Math.cos(angle) * v * (smoke ? 0.32 : 1),
        smoke ? Math.random() * 2 + 1 : Math.sin(angle) * v + 2,
        Math.random() * 3,
        size * (smoke ? 0.42 : stone ? 0.19 : 0.1) * (0.5 + Math.random()),
        (0.45 + Math.random() * 0.6) * (stone || smoke ? 1 : 0.6),
        smoke ? 0 : stone ? 19 : 9,
        c,
        smoke,
      )
    }
  }
  tick(dt: number) {
    this.shake *= Math.exp(-11 * dt)
    this.flash.intensity *= Math.exp(-18 * dt)
    this.shock.visible = this.hit > 0 && !this.reduced
    if (this.hit > 0) {
      this.hit -= dt * 3.8
      this.shock.material.opacity = Math.min(1, Math.max(0, this.hit))
      this.shock.scale.setScalar(0.14 + 2.3 * (1 - this.shock.material.opacity))
    }
    this.stones.count = this.sparks.count = 0
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i]
      p.life -= dt
      if (p.life <= 0) {
        this.pool.push(p)
        this.parts[i] = this.parts[this.parts.length - 1]
        this.parts.pop()
        continue
      }
      p.vy -= p.gravity * dt
      p.y += p.vy * dt
      p.x += p.vx * dt
      p.z += p.vz * dt
      const u = p.life / p.ttl
      tmp.position.set(p.x, p.y, p.z)
      tmp.rotation.set(p.life * 6, p.x, p.life * 12)
      const s = p.size * (p.smoke ? Math.sin(u * 3.14) : Math.sqrt(u))
      tmp.scale.set(s, p.smoke ? s : s * 1.44, s)
      tmp.updateMatrix()
      const m = chips.includes(p.color) || p.smoke ? this.stones : this.sparks
      m.setMatrixAt(m.count, tmp.matrix)
      m.setColorAt(m.count++, color.set(p.color))
    }
    for (const m of [this.stones, this.sparks]) {
      m.instanceMatrix.needsUpdate = true
      if (m.instanceColor) m.instanceColor.needsUpdate = true
    }
  }
}

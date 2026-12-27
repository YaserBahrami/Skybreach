import * as T from 'three'
import type { Models } from './models'
import type { Block, Player, Unit, Side } from '../game/types'
import { direction, center } from '../game/fort'

type TileView = { obj: T.Group; style: string; flag?: T.Object3D }
export class Fortress {
  root = new T.Group()
  private tiles = new Map<number, TileView>()
  private gun: T.Group
  private unit: T.Group
  private deck: T.Group
  private barrel: T.Object3D
  private hand?: T.Object3D
  private head?: T.Object3D
  private shield = new T.Mesh(
    new T.SphereGeometry(4, 32, 20),
    new T.MeshBasicMaterial({ color: 0x56eaff, opacity: 0.21, transparent: true, depthWrite: false }),
  )
  private alive = new Set<number>()
  private kick = 0
  private phi = 0
  private gunY = 0.4
  private props = new T.Group()
  constructor(
    private kit: Models,
    private side: Side,
    private dye: number,
    unit: Unit,
    menu: boolean,
  ) {
    const dir = direction(side)
    const terrain = kit.make('Island')
    terrain.scale.x = dir
    this.gun = kit.make('Cannon', dye)
    this.barrel = this.gun.getObjectByName('Barrel')!
    this.gun.scale.set(dir * 1.16, 1.16, 1.16)
    this.unit = kit.make(unit, dye)
    this.deck = kit.make('Wood')
    this.deck.scale.set(1.55, 0.12, 1.47)
    this.hand = this.unit.getObjectByName(unit + 'Hand')
    this.head = this.unit.getObjectByName(unit + 'Head')
    this.unit.rotation.y = dir * 0.51
    this.unit.scale.setScalar(1.24)
    this.shield.scale.set(1.1, 1.2, 0.55)
    this.shield.position.y = 1.7
    this.shield.visible = false
    this.root.add(terrain, this.gun, this.unit, this.deck, this.shield, this.props)
    if (menu) {
      // The citadel behind the playable wall is visible only in the title diorama.
      const add = (n: string, x: number, y: number, z: number, s = 1) => {
        const m = kit.make(n, dye)
        m.position.set(x * dir, y, z)
        m.scale.setScalar(s)
        this.props.add(m)
      }
      for (const [x, h, s] of [[-0.3, 5, 1.23]]) {
        for (let i = 0; i < h; i++) add('Turret', x, (i + 0.5) * s, -1.28, s)
        add('Roof', x, h * s, -1.28, s)
      }
      add('Gate', -0.5, 0.96, 1.03, 1.93)
      add('Parapet', -0.5, 1.92, 1.03, 1.93)
      for (const x of [-1.95, 0.93]) {
        add('Turret', x, 0.5, 1.15)
        add('Turret', x, 1.5, 1.15)
        add('Roof', x, 2, 1.15)
      }
    }
  }
  fire() {
    this.kick = 1
  }
  sync(blocks: Block[], player?: Player) {
    this.alive.clear()
    let height = 0
    const dir = direction(this.side)
    for (const b of blocks) {
      if (b.side !== this.side) continue
      const x = b.x - center(this.side)
      if (!b.falling && x === 3 * dir) height = Math.max(height, b.y + 0.5)
      this.alive.add(b.id)
      let view = this.tiles.get(b.id)
      const damage = b.hp < b.maxHp * 0.45 ? 2 : b.hp < b.maxHp ? 1 : 0
      const style = b.tile + ':' + b.top + ':' + damage
      if (!view || view.style !== style) {
        if (view) this.root.remove(view.obj)
        const name =
          b.tile === 'Wall'
            ? b.y > 1
              ? 'WallWindow'
              : x === 0
                ? 'Gate'
                : b.id % 3 === 0
                  ? 'WallMoss'
                  : 'Wall'
            : b.tile
        const obj = this.kit.make(name, this.dye, damage)
        if (b.top) {
          const topper = this.kit.make(b.top, this.dye, damage)
          topper.position.y = 0.5
          if (b.top === 'Roof' && this.side) topper.scale.x = -1
          obj.add(topper)
        }
        if (b.tile === 'Wall' && b.y > 1 && Math.abs(x) === 2) obj.add(this.kit.make('Banner', this.dye))
        this.root.add(obj)
        view = { obj, style, flag: obj.getObjectByName('Pennant') }
        this.tiles.set(b.id, view)
      }
      view.obj.position.set(x, b.y, b.z)
      view.obj.rotation.z = b.rotation
    }
    for (const [id, v] of this.tiles)
      if (!this.alive.has(id)) {
        this.root.remove(v.obj)
        this.tiles.delete(id)
      }
    this.gunY = player ? player.cannon.y : height + 0.4
    this.shield.visible = !!player?.shield
    if (!player) this.gun.position.y = this.gunY
  }
  animate(t: number, dt: number, angle: number, reduced: boolean, wind: number) {
    const dir = direction(this.side)
    this.phi += ((angle * Math.PI) / 180 - this.phi) * (reduced ? 1 : 1 - Math.exp(-dt * 25))
    this.barrel.rotation.z = this.phi
    const y = this.gun.position.y + (this.gunY - this.gun.position.y) * (reduced ? 1 : 1 - Math.exp(-dt * 13))
    this.gun.position.set((3 - this.kick * 0.18) * dir, y, 0.13)
    this.deck.position.set(2.78 * dir, y - 0.43, 0.47)
    this.unit.position.set(2.37 * dir, y - 0.4 + this.kick * 0.18, 0.99)
    if (this.hand) this.hand.rotation.z = 0.09 * Math.sin(t * 2) - this.kick * 0.9
    if (this.head) this.head.rotation.y = 0.17 * Math.sin(t * 1.3)
    this.kick = Math.max(0, this.kick - dt * 4)
    for (const v of this.tiles.values())
      if (v.flag) {
        const turn = wind * dir < 0 ? Math.PI : 0
        v.flag.rotation.y = turn + 0.25 * Math.sin(t * (4 + Math.abs(wind)) + v.obj.position.x)
      }
  }
  dispose() {
    this.root.removeFromParent()
    this.shield.geometry.dispose()
    this.shield.material.dispose()
  }
}

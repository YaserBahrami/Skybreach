import * as T from 'three'
import { Models } from './models'
import { Effects } from './effects'
import { Fortress } from './fortress'
import { center, direction, SIDES } from '../game/fort'
import type { Ammo, Pair, Side, State, Block, BattleEvent, Point } from '../game'
import type { Loadout, Options } from '../profile'

type View = 'home' | 'battle' | 'editor'
const vec = new T.Vector3()
const palettes = [
  [0xfff2da, 0xfffaff, 0xceb6d9, 0xb6e5ff],
  [0xffbd71, 0xffd7bd, 0xca8bb5, 0xffcbba],
  [0xfff1f8, 0xb5caff, 0x9583dd, 0xb9bae8],
]

export class World {
  private gl: T.WebGLRenderer
  private scene = new T.Scene()
  private kit = new Models()
  private camera = new T.OrthographicCamera(-16, 16, 9, -9, 0.1, 110)
  private sun = new T.DirectionalLight(0xfff5d8, 2.45)
  private sky = new T.HemisphereLight(0xffffff, 0xe8ccff, 1.85)
  private forts: Fortress[] = []
  private effects = new Effects(this.scene)
  private missiles = new Map<Ammo, T.Group>()
  private scenery: T.Group[] = []
  private ship!: T.Group
  private view: View = 'home'
  private side: Side = 0
  private time = 0
  private wind = 0
  private width = 32
  private high = false
  private state?: State
  private readonly dots = document.createElement('canvas')
  private ctx = this.dots.getContext('2d')!
  private arc: Point[] = []
  private peak = 0
  private stage = 0
  private dirty = true
  private sprayClock = 0
  private focus = 0
  private focusX = 0
  private resetFrame = true
  private tileFocus = false
  private readonly breeze = Array.from({ length: 82 }, (_, i) => ({
    x: (i * 0.61803) % 1,
    y: (i * i * 0.41421) % 1,
    speed: 0.8 + (i % 8) * 0.13,
  }))
  constructor(
    private canvas: HTMLCanvasElement,
    private options: Options,
  ) {
    this.gl = new T.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    })
    this.gl.shadowMap.type = T.PCFShadowMap
    this.gl.shadowMap.autoUpdate = false
    this.sun.position.set(-11, 19, 9)
    this.sun.castShadow = true
    Object.assign(this.sun.shadow.camera, { left: -18, right: 18, top: 11, bottom: -11, near: 1, far: 55 })
    this.sun.shadow.mapSize.set(2048, 1024)
    this.sun.shadow.normalBias = 0.022
    this.sun.shadow.bias = -0.0002
    const rim = new T.DirectionalLight(0xffedcc, 1.45)
    rim.position.set(1, 2, -5)
    this.scene.add(this.sun, this.sky, rim)
    this.scene.fog = new T.Fog(0xbde6ff, 42, 67)
    this.dots.id = 'trajectory'
    document.getElementById('fx')!.append(this.dots)
    this.camera.rotation.x = -0.185
    this.resize()
    window.addEventListener('resize', () => this.resize())
    canvas.addEventListener('webglcontextrestored', () => this.resize())
  }
  /** Both game modes share one GL context, the GLB library and the overlay. */
  surface() {
    return { gl: this.gl, kit: this.kit, ctx: this.ctx }
  }
  async load() {
    await this.kit.load()
    for (const name of ['Ball', 'Bomb', 'Bolt'] as const) {
      const m = this.kit.make(name)
      m.visible = false
      this.missiles.set(name, m)
      this.scene.add(m)
    }
    this.ship = this.kit.make('Airship')
    this.scene.add(this.ship)
    for (let i = 0; i < 12; i++) {
      const m = this.kit.make(i < 5 ? 'Peak' : 'Islet')
      m.traverse((o) => (o.castShadow = false))
      this.scene.add(m)
      this.scenery.push(m)
    }
  }
  resize() {
    const { innerWidth: w, innerHeight: h } = window
    this.high =
      this.options.quality === 'High' || (this.options.quality === 'Auto' && w >= 720 && w * h < 3500000)
    const dpi = Math.min(
      devicePixelRatio,
      this.high ? 1.75 : 1.15,
      Math.sqrt((this.high ? 4400000 : 1700000) / (w * h)),
    )
    this.gl.setPixelRatio(dpi)
    this.gl.setSize(w, h, false)
    this.gl.shadowMap.enabled = this.high
    this.effects.reduced = this.options.reduced
    this.resetFrame = true
    const res = Math.min(2, devicePixelRatio)
    this.dots.width = w * res
    this.dots.height = h * res
    this.ctx.setTransform(res, 0, 0, res, 0, 0)
    this.dirty = true
  }
  setup(view: View, team: Pair<Loadout>, blocks: Block[], arena = 0, side: Side = 0) {
    this.view = view
    this.stage = arena
    this.side = side
    this.arc = []
    this.state = undefined
    this.ctx.clearRect(0, 0, innerWidth, innerHeight)
    this.effects.reset()
    this.resetFrame = true
    this.tileFocus = false
    this.focus = 0
    this.forts.forEach((f) => f.dispose())
    this.forts = SIDES.map((i) => {
      const f = new Fortress(this.kit, i, team[i].color, team[i].unit, view === 'home')
      f.root.visible = view !== 'editor' || i === side
      f.sync(blocks)
      this.scene.add(f.root)
      return f
    })
    const colors = palettes[arena]
    this.sun.color.set(colors[0])
    this.sky.color.set(colors[1])
    this.sky.groundColor.set(colors[2])
    this.scene.fog!.color.set(colors[3])
    document.body.dataset.arena = String(arena)
    document.body.dataset.scene = view
    this.dirty = true
    this.peak = 0
    this.wind = 0
  }
  edit(blocks: Block[]) {
    this.forts[this.side].sync(blocks)
    this.dirty = true
  }
  update(s: State) {
    this.state = s
    this.wind = s.wind
    this.forts.forEach((f, i) => f.sync(s.blocks, s.players[i]))
    this.dirty = true
  }
  event(e: BattleEvent) {
    if (e.type === 'launch') this.forts[e.side].fire()
    if (e.type === 'impact' || e.type === 'win') {
      this.focus = e.type === 'win' ? 1.1 : 0.82
      this.focusX = e.x
    }
    this.effects.event(e)
    this.dirty = true
  }
  zoom(enabled: boolean) {
    this.tileFocus = enabled
  }
  preview(arc: Point[]) {
    this.arc = arc
    if (arc.length) this.peak = Math.max(...arc.map((p) => p.y))
  }
  project(p: Point, z = 0) {
    vec.set(p.x, p.y, z).project(this.camera)
    return { x: (1 + vec.x) * innerWidth * 0.5, y: (1 - vec.y) * innerHeight * 0.5 }
  }
  target(x: number, y: number) {
    const v = vec.set((x * 2) / innerWidth - 1, 1 - (y * 2) / innerHeight, 0).unproject(this.camera)
    const dy = v.z * Math.tan(this.camera.rotation.x)
    return { x: v.x, y: v.y + dy }
  }
  private frameCamera(dt: number) {
    const w = innerWidth,
      h = innerHeight,
      ratio = w / h,
      home = this.view === 'home',
      edit = this.view === 'editor'
    const cam = this.camera,
      mobile = ratio < 0.92
    let width = 32.25,
      x = 0,
      y = 2.15
    if (home) {
      width = mobile ? 22 : Math.max(27, ratio * 14.6)
      y = ((mobile ? -0.064 : 0.094) * width) / ratio
    } else if (edit) {
      const portrait = w < 780 && (h > 550 || ratio <= 1)
      width = portrait ? Math.max(13, ratio * 30) : 22.5 * Math.max(1, ratio / 1.68)
      x = portrait ? 0 : width * 0.196
      y = portrait ? 3.45 - (width / ratio) * 0.265 : 2.45
    } else {
      const head = Math.max(8.2, this.peak)
      const bottom = h < 550 ? 82 : w < 650 ? 210 : 134
      const top = h < 550 ? 55 : 96
      const gap = Math.max(0.46, 1 - (top + bottom) / h)
      width = Math.max(31, ((head + 1.3) * ratio) / gap)
      y = (head - 1.3) * 0.5 + ((((top - bottom) / h) * width) / ratio) * 0.5
      if (mobile) y = 2.8
      if (this.focus > 0 && !this.options.reduced) {
        const intensity = Math.min(1, this.focus * 3)
        width += (Math.min(width, Math.max(mobile ? 15 : 23, ratio * 10)) - width) * intensity
        x = this.focusX * intensity * (mobile ? 0.9 : 0.43)
        y += (2.6 - y) * intensity
      }
      if (this.state?.phase === 'aim' && this.tileFocus) {
        width = Math.max(12.5, ratio * 14)
        x = this.state.active ? -10 : 10
        y = 2.9
      }
    }
    this.focus = Math.max(0, this.focus - dt)
    const a = this.resetFrame || this.options.reduced ? 1 : 1 - Math.exp(-12 * dt)
    this.resetFrame = false
    this.width += (width - this.width) * a
    const height = this.width / ratio
    cam.left = -this.width / 2
    cam.right = -cam.left
    cam.top = height / 2
    cam.bottom = -cam.top
    cam.rotation.x = home ? -0.234 : edit ? -0.18 : -0.124
    const shake = this.effects.shake
    cam.position.x += (x - cam.position.x) * a + (Math.random() - 0.5) * shake
    const dest = y - 38 * Math.tan(cam.rotation.x)
    cam.position.y += (dest - cam.position.y) * a + (Math.random() - 0.5) * shake
    cam.position.z = 38
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    const t = this.time
    for (const side of SIDES) {
      const f = this.forts[side].root
      f.rotation.y = home ? -direction(side) * 0.34 : edit ? -0.22 : 0
      const s = home ? Math.min(this.width / (mobile ? 23 : 28), height / 15.9) : 1
      f.scale.setScalar(s * (mobile && home ? 0.95 : 1))
      if (home)
        f.position.set(
          -direction(side) * this.width * (mobile ? 0.292 : 0.333),
          0.115 * Math.sin(t * 1.4 + side * 3),
          0,
        )
      else f.position.set(edit ? 0 : center(side), 0, 0)
    }
    const back = (obj: T.Group, u: number, v: number, z: number, s: number) => {
      obj.position.set(x + u * this.width, y + v * height + z * Math.tan(-cam.rotation.x), z)
      obj.scale.setScalar(s)
    }
    this.scenery.forEach((o, i) => {
      const far = i < 5
      o.visible =
        (!far || (!home && this.stage === 2)) && (!home || i === 6 || i === 7 || i === 10 || i === 11)
      const v = far ? -0.66 - Math.sin(i * 5) * 0.05 : [0.13, -0.245, 0.098, 0.22, -0.25, -0.29, 0.19][i - 5]
      const u = far ? (i - 2) * 0.265 : [-0.421, -0.16, 0.132, 0.445, 0.212, 0.168, -0.204][i - 5]
      const z = far ? -23 : -12 - ((i * 7) % 10)
      back(
        o,
        u + Math.sin(i + t * 0.13) * 0.008,
        v + Math.cos(t * 0.45 + i) * 0.006,
        z,
        ((far ? 0.71 + 0.15 * Math.cos(i * 4) : 0.22 + 0.041 * (i % 4)) * this.width) / 32,
      )
    })
    back(
      this.ship,
      home ? -0.179 + 0.015 * Math.sin(t * 0.18) : -0.101 + 0.04 * Math.sin(t * 0.13),
      home ? 0.083 + 0.014 * Math.sin(t * 0.9) : 0.24 + 0.025 * Math.sin(t * 0.4),
      -6,
      home ? 0.46 : 0.38,
    )
    this.ship.visible = !home || !mobile
    this.ship.rotation.z = 0.09 * Math.sin(t * 0.8)
    this.ship.rotation.y = 2.8
  }
  private guide() {
    const ctx = this.ctx
    ctx.clearRect(0, 0, innerWidth, innerHeight)
    if (!this.options.reduced) {
      const storm = this.stage === 2
      ctx.strokeStyle = storm ? '#e4efff77' : this.stage === 1 ? '#fff7bd99' : '#fff8'
      ctx.lineWidth = storm ? 1 : 2
      ctx.beginPath()
      for (const p of this.breeze) {
        const x = ((p.x + this.time * p.speed * 0.025 * Math.sign(this.wind || 1) + 100) % 1) * innerWidth
        const y = ((p.y + this.time * p.speed * (storm ? 0.51 : 0.024)) % 1) * innerHeight
        ctx.moveTo(x, y)
        ctx.lineTo(x + this.wind * (storm ? 1.7 : 0.95), y + (storm ? 16 : 1) * p.speed)
      }
      ctx.stroke()
    }
    if (!this.arc.length) return
    const r = Math.max(2, Math.min(4, innerWidth / 355))
    ctx.fillStyle = '#fffceb'
    ctx.strokeStyle = '#152c58a6'
    ctx.lineWidth = 1.7
    for (const p of this.arc) {
      const v = this.project(p)
      ctx.beginPath()
      ctx.arc(v.x, v.y, r, 0, 2 * Math.PI)
      ctx.stroke()
      ctx.fill()
    }
    const { x, y } = this.project(this.arc[this.arc.length - 1])
    const radius = r * 3.4 + Math.sin(this.time * 6)
    for (const [color, size] of [
      ['#632324', 5],
      ['#ffeb54', 2.5],
    ] as const) {
      ctx.strokeStyle = color
      ctx.lineWidth = size
      ctx.beginPath()
      ctx.arc(x, y, radius, 0, Math.PI * 2)
      for (let i = 0; i < 4; i++) {
        const vx = Math.sin((Math.PI * i) / 2),
          vy = Math.cos((Math.PI * i) / 2)
        ctx.moveTo(x + vx * radius * 0.58, y + vy * radius * 0.58)
        ctx.lineTo(x + vx * radius * 1.48, y + vy * radius * 1.48)
      }
      ctx.stroke()
    }
  }
  draw(dt: number, angles: Pair<number>) {
    if (!this.options.reduced) this.time += dt
    this.frameCamera(dt)
    const shot = this.state?.projectile
    for (const [type, m] of this.missiles) {
      m.visible = type === shot?.ammo
      if (m.visible && shot) {
        m.position.set(shot.x, shot.y, 0.4)
        m.rotation.z = shot.rotation
        this.effects.trail(shot)
      }
    }
    this.sprayClock += dt
    this.forts.forEach((f, i) => {
      f.animate(this.time, dt, angles[i], this.options.reduced, this.wind)
      if (this.sprayClock > 0.027 && f.root.visible) {
        vec.set(-2.2 * (i ? -1 : 1), -0.25, 3.37)
        this.effects.spray(f.root.localToWorld(vec), f.root.scale.x)
      }
    })
    if (this.sprayClock > 0.027) this.sprayClock = 0
    this.effects.tick(dt)
    if (this.view === 'battle') this.guide()
    this.gl.shadowMap.needsUpdate = this.dirty
    this.gl.render(this.scene, this.camera)
    this.dirty = false
  }
}

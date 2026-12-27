import {
  Match,
  DEFAULT_AIM,
  aimAt,
  defaultFort,
  type Pair,
  type Aim,
  type Difficulty,
  type Point,
  type BattleEvent,
  type Ammo,
  COST,
} from './game'
import { validCheckpoint } from './game/checkpoint'
import { validAim } from './game/trajectory'
import {
  BATTLE,
  arenas,
  crews,
  defaults,
  dyes,
  modes,
  rankOf,
  read,
  reward,
  write,
  type Profile,
  type Mode,
  type Loadout,
} from './profile'
import * as ui from './ui'

export interface Setup {
  mode: Mode
  teams: Pair<Loadout>
  arena: number
  difficulty: Difficulty
  test?: boolean
}

export function prepare(p: Profile, mode: Mode): Setup {
  const setup: Setup = { mode, teams: structuredClone(p.teams), arena: p.arena, difficulty: p.difficulty }
  const other = setup.teams[1]
  if (mode === 'Training') {
    setup.teams = defaults().teams
    setup.arena = 1
  } else if (mode === 'Skirmish' || mode === 'Tempest') {
    const elite = mode === 'Tempest'
    if (elite) {
      setup.difficulty = 'Hard'
      setup.arena = 2
    }
    const design = elite ? 2 : (p.stats.battles + setup.arena) % 3
    other.fort = defaultFort(design)
    other.unit = elite ? 'Mage' : (['Knight', 'Ranger', 'Mage'] as const)[(p.stats.battles + design) % 3]
    other.perk = elite ? 'Plating' : 'None'
  }
  return setup
}

export function resumeSaved() {
  const r = read(BATTLE)
  if (
    !r ||
    !validCheckpoint(r.checkpoint) ||
    !modes.includes(r.mode) ||
    ![0, 1, 2].includes(r.arena) ||
    !['Easy', 'Normal', 'Hard'].includes(r.difficulty)
  )
    return
  const { mode, arena, difficulty } = r
  const opt = r.checkpoint.options
  const teams = ([0, 1] as const).map((i) => ({
    fort: opt.forts[i],
    unit: opt.units[i],
    perk: opt.perks?.[i] ?? 'None',
    color: Number.isInteger(r.colors?.[i]) && dyes[r.colors[i]] ? r.colors[i] : i,
  })) as Pair<Loadout>
  const match = Match.resume(r.checkpoint)
  if (match)
    return {
      setup: { mode, arena, difficulty, teams } as Setup,
      match,
      aim: validAim(r.aim ?? {}) ? (r.aim as Aim) : undefined,
    }
}

export interface Ports {
  event: (v: BattleEvent) => void
  toast: (text: string) => void
  preview: (arc: Point[]) => void
  zoom: (v: boolean) => void
  sync: () => void
  end: (win: boolean, title: string, details: string) => void
}

export class Session {
  readonly match: Match
  private zoomed = false
  private aiTime = 0
  private nextShot?: Aim
  private wait = 0.8
  private hitStop = 0
  private tutorialAimed = false
  readonly aim: Pair<Aim> = [{ ...DEFAULT_AIM }, { ...DEFAULT_AIM }]
  get s() {
    return this.match.state
  }
  get activeAim() {
    return this.aim[this.s.active]
  }
  get cpu() {
    return this.s.active === 1 && ['Skirmish', 'Tempest'].includes(this.setup.mode)
  }
  get ready() {
    return this.s.phase === 'aim' && !this.cpu
  }
  get locked() {
    return rankOf(this.profile.stats.xp) < 1 && ['Skirmish', 'Tempest'].includes(this.setup.mode)
  }
  constructor(
    readonly setup: Setup,
    private profile: Profile,
    private app: HTMLElement,
    private out: Ports,
    match?: Match,
    aim?: Aim,
  ) {
    const [a, b] = setup.teams
    this.match =
      match ??
      new Match({
        forts: [a.fort, b.fort],
        units: [a.unit, b.unit],
        perks: [a.perk, b.perk],
        sandbox: setup.mode === 'Sandbox' || setup.mode === 'Training',
        windScale: arenas[setup.arena].wind,
      })
    if (aim) this.aim[this.s.active] = aim
  }
  start() {
    this.out.sync()
    this.repaint()
    this.save()
  }
  private save() {
    if (this.setup.test || this.s.phase !== 'aim') return
    const { mode, arena, difficulty, teams } = this.setup
    write(BATTLE, {
      mode,
      arena,
      difficulty,
      colors: teams.map((t) => t.color),
      checkpoint: this.match.checkpoint(),
      aim: this.activeAim,
    })
  }
  private hint() {
    if (this.zoomed && this.setup.mode !== 'Tempest' && !this.tutorialAimed)
      return 'Tap a block to line up a shot. The ring shows the impact point.'
    if (this.setup.mode === 'Training') {
      if (this.s.turn === 1)
        return this.tutorialAimed
          ? 'The ring marks impact. Press Fire to launch.'
          : 'Tap the gold star on the right fortress to aim, or adjust angle and power.'
      if (this.s.turn === 2) return 'Select Bomb and hit a support under the star. Falling blocks do damage.'
      return 'Keep hitting the star until its health reaches zero. Try a Bolt to pierce walls.'
    }
    if (this.setup.mode === 'Tempest') return 'Manual aim · Use the sliders to compensate for wind.'
    if (this.s.turn === 1)
      return this.setup.mode === 'Sandbox'
        ? 'Unlimited shots. Break the rival Crown to finish.'
        : 'Aim at the rival star. Tap a target or adjust the sliders.'
    return ''
  }
  private repaint() {
    const s = this.s
    this.app.dataset.phase = s.phase
    this.app.dataset.active = String(s.active)
    this.app.dataset.turn = String(s.turn)
    if (s.phase === 'over') {
      this.app.replaceChildren()
      return
    }
    const focus = document.activeElement as HTMLElement
    this.app.innerHTML = ui.hud(
      s,
      this.activeAim,
      this.setup.mode,
      this.cpu,
      this.locked,
      this.hint(),
      this.zoomed,
    )
    if (focus.dataset.act && this.ready)
      this.app
        .querySelector<HTMLElement>(
          '[data-act="' + focus.dataset.act + '"][data-value="' + (focus.dataset.value || '') + '"]',
        )
        ?.focus({ preventScroll: true })
    this.updateAim()
  }
  private updateAim() {
    const aim = this.activeAim
    this.out.preview(this.s.phase === 'aim' && (!this.cpu || this.nextShot) ? this.match.preview(aim) : [])
    for (const k of ['power', 'angle'] as const) {
      const range = document.getElementById(k) as HTMLInputElement | null
      if (!range) continue
      range.value = String(aim[k])
      range.style.setProperty(
        '--fill',
        ((aim[k] - Number(range.min)) / (Number(range.max) - Number(range.min))) * 100 + '%',
      )
      range.nextElementSibling!.textContent = Math.round(aim[k]) + (k === 'power' ? '%' : '°')
    }
    const hint = this.app.querySelector('.hint')
    if (this.tutorialAimed && hint) hint.textContent = this.hint()
  }
  adjust(k: 'angle' | 'power', value: number) {
    if (!this.ready) return
    const aim = this.activeAim
    aim[k] = Math.min(k === 'angle' ? 80 : 100, Math.max(k === 'angle' ? 5 : 10, value))
    this.tutorialAimed = true
    this.updateAim()
  }
  zoom() {
    if (!this.ready) return
    this.zoomed = !this.zoomed
    this.out.zoom(this.zoomed)
    this.repaint()
  }
  point(p: Point, high = false) {
    if (this.setup.mode === 'Tempest') return
    if (!this.ready) return
    const s = this.s
    if ((p.x - s.players[s.active].cannon.x) * (s.active ? -1 : 1) < 1) return
    this.aim[s.active] = aimAt(s, p, this.activeAim.ammo, high)
    this.tutorialAimed = true
    this.updateAim()
  }
  ammo(a: Ammo) {
    if (!this.ready) return
    if (this.locked && a === 'Bolt')
      return this.out.toast('Unlock Bolt at level 2. Finish training for 50 XP.')
    if (this.s.players[this.s.active].energy < COST[a])
      return this.out.toast('Need ' + COST[a] + ' energy. Gain one each turn.')
    this.activeAim.ammo = a
    this.out.toast(ui.ammoInfo[a])
    this.repaint()
  }
  skill() {
    if (!this.ready) return
    const unit = this.s.players[this.s.active].unit
    if (!this.match.ability())
      return this.out.toast(unit === 'Mage' ? 'Your Crown is at full health.' : 'Skill already used.')
    this.out.toast(crews[unit].info)
    this.out.sync()
    this.repaint()
    this.save()
  }
  fire() {
    if (this.ready) {
      this.save()
      this.zoomed = false
      this.out.zoom(false)
      if (this.match.fire(this.activeAim)) this.repaint()
      else this.out.toast('Choose an affordable shot.')
    }
  }
  private ended() {
    const { mode, difficulty, test } = this.setup
    const s = this.s
    const win = s.winner === 0
    const shots =
      mode === 'Local duel' || mode === 'Sandbox' || mode === 'Training' ? s.turn : Math.ceil(s.turn / 2)
    const { earned, unlock } = reward(this.profile.stats, mode, win, shots, difficulty)
    const label =
      mode === 'Training'
        ? 'Training complete'
        : mode === 'Local duel'
          ? 'Player ' + (s.winner! + 1) + ' wins'
          : mode === 'Sandbox'
            ? 'Crown shattered'
            : win
              ? 'Victory!'
              : 'Defeat'
    const details = [arenas[this.setup.arena].name, shots + ' shot' + (shots === 1 ? '' : 's')]
    if (earned) details.push('+' + earned + ' XP')
    if (!test) write(BATTLE, null)
    this.out.end(
      win || mode === 'Local duel',
      label,
      details.join(' · ') + unlock.map((u) => '<br>Unlocked ' + u.item).join(''),
    )
  }
  tick(dt: number) {
    const s = this.s
    if (s.phase === 'over') {
      if (this.wait > 0 && (this.wait -= dt) <= 0) this.ended()
      return
    }
    if (this.hitStop > 0) {
      this.hitStop -= dt
      return
    }
    if (this.cpu && s.phase === 'aim') {
      this.aiTime += dt
      if (!this.nextShot && this.aiTime > 0.42) {
        const plan = this.match.plan(this.setup.difficulty)
        if (plan.ability) this.match.ability()
        this.nextShot = this.aim[s.active] = plan
        this.out.sync()
        this.repaint()
      } else if (this.nextShot && this.aiTime > 1.35) {
        if (!this.match.fire(this.nextShot)) this.match.fire({ ...DEFAULT_AIM })
        this.aiTime = 0
        this.nextShot = undefined
        this.repaint()
      }
    }
    const before = s.phase
    if (before !== 'aim') this.match.step(dt)
    const events = this.match.events()
    if (s.phase === 'settling' || events.length) this.out.sync()
    for (const e of events) {
      if (e.type === 'impact' && !this.profile.settings.reduced) this.hitStop = 0.047
      this.out.event(e)
    }
    if (before !== s.phase) {
      if (s.phase === 'aim') {
        if (COST[this.activeAim.ammo] > s.players[s.active].energy) this.activeAim.ammo = 'Ball'
        this.save()
      }
      this.repaint()
    } else if (events.some((e) => e.type === 'damage')) this.repaint()
  }
}

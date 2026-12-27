import { icon, square } from '../ui'
import { weapons, type Level, type Point, type Weapon } from './types'
import { Mission } from './engine'
import { Stage } from './stage'
import type { AudioBus } from '../sound'
import { worlds } from './atlas'
import { type Progress, trailColor } from './progress'
import './play.css'

const tips: Record<Weapon, string> = {
  Ball: 'A clean hit breaks wood or stone.',
  Bomb: 'Wide blast. Keep clear of allies.',
  Bolt: 'Pierce up to three pieces.',
  Frost: 'Freeze a group. Smash for double damage.',
  Flare: 'Burn connected timber or melt ice.',
  Storm: 'Arc through nearby metal and machines.',
}
export const escapeText = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const picture = (w: Weapon) =>
  '<img alt="" src="./' + (['Ball', 'Bomb', 'Bolt'].includes(w) ? 'icons' : 'voyage') + '/' + w + '.png">'
export const stars = (n: number) =>
  '<div class="earned" aria-label="' +
  n +
  ' out of 3 stars">' +
  [1, 2, 3].map((k) => '<span class="' + (k <= n ? 'lit' : '') + '">' + icon('Star') + '</span>').join('') +
  '</div>'
export function brief(l: Level, p: Progress) {
  const record = p.records[l.id],
    m = new Mission(l)
  return `<div class="orders"><h2 id="heading">${l.name}</h2>${square('close', 'Close', 'X')}
 <b class="callout">${worlds[l.world]} · ${l.id} / ${l.kind}</b>
 ${l.kind === 'Boss' ? '<img class="orders-boss" alt="" src="./voyage/Boss' + l.world + '.png">' : ''}
 <p>${l.brief}</p><div class="manifest">${weapons
   .filter((w) => l.ammo[w])
   .map((w) => `<span>${picture(w)}${w} ×${l.ammo[w]}</span>`)
   .join('')}</div>
 <div class="contract">${icon('Star')} ${m.bonus}${record ? ' · Best ' + record.shots : ''}</div>
 ${record ? stars(record.stars) : ''}
 <button class="gold wide" data-act="sail" data-value="${l.id}">${icon('Play')} ${record ? 'Replay' : 'Start mission'}</button></div>`
}
const control = (act: string, label: string, value = '', attrs = '') =>
  `<button data-act="${act}" data-value="${value}" ${attrs}>${label}</button>`
export class Play {
  readonly mission: Mission
  private aim: Point = { x: 0, y: 3 }
  private weapon: Weapon
  private high = false
  private hold = true
  private clock = 0
  private inspect = false
  private slow = 0
  private outcome = 0
  private sent = false
  private get m() {
    return this.mission
  }
  private get canAim() {
    return this.m.phase === 'aim'
  }
  constructor(
    readonly level: Level,
    private el: HTMLElement,
    private stage: Stage,
    private sound: AudioBus,
    private progress: Progress,
    readonly draft: boolean,
    private end: (m: Mission) => void,
  ) {
    this.mission = new Mission(level, draft ? {} : progress.upgrades)
    this.weapon = weapons.find((w) => this.m.ammo[w])!
    this.stage.setup(this.m)
    this.sound.region(level.world, level.kind === 'Boss')
    this.hud()
  }
  point(x: number, y: number) {
    if (!this.canAim) return
    this.aim = this.stage.target(x, y)
  }
  action(act: string, v: string) {
    if (!this.canAim) return
    const m = this.m
    switch (act) {
      case 'load':
        if (m.ammo[v as Weapon]) this.weapon = v as Weapon
        break
      case 'loft':
        this.high = !this.high
        break
      case 'hold':
        this.hold = !this.hold
        break
      case 'inspect':
        this.inspect = !this.inspect
        break
      case 'fix':
        m.repair()
        break
      case 'screen':
        m.guard(v === 'high' ? 'high' : 'low')
        break
      case 'shoot':
        if (m.fire(this.weapon, this.aim, this.high)) this.inspect = false
        break
      default:
        return
    }
    this.hud()
  }
  key(e: KeyboardEvent) {
    if (!this.canAim) return
    if (e.key.startsWith('Arrow')) {
      const mag = e.shiftKey ? 0.05 : 0.25
      this.aim.x = Math.min(
        10,
        Math.max(-5, this.aim.x + mag * (Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft'))),
      )
      this.aim.y = Math.min(
        8,
        Math.max(0, this.aim.y + mag * (Number(e.key === 'ArrowUp') - Number(e.key === 'ArrowDown'))),
      )
    } else if (!e.repeat && e.code === 'Space' && !(e.target instanceof HTMLButtonElement))
      this.action('shoot', '')
    else if (!e.repeat && ['z', 'h', 't'].includes(e.key))
      this.action(e.key === 'z' ? 'inspect' : e.key === 'h' ? 'loft' : 'hold', '')
    else if (!e.repeat && /^[1-6]$/.test(e.key))
      this.action('load', weapons.filter((w) => this.level.ammo[w])[Number(e.key) - 1])
    else return
    e.preventDefault()
  }
  private hud() {
    const m = this.m,
      l = this.level,
      off = this.canAim ? '' : 'disabled',
      moving = l.waves.some((w) => w.some((p) => p.motion))
    const pressed = (yes: boolean) => off + ' aria-pressed="' + yes + '"'
    this.el.dataset.phase = m.phase
    this.el.dataset.shots = String(m.shots)
    this.el.dataset.mission = String(l.id)
    const old = document.activeElement as HTMLElement
    this.el.innerHTML = `<section class="sortie">
    <div class="status">
     ${square('leaveFlight', 'Pause mission', 'Pause')}
     <div class="orders-strip"><b>${this.draft ? 'Test' : l.id} · ${escapeText(l.name)}</b>
       <span role="status">${m.objective}</span></div>
     <div class="score-strip"><b>${icon('Star')} ${m.shots} / ${l.par}</b><span>${l.deadline ? 'Limit ' + l.deadline : 'Shots / par'}</span></div>
     ${square('inspect', this.inspect ? 'Show cannon' : 'Zoom in', this.inspect ? 'ZoomOut' : 'ScanSearch')}
    </div>
    <div class="helm">
    ${
      m.defending
        ? `<div class="guard-row"><b>♥ ${m.hp}/${m.maxHp}</b><span>${m.repairs} kit${m.repairs === 1 ? '' : 's'}</span>
    ${(['high', 'low'] as const).map((lane) => control('screen', (m.screen === lane ? '✓ ' : '') + 'Guard ' + lane, lane, m.canGuard ? '' : 'disabled')).join('')}
    ${control('fix', 'Repair +2', '', m.canRepair ? '' : 'disabled')}</div>`
        : ''
    }
    <div class="instruction">${!m.shots && l.id === 1 ? 'Tap a gold ring to aim, then fire.' : this.canAim && moving && this.hold && !m.shots && l.id === 5 ? 'Time is held. Aim along the scout’s path.' : this.canAim ? tips[this.weapon] : m.phase === 'won' ? 'Skyway clear!' : m.phase === 'lost' ? m.reason : 'Shots away!'}</div>
    <div class="magazine">
      <div class="shells">${weapons
        .filter((w) => l.ammo[w])
        .map((w) =>
          control(
            'load',
            picture(w) + '<span>' + w + ' ×' + m.ammo[w] + '</span>',
            w,
            m.ammo[w] ? pressed(this.weapon === w) : 'disabled',
          ),
        )
        .join('')}</div>
      <div class="triggers">
      ${control('loft', icon('ArrowUpRight') + (this.high ? 'High arc' : 'Low arc'), '', pressed(this.high))}
      ${moving ? control('hold', icon(this.hold ? 'Play' : 'Pause') + (this.hold ? 'Run time' : 'Hold time'), '', pressed(!this.hold)) : ''}
      <button class="gold" data-act="shoot" ${off}>${icon('Crosshair')} Fire</button></div>
    </div></div></section>`
    if (old.dataset.act && this.canAim)
      this.el
        .querySelector<HTMLElement>(
          `[data-act="${old.dataset.act}"][data-value="${old.dataset.value ?? ''}"]`,
        )
        ?.focus({ preventScroll: true })
  }
  tick(dt: number) {
    const m = this.m,
      phase = m.phase
    this.slow = Math.max(0, this.slow - dt)
    const step = this.slow && !this.stage.reduced ? dt * 0.48 : dt
    m.step(step, this.hold)
    this.clock -= dt
    if (this.clock <= 0) {
      this.sound.scenery(
        this.level.world,
        !!this.stage.reduced || (this.hold && this.canAim)
          ? false
          : m.pieces.some((p) => p.motion && !p.frozen),
        this.level.kind === 'Boss',
      )
      this.clock = 2.6 + Math.random() * 2.8
    }
    for (const cue of m.events()) {
      if (cue.type === 'fall' || cue.type === 'blast') this.slow = 0.23
      this.stage.event(cue)
      this.sound.cue(cue)
    }
    if (m.phase !== phase) {
      if (this.canAim && !m.ammo[this.weapon]) this.weapon = weapons.find((w) => m.ammo[w])!
      this.hud()
    }
    this.stage.draw(step, this.aim, this.weapon, this.high, this.inspect, trailColor(this.progress))
    if ((m.phase === 'won' || m.phase === 'lost') && !this.sent) {
      this.outcome += dt
      if (
        this.outcome >
        (this.stage.reduced ? 0.18 : this.level.kind === 'Boss' && m.phase === 'won' ? 1.65 : 0.8)
      ) {
        this.sent = true
        this.end(m)
      }
    }
  }
}

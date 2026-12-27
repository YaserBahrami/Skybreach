import {
  challenges,
  kinds,
  pieces,
  weapons,
  type Action,
  type Level,
  type PieceType,
  type Placement,
  type Weapon,
} from './types'
import { levels } from './levels'
import { validateLevel } from './validation'
import { replay } from './verify'
import { escapeText as esc } from './play'
import { worlds } from './atlas'
import { square } from '../ui'
import './author.css'

const pictures: Partial<Record<PieceType, string>> = {
  Ally: 'Friend',
  Turret: 'Sentry',
  Crown: 'Mark',
  Ice: 'Ice',
  Drone: 'Drone',
  Shield: 'Shield',
  Ship: 'Ship',
  Rope: 'Rope',
}
const icon = (type: PieceType) =>
  `<img alt="" draggable="false" src="./${pictures[type] ? 'voyage/' + pictures[type] : 'icons/' + type}.png">`
const options = (items: readonly string[], value: string) =>
  items.map((k) => `<option ${k === value ? 'selected' : ''}>${k}</option>`).join('')
const field = (label: string, key: string, val?: number, min = 0, max = 999, step = 1) =>
  `<label>${label}<input type="number" data-field="${key}" min="${min}" max="${max}" step="${step}" value="${val ?? ''}"></label>`
const button = (id: string, text: string, val = '', active = false) =>
  `<button data-tool="${id}" data-key="${val}" class="${active ? 'gold' : ''}">${text}</button>`
type Document = { level: Level; solution?: Action[] }
export function readDesign(data: unknown): Document {
  const doc =
    typeof data === 'object' && data && 'level' in data ? (data as Document) : { level: data as Level }
  const problem = validateLevel(doc.level)
  if (problem) throw new Error(problem)
  if (doc.solution !== undefined && replay(doc.level, doc.solution).stars !== 3)
    throw new Error('This replay does not earn all three stars.')
  return doc
}
export function removePiece(wave: Placement[], index: number) {
  wave.splice(index, 1)
  for (const p of wave)
    if (p.supports) p.supports = p.supports.filter((k) => k !== index).map((k) => (k > index ? k - 1 : k))
}

const labels = { Crown: 'Mark', Powder: 'Powder', Ally: 'Ally', Turret: 'Sentry' } as Partial<
  Record<PieceType, string>
>
/** Drafts and their proofs are deliberately independent of normal campaign progression. */
export class Author {
  private level = structuredClone(levels[0])
  private wave = 0
  private selected = -1
  private brush: PieceType = 'Wood'
  private linking = false
  private solution?: Action[]
  get verified() {
    return !!this.solution
  }
  private undo: Document[] = []
  private host!: HTMLElement
  private get list() {
    return this.level.waves[this.wave]
  }
  private get piece() {
    return this.list[this.selected]
  }
  constructor(
    private test: (l: Level) => void,
    private toast: (s: string) => void,
  ) {}
  private snapshot() {
    this.undo.push(structuredClone({ level: this.level, solution: this.solution }))
    if (this.undo.length > 45) this.undo.shift()
    this.solution = undefined
  }
  private open(doc: Document) {
    this.level = structuredClone(doc.level)
    this.solution = doc.solution
    this.selectWave(0)
  }
  private selectWave(i: number) {
    this.wave = i
    this.selected = -1
    this.linking = false
  }
  private grid() {
    const cells = Array.from(
      { length: 14 * 8 },
      (_, i) =>
        `<button data-tool="place" data-key="${i}" aria-label="Place at ${(i % 14) - 4}, ${7.5 - Math.floor(i / 14)}"></button>`,
    ).join('')
    const links = this.list
      .flatMap(
        (p) =>
          p.supports?.map((id) => {
            const s = this.list[id]
            return `<line x1="${p.x + 4.5}" x2="${s.x + 4.5}" y1="${8 - p.y}" y2="${8 - s.y}"/>`
          }) ?? [],
      )
      .join('')
    const entities = this.list
      .map(
        (p, i) =>
          `<button style="left:${((p.x + 4.5) / 14) * 100}%;top:${(8 - p.y) * 12.5}%" title="#${i + 1} ${p.type}" aria-label="Select ${p.type} ${i + 1}" data-tool="piece" data-key="${i}" class="draw-piece ${this.selected === i ? 'focus' : ''} ${p.target ? 'marked' : ''}">${icon(p.type)}<small>${i + 1}${p.motion ? ' ↔' : ''}</small></button>`,
      )
      .join('')
    return `<div class="draw-grid">${cells}<svg viewBox="0 0 14 8" preserveAspectRatio="none">${links}</svg>${entities}</div>`
  }
  private inspect() {
    const p = this.piece
    if (!p)
      return '<p>Choose a piece, then tap an empty square. Tap an existing piece to mark a target or connect supports.</p>'
    return `<div class="draw-fields"><b>#${this.selected + 1} ${p.type}</b>
   <label><input type="checkbox" data-field="target" ${p.target ? 'checked' : ''}> Target</label>
   ${field('X', 'x', p.x, -4, 9.5, 0.1)}${field('Y', 'y', p.y, 0.5, 7.5, 0.1)}${field('HP', 'pieceHp', p.hp, 1)}
   ${button('erase', 'Remove')}${button('link', this.linking ? 'Finish links' : 'Link supports', '', this.linking)}
   ${button('move', p.motion ? 'Stop motion' : 'Add motion')}
   </div>
   <p>${this.linking ? 'Tap other pieces to add or remove supports. ' : ''}Supported by ${p.supports?.length ? p.supports.map((k) => '#' + (k + 1)).join(', ') : 'a fixed anchor'}.</p>
   ${p.motion ? `<div class="draw-fields">${field('Travel X', 'dx', p.motion.dx, -7, 7, 0.1)}${field('Travel Y', 'dy', p.motion.dy, -7, 7, 0.1)}${field('Seconds', 'period', p.motion.period, 1, 60, 0.1)}${field('Phase', 'phase', p.motion.phase ?? 0, -100, 100, 0.1)}</div>` : ''}`
  }
  private status() {
    const bad = validateLevel(this.level)
    const el = this.host.querySelector<HTMLElement>('.draw-status')!
    el.textContent =
      bad ||
      (this.solution
        ? 'Verified · Three-star solution recorded'
        : 'Win a test with three stars to record a verified solution.')
    el.classList.toggle('bad', !!bad)
    this.host.querySelector<HTMLButtonElement>('[data-tool=run]')!.disabled = !!bad
    this.host.querySelector<HTMLButtonElement>('[data-tool=undo]')!.disabled = !this.undo.length
  }
  render(host: HTMLElement) {
    this.host = host
    const scroll = host.querySelector('.drawing')?.scrollTop ?? 0
    const l = this.level
    host.innerHTML = `<section class="drawing"><div class="draw-wrap">
  <div class="draw-tools">${square('workshop', 'Workshop', 'ChevronLeft')}<h2>Mission editor</h2>
  ${button('undo', 'Undo')}${button('run', 'Playtest', '', true)}</div>
  <div class="draw-columns"><div class="draw-area">
   <div class="draw-tools">${l.waves.map((_, i) => button('wave', 'Wave ' + (i + 1), String(i), i === this.wave)).join('')}${button('add', '+ Wave')}${button('drop', 'Delete wave')}</div>
   <div class="draw-board">${this.grid()}</div>
   <div class="draw-palette">${pieces.map((k) => button('brush', icon(k) + (labels[k] ?? k), k, k === this.brush)).join('')}</div>
   <div class="draw-inspect">${this.inspect()}</div>
  </div><aside>
   <label>Mission name<input data-field="name" maxlength="70" value="${esc(l.name)}"></label>
   <div class="draw-fields">${field('ID', 'id', l.id, 1, 999999)}
    <label>World<select data-field="world">${options(worlds, worlds[l.world])}</select></label>
    <label>Objective<select data-field="kind">${options(kinds, l.kind)}</select></label>
    <label>Extra star<select data-field="challenge">${options(['Default', ...challenges], l.challenge ?? 'Default')}</select></label></div>
   <label>Briefing<textarea data-field="brief" rows="3" maxlength="500">${esc(l.brief)}</textarea></label>
   <div class="draw-fields">${field('Par', 'par', l.par, 1)}${field('Turn limit', 'deadline', l.deadline, 1)}${field('Fort HP', 'hp', l.hp, 1)}</div>
   <h3>Ammunition</h3>
   <div class="draw-ammo">${weapons.map((w) => field(w, w, l.ammo[w] ?? 0, 0, 50)).join('')}</div>
   <p class="draw-status" role="status"></p>
   <label>Copy a campaign mission<select data-field="copy"><option value="">Select a template</option>${levels.map((item) => `<option value="${item.id}">${item.id} · ${item.name}</option>`).join('')}</select></label>
   <div class="draw-tools">${button('clear', 'New')}${button('import', 'Import JSON')}${button('export', 'Export JSON')}</div>
   <input hidden type="file" accept=".json,application/json">
   <p>Relay targets follow placement order. Blank health uses the default. Leave the turn limit blank for ammo only.</p>
  </aside></div></div></section>`
    const root = host.querySelector<HTMLElement>('.drawing')!
    root.scrollTop = scroll
    root.onclick = (e) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-tool]')
      if (el) this.act(el.dataset.tool!, el.dataset.key!)
    }
    root.onchange = (e) => this.change(e.target as HTMLInputElement)
    this.status()
  }
  private change(input: HTMLInputElement) {
    if (input.type === 'file') {
      const file = input.files?.[0]
      if (!file) return
      if (file.size > 500000) {
        this.toast('Choose a JSON file smaller than 500 KB.')
        return
      }
      void file
        .text()
        .then((raw) => {
          if (!input.isConnected) return
          const doc = readDesign(JSON.parse(raw))
          this.snapshot()
          this.open(doc)
          this.render(this.host)
        })
        .catch((e) => this.toast(e.message))
      input.value = ''
      return
    }
    const k = input.dataset.field,
      v = input.value,
      n = Number(v)
    if (!k || (k === 'copy' && !v)) return
    this.snapshot()
    const l = this.level,
      p = this.piece
    switch (k) {
      case 'copy':
        this.open({ level: levels.find((l) => l.id === n)! })
        this.render(this.host)
        return
      case 'name':
      case 'brief':
        l[k] = v
        break
      case 'kind':
        l.kind = v as Level['kind']
        break
      case 'challenge':
        l.challenge = v === 'Default' ? undefined : (v as Level['challenge'])
        break
      case 'world':
        l.world = worlds.indexOf(v)
        break
      case 'id':
      case 'par':
        l[k] = n
        break
      case 'deadline':
      case 'hp':
        l[k] = v ? n : undefined
        break
      case 'target':
        p.target = input.checked
        break
      case 'x':
      case 'y':
        p[k] = n
        break
      case 'pieceHp':
        p.hp = v ? n : undefined
        break
      case 'dx':
      case 'dy':
      case 'period':
      case 'phase':
        p.motion![k] = n
        break
      default:
        if (weapons.includes(k as Weapon)) l.ammo[k as Weapon] = n
    }
    if (['x', 'y', 'target'].includes(k)) this.host.querySelector('.draw-board')!.innerHTML = this.grid()
    this.status()
  }
  private act(action: string, v: string) {
    const i = Number(v),
      l = this.level,
      p = this.piece
    switch (action) {
      case 'wave':
        this.selectWave(i)
        break
      case 'add':
        if (l.waves.length === 8) return
        this.snapshot()
        l.waves.push([])
        this.selectWave(l.waves.length - 1)
        break
      case 'drop':
        if (l.waves.length === 1) return
        this.snapshot()
        l.waves.splice(this.wave, 1)
        this.selectWave(0)
        break
      case 'brush':
        this.brush = v as PieceType
        this.linking = false
        break
      case 'link':
        this.linking = !this.linking
        break
      case 'piece':
        if (this.linking && i !== this.selected) {
          this.snapshot()
          const s = p.supports ?? []
          p.supports = s.includes(i) ? s.filter((k) => k !== i) : [...s, i]
        } else {
          this.linking = false
          this.selected = i
        }
        break
      case 'place': {
        if (this.linking || this.list.length >= 64) return
        this.snapshot()
        const x = (i % 14) - 4,
          y = 7.5 - Math.floor(i / 14)
        const below = this.list.findIndex((p) => p.x === x && p.y === y - 1 && !p.motion)
        this.list.push({
          type: this.brush,
          x,
          y,
          target: this.brush === 'Crown',
          supports: below < 0 ? [] : [below],
        })
        this.selected = this.list.length - 1
        break
      }
      case 'erase':
        this.snapshot()
        removePiece(this.list, this.selected)
        this.selected = -1
        this.linking = false
        break
      case 'move':
        this.snapshot()
        p.motion = p.motion ? undefined : { dx: 1, dy: 0, period: 5 }
        break
      case 'undo':
        if (this.undo.length) this.open(this.undo.pop()!)
        break
      case 'clear':
        this.snapshot()
        this.open({
          level: {
            id: levels.length + 1,
            world: l.world,
            name: 'New crossing',
            kind: 'Precision',
            brief: 'Break the marked targets.',
            waves: [[]],
            par: 1,
            ammo: { Ball: 3 },
          },
        })
        break
      case 'run':
        if (!validateLevel(l)) this.test(structuredClone(l))
        return
      case 'import':
        this.host.querySelector<HTMLInputElement>('input[type=file]')!.click()
        return
      case 'export': {
        const bad = validateLevel(l)
        if (bad) {
          this.toast(bad)
          return
        }
        const a = document.createElement('a')
        a.href = URL.createObjectURL(
          new Blob([JSON.stringify({ level: l, solution: this.solution }, null, 2)], {
            type: 'application/json',
          }),
        )
        a.download = 'skybreach-' + l.id + (this.solution ? '-verified' : '-draft') + '.json'
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 2000)
        return
      }
    }
    this.render(this.host)
  }
  record(history: Action[]) {
    if (replay(this.level, history).stars === 3) this.solution = structuredClone(history)
  }
}

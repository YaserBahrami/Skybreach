import { type Fort, type Tile, type Side, defaultFort, validateFort, MAX_HEIGHT, MAX_TILES } from './game'
import { type Profile, rankOf } from './profile'

/** Edit a draft. Every successful operation has one undo entry, including moving the Crown. */
export class Blueprint {
  tile: Tile | 'Erase' = 'Wall'
  stack: Fort[] = []
  fort: Fort
  private preset = 0
  constructor(
    private p: Profile,
    readonly side: Side,
  ) {
    this.fort = structuredClone(p.teams[side].fort)
  }
  private apply(next: Fort) {
    const error = validateFort(next)
    if (error) return error
    if (JSON.stringify(next) === JSON.stringify(this.fort)) return ''
    if (this.stack.length >= 80) this.stack.shift()
    this.stack.push(this.fort)
    this.fort = next
    return ''
  }
  place(x: number, y: number) {
    const next = structuredClone(this.fort)
    const col = next[x]
    if (this.tile === 'Erase') {
      if (!col[y]) return 'Pick a block to remove.'
      if (col[y] === 'Crown') return 'Use Crown to move your star.'
      col.splice(y, 1)
    } else {
      if (this.tile === 'Crown') {
        for (const c of next) {
          const i = c.indexOf('Crown')
          if (i >= 0) c[i] = 'Wall'
        }
      } else if (col[y] === 'Crown') return 'Use Crown to move your star.'
      if (!col[y] && next.flat().length >= MAX_TILES) return 'Remove a block to make room.'
      col[Math.min(y, col.length, MAX_HEIGHT - 1)] = this.tile
    }
    return this.apply(next)
  }
  undo() {
    this.fort = this.stack.pop() ?? this.fort
  }
  cycle() {
    const next = defaultFort((this.preset = (this.preset + 1) % 3))
    this.apply(next.map((col) => col.map((t) => (t === 'Armor' && rankOf(this.p.stats.xp) < 2 ? 'Wall' : t))))
  }
}

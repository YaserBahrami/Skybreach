import type { Block, Fort, Pair, Point, Side, Tile } from './types'

export const TILES = ['Wall', 'Wood', 'Turret', 'Armor', 'Powder', 'Crown'] as const
export const MAX_HEIGHT = 5
export const MAX_TILES = 24
export const MAX_ARMOR = 6
export const TILE_HP = { Wall: 85, Wood: 44, Turret: 77, Armor: 136, Powder: 22, Crown: 140 }
export const SIDES = [0, 1] as const
export const direction = (side: Side) => (side === 0 ? 1 : -1)
export const center = (side: Side) => -10 * direction(side)

const forts: Fort[] = [
  [
    ['Wall', 'Turret', 'Turret', 'Turret'],
    ['Wall', 'Wood'],
    ['Wall', 'Wall', 'Turret', 'Turret', 'Turret'],
    ['Wall', 'Wall', 'Crown'],
    ['Wall', 'Wood', 'Powder'],
    ['Wall', 'Turret', 'Turret'],
    ['Wood', 'Wall'],
  ],
  [
    ['Wall', 'Turret', 'Turret'],
    ['Wall', 'Wall', 'Turret', 'Turret', 'Turret'],
    ['Armor', 'Wall', 'Crown'],
    ['Wood', 'Wood'],
    ['Wall', 'Powder', 'Turret', 'Turret'],
    ['Wall', 'Wall'],
    ['Wood', 'Wall', 'Wood'],
  ],
  [
    ['Wall', 'Turret', 'Turret', 'Turret'],
    ['Wood', 'Wall', 'Wall'],
    ['Wall', 'Wood'],
    ['Armor', 'Wall', 'Crown', 'Turret', 'Turret'],
    ['Wall', 'Wall', 'Wood'],
    ['Armor', 'Wall', 'Turret', 'Turret'],
    ['Wall', 'Wall'],
  ],
]

export function defaultFort(index = 0): Fort {
  return (forts[index] ?? forts[0]).map((column) => [...column])
}

export function validateFort(fort: unknown): string | null {
  if (!Array.isArray(fort) || fort.length !== 7) return 'A fortress spans seven columns.'
  let crowns = 0,
    armor = 0,
    count = 0
  for (const column of fort) {
    if (!Array.isArray(column)) return 'Invalid column.'
    if (column.length > MAX_HEIGHT) return 'Build up to five blocks high.'
    for (const tile of column) {
      if (!TILES.includes(tile)) return 'Unknown block.'
      count++
      if (tile === 'Crown') crowns++
      if (tile === 'Armor') armor++
    }
  }
  if (count > MAX_TILES) return 'Use up to 24 blocks.'
  if (crowns !== 1) return 'Place exactly one Crown.'
  if (armor > MAX_ARMOR) return `Use up to ${MAX_ARMOR} Armor blocks.`
  return null
}

/** Tops are fixtures. Only modules that are still standing can carry a fixture or gun. */
export function station(blocks: Block[], side: Side): Point {
  const front = center(side) + direction(side) * 3
  const tops = new Map<number, Block>()
  for (const block of blocks) {
    if (block.side !== side || block.falling) continue
    block.top = null
    if ((tops.get(block.x)?.y ?? 0) < block.y) tops.set(block.x, block)
  }
  for (const block of tops.values()) {
    if (block.x !== front && block.tile !== 'Crown' && block.tile !== 'Powder') {
      block.top = block.tile === 'Turret' ? 'Roof' : 'Parapet'
    }
  }
  return { x: front, y: (tops.get(front)?.y ?? -0.5) + 0.9 }
}

export function layout(forts: Pair<Fort>): Block[] {
  const blocks: Block[] = []
  for (const side of SIDES) {
    forts[side].forEach((column, index) =>
      column.forEach((tile, row) => {
        blocks.push({
          id: blocks.length,
          side,
          tile,
          x: center(side) + direction(side) * (index - 3),
          y: row + 0.5,
          z: 0,
          rotation: 0,
          maxHp: TILE_HP[tile],
          hp: TILE_HP[tile],
          top: null,
          falling: false,
        })
      }),
    )
    station(blocks, side)
  }
  return blocks
}

export const weapons = ['Ball', 'Bomb', 'Bolt', 'Frost', 'Flare', 'Storm'] as const
export type Weapon = (typeof weapons)[number]
export type Upgrades = Partial<Record<Weapon | 'crew' | 'fort', number>>
export type Ammo = Partial<Record<Weapon, number>>
export const kinds = [
  'Precision',
  'Collapse',
  'Rescue',
  'Hunt',
  'Defense',
  'Chain',
  'Escort',
  'Relay',
  'Boss',
  'Demolition',
  'Avalanche',
  'Kindle',
] as const
export type Kind = (typeof kinds)[number]
export const challenges = ['Unscathed', 'No repairs', 'No bombs', 'No misses'] as const
export const pieces = [
  'Wood',
  'Wall',
  'Armor',
  'Powder',
  'Crown',
  'Turret',
  'Ice',
  'Ally',
  'Ship',
  'Drone',
  'Shield',
  'Rope',
] as const
export type PieceType = (typeof pieces)[number]
export interface Point {
  x: number
  y: number
}
export const cannon: Point = { x: -8, y: 2.4 }
export interface Motion {
  dx: number
  dy: number
  period: number // seconds. Horizontal sine; vertical cosine. Set both amplitudes for orbits.
  phase?: number // radians
}
export interface Placement extends Point {
  type: PieceType
  target?: boolean // Mission objective. Destroy all per wave. Relay uses array order.
  motion?: Motion
  // Indices into THIS wave. A piece will fall when the last of its supports fails.
  supports?: number[]
  hp?: number
}
export interface Level {
  id: number
  world: number
  name: string
  kind: Kind
  brief: string
  par: number
  ammo: Ammo
  waves: Placement[][]
  hp?: number // fort (or escort hull) health
  deadline?: number // lose after this many shots if unfinished
  challenge?: (typeof challenges)[number]
}
export interface Piece extends Point {
  id: number
  type: PieceType
  target: boolean
  active: boolean
  motion?: Motion
  supports: number[]
  origin: Point
  hp: number
  maxHp: number
  rotation: number
  frozen: boolean
  falling: boolean
  burning: boolean
}
export interface Shot extends Point {
  rotation: number
  weapon: Weapon
}
export interface Cue extends Point {
  type:
    | 'launch'
    | 'impact'
    | 'miss'
    | 'blast'
    | 'break'
    | 'fall'
    | 'freeze'
    | 'fire'
    | 'arc'
    | 'attack'
    | 'repair'
    | 'wave'
    | 'win'
    | 'loss'
    | 'shield'
  weapon?: Weapon
  piece?: PieceType
  to?: Point
  amount?: number
}
export interface Action extends Point {
  weapon: Weapon
  high?: boolean
  wait?: number // aim ticks at 60Hz
  repair?: boolean
  guard?: Lane
}
export type Phase = 'aim' | 'flight' | 'settling' | 'won' | 'lost'
export type Lane = 'high' | 'low'
export interface Threat {
  id: number
  lane: Lane
  damage: number
}

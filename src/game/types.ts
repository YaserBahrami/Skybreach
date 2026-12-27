export type Side = 0 | 1
export type Pair<T> = [T, T]
export type Tile = 'Wall' | 'Wood' | 'Armor' | 'Powder' | 'Turret' | 'Crown'
/** Seven columns, BACK to FRONT for either player. Each column goes bottom to top. */
export type Fort = Tile[][]
export type Unit = 'Knight' | 'Ranger' | 'Mage'
export type Ammo = 'Ball' | 'Bomb' | 'Bolt'
export type Difficulty = 'Easy' | 'Normal' | 'Hard'
export type Perk = 'Plating' | 'Capacitor' | 'None'
export interface MatchOptions {
  forts: Pair<Fort>
  units: Pair<Unit>
  perks?: Pair<Perk> // +20 Crown HP or +1 starting energy
  sandbox?: boolean // infinite energy, only player one acts
  windScale?: number // 0 calm, 1 standard, 2 strong
  seed?: number
}
export interface Point {
  x: number
  y: number
}
export interface Aim {
  angle: number
  power: number
  ammo: Ammo
} // 5..80 degrees from horizontal, power 10..100
export interface Plan extends Aim {
  ability: boolean
}
export interface Block extends Point {
  id: number
  side: Side
  tile: Tile
  hp: number
  maxHp: number
  top: 'Roof' | 'Parapet' | null
  z: number
  rotation: number // radians about Z
  falling: boolean
}
export interface Player {
  unit: Unit
  cannon: Point // rotation pivot, unit can stand .9 behind
  hp: number // Crown health
  maxHp: number
  energy: number // 0..5, starts at 2. Gain 1 per new turn and per Powder lost.
  shield: boolean
  precision: boolean
  abilityReady: boolean // once per match
}
export interface Shot extends Point {
  ammo: Ammo
  rotation: number
}
export interface State {
  turn: number // counts shots starting at 1
  active: Side
  wind: number // signed world units/s² toward +X
  phase: 'aim' | 'flight' | 'settling' | 'over'
  blocks: Block[]
  players: Pair<Player>
  projectile: Shot | null
  winner: Side | null
}
type EventType<T extends string> = { [K in T]: { type: K } }[T]
export type BattleEvent = Point & { side: Side } & (
    | (EventType<'launch' | 'impact' | 'miss'> & { ammo: Ammo })
    | (EventType<'break' | 'fall'> & { tile: Tile })
    | EventType<'powder' | 'shield' | 'turn' | 'win'>
    | { type: 'damage'; amount: number } // Crown
    | { type: 'ability'; unit: Unit }
  )
export interface Battle {
  readonly state: State // live, read only, no WASM types
  step(seconds: number): void // accumulates and consumes fixed steps
  events(): BattleEvent[] // drains queue
  preview(aim: Aim): Point[]
  fire(aim: Aim): boolean
  ability(): boolean // Knight halves incoming damage next shot, Ranger ignores wind and +50% damage, Mage restores 35 Crown HP
  plan(difficulty: Difficulty): Plan // AI for current side. call ability() if indicated, then fire(plan)
  checkpoint(): Checkpoint | null
  dispose(): void
}

/** Safe to JSON-encode between turns. No rigid-body handles or scene references. */
export interface Checkpoint {
  version: 1
  options: MatchOptions
  state: State
  rng: number
}

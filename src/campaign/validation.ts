import { challenges, kinds, pieces, weapons, type Level, type Placement, type Weapon } from './types'

const number = (n: number, min: number, max: number) => Number.isFinite(n) && min <= n && n <= max
const integer = (n: number, min: number, max: number) => Number.isInteger(n) && number(n, min, max)
const line = (s: string, max: number) =>
  typeof s === 'string' && s.trim().length > 0 && s.length <= max && !/[<>]/.test(s)

function invalidPiece(p: Placement, wave: Placement[], id: number) {
  if (!p || !pieces.includes(p.type)) return 'Unknown piece.'
  if (!number(p.x, -4, 9.5) || !number(p.y, 0.5, 7.5))
    return 'Keep centers between −4 and 9.5 across, 0.5 and 7.5 up.'
  if (p.target !== undefined && typeof p.target !== 'boolean') return 'Target must be true or false.'
  if (p.target && p.type === 'Ally') return 'Protect allies. They cannot be targets.'
  if (p.hp !== undefined && !integer(p.hp, 1, 999)) return 'Health must be 1–999.'
  if (p.motion !== undefined) {
    if (!p.motion) return 'Invalid motion.'
    const { dx, dy, period, phase } = p.motion
    if (
      !number(dx, -7, 7) ||
      !number(dy, -7, 7) ||
      !number(period, 1, 60) ||
      (phase !== undefined && !Number.isFinite(phase))
    )
      return 'Use motion amplitudes up to 7 and a period of 1–60 seconds.'
    if (
      p.x - Math.abs(dx) < -4 ||
      p.x + Math.abs(dx) > 9.5 ||
      p.y - Math.abs(dy) < 0.5 ||
      p.y + Math.abs(dy) > 7.5
    )
      return 'Motion leaves the play area. Move the piece or shorten its path.'
  } else if (
    wave.slice(0, id).some((q) => !q.motion && Math.abs(q.x - p.x) < 0.95 && Math.abs(q.y - p.y) < 0.95)
  )
    return 'Static pieces overlap.'
  if (
    p.supports !== undefined &&
    (!Array.isArray(p.supports) ||
      p.supports.length > wave.length ||
      p.supports.some((i) => !integer(i, 0, wave.length - 1) || i === id) ||
      new Set(p.supports).size !== p.supports.length)
  )
    return 'Invalid support. Use distinct indices of other pieces in this wave.'
  return null
}

function cyclic(wave: Placement[]) {
  const pending = new Set<number>()
  const seen = new Set<number>()
  function visit(i: number): boolean {
    if (seen.has(i)) return false
    if (pending.has(i)) return true
    pending.add(i)
    if (wave[i].supports?.some(visit)) return true
    pending.delete(i)
    seen.add(i)
    return false
  }
  return wave.some((_, i) => visit(i))
}

/** Cheap rejection before creating a simulation. A successful, bounded replay is
 * the constructive proof for geometry, shot budgets and moving target timing. */
export function validateLevel(raw: unknown): string | null {
  if (!raw || typeof raw !== 'object') return 'Expected a level object.'
  const l = raw as Level
  if (!integer(l.id, 1, 999999) || !integer(l.world, 0, 4))
    return 'Choose a positive mission number and a world.'
  if (!line(l.name, 70) || !line(l.brief, 500))
    return 'A name (1–70 characters) and briefing (1–500) are required. Avoid angle brackets.'
  if (!kinds.includes(l.kind)) return 'Choose an objective.'
  if (l.challenge !== undefined && !challenges.includes(l.challenge)) return 'Choose a valid challenge.'
  if (l.hp !== undefined && !integer(l.hp, 1, 999)) return 'Health must be 1–999.'
  if (
    !l.ammo ||
    typeof l.ammo !== 'object' ||
    Array.isArray(l.ammo) ||
    Object.entries(l.ammo).some(([k, v]) => !weapons.includes(k as Weapon) || !integer(v, 0, 50))
  )
    return 'Assign 0–50 shots per weapon.'
  const shots = Object.values(l.ammo).reduce((a, b) => a + b, 0)
  if (!shots) return 'Give the player some ammunition.'
  if (!Array.isArray(l.waves) || !integer(l.waves.length, 1, 8)) return 'Use 1–8 waves.'
  if (!integer(l.par, l.waves.length, shots))
    return 'Par needs at least one shot per wave and cannot exceed available ammunition.'
  if (l.deadline !== undefined && !integer(l.deadline, l.par, 999)) return 'The turn limit must allow par.'
  for (const [w, wave] of l.waves.entries()) {
    const label = 'Wave ' + (w + 1) + ' · '
    if (!Array.isArray(wave) || !integer(wave.length, 1, 64)) return label + 'Place 1–64 pieces.'
    for (const [i, p] of wave.entries()) {
      const bad = invalidPiece(p, wave, i)
      if (bad) return label + 'Piece ' + (i + 1) + ' · ' + bad
    }
    if (cyclic(wave)) return label + 'Supports form a cycle.'
    const targets = wave.filter((p) => p.target)
    if (!targets.length && l.kind !== 'Demolition') return label + 'Mark at least one target.'
    const ally = wave.some((p) => p.type === 'Ally')
    if (['Rescue', 'Escort'].includes(l.kind) && !ally) return label + 'Place an ally to protect.'
    if (l.kind === 'Demolition' && ally) return label + 'All pieces must fall. Remove allies.'
    if (l.kind === 'Collapse' && targets.some((p) => !p.supports?.length))
      return label + 'Link each mark to a destructible support.'
    if (l.kind === 'Chain' && !wave.some((p) => p.type === 'Powder' && !p.target))
      return label + 'Add a powder keg to start the chain.'
    if (
      l.kind === 'Avalanche' &&
      (!wave.some((p) => !p.target && p.supports?.length) || targets.some((p) => p.supports?.length))
    )
      return label + 'Hang blocks over fixed marks to crush them.'
    if (
      l.kind === 'Kindle' &&
      (!l.ammo.Flare ||
        !wave.some((p) => !p.target && ['Wood', 'Rope'].includes(p.type)) ||
        targets.some((p) => p.supports?.length || !['Wood', 'Rope'].includes(p.type)))
    )
      return label + 'Add Flare ammo and unmarked kindling. Mark fixed wood or rope.'
    if (l.kind === 'Relay' && wave.some((p) => p.type === 'Shield'))
      return label + 'Remove shields from ordered relays.'
  }
  return null
}

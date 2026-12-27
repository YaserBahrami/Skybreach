import { Mission } from './engine'
import { weapons, type Action, type Level, type Upgrades } from './types'

/** Replays only player actions. Hold aim time and consume exact fixed steps so the
 * next input arrives on the first available tick, independent of display refresh. */
export function replay(level: Level, actions: Action[], upgrades: Upgrades = {}): Mission {
  const m = new Mission(level, upgrades)
  if (!Array.isArray(actions) || actions.length > 300) throw new Error('Invalid action list')
  for (const a of actions) {
    if (
      !a ||
      !weapons.includes(a.weapon) ||
      !Number.isFinite(a.x) ||
      !Number.isFinite(a.y) ||
      a.x < -5 ||
      a.x > 10 ||
      a.y < 0 ||
      a.y > 8 ||
      (a.high !== undefined && typeof a.high !== 'boolean') ||
      (a.repair !== undefined && typeof a.repair !== 'boolean') ||
      (a.guard !== undefined && a.guard !== 'low' && a.guard !== 'high')
    )
      throw new Error('Invalid action')
    if (m.phase !== 'aim') throw new Error('Action after mission end')
    if (a.wait !== undefined) {
      if (!Number.isSafeInteger(a.wait) || a.wait < 0 || a.wait > 60 * 600) throw new Error('Invalid wait')
      m.step(a.wait / 60)
    }
    if (a.guard && !m.guard(a.guard)) throw new Error('Invalid screen')
    if (a.repair && !m.repair()) throw new Error('No repair possible')
    if (!m.fire(a.weapon, a, a.high)) throw new Error('Invalid shot')
    for (let t = 0; t < 1200 && ['flight', 'settling'].includes(m.phase); t++) {
      m.step(1 / 60)
    }
    if (['flight', 'settling'].includes(m.phase)) throw new Error('Shot never settled')
  }
  return m
}

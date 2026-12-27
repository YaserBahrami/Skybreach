import type { Action, Weapon } from './types'

function shot(x: number, y: number, weapon: Weapon = 'Ball', high = false, wait = 0): Action {
  return { x, y, weapon, high, wait }
}

/** Cursor positions and shot decisions for the same public commands as the browser. */
export const solutions: Record<number, Action[]> = {
  1: [shot(1, 1.5), shot(6, 3.5)],
  2: [shot(0, 0.5), shot(6, 0.5)],
  3: [shot(1, 2.5), shot(6, 4.5)],
  4: [shot(0, 1.5)],
  5: [shot(2.2, 4), shot(5.6, 2.5, 'Bolt')],

  6: [shot(7, 1.5, 'Ball', true), shot(-1, 3.5), shot(3, 2.5)],
  7: [{ ...shot(0, 1.5), guard: 'high' }, shot(6, 3.5), shot(3, 2.5, 'Bomb')],
  8: [
    { ...shot(2, 1.5), guard: 'low' },
    shot(7, 1.5, 'Ball', true),
    shot(3, 4.5),
    shot(6.5, 4.5),
    shot(5, 3.5, 'Bolt'),
  ],

  9: [shot(-0.5, 1, 'Storm')],
  10: [shot(0.6, 1.5), shot(5.9, 4.5), shot(6.1, 1.55, 'Bolt')],
  11: [shot(0, 5.5), shot(6, 0.5)],
  12: [shot(3, 1, 'Storm'), { ...shot(0, 2.5), guard: 'high' }, shot(7, 3.5)],
  13: [shot(-0.5, 5.5), shot(5, 0.5, 'Bolt')],
  14: [shot(-2, 1, 'Storm'), shot(8, 1.5, 'Ball', true)],
  15: [shot(3, 5.5), shot(1, 1.3), shot(7, 4.5, 'Ball', true), shot(6, 1, 'Bolt')],
  16: [
    shot(2, 1.5, 'Storm'),
    shot(2.5, 4.5),
    shot(7.5, 4.5),
    { ...shot(3, 2), guard: 'high' },
    shot(7, 2, 'Bolt'),
  ],

  17: [shot(3, 0.5, 'Frost'), shot(3, 0.5)],
  18: [shot(1, 6.5)],
  19: [shot(0, 3.5), shot(7, 1.5, 'Ball', true), shot(6, 7.5)],
  20: [
    shot(2, 4.5, 'Frost'),
    shot(2, 4.5),
    shot(3, 4.5),
    { ...shot(-1, 1.5), guard: 'low' },
    shot(6, 1.5, 'Ball', true),
  ],
  21: [shot(-0.5, 6.5), shot(5, 4.5)],
  22: [
    shot(3, 2.5),
    shot(5.7, 3.2, 'Frost'),
    shot(5.7, 3.2),
    { ...shot(0, 3.5), guard: 'high' },
    shot(8, 4.5, 'Ball', true),
  ],
  23: [shot(1, 6, 'Bolt'), shot(4, 4.5)],
  24: [
    shot(3, 4.5),
    shot(2, 2, 'Frost'),
    { ...shot(8, 2, 'Ball', true), guard: 'low' },
    shot(2, 2),
    shot(5, 4, 'Bolt'),
    shot(5, 4, 'Bolt'),
  ],

  25: [shot(-2, 2.5, 'Flare')],
  26: [shot(6, 1.5, 'Frost', true), shot(-2, 1.5, 'Flare')],
  27: [shot(-2, 0.5, 'Flare'), shot(7, 6.5)],
  28: [shot(-2, 6.5, 'Flare'), shot(8, 0.5, 'Frost'), shot(8, 0.5)],
  29: [shot(0, 1.5, 'Flare'), shot(4, 3.5, 'Bolt'), { ...shot(1, 1.5), guard: 'high' }, shot(4.9, 4.5)],
  30: [
    shot(2, 3.5, 'Frost', true),
    shot(0, 2.5, 'Flare'),
    { ...shot(8, 5.5), guard: 'low' },
    shot(0, 1.5),
    shot(7, 1.5, 'Ball', true),
  ],
  31: [shot(4, 2.5, 'Frost', true), shot(-2, 2.5, 'Flare'), shot(8, 5.5, 'Flare', true)],
  32: [
    shot(2, 5, 'Flare'),
    shot(2, 3.5, 'Frost'),
    { ...shot(2, 3.5), guard: 'low' },
    shot(7, 1.5, 'Ball', true),
    shot(5.5, 3.6, 'Bolt'),
    shot(5.5, 2.5, 'Bolt'),
  ],

  33: [shot(1.9, 6), shot(5, 1.5, 'Bolt'), shot(8, 5.5, 'Ball', true)],
  34: [shot(5.2, 6.5), shot(3.8, 1.3), shot(3, 6.5), shot(4, 4, 'Bolt')],
  35: [shot(2, 7, 'Bolt'), shot(7, 4.5, 'Flare', true)],
  36: [
    { ...shot(2, 1.5), guard: 'high' },
    shot(1, 4.5),
    shot(6, 4.5),
    shot(1.5, 2.5, 'Storm'),
    shot(4, 2.5, 'Bomb'),
  ],
  37: [shot(4, 7), shot(6.4, 4.5, 'Frost'), shot(6.4, 4.5), shot(8, 1.12, 'Bolt')],
  38: [shot(0, 6.5, 'Frost'), shot(0, 6.5), shot(7, 6.5, 'Ball', true)],
  39: [
    shot(3, 4, 'Flare'),
    shot(4, 4.5, 'Frost'),
    shot(4, 4.5),
    shot(5, 4.5),
    { ...shot(-0.6, 2.25), guard: 'high' },
    shot(7, 4, 'Bolt'),
  ],
  40: [
    { ...shot(2, 3), guard: 'high' },
    shot(4, 1.5),
    shot(7, 4.5),
    shot(3.25, 3, 'Storm'),
    shot(3.5, 1.1),
    shot(5, 3, 'Frost'),
    shot(5, 3),
    shot(5, 3),
  ],
}

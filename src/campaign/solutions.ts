import type { Action, Weapon } from './types'

function shot(x:number,y:number,weapon:Weapon='Ball',high=false,wait=0):Action {
  return {x,y,weapon,high,wait}
}

/** Cursor positions and shot decisions for the same public commands as the browser. */
export const solutions:Record<number,Action[]>={
  1:[shot(1,1.5),shot(6,3.5)],
  2:[shot(0,0.5),shot(6,0.5)],
  3:[shot(1,2.5),shot(6,4.5)],
  4:[shot(0,1.5)],
  5:[shot(2.2,4),shot(5.6,2.5,'Bolt')],

  6:[shot(7,1.5,'Ball',true),shot(-1,3.5),shot(3,2.5)],
  7:[{...shot(0,1.5),guard:'high'},shot(6,3.5),shot(3,2.5,'Bomb')],
  8:[{...shot(2,1.5),guard:'low'},shot(7,1.5,'Ball',true),shot(3,4.5),shot(6.5,4.5),shot(5,3.5,'Bolt')],
}

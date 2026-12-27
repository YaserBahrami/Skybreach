import { expect, test } from 'vitest'
import { levels } from './levels'
import { solutions } from './solutions'
import { replay } from './verify'
import { validateLevel } from "./validation"

test.each(levels)('$id · $name can earn three stars without upgrades',(level)=>{
  expect(validateLevel(level)).toBeNull()
  const m=replay(level,solutions[level.id])
  if(m.stars!==3)console.log(m.reason,m.events(),m.pieces)
  expect(m.phase).toBe('won')
  expect(m.stars).toBe(3)
})

import { Mission } from './engine'
import type { Action, Level } from './types'

const miss:Action={weapon:'Ball',x:-4,y:0}
test('ballistic dots agree with the eventual moving contact at several frame rates',()=>{
  const inputs = solutions[5]
  for(const hz of [15,29,60,144]) {
    const m = new Mission(levels[4])
    for(const action of inputs) {
      const end=m.preview(action.weapon,action,action.high).at(-1)!
      expect(m.fire(action.weapon,action,action.high)).toBe(true)
      expect(m.fire(action.weapon,action)).toBe(false)
      for(let i=0;i<hz*8&&['flight','settling'].includes(m.phase);i++)m.step(1/hz,true)
      const hit=m.events().find(e=>e.type==='impact')!
      expect(hit.x).toBeCloseTo(end.x)
      expect(hit.y).toBeCloseTo(end.y)
      expect(m.shot).toBeNull()
    }
    expect(m.phase).toBe('won')
    expect(m.fire('Ball',miss)).toBe(false)
    expect(replay(m.level,m.history).stars).toBe(m.stars)
  }
})

test('hold stops the motion clock without changing the trajectory',()=>{
  const m=new Mission(levels[4])
  const start=m.pieces[0].x
  m.step(2,true)
  expect(m.pieces[0].x).toBe(start)
  m.step(1.5)
  expect(m.pieces[0].x).not.toBe(start)
  m.fire('Ball',miss)
  m.step(3,true)
  expect(m.phase).toBe('aim')
  expect(m.history[0].wait).toBe(90)
  expect(replay(m.level,m.history).pieces).toEqual(m.pieces)
})

test('stars, strict deadlines and ammunition exhaustion are evaluated after damage',()=>{
  for(let n=0;n<=2;n++){
    const m=replay(levels[0],[...Array(n).fill(miss),...solutions[1]])
    expect(m.stars).toBe(3-n)
    expect(m.phase).toBe('won')
  }
  const empty=replay(levels[3],[miss])
  expect(empty.reason).toBe('Out of ammunition')
  expect(empty.stars).toBe(0)
  const timed=replay({...levels[0],deadline:2},[miss,miss])
  expect(timed.reason).toBe('Out of turns')
  expect(timed.ammo.Ball).toBe(2)
  expect(timed.phase).toBe('lost')
})

test('a span carries load until both piers fail, then every loose piece lands',()=>{
  const partial=replay(levels[1],[solutions[2][0]])
  expect(partial.pieces.filter(p=>p.target)).toHaveLength(2)
  expect(partial.pieces.some(p=>p.falling)).toBe(false)
  const cleared=replay(levels[1],solutions[2])
  expect(cleared.pieces).toHaveLength(0)
  expect(cleared.events().filter(c=>c.type==='fall').length).toBeGreaterThan(12)
})

test('a direct hit and indirect damage both fail a rescue',()=>{
  const rescue=levels[2]
  for(const action of [
    {weapon:'Ball',x:3,y:1.5,high:true},
    {weapon:'Bomb',x:2,y:0.5},
  ] as Action[]) {
    const m=replay(rescue,[action])
    expect(m.phase).toBe('lost')
    expect(m.reason).toMatch(/ally/)
  }
})

test('a chain is finite and each keg contributes exactly one impulse',()=>{
  const m=replay(levels[3],solutions[4])
  const kegs=levels[3].waves[0].filter(p=>p.type==='Powder')
  expect(m.events().filter(c=>c.type==='blast')).toHaveLength(kegs.length)
  expect(m.events()).toEqual([])
})

test('malformed editor data cannot create unbounded graphs, body counts or replays',()=>{
  const level=levels[0]
  const body=level.waves[0][0]
  for(const data of [
    null,{}, {...level,ammo:{},par:1}, {...level,kind:'Future'}, {...level,name:'<input>'},
    {...level,waves:[null]}, {...level,waves:[[null]]}, {...level,waves:[Array(65).fill(body)]},
    {...level,waves:[[{...body,motion:{dx:1,dy:1,period:0}}]]},
    {...level,waves:[[{...body,supports:[1]},{...body,x:2,target:true,supports:[0]}]]},
    {...level,waves:[[{...body,supports:[3]}]]}, {...level,waves:[[body,{...body,target:true}]]},
    {...level,kind:'Rescue'}, {...level,kind:'Chain'}, {...level,par:5}, {...level,deadline:1},
    {...level,waves:[[{...body,type:'Ally',target:true}]]},
  ])expect(validateLevel(data)).toBeTruthy()
  for(const action of [
    {...miss,wait:Infinity},{...miss,weapon:'Bomb'},{...miss,x:NaN},
    {...miss,guard:'high'},{...miss,repair:true},{...miss,y:12},
  ] as Action[])expect(()=>replay(level,[action])).toThrow()
  expect(()=>replay(level,[...solutions[1],miss])).toThrow()
})

test('challenge stars are independent from par, clear and current health',()=>{
  const l:Level={...levels[0],challenge:'No misses',par:3}
  expect(replay(l,[miss,...solutions[1]]).stars).toBe(2)
  expect(replay({...l,challenge:'No bombs'},[miss,...solutions[1]]).stars).toBe(3)
  const defense:Level={...l,kind:'Defense',challenge:'Unscathed'}
  const [first,last]=solutions[1]
  const healed=replay(defense,[first,{...last,repair:true}])
  expect(healed.hp).toBe(healed.maxHp)
  expect(healed.challengeMet).toBe(false)
  expect(healed.stars).toBe(2)
  expect(replay(defense,[{...first,guard:'high'},last]).stars).toBe(3)
  expect(replay({...defense,challenge:'No repairs'},[first,{...last,repair:true}]).stars).toBe(2)
})

test('crew, fortress and gun improvements affect distinct decisions',()=>{
  const l:Level={...levels[0],kind:'Defense'}
  const improved = new Mission(l,{crew:2,fort:1})
  expect(improved.repairs).toBe(3)
  expect(improved.hp).toBe(new Mission(l).hp+1)
  expect(improved.repair()).toBe(false)
  expect(improved.guard('high')).toBe(true)
  expect(improved.guard('low')).toBe(false)
  expect(improved.repairs).toBe(2)
  const plated:Level={...l,waves:[[{x:1,y:1.5,type:'Armor',hp:117,target:true}]]}
  expect(replay(plated,[solutions[1][0]],{Ball:1}).phase).toBe('aim')
  expect(replay(plated,[solutions[1][0]],{Ball:2}).phase).toBe('won')
})

test('relay order, failed protection and screens have real consequences',()=>{
  const ordered:Level={...levels[0],kind:'Relay'}
  expect(replay(ordered,[solutions[1][1]]).reason).toContain('out of order')
  const fragile:Level={...ordered,kind:'Defense',hp:1}
  expect(replay(fragile,[solutions[1][0]]).reason).toContain('Fortress')
  const [first,last]=solutions[1]
  expect(replay(fragile,[{...first,guard:'high'},last]).phase).toBe('won')
  expect(replay(fragile,[{...first,guard:'low'}]).reason).toContain('Fortress')
})

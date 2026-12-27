import type { Level, Placement, PieceType, Motion } from './types'

function block(type:PieceType,x:number,y:number,...supports:number[]):Placement {
  return {type,x,y,...(supports.length?{supports}:{})}
}
function mark(type:PieceType,x:number,y:number,...supports:number[]):Placement {
  return {...block(type,x,y,...supports),target:true}
}
function glide(type:PieceType,x:number,y:number,dx:number,dy:number,period:number,phase=0):Placement {
  const motion: Motion = {dx,dy,period,phase}
  return {...mark(type,x,y),motion}
}

export const levels:Level[]=[
  {
    id:1,world:0,name:'Signal Hill',kind:'Precision',par:2,ammo:{Ball:4},
    brief:'Two beacons are guiding raiders into the valley. Tap each bullseye to aim, then fire. Hit both in two shots for three stars.',
    waves:[[
      block('Wood',1,0.5),mark('Crown',1,1.5,0),
      block('Wall',5,0.5),block('Wood',5,1.5,2),
      block('Wall',6,0.5),block('Wall',6,1.5,4),block('Wood',6,2.5,5),mark('Crown',6,3.5,6),
      block('Wall',7,0.5),block('Wood',7,1.5,8),
    ]],
  },
  {
    id:2,world:0,name:'Twin Trestles',kind:'Collapse',par:2,ammo:{Ball:4},
    brief:'The beacons resist direct hits. Knock out both wooden feet under the bridge to drop its entire span.',
    waves:[[
      block('Wood',0,0.5),block('Wall',0,1.5,0),
      block('Wood',6,0.5),block('Wall',6,1.5,2),
      block('Wall',0,2.5,1),block('Wall',6,2.5,3),
      ...Array.from({length:7},(_,x)=>block('Armor',x,3.5,4,5)),
      mark('Crown',1,4.5,7),mark('Crown',5,4.5,11),
      block('Wood',0,4.5,6),block('Wood',6,4.5,12),
      block('Turret',0,5.5,15),block('Turret',6,5.5,16),
    ]],
  },
  {
    id:3,world:0,name:'The Bell Keeper',kind:'Rescue',par:2,ammo:{Ball:3,Bomb:1},
    brief:'The bell keeper is hiding between the two towers. Pick off both sentries. A stray shot or a powder blast can cost a life.',
    waves:[[
      block('Wall',1,0.5),block('Wood',1,1.5,0),mark('Turret',1,2.5,1),
      block('Powder',2,0.5),block('Wood',3,0.5),block('Ally',3,1.5,4),
      block('Wall',6,0.5),block('Wall',6,1.5,6),block('Wood',6,2.5,7),block('Wood',6,3.5,8),mark('Turret',6,4.5,9),
      block('Powder',4,0.5),
    ]],
  },
  {
    id:4,world:0,name:'Fuse Orchard',kind:'Chain',par:1,ammo:{Ball:1},
    brief:'One shell. Three beacons that only powder can break. Trigger any red keg to pass the blast down the line.',
    waves:[[
      block('Wood',0,0.5),block('Powder',0,1.5,0),
      mark('Crown',1,1.5),block('Powder',2,1.5),block('Powder',3,1.5),
      mark('Crown',4,1.5),block('Powder',5,1.5),block('Powder',6,1.5),mark('Crown',7,1.5),
      ...[1,2,3,4,5,6,7].map(x=>block('Wall',x,0.5)),
    ]],
  },
  {
    id:5,world:0,name:'Kite Thieves',kind:'Hunt',par:2,ammo:{Ball:4,Bolt:1},
    brief:'Two scouts have stolen the valley chart. Aim ahead of each moving scout. Watch where the dotted line ends as they cross it.',
    waves:[[
      glide('Drone',1,3.5,2,0.6,5),
      glide('Drone',6,4.5,0.8,2.2,6,2),
      block('Wall',4,0.5),block('Wood',4,1.5,2),block('Armor',4,2.5,3),
    ]],
  },

  {
    id:6,world:0,name:'The Backward Bells',kind:'Relay',par:3,ammo:{Ball:5},challenge:'No misses',
    brief:'Ring the three bells in order. The first is hidden behind a ridge. Switch to High arc and drop a shot over the front bell. Hitting the wrong bell ends the relay.',
    waves:[[
      mark('Crown',7,1.5,3),mark('Crown',-1,3.5,6),mark('Crown',3,2.5,8),
      block('Wall',7,.5),block('Wall',-1,.5),block('Armor',-1,1.5,4),block('Armor',-1,2.5,5),
      block('Wall',3,.5),block('Wood',3,1.5,7),block('Wall',2,.5),block('Wall',4,.5),
    ]],
  },
  {
    id:7,world:0,name:'The Last Orchard',kind:'Defense',par:3,hp:3,ammo:{Ball:5,Bomb:1},challenge:'Unscathed',
    brief:'Stop two waves. Surviving guns fire back. Spend a kit to guard high (H) or low (L) for one turn, or repair two hearts. Save the bomb for the twin guns.',
    waves:[
      [block('Wall',0,.5),mark('Turret',0,1.5,0),block('Wall',6,.5),block('Wood',6,1.5,2),block('Wood',6,2.5,3),mark('Turret',6,3.5,4)],
      [block('Wall',3,.5),block('Wood',3,1.5,0),mark('Turret',3,2.5,1),block('Wall',4,.5),block('Wood',4,1.5,3),mark('Turret',4,2.5,4)],
    ],
  },
  {
    id:8,world:0,name:'Bramblefoot',kind:'Boss',par:5,hp:5,ammo:{Ball:6,Bomb:1,Bolt:1},
    brief:'A walking keep! Break its feet, guns and heart. Feet stomp for two hearts each. Guard low, then lob over the belly. Save a piercing Bolt for the heart behind the armor.',
    waves:[
      [mark('Turret',2,1.5),mark('Turret',7,1.5),block('Armor',4.5,2.5)],
      [mark('Turret',3,4.5),mark('Turret',6.5,4.5),block('Armor',5,2.5)],
      [block('Armor',3,3.5),block('Armor',4,3.5),mark('Crown',5,3.5),block('Wall',4,2.5),block('Wall',5,2.5)],
    ],
  },
]

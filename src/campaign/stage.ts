import * as T from 'three'
import { Effects } from '../view/effects'
import type { World } from '../view/world'
import type { Profile } from '../profile'
import { cannon, type Point, type Cue, type Piece, type Weapon } from './types'
import type { Mission } from './engine'

type Surface=ReturnType<World['surface']>
const moods=[
  ['#ffefc2','#bdddff','#94b5fc','#e0ffb4'],
  ['#ffe5c5','#93e4f6','#439bcd','#cbfffc'],
  ['#fffaff','#abc8ec','#8d9af1','#ffffff'],
  ['#ffb153','#ffa58b','#ab5274','#ff9c19'],
  ['#ffdfaa','#c7bcf7','#8a73d0','#f4c4ff'],
]
const tints={Ball:'#fff7cb',Bomb:'#ff9630',Bolt:'#affffb',Frost:'#67efff',Flare:'#ff4b1b',Storm:'#d1a6ff'}
const pivots:Record<string,[axis:'y'|'z',speed:number,range?:number]>={
  Saplings:['z',1.6,.04],Windmill:['z',-.85],LightBeacon:['y',1.6],PearlCrown:['y',.65],
  LavaPlume:['z',2,.09],Eclipse:['z',.55],FriendHand:['z',3,.44],DroneRotor:['y',15],
  ShipSail:['z',2,.13],Aegis:['z',1.4],StrideL:['z',3,.26],StrideR:['z',3,-.26],
  Broadside:['z',2,.18],FistL:['z',2,.32],FistR:['z',2,-.32],DragonJaw:['z',2.5,.17],DragonWing:['z',2,.19],SunWheel:['z',.74],MoonWheel:['z',-1.1]
}
type Bolt={cue:Cue,age:number}
const clamp=(n:number,min:number,max:number)=>Math.min(max,Math.max(min,n))

/** Campaign reuses the original renderer and library. All geometry and particle buffers
 * survive retries. Scene changes only replace lightweight clones and animation references. */
export class Stage {
  private scene=new T.Scene()
  private cam=new T.OrthographicCamera(-11,11,7,-7,.1,100)
  private actors=new T.Group()
  private sun=new T.DirectionalLight(0xfff5db,2.5)
  private sky=new T.HemisphereLight(0xffffff,0xbdbeff,1.85)
  private effects=new Effects(this.scene)
  private links=new Map<Piece,{model:T.Group,damage:number}>()
  private moves=new Map<T.Object3D,number>()
  private missile?:T.Group
  private boss?:T.Group
  private gun!:T.Group
  private hero!:T.Group
  private barrel!:T.Object3D
  private sea=new T.Mesh(new T.PlaneGeometry(60,38,60,32),new T.MeshPhongMaterial({shininess:70,flatShading:true,side:T.DoubleSide}))
  private flash: Bolt[]=[]
  private wave=-1
  private t=0
  private width=22
  private center=0
  private mid=3
  private unit=1
  private zoom=0
  private focus=0
  private kick=0
  private recoil=0
  private finish=0
  private shadow=0
  private mission!:Mission
  private ready?:Promise<void>
  private get reduced(){return this.profile.settings.reduced}
  private get index(){return this.mission.level.world}
  constructor(private port:Surface,private profile:Profile){
    this.sun.position.set(-9,15,10)
    this.sun.castShadow=true
    Object.assign(this.sun.shadow.camera,{left:-15,right:15,top:12,bottom:-10,near:1,far:50})
    this.sun.shadow.mapSize.set(2048,1024)
    this.sun.shadow.normalBias=.025
    this.sun.shadow.bias=-.0002
    const rim=new T.DirectionalLight(0xfff4bf,1.5)
    rim.position.set(2,4,-5)
    this.scene.add(this.sun,this.sky,rim,this.actors,this.sea)
    this.sea.rotation.x=-Math.PI/2
    this.sea.position.set(0,-1.85,-10)
    this.cam.rotation.x=-.13
  }
  load(){
    return this.ready??=this.port.kit.load(['voyage']).catch(e=>{this.ready=undefined;throw e})
  }
  private add(name:string,x:number,y:number,z:number,s=1,dye=0,damage=0){
    const o=this.port.kit.make(name,dye,damage)
    o.position.set(x,y,z)
    o.scale.setScalar(s)
    o.traverse(child=>{if(Object.hasOwn(pivots,child.name))this.moves.set(child,child.rotation[pivots[child.name][0]])})
    this.actors.add(o)
    return o
  }
  setup(m:Mission){
    this.mission=m
    this.effects.reset()
    this.effects.reduced=this.reduced
    this.flash=[]
    this.actors.clear()
    this.moves.clear()
    this.links.clear()
    this.boss=this.missile=undefined
    this.focus=this.zoom=this.kick=this.recoil=this.finish=this.shadow=0
    const i=this.index, mood=moods[i], team=this.profile.teams[0]
    this.sun.color.set(mood[0])
    this.sky.color.set(mood[1])
    this.sky.groundColor.set(mood[2])
    this.scene.fog=new T.Fog(mood[1],32,59)
    this.sea.visible=i===1||i===3
    this.sea.material.color.set(i===1?'#159dd2':'#eb3711')
    this.sea.material.emissive.set(i===1?'#053140':'#c82d07')
    document.body.dataset.region=String(i)
    document.body.dataset.arena=String([0,0,2,1,2][i])
    this.add('Land'+i,-9,0,0)
    for(const x of [-9.95,-8.97,-8]){
      for(const y of [.5,1.5])this.add(y===.5&&x===-8.97?'Gate':'WallWindow',x,y,0)
    }
    this.add('Turret',-10,2.4,-.5,1,team.color)
    this.add('Roof',-10,2.9,-.5,.92,team.color)
    this.add('Banner',-8.98,1.52,.6,1,team.color)
    this.gun=this.add('Cannon',cannon.x,cannon.y,.1,1.15,team.color)
    this.hero=this.add(team.unit,-8.89,2,.4,1.3,team.color)
    this.hero.rotation.y=.4
    this.barrel=this.gun.getObjectByName('Barrel')!
    if(m.level.kind==='Boss')this.boss=this.add('Boss'+i,5,3,-1.9,1.4)
    else {
      // One floating foundation per contiguous cluster of fixed anchors.
      const xs=m.level.waves.flat().filter(p=>!p.motion&&p.y<=.65).map(p=>p.x).sort((a,b)=>a-b)
      for(let n=0;n<xs.length;){
        const left=xs[n++]
        while(n<xs.length&&xs[n]-xs[n-1]<2.5&&xs[n]-left<5)n++
        const right=xs[n-1]
        const land=this.add('Land'+i,(left+right)/2,0,-.28)
        land.scale.x=Math.max(.49,(right-left+2.05)/6)
      }
    }
    for(let j=0;j<5;j++){
      const x=[-4.6,11.7,0,6.5,-11][j],y=[1.5,-1.6,-5,-6,-6][j],s=[.76,1.45,1.35,.84,1.2][j]
      const seen=this.add(j<2?'Vista'+i:'Land'+i,x,y,-12-j*1.7,s)
      seen.traverse(c=>c.castShadow=false)
    }
    if(i===2)for(let j=0;j<5;j++)this.add('Peak',j*6-12,-6,-20,1.45)
    this.wave=0
  }
  event(c:Cue){
    const {x,y,type,weapon}=c
    const tint=weapon?tints[weapon]:type==='freeze'||c.piece==='Ice'?'#62dcff':undefined
    if(type==='arc'||type==='attack'||type==='miss'||type==='shield'||type==='repair')this.flash.push({cue:c,age:0})
    const at={x,y,side:0 as const}
    if(type==='launch'){
      this.kick=1
      this.effects.event({...at,type,ammo:'Ball'},tint)
    }else if(type==='impact'||type==='blast'||type==='fire'||type==='arc'){
      this.effects.event({...at,type:'impact',ammo:type==='blast'?'Bomb':'Ball'},tint)
      this.recoil=1
    }else if(type==='fall'||type==='break')this.effects.event({...at,type,tile:'Wall'},tint)
    else if(type==='win')this.effects.event({...at,type})
    else if(type==='repair'||type==='shield'||type==='freeze')this.effects.event({...at,type:'shield'},tint)
    if(!this.reduced&&(type==='win'||type==='blast'||type==='fall')){
      this.zoom=type==='win'?1.25:.5
      this.focus=clamp(x,-3,7)
    }
    this.shadow=0
  }
  private sync(){
    const m=this.mission
    if(m.wave!==this.wave){this.wave=m.wave;this.shadow=0}
    for(const [p,v] of this.links)if(!m.pieces.includes(p)||v.damage!==this.damage(p)){
      v.model.traverse(o=>this.moves.delete(o))
      v.model.removeFromParent()
      this.links.delete(p)
    }
    for(const p of m.pieces){
      let entry=this.links.get(p)
      if(!entry){
        const name=p.type==='Crown'?'Mark':p.type==='Ally'?'Friend':p.type
        const damage=this.damage(p)
        const model=this.add(name,p.x,p.y,0,p.type==='Turret'?.87:1,1,damage)
        if(p.type==='Turret'){
          const gun=this.port.kit.make('Cannon',1)
          gun.scale.set(-.75,.75,.75)
          gun.position.set(0,.22,.32)
          model.add(gun)
        }
        if(!p.motion&&!p.supports.length&&p.y>.75&&!this.boss&&p.type!=='Drone'){
          const stand=this.port.kit.make('Wood')
          stand.scale.set(1.25,.19,1.18)
          stand.position.set(0,-.56,-.15)
          model.add(stand)
        }
        this.links.set(p,entry={model,damage})
      }
      const o=entry.model
      o.position.set(p.x,p.y,0)
      o.rotation.z=p.rotation
      o.rotation.y=p.type==='Ally'?.3:0
    }
    if(!m.shot){this.missile?.removeFromParent();this.missile=undefined}
    else {
      const missile=this.missile??=this.add(m.shot.weapon,0,0,.34,1.45)
      missile.position.set(m.shot.x,m.shot.y,.34)
      missile.rotation.z=m.shot.rotation
    }
  }
  private damage(p:Piece){return p.hp<p.maxHp*.45?2:p.hp<p.maxHp?1:0}
  target(x:number,y:number):Point{
    return {x:clamp((x-innerWidth/2)/this.unit+this.center,-5,10),y:clamp((innerHeight/2-y)/(this.unit*Math.cos(.13))+this.mid,0,8)}
  }
  project(p:Point){
    return {x:innerWidth/2+(p.x-this.center)*this.unit,y:innerHeight/2-(p.y-this.mid)*this.unit*Math.cos(.13)}
  }
  private frame(dt:number,inspect:boolean){
    const w=innerWidth,h=innerHeight, short=h<=530&&w>h
    const bottom=short?87:w<=670?199:141, top=short?55:94
    const height=inspect?8.4:10.35
    const ratio=w/h
    this.zoom=Math.max(0,this.zoom-dt)
    const z=Math.min(1,this.zoom*4)
    const width=Math.max(inspect?15.8:22,w*height/Math.max(170,h-top-bottom))
    const smooth=this.reduced||!this.wave?1:1-Math.exp(-dt*10)
    this.width+=(width*(1-.16*z)-this.width)*smooth
    this.center+=((inspect?2.55:0)+this.focus*z*.3-this.center)*smooth
    this.unit=w/this.width
    this.mid=(inspect?3.4:4)+(top-bottom)*.5/this.unit
    const c=this.cam
    c.left=-this.width/2;c.right=-c.left;c.top=this.width/ratio/2;c.bottom=-c.top
    const shake=this.effects.shake
    c.position.set(this.center+shake*Math.sin(this.t*119),this.mid+30*Math.tan(.13)+shake*Math.cos(this.t*98),30)
    c.updateProjectionMatrix()
  }
  draw(dt:number,aim:Point,weapon:Weapon,high:boolean,inspect:boolean,trail:string){
    const m=this.mission,i=this.index
    if(!this.reduced)this.t+=dt
    this.frame(dt,inspect)
    this.sync()
    const dots=m.phase==='aim'?m.preview(weapon,aim,high):[]
    if(dots.length>=2)this.barrel.rotation.z=Math.atan2(dots[1].y-cannon.y,dots[1].x-cannon.x)
    if(m.shot)this.effects.trail(m.shot,Math.floor(m.time*60)%2?tints[weapon]:trail)
    this.kick=Math.max(0,this.kick-dt*5)
    this.recoil=Math.max(0,this.recoil-dt*4)
    this.gun.position.x=cannon.x-.23*this.kick
    this.hero.rotation.z=.025*Math.sin(2*this.t)-.24*this.kick
    if(m.phase==='won'){
      this.finish+=dt
      if(!this.reduced)this.hero.position.y=2+.42*Math.abs(Math.sin(this.t*8))
    }
    if(this.boss&&!this.reduced){
      this.boss.rotation.z=.045*Math.sin(this.t*2)-.11*this.recoil-this.finish*.38
      this.boss.position.y=3+.15*Math.sin(this.t*1.6)-3*this.finish**2
    }
    for(const [o,base] of this.moves){
      const [axis,speed,range]=pivots[o.name]
      o.rotation[axis]=base+(range?Math.sin(this.t*speed)*range:this.t*speed)
    }
    if(this.sea.visible){
      const g=this.sea.geometry,a=g.getAttribute('position')
      for(let j=0;j<a.count;j++)a.setZ(j,.13*Math.sin(a.getX(j)*1.6+this.t*2)+.1*Math.sin(a.getY(j)*3+this.t*3))
      a.needsUpdate=true;g.computeVertexNormals()
    }
    this.effects.tick(dt)
    this.shadow-=dt
    this.port.gl.shadowMap.needsUpdate=this.shadow<=0
    if(this.shadow<=0)this.shadow=.085
    this.port.gl.render(this.scene,this.cam)
    this.overlay(dt,dots,aim,i)
  }
  private overlay(dt:number,dots:Point[],aim:Point,i:number){
    const c=this.port.ctx,m=this.mission,u=this.unit,t=this.t
    c.clearRect(0,0,innerWidth,innerHeight)
    c.save()
    c.lineJoin=c.lineCap='round'
    if(!this.reduced){
      c.fillStyle=moods[i][3]
      for(let n=0;n<90;n++){
        const x=((n*.618+t*.019*(n%3+1))%1)*innerWidth
        const y=((n*n*.0361+t*.06*(n%2+1))%1)*innerHeight
        c.globalAlpha=.38+.3*Math.sin(t+n*7)
        c.beginPath()
        c.ellipse(x,i>=3?innerHeight-y:y,1+i*.15,i===0?3:1.8,t+n,0,Math.PI*2)
        c.fill()
      }
      c.globalAlpha=1
    }
    const label=(x:number,y:number,str:string,col:string,size=14)=>{
      c.textAlign='center'
      c.font=size+'px "Lilita One"'
      c.lineWidth=3;c.strokeStyle='#0a2248';c.strokeText(str,x,y)
      c.fillStyle=col;c.fillText(str,x,y)
    }
    const line=(a:Point,b:Point,color:string,w:number)=>{
      c.strokeStyle=color;c.lineWidth=w;c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);c.stroke()
    }
    const ring=(at:Point,r:number,col:string)=>{
      c.beginPath();c.arc(at.x,at.y,r,0,Math.PI*2)
      c.strokeStyle='#14214fbc';c.lineWidth=4.5;c.stroke()
      c.lineWidth=2.2;c.strokeStyle=col;c.stroke()
    }
    let seq=0
    for(const p of m.pieces){
      const pos=this.project(p),{x,y}=pos,r=Math.max(10,u*.61)
      if(p.frozen){c.fillStyle='#9cfbff99';c.fillRect(x-u*.5,y-u*.5,u,u)}
      if(p.falling)continue
      for(const other of p.supports){
        const s=m.pieces.find(a=>a.id===other)
        if(!s||s.falling||Math.hypot(s.x-p.x,s.y-p.y)<1.45)continue
        if(p.type==='Armor'&&p.y>s.y&&Math.abs(s.x-p.x)>1)continue
        const pt=this.project(s)
        line(pos,pt,'#4f301b',3.7);line(pos,pt,'#fbcb73',1.8)
      }
      if(p.target||p.type==='Ally'){
        const ally=p.type==='Ally'
        const color=ally?'#75ffad':p.active?'#ffe337':'#8edfff'
        const tip=y-r-5+Math.sin(t*4+p.x)*1.7
        ring(pos,r,color)
        if(!ally)seq++
        const badge=ally?'♥':m.level.kind==='Relay'?String(seq):!p.active?'◆':'▼'
        label(x,tip,badge,color,Math.max(14,Math.min(u*.45,20)))
      }
      if(p.hp<p.maxHp||p.maxHp>110){
        const a={x:x-u*.4,y:y+u*.32}
        line(a,{x:x+u*.4,y:a.y},'#121d4e',6);line(a,{x:a.x+.8*u*p.hp/p.maxHp,y:a.y},'#85ffba',3)
      }
      const threat=m.threats.find(a=>a.id===p.id)
      if(threat&&!p.frozen)label(x,y+u*.72+11,threat.lane===m.screen?'Blocked':(threat.lane==='high'?'H':'L')+' −'+threat.damage,'#ffaca0',13)
    }
    if(dots.length>1){
      c.fillStyle='white';c.lineWidth=1.5;c.strokeStyle='#1c335eaa'
      for(const p of dots){
        const a=this.project(p)
        c.beginPath();c.arc(a.x,a.y,clamp(u*.076,2,4.4),0,Math.PI*2);c.stroke();c.fill()
      }
      const end=this.project(dots.at(-1)!), cursor=this.project(aim)
      ring(end,clamp(u*.22,6,12),'#fff')
      for(const s of [-1,1]){
        line({x:cursor.x+5*s,y:cursor.y},{x:cursor.x+13*s,y:cursor.y},'#fff',2.5)
        line({y:cursor.y+5*s,x:cursor.x},{y:cursor.y+13*s,x:cursor.x},'#fff',2.5)
      }
    }
    for(const a of this.flash){
      const e=a.cue,at=this.project(e),to=e.to?this.project(e.to):at
      a.age+=dt
      if(e.to&&a.age<.36){
        const attack=e.type==='attack'
        let last=at
        for(let j=1;j<=14;j++){
          const f=j/14,pt={x:at.x+(to.x-at.x)*f,y:at.y+(to.y-at.y)*f-(attack?Math.sin(f*Math.PI)*u*2:j===14?0:Math.sin(j*99+t*32)*10)}
          line(last,pt,attack?'#fa5a1e':'#7865ed',6)
          line(last,pt,'#fff7bb',2);last=pt
        }
      }
      const str=e.type==='attack'?e.amount?'−'+e.amount:'Blocked':e.type==='shield'?'Guard':e.type==='repair'?'Repaired':e.type==='miss'?'Miss':''
      if(str)label(clamp(to.x,42,innerWidth-42),to.y-u*.72-a.age*36,str,'#fff7b1',21)
    }
    this.flash=this.flash.filter(a=>a.age<.85)
    c.restore()
  }
}

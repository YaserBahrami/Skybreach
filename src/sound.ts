import type { Cue } from './campaign/types'
import type { Options } from './profile'
import type { BattleEvent } from './game/types'

/** One reusable noise buffer, short envelopes, and a streamed stereo score. */
export class AudioBus {
  private ctx?: AudioContext
  private track = new Audio('./onward.mp3')
  private music?: GainNode
  private fx?: GainNode
  private noise?: AudioBuffer
  private lastBreak = -10
  private score = -1
  private ambience?: BiquadFilterNode
  private air?: GainNode
  constructor(private opts: Options) {
    this.track.loop = true
  }
  unlock() {
    try {
      if (!this.ctx) {
        const c = (this.ctx = new AudioContext())
        const master = c.createDynamicsCompressor()
        master.connect(c.destination)
        this.fx = c.createGain()
        this.fx.connect(master)
        this.music = c.createGain()
        this.music.connect(master)
        c.createMediaElementSource(this.track).connect(this.music)
        this.noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate)
        const a = this.noise.getChannelData(0)
        for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1
        this.update()
        const wind = c.createBufferSource()
        wind.buffer = this.noise
        wind.loop = true
        const band = c.createBiquadFilter(),
          g = c.createGain()
        this.ambience=band; this.air=g
        band.type = 'bandpass'
        band.frequency.value = 380
        band.Q.value = 0.6
        g.gain.value = 0.038
        wind.connect(band).connect(g).connect(this.fx)
        wind.start()
      }
      if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => {})
      if (this.track.paused && !this.opts.muted) void this.track.play().catch(() => {})
    } catch {
      /* A blocked audio device must not stop play. */
    }
  }
  region(index=-1,boss=false){
    const score=boss?5:index
    if(this.ambience&&this.air){
      this.ambience.frequency.setTargetAtTime([510,275,1350,125,820][index]??380,0,.25)
      this.air.gain.setTargetAtTime([.022,.08,.028,.12,.018][index]??.038,0,.25)
    }
    if(this.score===score)return
    this.score=score
    this.track.src=score<0?'./onward.mp3':'./music/'+score+'.mp3'
    this.unlock()
  }
  cue(e:Cue){
    const {type,weapon}=e
    const at={x:e.x,y:e.y,side:0 as const}
    if(type==='launch'||type==='impact'){
      if(weapon==='Frost')this.note(2200,680,.5,.21,0,'triangle')
      if(weapon==='Flare')this.note(360,6000,.61,.62,.01,'noise')
      if(weapon==='Storm')this.note(960,62,.37,.23,0,'sawtooth')
      this.event({...at,type,ammo:weapon==='Bolt'||weapon==='Storm'?'Bolt':weapon==='Bomb'?'Bomb':'Ball'})
    }else if(type==='blast')this.event({...at,type:'powder'})
    else if(type==='break'||type==='fall')this.event({...at,type,tile:'Wood'})
    else if(type==='shield'||type==='miss')this.event({...at,type,ammo:'Ball'})
    else if(type==='attack'){
      this.note(185,64,.42,.18,0,'square')
      this.note(2600,90,.52,.49,.14,'noise')
    }else if(type==='arc')this.note(3100,105,.17,.11,.02,'sawtooth')
    else if(type==='freeze')this.note(1850,2950,.5,.1)
    else if(type==='fire')this.note(870,110,.48,.4,0,'noise')
    else if(type==='repair')this.note(450,1120,.4,.33,0,'triangle')
    else if(type==='wave')this.note(210,95,.64,.17,0,'sawtooth')
    else this.end(type==='win')
  }
  suspend() {
    this.track.pause()
    void this.ctx?.suspend().catch(() => {})
  }
  update() {
    const o = this.opts
    this.fx?.gain.setTargetAtTime(o.muted ? 0 : o.effects / 100, 0, 0.025)
    this.music?.gain.setTargetAtTime(o.muted ? 0 : o.music / 100, 0, 0.025)
  }
  private note(
    hz: number,
    end: number,
    duration: number,
    volume: number,
    delay = 0,
    type: OscillatorType | 'noise' = 'sine',
  ) {
    const c = this.ctx
    if (!c || !this.fx || this.opts.muted || !this.opts.effects) return
    const t = c.currentTime + delay
    const gain = c.createGain()
    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(volume, t + 0.008)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration)
    gain.connect(this.fx)
    if (type === 'noise') {
      const s = c.createBufferSource(),
        f = c.createBiquadFilter()
      s.buffer = this.noise!
      f.frequency.setValueAtTime(hz, t)
      f.frequency.exponentialRampToValueAtTime(end, t + duration)
      s.connect(f).connect(gain)
      s.start(t, Math.random())
      s.stop(t + duration)
    } else {
      const s = c.createOscillator()
      s.type = type
      s.frequency.setValueAtTime(hz, t)
      s.frequency.exponentialRampToValueAtTime(end, t + duration)
      s.connect(gain)
      s.start(t)
      s.stop(t + duration)
    }
  }
  click() {
    this.note(720, 370, 0.1, 0.22, 0, 'triangle')
    this.note(1940, 1520, 0.075, 0.07)
  }
  end(win: boolean) {
    for (const [i, hz] of (win ? [392, 494, 587, 784] : [370, 330, 247]).entries())
      this.note(hz, hz, 0.8, 0.23, i * 0.14, 'triangle')
  }
  event(e: BattleEvent) {
    switch (e.type) {
      case 'launch':
        if (e.ammo === 'Bolt') {
          this.note(1280, 165, 0.42, 0.4, 0, 'triangle')
          this.note(6900, 100, 0.4, 0.5, 0, 'noise')
        } else {
          this.note(e.ammo === 'Bomb' ? 107 : 170, 32, 0.62, 0.86)
          this.note(3800, 110, 0.85, 0.85, 0, 'noise')
        }
        break
      case 'impact':
      case 'powder':
        this.note(124, 26, 0.8, 0.9)
        this.note(6500, 100, e.type === 'powder' || e.ammo === 'Bomb' ? 1.4 : 0.65, 1, 0, 'noise')
        break
      case 'fall':
      case 'break':
        if (!this.ctx || this.ctx.currentTime - this.lastBreak < 0.065) break
        this.lastBreak = this.ctx.currentTime
        for (let i = 0; i < 6; i++) {
          this.note(1900 + Math.random() * 2200, 130, 0.24, 0.47, i * 0.054, 'noise')
          this.note(80 + Math.random() * 220, 42, 0.19, 0.24, i * 0.054, 'triangle')
        }
        break
      case 'shield':
      case 'ability':
        this.note(440, 880, 0.55, 0.24)
        this.note(660, 1320, 0.66, 0.16, 0.04)
        break
      case 'miss':
        this.note(480, 60, 0.42, 0.12)
        break
      case 'turn':
        this.note(570, 570, 0.21, 0.15)
        break
    }
  }
}

import '@fontsource/lilita-one/latin-400.css'
import '@fontsource/nunito/latin-800.css'
import './style.css'
import './hud.css'
import './responsive.css'
import {
  initPhysics,
  layout,
  defaultFort,
  type Side,
  type Unit,
  type Tile,
  type Ammo,
  type Difficulty,
  type Perk,
} from './game'
import {
  load,
  rankOf,
  dyes,
  crews,
  perks,
  read,
  write,
  BATTLE,
  SAVE,
  ranks,
  type Mode,
  type Quality,
} from './profile'
import { validCheckpoint } from './game/checkpoint'
import { Session, prepare, resumeSaved, type Setup } from './session'
import { World } from './view/world'
import { Blueprint } from './editor'
import { AudioBus } from './sound'
import * as ui from './ui'

import { atlas, workshop, workshopAction } from './campaign/atlas'
import { loadProgress, saveProgress, unlocked, win } from './campaign/progress'
import { levels } from './campaign/levels'
import { Play, brief, stars, escapeText } from './campaign/play'
import { Author } from './campaign/author'
import { Stage } from './campaign/stage'
import type { Level } from './campaign/types'
import type { Mission } from './campaign/engine'

const app = document.querySelector('main')!
const canvas = document.querySelector('canvas')!
const panel = document.querySelector('dialog')!
const toastBox = document.getElementById('toast')!
const p = load()
const sound = new AudioBus(p.settings)
let world: World
let stage: Stage, play: Play | undefined, progress: ReturnType<typeof loadProgress>
let onChart = false
const author = new Author((l) => loadStage(l, true), toast)
function loadStage(l: Level, draft = false) {
  show('<h2 id="heading">Raising the islands…</h2>', 'loading')
  stage
    .load()
    .then(() => {
      if (modal === 'loading') sail(l, draft)
    })
    .catch((e) => {
      console.error(e)
      if (modal === 'loading') {
        close()
        toast('Unable to load campaign art. Try again.')
      }
    })
}
function saveRoute() {
  if (!saveProgress(progress)) toast('Could not save campaign progress on this device.')
}
function unloadMission() {
  play = undefined
  delete document.body.dataset.region
  delete app.dataset.mission
  delete app.dataset.shots
  delete app.dataset.phase
}
function chart(index?: number, keepScore = false) {
  unloadMission()
  clearSession()
  onChart = true
  progress ??= loadProgress()
  document.body.dataset.scene = 'chart'
  app.innerHTML = atlas(progress, index)
  if (!keepScore) sound.region()
}
function sail(level: Level, draft = false) {
  dismiss()
  onChart = false
  document.body.dataset.scene = 'mission'
  play = new Play(level, app, stage, sound, progress, draft, missionEnd)
}
function missionEnd(m: Mission) {
  const victory = m.phase === 'won',
    l = m.level,
    draft = play!.draft
  const result = victory && !draft ? win(progress, l.id, m.stars, m.shots) : undefined
  if (result) saveRoute()
  if (draft && m.stars === 3) {
    try {
      author.record(m.history)
    } catch {
      toast('Replay could not be verified. Retest before exporting.')
    }
  }
  const next = victory && !draft ? levels[levels.indexOf(l) + 1] : undefined
  const note = draft
    ? author.verified
      ? 'Solution recorded. Return to the editor to export it.'
      : 'Earn three stars to record a solution.'
    : ''
  show(
    `<div class="orders"><h2 id="heading">${victory ? (next || draft ? 'Skyway clear!' : 'Campaign complete!') : escapeText(m.reason)}</h2>
 ${victory ? stars(m.stars) : ''}<b class="callout">${escapeText(l.name)} · ${m.shots} shot${m.shots === 1 ? '' : 's'}</b>
 ${victory && m.stars < 3 ? `<p>★ ${m.shots > l.par ? 'Finish within ' + l.par + ' shots. ' : ''}${l.challenge && !m.challengeMet ? l.challenge : ''}</p>` : ''}
 <p>${victory ? (result ? `<strong>+${result.ore} ore · ${progress.ore} in workshop</strong><br>${result.rewards.join(' · ')}` : note) : escapeText(l.brief)}</p>
 ${next ? `<button class="gold wide" data-act="brief" data-value="${next.id}">Next · ${next.name} ${ui.icon('ChevronRight')}</button>` : ''}
 <div class="row stretch"><button data-act="retry" class="${!victory ? 'gold' : ''}">${ui.icon('RotateCcw')} Retry</button>
 <button data-act="${draft ? 'author' : 'chart'}" data-value="${l.world}">${draft ? 'Edit' : 'Map'}</button>
 ${draft ? '' : '<button data-act="workshop">Workshop</button>'}</div></div>`,
    'results',
  )
}
function pauseFlight() {
  if (!play || play.mission.phase === 'won' || play.mission.phase === 'lost') return
  const l = play.level
  show(
    `<div class="orders"><h2 id="heading">${escapeText(l.name)}</h2><p>${escapeText(l.brief)}</p><p>★ ${play!.mission.bonus}</p>
 <p>Tap or drag to aim. The white ring shows first contact. Switch arcs to clear obstacles. Gold marks are active, blue marks are locked, green hearts are allies.</p>
 ${play!.mission.defending ? '<p>H and L show high and low attacks. Each kit blocks one lane for a turn or restores two hearts.</p>' : ''}
 <button data-act="close" class="gold wide">Resume</button><div class="row stretch">
 <button data-act="retry">Retry</button>
 <button data-act="${play!.draft ? 'author' : 'chart'}" data-value="${l.world}">${play!.draft ? 'Edit' : 'Map'}</button>
 <button data-act="settings">Settings</button></div></div>`,
    'pauseFlight',
  )
}
let session: Session | undefined, blueprint: Blueprint | undefined
let modal = '',
  mode: Mode = 'Skirmish',
  side: Side = 0
let timer = 0,
  previous = 0
let paused = false
let lastPowder = -1
const drafts: Partial<Record<Side, Blueprint>> = {}

function toast(message: string) {
  clearTimeout(timer)
  toastBox.textContent = message
  toastBox.classList.add('show')
  timer = window.setTimeout(() => toastBox.classList.remove('show'), 2500)
}
function persist() {
  if (!write(SAVE, p)) toast('Device storage unavailable. Progress lasts until you close this page.')
}
function close() {
  if (modal === 'results') return
  if (modal === 'brief' || modal === 'loading') sound.region()
  if (modal === 'settings' && play) {
    pauseFlight()
    return
  }
  if (modal === 'settings' && session) {
    openPanel('pause')
    return
  }
  dismiss()
}
function dismiss() {
  modal = ''
  paused = false
  panel.close()
  panel.replaceChildren()
}
function show(html: string, name: string) {
  paused = !!session || !!play
  modal = name
  const focus = panel.contains(document.activeElement) ? (document.activeElement as HTMLElement) : null
  panel.innerHTML = html
  if (!panel.open) panel.showModal()
  if (focus?.dataset.act)
    panel
      .querySelector<HTMLElement>(
        '[data-act="' + focus.dataset.act + '"][data-value="' + (focus.dataset.value || '') + '"]',
      )
      ?.focus({ preventScroll: true })
}
function openPanel(name: string) {
  switch (name) {
    case 'battle':
      show(ui.modePanel(p, mode), name)
      break
    case 'crew':
      show(ui.crewPanel(p, side), name)
      break
    case 'settings':
      show(
        ui.settings(p) +
          '<a href="./licenses/index.html" target="_blank" rel="noopener">Credits & licenses</a>',
        name,
      )
      break
    case 'rank':
      show(ui.progress(p), name)
      break
    case 'pause':
      if (session) show(ui.pause(session.setup.mode, session.setup.test), name)
      break
    case 'replace':
      show(ui.confirmReplace(), name)
      break
  }
}
function clearSession() {
  document.querySelectorAll('.floating').forEach((el) => el.remove())
  session?.match.dispose()
  session = undefined
  dismiss()
  delete app.dataset.phase
  delete app.dataset.turn
  delete app.dataset.active
}
function menu() {
  onChart = false
  unloadMission()
  sound.region()
  delete drafts[0]
  delete drafts[1]
  clearSession()
  side = 0
  blueprint = undefined
  app.innerHTML = ui.menu(p)
  world.setup('home', p.teams, layout([defaultFort(), defaultFort()]))
}
function edit(redraw = false) {
  const b = blueprint!
  const blocks = layout([drafts[0]?.fort ?? p.teams[0].fort, drafts[1]?.fort ?? p.teams[1].fort])
  if (redraw) world.setup('editor', p.teams, blocks, 0, b.side)
  else world.edit(blocks)
  const focus = document.activeElement as HTMLElement
  const top = app.querySelector('.builder')?.scrollTop ?? 0
  app.innerHTML = ui.editor(b.side, b.fort, b.tile, p, !!b.stack.length)
  app.querySelector('.builder')!.scrollTop = top
  if (focus?.dataset.act)
    app
      .querySelector<HTMLElement>(
        '[data-act="' + focus.dataset.act + '"][data-value="' + (focus.dataset.value || '') + '"]',
      )
      ?.focus({ preventScroll: true })
}
function launch(setup: Setup, resume?: ReturnType<typeof resumeSaved>) {
  clearSession()
  toastBox.classList.remove('show')
  session = new Session(
    setup,
    p,
    app,
    {
      sync() {
        world.update(session!.s)
      },
      toast,
      event(e) {
        if (e.type === 'powder') {
          if (performance.now() - lastPowder < 165) return
          lastPowder = performance.now()
        }
        world.event(e)
        sound.event(e)
        if (e.type === 'damage' || e.type === 'powder' || e.type === 'miss') {
          const pt = world.project(e)
          const floater = document.createElement('b')
          floater.className = 'floating'
          floater.textContent =
            e.type === 'damage' ? '−' + e.amount : e.type === 'miss' ? 'Miss' : 'Chain blast!'
          floater.style.left = Math.max(55, Math.min(innerWidth - 55, pt.x)) + 'px'
          floater.style.top =
            Math.max(112, Math.min(innerHeight - 120, pt.y - (e.type === 'powder' ? 50 : 0))) + 'px'
          document.getElementById('fx')!.append(floater)
          setTimeout(() => floater.remove(), 1020)
        }
      },
      zoom(enabled) {
        world.zoom(enabled)
      },
      preview(points) {
        world.preview(points)
      },
      end(win, title, summary) {
        persist()
        sound.end(win)
        show(ui.results(title, summary, setup.test), 'results')
      },
    },
    resume?.match,
    resume?.aim,
  )
  for (const i of [0, 1] as const) app.style.setProperty('--player' + i, dyes[setup.teams[i].color].color)
  world.setup('battle', setup.teams, session.s.blocks, setup.arena)
  session.start()
}
function notifyLock(rank: number) {
  if (rank <= rankOf(p.stats.xp)) return false
  const msg = 'Unlock at level ' + (rank + 1) + ' · ' + ranks[rank].xp + ' XP'
  if (panel.open) {
    panel.querySelector('.notice')?.remove()
    const tip = document.createElement('div')
    tip.className = 'notice'
    tip.setAttribute('role', 'status')
    tip.textContent = msg
    panel.append(tip)
    window.setTimeout(() => tip.remove(), 2200)
  } else toast(msg)
  return true
}
function act(action: string, v: string) {
  const n = Number(v)
  switch (action) {
    case 'chart':
      chart(v === '' ? undefined : n)
      return
    case 'brief': {
      if (!unlocked(progress, n)) return
      const l = levels.find((l) => l.id === n)!
      if (play) chart(l.world, true)
      show(brief(l, progress), 'brief')
      return
    }
    case 'sail': {
      if (!unlocked(progress, n)) return
      const l = levels.find((l) => l.id === n)!
      loadStage(l)
      return
    }
    case 'author':
      if (play) chart(play.level.world)
      author.render(app)
      return
    case 'workshop':
      if (play) chart(play.level.world)
      app.innerHTML = workshop(progress)
      return
    case 'forge':
    case 'trail': {
      const pos = app.querySelector('.atlas-work')!.scrollTop
      if (workshopAction(progress, action, v)) {
        saveRoute()
        app.innerHTML = workshop(progress)
        app.querySelector('.atlas-work')!.scrollTop = pos
        app
          .querySelector<HTMLElement>(`[data-act="${action}"][data-value="${v}"]:enabled`)
          ?.focus({ preventScroll: true })
      }
      return
    }
    case 'leaveFlight':
      pauseFlight()
      return
    case 'retry':
      if (play) sail(play.level, play.draft)
      return
    case 'home':
      if (session?.setup.test && blueprint) {
        clearSession()
        edit(true)
        return
      }
      menu()
      return
    case 'mute':
      p.settings.muted = !p.settings.muted
      sound.update()
      sound.unlock()
      app.innerHTML = ui.menu(p)
      persist()
      return
    case 'close':
      close()
      return
    case 'settings':
    case 'rank':
    case 'pause':
    case 'crew':
    case 'battle':
      openPanel(action)
      return
    case 'quality':
      p.settings.quality = v as Quality
      world.resize()
      persist()
      openPanel('settings')
      return
    case 'mode':
      mode = v as Mode
      openPanel('battle')
      return
    case 'difficulty':
      p.difficulty = v as Difficulty
      persist()
      openPanel('battle')
      return
    case 'prev':
    case 'next':
      p.arena = (p.arena + (action === 'next' ? 1 : 2)) % 3
      persist()
      openPanel('battle')
      return
    case 'training':
      if (validCheckpoint(read(BATTLE)?.checkpoint)) {
        openPanel('replace')
        return
      }
      launch(prepare(p, 'Training'))
      return
    case 'trainNow':
      launch(prepare(p, 'Training'))
      return
    case 'start':
      launch(prepare(p, mode))
      return
    case 'continue': {
      const saved = resumeSaved()
      if (saved) launch(saved.setup, saved)
      else {
        write(BATTLE, null)
        menu()
        toast('Could not restore the last match. Start a new battle.')
      }
      return
    }
    case 'restart':
    case 'rematch':
      if (session) launch(session.setup)
      return
    case 'ammo':
      session?.ammo(v as Ammo)
      return
    case 'ability':
      session?.skill()
      return
    case 'zoom':
      session?.zoom()
      return
    case 'fire':
      session?.fire()
      return
    case 'unit':
      if (notifyLock(crews[v as Unit].rank)) return
      p.teams[side].unit = v as Unit
      persist()
      openPanel('crew')
      app.innerHTML = ui.menu(p)
      world.setup('home', p.teams, layout([defaultFort(), defaultFort()]))
      return
    case 'dye':
      if (notifyLock(dyes[n].rank)) return
      if (p.teams[1 - side].color === n) p.teams[1 - side].color = p.teams[side].color
      p.teams[side].color = n
      persist()
      openPanel('crew')
      world.setup('home', p.teams, layout([defaultFort(), defaultFort()]))
      return
    case 'perk':
      if (notifyLock(perks[v as Perk].rank)) return
      p.teams[side].perk = v as Perk
      persist()
      openPanel('crew')
      return
    case 'side':
      side = n as Side
      if (modal === 'crew') {
        openPanel('crew')
        return
      }
      blueprint = drafts[side] ??= new Blueprint(p, side)
      edit(true)
      return
    case 'editor':
      blueprint = drafts[side] = new Blueprint(p, side)
      edit(true)
      return
  }
  if (play) {
    play.action(action, v)
    return
  }
  if (!blueprint) return
  const b = blueprint
  switch (action) {
    case 'preset':
      b.cycle()
      break
    case 'tool':
      if (v === 'Armor' && notifyLock(2)) return
      b.tile = v as Tile | 'Erase'
      break
    case 'undo':
      b.undo()
      break
    case 'place': {
      const [x, y] = v.split('-').map(Number)
      const msg = b.place(x, y)
      if (msg) toast(msg)
      break
    }
    case 'test': {
      const setup = prepare(p, 'Sandbox')
      setup.teams[1] = structuredClone(p.teams[b.side])
      setup.teams[1].fort = b.fort
      setup.teams[0] = structuredClone(p.teams[1 - b.side])
      const other: Side = b.side ? 0 : 1
      setup.teams[0].fort = drafts[other]?.fort ?? setup.teams[0].fort
      setup.test = true
      launch(setup)
      return
    }
    case 'save': {
      for (const draft of Object.values(drafts)) if (draft) p.teams[draft.side].fort = draft.fort
      const saved = write(SAVE, p)
      menu()
      toast(saved ? 'Fortress saved' : 'Saved for this visit. Device storage unavailable.')
      return
    }
  }
  edit()
}
panel.addEventListener('cancel', (e) => {
  e.preventDefault()
  close()
})
document.addEventListener('click', (e) => {
  const el = e.target as HTMLElement
  if (el === panel) {
    const r = panel.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close()
  }
  const btn = el.closest<HTMLButtonElement>('button[data-act]')
  if (!btn) return
  sound.unlock()
  sound.click()
  act(btn.dataset.act!, btn.dataset.value || '')
})
document.addEventListener('input', (e) => {
  const el = e.target as HTMLInputElement
  const k = el.dataset.setting
  if (k === 'effects' || k === 'music') {
    p.settings[k] = Number(el.value)
    el.nextElementSibling!.textContent = el.value + '%'
  } else if (k === 'muted' || k === 'reduced') {
    p.settings[k] = el.checked
    document.body.classList.toggle('reduce', p.settings.reduced)
    world.resize()
    if (!session && !play) app.innerHTML = ui.menu(p)
  } else if (el.id === 'angle' || el.id === 'power') {
    session?.adjust(el.id, Number(el.value))
    return
  } else return
  sound.update()
  sound.unlock()
  persist()
})
function target(e: PointerEvent) {
  if (play && !paused) play.point(e.clientX, e.clientY)
  if (!session?.ready || paused) return
  session.point(world.target(e.clientX, e.clientY), e.shiftKey)
}
canvas.addEventListener('pointerdown', (e) => {
  if (session?.ready || play) {
    sound.unlock()
    canvas.setPointerCapture(e.pointerId)
    target(e)
  }
})
canvas.addEventListener('pointermove', (e) => {
  if (canvas.hasPointerCapture(e.pointerId)) target(e)
})
document.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || panel.open) return
  if (play) {
    if (e.key === 'Escape') pauseFlight()
    else play.key(e)
    return
  }
  if (onChart && e.key === 'Escape') {
    menu()
    return
  }
  if (e.key === 'Escape') {
    if (session && session.s.phase !== 'over') {
      e.preventDefault()
      openPanel('pause')
    } else if (blueprint && !session) menu()
    return
  }
  if (!session?.ready) return
  if (e.target instanceof HTMLInputElement && e.key.startsWith('Arrow')) return
  const aim = session.activeAim
  const dir = e.key === 'ArrowDown' || e.key === 'ArrowLeft' ? -1 : 1
  if (e.key.startsWith('Arrow')) {
    const k = ['ArrowUp', 'ArrowDown'].includes(e.key) ? 'angle' : 'power'
    session.adjust(k, aim[k] + dir * (e.shiftKey ? 0.1 : 1))
  } else if (e.code === 'Space' && !(e.target instanceof HTMLButtonElement)) {
    if (!e.repeat) {
      sound.unlock()
      session.fire()
    }
  } else if (e.key.toLowerCase() === 'z' && !e.repeat) session.zoom()
  else if (['1', '2', '3'].includes(e.key))
    session.ammo((['Ball', 'Bomb', 'Bolt'] as const)[Number(e.key) - 1])
  else if (e.key.toLowerCase() === 'e') session.skill()
  else return
  e.preventDefault()
})
document.addEventListener('visibilitychange', () => {
  previous = 0
  if (document.hidden) {
    sound.suspend()
    if (play && !panel.open) pauseFlight()
    if (session && !panel.open && session.s.phase !== 'over') openPanel('pause')
  } else if (world) sound.unlock()
})
function frame(now: number) {
  if (!document.hidden) {
    const dt = previous ? Math.min(0.1, (now - previous) / 1000) : 1 / 60
    if (!paused && (!modal || now - previous >= 1000 / 18)) {
      session?.tick(dt)
      if (play) play.tick(dt)
      else if (!onChart) world.draw(dt, session ? [session.aim[0].angle, session.aim[1].angle] : [21, 24])
      previous = now
    }
  }
  requestAnimationFrame(frame)
}
async function boot() {
  document.body.classList.toggle('reduce', p.settings.reduced)
  world = new World(canvas, p.settings)
  await Promise.all([world.load(), initPhysics(), document.fonts.ready])
  stage = new Stage(world.surface(), p)
  menu()
  frame(performance.now())
}
boot().catch((error) => {
  console.error(error)
  app.innerHTML =
    '<div class="loading">Skybreach needs WebGL 2 and the game files. Check graphics acceleration and your connection.<button onclick="location.reload()">Reload</button></div>'
})

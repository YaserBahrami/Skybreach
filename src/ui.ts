import {
  Map as MapIcon,
  Settings,
  Volume2,
  VolumeX,
  BookOpen,
  Trophy,
  ChevronRight,
  ChevronLeft,
  X,
  Swords,
  Castle,
  ShieldOff,
  Shield,
  Play,
  RotateCcw,
  Home,
  Wind,
  Pause,
  Zap,
  UserRound,
  Users,
  Lock,
  Check,
  ArrowUpRight,
  Undo2,
  Trash2,
  Target,
  Flame,
  Star,
  CloudLightning,
  Crosshair,
  ScanSearch,
  ZoomOut,
  type IconNode,
} from 'lucide'
import { BATTLE, arenas, ranks, read, rankOf, crews, perks, dyes, type Mode, type Profile } from './profile'
import {
  AMMO,
  COST,
  TILES,
  TILE_HP,
  MAX_TILES,
  type Unit,
  type Aim,
  type State,
  type Side,
  type Fort,
  type Perk,
  type Tile,
} from './game'
import { validCheckpoint } from './game/checkpoint'

const icons = {
  MapIcon,
  Settings,
  Volume2,
  VolumeX,
  BookOpen,
  Trophy,
  ChevronRight,
  ChevronLeft,
  X,
  Swords,
  Castle,
  ShieldOff,
  Shield,
  Play,
  RotateCcw,
  Home,
  Wind,
  Pause,
  Zap,
  UserRound,
  Users,
  Lock,
  Check,
  ArrowUpRight,
  Undo2,
  Trash2,
  Target,
  Flame,
  Star,
  CloudLightning,
  Crosshair,
  ScanSearch,
  ZoomOut,
}
type Icon = keyof typeof icons
export function icon(id: Icon) {
  const list: IconNode = icons[id]
  return (
    '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">' +
    list
      .map(
        ([tag, attrs]) =>
          '<' +
          tag +
          ' ' +
          Object.entries(attrs)
            .map(([k, v]) => k + '="' + v + '"')
            .join(' ') +
          '/>',
      )
      .join('') +
    '</svg>'
  )
}
export const image = (name: string) => '<img alt="" draggable="false" src="./icons/' + name + '.png">'
const btn = (act: string, content: string, cls = '', value: string | number = '', attrs = '') =>
  '<button data-act="' +
  act +
  '" data-value="' +
  value +
  '" class="' +
  cls +
  '" ' +
  attrs +
  '>' +
  content +
  '</button>'
const label = (name: string) => 'aria-label="' + name + '" title="' + name + '"'
export const square = (act: string, name: string, id: Icon) => btn(act, icon(id), 'square', '', label(name))
const choose = (act: string, value: string | number, selected: boolean, text: string, extra = '') =>
  btn(act, text, 'choose ' + (selected ? 'selected ' : '') + extra, value, 'aria-pressed="' + selected + '"')
const named = (act: string, name: string, id: Icon, cls = '') => btn(act, icon(id) + name, cls)
const tag = (s: string) => '<div class="label">' + s + '</div>'
const title = (s: string) => '<h2 id="heading">' + s + '</h2>' + square('close', 'Close', 'X')
const bar = (ratio: number) =>
  '<div class="bar"><i style="width:' + Math.min(100, 100 * ratio) + '%"></i></div>'
const meter = (p: Profile) => {
  const r = rankOf(p.stats.xp),
    next = ranks[r + 1]
  return bar(next ? (p.stats.xp - ranks[r].xp) / (next.xp - ranks[r].xp) : 1)
}
export function menu(p: Profile) {
  const r = rankOf(p.stats.xp),
    saved = validCheckpoint(read(BATTLE)?.checkpoint)
  return `<div class="home">
    <header><button class="profile" data-act="rank" aria-label="Rank and rewards"><span class="badge">${r + 1}</span>
    <div><span>${ranks[r].name}</span>${meter(p)}</div>${icon('ChevronRight')}</button>
    <div class="row">${square('mute', p.settings.muted ? 'Unmute' : 'Mute', p.settings.muted ? 'VolumeX' : 'Volume2')}${square('settings', 'Settings', 'Settings')}</div></header>
    <h1><img draggable="false" src="./logo.webp" alt="Skybreach"></h1>
    <div class="actions">
      ${btn('chart', icon('MapIcon') + 'Campaign', 'gold battle route')}
      <div class="duel-row">${btn('battle', '<img class="blades" alt="" src="./blades.svg">' + (saved ? 'New battle' : 'Battle'), 'major')}${saved ? named('continue', 'Resume', 'Play', 'major') : ''}</div>
      ${btn('editor', '<span class="castle-icon">' + image('Turret') + image('Roof') + '</span>Fortress', 'major')}
      ${btn('crew', image(p.teams[0].unit) + 'Crew', 'major')}
    </div>
    <footer>${named('training', 'How to play', 'BookOpen', 'glass')}</footer>
  </div>`
}
export function modePanel(p: Profile, mode: Mode) {
  const descriptions: Partial<Record<Mode, string>> = {
    Skirmish: 'Duel a rival captain. Shatter their star Crown to win.',
    'Local duel': 'Two players take turns on this device. Both crews use their saved forts.',
    Sandbox: 'Free shots and unlimited energy against your second fort.',
    Tempest: 'Manual aim only. Beat a veteran Mage in strong winds for 55 bonus XP on your first win.',
  }
  const available: Mode[] = ['Skirmish', 'Local duel', 'Sandbox']
  if (rankOf(p.stats.xp) >= 3) available.push('Tempest')
  const art: Record<Mode, Icon> = {
    Skirmish: 'Swords',
    'Local duel': 'Users',
    Sandbox: 'Crosshair',
    Tempest: 'CloudLightning',
    Training: 'BookOpen',
  }
  const arena = mode === 'Tempest' ? 2 : p.arena
  return (
    title('Battle') +
    '<div class="row stretch">' +
    available.map((m) => choose('mode', m, mode === m, icon(art[m]) + m, 'mode')).join('') +
    '</div>' +
    '<p>' +
    descriptions[mode] +
    '</p>' +
    (mode === 'Skirmish'
      ? tag('Opponent') +
        '<div class="row stretch">' +
        ['Easy', 'Normal', 'Hard'].map((d) => choose('difficulty', d, p.difficulty === d, d)).join('') +
        '</div>'
      : '') +
    tag('Arena') +
    '<div class="row stretch">' +
    (mode === 'Tempest' ? '' : square('prev', 'Previous arena', 'ChevronLeft')) +
    '<div class="arena a' +
    arena +
    '"><b>' +
    arenas[arena].name +
    '</b><span>' +
    arenas[arena].desc +
    '</span></div>' +
    (mode === 'Tempest' ? '' : square('next', 'Next arena', 'ChevronRight')) +
    '</div>' +
    (validCheckpoint(read(BATTLE)?.checkpoint) ? '<p>Starting a battle replaces your saved match.</p>' : '') +
    named('start', 'Start battle', 'Swords', 'gold wide')
  )
}
function teams(side: Side) {
  return (
    '<div class="row stretch">' +
    [0, 1].map((i) => choose('side', i, side === i, 'Player ' + (i + 1))).join('') +
    '</div>'
  )
}
export function crewPanel(p: Profile, side: Side) {
  const team = p.teams[side],
    r = rankOf(p.stats.xp)
  const locked = (n: number) => (r < n ? '<small>' + icon('Lock') + ' Lv ' + (n + 1) + '</small>' : '')
  return (
    title('Crew') +
    teams(side) +
    tag('Captain') +
    '<div class="row stretch">' +
    (Object.keys(crews) as Unit[])
      .map((k) => choose('unit', k, team.unit === k, image(k) + k + locked(crews[k].rank), 'portrait'))
      .join('') +
    '</div>' +
    '<p><strong>' +
    crews[team.unit].skill +
    '</strong> · ' +
    crews[team.unit].info +
    '</p>' +
    tag('Upgrade') +
    '<div class="row stretch">' +
    (Object.keys(perks) as Perk[])
      .map((k) => choose('perk', k, team.perk === k, k + locked(perks[k].rank), 'upgrade'))
      .join('') +
    '</div>' +
    '<p>' +
    perks[team.perk].info +
    '</p>' +
    tag('Banner color') +
    '<div class="row stretch">' +
    dyes
      .map((d, i) =>
        choose(
          'dye',
          i,
          i === team.color,
          '<i style="background:' +
            d.color +
            '">' +
            (i === team.color ? icon('Check') : '') +
            '</i>' +
            d.name +
            locked(d.rank),
          'swatch',
        ),
      )
      .join('') +
    '</div>' +
    named('close', 'Done', 'Check', 'gold wide')
  )
}
export function settings(p: Profile) {
  const o = p.settings
  return (
    title('Settings') +
    (['music', 'effects'] as const)
      .map(
        (k, i) =>
          '<label class="slider">' +
          (i ? 'Effects' : 'Music') +
          '<input type="range" min="0" max="100" data-setting="' +
          k +
          '" value="' +
          o[k] +
          '"><output>' +
          o[k] +
          '%</output></label>',
      )
      .join('') +
    '<label class="toggle">Mute all<input data-setting="muted" type="checkbox" ' +
    (o.muted ? 'checked' : '') +
    '></label>' +
    '<label class="toggle">Reduce motion<input data-setting="reduced" type="checkbox" ' +
    (o.reduced ? 'checked' : '') +
    '></label>' +
    tag('Graphics') +
    '<div class="row stretch">' +
    ['Low', 'Auto', 'High'].map((q) => choose('quality', q, q === o.quality, q)).join('') +
    '</div>' +
    named('close', 'Done', 'Check', 'gold wide')
  )
}
export function progress(p: Profile) {
  const s = p.stats,
    r = rankOf(s.xp)
  return (
    title('Rank & rewards') +
    '<p>' +
    s.xp +
    ' XP · ' +
    s.wins +
    ' wins in ' +
    s.battles +
    ' duels' +
    (s.best ? ' · Best in ' + s.best + ' shots' : '') +
    '</p>' +
    meter(p) +
    '<div class="ranks">' +
    ranks
      .map(
        (v, i) =>
          '<div class="row ' +
          (i === r ? 'now' : '') +
          '">' +
          icon(i <= r ? 'Trophy' : 'Lock') +
          '<div><b>' +
          v.name +
          '</b><br>' +
          v.item +
          '</div><strong>' +
          v.xp +
          ' XP</strong></div>',
      )
      .join('') +
    '</div>' +
    '<p>' +
    (s.training ? 'Training complete.' : 'Finish training to earn 50 XP.') +
    ' Earn XP in skirmishes. Win in four shots or fewer for 10 extra XP.</p>'
  )
}
export function pause(mode: Mode, test = false) {
  return (
    title('Paused') +
    '<p>' +
    mode +
    (test ? ' · Fortress test' : ' · Saved at the start of each turn') +
    '</p><div class="stack">' +
    named('close', 'Resume', 'Play', 'gold') +
    named('restart', 'Restart', 'RotateCcw') +
    named('settings', 'Settings', 'Settings') +
    named('home', test ? 'Back to editor' : 'Main menu', test ? 'Castle' : 'Home') +
    '</div>'
  )
}
export function results(titleText: string, details: string, test = false) {
  return (
    '<div class="result">' +
    icon(titleText === 'Defeat' ? 'ShieldOff' : 'Trophy') +
    '<h2 id="heading">' +
    titleText +
    '</h2><p>' +
    details +
    '</p></div><div class="stack">' +
    named('rematch', 'Rematch', 'RotateCcw', 'gold') +
    named('home', test ? 'Back to editor' : 'Main menu', test ? 'Castle' : 'Home') +
    '</div>'
  )
}
export function confirmReplace() {
  return (
    title('Start training?') +
    '<p>Training will replace your saved battle.</p><div class="stack">' +
    named('trainNow', 'Start training', 'BookOpen', 'gold') +
    btn('close', 'Cancel') +
    '</div>'
  )
}
export function editor(side: Side, fort: Fort, tile: Tile | 'Erase', p: Profile, undo: boolean) {
  const r = rankOf(p.stats.xp)
  const tips = {
    Wall: 'Stone protects the blocks behind it.',
    Wood: 'Light and easy to break.',
    Turret: 'Adds a pointed roof on top.',
    Armor: 'Heavy plating. Up to six per fort.',
    Powder: 'Explodes and gives its owner 1 energy.',
    Crown: 'Move the star you must defend.',
    Erase: 'Remove a block and drop the stack.',
  }
  const tools = [...TILES, 'Erase'] as const
  const grid = Array.from({ length: 35 }, (_, i) => {
    const x = side ? 6 - (i % 7) : i % 7,
      y = 4 - Math.floor(i / 7)
    const item = fort[x][y]
    return btn(
      'place',
      item ? image(item) : '+',
      'cell' + (item ? ' filled' : ''),
      x + '-' + y,
      label('Column ' + (x + 1) + ', row ' + (y + 1) + ' · ' + (item || 'Empty')),
    )
  }).join('')
  return `<div class="edit-page"><header>${named('home', 'Back', 'ChevronLeft')}<h2>Fortress</h2>${named('save', 'Save', 'Check', 'gold')}</header>
  <section class="builder">
    ${teams(side)}
    <div class="row build-count">${square('preset', 'Next design', 'RotateCcw')}<b>${fort.flat().length} / ${MAX_TILES} blocks</b>${btn('undo', icon('Undo2'), 'square', '', label('Undo') + (undo ? '' : ' disabled'))}</div>
    <div class="grid">${grid}</div>
    <p>Pick a block, then tap a square. The gun sits on the ${side ? 'left' : 'right'}.</p>
    <div class="tools">${tools.map((t) => choose('tool', t, t === tile, (t === 'Erase' ? icon('Trash2') : image(t)) + t + (t === 'Armor' && r < 2 ? icon('Lock') : ''), 'tool')).join('')}</div>
    <p>${tile !== 'Erase' ? '<strong>' + TILE_HP[tile] + ' HP</strong> · ' : ''}${tips[tile]}</p>
    ${named('test', 'Test defense', 'Crosshair', 'wide')}
  </section></div>`
}
export const ammoInfo = {
  Ball: 'Iron ball · Direct hit, no energy cost.',
  Bomb: 'Blast bomb · Wide explosion for 3 energy.',
  Bolt: 'Sky bolt · Pierce two blocks for 2 energy.',
}
export function hud(
  s: State,
  aim: Aim,
  mode: Mode,
  cpu: boolean,
  locked: boolean,
  lesson: string,
  zoomed: boolean,
) {
  const human = s.phase === 'aim' && !cpu,
    p = s.players[s.active],
    ability = crews[p.unit]
  const status = (i: Side) => {
    const name =
      mode === 'Local duel'
        ? 'Player ' + (i + 1)
        : i === 0
          ? 'You'
          : mode === 'Skirmish' || mode === 'Tempest'
            ? 'Rival'
            : 'Target'
    const player = s.players[i]
    return (
      '<div style="--team:var(--player' +
      i +
      ')" class="hp hp' +
      i +
      (s.active === i ? ' active' : '') +
      '">' +
      image('Crown') +
      '<div><b>' +
      name +
      (player.shield ? '<span class="shield" aria-label="Shield active">' + icon('Shield') + '</span>' : '') +
      '<span>' +
      player.hp +
      '</span></b>' +
      bar(player.hp / player.maxHp) +
      '</div></div>'
    )
  }
  const wind = Math.abs(s.wind)
  const prompt =
    mode === 'Local duel' ? 'Player ' + (s.active + 1) + ' to fire' : cpu ? 'Rival aiming…' : 'Your turn'
  const disable = human ? '' : ' disabled'
  const slider = (id: 'angle' | 'power', name: string, min: number, max: number, unit: string) =>
    '<label>' +
    name +
    '<input id="' +
    id +
    '" type="range" step="0.1" min="' +
    min +
    '" max="' +
    max +
    '" value="' +
    aim[id] +
    '"' +
    disable +
    '><output>' +
    Math.round(aim[id]) +
    unit +
    '</output></label>'
  return `<header class="hudtop">${status(0)}
    <div class="weather"><span>Turn ${s.turn}</span><b>${icon('Wind')}${wind === 0 ? 'Calm' : (s.wind < 0 ? '← ' : '') + wind.toFixed(1) + (s.wind > 0 ? ' →' : '')}</b></div>
    ${status(1)}${square('pause', 'Pause', 'Pause')}</header>
    ${human ? '<div class="scope">' + square('zoom', zoomed ? 'View battlefield' : 'Inspect target', zoomed ? 'ZoomOut' : 'ScanSearch') + '</div>' : ''}
    <div class="order" aria-live="polite">${s.phase === 'over' ? '' : s.phase === 'aim' ? prompt : s.phase === 'flight' ? 'In flight' : 'Impact'}</div>
    ${human && lesson ? '<div class="hint">' + lesson + '</div>' : ''}
    <div class="dock ${human ? '' : 'locked'}">
      <div class="weapons">${AMMO.map((a, i) => btn('ammo', image(a) + '<span>' + a + '</span><small>' + (locked && i === 2 ? icon('Lock') : ' ' + (COST[a] ? icon('Zap') + COST[a] : 'Free')) + '</small>', 'weapon ' + (a === aim.ammo ? 'selected ' : '') + (p.energy < COST[a] || (locked && i === 2) ? 'dim' : ''), a, label(a) + ' aria-pressed="' + (a === aim.ammo) + '"' + disable)).join('')}
        ${btn('ability', image(p.unit) + '<span>' + ability.skill + '</span>', 'ability ' + (!p.abilityReady ? 'dim' : ''), '', label(ability.skill + ' · ' + ability.info) + disable + (!p.abilityReady ? ' disabled' : ''))}
        <div class="energy" title="Gain one energy each turn">${icon('Zap')}${p.energy}/5</div>
      </div>
      <div class="aim">${slider('angle', 'Angle', 5, 80, '°')}${slider('power', 'Power', 10, 100, '%')}</div>
      ${btn('fire', icon('Crosshair') + 'Fire', 'gold fire', '', disable)}
    </div>`
}

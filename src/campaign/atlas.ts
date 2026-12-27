import { icon, square } from '../ui'
import { levels } from './levels'
import { weapons, type Level } from './types'
import {
  beaten,
  current,
  honors,
  price,
  stars,
  trails,
  unlocked,
  unlockAt,
  type Gear,
  type Progress,
} from './progress'
import './atlas.css'
export { workshopAction } from './progress'

export const worlds = [
  'Emerald Highlands',
  'Sunken Kingdom',
  'Frostbound Peaks',
  'Ember Dominion',
  'Celestial Citadel',
]

type Point = [number, number]
interface Route {
  wide: Point[]
  tall: Point[]
}
// Coordinates are percentages of the map between the title and controls.
// prettier-ignore
const routes: Route[] = [
  {
    wide: [[8,68],[21,44],[34,65],[43,28],[55,45],[65,72],[77,50],[91,34]],
    tall: [[18,79],[48,67],[81,79],[77,49],[43,45],[16,29],[48,16],[81,18]],
  },{
    wide: [[8,66],[23,60],[32,28],[46,47],[55,72],[70,58],[73,25],[91,42]],
    tall: [[17,78],[46,81],[79,72],[79,43],[45,53],[16,26],[47,15],[81,21]],
  },{
    wide: [[9,72],[24,53],[32,20],[44,45],[57,27],[63,68],[80,61],[91,34]],
    tall: [[18,78],[49,70],[82,77],[77,51],[46,41],[14,23],[46,14],[81,19]],
  },{
    wide: [[8,66],[22,46],[32,70],[47,60],[47,23],[62,35],[76,61],[91,41]],
    tall: [[17,80],[48,70],[82,81],[79,53],[49,40],[16,27],[46,14],[81,20]],
  },{
    wide: [[8,70],[21,44],[33,26],[40,60],[56,70],[62,25],[76,47],[91,34]],
    tall: [[17,80],[50,70],[82,78],[80,49],[47,46],[14,26],[46,14],[81,19]],
  }
]

// A world defaults to the leg with its next unfinished mission. Explicit leg
// navigation uses chart values after the five ordinary world selectors.
function legButton(world: number, leg: number, direction: -1 | 1) {
  const value = world + (leg + direction + 1) * worlds.length
  return `<button class="at-page" data-act="chart" data-value="${value}" aria-label="${direction === 1 ? 'Next' : 'Previous'} route">${icon(direction === 1 ? 'ChevronRight' : 'ChevronLeft')}</button>`
}

const gem = `<svg aria-hidden="true" viewBox="0 0 32 32"><path fill="#36e9ff" stroke="#09295f" stroke-width="3" d="M1.8 18 9 4 22 1 30 15 20 29 8 28Z"/><path fill="#3671ee" d="M3 18 12 15 22 17 29 15 20 28 9 27Z"/><path fill="#fff" d="M10 5 21 3 12 15 4 17Z"/><path fill="#70cbff" d="M13 15 21 17 19 27Z"/><path fill="#03adf2" d="M22 3 28 14 22 16Z"/></svg>`
const ore = (p: Progress) => `<b class="at-ore" aria-label="${p.ore} ore">${gem} ${p.ore}</b>`
const picture = (name: string) =>
  `<img alt="" draggable="false" src="./${/^(Vista|Boss|Flare|Frost|Storm)/.test(name) ? 'voyage' : 'icons'}/${name}.png">`

// One ribbon in two aspect ratios. Both versions share the same HTML controls.
function route(points: Point[], list: Level[], p: Progress, vertical = false) {
  const w = vertical ? 6 : 12,
    h = vertical ? 9 : 5
  const paths = list
    .slice(1)
    .map((level, i) => {
      const [x, y] = points[i],
        [a, b] = points[i + 1]
      const open = unlocked(p, level.id)
      const d = `M${x * w} ${y * h} Q${((x + a) * w) / 2 + (b - y) * 0.7} ${((y + b) * h) / 2 - (a - x) * 1.6} ${a * w} ${b * h}`
      return `<g class="${open ? 'at-lit' : ''}"><path d="${d}"/><path d="${d}"/></g>`
    })
    .join('')
  return `<svg aria-hidden="true" class="at-route ${vertical ? 'at-tall' : 'at-wide'}" viewBox="0 0 ${w * 100} ${h * 100}" preserveAspectRatio="none">${paths}</svg>`
}

function island(world: number, i: number) {
  // Small silhouettes leave the centers of the islands clear for the numbers.
  const vegetation = [
    '<path fill="#39774e" d="M10 19 19 1 15 1 23 -18 31 1 27 1 36 19Z"/><path fill="#7ecb42" d="M10 19 23 -18 24 19Z"/><path fill="#c2f255" d="M15 2 23 -18 29 0 23 -5Z"/>',
    '<path fill="#693f35" d="M17 20 17 -10H22V20Z"/><path fill="#fff4cc" d="M19 -8 4 12 18 12Z"/><path fill="#ff5e49" d="M22 -6 38 11 22 10Z"/><path fill="#793f30" d="M2 14H39L33 21H9Z"/>',
    '<path fill="#3898de" d="M14 20 7 2 13 -2 19 8 23 -18 32 -6 27 20Z"/><path fill="#ffffff" d="M14 20 7 2 11 3 17 14 23 -18 26 -5 20 20Z"/><path fill="#5deaff" d="M23 -18 32 -6 26 -3Z"/>',
    '<path fill="#713438" d="M3 18 18 -10 28 -11 44 20Z"/><path fill="#391f46" d="M15 18 24 -8 27 -10 44 20Z"/><path fill="#ff5e0f" d="M18 -10 28 -11 37 6 28 -2 26 5 20 -4 12 3Z"/><path fill="#fff251" d="M17 -10 28 -11 25 -7Z"/>',
    '<path fill="#6e49b9" d="M8 19 15 -1 23 -18 32 1 38 20Z"/><path fill="#ffc939" d="M6 20 22 7 21 -6 25 -6 25 7 39 20Z"/><path fill="#fffbb1" d="M23 -22 27 -13 36 -10 27 -7 23 1 20 -7 10 -10 20 -13Z"/>',
  ][world]
  return `<svg class="at-stone" aria-hidden="true" viewBox="0 0 160 110">
    <path fill="#453969" d="M5 23 25 14 145 18 153 29 139 59 128 62 115 78 99 75 89 92 67 104 42 68 31 67 28 55 17 56Z"/>
    <path fill="#815a76" d="M6 24 52 28 50 47 33 55 27 48 19 55Z M64 40 107 30 97 64 71 90 52 57Z"/>
    <path fill="#bf8376" d="M8 24 37 33 21 49Z M45 36 84 38 56 66 49 64Z M88 49 107 40 94 63 73 87Z"/>
    <path fill="#625083" d="M106 30 148 28 128 57 112 76 96 64Z M68 99 48 70 61 58 73 87Z"/>
    <path fill="#977289" d="M114 41 144 32 135 51 119 55 109 65Z"/>
    <path fill="var(--bank)" d="M2 20 17 10 120 4 144 11 157 19 153 32 135 35 117 46 95 40 64 43 41 37 23 37 8 30Z"/>
    <path fill="var(--grass)" d="M2 20 17 10 52 2 116 4 144 10 157 19 138 27 123 28 110 34 77 31 57 35 28 30Z"/>
    <path fill="#fff" opacity=".48" d="M2 20 17 10 52 2 111 4 51 6 21 13 9 20 34 30Z"/>
    <path fill="#111949" opacity=".24" d="M70 16 118 13 145 20 122 28 54 28 31 21Z"/>
    <path fill="var(--glow)" d="M29 35 35 33 32 56 26 69 25 52Z M100 60 103 68 96 80 95 71Z M138 33 143 31 139 47Z"/>
    ${i % 3 !== 0 ? vegetation : ''}
    ${i % 3 !== 1 ? '<g transform="translate(158 8) scale(-.73 .73)">' + vegetation + '</g>' : ''}
  </svg>`
}

function node(p: Progress, l: Level, i: number) {
  const { wide, tall } = routes[l.world]
  const record = p.records[l.id],
    lock = !unlocked(p, l.id),
    boss = l.kind === 'Boss'
  const here = !lock && !record
  const label =
    `${boss ? 'Boss · ' : ''}Mission ${l.id} · ${l.name} · ${lock ? 'Locked' : record ? record.stars + '/3 stars · Best ' + record.shots + ' shots' : l.kind}`.replaceAll(
      '"',
      '&quot;',
    )
  return `<div class="at-stop ${boss ? 'at-boss' : ''} ${here ? 'at-here' : ''}" style="--x:${wide[i][0]}%;--y:${wide[i][1]}%;--u:${tall[i][0]}%;--v:${tall[i][1]}%">
      ${island(l.world, i)}
      ${boss ? picture('Boss' + l.world) : ''}
      <button class="${here ? 'gold' : ''} ${l.id >= 100 ? 'at-long' : ''}" data-act="brief" data-value="${l.id}" aria-label="${label}" title="${label}" ${lock ? 'disabled' : ''}>${l.id}${lock ? icon('Lock') : ''}</button>
      ${record ? `<div class="at-rating" aria-hidden="true">${[1, 2, 3].map((j) => `<span class="${j <= record.stars ? 'at-gilt' : ''}">${icon('Star')}</span>`).join('')}</div>` : ''}
    </div>`
}

export function atlas(p: Progress, world?: number) {
  const id = current(p)
  const next = levels.find((l) => l.id === id)!
  const selection = world !== undefined && Number.isInteger(world) && world >= 0 ? world : next.world
  const index = selection % worlds.length
  const region = levels.filter((l) => l.world === index)
  const { wide, tall } = routes[index]
  const perLeg = wide.length
  const last = Math.max(0, Math.ceil(region.length / perLeg) - 1)
  const upcoming = region.findIndex((l) => !p.records[l.id])
  const suggested = upcoming < 0 ? last : Math.floor(upcoming / perLeg)
  const leg =
    selection < worlds.length ? suggested : Math.min(last, Math.floor(selection / worlds.length) - 1)
  const list = region.slice(leg * perLeg, (leg + 1) * perLeg)
  const local = region.reduce((sum, l) => sum + (p.records[l.id]?.stars ?? 0), 0)
  const destination =
    list.find((l) => !p.records[l.id]) ?? list.find((l) => p.records[l.id].stars < 3) ?? list[0]
  const prior = levels[levels.indexOf(region[0]) - 1]
  const gate = prior && !unlocked(p, region[0].id)
  const status = gate
    ? icon('Lock') + ' Win mission ' + prior.id
    : icon('Star') + ' ' + local + '/' + region.length * 3
  const tabs = worlds
    .map((name, i) => {
      const first = levels.find((l) => l.world === i)
      const locked = !first || !unlocked(p, first.id)
      return `<button class="at-tab" data-act="chart" data-value="${i}" title="${name}" aria-label="${name}${locked ? ' · Locked' : ''}" aria-pressed="${index === i}">${picture('Vista' + i)}<span>${locked ? icon('Lock') : beaten(p, i) ? icon('Check') : i + 1}</span></button>`
    })
    .join('')
  return `<section class="atlas atlas-map atlas-${index}" aria-label="Campaign">
    <div class="at-sky"></div>
    <div class="at-toolbar">
      <div>${square('home', 'Main menu', 'Home')}<button data-act="workshop" aria-label="Workshop">${picture('Armor')}<span>Workshop</span></button></div>
      <div class="at-wallet"><b class="at-gilt">${icon('Star')} ${stars(p)}/${levels.length * 3}</b>${ore(p)}</div>
    </div>
    <div class="at-heading"><b class="${gate ? 'at-locked' : ''}">World ${index + 1} <i></i> ${status}</b><h2>${worlds[index]}</h2></div>
    <div class="at-map">
      <div class="at-vista">${picture('Vista' + index)}</div>
      ${route(wide, list, p)}${route(tall, list, p, true)}${list.map((l, i) => node(p, l, i)).join('')}
      ${last ? `<div class="at-legs">${leg > 0 ? legButton(index, leg, -1) : ''} Route ${leg + 1} / ${last + 1} ${leg < last ? legButton(index, leg, 1) : ''}</div>` : ''}
    </div>
    <div class="at-controls">
      <nav aria-label="Choose world">${tabs}</nav>
      ${
        destination && unlocked(p, destination.id)
          ? `<button class="at-go gold" data-act="brief" data-value="${destination.id}">${destination.id} · ${destination.name}${icon('ChevronRight')}</button>`
          : `<button class="at-go" data-act="chart">${icon('ChevronLeft')} Back to world ${next.world + 1}</button>`
      }
    </div>
  </section>`
}

const details = {
  Ball: 'Heavy impact',
  Bomb: 'Wide blast',
  Bolt: 'Pierces cover',
  Flare: 'Spreads fire',
  Frost: 'Freezes targets',
  Storm: 'Chains lightning',
  crew: 'Repair crew',
  fort: 'Fortress plating',
}

function gear(p: Progress, key: Gear) {
  const tier = p.upgrades[key] ?? 0
  const id = unlockAt(key)
  const lock = !id || !unlocked(p, id)
  const cost = price(tier)
  const canBuy = !lock && tier < 2 && p.ore >= cost
  const image = key === 'fort' ? 'Turret' : key === 'crew' ? 'Knight' : key
  const name = key === 'fort' || key === 'crew' ? details[key] : key
  const stat = (n: number) =>
    key === 'fort'
      ? '+' + n + ' HP'
      : key === 'crew'
        ? '+' + n + ' kit' + (n === 1 ? '' : 's')
        : '+' + n * 10 + '%'
  const perk = key === 'fort' ? 'Fort and escort' : key === 'crew' ? 'Repair or guard' : details[key]
  const text = lock
    ? perk
    : perk + ' · ' + (tier ? stat(tier) : '') + (tier < 2 ? (tier ? ' → ' : '') + stat(tier + 1) : '')
  const msg = lock ? icon('Lock') + (id ?? '') : tier === 2 ? 'Max' : gem + cost
  return `<div class="at-gear ${canBuy ? 'at-ready' : ''}">
    ${picture(image)}
    <div><b>${name} <span aria-label="Tier ${tier} of 2">${'◆'.repeat(tier)}${'◇'.repeat(2 - tier)}</span></b><small>${text}</small></div>
    <button data-act="forge" class="${canBuy ? 'gold' : ''}" data-value="${key}" ${canBuy ? '' : 'disabled'} aria-label="${name} · ${lock ? 'Unlock at mission ' + id : tier === 2 ? 'Maximum tier' : 'Upgrade for ' + cost + ' ore'}">${msg}</button>
  </div>`
}

export function workshop(p: Progress) {
  const colors = trails
    .map(([label, color], i) => {
      const lock = i && !beaten(p, i - 1)
      return `<button data-act="trail" class="choose ${p.trail === i ? 'selected' : ''}" data-value="${i}" aria-pressed="${p.trail === i}" ${lock ? 'disabled' : ''}><i style="--plume:${color}"></i>${label}${lock ? `<small>${icon('Lock')} Boss ${i}</small>` : ''}</button>`
    })
    .join('')
  const awards = honors(p)
    .map(
      (h) => `<div class="at-medal ${h.count >= h.total ? 'at-done' : ''}">
    ${icon('Trophy')}<div><b>${h.name}</b><small>${h.goal} · ${Math.min(h.count, h.total)}/${h.total}</small></div></div>`,
    )
    .join('')
  return `<section class="atlas atlas-work" aria-label="Workshop">
    <div class="at-desk">
      <div class="at-head">${square('chart', 'Campaign map', 'ChevronLeft')}<h2>Workshop</h2>${ore(p)}</div>
      <p>Each new star earns one ore. Beat a boss for four extra ore and a new shot trail.</p>
      <h3>Upgrades</h3>
      <div class="at-help">Each weapon tier adds 10% direct damage. Locks show the mission that opens each upgrade.</div>
      <div class="at-gearbox">${weapons.map((k) => gear(p, k)).join('')}${gear(p, 'crew')}${gear(p, 'fort')}</div>
      <h3>Shot trails</h3>
      <div class="at-colors">${colors}</div>
      <h3>Medals</h3>
      <div class="at-awards">${awards}</div>
      <button data-act="author">${icon('Target')} Mission editor</button>
    </div>
  </section>`
}

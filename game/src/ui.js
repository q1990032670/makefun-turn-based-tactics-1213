// DOM side of the game: the battle panel (unit card, damage forecast,
// action buttons, turn-order roster, log) and the overlay screens (title /
// campaign select, how to play, pause, victory, defeat).

import { ABILITIES, CLASSES, MAPS } from './data.js';
import { defenseAt } from './combat.js';
import { terrainAt } from './pathfind.js';
import { livingUnits } from './state.js';

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function rangeLabel(unit) {
  return unit.range[0] === unit.range[1] ? String(unit.range[0]) : `${unit.range[0]}–${unit.range[1]}`;
}

export function unitCardHtml(state, unit) {
  if (!unit) {
    return `<p class="empty">No unit selected. Click a hero to see where it can move
      and whom it can strike — or click an enemy to inspect its danger zone.
      Terrain matters: forests and forts soak damage, hills stretch bows.</p>`;
  }
  const cls = CLASSES[unit.cls];
  const terrain = terrainAt(state, unit.x, unit.y);
  const frac = Math.max(0, unit.hp / unit.maxHp);
  const ability = ABILITIES[unit.ability];
  const chips = [];
  if (terrain.def > 0 || terrain.heal > 0) {
    chips.push(`<span class="status-chip terrain">${esc(terrain.label)} +${terrain.def} def${terrain.heal ? ` · heals ${terrain.heal}` : ''}</span>`);
  }
  if (unit.poison > 0) chips.push(`<span class="status-chip poison">Poisoned ${unit.poison}/turn · ${unit.poisonTurns} left</span>`);
  if (unit.acted && unit.side === 'player') chips.push('<span class="status-chip acted">Turn spent</span>');
  return `
    <div class="uc-head">
      <div class="uc-badge" style="background:${cls.color}">${esc(cls.label[0])}</div>
      <div>
        <div class="uc-name">${esc(unit.name)}</div>
        <div class="uc-class">${esc(cls.label)} · ${esc(cls.weapon)}</div>
      </div>
      <span class="uc-side ${unit.side}">${unit.side === 'player' ? 'Hero' : 'Enemy'}</span>
    </div>
    <div class="hp-row">
      <span>HP ${unit.hp}/${unit.maxHp}</span>
      <div class="hp-bar"><div class="hp-fill ${frac <= 0.3 ? 'low' : ''}" style="width:${Math.round(frac * 100)}%"></div></div>
      ${unit.shield > 0 ? `<span class="shield-chip">Shield ${unit.shield}</span>` : ''}
    </div>
    <div class="stat-grid">
      <div class="stat-cell"><span class="k">Move</span><span class="v">${unit.move}</span></div>
      <div class="stat-cell"><span class="k">Atk</span><span class="v">${unit.atk}</span></div>
      <div class="stat-cell"><span class="k">Def</span><span class="v">${defenseAt(state, unit)}</span></div>
      <div class="stat-cell"><span class="k">Spd</span><span class="v">${unit.spd}</span></div>
      <div class="stat-cell"><span class="k">Range</span><span class="v">${rangeLabel(unit)}</span></div>
    </div>
    ${chips.length ? `<p class="uc-note">${chips.join('')}</p>` : ''}
    <p class="uc-note"><b>${esc(ability.label)}</b>${unit.cooldown > 0 ? ` (ready in ${unit.cooldown})` : ''} — ${esc(ability.blurb)}</p>`;
}

export function forecastHtml(attacker, defender, fc, abilityLabel) {
  const kill = fc.lethal ? ' <span class="kill">— lethal!</span>' : '';
  const counter = fc.theirs
    ? `<div class="fc-row"><span>${esc(defender.name)} counters</span><b>${fc.theirs.dmg} dmg · ${fc.theirs.hit}% hit${fc.counterLethal ? ' <span class="kill">— lethal!</span>' : ''}</b></div>`
    : `<div class="fc-row"><span>Counterattack</span><b>none — out of reach</b></div>`;
  const notes = [];
  if (fc.mine.flanked) notes.push('Flanked: +10% hit, +8% crit.');
  if (fc.defenderTerrain.avoid > 0) notes.push(`${fc.defenderTerrain.label} cover: −${fc.defenderTerrain.avoid}% to hit, +${fc.defenderTerrain.def} defense.`);
  return `
    <h3>Forecast${abilityLabel ? ` · ${esc(abilityLabel)}` : ''}</h3>
    <div class="fc-row"><span><b>${esc(attacker.name)}</b> strikes <b>${esc(defender.name)}</b> (${defender.hp} HP)</span>
      <b>${fc.mine.dmg} dmg · ${fc.mine.hit}% hit · ${fc.mine.crit}% crit${kill}</b></div>
    ${counter}
    ${notes.length ? `<p class="fc-note">${notes.join(' ')}</p>` : ''}`;
}

export function rosterHtml(state) {
  const order = [...state.units].sort((a, b) =>
    (a.side === b.side ? a.id - b.id : a.side === 'player' ? -1 : 1));
  return order.map((u) => {
    const cls = u.alive ? u.side : `${u.side} dead`;
    const done = u.alive && u.acted && state.phase === u.side;
    return `<li class="${cls}${done ? ' done' : ''}">
      <span class="dot"></span><span>${esc(u.name)}</span>
      <span class="hp-mini">${u.alive ? `${u.hp}/${u.maxHp}` : 'down'}</span>
      ${done ? '<span class="check">✓</span>' : ''}
    </li>`;
  }).join('');
}

// view: {selected, buttons, forecastData} — buttons are
// {id, label, sub, primary, armed, disabled}.
export function updatePanel(els, state, view) {
  els.mapName.textContent = state.map.name;
  els.objective.textContent = `${state.map.objective} · par ${state.map.par} turns`;
  els.turnCount.textContent = String(state.turn);
  els.phaseLabel.textContent = state.over
    ? (state.result === 'victory' ? 'Victory' : 'Defeat')
    : state.phase === 'player' ? 'Player phase' : 'Enemy phase';
  els.phaseLabel.className = state.phase === 'player' && !state.over ? 'phase-player' : 'phase-enemy';
  els.unitCard.innerHTML = unitCardHtml(state, view.selected || view.inspect || null);
  if (view.forecastData) {
    const { attacker, defender, fc, abilityLabel } = view.forecastData;
    els.forecast.innerHTML = forecastHtml(attacker, defender, fc, abilityLabel);
    els.forecast.classList.remove('hidden');
  } else {
    els.forecast.classList.add('hidden');
    els.forecast.innerHTML = '';
  }
  els.actions.innerHTML = (view.buttons || []).map((b) => `
    <button type="button" class="act-btn${b.primary ? ' primary' : ''}${b.armed ? ' armed' : ''}"
      data-act="${esc(b.id)}" ${b.disabled ? 'disabled' : ''}>${esc(b.label)}${b.sub ? `<small>${esc(b.sub)}</small>` : ''}</button>`).join('');
  els.roster.innerHTML = rosterHtml(state);
  els.log.innerHTML = state.log.slice(-3).map((line) => `<li>${line}</li>`).join('');
  const heroesLeft = livingUnits(state, 'player').filter((u) => !u.acted).length;
  els.endTurn.disabled = state.over || state.phase !== 'player' || view.busy;
  els.endTurn.innerHTML = state.over
    ? (state.result === 'victory' ? 'Victory!' : 'Defeat')
    : state.phase === 'player'
      ? `End turn <kbd>E</kbd>${heroesLeft ? ` · ${heroesLeft} hero${heroesLeft === 1 ? '' : 'es'} ready` : ''}`
      : 'Enemy phase…';
  els.status.textContent = `${state.map.name}, turn ${state.turn}, ${els.phaseLabel.textContent}. ` +
    `${livingUnits(state, 'player').length} heroes and ${livingUnits(state, 'enemy').length} enemies standing.`;
}

/* ---------------- overlay screens ---------------- */

export function titleHtml(progress) {
  const cards = MAPS.map((map, i) => {
    const unlocked = i <= progress.unlocked;
    const stars = progress.stars[i] || 0;
    const starRow = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    return `<button type="button" class="map-card" data-map="${i}" ${unlocked ? '' : 'disabled'}>
      <span class="chapter">${esc(map.chapter)}</span>
      <h3>${esc(map.name)}</h3>
      <p>${esc(map.intro)}</p>
      <span class="meta">${esc(map.objective)} · par ${map.par}</span><br>
      <span class="card-stars">${unlocked ? starRow : '🔒 locked'}</span>
    </button>`;
  }).join('');
  return `
    <h2>Ember <span class="accent">Banner</span> Tactics</h2>
    <p class="tagline">Five heroes, three battlefields, one banner. Cross the Ember Ford,
      clear the Pinewatch Ruins, and bring down Captain Vex in his ashen keep —
      where every forest, hill and bridge changes the plan.</p>
    <div class="class-strip">
      <span class="class-chip">Bram · Knight</span><span class="class-chip">Sella · Archer</span>
      <span class="class-chip">Odric · Ember Mage</span><span class="class-chip">Mira · Cleric</span>
      <span class="class-chip">Fen · Rogue</span>
    </div>
    <div class="map-cards">${cards}</div>
    <button type="button" class="big-btn" data-overlay="continue">▶ ${progress.unlocked > 0 ? 'Continue campaign' : 'Begin the campaign'}</button>
    <button type="button" class="big-btn ghost" data-overlay="help">How to play</button>
    <p class="tagline" style="margin-top:14px;font-size:12.5px">Mouse or keyboard: click a hero, click a blue tile to move,
      click a red-ringed enemy to strike. <kbd>Tab</kbd> cycles heroes, <kbd>E</kbd> ends the turn, <kbd>Esc</kbd> pauses.</p>`;
}

export function helpHtml() {
  const rows = [
    ['Move & strike', 'Click a hero: <b>blue tiles</b> are its movement, <b>red rings</b> are enemies it can hit now. Click a tile to move, then click a target — or press <b>Wait</b>. Moving can be undone until you act.'],
    ['Forecast', 'Hover any enemy in range: the panel shows damage, hit and crit chances, and whether they counter. No surprises.'],
    ['Terrain', '<b>Forest</b> +2 def and −15% to be hit. <b>Hill</b> +1 def, +10% to hit, bows reach +1. <b>Fort / village</b> heal each turn. Rivers and emberflow need a bridge.'],
    ['Flanking', 'Attack a foe standing beside your ally: +10% hit, +8% crit — and Fen the rogue deals <b>+50% damage</b>.'],
    ['Abilities', 'Each hero has one: Bulwark shield, Longshot, Ember Nova (area fire — mind friendly fire), Mend, Venom poison. Cooldowns tick down each of your phases.'],
    ['The enemy', 'They heal their wounded, poison your front line, hunt your mage and hold cover. Click an enemy to see its <b>danger zone</b> before you commit.'],
    ['Keys', '<kbd>←↑↓→</kbd>/<kbd>WASD</kbd> cursor · <kbd>Enter</kbd> select · <kbd>Tab</kbd> next hero · <kbd>E</kbd> end turn · <kbd>Esc</kbd> cancel/pause · <kbd>H</kbd> help · <kbd>M</kbd> mute'],
    ['Winning', 'Rout the enemy — or, in the Ashen Keep, fell Captain Vex. Stars reward speed and bringing everyone home.'],
  ];
  return `
    <h2>How to <span class="accent">play</span></h2>
    <div class="help-grid">${rows.map(([k, v]) => `<div class="row"><b>${k}.</b> ${v}</div>`).join('')}</div>
    <button type="button" class="big-btn" data-overlay="back">Back to the battle</button>`;
}

export function pauseHtml() {
  return `
    <h2>Paused</h2>
    <p class="tagline">The banner waits. No hero moves without you.</p>
    <button type="button" class="big-btn" data-overlay="back">Resume</button>
    <button type="button" class="big-btn ghost" data-overlay="help">How to play</button>
    <button type="button" class="big-btn ghost" data-overlay="restart">Restart map</button>
    <button type="button" class="big-btn ghost" data-overlay="title">Campaign map</button>`;
}

export function endHtml(state, stars, hasNext) {
  const won = state.result === 'victory';
  const starRow = won
    ? `<div class="stars">${'★'.repeat(stars)}<span class="off">${'★'.repeat(3 - stars)}</span></div>`
    : '';
  const headline = won
    ? (state.map.objectiveKind === 'boss' ? 'The banner <span class="accent">falls</span>' : 'Victory at <span class="accent">' + esc(state.map.name) + '</span>')
    : 'The banner <span class="accent">is lost</span>';
  const flavor = won
    ? (state.map.objectiveKind === 'boss'
      ? 'Captain Vex is down and the emberflow cools. The Ashen Vale can breathe again — thanks to five heroes and one careful commander.'
      : 'The field is yours. Mira counts the wounded, Fen counts the spoils, and the banner marches on.')
    : 'Every hero is down. The Vale keeps its ashes a little longer — rally, rethink the terrain, and try again.';
  return `
    <h2>${headline}</h2>
    ${starRow}
    <p class="tagline">${flavor}</p>
    <p class="stat-line">Finished on turn <b>${state.turn}</b> (par ${state.map.par}) ·
      damage dealt <b>${state.stats.damageDealt}</b> · taken <b>${state.stats.damageTaken}</b> ·
      healed <b>${state.stats.healed}</b></p>
    <p class="stat-line">Enemies felled <b>${state.stats.kills}</b> · heroes lost <b>${state.stats.heroesLost}</b></p>
    ${won && hasNext ? '<button type="button" class="big-btn" data-overlay="next">Next chapter ▶</button>' : ''}
    ${won && !hasNext ? '<button type="button" class="big-btn" data-overlay="title">Campaign complete — replay a chapter</button>' : ''}
    <button type="button" class="big-btn ${won ? 'ghost' : ''}" data-overlay="restart">${won ? 'Replay this map' : 'Try again'}</button>
    <button type="button" class="big-btn ghost" data-overlay="title">Campaign map</button>`;
}

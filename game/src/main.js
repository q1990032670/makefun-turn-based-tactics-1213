// Ember Banner Tactics — controller. Owns the battle state, selection and
// targeting modes, mouse/keyboard input, animation of moves and strikes,
// the enemy phase, overlay screens, and campaign progress in localStorage.

import { ABILITIES, CLASSES, MAPS } from './data.js';
import { chooseAction } from './ai.js';
import { forecast, resolveExchange, resolveMend, resolveNova } from './combat.js';
import { isMuted, setMuted, sfx, unlockAudio } from './audio.js';
import { inBoard, key, manhattan, pathTo, reachableTiles, threatTiles, unitAt } from './pathfind.js';
import { drawScene, TILE } from './render.js';
import {
  abilityReady, attackTargetsFrom, beginPhase, checkEnd, createBattle,
  livingUnits, mendTargetsFrom, pushLog, recordEvents, starRating,
  startAbilityCooldown, unitById,
} from './state.js';
import { setupShot } from './shots.js';
import { endHtml, helpHtml, pauseHtml, titleHtml, updatePanel } from './ui.js';

const els = {
  canvas: document.getElementById('board'),
  overlay: document.getElementById('overlay'),
  banner: document.getElementById('phase-banner'),
  bannerText: document.getElementById('phase-banner-text'),
  mapName: document.getElementById('map-name'),
  objective: document.getElementById('objective'),
  turnCount: document.getElementById('turn-count'),
  phaseLabel: document.getElementById('phase-label'),
  unitCard: document.getElementById('unit-card'),
  forecast: document.getElementById('forecast'),
  actions: document.getElementById('actions'),
  roster: document.getElementById('roster'),
  log: document.getElementById('log'),
  endTurn: document.getElementById('btn-end-turn'),
  restart: document.getElementById('btn-restart'),
  help: document.getElementById('btn-help'),
  sound: document.getElementById('btn-sound'),
  menu: document.getElementById('btn-menu'),
  status: document.getElementById('status'),
};
const ctx = els.canvas.getContext('2d');

const game = {
  state: null,
  selected: null,       // hero currently giving orders
  inspect: null,        // enemy being inspected (danger zone shown)
  mode: 'idle',         // idle | move | action | ability | nova | mend
  moveTiles: null,
  targetIds: new Set(),
  targetColor: '#ff5a6e',
  path: null,
  cursor: { x: 2, y: 4 },
  hover: null,
  aoe: null,
  busy: false,
  overlay: null,        // null | title | help | pause | end
  overlayReturn: 'title',
  floaters: [],
  particles: [],
  unitFx: new Map(),
  shake: 0,
  frozenTime: null,
  still: false,
  restarts: 0,
  progress: loadProgress(),
};

const now = () => game.frozenTime ?? performance.now();
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, game.still ? 0 : ms));

function loadProgress() {
  try {
    const raw = localStorage.getItem('ember-banner-progress');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.stars)) return { unlocked: parsed.unlocked | 0, stars: parsed.stars.slice(0, 3) };
    }
  } catch { /* private mode: play without saving */ }
  return { unlocked: 0, stars: [0, 0, 0] };
}

function saveProgress() {
  try { localStorage.setItem('ember-banner-progress', JSON.stringify(game.progress)); } catch { /* ignore */ }
}

/* ---------------- panel + buttons ---------------- */

function currentButtons() {
  const state = game.state;
  if (!state || state.over || game.overlay) return [];
  if (state.phase !== 'player' || game.busy) return [{ id: 'none', label: 'Enemy phase…', disabled: true }];
  const unit = game.selected;
  if (!unit) {
    return [{ id: 'next', label: 'Next hero', sub: 'Tab — or click a hero', primary: true }];
  }
  const ability = ABILITIES[unit.ability];
  const abilityBtn = {
    id: 'ability',
    label: ability.label,
    sub: unit.cooldown > 0 ? `ready in ${unit.cooldown} turn${unit.cooldown === 1 ? '' : 's'}` : ability.blurb.split('.')[0],
    disabled: !abilityReady(unit),
    armed: ['ability', 'nova', 'mend'].includes(game.mode),
  };
  if (game.mode === 'ability' || game.mode === 'nova' || game.mode === 'mend') {
    const prompt = game.mode === 'nova' ? 'Click a tile to detonate' : 'Click a highlighted target';
    return [{ id: 'cancel-mode', label: prompt, sub: 'Esc to cancel', primary: true }, abilityBtn];
  }
  const buttons = [];
  const targets = attackTargetsFrom(state, unit, unit.x, unit.y);
  buttons.push({
    id: 'attack', label: 'Attack',
    sub: targets.length ? `${targets.length} in range — click a red ring` : 'no enemy in range',
    disabled: targets.length === 0, primary: targets.length > 0,
  });
  buttons.push(abilityBtn);
  buttons.push({ id: 'wait', label: 'Wait', sub: 'end this hero’s turn' });
  if (unit.moved) buttons.push({ id: 'undo', label: 'Undo move', sub: 'back to the start tile' });
  else buttons.push({ id: 'cancel', label: 'Deselect', sub: 'Esc' });
  return buttons;
}

function forecastData() {
  const unit = game.selected;
  const hoverUnit = game.hover ? unitAt(game.state, game.hover.x, game.hover.y) : null;
  if (!unit || !hoverUnit || hoverUnit.side === 'player') return null;
  if (!game.targetIds.has(hoverUnit.id)) return null;
  const abilityId = game.mode === 'ability' ? unit.ability : null;
  const fc = forecast(game.state, unit, hoverUnit, {
    ability: abilityId || undefined,
    noCounter: abilityId === 'longshot',
  });
  return { attacker: unit, defender: hoverUnit, fc, abilityLabel: abilityId ? ABILITIES[abilityId].label : null };
}

function refresh() {
  if (!game.state) return;
  updatePanel(els, game.state, {
    selected: game.selected,
    inspect: game.inspect,
    buttons: currentButtons(),
    forecastData: forecastData(),
    busy: game.busy,
  });
}

/* ---------------- selection & targeting ---------------- */

function setTargets(units, color = '#ff5a6e') {
  game.targetIds = new Set(units.map((u) => u.id));
  game.targetColor = color;
}

function selectHero(unit, { sound = true } = {}) {
  game.selected = unit;
  game.inspect = null;
  game.aoe = null;
  game.path = null;
  if (unit) {
    game.mode = unit.moved ? 'action' : 'move';
    game.moveTiles = unit.moved ? null : reachableTiles(game.state, unit);
    setTargets(attackTargetsFrom(game.state, unit, unit.x, unit.y));
    game.cursor = { x: unit.x, y: unit.y };
    if (sound) sfx.select();
  } else {
    game.mode = 'idle';
    game.moveTiles = null;
    setTargets([]);
  }
  refresh();
}

function inspectEnemy(unit) {
  game.selected = null;
  game.inspect = unit;
  game.mode = 'idle';
  game.moveTiles = null;
  setTargets([]);
  game.cursor = { x: unit.x, y: unit.y };
  sfx.select();
  refresh();
}

function nextReadyHero(after = null) {
  const ready = livingUnits(game.state, 'player').filter((u) => !u.acted);
  if (!ready.length) return null;
  if (!after) return ready[0];
  const idx = ready.findIndex((u) => u.id > after.id);
  return ready[idx === -1 ? 0 : idx];
}

/* ---------------- effects ---------------- */

function addFloater(x, y, text, color, big = false) {
  game.floaters.push({ x, y, text, color, big, born: now() });
}

function burst(x, y, color, count = 16, speed = 130) {
  if (game.still) return;
  const cx = x * TILE + TILE / 2;
  const cy = y * TILE + TILE / 2;
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const v = speed * (0.35 + Math.random() * 0.85);
    game.particles.push({
      x: cx, y: cy, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 55,
      life: 1, decay: 1.4 + Math.random(), size: 2 + Math.random() * 3.4, color,
    });
  }
}

async function lunge(unit, tx, ty) {
  if (game.still) return;
  const dx = Math.sign(tx - unit.x) * 15;
  const dy = Math.sign(ty - unit.y) * 10;
  unit.facing = tx >= unit.x ? 1 : -1;
  game.unitFx.set(unit.id, { lungeX: dx, lungeY: dy });
  await sleep(150);
  game.unitFx.set(unit.id, { lungeX: 0, lungeY: 0 });
  await sleep(110);
}

// Turn combat events into numbers, particles, sounds and shakes.
async function playEvents(events) {
  for (const ev of events) {
    const defender = ev.defenderId ? unitById(game.state, ev.defenderId) : null;
    const attacker = ev.attackerId ? unitById(game.state, ev.attackerId) : null;
    if (ev.kind === 'strike') {
      if (attacker && defender) await lunge(attacker, defender.x, defender.y);
      if (!ev.hit) {
        addFloater(ev.x, ev.y, 'MISS', '#cfd8e8');
        sfx.miss();
      } else {
        addFloater(ev.x, ev.y, ev.crit ? `${ev.dmg} CRIT!` : `−${ev.dmg}`,
          ev.crit ? '#ffd76b' : defender?.side === 'player' ? '#ff8a96' : '#fff3c9', ev.crit);
        burst(ev.x, ev.y, ev.crit ? '#ffd76b' : '#ff9a3c', ev.crit ? 26 : 15);
        if (ev.crit) { sfx.crit(); game.shake = Math.max(game.shake, 0.55); }
        else if (attacker && CLASSES[attacker.cls].range[1] >= 2) sfx.bow();
        else sfx.hit();
        if (ev.poisoned) { addFloater(ev.x, ev.y, 'POISONED', '#96dc5a'); sfx.poison(); }
      }
      if (ev.killed && defender) {
        burst(ev.x, ev.y, CLASSES[defender.cls].color, 34, 175);
        addFloater(ev.x, ev.y, 'DOWN!', '#ffffff', true);
        sfx.death();
        game.shake = Math.max(game.shake, 0.4);
      }
    } else if (ev.kind === 'nova') {
      addFloater(ev.x, ev.y, `−${ev.dmg}`, '#ffb03c', ev.killed);
      burst(ev.x, ev.y, '#ff7a2e', 22, 165);
      if (ev.killed) sfx.death();
    } else if (ev.kind === 'mend' || ev.kind === 'terrain-heal') {
      if (ev.healed > 0) {
        addFloater(ev.x, ev.y, `+${ev.healed}`, '#7ee08a');
        burst(ev.x, ev.y, '#7ee08a', 12, 80);
        if (ev.kind === 'mend') sfx.heal();
      }
    } else if (ev.kind === 'poison') {
      addFloater(ev.x, ev.y, `−${ev.dmg} ☠`, '#96dc5a');
      sfx.poison();
      if (ev.killed) { addFloater(ev.x, ev.y, 'DOWN!', '#ffffff', true); sfx.death(); }
    }
    refresh();
    await sleep(ev.kind === 'nova' ? 90 : 240);
  }
}

async function animateMove(unit, path) {
  if (!path || path.length < 2) return;
  sfx.move();
  for (const step of path.slice(1)) {
    const fromX = unit.vx ?? unit.x;
    const fromY = unit.vy ?? unit.y;
    unit.facing = step.x > fromX ? 1 : step.x < fromX ? -1 : unit.facing;
    const frames = game.still ? 1 : 7;
    for (let i = 1; i <= frames; i++) {
      unit.vx = fromX + (step.x - fromX) * (i / frames);
      unit.vy = fromY + (step.y - fromY) * (i / frames);
      if (!game.still) await sleep(26);
    }
    sfx.step();
  }
  unit.x = path[path.length - 1].x;
  unit.y = path[path.length - 1].y;
  unit.vx = unit.x;
  unit.vy = unit.y;
  unit.moved = true;
}

/* ---------------- actions ---------------- */

async function finishUnitTurn(unit) {
  unit.acted = true;
  game.path = null;
  game.aoe = null;
  if (checkEnd(game.state)) {
    selectHero(null, { sound: false });
    await sleep(650);
    showEnd();
    return;
  }
  const next = game.state.phase === 'player' ? nextReadyHero(unit) : null;
  if (next) selectHero(next, { sound: false });
  else selectHero(null, { sound: false });
  refresh();
}

async function playerStrike(target, abilityId = null) {
  const unit = game.selected;
  game.busy = true;
  refresh();
  if (abilityId) startAbilityCooldown(unit);
  if (CLASSES[unit.cls].range[1] >= 2) sfx.bow(); else sfx.swing();
  const events = resolveExchange(game.state, unit, target, {
    ability: abilityId || undefined,
    noCounter: abilityId === 'longshot',
  });
  recordEvents(game.state, events);
  await playEvents(events);
  game.busy = false;
  await finishUnitTurn(unit);
}

async function playerNova(tx, ty) {
  const unit = game.selected;
  game.busy = true;
  game.aoe = { x: tx, y: ty };
  refresh();
  startAbilityCooldown(unit);
  sfx.magic();
  await sleep(240);
  sfx.nova();
  game.shake = Math.max(game.shake, 0.8);
  burst(tx, ty, '#ff7a2e', 44, 230);
  const events = resolveNova(game.state, unit, tx, ty);
  recordEvents(game.state, events);
  pushLog(game.state, `<b>${unit.name}</b> unleashes <b>Ember Nova</b>!`);
  await playEvents(events);
  game.busy = false;
  await finishUnitTurn(unit);
}

async function playerMend(ally) {
  const unit = game.selected;
  game.busy = true;
  refresh();
  const events = [resolveMend(game.state, unit, ally)];
  recordEvents(game.state, events);
  await playEvents(events);
  game.busy = false;
  await finishUnitTurn(unit);
}

async function playerBulwark() {
  const unit = game.selected;
  game.busy = true;
  startAbilityCooldown(unit);
  unit.shield = Math.max(unit.shield, 8);
  unit.bulwark = 2;
  pushLog(game.state, `<b>${unit.name}</b> raises <b>Bulwark</b> — shield 8, allies beside them +2 defense.`);
  addFloater(unit.x, unit.y, 'BULWARK', '#bfe3ff');
  burst(unit.x, unit.y, '#bfe3ff', 18, 95);
  sfx.shield();
  refresh();
  await sleep(420);
  game.busy = false;
  await finishUnitTurn(unit);
}

function armAbility() {
  const unit = game.selected;
  if (!unit || !abilityReady(unit)) { sfx.denied(); return; }
  const ability = ABILITIES[unit.ability];
  if (ability.kind === 'self') { playerBulwark(); return; }
  if (ability.kind === 'tile') {
    game.mode = 'nova';
    setTargets([]);
    game.aoe = game.hover;
  } else if (ability.kind === 'ally') {
    const targets = mendTargetsFrom(game.state, unit, unit.x, unit.y);
    if (!targets.length) { sfx.denied(); pushLog(game.state, 'No ally in reach needs mending.'); refresh(); return; }
    game.mode = 'mend';
    setTargets(targets, '#7ee08a');
  } else {
    const targets = attackTargetsFrom(game.state, unit, unit.x, unit.y, unit.ability);
    if (!targets.length) { sfx.denied(); pushLog(game.state, `No target in reach for ${ability.label}.`); refresh(); return; }
    game.mode = 'ability';
    setTargets(targets, '#ffc46b');
  }
  game.moveTiles = null;
  game.path = null;
  sfx.select();
  refresh();
}

function disarmAbility() {
  const unit = game.selected;
  if (!unit) return;
  game.mode = unit.moved ? 'action' : 'move';
  game.moveTiles = unit.moved ? null : reachableTiles(game.state, unit);
  game.aoe = null;
  setTargets(attackTargetsFrom(game.state, unit, unit.x, unit.y));
  refresh();
}

/* ---------------- enemy phase ---------------- */

async function showBanner(text, enemy = false) {
  els.bannerText.textContent = text;
  els.banner.classList.toggle('enemy', enemy);
  els.banner.classList.remove('hidden');
  await sleep(880);
  els.banner.classList.add('hidden');
}

async function executePlan(unit, plan) {
  if (plan.path && plan.path.length > 1) await animateMove(unit, plan.path);
  else { unit.x = plan.dest.x; unit.y = plan.dest.y; unit.vx = unit.x; unit.vy = unit.y; }
  const action = plan.action;
  if (action.type === 'attack' || action.type === 'ability') {
    const target = unitById(game.state, action.targetId);
    if (target?.alive) {
      if (action.type === 'ability') startAbilityCooldown(unit);
      if (CLASSES[unit.cls].range[1] >= 2) sfx.bow(); else sfx.swing();
      const events = resolveExchange(game.state, unit, target, {
        ability: action.ability || undefined,
        noCounter: action.ability === 'longshot',
      });
      recordEvents(game.state, events);
      await playEvents(events);
    }
  } else if (action.type === 'nova') {
    startAbilityCooldown(unit);
    sfx.magic();
    await sleep(220);
    sfx.nova();
    game.shake = Math.max(game.shake, 0.8);
    burst(action.tx, action.ty, '#ff7a2e', 44, 230);
    const events = resolveNova(game.state, unit, action.tx, action.ty);
    recordEvents(game.state, events);
    pushLog(game.state, `<b>${unit.name}</b> unleashes <b>Ember Nova</b>!`);
    await playEvents(events);
  } else if (action.type === 'mend') {
    const ally = unitById(game.state, action.targetId);
    if (ally?.alive) {
      const events = [resolveMend(game.state, unit, ally)];
      recordEvents(game.state, events);
      await playEvents(events);
    }
  } else if (action.type === 'bulwark') {
    startAbilityCooldown(unit);
    unit.shield = Math.max(unit.shield, 8);
    unit.bulwark = 2;
    pushLog(game.state, `<b>${unit.name}</b> raises <b>Bulwark</b>.`);
    addFloater(unit.x, unit.y, 'BULWARK', '#bfe3ff');
    sfx.shield();
    refresh();
    await sleep(380);
  }
  unit.acted = true;
  refresh();
}

async function endTurn() {
  const state = game.state;
  if (game.busy || state.over || state.phase !== 'player' || game.overlay) return;
  game.busy = true;
  selectHero(null, { sound: false });
  game.inspect = null;
  sfx.enemyTurn();
  await showBanner('Enemy Phase', true);
  const startEvents = beginPhase(state, 'enemy');
  refresh();
  await playEvents(startEvents);
  for (const unit of livingUnits(state, 'enemy')) {
    if (state.over) break;
    if (!unit.alive || unit.acted) continue;
    game.inspect = unit;
    refresh();
    await sleep(210);
    const plan = chooseAction(state, unit);
    await executePlan(unit, plan);
    await sleep(140);
  }
  game.inspect = null;
  if (checkEnd(state)) {
    game.busy = false;
    await sleep(650);
    showEnd();
    return;
  }
  state.turn += 1;
  sfx.turn();
  await showBanner(`Turn ${state.turn} — Player Phase`);
  const heroEvents = beginPhase(state, 'player');
  game.busy = false;
  refresh();
  await playEvents(heroEvents);
  if (checkEnd(state)) { showEnd(); return; }
  const first = nextReadyHero();
  if (first) selectHero(first, { sound: false });
  refresh();
}

/* ---------------- screens & flow ---------------- */

function showOverlay(name, html) {
  game.overlay = name;
  els.overlay.innerHTML = html;
  els.overlay.classList.remove('hidden');
  refresh();
}

function hideOverlay() {
  game.overlay = null;
  els.overlay.classList.add('hidden');
  els.overlay.innerHTML = '';
  refresh();
}

function showTitle() {
  showOverlay('title', titleHtml(game.progress));
}

function showEnd() {
  const state = game.state;
  const stars = starRating(state);
  if (state.result === 'victory') {
    game.progress.stars[state.mapIndex] = Math.max(game.progress.stars[state.mapIndex] || 0, stars);
    game.progress.unlocked = Math.max(game.progress.unlocked, Math.min(MAPS.length - 1, state.mapIndex + 1));
    saveProgress();
    sfx.victory();
  } else {
    sfx.defeat();
  }
  showOverlay('end', endHtml(state, stars, state.mapIndex < MAPS.length - 1));
}

function startMap(mapIndex, seed) {
  game.state = createBattle(mapIndex, seed ?? (1000 + mapIndex * 77 + game.restarts * 13));
  for (const unit of game.state.units) { unit.vx = unit.x; unit.vy = unit.y; }
  game.floaters = [];
  game.particles = [];
  game.unitFx = new Map();
  game.busy = false;
  game.inspect = null;
  hideOverlay();
  const first = nextReadyHero();
  if (first) selectHero(first, { sound: false });
  refresh();
}

async function startMapWithBanner(mapIndex) {
  startMap(mapIndex);
  sfx.turn();
  await showBanner(`${MAPS[mapIndex].name}`);
}

/* ---------------- input ---------------- */

async function clickTile(x, y) {
  const state = game.state;
  if (!state || game.busy || game.overlay || state.over || state.phase !== 'player') return;
  if (!inBoard(x, y)) return;
  game.cursor = { x, y };
  game.hover = { x, y };
  const clicked = unitAt(state, x, y);
  const unit = game.selected;

  if (game.mode === 'nova' && unit) {
    if (manhattan(unit.x, unit.y, x, y) <= 3) { await playerNova(x, y); return; }
    sfx.denied();
    return;
  }
  if ((game.mode === 'ability' || game.mode === 'mend') && unit && clicked && game.targetIds.has(clicked.id)) {
    if (game.mode === 'mend') await playerMend(clicked);
    else await playerStrike(clicked, unit.ability);
    return;
  }
  if (unit && clicked && clicked.side === 'enemy' && game.targetIds.has(clicked.id) &&
      (game.mode === 'move' || game.mode === 'action')) {
    await playerStrike(clicked);
    return;
  }
  if (clicked?.side === 'player' && !clicked.acted) {
    if (unit !== clicked) selectHero(clicked);
    return;
  }
  if (clicked?.side === 'enemy') { inspectEnemy(clicked); return; }
  if (unit && game.mode === 'move' && game.moveTiles?.has(key(x, y))) {
    const node = game.moveTiles.get(key(x, y));
    if (node.x === unit.x && node.y === unit.y) return;
    game.busy = true;
    unit.undoX = unit.x;
    unit.undoY = unit.y;
    const path = pathTo(node);
    game.moveTiles = null;
    game.path = null;
    setTargets([]);
    refresh();
    await animateMove(unit, path);
    game.busy = false;
    game.mode = 'action';
    setTargets(attackTargetsFrom(state, unit, unit.x, unit.y));
    refresh();
    return;
  }
  if (unit) selectHero(null);
}

function tileFromEvent(event) {
  const rect = els.canvas.getBoundingClientRect();
  const x = Math.floor((event.clientX - rect.left) / rect.width * 12);
  const y = Math.floor((event.clientY - rect.top) / rect.height * 9);
  return inBoard(x, y) ? { x, y } : null;
}

els.canvas.addEventListener('pointermove', (event) => {
  const tile = tileFromEvent(event);
  if (!tile) return;
  game.hover = tile;
  game.cursor = tile;
  const unit = game.selected;
  if (unit && game.mode === 'move' && game.moveTiles?.has(key(tile.x, tile.y))) {
    game.path = pathTo(game.moveTiles.get(key(tile.x, tile.y)));
  } else {
    game.path = null;
  }
  if (unit && game.mode === 'nova') {
    game.aoe = manhattan(unit.x, unit.y, tile.x, tile.y) <= 3 ? tile : null;
  }
  refresh();
});

els.canvas.addEventListener('pointerdown', (event) => {
  unlockAudio();
  const tile = tileFromEvent(event);
  if (tile) clickTile(tile.x, tile.y);
});

els.actions.addEventListener('click', async (event) => {
  const btn = event.target.closest('[data-act]');
  if (!btn || btn.disabled) return;
  unlockAudio();
  const unit = game.selected;
  switch (btn.dataset.act) {
    case 'next': {
      const next = nextReadyHero(unit);
      if (next) selectHero(next);
      break;
    }
    case 'attack': {
      const targets = attackTargetsFrom(game.state, unit, unit.x, unit.y);
      if (targets.length === 1) await playerStrike(targets[0]);
      else { setTargets(targets); pushLog(game.state, 'Choose a red-ringed enemy.'); refresh(); }
      break;
    }
    case 'ability': armAbility(); break;
    case 'cancel-mode': disarmAbility(); break;
    case 'wait':
      if (unit) { pushLog(game.state, `<b>${unit.name}</b> waits.`); await finishUnitTurn(unit); }
      break;
    case 'undo':
      if (unit && unit.moved && !unit.acted) {
        unit.x = unit.undoX; unit.y = unit.undoY;
        unit.vx = unit.x; unit.vy = unit.y;
        unit.moved = false;
        selectHero(unit, { sound: false });
        sfx.select();
      }
      break;
    case 'cancel': selectHero(null); break;
    default: break;
  }
});

els.overlay.addEventListener('click', (event) => {
  unlockAudio();
  const mapBtn = event.target.closest('[data-map]');
  if (mapBtn && !mapBtn.disabled) {
    startMapWithBanner(Number(mapBtn.dataset.map));
    return;
  }
  const btn = event.target.closest('[data-overlay]');
  if (!btn) return;
  const action = btn.dataset.overlay;
  if (action === 'continue') {
    const next = game.progress.stars.findIndex((s) => !s);
    startMapWithBanner(next === -1 ? MAPS.length - 1 : Math.min(next, game.progress.unlocked));
  } else if (action === 'help') {
    game.overlayReturn = game.overlay || 'battle';
    showOverlay('help', helpHtml());
  } else if (action === 'back') {
    if (game.overlayReturn === 'title') showTitle();
    else hideOverlay();
  } else if (action === 'restart') {
    game.restarts += 1;
    startMapWithBanner(game.state.mapIndex);
  } else if (action === 'next') {
    startMapWithBanner(Math.min(MAPS.length - 1, game.state.mapIndex + 1));
  } else if (action === 'title') {
    showTitle();
  }
});

els.endTurn.addEventListener('click', () => { unlockAudio(); endTurn(); });
els.restart.addEventListener('click', () => {
  unlockAudio();
  game.restarts += 1;
  startMapWithBanner(game.state.mapIndex);
});
els.help.addEventListener('click', () => {
  unlockAudio();
  game.overlayReturn = game.overlay || 'battle';
  showOverlay('help', helpHtml());
});
els.menu.addEventListener('click', () => { unlockAudio(); showTitle(); });
els.sound.addEventListener('click', () => {
  unlockAudio();
  const muted = setMuted(!isMuted());
  els.sound.innerHTML = muted ? 'Sound off <kbd>M</kbd>' : 'Sound on <kbd>M</kbd>';
});

document.addEventListener('keydown', (event) => {
  unlockAudio();
  const k = event.key.toLowerCase();
  if (k === 'm') { els.sound.click(); return; }
  if (k === 'h') { els.help.click(); return; }
  if (game.overlay) {
    if (k === 'escape') {
      if (game.overlay === 'help' && game.overlayReturn === 'title') showTitle();
      else if (game.overlay !== 'title' && game.overlay !== 'end') hideOverlay();
    }
    if (k === 'enter' && game.overlay === 'title') {
      els.overlay.querySelector('[data-overlay="continue"]')?.click();
    }
    return;
  }
  const moves = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (moves[k]) {
    event.preventDefault();
    const [dx, dy] = moves[k];
    game.cursor = {
      x: Math.max(0, Math.min(11, game.cursor.x + dx)),
      y: Math.max(0, Math.min(8, game.cursor.y + dy)),
    };
    game.hover = game.cursor;
    const unit = game.selected;
    if (unit && game.mode === 'move' && game.moveTiles?.has(key(game.cursor.x, game.cursor.y))) {
      game.path = pathTo(game.moveTiles.get(key(game.cursor.x, game.cursor.y)));
    } else game.path = null;
    if (unit && game.mode === 'nova') {
      game.aoe = manhattan(unit.x, unit.y, game.cursor.x, game.cursor.y) <= 3 ? game.cursor : null;
    }
    refresh();
  } else if (k === 'enter' || k === ' ') {
    event.preventDefault();
    clickTile(game.cursor.x, game.cursor.y);
  } else if (k === 'tab') {
    event.preventDefault();
    const next = nextReadyHero(game.selected);
    if (next) selectHero(next);
  } else if (k === 'e') {
    endTurn();
  } else if (k === 'escape') {
    if (['ability', 'nova', 'mend'].includes(game.mode)) disarmAbility();
    else if (game.selected || game.inspect) { game.inspect = null; selectHero(null); }
    else showOverlay('pause', pauseHtml());
  }
});

/* ---------------- render loop ---------------- */

let lastFrame = performance.now();
function frame() {
  const t = now();
  const dt = Math.min(0.05, (performance.now() - lastFrame) / 1000);
  lastFrame = performance.now();
  if (!game.still) {
    for (const p of game.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 260 * dt;
      p.life -= p.decay * dt;
    }
    game.particles = game.particles.filter((p) => p.life > 0);
    game.floaters = game.floaters.filter((f) => t - f.born < 1200);
    game.shake = Math.max(0, game.shake - dt * 1.8);
  }
  if (game.state) {
    drawScene(ctx, {
      state: game.state,
      time: t,
      selected: game.selected,
      cursor: game.overlay ? null : game.cursor,
      moveTiles: game.mode === 'move' ? game.moveTiles : null,
      targetIds: game.targetIds,
      targetColor: game.targetColor,
      path: game.path,
      threat: game.inspect ? threatTiles(game.state, game.inspect) : null,
      aoe: game.mode === 'nova' ? game.aoe : null,
      floaters: game.floaters,
      particles: game.particles,
      unitFx: game.unitFx,
      shake: game.shake,
      still: game.still,
    });
  }
  requestAnimationFrame(frame);
}

/* ---------------- boot ---------------- */

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
startMap(0, 4242);
if (shot) {
  setupShot(shot, {
    game, startMap, selectHero, inspectEnemy, showTitle, showEnd, refresh,
    setTargets, armAbility, addFloater, els,
  });
  // Let fonts/layout settle, then tell the screenshot driver we are ready.
  requestAnimationFrame(() => requestAnimationFrame(() => { window.__shotReady = true; }));
} else {
  showTitle();
}
refresh();
requestAnimationFrame(frame);

// Exposed for automated play-testing and curious commanders in the console.
window.__game = {
  game, clickTile, endTurn, startMap, selectHero,
  get state() { return game.state; },
};

// Battle state and turn flow: building a battle from a map, phase-start
// effects (poison, terrain healing, cooldowns), legal targets, and the
// win/lose check. No DOM here — the simulator drives this directly.

import { ABILITIES, CLASSES, HEROES, MAPS } from './data.js';
import { inRange, manhattan, terrainAt } from './pathfind.js';
import { makeRng } from './rng.js';

let nextId = 1;

function makeUnit(side, cls, name, x, y) {
  const c = CLASSES[cls];
  return {
    id: nextId++,
    side, cls, name, x, y,
    hp: c.hp, maxHp: c.hp,
    move: c.move, atk: c.atk, def: c.def, spd: c.spd,
    range: c.range.slice(),
    ability: c.ability,
    alive: true,
    acted: false,      // has finished its turn this phase
    moved: false,      // has spent its movement this phase
    shield: 0,         // temporary HP from Bulwark
    bulwark: 0,        // phases of guard aura remaining
    poison: 0,         // damage per phase while poisoned
    poisonTurns: 0,
    cooldown: 0,       // phases until the ability is ready again
    facing: side === 'player' ? 1 : -1,
    kills: 0,
  };
}

export function createBattle(mapIndex, seed = 1) {
  const map = MAPS[mapIndex];
  const units = [];
  for (const [heroIndex, x, y] of map.heroes) {
    const hero = HEROES[heroIndex];
    units.push(makeUnit('player', hero.cls, hero.name, x, y));
  }
  for (const [cls, x, y, name] of map.enemies) {
    units.push(makeUnit('enemy', cls, name, x, y));
  }
  const state = {
    mapIndex,
    map,
    rows: map.rows,
    units,
    turn: 1,
    phase: 'player',   // 'player' | 'enemy'
    over: false,
    result: null,      // 'victory' | 'defeat'
    rng: makeRng(seed * 7919 + mapIndex * 104729 + 17),
    log: [],
    stats: { damageDealt: 0, damageTaken: 0, healed: 0, kills: 0, heroesLost: 0 },
  };
  pushLog(state, `<b>${map.name}</b> — ${map.objective}.`);
  return state;
}

export function pushLog(state, html) {
  state.log.push(html);
  if (state.log.length > 40) state.log.splice(0, state.log.length - 40);
}

export const livingUnits = (state, side) =>
  state.units.filter((u) => u.alive && (!side || u.side === side));

export const unitById = (state, id) => state.units.find((u) => u.id === id) || null;

// Enemies `unit` could strike from tile (x, y) with its basic weapon,
// or with an ability that extends range (Longshot).
export function attackTargetsFrom(state, unit, x, y, abilityId = null) {
  const bonus = abilityId ? (ABILITIES[abilityId]?.rangeBonus || 0) : 0;
  return livingUnits(state, unit.side === 'player' ? 'enemy' : 'player')
    .filter((foe) => inRange(state, unit, x, y, foe.x, foe.y, bonus));
}

// Allies a mender could heal from tile (x, y): within range 2, hurt or poisoned.
export function mendTargetsFrom(state, unit, x, y) {
  return livingUnits(state, unit.side)
    .filter((ally) => manhattan(x, y, ally.x, ally.y) <= 2 &&
      (ally.hp < ally.maxHp || ally.poison > 0));
}

export function abilityReady(unit) {
  return unit.cooldown <= 0;
}

export function startAbilityCooldown(unit) {
  unit.cooldown = ABILITIES[unit.ability].cooldown;
}

// Phase-start bookkeeping for the side about to act. Returns events for
// poison ticks and terrain healing so the UI can float numbers over units.
export function beginPhase(state, side) {
  state.phase = side;
  const events = [];
  for (const unit of livingUnits(state, side)) {
    unit.acted = false;
    unit.moved = false;
    if (unit.cooldown > 0) unit.cooldown -= 1;
    if (unit.bulwark > 0) {
      unit.bulwark -= 1;
      if (unit.bulwark === 0) unit.shield = 0;
    }
    if (unit.poison > 0 && unit.poisonTurns > 0) {
      const dmg = Math.min(unit.hp, unit.poison);
      unit.hp -= dmg;
      unit.poisonTurns -= 1;
      if (unit.poisonTurns <= 0) unit.poison = 0;
      if (unit.hp <= 0) { unit.hp = 0; unit.alive = false; }
      events.push({ kind: 'poison', defenderId: unit.id, dmg, killed: !unit.alive, x: unit.x, y: unit.y });
      pushLog(state, `<b>${unit.name}</b> suffers <span class="dmg">${dmg}</span> poison damage${unit.alive ? '' : ' and falls'}.`);
    }
    if (unit.alive) {
      const heal = terrainAt(state, unit.x, unit.y).heal;
      if (heal > 0 && unit.hp < unit.maxHp) {
        const gained = Math.min(heal, unit.maxHp - unit.hp);
        unit.hp += gained;
        events.push({ kind: 'terrain-heal', defenderId: unit.id, healed: gained, x: unit.x, y: unit.y });
        pushLog(state, `<b>${unit.name}</b> rests and recovers <span class="heal">${gained} HP</span>.`);
      }
    }
  }
  checkEnd(state);
  return events;
}

// Has the battle ended? Rout: one side wiped out. Boss: Captain Vex falls
// (a full rout also counts). Defeat the moment every hero is down.
export function checkEnd(state) {
  if (state.over) return state.result;
  const heroes = livingUnits(state, 'player').length;
  const foes = livingUnits(state, 'enemy').length;
  if (heroes === 0) {
    state.over = true;
    state.result = 'defeat';
  } else if (foes === 0) {
    state.over = true;
    state.result = 'victory';
  } else if (state.map.objectiveKind === 'boss') {
    const boss = state.units.find((u) => u.cls === 'captain');
    if (boss && !boss.alive) {
      state.over = true;
      state.result = 'victory';
    }
  }
  return state.result;
}

// 1–3 stars: finishing at all, finishing near par, and keeping everyone alive.
export function starRating(state) {
  if (state.result !== 'victory') return 0;
  let stars = 1;
  if (state.turn <= state.map.par + 2) stars += 1;
  if (state.stats.heroesLost === 0 && state.turn <= state.map.par) stars += 1;
  return stars;
}

// Record the consequences of combat events into stats and the log.
export function recordEvents(state, events) {
  for (const ev of events) {
    const attacker = ev.attackerId ? unitById(state, ev.attackerId) : null;
    const defender = ev.defenderId ? unitById(state, ev.defenderId) : null;
    if (ev.kind === 'strike' || ev.kind === 'nova') {
      if (attacker?.side === 'player' && defender?.side === 'enemy') state.stats.damageDealt += ev.dmg || 0;
      if (attacker?.side === 'enemy' && defender?.side === 'player') state.stats.damageTaken += ev.dmg || 0;
      if (ev.killed && defender) {
        if (attacker) attacker.kills += 1;
        if (defender.side === 'enemy') state.stats.kills += 1;
        else state.stats.heroesLost += 1;
      }
      if (attacker && defender) {
        const verb = ev.kind === 'nova' ? 'is caught in the nova' : ev.counter ? 'counters' : 'strikes';
        if (!ev.hit) {
          pushLog(state, `<b>${attacker.name}</b> ${verb} <b>${defender.name}</b> — <span class="bad">miss!</span>`);
        } else {
          pushLog(state, `<b>${attacker.name}</b> ${verb} <b>${defender.name}</b> for <span class="dmg">${ev.dmg}</span>${ev.crit ? ' <b>CRIT!</b>' : ''}${ev.poisoned ? ', poisoning them' : ''}${ev.killed ? ' — <b>down!</b>' : ''}.`);
        }
      }
    } else if (ev.kind === 'mend' && attacker && defender) {
      if (attacker.side === 'player') state.stats.healed += ev.healed || 0;
      pushLog(state, `<b>${attacker.name}</b> mends <b>${defender.name}</b> for <span class="heal">${ev.healed} HP</span>${ev.cured ? ' and cures the poison' : ''}.`);
    }
  }
  checkEnd(state);
}

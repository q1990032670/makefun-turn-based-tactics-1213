// Combat maths: damage, hit and crit chances, forecasts the player reads
// before committing, and resolving a strike (with counterattack) into a
// list of events the renderer and log can replay.

import { ABILITIES } from './data.js';
import { manhattan, terrainAt, unitAt } from './pathfind.js';

// Is the defender flanked? An ally of the attacker stands on the far side
// or beside the defender, splitting its attention.
export function isFlanked(state, attacker, defender) {
  return state.units.some((u) =>
    u.alive && u !== attacker && u.side === attacker.side &&
    manhattan(u.x, u.y, defender.x, defender.y) === 1);
}

// Defense from terrain plus a bulwark aura from an adjacent shielded ally.
export function defenseAt(state, unit) {
  let def = unit.def + terrainAt(state, unit.x, unit.y).def;
  const guarded = state.units.some((u) =>
    u.alive && u !== unit && u.side === unit.side && u.bulwark > 0 &&
    manhattan(u.x, u.y, unit.x, unit.y) === 1);
  if (guarded) def += 2;
  return def;
}

// The numbers behind one strike, before dice. opts: {ability} for specials.
export function strikeStats(state, attacker, defender, opts = {}) {
  const ability = opts.ability ? ABILITIES[opts.ability] : null;
  const flanked = isFlanked(state, attacker, defender);
  let atk = attacker.atk + (ability?.dmgBonus || 0);
  // Rogues and stalkers live for the flank: +50% attack into a pinned foe.
  if (flanked && (attacker.cls === 'rogue' || attacker.cls === 'stalker')) {
    atk = Math.round(atk * 1.5);
  }
  const dmg = Math.max(1, atk - defenseAt(state, defender));
  const terrain = terrainAt(state, defender.x, defender.y);
  let hit = 88 + (attacker.spd - defender.spd) * 2 - terrain.avoid;
  if (terrainAt(state, attacker.x, attacker.y).id === 'hill') hit += 10;
  if (flanked) hit += 10;
  hit += ability?.hitBonus || 0;
  hit = Math.max(30, Math.min(100, hit));
  const crit = Math.max(0, Math.min(35, 6 + (attacker.spd - defender.spd) * 2 + (flanked ? 8 : 0)));
  return { dmg, hit, crit, flanked };
}

// Can `defender` answer a strike from where the attacker stands?
export function canCounter(state, attacker, defender) {
  const d = manhattan(attacker.x, attacker.y, defender.x, defender.y);
  const [lo, hi] = defender.range;
  return d >= lo && d <= hi;
}

// Full forecast shown in the panel: your strike, their counter, kill flags.
export function forecast(state, attacker, defender, opts = {}) {
  const mine = strikeStats(state, attacker, defender, opts);
  const counterAllowed = !opts.noCounter && canCounter(state, attacker, defender);
  const theirs = counterAllowed ? strikeStats(state, defender, attacker) : null;
  return {
    mine,
    theirs,
    lethal: mine.dmg >= defender.hp + defender.shield,
    counterLethal: theirs ? theirs.dmg >= attacker.hp + attacker.shield : false,
    defenderTerrain: terrainAt(state, defender.x, defender.y),
  };
}

// Apply damage through shield first. Returns the HP actually lost.
export function applyDamage(unit, amount) {
  let left = amount;
  if (unit.shield > 0) {
    const soaked = Math.min(unit.shield, left);
    unit.shield -= soaked;
    left -= soaked;
  }
  const lost = Math.min(unit.hp, left);
  unit.hp -= lost;
  if (unit.hp <= 0) {
    unit.hp = 0;
    unit.alive = false;
  }
  return lost;
}

// Resolve one strike. Mutates HP/alive and returns an event describing it:
// {kind:'strike', attackerId, defenderId, hit, crit, dmg, killed, flanked}
export function resolveStrike(state, attacker, defender, opts = {}) {
  const stats = strikeStats(state, attacker, defender, opts);
  const event = {
    kind: 'strike', attackerId: attacker.id, defenderId: defender.id,
    hit: false, crit: false, dmg: 0, killed: false, flanked: stats.flanked,
    x: defender.x, y: defender.y,
  };
  if (!state.rng.chance(stats.hit)) return event;
  event.hit = true;
  event.crit = state.rng.chance(stats.crit);
  const raw = event.crit ? Math.round(stats.dmg * 1.6) : stats.dmg;
  event.dmg = applyDamage(defender, raw);
  event.killed = !defender.alive;
  if (opts.ability && ABILITIES[opts.ability]?.poison && defender.alive) {
    defender.poison = Math.max(defender.poison, ABILITIES[opts.ability].poison);
    defender.poisonTurns = ABILITIES[opts.ability].poisonTurns;
    event.poisoned = true;
  }
  return event;
}

// A full exchange: attacker strikes, defender counters if able and alive.
export function resolveExchange(state, attacker, defender, opts = {}) {
  const events = [resolveStrike(state, attacker, defender, opts)];
  if (defender.alive && !opts.noCounter && canCounter(state, attacker, defender)) {
    const counter = resolveStrike(state, defender, attacker);
    counter.counter = true;
    events.push(counter);
  }
  return events;
}

// Ember Nova: fixed fire damage to everyone on or beside the target tile.
// Allies of the caster take half — friendly fire is a real planning cost.
export function novaVictims(state, caster, tx, ty) {
  const victims = [];
  for (let y = ty - 1; y <= ty + 1; y++) {
    for (let x = tx - 1; x <= tx + 1; x++) {
      if (Math.abs(x - tx) + Math.abs(y - ty) > 1) continue;
      const u = unitAt(state, x, y);
      if (u) victims.push(u);
    }
  }
  return victims;
}

export function resolveNova(state, caster, tx, ty) {
  const power = ABILITIES.nova.power;
  return novaVictims(state, caster, tx, ty).map((victim) => {
    const raw = victim.side === caster.side ? Math.ceil(power / 2) : power;
    const dmg = applyDamage(victim, raw);
    return {
      kind: 'nova', attackerId: caster.id, defenderId: victim.id,
      hit: true, crit: false, dmg, killed: !victim.alive, x: victim.x, y: victim.y,
    };
  });
}

export function healAmount(caster) {
  return ABILITIES.mend.power;
}

export function resolveMend(state, caster, ally) {
  const before = ally.hp;
  ally.hp = Math.min(ally.maxHp, ally.hp + healAmount(caster));
  const cured = ally.poison > 0;
  ally.poison = 0;
  ally.poisonTurns = 0;
  return {
    kind: 'mend', attackerId: caster.id, defenderId: ally.id,
    healed: ally.hp - before, cured, x: ally.x, y: ally.y,
  };
}

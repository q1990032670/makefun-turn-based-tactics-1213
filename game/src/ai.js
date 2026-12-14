// The enemy brain (also used to autopilot heroes in the headless simulator).
// For every tile a unit can reach, it scores the best action available from
// there — expected damage, kills, healing, poison, cover, and how exposed
// the tile leaves the unit — then takes the highest-scoring plan.

import { ABILITIES } from './data.js';
import { canCounter, novaVictims, strikeStats } from './combat.js';
import { manhattan, pathTo, reachableTiles, terrainAt } from './pathfind.js';
import { abilityReady, attackTargetsFrom, livingUnits, mendTargetsFrom } from './state.js';

const foeSide = (unit) => (unit.side === 'player' ? 'enemy' : 'player');

// Rough value of removing a unit: healers and casters are worth hunting.
function targetValue(unit) {
  const base = { cleric: 16, acolyte: 16, mage: 13, hexer: 13, archer: 12, captain: 30 };
  return base[unit.cls] ?? 9;
}

// Expected damage of a strike, crits folded in.
function expectedDamage(state, attacker, defender, opts = {}) {
  const s = strikeStats(state, attacker, defender, opts);
  const critBonus = 1 + (s.crit / 100) * 0.6;
  return { ...s, expected: (s.hit / 100) * s.dmg * critBonus };
}

// How much damage the opposing side could deal to `unit` standing on (x, y),
// counting only foes already in range of that tile. A caution signal, not a
// full search — enough to keep mages out of spear reach.
function exposureAt(state, unit, x, y) {
  let threat = 0;
  for (const foe of livingUnits(state, foeSide(unit))) {
    const d = manhattan(foe.x, foe.y, x, y);
    if (d >= foe.range[0] && d <= foe.range[1]) {
      threat += Math.max(1, foe.atk - unit.def - terrainAt(state, x, y).def) * 0.8;
    }
  }
  return threat;
}

function scoreAttack(state, unit, foe, abilityId) {
  const mine = expectedDamage(state, unit, foe, abilityId ? { ability: abilityId } : {});
  let score = mine.expected * 2.2;
  if (mine.dmg >= foe.hp + foe.shield) score += 26 + targetValue(foe); // a kill
  else score += targetValue(foe) * 0.35;
  if (foe.hp <= foe.maxHp * 0.4) score += 6; // finish the wounded
  if (abilityId && ABILITIES[abilityId].poison && foe.poison === 0) {
    score += ABILITIES[abilityId].poison * ABILITIES[abilityId].poisonTurns * 1.1;
  }
  const noCounter = abilityId === 'longshot';
  if (!noCounter && canCounter(state, unit, foe) && mine.dmg < foe.hp + foe.shield) {
    score -= expectedDamage(state, foe, unit).expected * 1.5;
  }
  return score;
}

function scoreNova(state, unit, tx, ty) {
  let score = -4; // spending the cooldown should beat a plain strike clearly
  for (const victim of novaVictims(state, unit, tx, ty)) {
    const raw = victim.side === unit.side ? Math.ceil(ABILITIES.nova.power / 2) : ABILITIES.nova.power;
    if (victim.side !== unit.side) {
      score += Math.min(raw, victim.hp + victim.shield) * 2.2;
      if (raw >= victim.hp + victim.shield) score += 26 + targetValue(victim);
    } else {
      score -= Math.min(raw, victim.hp) * 2.6;
      if (raw >= victim.hp + victim.shield) score -= 60;
    }
  }
  return score;
}

// Best plan for `unit` this phase: {dest, path, action, score}.
// action: {type:'attack'|'ability'|'mend'|'nova'|'bulwark'|'wait', ...}
export function chooseAction(state, unit) {
  const foes = livingUnits(state, foeSide(unit));
  const reach = reachableTiles(state, unit);
  const stops = [...reach.values()];
  const homeX = unit.x;
  const homeY = unit.y;
  const isHealer = unit.ability === 'mend';
  const hurtAllies = mendTargetsFrom(state, unit, unit.x, unit.y).length > 0;
  let best = null;

  const consider = (stop, action, score) => {
    const jitter = state.rng.next() * 0.6;
    if (!best || score + jitter > best.score) {
      best = { dest: { x: stop.x, y: stop.y }, path: pathTo(stop), action, score: score + jitter };
    }
  };

  for (const stop of stops) {
    unit.x = stop.x;
    unit.y = stop.y;
    const terrain = terrainAt(state, stop.x, stop.y);
    const exposure = exposureAt(state, unit, stop.x, stop.y);
    const caution = unit.hp <= unit.maxHp * 0.45 ? 1.8 : 1.05;
    // Standing still is fine; wandering for its own sake is not.
    let position = terrain.def * 1.6 + terrain.avoid * 0.06 - exposure * caution;
    if (terrain.heal > 0 && unit.hp < unit.maxHp) position += 5;
    const nearestFoe = Math.min(...foes.map((f) => manhattan(stop.x, stop.y, f.x, f.y)), 99);
    // Advance toward the fight, but ranged units and healers keep a buffer.
    const idealGap = isHealer ? 3 : unit.range[1] >= 2 ? 2 : 1;
    position -= Math.abs(nearestFoe - idealGap) * (nearestFoe > idealGap ? 1.15 : 0.7);
    if (unit.cls === 'captain') position -= manhattan(stop.x, stop.y, 5, 1) * 2.4; // hold the keep steps

    // Basic attacks and targeted abilities.
    for (const foe of attackTargetsFrom(state, unit, stop.x, stop.y)) {
      consider(stop, { type: 'attack', targetId: foe.id }, position + scoreAttack(state, unit, foe, null));
      if (abilityReady(unit) && (unit.ability === 'venom' || unit.ability === 'hex')) {
        consider(stop, { type: 'ability', ability: unit.ability, targetId: foe.id },
          position + scoreAttack(state, unit, foe, unit.ability) + 2);
      }
    }
    if (abilityReady(unit) && unit.ability === 'longshot') {
      for (const foe of attackTargetsFrom(state, unit, stop.x, stop.y, 'longshot')) {
        consider(stop, { type: 'ability', ability: 'longshot', targetId: foe.id },
          position + scoreAttack(state, unit, foe, 'longshot'));
      }
    }
    // Ember Nova on any tile within range 3 that catches a foe.
    if (abilityReady(unit) && unit.ability === 'nova') {
      for (const foe of foes) {
        if (manhattan(stop.x, stop.y, foe.x, foe.y) <= 3) {
          consider(stop, { type: 'nova', ability: 'nova', tx: foe.x, ty: foe.y },
            position + scoreNova(state, unit, foe.x, foe.y));
        }
      }
    }
    // Mend the most wounded reachable ally.
    if (isHealer) {
      for (const ally of mendTargetsFrom(state, unit, stop.x, stop.y)) {
        const missing = ally.maxHp - ally.hp;
        const value = Math.min(missing, ABILITIES.mend.power) * 2.4 + (ally.poison ? 7 : 0);
        consider(stop, { type: 'mend', ability: 'mend', targetId: ally.id }, position + value);
      }
    }
    // Bulwark when threatened or hurt and nothing better is on offer.
    if (abilityReady(unit) && unit.ability === 'bulwark' && (exposure > 4 || unit.hp < unit.maxHp * 0.6)) {
      consider(stop, { type: 'bulwark', ability: 'bulwark' }, position + 9);
    }
    // Waiting in a good spot (also the fallback that drives advancement).
    consider(stop, { type: 'wait' }, position + (hurtAllies && isHealer ? -6 : 0));
  }

  unit.x = homeX;
  unit.y = homeY;
  return best;
}

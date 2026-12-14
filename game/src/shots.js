// Deterministic screenshot scenes (?shot=cover|title|battle|victory).
// Each arranges a real battle state through the same code paths a player
// uses — selection, move range, forecast, ability targeting — then freezes
// time so the capture is stable. Also accepts the starter's start/play/end.

import { pushLog } from './state.js';

function place(state, name, x, y, hp) {
  const unit = state.units.find((u) => u.name === name);
  if (!unit) return null;
  unit.x = x;
  unit.y = y;
  unit.vx = x;
  unit.vy = y;
  if (hp !== undefined) unit.hp = hp;
  return unit;
}

function freeze(api) {
  api.game.still = true;
  api.game.frozenTime = 5000;
}

// Cover: mid-battle at Pinewatch — Sella selected with her move range and
// targets lit, a damage forecast open, poison and a shield in play.
function coverScene(api) {
  const { game } = api;
  api.startMap(1, 20261214);
  const state = game.state;
  state.turn = 4;
  const bram = place(state, 'Bram', 5, 4, 27);
  bram.shield = 8;
  bram.bulwark = 2;
  const sella = place(state, 'Sella', 4, 5, 24);
  place(state, 'Odric', 2, 6, 18);
  place(state, 'Mira', 3, 7, 26);
  const fen = place(state, 'Fen', 6, 6, 21);
  fen.acted = true;
  const vetch = place(state, 'Vetch', 6, 4, 13);
  vetch.poison = 4;
  vetch.poisonTurns = 2;
  const ghor = place(state, 'Ghor the Younger', 7, 5, 29);
  place(state, 'Pike', 7, 3, 26);
  place(state, 'Moth', 9, 3, 22);
  place(state, 'Pale Ana', 9, 5, 20);
  place(state, 'Sable', 8, 7, 24);
  place(state, 'Sarn', 8, 6, 17);
  state.log = [];
  pushLog(state, '<b>Fen</b> strikes <b>Vetch</b> for <span class="dmg">9</span>, poisoning them.');
  pushLog(state, '<b>Bram</b> raises <b>Bulwark</b> — shield 8, allies beside them +2 defense.');
  pushLog(state, '<b>Mira</b> mends <b>Odric</b> for <span class="heal">8 HP</span>.');
  pushLog(state, 'Sella has <b>Ghor the Younger</b> in bowshot. The forecast says go.');
  api.selectHero(sella, { sound: false });
  game.hover = { x: ghor.x, y: ghor.y };
  game.cursor = { x: ghor.x, y: ghor.y };
  game.path = [{ x: 4, y: 5 }, { x: 4, y: 4 }, { x: 4, y: 3 }];
  api.addFloater(vetch.x, vetch.y, '−9', '#fff3c9');
  game.floaters[game.floaters.length - 1].born = game.frozenTime - 260;
  api.refresh();
}

// Title: campaign select over the Ashen Keep, two chapters already starred.
function titleScene(api) {
  const { game } = api;
  game.progress = { unlocked: 2, stars: [3, 2, 0] };
  api.startMap(2, 20261214);
  api.showTitle();
  api.refresh();
}

// Battle: Odric lining up Ember Nova on the keep bridge, blast preview lit.
function battleScene(api) {
  const { game } = api;
  api.startMap(2, 20261214);
  const state = game.state;
  state.turn = 3;
  place(state, 'Bram', 5, 5, 30);
  place(state, 'Sella', 3, 6, 24);
  const odric = place(state, 'Odric', 5, 6, 22);
  place(state, 'Mira', 6, 7, 26);
  place(state, 'Fen', 8, 5, 19);
  place(state, 'Captain Vex', 5, 1, 42);
  place(state, 'Ghor', 4, 2, 33);
  place(state, 'Brakk', 6, 2, 24);
  place(state, 'Pike', 5, 3, 21);
  place(state, 'Moth', 3, 1, 22);
  place(state, 'Sable', 3, 4, 24);
  state.log = [];
  pushLog(state, '<b>Pike</b> holds the bridge. <b>Ghor</b> and <b>Brakk</b> crowd behind him.');
  pushLog(state, 'Odric smiles. Bunched enemies are what <b>Ember Nova</b> is for.');
  api.selectHero(odric, { sound: false });
  api.armAbility();
  game.aoe = { x: 5, y: 3 };
  game.hover = { x: 5, y: 3 };
  game.cursor = { x: 5, y: 3 };
  api.refresh();
}

// Victory: the Ashen Keep cleared in eight turns, three stars.
function victoryScene(api) {
  const { game } = api;
  api.startMap(2, 20261214);
  const state = game.state;
  state.turn = 8;
  state.over = true;
  state.result = 'victory';
  state.stats = { damageDealt: 186, damageTaken: 74, healed: 44, kills: 6, heroesLost: 0 };
  place(state, 'Bram', 5, 2, 19);
  place(state, 'Sella', 3, 4, 17);
  place(state, 'Odric', 6, 4, 14);
  place(state, 'Mira', 5, 5, 22);
  place(state, 'Fen', 7, 3, 12);
  for (const unit of state.units) {
    if (unit.side === 'enemy') { unit.alive = false; unit.hp = 0; }
  }
  api.selectHero(null, { sound: false });
  api.showEnd();
  api.refresh();
}

export function setupShot(name, api) {
  freeze(api);
  switch (name) {
    case 'cover': case 'play': coverScene(api); break;
    case 'title': case 'start': titleScene(api); break;
    case 'battle': battleScene(api); break;
    case 'victory': case 'end': victoryScene(api); break;
    default: coverScene(api); break;
  }
}

// Ember Banner Tactics — static game data: terrain, unit classes, abilities
// and the three campaign maps. Pure data, no DOM, so the headless simulator
// imports the same tables the browser game uses.

export const BOARD_W = 12;
export const BOARD_H = 9;

// Terrain keyed by the character used in map rows.
// cost: movement points to enter (Infinity = impassable).
// def: damage soaked by a defender standing here.
// avoid: hit-chance penalty for attackers shooting into this tile.
// heal: HP restored at the start of the owner's phase.
export const TERRAIN = {
  '.': { id: 'plain',   label: 'Plain',   cost: 1,        def: 0, avoid: 0,  heal: 0, blurb: 'Open ground. No cover.' },
  'R': { id: 'road',    label: 'Road',    cost: 1,        def: 0, avoid: 0,  heal: 0, blurb: 'A worn track. Fast, exposed.' },
  'F': { id: 'forest',  label: 'Forest',  cost: 2,        def: 2, avoid: 15, heal: 0, blurb: '+2 defense, attackers −15% to hit. Costs 2 to enter.' },
  'H': { id: 'hill',    label: 'Hill',    cost: 2,        def: 1, avoid: 5,  heal: 0, blurb: '+1 defense, +10% to hit, ranged units +1 max range.' },
  '~': { id: 'water',   label: 'River',   cost: Infinity, def: 0, avoid: 0,  heal: 0, blurb: 'Too deep to cross. Find a bridge.' },
  '=': { id: 'bridge',  label: 'Bridge',  cost: 1,        def: 0, avoid: 0,  heal: 0, blurb: 'The only way across. A perfect chokepoint.' },
  '#': { id: 'fort',    label: 'Fort',    cost: 2,        def: 3, avoid: 10, heal: 4, blurb: '+3 defense, attackers −10% to hit, heals 4 each turn.' },
  'V': { id: 'village', label: 'Village', cost: 1,        def: 1, avoid: 5,  heal: 5, blurb: '+1 defense and heals 5 each turn. Rest here.' },
  'M': { id: 'mountain',label: 'Crag',    cost: Infinity, def: 0, avoid: 0,  heal: 0, blurb: 'Sheer rock. Impassable.' },
  'L': { id: 'lava',    label: 'Emberflow', cost: Infinity, def: 0, avoid: 0, heal: 0, blurb: 'Molten ember. Nothing crosses it.' },
};

// Abilities: one per class, on a cooldown counted in the owner's phases.
// kind drives targeting: self / ally / enemy / tile (area).
export const ABILITIES = {
  bulwark: {
    id: 'bulwark', label: 'Bulwark', kind: 'self', cooldown: 3,
    blurb: 'Raise a shield of 8 HP and give adjacent allies +2 defense until your next turn.',
  },
  longshot: {
    id: 'longshot', label: 'Longshot', kind: 'enemy', cooldown: 2, rangeBonus: 2, hitBonus: 25, dmgBonus: 2,
    blurb: 'A careful shot at +2 range, +25% to hit, +2 damage. The target cannot counter.',
  },
  nova: {
    id: 'nova', label: 'Ember Nova', kind: 'tile', cooldown: 3, radius: 1, power: 9,
    blurb: 'Detonate a tile within range 3: every unit on or beside it takes 9 fire damage (halved for allies).',
  },
  mend: {
    id: 'mend', label: 'Mend', kind: 'ally', cooldown: 0, power: 11,
    blurb: 'Restore 11 HP to an ally within range 2 and cure poison. Usable every turn.',
  },
  venom: {
    id: 'venom', label: 'Venom Strike', kind: 'enemy', cooldown: 3, poison: 4, poisonTurns: 2,
    blurb: 'Strike normally and poison the target: 4 damage at the start of each of its next 2 turns.',
  },
  hex: {
    id: 'hex', label: 'Wither Hex', kind: 'enemy', cooldown: 3, poison: 3, poisonTurns: 2,
    blurb: 'A cursed bolt that poisons for 3 damage over the next 2 turns.',
  },
};

// Unit classes. range is [min, max] in Manhattan tiles.
export const CLASSES = {
  knight: {
    id: 'knight', label: 'Knight', weapon: 'Emberbrand sword', color: '#ffd76b', dark: '#8a6420',
    hp: 38, move: 4, atk: 11, def: 5, spd: 4, range: [1, 1], ability: 'bulwark',
    blurb: 'A wall with a sword. Holds bridges and fort gates while the others work.',
  },
  archer: {
    id: 'archer', label: 'Archer', weapon: 'Yew longbow', color: '#7ee08a', dark: '#2e6b3a',
    hp: 25, move: 5, atk: 10, def: 2, spd: 7, range: [2, 3], ability: 'longshot',
    blurb: 'Kills from three tiles away — but cannot answer a blade at arm’s length.',
  },
  mage: {
    id: 'mage', label: 'Ember Mage', weapon: 'Cinder staff', color: '#ff9a3c', dark: '#8a4516',
    hp: 24, move: 4, atk: 13, def: 1, spd: 5, range: [1, 2], ability: 'nova',
    blurb: 'Fragile, devastating. Ember Nova punishes enemies that bunch together.',
  },
  cleric: {
    id: 'cleric', label: 'Cleric', weapon: 'Dawn mace', color: '#fff3c9', dark: '#9a8438',
    hp: 26, move: 4, atk: 7, def: 3, spd: 5, range: [1, 2], ability: 'mend',
    blurb: 'Mends wounds and cures poison. Keep her behind the knight.',
  },
  rogue: {
    id: 'rogue', label: 'Rogue', weapon: 'Twin daggers', color: '#c39bff', dark: '#5a3d8a',
    hp: 28, move: 6, atk: 10, def: 2, spd: 9, range: [1, 1], ability: 'venom',
    blurb: 'Fastest feet in the Vale. +50% damage when flanking a distracted foe.',
  },
  brute: {
    id: 'brute', label: 'Brute', weapon: 'War axe', color: '#ff8a5c', dark: '#7a3315',
    hp: 34, move: 4, atk: 11, def: 4, spd: 3, range: [1, 1], ability: 'bulwark',
    blurb: 'Slow, huge, and hits like a falling gate.',
  },
  skirmisher: {
    id: 'skirmisher', label: 'Skirmisher', weapon: 'Ash spear', color: '#ff5a6e', dark: '#7a2233',
    hp: 26, move: 5, atk: 9, def: 2, spd: 7, range: [1, 2], ability: 'venom',
    blurb: 'A spear that reaches two tiles. Never let one stand beside your mage.',
  },
  hexer: {
    id: 'hexer', label: 'Hexer', weapon: 'Wither wand', color: '#e06bd8', dark: '#6b2a66',
    hp: 22, move: 4, atk: 11, def: 1, spd: 5, range: [1, 2], ability: 'hex',
    blurb: 'Poison and curses from the back rank.',
  },
  acolyte: {
    id: 'acolyte', label: 'Acolyte', weapon: 'Pale censer', color: '#d8d3e8', dark: '#5d5878',
    hp: 24, move: 4, atk: 6, def: 2, spd: 5, range: [1, 2], ability: 'mend',
    blurb: 'Keeps the enemy line standing. Kill the healer first.',
  },
  stalker: {
    id: 'stalker', label: 'Stalker', weapon: 'Grave knife', color: '#9ad1ff', dark: '#2c4a6b',
    hp: 24, move: 6, atk: 9, def: 2, spd: 9, range: [1, 1], ability: 'venom',
    blurb: 'Circles through the pines looking for a soft target.',
  },
  captain: {
    id: 'captain', label: 'Ash Captain', weapon: 'Banner of Cinders', color: '#ffb03c', dark: '#6e3a08',
    hp: 42, move: 4, atk: 13, def: 5, spd: 6, range: [1, 1], ability: 'bulwark',
    blurb: 'Captain Vex, who burned the Vale. Bring him down and the war ends.',
  },
};

// The five heroes who march through the whole campaign.
export const HEROES = [
  { cls: 'knight', name: 'Bram' },
  { cls: 'archer', name: 'Sella' },
  { cls: 'mage',   name: 'Odric' },
  { cls: 'cleric', name: 'Mira' },
  { cls: 'rogue',  name: 'Fen' },
];

// Campaign maps. rows are BOARD_H strings of BOARD_W terrain characters.
// spawns: [classOrHeroIndex, x, y, name?] — heroes by index, enemies by class.
export const MAPS = [
  {
    id: 'ember-ford',
    chapter: 'Chapter I',
    name: 'Ember Ford',
    objective: 'Rout the enemy force',
    objectiveKind: 'rout',
    par: 7,
    intro: 'Raiders hold the far bank of the Ember. Cross the bridge — or wade the shallows of their pride and make them come to you.',
    rows: [
      '..FF..~...F.',
      '.F....~.F...',
      '....H.~..H..',
      '..F...=...F.',
      '......=..#..',
      '.H....~.....',
      '...F..~.F...',
      '..V...~...F.',
      '....F.~..H..',
    ],
    heroes: [[0, 2, 4], [1, 1, 3], [2, 1, 5], [3, 2, 6], [4, 3, 2]],
    enemies: [
      ['skirmisher', 9, 3, 'Pike'],
      ['brute', 8, 4, 'Ghor'],
      ['skirmisher', 9, 5, 'Sarn'],
      ['hexer', 10, 2, 'Moth'],
      ['acolyte', 10, 6, 'Pale Ana'],
    ],
  },
  {
    id: 'pinewatch-ruins',
    chapter: 'Chapter II',
    name: 'Pinewatch Ruins',
    objective: 'Rout the enemy force',
    objectiveKind: 'rout',
    par: 10,
    intro: 'The old watch-fort is a nest of stalkers. The pines hide blades — but they hide yours, too. Take the twin forts and hold them.',
    rows: [
      '.FF..M..FF..',
      'FF...M.F..#.',
      '..F..M...F..',
      '.H......F...',
      '...FF..H....',
      '.F..##..F.F.',
      '..F.##......',
      '.V....M..F..',
      '..FF..M...H.',
    ],
    heroes: [[0, 2, 4], [1, 1, 5], [2, 1, 3], [3, 2, 6], [4, 3, 7]],
    enemies: [
      ['stalker', 8, 2, 'Vetch'],
      ['brute', 9, 4, 'Ghor the Younger'],
      ['skirmisher', 8, 5, 'Pike'],
      ['hexer', 10, 3, 'Moth'],
      ['acolyte', 10, 5, 'Pale Ana'],
      ['stalker', 7, 7, 'Sable'],
      ['skirmisher', 9, 7, 'Sarn'],
    ],
  },
  {
    id: 'ashen-keep',
    chapter: 'Chapter III',
    name: 'The Ashen Keep',
    objective: 'Defeat Captain Vex',
    objectiveKind: 'boss',
    par: 9,
    intro: 'Captain Vex waits on the keep steps behind a moat of emberflow. One bridge, six guards, and the man who burned the Vale.',
    rows: [
      '..M..##..M..',
      '.M...##...M.',
      '....F..F....',
      '.LL..==..LL.',
      '.LL......LL.',
      '..F..HH..F..',
      '.V...FF.....',
      '....F....F..',
      '..H......H..',
    ],
    heroes: [[0, 5, 7], [1, 3, 7], [2, 7, 7], [3, 5, 8], [4, 8, 6]],
    enemies: [
      ['captain', 5, 1, 'Captain Vex'],
      ['brute', 4, 2, 'Ghor'],
      ['skirmisher', 7, 2, 'Brakk'],
      ['hexer', 3, 1, 'Moth'],
      ['skirmisher', 5, 3, 'Pike'],
      ['stalker', 3, 4, 'Sable'],
    ],
  },
];

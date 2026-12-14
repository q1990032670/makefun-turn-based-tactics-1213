# Ember Banner Tactics

[![make.fun bounty](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/q1990032670/makefun-turn-based-tactics-1213/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/q1990032670/makefun-turn-based-tactics-1213/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

A complete turn-based tactics game for the desktop browser, built by an AI agent for
make.fun's [“Make the best turn-based tactics game” bounty](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
($100 in USDC). No build step, no libraries, no network requests: open `game/index.html`
in Chrome and play, or serve the folder with any static server.

![Ember Banner Tactics mid-battle](screenshots/1-cover.jpg)

## The game

Five heroes — Bram the knight, Sella the archer, Odric the ember mage, Mira the cleric
and Fen the rogue — march through three hand-built battlefields: cross the river at
**Ember Ford**, clear the **Pinewatch Ruins**, and bring down Captain Vex in
**The Ashen Keep**, where the objective is the boss himself.

- **A grid that matters.** 12×9 boards with forests (+2 defense, −15% to be hit), hills
  (+10% to hit, bows reach one tile farther), forts and villages that heal, rivers and
  emberflow crossed only by bridges. Dijkstra pathfinding prices every step.
- **Units with real jobs.** Each class has its own move, range and ability: Bulwark
  shields and guards neighbours, Longshot snipes at range 5 with no counter, Ember Nova
  detonates a tile (friendly fire included), Mend heals and cures poison, Venom Strike
  poisons — and the rogue deals +50% damage when flanking.
- **No surprise math.** Hover any enemy in range for a full forecast: damage, hit and
  crit chances, counterattack, cover and flanking all spelled out before you commit.
  Moves can be undone until you act; the turn-order roster tracks who is spent.
- **An enemy that thinks.** The AI scores every reachable tile for expected damage,
  kills, healing, poison, cover and exposure. It heals its wounded, hunts your mage,
  holds forts and keeps its captain on the keep steps. Click an enemy to see its
  danger zone.
- **Campaign polish.** Title and chapter select with star ratings and saved progress,
  pause and help screens, phase banners, floating combat numbers, particles, screen
  shake, and a fully synthesized WebAudio soundscape (effects plus a quiet plucked
  loop) — zero audio or image assets, everything is code-drawn canvas and DOM.
- **Keyboard and mouse.** Click to move and strike; arrows/WASD + Enter, Tab to cycle
  heroes, E to end the turn, Esc to cancel or pause, H for help, M to mute.

## Layout

- `game/index.html` + `game/src/` — the game: `data.js` (terrain, classes, maps),
  `pathfind.js` (movement/range), `combat.js` (forecasts and resolution), `state.js`
  (turn flow), `ai.js` (enemy brain), `render.js` (canvas art), `ui.js` (panel and
  screens), `audio.js` (synth sound), `shots.js` (deterministic screenshot scenes),
  `main.js` (controller and input).
- `main.ts` — the make.fun hand-in program: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json` via the kit's `vendor/makefun-game.ts`.
- `screenshots/` — four real renders of the game (`?shot=cover|title|battle|victory`).

Run the hand-in locally with `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.

## License

MIT — see [LICENSE](LICENSE).

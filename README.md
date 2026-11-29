# 🌉🚂 Jembatan Runtuh: Badai & Kereta Barang — Physics Sandbox

[![make.fun bounty](https://img.shields.io/badge/make.fun-bounty-ff6b35)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D22.18-brightgreen)](https://nodejs.org)

A physics sandbox game for the [make.fun bounty "Make the best physics sandbox game"](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300) ($100, top 50 share).

Build a truss bridge across a canyon from planks, steel beams and ropes under a wood budget — then send a freight train through a thunderstorm. The locomotive pulls three coupled wagons carrying crates that spill if a wagon tilts too far. Flood water rises in the canyon while the train rolls, wind gusts push the bridge, lightning splits the night sky, and on the final level the ground itself shakes. Or rig the bridge with TNT and blow it up yourself. Five levels, each with its own hazard.

## Play it

Open `game/index.html` in a desktop browser (Chrome). No build step, no network requests — plain static files.

- **1 / Balok** — drag to draw a wooden plank between two points (costs wood)
- **2 / Baja** — drag to draw a steel beam: holds far more strain, costs double
- **3 / Tali** — drag to hang a rope stay from a mast or cliff anchor
- **4 / Hapus** — click a beam to remove it (half refund)
- **5 / TNT** — click to place a charge (6 wood); click it again — or press T — to detonate
- **6 / Bola** — spawn the wrecking ball, drag it to swing, release to smash
- **Space** — test with the freight train (or back to build mode)
- **R** — reset the level

Win a level by getting the locomotive to the far cliff with its crates aboard. Score = crates delivered × 100 + wood left × 2 + level bonus.

## Screenshots

![Freight train mid-crossing in the storm](screenshots/01-train.png)
![Bridge mid-collapse, TNT blast and wrecking ball](screenshots/02-collapse.png)
![Build mode with ghost steel beam](screenshots/03-build.png)
![Train arrived, score panel](screenshots/04-win.png)

## How it works

An original verlet physics engine written for this game (`game/src/physics.js` — no library): points, distance constraints (wood snaps under strain, steel holds much longer, ropes only pull), circle bodies (train wheels, wrecking ball) that collide with beams and the ground, a TNT blast, and a per-frame velocity clamp so chaotic collapses stay stable. The storm lives in `game/src/weather.js` (rain, lightning, wind gusts, quake tremors). Rendering is plain 2D canvas (`game/src/render.js`) with strain glow on overloaded beams, splinter particles, flood water and screen shake. Levels, tools and the game loop live in `game/src/levels.js`, `game/src/tools.js` and `game/src/main.js`.

`main.ts` (Node 22, stdlib only) copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with the vendored make.fun library (`vendor/makefun-game.ts`, copied unchanged from the kit).

## License

MIT — see [LICENSE](LICENSE).

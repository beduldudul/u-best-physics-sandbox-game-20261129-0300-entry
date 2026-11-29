# 🌉 Jembatan Runtuh — Physics Sandbox

[![make.fun bounty](https://img.shields.io/badge/make.fun-bounty-ff6b35)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D22.18-brightgreen)](https://nodejs.org)

A physics sandbox game for the [make.fun bounty "Make the best physics sandbox game"](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300) ($100, top 50 share).

Build a bridge across a canyon from planks and ropes under a wood budget, then drive a cart across it. Beams strain, crack and snap under load. Or swing the wrecking ball and smash your own bridge. Three levels: wider gaps, and wind on level 3.

## Play it

Open `game/index.html` in a desktop browser (Chrome). No build step, no network requests — plain static files.

- **1 / Balok** — drag to draw a wooden plank between two points (costs wood)
- **2 / Tali** — drag to hang a rope stay from a mast or cliff anchor
- **3 / Hapus** — click a beam to remove it (half refund)
- **4 / Bola** — spawn the wrecking ball, drag it to swing, release to smash
- **Space** — test with the cart (or back to build mode)
- **R** — reset the level

Win a level by getting the cart to the far cliff. Score = distance crossed + wood left over.

## Screenshots

![Cart mid-crossing](screenshots/01-cross.png)
![Bridge mid-collapse, wrecking ball swinging](screenshots/02-collapse.png)
![Build mode with ghost plank](screenshots/03-build.png)
![Level complete, score panel](screenshots/04-win.png)

## How it works

An original verlet physics engine written for this game (`game/src/physics.js` — no library): points, distance constraints (planks break when strain passes a threshold, ropes only pull), and circle bodies (cart wheels, wrecking ball) that collide with beams and the ground. Rendering is plain 2D canvas (`game/src/render.js`) with strain glow on overloaded beams, splinter particles and screen shake. Levels, tools and the game loop live in `game/src/levels.js`, `game/src/tools.js` and `game/src/main.js`.

`main.ts` (Node 22, stdlib only) copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with the vendored make.fun library (`vendor/makefun-game.ts`, copied unchanged from the kit).

## License

MIT — see [LICENSE](LICENSE).

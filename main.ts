// Jembatan Runtuh: Badai & Kereta Barang — main.ts (Node 22, standard library only)
//
// The entrypoint for the best-physics-sandbox-game bounty (v2 entry).
// The v2 game is a bridge-builder sequel: a freight train (locomotive +
// three coupled wagons carrying spillable crates) crosses a canyon in a
// thunderstorm, with rising flood water, wind gusts, lightning, quake
// tremors, steel beams and TNT demolition as new mechanics.
// It hands in this directory's game/ folder (plain static files:
// game/index.html and its classic <script> files, no library, no
// network request) plus the 3–4 real screenshots under screenshots/,
// and writes /output/dossier.json with the vendored make.fun library.
//
// Run locally to check the dossier builds:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps for this bounty: at most 4 screenshots, each at
// most 256 KiB; game/ at most 993 files / 48 MiB, paths under 1000 bytes;
// the dossier text itself capped at 160 KiB.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  const shots = readdirSync(join(out, 'screenshots')).filter((f) => !f.startsWith('.'));
  console.log(
    `Jembatan Runtuh: Badai & Kereta Barang: dossier written to ${join(out, 'dossier.json')} ` +
    `(${shots.length} screenshots, ${Buffer.byteLength(dossier)} bytes)`,
  );
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}

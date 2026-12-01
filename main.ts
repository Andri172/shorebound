// Shorebound's hand-in program (Node 22, standard library only).
//
// The game itself is the static site in game/ — index.html and its ES modules,
// no build step, nothing fetched. This program does the one job the bounty
// asks of it: copy game/ and screenshots/ into the output directory and write
// dossier.json there with the kit's buildDossier, under the scorer's caps.
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// If buildDossier refuses the entry (a screenshot over the cap, too many
// files, a path too long), the refusal is printed and the exit code is 1 —
// run it locally and read that before submitting.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps, as the kit states them: at most 4 screenshots of
// 256 KiB each, at most 993 files and 48 MiB under game/, no game/ path over
// 1,000 bytes, and the dossier's source text capped at 160 KiB.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`main.ts: wrote ${join(out, 'dossier.json')} (${dossier.length} bytes)`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written — buildDossier refused this entry: ${err.message}`);
  console.error('main.ts: fix the file it names (see the caps in this program) and run again.');
  process.exitCode = 1;
}

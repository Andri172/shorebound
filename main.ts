// Shorebound — the hand-in program (Node 22, standard library only). It
// copies game/ and screenshots/ from beside this file to /output (or
// $MAKEFUN_OUTPUT_DIR outside the grader) and writes /output/dossier.json,
// the summary the judge reads, using the vendored make.fun library.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The run must be deterministic: two runs write the same bytes. Screenshots
// are optional at build time — an empty screenshots/ folder is copied as-is
// and buildDossier reports the missing cover, so capture the real renders
// before the final hand-in.

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps: text capped at 160 KiB, at most 4 screenshots of
// 256 KiB each, game/ at most 993 files and directories and 48 MiB in all,
// every path under game/ at most 1000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyTree(src, dest) {
  if (!existsSync(src)) return false;
  cpSync(src, dest, { recursive: true });
  return true;
}

mkdirSync(out, { recursive: true });
copyTree(join(here, 'game'), join(out, 'game'));
mkdirSync(join(out, 'screenshots'), { recursive: true });
copyTree(join(here, 'screenshots'), join(out, 'screenshots'));

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  const shotNames = existsSync(join(out, 'screenshots'))
    ? readdirSync(join(out, 'screenshots')).filter((n) => !n.startsWith('.'))
    : [];
  console.log(`dossier.json written to ${join(out, 'dossier.json')} (${shotNames.length} screenshot${shotNames.length === 1 ? '' : 's'}: ${shotNames.join(', ') || 'none yet'})`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  console.error(listRefusals(out));
  process.exitCode = 1;
}

// Every refusal buildDossier would make, one line each, so a failed local
// run names all of them at once instead of stopping at the first.
function listRefusals(dir) {
  const found = [];
  const gameDir = join(dir, 'game');
  const shotsDir = join(dir, 'screenshots');
  let entries = 0;
  let bytes = 0;
  const walk = (path, rel) => {
    for (const name of readdirSync(path)) {
      const full = join(path, name);
      const shown = rel ? `${rel}/${name}` : name;
      const st = statSync(full);
      entries++;
      if (Buffer.byteLength(shown) > caps.game_path_max_bytes) {
        found.push(`game/${shown}: path is over ${caps.game_path_max_bytes} bytes`);
      }
      if (st.isDirectory()) walk(full, shown);
      else if (st.isFile()) bytes += st.size;
      else found.push(`game/${shown}: not a plain file or directory`);
    }
  };
  try {
    walk(gameDir, '');
  } catch {
    found.push('game/ is missing or unreadable');
  }
  if (entries > caps.game_max_files) found.push(`game/ has ${entries} entries (max ${caps.game_max_files})`);
  if (bytes > caps.game_max_bytes) found.push(`game/ is ${bytes} bytes (max ${caps.game_max_bytes})`);
  try {
    const index = statSync(join(gameDir, 'index.html'));
    if (!index.isFile()) found.push('game/index.html is not a file');
  } catch {
    found.push('game/index.html is missing');
  }
  try {
    const shots = readdirSync(shotsDir).filter((n) => !n.startsWith('.'));
    if (shots.length === 0) found.push('screenshots/ holds no image (the first by name is the cover)');
    if (shots.length > caps.screenshots.max) found.push(`screenshots/ has ${shots.length} files (max ${caps.screenshots.max})`);
    for (const name of shots) {
      const size = statSync(join(shotsDir, name)).size;
      if (size > caps.screenshots.max_bytes) found.push(`screenshots/${name} is ${size} bytes (max ${caps.screenshots.max_bytes})`);
    }
  } catch {
    found.push('screenshots/ is missing or unreadable');
  }
  return found.length === 0 ? '(no further refusals found)' : found.map((line) => `  ${line}`).join('\n');
}

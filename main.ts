// Ember Isle — the hand-in program (Node 22, standard library only).
// It copies this repository's game/ and screenshots/ beside this file
// into /output (or MAKEFUN_OUTPUT_DIR outside the grader) and writes
// /output/dossier.json with the kit's buildDossier, the summary the
// judge reads. It runs twice in the grader and both runs must write
// the same bytes, so it does nothing time- or order-dependent: the
// copies are plain file copies and the dossier is built from them.
//
// Run it locally first:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  buildDossier,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps, from the competition's gate: the dossier text is
// capped at 160 KiB; at most 4 screenshots of at most 256 KiB each;
// game/ holds at most 993 files and directories and 48 MiB in all,
// with no path over 1000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function fail(message: string): never {
  console.error(`main.ts: ${message}`);
  process.exit(1);
}

function checkInputs(): void {
  const gameDir = join(repoRoot, 'game');
  const shotsDir = join(repoRoot, 'screenshots');
  if (!existsSync(join(gameDir, 'index.html'))) {
    fail('game/index.html is missing — the page a browser opens');
  }
  if (!existsSync(shotsDir) || readdirSync(shotsDir).filter((name) => !name.startsWith('.')).length === 0) {
    fail('screenshots/ holds no image — the first by name is the cover');
  }
}

function copyTree(from: string, to: string): void {
  cpSync(from, to, { recursive: true });
}

function countGameEntries(dir: string): { entries: number; bytes: number } {
  let entries = 0;
  let bytes = 0;
  const stack: string[] = [dir];
  while (stack.length > 0) {
    const current = stack.pop()!;
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      entries += 1;
      const full = join(current, entry.name);
      const stat = lstatSync(full);
      if (entry.isDirectory()) stack.push(full);
      else if (entry.isFile()) bytes += stat.size;
      else fail(`game/${full.slice(dir.length + 1)} is not a plain file or directory`);
    }
  }
  return { entries, bytes };
}

checkInputs();
mkdirSync(outDir, { recursive: true });
copyTree(join(repoRoot, 'game'), join(outDir, 'game'));
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
copyTree(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'));

// Refuse early, with a plain reason, when the entry is one the sealed
// scorer would refuse: the local run is where that is read, not the grade.
const gameStats = countGameEntries(join(outDir, 'game'));
if (gameStats.entries > caps.game_max_files) {
  fail(`game/ has ${gameStats.entries} files and directories (max ${caps.game_max_files})`);
}
if (gameStats.bytes > caps.game_max_bytes) {
  fail(`game/ comes to ${gameStats.bytes} bytes (max ${caps.game_max_bytes})`);
}
const indexBytes = lstatSync(join(outDir, 'game', 'index.html')).size;
if (indexBytes > INDEX_HTML_MAX_BYTES) {
  fail(`game/index.html is ${indexBytes} bytes (max ${INDEX_HTML_MAX_BYTES})`);
}

try {
  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, caps));
} catch (err) {
  if (err instanceof DossierError) {
    const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
    const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
    const shots = readdirSync(join(outDir, 'screenshots')).filter((name) => !name.startsWith('.')).sort();
    const notes: string[] = [`buildDossier refused the entry: ${err.message}`];
    if (shots.length > maxShots) notes.push(`screenshots/ has ${shots.length} files (max ${maxShots})`);
    for (const name of shots) {
      const size = lstatSync(join(outDir, 'screenshots', name)).size;
      if (size > maxShotBytes) notes.push(`screenshots/${name} is ${size} bytes (max ${maxShotBytes})`);
    }
    fail(notes.join('\nmain.ts: '));
  }
  throw err;
}

const dossierBytes = lstatSync(join(outDir, 'dossier.json')).size;
console.log(
  `Ember Isle handed in: game/ (${gameStats.entries} entries, ${gameStats.bytes} bytes), ` +
  `${readdirSync(join(outDir, 'screenshots')).filter((n) => !n.startsWith('.')).length} screenshots, ` +
  `dossier.json (${dossierBytes} bytes) -> ${outDir}`,
);

// CRASHYARD's hand-in program. Node 22, standard library only.
//
// What it does: gather game/ and screenshots/ from the repository root
// next to this file, lay them out under /output, and write the dossier the
// sealed scorer reads — /output/dossier.json — using the vendored make.fun
// library in vendor/makefun-game.ts. The grader runs this program twice
// and demands byte-identical output both times, so there is no clock, no
// random choice and no network anywhere in here.
//
// To run it by hand outside the grader, point MAKEFUN_OUTPUT_DIR at a
// scratch folder first:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

// Where the repository root is, and where the output goes.
const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps, straight from the kit's RULES.txt: dossier text at
// most 160 KiB, at most four screenshots of 256 KiB each, game/ at most
// 993 files and directories totalling 48 MiB, no path over 1000 bytes.
const DOSSIER_OPTIONS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyTree(source, target) {
  cpSync(join(repoRoot, source), join(outputDir, target), { recursive: true });
}

function handIn() {
  mkdirSync(outputDir, { recursive: true });
  copyTree('game', 'game');
  mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
  if (existsSync(join(repoRoot, 'screenshots'))) {
    copyTree('screenshots', 'screenshots');
  }
  const dossier = buildDossier(outputDir, DOSSIER_OPTIONS);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  console.log('dossier.json written to', outputDir);
}

try {
  handIn();
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}

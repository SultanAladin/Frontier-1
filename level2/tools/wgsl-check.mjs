// ============================================================================
// wgsl-check.mjs — headless WGSL validation of every shader module in
// src/shaders.js using a WASI build of naga (the wgpu shader compiler).
//
// Catches syntax/type/structure errors that node --check cannot see. Requires
// naga-wasi-cli (npm i naga-wasi-cli) — pass its bin path as argv[2]:
//
//   node level2/tools/wgsl-check.mjs /path/to/naga-wasi-cli/bin/naga.mjs
//
// The .wgsl files are written under the current working directory because the
// WASI wrapper preopens only cwd + /.
// ============================================================================

import { writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const S = await import(join(root, 'src', 'shaders.js'));

const NAGA = resolve(process.argv[2] || 'naga-wasi-cli/bin/naga.mjs');

const NAMES = [
  'MESH_VS', 'MESH_FS', 'GLASS_FS',
  'SKY_VS', 'SKY_FS', 'EARTH_VS', 'EARTH_FS',
  'PART_VS', 'PART_FS_ADD', 'PART_FS_ALPHA',
  'FS_VS', 'BRIGHT_FS', 'BLUR_FS', 'COMPOSITE_FS',
];

const dir = '.wgsl-check';
mkdirSync(dir, { recursive: true });
let fail = 0;

for (const n of NAMES) {
  const src = S[n];
  if (typeof src !== 'string') { console.error(`FAIL ${n}: missing export`); fail++; continue; }
  const rel = join(dir, n + '.wgsl');
  writeFileSync(rel, src);
  const r = spawnSync(process.execPath, [NAGA, rel], { encoding: 'utf8', cwd: process.cwd() });
  const out = `${r.stdout || ''}${r.stderr || ''}`;
  const clean = out.split('\n').filter((l) => l.trim() && !/Warning|trace-warnings/.test(l));
  if (/Validation successful/i.test(out)) {
    console.log(`PASS  ${n}`);
  } else {
    fail++;
    console.log(`FAIL  ${n}`);
    console.log(clean.slice(0, 30).map((l) => '      ' + l).join('\n'));
  }
}

rmSync(dir, { recursive: true, force: true });
if (fail) { console.error(`\n${fail}/${NAMES.length} shader modules FAILED validation`); process.exit(1); }
console.log(`\nALL ${NAMES.length} SHADER MODULES PASSED naga VALIDATION`);
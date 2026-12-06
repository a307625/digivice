#!/usr/bin/env node
/**
 * v184 (Eric t236u): the 1997 top / bottom icon rows are printed on the
 * brick shell art (icons/shell/dm1997-vN.webp), not drawn on the canvas.
 * Ver.1 has a transparent LCD hole and a soft sky band behind the top icons
 * and a soft field band behind the bottom icons. Ver.3 / Ver.4 (since
 * d5f5f93) had an opaque black hole and hard blocks from the old placeholder
 * cards behind the icons, which read as a broken image. This test decodes
 * the shells (python3 + Pillow) and checks Ver.1-4: the hole is transparent
 * and each band's background stays within a small colour spread like Ver.1.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const root = path.join(__dirname, '..');
const dir = path.join(root, 'icons/shell');
let passed = 0, failed = 0;
function ok(c, m) { if (c) passed++; else { failed++; console.log('  FAIL  ' + m); } }
const files = [1, 2, 3, 4].map((v) => path.join(dir, 'dm1997-v' + v + '.webp'));
files.forEach((f) => ok(fs.existsSync(f), path.basename(f) + ' exists'));
let res = null;
try {
  res = JSON.parse(execFileSync('python3', [path.join(__dirname, 'tools/shell-bands.py'), dir, ...files], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }));
} catch (e) {
  console.log('  SKIP  python3 + Pillow not available: ' + String(e.message).split('\n')[0]);
}
if (res) {
  console.log('1) Ver.1-4 shells: transparent LCD hole, smooth icon bands (Ver.1 = reference)');
  for (const v of [1, 2, 3, 4]) {
    const r = res['dm1997-v' + v + '.webp'];
    ok(r && r.holeOpaque === 0, 'Ver.' + v + ': LCD hole is transparent (got ' + (r && r.holeOpaque) + ' opaque)');
    ok(r && r.topP95 < 40, 'Ver.' + v + ': top band background is smooth (95th pct spread ' + (r && r.topP95) + ' < 40)');
    ok(r && r.botP95 < 40, 'Ver.' + v + ': bottom band background is smooth (95th pct spread ' + (r && r.botP95) + ' < 40)');
  }
}
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
for (const v of [3, 4]) ok(sw.includes("'./icons/shell/dm1997-v" + v + ".webp'"), 'Ver.' + v + ' shell is precached (refetched on the cache bump)');
console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);

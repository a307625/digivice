#!/usr/bin/env node
/**
 * v189 (Eric t243u, close-up photo of the purple Ver.3): the COLOR glass is a
 * SHARP-cornered square in a recessed, rounded well. No drawn rim stroke, no
 * rounded LCD corners. The bezel line, the well (darkest under the top lip,
 * lighter at the bottom, dark corner pockets), a short top contact shadow and
 * a faint sheen are baked into icons/shell/dm1997-vN.webp (scripts/recess-1997-shells.py).
 * Panel gutter colours differ per version, so the checks are relative.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const ui = read('js/ui.js'), sw = read('sw.js'), html = read('index.html');
let passed = 0, failed = 0;
function ok(c, m) { if (c) passed++; else { failed++; console.log('  FAIL  ' + m); } }

console.log('1) runtime: no rounded rim, sharp square clip');
ok(!/roundRectPath/.test(ui), 'no rounded-rect path helper left');
ok(!/GLASS97_RADIUS\s*=\s*0\.0|GLASS97_RIM_COLOUR/.test(ui), 'no rim colour / radius constants');
const src = (ui.match(/function updateScreen97\(\) \{[\s\S]*?\n  \}/) || [''])[0];
ok(/g\.rect\(px, py, pw, ph\);\s*g\.clip\(\);/.test(src), 'picture clipped to the plain rectangle');
ok(!/arcTo|roundRect|\.fill\(\);/.test(src), 'updateScreen97 draws no rounded or filled outline');
ok(/var BEZEL97 = '#0b0b18'/.test(ui), 'flat bezel navy around the picture');

console.log('2) shells: sharp hole, bezel, well, top shadow');
let res = null;
try {
  const code = `
import sys, json
from PIL import Image
import numpy as np
out = {}
for v in range(1, 6):
    a = np.asarray(Image.open(sys.argv[1] + '/dm1997-v%d.webp' % v).convert('RGBA')).astype(float)
    lum = lambda x, y: float(a[y, x, :3] @ [.299, .587, .114])
    al = lambda x, y: float(a[y, x, 3])
    cas = float(a[480, 138, :3] @ [.299, .587, .114])
    out[v] = {
      'cornerBL': al(159, 682), 'cornerBR': al(572, 682), 'cornerTLin': al(159, 271), 'cornerTRin': al(572, 271),
      'bezL': [lum(157, 480), al(157, 480)], 'bezBot': [lum(350, 684), al(350, 684)],
      'cas': cas, 'wellTop': lum(350, 255), 'wellBot': lum(350, 691), 'wellL': lum(153, 480), 'pocketTL': lum(153, 255),
      'topA': al(350, 270), 'midA': al(350, 480), 'sheenA': al(166, 300)
    }
print(json.dumps(out))`;
  res = JSON.parse(execFileSync('python3', ['-c', code, path.join(root, 'icons/shell')], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }));
} catch (e) { console.log('  SKIP  python3 + Pillow not available'); }
if (res) for (let v = 1; v <= 5; v++) {
  const q = res[v], t = 'Ver.' + v + ': ';
  ok(q.cornerBL < 24 && q.cornerBR < 24, t + 'bottom LCD corners are open (sharp, not r15)');
  ok(q.cornerTLin > 60 && q.cornerTLin < 140 && q.cornerTRin > 60 && q.cornerTRin < 140, t + 'top corners carry only the soft contact shadow (not a rounded cut)');
  ok(q.topA > 60 && q.midA < 24, t + 'contact shadow along the top only, nothing over the middle');
  ok(q.sheenA >= 1 && q.sheenA < 24, t + 'faint sheen (alpha ' + q.sheenA + ')');
  ok(q.bezL[1] >= 250 && q.bezL[0] < 40 && q.bezBot[1] >= 250 && q.bezBot[0] < 40, t + 'thin dark bezel line, opaque');
  ok(q.wellTop < q.cas * 0.7, t + 'gutter under the top lip is dark');
  ok(q.wellTop < q.wellL && q.wellL < q.cas && q.wellBot < q.cas, t + 'top gutter darkest, sides mid, all below the panel colour');
  ok(q.wellBot > q.wellTop, t + 'bottom gutter lighter than the top');
  ok(q.pocketTL < q.wellL, t + 'corner pocket darker than the side gutter');
}

console.log('3) build number (Eric is on digivice-v190)');
const cache = (sw.match(/var CACHE = '([^']+)'/) || [])[1];
const v = (html.match(/window\.__ASSET_V = '(\d+)'/) || [])[1];
ok(Number(v) >= 191 && cache === 'digivice-v' + v, 'cache ' + cache + ' == ASSET_V ' + v + ' and >= 191');
console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);

#!/usr/bin/env node
/**
 * v181 (Eric t233u): 1997 attack shots step exactly 1 LCD dot at a time,
 * same speed and total flight time; they land on the target / shield on the
 * final step. Flush wave and monster slides are not quantised.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ui = fs.readFileSync(path.join(__dirname, '../js/ui.js'), 'utf8');
let passed = 0, failed = 0;
function ok(c, m) { if (c) passed++; else { failed++; console.log('  FAIL  ' + m); } }
function eq(a, b, m) { ok(JSON.stringify(a) === JSON.stringify(b), m + ' (got ' + JSON.stringify(a) + ', expected ' + JSON.stringify(b) + ')'); }
const fnSrc = (n) => { const m = ui.match(new RegExp('  function ' + n + '\\([^)]*\\) \\{[\\s\\S]*?\\n  \\}')); if (!m) throw new Error('missing ' + n); return m[0]; };
const varSrc = (n, end) => { const a = ui.indexOf('  var ' + n); return ui.slice(a, ui.indexOf(end, a) + end.length); };
const sb = { Math };
vm.createContext(sb);
vm.runInContext(varSrc('EMO97_BEAT_MS', '\n') + varSrc('EMO97_BEATS', '\n') + varSrc('EMO97_MS', '\n') + varSrc('TRAIN_SHOT_SPEED', '\n') +
  varSrc('V25_MODES', '\n') + varSrc('V25 =', '};\n') + varSrc('V25_LAYOUT', '};\n') + (ui.match(/var V1T = \{[\s\S]*?\};/) || [''])[0] + (ui.match(/var V1_SLOT = \{[^}]*\};/) || [''])[0] +
  'var train = { round: 1, lastRoundWin: true };' +
  ['clamp01', 'lerp', 'shotDot97', 'v25Layout', 'ver25TrainScene', 'ver25PhaseMs', 'ver1TrainScene'].map(fnSrc).join('\n') +
  '\nthis.s25 = ver25TrainScene; this.s1 = ver1TrainScene; this.L = v25Layout; this.V25 = V25; this.V1T = V1T; this.SPEED = TRAIN_SHOT_SPEED; this.pms = ver25PhaseMs; this.q = shotDot97;', sb);

console.log('1) Ver.2-5 training shot: whole dots, 16 → 8, same flight time');
for (const mode of ['meter', 'mash', 'number', 'meter_slow']) {
  const L = sb.L(mode);
  const cols = [];
  for (let ms = sb.V25.shotHold; ms <= sb.V25.shotHold + L.shotMs - 1; ms += 5) {
    const s = sb.s25(mode, 'shot', ms, 10, true).find((e) => e.kind === 'shot');
    if (s) cols.push(s.col);
  }
  ok(cols.every(Number.isInteger), mode + ': every column is an integer');
  ok(cols.every((c, i) => i === 0 || cols[i - 1] - c === 0 || cols[i - 1] - c === 1), mode + ': moves 1 dot per step');
  // v182: the Ver.2 sandbag is 7 wide, so its shot stops on col 7 (L.to).
  eq([cols[0], cols[cols.length - 1]], [16, L.to], mode + ': starts at 16, ends on the target edge (' + L.to + ')');
  const span = 16 - L.to, dotMs = L.shotMs / span, end = sb.V25.shotHold + L.shotMs;
  const at = (ms) => sb.s25(mode, 'shot', ms, 10, true).find((e) => e.kind === 'shot').col;
  eq([at(end - dotMs / 2 - 2), at(end - dotMs / 2 + 2), at(end - 1)], [L.to + 1, L.to, L.to], mode + ': on the edge only for the last half dot-time (≈' + Math.round(dotMs / 2) + ' ms), then the burst');
  eq([at(sb.V25.shotHold + dotMs / 2 - 2), at(sb.V25.shotHold + dotMs / 2 + 2)], [16, 15], mode + ': first step after half a dot-time (same average speed)');
  eq(sb.pms('shot', mode), sb.V25.shotHold + Math.round(span / sb.SPEED), mode + ': phase length = hold + distance / TRAIN_SHOT_SPEED (speed unchanged)');
}
console.log('2) Ver.1 training: hit and block paths');
{
  const shot = (ms, hit) => sb.s1('attack', ms, 1, 0, hit, 0, 'shot97Warm').find((e) => e.kind === 'shot').col;
  const hitCols = []; for (let ms = 0; ms <= sb.V1T.hitNear + sb.V1T.hitFar; ms += 7) hitCols.push(shot(ms, true));
  ok(hitCols.every(Number.isInteger), 'hit path: integer columns');
  eq(shot(0, true), 16, 'hit: starts at col 16');
  eq(shot(sb.V1T.hitNear, true), 8, 'hit: on the shield (col 8) exactly at hitNear');
  eq([shot(sb.V1T.hitNear - sb.V1T.hitNear / 16 - 2, true), shot(sb.V1T.hitNear - sb.V1T.hitNear / 16 + 2, true)], [9, 8], 'hit: reaches the shield half a dot-time before hitNear (no overshoot past col 8)');
  ok(Math.abs(sb.V1T.hitNear - 8 / sb.SPEED) < 1e-9 && sb.V1T.hitFar === 690, 'V1T timings unchanged');
  const blk = []; for (let ms = 0; ms <= 1000; ms += 7) blk.push(shot(ms, false));
  ok(blk.every(Number.isInteger), 'block path: integer columns');
  const intro = sb.s1('intro', 700, 1, 0, true, 0, 'shot97Warm').filter((e) => e.kind === 'shot').map((e) => e.col);
  ok(intro.every(Number.isInteger), 'intro shots: integer columns');
}
console.log('3) 1997 battle (CPU and link share drawBattle1997)');
{
  const B = fnSrc('drawBattle1997');
  ok(/var outCol = shotDot97\(8 - progress \* 12, 8, -4\);/.test(B) && /var inCol = shotDot97\(-4 \+ progress \* 12, -4, 8\);/.test(B), 'out / in shots (round-4 double included) use whole dots');
  const outs = [], ins = [];
  for (let p = 0; p <= 1.0001; p += 0.01) { outs.push(sb.q(8 - p * 12, 8, -4)); ins.push(sb.q(-4 + p * 12, -4, 8)); }
  eq([outs[0], outs[outs.length - 1], ins[0], ins[ins.length - 1]], [8, -4, -4, 8], 'same start / end columns, same 1000 ms flight');
  ok(outs.concat(ins).every(Number.isInteger), 'integer columns');
}
console.log('4) not quantised: flush wave, drawShot (non-1997)');
{
  ok(!/shotDot97/.test(fnSrc('flush97WaveCol')) && !/shotDot97/.test(fnSrc('drawFlushSweep97')), 'flush wave unchanged');
  ok(!/shotDot97/.test(fnSrc('drawShot')), 'DM20 / other drawShot unchanged');
}
console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);

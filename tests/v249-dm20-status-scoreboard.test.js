#!/usr/bin/env node
/**
 * v249 (Eric t360u/t361u/t362u):
 * - DM20 status name page: left side shows the current growth-stage pet sprite
 *   at native dot size, ink at col 0 (fits cols 0-15, clear of the name box).
 * - DM20 status age page (v251): original coloured status Botamon, without column 0 and column 7 on row 4.
 * - 1997 status pages keep the old pet icon.
 * - Name marquee repeats after the name has scrolled out.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
let passed = 0, failed = 0;
function ok(c, m) { if (c) { passed++; console.log('  ok   ' + m); } else { failed++; console.log('  FAIL ' + m); } }
function eq(a, b, m) { ok(JSON.stringify(a) === JSON.stringify(b), m + (JSON.stringify(a) === JSON.stringify(b) ? '' : ' (got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b) + ')')); }

const ui = fs.readFileSync(path.join(root, 'js/ui.js'), 'utf8');
ok(/if \(page === 'name'\) \{ blitStatusSpriteDots\(state\.mon, 0, 0, null, state\.mon === 'botamon'\); continue; \}/.test(ui), 'name page draws the current pet (state.mon) at col 0');
ok(/if \(page === 'age'\) \{ op = \{ k: op\.k, name: op\.name, col: op\.col, row: op\.row, ageBaseTrim: true \}; \}/.test(ui), 'age page uses the original status Botamon');
ok(/op\.ageBaseTrim && cd\[j\]\[1\] === op\.row \+ 4 && \(cd\[j\]\[0\] === op\.col \|\| cd\[j\]\[0\] === op\.col \+ 7\)/.test(ui), 'age page skips only column 0 and column 7 on row 4');
ok(/op\.name === 'pet' && dm20Jp\(\) && state && state\.mon/.test(ui), 'status sprite swap only on the DM20 (1997 unchanged)');
ok(/blitMon\(id, left, top, MON, frame, false\);/.test(ui.slice(ui.indexOf('function blitStatusSpriteDots'), ui.indexOf('function drawStatusDm20Jp'))), 'status sprites drawn at MON (native dot size, no resample)');

const S = require(path.join(root, 'js/devices/dm20/status-jp.js'));
{
  const ageDots = S.colourDots({ k: 'item', name: 'pet', col: 0, row: 0 }, 1);
  const kept = ageDots.filter((d) => !(d[1] === 4 && (d[0] === 0 || d[0] === 7)));
  eq(ageDots.length - kept.length, 2, 'exactly two cells removed from the original age-page Botamon');
  const rows = {};
  kept.forEach((d) => { (rows[d[1]] = rows[d[1]] || []).push(d[0]); });
  eq(rows[4].slice().sort((a, b) => a - b), [1, 2, 3, 4, 5, 6], 'row 4 keeps columns 1-6');
  eq(rows[5].slice().sort((a, b) => a - b), [0, 1, 2, 3, 4, 5, 6, 7], 'row 5 stays full width, columns 0-7');
}
const step = S.NAME_STEP_MS, pause = S.NAME_PAUSE_MS;
const w = 30;
const run = (w + 1) * step;
eq(S.nameOffset(w, 0), 0, 'marquee starts in the box');
eq(S.nameOffset(w, run + 10), -1, 'box empty right after the name has left');
const again = S.nameOffset(w, run + pause + 2 * step + 1);
ok(again >= 0, 'marquee comes back after the name has left (repeats)');
eq(S.nameOffset(w, 2 * (run + pause) + 3 * step + 1), S.nameOffset(w, 3 * step + 1), 'marquee repeats on the same cycle');

ok(/if \(ground && b\) top = fy\(16\) - \(b\.y1 \+ 1\);/.test(ui), 'v250 t364u: Botamon name page ink bottom on row 15 (ground)');
ok(/monId === 'botamon' && frame === 'age' && typeof window !== 'undefined' && window\.Dm20StatusJp/.test(ui), 'DM20 scoreboard blitResultMon uses Age-page Botamon');
ok(/cd\[j\]\[1\] === ageRow \+ 4 && \(cd\[j\]\[0\] === col \|\| cd\[j\]\[0\] === col \+ 7\)/.test(ui), 'DM20 scoreboard Botamon trims col 0 and col 7 on row 4 like age page');

console.log('v249-dm20-status-scoreboard: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);

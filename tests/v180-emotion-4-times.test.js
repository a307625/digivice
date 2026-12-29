#!/usr/bin/env node
/**
 * v180 (Eric t229u): 1997 sun-laugh / cross-cry back to a fixed 4 times
 * (v177's 3 times reverted). EMO97 = 8 beats x 500 ms = 4000 ms, and every
 * window derived from it fits the 4th emotion without cutting it off.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ui = fs.readFileSync(path.join(__dirname, '../js/ui.js'), 'utf8');
let passed = 0, failed = 0;
function ok(c, m) { if (c) passed++; else { failed++; console.log('  FAIL  ' + m); } }
const num = (re) => { const m = ui.match(re); return m ? +m[1] : NaN; };
const BEAT = num(/var EMO97_BEAT_MS = (\d+);/), BEATS = num(/var EMO97_BEATS = (\d+);/);
const MS = BEAT * BEATS, BATTLE = num(/var BATTLE97_MS = (\d+);/);
ok(BEAT === 500 && BEATS === 8 && MS === 4000, 'EMO97: 8 beats x 500 ms = 4000 ms (4 times)');
ok(/var FLUSH97_HAPPY_MS = EMO97_MS;/.test(ui), 'flush cheer = EMO97_MS (4000)');
ok(/after: EMO97_MS, result: 1750, pose: EMO97_MS/.test(ui) && /pose: EMO97_MS\n  \};/.test(ui), 'V1T.after / V1T.pose / V25.pose = EMO97_MS');
ok(/var lastBeat = fullRun \? \(EMO97_BEATS - 1\) : 6;/.test(ui), 'drawTrainLoseBeats97: 1997 runs beats 0..7, legacy 7-beat drawing kept');
ok(/var hmFull = is1997Brick\(\) \|\| isDm20F;\s*var hmBeats = hmFull \? EMO97_BEATS : 7;/.test(ui) && /var healMs = \(is1997Brick\(\) \|\| isDm20H\) \? EMO97_MS : 3500;/.test(ui), '1997 & DM20 heal_more = 8 beats / 4000 ms; other devices keep 7 beats / 3500 ms');
// Battle result: 23500 + 8 beats. Last emotion beat (6) is 26500-27000.
ok(BATTLE === 23500 + MS, 'BATTLE97_MS = 23500 + 4000 = 27500');
const lastEmotionEnd = 23500 + 7 * BEAT;
ok(BATTLE >= lastEmotionEnd, 'battle closes after the 4th emotion beat ends (27000)');
const target = Math.max(BATTLE, 23500 + MS + 200);
ok(target === 27700 && /var targetEndMs = Math\.max\(BATTLE97_MS, 23500 \+ EMO97_MS \+ 200\);/.test(ui), 'endLinkFight targetEndMs = 27700');
ok(/var resElapsed = Math\.max\(0, ms - 23500\);/.test(ui) && /var inResWindow = resBeat < EMO97_BEATS;/.test(ui), 'result window starts at 23500 and spans EMO97_BEATS');
const lr = fs.readFileSync(path.join(__dirname, '../js/link-room.js'), 'utf8');
const lrMs = +(lr.match(/var BATTLE97_MS = (\d+);/) || [])[1];
ok(lrMs + 1800 >= 23500 + MS, 'link-room movie clock cap (its BATTLE97_MS + 1800) reaches the end of the 4-time window');
console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);

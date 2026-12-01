#!/usr/bin/env node
'use strict';
var fs = require('fs');
var path = require('path');
var src = fs.readFileSync(path.join(__dirname, '../js/link-room.js'), 'utf8');

var passed = 0, failed = 0;
function ok(c, m) { if (c) passed++; else { failed++; console.log('  FAIL  ' + m); } }
function eq(a, b, m) { ok(a === b, m + (a !== b ? ' (got ' + a + ')' : '')); }

ok(/var LINK_ROUNDS = 4/.test(src), 'four link battle rounds');
ok(/function activeRound\(ms\)/.test(src), 'active mash window per round');
ok(/local\.keys\[n\] = key[\s\S]{0,80}put\('rooms\/' \+ roomId/.test(src), 'last press overwrites each round');
ok(!/if \(local\.keys\[n\]\) continue/.test(src), 'does not stop after the first press');
ok(/for \(n = 0; n < LINK_ROUNDS; n\+\+\)/.test(src), 'sync walks all four rounds');
ok(/settleWinner[\s\S]{0,120}frozen\[LINK_ROUNDS - 1\]/.test(src), 'settle after the fourth round locks');
ok(/if \(n === 3\) return 19500/.test(src), 'round four locks when exchange four starts');
ok(/return 19499/.test(src), 'hold the reel until win/loss is settled');

console.log(passed + ' passed, ' + failed + ' failed');
if (failed) process.exit(1);
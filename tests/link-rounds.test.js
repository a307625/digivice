#!/usr/bin/env node
'use strict';
var fs = require('fs');
var path = require('path');
var src = fs.readFileSync(path.join(__dirname, '../js/link-room.js'), 'utf8');

var passed = 0, failed = 0;
function ok(c, m) { if (c) passed++; else { failed++; console.log('  FAIL  ' + m); } }

ok(/var LINK_ROUNDS = 4/.test(src), 'four link battle rounds');
ok(/function roundStart\(n\)/.test(src), 'mash starts at fight time for round one');
ok(/return 7500 \+ n \* 4000/.test(src), 'lock each round when that exchange starts');
ok(/function movieCapMs/.test(src), 'hold the reel until each round is frozen');
ok(/local\.keys\[n\] = key[\s\S]{0,80}put\('rooms\/' \+ roomId/.test(src), 'last press overwrites each round');
ok(!/if \(local\.keys\[n\]\) continue/.test(src), 'does not stop after the first press');
ok(/settleWinner[\s\S]{0,120}frozen\[LINK_ROUNDS - 1\]/.test(src), 'settle after round four locks');

console.log(passed + ' passed, ' + failed + ' failed');
if (failed) process.exit(1);
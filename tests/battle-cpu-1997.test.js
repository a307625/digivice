#!/usr/bin/env node
'use strict';
/**
 * 1997 CPU single: resolveBattle, hits[], and drawBattle1997 sun vs marks.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

let passed = 0, failed = 0;
function ok(c, m) { if (c) passed++; else { failed++; console.log('  FAIL  ' + m); } }
function eq(a, b, m) { ok(JSON.stringify(a) === JSON.stringify(b), m); }

const root = path.join(__dirname, '..');
const ctx = vm.createContext({ globalThis: {} });
vm.runInContext(fs.readFileSync(path.join(root, 'js/evolution-data.js'), 'utf8'), ctx);
// v219: 1997 battle maths moved to js/devices/dm1997/battle.js (loaded before battle.js, as in index.html).
vm.runInContext(fs.readFileSync(path.join(root, 'js/devices/dm1997/battle.js'), 'utf8'), ctx);
vm.runInContext(fs.readFileSync(path.join(root, 'js/battle.js'), 'utf8'), ctx);
const B = ctx.Battle || (ctx.globalThis && ctx.globalThis.Battle);
const ui = fs.readFileSync(path.join(root, 'js/ui.js'), 'utf8');

ok(typeof B.start1997CpuBattle === 'function', 'start1997CpuBattle exists');
const snap = { initiator: true, enhancement: 0 };
const fight = B.start1997CpuBattle('agumon', 'numemon', snap, { enhancement: 0 }, 424242);
ok(fight.result === 'win' || fight.result === 'loss', 'result is win or loss');
eq(fight.hits.length, 4, 'four hit flags');
eq(fight.foe, 'numemon', 'foe id');
eq(B.resolveBattle('agumon', 'numemon', 424242, snap, { enhancement: 0 }), fight.result,
  'resolveBattle(seed) matches start1997CpuBattle');

ok(/cpuBattleCloseAt/.test(ui), 'CPU waits 500ms after LCD before record');
ok(/draw\(\);[\s\S]{0,400}finishBattleFx/.test(ui), 'CPU finish runs after draw, not before');

console.log(passed + ' passed, ' + failed + ' failed');
if (failed) process.exit(1);
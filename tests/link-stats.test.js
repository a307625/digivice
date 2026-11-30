#!/usr/bin/env node
'use strict';
/**
 * Locked link-battle numbers: level curve, A/B/C damage, tiebreak, bands.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.join(__dirname, '..');
const ctx = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(root, 'js/evolution-data.js'), 'utf8'), ctx);
vm.runInContext(fs.readFileSync(path.join(root, 'js/link-stats.js'), 'utf8'), ctx);
const S = ctx.LinkStats;
const mons = ctx.EvolutionData.MONSTERS;

let passed = 0, failed = 0;
function ok(cond, msg) {
  if (cond) passed++;
  else { failed++; console.log('  FAIL  ' + msg); }
}
function eq(a, b, msg) { ok(a === b, msg + ' (got ' + JSON.stringify(a) + ', expected ' + JSON.stringify(b) + ')'); }

console.log('link battle stats');
const battlers = Object.keys(mons).filter(function (id) { return mons[id].canBattle; });
eq(battlers.length, 110, '110 battlers');
battlers.forEach(function (id) { ok(!!S.BANDS[id], 'band ' + id); });

function at(id, c) { return S.current(id, c); }
eq(at('greymon', {}).hp, 27, 'Greymon start hp');
eq(at('greymon', {}).atk, 6, 'Greymon start atk');
eq(at('greymon', {}).ev, 1, 'Greymon start evade');
var g8 = at('greymon', { stageTrainOk: 8 });
eq(g8.points, 16, '8 trains is 16 points');
eq(g8.level, 4, '8 trains is level 4');
eq(g8.hp, 39, 'Greymon level 4 hp');
eq(g8.atk, 10, 'Greymon level 4 atk');
eq(g8.ev, 2, 'Greymon level 4 evade');
var g3 = at('greymon', { stageTrainOk: 8, calls: 2, sleepDist: 1 });
eq(g3.points, 13, '3 mistakes drop to 13');
eq(g3.level, 3, '3 mistakes is level 3');
eq(g3.hp + '/' + g3.atk + '/' + g3.ev, '36/8/2', 'Greymon after 3 mistakes');
var g5 = at('greymon', { stageTrainOk: 10 });
eq(g5.hp + '/' + g5.atk + '/' + g5.ev, '42/10/2', 'Greymon cap');
var agu = at('agumon', { stageTrainOk: 8 });
eq(agu.hp + '/' + agu.atk + '/' + agu.ev, '21/6/1', 'Agumon 8 trains matches the log stop');
eq(at('agumon', { stageTrainOk: 10 }).hp, 23, 'Agumon cap is the official 23');
eq(at('omegamon', {}).atk, 14, 'Omegamon attack starts at the cap');
eq(at('omegamon', { stageTrainOk: 10 }).atk, 14, 'Omegamon attack does not grow');
eq(at('omegamon', { stageTrainOk: 10 }).ev, 6, 'Omegamon evade does not grow');
eq(at('omegamon', { stageTrainOk: 10 }).hp, 99, 'Omegamon hp reaches 99');
eq(S.BANDS.airdramon.attr, 'vaccine', 'Airdramon is vaccine');
eq(S.BANDS.metalgreymon.hp[0], 38, 'virus MetalGreymon does not use 54');
eq(S.BANDS.metalgreymon_va.hp[0], 54, 'vaccine MetalGreymon starts at 54');
eq(S.BANDS.gracenovamon.hp.join(','), '99,105', 'GraceNovamon band');
eq(S.BANDS.mugendramon.hp[1], 84, 'Mugendramon cap stays on the mega shelf');

eq(S.hit('A', 6, 3, 'vaccine', 'virus'), 3, 'A is attack minus evade');
eq(S.hit('B', 6, 3, 'vaccine', 'virus'), 5, 'Greymon B into Devimon is 5');
eq(S.hit('B', 6, 1, 'virus', 'vaccine'), 3, 'Devimon B into Greymon is 3');
eq(S.hit('C', 6, 3, 'vaccine', 'virus'), 4, 'C ignores evade and subtracts 2');
eq(S.hit('A', 2, 9, 'data', 'data'), 0, 'damage does not go below 0');
eq(S.points({ stageTrainOk: 1, stageWins: 1, stageLosses: 4, calls: 3 }), 0, 'points floor at 0');

var same = { hp: 10, atk: 6, ev: 1, dmg: 4, attr: 'vaccine', stage: 'champion', train: 2, wins: 1 };
eq(S.tiebreak(same, same, 0), 'a', 'shared seed 0 picks a');
eq(S.tiebreak(same, same, 1), 'b', 'shared seed 1 picks b');
eq(S.tiebreak(same, Object.assign({}, same, { hp: 11 }), 0), 'b', 'higher hp wins');
eq(S.tiebreak(Object.assign({}, same, { stage: 'mega' }), Object.assign({}, same, { stage: 'ultimate' }), 1), 'a', 'higher stage wins after the earlier steps tie');

console.log(passed + ' passed, ' + failed + ' failed');
if (failed) process.exit(1);

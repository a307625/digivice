#!/usr/bin/env node
/**
 * v178: DM20/fallback train-result timeouts are session-guarded;
 * Koromon 1997 uses the DMC bubble glyph; SHIELD97 matches the colour
 * device (teardrop, red cross); Ver.1 result left is the monster sprite.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const ui = fs.readFileSync(path.join(__dirname, '../js/ui.js'), 'utf8');
const attackDots = fs.readFileSync(path.join(__dirname, '../js/attack-dots.js'), 'utf8');

let passed = 0, failed = 0;
function ok(c, m) { if (c) passed++; else { failed++; console.log('  FAIL  ' + m); } }
function eq(a, b, m) { ok(a === b, m + ' (got ' + JSON.stringify(a) + ', expected ' + JSON.stringify(b) + ')'); }
function fn(name, prelude) {
  const m = ui.match(new RegExp('function ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n  \\}'));
  if (!m) return null;
  return new Function((prelude || '') + m[0] + '; return ' + name + ';')();
}

console.log('1) train result timeouts are pinned to a session token');
{
  ok(/var trainGen = 0;/.test(ui) && /function nextTrainGen\(\)/.test(ui), 'trainGen / nextTrainGen exist');
  ok(/function scheduleTrainResultPose\(success, delay, poseMs\)/.test(ui), 'scheduleTrainResultPose exists');
  const sched = ui.match(/function scheduleTrainResultPose[\s\S]*?\n  \}/)[0];
  ok(/if \(gen !== trainGen\) return;/.test(sched), 'stale gen is ignored');
  ok(/if \(view !== 'train'\) return;/.test(sched), 'already-left session is ignored');
  ok(/view = 'play';/.test(sched) && /playPose\(ok \? 'happy' : 'angry', ms\)/.test(sched), 'only a live train session goes to play and poses');
  ok(/function startTrain\(\) \{\s*nextTrainGen\(\);/.test(ui), 'startTrain bumps the token first');
  ok(/function startDm20Wall\(\) \{\s*nextTrainGen\(\);/.test(ui), 'startDm20Wall bumps the token');
  ok(/function startDm20Tag\([^)]*\) \{\s*nextTrainGen\(\);/.test(ui), 'startDm20Tag bumps the token');
  ok(/function loadGame\(s\) \{\s*nextTrainGen\(\);/.test(ui), 'loadGame bumps the token');
  ok(/function newEgg\([^)]*\) \{\s*nextTrainGen\(\);/.test(ui), 'newEgg bumps the token');
  ok(/scheduleTrainResultPose\(train\.success, DM20_RESULT_MS, 1500\)/.test(ui), 'both DM20 finishers use the helper at 1400 ms / 1500 ms pose');
  eq((ui.match(/scheduleTrainResultPose\(train\.success, DM20_RESULT_MS, 1500\)/g) || []).length, 2, 'wall and tag both schedule through the helper');
  ok(/scheduleTrainResultPose\(train\.success, 700, 2000\)/.test(ui), 'unknown-mode fallback finishTrainRound also uses the helper');
  // The old unguarded pattern must not remain in those three finishers.
  const wall = ui.match(/function finishDm20Wall\(\) \{[\s\S]*?\n  \}/)[0];
  const tag = ui.match(/function finishDm20Tag\(\) \{[\s\S]*?\n  \}/)[0];
  const fallback = ui.match(/function finishTrainRound\(success\) \{[\s\S]*?\n  \}/)[0];
  ok(!/setTimeout/.test(wall + tag + fallback), 'finishers no longer use a raw setTimeout');
  ok(/function finishVer1Train\(\) \{[\s\S]*?if \(view === 'train'\) view = 'play';\s*playPose\(train\.success \? 'happy' : 'angry', V1T\.pose, 'train'\)/.test(ui), 'Ver.1 end pose is still synchronous and unchanged');
}

console.log('2) scheduleTrainResultPose is a no-op when the gen or the view has moved on');
{
  const body = ui.match(/function scheduleTrainResultPose\(success, delay, poseMs\) \{([\s\S]*?)\n  \}/)[0];
  const calls = [];
  const viewBox = { view: 'train', trainGen: 1 };
  const log = [];
  const scheduleTrainResultPose = new Function(
    'viewBox', 'log',
    'var trainGen = viewBox.trainGen;\n' +
    'var view = viewBox.view;\n' +
    'function playPose(name, ms) { log.push(name + ":" + ms); }\n' +
    'function setTimeout(fn, delay) { viewBox._fn = fn; viewBox._delay = delay; }\n' +
    body + '\n' +
    'return { run: scheduleTrainResultPose, getView: function(){return view;}, bump: function(){ trainGen += 1; }, leave: function(){ view = "play"; } };'
  )(viewBox, log);
  scheduleTrainResultPose.run(true, 1400, 1500);
  eq(viewBox._delay, 1400, 'delay is passed through');
  // stale gen (a new session started)
  scheduleTrainResultPose.bump();
  viewBox._fn();
  eq(log.length, 0, 'stale gen does not playPose');
  eq(scheduleTrainResultPose.getView(), 'train', 'stale gen does not change view');
  // fresh schedule, but the player already left
  viewBox.trainGen = 1;
  const again = new Function(
    'log',
    'var trainGen = 2;\n' +
    'var view = "play";\n' +
    'function playPose(name, ms) { log.push(name + ":" + ms); }\n' +
    'function setTimeout(fn) { fn(); }\n' +
    body + '\n' +
    'scheduleTrainResultPose(false, 700, 2000);\n' +
    'return log;'
  )([]);
  eq(again.length, 0, 'view !== train does not playPose (even on matching gen)');
  // live session
  const live = new Function(
    'log',
    'var trainGen = 3;\n' +
    'var view = "train";\n' +
    'function playPose(name, ms) { log.push(name + ":" + ms); }\n' +
    'function setTimeout(fn) { fn(); }\n' +
    body + '\n' +
    'scheduleTrainResultPose(true, 1400, 1500);\n' +
    'return { log: log, view: view };'
  )([]);
  eq(live.view, 'play', 'live session returns to play');
  eq(live.log.join(','), 'happy:1500', 'live success plays happy for the requested pose ms');
  const lose = new Function(
    'log',
    'var trainGen = 3;\n' +
    'var view = "train";\n' +
    'function playPose(name, ms) { log.push(name + ":" + ms); }\n' +
    'function setTimeout(fn) { fn(); }\n' +
    body + '\n' +
    'scheduleTrainResultPose(false, 1400, 1500);\n' +
    'return log;'
  )([]);
  eq(lose.join(','), 'angry:1500', 'live failure plays angry');
}

console.log('3) Koromon bubbles use ui.js presentation, not a rewrite of attack-dots.js');
{
  ok(/koromon:\s*\{\s*brick:\s*'awa'\s*\}/.test(attackDots), "attack-dots.js still lists koromon as official 'awa'");
  ok(/shot97Bubble: \{/.test(ui), 'shot97Bubble glyph lives in ui.js GLYPHS97');
  const bub = ui.match(/shot97Bubble: \{[\s\S]*?src: 'v1-shot-bubble'/)[0];
  ok(/#7cc4ffff/.test(bub) && /#b8e4ffff/.test(bub) && /#f4fbffff/.test(bub), 'bubble palette is light blue-white');
  const rows = bub.match(/idle0: \[([\s\S]*?)\]/)[0];
  ok((rows.match(/'00000000'/g) || []).length === 3, 'bubble art is 5 dots tall (last 3 rows empty)');
  ok(/function isKoromon97\(monId\)/.test(ui) && /String\(monId\)\.toLowerCase\(\) === 'koromon'/.test(ui), 'isKoromon97 is an exact 1997 koromon check');
  ok(/if \(isKoromon97\(monId\)\) \{[\s\S]{0,80}return 'shot97Bubble';/.test(ui), 'attackItem returns shot97Bubble only for 1997 Koromon');
  // Other 'awa' babies must not be silently remapped.
  ok(!/isBotamon|punimon|tsunomon/.test(ui.match(/function isKoromon97[\s\S]*?\n  \}/)[0] + ui.match(/function attackItem[\s\S]*?\n  \}/)[0]), 'Botamon / Punimon / Tsunomon keep official attack-dots cells');
}

console.log('4) ver1TrainScene: one bubble in the aimed lane, a stacked pair only in the intro');
{
  const consts = (ui.match(/var EMO97_BEAT_MS = [^;]*;/) || [''])[0] + (ui.match(/var EMO97_BEATS = [^;]*;/) || [''])[0] + (ui.match(/var EMO97_MS = [^;]*;/) || [''])[0] + (ui.match(/var TRAIN_SHOT_SPEED = [^;]*;/) || [''])[0] + 'var train = { round: 2, lastRoundWin: true };' + ['clamp01', 'lerp', 'shotDot97'].map((n) => ui.match(new RegExp('function ' + n + '\\([^)]*\\) \\{[\\s\\S]*?\\n  \\}'))[0]).join('\n') + (ui.match(/var V1T = \{[\s\S]*?\};/) || [''])[0] + (ui.match(/var V1_SLOT = \{[^}]*\};/) || [''])[0];
  const scene = fn('ver1TrainScene', consts);
  const shots = (ph, ms, attack, guard, hit, sprite) => scene(ph, ms, attack, guard, hit, 0, sprite).filter((e) => e.kind === 'shot');
  eq(shots('attack', 0, 1, 1, false, 'shot97Warm').length, 1, 'Agumon-style shot: one projectile');
  eq(shots('attack', 0, 1, 1, false, 'shot97Warm')[0].row, 0, 'high default shot stays at row 0');
  eq(shots('attack', 0, 0, 0, false, 'shot97Warm')[0].row, 8, 'low default shot stays at row 8');
  const hi = shots('attack', 0, 1, 0, true, 'shot97Bubble');
  eq(hi.length, 1, 'Koromon attack is still one lane (high/low training), not both');
  eq(hi[0].row, 1, 'high bubble is nudged +1 into the upper half');
  const lo = shots('attack', 0, 0, 1, true, 'shot97Bubble');
  eq(lo.length, 1, 'Koromon low attack is one bubble');
  eq(lo[0].row, 9, 'low bubble is nudged +1 into the grass');
  const intro = shots('intro', 0, 1, 1, false, 'shot97Bubble');
  eq(intro.length, 4, 'intro still has four shots (two columns × two rows)');
  const introRows = Array.from(new Set(intro.map((e) => e.row))).sort((a, b) => a - b);
  eq(introRows.join(','), '3,9', 'intro bubbles sit around the horizon (rows 3 and 9), as on the colour device');
  const introDefault = Array.from(new Set(shots('intro', 0, 1, 1, false, 'shot97Warm').map((e) => e.row))).sort((a, b) => a - b);
  eq(introDefault.join(','), '0,8', 'other species keep intro shots at rows 0 and 8');
}

console.log('5) SHIELD97 is the colour-device teardrop with a red cross, not the old blue buckler');
{
  const block = ui.match(/var SHIELD97 = \{[\s\S]*?src: 'v1-shield-color'/)[0];
  ok(/#949aa8ff/.test(block) && /#ffffffff/.test(block) && /#e82838ff/.test(block), 'palette: light grey outline, white fill, red cross');
  ok(!/#e8b838ff/.test(block) && !/#2b59a8ff/.test(block), 'old gold-centre / blue buckler colours are gone');
  const rows = block.match(/idle0: \[([\s\S]*?)\]/)[1].match(/'[0-5]+'/g).map((x) => x.slice(1, -1));
  eq(rows.length, 8, 'shield is 8×8');
  eq(rows[0], '00111100', 'rounded top (4 dots wide), v181: all outline grey');
  eq(rows[7], '00011000', 'pointed bottom (2 dots)');
  ok(/4/.test(rows[2]) && /4/.test(rows[3]) && /4/.test(rows[4]), 'red cross occupies the mid rows');
  ok(rows[3].indexOf('4444') >= 0, 'horizontal bar of the cross is 4 dots');
  ok(/I\.ITEMS\.shield97 = SHIELD97/.test(ui), 'ensureShield97 always installs the new art');
}

console.log('6) Ver.1 result left: v181 fixed you97 mark (was the monster at scale 1 in v178)');
{
  const consts = (ui.match(/var EMO97_BEAT_MS = [^;]*;/) || [''])[0] + (ui.match(/var EMO97_BEATS = [^;]*;/) || [''])[0] + (ui.match(/var EMO97_MS = [^;]*;/) || [''])[0] + (ui.match(/var TRAIN_SHOT_SPEED = [^;]*;/) || [''])[0] + 'var train = { round: 5, lastRoundWin: true };' + ['clamp01', 'lerp', 'shotDot97'].map((n) => ui.match(new RegExp('function ' + n + '\\([^)]*\\) \\{[\\s\\S]*?\\n  \\}'))[0]).join('\n') + (ui.match(/var V1T = \{[\s\S]*?\};/) || [''])[0] + (ui.match(/var V1_SLOT = \{[^}]*\};/) || [''])[0];
  const scene = fn('ver1TrainScene', consts);
  const o = scene('result', 0, 1, 1, false, 3);
  const mon = o.filter((e) => e.kind === 'resultMon');
  eq(mon.length, 1, 'result has one resultMon');
  eq(mon[0].col + ',' + mon[0].row, '2,0', 'monster is top-left at col 2 (8-dot cell, above the digits)');
  eq(o.filter((e) => e.kind === 'icon' && e.name === 'pet').length, 0, 'pet icon is gone');
  eq(o.filter((e) => e.kind === 'shield')[0].col, 22, 'shield stays top-right at col 22');
  const draw = ui.match(/function drawVer1Train\(\) \{[\s\S]*?\n  \}/)[0];
  ok(/e\.kind === 'resultMon'/.test(draw) && /blitGlyph97\('you97', e\.col, e\.row\)/.test(draw) && !/blitMon\(state\.mon, fx\(e\.col\), fy\(e\.row\)/.test(draw), 'v181: drawVer1Train draws the fixed you97 mark, never your own Digimon');
  const v25 = ui.match(/function drawVer25Train\(\) \{[\s\S]*?\n  \}/)[0];
  ok(!/resultMon/.test(v25), 'Ver.2–5 training is not given a resultMon branch (Gemini put it in the wrong drawer)');
}

console.log('7) clocks, frameStep lastMs, egg units, after-window, and chordAt are untouched');
{
  // (b)(c)(d)(e)(f) were false alarms / notes; pin that we did not "fix" them.
  ok(/function ver1TrainTick\(now\)/.test(ui) && /Date\.now\(\) - \(train\.phaseAt/.test(ui), 'ver1TrainTick still uses Date.now');
  ok(/poseFx = \{ name: name, until: performance\.now\(\)/.test(ui), 'playPose still uses performance.now');
  ok(/var chordAt = 0;/.test(ui) && /Date\.now\(\) - chordAt < 900/.test(ui), '900 ms chord guard is unchanged');
  ok(/timeInStage\(state\) \/ 60/.test(fs.readFileSync(path.join(__dirname, '../js/engine.js'), 'utf8')), 'engine still compares timeInStage/60 (seconds→minutes) to evoDueAt');
}

if (failed) {
  console.log('\n' + failed + ' failed, ' + passed + ' passed');
  process.exit(1);
}
console.log('\n' + passed + ' passed');

/**
 * v221 (dev): DM20 UI split. The DM20-only screens (wall / tag training, charge,
 * single + link fights) and their input / timer logic moved, line for line,
 * from js/ui.js into js/devices/dm20/ui.js (root.Dm20UI). This pins:
 *   1) the module loads in a bare context and exports its API (ES5 only)
 *   2) every host member the module uses is provided by dm20Host() in ui.js
 *   3) js/ui.js delegates to Dm20UI and no longer defines the moved functions
 *   4) the host getters are live and the setters reassign ui.js's closure vars
 *   5) the module's training / charge / fight flow works against a stub host
 *   6) 1997 paths are still in ui.js; load order and precache list are right
 * Run: node tests/dm20-ui-split.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
let passed = 0, failed = 0;
function ok(c, m) { if (c) passed++; else { failed++; console.log('  FAIL  ' + m); } }
function eq(a, b, m) { ok(JSON.stringify(a) === JSON.stringify(b), m + ' (got ' + JSON.stringify(a) + ', expected ' + JSON.stringify(b) + ')'); }
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const mod = read('js/devices/dm20/ui.js');
const ui = read('js/ui.js');

console.log('1) js/devices/dm20/ui.js loads cleanly and exports its API');
const sandbox = {};
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
let loadErr = null;
try { vm.runInContext(mod, sandbox, { filename: 'js/devices/dm20/ui.js' }); } catch (e) { loadErr = e; }
ok(!loadErr, 'loads with no other global present' + (loadErr ? ': ' + loadErr.message : ''));
const U = sandbox.Dm20UI;
ok(U && typeof U === 'object', 'root.Dm20UI is exported');
const API = ['drawWall', 'drawTag', 'drawCharge', 'drawBattle', 'drawLinkBattle', 'startWall', 'startTag', 'finishWall', 'finishTag',
  'trainInput', 'beginCharge', 'fightCpu', 'chargeA', 'chargeB', 'chargeC', 'tickMinigame'];
API.forEach((n) => ok(U && typeof U[n] === 'function', 'Dm20UI.' + n + ' is a function'));
eq([U.READY_MS, U.TRAIN_WINDOW_MS, U.CHARGE_MS, U.RESULT_MS], [800, 3000, 3000, 8833], 'DM20 wall result waits for hop-back / slide-home + 0.012 格/ms launch + four sliding waves until wave 4 vanishes + 3 s damaged wall');
ok(Array.isArray(U.BATTLE_BANNER) && U.BATTLE_BANNER.length === 16 && U.BATTLE_BANNER.every((r) => r.length === 32), 'banner is 32x16 dots');
const nodeMod = require(path.join(ROOT, 'js/devices/dm20/ui.js'));
ok(nodeMod && typeof nodeMod.drawWall === 'function', 'module.exports under Node');
ok(!/(^|[^\w.$'"])(let|const)\s/.test(mod.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')), 'ES5: no let / const');
ok(!/=>/.test(mod.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')), 'ES5: no arrow functions');
ok(!/`/.test(mod), 'ES5: no template literals');
ok(!/^\s*(import|export)\s/m.test(mod), 'ES5: no ES modules');
ok(/\}\)\(typeof globalThis !== 'undefined' \? globalThis : this\);\s*$/.test(mod), 'standard classic-script IIFE wrapper');

console.log('2) every host member the module uses is provided by dm20Host()');
const hostStart = ui.indexOf('function dm20Host() {');
const hostEnd = ui.indexOf('    return dm20HostObj;\n  }', hostStart);
ok(hostStart > 0 && hostEnd > hostStart, 'dm20Host() exists in ui.js');
const hostSrc = ui.slice(hostStart, hostEnd);
const provided = {};
(hostSrc.match(/\bget (\w+)\(\)/g) || []).forEach((g) => { provided[g.replace(/^get |\(\)$/g, '')] = true; });
(hostSrc.match(/\b(\w+):/g) || []).forEach((g) => { provided[g.slice(0, -1)] = true; });
const used = {};
(mod.match(/\bH\.(\w+)/g) || []).forEach((m) => { used[m.slice(2)] = true; });
Object.keys(used).forEach((k) => ok(provided[k] === true, 'host provides ' + k));
ok(Object.keys(used).length >= 30, 'the module really reads many host members (' + Object.keys(used).length + ')');
['setTrain', 'setCharge', 'setBattleFx', 'setView', 'setLinkEndPose'].forEach((n) => ok(provided[n], 'host has setter ' + n));

console.log('3) ui.js delegates and no longer defines the moved functions');
['drawWallTier', 'drawDm20Wall', 'drawDm20Tag', 'drawMeterStops', 'drawCharge', 'drawHpTicks', 'drawDm20Battle', 'drawDm20LinkHpBar',
  'renderDm20LinkFrame', 'drawDm20LinkBattle', 'startDm20Wall', 'startDm20Tag', 'finishDm20Wall', 'finishDm20Tag', 'stopTagMeter', 'finishCharge']
  .forEach((n) => {
    ok(!new RegExp('function ' + n + '\\(').test(ui), 'ui.js no longer defines ' + n);
    ok(new RegExp('function ' + n + '\\(').test(mod), 'dm20/ui.js defines ' + n);
  });
ok(!/var BATTLE_BANNER_DM20/.test(ui) && /var BATTLE_BANNER_DM20/.test(mod), 'DM20 banner lives in the module');
ok(!/var DM20_(READY|TRAIN_WINDOW|CHARGE|RESULT)_MS/.test(ui), 'DM20 timing constants left ui.js');
['drawWall', 'drawTag', 'drawCharge', 'drawBattle', 'drawLinkBattle', 'startWall', 'trainInput', 'beginCharge', 'fightCpu', 'chargeA', 'chargeB', 'chargeC', 'tickMinigame']
  .forEach((n) => ok(new RegExp('dm20Ui\\(\\)\\.' + n + '\\(dm20Host\\(').test(ui), 'ui.js calls Dm20UI.' + n));
ok(/function dm20Ui\(\) \{ return window\.Dm20UI \|\| null; \}/.test(ui), 'safe lookup: ui.js still loads if Dm20UI is missing');
ok(/dm20Ui\(\) \? dm20Ui\(\)\.BATTLE_BANNER : \[\]/.test(ui), 'link-wait banner falls back to an empty bitmap');

console.log('4) host getters are live, setters reassign the closure variables');
{
  const hostText = ui.slice(ui.indexOf('function dm20Ui() {'), hostEnd) + '    return dm20HostObj;\n  }';
  const names = ['ctx', 'DOT', 'ITEM', 'MON', 'INK', 'EMO20_MS', 'state', 'train', 'charge', 'battleFx', 'view', 'linkEnded', 'linkResultWon', 'linkBattleDone', 'linkEndPose'];
  const fnNames = ['fx', 'fy', 'blitMon', 'blitItem', 'monTopGapDots', 'blitShield97', 'blitResultMon', 'blitSun97', 'items', 'animTick', 'drawBang', 'drawPowerBar', 'drawShot', 'lcdBg', 'drawDots',
    'drawV25Target', 'drawV25Bar14', 'drawTrainLoseBeats97', 'battle97Phase', 'drawBattle1997',
    'attackItem', 'shotDot97', 'drawHitBurst', 'endLinkFight', 'finishLinkToPlay', 'nextTrainGen', 'persist', 'scheduleTrainResultPose', 'hideAllOverlays', 'cpuBattle'];
  const body = names.map((n) => 'var ' + n + ' = ' + (n === 'DOT' || n === 'ITEM' ? '4' : 'null') + ';').join('\n') + '\n' +
    fnNames.map((n) => 'function ' + n + '() { return "' + n + '"; }').join('\n') + '\n' +
    hostText.replace(/return dm20Host/, 'return dm20Host') +
    '\nreturn { host: dm20Host(), peek: function (k) { return eval(k); }, poke: function (k, v) { eval(k + " = v"); } };';
  const w = { Dm20UI: U };
  let h = null;
  try { h = new Function('window', body)(w); } catch (e) { ok(false, 'host source evaluates: ' + e.message); }
  if (h) {
    ok(h.host && typeof h.host === 'object', 'host built');
    h.poke('state', { mon: 'agumon' });
    eq(h.host.state, { mon: 'agumon' }, 'state getter is live');
    h.host.setTrain({ mode: 'wall' }); eq(h.peek('train'), { mode: 'wall' }, 'setTrain reassigns train');
    eq(h.host.train, { mode: 'wall' }, 'train getter follows');
    h.host.setCharge({ on: true }); eq(h.peek('charge'), { on: true }, 'setCharge reassigns charge');
    h.host.setBattleFx({ t: 3 }); eq(h.host.battleFx, { t: 3 }, 'setBattleFx reassigns battleFx');
    h.host.setView('charge'); eq([h.peek('view'), h.host.view], ['charge', 'charge'], 'setView reassigns view');
    h.host.setLinkEndPose('win'); eq(h.peek('linkEndPose'), 'win', 'setLinkEndPose reassigns linkEndPose');
    h.poke('linkEnded', true); eq(h.host.linkEnded, true, 'linkEnded getter is live');
    h.poke('DOT', 5); eq(h.host.DOT, 5, 'DOT getter follows a resize');
    ok(typeof h.host.fx === 'function' && h.host.fx() === 'fx', 'shared helpers are passed through');
  }
}

console.log('5) training / charge / fight flow through a stub host');
{
  const U = nodeMod;
  const log = [];
  let nowMs = 100000;
  const realNow = Date.now; Date.now = () => nowMs;
  const vars = { state: { mon: 'agumon', strength: 4, weight: 20, hunger: 4, dm20TagRound: 0 }, train: {}, charge: { on: false }, battleFx: { t: 0 }, view: 'play' };
  const host = {
    get ctx() { return null; }, get DOT() { return 4; }, get ITEM() { return 4; }, get MON() { return 2; }, get INK() { return '#000'; }, get EMO20_MS() { return 4000; },
    get state() { return vars.state; }, get train() { return vars.train; }, get charge() { return vars.charge; }, get battleFx() { return vars.battleFx; }, get view() { return vars.view; },
    get linkEnded() { return false; }, get linkResultWon() { return null; }, get linkBattleDone() { return false; },
    setTrain(v) { vars.train = v; }, setCharge(v) { vars.charge = v; }, setBattleFx(v) { vars.battleFx = v; }, setView(v) { vars.view = v; }, setLinkEndPose() {},
    nextTrainGen() { log.push('gen'); }, persist() { log.push('persist'); },
    scheduleTrainResultPose(s, d, p) { log.push(['pose', s, d, p]); }, hideAllOverlays() { log.push('hide'); },
    cpuBattle(tag, tier) { log.push(['cpuBattle', tag, tier]); },
  };
  const wn = global.window; global.window = global;
  const eBackup = global.Engine, bBackup = global.Battle;
  global.Engine = { finishDm20Training(s, p) { log.push(['train', p]); return { tier: p >= 13 ? 3 : 1, success: true }; },
    finishDm20TagTraining(s, h2) { return { success: h2 >= 3 }; }, dm20TagPattern() { return 'ABABB'; },
    recordBattle(s, r) { log.push(['record', r]); }, addTagWin() { log.push('tagwin'); } };
  global.Battle = { pickCpuFoe() { return 'gabumon'; }, dm20TagShots(m, p) { return [m, p]; }, dm20ShotBonus() { return 0; }, chargeTier(p) { return p > 9 ? 4 : 0; },
    resolveDm20(a, b, seed, o1) { log.push(['resolve', o1.presses, o1.tag]); return { result: 'win', log: [], hpMax: 10 }; } };
  try {
    U.startWall(host);
    eq([vars.view, vars.train.mode, vars.train.phase, vars.train.goAt - vars.train.startAt, vars.train.endAt - vars.train.startAt], ['train', 'wall', 'ready', 800, 3800], 'startWall sets the wall session (800 ms ready + 3000 ms window)');
    U.trainInput(host, 'A'); eq(vars.train.presses, 1, 'A during "!" already fills the bar');
    nowMs += 800; U.tickMinigame(host); eq(vars.train.phase, 'go', 'tick moves ready -> go at 800 ms');
    U.trainInput(host, 'B'); eq(vars.train.presses, 1, 'B never counts');
    for (let i = 0; i < 12; i++) U.trainInput(host, 'A');
    eq(vars.train.presses, 13, 'ready A + 12 go A = 13');
    nowMs += 3000; U.tickMinigame(host);
    ok(vars.train.done && vars.train.phase === 'result' && vars.train.tier === 3, 'window end finishes the wall at tier 3');
    ok(log.some((l) => Array.isArray(l) && l[0] === 'pose' && l[2] === U.RESULT_MS && l[3] === 1500), 'result pose waits for the 0.012 格/ms launch / wall / spark cuts');
    U.startTag(host, 'gabumon', 'agumon');
    eq([vars.train.mode, vars.train.pattern, vars.train.guard], ['tag', 'ABABB', 'gabumon'], 'startTag session');
    // Tag training opens on the Ver.1 intro; presses count only in the
    // standoff. Let intro (1250 ms) and each round's shot (~667+690 ms on
    // a hit) + after pose (4000 ms) play out before the next press.
    nowMs += 1250; U.tickMinigame(host);
    ['A', 'B', 'A', 'B', 'B'].forEach((b) => {
      U.trainInput(host, b);
      nowMs += 1400; U.tickMinigame(host);
      nowMs += 4000; U.tickMinigame(host);
      if (!vars.train.done) { nowMs += 1250; U.tickMinigame(host); }
    });
    ok(vars.train.done && vars.train.hits === 5, 'tag chart hits counted, 5 shots end it');
    // charge
    log.length = 0; vars.state.dm20TagActive = false;
    U.beginCharge(host, false);
    eq([vars.view, vars.charge.on, vars.charge.phase, vars.charge.foe], ['charge', true, 'ready', 'gabumon'], 'beginCharge opens the charge phase');
    nowMs += 800; U.tickMinigame(host); eq(vars.charge.phase, 'go', 'single charge goes straight to mash');
    vars.view = 'charge';
    for (let i = 0; i < 11; i++) U.chargeA(host);
    U.chargeB(host); eq(vars.charge.phase, 'go', 'B ignored on a single charge');
    nowMs += 3000; U.tickMinigame(host);
    eq(vars.charge.phase, 'hold', 'charge end enters brief result-display hold before battle');
    nowMs += (U.CHARGE_HOLD_MS || 750); U.tickMinigame(host);
    ok(log.some((l) => Array.isArray(l) && l[0] === 'cpuBattle' && l[1] === false && l[2] === 4), 'charge hold end hands tier 4 to cpuBattle');
    U.fightCpu(host, 'gabumon', false);
    eq([vars.view, vars.battleFx.result, vars.battleFx.hpMax], ['battle', 'win', 10], 'fightCpu starts the battle replay');
    ok(log.indexOf('hide') >= 0 && log.some((l) => Array.isArray(l) && l[0] === 'record' && l[1] === 'win') && log.indexOf('persist') >= 0, 'fight hides overlays, records and saves');
    U.beginCharge(host, true); vars.view = 'charge';
    nowMs += 800; U.tickMinigame(host); eq(vars.charge.phase, 'meter', 'tag charge opens the meter');
    U.chargeB(host); eq([vars.charge.phase, vars.charge.meter], ['go', 1], 'B stops the tag meter');
    U.chargeC(host); eq([vars.charge.on, vars.view], [false, 'play'], 'C backs out of the charge');
  } finally {
    Date.now = realNow; global.Engine = eBackup; global.Battle = bBackup; global.window = wn;
    if (wn === undefined) delete global.window;
  }
}

console.log('6) 1997 stays in ui.js; load order and precache list');
ok(/function drawBattle1997\(/.test(ui) && /function drawLinkBattle\(\)/.test(ui) && /BATTLE_BANNER_97/.test(ui), '1997 battle screens still live in ui.js');
ok(/if \(is1997Brick\(\) \|\| isOtherLink\) \{\s*drawLinkBattle\(\);\s*\} else \{\s*if \(dm20Ui\(\)\) dm20Ui\(\)\.drawLinkBattle\(dm20Host\(\)\);/.test(ui), 'link view: 1997 / DM20 OTHER -> drawLinkBattle, DM20 20th -> Dm20UI');
ok(/function dm20Asleep\(\)/.test(ui), 'dm20Asleep (shared with the 1997 dark-sleep rule) stays in ui.js');
const html = read('index.html'), sw = read('sw.js');
ok(html.indexOf('js/devices/dm20/ui.js') > 0 && html.indexOf('js/devices/dm20/ui.js') < html.indexOf('js/ui.js'), 'index.html loads dm20/ui.js before ui.js');
ok(html.indexOf('js/devices/dm20/ui.js') > html.indexOf('js/devices/dm20/battle.js'), 'and after the DM20 engine / battle split files');
ok(sw.indexOf("'./js/devices/dm20/ui.js'") > 0, 'sw.js precaches dm20/ui.js');
ok(!/\.\/js\/devices\/dm20\/ui\.js/.test(html.replace(/<script src="\.\/js\/devices\/dm20\/ui\.js"><\/script>/, '')), 'listed once in index.html');
{
  const forbidden = ['js/sprites.js', 'js/attack-dots.js', 'js/link-stats.js', 'js/link-room.js'];
  forbidden.forEach((f) => ok(fs.existsSync(path.join(ROOT, f)), f + ' present (not touched by this split)'));
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);

#!/usr/bin/env node
'use strict';
/**
 * v218: index.html <script> tags and sw.js ASSETS stay in sync, every
 * listed file exists, and every js/ file is precached. One missing file
 * makes the service-worker install fail (Promise.all), so the app would
 * stay on the old version. Also checks the DM20 Phase-1 split files load
 * in a browser-like order (no require) and give the same results as Node.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
let passed = 0, failed = 0;
function ok(c, m) { if (c) passed++; else { failed++; console.log('  FAIL  ' + m); } }
function eq(a, b, m) { ok(JSON.stringify(a) === JSON.stringify(b), m + ' (got ' + JSON.stringify(a) + ', expected ' + JSON.stringify(b) + ')'); }
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const html = read('index.html');
const sw = read('sw.js');

const scripts = [];
html.replace(/<script\s+src="([^"]+)"\s*><\/script>/g, (m, src) => { scripts.push(src.split('?')[0]); return m; });
const assetsBlock = (sw.match(/var ASSETS = \[([\s\S]*?)\];/) || [])[1] || '';
const assets = [];
assetsBlock.replace(/'([^']+)'/g, (m, a) => { assets.push(a); return m; });

console.log('1) index.html scripts ⇄ sw.js ASSETS');
ok(scripts.length > 30, 'found the index.html script tags (' + scripts.length + ')');
ok(assets.length > 30, 'found the sw.js ASSETS list (' + assets.length + ')');
scripts.forEach((s) => ok(assets.indexOf(s) >= 0, 'script ' + s + ' is precached in sw.js ASSETS'));
const assetJs = assets.filter((a) => /\.js$/.test(a));
assetJs.forEach((a) => ok(scripts.indexOf(a) >= 0, 'ASSETS ' + a + ' is loaded by index.html'));
const appJs = (l) => l.filter((a) => /^\.\/js\//.test(a));
eq(appJs(assetJs), appJs(scripts), 'ASSETS lists the js/ scripts in the same order as index.html');
eq(assets.length, new Set(assets).size, 'no duplicate ASSETS entries');
eq(scripts.length, new Set(scripts).size, 'no duplicate script tags');

console.log('2) every listed file exists; every js/ file is listed');
assets.filter((a) => a !== './').forEach((a) => ok(fs.existsSync(path.join(ROOT, a)), 'exists on disk: ' + a));
function walk(d) {
  return fs.readdirSync(path.join(ROOT, d)).flatMap((n) => {
    const r = d + '/' + n;
    return fs.statSync(path.join(ROOT, r)).isDirectory() ? walk(r) : [r];
  });
}
walk('js').filter((f) => /\.js$/.test(f)).forEach((f) => ok(assets.indexOf('./' + f) >= 0, './' + f + ' is in sw.js ASSETS'));

console.log('3) version pins agree');
const cache = (sw.match(/var CACHE = 'digivice-v(\d+)'/) || [])[1];
const assetV = (html.match(/window\.__ASSET_V = '(\d+)'/) || [])[1];
ok(!!cache && cache === assetV, 'sw.js CACHE v' + cache + ' matches index.html __ASSET_V ' + assetV);

console.log('4) dm1997 / DM20 split files load before their users');
const at = (f) => scripts.indexOf('./' + f);
['dm1997', 'dm20'].forEach((dev) => ['data', 'profiles', 'engine', 'battle'].forEach((n) => {
  const f = 'js/devices/' + dev + '/' + n + '.js';
  ok(at(f) >= 0, f + ' is loaded');
  ok(at(f) < at('js/battle.js') && at(f) < at('js/devices/registry.js') && at(f) < at('js/engine.js'), f + ' loads before battle.js, registry.js and engine.js');
}));

console.log('5) boot-shell DM20 map = Dm20Profiles.DM20_EGGS');
const P20 = require(path.join(ROOT, 'js/devices/dm20/profiles.js'));
const bootMap = (html.match(/var DM20 = (\{[\s\S]*?\});/) || [])[1];
let boot = null;
try { boot = vm.runInNewContext('(' + bootMap + ')'); } catch (e) {}
eq(boot && JSON.parse(JSON.stringify(boot)), P20.DM20_EGGS, 'index.html boot-shell DM20 eggs match js/devices/dm20/profiles.js');

console.log('6) browser-style load (no require): DM20 still wired, same results as Node');
const ctx = { console, Math, Date, JSON, Object, Array, String, Number, Boolean, Error, RegExp, parseInt, parseFloat, isNaN, Promise, setTimeout, clearTimeout };
ctx.window = ctx; ctx.globalThis = ctx; ctx.self = ctx;
ctx.localStorage = { getItem() { return null; }, setItem() {}, removeItem() {} };
ctx.navigator = { userAgent: 'node' };
vm.createContext(ctx);
const browserOrder = scripts.filter((s) => /^\.\/js\//.test(s) && s !== './js/ui.js');
let loadErr = null;
browserOrder.forEach((s) => {
  try { vm.runInContext(read(s), ctx, { filename: s }); } catch (e) { if (!loadErr) loadErr = s + ': ' + e.message; }
});
ok(!loadErr, 'every js/ script (except ui.js) loads in order without require' + (loadErr ? ' — ' + loadErr : ''));
ok(!!(ctx.Dm20Data && ctx.Dm20Profiles && ctx.Dm20Engine && ctx.Dm20Battle), 'Dm20Data / Dm20Profiles / Dm20Engine / Dm20Battle are on window');
ok(!!(ctx.Dm1997Data && ctx.Dm1997Profiles && ctx.Dm1997Engine && ctx.Dm1997Battle), 'Dm1997Data / Dm1997Profiles / Dm1997Engine / Dm1997Battle are on window');
if (ctx.Engine && ctx.Battle && ctx.Devices) {
  global.window = global;
  ['js/evolution-data.js', 'js/evolution.js', 'js/save.js', 'js/battle.js', 'js/devices/registry.js', 'js/engine.js'].forEach((f) => require(path.join(ROOT, f)));
  const NB = global.Battle, NE = global.Engine, ND = global.Devices;
  const fight = (B) => B.resolveDm20('greymon', 'wingdramon', 12345, { presses: 10, strength: 4, weight: 30, hunger: 3 }, { strength: 2 });
  eq(fight(ctx.Battle), fight(NB), 'Battle.resolveDm20 gives the same fight in the browser order and in Node');
  eq(ctx.Battle.chargeTier(9), NB.chargeTier(9), 'Battle.chargeTier wired');
  eq(ctx.Battle.DM20_SINGLE_HP, 10, 'Battle.DM20_SINGLE_HP wired');
  eq(ctx.Battle.dm20TagShots(3, 9), [12, 8, 6, 8, 12], 'Battle.dm20TagShots wired');
  const train = (E) => {
    const s = E.defaultState(1, 'dra_blue'); s.mon = 'dracomon'; E.applySpeciesCare(s, { setWeight: true });
    s.weight = 30; s.strength = 0; const r = E.finishDm20Training(s, 13); return [r, s.weight, s.strength];
  };
  eq(train(ctx.Engine), train(NE), 'Engine.finishDm20Training wired (browser order = Node)');
  eq(ctx.Engine.DM20_TAG_PATTERNS, NE.DM20_TAG_PATTERNS, 'Engine.DM20_TAG_PATTERNS wired');
  eq(ctx.Engine.dm20TagPattern(7), 'BBAAB', 'Engine.dm20TagPattern wired');
  eq(ctx.Devices.profileFor({ eggKind: 'corona' }).shell, 'dm20-omega', 'Devices.profileFor DM20 egg → shell');
  eq(ctx.Devices.familyOfEgg('hack'), 'dm20', 'Devices.familyOfEgg DM20');
  eq(Object.keys(ctx.Devices.DM20_EGGS), Object.keys(ND.DM20_EGGS), 'Devices.DM20_EGGS wired');
  // v219: 1997 split wiring (browser order = Node)
  const cpu = (B) => [B.start1997CpuBattle('agumon', 'numemon', { initiator: true, enhancement: 1 }, { enhancement: 0 }, 424242),
    B.resolveBattle('greymon', 'metalgreymon', 99, { initiator: false, enhancement: 2 }, { enhancement: 1 }),
    B.selfWinChance({ slot: 'C', stage: 'champion' }, { slot: 'J', stage: 'ultimate' }, { initiator: true }, {}),
    B.initiatorWinsOutOf16('A', 'C', 3), B.build1997CpuHits('loss', 7)];
  eq(cpu(ctx.Battle), cpu(NB), 'Battle 1997 CPU fight / resolveBattle / win chance wired');
  eq([ctx.Battle.TABLE.J.C, ctx.Battle.UPSET, ctx.Battle.STAGE_VAL.mega], [14, [0.5, 0.08, 0.02, 0.005], 4], 'Battle.TABLE / UPSET / STAGE_VAL wired');
  const consts = (E) => ['CALL_TIMEOUT', 'LIGHTS_CALL_TIMEOUT', 'VER1_LIGHTS_CALL_TIMEOUT', 'BRICK97_LIGHTS_CALL_TIMEOUT', 'HUNGER_FREEZE_SEC',
    'DISTURB_AWAKE_SEC', 'POOP_INTERVAL', 'DP_REFILL_SEC', 'VER1_HATCH_MIN', 'BRICK97_HATCH_MIN'].map((k) => E[k]);
  eq(consts(ctx.Engine), [1200, 3600, 1200, 1200, 3600, 600, 10800, 28800, 5, 5], 'Engine 1997 constants wired');
  eq(consts(NE), consts(ctx.Engine), 'Engine 1997 constants: browser order = Node');
  const rolls = (E) => [0, 4, 5, 8, 9, 15].map((w) => E.rollPerfect(w, () => 0.3)).concat(
    [0, 7, 14, 15, 20].map((b) => E.rollBattleInjury(b, 0, () => 0.5)),
    [E.enhancement({ proteinPowerUp: 3, strength: 4, calls: 1 }), E.enhancement(null)]);
  eq(rolls(ctx.Engine), rolls(NE), 'Engine.rollPerfect / rollBattleInjury / enhancement wired');
  const life = (E) => { const s = E.defaultState(1); s.clockInitialized = true; s.evoDueAt = E.eggHatchMinutes(s); return [E.eggHatchMinutes(s), E.is1997Brick(s)]; };
  eq(life(ctx.Engine), [5, true], 'Ver.1 egg hatches 5 min after SET (browser order)');
  const p3 = ctx.Devices.profileFor({ eggKind: 'ver3' });
  eq([p3.id, p3.layout === ctx.Devices.dm1997Profile(3).layout ? 'same' : 'diff', p3.layout.glyphFull, p3.layout.lcd.width],
    ['dm1997-v3', 'same', true, 31.034], 'Devices.profileFor Ver.3 → COLOR glass layout');
  eq(ctx.Devices.LAYOUT_1997.aspectW, 1494, 'Devices.LAYOUT_1997 wired');
  const brick = (D) => D.allProfiles().map((q) => q.id).filter((id) => /^dm(1997|20)-/.test(id));
  eq(brick(ctx.Devices), brick(ND), '1997 / DM20 profile registration order: browser order = Node');
  eq(brick(ctx.Devices).slice(0, 6), ['dm1997-v1', 'dm1997-v2', 'dm1997-v3', 'dm1997-v4', 'dm1997-v5', 'dm20-zuba'], 'the five 1997 profiles register first, then DM20');
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);

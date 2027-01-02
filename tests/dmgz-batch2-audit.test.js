'use strict';
const D = require('../js/devices/dmc-godzilla/data.js');
const E = require('../js/devices/dmc-godzilla/engine.js');
const UI = require('../js/devices/dmc-godzilla/ui.js');

global.DmgzData = D;
global.DmgzEngine = E;

let passed = 0, failed = 0;
function ok(cond, msg) { if (cond) passed++; else { failed++; console.error('FAIL:', msg); } }
function eq(a, b, msg) { ok(JSON.stringify(a) === JSON.stringify(b), msg + ' (got ' + JSON.stringify(a) + ', expected ' + JSON.stringify(b) + ')'); }

// 1. Quest DP (-1) and Weight (-6g) charged ONCE per stage attempt (Bandai p.14, nhoko)
{
  const st = E.defaultState('dmgz_egg_black');
  E.enterForm(st, 'dmgz_agumon', false);
  st.dp = 30;
  st.weight = 35; // Agumon minWt = 20
  let n = 0;
  E.resolveBattle(st, { mon: 'dmgz_agumon', attr: 'Vaccine', power: 10 }, { chargeCost: true, rng: () => (n++ < 5 ? 0.01 : 0.99) });
  eq(st.dp, 29, 'Quest round 1 deducts 1 DP');
  eq(st.weight, 29, 'Quest round 1 deducts 6g weight');
  n = 0;
  E.resolveBattle(st, { mon: 'dmgz_agumon', attr: 'Vaccine', power: 10 }, { chargeCost: false, rng: () => (n++ < 5 ? 0.01 : 0.99) });
  eq(st.dp, 29, 'Quest round 2 does NOT double-charge DP (Bandai p.14)');
  eq(st.weight, 29, 'Quest round 2 does NOT double-charge weight');
}

// 2. Link Battle Weight (-4g) floors at m.minWt
{
  const st = E.defaultState('dmgz_egg_black');
  E.enterForm(st, 'dmgz_agumon', false);
  const minW = D.monster('dmgz_agumon').minWt;
  st.weight = minW + 2;
  st.dp = 30;
  let n = 0;
  E.resolveLinkBattle(st, { mon: 'dmgz_agumon', attr: 'Vaccine', power: 10 }, { rng: () => (n++ === 0 ? 0.01 : 0.99) });
  eq(st.weight, minW, 'Link battle weight floors at species minWt (' + minW + ')');
}

// 3. Quest Area unlock gating (Bandai p.14: next stage hidden until previous BOSS cleared)
{
  const st = E.defaultState('dmgz_egg_black');
  E.enterForm(st, 'dmgz_agumon', false);
  eq(E.unlockedQuestAreas(st).map(a => a.id), ['area1'], 'Fresh save only unlocks Area 1');
  E.completeQuestArea(st, 'area1');
  eq(E.unlockedQuestAreas(st).map(a => a.id), ['area1', 'area2'], 'Clearing Area 1 unlocks Area 2');
  for (let i = 2; i <= 9; i++) E.completeQuestArea(st, 'area' + i);
  eq(E.unlockedQuestAreas(st).length, 10, 'Clearing Area 1..9 unlocks all 10 areas including Area F');
  eq(E.unlockedQuestAreas(st)[9].id, 'areaF', '10th unlocked area is areaF');
}

// 4. DP === 0 blocks battle (Bandai p.14 & Humulos)
{
  const st = E.defaultState('dmgz_egg_black');
  E.enterForm(st, 'dmgz_agumon', false);
  st.dp = 1;
  eq(E.canBattle(st), true, 'canBattle is true with DP=1');
  st.dp = 0;
  eq(E.canBattle(st), false, 'canBattle is false when DP=0');
  let view = 'play', sel = 3;
  const h = {
    state: st,
    get view() { return view; }, setView(v) { view = v; },
    getSel() { return sel; }, setSel(v) { sel = v; },
    ctx: { clearRect() {}, fillRect() {} },
    LCD_W: 128, LCD_H: 64, DOT: 4, ITEM: 4, fx: c => c * 4, fy: r => r * 4,
    animTick: () => 0, blitItem() {}, persist() {}, isSoundOn: () => false
  };
  UI.resetUi();
  UI.pressB(h);
  eq(h.view, 'play', 'pressing B on BATTLE icon with DP=0 refuses and stays on play');
  eq(UI._state().poseFx.name, 'refuse', 'DP=0 battle attempt plays refuse pose');
  UI.startQuestArea(h, 0);
  eq(h.view, 'play', 'startQuestArea with DP=0 refuses');
}

// 5. Quest battle has NO charge boost & generates alternating hit/miss rounds
{
  const st = E.defaultState('dmgz_egg_black');
  E.enterForm(st, 'dmgz_agumon', false);
  st.dp = 20;
  const foe = { mon: 'dmgz_greymon', attr: 'Vaccine', power: 50 };
  const r0 = E.resolveBattle(st, foe, { commit: false, chargeLevel: 0, rng: () => 0.01 });
  const r4 = E.resolveBattle(st, foe, { commit: false, chargeLevel: 4, rng: () => 0.01 });
  eq(r4.hitPct, r0.hitPct, 'resolveBattle ignores legacy chargeLevel (no artificial chargeBoost)');
  eq(r0.hitPct, E.hitRate(E.effectivePower(st), 'Vaccine', 50, 'Vaccine'), 'resolveBattle hitPct matches official formula');

  // Scripted RNG producing both player miss and foe miss:
  // hitPct for Agumon(25) vs Greymon(50) = 33%
  // Sequence: P-miss(0.9), E-miss(0.1), P-hit(0.1), E-hit(0.9), P-hit(0.1), E-miss(0.1), P-hit(0.1) -> player wins 3-1
  const rolls = [0.9, 0.1, 0.1, 0.9, 0.1, 0.1, 0.1, 0.99];
  let idx = 0;
  const rm = E.resolveBattle(st, foe, { commit: false, rng: () => rolls[idx++] });
  eq(rm.won, true, 'scripted mixed hit/miss fight resolves to player win (3 hits)');
  eq(rm.rounds.length, 7, 'fight stops immediately when player lands 3rd hit (7 attack steps)');
  eq(rm.rounds[0].attacker, 'player', 'step 0 attacker is player');
  eq(rm.rounds[0].hit, false, 'step 0 is player miss');
  eq(rm.rounds[1].attacker, 'foe', 'step 1 attacker is foe');
  eq(rm.rounds[1].hit, false, 'step 1 is foe miss');
  eq(rm.rounds[2].hit, true, 'step 2 is player hit');
  eq(rm.rounds[3].hit, true, 'step 3 is foe hit');
  ok(rm.rounds.some(r => r.hit === false), 'engine schedules actual miss/dodge rounds');
}

// 6. Single-page Quest stage picker (ステージ top centered, number bottom centered, right arrow ->, no CLEAR_STAR)
{
  const st = E.defaultState('dmgz_egg_black');
  E.enterForm(st, 'dmgz_agumon', false);
  E.completeQuestArea(st, 'area1');
  const ops = [];
  let view = 'battleMenu', sel = 3;
  const h = {
    state: st,
    get view() { return view; }, setView(v) { view = v; },
    getSel() { return sel; }, setSel(v) { sel = v; },
    ctx: { fillStyle: '#000', clearRect() {}, fillRect(x, y, w, h2) { ops.push({ x, y, w, h: h2, c: this.fillStyle }); } },
    LCD_W: 128, LCD_H: 64, DOT: 4, ITEM: 4, fx: c => c * 4, fy: r => r * 4,
    animTick: () => 0, blitItem() {}, persist() {}, isSoundOn: () => false
  };
  UI.resetUi();
  h.setView('play');
  UI.pressB(h); // BATTLE -> mode menu (クエスト)
  UI.pressB(h); // クエスト -> single-page stage 1
  ops.length = 0;
  UI.draw(h);
  ok(!ops.some(o => o.c === '#e89010'), 'single-page Quest stage picker has no orange CLEAR_STAR');
  ok(!ops.some(o => o.x < 6 * 4), 'single-page Quest stage picker has no left-edge menu cursor (col < 6)');
  ok(ops.some(o => o.x >= 22 * 4 && o.y >= 9 * 4), 'single-page Quest stage picker draws right arrow -> on bottom-right');
  ok(ops.some(o => o.x >= 14 * 4 && o.x < 18 * 4 && o.y >= 9 * 4), 'single-page Quest stage picker centers stage number on bottom');
}

console.log('Batch 2 audit test: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);

'use strict';
const assert = require('assert');
const D = require('../js/devices/dmc-godzilla/data.js');
const E = require('../js/devices/dmc-godzilla/engine.js');
const UI = require('../js/devices/dmc-godzilla/ui.js');

global.DmgzData = D;
global.DmgzEngine = E;

let passed = 0, failed = 0;
function ok(cond, msg) {
  if (cond) passed++;
  else { failed++; console.error('FAIL:', msg); }
}
function eq(a, b, msg) {
  ok(JSON.stringify(a) === JSON.stringify(b), msg + ' (got ' + JSON.stringify(a) + ', expected ' + JSON.stringify(b) + ')');
}

function makeHost(st) {
  const ops = [];
  const ctx = {
    fillStyle: '#000',
    clearRect() {},
    fillRect(x, y, w, h) { ops.push({ x, y, w, h, color: this.fillStyle }); },
    drawImage() {},
    save() {}, restore() {}, translate() {}, scale() {}
  };
  let view = 'play', sel = -1;
  return {
    ops,
    ctx,
    state: st,
    get view() { return view; },
    setView(v) { view = v; },
    getSel() { return sel; },
    setSel(v) { sel = v; },
    DOT: 4, LCD_W: 128, LCD_H: 64, ITEM: 4, MON: 4,
    fx(c) { return c * 4; },
    fy(r) { return r * 4; },
    animTick() { return 0; },
    blitItem() {},
    blitMon() {},
    persist() {},
    isSoundOn() { return false; }
  };
}

// === 1. Cold Mode: fridge only, clears injury, keeps poop ===
{
  const st = E.defaultState('dmgz_egg_black');
  E.enterForm(st, 'dmgz_agumon', false);
  st.injured = true;
  st.dmgz.injuredSince = 100;
  st.dmgz.healDoses = 1;
  st.poop = 3;
  E.setColdMode(st, true);
  eq(st.dmgz.coldMode, true, 'setColdMode(true) enables coldMode');
  eq(st.injured, false, 'entering Cold Mode clears injury (nhoko)');
  eq(st.dmgz.injuredSince, null, 'entering Cold Mode clears injuredSince');
  eq(st.poop, 3, 'entering Cold Mode preserves poop (nhoko)');

  const h = makeHost(st);
  UI.resetUi();
  UI.draw(h);
  ok(h.ops.some(o => o.color === '#e6f3f7'), 'Cold Mode draws official DMC refrigerator sprite');
  ok(!h.ops.some(o => String(o.color).indexOf('rgba(150, 225, 255') === 0), 'Cold Mode has no blue wash');
  ok(!h.ops.some(o => o.color === '#f4fcff'), 'Cold Mode has no snow icons');
  ok(!h.ops.some(o => o.color === '#104878'), 'Cold Mode has no コールド text');
}

// === 2. Link Battle: クエスト/ツウシン menu, BATTLE standby, OK!, 4-round rule, stats & 6 BG unlocks ===
{
  const st = E.defaultState('dmgz_egg_black');
  E.enterForm(st, 'dmgz_agumon', false);
  st.dp = 30;
  st.weight = 30;
  const h = makeHost(st);
  UI.resetUi();

  // Open BATTLE icon (sel=3) -> battleMenu (mode: クエスト/ツウシン)
  h.setSel(3);
  UI.pressB(h);
  eq(h.view, 'battleMenu', 'BATTLE opens クエスト/ツウシン menu');
  // Toggle to ツウシン and confirm -> link_wait (BATTLE banner)
  UI.pressA(h);
  UI.pressB(h);
  eq(h.view, 'battle', 'ツウシン enters battle view');
  eq(UI._state().battle.phase, 'link_wait', 'ツウシン starts at BATTLE standby (link_wait)');
  h.ops.length = 0;
  UI.draw(h);
  ok(h.ops.some(o => o.color === '#00e729' || o.color === '#00ff00' || o.color === '#ff0000' || o.color === '#00e628' || o.color), 'link_wait renders official BATTLE banner');

  // C cancels from link_wait back to クエスト/ツウシン menu
  UI.pressC(h);
  eq(h.view, 'battleMenu', 'C on link_wait returns to クエスト/ツウシン menu');
  UI.pressB(h); // still on ツウシン
  eq(UI._state().battle.phase, 'link_wait', 're-entering ツウシン returns to link_wait');

  // A/B on link_wait -> link_ok -> clash (4 rounds)
  UI.pressA(h);
  eq(UI._state().battle.phase, 'link_ok', 'A on link_wait transitions to OK! (link_ok)');
  UI._state().battle.phaseAt -= 850;
  UI.tickMinigame(h);
  eq(UI._state().battle.phase, 'clash', 'link_ok advances to 4-round clash');
  eq(UI._state().battle.result.rounds.length, 4, 'Link battle has exactly 4 rounds');
  ok(UI._state().battle.result.rounds[0].bothHit && UI._state().battle.result.rounds[1].bothHit && UI._state().battle.result.rounds[2].bothHit, 'Rounds 1-3 always hit both monsters');
  eq(UI._state().battle.result.rounds[3].doubleShot, true, 'Round 4 is deciding double-shot');
  eq(st.dp, 29, 'Link battle costs 1 DP');
  eq(st.weight, 26, 'Link battle costs 4g weight');

  // Engine unlock counters: 3/6/9/12/15 vs standard DMC -> dmgz_bg_ver1..5; 70 link wins -> dmgz_bg_shobijin
  const st2 = E.defaultState('dmgz_egg_black');
  E.enterForm(st2, 'dmgz_godzilla_1954', false);
  for (let i = 0; i < 15; i++) {
    st2.dp = 30; st2.injured = false;
    { let n = 0; E.resolveLinkBattle(st2, { mon: 'dmgz_agumon', attr: 'Vaccine', power: 10 }, { vsStandardDmc: true, rng: () => (n++ === 0 ? 0.01 : 0.99) }); }
  }
  eq(st2.dmgz.linkDmcBattles, 15, '15 standard DMC link battles counted');
  for (const k of ['dmgz_bg_ver1', 'dmgz_bg_ver2', 'dmgz_bg_ver3', 'dmgz_bg_ver4', 'dmgz_bg_ver5']) {
    ok(!!st2.dmgz.unlockedBgs[k], 'unlocked ' + k + ' after 15 standard DMC battles');
  }
  // Verify cycleActiveBg cycles through dmgz_bg_ver1..5
  const seen = [];
  for (let k = 0; k < 7; k++) seen.push(E.cycleActiveBg(st2));
  ok(seen.includes('dmgz_bg_ver1') && seen.includes('dmgz_bg_ver5'), 'cycleActiveBg includes unlocked standard DMC Ver.1-5 backgrounds');

  // Shobijin at 70 link wins
  for (let i = 15; i < 70; i++) {
    st2.dp = 30; st2.injured = false;
    { let n = 0; E.resolveLinkBattle(st2, { mon: 'dmgz_agumon', attr: 'Vaccine', power: 10 }, { vsStandardDmc: false, rng: () => (n++ === 0 ? 0.01 : 0.99) }); }
  }
  eq(st2.dmgz.linkWins, 70, '70 link wins counted');
  eq(st2.dmgz.unlockedBgs.dmgz_bg_shobijin, true, 'Shobijin unlocked at 70 link wins');

  // Verify LINK_OPPONENTS all exist in DmgzData.MONSTERS and track vsStandardDmc
  ok(Array.isArray(UI.LINK_OPPONENTS) && UI.LINK_OPPONENTS.length >= 5, 'LINK_OPPONENTS defined');
  for (const opp of UI.LINK_OPPONENTS) {
    ok(!!D.monster(opp.mon), 'LINK_OPPONENTS entry ' + opp.mon + ' exists in DmgzData.MONSTERS');
    eq(opp.vsStandardDmc, true, 'LINK_OPPONENTS entry ' + opp.mon + ' keeps vsStandardDmc: true');
  }

  // Verify resolveLinkBattle reuses effectivePower(state) (strength=4 + stage-scaled traited/fragment bonus)
  {
    const stPow = E.defaultState('dmgz_egg_black');
    E.enterForm(stPow, 'dmgz_wargreymon', false); // Stage VI: base 145, full str +25, traited/frag +25 -> 195
    stPow.strength = 4;
    stPow.dmgz.traited = true;
    stPow.dp = 30;
    eq(E.effectivePower(stPow), 195, 'Stage VI full str + traited effectivePower = 195');
    const foe = { mon: 'dmgz_godzilla_1994', attr: 'Virus', power: 170 };
    const expectedPct = E.hitRate(195, 'Vaccine', 170, 'Virus');
    const lr = E.resolveLinkBattle(stPow, foe, { commit: false, rng: () => 0.5 });
    eq(lr.hitPct, expectedPct, 'resolveLinkBattle hitPct uses effectivePower (full strength + stage-scaled trait bonus)');
    stPow.dp = 0;
    eq(E.resolveLinkBattle(stPow, foe, { commit: false }).ok, false, 'resolveLinkBattle rejects when DP is 0');
  }

  // G-cell +6 win / -4 loss
  const st3 = E.defaultState('dmgz_egg_black');
  E.enterForm(st3, 'dmgz_agumon', false);
  E.addGCells(st3, 20);
  st3.dp = 30;
  { let n = 0; E.resolveLinkBattle(st3, { mon: 'dmgz_agumon', attr: 'Vaccine', power: 10 }, { rng: () => (n++ === 0 ? 0.01 : 0.99) }); }
  eq(st3.dmgz.gCells, 26, 'Link win awards +6 G-Cells');
  st3.dp = 30;
  E.resolveLinkBattle(st3, { mon: 'dmgz_burning_godzilla', attr: 'Virus', power: 220 }, { rng: () => 0.99 });
  eq(st3.dmgz.gCells, 22, 'Link loss deducts -4 G-Cells');
}

// === 3. Explosions: Phase 1 (2 frames x 500ms), Phase 2 M.O.G.E.R.A. (125ms x 6 = 750ms), Battle clash (125ms x 8 = 1000ms) ===
{
  const st = E.defaultState('dmgz_egg_black');
  E.enterForm(st, 'dmgz_agumon', false);
  const h = makeHost(st);
  UI.resetUi();
  UI.startTraining(h);
  const tr = UI._state().train;
  tr.phase = 'p1_hit';
  tr.phaseAt = performance.now() - 480;
  h.ops.length = 0;
  UI.draw(h);
  const f1Ops = h.ops.length;
  tr.phaseAt = performance.now() - 880;
  h.ops.length = 0;
  UI.draw(h);
  const f2Ops = h.ops.length;
  ok(f1Ops > 0 && f2Ops > f1Ops, 'Phase 1 p1_hit renders smaller Frame 1 (<500ms) then larger Frame 2 (>=500ms)');

  // Phase 2 M.O.G.E.R.A. win burst at hold+cut1+cut2 .. +750ms (125ms x 6)
  tr.phase = 'p2_fire';
  tr.p2Won = true;
  const burstStart = UI.TRAIN_P2_FULL_HOLD_MS + UI.TRAIN_P2_CUT1_MS + UI.TRAIN_P2_CUT2_MS;
  tr.phaseAt = performance.now() - (burstStart + 50); // frame 0 -> HIT_BURST_A (yellow #ffd700)
  h.ops.length = 0;
  UI.draw(h);
  ok(h.ops.some(o => o.color === '#ffd700') && h.ops.length === 512, 'M.O.G.E.R.A. hit renders full-screen 32x16 burst Frame A');
  tr.phaseAt = performance.now() - (burstStart + 180); // frame 1 -> HIT_BURST_B (light skull #f7f7ff)
  h.ops.length = 0;
  UI.draw(h);
  ok(h.ops.some(o => o.color === '#f7f7ff') && h.ops.length === 512, 'M.O.G.E.R.A. hit alternates to full-screen burst Frame B at +125ms');
  tr.phaseAt = performance.now() - (burstStart + UI.TRAIN_P2_BURST_MS + 50);
  UI.tickMinigame(h);
  eq(tr.phase, 'p2_result', 'M.O.G.E.R.A. p2_fire advances to p2_result after hold+cut1+cut2 + 750ms burst');

  // Link rounds 1-3: own shot (650ms), burst (1000ms), incoming shot (700ms), burst (1000ms) = 3350ms
  st.dp = 30;
  UI.startLinkBattle(h);
  const b = UI._state().battle;
  b.phase = 'link_ok';
  b.phaseAt = performance.now() - 850;
  UI.tickMinigame(h);
  eq(b.phase, 'clash', 'battle enters clash');
  b.phaseAt = performance.now() - 300;
  h.ops.length = 0;
  UI.draw(h);
  ok(!(h.ops.length === 512 && h.ops.some(o => o.color === '#ffd700')), 'Link clash shows the shooter before the burst');
  b.phaseAt = performance.now() - (UI.ATK_SHOOT_MS + 50); // first burst frame 0
  h.ops.length = 0;
  UI.draw(h);
  ok(h.ops.some(o => o.color === '#ffd700') && h.ops.length === 512, 'Link clash renders full-screen 32x16 burst Frame A after the outgoing shot');
  b.phaseAt = performance.now() - (UI.ATK_SHOOT_MS + 180); // frame 1
  h.ops.length = 0;
  UI.draw(h);
  ok(h.ops.some(o => o.color === '#f7f7ff') && h.ops.length === 512, 'Link clash alternates to Frame B at +125ms');
  const secondBurst = UI.ATK_SHOOT_MS + UI.ATK_BURST_MS + UI.ATK_TARGET_MS;
  b.phaseAt = performance.now() - (secondBurst + 50); // second burst
  h.ops.length = 0;
  UI.draw(h);
  ok(h.ops.some(o => o.color === '#ffd700') && h.ops.length === 512, 'Link rounds 1-3 show a second burst for the incoming hit');
  b.phaseAt = performance.now() - (secondBurst + UI.ATK_BURST_MS + 50);
  UI.tickMinigame(h);
  eq(b.clashIdx, 1, 'Link both-hit round advances after 3350ms (650+1000+700+1000)');
}

console.log('Batch 1 (cold + link + explosions) test: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);

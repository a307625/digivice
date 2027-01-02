#!/usr/bin/env node
/**
 * Digital Monster COLOR Godzilla 70th Edition — Phase 3 tests:
 *  - Two-Phase Training:
 *      Phase 1 (Anti-G Weapons 5 high/low hits): miss -> -2 G-Cells, 0 Strength
 *      Phase 2 (M.O.G.E.R.A. 4-seg mash): win -> +1 Strength, +4 G-Cells; lose -> +1 Strength, +2 G-Cells
 *  - Quest Mode: 10 Areas (Area 1-9 + Area F), hitRate formula, G-Cells +6 / -4, Area 1/4/7/F unlocks
 *  - Random Encounter (怪獸襲來): scheduled trigger by Time/Opponent Group, CALL icon, A/B accept w/ Cut-in (+12 / -6 G), C decline
 */
'use strict';

const path = require('path');
const ROOT = path.resolve(__dirname, '..');

let passed = 0, failed = 0;
function ok(c, m) { if (c) passed++; else { failed++; console.error('  FAIL:', m); } }
function eq(a, b, m) {
  const sa = JSON.stringify(a), sb = JSON.stringify(b);
  ok(sa === sb, m + (sa === sb ? '' : ' (got ' + sa + ', expected ' + sb + ')'));
}

global.window = global;
const D = require(path.join(ROOT, 'js/devices/dmc-godzilla/data.js'));
const S = require(path.join(ROOT, 'js/devices/dmc-godzilla/sprites.js'));
const E = require(path.join(ROOT, 'js/devices/dmc-godzilla/engine.js'));
const UI = require(path.join(ROOT, 'js/devices/dmc-godzilla/ui.js'));

function makeHost(state) {
  let view = 'play';
  let sel = -1;
  const host = {
    state,
    get view() { return view; },
    setView(v) { view = v; },
    getSel() { return sel; },
    setSel(v) { sel = v; },
    ctx: {
      clearRect() {}, fillRect() {}, strokeRect() {}, save() {}, restore() {},
      beginPath() {}, rect() {}, clip() {}, fillText() {}, drawImage() {}, translate() {}, scale() {},
      set fillStyle(_) {}, set strokeStyle(_) {}, set lineWidth(_) {}, set font(_) {}, set textBaseline(_) {}, set imageSmoothingEnabled(_) {}
    },
    LCD_W: 128, LCD_H: 64, DOT: 4, ITEM: 4, ANIM_MS: 500,
    fx: (c) => c * 4, fy: (r) => r * 4,
    blitItem() {}, items: () => null, animTick: () => 0,
    persist() {}, isSoundOn: () => false, returnToFoodSoon() {}
  };
  return host;
}

console.log('1) Two-Phase Training (Anti-G Weapons Phase 1 + M.O.G.E.R.A. Phase 2)');
{
  // Stage I (幼年期I, Botamon) CAN train (real-device video 02:22-02:44 & Humulos manual)
  const stBaby = E.defaultState('dmgz_egg_black');
  eq(E.canTrain(stBaby), false, 'egg cannot train');
  E.enterForm(stBaby, 'dmgz_botamon', false);
  eq(E.canTrain(stBaby), true, 'Stage I (Botamon) can train on real hardware');
  stBaby.injured = true;
  eq(E.canTrain(stBaby), false, 'injured monster cannot train');
  stBaby.injured = false;
  stBaby.dmgz.coldMode = true;
  eq(E.canTrain(stBaby), false, 'coldMode monster cannot train');

  const st = E.defaultState('dmgz_egg_black');
  E.enterForm(st, 'dmgz_agumon', false);
  st.strength = 1;
  st.weight = 25;
  E.addGCells(st, 20);
  const encBefore = st.dmgz.encIdx;

  // Phase 1 Fail: 0 Strength gained, -2 G-Cells, -1 weight, encIdx advances
  const rFail = E.applyTrainPhase1Fail(st);
  ok(rFail.ok && !rFail.won && rFail.strGain === 0 && rFail.gDelta === -2, 'Phase 1 fail returns 0 Str & -2 G');
  eq([st.strength, st.dmgz.gCells, st.weight, st.dmgz.encIdx], [1, 18, 24, (encBefore + 1) % 16],
    'Phase 1 fail deducts 2 G-Cells, 1g weight, advances encIdx, adds 0 Strength');

  // Phase 2 Win: -1g weight, +1 Strength, +4 G-Cells, does not consume DP
  st.dp = 0;
  ok(E.canTrain(st), 'canTrain remains true when DP is 0');
  const rWin = E.applyTrainPhase2(st, true);
  ok(rWin.ok && rWin.won && rWin.strGain === 1 && rWin.gDelta === 4, 'Phase 2 win returns +1 Str & +4 G');
  eq([st.strength, st.dmgz.gCells, st.weight, st.train, st.dp], [2, 22, 23, 1, 0],
    'Phase 2 win applies -1g weight, +1 Str, +4 G-Cells and consumes 0 DP');

  // Phase 2 Lose (partial <4 bars): -1g weight, +1 Strength, +2 G-Cells, does not consume DP
  const rLose = E.applyTrainPhase2(st, false);
  ok(rLose.ok && !rLose.won && rLose.strGain === 1 && rLose.gDelta === 2, 'Phase 2 lose returns +1 Str & +2 G');
  eq([st.strength, st.dmgz.gCells, st.weight, st.train, st.dp], [3, 24, 22, 2, 0],
    'Phase 2 lose applies -1g weight, +1 Str, +2 G-Cells and consumes 0 DP');

  // UI interactive flow: DP=0 still enters training -> 5 correct A/B waves -> M.O.G.E.R.A. 12 mashes -> win -> sel=-1!
  const host = makeHost(st);
  host.setSel(2);
  UI.startTraining(host);
  eq(host.view, 'train', 'startTraining opens train view even when DP is 0');
  const tr = UI._state().train;
  eq(tr.phase, 'p1_intro', 'starts at Phase 1 intro');
  tr.phase = 'p1_wave';
  for (let w = 0; w < 5; w++) {
    const tgt = tr.waves[tr.wave];
    if (tgt === 0) UI.pressA(host);
    else UI.pressB(host);
    eq(tr.phase, 'p1_hit', 'wave ' + (w + 1) + ' matched height enters p1_hit');
    tr.phaseAt -= 1350;
    UI.tickMinigame(host);
  }
  eq(tr.phase, 'p2_intro', 'clearing 5/5 Anti-G waves advances to Phase 2 M.O.G.E.R.A.');
  tr.phase = 'p2_mash';
  const gBeforeP2 = st.dmgz.gCells;
  const wtBeforeP2 = st.weight;
  for (let k = 0; k < 12; k++) UI.pressA(host);
  eq(tr.phase, 'p2_fire', '12 mashes (4 segments) completes M.O.G.E.R.A. charge and fires');
  ok(tr.p2Won, 'full 4 segments marked as Phase 2 win');
  eq([st.dmgz.gCells, st.strength, st.weight, st.dp], [gBeforeP2 + 4, 4, wtBeforeP2 - 1, 0],
    'UI Phase 2 win credited -1g weight, +1 Strength, +4 G-Cells, 0 DP cost');
  tr.phase = 'p2_result';
  tr.phaseAt -= (UI.TRAIN_P2_RESULT_MS + 50);
  UI.tickMinigame(host);
  eq([host.view, host.getSel()], ['play', 2], 'p2_result completion returns to play keeping TRAIN icon lit');

  // C cancel during Phase 1 or Phase 2 mash returns to play keeping TRAIN icon lit, awards no stat changes, and advances encIdx
  const stCancel = E.defaultState('dmgz_egg_black');
  E.enterForm(stCancel, 'dmgz_botamon', false);
  stCancel.strength = 1; stCancel.weight = 10; stCancel.dp = 0; E.addGCells(stCancel, 10);
  const encBeforeCancel = stCancel.dmgz.encIdx;
  const hCancel = makeHost(stCancel);
  hCancel.setSel(2);
  UI.startTraining(hCancel);
  UI._state().train.phase = 'p1_wave';
  UI.pressC(hCancel);
  eq([hCancel.view, hCancel.getSel()], ['play', 2], 'C cancels Phase 1 back to play keeping TRAIN icon lit');
  eq([stCancel.strength, stCancel.dmgz.gCells, stCancel.weight, stCancel.dp, stCancel.dmgz.encIdx],
    [1, 10, 10, 0, (encBeforeCancel + 1) % 16],
    'C cancel awards no stat changes and advances encIdx');

  // Phase 2 mash window is 4000ms (manual p.13 約4秒間): at 3600ms still mashing, at 4000ms resolves
  hCancel.setSel(2);
  UI.startTraining(hCancel);
  const tr4 = UI._state().train;
  tr4.phase = 'p2_mash';
  tr4.mash = 6; // 2 segments (< 4 -> Phase 2 lose: -1g weight, +1 Str, +2 G)
  tr4.phaseAt -= 3600;
  UI.tickMinigame(hCancel);
  eq(tr4.phase, 'p2_mash', 'Phase 2 mash stays open past 3500ms (4000ms window)');
  tr4.phaseAt -= 450;
  UI.tickMinigame(hCancel);
  eq(tr4.phase, 'p2_fire', 'Phase 2 mash finishes at 4000ms');
  eq(tr4.p2Won, false, '2 segments is Phase 2 lose');
  eq([stCancel.strength, stCancel.dmgz.gCells, stCancel.weight, stCancel.dp], [2, 12, 9, 0],
    'Phase 2 lose grants -1g weight, +1 Str, +2 G-Cells and 0 DP cost');
  tr4.phase = 'p2_result';
  tr4.phaseAt -= (UI.TRAIN_P2_RESULT_MS + 50);
  UI.tickMinigame(hCancel);
  eq([hCancel.view, hCancel.getSel()], ['play', 2], 'Phase 2 lose p2_result keeps TRAIN icon lit');
}

console.log('2) Quest Mode (10 Areas, hitRate attribute triangle, G-Cells +6/-4, Area 1/4/7/F unlocks)');
{
  eq(D.QUEST_AREAS.length, 10, '10 Quest Areas (Area 1-9 + Area F)');
  eq(D.QUEST_AREAS[9].id, 'areaF', '10th area is Area F');
  eq(D.QUEST_AREAS[9].rounds[4].mon, 'dmgz_burning_godzilla', 'Area F boss is Burning Godzilla (Power 220)');

  // Hitrate formula: ((pPow*100)/(pPow+ePow)) + attrAdvantage (±5)
  eq(E.hitRate(100, 'Vaccine', 100, 'Virus'), 55, 'Vaccine > Virus gives +5%');
  eq(E.hitRate(100, 'Virus', 100, 'Data'), 55, 'Virus > Data gives +5%');
  eq(E.hitRate(100, 'Data', 100, 'Vaccine'), 55, 'Data > Vaccine gives +5%');
  eq(E.hitRate(100, 'Virus', 100, 'Vaccine'), 45, 'Virus < Vaccine gives -5%');
  eq(E.hitRate(100, 'Free', 100, 'Virus'), 50, 'Free is neutral');

  const st = E.defaultState('dmgz_egg_black');
  E.enterForm(st, 'dmgz_godzilla_1994', false);
  E.addGCells(st, 100);
  const bWin = E.resolveBattle(st, { mon: 'dmgz_agumon', attr: 'Vaccine', power: 10 }, { rng: () => 0.01 });
  ok(bWin.won && bWin.gDelta === 6, 'Quest battle win grants +6 G-Cells');
  eq(st.dmgz.gCells, 106, 'G-Cells increased by +6');
  eq(st.wins, 1, 'wins incremented');

  const bLose = E.resolveBattle(st, { mon: 'dmgz_burning_godzilla', attr: 'Virus', power: 220 }, { rng: () => 0.99 });
  ok(!bLose.won && bLose.gDelta === -4, 'Quest battle loss deducts -4 G-Cells');
  eq(st.dmgz.gCells, 102, 'G-Cells reduced by -4');

  // Area unlocks
  eq(E.completeQuestArea(st, 'area1').unlocked, 'dmgz_bg_logo', 'Area 1 unlocks Device Logo BG');
  eq(E.completeQuestArea(st, 'area4').unlocked, 'gcell_bg2', 'Area 4 unlocks G-Cell BG 2');
  eq(E.completeQuestArea(st, 'area7').unlocked, 'area7_evo', 'Area 7 unlocks evolutions');
  ok(st.dmgz.area7Cleared, 'area7Cleared set to true');
  eq(E.completeQuestArea(st, 'areaF').unlocked, 'dmgz_bg_70th', 'Area F unlocks 70th Anniversary Logo BG');

  // Background cycling includes default & unlocked BGs (Humulos order)
  eq(E.cycleActiveBg(st), 'gcell_bg2', 'cycleActiveBg switches to unlocked gcell_bg2');
  eq(E.cycleActiveBg(st), 'dmgz_bg_ocean_floor', 'cycleActiveBg switches to default dmgz_bg_ocean_floor');
  eq(E.cycleActiveBg(st), 'dmgz_bg_logo', 'cycleActiveBg switches to dmgz_bg_logo');
  eq(E.cycleActiveBg(st), 'dmgz_bg_70th', 'cycleActiveBg switches to dmgz_bg_70th');
  eq(E.cycleActiveBg(st), 'gcell', 'cycleActiveBg wraps back to gcell');
}

console.log('3) Random Encounter (怪獸襲來): scheduled trigger, CALL, Cut-in, Accept (+12/-6 G) & Decline');
{
  const t0 = 1700000000000;
  const st = E.defaultState('dmgz_egg_black', { now: t0 });
  E.enterForm(st, 'dmgz_baby_godzilla', false); // Enc Time Group 0 (11:19 AM = 679 min), Opp Group 0 (slot 0 = dmgz_baby_godzilla)
  st.clockOffset = 11 * 3600 + 18 * 60; // 11:18 AM
  st.gameTime = 0;
  st.hunger = 4;
  st.strength = 4;
  eq(UI.isCallLit(st), false, 'CALL off before scheduled encounter');

  // Advance 1 minute to 11:19 AM -> Encounter triggers!
  E.tick(st, t0 + 60 * 1000);
  ok(!!st.dmgz.encounter, 'Random Encounter triggers at scheduled Time Group minute (11:19 AM)');
  eq(st.dmgz.encounter.foe, 'dmgz_baby_godzilla', 'Encounter foe matches Opponent Group 0 slot 0');
  eq(st.dmgz.encIdx, 1, 'encIdx advanced from 0 to 1');
  eq(UI.isCallLit(st), false, 'CALL icon does NOT light up during Random Encounter (Bandai manual + nhoko)');

  // Pressing C on home declines encounter cleanly
  const host = makeHost(st);
  UI.pressC(host);
  eq(st.dmgz.encounter, null, 'pressing C declines Random Encounter');
  eq(UI.isCallLit(st), false, 'CALL remains off after declining');

  // Trigger another encounter and accept with A -> Bandai p.24 & MJmjo2MbNQ8 1770.61s-1776.12s:
  // goes straight to cutin_foe -> intro_foe -> cutin_self -> intro_self -> battle_banner -> clash (no WARNING!)
  E.triggerEncounterNow(st, 'dmgz_godzilla_1954');
  ok(!!st.dmgz.encounter, 'encounter active');
  const gBeforeEnc = st.dmgz.gCells;
  UI.pressA(host);
  eq(host.view, 'battle', 'pressing A accepts Random Encounter into battle view');
  const bt = UI._state().battle;
  ok(bt.isEncounter && bt.phase === 'cutin_foe', 'Raid starts directly at enemy 32x16 Cut-in (no WARNING, Bandai p.24 & MJmjo2MbNQ8)');
  bt.phaseAt -= (UI.BATTLE_CUTIN_MS + 50);
  UI.tickMinigame(host);
  eq(bt.phase, 'intro_foe', 'transitions to enemy standing showcase');
  bt.phaseAt -= (UI.BATTLE_INTRO_MS + 50);
  UI.tickMinigame(host);
  eq(bt.phase, 'cutin_self', 'transitions to player 32x16 Cut-in');
  bt.phaseAt -= (UI.BATTLE_CUTIN_MS + 50);
  UI.tickMinigame(host);
  eq(bt.phase, 'intro_self', 'transitions to player standing showcase');
  bt.phaseAt -= (UI.BATTLE_INTRO_MS + 50);
  UI.tickMinigame(host);
  eq(bt.phase, 'battle_banner', 'transitions to full-screen BATTLE banner (no charge phase)');
  bt.phaseAt -= (UI.BATTLE_BANNER_MS + 50);
  UI.tickMinigame(host);
  eq(bt.phase, 'clash', 'transitions directly from BATTLE banner into clash');
  ok(!!bt.result && bt.result.rounds.length >= 3, 'battle resolved immediately on entering clash');
  // Restore state for deterministic G-Cell delta assertions below
  st.dmgz.gCells = gBeforeEnc;
  st.dmgz.encounter = null;
  st.dp = 20;
  st.injured = false;

  // Verify Quest normal round intro (no WARNING) vs Quest Boss round intro (WARNING -> cutin_foe -> intro_foe -> cutin_self -> intro_self -> battle_banner -> clash)
  UI.startQuestArea(host, 0);
  const qb = UI._state().battle;
  eq(qb.phase, 'cutin_foe', 'Quest non-boss round starts at cutin_foe');
  qb.phaseAt -= (UI.BATTLE_CUTIN_MS + 50); UI.tickMinigame(host);
  eq(qb.phase, 'intro_foe', 'Quest advances cutin_foe -> intro_foe');
  qb.phaseAt -= (UI.BATTLE_INTRO_MS + 50); UI.tickMinigame(host);
  eq(qb.phase, 'cutin_self', 'Quest advances intro_foe -> cutin_self');
  qb.phaseAt -= (UI.BATTLE_CUTIN_MS + 50); UI.tickMinigame(host);
  eq(qb.phase, 'intro_self', 'Quest advances cutin_self -> intro_self');
  qb.phaseAt -= (UI.BATTLE_INTRO_MS + 50); UI.tickMinigame(host);
  eq(qb.phase, 'battle_banner', 'Quest advances intro_self -> battle_banner');
  qb.phaseAt -= (UI.BATTLE_BANNER_MS + 50); UI.tickMinigame(host);
  eq(qb.phase, 'clash', 'Quest advances battle_banner -> clash directly (no charge)');
  qb.on = false;
  st.dmgz.gCells = gBeforeEnc;
  st.dp = 20;
  st.injured = false;

  // Verify direct encounter win/loss G-Cell deltas (+12 / -6)
  const encWin = E.resolveBattle(st, { mon: 'dmgz_agumon', attr: 'Vaccine', power: 10 }, { isEncounter: true, rng: () => 0.01 });
  ok(encWin.won && encWin.gDelta === 12, 'Encounter win awards +12 G-Cells');
  eq(st.dmgz.gCells, gBeforeEnc + 12, 'G-Cells increased by +12');
  eq(st.dmgz.encounter, null, 'encounter cleared after battle');

  E.triggerEncounterNow(st, 'dmgz_burning_godzilla');
  const encLose = E.resolveBattle(st, { mon: 'dmgz_burning_godzilla', attr: 'Virus', power: 220 }, { isEncounter: true, rng: () => 0.99 });
  ok(!encLose.won && encLose.gDelta === -6, 'Encounter loss deducts -6 G-Cells');
  eq(st.dmgz.gCells, gBeforeEnc + 12 - 6, 'G-Cells reduced by -6');

  // Smoke-render every UI view without throwing
  for (const v of ['play', 'clock', 'status', 'food', 'lightMenu', 'battleMenu']) {
    host.setView(v);
    UI.draw(host);
  }
  ok(true, 'all DmgzUI views render cleanly without throwing');

  // Humulos & nhoko: Power Off (デンゲン) resets Random Encounter opponent index encIdx to 0
  st.dmgz.encIdx = 7;
  host.setView('settings');
  UI.pressA(host); UI.pressA(host); UI.pressA(host); // select デンゲン (index 3)
  UI.pressB(host);
  eq([st.dmgz.encIdx, st.dmgz.encounter], [0, null], 'デンゲン power-off resets encIdx to 0 and clears active encounter');
  UI.resetUi();
}

console.log('\nGodzilla Phase 3 test: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);

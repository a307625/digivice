#!/usr/bin/env node
/**
 * Digital Monster COLOR Godzilla 70th Edition — feeding (v346):
 *  - Eat animation is 7 beats (0..6); meat beats 5-6 show the leftover bone (v348, Eric: follow the real device); beat 7 returns to the food menu
 *  - Protein: every 4 fed -> DP +1 and Protein Overdose +1 (max 7); counter resets on evolution
 *  - Battle injury: 1/16 on a win; on a loss 1/16 + overdose/16, max 1/2 (Humulos)
 *  - Meat overfeed (v347, Eric's decision): 10 extra meats at full hunger, +1g each, one 60-min buffer before next hunger drop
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
require(path.join(ROOT, 'js/devices/dmc-godzilla/data.js'));
require(path.join(ROOT, 'js/devices/dmc-godzilla/sprites.js'));
const E = require(path.join(ROOT, 'js/devices/dmc-godzilla/engine.js'));
const UI = require(path.join(ROOT, 'js/devices/dmc-godzilla/ui.js'));

function makeHost(state) {
  let view = 'play';
  let sel = -1;
  const ops = [];
  const items = [];
  const ctx = {
    fillStyle: '#000',
    clearRect() {},
    fillRect(x, y, w, h) { ops.push(['rect', x, y, w, h, this.fillStyle]); },
    strokeRect() {}, fillText() {}, drawImage() {}, save() {}, restore() {}, translate() {}, scale() {},
    beginPath() {}, rect() {}, clip() {}
  };
  return {
    state, ops, items,
    get view() { return view; },
    setView(v) { view = v; },
    getSel() { return sel; },
    setSel(v) { sel = v; },
    ctx, LCD_W: 128, LCD_H: 64, DOT: 4, ITEM: 4, ANIM_MS: 500,
    fx: (c) => c * 4, fy: (r) => r * 4,
    blitItem(name, x, y) { items.push([name, x, y]); },
    animTick: () => 0,
    persist() {}, isSoundOn: () => false, setSoundOn() {},
    returnToFoodSoon() {}
  };
}

console.log('1) Eat animation: 7 beats, meat beats 5-6 show bone, beat 7 back to food menu');
for (const kind of ['meat', 'protein']) {
  const st = E.defaultState('dmgz_egg_black');
  E.enterForm(st, 'dmgz_godzilla_1954', false);
  st.hunger = 1; st.strength = 1;
  UI.resetUi();
  const host = makeHost(st);
  host.setView('food');
  if (kind === 'protein') UI.pressA(host);
  UI.pressB(host);
  ok(UI._state().eatFx.on && UI._state().eatFx.kind === kind, kind + ': confirming food starts eatFx');
  const t0 = UI._state().eatFx.startedAt;
  const realNow = performance.now.bind(performance);
  const meatColors = new Set(UI.GREEN_MEAT_PAL.filter(Boolean));
  const boneColors = new Set([UI.GREEN_MEAT_PAL[1], UI.GREEN_MEAT_PAL[2]]);
  const fleshColors = new Set(UI.GREEN_MEAT_PAL.slice(3).filter(Boolean));
  const snap = (beat) => {
    performance.now = () => t0 + beat * 500 + 10;
    host.ops.length = 0; host.items.length = 0;
    UI.draw(host);
    const foodRects = host.ops.filter((o) => o[0] === 'rect' && o[1] < 8 * 4);
    return { on: UI._state().eatFx.on, view: host.view, foodRects, items: host.items.slice(), meat: foodRects.filter((o) => meatColors.has(o[5])).length,
      bone: foodRects.filter((o) => boneColors.has(o[5])).length, flesh: foodRects.filter((o) => fleshColors.has(o[5])).length };
  };
  const beats = [];
  for (let b = 0; b <= 7; b++) beats.push(snap(b));

  performance.now = realNow;
  for (let b = 0; b <= 5; b++) {
    if (kind === 'meat') ok(beats[b].meat > 0, 'meat beat ' + b + ' draws meat');
    else ok(beats[b].items.length > 0, 'protein beat ' + b + ' draws pill');
  }
  if (kind === 'meat') {
    for (const b of [0, 1, 2, 3, 4]) ok(beats[b].flesh > 0, 'meat beat ' + b + ' still shows green flesh');
    for (const b of [5, 6]) {
      ok(beats[b].bone > 0, 'meat beat ' + b + ' draws the leftover bone (real device)');
      ok(beats[b].flesh === 0, 'meat beat ' + b + ' bone has no flesh left');
    }
  }
  else ok(beats[6].items.length === 0, 'protein beat 6 draws no pill');
  ok(beats[6].on && beats[6].view !== 'food', kind + ': beat 6 still in the eat animation');
  ok(!beats[7].on && beats[7].view === 'food', kind + ': beat 7 ends animation and returns to エサ/プロテイン menu');
}

console.log('2) Protein: every 4 -> DP +1 and Overdose +1 (max 7), reset on evolution');
{
  const st = E.defaultState('dmgz_egg_black');
  E.enterForm(st, 'dmgz_godzilla_1954', false);
  st.dpMax = 5; st.dp = 1; st.strength = 0; E.addGCells(st, 100);
  const log = [];
  for (let i = 1; i <= 4; i++) {
    const before = [st.dp, st.dmgz.proteinOverdoses, st.strength, st.weight, st.dmgz.gCells];
    E.feed(st, 'protein');
    log.push([st.dp - before[0], st.dmgz.proteinOverdoses - before[1], st.strength - before[2], st.weight - before[3], st.dmgz.gCells - before[4]]);
  }
  eq(log.slice(0, 3).map((x) => [x[0], x[1]]), [[0, 0], [0, 0], [0, 0]], 'protein #1-#3 add no DP and no Overdose');
  eq([log[3][0], log[3][1]], [1, 1], 'protein #4 adds 1 DP and 1 Overdose');
  ok(log.every((x) => x[2] === 1 && x[3] === 2 && x[4] === -4), 'each protein: strength +1, weight +2, G-Cells -4');

  // strength already full: still counts toward every-4
  st.strength = 4;
  const od0 = st.dmgz.proteinOverdoses, dp0 = st.dp;
  for (let i = 0; i < 4; i++) E.feed(st, 'protein');
  eq([st.dp - dp0, st.dmgz.proteinOverdoses - od0], [1, 1], 'with strength full, 4 more proteins still add 1 DP and 1 Overdose');

  for (let i = 0; i < 40; i++) E.feed(st, 'protein');
  eq(st.dmgz.proteinOverdoses, 7, 'Protein Overdose caps at 7');
  eq(st.dp, st.dpMax, 'DP never exceeds dpMax');

  E.enterForm(st, 'dmgz_koromon', false);
  eq([st.dmgz.proteinFed, st.dmgz.proteinOverdoses], [0, 0], 'evolution resets protein count and Overdose');
  st.dpMax = 5; st.dp = 0;
  for (let i = 0; i < 3; i++) E.feed(st, 'protein');
  eq([st.dp, st.dmgz.proteinOverdoses], [0, 0], 'after evolution the count restarts (3 proteins: no DP/Overdose yet)');
  E.feed(st, 'protein');
  eq([st.dp, st.dmgz.proteinOverdoses], [1, 1], 'after evolution the 4th protein adds 1 DP and 1 Overdose');
}

console.log('3) Battle injury chance');
{
  function injured(won, od, roll) {
    const st = E.defaultState('dmgz_egg_black');
    E.enterForm(st, 'dmgz_godzilla_1954', false);
    st.dp = st.dpMax = 5;
    st.dmgz.proteinOverdoses = od;
    let n = 0;
    const combatCalls = won ? 5 : 6;
    const rng = () => { n++; return n <= combatCalls ? (won ? 0.0 : 0.999) : roll; };
    const res = E.resolveBattle(st, { mon: 'dmgz_agumon', attr: 'Vaccine', power: 10 }, { rng });
    return [res.won, res.injured];
  }
  eq(injured(true, 0, 0.06), [true, true], 'win: roll 0.06 < 1/16 -> injured');
  eq(injured(true, 0, 0.07), [true, false], 'win: roll 0.07 > 1/16 -> not injured');
  eq(injured(true, 7, 0.07), [true, false], 'win: overdoses do not raise win injury chance');
  eq(injured(false, 0, 0.06), [false, true], 'loss, 0 overdose: roll 0.06 < 1/16 -> injured');
  eq(injured(false, 0, 0.07), [false, false], 'loss, 0 overdose: roll 0.07 > 1/16 -> not injured');
  eq(injured(false, 3, 0.24), [false, true], 'loss, 3 overdoses: roll 0.24 < 4/16 -> injured');
  eq(injured(false, 3, 0.26), [false, false], 'loss, 3 overdoses: roll 0.26 > 4/16 -> not injured');
  eq(injured(false, 7, 0.49), [false, true], 'loss, 7 overdoses: roll 0.49 < 1/2 -> injured');
  eq(injured(false, 7, 0.51), [false, false], 'loss, 7 overdoses: capped at 1/2');
}

console.log('4) Meat overfeed: 10 additional meats at full hunger');
function freshMeat() {
  const st = E.defaultState('dmgz_egg_black');
  E.enterForm(st, 'dmgz_godzilla_1954', false);
  st.clockOffset = 8 * 3600 - ((st.gameTime || 0) % 86400);
  st.evoDueAt = Infinity;
  st.lastReal = st.lastReal || 1700000000000;
  return st;
}
function advance(st, minutes) {
  for (let i = 0; i < minutes; i++) {
    // Keep the monster awake at 10:00 so care decay always runs
    st.clockOffset = 10 * 3600 - ((st.gameTime || 0) % 86400);
    st.poop = 0;
    st.strength = 4;
    E.tick(st, st.lastReal + 60000, { rng: () => 0.99 });
  }
}
{
  const st = freshMeat();
  st.hunger = 3;
  const r1 = E.feed(st, 'meat');
  eq([r1.ok, st.hunger, st.dmgz.meatOverfeedCount], [true, 4, 0], 'meat fills hunger to 4 without counting as overfeed');
  eq(st.dmgz.hungerOverfeedBuffer, 0, 'normal meat adds no overfeed buffer');

  UI.resetUi();
  const host = makeHost(st);
  host.setView('food');
  UI.pressB(host);
  ok(UI._state().eatFx.on && UI._state().eatFx.kind === 'meat' && host.view === 'play', 'overfeeding starts the normal meat eat animation');
  eq(st.dmgz.meatOverfeedCount, 1, 'first overfeed counted');
  st.hunger = 4;
  let okCount = 1;
  for (let i = 2; i <= 10; i++) {
    const w = st.weight;
    const r = E.feed(st, 'meat');
    if (r.ok && !r.refused && st.weight === w + 1 && st.hunger === 4) okCount++;
  }
  eq(okCount, 10, '10 overfeeds accepted, each weight +1, hunger stays 4');
  eq(st.dmgz.hungerOverfeedBuffer, 3600, 'overfeeding gives one 3600 s buffer (not stacked per meat)');

  const w = st.weight;
  const r11 = E.feed(st, 'meat');
  eq([r11.ok, r11.refused, st.weight, st.dmgz.meatOverfeedCount], [false, true, w, 10], '11th overfeed is refused and changes nothing');
  UI.resetUi();
  host.setView('food');
  UI.pressB(host);
  ok(!UI._state().eatFx.on, 'refused 11th overfeed does not start the eat animation');

  st.weight = 98;
  E.enterForm(st, 'dmgz_godzilla_1994', false);
  eq([st.dmgz.meatOverfeedCount, st.dmgz.hungerOverfeedBuffer, st.dmgz.hungerOverfeedActive], [0, 0, false], 'evolution resets overfeed count and hunger timer buffer');
  st.hunger = 4;
  ok(E.feed(st, 'meat').ok, 'after evolution overfeeding is possible again');
  ok(E.feed(st, 'meat').ok, 'second overfeed after evolution accepted');
  const r99 = st.weight;
  E.feed(st, 'meat');
  eq([r99, st.weight], [99, 99], 'overfeed weight cap remains 99');
}
{
  const st = freshMeat();
  st.hunger = 4;
  E.feed(st, 'meat'); E.feed(st, 'meat');
  advance(st, 5);
  const loaded = E.migrateState(JSON.parse(JSON.stringify(st)));
  eq([loaded.dmgz.meatOverfeedCount, loaded.dmgz.hungerOverfeedBuffer, loaded.dmgz.hungerOverfeedActive], [2, 3300, true], 'overfeed count and remaining buffer persist through save/load');
  const old = JSON.parse(JSON.stringify(st));
  delete old.dmgz.meatOverfeedCount; delete old.dmgz.hungerOverfeedBuffer; delete old.dmgz.hungerOverfeedActive;
  const migrated = E.migrateState(old);
  eq([migrated.dmgz.meatOverfeedCount, migrated.dmgz.hungerOverfeedBuffer, migrated.dmgz.hungerOverfeedActive], [0, 0, false], 'old saves without overfeed fields default to zero');
}
{
  const base = freshMeat(); base.hunger = 4;
  const over = freshMeat(); over.hunger = 4;
  for (let i = 0; i < 3; i++) E.feed(over, 'meat');
  const D = require(path.join(ROOT, 'js/devices/dmc-godzilla/data.js'));
  const loss = D.monster('dmgz_godzilla_1954').lossMin;
  advance(base, loss - 1); advance(over, loss - 1);
  eq([base.hunger, over.hunger], [4, 4], 'neither drops before the normal loss cycle');
  advance(base, 1); advance(over, 1);
  eq([base.hunger, over.hunger], [3, 4], 'normal monster loses a heart on time; overfed monster does not');
  // Buffer expired after 60 min; another overfeed before the same drop must not add another hour
  E.feed(over, 'meat');
  eq(over.dmgz.hungerOverfeedBuffer, 0, 'further overfeed in the same cycle does not grant a second buffer');
  advance(base, 59); advance(over, 59);
  eq(over.hunger, 4, 'overfed monster still full 1 minute before normal cycle + 60 min');
  advance(base, 1); advance(over, 1);
  eq(over.hunger, 3, 'overfed monster loses a heart after normal cycle + 60 min');
  eq(over.dmgz.hungerAccum, 0, 'following hunger cycle starts normally');
  advance(over, loss);
  eq(over.hunger, 2, 'the next hunger drop after the buffered one uses the normal cycle');
  eq(over.dmgz.meatOverfeedCount, 4, 'overfeed count persists after a hunger drop until evolution');
}

console.log('\nGodzilla feeding test: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);

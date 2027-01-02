#!/usr/bin/env node
'use strict';
// v369: Digital Monster COLOR Godzilla 70th Edition —
//   1) hatchNext preserves lifetime linkBattles, linkWins, linkDmcBattles (consistent with SHARED_GZ)
//      across normal egg, G-Cell Fragment, and Traited Egg reincarnation paths
//   2) Grave screen always renders official grave in foreground; when pendingFragment / pendingTraited
//      is set, draws official dmgz_frag / dmgz_egg behind the grave with zero custom dots or flashing G
//   3) Grave screen A+C (maybeChord) never hatches a new egg; only A+B (maybeAB) hatches next generation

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
const Sp = require(path.join(ROOT, 'js/devices/dmc-godzilla/sprites.js'));
const E = require(path.join(ROOT, 'js/devices/dmc-godzilla/engine.js'));
const UI = require(path.join(ROOT, 'js/devices/dmc-godzilla/ui.js'));

function makeHost(st, opts) {
  opts = opts || {};
  let view = opts.view || 'grave', sel = typeof opts.sel === 'number' ? opts.sel : 2, tickVal = opts.tick || 0, persists = 0, snd = true;
  const rects = [];
  const order = [];
  const ctx = {
    _fill: '#000',
    get fillStyle() { return this._fill; },
    set fillStyle(v) { this._fill = v; },
    clearRect() {},
    fillRect(x, y, w, h) { rects.push({ x, y, w, h, c: this._fill }); },
    strokeRect() {}, fillText() {}, drawImage() {},
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, clip() {}
  };
  return {
    state: st, ctx, rects, order,
    get view() { return view; }, setView(v) { view = v; },
    getSel() { return sel; }, setSel(v) { sel = v; },
    setTick(n) { tickVal = n; },
    get persists() { return persists; },
    DOT: 4, LCD_W: 128, LCD_H: 64, ITEM: 4, MON: 4, ANIM_MS: 500,
    fx: c => c * 4, fy: r => r * 4,
    animTick: () => tickVal,
    blitItem(name, x, y, scale) { order.push({ kind: 'item', name, x, y, scale }); },
    persist() { persists++; },
    isSoundOn: () => snd, setSoundOn(v) { snd = !!v; },
    toast() {}, returnToFoodSoon() {}
  };
}

console.log('1) hatchNext preserves linkBattles, linkWins, linkDmcBattles across all 3 reincarnation paths');
{
  const paths = [
    { label: 'normal egg',      roll: 0.90, expMon: 'dmgz_egg',  expFrag: false, expTrait: false, lb: 42, lw: 35, ld: 8  },
    { label: 'G-Cell Fragment', roll: 0.05, expMon: 'dmgz_frag', expFrag: true,  expTrait: false, lb: 71, lw: 69, ld: 14 },
    { label: 'Traited Egg',     roll: 0.22, expMon: 'dmgz_egg',  expFrag: false, expTrait: true,  lb: 20, lw: 12, ld: 5  }
  ];

  for (const p of paths) {
    const st = E.defaultState('dmgz_egg_black', { now: 1700000000000 });
    E.enterForm(st, 'dmgz_godzilla_1994', false);
    st.dmgz.linkBattles = p.lb;
    st.dmgz.linkWins = p.lw;
    st.dmgz.linkDmcBattles = p.ld;
    st.dmgz.area7Cleared = true;
    st.dmgz.unlockedBgs.dmgz_bg_logo = true;
    E.addGCells(st, 200);
    st.wins = 10;
    st.losses = 2;

    E.triggerDeath(st, () => p.roll);
    eq(st.dead, true, p.label + ': monster is dead');
    E.hatchNext(st);

    eq([st.dead, st.stage, st.mon, st.dmgz.fromFragment, st.dmgz.traited],
      [false, 'egg', p.expMon, p.expFrag, p.expTrait],
      p.label + ': reincarnation flags and egg sprite set properly');
    eq([st.dmgz.linkBattles, st.dmgz.linkWins, st.dmgz.linkDmcBattles],
      [p.lb, p.lw, p.ld],
      p.label + ': lifetime linkBattles/linkWins/linkDmcBattles preserved across hatchNext');
    eq([st.dmgz.area7Cleared, !!st.dmgz.unlockedBgs.dmgz_bg_logo, !!st.dmgz.album.dmgz_godzilla_1994],
      [true, true, true],
      p.label + ': album, area7Cleared, unlockedBgs preserved');
    eq([st.dmgz.gCells, st.wins, st.losses], [0, 0, 0],
      p.label + ': per-generation G-Cells & battle wins/losses reset cleanly');
  }

  // Functional unlock continuity: 69 linkWins + 14 linkDmcBattles before G-Cell Fragment death ->
  // 1 more standard DMC link win in next generation unlocks BOTH dmgz_bg_shobijin (70 wins) & dmgz_bg_ver5 (15 battles)!
  const stCont = E.defaultState('dmgz_egg_black', { now: 1700000000000 });
  E.enterForm(stCont, 'dmgz_godzilla_1994', false);
  stCont.dmgz.linkBattles = 70;
  stCont.dmgz.linkWins = 69;
  stCont.dmgz.linkDmcBattles = 14;
  E.triggerDeath(stCont, () => 0.05); // G-Cell Fragment
  E.hatchNext(stCont);
  E.enterForm(stCont, 'dmgz_agumon', false);
  stCont.dp = 20;
  const lr = E.resolveLinkBattle(stCont, { mon: 'dmgz_agumon', power: 10 }, { rng: () => 0.01, vsStandardDmc: true });
  ok(lr.ok && lr.won, 'next-gen link battle won');
  eq([stCont.dmgz.linkBattles, stCont.dmgz.linkWins, stCont.dmgz.linkDmcBattles], [71, 70, 15],
    'link counters continue incrementing seamlessly after hatchNext');
  ok(stCont.dmgz.unlockedBgs.dmgz_bg_shobijin, '70th lifetime link win unlocks Shobijin BG across generations');
  ok(stCont.dmgz.unlockedBgs.dmgz_bg_ver5, '15th lifetime DMC link battle unlocks Ver.5 BG across generations');
}

console.log('2) Grave screen always draws official grave in foreground with official egg/frag behind (no custom dots/G)');
{
  const origBlit = Sp.blit;
  let activeHost = null;
  try {
    Sp.blit = function (ctx, id, frame, x, y, scale, flip) {
      if (activeHost) activeHost.order.push({ kind: 'mon', id, frame, x, y, scale, flip });
      return true;
    };

    // 2a) Normal death: centered grave at (8, 0), no egg/frag, no rects
    UI.resetUi();
    const stNorm = E.defaultState('dmgz_egg_black', { now: 1700000000000 });
    E.enterForm(stNorm, 'dmgz_godzilla_1994', false);
    E.triggerDeath(stNorm, () => 0.90);
    const hNorm = makeHost(stNorm, { view: 'grave', tick: 0 });
    activeHost = hNorm;
    UI.draw(hNorm);
    eq(hNorm.rects.length, 0, 'normal grave draws zero custom colored rects');
    eq(hNorm.order.length, 1, 'normal grave draws only the grave');
    eq(hNorm.order[0], { kind: 'item', name: 'grave', x: 8 * 4, y: 0, scale: 4 },
      'normal grave centered at (8, 0)');

    // 2b) G-Cell Fragment death: official dmgz_frag behind at (14, 0), official grave in foreground at (4, 0), zero rects/G
    const stFrag = E.defaultState('dmgz_egg_black', { now: 1700000000000 });
    E.enterForm(stFrag, 'dmgz_godzilla_1994', false);
    E.triggerDeath(stFrag, () => 0.05);
    for (const tk of [0, 1]) {
      const hFrag = makeHost(stFrag, { view: 'grave', tick: tk });
      activeHost = hFrag;
      UI.draw(hFrag);
      eq(hFrag.rects.length, 0, 'G-Cell Fragment grave beat ' + tk + ': zero custom dots or flashing G rects');
      eq(hFrag.order.length, 2, 'G-Cell Fragment grave beat ' + tk + ': draws fragment then grave');
      eq(hFrag.order[0], { kind: 'mon', id: 'dmgz_frag', frame: tk ? 'idle1' : 'idle0', x: 14 * 4, y: 0, scale: 4, flip: false },
        'G-Cell Fragment beat ' + tk + ': official dmgz_frag drawn behind at (14, 0)');
      eq(hFrag.order[1], { kind: 'item', name: 'grave', x: 4 * 4, y: 0, scale: 4 },
        'G-Cell Fragment beat ' + tk + ': official grave drawn in foreground at (4, 0)');
    }

    // 2c) Traited Egg death: official dmgz_egg behind at (14, 0), official grave in foreground at (4, 0), zero rects
    const stTrait = E.defaultState('dmgz_egg_black', { now: 1700000000000 });
    E.enterForm(stTrait, 'dmgz_godzilla_1994', false);
    E.triggerDeath(stTrait, () => 0.22);
    for (const tk of [0, 1]) {
      const hTrait = makeHost(stTrait, { view: 'grave', tick: tk });
      activeHost = hTrait;
      UI.draw(hTrait);
      eq(hTrait.rects.length, 0, 'Traited Egg grave beat ' + tk + ': zero custom dots rects');
      eq(hTrait.order.length, 2, 'Traited Egg grave beat ' + tk + ': draws egg then grave');
      eq(hTrait.order[0], { kind: 'mon', id: 'dmgz_egg', frame: tk ? 'idle1' : 'idle0', x: 14 * 4, y: 0, scale: 4, flip: false },
        'Traited Egg beat ' + tk + ': official dmgz_egg drawn behind at (14, 0)');
      eq(hTrait.order[1], { kind: 'item', name: 'grave', x: 4 * 4, y: 0, scale: 4 },
        'Traited Egg beat ' + tk + ': official grave drawn in foreground at (4, 0)');
    }
  } finally {
    Sp.blit = origBlit;
  }
}

console.log('3) Grave screen A+C does NOT hatch new egg; ONLY A+B hatches next generation');
{
  // 3a) On grave view, A+C returns false and leaves monster dead (tested across all 3 death types)
  for (const roll of [0.90, 0.05, 0.22]) {
    UI.resetUi();
    const st = E.defaultState('dmgz_egg_black', { now: 1700000000000 });
    E.enterForm(st, 'dmgz_godzilla_1994', false);
    st.dmgz.linkWins = 25;
    E.triggerDeath(st, () => roll);
    const host = makeHost(st, { view: 'grave' });

    const rAC = UI.maybeChord(host, true, true);
    eq([rAC, st.dead, host.view, host.persists], [false, true, 'grave', 0],
      'roll=' + roll + ': A+C on grave does NOT trigger hatchNext');

    // A+B DOES hatch next generation and preserves linkWins
    const rAB = UI.maybeAB(host, true, true);
    eq([rAB, st.dead, st.stage, host.view, host.getSel(), host.persists, st.dmgz.linkWins],
      [true, false, 'egg', 'play', -1, 1, 25],
      'roll=' + roll + ': A+B on grave hatches new egg, moves to play, clears sel, persists, keeps linkWins');
  }

  // 3b) Even if view is play while dead, A+C never calls hatchNext (only toggles sound)
  UI.resetUi();
  const stPlayDead = E.defaultState('dmgz_egg_black', { now: 1700000000000 });
  E.enterForm(stPlayDead, 'dmgz_godzilla_1994', false);
  E.triggerDeath(stPlayDead, () => 0.90);
  const hPlayDead = makeHost(stPlayDead, { view: 'play', sel: -1 });
  const rACPlay = UI.maybeChord(hPlayDead, true, true);
  eq([rACPlay, stPlayDead.dead, hPlayDead.isSoundOn()], [true, true, false],
    'A+C on dead play view (no icon selected) toggles sound only and does NOT hatchNext');

  // 3c) A+B during dying animation is ignored (does not skip dying screen)
  const hDying = makeHost(stPlayDead, { view: 'dying' });
  eq([UI.maybeAB(hDying, true, true), stPlayDead.dead], [false, true],
    'A+B during view === dying is ignored');
}

console.log('\nGodzilla v369 grave & reincarnation test: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);

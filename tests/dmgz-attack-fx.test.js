'use strict';
// v356: quest attack is two cuts (shooter, then target) and a hit goes straight
// to the full-screen burst. Miss/dodge is drawable. Raremon uses sludge 'un'.
const D = require('../js/devices/dmc-godzilla/data.js');
const E = require('../js/devices/dmc-godzilla/engine.js');
const Sp = require('../js/devices/dmc-godzilla/sprites.js');
const UI = require('../js/devices/dmc-godzilla/ui.js');
global.DmgzData = D; global.DmgzEngine = E; global.DmgzSprites = Sp;

let passed = 0, failed = 0;
function ok(c, m) { if (c) passed++; else { failed++; console.error('FAIL:', m); } }
function eq(a, b, m) { ok(a === b, m + ' (got ' + a + ', expected ' + b + ')'); }

function makeHost(st) {
  const ops = [];
  const ctx = {
    fillStyle: '#000', clearRect() {},
    fillRect(x, y, w, h) { ops.push({ kind: 'rect', color: String(this.fillStyle).toLowerCase(), x, y, w, h }); },
    drawImage() { ops.push({ kind: 'img' }); },
    save() {}, restore() {}, translate() {}, scale() {}
  };
  let view = 'play', sel = -1;
  return {
    ops, ctx, state: st,
    get view() { return view; }, setView(v) { view = v; },
    getSel() { return sel; }, setSel(v) { sel = v; },
    DOT: 4, LCD_W: 128, LCD_H: 64, ITEM: 4, MON: 4,
    fx(c) { return c * 4; }, fy(r) { return r * 4; },
    animTick() { return 0; }, blitItem() {}, blitMon() {}, persist() {}, isSoundOn() { return false; }
  };
}

const mons = [];
const shots = [];
Sp.blit = function (ctx, id, frame, x, y, scale, flip) {
  mons.push({ id, frame, x, y, flip: !!flip });
  return true;
};
Sp.blitShot = function (ctx, name, x, y, sc, flip) {
  shots.push({ name, x, y, flip: !!flip });
  return true;
};
Sp.blitCutin = function () { return true; };

function questClash(playerHit) {
  const st = E.defaultState('dmgz_egg_black');
  E.enterForm(st, 'dmgz_godzilla_1954', false);
  st.dp = 30;
  const h = makeHost(st);
  UI.resetUi();
  UI.startQuestArea(h, 0);
  const b = UI._state().battle;
  b.foe = { mon: 'dmgz_agumon', attr: 'Vaccine', power: 20 };
  b.result = { won: true, rounds: [{ round: 1, playerHit: playerHit, pHp: 3, eHp: 2 }] };
  b.phase = 'clash';
  b.clashIdx = 0;
  b.phaseAt = performance.now();
  b.showMiss = false;
  return { h, b };
}

{
  const { h, b } = questClash(true);
  b.phaseAt = performance.now() - 300;
  mons.length = 0; shots.length = 0;
  UI.draw(h);
  ok(mons.some(m => m.id === 'dmgz_godzilla_1954') && !mons.some(m => m.id === 'dmgz_agumon'),
    'quest player shot: shooter cut shows only self');
  ok(shots.length === 1 && shots[0].name.indexOf('atomic') >= 0, 'quest player shot is a single atomic projectile');

  b.phaseAt = performance.now() - 1500;
  mons.length = 0; shots.length = 0; h.ops.length = 0;
  UI.draw(h);
  ok(mons.some(m => m.id === 'dmgz_agumon') && !mons.some(m => m.id === 'dmgz_godzilla_1954'),
    'quest player shot: target cut shows only the foe');
  ok(shots.length === 1, 'target cut still shows the projectile before impact');
  ok(!(h.ops.length === 512 && h.ops.some(o => o.color === '#ffd700')), 'burst has not started during target flight');

  b.phaseAt = performance.now() - 2600;
  h.ops.length = 0;
  UI.draw(h);
  ok(h.ops.some(o => o.color === '#ffd700') && h.ops.length === 512, 'hit goes straight to full-screen burst Frame A');
  b.phaseAt = performance.now() - 2730;
  h.ops.length = 0;
  UI.draw(h);
  ok(h.ops.some(o => o.color === '#f7f7ff') && h.ops.length === 512, 'burst alternates to Frame B after 125ms');

  b.phaseAt = performance.now() - 3550;
  UI.tickMinigame(h);
  eq(b.phase, 'round_end', 'quest hit clash ends after 3500ms (1100+1400+1000)');
}

{
  const { h, b } = questClash(false);
  b.phaseAt = performance.now() - 300;
  mons.length = 0; shots.length = 0;
  UI.draw(h);
  ok(mons.some(m => m.id === 'dmgz_agumon') && !mons.some(m => m.id === 'dmgz_godzilla_1954'),
    'quest enemy shot: shooter cut shows only the foe');
  b.phaseAt = performance.now() - 1500;
  mons.length = 0;
  UI.draw(h);
  ok(mons.some(m => m.id === 'dmgz_godzilla_1954') && !mons.some(m => m.id === 'dmgz_agumon'),
    'quest enemy shot: target cut shows only self');
}

{
  const { h, b } = questClash(true);
  b.showMiss = true;
  b.phaseAt = performance.now() - 2500;
  mons.length = 0; shots.length = 0; h.ops.length = 0;
  UI.draw(h);
  ok(mons.some(m => m.id === 'dmgz_agumon' && m.frame === 'hurt'), 'miss shows the target dodge pose');
  ok(shots.length === 0, 'miss has no projectile during the dodge');
  ok(!(h.ops.length === 512 && h.ops.some(o => o.color === '#ffd700')), 'miss has no full-screen burst');
}

{
  eq(D.monster('dmgz_raremon').shot, 'un', 'Raremon shot is sludge un');
  const st = E.defaultState('dmgz_egg_black');
  E.enterForm(st, 'dmgz_raremon', false);
  const h = makeHost(st);
  UI.resetUi();
  UI.startQuestArea(h, 0);
  const b = UI._state().battle;
  b.foe = { mon: 'dmgz_agumon', attr: 'Vaccine', power: 20 };
  b.result = { won: true, rounds: [{ round: 1, playerHit: true }] };
  b.phase = 'clash';
  b.clashIdx = 0;
  b.phaseAt = performance.now() - 300;
  h.ops.length = 0;
  UI.draw(h);
  ok(h.ops.some(o => o.color === '#28140a' || o.color === '#aa823c'), 'Raremon sludge uses nhoko c-un colours');
}

{
  const st = E.defaultState('dmgz_egg_black');
  E.enterForm(st, 'dmgz_godzilla_1954', false);
  const h = makeHost(st);
  UI.resetUi();
  UI.startQuestArea(h, 0);
  const b = UI._state().battle;
  b.phase = 'cutin_foe';
  b.foe = { mon: 'dmgz_agumon' };
  h.ops.length = 0;
  UI.draw(h);
  ok(h.ops.some(o => o.color === '#2488e8' && o.w === 128 && o.h === 64), 'enemy cut-in fills the blue field');
  b.phase = 'cutin_self';
  h.ops.length = 0;
  UI.draw(h);
  ok(h.ops.some(o => o.color === '#d82028' && o.w === 128 && o.h === 64), 'self cut-in fills the red field');
}

console.log('Attack FX test: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);

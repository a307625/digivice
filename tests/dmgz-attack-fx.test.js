'use strict';
// v357: quest attack is two fast cuts (650ms shoot + 700ms target) then burst on hit,
// or 650ms shoot + 650ms miss flight + 850ms crouch dodge on engine-scheduled miss.
// Intro flow: (boss WARNING 2800ms) -> foe cut-in slide left (blue normal / red boss) ->
// foe stand -> self cut-in slide right (red) -> self stand -> BATTLE -> clash.
// Defeat only shows skull when injured; area_clear exits straight to play without extra happy pose.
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
  const itemsBlitted = [];
  return {
    ops, itemsBlitted, ctx, state: st,
    get view() { return view; }, setView(v) { view = v; },
    getSel() { return sel; }, setSel(v) { sel = v; },
    DOT: 4, LCD_W: 128, LCD_H: 64, ITEM: 4, MON: 4,
    fx(c) { return c * 4; }, fy(r) { return r * 4; },
    animTick() { return 0; },
    blitItem(name, x, y) { itemsBlitted.push({ name, x, y }); },
    blitMon() {}, persist() {}, isSoundOn() { return false; }
  };
}

const mons = [];
const shots = [];
const cutins = [];
Sp.blit = function (ctx, id, frame, x, y, scale, flip) {
  mons.push({ id, frame, x, y, flip: !!flip });
  return true;
};
Sp.blitShot = function (ctx, name, x, y, sc, flip) {
  shots.push({ name, x, y, flip: !!flip });
  return true;
};
Sp.blitCutin = function (ctx, id, x, y, sc, flip) {
  cutins.push({ id, x, y, flip: !!flip });
  return true;
};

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
  // Real-device attack pacing: 650ms shoot + 700ms target = 1350ms (within 1.0-1.5s), then 1000ms burst
  ok(UI.ATK_SHOOT_MS >= 500 && UI.ATK_SHOOT_MS <= 750, 'ATK_SHOOT_MS in 500..750ms');
  ok(UI.ATK_TARGET_MS >= 500 && UI.ATK_TARGET_MS <= 750, 'ATK_TARGET_MS in 500..750ms');
  ok(UI.ATK_DODGE_MS >= 750 && UI.ATK_DODGE_MS <= 1000, 'ATK_DODGE_MS in 750..1000ms');

  const { h, b } = questClash(true);
  b.phaseAt = performance.now() - 300;
  mons.length = 0; shots.length = 0;
  UI.draw(h);
  ok(mons.some(m => m.id === 'dmgz_godzilla_1954') && !mons.some(m => m.id === 'dmgz_agumon'),
    'quest player shot: shooter cut shows only self');
  ok(shots.length === 1 && shots[0].name.indexOf('atomic') >= 0, 'quest player shot is a single atomic projectile');

  b.phaseAt = performance.now() - (UI.ATK_SHOOT_MS + 300);
  mons.length = 0; shots.length = 0; h.ops.length = 0;
  UI.draw(h);
  ok(mons.some(m => m.id === 'dmgz_agumon') && !mons.some(m => m.id === 'dmgz_godzilla_1954'),
    'quest player shot: target cut shows only the foe');
  ok(shots.length === 1, 'target cut still shows the projectile before impact');
  ok(!(h.ops.length === 512 && h.ops.some(o => o.color === '#ffd700')), 'burst has not started during target flight');

  const burstStart = UI.ATK_SHOOT_MS + UI.ATK_TARGET_MS;
  b.phaseAt = performance.now() - (burstStart + 50);
  h.ops.length = 0;
  UI.draw(h);
  ok(h.ops.some(o => o.color === '#ffd700') && h.ops.length === 512, 'hit goes straight to full-screen burst Frame A');
  b.phaseAt = performance.now() - (burstStart + 180);
  h.ops.length = 0;
  UI.draw(h);
  ok(h.ops.some(o => o.color === '#f7f7ff') && h.ops.length === 512, 'burst alternates to Frame B after 125ms');

  b.phaseAt = performance.now() - (burstStart + UI.ATK_BURST_MS + 50);
  UI.tickMinigame(h);
  eq(b.phase, 'round_end', 'quest hit clash ends after shoot+target+burst (' + (burstStart + UI.ATK_BURST_MS) + 'ms)');
}

{
  const { h, b } = questClash(false);
  b.phaseAt = performance.now() - 300;
  mons.length = 0; shots.length = 0;
  UI.draw(h);
  ok(mons.some(m => m.id === 'dmgz_agumon') && !mons.some(m => m.id === 'dmgz_godzilla_1954'),
    'quest enemy shot: shooter cut shows only the foe');
  b.phaseAt = performance.now() - (UI.ATK_SHOOT_MS + 300);
  mons.length = 0;
  UI.draw(h);
  ok(mons.some(m => m.id === 'dmgz_godzilla_1954') && !mons.some(m => m.id === 'dmgz_agumon'),
    'quest enemy shot: target cut shows only self');
}

{
  // Engine-scheduled player miss (attacker:'player', hit:false) WITHOUT battle.showMiss
  const { h, b } = questClash(true);
  b.result = { won: true, rounds: [{ round: 1, attacker: 'player', hit: false, playerHit: false, pHp: 3, eHp: 3 }] };
  b.phaseAt = performance.now() - (UI.ATK_SHOOT_MS + 250);
  mons.length = 0; shots.length = 0;
  UI.draw(h);
  ok(mons.some(m => m.id === 'dmgz_agumon' && m.frame === 'idle1') && shots.length === 1,
    'engine player miss: incoming shot flies toward foe before disappearing');

  b.phaseAt = performance.now() - (UI.ATK_SHOOT_MS + UI.ATK_MISS_FLY_MS + 200);
  mons.length = 0; shots.length = 0; h.ops.length = 0;
  UI.draw(h);
  ok(mons.some(m => m.id === 'dmgz_agumon' && m.frame === 'idle1' && m.x === 0 && m.flip === false),
    'engine player miss shows foe dodge idle1 facing away (left, flip=false)');
  ok(shots.length === 0, 'engine miss has no projectile during dodge');
  ok(!(h.ops.length === 512 && h.ops.some(o => o.color === '#ffd700')), 'engine miss has no full-screen burst');

  // Engine-scheduled foe miss (attacker:'foe', hit:false)
  b.result = { won: true, rounds: [{ round: 1, attacker: 'foe', hit: false, playerHit: false, pHp: 3, eHp: 3 }] };
  b.phaseAt = performance.now() - (UI.ATK_SHOOT_MS + UI.ATK_MISS_FLY_MS + 200);
  mons.length = 0; shots.length = 0; h.ops.length = 0;
  UI.draw(h);
  ok(mons.some(m => m.id === 'dmgz_godzilla_1954' && m.frame === 'idle1' && m.x === 64 && m.flip === true),
    'engine foe miss shows self dodge idle1 facing away (right, flip=true)');
  ok(shots.length === 0, 'engine foe miss has no projectile during dodge');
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
  ok(h.ops.some(o => o.color === '#211408' || o.color === '#6b5931') &&
     !h.ops.some(o => o.color === '#28140a' || o.color === '#aa823c'),
    'Raremon sludge uses official POOP_DMC_PAL colours');
}

{
  // Cut-in backgrounds (normal blue / boss red / self red), slide-in motion, intro stands, BATTLE banner
  const st = E.defaultState('dmgz_egg_black');
  E.enterForm(st, 'dmgz_godzilla_1954', false);
  const h = makeHost(st);
  UI.resetUi();
  UI.startQuestArea(h, 0); // Area 1 has 3 rounds: 0,1 normal, 2 boss
  const b = UI._state().battle;
  b.phase = 'cutin_foe';
  b.roundIdx = 0;
  b.foe = { mon: 'dmgz_agumon' };
  b.phaseAt = performance.now(); // start of slide-in from left
  h.ops.length = 0; cutins.length = 0;
  UI.draw(h);
  ok(h.ops.some(o => o.color === '#2488e8' && o.w === 128 && o.h === 64), 'normal enemy cut-in fills blue field');
  ok(cutins.length === 1 && cutins[0].x < 0, 'enemy cut-in slides in from left (x < 0 at t=0)');
  b.phaseAt = performance.now() - 400; // settled at x=0
  cutins.length = 0;
  UI.draw(h);
  ok(cutins.length === 1 && cutins[0].x === 0, 'enemy cut-in settles at x=0 after slide-in');

  // Boss cut-in uses RED field (#d82028)
  b.roundIdx = D.QUEST_AREAS[0].rounds.length - 1;
  b.foe = D.QUEST_AREAS[0].rounds[b.roundIdx];
  h.ops.length = 0;
  UI.draw(h);
  ok(h.ops.some(o => o.color === '#d82028' && o.w === 128 && o.h === 64), 'BOSS enemy cut-in fills red field');

  // intro_foe shows enemy standing on left
  b.phase = 'intro_foe';
  mons.length = 0;
  UI.draw(h);
  ok(mons.some(m => m.id === b.foe.mon && m.x === 0 && m.flip === true) && !mons.some(m => m.id === 'dmgz_godzilla_1954'),
    'intro_foe shows enemy standing on left');

  // cutin_self fills red field and slides in from right (x > 0 -> 0)
  b.phase = 'cutin_self';
  b.phaseAt = performance.now();
  h.ops.length = 0; cutins.length = 0;
  UI.draw(h);
  ok(h.ops.some(o => o.color === '#d82028' && o.w === 128 && o.h === 64), 'self cut-in fills red field');
  ok(cutins.length === 1 && cutins[0].x > 0, 'self cut-in slides in from right (x > 0 at t=0)');
  b.phaseAt = performance.now() - 400;
  cutins.length = 0;
  UI.draw(h);
  ok(cutins.length === 1 && cutins[0].x === 0, 'self cut-in settles at x=0 after slide-in');

  // intro_self shows player standing on right
  b.phase = 'intro_self';
  mons.length = 0;
  UI.draw(h);
  ok(mons.some(m => m.id === 'dmgz_godzilla_1954' && m.x === 64 && m.flip === false),
    'intro_self shows self standing on right');

  // battle_banner draws full-screen green/red BATTLE banner
  b.phase = 'battle_banner';
  h.ops.length = 0;
  UI.draw(h);
  ok(h.ops.some(o => o.color === '#00e73a') && h.ops.some(o => o.color === '#c52410'),
    'battle_banner draws green BATTLE lettering and red/orange borders');

  // Battle round_end (3000ms / 6 beats from phaseAt):
  // Win: idle0 <-> happy + 4-corner official DMC 540 sun;
  // Lose: idle0 <-> hurt + 4-corner official dark indigo DMC 543 skull (Bandai p.15, uWH2Bx1oDgk 1785.75s, XVxYI_acd4U 36-40.5s, MJmjo2MbNQ8 1802.57s)
  // No duplicate post-battle setPose when returning to play.
  const sunColors = UI.SUN_540_PAL.filter(Boolean);
  const skull543Colors = UI.SKULL_543_PAL.filter(Boolean);
  const skull544Colors = UI.SKULL_544_PAL.filter(Boolean);
  eq(sunColors.length, 4, 'SUN_540_PAL has 4 official colors');
  eq(skull543Colors.length, 6, 'SKULL_543_PAL has 6 opaque colors (+ transparent = 7 entries)');
  eq(skull544Colors.length, 8, 'SKULL_544_PAL has 8 opaque colors (+ transparent = 9 entries)');
  ok(typeof UI.DM20_SKULL_7X8 === 'undefined' && typeof UI.SKULL_LOSE_COLOR === 'undefined',
    'DM20_SKULL_7X8 and SKULL_LOSE_COLOR removed from Godzilla UI');
  eq(UI.BATTLE_ROUND_END_MS, 3000, 'BATTLE_ROUND_END_MS is 3000ms (6 beats)');
  eq(UI.BATTLE_CLEAR_MS, 3000, 'BATTLE_CLEAR_MS is 3000ms (6 beats)');

  // Win beat 0 (idle0, no suns) & beat 1 (happy + 4-corner official 540 suns)
  b.phase = 'round_end';
  b.result = { won: true, injured: false, rounds: [] };
  b.phaseAt = performance.now() - 100; // beat 0
  mons.length = 0; h.ops.length = 0;
  UI.draw(h);
  ok(mons.some(m => m.id === 'dmgz_godzilla_1954' && m.frame === 'idle0' && m.x === 32), 'round_end win beat 0 draws idle0 at (8,0)');
  ok(!h.ops.some(o => sunColors.includes(o.color)), 'round_end win beat 0 draws no suns');

  b.phaseAt = performance.now() - 600; // beat 1
  mons.length = 0; h.ops.length = 0;
  UI.draw(h);
  ok(mons.some(m => m.id === 'dmgz_godzilla_1954' && m.frame === 'happy' && m.x === 32), 'round_end win beat 1 draws happy at (8,0)');
  const sunOps = h.ops.filter(o => sunColors.includes(o.color));
  ok(sunOps.some(o => o.x < 32 && o.y < 32), 'round_end win draws top-left sun (0,0)');
  ok(sunOps.some(o => o.x < 32 && o.y >= 32), 'round_end win draws bottom-left sun (0,8)');
  ok(sunOps.some(o => o.x >= 96 && o.y < 32), 'round_end win draws top-right sun (24,0)');
  ok(sunOps.some(o => o.x >= 96 && o.y >= 32), 'round_end win draws bottom-right sun (24,8)');
  for (const c of sunColors) ok(sunOps.some(o => o.color === c), 'round_end win uses official 540 color ' + c);

  // Defeat beat 0 (idle0, no skulls) & beat 1 (hurt + 4-corner official dark 543 skulls)
  b.result = { won: false, injured: false, rounds: [] };
  b.phaseAt = performance.now() - 100; // beat 0
  mons.length = 0; h.ops.length = 0;
  UI.draw(h);
  ok(mons.some(m => m.id === 'dmgz_godzilla_1954' && m.frame === 'idle0'), 'round_end lose beat 0 draws idle0');
  ok(!h.ops.some(o => skull543Colors.includes(o.color)), 'round_end lose beat 0 draws no skulls');

  b.phaseAt = performance.now() - 600; // beat 1
  mons.length = 0; h.ops.length = 0;
  UI.draw(h);
  ok(mons.some(m => m.id === 'dmgz_godzilla_1954' && m.frame === 'hurt'), 'round_end lose beat 1 draws hurt');
  const skullOps = h.ops.filter(o => skull543Colors.includes(o.color));
  ok(skullOps.some(o => o.x < 32 && o.y < 32), 'round_end lose draws top-left 543 skull (0,0)');
  ok(skullOps.some(o => o.x < 32 && o.y >= 32), 'round_end lose draws bottom-left 543 skull (0,8)');
  ok(skullOps.some(o => o.x >= 96 && o.y < 32), 'round_end lose draws top-right 543 skull (24,0)');
  ok(skullOps.some(o => o.x >= 96 && o.y >= 32), 'round_end lose draws bottom-right 543 skull (24,8)');
  for (const c of skull543Colors) ok(skullOps.some(o => o.color === c), 'round_end lose uses official dark 543 color ' + c);

  // round_end lasts full 3000ms, then returns straight to play with NO duplicate setPose
  b.phaseAt = performance.now() - 2800;
  UI.tickMinigame(h);
  eq(b.phase, 'round_end', 'round_end still running at 2800ms');
  b.phaseAt = performance.now() - 3050;
  UI.tickMinigame(h);
  eq(h.view, 'play', 'round_end exits directly to play after 3000ms');
  ok(!UI._state().poseFx.name || UI._state().poseFx.until <= performance.now(),
    'round_end exit does NOT replay a duplicate post-battle setPose');

  // area_clear lasts BATTLE_CLEAR_MS (3000ms) and returns directly to play with NO redundant happy setPose
  UI.startQuestArea(h, 0);
  const b2 = UI._state().battle;
  b2.phase = 'area_clear';
  b2.phaseAt = performance.now() - 2800;
  UI.tickMinigame(h);
  eq(b2.phase, 'area_clear', 'area_clear stays visible through 2800ms (BATTLE_CLEAR_MS = 3000ms)');
  b2.phaseAt = performance.now() - (UI.BATTLE_CLEAR_MS + 50);
  UI.tickMinigame(h);
  eq(h.view, 'play', 'area_clear exits cleanly back to play after 3000ms');
  ok(!UI._state().poseFx.name || UI._state().poseFx.until <= performance.now(),
    'area_clear does NOT schedule an extra post-CLEAR happy pose');

  // v382: Link Battle Round 4 win shows own double-shot + burst -> incoming foe shot -> player dodge (Bandai p.18)
  UI.startLinkBattle(h);
  const lb = UI._state().battle;
  lb.phase = 'clash';
  lb.clashIdx = 0;
  lb.result = { won: true, rounds: [{ round: 4, playerHit: true, foeHit: false, bothHit: false, doubleShot: true, pHp: 1, eHp: 0 }] };
  lb.phaseAt = performance.now() - (UI.ATK_SHOOT_MS + UI.ATK_BURST_MS + UI.ATK_MISS_FLY_MS + 100);
  mons.length = 0; shots.length = 0; h.ops.length = 0;
  UI.draw(h);
  ok(mons.some(m => m.id === 'dmgz_godzilla_1954' && m.frame === 'idle1' && m.x === 64 && m.flip === true),
    'Link Round 4 win shows player dodging opponent shot in idle1 facing right (Bandai p.18)');
  ok(shots.length === 0 && !(h.ops.length === 512 && h.ops.some(o => o.color === '#ffd700')),
    'Link Round 4 win dodge has no projectile or burst');
  // Link Round 4 loss: player shoots first (no burst), then opponent double-shot -> burst (Bandai p.18)
  lb.result = { won: false, rounds: [{ round: 4, playerHit: false, foeHit: true, bothHit: false, doubleShot: true, pHp: 0, eHp: 1 }] };
  lb.phaseAt = performance.now() - 200;
  mons.length = 0; shots.length = 0;
  UI.draw(h);
  ok(mons.some(m => m.frame === 'attack' && m.x === 64) && shots.length === 1,
    'Link Round 4 loss starts with own single shot');
  lb.phaseAt = performance.now() - (UI.ATK_SHOOT_MS + 200);
  mons.length = 0; shots.length = 0;
  UI.draw(h);
  ok(shots.length === 2, 'Link Round 4 loss follows with opponent double-shot');
  lb.phaseAt = performance.now() - (UI.ATK_SHOOT_MS + UI.ATK_TARGET_MS + 50);
  h.ops.length = 0; UI.draw(h);
  ok(h.ops.some(o => o.color === '#ffd700') && h.ops.length === 512, 'Link Round 4 loss ends with hit burst on player');
}

console.log('Attack FX test: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);

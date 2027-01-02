#!/usr/bin/env node
// v350: Godzilla electricity menu, sleep, cold mode and backup.
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
let passed = 0, failed = 0;
function ok(c, m) { if (c) passed++; else { failed++; console.error('  FAIL:', m); } }

global.window = global;
require(path.join(ROOT, 'js/devices/dmc-godzilla/data.js'));
require(path.join(ROOT, 'js/devices/dmc-godzilla/sprites.js'));
const E = require(path.join(ROOT, 'js/devices/dmc-godzilla/engine.js'));
const UI = require(path.join(ROOT, 'js/devices/dmc-godzilla/ui.js'));

function makeHost() {
  UI.resetUi();
  const st = E.defaultState('dmgz_egg_black');
  E.enterForm(st, 'dmgz_godzilla_1954', false);
  let view = 'play', sel = -1;
  const host = {
    state: st, ops: [], cleared: 0,
    get view() { return view; },
    setView(v) { view = v; },
    getSel() { return sel; },
    setSel(v) { sel = v; },
    LCD_W: 128, LCD_H: 64, DOT: 4, ITEM: 4, ANIM_MS: 500,
    fx: c => c * 4, fy: r => r * 4,
    blitItem() {}, animTick: () => 0, persist() {},
    isSoundOn: () => false, setSoundOn() {}, returnToFoodSoon() {}
  };
  host.ctx = {
    fillStyle: '#000',
    clearRect() { host.cleared++; },
    fillRect(x, y, w, h) { host.ops.push({ x, y, w, h, color: String(this.fillStyle) }); },
    strokeRect() {}, fillText() {}, drawImage() {}, save() {}, restore() {}, translate() {}, scale() {},
    beginPath() {}, rect() {}, clip() {}
  };
  return host;
}

function eq(a,b,m) {
  ok(JSON.stringify(a)===JSON.stringify(b), m+' (got '+JSON.stringify(a)+', expected '+JSON.stringify(b)+')');
}

function setClock(s, hour, min) {
  s.clockOffset = ((hour * 3600 + (min || 0) * 60 - (s.gameTime || 0)) % 86400 + 86400) % 86400;
}
function fresh(hour, min) {
  const h = makeHost();
  const s = h.state;
  s.lastReal = 1700000000000;
  s.gameTime = 0;
  s.stageEnteredGame = 0;
  s.evoDueAt = 10000;
  s.hunger = 4; s.strength = 4;
  setClock(s, hour == null ? 12 : hour, min);
  return h;
}
function adv(h, sec) {
  let left = sec;
  while (left > 0) {
    const step = Math.min(60, left);
    E.tick(h.state, h.state.lastReal + step * 1000, { rng: () => 0.99 });
    // Keep unrelated hunger/strength calls out of the sleep tests.
    if (h.keepCare !== false && h.state.stage !== 'egg' && !h.state.dead) {
      h.state.hunger = 4; h.state.strength = 4;
      h.state.dmgz.callHungerAt = null; h.state.dmgz.callStrengthAt = null;
      h.state.dmgz.emptySince = null;
    }
    h.state.poop = 0;
    left -= step;
  }
}
function icon(h, name) { h.setView('play'); h.setSel(UI.SELECTABLE.indexOf(name)); UI.pressB(h); }
function render(h) { h.ops.length = 0; UI.draw(h); return JSON.stringify(h.ops); }
function dark(h) {
  render(h);
  return h.ops.some(o => o.w === 128 && o.h === 64 && (o.color === '#000000'));
}

let h = fresh(22, 59);
icon(h, 'LIGHT');
eq([h.view, UI._state().lightSub, UI._state().lightSel], ['lightMenu', 'menu', 0], 'LIGHT opens main electricity menu');
UI.pressA(h);
eq(UI._state().lightSel, 1, 'A selects second item');
UI.pressA(h);
eq(UI._state().lightSel, 0, 'main menu has exactly two items');
UI.pressB(h);
eq([h.state.lights, h.state.sleeping, h.view], [false, false, 'play'], 'デンキ turns awake lights off and returns home');
ok(dark(h), 'awake with lights off is dark');
eq(h.ops.length, 1, 'awake dark screen shows no Z or monster');

for (const w of ['デンキ', 'コールド', 'イレカエ']) ok(UI.dotTextWidth(w) > 0 && UI.dotTextWidth(w) <= 25, w + ' fits on screen');
{
  const Kana = require(path.join(ROOT, 'js/lcd-kana.js'));
  function expected(labels) {
    const ops = [];
    labels.forEach((label, i) => {
      let x = 7;
      const word = label === 'コールド' ? null : UI.WORD_ARTS[label];
      if (word) {
        word.forEach((line, r) => [...line].forEach((v, col) => {
          if (v === '1' || v === '#') ops.push((x + col) * 4 + ',' + ((i ? 9 : 1) + r) * 4);
        }));
        return;
      }
      for (const ch of label) {
        const extra = UI.EXTRA_GLYPHS[ch];
        const g = extra ? { rows: extra, w: extra[0].length } : Kana.GLYPHS[ch];
        g.rows.forEach((line, r) => {
          [...line].forEach((v, col) => {
            if (v === '1' || v === '#') ops.push((x + col) * 4 + ',' + ((i ? 9 : 1) + r) * 4);
          });
        });
        x += g.w + 1;
      }
    });
    return ops;
  }
  const actual = (hh) => { render(hh); return hh.ops.filter(o => o.x >= 28).map(o => o.x + ',' + o.y); };
  const m = fresh();
  icon(m, 'LIGHT');
  eq(actual(m), expected(['デンキ','コールド']), 'main menu text is デンキ / コールド');
  UI.pressA(m); UI.pressB(m);
  eq([m.view, UI._state().lightSub], ['lightMenu','cold'], 'コールド opens cold submenu');
  eq(actual(m), expected(['コールド','イレカエ']), 'submenu text is コールド / イレカエ');
  // v362: 2-step C back from cold submenu (DyiMr7WvLzc 04:43-04:49)
  UI.pressC(m);
  eq([m.view, UI._state().lightSub, UI._state().lightSel, m.state.lights, m.state.dmgz.coldMode],
    ['lightMenu', 'menu', 1, true, false], 'first C returns from コールド/イレカエ to デンキ/コールド with cursor on コールド');
  eq(actual(m), expected(['デンキ','コールド']), 'first C renders デンキ / コールド menu again');
  UI.pressC(m);
  eq([m.view, m.getSel(), m.state.lights, m.state.dmgz.coldMode],
    ['play', -1, true, false], 'second C exits lightMenu back home unchanged and clears sel');
}

// Pre-turning lights off: falling asleep causes no call.
adv(h, 60);
ok(h.state.sleeping, 'falls asleep at its own bedtime (23:00)');
ok(!E.isCallLit(h.state), 'pre-emptively turning lights off prevents sleep call');
ok(dark(h), 'sleeping dark screen is dark');
ok(h.ops.some(o => o.color === UI.SLEEP_Z_DARK_COLOR), 'sleeping dark screen draws official DMC 537/538 Z (#3155adff)');

// v366: Official DMC 8x8 sleep Z (535-538) verbatim match, 2Hz alternation (lit & dark), and blitItem read-only path
{
  const uiSrc = fs.readFileSync(path.join(ROOT, 'js/ui.js'), 'utf8');
  function extractIdle0(key) {
    const m = uiSrc.match(new RegExp(key + ':\\s*\\{[^}]*idle0:\\s*(\\[[\\s\\S]*?\\])'));
    return m ? eval(m[1]) : null; // eslint-disable-line no-eval
  }
  eq(UI.SLEEP_Z_A, extractIdle0('sleepZ97_a'), 'SLEEP_Z_A matches official sleepZ97_a (dmc-color-535) verbatim');
  eq(UI.SLEEP_Z_B, extractIdle0('sleepZ97_b'), 'SLEEP_Z_B matches official sleepZ97_b (dmc-color-536) verbatim');
  eq(UI.SLEEP_Z_A, extractIdle0('sleepZ97_dark_a'), 'SLEEP_Z_A matches official sleepZ97_dark_a (dmc-color-537) verbatim');
  eq(UI.SLEEP_Z_B, extractIdle0('sleepZ97_dark_b'), 'SLEEP_Z_B matches official sleepZ97_dark_b (dmc-color-538) verbatim');

  // Dark lights-off sleep: 2Hz alternation at (20, 4+beat) in #3155adff
  let zt = 0;
  const origTick = h.animTick;
  h.animTick = () => zt;
  zt = 0;
  render(h);
  const darkB0 = h.ops.filter(o => o.color === '#3155adff').map(o => o.x + ',' + o.y).sort().join('|');
  zt = 1;
  render(h);
  const darkB1 = h.ops.filter(o => o.color === '#3155adff').map(o => o.x + ',' + o.y).sort().join('|');
  ok(darkB0.length > 0 && darkB1.length > 0 && darkB0 !== darkB1,
    'lights-off sleeping Z alternates between sleepZ97_dark_b (beat 0) and sleepZ97_dark_a (beat 1) at 2Hz');

  // Browser ITEMS read-only blitItem path (when sleepZ97_* are registered in ITEMS)
  const blits = [];
  const origBlitItem = h.blitItem;
  const origItems = h.items;
  h.items = () => ({ ITEMS: { sleepZ97_a: {}, sleepZ97_b: {}, sleepZ97_dark_a: {}, sleepZ97_dark_b: {} } });
  h.blitItem = (name, x, y) => blits.push([name, x, y]);
  zt = 0; render(h);
  zt = 1; render(h);
  eq(blits, [['sleepZ97_dark_b', 20 * 4, 4 * 4], ['sleepZ97_dark_a', 20 * 4, 5 * 4]],
    'lights-off sleep prefers read-only host.blitItem(sleepZ97_dark_b/a) at (20, 4+beat)');

  // Lit sleep (lights=true, sleeping=true): 2Hz alternation at (24, 0) in #081c5aff
  blits.length = 0;
  h.state.lights = true;
  zt = 0; render(h);
  zt = 1; render(h);
  eq(blits, [['sleepZ97_b', 24 * 4, 0], ['sleepZ97_a', 24 * 4, 0]],
    'lights-on sleep prefers read-only host.blitItem(sleepZ97_b/a) at (24, 0)');

  // Fallback path when ITEMS lacks sleepZ97_* still draws official #081c5aff pixels at (24, 0)
  h.items = origItems;
  h.blitItem = origBlitItem;
  zt = 0; render(h);
  const litB0 = h.ops.filter(o => o.color === '#081c5aff').map(o => o.x + ',' + o.y).sort().join('|');
  zt = 1; render(h);
  const litB1 = h.ops.filter(o => o.color === '#081c5aff').map(o => o.x + ',' + o.y).sort().join('|');
  ok(litB0.length > 0 && litB1.length > 0 && litB0 !== litB1,
    'lights-on sleep fallback draws official #081c5aff 2Hz Z sprites');
  ok(h.ops.filter(o => o.color === '#081c5aff').every(o => o.x >= 24 * 4 && o.y < 8 * 4),
    'lights-on sleep Z sits cleanly at top-right (24, 0) without overlapping monster');

  h.state.lights = false;
  h.animTick = origTick;
}

// Turning lights on does not wake the monster.
icon(h,'LIGHT'); UI.pressB(h);
eq([h.state.lights,h.state.sleeping,h.state.careMistakes],[true,true,0], 'turning lights on leaves monster asleep without penalty');
ok(!dark(h), 'lights on restores visible screen');

// Sleep call lasts one hour.
h = fresh(22,59);
adv(h,60);
ok(h.state.sleeping && E.isCallLit(h.state), 'sleep starts a light call');
adv(h,59*60);
ok(E.isCallLit(h.state) && h.state.careMistakes === 0, 'no care mistake before one hour');
adv(h,60);
eq(h.state.careMistakes,1,'one care mistake after one hour');
ok(!E.isCallLit(h.state),'light call turns off after timeout');
adv(h,2*3600);
eq(h.state.careMistakes,1,'ignored sleep call is counted only once');

h = fresh(22,59);
adv(h,60); adv(h,30*60);
icon(h,'LIGHT'); UI.pressB(h);
ok(!E.isCallLit(h.state),'turning lights off clears the call');
adv(h,2*3600);
eq(h.state.careMistakes,0,'prompt light-off prevents care mistake');

// Four continuous hours restore energy.
for (const lights of [true,false]) {
  h=fresh(22,59); h.state.dp=3;
  if(!lights) E.setLights(h.state,false);
  adv(h,60);
  // falling asleep step itself counts; align using recorded counter
  let slept=h.state.dmgz.sleepContinuousSec;
  adv(h,4*3600-slept-60);
  eq(h.state.dp,3,'no energy recovery before 4 hours, lights='+lights);
  adv(h,60);
  eq(h.state.dp,h.state.dpMax,'energy restored after 4 continuous hours, lights='+lights);
}

h=fresh(22,59); h.state.dp=3;
adv(h,60); adv(h,3*3600);
icon(h,'FEED');
eq([h.view,h.state.sleeping,h.state.careMistakes],['food',false,h.state.careMistakes],'opening food immediately wakes monster');
const cm=h.state.careMistakes;
UI.pressC(h);
adv(h,9*60);
ok(!h.state.sleeping,'still awake before 10 minutes');
adv(h,60);
ok(h.state.sleeping,'returns to sleep after 10 minutes');
eq(h.state.careMistakes,cm,'sleep disturbance is not a care mistake');
adv(h,3*3600+50*60);
eq(h.state.dp,3,'disturbance resets continuous sleep');
adv(h,10*60+60);
eq(h.state.dp,h.state.dpMax,'full recovery after another 4 continuous hours');

// Morning after short sleep does not refill energy.
h=fresh(6,0); h.state.dp=2;
adv(h,60);
ok(h.state.sleeping,'night-time save sleeps');
E.setLights(h.state,false);
adv(h,2*3600);
eq([h.state.sleeping,h.state.lights,h.state.dp],[false,true,2],'08:00 wakes and turns lights on; short sleep does not refill energy');

for(const name of ['TRAIN','BATTLE']) {
 h=fresh(23,0); adv(h,60);
 icon(h,name);
 ok(!h.state.sleeping,name+' confirmation wakes sleeping monster immediately when lights are on');
 eq(h.state.lights,true,name+' disturbance keeps lights unchanged (on)');
 eq(h.state.careMistakes,0,name+' disturbance has no care mistake');
 eq(h.state.dmgz.sleepContinuousSec,0,name+' disturbance resets continuous sleep');
 // Cancelling back to play leaves monster awake for 600s, then falls back asleep and calls for lights
 if (name === 'TRAIN') UI.pressC(h);
 else UI.pressC(h);
 adv(h,9*60);
 ok(!h.state.sleeping,name+' lit disturbance stays awake before 600s');
 adv(h,60);
 ok(h.state.sleeping && h.state.lights && E.isCallLit(h.state),name+' lit disturbance falls back asleep after 600s and calls for lights');
}
h=fresh(23,0); adv(h,60);
icon(h,'STATUS'); ok(h.state.sleeping,'status does not wake monster');
icon(h,'LIGHT'); ok(h.state.sleeping,'electricity menu does not wake monster');

// v379: asleep with lights OFF — A highlight and B on FEED/TRAIN/BATTLE do nothing (no wake, no menu/train/refuse, lights stay off, counters unchanged).
{
  const engSrc = fs.readFileSync(path.join(ROOT, 'js/devices/dmc-godzilla/engine.js'), 'utf8');
  const wakeFnMatch = engSrc.match(/function wakeTemporarilyIfSleeping\([\s\S]*?\n  \}/);
  ok(!!wakeFnMatch && !/state\.lights\s*=\s*true/.test(wakeFnMatch[0]),
    'wakeTemporarilyIfSleeping never sets state.lights = true');

  // Highlighting FEED/TRAIN/BATTLE with A while asleep in the dark does nothing.
  const ha = fresh(22, 59);
  adv(ha, 60);
  E.setLights(ha.state, false);
  adv(ha, 600);
  const sleptBeforeA = ha.state.dmgz.sleepContinuousSec;
  for (let i = 0; i < 4; i++) UI.pressA(ha); // cycles STATUS -> FEED -> TRAIN -> BATTLE
  eq([ha.view, ha.state.sleeping, ha.state.lights, ha.state.wakeUntilGame, ha.state.dmgz.sleepContinuousSec, ha.state.careMistakes],
    ['play', true, false, 0, sleptBeforeA, 0],
    'highlighting icons with A while asleep in dark does nothing');

  for (const name of ['FEED', 'TRAIN', 'BATTLE']) {
    const hd = fresh(22, 59);
    adv(hd, 60);
    E.setLights(hd.state, false);
    adv(hd, 1200);
    const sleptBefore = hd.state.dmgz.sleepContinuousSec;
    ok(E.asleepInDark(hd.state), name + ': asleepInDark is true when sleeping with lights off');
    icon(hd, name);
    eq(hd.view, 'play', name + ' B while asleep in dark stays on home screen');
    ok(!UI._state().train.on, name + ' B while asleep in dark does not start training');
    eq(UI._state().poseFx.name, null, name + ' B while asleep in dark plays no refuse pose');
    eq([hd.state.sleeping, hd.state.dmgz.inSleepCycle, hd.state.lights, hd.state.wakeUntilGame, hd.state.dmgz.sleepContinuousSec, hd.state.careMistakes],
      [true, true, false, 0, sleptBefore, 0],
      name + ' B while asleep in dark leaves sleep, lights, and counters unchanged');
  }

  // BATTLE with dp=0 while asleep in the dark still does nothing (no refuse pose).
  const hd0 = fresh(22, 59);
  hd0.state.dp = 0;
  adv(hd0, 60);
  E.setLights(hd0.state, false);
  icon(hd0, 'BATTLE');
  eq([hd0.view, UI._state().poseFx.name, hd0.state.sleeping, hd0.state.lights],
    ['play', null, true, false],
    'BATTLE with dp=0 while asleep in dark does nothing and shows no refuse pose');

  // Even when shared core clears state.sleeping during dark injury sleep (inSleepCycle=true, lights=false), B still does nothing.
  const hi = fresh(22, 59);
  adv(hi, 60);
  E.setLights(hi.state, false);
  hi.state.injured = true;
  hi.state.sleeping = false;
  ok(E.asleepInDark(hi.state), 'asleepInDark holds via inSleepCycle even if state.sleeping was cleared');
  for (const name of ['FEED', 'TRAIN', 'BATTLE']) {
    icon(hi, name);
    eq([hi.view, UI._state().poseFx.name, hi.state.dmgz.inSleepCycle, hi.state.lights],
      ['play', null, true, false],
      name + ' B while dark inSleepCycle does nothing');
  }

  // Direct engine calls while asleep in the dark also refuse without waking or turning lights on.
  const he = fresh(22, 59);
  adv(he, 60);
  E.setLights(he.state, false);
  const sleptEng = he.state.dmgz.sleepContinuousSec;
  eq(E.disturbSleep(he.state), false, 'Engine.disturbSleep returns false when asleep in dark');
  eq(E.canTrain(he.state), false, 'Engine.canTrain returns false when asleep in dark');
  eq(E.canBattle(he.state), false, 'Engine.canBattle returns false when asleep in dark');
  eq(E.feed(he.state, 'meat').ok, false, 'Engine.feed blocked when asleep in dark');
  eq(E.applyTrainPhase1Fail(he.state).ok, false, 'Engine.applyTrainPhase1Fail blocked when asleep in dark');
  eq(E.applyTrainPhase2(he.state, true).ok, false, 'Engine.applyTrainPhase2 blocked when asleep in dark');
  eq(E.resolveBattle(he.state, { mon: 'dmgz_agumon', power: 20, attr: 'Vaccine' }).ok, false, 'Engine.resolveBattle blocked when asleep in dark');
  eq(E.resolveLinkBattle(he.state, { mon: 'dmgz_agumon', power: 20, attr: 'Vaccine' }).ok, false, 'Engine.resolveLinkBattle blocked when asleep in dark');
  eq([he.state.sleeping, he.state.dmgz.inSleepCycle, he.state.lights, he.state.wakeUntilGame, he.state.dmgz.sleepContinuousSec],
    [true, true, false, 0, sleptEng],
    'direct engine calls while asleep in dark leave sleep, lights, and counters unchanged');
}

// Cold mode.
h=fresh(12);
icon(h,'LIGHT'); UI.pressA(h); UI.pressB(h); UI.pressB(h);
ok(h.state.dmgz.coldMode && h.view==='play','cold submenu freezes monster');
const frozen=h.state.gameTime;
adv(h,3600);
eq(h.state.gameTime,frozen,'cold mode pauses simulation');
for(const name of ['STATUS','FEED','TRAIN','BATTLE','FLUSH','MEDIC']) {
 icon(h,name);
 eq(h.view,'play','cold mode blocks '+name);
 ok(!UI._state().train.on,'cold mode does not start training');
}
icon(h,'LIGHT'); UI.pressA(h); UI.pressB(h); UI.pressB(h);
ok(!h.state.dmgz.coldMode,'same cold submenu unfreezes monster');

// v362: Unfreeze cutscene (FRIDGE_CLOSED -> FRIDGE_OPEN aligned at x=6 -> monster idle -> 3000ms single-sun happy -> play)
{
  const Sp = require(path.join(ROOT, 'js/devices/dmc-godzilla/sprites.js'));
  const origBlit = Sp.blit;
  const monDraws = [];
  Sp.blit = function (ctx, id, frame, x, y, sc, flip) {
    monDraws.push({ id, frame, x, y, flip: !!flip });
    return true;
  };
  const realNow = performance.now.bind(performance);
  try {
    const hu = fresh(12);
    icon(hu, 'LIGHT'); UI.pressA(hu); UI.pressB(hu); UI.pressB(hu);
    ok(hu.state.dmgz.coldMode, 'awake monster enters cold mode');
    icon(hu, 'LIGHT'); UI.pressA(hu); UI.pressB(hu); UI.pressB(hu);
    const uf = UI._state().unfreezeFx;
    ok(!hu.state.dmgz.coldMode && hu.view === 'play' && hu.getSel() === -1 && uf.on,
      'unfreezing immediately clears coldMode, returns to play, clears sel, and starts unfreezeFx');
    // Inputs are locked while unfreezeFx plays
    UI.pressA(hu); UI.pressB(hu); UI.pressC(hu);
    eq([hu.view, hu.getSel(), UI._state().unfreezeFx.on], ['play', -1, true],
      'inputs do not interrupt unfreezeFx');

    const t0 = uf.startedAt;
    // Stage 1: FRIDGE_CLOSED (0..350ms)
    performance.now = () => t0 + 100;
    render(hu);
    ok(hu.ops.some(o => o.color === '#e6f3f7') && !hu.ops.some(o => o.color === '#84dbef'),
      'unfreeze stage 1 draws FRIDGE_CLOSED (no open-fridge cyan interior yet)');

    // Stage 2: FRIDGE_OPEN aligned at x=6 (350..1100ms; cabinet cols 10..21, door cols 7..9)
    performance.now = () => t0 + UI.UNFREEZE_CLOSED_MS + 100;
    render(hu);
    ok(hu.ops.some(o => o.color === '#84dbef') && hu.ops.some(o => o.color === '#5ab2c5'),
      'unfreeze stage 2 draws official FRIDGE_OPEN sprite');
    ok(hu.ops.some(o => o.x === 7 * 4) && Math.max(...hu.ops.map(o => o.x)) === 21 * 4,
      'FRIDGE_OPEN aligns cabinet at cols 10..21 with open door swinging left to col 7');

    // Stage 3: Fridge disappears, monster appears centered at (8, 0) (1100..2700ms)
    performance.now = () => t0 + UI.UNFREEZE_CLOSED_MS + UI.UNFREEZE_OPEN_MS + 100;
    monDraws.length = 0;
    render(hu);
    ok(!hu.ops.some(o => o.color === '#84dbef' || o.color === '#e6f3f7'),
      'unfreeze stage 3 removes fridge sprite');
    ok(monDraws.some(m => m.id === 'dmgz_godzilla_1954' && m.x === 32 && (m.frame === 'idle0' || m.frame === 'idle1')),
      'unfreeze stage 3 shows monster centered idle at (8,0)');

    // Stage 4: Transitions to 3000ms single top-right sun happy pose at UNFREEZE_TOTAL_MS
    performance.now = () => t0 + UI.UNFREEZE_TOTAL_MS + 20;
    render(hu);
    const pf = UI._state().poseFx;
    ok(!UI._state().unfreezeFx.on && pf.name === 'happy' && pf.badge === 'sun',
      'unfreeze completion triggers single-sun happy pose');
    ok(Math.abs((pf.until - pf.startedAt) - UI.POSE_HAPPY_MS) < 1e-6,
      'unfreeze happy pose lasts POSE_HAPPY_MS (3000ms, got ' + (pf.until - pf.startedAt) + ')');
    performance.now = () => pf.startedAt + 600;
    render(hu);
    const sunColors = UI.SUN_540_PAL.filter(Boolean);
    const sunPx = hu.ops.filter(o => sunColors.includes(o.color));
    ok(sunPx.length > 0 && sunPx.every(o => o.x >= 96 && o.y < 32),
      'unfreeze happy pose draws official 540 sun at top-right (24,0)');

    // Stage 5: After 3000ms happy pose, returns to normal play
    performance.now = () => pf.startedAt + UI.POSE_HAPPY_MS + 50;
    UI.tickMinigame(hu);
    ok(!UI._state().poseFx.name && hu.view === 'play', 'after happy pose ends, returns to normal play idle');

    // v362: Sleeping + lights off + Cold Mode shows fridge (NOT dark screen or Zz), and preserves lights=false on unfreeze
    const hs = fresh(22, 59);
    adv(hs, 60);
    E.setLights(hs.state, false);
    ok(hs.state.sleeping && !hs.state.lights && dark(hs), 'sleeping with lights off renders dark screen before cold mode');
    icon(hs, 'LIGHT'); UI.pressA(hs); UI.pressB(hs); UI.pressB(hs);
    ok(hs.state.dmgz.coldMode && hs.state.sleeping && !hs.state.lights,
      'freezing sleeping/lights-off monster preserves sleeping and lights=false');
    ok(!dark(hs), 'coldMode takes priority over !lights dark screen');
    ok(hs.ops.some(o => o.color === '#e6f3f7') && !hs.ops.some(o => o.color === UI.SLEEP_Z_DARK_COLOR),
      'coldMode while sleeping/lights-off renders FRIDGE_CLOSED with no Zz overlay');

    // Unfreezing while still sleeping + lights off plays fridge open, skips daytime happy pose, restores lights-off sleep screen
    icon(hs, 'LIGHT'); UI.pressA(hs); UI.pressB(hs); UI.pressB(hs);
    const ufs = UI._state().unfreezeFx;
    ok(!hs.state.dmgz.coldMode && ufs.on && hs.state.sleeping && !hs.state.lights,
      'unfreezing sleeping/lights-off monster starts unfreezeFx without mutating lights/sleeping');
    performance.now = () => ufs.startedAt + UI.UNFREEZE_CLOSED_MS + 100;
    ok(!dark(hs) && hs.ops.some(o => o.color === '#84dbef'),
      'unfreezeFx FRIDGE_OPEN still renders above !lights');
    performance.now = () => ufs.startedAt + UI.UNFREEZE_TOTAL_MS + 50;
    UI.tickMinigame(hs);
    ok(!UI._state().unfreezeFx.on && !UI._state().poseFx.name,
      'unfreezing sleeping monster skips daytime happy pose');
    ok(dark(hs) && hs.ops.some(o => o.color === UI.SLEEP_Z_DARK_COLOR),
      'after unfreeze finishes while sleeping with lights off, restores dark screen with Zz');
  } finally {
    performance.now = realNow;
    Sp.blit = origBlit;
  }
}

// Backup and swap (with official 1000ms DMC 556 yellow folder cutscene).
function finishSwap(hh) {
  const sf = UI._state().swapFx;
  if (sf && sf.on) {
    sf.startedAt = performance.now() - UI.SWAP_FOLDER_MS - 50;
    UI.tickMinigame(hh);
  }
}
function backup(hh){ finishSwap(hh); icon(hh,'LIGHT'); UI.pressA(hh); UI.pressB(hh); UI.pressA(hh); UI.pressB(hh); }
h=fresh(12);
h.state.dmgz.coldMode=false;
h.state.train=7;
h.state.weight=63;
h.state.evoDueAt=20;
h.state.dmgz.gCells=50;
h.state.dp=11;
const clockBefore=E.clockSeconds(h.state);
backup(h);
eq([h.state.stage,h.view],['egg','play'],'first backup stores monster and starts new egg');
ok(UI._state().swapFx.on,'first backup triggers 1000ms folder cutscene');
render(h);
ok(h.ops.some(o=>o.color==='#efdb94') && h.ops.some(o=>o.color==='#bdb273'),'folder 556 renders yellow folder during swap');
finishSwap(h);
ok(!UI._state().swapFx.on && !UI._state().poseFx.name,'first backup settles cleanly into normal egg state (no happy sun)');
eq(E.clockSeconds(h.state),clockBefore,'backup keeps device clock');
ok(h.state.dmgz.backup && h.state.dmgz.backup.top.mon==='dmgz_godzilla_1954','backup contains original monster');
for(let i=0;i<8;i++){E.tick(h.state,h.state.lastReal+1000);}
eq(h.state.stage,'I','backup egg hatches after 8 seconds');
adv(h,600);
const replacement=h.state.mon;
h.state=JSON.parse(JSON.stringify(h.state)); // persistence round trip
h.keepCare=false;
const remainingBefore=20*3600;
backup(h);
eq([h.state.mon,h.state.train,h.state.weight,h.state.dp],['dmgz_godzilla_1954',7,63,11],'swapping restores stored monster');
eq([h.state.hunger,h.state.strength],[0,0],'restored hunger and strength are zero');
ok(UI._state().swapFx.on,'restore triggers 1000ms folder cutscene');
finishSwap(h);
ok(UI._state().poseFx.name==='happy' && UI._state().poseFx.badge==='sun','restore finishes with happy sun pose');
ok(Math.abs((h.state.evoDueAt*3600-h.state.gameTime)-remainingBefore)<0.001,'stored monster evolution timer was paused');
eq(h.state.dmgz.backup.top.mon,replacement,'previous active monster moved into backup');
ok(!h.state.dmgz.backup.gz.backup,'backup snapshots are not nested');

// Death of the active monster must not delete the stored backup.
backup(h);
finishSwap(h);
const savedMon=h.state.dmgz.backup.top.mon;
E.hatchNext(h.state);
ok(h.state.dmgz.backup && h.state.dmgz.backup.top.mon===savedMon,'new egg after death preserves backup');
E.enterForm(h.state,'dmgz_godzilla_1954',false);
backup(h);
finishSwap(h);
eq(h.state.mon,savedMon,'preserved backup can still be restored');

console.log('Godzilla light test: '+passed+' passed, '+failed+' failed');
process.exit(failed?1:0);

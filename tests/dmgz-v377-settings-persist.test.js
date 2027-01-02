#!/usr/bin/env node
'use strict';
// v377: Digital Monster COLOR Godzilla 70th Edition — reload persistence for brightness & volume
//   - Brightness (1..5): saved on B confirm to 'digivice-dmgz-brightness'; A preview / C cancel do not write storage;
//     restored on fresh module load and resetUi() with syncBrightnessDom(); invalid values default to 5.
//   - Volume (0/1/2 + lastNonZeroSoundLv): saved on B confirm & A+C mute toggle to 'digivice-dmgz-sound';
//     A preview / C cancel do not write storage; restored on fresh module load and resetUi();
//     reconciled with host.isSoundOn() (host off -> 0; host on & saved 0 -> lastNonZeroSoundLv || 2).

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');

let passed = 0, failed = 0;
function ok(cond, msg) {
  if (cond) passed++;
  else { failed++; console.error('FAIL:', msg); }
}
function eq(a, b, msg) {
  const sa = JSON.stringify(a), sb = JSON.stringify(b);
  if (sa === sb) passed++;
  else { failed++; console.error('FAIL:', msg, 'got=', sa, 'expected=', sb); }
}

const SCRIPTS = [
  'js/lcd-kana.js',
  'js/devices/dmc-godzilla/data.js',
  'js/devices/dmc-godzilla/sprites.js',
  'js/devices/dmc-godzilla/engine.js',
  'js/devices/dmc-godzilla/ui.js'
].map(rel => ({ rel, code: fs.readFileSync(path.join(ROOT, rel), 'utf8') }));

function createStorage() {
  const map = Object.create(null);
  const reads = [];
  const writes = [];
  return {
    map,
    reads,
    writes,
    getItem(k) { reads.push(k); return Object.prototype.hasOwnProperty.call(map, k) ? map[k] : null; },
    setItem(k, v) { writes.push([k, String(v)]); map[k] = String(v); },
    removeItem(k) { delete map[k]; }
  };
}

// Simulate a full browser page load (fresh JS runtime, fresh DOM head, persistent localStorage)
function bootSession(storage, initialSoundOn) {
  const styleNodes = {};
  const mockDoc = {
    head: { appendChild(el) { if (el && el.id) styleNodes[el.id] = el; } },
    createElement(tag) { return { tagName: tag.toUpperCase(), id: '', textContent: '' }; },
    getElementById(id) { return styleNodes[id] || null; }
  };
  const ctx = {
    window: {},
    document: mockDoc,
    localStorage: storage,
    performance: { now: () => Date.now() },
    console, Math, Date, setTimeout, clearTimeout
  };
  ctx.window = ctx;
  for (const s of SCRIPTS) vm.runInNewContext(s.code, ctx, { filename: s.rel });
  const E = ctx.DmgzEngine;
  const Sp = ctx.DmgzSprites;
  const UI = ctx.DmgzUI;
  Sp.blit = () => true;
  Sp.blitShot = () => true;
  Sp.blitCutin = () => true;

  const st = E.defaultState('dmgz_egg_black');
  E.enterForm(st, 'dmgz_agumon', false);
  let view = 'play', sel = -1, soundOn = !!initialSoundOn;
  const ops = [];
  const host = {
    state: st,
    get view() { return view; },
    setView(v) { view = v; },
    getSel() { return sel; },
    setSel(v) { sel = v; },
    persist() {},
    beep() {},
    toast() {},
    isSoundOn: () => soundOn,
    setSoundOn(v) { soundOn = !!v; },
    animTick: () => 0,
    LCD_W: 128, LCD_H: 64, DOT: 4, ANIM_MS: 500, ITEM: 1,
    fx(c) { return c * 4; },
    fy(r) { return r * 4; },
    ctx: {
      fillStyle: '#000',
      clearRect() {},
      fillRect(x, y, w, h) { ops.push({ x, y, w, h, color: String(this.fillStyle) }); }
    },
    blitItem() {},
    ops
  };
  return { UI, E, st, host, styleNodes };
}

function brightnessFilterFor(lv) {
  return lv >= 5 ? '' : ('brightness(' + (1 - (5 - lv) * 0.14).toFixed(2) + ')');
}

console.log('1) Brightness reload persistence across all 5 levels (1..5) + A preview / C cancel no-write');
{
  const storage = createStorage();
  const allowedKeys = new Set(['digivice-dmgz-brightness', 'digivice-dmgz-sound']);

  for (const targetLv of [1, 2, 3, 4, 5]) {
    // Open brightness from fresh session, preview A without writing, cancel C without writing, then confirm B
    const s1 = bootSession(storage, true);
    const writesBefore = storage.writes.length;
    s1.UI.openSettings(s1.host);
    s1.UI.pressA(s1.host); // sel=1 (アカルサ)
    s1.UI.pressB(s1.host); // open bright
    s1.UI.pressA(s1.host); // preview only
    eq(storage.writes.length, writesBefore, 'level ' + targetLv + ': A preview does not write localStorage');
    s1.UI.pressC(s1.host); // cancel without saving
    eq(storage.writes.length, writesBefore, 'level ' + targetLv + ': C cancel does not write localStorage');

    // Re-open bright, cycle until targetLv, confirm with B
    s1.UI.pressB(s1.host);
    for (let k = 0; k < 5 && s1.UI._state().brightnessLv !== targetLv; k++) {
      s1.UI.pressA(s1.host);
    }
    eq(s1.UI._state().brightnessLv, targetLv, 'selected brightness level ' + targetLv);
    eq(storage.writes.length, writesBefore, 'still zero writes before B confirm');
    s1.UI.pressB(s1.host);
    eq([s1.host.view, s1.host.getSel()], ['play', -1], 'B returns to play with sel=-1');
    eq(storage.map['digivice-dmgz-brightness'], String(targetLv), 'B persists digivice-dmgz-brightness=' + targetLv);

    // Simulate full browser reload (fresh module + fresh DOM + resetUi called on boot by js/ui.js)
    const s2 = bootSession(storage, true);
    eq(s2.UI._state().brightnessLv, targetLv, 'fresh reload restores brightnessLv=' + targetLv);
    const expFilter = brightnessFilterFor(targetLv);
    const cssInit = (s2.styleNodes['dmgz-brightness-style'] && s2.styleNodes['dmgz-brightness-style'].textContent) || '';
    if (expFilter) ok(cssInit.includes(expFilter), 'fresh reload applies CSS ' + expFilter + ' immediately at init');
    else eq(cssInit, '', 'level 5 leaves brightness CSS filter empty at init');

    // resetUi() also restores persisted brightness and reapplies CSS filter
    s2.UI.resetUi();
    eq(s2.UI._state().brightnessLv, targetLv, 'resetUi() keeps persisted brightnessLv=' + targetLv);
    const cssRst = (s2.styleNodes['dmgz-brightness-style'] && s2.styleNodes['dmgz-brightness-style'].textContent) || '';
    if (expFilter) ok(cssRst.includes(expFilter), 'resetUi() keeps CSS ' + expFilter);
    else eq(cssRst, '', 'resetUi() keeps CSS empty for level 5');

    // Opening アカルサ renders exact solid (targetLv * 25) + hollow ((5 - targetLv) * 16) box pixels
    s2.UI.openSettings(s2.host);
    s2.UI.pressA(s2.host);
    s2.UI.pressB(s2.host);
    s2.host.ops.length = 0;
    s2.UI.draw(s2.host);
    const boxPx = s2.host.ops.filter(o => o.color === '#000000' && o.y >= 36).length;
    eq(boxPx, targetLv * 25 + (5 - targetLv) * 16, 'reloaded アカルサ renders ' + targetLv + ' solid + ' + (5 - targetLv) + ' hollow boxes');
  }

  // Invalid/corrupted brightness values default to 5
  for (const bad of ['0', '6', '-1', '2.5', 'abc', '', 'null', '10']) {
    const stBad = createStorage();
    stBad.map['digivice-dmgz-brightness'] = bad;
    const sb = bootSession(stBad, true);
    eq(sb.UI._state().brightnessLv, 5, 'invalid stored brightness ' + JSON.stringify(bad) + ' defaults to 5');
  }

  // Isolation: only Godzilla keys ever touched
  ok(storage.reads.every(k => allowedKeys.has(k)), 'only Godzilla storage keys read');
  ok(storage.writes.every(([k]) => allowedKeys.has(k)), 'only Godzilla storage keys written');
}

console.log('2) Volume reload persistence across all 3 levels (大=2, 中=1, オフ=0) + A preview / C cancel');
{
  const storage = createStorage();

  function iconPixelsFor(s) {
    s.host.ops.length = 0;
    s.UI.draw(s.host);
    return s.host.ops.filter(o => o.y >= 36).length;
  }
  function countBits(rows) {
    let n = 0;
    for (const r of rows) for (const c of r) if (c === '1') n++;
    return n;
  }

  // Start at 大 (2), preview 中/オフ and cancel with C -> zero writes
  {
    const s0 = bootSession(storage, true);
    const wb = storage.writes.length;
    s0.UI.openSettings(s0.host);
    s0.UI.pressA(s0.host); s0.UI.pressA(s0.host); s0.UI.pressB(s0.host); // オンリョウ
    s0.UI.pressA(s0.host); // preview 中 (1)
    eq(storage.writes.length, wb, 'volume A preview does not write localStorage');
    s0.UI.pressC(s0.host); // cancel -> reverts to 2
    eq(storage.writes.length, wb, 'volume C cancel does not write localStorage');
    eq([s0.UI._state().soundLv, s0.host.isSoundOn()], [2, true], 'volume C cancel restores soundLv=2 & soundOn=true');
  }

  // Test saving 中 (1) -> reload -> stays 中 (1) and shows 中 speaker icon
  {
    const s1 = bootSession(storage, true);
    s1.UI.openSettings(s1.host);
    s1.UI.pressA(s1.host); s1.UI.pressA(s1.host); s1.UI.pressB(s1.host); // オンリョウ (2)
    s1.UI.pressA(s1.host); // 2 -> 1 (中)
    s1.UI.pressB(s1.host); // save!
    eq(JSON.parse(storage.map['digivice-dmgz-sound']), { soundLv: 1, lastNonZeroSoundLv: 1 }, 'B persists soundLv=1 (中)');

    const s2 = bootSession(storage, true); // host soundOn persisted as true
    s2.UI.resetUi();
    s2.UI.draw(s2.host);
    eq(s2.UI._state().soundLv, 1, 'reload + resetUi + draw restores soundLv=1 (中)');
    s2.UI.openSettings(s2.host);
    s2.UI.pressA(s2.host); s2.UI.pressA(s2.host); s2.UI.pressB(s2.host);
    eq(iconPixelsFor(s2), countBits(s2.UI.SOUND_ICONS[1]), 'reloaded オンリョウ renders 中 speaker icon');
  }

  // Test saving オフ (0) from 中 (1) -> reload with host muted -> stays オフ (0) and shows オフ icon!
  {
    const s1 = bootSession(storage, true);
    s1.UI.openSettings(s1.host);
    s1.UI.pressA(s1.host); s1.UI.pressA(s1.host); s1.UI.pressB(s1.host); // オンリョウ (currently 1)
    s1.UI.pressA(s1.host); // 1 -> 0 (オフ)
    s1.UI.pressB(s1.host); // save!
    eq(s1.host.isSoundOn(), false, 'saving オフ mutes host');
    eq(JSON.parse(storage.map['digivice-dmgz-sound']), { soundLv: 0, lastNonZeroSoundLv: 1 }, 'B persists soundLv=0 & remembers lastNonZeroSoundLv=1');

    const s2 = bootSession(storage, false); // host soundOn persisted as false (muted)
    s2.UI.resetUi();
    s2.UI.draw(s2.host);
    eq(s2.UI._state().soundLv, 0, 'reload while muted restores soundLv=0 (オフ)');
    s2.UI.openSettings(s2.host);
    s2.UI.pressA(s2.host); s2.UI.pressA(s2.host); s2.UI.pressB(s2.host);
    eq(s2.UI._state().soundLv, 0, 'opening オンリョウ after muted reload keeps soundLv=0');
    eq(iconPixelsFor(s2), countBits(s2.UI.SOUND_ICONS[0]), 'reloaded オンリョウ renders オフ muted speaker icon (NOT 大!)');
  }

  // Test saving 大 (2) -> reload -> stays 大 (2) and shows 大 speaker icon
  {
    const s1 = bootSession(storage, false);
    s1.UI.openSettings(s1.host);
    s1.UI.pressA(s1.host); s1.UI.pressA(s1.host); s1.UI.pressB(s1.host); // オンリョウ (currently 0)
    s1.UI.pressA(s1.host); // 0 -> 2 (大)
    s1.UI.pressB(s1.host); // save!
    eq(s1.host.isSoundOn(), true, 'saving 大 unmutes host');
    eq(JSON.parse(storage.map['digivice-dmgz-sound']), { soundLv: 2, lastNonZeroSoundLv: 2 }, 'B persists soundLv=2 (大)');

    const s2 = bootSession(storage, true);
    s2.UI.resetUi();
    s2.UI.draw(s2.host);
    eq(s2.UI._state().soundLv, 2, 'reload restores soundLv=2 (大)');
    s2.UI.openSettings(s2.host);
    s2.UI.pressA(s2.host); s2.UI.pressA(s2.host); s2.UI.pressB(s2.host);
    eq(iconPixelsFor(s2), countBits(s2.UI.SOUND_ICONS[2]), 'reloaded オンリョウ renders 大 speaker icon');
  }
}

console.log('3) A+C mute/unmute persists across reload (preserving lastNonZeroSoundLv=1)');
{
  const storage = createStorage();
  // Save 中 (1) first
  const s1 = bootSession(storage, true);
  s1.UI.openSettings(s1.host);
  s1.UI.pressA(s1.host); s1.UI.pressA(s1.host); s1.UI.pressB(s1.host);
  s1.UI.pressA(s1.host); // 2 -> 1
  s1.UI.pressB(s1.host); // save 1, back to play

  // Mute via A+C
  eq(s1.UI.maybeChord(s1.host, true, true), true, 'A+C mutes from soundLv=1');
  eq([s1.UI._state().soundLv, s1.host.isSoundOn()], [0, false], 'A+C sets soundLv=0 & host off');
  eq(JSON.parse(storage.map['digivice-dmgz-sound']), { soundLv: 0, lastNonZeroSoundLv: 1 }, 'A+C mute persists {0, 1}');

  // Reload while muted -> stays soundLv=0; then A+C unmutes back to 1 (中) and persists {1, 1}
  const s2 = bootSession(storage, false);
  s2.UI.resetUi();
  s2.UI.draw(s2.host);
  eq(s2.UI._state().soundLv, 0, 'reload after A+C mute keeps soundLv=0');
  eq(s2.UI.maybeChord(s2.host, true, true), true, 'A+C after reload unmutes');
  eq([s2.UI._state().soundLv, s2.host.isSoundOn()], [1, true], 'A+C after reload restores remembered soundLv=1 (中)');
  eq(JSON.parse(storage.map['digivice-dmgz-sound']), { soundLv: 1, lastNonZeroSoundLv: 1 }, 'A+C unmute persists {1, 1}');

  // Reload again -> stays 1 (中)
  const s3 = bootSession(storage, true);
  s3.UI.resetUi();
  s3.UI.draw(s3.host);
  eq(s3.UI._state().soundLv, 1, 'reload after A+C unmute stays soundLv=1 (中)');
}

console.log('4) Host reconciliation edge cases & corrupted sound JSON');
{
  // Host is off while storage has no sound key (or soundLv=2) -> reconciles to 0
  const st1 = createStorage();
  st1.map['digivice-dmgz-sound'] = JSON.stringify({ soundLv: 2, lastNonZeroSoundLv: 2 });
  const s1 = bootSession(st1, false);
  s1.UI.draw(s1.host);
  eq(s1.UI._state().soundLv, 0, 'host off overrides stored soundLv=2 to 0');

  // Host is on while storage has soundLv=0, lastNonZeroSoundLv=1 -> reconciles to 1
  const st2 = createStorage();
  st2.map['digivice-dmgz-sound'] = JSON.stringify({ soundLv: 0, lastNonZeroSoundLv: 1 });
  const s2 = bootSession(st2, true);
  s2.UI.draw(s2.host);
  eq(s2.UI._state().soundLv, 1, 'host on + stored soundLv=0 reconciles to lastNonZeroSoundLv=1');

  // Host is on while storage has soundLv=0, missing lastNonZeroSoundLv -> reconciles to 2
  const st3 = createStorage();
  st3.map['digivice-dmgz-sound'] = JSON.stringify({ soundLv: 0 });
  const s3 = bootSession(st3, true);
  s3.UI.draw(s3.host);
  eq(s3.UI._state().soundLv, 2, 'host on + stored soundLv=0 without lastNonZeroSoundLv reconciles to 2');

  // Corrupted JSON falls back cleanly to 2
  const st4 = createStorage();
  st4.map['digivice-dmgz-sound'] = '{bad-json';
  const s4 = bootSession(st4, true);
  s4.UI.draw(s4.host);
  eq(s4.UI._state().soundLv, 2, 'corrupted sound JSON defaults cleanly to soundLv=2');
}

console.log('5) Reload mid-preview on オンリョウ discards unconfirmed preview (v378)');
{
  // Shared host mute flag modeled like js/ui.js ('digivice-sound'), persisted ONLY when host.setSoundOn() is called
  function bootWithHostMute(storage, hostState) {
    const s = bootSession(storage, hostState.soundOn);
    let setSoundCalls = 0;
    s.host.isSoundOn = () => hostState.soundOn;
    s.host.setSoundOn = (v) => { setSoundCalls++; hostState.soundOn = !!v; };
    s.getSetSoundCalls = () => setSoundCalls;
    return s;
  }

  // Case A: saved high (2, host on) -> open オンリョウ -> preview off (0) -> reload WITHOUT B or C -> comes back high (2, host on)
  {
    const storage = createStorage();
    const hostState = { soundOn: true };
    const s1 = bootWithHostMute(storage, hostState);
    s1.UI.openSettings(s1.host);
    s1.UI.pressA(s1.host); s1.UI.pressA(s1.host); s1.UI.pressB(s1.host); // オンリョウ (2)
    s1.UI.pressB(s1.host); // confirm high (2)
    eq([hostState.soundOn, JSON.parse(storage.map['digivice-dmgz-sound']).soundLv], [true, 2], 'Case A setup: saved high (2)');

    const s2 = bootWithHostMute(storage, hostState);
    s2.UI.resetUi();
    s2.UI.draw(s2.host);
    s2.UI.openSettings(s2.host);
    s2.UI.pressA(s2.host); s2.UI.pressA(s2.host); s2.UI.pressB(s2.host); // open オンリョウ
    const writesBefore = storage.writes.length;
    s2.UI.pressA(s2.host); // preview 中 (1)
    s2.UI.pressA(s2.host); // preview オフ (0)
    eq(s2.UI._state().soundLv, 0, 'Case A: local preview shows soundLv=0 (オフ)');
    eq(s2.getSetSoundCalls(), 0, 'Case A: A preview NEVER calls host.setSoundOn');
    eq(hostState.soundOn, true, 'Case A: persisted host mute state stays true during preview');
    eq(storage.writes.length, writesBefore, 'Case A: A preview writes zero storage');

    // Direct reload mid-preview (no B, no C!)
    const s3 = bootWithHostMute(storage, hostState);
    s3.UI.resetUi();
    s3.UI.draw(s3.host);
    eq([s3.UI._state().soundLv, hostState.soundOn], [2, true], 'Case A: reload mid-preview restores confirmed high (2) & soundOn=true');
    s3.UI.openSettings(s3.host);
    s3.UI.pressA(s3.host); s3.UI.pressA(s3.host); s3.UI.pressB(s3.host);
    eq(s3.UI._state().soundLv, 2, 'Case A: reopened オンリョウ shows confirmed high (2)');
  }

  // Case B: saved off (0, host off) -> open オンリョウ -> preview high (2) & med (1) -> reload WITHOUT B or C -> comes back off (0, host off)
  {
    const storage = createStorage();
    const hostState = { soundOn: true };
    const s1 = bootWithHostMute(storage, hostState);
    s1.UI.openSettings(s1.host);
    s1.UI.pressA(s1.host); s1.UI.pressA(s1.host); s1.UI.pressB(s1.host); // オンリョウ (2)
    s1.UI.pressA(s1.host); // 1
    s1.UI.pressA(s1.host); // 0
    s1.UI.pressB(s1.host); // confirm off (0)
    eq([hostState.soundOn, JSON.parse(storage.map['digivice-dmgz-sound']).soundLv], [false, 0], 'Case B setup: saved off (0)');

    const s2 = bootWithHostMute(storage, hostState);
    s2.UI.resetUi();
    s2.UI.draw(s2.host);
    s2.UI.openSettings(s2.host);
    s2.UI.pressA(s2.host); s2.UI.pressA(s2.host); s2.UI.pressB(s2.host); // open オンリョウ (0)
    const writesBefore = storage.writes.length;
    s2.UI.pressA(s2.host); // preview 大 (2)
    eq(s2.UI._state().soundLv, 2, 'Case B: local preview shows soundLv=2 (大)');
    eq(s2.getSetSoundCalls(), 0, 'Case B: A preview NEVER calls host.setSoundOn');
    eq(hostState.soundOn, false, 'Case B: persisted host mute state stays false during preview');
    eq(storage.writes.length, writesBefore, 'Case B: A preview writes zero storage');

    // Direct reload mid-preview (no B, no C!)
    const s3 = bootWithHostMute(storage, hostState);
    s3.UI.resetUi();
    s3.UI.draw(s3.host);
    eq([s3.UI._state().soundLv, hostState.soundOn], [0, false], 'Case B: reload mid-preview restores confirmed off (0) & soundOn=false');
    s3.UI.openSettings(s3.host);
    s3.UI.pressA(s3.host); s3.UI.pressA(s3.host); s3.UI.pressB(s3.host);
    eq(s3.UI._state().soundLv, 0, 'Case B: reopened オンリョウ shows confirmed off (0)');
  }
}

console.log('\nGodzilla v377 settings persistence test: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);

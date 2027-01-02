#!/usr/bin/env node
/**
 * Digital Monster COLOR Godzilla 70th Edition — js/ui.js main loop & wiring integration tests:
 *  - Verifies frameStep() calls draw(), updateScreen97(), DmgzUI.draw(), and updateIcons()
 *    for dmc-godzilla without early return or falling into 1997/DM20 train branches
 *  - Verifies syncLcdBox() uses edge-to-edge 128x64 (32x16 dots) for dmc-godzilla
 *  - Verifies shared battleFx 4s timer does NOT interrupt Godzilla Quest / Encounter battles
 *  - Verifies DmgzEngine.tick() returns evolved/died and DmgzUI handles view='evo'/'dying'
 *    with proper animation rendering and A/B/C input locks
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
let passed = 0, failed = 0;
function ok(c, m) { if (c) passed++; else { failed++; console.error('  FAIL:', m); } }
function eq(a, b, m) {
  const sa = JSON.stringify(a), sb = JSON.stringify(b);
  ok(sa === sb, m + (sa === sb ? '' : ' (got ' + sa + ', expected ' + sb + ')'));
}

console.log('1) Static wiring assertions on js/ui.js');
{
  const uiSrc = fs.readFileSync(path.join(ROOT, 'js/ui.js'), 'utf8');
  const frameSrc = uiSrc.slice(uiSrc.indexOf('function frameStep()'), uiSrc.indexOf('function stepsStatusHtml()'));
  ok(
    /if \(typeof isDmgz === 'function' && isDmgz\(\) && window\.DmgzUI\) \{\s*window\.DmgzUI\.tickMinigame\(penHost\(\)\);\s*\} else \{/.test(frameSrc),
    'frameStep() invokes DmgzUI.tickMinigame without early return and skips 1997/DM20 train branches'
  );
  ok(
    /if \(view === 'battle' && !is1997Brick\(\) && !\(typeof isDmgz === 'function' && isDmgz\(\)\)\)/.test(frameSrc),
    'shared battleFx timer excludes isDmgz()'
  );
  ok(
    /var fill = fam === 'dm1997' \|\| fam === 'dm20' \|\| fam === 'dmc-godzilla';/.test(uiSrc),
    'syncLcdBox() uses 32x16 full-bleed 128x64 canvas for dmc-godzilla'
  );
}

console.log('2) Live DOM + js/ui.js end-to-end runtime harness for dmc-godzilla');
{
  let fakeNow = 1700000000000;
  let fakePerf = 1000;

  function makeClassList() {
    const set = new Set();
    return {
      add() { for (let i = 0; i < arguments.length; i++) set.add(arguments[i]); },
      remove() { for (let i = 0; i < arguments.length; i++) set.delete(arguments[i]); },
      toggle(k, force) {
        const on = typeof force === 'boolean' ? force : !set.has(k);
        if (on) set.add(k); else set.delete(k);
        return on;
      },
      contains(k) { return set.has(k); }
    };
  }

  function makeCtx() {
    const ops = [];
    const ctx = {
      ops,
      imageSmoothingEnabled: false,
      fillStyle: '#000',
      strokeStyle: '#000',
      lineWidth: 1,
      font: '10px monospace',
      textBaseline: 'top',
      setTransform() {},
      clearRect(x, y, w, h) { ops.push(['clearRect', x, y, w, h]); },
      fillRect(x, y, w, h) { ops.push(['fillRect', x, y, w, h]); },
      strokeRect(x, y, w, h) { ops.push(['strokeRect', x, y, w, h]); },
      fillText(s, x, y) { ops.push(['fillText', s, x, y]); },
      drawImage() { ops.push(['drawImage']); },
      beginPath() {},
      rect() {},
      clip() {},
      ellipse() {},
      arc() {},
      fill() {},
      save() {},
      restore() {},
      translate() {},
      scale() {},
      createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; },
      putImageData() {},
      getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
    };
    return ctx;
  }

  function makeEl(tag, id) {
    const attrs = {};
    const listeners = {};
    const children = [];
    let ctx2d = null;
    const style = {
      _props: {},
      setProperty(k, v) { this._props[k] = v; },
      removeProperty(k) { delete this._props[k]; }
    };
    const el = {
      tagName: String(tag || 'div').toUpperCase(),
      id: id || '',
      className: '',
      classList: makeClassList(),
      style,
      hidden: false,
      width: tag === 'canvas' ? 160 : 0,
      height: tag === 'canvas' ? 96 : 0,
      clientWidth: 400,
      clientHeight: 200,
      naturalWidth: 1334,
      naturalHeight: 926,
      complete: true,
      textContent: '',
      value: '',
      children,
      parentNode: null,
      set innerHTML(v) { children.length = 0; },
      get innerHTML() { return ''; },
      appendChild(ch) { ch.parentNode = el; children.push(ch); return ch; },
      removeChild(ch) {
        const idx = children.indexOf(ch);
        if (idx >= 0) children.splice(idx, 1);
        ch.parentNode = null;
        return ch;
      },
      setAttribute(k, v) { attrs[k] = String(v); },
      getAttribute(k) { return (k in attrs) ? attrs[k] : null; },
      removeAttribute(k) { delete attrs[k]; },
      addEventListener(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); },
      dispatch(ev, arg) {
        const list = listeners[ev] || [];
        for (const fn of list) fn(arg || { preventDefault() {}, target: el });
      },
      getContext() {
        if (!ctx2d) ctx2d = makeCtx();
        return ctx2d;
      },
      getBoundingClientRect() {
        if (id === 'device') return { left: 0, top: 0, width: 667, height: 463 };
        if (id === 'lcd-window') return { left: 80, top: 186, width: 207, height: 103.5 };
        if (id === 'screen') return { left: 88, top: 190, width: 192, height: 96 };
        return { left: 0, top: 0, width: 100, height: 100 };
      },
      querySelector(sel) {
        if (sel === 'canvas') return children.find((c) => c.tagName === 'CANVAS') || null;
        if (sel === '.icon97') return children.find((c) => c.className === 'icon97') || null;
        if (sel === '.icon-art') return children.find((c) => String(c.className).indexOf('icon-art') >= 0) || null;
        return null;
      },
      querySelectorAll(sel) {
        if (sel === '[data-egg-device]') return children.filter((c) => c.getAttribute('data-egg-device') != null);
        if (sel === '[data-egg]') return children.filter((c) => c.getAttribute('data-egg') != null);
        return [];
      }
    };
    return el;
  }

  const byId = {};
  function regEl(tag, id) {
    const e = makeEl(tag, id);
    byId[id] = e;
    return e;
  }

  const deviceEl = regEl('div', 'device');
  const screen97El = regEl('div', 'screen97');
  screen97El.hidden = true;
  screen97El.appendChild(makeEl('canvas', 'screen97-cv'));
  regEl('img', 'shell-art');
  const lcdWin = regEl('div', 'lcd-window');
  const screenEl = regEl('canvas', 'screen');
  lcdWin.appendChild(screenEl);
  regEl('div', 'stage');
  regEl('button', 'btn-a');
  regEl('button', 'btn-b');
  regEl('button', 'btn-c');
  regEl('div', 'btn-reset');
  regEl('button', 'extra-btn');
  regEl('div', 'banner');
  regEl('div', 'overlay-egg');
  const eggDevBar = regEl('div', 'egg-device-bar');
  for (const dev of ['dm1997', 'dm20', 'dmc-godzilla']) {
    const b = makeEl('button', '');
    b.setAttribute('data-egg-device', dev);
    eggDevBar.appendChild(b);
  }
  regEl('p', 'egg-picker-desc');
  const eggRow = regEl('div', 'egg-row');
  regEl('button', 'egg-cancel');
  for (const id of ['overlay-extra', 'overlay-settings', 'overlay-help', 'overlay-export', 'overlay-import', 'overlay-install',
    'btn-settings', 'btn-help', 'btn-export', 'btn-import', 'btn-newgame', 'btn-install', 'btn-pvp', 'btn-sound',
    'speed', 'speed-debug', 'app-version', 'btn-sw-update', 'copy-export', 'do-import', 'start-scan', 'stop-scan',
    'export-code', 'import-code', 'qrbox', 'scan', 'steps-settings', 'pendulum-chamber', 'btn-shake-fallback',
    'rotate-hint', 'jogress-box']) {
    regEl('div', id);
  }

  const faceIcons = [];
  for (const name of ['STATUS', 'FEED', 'TRAIN', 'BATTLE', 'CONNECT', 'COLOSSEUM', 'ALBUM', 'FLUSH', 'LIGHT', 'MEDIC', 'CALL']) {
    const ic = regEl('div', 'icon-' + name);
    ic.className = 'face-icon';
    ic.setAttribute('data-icon', name);
    faceIcons.push(ic);
  }

  const docListeners = {};
  const winListeners = {};
  let rafQueue = [];
  const lsStore = new Map();
  const docEl = makeEl('html', 'html');
  docEl.classList.add('booting');

  const FakeDate = function () {
    return new Date(fakeNow);
  };
  FakeDate.now = () => fakeNow;
  FakeDate.parse = Date.parse;
  FakeDate.UTC = Date.UTC;
  FakeDate.prototype = Date.prototype;

  const sandbox = {
    console,
    Math,
    JSON,
    Object,
    Array,
    Number,
    String,
    Boolean,
    RegExp,
    Error,
    Uint8Array,
    Uint8ClampedArray,
    ArrayBuffer,
    TextEncoder,
    TextDecoder,
    URLSearchParams,
    Date: FakeDate,
    performance: { now: () => fakePerf },
    setTimeout(fn) { return 1; },
    clearTimeout() {},
    setInterval() { return 1; },
    clearInterval() {},
    requestAnimationFrame(fn) { rafQueue.push(fn); return rafQueue.length; },
    cancelAnimationFrame() {},
    localStorage: {
      getItem: (k) => (lsStore.has(k) ? lsStore.get(k) : null),
      setItem: (k, v) => { lsStore.set(k, String(v)); },
      removeItem: (k) => { lsStore.delete(k); }
    },
    location: { search: '', hash: '', href: 'http://localhost/' },
    navigator: {},
    confirm: () => true,
    devicePixelRatio: 1,
    innerWidth: 667,
    innerHeight: 463,
    addEventListener(ev, fn) { (winListeners[ev] = winListeners[ev] || []).push(fn); },
    Image: function () {
      const im = { naturalWidth: 96, naturalHeight: 96, complete: true };
      Object.defineProperty(im, 'src', {
        set(v) { im._src = v; if (typeof im.onload === 'function') im.onload(); },
        get() { return im._src || ''; }
      });
      return im;
    },
    document: {
      documentElement: docEl,
      visibilityState: 'visible',
      getElementById: (id) => byId[id] || null,
      createElement: (tag) => makeEl(tag, ''),
      querySelector: (sel) => (sel === '.rotate-hint' ? byId['rotate-hint'] : null),
      querySelectorAll(sel) {
        if (sel === '.face-icon') return faceIcons;
        if (sel === '.overlay') return [byId['overlay-egg'], byId['overlay-extra'], byId['overlay-settings'], byId['overlay-help'], byId['overlay-export'], byId['overlay-import'], byId['overlay-install']].filter(Boolean);
        return [];
      },
      addEventListener(ev, fn) { (docListeners[ev] = docListeners[ev] || []).push(fn); }
    }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;

  const ctx = vm.createContext(sandbox);
  const scripts = [
    'vendor/lz-string.min.js',
    'js/evolution-data.js',
    'js/evolution.js',
    'js/sprites.js',
    'js/sprites-pack.js',
    'js/items.js',
    'js/attack-dots.js',
    'js/lcd-kana.js',
    'js/save.js',
    'js/devices/dm1997/data.js',
    'js/devices/dm1997/profiles.js',
    'js/devices/dm1997/engine.js',
    'js/devices/dm1997/battle.js',
    'js/devices/dm20/data.js',
    'js/devices/dm20/profiles.js',
    'js/devices/dm20/engine.js',
    'js/devices/dm20/battle.js',
    'js/devices/dm20/slots.js',
    'js/devices/dm20/colosseum.js',
    'js/devices/dm20/status-jp.js',
    'js/battle.js',
    'js/devices/registry.js',
    'js/clock-hold.js',
    'js/lights-off.js',
    'js/devices/dmc-godzilla/data.js',
    'js/devices/dmc-godzilla/sprites.js',
    'js/devices/dmc-godzilla/engine.js',
    'js/devices/dmc-godzilla/profiles.js',
    'js/devices/dmc-godzilla/ui.js',
    'js/devices/dm20/ui.js',
    'js/engine.js',
    'js/ui.js'
  ];
  for (const rel of scripts) {
    const code = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    vm.runInContext(code, ctx, { filename: rel });
  }

  function stepFrame(dtMs) {
    if (dtMs) { fakeNow += dtMs; fakePerf += dtMs; }
    const q = rafQueue;
    rafQueue = [];
    for (const fn of q) fn(fakePerf);
  }

  // Spy on DmgzUI.draw to count real render invocations from js/ui.js frameStep()
  let dmgzDrawCalls = 0;
  let lastDrawView = null;
  const origDraw = sandbox.DmgzUI.draw;
  sandbox.DmgzUI.draw = function (host) {
    dmgzDrawCalls++;
    lastDrawView = host && host.view;
    return origDraw.call(this, host);
  };

  // Boot DOMContentLoaded
  (docListeners.DOMContentLoaded || []).forEach((fn) => fn());
  ok(byId['overlay-egg'].classList.contains('show'), 'initial boot opens egg picker overlay');

  // Switch egg picker to dmc-godzilla tab and pick WARGREYMON COLOR egg
  const gzTab = eggDevBar.querySelectorAll('[data-egg-device]').find((b) => b.getAttribute('data-egg-device') === 'dmc-godzilla');
  ok(!!gzTab, 'Godzilla tab button present in egg-device-bar');
  gzTab.dispatch('click');
  const gzCards = eggRow.querySelectorAll('[data-egg]');
  eq(gzCards.length, 2, 'Godzilla tab displays 2 shell cards');
  gzCards[0].dispatch('click');

  ok(!byId['overlay-egg'].classList.contains('show'), 'egg overlay closes after picking Godzilla egg');
  eq(sandbox.VpetDebug.family(), 'dmc-godzilla', 'active state family is dmc-godzilla');
  eq(deviceEl.getAttribute('data-model'), 'dmc-godzilla', 'device data-model set to dmc-godzilla');

  // Run one frame -> MUST execute draw(), updateScreen97(), DmgzUI.draw(), updateIcons()
  dmgzDrawCalls = 0;
  stepFrame(16);
  ok(dmgzDrawCalls >= 1, 'frameStep() reaches draw() and calls DmgzUI.draw()');
  eq(lastDrawView, 'play', 'initial draw renders play view');
  eq([screenEl.width, screenEl.height], [128, 64], 'Godzilla LCD canvas synced to 128x64 (32x16 dots)');
  ok(!screen97El.hidden, '#screen97 COLOR glass backdrop is visible');
  ok(/^dmgz-dmgz_bg_lv1_/.test(screen97El.getAttribute('data-ver') || ''), '#screen97 data-ver bound to Godzilla Lv1 G-Cell background');

  // Egg B -> clock -> B -> play
  byId['btn-b'].dispatch('click');
  stepFrame(16);
  eq(sandbox.VpetDebug.viewName(), 'clock', 'pressing B on Godzilla egg opens clock');
  byId['btn-b'].dispatch('click');
  stepFrame(16);
  eq(sandbox.VpetDebug.viewName(), 'play', 'pressing B on clock returns to play');

  // Advance 8.5s -> egg hatches to dmgz_botamon and enters view='evo'!
  stepFrame(8500);
  eq(sandbox.VpetDebug.viewName(), 'evo', '8s egg hatch sets evolved=true and enters view=evo');
  eq(lastDrawView, 'evo', 'DmgzUI.draw() renders evo animation');

  // Keys A/B/C during view='evo' MUST be locked
  byId['btn-a'].dispatch('click');
  byId['btn-b'].dispatch('click');
  byId['btn-c'].dispatch('click');
  stepFrame(16);
  eq(sandbox.VpetDebug.viewName(), 'evo', 'A/B/C presses do not interrupt view=evo');
  eq(sandbox.VpetDebug.uiState().sel, -1, 'sel stays -1 during view=evo');

  // v381: Godzilla egg hatch lasts 13 x 500ms beats (6500ms) matching DM1997 (buttons locked throughout)
  for (let i = 0; i < 9; i++) stepFrame(500);
  eq(sandbox.VpetDebug.viewName(), 'evo', 'egg hatch stays in view=evo after 9 beats (4500ms)');
  byId['btn-a'].dispatch('click');
  byId['btn-b'].dispatch('click');
  byId['btn-c'].dispatch('click');
  stepFrame(16);
  eq(sandbox.VpetDebug.viewName(), 'evo', 'A/B/C stay locked during extended hatch beats 9..12');
  for (let i = 0; i < 3; i++) stepFrame(500);
  eq(sandbox.VpetDebug.viewName(), 'evo', 'egg hatch still in view=evo on beat 12 (6000ms)');
  stepFrame(500);
  eq(sandbox.VpetDebug.viewName(), 'play', 'egg hatch completes cleanly back to play on beat 13 (6500ms)');

  // A/B/C interaction on live monster + icon highlight via updateIcons()
  byId['btn-a'].dispatch('click');
  stepFrame(16);
  eq(sandbox.VpetDebug.uiState().sel, 0, 'pressing A selects icon 0 (STATUS)');
  ok(byId['icon-STATUS'].classList.contains('on'), 'updateIcons() lights STATUS icon');

  byId['btn-b'].dispatch('click');
  stepFrame(16);
  eq(sandbox.VpetDebug.viewName(), 'status', 'pressing B on STATUS opens status view');
  byId['btn-a'].dispatch('click');
  stepFrame(16);
  eq(sandbox.DmgzUI._state().statusPage, 1, 'pressing A in status advances page');
  byId['btn-c'].dispatch('click');
  stepFrame(16);
  eq(sandbox.VpetDebug.viewName(), 'play', 'pressing C returns to play');
  eq(sandbox.VpetDebug.uiState().sel, -1, 'pressing C clears icon selection');

  // Quest Battle must NOT be killed after 4s by shared battleFx timer!
  // Promote live state to Rookie (dmgz_agumon) so Quest battle is eligible
  const savedRaw = JSON.parse(lsStore.get('digivice-save-v1'));
  sandbox.DmgzEngine.enterForm(savedRaw, 'dmgz_agumon', false);
  savedRaw.lastReal = fakeNow;
  sandbox.SaveIO.saveLocal(savedRaw);
  // Apply via renderView hook directly onto live state
  sandbox.VpetDebug.renderView('play', { state: { mon: 'dmgz_agumon', stage: 'III', dp: 30, dpMax: 30 } });
  // Select BATTLE (index 3) and confirm twice (battleMenu -> Quest Area 1)
  for (let k = 0; k < 4; k++) byId['btn-a'].dispatch('click');
  stepFrame(16);
  ok(byId['icon-BATTLE'].classList.contains('on'), 'BATTLE icon highlighted at sel=3');
  byId['btn-b'].dispatch('click');
  stepFrame(16);
  eq(sandbox.VpetDebug.viewName(), 'battleMenu', 'pressing B on BATTLE opens battle mode menu (クエスト/ツウシン)');
  byId['btn-b'].dispatch('click');
  stepFrame(16);
  eq(sandbox.VpetDebug.viewName(), 'battleMenu', 'confirming クエスト opens Quest Area menu');
  byId['btn-b'].dispatch('click');
  stepFrame(16);
  eq(sandbox.VpetDebug.viewName(), 'battle', 'confirming Quest Area 1 enters view=battle');
  ok(sandbox.DmgzUI._state().battle.on, 'DmgzUI battle state active');

  // Step 12 x 500ms = 6000ms (> 4000ms shared battleFx timeout!)
  // During charge phase (2.2s) and clash phase, view MUST stay 'battle'
  for (let b = 0; b < 11; b++) stepFrame(500);
  eq(sandbox.VpetDebug.viewName(), 'battle', 'Quest battle is NOT interrupted after 5.5s by shared battleFx timer');
  ok(sandbox.DmgzUI._state().battle.on, 'Godzilla battle still active after >4s');

  // Verify live death flow: DmgzEngine.tick() reports died=true -> view='dying' -> key lock -> view='grave'
  // Use explicit daytime clock (09:00) so sleep-pause (v372) does not pause the 6h awake injury timer
  const stDeath = sandbox.DmgzEngine.defaultState('dmgz_egg_black', { now: fakeNow });
  sandbox.DmgzEngine.enterForm(stDeath, 'dmgz_agumon', false);
  stDeath.clockOffset = 9 * 3600;
  stDeath.injured = true;
  stDeath.dmgz.injuredSince = stDeath.gameTime;
  const rDie = sandbox.DmgzEngine.tick(stDeath, fakeNow + 6 * 3600 * 1000 + 60000);
  ok(rDie.died === true && stDeath.dead === true, 'DmgzEngine.tick() reports died=true on death');

  // Exercise live js/ui.js death transition (play -> dying -> locked A/B/C -> grave)
  sandbox.DmgzUI._state().battle.on = false;
  sandbox.VpetDebug.renderView('play', { state: { injured: true, evoDueAt: 99999, clockOffset: 9 * 3600 } });
  // First short frame establishes injuredSince; then 6h + 2m triggers died=true -> startDyingFx() -> view='dying'
  stepFrame(60000);
  stepFrame(6 * 3600 * 1000 + 60000);
  eq(sandbox.VpetDebug.viewName(), 'dying', 'simTickNow() died=true enters view=dying');
  eq(lastDrawView, 'dying', 'DmgzUI.draw() renders dying animation');
  byId['btn-a'].dispatch('click');
  byId['btn-b'].dispatch('click');
  byId['btn-c'].dispatch('click');
  stepFrame(16);
  eq(sandbox.VpetDebug.viewName(), 'dying', 'A/B/C presses do not interrupt view=dying');
  for (let d = 0; d < 7; d++) stepFrame(500);
  eq(sandbox.VpetDebug.viewName(), 'grave', 'view=dying transitions cleanly to view=grave');
}

console.log('\nGodzilla UI wiring test: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);

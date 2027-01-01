#!/usr/bin/env node
// v349: every Godzilla menu/overlay draws directly on the COLOR background, without a white wash.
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

function isLightPanel(o) {
  // Covers full-screen washes and large panels behind menu text; individual glyphs are single dots.
  if (o.w * o.h < 128 * 64 / 8) return false;
  const c = o.color;
  if (c === 'white' || c === 'transparent') return c === 'white';
  let m = c.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)$/);
  let rgb;
  if (m) rgb = [+m[1], +m[2], +m[3]];
  else if ((m = c.match(/^#([0-9a-f]{6})(?:[0-9a-f]{2})?$/i))) rgb = [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16));
  else if ((m = c.match(/^#([0-9a-f]{3})$/i))) rgb = m[1].split('').map(x => parseInt(x + x, 16));
  else return false;
  return rgb.every(v => v >= 200);
}

let count = 0;
function check(h, label) {
  h.ops.length = 0; h.cleared = 0;
  UI.draw(h);
  count++;
  const bad = h.ops.filter(isLightPanel);
  ok(bad.length === 0, label + ' has no white wash' + (bad.length ? ' ' + JSON.stringify(bad) : ''));
  ok(h.cleared > 0, label + ' clears the glass so the COLOR background shows through');
}

for (const view of ['clock', 'food', 'lightMenu', 'battleMenu', 'status']) {
  const h = makeHost();
  h.setView(view);
  for (let i = 0; i < 3; i++) {
    check(h, view + ' selection ' + i);
    UI.pressA(h);
    if (h.view !== view) break;
  }
}
{
  const h = makeHost();
  h.setView('clock');
  UI.maybeChord(h, true, true);
  ok(UI._state().clockSet.on, 'clock SET mode opened');
  check(h, 'clock SET');
}
{
  const h = makeHost();
  UI.openSettings(h);
  check(h, 'settings page 1');
  UI.pressA(h); UI.pressA(h); UI.pressA(h);
  ok(UI._state().settingsSel === 3, 'settings page 2 opened');
  check(h, 'settings page 2 (デンゲン)');
}
for (const [i, sub] of [[0, 'bg'], [1, 'bright'], [2, 'sound']]) {
  const h = makeHost();
  UI.openSettings(h);
  for (let k = 0; k < i; k++) UI.pressA(h);
  UI.pressB(h);
  ok(UI._state().settingsSub === sub, 'settings sub-view ' + sub + ' opened');
  check(h, 'settings ' + sub);
}
{
  const h = makeHost();
  UI.startTraining(h);
  ok(UI._state().train.on && UI._state().train.phase === 'p1_intro', 'training entry opened');
  check(h, 'training entry');
}
{
  const h = makeHost();
  h.setView('play');
  h.state.dmgz.coldMode = true;
  check(h, 'cold mode label overlay');
  ok(h.ops.some(o => o.color === '#e6f3f7') && !h.ops.some(o => o.color === '#104878'), 'cold mode draws official refrigerator with no コールド text or blue wash');
}

const ui = fs.readFileSync(path.join(ROOT, 'js/devices/dmc-godzilla/ui.js'), 'utf8');
ok(!/fillMenuWash|WASH_BG/.test(ui), 'no wash helper remains in dmc-godzilla UI');

console.log('Godzilla menu no-wash test (' + count + ' screens): ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);

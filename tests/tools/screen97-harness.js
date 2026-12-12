'use strict';
// v186: run ui.js's updateScreen97() against stub elements and a recording 2D context.
const fs = require('fs');
const path = require('path');
const ui = fs.readFileSync(path.join(__dirname, '../../js/ui.js'), 'utf8');
const SRC = ui.match(/function updateScreen97\(\) \{[\s\S]*?\n  \}/)[0];
const BOXM = ui.match(/var SCREEN97_BOX = (\{[^}]*\});/)[1];
// v189: the glass constant (the flat bezel colour; no rim, no radius any more)
const GLASSM = ui.match(/var BEZEL97 = [^\n]*/)[0];
// opt: { dpr, dev: rect, can: rect, win: rect, fitWin: {w,h}, onSizeLcd(env), ver }
function run(opt) {
  const calls = [];
  const g = { setTransform() {}, clearRect() {}, fillRect(x, y, w, h) { calls.push(['fill', this.fillStyle, x, y, w, h]); }, drawImage() { calls.push(['img'].concat([].slice.call(arguments))); },
    fill() { calls.push(['pathfill', this.fillStyle]); }, clip() { calls.push(['clip']); }, beginPath() { calls.push(['begin']); }, rect(x, y, w, h) { calls.push(['rect', x, y, w, h]); }, save() { calls.push(['save']); }, restore() { calls.push(['restore']); } };
  const cv = { width: 0, height: 0, getContext: () => g };
  const attrs = {};
  const box = { hidden: true, style: {}, querySelector: () => cv, setAttribute: (k, v) => { attrs[k] = v; } };
  const img = { naturalWidth: 96, naturalHeight: 96 };
  const env = { opt, sizeLcd: 0 };
  const els = {
    screen97: box,
    screen: { getBoundingClientRect: () => opt.can },
    device: { getBoundingClientRect: () => opt.dev },
    'lcd-window': { getBoundingClientRect: () => opt.win || { width: opt.fitWin.w, height: opt.fitWin.h } }
  };
  // eslint-disable-next-line no-new-func
  const f = new Function('els', 'img', 'env', 'calls', 'var lastScreen97Key = ""; var screen97Busy = false; var LCD_H = 64; var BG97_CROP = { y: 24 / 96, h: 48 / 96 };' +
    'var SCREEN97_BOX = ' + BOXM + ';' + GLASSM + ';' +
    'function roundRectPath(g, x, y, w, h, r) { calls.push(["rr", x, y, w, h, r]); }' +
    'var lcdFit = { winW: env.opt.fitWin.w, winH: env.opt.fitWin.h }; var window = { devicePixelRatio: env.opt.dpr };' +
    'function $(id) { return els[id]; } function is1997Brick() { return true; } function colorGlass() { return true; } function dm20EggKindForBg() { return null; } function dm20BgImage() { return null; } var PAPER = "#c6cbb8"; function backdropVersion() { return env.opt.ver || 1; }' +
    'function bg97TimeOfDay() { return "day"; } function bg97Image() { return { img: img }; } function card97Canvas() { return null; }' +
    'function lcdFitStale() { var r = els["lcd-window"].getBoundingClientRect(); return Math.abs(r.width - lcdFit.winW) > 0.5 || Math.abs(r.height - lcdFit.winH) > 0.5; }' +
    'function sizeLcd() { env.sizeLcd++; if (env.opt.onSizeLcd) env.opt.onSizeLcd(env); var r = els["lcd-window"].getBoundingClientRect(); lcdFit = { winW: r.width, winH: r.height }; }' +
    SRC + '; return updateScreen97;')(els, img, env, calls);
  f();
  return { calls, cv, box, attrs, img, env, BOX: JSON.parse(BOXM.replace(/(\w+):/g, '"$1":')) };
}
module.exports = { run, SRC };

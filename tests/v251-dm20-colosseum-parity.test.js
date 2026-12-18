/* v251: DM20 Colosseum Single & Tag hardware parity + integer 0.012 dot/ms shots + つづき/さいしょ. */
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } }
function eq(a, b, m) { ok(JSON.stringify(a) === JSON.stringify(b), m + ' (got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b) + ')'); }

global.window = global;
const K = require(path.join(root, 'js/lcd-kana.js'));
const UI = require(path.join(root, 'js/devices/dm20/ui.js'));

// 1. Kana glyph さ and つづき / さいしょ menu
ok(K.has('さ') && K.has('い') && K.has('し') && K.has('ょ'), 'さいしょ kana glyphs exist');
ok(5 + K.kanaDots('さいしょ') <= 32, 'さいしょ fits on 32-dot LCD after arrow');
const uiSrc = fs.readFileSync(path.join(root, 'js/ui.js'), 'utf8');
ok(uiSrc.includes("if (dm20ColoStep === 'mode') return ['CONT', 'START'];"), 'Colosseum mode menu lists CONT (つづき) before START (さいしょ)');
ok(uiSrc.includes("START: 'さいしょ', CONT: 'つづき'"), 'DM20_JP maps START to さいしょ');

// 2. Host helper for drawBattle / drawCharge
const DOT = 4;
function host(extra) {
  const calls = [];
  let hpFills = 0;
  const ctx = {
    fillStyle: '',
    fillRect(x, y, w, h) { calls.push({ k: 'rect', x: x / DOT, y: y / DOT, w: w / DOT, h: h / DOT }); },
    save() {}, restore() {},
    beginPath() {}, rect() {}, clip() {},
    moveTo() {}, lineTo() {}, closePath() {},
    fill() { hpFills++; }, stroke() {}
  };
  const h = Object.assign({
    DOT, MON: 1, ITEM: 1, INK: '#000', ctx,
    fx: (d) => d * DOT, fy: (d) => d * DOT,
    blitMon: (id, x, y, s, fr, flip) => calls.push({ k: 'mon', id, x: x / DOT, y: y / DOT, fr, flip: !!flip }),
    blitItem: (n, x, y, s, flip) => calls.push({ k: 'item', n, x: x / DOT, y: y / DOT, flip: !!flip }),
    drawDots: (rows) => calls.push({ k: 'dots', len: rows.length }),
    drawBang: () => calls.push({ k: 'bang' }),
    drawPowerBar: () => calls.push({ k: 'bar' }),
    items: () => ({ drawNumber() { calls.push({ k: 'num' }); } }),
    animTick: () => 0, lcdBg() {},
    attackItem: (m, v) => 'atk_' + v,
    state: { mon: 'greymon', strength: 4 }, train: {}, charge: {}, battleFx: {}
  }, extra || {});
  h.calls = calls;
  // v253: HP bar is the hardware framed bar drawn with fillRect (frame rows 12..15).
  h.getHpFills = () => hpFills + calls.filter((c) => c.k === 'rect' && c.y >= 12).length;
  return h;
}

// 3. BATTLE banner before charge when bannerUntil is set
{
  const h = host({ charge: { on: true, tag: false, phase: 'ready', bannerUntil: Date.now() + 1000 } });
  UI.drawCharge(h);
  ok(h.calls.some((c) => c.k === 'dots' && c.len === 16), 'Colosseum shows 16-row BATTLE banner when bannerUntil active');
  eq(h.calls.filter((c) => c.k === 'mon').length, 0, 'no Digimon drawn over BATTLE banner');
}

// 4. Battle shot movement: strictly integer LCD dots across 0..999 ms (12 dots / 1000 ms = 0.012 dot/ms)
const log = [
  { side: 'self', dmg: 2, hit: true, selfHp: 10, foeHp: 8 },
  { side: 'foe', dmg: 2, hit: false, selfHp: 10, foeHp: 8 }
];
const outCols = new Set();
for (let ms = 0; ms < 1000; ms += 40) {
  const h = host({ battleFx: { ms, tag: false, log, hpMax: 10, foe: 'devimon', result: 'win' } });
  UI.drawBattle(h);
  const shots = h.calls.filter((c) => c.k === 'item');
  ok(shots.length === 1 && Number.isInteger(shots[0].x), 'outgoing ms=' + ms + ' shot on integer LCD dot');
  eq(h.getHpFills(), 0, 'outgoing ms=' + ms + ' has no HP bar');
  outCols.add(shots[0].x);
}
ok(outCols.size >= 10, 'outgoing shot steps dot-by-dot across >=10 distinct integer LCD columns (got ' + outCols.size + ')');

// 5. Incoming phase (1000..1999 ms): defender on left (x=0), incoming shot from right, no HP bar
{
  const h = host({ battleFx: { ms: 1500, tag: false, log, hpMax: 10, foe: 'devimon', result: 'win' } });
  UI.drawBattle(h);
  const ms = h.calls.filter((c) => c.k === 'mon');
  eq(ms.map((m) => [m.id, m.x, m.flip]), [['devimon', 0, true]], 'incoming: foe on left facing right');
  const shots = h.calls.filter((c) => c.k === 'item');
  ok(shots.length === 1 && Number.isInteger(shots[0].x), 'incoming shot on integer LCD dot');
  eq(h.getHpFills(), 0, 'incoming has no HP bar');
}

// 6. Impact phase (2000..2999 ms): hit burst + hurt + bottom red HP bar, no floating damage number
{
  const h = host({ battleFx: { ms: 2350, tag: false, log, hpMax: 10, foe: 'devimon', result: 'win' } });
  UI.drawBattle(h);
  ok(h.calls.some((c) => c.k === 'item' && c.n === 'hit'), 'impact draws hit burst');
  ok(h.calls.some((c) => c.k === 'mon' && c.id === 'devimon' && c.fr === 'hurt'), 'impact draws defender hurt');
  ok(h.getHpFills() > 0, 'impact draws bottom HP bar segments');
  eq(h.calls.filter((c) => c.k === 'num').length, 0, 'no invented floating damage number');
}

// 7. Win celebration (after all steps): Single centered at x=8; Tag both at x=0 and x=16
{
  const hs = host({ battleFx: { ms: 6500, tag: false, log, hpMax: 10, foe: 'devimon', result: 'win' } });
  UI.drawBattle(hs);
  eq(hs.calls.filter((c) => c.k === 'mon').map((m) => [m.id, m.x, m.fr]), [['greymon', 8, 'happy']], 'single win centered at x=8');

  const ht = host({ battleFx: { ms: 6500, tag: true, log, hpMax: 30, foe: 'devimon', partner: 'garurumon', foePartner: 'meramon', result: 'win' } });
  UI.drawBattle(ht);
  eq(ht.calls.filter((c) => c.k === 'mon').map((m) => [m.id, m.x, m.fr]), [['greymon', 0, 'happy'], ['garurumon', 16, 'happy']], 'tag win shows both partners happy');
}

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

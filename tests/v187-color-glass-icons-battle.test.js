#!/usr/bin/env node
/**
 * v187 (Eric t242, two Digital Monster COLOR photos):
 *  1. an unselected 1997 icon = the same dark glyph, semi-transparent (0.32);
 *     selected solid; CALL blinks; DM20 untouched.
 *  2. the 1997 cursor stays on BATTLE after a fight and the 60 s idle count
 *     starts when the fight ends (it used to be cleared at once).
 *  3. the glass is the COLOR's: a square that shows exactly the 96x96
 *     picture (dots = rows 24-71), integer-fit margins covered by the picture's edge pixels (t275).
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const ui = read('js/ui.js'), css = read('css/style.css'), sw = read('sw.js'), html = read('index.html');
const reg = read('js/devices/registry.js');
let passed = 0, failed = 0;
function ok(c, m) { if (c) passed++; else { failed++; console.log('  FAIL  ' + m); } }
function eq(a, b, m) { ok(a === b, m + ' (got ' + JSON.stringify(a) + ', expected ' + JSON.stringify(b) + ')'); }
function near(a, b, tol, m) { ok(Math.abs(a - b) <= tol, m + ' (got ' + a + ', expected ' + b + ' ± ' + tol + ')'); }
function fnSrc(name) { const m = ui.match(new RegExp('function ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n  \\}')); return m ? m[0] : ''; }

console.log('1) icons: dark and translucent when not selected');
{
  const off = +(css.match(/--icon97-off: ([0-9.]+);/) || [])[1];
  ok(off >= 0.3 && off <= 0.45, 'unselected opacity in Eric\'s 0.3-0.45 (got ' + off + ')');
  ok(/\.face-icon \.icon97 \{[\s\S]*?opacity: var\(--icon97-off\);\s*filter: none;/.test(css), 'unselected = the same dark glyph (no invert), translucent');
  ok(!/\.icon97[^}]*invert/.test(css), 'no inverted pale ghost left');
  ok(/\.face-icon\.glyph97\.on \.icon97 \{ opacity: 1; \}/.test(css), 'selected = solid');
  ok(/\.face-icon\.glyph97\.call-blink \.icon97 \{ opacity: 1; animation: none; \}/.test(css), 'CALL steady full ink while a call is active (v202)');
  ok(!/@keyframes glyph97blink/.test(css), 'CALL no longer blinks');
  ok(/\.face-icon \.icon-art img \{[\s\S]*?opacity: 0\.22;\s*filter: grayscale\(1\);/.test(css) && /\.face-icon\.has-art\.on \.icon-art img \{ opacity: 0\.92; \}/.test(css), 'DM20 / other icon art untouched');
  ok(/renderGlyph97\(!!\(dev && dev\.family === 'dm1997'\), !!\(L && L\.glyphFull\)\);/.test(ui), 'glyphs only on the 1997 shells');
  // renderGlyph97 re-applies the box every call (device switch / relayout)
  const src = fnSrc('renderGlyph97');
  const els = ['STATUS', 'TRAIN', 'CALL'].map((id) => {
    const kids = []; const cls = new Set();
    const el = { id, kids, cls, getAttribute: () => id, querySelector: () => kids[0] || null, classList: { add: (c) => cls.add(c), remove: (c) => cls.delete(c) } };
    el.appendChild = (k) => { k.parentNode = { removeChild: (x) => kids.splice(kids.indexOf(x), 1) }; kids.push(k); };
    return el;
  });
  // eslint-disable-next-line no-new-func
  const run = new Function('els', 'var GLYPH97 = { STATUS: [8.9, 10.97, 81.97, 77.08], TRAIN: [12.23, 11.36, 77.09, 77.42], CALL: [7.2, 13.3, 83.09, 71.87] };' +
    'var document = { querySelectorAll: function () { return els; }, createElement: function () { return { style: {} }; } }; function assetUrl(p) { return p; }' + src + '; return renderGlyph97;')(els);
  run(true, false);
  eq(els[1].kids[0].style.left, '12.23%', 'printed layout: ink box inside the slot');
  run(true, true);
  eq(els[1].kids[0].style.left + els[1].kids[0].style.width, '0%100%', 'COLOR layout: slot = ink box, re-applied on the next call');
  ok(els.every((e) => e.cls.has('glyph97')), 'glyph97 class set');
  run(false, false);
  ok(els.every((e) => !e.kids.length && !e.cls.has('glyph97')), 'leaving the 1997 brick removes the glyphs');
  // updateIcons drives .on from sel on every draw
  const m = fnSrc('updateIcons');
  ok(/el\.classList\.toggle\('on', lit\);/.test(m) && /draw[\s\S]{0,80}updateIcons\(\);/.test(ui), 'every draw refreshes .on (redraws, device switches)');
}

console.log('2) after a fight: BATTLE stays lit, idle count from the end of the fight');
{
  const helper = fnSrc('battleOverToPlay');
  ok(!!helper, 'battleOverToPlay exists');
  const mk = (is97, selIn, lastKeyIn) => {
    // eslint-disable-next-line no-new-func
    return new Function('is97', 'selIn', 'lastIn',
      'var linkBattleDone = false, linkResultWon = true; function clearLinkEndTimer() {} var sel = selIn, lastKeyAt = lastIn, view = "battle", battleFx = { active: true, recorded: true, result: "win" }, state = {}, linkWaitMsg = "", poses = [];' +
      'function is1997Brick() { return is97; } function selectable() { return ["STATUS", "FEED", "TRAIN", "BATTLE", "FLUSH", "LIGHT", "MEDIC"]; }' +
      'function playPose(n) { poses.push(n); } function normalizeBattleResult(r) { return r; } function persist() {}' +
      'function toast() {} function resetLinkState() {} var window = { Engine: { recordBattle: function () {} }, LinkRoom: { close: function () {} } };' +
      helper + fnSrc('finishBattleFx') + fnSrc('finishLinkToPlay') +
      'return { solo: function () { finishBattleFx(); return { sel: sel, last: lastKeyAt, view: view }; }, link: function () { view = "link"; finishLinkToPlay(true); return { sel: sel, last: lastKeyAt, view: view }; } };')(is97, selIn, lastKeyIn);
  };
  const t0 = Date.now() - 90000; // last key 90 s ago (link wait + 27.5 s fight)
  let r = mk(true, 3, t0).solo();
  eq(r.sel, 3, 'single 1997 battle: BATTLE still selected');
  ok(Date.now() - r.last < 1000, 'single 1997 battle: idle count restarts at the end');
  r = mk(true, -1, t0).link();
  eq(r.sel, 3, 'link battle (sel cleared at the start): BATTLE lit again at the end');
  ok(Date.now() - r.last < 1000, 'link battle: idle count restarts at the end');
  eq(r.view, 'play', 'link battle: back on the main screen');
  r = mk(false, -1, t0).link();
  eq(r.sel, -1, 'DM20 link end unchanged (no icon)');
  r = mk(false, 3, t0).solo();
  eq(r.sel, 3, 'DM20 solo end unchanged (keeps its icon)');
  // the 60 s rule itself is unchanged, so 60 s after the end the icon goes out
  ok(/if \(!anyOverlay\(\) && sel >= 0 && view === 'play' && Date\.now\(\) - lastKeyAt > 60000\) sel = -1;/.test(ui), '60 s idle rule unchanged (ROM 0x0866)');
  // C on the result is a cancel: home with no icon (ROM: C returns mode 5 to home)
  ok(/finishLinkToPlay\(linkEnded \? !!linkResultWon : !!v\.won\);\s*sel = -1;/.test(fnSrc('skipLinkResult97')), 'C-skip on a link result: home, no icon');
  ok(/finishBattleFx\(\);[^\n]*\n\s*sel = -1;/.test(fnSrc('endEmotionByC97')), 'C-skip on a single-battle result: home, no icon');
  ok(/lastKeyAt = Date\.now\(\);/.test(fnSrc('pressC')), 'the C press itself restarts the idle count');
}

console.log('3) the COLOR glass: square, exactly the 96x96 picture');
{
  // v219: LAYOUT_1997C / dm1997Profile moved to js/devices/dm1997/profiles.js.
  const prof97 = read('js/devices/dm1997/profiles.js');
  const L = (prof97.match(/var LAYOUT_1997C = \{[\s\S]*?\n  \};/) || [''])[0];
  const num = (k, f) => +(L.match(new RegExp(k + ': \\{[^}]*' + f + ': ([0-9.]+)')) || [])[1];
  const G = { l: num('glass', 'left') * 13.34, t: num('glass', 'top') * 9.26, w: num('glass', 'width') * 13.34, h: num('glass', 'height') * 9.26 };
  near(G.w, 424, 0.1, 'glass width 424 shell px'); near(G.h, 424, 0.1, 'glass height 424 shell px (square, like both photos)');
  near(G.l, 154, 0.1, 'glass left 154'); near(G.t, 264, 0.1, 'glass top 264');
  const lc = { l: num('lcd', 'left') * 13.34, t: num('lcd', 'top') * 9.26, w: num('lcd', 'width') * 13.34, h: num('lcd', 'height') * 9.26 };
  near(lc.w, 414, 0.1, 'dot window = glass less the 5 px rim'); near(lc.h, lc.w / 2, 0.1, 'dot window 2:1 (32x16)');
  near(lc.l + lc.w / 2, G.l + G.w / 2, 0.1, 'dots centred across the glass');
  near(lc.t + lc.h / 2, G.t + G.h / 2, 0.1, 'dots centred down the glass (rows 24-71 of 96)');
  const icons = (L.match(/icons_top: \[([\s\S]*?)\]/) || [])[1] + (L.match(/icons_bot: \[([\s\S]*?)\]/) || [])[1];
  const boxes = icons.match(/\{[^}]*\}/g).map((b) => b.match(/[0-9.]+/g).map(Number));
  boxes.forEach((b, i) => {
    const cx = ((b[0] + b[2] / 2) * 13.34 - G.l) / G.w * 96, cy = ((b[1] + b[3] / 2) * 9.26 - G.t) / G.h * 96;
    near(cx, 12 + 24 * (i % 4), 0.2, 'icon ' + i + ' centre x on the 24 px grid');
    near(cy, i < 4 ? 11.2 : 84.8, 0.2, 'icon ' + i + ' centre y slightly toward band centre (t275)');
  });
  // v218: dm20Profile moved to js/devices/dm20/profiles.js; registry passes its LAYOUT_1997 in.
  const dm20Prof = read('js/devices/dm20/profiles.js');
  ok(/function dm1997Profile\(ver\) \{[\s\S]*?layout: LAYOUT_1997C,/.test(prof97) && /var LAYOUT_1997C = P97\.LAYOUT_1997C;/.test(reg) && /function dm20Profile[\s\S]*?P20\.dm20Profile\(shell, eggKind, LAYOUT_1997\)/.test(reg) &&
    /function dm20Profile\(shell, eggKind, LAYOUT_1997\)[\s\S]*?layout: LAYOUT_DM20,/.test(dm20Prof) && /lcd: DM20_LCD/.test(dm20Prof), 'Ver.1-5 use the COLOR glass; DM20 uses DM20_LCD + 1997 buttons (v294: shrunken opening & inset 10-icon face)');
  // drawing: square picture on the dots; edge pixels cover the integer-fit gap
  const H = require('./tools/screen97-harness.js');
  for (const c of [
    { dpr: 2, dev: { left: 4, top: 206, width: 367, height: 254.8 }, can: { left: 48.5, top: 308.88, width: 112, height: 56 } },
    { dpr: 3, dev: { left: 0, top: 0, width: 600, height: 416.5 }, can: { left: 70, top: 160, width: 192, height: 96 } },
    { dpr: 1, dev: { left: 10, top: 10, width: 1000, height: 694.2 }, can: { left: 125, top: 265, width: 288, height: 144 } }
  ]) {
    c.fitWin = { w: 200, h: 100 }; c.ver = 3;
    const r = H.run(c);
    const B = r.BOX, d = c.dpr;
    const bl = Math.round((c.dev.left + c.dev.width * B.left / 100) * d), bt = Math.round((c.dev.top + c.dev.height * B.top / 100) * d);
    const dx = Math.round(c.can.left * d) - bl, dy = Math.round(c.can.top * d) - bt, dw = Math.round(c.can.width * d), dh = Math.round(c.can.height * d);
    const pic = r.calls.find((k) => k[0] === 'img' && k[4] === 96 && k[5] === 96);
    ok(!!pic, 'dpr ' + d + ': whole 96x96 picture drawn once');
    if (pic) {
      eq([pic[6], pic[7], pic[8], pic[9]].join(), [dx, dy - dh / 2, dw, 2 * dh].join(), 'dpr ' + d + ': picture = square over the dots, row 24 on dot row 0');
      eq(pic[8], pic[9], 'dpr ' + d + ': square');
    }
    const edges = r.calls.filter((k) => k[0] === 'img' && (k[4] === 1 || k[5] === 1));
    ok(edges.length >= 4, 'dpr ' + d + ': picture edges cover the integer-fit gap');
    const first = r.calls.find((k) => k[0] === 'fill');
    eq(first && first[1], '#0b0b18', 'dpr ' + d + ': flat bezel navy under the picture (v189; was the panel colour)');
    // v189: sharp corners, no rim stroke (superseded v187's rounded rim)
    ok(!r.calls.some((k) => k[0] === 'rr' || k[0] === 'pathfill'), 'dpr ' + d + ': no rounded rim, no rounded clip');
    const rc = r.calls.find((k) => k[0] === 'rect');
    ok(rc && rc[1] === dx && rc[3] === dw && rc[4] === 2 * dh, 'dpr ' + d + ': picture clipped to a sharp square');
    eq(r.attrs['data-glass'], [dx, dy - dh / 2, dw, 2 * dh].join(','), 'dpr ' + d + ': data-glass reports the glass');
    const scan = r.calls.filter((k) => k[0] === 'fill' && /rgba\(20, 30, 20/.test(k[1]));
    ok(scan.length > 0 && scan.every((k) => k[2] === dx && k[4] === dw && k[3] >= dy - dh / 2 - 1 && k[3] < dy + 1.5 * dh), 'dpr ' + d + ': scanlines only on the glass');
  }
  // the shell files: the opening is the glass, the old wider panel is closed
  let res = null;
  try {
    const dir = path.join(root, 'icons/shell');
    res = JSON.parse(execFileSync('python3', [path.join(__dirname, 'tools/shell-bands.py'), dir].concat([1, 2, 3, 4, 5].map((v) => path.join(dir, 'dm1997-v' + v + '.webp'))), { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }));
  } catch (e) { console.log('  SKIP  python3 + Pillow not available'); }
  if (res) for (let v = 1; v <= 5; v++) {
    const q = res['dm1997-v' + v + '.webp'];
    ok(q.holeOpaque === 0 && q.topOpaque === 0 && q.botOpaque === 0, 'Ver.' + v + ' shell: glass open (dots + both icon bands)');
    ok(q.ringOpaque > 0.995, 'Ver.' + v + ' shell: the old wider panel opening is closed (' + q.ringOpaque.toFixed(4) + ')');
  }
  // lights off: exactly the dot canvas
  ok(/\.lcd-window\.fit97,\s*\.lcd-window\.fit97\.has-bleed,\s*\.lcd-window\.fit97\.is-dark \{\s*background: transparent;/.test(css), 'the window paints nothing around the dots');
  ok(/\.lcd-window\.fit97\.is-dark #screen \{\s*background: var\(--lcd-night\);/.test(css), 'lights off darkens the 32x16 canvas only');
  ok(css.indexOf('.lcd-window.fit97,') > css.indexOf('.lcd-window.is-dark {'), 'fit97 rules come after is-dark');
  ok(/win\.classList\.add\('fit97'\);/.test(fnSrc('sizeLcd')) && /win\.classList\.remove\('fit97'\);/.test(fnSrc('sizeLcd')), 'fit97 set with the integer fit, cleared on every relayout');
}

console.log('4) build: one number everywhere');
{
  const cache = (sw.match(/var CACHE = '([^']+)'/) || [])[1];
  const v = (html.match(/window\.__ASSET_V = '(\d+)'/) || [])[1];
  eq(cache, 'digivice-v297', 'cache bumped to digivice-v297');
  eq('digivice-v' + v, cache, 'image ?v= build == cache');
}
console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);

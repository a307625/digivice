#!/usr/bin/env node
/**
 * v186 (Eric t239u): every launch showed wrong / older images (an orange
 * Ver.3 shell with the Ver.1 picture, Ver.1 first then Ver.3), rotating left
 * vertical stripes in the bottom half, and lights-off darkened the icon rows.
 *  1) index.html picks the saved device's shell + picture before the first
 *     paint; nothing of Ver.1 is requested for a Ver.3 save; the device stays
 *     hidden (html.booting) until the right images decoded.
 *  2) one version source: the picture follows the shell on screen.
 *  3) one build: versioned image URLs, sw.js answers from its own cache only
 *     and never takes over a running page (waits for hidden / boot).
 *  4) #screen97 is rotation-safe (live box, stale fit refreshed, edges fully
 *     covered from the picture, no self-copy).
 *  5) lights off darkens only the dot area; icon rows and CALL unchanged.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const ui = read('js/ui.js'), css = read('css/style.css'), html = read('index.html'), sw = read('sw.js');
let passed = 0, failed = 0;
function ok(c, m) { if (c) passed++; else { failed++; console.log('  FAIL  ' + m); } }
function eq(a, b, m) { ok(a === b, m + ' (got ' + JSON.stringify(a) + ', expected ' + JSON.stringify(b) + ')'); }
function fnSrc(name) { const m = ui.match(new RegExp('function ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n  \\}')); return m ? m[0] : null; }

const bootJs = (html.match(/<script id="boot-shell">([\s\S]*?)<\/script>/) || [])[1];
const srcJs = (html.match(/<script id="boot-shell-src">([\s\S]*?)<\/script>/) || [])[1];
function boot(save) {
  const links = [], attrs = {}, cls = new Set();
  const img = { src: null, setAttribute(k, v) { if (k === 'src') this.src = v; } };
  const doc = {
    documentElement: { classList: { add: (c) => cls.add(c) }, setAttribute: (k, v) => { attrs[k] = v; } },
    head: { appendChild: (l) => links.push(l.href) },
    createElement: () => ({}),
    getElementById: (id) => (id === 'shell-art' ? img : null)
  };
  const win = {};
  const ctx = { window: win, document: doc, localStorage: { getItem: () => (save === undefined ? null : JSON.stringify(save)) }, JSON };
  vm.runInNewContext(bootJs, ctx);
  vm.runInNewContext(srcJs, ctx);
  return { win, links, attrs, cls, img };
}

console.log('1) launch: the saved device, never the Ver.1 default');
{
  ok(!!bootJs && !!srcJs, 'boot scripts present');
  ok(!/src="\.\/icons\/shell\/dm1997-v1\.webp"/.test(html), 'no hard-coded Ver.1 shell in index.html');
  ok(/<img class="shell-art" id="shell-art" alt="">\s*<script id="boot-shell-src">/.test(html), 'shell <img> gets its src from the boot script, right after it');
  ok(html.indexOf('<script id="boot-shell">') < html.indexOf('</head>') && html.indexOf('<script id="boot-shell">') > html.indexOf('css/style.css'), 'boot script runs in <head>, before the body paints');
  const v3 = { mon: 'egg_v3', version: 3, eggKind: 'ver3' };
  let r = boot(v3);
  eq(r.img.src, './icons/shell/dm1997-v3.webp?v=219', 'Ver.3 save: shell src');
  ok(r.links.length === 2 && r.links.every((h) => /dm1997-v3\.webp\?v=219|dm1997_v3_day\.png\?v=219/.test(h)), 'Ver.3 save: preloads only the Ver.3 shell + picture');
  ok(![r.img.src].concat(r.links).some((u) => /dm1997-v1|_v1_/.test(u)), 'Ver.3 save: no Ver.1 asset requested');
  ok(r.cls.has('booting'), 'device hidden while booting');
  eq(boot({ mon: 'egg_v1', version: 1, eggKind: 'ver3' }).img.src, './icons/shell/dm1997-v3.webp?v=219', 'eggKind ver3 wins over a stale save version (same rule as Devices.profileFor)');
  eq(boot({ deviceId: 'dm1997-v4', version: 1 }).img.src, './icons/shell/dm1997-v4.webp?v=219', 'deviceId dm1997-v4 -> Ver.4');
  eq(boot({ version: 5 }).img.src, './icons/shell/dm1997-v5.webp?v=219', 'version 5 only -> Ver.5');
  r = boot({ eggKind: 'zuba', version: 'special' });
  eq(r.img.src, './icons/shell/dm20-zuba.webp?v=219', 'DM20 Zuba egg -> its shell');
  eq(r.links.length, 1, 'DM20: no 1997 picture preloaded');
  r = boot({ family: 'pendulum', deviceId: 'pen-1-0' });
  eq(r.img.src, null, 'other lines: ui.js sets the shell (no wrong guess)');
  eq(boot(undefined).img.src, './icons/shell/dm1997-v1.webp?v=219', 'no save -> Ver.1 (what the picker starts with)');
  eq(boot('garbage').img.src, './icons/shell/dm1997-v1.webp?v=219', 'unreadable save -> Ver.1, no throw');
  ok(/html\.booting #stage \{ visibility: hidden; \}/.test(css), 'CSS hides the device while booting (no bare pale LCD paper on the desk)');
  ok(/if \(!state && bootShell && bootShell\.src\) src = bootShell\.src;/.test(ui), 'applyShell() before the save is read keeps the boot shell (bind() used to set Ver.1 first)');
  ok(/try \{ checkBoot\(\); \} catch \(eB\) \{\}/.test(ui) && /Date\.now\(\) - bootAt > 2500/.test(ui), 'boot cover lifted from the frame loop, 2.5 s cap');
  ok(/!img\.getAttribute\('data-shown'\)\) return false;/.test(fnSrc('bootReady') || ''), 'cover stays until the shell has decoded');
  ok(/return bg97Settled\(backdropVersion\(\)\) && !!lcdFit;/.test(fnSrc('bootReady') || ''), '... and the 1997 picture of that version has decoded (or has none)');
}

console.log('2) one version: picture follows the shell');
{
  const src = fnSrc('shownShellVersion') + fnSrc('backdropVersion');
  function bv(o) {
    // eslint-disable-next-line no-new-func
    return new Function('o', 'var state = o.state; var window = { __bootShell: o.boot || null, Engine: { mon: function () { return o.mon || null; } } };' +
      'var document = {}; function $(id) { return { getAttribute: function () { return o.shown || ""; } }; } function currentDevice() { return o.dev; }' + src + '; return backdropVersion();')(o);
  }
  eq(bv({ shown: 'dm1997-v3', state: { version: 1 }, dev: { family: 'dm1997', version: 3 } }), 3, 'shown Ver.3 shell -> Ver.3 picture even if save.version says 1');
  eq(bv({ shown: 'dm1997-v1', state: { version: 3, eggKind: 'ver3' }, dev: { family: 'dm1997', version: 3 } }), 1, 'while the Ver.1 shell is still painted the picture stays Ver.1 (they switch together)');
  eq(bv({ shown: '', state: { version: 1, eggKind: 'ver3' }, dev: { family: 'dm1997', version: 3 } }), 3, 'before the shell decodes: the device profile (= shell) version');
  eq(bv({ shown: '', state: null, boot: { ver: 4 }, dev: { family: 'dm1997', version: 1 } }), 4, 'before the save is read: the boot version, not Ver.1');
  ok(/img\.setAttribute\('data-shown', m && img\.naturalWidth > 0 \? m\[1\] : ''\);/.test(ui), 'data-shown set when the shell image has loaded');
  // lazy pictures: only the version on screen
  const lazy = fnSrc('bg97Files') + fnSrc('bg97File') + fnSrc('loadBg97') + fnSrc('bg97Image');
  const made = [];
  // eslint-disable-next-line no-new-func
  new Function('made', 'var BG97_SET = {}; for (var v = 1; v <= 5; v++) BG97_SET[v] = { day: "backgrounds/dm1997_v" + v + "_day.png" };' +
    'var BG97_STATE = {}, BG97_IMG = {}; function requestBg97() {} function bg97TimeOfDay() { return "night"; } function assetUrl(p) { return p + "?v=206"; }' +
    'function Image() { var self = this; made.push(self); }' + lazy + '; bg97Image(3); bg97Image(3);')(made);
  eq(made.map((m) => m.src).join(), './assets/user-sprites/backgrounds/dm1997_v3_day.png?v=206', 'a Ver.3 screen loads only the Ver.3 picture, once (night falls back to day)');
}

console.log('3) one build: versioned URLs, own cache, no mid-session takeover');
{
  const v = (html.match(/window\.__ASSET_V = '(\d+)'/) || [])[1];
  eq(v, (sw.match(/var CACHE = 'digivice-v(\d+)'/) || [])[1], 'index.html build number == sw.js cache version');
  ok(/assetUrl\('\.\/icons\/shell\/' \+ shellName \+ '\.webp'\)/.test(ui), 'shell URL versioned');
  ok(/assetUrl\('\.\/icons\/shell\/dm1997-icons\/'/.test(ui), 'icon URLs versioned');
  ok(/assetUrl\('\.\/assets\/user-sprites\/' \+ f/.test(ui) && /fetch\(assetUrl\('\.\/assets\/user-sprites\/manifest\.json'\)\)/.test(ui), 'picture + manifest URLs versioned');
  ok(!/self\.skipWaiting\(\); \}\)\s*\);\s*\}\);/.test(sw) && (sw.match(/skipWaiting\(\)/g) || []).length === 1, 'install no longer calls skipWaiting');
  ok(/if \(event\.data && event\.data\.type === 'SKIP_WAITING'\) self\.skipWaiting\(\);/.test(sw), 'SKIP_WAITING message handler');
  ok(!/caches\.match\(/.test(sw) && /function matchOwn\(req\)/.test(sw) && /caches\.open\(CACHE\)\.then\(function \(cache\) \{ return cache\.match\(req, \{ ignoreSearch: true \}\); \}\)/.test(sw), 'lookups only in this version\'s cache');
  ok(/cache\.put\(stripV\(req\), copy\)/.test(sw), 'runtime copies stored once, without ?v=');
  ok(/document\.visibilityState === 'hidden' \|\| document\.documentElement\.classList\.contains\('booting'\)/.test(ui), 'page lets a new worker in only while hidden or still covered');
  ok(/addEventListener\('controllerchange', function \(\) \{\s*if \(swReloading\) return;\s*swReloading = true;\s*persist\(\);\s*location\.reload\(\);/.test(ui), 'then saves and reloads, so HTML/JS/images are one build');
  for (let n = 1; n <= 5; n++) ok(sw.includes("'backgrounds/dm1997_v' + v + '_day.png'"), 'pictures precached');
}

console.log('4) #screen97 survives rotation');
{
  const H = require('./tools/screen97-harness.js');
  ok(!/drawImage\(cv,/.test(H.SRC), 'no canvas-to-itself copy');
  // portrait after landscape: the fit still has the landscape window -> refreshed first
  const r = H.run({ dpr: 2, dev: { left: 2, top: 200, width: 371, height: 257.5 }, can: { left: 54, top: 309.5, width: 112, height: 56 }, fitWin: { w: 160, h: 80 }, win: { width: 124, height: 61 } });
  eq(r.env.sizeLcd, 1, 'stale integer fit (window resized, no event yet) is refreshed before drawing');
  const W = r.cv.width, Hh = r.cv.height;
  eq(r.box.style.width, Math.round(371 * r.BOX.width / 100 * 2) / 2 + 'px', 'box size from the live shell rect');
  // v187: the panel colour covers the whole backdrop, the picture is the square glass only
  ok(r.calls.some((k) => k[0] === 'fill' && k[2] === 0 && k[3] === 0 && k[4] === W && k[5] === Hh), 'bezel still under-fills the backdrop box first');
  const edges = r.calls.filter((k) => k[0] === 'img' && (k[4] === 1 || k[5] === 1));
  ok(edges.length >= 4, 'v199: picture edge pixels cover the integer-fit margins (got ' + edges.length + ')');
  ok(edges.some((k) => k[6] === 0), 'left margin starts at x=0');
  ok(edges.some((k) => k[6] + k[8] === W), 'right margin reaches the box edge');
  const pic = r.calls.find((k) => k[0] === 'img' && k[4] === 96 && k[5] === 96);
  ok(!!pic && pic[8] === 224 && pic[9] === 224, 'the picture is a square 32 x 32 dots (224 x 224 device px at 7 px per dot)');
  ok(/if \(!\(d\.width > 0 && d\.height > 0 && cr\.width > 0 && cr\.height > 0\)\) \{ box\.hidden = true;/.test(H.SRC), '0-size guard');
}

console.log('5) lights off: only the dot area');
{
  const H = require('./tools/screen97-harness.js');
  ok(!/NIGHT|lcdGlassDark/.test(H.SRC), '#screen97 never paints the night (icon rows keep the picture)');
  const iFull = css.indexOf('.lcd-window.has-fullbg {'), iDark = css.indexOf('.lcd-window.is-dark {');
  ok(iDark > iFull, 'the glass over the dots still turns night when the light is off');
  ok(/if \(id === 'CALL'\) el\.classList\.toggle\('call-blink', isCalling\(\) && !battleHoldAlerts\(\)\);/.test(ui), 'CALL lit condition unchanged (isCalling && !battleHoldAlerts); steady, not blinking (v202)');
  ok(!/\.is-dark[^{]*\.face-icon|sleep-dim/.test(css + ui), 'icons are not dimmed by lights-off');
}
console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);

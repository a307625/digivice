#!/usr/bin/env node
/**
 * v36 turn 3: 1997 Ver.1 bugs, Eric's decisions, and screen fidelity
 * against the Bandai Ver.1 manual (refs/ver1-manual-jp.pdf).
 */
'use strict';

const fs = require('fs');
const path = require('path');
global.EvolutionData = require('../js/evolution-data.js');
global.Evolution = require('../js/evolution.js');
const Engine = require('../js/engine.js');
const Steps = require('../js/steps.js');
const Kana = require('../js/lcd-kana.js');
const Audio = require('../js/audio.js');
const LO = require('../js/lights-off.js');
const ui = fs.readFileSync(path.join(__dirname, '../js/ui.js'), 'utf8');
const items = fs.readFileSync(path.join(__dirname, '../js/items.js'), 'utf8');
const mainItems = path.join(__dirname, '../../digivice-main/js/items.js');

let passed = 0, failed = 0;
function ok(c, m) { if (c) passed++; else { failed++; console.log('  FAIL  ' + m); } }
function eq(a, b, m) { ok(a === b, m + ' (got ' + JSON.stringify(a) + ', expected ' + JSON.stringify(b) + ')'); }
function fn(name, prelude) {
  const m = ui.match(new RegExp('function ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n  \\}'));
  if (!m) return null;
  // eslint-disable-next-line no-new-func
  return new Function((prelude || '') + m[0] + '; return ' + name + ';')();
}

console.log('1) draw1997Backdrop never reads DM1997_BG[NaN] (crash fix)');
{
  ok(/function backdropVersion\(\)/.test(ui), 'backdropVersion fallback exists');
  ok(/var bg = DM1997_BG\[ver\] \|\| DM1997_BG\[1\];/.test(ui), 'backdrop falls back to Ver.1 art');
  ok(!/if \(ver < 1 \|\| ver > 5\) ver = 1;/.test(ui), 'old NaN-blind clamp is gone');
  const mk = (st, dev) => fn('backdropVersion', 'var state = ' + JSON.stringify(st) + '; var window = { Engine: { mon: function (s) { return s.mon === "agumon" ? { version: 1 } : (s.mon === "elecmon" ? { version: 2 } : null); } } }; function currentDevice() { return ' + JSON.stringify(dev) + '; } function shownShellVersion() { return 0; }');
  eq(mk(null, null)(), 1, 'no state, no device → Ver.1');
  eq(mk({}, { version: 3 })(), 3, 'save without version → device version');
  eq(mk({ version: 'special' }, null)(), 1, 'non-numeric version → Ver.1');
  eq(mk({ version: 4 }, { version: 1 })(), 4, 'a valid save version wins');
  eq(mk({ mon: 'elecmon' }, null)(), 2, 'falls back to the monster version');
  eq(mk({ version: 9 }, null)(), 1, 'out of range → Ver.1');
  // v186: on a 1997 brick the device profile (the shell) decides; see v186 test
  eq(mk({ version: 1, eggKind: 'ver3' }, { family: 'dm1997', version: 3 })(), 3, 'v186: 1997 device version (= shell) wins over a stale save version');
}

console.log('2) per-frame loop survives a throw');
{
  ok(/function loop\(\) \{\s*requestAnimationFrame\(loop\);\s*safeFrameStep\(\);\s*\}/.test(ui), 'loop reschedules first, then runs the guarded frame');
  ok(/function safeFrameStep\(\) \{\s*try \{\s*frameStep\(\);\s*\} catch \(err\)/.test(ui), 'frameStep is wrapped in try/catch');
  ok(/frameErrors === 1/.test(ui), 'a frame error is logged once, not every frame');
}

console.log('3) step-sync overlay never shows on the 1997 bricks');
{
  const base = { coldLaunch: true, isIOS: true };
  eq(Steps.shouldShowLaunchPrompt(Object.assign({ family: 'dm1997' }, base)), false, '1997: no launch overlay');
  eq(Steps.shouldShowLaunchPrompt(Object.assign({ family: 'pendulum' }, base)), true, 'Pendulum still offers it');
  eq(Steps.shouldShowLaunchPrompt(Object.assign({ family: 'pen20', deviceSteps: false }, base)), false, 'a device with steps:false never shows it');
  ok(/family: currentDevice\(\) && currentDevice\(\)\.family/.test(ui), 'UI passes the device family');
}

console.log('4) Eric: hatch 5 min, lights 20 min, wake 10 min then sleep, sound on');
{
  eq(Engine.eggHatchMinutes(Engine.defaultState(1)), 5, 'Ver.1 hatch 5 minutes');
  eq(Engine.lightsCallTimeout(Object.assign(Engine.defaultState(1), { mon: 'agumon' })), 20 * 60, 'Ver.1 lights call 20 min');
  eq(Engine.lightsCallTimeout(Object.assign(Engine.defaultState(2), { mon: 'elecmon' })), 20 * 60, 'v100: Ver.2 lights call 20 min like Ver.1');
  const s = Engine.defaultState(1);
  s.mon = 'agumon'; s.clockOffset = 22 * 3600; s.gameTime = 0; s.speed = 1; s.lastReal = Date.now();
  s.clockInitialized = true; s.hunger = 4; s.strength = 4; s.lights = true; s.sleeping = true; s.sleepCalledTonight = true;
  const r = Engine.disturbSleep(s, 'food');
  ok(r.woken && !s.sleeping, 'a feed at night wakes the Digimon');
  eq(s.awakeUntil - s.gameTime, 600, 'awake window is 10 minutes');
  const adv = (sec) => { s.lastReal = Date.now() - sec * 1000; Engine.tick(s, Date.now()); };
  adv(9 * 60);
  ok(!s.sleeping, 'still awake at 9 min');
  adv(2 * 60);
  ok(s.sleeping, 'back asleep after 10 min');
  ok(/var soundOn = true;/.test(ui), 'sound is on by default');
  ok(/getItem\('digivice-sound'\) !== '0'/.test(ui), 'a stored "off" is still respected');
  ok(typeof Audio.callAlarm === 'function' && Audio.CALL_BEEPS.length === 3, 'call alarm: three beeps');
  eq(Audio.callAlarm(false), false, 'call alarm is silent when muted');
  ok(/lit && !callWasLit && fam === 'dm1997' && soundEnabled\(\)/.test(ui), 'a new call beeps once on the 1997 brick, only when sound is on');
}

console.log('5) kana words from the manual fit the 32-dot glass at one dot per pixel');
{
  for (const w of ['おなか', 'きんりょく', 'たいりょく', 'しょうりつ', 'おん', 'おふ']) {
    for (const ch of w) ok(Kana.has(ch), 'glyph ' + ch + ' exists');
    ok(Kana.kanaDots(w) <= 30, w + ' fits from col 1 (' + Kana.kanaDots(w) + ' dots)');
  }
  for (const w of ['エサ', 'プロテイン']) {
    for (const ch of w) ok(Kana.has(ch), 'glyph ' + ch + ' exists');
    ok(7 + Kana.kanaDots(w) <= 32, '→ (6w + 1 gap) + ' + w + ' fits (' + (7 + Kana.kanaDots(w)) + ' dots)');
  }
  eq(Kana.GLYPHS['→'].rows.join(','), '001000,001100,111110,111111,111110,001100,001000', 'menu → arrow matches 6x7 hardware right-pointing arrow');
  ok(Kana.has('才') && Kana.has('→'), '才 and → exist');
  for (const ch in Kana.GLYPHS) {
    const g = Kana.GLYPHS[ch];
    eq(g.h, 7, ch + ' is 7 rows');
    ok(g.rows.every((r) => r.length === g.w && /^[01]+$/.test(r)), ch + ' rows are uniform bit rows');
  }
  ok(!/kana_|RAW_KANA/.test(items), 'items.js (HUD art) is untouched by the kana');
  if (fs.existsSync(mainItems)) {
    const main = fs.readFileSync(mainItems, 'utf8');
    // v192 fills enclosed interiors of the colour meat/pill icons. RAW_SYMBOLS,
    // empty_meat, and every other ITEMS entry stay as on live main.
    const grab = (src, re) => { const m = src.match(re); return m ? m[1] : ''; };
    const rawRe = /var RAW_SYMBOLS = (\{.*?\});/;
    ok(grab(items, rawRe) === grab(main, rawRe), 'RAW_SYMBOLS unchanged vs live main');
    const parseItems = (src) => JSON.parse(grab(src, /var ITEMS = (\{.*?\});\n/));
    const a = parseItems(items), b = parseItems(main);
    const filled = new Set(['meat', 'half_meat', 'pill', 'half_pill']);
    ok(JSON.stringify(a.empty_meat) === JSON.stringify(b.empty_meat), 'empty_meat unchanged vs live main');
    Object.keys(b).forEach((k) => {
      if (filled.has(k)) return;
      ok(JSON.stringify(a[k]) === JSON.stringify(b[k]), k + ' unchanged vs live main');
    });
    Object.keys(a).forEach((k) => ok(k in b || filled.has(k), 'no unexpected ITEMS key ' + k));
    filled.forEach((k) => {
      // v194: Eric chose new colours for these four, so only the size is pinned.
      ok(a[k].w === b[k].w && a[k].h === b[k].h, k + ' size unchanged vs live main');
    });
  }
}

console.log('6) status pages: labels, units, no leading zeros, A pages');
{
  ok(/statusLabel\('おなか'\)/.test(ui) && /statusLabel\('きんりょく'\)/.test(ui) && /statusLabel\('しょうりつ'\)/.test(ui), 'hunger / strength / win labels');
  ok(/drawKana\(ctx, '才'/.test(ui) && /drawText\(ctx, 'G', fx\(27\)/.test(ui), 'age 才 and weight G units');
  const drn = ui.match(/function drawRightNumber[\s\S]*?\n  \}/)[0];
  ok(/drawNumber\(ctx, n, fx\(x0\), fy\(row\), ITEM, 0\)/.test(drn), 'right-aligned numbers are not zero-padded');
  ok(/view === 'status' && isBrick\) \{\s*statusPage = statusPage \+ 1;/.test(ui), 'A also turns the status page (1997 & DM20)');
}

console.log('7) clock: 0:00 at midnight / noon, no leading zero (1997)');
{
  ok(/if \(h === 0 && !jpHour\) h = 12;/.test(ui), '1997 keeps 0 for the 12 o\'clock hour');
  // v182: the 1997 face moved into drawClock1997 (clock1997Layout) long ago;
  // this check still looked for the old inline drawClock line, which is why it
  // failed. The behaviour (0 for the 12 o'clock hour, one digit, right-aligned
  // to the colon) never changed.
  ok(/if \(blinkOn\) I\.drawNumber\(ctx, h, h < 10 \? fx\(L\.hourX \+ 5\) : fx\(L\.hourX\), fy\(L\.bigY\), ITEM, 0\);/.test(ui), 'single-digit hour, right-aligned to the colon');
}

console.log('8) feed / lights menus and eating layout');
{
  ok(/drawKanaMenu\(\['エサ', 'プロテイン'\], foodSel\)/.test(ui), 'feed menu → エサ / プロテイン');
  ok(/drawKanaMenu\(\['おん', 'おふ'\], lightSel\)/.test(ui), 'lights menu → おん / おふ');
  ok(/if \(is1997Brick\(\)\) \{\s*lightSel = state\.lights === false \? 1 : 0;\s*view = 'lightMenu';/.test(ui), '1997 B on the lamp opens the menu at the current state');
  ok(/window\.Engine\.setLights\(state, lightSel === 0\);/.test(ui), 'B sets the lamp from the menu');
  ok(/if \(is1997Brick\(\)\) \{[\s\S]{0,200}return \{ food: piece, xDots: 0, yDots: \(phase === 0\) \? 0 : 8 \};/.test(ui), 'food drops at far-left x=0 (y=0 -> 8)');
  ok(/eatAnim\.on && is1997Brick\(\)\) \{[\s\S]{0,240}mx = fx\(10\);\s*flip = false;/.test(ui), 'Digimon closely beside food at x=10, facing left toward the food');
}

console.log('9) Ver.1 training: frame-by-frame layout vs the manual + real-device frames (v88)');
{
  const hit = fn('ver1RoundHit');
  eq(hit(1, 0), true, 'high attack vs low shield hits');
  eq(hit(0, 1), true, 'low attack vs high shield hits');
  eq(hit(1, 1), false, 'same height is blocked');
  const consts = (ui.match(/var EMO97_BEAT_MS = [^;]*;/) || [''])[0] + (ui.match(/var EMO97_BEATS = [^;]*;/) || [''])[0] + (ui.match(/var EMO97_MS = [^;]*;/) || [''])[0] + 'var train = { round: 2, lastRoundWin: true };' + ['clamp01', 'lerp', 'shotDot97'].map((n) => ui.match(new RegExp('function ' + n + '\\([^)]*\\) \\{[\\s\\S]*?\\n  \\}'))[0]).join('\n') + (ui.match(/var TRAIN_SHOT_SPEED = [^;]*;/) || [''])[0] + (ui.match(/var V1T = \{[\s\S]*?\};/) || [''])[0] + (ui.match(/var V1_SLOT = \{[^}]*\};/) || [''])[0];
  ok(consts.length > 40, 'timing and slot tables exist');
  const ms = fn('ver1PhaseMs', consts);
  eq(ms('intro'), 1250, 'intro: 500 ms + three 250 ms slide steps');
  eq(ms('attack', false), 1000, 'blocked shot held 1 s');
  eq(Math.round(ms('attack', true)), 1357, 'hit: 8 dots at 0.012 dot/ms (667 ms) to the shield + 690 ms past it');
  eq(ms('after'), 4000, 'v180 (v176 rule): you alone, centred, between rounds: 8 beats = 4 cheers / shouts');
  eq(ms('result'), 1750, '"N VS M" shown 1.75 s');
  eq(ms('standoff'), Infinity, 'stand-off waits for A / B');
  const scene = fn('ver1TrainScene', consts);
  const get = (o, k, w) => o.filter((e) => e.kind === k && (!w || e.who === w));
  // Stand-off: four 8-dot slots, no shield, no shot.
  let o = scene('standoff', 0, 1, 1, false, 0);
  eq(get(o, 'mon', 'shadow')[0].x, -8, 'shadow drawn at -8: its front fills cols 0-7');
  eq(get(o, 'mon', 'shadow')[0].flip, true, 'shadow faces right, towards you');
  eq(get(o, 'mon', 'self')[0].x, 24, 'you at col 24, facing left');
  eq(get(o, 'mon', 'self')[0].frame, 'idle0', 'you stand still (no attack frame before the press)');
  eq(get(o, 'shield').length + get(o, 'shot').length, 0, 'shield hidden until you press');
  // Attack.
  o = scene('attack', 0, 1, 1, false, 0);
  eq(JSON.stringify(get(o, 'shield')[0]), JSON.stringify({ kind: 'shield', col: 8, row: 0 }), 'high shield: cols 8-15, rows 0-7');
  eq(get(o, 'shot')[0].col + ':' + get(o, 'shot')[0].row, '16:0', 'high shot: cols 16-23, row 0 (the DMC shot sprite is 8 dots tall)');
  eq(get(o, 'mon', 'self')[0].frame + get(o, 'mon', 'shadow')[0].frame, 'attackattack', 'both Digimon in the attack picture');
  o = scene('attack', 999, 0, 0, false, 0);
  eq(get(o, 'shield')[0].row + ':' + get(o, 'shot')[0].col + ':' + get(o, 'shot')[0].row, '8:16:8', 'low block: shield rows 8-15, shot stays at col 16');
  o = scene('attack', 0, 0, 1, true, 0);
  eq(get(o, 'shot')[0].col, 16, 'hit: the shot starts beside the shot slot (col 16)');
  o = scene('attack', 700, 0, 1, true, 0);
  ok(get(o, 'shot')[0].col <= 16 && get(o, 'shot')[0].col >= 8, 'hit: then it travels on past the shield (cols 16 → 8)');
  // Intro slide.
  eq([0, 500, 750, 1000].map((t) => get(scene('intro', t, 1, 1, false, 0), 'mon', 'self')[0].x).join(','), '-8,-8,0,8', 'intro: you wait 500 ms, then slide in 8 dots per 250 ms step');
  eq(get(scene('intro', 0, 1, 1, false, 0), 'shot').length, 4, 'intro: two shots high and two low');
  ok(get(scene('intro', 1250, 1, 1, false, 0), 'shot').every((e) => e.col >= 32), 'intro: the shots have slid off the right edge by the end');
  // After / result.
  eq(get(scene('after', 0, 1, 1, false, 0), 'mon', 'self')[0].x, 8, 'between rounds you stand centred (cols 8-23)');
  // v320 (Ver.1 ap9wKbcLuOs / COLOR 7_RtnpxCDwc): 1997 B/W after is 8 beats (4000 ms),
  // starting on beat 0 = idle0 (win: no sun; lose: idle0 + squares) and alternating to
  // beat 1, 3, 5, 7 = happy + sun (win) or angry + crosses (lose).
  {
    const sceneLose = fn('ver1TrainScene', consts.replace('lastRoundWin: true', 'lastRoundWin: false'));
    const beatOf = (sc, b) => sc('after', b * 500 + 250, 1, 1, false, 0);
    const winFr = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((b) => get(beatOf(scene, b), 'mon', 'self')[0].frame);
    const loseFr = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((b) => get(beatOf(sceneLose, b), 'mon', 'self')[0].frame);
    eq(winFr.join(','), 'idle0,happy,idle0,happy,idle0,happy,idle0,happy,idle0', 'after (round won): idle0 on even 0,2,4,6 and happy on odd 1,3,5,7 = 4 times');
    eq(loseFr.join(','), 'idle0,angry,idle0,angry,idle0,angry,idle0,angry,idle0', 'after (round lost): idle0 on even 0,2,4,6 and angry on odd 1,3,5,7 = 4 times');
    eq([0, 1, 2, 3, 4, 5, 6, 7, 8].map((b) => get(beatOf(scene, b), 'sunBadge').length).join(','), '0,1,0,1,0,1,0,1,0', 'won: sun badge on the 4 odd happy beats (1,3,5,7) only');
    eq([0, 1, 2, 3, 4, 5, 6, 7, 8].map((b) => get(beatOf(sceneLose, b), 'trainLoseBeat').length).join(','), '1,1,1,1,1,1,1,1,0', 'lost: square / cross marks on all 8 beats (squares even, cross odd)');
    eq(ms('after'), 4000, 'the "after" phase lasts the 8 beats (4000 ms, 1997 B/W hardware), then the next round / the N VS M result starts from its own clock');
    // Runtime check: drawTrainLoseBeats97(fullRun=true) draws squares (5 dots) on even beats 0,2,4,6 and crosses (22 dots) on odd beats 1,3,5,7.
    const beatFills = (b) => {
      let n = 0;
      const loseFn = new Function('ctx', 'DOT', 'EMO97_BEAT_MS', 'EMO97_BEATS', 'LOSE_BEAT_COLOR',
        'BEAT_SMALL_SQ', 'BEAT_LARGE_SQ', 'BEAT_SMALL_CROSS', 'BEAT_LARGE_CROSS', 'fx', 'fy',
        ui.match(/function fillBitmap97[\s\S]*?\n  \}/)[0] + '\n' +
        ui.match(/function drawTrainLoseBeats97[\s\S]*?\n  \}/)[0] + '\nreturn drawTrainLoseBeats97;'
      )({ save() {}, restore() {}, fillStyle: '', fillRect() { n++; } }, 1, 500, 8, '#081C5A',
        ['1'], ['11', '11'], ['010', '111', '010'], ['01100', '01111', '11111', '11110', '00110'], (c) => c, (r) => r);
      loseFn(b * 500 + 250, b, true);
      return n;
    };
    eq([0, 1, 2, 3, 4, 5, 6, 7, 8].map(beatFills).join(','), '5,22,5,22,5,22,5,22,0', 'drawTrainLoseBeats97(fullRun): squares (5) on even beats 0,2,4,6 and crosses (22) on odd beats 1,3,5,7');
    // The phase clock is relative (train.phaseAt), so a longer "after" only shifts every later phase.
    ok(/if \(ph === 'after'\) \{\s*if \(\(train\.round \|\| 0\) >= 5\) \{ decideVer1Train\(\); setVer1Phase\('result'\); \}/.test(ui), 'after → result (round 5) / intro (next round) via setVer1Phase, no absolute start times');
  }
  o = scene('result', 0, 1, 1, false, 3);
  const at = (k) => o.filter((e) => e.kind === k).map((e) => e.col + '/' + e.row + (e.n !== undefined ? '=' + e.n : '') + (e.g || '')).join(' ');
  eq(at('resultMon'), '1/0', 'result: v182 you mark top-left at col 1 (10 wide, cols 1-10)');
  eq(at('icon'), '', 'result: no generic pet icon');
  eq(at('shield'), '22/0', 'result: shield top-right at col 22');
  eq(at('digit'), '6/10=3 24/10=2', 'result: hits under the monster, blocks under the shield');
  eq(at('glyph'), '13/10V 17/10S', 'result: V at col 13, S at col 17');
  // Every glyph inside the 32x16 LCD; dots all one size (drawDots / DOT).
  const glyphW = { shield: [8, 8], shot: [8, 8], glyph: [3, 5], digit: [3, 5], icon: [8, 6] };
  let inside = true;
  for (const ph of ['intro', 'standoff', 'attack', 'after', 'result']) for (const t of [0, 300, 600, 900, 1100]) for (const e of scene(ph, t, t % 2, (t + 1) % 2, t > 500, 2)) {
    if (e.kind === 'mon' || !glyphW[e.kind] || (ph === 'intro' && e.kind === 'shot')) continue;
    const [w, h] = glyphW[e.kind];
    if (e.col < 0 || e.row < 0 || e.col + w > 32 || e.row + h > 16) inside = false;
  }
  ok(inside, 'no glyph is cut by the LCD edge (only the two Digimon, as on the device)');
  const glyph = (n) => JSON.parse('[' + (ui.match(new RegExp('var ' + n + ' = \\[([^\\]]*)\\]')) || [, ''])[1].replace(/'/g, '"') + ']');
  eq(glyph('V1_SHIELD').length + 'x' + glyph('V1_SHIELD')[0].length, '8x8', 'shield is 8x8 dots (manual size), our own ringed design');
  eq(glyph('V1_SHOT').length + 'x' + glyph('V1_SHOT')[0].length, '7x8', 'shot is 8x7 dots');
  eq(glyph('V1_V').length + 'x' + glyph('V1_S')[0].length, '5x3', 'V / S are 3x5 like the digits');
  const draw = ui.match(/function drawVer1Train\(\) \{[\s\S]*?\n  \}/)[0];
  ok(/blitShield97\(e\.col, e\.row\)/.test(draw) && /drawDots\(ver1DigitRows\(I, e\.n\)/.test(draw), 'all training glyphs drawn dot by dot at DOT size (shield: DMC sprite, V / S / digits: dots)');
  ok(!/drawBang|drawText|drawNumber/.test(draw), 'no "!" and no 4x7 / text font on the training screens');
  // Flow.
  ok(/if \(\(train\.phase \|\| 'standoff'\) !== 'standoff'\) return;/.test(ui), 'A / B only count at the stand-off (one press per round)');
  ok(/if \(hits < 3 && blocks < 3\) return;/.test(ui), 'strength applies the moment 3 hits (or 3 blocks) decide it');
  ok(/if \(ver1CancelLocked\(\)\) return;/.test(ui), 'C ignored while a shot is flying or on the result');
  ok(/playPose\(train\.success \? 'happy' : 'angry', V1T\.pose, 'train'\)/.test(ui), 'result → happy (sun) or angry, 4 s');
  ok(/\(v1 \|\| isDm20Play\) && poseFx\.name === 'happy'[\s\S]{0,360}extra === 'train'\) blitGlyph97\('sun97', sunCol, 0\)/.test(ui) && /poseBeat < EMO97_BEATS && \(poseBeat % 2\) === 1/.test(ui), 'sun shown with the happy picture on the odd beats (1, 3, 5, 7; v320 Ver.1 hardware phase)');
  ok(/if \(mode === 'highlow'\) ver1TrainTick\(nowTr\);/.test(ui), 'timeline runs from the frame loop');
}
{
  // Effects (Engine): Ver.1 success = strength +1, weight -1; fail = weight -1; counted once.
  const mk = () => { const s = Engine.newGame ? Engine.newGame() : {}; Object.assign(s, { mon: 'agumon', strength: 1, weight: 40, train: 0, dead: false, sleeping: false, lights: true }); return s; };
  const s1 = mk(); Engine.noteTrainingOpened(s1); Engine.finishTraining(s1, true, true);
  eq([s1.strength, s1.weight, s1.train].join(','), '2,39,1', 'Ver.1 win: strength +1, weight -1, one training');
  const s2 = mk(); Engine.noteTrainingOpened(s2); Engine.finishTraining(s2, false, true);
  eq([s2.strength, s2.weight, s2.train].join(','), '1,39,1', 'Ver.1 loss: weight -1, still one training');
  const s3 = mk(); Engine.noteTrainingOpened(s3); Engine.cancelTraining(s3);
  eq([s3.strength, s3.weight, s3.train].join(','), '1,40,1', 'Ver.1 cancel: counted, no weight or strength change');
}

console.log('10) 1997 battle: banner, four rounds, shot steps, suns / loss marks');
{
  const ph = fn('battle97Phase');
  eq(ph(0, true), 'banner', '0 ms banner');
  eq(ph(3000, true), 'intro', '3 s the Digimon blinks');
  eq(ph(5500, true), 'vs', 'VS');
  eq(ph(7500, true), 'shot', 'first attack leaves');
  eq(ph(8500, true), 'incoming', 'foe attack comes in');
  eq(ph(9500, true), 'hit', 'hit flash');
  eq(ph(21500, false, true), 'hit', 'v176 base: the loser takes the last hit too (forced hit on exchange four)');
  eq(ph(21500, true, false), 'hit', 'the winner still flashes on the last hit');
  eq(ph(23500, true, false), 'result', 'result after four rounds');
  eq(ph(23500, false, false), 'hold', 'no corner marks until win or loss is known');
  ok(/ms97 >= BATTLE97_MS/.test(ui) && /var ms97 = battle97Clock\(\)/.test(ui), 'battle ends on the real-LCD clock');
  ok(/var outCol = shotDot97\(8 - progress \* 12, 8, -4\);/.test(ui) && /shotAt\(selfAtk, outCol, selfRow0, false\)/.test(ui), 'outgoing attack flies left and stays right-pointing');
  ok(/var inCol = shotDot97\(-4 \+ progress \* 12, -4, 8\);/.test(ui) && /shotAt\(foeAtk, inCol, foeRow0, true\)/.test(ui), 'incoming attack flies right, flipped');
  ok(/var selfRow0 = 0;/.test(ui) && /isRound4 && win && !loss/.test(ui) && /shotAt\(selfAtk, outCol, selfRow0 \+ 8, false\)/.test(ui), 'the winner fires a second shot on the fourth exchange');
  ok(/var foeRow0 = 0;/.test(ui) && /isRound4 && loss && !win/.test(ui) && /shotAt\(foeAtk, inCol, foeRow0 \+ 8, true\)/.test(ui), 'the loser receives that second shot');
  const resultBranch = ui.slice(ui.indexOf("if (ph === 'result') {"), ui.indexOf("if (ph === 'hold' && ms >= 23500)"));
  ok(/sun97', corners\[ci\]\[0\], corners\[ci\]\[1\]/.test(resultBranch) && (resultBranch.match(/blitGlyph97\('skull97'/g) || []).length === 4, 'v176: win blinks four suns, loss blinks four corner skulls (skull97)');
  ok(/EMO97_BEATS/.test(resultBranch) && !/drawTrainLoseBeats97/.test(resultBranch), 'v176: result = 8 beats = 4 times; the battle loss no longer draws the training cross');
  ok(/result: \(v\.outcomeReady \|\| linkEnded \|\| v\.done\) \? \(effectiveWon \? 'win' : 'loss'\) : ''/.test(ui), 'link battle never treats empty result as loss');
  ok(/if \(!is1997Brick\(\)\) \{[\s\S]*playPose\(battleFx\.result/.test(ui), '1997 CPU battle skips the second pose hop');
  ok(/v\.phase === 'end' && \(v\.ms \|\| 0\) >= 23500 \+ EMO97_MS/.test(ui), '1997 link closes only after the full 4-time result (23500 + 4000 ms)');
  ok(/!battleFx\.recorded/.test(ui), '1997 CPU battle records when the LCD fight ends, not at start');
  ok(/start1997CpuBattle/.test(fs.readFileSync(path.join(__dirname, '../js/battle.js'), 'utf8')),
    'CPU fight bundles seed, result, and hits for the LCD');
  ok(/function normalizeBattleResult/.test(ui), 'loss and lose share the same battle sprites');
}

console.log('11) lights off, heal sun, grave number, integer dots');
{
  eq(LO.playfieldMode({ lights: false, sleeping: true }, 'play', 'dm1997'), 'blank-dark', 'lamp off → dark');
  eq(LO.playfieldMode({ lights: false, dead: true }, 'play', 'dm1997'), 'paper', 'the grave is never hidden');
  eq(LO.playfieldMode({ lights: false }, 'food', 'dm1997'), 'paper', 'menus still paint');
  ok(/if \(is1997PlayDark\(\)\) \{ drawDarkSleepZ\(\); return; \}/.test(ui), 'dark screen shows only the zZ');
  ok(/function v1ActionOnGlass\(\)/.test(ui) && /if \(v1ActionOnGlass\(\)\) return false;/.test(ui), 'eat, flush and heal stay lit while the lamp is off');
  ok(!/rgba\(16, 20, 28, 0\.28\)/.test(ui), 'old half-dim overlay is gone');
  ok(/var happyMs = \(is1997Brick\(\) \|\| isDm20H\) \? EMO97_MS : 1600;/.test(ui) && /extra === 'heal' \|\| poseFx\.extra === 'flush'\) blitGlyph97\('sun97', sunCol, 1\)/.test(ui), 'heal: happy + sun, 4 times on 1997 & DM20 (4000 ms), 1600 ms elsewhere');
  ok(/drawRightNumber\(I, age, 29(?: - gs)?, 5\)/.test(ui), "grave shows the survival number (v228: slides with the flush wave)");
  const sz = fn('lcdIntegerSize');
  for (const [w, h, dpr] of [[300, 150, 2], [347, 171, 3], [181, 90, 1], [520, 262, 2.625]]) {
    const r = sz(w, h, 32, 16, dpr);
    ok(r && Number.isInteger(r.k) && r.w <= w + 1e-9 && r.h <= h + 1e-9, `integer dot ${w}x${h}@${dpr}: k=${r && r.k}`);
    ok(r && Math.abs(r.w * dpr / 32 - r.k) < 1e-9, 'every dot is k whole device pixels');
  }
  eq((ui.match(/function sizeLcd\(\)/g) || []).length, 1, 'one sizeLcd (no dead duplicate)');
}

console.log('12) 1997 clock: small seconds digits like the manual SET mock-up');
{
  const body = ui.match(/function drawClock1997[\s\S]*?\n  \}/)[0];
  ok(/drawSmallNumber\(ctx, shownSec, fx\(L\.secX\), fy\(L\.secY\), ITEM, 2\)/.test(body), 'seconds are 2 small digits at ITEM scale (same dot size)');
  ok(!/triangle/.test(body), 'no triangles on the 1997 clock');
  ok(/var shownSec = setting \? 0 : s;/.test(body), 'SET screen reads 00, as in the manual');
  ok(/if \(jpHour\) \{ drawClock1997\(I, setting, blinkOn, isAM, h, min, s\); return; \}/.test(ui), '1997 uses its own clock face; other devices keep theirs');
  const L = fn('clock1997Layout')();
  ok(L.hourX + 9 < L.colonX && L.colonX < L.minX, 'hour, colon, minutes do not overlap');
  ok(L.minX + 9 < L.secX, 'seconds start right of the minutes');
  ok(L.secX + 4 + 3 <= 32, 'two 3-wide seconds digits fit in 32 columns');
  ok(L.bigY + 7 <= L.amY, 'big digits (7 rows) end above AM/PM');
  ok(L.secY + 5 === L.bigY + 7, 'seconds bottom-align with the big digits');
  ok(L.amY + 8 <= 16 && L.setY + 6 <= 16, 'AM/PM and SET stay inside 16 rows');
}

console.log('13) 1997: A after the last icon goes home with no icon (firmware §9)');
{
  const m = ui.match(/function cycleSel\(\) \{[\s\S]*?\n  \}/);
  ok(!!m, 'cycleSel found');
  const mk = (fam) => new Function('var view = "play", sel = 6, statusPage = 0, statusPet = 0, foodSel = 0, battleSel = 0, lightSel = 0, albumSel = 0, albumPose = 0, connectSel = 0;' +
    'function currentDevice() { return { family: ' + JSON.stringify(fam) + ' }; }' +
    'function is1997Brick() { return ' + JSON.stringify(fam === 'dm1997') + '; }' +
    'function grave97Home() { return false; }' +
    'function selectable() { return ["STATUS","FEED","TRAIN","BATTLE","FLUSH","LIGHT","MEDIC"]; }' +
    'function statusPages() { return [1,2,3,4,5]; } function battleMenuItems() { return []; }' +
    m[0] + '; return { a: function () { cycleSel(); return sel; } };')();
  const b = mk('dm1997');
  eq(b.a(), -1, '1997: A on MEDIC → home, no icon');
  eq(b.a(), 0, '1997: next A → STATUS');
  const d = mk('dm20');
  eq(d.a(), -1, 'DM20: A on last icon → home, no icon (matches 1997)');
  eq(d.a(), 0, 'DM20: next A → STATUS');
  const p = mk('pendulum');
  eq(p.a(), 0, 'Pendulum unchanged: wraps to STATUS');
}

console.log('14) 1997 integer dots never leave a paper frame (border fix)');
{
  const place = fn('lcdPlace');
  const size = fn('lcdIntegerSize');
  for (const [l, t, w, h, dpr] of [[133.906, 149.44, 176.578, 87.406, 2], [168.28, 254.47, 304.08, 150.53, 2], [206.41, 149.44, 176.58, 87.41, 3]]) {
    const f = size(w, h, 32, 16, dpr);
    const p = place(l, t, w, h, f, dpr);
    ok(Math.abs((l + p.left) * dpr - Math.round((l + p.left) * dpr)) < 1e-6 && Math.abs((t + p.top) * dpr - Math.round((t + p.top) * dpr)) < 1e-6, `canvas lands on whole device px (${w}x${h}@${dpr})`);
    ok(p.left >= 0 && p.top >= 0 && p.left + f.w <= w + 0.5 / dpr && p.top + f.h <= h + 0.5 / dpr, 'canvas stays inside the window');
  }
  ok(/var dotsW = FW, dotsH = FH;/.test(ui), 'dot grid comes from the logical 32x16 LCD, not a stale canvas buffer');
  ok(!/Math\.round\(c\.width \/ DOT\)/.test(ui), 'old stale-buffer dot count is gone (it gave 40x24 → non-square dots)');
  ok(/win\.style\.setProperty\('--lcd-bleed', css\);\s*win\.classList\.add\('has-bleed'\);/.test(ui), 'margins get the scene bleed');
  ok(/if \(lcdFit\) updateLcdBleed\(\);/.test(ui), 'bleed follows the backdrop version');
  const css = fs.readFileSync(path.join(__dirname, '../css/style.css'), 'utf8');
  const iBleed = css.indexOf('.lcd-window.has-bleed {'), iDark = css.indexOf('.lcd-window.is-dark {');
  ok(iBleed > 0 && /background: var\(--lcd-bleed, var\(--lcd-paper\)\)/.test(css), 'CSS paints the bleed behind the canvas');
  ok(iDark > iBleed, 'lights-off dark still wins over the bleed');
  const grad = fn('lcdBleedGradient', 'function bleedColour(h) { return h; }');
  const bg = { pal: ['#111111', '#222222'], rows: Array.from({ length: 16 }, (_, y) => (y < 8 ? '0' : '1').repeat(32)) };
  const g = grad(bg, 0, { top: 3.5, dot: 5, winH: 87.4 });
  ok(/^linear-gradient\(to bottom, #111111 0\.000px/.test(g), 'top margin continues row 0');
  ok(/#222222 87\.400px\)$/.test(g), 'bottom margin continues row 15 to the window edge');
  ok(/#111111 43\.500px, #222222 43\.500px/.test(g), 'row edges line up with the canvas dots');
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);

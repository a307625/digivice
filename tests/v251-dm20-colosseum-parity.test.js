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
    drawHitBurst: (dark) => calls.push({ k: 'burst', dark: !!dark }),
    drawBang: () => calls.push({ k: 'bang' }),
    drawPowerBar: (x, presses, full, showBase) => calls.push({ k: 'bar', x: x / DOT, presses, full, showBase: !!showBase }),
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

// 3. Pre-battle intro sequence -> BATTLE banner -> post-banner step right -> charge
{
  const now = Date.now();
  // Tag enemy preview beat 0 (0..500 ms): leader idle1, partner attack
  const hIntroE0 = host({ charge: { on: true, tag: true, phase: 'ready', foe: 'devimon', foePartner: 'meramon', partner: 'garurumon', introAt: now, introEnemyUntil: now + 1000, introSelfUntil: now + 2000, bannerUntil: now + 3000, postBannerUntil: now + 4250 } });
  UI.drawCharge(hIntroE0);
  ok(hIntroE0.calls.some((c) => c.k === 'mon' && c.id === 'devimon' && c.x === 8 && c.fr === 'idle1' && c.flip === true), 'tag enemy intro beat 0: leader crouches in idle1');
  ok(hIntroE0.calls.some((c) => c.k === 'mon' && c.id === 'meramon' && c.x === -8 && c.fr === 'attack' && c.flip === true), 'tag enemy intro beat 0: partner in attack pose');

  // Tag enemy preview beat 1 (500..1000 ms): leader attack, partner idle1
  const hIntroE1 = host({ charge: { on: true, tag: true, phase: 'ready', foe: 'devimon', foePartner: 'meramon', partner: 'garurumon', introAt: now - 600, introEnemyUntil: now + 400, introSelfUntil: now + 1400, bannerUntil: now + 2400, postBannerUntil: now + 3650 } });
  UI.drawCharge(hIntroE1);
  ok(hIntroE1.calls.some((c) => c.k === 'mon' && c.id === 'devimon' && c.x === 8 && c.fr === 'attack'), 'tag enemy intro beat 1: leader switches to attack');
  ok(hIntroE1.calls.some((c) => c.k === 'mon' && c.id === 'meramon' && c.x === -8 && c.fr === 'idle1'), 'tag enemy intro beat 1: partner switches to idle1');

  // Tag self preview beat 0 (0..500 ms): leader idle1, partner attack; beat 1 (500..1000 ms): leader attack, partner idle1
  const hIntroS0 = host({ charge: { on: true, tag: true, phase: 'ready', foe: 'devimon', foePartner: 'meramon', partner: 'garurumon', introAt: now - 1200, introEnemyUntil: now - 200, introSelfUntil: now + 800, bannerUntil: now + 1800, postBannerUntil: now + 3050 } });
  UI.drawCharge(hIntroS0);
  ok(hIntroS0.calls.some((c) => c.k === 'mon' && c.id === 'greymon' && c.x === 8 && c.fr === 'idle1') && hIntroS0.calls.some((c) => c.k === 'mon' && c.id === 'garurumon' && c.x === 24 && c.fr === 'attack'), 'tag self intro beat 0: leader idle1, partner attack');

  const hIntroS1 = host({ charge: { on: true, tag: true, phase: 'ready', foe: 'devimon', foePartner: 'meramon', partner: 'garurumon', introAt: now - 1600, introEnemyUntil: now - 600, introSelfUntil: now + 400, bannerUntil: now + 1400, postBannerUntil: now + 2650 } });
  UI.drawCharge(hIntroS1);
  ok(hIntroS1.calls.some((c) => c.k === 'mon' && c.id === 'greymon' && c.x === 8 && c.fr === 'attack') && hIntroS1.calls.some((c) => c.k === 'mon' && c.id === 'garurumon' && c.x === 24 && c.fr === 'idle1'), 'tag self intro beat 1: leader attack, partner idle1');

  const h = host({ charge: { on: true, tag: false, phase: 'ready', bannerUntil: now + 1000 } });
  UI.drawCharge(h);
  ok(h.calls.some((c) => c.k === 'dots' && c.len === 16), 'Colosseum shows 16-row BATTLE banner when bannerUntil active');
  eq(h.calls.filter((c) => c.k === 'mon').length, 0, 'no Digimon drawn over BATTLE banner');

  const hPost0 = host({ charge: { on: true, tag: true, phase: 'ready', partner: 'garurumon', bannerUntil: now - 100, postBannerUntil: now + 1400 } });
  UI.drawCharge(hPost0);
  eq(hPost0.calls.filter((c) => c.k === 'mon').map((m) => [m.id, m.x, m.fr]), [['greymon', 8, 'idle1'], ['garurumon', 24, 'attack']], 'tag post-banner beat 0 (px=8, 0..500ms): leader idle1, partner attack');

  const hPost1 = host({ charge: { on: true, tag: true, phase: 'ready', partner: 'garurumon', bannerUntil: now - 600, postBannerUntil: now + 900 } });
  UI.drawCharge(hPost1);
  eq(hPost1.calls.filter((c) => c.k === 'mon').map((m) => [m.id, m.x, m.fr]), [['greymon', 12, 'attack'], ['garurumon', 28, 'idle1']], 'tag post-banner beat 1 (px=12, 500..1000ms): leader attack, partner idle1');

  const hPost2 = host({ charge: { on: true, tag: true, phase: 'ready', partner: 'garurumon', bannerUntil: now - 1100, postBannerUntil: now + 400 } });
  UI.drawCharge(hPost2);
  eq(hPost2.calls.filter((c) => c.k === 'mon').map((m) => [m.id, m.x, m.fr]), [['greymon', 16, 'idle1']], 'tag post-banner beat 2 (px=16, 1000..1500ms): leader alone returns to idle1 before "!"');

  const hSingleIntroE0 = host({ charge: { on: true, tag: false, phase: 'ready', foe: 'devimon', introAt: now, introEnemyUntil: now + 800, introSelfUntil: now + 1600, bannerUntil: now + 2600, postBannerUntil: now + 3200 } });
  UI.drawCharge(hSingleIntroE0);
  ok(hSingleIntroE0.calls.some((c) => c.k === 'mon' && c.id === 'devimon' && c.x === 0 && c.fr === 'idle1' && c.flip === true), 'single enemy intro beat 0: crouches in idle1 on left (x=0)');

  const hSingleIntroE1 = host({ charge: { on: true, tag: false, phase: 'ready', foe: 'devimon', introAt: now - 500, introEnemyUntil: now + 300, introSelfUntil: now + 1100, bannerUntil: now + 2100, postBannerUntil: now + 2700 } });
  UI.drawCharge(hSingleIntroE1);
  ok(hSingleIntroE1.calls.some((c) => c.k === 'mon' && c.id === 'devimon' && c.x === 0 && c.fr === 'attack' && c.flip === true), 'single enemy intro beat 1: switches to attack');

  const hSingleIntroS0 = host({ charge: { on: true, tag: false, phase: 'ready', foe: 'devimon', introAt: now - 900, introEnemyUntil: now - 100, introSelfUntil: now + 700, bannerUntil: now + 1700, postBannerUntil: now + 2300 } });
  UI.drawCharge(hSingleIntroS0);
  ok(hSingleIntroS0.calls.some((c) => c.k === 'mon' && c.id === 'greymon' && c.x === 16 && c.fr === 'idle1'), 'single self intro beat 0: crouches in idle1 on right (x=16)');

  const hSingleIntroS1 = host({ charge: { on: true, tag: false, phase: 'ready', foe: 'devimon', introAt: now - 1300, introEnemyUntil: now - 500, introSelfUntil: now + 300, bannerUntil: now + 1300, postBannerUntil: now + 1900 } });
  UI.drawCharge(hSingleIntroS1);
  ok(hSingleIntroS1.calls.some((c) => c.k === 'mon' && c.id === 'greymon' && c.x === 16 && c.fr === 'attack'), 'single self intro beat 1: switches to attack');

  // BATTLE_BANNER_DM20 matches 1997 BATTLE_BANNER_97 verbatim
  const b97Match = uiSrc.match(/var BATTLE_BANNER_97 = \[([\s\S]*?)\];/);
  const b97Rows = b97Match ? b97Match[1].match(/'[^']*'/g).map((s) => s.slice(1, -1)) : [];
  eq(UI.BATTLE_BANNER, b97Rows, 'DM20 BATTLE_BANNER matches 1997 BATTLE_BANNER_97 verbatim');
}

const STEP = UI.BATTLE_STEP_MS;
const LAUNCH = UI.BATTLE_LAUNCH_MS;
const IN_START = LAUNCH + UI.BATTLE_SHOT_MS;
const HIT_START = IN_START + UI.BATTLE_IN_MS;
const DODGE_START = IN_START + UI.BATTLE_IN_DODGE_MS;

// 4. 6-step Attack wind-up in idle1 (+1,-1 -> +2,-2 -> +3,-1 -> +4,0 -> +3,0 -> +2,0) + Outgoing shot (16 dots @ 50 ms/dot)
const log = [
  { side: 'self', dmg: 2, hit: true, selfHp: 10, foeHp: 8 },
  { side: 'foe', dmg: 2, hit: false, selfHp: 10, foeHp: 8 }
];
{
  const expectedWindup = [[17, -1], [18, -2], [19, -1], [20, 0], [19, 0], [18, 0]];
  expectedWindup.forEach(([ex, ey], wi) => {
    const hw = host({ battleFx: { ms: wi * UI.BATTLE_WINDUP_STEP_MS + 50, tag: false, log, hpMax: 10, foe: 'devimon', result: 'win' } });
    UI.drawBattle(hw);
    eq(hw.calls.filter((c) => c.k === 'mon').map((m) => [m.id, m.x, m.y, m.fr]), [['greymon', ex, ey, 'idle1']],
      'attack wind-up step ' + wi + ': (' + ex + ',' + ey + ') in idle1');
  });
}
const outCols = new Set();
for (let ms = LAUNCH; ms < IN_START; ms += 50) {
  const h = host({ battleFx: { ms, tag: false, log, hpMax: 10, foe: 'devimon', result: 'win' } });
  UI.drawBattle(h);
  const shots = h.calls.filter((c) => c.k === 'item');
  ok(shots.length === 1 && Number.isInteger(shots[0].x) && shots[0].y === 0, 'outgoing ms=' + ms + ' single shot on integer LCD dot at y=0');
  eq(h.getHpFills(), 0, 'outgoing ms=' + ms + ' has no HP bar');
  outCols.add(shots[0].x);
}
eq(outCols.size, 16, 'outgoing shot steps dot-by-dot across all 16 integer LCD columns in 800 ms (50 ms/dot)');

// 5. Incoming phase (1400..2199 ms): defender crouches in idle1 on left (x=0), incoming shot from right at y=0, bottom HP bar ALWAYS shown
{
  const h = host({ battleFx: { ms: IN_START + 400, tag: false, log, hpMax: 10, foe: 'devimon', result: 'win' } });
  UI.drawBattle(h);
  const ms = h.calls.filter((c) => c.k === 'mon');
  eq(ms.map((m) => [m.id, m.x, m.fr, m.flip]), [['devimon', 0, 'idle1', true]], 'incoming: foe on left crouches in idle1 facing right');
  const shots = h.calls.filter((c) => c.k === 'item');
  ok(shots.length === 1 && Number.isInteger(shots[0].x) && shots[0].y === 0, 'incoming single shot on integer LCD dot at y=0');
  ok(h.getHpFills() > 0, 'incoming shows bottom HP bar throughout');
}

// 6. Impact phase (2200..3399 ms):
//    - Single: white jagged burst (0..200 ms) -> dark jagged burst (200..400 ms) -> hurt pose + 10-box gridded HP bar
//    - Tag: 4 alternating 250 ms beats of 7x7 spark ✦ <-> 16x16 hit burst + smooth 32-col HP bar
{
  const hSingleW = host({ battleFx: { ms: HIT_START + 100, tag: false, log, hpMax: 10, foe: 'devimon', result: 'win' } });
  UI.drawBattle(hSingleW);
  ok(hSingleW.calls.some((c) => c.k === 'burst' && c.dark === false), 'single impact 0..200 ms draws white jagged burst');

  const hSingleB = host({ battleFx: { ms: HIT_START + 300, tag: false, log, hpMax: 10, foe: 'devimon', result: 'win' } });
  UI.drawBattle(hSingleB);
  ok(hSingleB.calls.some((c) => c.k === 'burst' && c.dark === true), 'single impact 200..400 ms draws dark jagged burst');

  const hSingleHurt = host({ battleFx: { ms: HIT_START + 500, tag: false, log, hpMax: 10, foe: 'devimon', result: 'win' } });
  UI.drawBattle(hSingleHurt);
  ok(hSingleHurt.calls.some((c) => c.k === 'mon' && c.id === 'devimon' && c.fr === 'hurt'), 'single impact 400..1200 ms draws defender hurt');
  ok(hSingleHurt.getHpFills() > 0, 'single impact draws 10-box gridded bottom HP bar');
  eq(hSingleHurt.calls.filter((c) => c.k === 'num').length, 0, 'no invented floating damage number');

  // Tag impact: 7x7 hollow diamond spark -> 16x16 hit burst
  const hSpark = host({ battleFx: { ms: HIT_START + 100, tag: true, log, hpMax: 30, foe: 'devimon', partner: 'garurumon', foePartner: 'meramon', result: 'win' } });
  UI.drawBattle(hSpark);
  eq(hSpark.calls.filter((c) => c.k === 'mon').length, 0, 'tag impact beat 0 hides defender during 7x7 hollow diamond spark');
  ok(hSpark.calls.filter((c) => c.k === 'rect' && c.y < 12).length >= 16, 'tag impact beat 0 draws 7x7 hollow diamond spark');
  ok(hSpark.getHpFills() > 0, 'tag impact beat 0 draws smooth bottom HP bar');

  const hBurst = host({ battleFx: { ms: HIT_START + 350, tag: true, log, hpMax: 30, foe: 'devimon', partner: 'garurumon', foePartner: 'meramon', result: 'win' } });
  UI.drawBattle(hBurst);
  ok(!hBurst.calls.some((c) => c.k === 'item' && c.n === 'hit'), 'tag impact beat 1 does not use orange ITEMS.hit crosshair');
  const burstDots = hBurst.calls.filter((c) => c.k === 'rect' && c.y < 12 && c.x < 16);
  ok(burstDots.length >= 60, 'tag impact beat 1 draws 16x16 monochrome diagonal-X burst covering defender');
  ok(!burstDots.some((c) => (c.x === 7 || c.x === 8) && (c.y === 7 || c.y === 8)), 'tag impact 16x16 burst has hollow center');
  eq(hBurst.calls.filter((c) => c.k === 'mon').length, 0, 'tag impact beat 1 hides defender');
  ok(hBurst.getHpFills() > 0, 'tag impact beat 1 keeps smooth bottom HP bar visible');

  // v318: Shared DMC-coloured Ver.20th blast bitmaps (8x8 hollow star & 16x16 diagonal-X burst)
  eq([UI.HIT_SPARK.length, UI.HIT_SPARK[0].length], [8, 8], 'DM20_HIT_SPARK is 8x8');
  ok(UI.HIT_SPARK[3].slice(3, 5) === '..' && UI.HIT_SPARK[4].slice(3, 5) === '..', 'DM20_HIT_SPARK center 2x2 is hollow');
  eq([UI.BLAST_LARGE.length, UI.BLAST_LARGE[0].length], [16, 16], 'DM20_BLAST_LARGE is 16x16');
  ok(UI.BLAST_LARGE[7].slice(6, 10) === '....' && UI.BLAST_LARGE[8].slice(6, 10) === '....', 'DM20_BLAST_LARGE center is hollow');
  ok(UI.BLAST_LARGE[0].slice(7, 9) === '..' && UI.BLAST_LARGE[15].slice(7, 9) === '..', 'DM20_BLAST_LARGE is diagonal X (no vertical + bar at top/bottom)');
  ok(UI.BLAST_PAL && UI.BLAST_PAL.length >= 6 && /^#[0-9a-f]{6}$/i.test(UI.BLAST_PAL[3]), 'DM20_BLAST_PAL provides DMC fire colours');

  // Post-hit transition (3400..3599 ms):
  // - Single non-KO hit: HP bar disappears, defender stays in place in idle1 ready for Attack flow
  // - Tag hit: blank clear before swap
  const hSinglePostHit = host({ battleFx: { ms: HIT_START + UI.BATTLE_HIT_MS + 100, tag: false, log, hpMax: 10, foe: 'devimon', result: 'win' } });
  UI.drawBattle(hSinglePostHit);
  eq(hSinglePostHit.calls.filter((c) => c.k === 'mon').map((m) => [m.id, m.x, m.fr, m.flip]), [['devimon', 0, 'idle1', true]],
    'single post-hit: defender stays in place in idle1 ready for attack flow');
  eq(hSinglePostHit.getHpFills(), 0, 'single post-hit: HP bar disappears before attack flow');

  const hTagClear = host({ battleFx: { ms: HIT_START + UI.BATTLE_HIT_MS + 100, tag: true, log, hpMax: 30, foe: 'devimon', partner: 'garurumon', foePartner: 'meramon', result: 'win' } });
  UI.drawBattle(hTagClear);
  eq(hTagClear.calls.length, 0, 'tag post-hit clear sub-phase leaves LCD blank before swap');
}

// 7. Win celebration: Single centered at x=8 + 4 corner suns; Tag 3-stage (Fighter 1 solo -> Partner solo -> Pair + center suns)
{
  const singleBfx = { tag: false, log, hpMax: 10, foe: 'devimon', result: 'win' };
  const overSingle = UI.battleStepsMs(singleBfx);
  const hs = host({ battleFx: Object.assign({ ms: overSingle + 600 }, singleBfx) });
  UI.drawBattle(hs);
  eq(hs.calls.filter((c) => c.k === 'mon').map((m) => [m.id, m.x, m.y, m.fr]), [['greymon', 8, 0, 'happy']], 'single win centered at x=8 on ground (y=0, no 1-dot hop)');

  const tagWinBfx = { tag: true, log, hpMax: 30, foe: 'devimon', partner: 'garurumon', foePartner: 'meramon', result: 'win' };
  const overTag = UI.battleStepsMs(tagWinBfx);
  const ht1 = host({ battleFx: Object.assign({ ms: overTag + 600 }, tagWinBfx) });
  UI.drawBattle(ht1);
  eq(ht1.calls.filter((c) => c.k === 'mon').map((m) => [m.id, m.x, m.y, m.fr]), [['greymon', 8, 0, 'happy']], 'tag win stage 1 (0..1s): Fighter 1 solo centered on ground');

  const ht2 = host({ battleFx: Object.assign({ ms: overTag + 1600 }, tagWinBfx) });
  UI.drawBattle(ht2);
  eq(ht2.calls.filter((c) => c.k === 'mon').map((m) => [m.id, m.x, m.y, m.fr]), [['garurumon', 8, 0, 'happy']], 'tag win stage 2 (1..2s): Partner solo centered on ground');

  const ht3 = host({ battleFx: Object.assign({ ms: overTag + 2600 }, tagWinBfx) });
  UI.drawBattle(ht3);
  eq(ht3.calls.filter((c) => c.k === 'mon').map((m) => [m.id, m.x, m.y, m.fr, m.flip]),
    [['greymon', -4, 0, 'happy', true], ['garurumon', 20, 0, 'happy', false]],
    'tag win stage 3 (2..4s, beat 5): left 12 cols (-4..11, facing right) & right 12 cols (20..31, facing left) on ground');
  ok(ht3.calls.filter((c) => c.k === 'rect').length >= 20, 'tag win stage 3 beat 5 draws stacked center suns in cols 12..19');
  // v313: tag win stage 3 blinks at 2 Hz (beat 6 = idle0 + suns off, beat 7 = happy + suns on)
  const ht3Off = host({ battleFx: Object.assign({ ms: overTag + 3100 }, tagWinBfx) });
  UI.drawBattle(ht3Off);
  eq(ht3Off.calls.filter((c) => c.k === 'mon').map((m) => [m.id, m.fr]), [['greymon', 'idle0'], ['garurumon', 'idle0']], 'tag win stage 3 beat 6 blinks to idle0');
  eq(ht3Off.calls.filter((c) => c.k === 'rect').length, 0, 'tag win stage 3 beat 6 hides stacked center suns');
  const ht3On = host({ battleFx: Object.assign({ ms: overTag + 3600 }, tagWinBfx) });
  UI.drawBattle(ht3On);
  eq(ht3On.calls.filter((c) => c.k === 'mon').map((m) => [m.id, m.fr]), [['greymon', 'happy'], ['garurumon', 'happy']], 'tag win stage 3 beat 7 blinks back to happy');
  ok(ht3On.calls.filter((c) => c.k === 'rect').length >= 20, 'tag win stage 3 beat 7 shows stacked center suns again');

  // v313: Single & Tag defeat unified (2 Hz idle0 <-> hurt + Ver.20th skulls, grounded, no drawBattleGloom)
  const singleLossBfx = { tag: false, log, hpMax: 10, foe: 'devimon', result: 'loss' };
  const overSL = UI.battleStepsMs(singleLossBfx);
  eq(UI.battleEndMs(singleLossBfx), 4000, 'single loss result lasts 4000 ms (8 beats = 4 blinks)');
  const hslOff = host({ battleFx: Object.assign({ ms: overSL + 100 }, singleLossBfx) });
  UI.drawBattle(hslOff);
  eq(hslOff.calls.filter((c) => c.k === 'mon').map((m) => [m.id, m.x, m.y, m.fr]), [['greymon', 8, 0, 'idle0']], 'single loss off beat: idle0 grounded');
  eq(hslOff.calls.filter((c) => c.k === 'rect').length, 0, 'single loss off beat: skulls hidden');
  const hslOn = host({ battleFx: Object.assign({ ms: overSL + 600 }, singleLossBfx) });
  UI.drawBattle(hslOn);
  eq(hslOn.calls.filter((c) => c.k === 'mon').map((m) => [m.id, m.x, m.y, m.fr]), [['greymon', 8, 0, 'hurt']], 'single loss on beat: hurt grounded');
  ok(hslOn.calls.filter((c) => c.k === 'rect').length >= 100, 'single loss on beat: draws 4 corner Ver.20th skulls');

  const tagLossBfx = { tag: true, log, hpMax: 30, foe: 'devimon', partner: 'garurumon', foePartner: 'meramon', result: 'loss' };
  const overTL = UI.battleStepsMs(tagLossBfx);
  const htlOff = host({ battleFx: Object.assign({ ms: overTL + 100 }, tagLossBfx) });
  UI.drawBattle(htlOff);
  eq(htlOff.calls.filter((c) => c.k === 'mon').map((m) => [m.id, m.x, m.y, m.fr, m.flip]),
    [['greymon', -4, 0, 'idle0', false], ['garurumon', 20, 0, 'idle0', false]], 'tag loss off beat: idle0 unflipped grounded');
  eq(htlOff.calls.filter((c) => c.k === 'rect').length, 0, 'tag loss off beat: center skulls hidden');
  const htlOn = host({ battleFx: Object.assign({ ms: overTL + 600 }, tagLossBfx) });
  UI.drawBattle(htlOn);
  eq(htlOn.calls.filter((c) => c.k === 'mon').map((m) => [m.id, m.x, m.y, m.fr, m.flip]),
    [['greymon', -4, 0, 'hurt', false], ['garurumon', 20, 0, 'hurt', false]], 'tag loss on beat: hurt unflipped grounded');
  ok(htlOn.calls.filter((c) => c.k === 'rect').length >= 50, 'tag loss on beat: draws 2 stacked center skulls');

  // v313: DM20 Link Battle result uses hurt + 4 corner skulls on loss (not 1997 angry) and happy + 4 corner suns on win
  const dm20UiSrc = fs.readFileSync(path.join(root, 'js/devices/dm20/ui.js'), 'utf8');
  ok(!/drawBattleGloom/.test(dm20UiSrc), 'invented drawBattleGloom sweat drops & dy hop removed');
  ok(/if \(ph === 'result'\)[\s\S]{0,450}drawFourCornerSkulls\(\)/.test(dm20UiSrc), 'DM20 Link result handles hurt + 4 corner skulls directly');
  const battleFxFn = uiSrc.slice(uiSrc.indexOf('function drawBattleFx('), uiSrc.indexOf('function drawGrave('));
  ok(!/selfDy|foeDy|-DOT/.test(battleFxFn), 'drawBattleFx fallback has no vertical -DOT hop');

  ok(!/poseFx\.name === 'happy'[\s\S]{0,140}my = fy\(0\) - DOT/.test(uiSrc), 'main-screen happy stays on ground for both 1997 & DM20 (no 1-dot hop)');
  // v315: DM20 single & dual-pet happy / angry alternate at 2 Hz synced to poseBeatNow()
  const monFrameSrc = uiSrc.slice(uiSrc.indexOf('function monFrame('), uiSrc.indexOf('function monFrame(') + 1800);
  ok(/poseFx\.name === 'happy'[\s\S]{0,220}isDm20F[\s\S]{0,200}poseBeatNow\(\)[\s\S]{0,120}\? 'happy' : 'idle0'/.test(monFrameSrc),
    'DM20 single-pet happy alternates happy/idle0 on poseBeatNow()');
  ok(/poseFx\.name === 'angry'[\s\S]{0,160}isDm20F[\s\S]{0,160}poseBeatNow\(\)[\s\S]{0,120}\? 'angry' : 'idle0'/.test(monFrameSrc),
    'DM20 single-pet angry alternates angry/idle0 on poseBeatNow()');
  const dualSrc = uiSrc.slice(uiSrc.indexOf('function drawDm20Dual('), uiSrc.indexOf('function drawDm20Dual(') + 2800);
  ok(/var pBeat = poseBeatNow\(\);[\s\S]{0,260}poseName === 'happy'[\s\S]{0,100}\? 'happy' : 'idle0'/.test(dualSrc),
    'DM20 dual-pet happy alternates happy/idle0 on poseBeatNow()');
  ok(/var pBeat = poseBeatNow\(\);[\s\S]{0,360}poseName === 'angry' \|\| poseName === 'heal_more'[\s\S]{0,100}\? 'angry' : 'idle0'/.test(dualSrc),
    'DM20 dual-pet angry/heal_more alternates angry/idle0 on poseBeatNow() (in phase with drawTrainLoseBeats97)');
  ok(uiSrc.includes("blitMon(p0.mon, fx(x0), fy(0), MON, fr0, flip0)"), 'DM20 dual-pet view stays strictly grounded (no alternating 1-dot hop)');
  ok(uiSrc.includes("function drawDm20QuestionEgg(col)") && uiSrc.includes("drawDm20QuestionEgg(8)"), 'DM20 2nd-egg slot draws pixel "?" Digitama icon');
  ok(uiSrc.includes("function syncDm20IconBar()"), 'DM20 icon bar syncs strictly inside actual LCD pixel grid width');
}

// 8. Official Bandai DM20 Colosseum UI fixes
// 8a. Colosseum dm20ColoGo sets intro + BATTLE bannerUntil + postBannerUntil
{
  const i = uiSrc.indexOf('  function dm20ColoGo(');
  const j = uiSrc.indexOf('  function dm20ColoCancel(', i);
  const coloGoSrc = uiSrc.slice(i, j);
  ok(/introEnemyUntil/.test(coloGoSrc) && /introSelfUntil/.test(coloGoSrc) && /bannerUntil/.test(coloGoSrc) && /postBannerUntil/.test(coloGoSrc),
    'Colosseum dm20ColoGo sets enemy/self intro, BATTLE banner, and post-banner step');
}

// 8g. Exact Dodge flow: triggered 2 dots before impact -> 4-step jump back in idle1 (+1,-1 -> +2,-2 -> +3,-1 -> +4,0) -> 4-step walk forward alternating idle0/idle1
{
  // Shot stops 2 dots before self (x=16 -> shot col 6, right edge 14 -> cols 14..15 empty)
  const hStop = host({ battleFx: { ms: STEP + DODGE_START - 20, tag: false, log, hpMax: 10, foe: 'devimon', result: 'win' } });
  UI.drawBattle(hStop);
  eq(hStop.calls.filter((c) => c.k === 'item')[0].x, 6, 'dodge incoming shot stops at col 6 (2 dots in front of self at x=16)');

  const dodgeBase = STEP + DODGE_START;
  const dodgeExpected = [
    [60,  17, -1, 'idle1', true],
    [190, 18, -2, 'idle1', true],
    [320, 19, -1, 'idle1', true],
    [500, 20,  0, 'idle1', true],
    [770, 19,  0, 'idle0', false],
    [920, 18,  0, 'idle1', false],
    [1070, 17, 0, 'idle0', false],
    [1220, 16, 0, 'idle1', false]
  ];
  dodgeExpected.forEach(([dt, ex, ey, efr, wantHp]) => {
    const hd = host({ battleFx: { ms: dodgeBase + dt, tag: false, log, hpMax: 10, foe: 'devimon', result: 'win' } });
    UI.drawBattle(hd);
    const m = hd.calls.filter((c) => c.k === 'mon')[0];
    eq([m.x, m.y, m.fr, m.flip], [ex, ey, efr, false], 'dodge +' + dt + 'ms: (' + ex + ',' + ey + ',' + efr + ') facing forward');
    eq(hd.getHpFills() > 0, wantHp, 'dodge +' + dt + 'ms HP bar visibility');
  });
}

// 8i. Tag partner swap animation: old slides back off screen (idle1) -> new partner 2 dots idle0 -> 4 dots idle1 -> 3 hops (+2,-2 / +2,0) to homeX
{
  const swapLog = [
    { side: 'foe',  dmg: 2, hit: true, selfHp: 28, foeHp: 30 }, // foe hits self -> self swaps on step 1
    { side: 'self', dmg: 2, hit: true, selfHp: 28, foeHp: 28 }
  ];
  const bfx = { tag: true, log: swapLog, hpMax: 30, foe: 'devimon', partner: 'garurumon', foePartner: 'meramon', result: 'win' };
  ok(UI.turnHasTagSwap(bfx, 1), 'turn 1 triggers Tag partner swap after self took damage on turn 0');
  const t1 = UI.battleTurnDurationMs(bfx, 0);
  // Old teammate (greymon) slides right off screen in idle1
  const hOut = host({ battleFx: Object.assign({ ms: t1 + 160 }, bfx) });
  UI.drawBattle(hOut);
  const mo = hOut.calls.filter((c) => c.k === 'mon')[0];
  ok(mo && mo.id === 'greymon' && mo.x > 16 && mo.fr === 'idle1', 'tag swap out: greymon slides backward off screen in idle1');
  // New partner (garurumon, minY=1) 8 discrete entry steps from right edge (x=32) to homeX=16:
  // v314: airborne steps (2, 4, 6) switch to tall idle0 flushed to LCD row 0 (y = -minY).
  const swapExpected = [
    [30, 0, 'idle0'], [28, 0, 'idle1'],
    [26, -1, 'idle0'], [24, 0, 'idle1'],
    [22, -1, 'idle0'], [20, 0, 'idle1'],
    [18, -1, 'idle0'], [16, 0, 'idle1']
  ];
  const mockTop = (id, fr) => ({ garurumon: 1, greymon: 0, koromon: 6 }[id] ?? 0);
  swapExpected.forEach(([ex, ey, efr], si) => {
    const hs = host({ monTopGapDots: mockTop, battleFx: Object.assign({ ms: t1 + UI.BATTLE_SWAP_OUT_MS + si * UI.BATTLE_SWAP_STEP_MS + 50 }, bfx) });
    UI.drawBattle(hs);
    const mn = hs.calls.filter((c) => c.k === 'mon')[0];
    eq([mn.id, mn.x, mn.y, mn.fr], ['garurumon', ex, ey, efr], 'tag swap in step ' + si + ': (' + ex + ',' + ey + ',' + efr + ')');
  });
  // Tall Digimon (minY=0) stays at y=0 in idle0 on jump beat; short Digimon (koromon, minY=6) rises to y=-6
  const bfxShort = Object.assign({}, bfx, { partner: 'koromon' });
  const hsShort = host({ monTopGapDots: mockTop, battleFx: Object.assign({ ms: t1 + UI.BATTLE_SWAP_OUT_MS + 2 * UI.BATTLE_SWAP_STEP_MS + 50 }, bfxShort) });
  UI.drawBattle(hsShort);
  const mnShort = hsShort.calls.filter((c) => c.k === 'mon')[0];
  eq([mnShort.id, mnShort.x, mnShort.y, mnShort.fr], ['koromon', 26, -6, 'idle0'], 'tag swap jump aligns short Digimon idle0 top flush with row 0 (y=-6)');

  const bfxTall = Object.assign({}, bfx, { partner: 'greymon' });
  const hsTall = host({ monTopGapDots: mockTop, battleFx: Object.assign({ ms: t1 + UI.BATTLE_SWAP_OUT_MS + 2 * UI.BATTLE_SWAP_STEP_MS + 50 }, bfxTall) });
  UI.drawBattle(hsTall);
  const mnTall = hsTall.calls.filter((c) => c.k === 'mon')[0];
  eq([mnTall.id, mnTall.x, mnTall.y, mnTall.fr], ['greymon', 26, 0, 'idle0'], 'tag swap jump keeps tall Digimon (minY=0) at y=0 in idle0');
}

// 8h. HP bar styles: Single = 10-box gridded full 32 cols (boxes 1..9 are 2 cols, box 10 is 3 cols, borders 0..31); Tag = smooth 32-col
{
  const sStyles = [];
  const hsHp = host({ PAPER: '#c6cbb8', battleFx: { ms: HIT_START + 500, tag: false, log, hpMax: 10, foe: 'devimon', result: 'win' } });
  const origS = hsHp.ctx.fillRect;
  hsHp.ctx.fillRect = function (x, y, w, h) {
    sStyles.push({ style: this.fillStyle, x: x / DOT, y: y / DOT, w: w / DOT, h: h / DOT });
    origS.call(this, x, y, w, h);
  };
  UI.drawBattle(hsHp);
  ok(sStyles.some((s) => s.y === 13 && s.h === 2 && s.w === 30 && s.style === '#c6cbb8'),
    'Single HP bar interior (row 13..14, 30 cols) cleared to LCD paper');
  ok(sStyles.some((s) => s.y === 12 && s.w === 32 && s.style === '#000'),
    'Single HP bar outer frame spans full 32 LCD columns (cols 0..31)');
  const divs = sStyles.filter((s) => s.y === 12 && s.w === 1 && s.h === 4 && s.style === '#000').map((s) => s.x);
  eq(divs, [0, 3, 6, 9, 12, 15, 18, 21, 24, 27, 31],
    'Single HP bar dividers at 0..27 plus right wall at 31 (rightmost 10th box is 3 cols wide)');
  eq(sStyles.filter((s) => s.y === 13 && s.w === 2 && s.h === 2 && s.style === '#000').length, 2,
    'Single HP bar fills 2 lost HP cells (2x2 each) from the left');

  // At 0 HP (KO), rightmost 10th box fills full 3 cols (x=28, w=3)
  const koStyles = [];
  const hKoHp = host({ PAPER: '#c6cbb8', battleFx: { ms: HIT_START + 500, tag: false, log: [{ side: 'self', dmg: 10, hit: true, selfHp: 10, foeHp: 0 }], hpMax: 10, foe: 'devimon', result: 'win' } });
  const origKo = hKoHp.ctx.fillRect;
  hKoHp.ctx.fillRect = function (x, y, w, h) {
    koStyles.push({ style: this.fillStyle, x: x / DOT, y: y / DOT, w: w / DOT, h: h / DOT });
    origKo.call(this, x, y, w, h);
  };
  UI.drawBattle(hKoHp);
  ok(koStyles.some((s) => s.x === 28 && s.y === 13 && s.w === 3 && s.h === 2 && s.style === '#000'),
    'Single HP bar rightmost 10th box fills 3x2 dots (cols 28..30) at 0 HP');

  const tStyles = [];
  const htHp = host({ PAPER: '#c6cbb8', battleFx: { ms: HIT_START + 600, tag: true, log, hpMax: 10, foe: 'devimon', partner: 'garurumon', foePartner: 'meramon', result: 'win' } });
  const origT = htHp.ctx.fillRect;
  htHp.ctx.fillRect = function (x, y, w, h) {
    tStyles.push({ style: this.fillStyle, x: x / DOT, y: y / DOT, w: w / DOT, h: h / DOT });
    origT.call(this, x, y, w, h);
  };
  UI.drawBattle(htHp);
  ok(tStyles.some((s) => s.y === 13 && s.h === 2 && s.w === 30 && s.style === '#c6cbb8'),
    'Tag HP bar interior (row 13..14, 30 cols) cleared to LCD paper before fill');
  ok(tStyles.some((s) => s.y === 12 && s.w === 32 && s.style === '#000'),
    'Tag HP bar outer frame spans full 32 LCD columns (cols 0..31)');
  ok(tStyles.some((s) => s.y === 13 && s.h === 2 && s.style === '#000' && s.w > 0 && s.w < 30),
    'Tag lost HP fills smoothly from the left in INK over the paper');
}

// 8b. Single charge IGNORES A during ready ("!") and ONLY starts counting after "!" disappears (go)
{
  const realNow = Date.now;
  let now = 10000;
  Date.now = () => now;
  try {
    let view = 'charge';
    let charge = {};
    let cpuCalls = 0;
    const h = host({ setView(v) { view = v; }, setCharge(c) { charge = c; }, cpuBattle() { cpuCalls++; } });
    Object.defineProperties(h, { view: { get() { return view; } }, charge: { get() { return charge; } } });
    global.Battle = { pickCpuFoe: () => 'devimon', chargeTier: (p) => Math.min(4, Math.floor(p / 2)) };
    UI.beginCharge(h, false);
    UI.chargeA(h); UI.chargeA(h);
    eq(charge.presses, 0, 'single charge IGNORES A while "!" (ready) is still visible');
    now += UI.READY_MS; UI.tickMinigame(h);
    eq(charge.phase, 'go', 'single charge advances ready -> go after "!" disappears');
    UI.chargeA(h); UI.chargeA(h); UI.chargeA(h);
    eq(charge.presses, 3, 'single charge counts A presses only during go phase');
    now += UI.CHARGE_MS; UI.tickMinigame(h);
    eq(charge.phase, 'hold', 'single charge enters post-mash result hold phase');
    eq(cpuCalls, 0, 'battle does not start before hold completes');
    UI.chargeA(h);
    eq(charge.presses, 3, 'A presses ignored during hold phase');
    const hDraw = host({ charge });
    UI.drawCharge(hDraw);
    ok(hDraw.calls.some((c) => c.k === 'bar'), 'single charge keeps final power bar visible during hold');
    now += UI.CHARGE_HOLD_MS; UI.tickMinigame(h);
    eq(cpuCalls, 1, 'battle starts after hold completes');
  } finally {
    Date.now = realNow;
    delete global.Battle;
  }
}

// 8c. Tag charge: "!" with leader in attack -> meter in idle1 (6-4-2 trapezoid @ 1.5x speed 167ms) -> lock flash attack -> idle1 mash (no 0-press ground bar) -> hold attack
{
  const hReady = host({ charge: { on: true, tag: true, phase: 'ready', meterIdx: 0 } });
  UI.drawCharge(hReady);
  ok(hReady.calls.some((c) => c.k === 'bang'), 'tag ready phase draws "!" prompt');
  eq(hReady.calls.filter((c) => c.k === 'mon').map((m) => [m.id, m.x, m.fr]), [['greymon', 16, 'attack']], 'tag ready phase shows leader alone in attack pose');

  eq(UI.TAG_METER_STEP_MS, 167, 'tag marquee runs at 1.5x speed (167 ms/step vs 250 ms)');
  const hMeter = host({ charge: { on: true, tag: true, phase: 'meter', meterIdx: 0 } });
  UI.drawCharge(hMeter);
  eq(hMeter.calls.filter((c) => c.k === 'mon').map((m) => [m.id, m.x, m.fr]), [['greymon', 16, 'idle1']], 'tag meter phase returns leader to idle1');
  const mRects = hMeter.calls.filter((c) => c.k === 'rect');
  const rowCounts = {};
  mRects.forEach((r) => { rowCounts[r.y] = (rowCounts[r.y] || 0) + 1; });
  eq([rowCounts[13], rowCounts[14], rowCounts[15]], [2, 4, 6], 'tag marquee draws 2-4-6 trapezoid (bottom 6, mid 4, top 2)');

  const realNow = Date.now;
  let now = 20000;
  Date.now = () => now;
  try {
    let view = 'charge';
    let charge = {};
    const h = host({ setView(v) { view = v; }, setCharge(c) { charge = c; }, cpuBattle() {} });
    Object.defineProperties(h, { view: { get() { return view; } }, charge: { get() { return charge; } } });
    global.Battle = { pickCpuFoe: () => 'devimon' };
    UI.beginCharge(h, true);
    now += UI.READY_MS; UI.tickMinigame(h);
    eq(charge.phase, 'meter', 'tag ready -> meter');
    now += 2 * UI.TAG_METER_STEP_MS; UI.tickMinigame(h); // meterIdx = 2
    UI.chargeA(h);
    eq([charge.phase, charge.meter], ['go', 3], 'A stops tag meter and locks trapezoid level');

    // Immediately after locking: leader flashes attack, power bar has showBase=false (no 4x1 ground bar at 0 presses)
    const hLock0 = host({ charge });
    UI.drawCharge(hLock0);
    eq(hLock0.calls.filter((c) => c.k === 'mon')[0].fr, 'attack', 'tag marquee lock flashes leader attack pose');
    const bar0 = hLock0.calls.find((c) => c.k === 'bar');
    ok(bar0 && bar0.x === 7 && bar0.showBase === false, 'tag mash bar sits at x=7 with showBase=false (no 4x1 ground bar at 0 presses)');

    // After 200ms lock flash: leader returns to idle1 for mash
    now += 220;
    const hMash = host({ charge });
    UI.drawCharge(hMash);
    eq(hMash.calls.filter((c) => c.k === 'mon')[0].fr, 'idle1', 'tag mash phase returns leader to idle1');

    // After mash ends (hold): leader switches to attack before battle starts
    now = charge.endAt; UI.tickMinigame(h);
    eq(charge.phase, 'hold', 'tag mash -> hold');
    const hHold = host({ charge });
    UI.drawCharge(hHold);
    eq(hHold.calls.filter((c) => c.k === 'mon')[0].fr, 'attack', 'tag hold phase switches leader to attack before battle wind-up');

    // Auto-timeout after 15s at meter = 1
    UI.beginCharge(h, true);
    now += UI.READY_MS; UI.tickMinigame(h);
    now += 2 * UI.TAG_METER_STEP_MS; UI.tickMinigame(h); // meterIdx = 2
    now += UI.TAG_METER_TIMEOUT_MS; UI.tickMinigame(h);
    eq([charge.phase, charge.meter], ['go', 1], 'tag meter auto-advances after 15s with 1 trapezoid');
  } finally {
    Date.now = realNow;
    delete global.Battle;
  }
}

// 8d. Tag battle swaps active Digimon strictly on taking damage (hit === true), not every shot
{
  const tagLog = [
    { side: 'self', dmg: 2, hit: false, selfHp: 30, foeHp: 30 }, // foe dodges -> foe stays devimon
    { side: 'foe',  dmg: 2, hit: true,  selfHp: 28, foeHp: 30 }, // self hit   -> self swaps to garurumon next
    { side: 'self', dmg: 2, hit: true,  selfHp: 28, foeHp: 28 }, // garurumon attacks & hits devimon -> foe swaps to meramon next
    { side: 'foe',  dmg: 2, hit: false, selfHp: 28, foeHp: 28 }  // meramon attacks garurumon
  ];
  const tb = { tag: true, log: tagLog, hpMax: 30, foe: 'devimon', partner: 'garurumon', foePartner: 'meramon', result: 'win' };
  const t1 = UI.battleTurnDurationMs(tb, 0);
  const t2 = t1 + UI.battleTurnDurationMs(tb, 1);
  const t3 = t2 + UI.battleTurnDurationMs(tb, 2);

  const h1 = host({ battleFx: Object.assign({ ms: t1 + LAUNCH + 200 }, tb) });
  UI.drawBattle(h1);
  eq(h1.calls.filter((c) => c.k === 'mon')[0].id, 'devimon', 'step 1: foe dodged step 0 so devimon stays on field');

  const h2 = host({ battleFx: Object.assign({ ms: t2 + UI.BATTLE_SWAP_MS + LAUNCH + 200 }, tb) });
  UI.drawBattle(h2);
  eq(h2.calls.filter((c) => c.k === 'mon')[0].id, 'garurumon', 'step 2: self took hit on step 1 so partner garurumon swaps in');

  const h3 = host({ battleFx: Object.assign({ ms: t3 + UI.BATTLE_SWAP_MS + LAUNCH + 200 }, tb) });
  UI.drawBattle(h3);
  eq(h3.calls.filter((c) => c.k === 'mon')[0].id, 'meramon', 'step 3: foe took hit on step 2 so foePartner meramon swaps in');
}

// 8e. Win suns, Single/Tag loss hurt pose (no angry) & Tag loss dual-display
{
  const sBfx = { tag: false, log, hpMax: 10, foe: 'devimon', result: 'win' };
  const hw = host({ battleFx: Object.assign({ ms: UI.battleStepsMs(sBfx) + 600 }, sBfx) });
  UI.drawBattle(hw);
  ok(hw.calls.filter((c) => c.k === 'rect').length >= 32, 'single win draws 4 corner 8x8 sun sparkles');

  const sLoss = { tag: false, log, hpMax: 10, foe: 'devimon', result: 'loss' };
  const tLoss = { tag: true, log, hpMax: 30, foe: 'devimon', partner: 'garurumon', foePartner: 'meramon', result: 'loss' };
  for (const tick of [0, 1]) {
    const hl = host({ animTick: () => tick, battleFx: Object.assign({ ms: UI.battleStepsMs(sLoss) + 600 }, sLoss) });
    UI.drawBattle(hl);
    eq(hl.calls.filter((c) => c.k === 'mon').map((m) => [m.id, m.x, m.fr]), [['greymon', 8, 'hurt']], 'single loss stays in hurt pose (tick=' + tick + ')');

    const htl = host({ animTick: () => tick, battleFx: Object.assign({ ms: UI.battleStepsMs(tLoss) + 600 }, tLoss) });
    UI.drawBattle(htl);
    eq(htl.calls.filter((c) => c.k === 'mon').map((m) => [m.id, m.x, m.y, m.fr, m.flip]),
      [['greymon', -4, 0, 'hurt', false], ['garurumon', 20, 0, 'hurt', false]],
      'tag loss displays both partners in 12-col slots (-4 & 20) unflipped hurt (tick=' + tick + ')');
    const skRects = htl.calls.filter((c) => c.k === 'rect');
    ok(skRects.length >= 40 && skRects.every((r) => r.x >= 13 && r.x <= 19), 'tag loss draws 2 stacked 7-wide skulls right-aligned in cols 13..19 (leaving col 12 blank)');
  }
}

// 8f. Real JP hardware pick & partner screens: both draw Digimon on left + 6x7 right-pointing arrow (tail 2x3 + base-7 triangle),
// and feed/lights kana menus share the exact same 6x7 arrow with text at col 7; Colosseum pick lists all battle-ready pets regardless of single-pet C-view.
{
  const i = uiSrc.indexOf('  function dm20ColoLeftArrow(');
  const j = uiSrc.indexOf('  function dm20ColoBack(', i);
  const coloDrawSrc = uiSrc.slice(i, j);
  ok(/\[\[26, 1\], \[26, 2\], \[24, 5\], \[24, 6\], \[24, 5\], \[26, 2\], \[26, 1\]\]/.test(coloDrawSrc), 'dm20ColoLeftArrow draws 6x7 right-pointing arrow (2x3 tail + base-7 triangle)');
  ok(/dm20ColoLeftArrow\(\);\s*dm20ColoPicture\(o && o\.mon, 0\);/.test(coloDrawSrc), 'both pick and partner screens show Digimon on left + 6x7 right arrow on right');
  eq(K.GLYPHS['→'].rows, ['001000', '001100', '111110', '111111', '111110', '001100', '001000'], 'feed/lights kana → arrow is identical 6x7 right-pointing arrow');
  ok(uiSrc.includes("K.drawKana(ctx, words[i], fx(7), fy(row), ITEM);"), 'drawKanaMenu shifts words to col 7 after 6-wide arrow');
  const fi = uiSrc.indexOf('  function dm20ColoFighterOpts(');
  const fj = uiSrc.indexOf('  function dm20ColoLeftArrow(', fi);
  const coloOptsSrc = uiSrc.slice(fi, fj);
  ok(!coloOptsSrc.includes('dm20Both()') && coloOptsSrc.includes('dm20DualOn() && E.dm20HasTwo'), 'Colosseum fighter & partner lists work even when C-view shows only 1 pet');
  ok(uiSrc.includes("if ((name === 'atk_un' || name === 'un') && dm20Jp() && glyph97('poop97')) return 'poop97';"), 'DM20 poop attack uses ground poop97 palette');
}

// 9. Official Ver.20th Single Colosseum: 5-round KO, 6th tie-breaker round + draw, explicit single shot ranks
{
  global.EvolutionData = require(path.join(root, 'js/evolution-data.js'));
  const B = require(path.join(root, 'js/battle.js'));
  const alwaysHit = () => 0;
  const alwaysMiss = () => 0.9999;

  // 9a. 11 presses + max Strength knocks out 10 HP foe cleanly (0 HP KO, not stuck at 2 HP!)
  const ko = B.resolveDm20('greymon', 'kunemon', 1, { presses: 11, strength: 4, hunger: 4, weight: 30, rng: alwaysHit }, { presses: 3, strength: 0 });
  eq(ko.result, 'win', 'single 11-press + max Str KOs 10 HP foe');
  eq(ko.foeHp, 0, 'single KO reduces foeHp to 0');
  ok(ko.log.every((e) => typeof e.rank === 'string'), 'every single battle log entry carries explicit rank');

  // 9b. Tied after 5 rounds -> plays 6th tie-breaker round; still tied -> draw (Bandai manual)
  const drawRes = B.resolveDm20('agumon', 'agumon', 1, { presses: 5, strength: 0, hunger: 4, weight: 30, rng: alwaysMiss }, { presses: 5, strength: 0 });
  eq(drawRes.result, 'draw', 'all misses across 5 + 6th tie-breaker round ends in draw');
  eq(drawRes.log.length, 12, 'tied after 5 rounds (10 shots) plays 6th round (2 more shots = 12 total)');

  // 9c. Double Weak (dmg=2, rank='doubleWeak') draws TWO weak projectiles at y=0 and y=8
  const hDw = host({ battleFx: { ms: LAUNCH + 200, tag: false, log: [{ side: 'self', dmg: 2, rank: 'doubleWeak', hit: true, selfHp: 10, foeHp: 8 }], hpMax: 10, foe: 'devimon', result: 'win' } });
  UI.drawBattle(hDw);
  const dwShots = hDw.calls.filter((c) => c.k === 'item');
  eq(dwShots.map((s) => [s.n, s.y]), [['atk_weak', 0], ['atk_weak', 8]], 'doubleWeak renders two weak shots at y=0 and y=8');

  // 9d. Strong + max Str (dmg=3, rank='strong') still draws ONE strong projectile at y=0 (not misread as double!)
  const hSt = host({ battleFx: { ms: LAUNCH + 200, tag: false, log: [{ side: 'self', dmg: 3, rank: 'strong', hit: true, selfHp: 10, foeHp: 7 }], hpMax: 10, foe: 'devimon', result: 'win' } });
  UI.drawBattle(hSt);
  const stShots = hSt.calls.filter((c) => c.k === 'item');
  eq(stShots.map((s) => [s.n, s.y]), [['atk_strong', 0]], 'strong with +1 Str (dmg=3) still renders one strong shot at y=0');

  // 9e. Tag single shot ALSO flies at y=0 (top half, matching Tag Round 91-100 01:03.5 & 01:08.5)
  const hTagSt = host({ battleFx: { ms: LAUNCH + 200, tag: true, log: [{ side: 'self', dmg: 6, rank: 'strong', hit: true, selfHp: 30, foeHp: 24 }], hpMax: 30, foe: 'devimon', partner: 'garurumon', foePartner: 'meramon', result: 'win' } });
  UI.drawBattle(hTagSt);
  eq(hTagSt.calls.filter((c) => c.k === 'item').map((s) => [s.n, s.y]), [['atk_strong', 0]], 'tag single shot renders at y=0');

  // 10. Official Ver.20th Tag Battle algorithm (30 HP scale 3/4/6/8/12 for BOTH self & CPU, +2 Str bonus only when both max & unblocked, live partner power/attribute)
  const tagKo = B.resolveDm20('greymon', 'devimon', 1, {
    tag: true, meter: 4, presses: 11, strength: 4, hunger: 4, weight: 30,
    partnerId: 'garurumon', partnerStrength: 4, partnerWeight: 30, partnerHunger: 4, rng: alwaysHit
  }, { presses: 9, strength: 0, partnerId: 'meramon' });
  eq(tagKo.hpMax, 30, 'tag battle uses 30 HP');
  eq(tagKo.result, 'win', 'tag battle with unpublished meter=4/presses=11 KOs 30 HP foe using Tag damage scale');
  eq(tagKo.foeHp, 0, 'tag battle KO reduces foeHp to 0');
  eq(tagKo.log[0].dmg, 14, 'tag critical 12 + both-max-Strength +2 = 14 dmg');
  ok(tagKo.log[1].dmg >= 6, 'tag CPU opponent uses real Tag damage scale (not Single 1-4 dmg)');

  const tagCpuKo = B.resolveDm20('agumon', 'wargreymon', 1, {
    tag: true, meter: 1, presses: 0, strength: 0, hunger: 4, weight: 30,
    partnerId: 'gabumon', partnerStrength: 0, rng: alwaysHit
  }, { presses: 12, meter: 3, strength: 4, partnerId: 'metalgarurumon' });
  eq(tagCpuKo.result, 'loss', 'high-charge tag CPU KOs low-charge player');
  eq(tagCpuKo.selfHp, 0, 'tag CPU KO reduces player 30 HP to 0');

  // Blocked partner (99g) removes +2 tag strength bonus
  const tagBlocked = B.resolveDm20('greymon', 'devimon', 1, {
    tag: true, meter: 3, presses: 9, strength: 4, hunger: 4, weight: 30,
    partnerId: 'garurumon', partnerStrength: 4, partnerWeight: 99, partnerHunger: 4, rng: alwaysHit
  }, { presses: 5, strength: 0, partnerId: 'meramon' });
  eq(tagBlocked.log[0].dmg, 12, 'tag 99g partner blocks +2 strength bonus (12 instead of 14)');
}

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

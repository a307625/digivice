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

// 3. Pre-battle intro sequence -> BATTLE banner -> post-banner step right -> charge
{
  const now = Date.now();
  const hIntroE = host({ charge: { on: true, tag: true, phase: 'ready', foe: 'devimon', foePartner: 'meramon', partner: 'garurumon', introAt: now, introEnemyUntil: now + 1000, introSelfUntil: now + 2000, bannerUntil: now + 3000, postBannerUntil: now + 4250 } });
  UI.drawCharge(hIntroE);
  ok(hIntroE.calls.some((c) => c.k === 'mon' && c.id === 'devimon' && c.x === 8 && c.flip === true), 'pre-battle enemy preview shows foe facing right');

  const hIntroS = host({ charge: { on: true, tag: true, phase: 'ready', foe: 'devimon', foePartner: 'meramon', partner: 'garurumon', introAt: now - 1200, introEnemyUntil: now - 200, introSelfUntil: now + 800, bannerUntil: now + 1800, postBannerUntil: now + 3050 } });
  UI.drawCharge(hIntroS);
  ok(hIntroS.calls.some((c) => c.k === 'mon' && c.id === 'greymon' && c.x === 8) && hIntroS.calls.some((c) => c.k === 'mon' && c.id === 'garurumon' && c.x === 24), 'pre-battle self team preview shows both pets');

  const h = host({ charge: { on: true, tag: false, phase: 'ready', bannerUntil: now + 1000 } });
  UI.drawCharge(h);
  ok(h.calls.some((c) => c.k === 'dots' && c.len === 16), 'Colosseum shows 16-row BATTLE banner when bannerUntil active');
  eq(h.calls.filter((c) => c.k === 'mon').length, 0, 'no Digimon drawn over BATTLE banner');

  const hPost = host({ charge: { on: true, tag: true, phase: 'ready', bannerUntil: now - 500, postBannerUntil: now + 750 } });
  UI.drawCharge(hPost);
  ok(hPost.calls.some((c) => c.k === 'mon' && c.id === 'greymon' && c.x === 12), 'tag post-banner steps fighter right from x=8 -> 12 -> 16');

  const hSingleIntroE = host({ charge: { on: true, tag: false, phase: 'ready', foe: 'devimon', introAt: now, introEnemyUntil: now + 800, introSelfUntil: now + 1600, bannerUntil: now + 2600, postBannerUntil: now + 3200 } });
  UI.drawCharge(hSingleIntroE);
  ok(hSingleIntroE.calls.some((c) => c.k === 'mon' && c.id === 'devimon' && c.x === 0 && c.flip === true), 'single pre-battle enemy preview stands on left (x=0)');
}

const STEP = UI.BATTLE_STEP_MS;
const LAUNCH = UI.BATTLE_LAUNCH_MS;
const IN_START = LAUNCH + UI.BATTLE_SHOT_MS;
const HIT_START = IN_START + UI.BATTLE_IN_MS;

// 4. Launch wind-up (0..599 ms) + Outgoing shot movement (600..1399 ms, 16 integer LCD dots @ 50 ms/dot = 0.020 dot/ms)
const log = [
  { side: 'self', dmg: 2, hit: true, selfHp: 10, foeHp: 8 },
  { side: 'foe', dmg: 2, hit: false, selfHp: 10, foeHp: 8 }
];
{
  const hw = host({ battleFx: { ms: 450, tag: false, log, hpMax: 10, foe: 'devimon', result: 'win' } });
  UI.drawBattle(hw);
  eq(hw.calls.filter((c) => c.k === 'mon').map((m) => [m.id, m.x, m.fr]), [['greymon', 20, 'idle1']], 'wind-up recoils self attacker 4 dots right');
  const hs = host({ battleFx: { ms: STEP + 175, tag: false, log, hpMax: 10, foe: 'devimon', result: 'win' } });
  UI.drawBattle(hs);
  const fm = hs.calls.filter((c) => c.k === 'mon')[0];
  ok(fm && fm.id === 'devimon' && fm.x < 0 && fm.x > -16, 'step > 0 slides foe attacker in from left edge');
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

// 5. Incoming phase (1400..2199 ms): defender on left (x=0), incoming shot from right at y=0, bottom HP bar ALWAYS shown
{
  const h = host({ battleFx: { ms: IN_START + 400, tag: false, log, hpMax: 10, foe: 'devimon', result: 'win' } });
  UI.drawBattle(h);
  const ms = h.calls.filter((c) => c.k === 'mon');
  eq(ms.map((m) => [m.id, m.x, m.flip]), [['devimon', 0, true]], 'incoming: foe on left facing right');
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
  ok(hBurst.calls.some((c) => c.k === 'item' && c.n === 'hit' && c.x === 0 && c.y === 0), 'tag impact beat 1 draws 16x16 hit burst covering defender');
  eq(hBurst.calls.filter((c) => c.k === 'mon').length, 0, 'tag impact beat 1 hides defender');

  // Blank clear transition (3400..3599 ms)
  const hClear = host({ battleFx: { ms: HIT_START + UI.BATTLE_HIT_MS + 100, tag: false, log, hpMax: 10, foe: 'devimon', result: 'win' } });
  UI.drawBattle(hClear);
  eq(hClear.calls.length, 0, 'clear sub-phase leaves LCD blank before next slide-in');
}

// 7. Win celebration: Single centered at x=8 + 4 corner suns; Tag 3-stage (Fighter 1 solo -> Partner solo -> Pair + center suns)
{
  const overBase = log.length * STEP;
  const hs = host({ battleFx: { ms: overBase + 600, tag: false, log, hpMax: 10, foe: 'devimon', result: 'win' } });
  UI.drawBattle(hs);
  eq(hs.calls.filter((c) => c.k === 'mon').map((m) => [m.id, m.x, m.fr]), [['greymon', 8, 'happy']], 'single win centered at x=8 on happy beat');

  const ht1 = host({ battleFx: { ms: overBase + 600, tag: true, log, hpMax: 30, foe: 'devimon', partner: 'garurumon', foePartner: 'meramon', result: 'win' } });
  UI.drawBattle(ht1);
  eq(ht1.calls.filter((c) => c.k === 'mon').map((m) => [m.id, m.x, m.fr]), [['greymon', 8, 'happy']], 'tag win stage 1 (0..1s): Fighter 1 solo centered');

  const ht2 = host({ battleFx: { ms: overBase + 1600, tag: true, log, hpMax: 30, foe: 'devimon', partner: 'garurumon', foePartner: 'meramon', result: 'win' } });
  UI.drawBattle(ht2);
  eq(ht2.calls.filter((c) => c.k === 'mon').map((m) => [m.id, m.x, m.fr]), [['garurumon', 8, 'happy']], 'tag win stage 2 (1..2s): Partner solo centered');

  const ht3 = host({ battleFx: { ms: overBase + 2600, tag: true, log, hpMax: 30, foe: 'devimon', partner: 'garurumon', foePartner: 'meramon', result: 'win' } });
  UI.drawBattle(ht3);
  eq(ht3.calls.filter((c) => c.k === 'mon').map((m) => [m.id, m.x, m.fr]), [['greymon', 0, 'happy'], ['garurumon', 16, 'happy']], 'tag win stage 3 (2..4s): both partners side-by-side happy');
  ok(ht3.calls.filter((c) => c.k === 'rect').length >= 20, 'tag win stage 3 draws stacked center suns');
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

// 8g. Real-hardware Dodge animation (Single 0:13.1/0:28.5 & Tag 1:57-2:00: jump back +8 dots facing forward, then jump forward back to home)
{
  const dodgeBase = STEP + HIT_START;
  const hdBack = host({ battleFx: { ms: dodgeBase + 450, tag: false, log, hpMax: 10, foe: 'devimon', result: 'win' } });
  UI.drawBattle(hdBack);
  const mb = hdBack.calls.filter((c) => c.k === 'mon');
  eq(mb.length, 1, 'dodge draws defender');
  eq([mb[0].x, mb[0].flip], [24, false], 'dodge: self jumps back 8 dots (x=24) still facing forward (no flip)');
  ok(hdBack.getHpFills() > 0, 'dodge: bottom HP bar still drawn');

  const hdRet = host({ battleFx: { ms: dodgeBase + 1050, tag: false, log, hpMax: 10, foe: 'devimon', result: 'win' } });
  UI.drawBattle(hdRet);
  const mr = hdRet.calls.filter((c) => c.k === 'mon');
  eq([mr[0].x, mr[0].y, mr[0].flip], [16, 0, false], 'dodge: defender jumps forward back to home (x=16)');
}

// 8h. HP bar styles: Single = 10-box gridded (cols 0..30, 11 dividers); Tag = smooth 32-col (cols 0..31, 30 inner cols)
{
  const sStyles = [];
  const hsHp = host({ PAPER: '#c6cbb8', battleFx: { ms: HIT_START + 500, tag: false, log, hpMax: 10, foe: 'devimon', result: 'win' } });
  const origS = hsHp.ctx.fillRect;
  hsHp.ctx.fillRect = function (x, y, w, h) {
    sStyles.push({ style: this.fillStyle, x: x / DOT, y: y / DOT, w: w / DOT, h: h / DOT });
    origS.call(this, x, y, w, h);
  };
  UI.drawBattle(hsHp);
  ok(sStyles.some((s) => s.y === 13 && s.h === 2 && s.w === 29 && s.style === '#c6cbb8'),
    'Single HP bar interior (row 13..14, 29 cols) cleared to LCD paper');
  eq(sStyles.filter((s) => s.y === 12 && s.w === 1 && s.h === 4 && s.style === '#000').length, 11,
    'Single HP bar draws 11 vertical dividers for 10 discrete cells (cols 0, 3, ..., 30)');
  eq(sStyles.filter((s) => s.y === 13 && s.w === 2 && s.h === 2 && s.style === '#000').length, 2,
    'Single HP bar fills 2 lost HP cells (2x2 each) from the left');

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

// 8c. Tag charge shows "!" during ready, stops meter on A or B, and auto-advances after 15s to meter=1
{
  const hReady = host({ charge: { on: true, tag: true, phase: 'ready', meterIdx: 0 } });
  UI.drawCharge(hReady);
  ok(hReady.calls.some((c) => c.k === 'bang'), 'tag ready phase draws "!" prompt');

  const realNow = Date.now;
  let now = 20000;
  Date.now = () => now;
  try {
    let view = 'charge';
    let charge = {};
    const h = host({ setView(v) { view = v; }, setCharge(c) { charge = c; }, cpuBattle() {} });
    Object.defineProperties(h, { view: { get() { return view; } }, charge: { get() { return charge; } } });
    global.Battle = { pickCpuFoe: () => 'devimon' };
    // Stop meter with A (250 ms/step -> 500 ms = meterIdx 2 -> meter 3)
    UI.beginCharge(h, true);
    now += UI.READY_MS; UI.tickMinigame(h);
    eq(charge.phase, 'meter', 'tag ready -> meter');
    now += 2 * UI.TAG_METER_STEP_MS; UI.tickMinigame(h); // meterIdx = 2
    UI.chargeA(h);
    eq([charge.phase, charge.meter], ['go', 3], 'A stops tag meter and locks chevron level');

    // Auto-timeout after 15s at meter = 1
    UI.beginCharge(h, true);
    now += UI.READY_MS; UI.tickMinigame(h);
    now += 2 * UI.TAG_METER_STEP_MS; UI.tickMinigame(h); // meterIdx = 2
    now += UI.TAG_METER_TIMEOUT_MS; UI.tickMinigame(h);
    eq([charge.phase, charge.meter], ['go', 1], 'tag meter auto-advances after 15s with 1 chevron');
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
  const h1 = host({ battleFx: { ms: STEP + LAUNCH + 200, tag: true, log: tagLog, hpMax: 30, foe: 'devimon', partner: 'garurumon', foePartner: 'meramon', result: 'win' } });
  UI.drawBattle(h1);
  eq(h1.calls.filter((c) => c.k === 'mon')[0].id, 'devimon', 'step 1: foe dodged step 0 so devimon stays on field');

  const h2 = host({ battleFx: { ms: 2 * STEP + LAUNCH + 200, tag: true, log: tagLog, hpMax: 30, foe: 'devimon', partner: 'garurumon', foePartner: 'meramon', result: 'win' } });
  UI.drawBattle(h2);
  eq(h2.calls.filter((c) => c.k === 'mon')[0].id, 'garurumon', 'step 2: self took hit on step 1 so partner garurumon swaps in');

  const h3 = host({ battleFx: { ms: 3 * STEP + LAUNCH + 200, tag: true, log: tagLog, hpMax: 30, foe: 'devimon', partner: 'garurumon', foePartner: 'meramon', result: 'win' } });
  UI.drawBattle(h3);
  eq(h3.calls.filter((c) => c.k === 'mon')[0].id, 'meramon', 'step 3: foe took hit on step 2 so foePartner meramon swaps in');
}

// 8e. Win suns, Single/Tag loss hurt pose (no angry) & Tag loss dual-display
{
  const overBase = log.length * STEP;
  const hw = host({ battleFx: { ms: overBase + 600, tag: false, log, hpMax: 10, foe: 'devimon', result: 'win' } });
  UI.drawBattle(hw);
  ok(hw.calls.filter((c) => c.k === 'rect').length >= 32, 'single win draws 4 corner 8x8 sun sparkles');

  for (const tick of [0, 1]) {
    const hl = host({ animTick: () => tick, battleFx: { ms: overBase + 600, tag: false, log, hpMax: 10, foe: 'devimon', result: 'loss' } });
    UI.drawBattle(hl);
    eq(hl.calls.filter((c) => c.k === 'mon').map((m) => [m.id, m.x, m.fr]), [['greymon', 8, 'hurt']], 'single loss stays in hurt pose (tick=' + tick + ')');

    const htl = host({ animTick: () => tick, battleFx: { ms: overBase + 600, tag: true, log, hpMax: 30, foe: 'devimon', partner: 'garurumon', foePartner: 'meramon', result: 'loss' } });
    UI.drawBattle(htl);
    eq(htl.calls.filter((c) => c.k === 'mon').map((m) => [m.id, m.x, m.fr]), [['greymon', 0, 'hurt'], ['garurumon', 16, 'hurt']], 'tag loss displays both partners in hurt pose (tick=' + tick + ')');
  }
}

// 8f. Real JP hardware pick & partner screens: both draw Digimon on left + 5x5 diamond cursor on right
{
  const i = uiSrc.indexOf('  function dm20ColoLeftArrow(');
  const j = uiSrc.indexOf('  function dm20ColoBack(', i);
  const coloDrawSrc = uiSrc.slice(i, j);
  ok(/\[\[26, 1\], \[25, 3\], \[24, 5\], \[25, 3\], \[26, 1\]\]/.test(coloDrawSrc), 'dm20ColoLeftArrow draws real hardware 5x5 diamond cursor');
  ok(/dm20ColoLeftArrow\(\);\s*dm20ColoPicture\(o && o\.mon, 0\);/.test(coloDrawSrc), 'both pick and partner screens show Digimon on left + diamond cursor on right');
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
}

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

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

// 8. Official Bandai DM20 Colosseum UI fixes (6 items)
// 8a. Colosseum dm20ColoGo sets BATTLE bannerUntil (confirmed on real JP & EN Ver.20th hardware)
{
  const i = uiSrc.indexOf('  function dm20ColoGo(');
  const j = uiSrc.indexOf('  function dm20ColoCancel(', i);
  const coloGoSrc = uiSrc.slice(i, j);
  ok(/bannerUntil/.test(coloGoSrc), 'Colosseum dm20ColoGo shows BATTLE banner before charge');
}

// 8g. Dodge animation (defender turns away + leaps up, missed shot flies past, HP bar stays intact)
{
  const hd = host({ battleFx: { ms: 5200, tag: false, log, hpMax: 10, foe: 'devimon', result: 'win' } });
  UI.drawBattle(hd);
  const m = hd.calls.filter((c) => c.k === 'mon');
  eq(m.length, 1, 'dodge draws defender');
  ok(m[0].y < 0 && m[0].flip === true, 'dodge: defender leaps up (y < 0) and turns away (flip !== defFlip)');
  ok(hd.calls.some((c) => c.k === 'item'), 'dodge: missed projectile continues flying past during holdMs < 400');
  ok(hd.getHpFills() > 0, 'dodge: bottom HP bar still drawn');
}

// 8h. HP bar masks full interior (rows 13..14) with LCD paper so feet do not show through
{
  const styles = [];
  const hhp = host({ PAPER: '#c6cbb8', battleFx: { ms: 2600, tag: false, log, hpMax: 10, foe: 'devimon', result: 'win' } });
  const origFillRect = hhp.ctx.fillRect;
  hhp.ctx.fillRect = function (x, y, w, h) {
    styles.push({ style: this.fillStyle, x: x / DOT, y: y / DOT, w: w / DOT, h: h / DOT });
    origFillRect.call(this, x, y, w, h);
  };
  UI.drawBattle(hhp);
  ok(styles.some((s) => s.y === 13 && s.h === 2 && s.w === 29 && s.style === '#c6cbb8'),
    'HP bar interior (row 13..14, 29 cols) cleared to LCD paper before fill');
  ok(styles.some((s) => s.y === 13 && s.h === 2 && s.style === '#000' && s.w > 0 && s.w < 29),
    'lost HP still fills from the left in INK over the paper');
}

// 8b. Single charge accepts A during ready ("!") and holds final bar before fightCpu; ignores A during hold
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
    eq(charge.presses, 2, 'single charge counts A presses during ready ("!") phase');
    now += UI.READY_MS; UI.tickMinigame(h);
    eq(charge.phase, 'go', 'single charge advances ready -> go');
    UI.chargeA(h);
    eq(charge.presses, 3, 'single charge counts A presses during go phase');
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
    // Stop meter with A
    UI.beginCharge(h, true);
    now += UI.READY_MS; UI.tickMinigame(h);
    eq(charge.phase, 'meter', 'tag ready -> meter');
    now += 700; UI.tickMinigame(h); // meterIdx = 2
    UI.chargeA(h);
    eq([charge.phase, charge.meter], ['go', 3], 'A stops tag meter and locks chevron level');

    // Auto-timeout after 15s at meter = 1
    UI.beginCharge(h, true);
    now += UI.READY_MS; UI.tickMinigame(h);
    now += 700; UI.tickMinigame(h); // meterIdx = 2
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
  const h1 = host({ battleFx: { ms: 3000 + 200, tag: true, log: tagLog, hpMax: 30, foe: 'devimon', partner: 'garurumon', foePartner: 'meramon', result: 'win' } });
  UI.drawBattle(h1);
  eq(h1.calls.filter((c) => c.k === 'mon')[0].id, 'devimon', 'step 1: foe dodged step 0 so devimon stays on field');

  const h2 = host({ battleFx: { ms: 6000 + 200, tag: true, log: tagLog, hpMax: 30, foe: 'devimon', partner: 'garurumon', foePartner: 'meramon', result: 'win' } });
  UI.drawBattle(h2);
  eq(h2.calls.filter((c) => c.k === 'mon')[0].id, 'garurumon', 'step 2: self took hit on step 1 so partner garurumon swaps in');

  const h3 = host({ battleFx: { ms: 9000 + 200, tag: true, log: tagLog, hpMax: 30, foe: 'devimon', partner: 'garurumon', foePartner: 'meramon', result: 'win' } });
  UI.drawBattle(h3);
  eq(h3.calls.filter((c) => c.k === 'mon')[0].id, 'meramon', 'step 3: foe took hit on step 2 so foePartner meramon swaps in');
}

// 8e. Win sparkles, Single/Tag loss hurt pose (no angry) & Tag loss dual-display
{
  const hw = host({ battleFx: { ms: 6500, tag: false, log, hpMax: 10, foe: 'devimon', result: 'win' } });
  UI.drawBattle(hw);
  ok(hw.calls.filter((c) => c.k === 'rect').length >= 8, 'single win draws sparkle star pixels');

  for (const tick of [0, 1]) {
    const hl = host({ animTick: () => tick, battleFx: { ms: 6500, tag: false, log, hpMax: 10, foe: 'devimon', result: 'loss' } });
    UI.drawBattle(hl);
    eq(hl.calls.filter((c) => c.k === 'mon').map((m) => [m.id, m.x, m.fr]), [['greymon', 8, 'hurt']], 'single loss stays in hurt pose (tick=' + tick + ')');

    const htl = host({ animTick: () => tick, battleFx: { ms: 6500, tag: true, log, hpMax: 30, foe: 'devimon', partner: 'garurumon', foePartner: 'meramon', result: 'loss' } });
    UI.drawBattle(htl);
    eq(htl.calls.filter((c) => c.k === 'mon').map((m) => [m.id, m.x, m.fr]), [['greymon', 0, 'hurt'], ['garurumon', 16, 'hurt']], 'tag loss displays both partners in hurt pose (tick=' + tick + ')');
  }
}

// 8f. Integer-grid なかま label (no fractional scaling)
{
  const i = uiSrc.indexOf('  var DM20_NAKAMA_ROWS = [');
  const j = uiSrc.indexOf('  function drawDm20Colo(', i);
  const nakamaSrc = uiSrc.slice(i, j);
  ok(i > 0 && /drawDots\(DM20_NAKAMA_ROWS, 1, 0\)/.test(nakamaSrc), 'dm20ColoPartnerLabel draws integer-grid DM20_NAKAMA_ROWS via drawDots');
  ok(!/4\.5|4\.25|1\.7/.test(nakamaSrc), 'dm20ColoPartnerLabel has no fractional dot coordinates');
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
  const hDw = host({ battleFx: { ms: 200, tag: false, log: [{ side: 'self', dmg: 2, rank: 'doubleWeak', hit: true, selfHp: 10, foeHp: 8 }], hpMax: 10, foe: 'devimon', result: 'win' } });
  UI.drawBattle(hDw);
  const dwShots = hDw.calls.filter((c) => c.k === 'item');
  eq(dwShots.map((s) => [s.n, s.y]), [['atk_weak', 0], ['atk_weak', 8]], 'doubleWeak renders two weak shots at y=0 and y=8');

  // 9d. Strong + max Str (dmg=3, rank='strong') still draws ONE strong projectile at y=4 (not misread as double!)
  const hSt = host({ battleFx: { ms: 200, tag: false, log: [{ side: 'self', dmg: 3, rank: 'strong', hit: true, selfHp: 10, foeHp: 7 }], hpMax: 10, foe: 'devimon', result: 'win' } });
  UI.drawBattle(hSt);
  const stShots = hSt.calls.filter((c) => c.k === 'item');
  eq(stShots.map((s) => [s.n, s.y]), [['atk_strong', 4]], 'strong with +1 Str (dmg=3) still renders one strong shot at y=4');
}

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

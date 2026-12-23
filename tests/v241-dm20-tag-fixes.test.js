/* v241 (Eric pt347u "修正1到6"): DM20 tag fixes from the 2026-12-16 audit.
   1 tag charge layout, 2 tag battle layout, 3 low hit burst inside the glass,
   4 tag training input ignored mid-animation, 5 tag attack effect by rank,
   6 no invented tag damage rows (+ Strength bonus added once). */
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } }
function eq(a, b, m) { ok(JSON.stringify(a) === JSON.stringify(b), m + ' (got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b) + ')'); }

global.window = global;
const B20 = require(path.join(root, 'js/devices/dm20/battle.js'));
const UI = require(path.join(root, 'js/devices/dm20/ui.js'));
const DOT = 4;
function host(extra) {
  const calls = [];
  const ctx = { fillStyle: '', fillRect() {}, save() {}, restore() {}, beginPath() {}, rect() {}, clip() {} };
  const h = Object.assign({
    DOT, MON: 1, ITEM: 1, INK: '#000', ctx,
    fx: (d) => d * DOT, fy: (d) => d * DOT,
    blitMon: (id, x, y, s, fr, flip) => calls.push({ k: 'mon', id, x: x / DOT, y: y / DOT, fr, flip: !!flip }),
    blitItem: (n, x, y) => calls.push({ k: 'item', n, x: x / DOT, y: y / DOT }),
    drawShot: (fromRight, u, yDot, mon, variant) => calls.push({ k: 'shot', fromRight, yDot, mon, variant }),
    drawBang: () => calls.push({ k: 'bang' }), drawPowerBar: () => calls.push({ k: 'bar' }),
    items: () => ({ drawNumber() {} }), animTick: () => 0, lcdBg() {},
    attackItem: (m, v) => 'atk_' + (v || m),
    shotDot97: (c, from, to) => {
      const lo = Math.min(from, to), hi = Math.max(from, to);
      const n = Math.round(c);
      return n < lo ? lo : (n > hi ? hi : n);
    },
    state: { mon: 'greymon', strength: 4 }, train: {}, charge: {}, battleFx: {}
  }, extra || {});
  h.calls = calls;
  return h;
}
const mons = (h) => h.calls.filter((c) => c.k === 'mon');
function inGlass(m) { return m.x >= 0 && m.x + 16 <= 32; }
function noOverlap(ms) {
  for (let i = 0; i < ms.length; i++) for (let j = i + 1; j < ms.length; j++) if (Math.abs(ms[i].x - ms[j].x) < 16) return false;
  return true;
}
const realNow = Date.now;
function at(ms, fn) { Date.now = () => ms; try { return fn(); } finally { Date.now = realNow; } }

// 1. tag charge (v242, Eric pt348u note 1: superseded. The charge screen is
// the wall-training layout: only your Digimon, on the right at x = 16; the
// meters are on the left. Full checks in v242-dm20-charge-feed-flush.)
for (const phase of ['ready', 'meter', 'go']) {
  for (const t of [0, 1000]) {
    const h = host({ charge: { on: true, tag: true, phase, presses: 6, meterIdx: 1, foe: 'devimon', partner: 'garurumon', foePartner: 'meramon' } });
    at(t, () => UI.drawCharge(h));
    const ms = mons(h);
    ok(ms.every(inGlass), '1: charge ' + phase + ' t=' + t + ': every Digimon fully on the glass');
    eq(ms.map((m) => [m.id, m.x]), [['greymon', 16]], '1: charge ' + phase + ' t=' + t + ': only your Digimon, right cell');
  }
}
{
  const h = host({ charge: { on: true, tag: false, phase: 'go', presses: 6, foe: 'devimon' } });
  UI.drawCharge(h);
  eq(mons(h).map((m) => [m.id, m.x]), [['greymon', 16]], '1: single charge: your Digimon on the right (v242)');
}

// 2 + 5. tag battle (real DM20 hardware: 3800 ms/step = 600 ms slide/windup +
// 1000 ms outgoing + 1000 ms incoming w/ HP + 1000 ms spark/burst + 200 ms clear)
const STEP_MS = UI.BATTLE_STEP_MS || 3800;
const SHOT_OFF = (UI.BATTLE_LAUNCH_MS || 600) + 250;
const log = [
  { side: 'self', dmg: 5, hit: true, selfHp: 30, foeHp: 25, rank: 'weak' },
  { side: 'foe', dmg: 2, hit: true, selfHp: 28, foeHp: 25 },
  { side: 'self', dmg: 10, hit: true, selfHp: 28, foeHp: 15, rank: 'doubleStrong' },
  { side: 'foe', dmg: 2, hit: false, selfHp: 28, foeHp: 15 },
  { side: 'self', dmg: 14, hit: true, selfHp: 28, foeHp: 1, rank: 'critical' },
  { side: 'self', dmg: 8, hit: true, selfHp: 28, foeHp: 0, rank: 'doubleWeak' }
];
const shownAttackers = [];
const baseTagBfx = { tag: true, log, hpMax: 30, foe: 'devimon', partner: 'garurumon', foePartner: 'meramon', result: 'win' };
let turnStart = 0;
for (let i = 0; i < log.length; i++) {
  const swapOff = UI.turnHasTagSwap(baseTagBfx, i) ? UI.BATTLE_SWAP_MS : 0;
  const h = host({ battleFx: Object.assign({ ms: turnStart + swapOff + SHOT_OFF }, baseTagBfx) });
  h.ctx.moveTo = () => {}; h.ctx.lineTo = () => {}; h.ctx.closePath = () => {}; h.ctx.fill = () => {}; h.ctx.stroke = () => {};
  UI.drawBattle(h);
  const ms = mons(h);
  ok(ms.length === 1 && ms.every(inGlass), '2: step ' + i + ' one Digimon on the glass');
  const cur = log[i];
  eq(ms[0].x, cur.side === 'self' ? 16 : 0, '2: step ' + i + ' attacker side (self=16, foe=0)');
  shownAttackers.push(ms[0].id);
  const items = h.calls.filter((c) => c.k === 'item');
  if (cur.rank) {
    const want = { weak: ['atk_weak'], strong: ['atk_strong'], doubleWeak: ['atk_weak', 'atk_weak'], doubleStrong: ['atk_strong', 'atk_strong'], critical: ['atk_strong', 'atk_strong'] }[cur.rank];
    eq(items.map((s) => s.n), want, '5: step ' + i + ' ' + cur.rank + ' draws by rank');
  }
  turnStart += UI.battleTurnDurationMs(baseTagBfx, i);
}
eq(shownAttackers[0], 'greymon', '2: step 0: your fighter leads');
eq(shownAttackers[1], 'meramon', '2: step 1: foe took damage on step 0 -> foe partner swaps in');
eq(shownAttackers[2], 'garurumon', '2: step 2: self took damage on step 1 -> your partner swaps in');
eq(shownAttackers[3], 'devimon', '2: step 3: foe took damage on step 2 -> foe fighter swaps back');
eq(shownAttackers[4], 'garurumon', '2: step 4: self dodged step 3 -> your partner stays on field');
{
  const h = host({ battleFx: { ms: SHOT_OFF, tag: false, log: [{ side: 'self', dmg: 4, hit: true, selfHp: 10, foeHp: 6 }], hpMax: 10, foe: 'devimon', result: 'win' } });
  h.ctx.moveTo = () => {}; h.ctx.lineTo = () => {}; h.ctx.closePath = () => {}; h.ctx.fill = () => {}; h.ctx.stroke = () => {};
  UI.drawBattle(h);
  eq(mons(h).map((m) => [m.id, m.x]), [['greymon', 16]], '2: single battle attacker on right (x=16)');
  eq(h.calls.filter((c) => c.k === 'item').map((s) => [s.n, s.y]), [['atk_strong', 0], ['atk_strong', 8]], '5: single battle 4 pt = two strong at y=0 & y=8');
}
const src = fs.readFileSync(path.join(root, 'js/devices/dm20/ui.js'), 'utf8');
ok(!/selfHits % 2|foeHits % 2/.test(src), '2: hit-count front/back swap removed');
const battleFn = (src.match(/function drawDm20Battle\([\s\S]*?\n  \}/) || [''])[0];
ok(battleFn.length > 0 && !/fx\(-4\)|fx\(24\), fy\(0\)/.test(battleFn), '2: tag battle draws no Digimon at x=-4 or x=24');

// 3. inter-round entrance: both pets start already spaced at their exact standoff
// slots (-8 and 24) shifted left by 24 dots (guard=-32, shooter=0) with 4 FX cells
// on cols 16 & 24, so at the end of the 24-dot slide they land seamlessly at -8 & 24.
for (const btn of ['A', 'B']) {
  const h = host({
    attackItem: (id, v) => 'atk_' + id + '_' + (v || 'weak'),
    train: { mode: 'tag', pattern: 'ABABB', shot: 0, hits: 1, done: false, phase: 'intro', phaseAt: 1000, lastBtn: btn, lastHit: true, guard: 'garurumon', shooter: 'greymon' }
  });
  at(1000, () => UI.drawTag(h));
  const hit = h.calls.filter((c) => c.k === 'item' && c.n === 'hit');
  const ms = mons(h);
  const shots = h.calls.filter((c) => c.k === 'item');
  ok(hit.length === 0 && ms.length === 2 &&
     ms.some((m) => m.id === 'garurumon' && m.x === -32 && m.flip === true) &&
     ms.some((m) => m.id === 'greymon' && m.x === 0 && m.flip === false),
     '3: ' + btn + ' intro start: no hit burst; guard at x=-32, shooter at x=0 facing left');
  ok(shots.length === 4 &&
     shots.some((s) => s.n === 'atk_greymon_strong' && s.x === 16 && s.y === 0) &&
     shots.some((s) => s.n === 'atk_greymon_strong' && s.x === 24 && s.y === 0) &&
     shots.some((s) => s.n === 'atk_greymon_weak' && s.x === 16 && s.y === 8) &&
     shots.some((s) => s.n === 'atk_greymon_weak' && s.x === 24 && s.y === 8),
     '3: ' + btn + ' intro draws top 2 shooter strong + bottom 2 shooter weak on cols 16 & 24');

  const hEnd = host({
    attackItem: (id, v) => 'atk_' + id + '_' + (v || 'weak'),
    train: { mode: 'tag', pattern: 'ABABB', shot: 0, hits: 1, done: false, phase: 'intro', phaseAt: 1000, lastBtn: btn, lastHit: true, guard: 'garurumon', shooter: 'greymon' }
  });
  at(2250, () => UI.drawTag(hEnd));
  const msEnd = mons(hEnd);
  ok(msEnd.some((m) => m.id === 'garurumon' && m.x === -8 && m.flip === true) &&
     msEnd.some((m) => m.id === 'greymon' && m.x === 24 && m.flip === false),
     '3: ' + btn + ' intro end lands seamlessly at exact standoff slots (guard=-8, shooter=24)');
}

// 4. input ignored mid-animation
{
  const h = host({ train: { mode: 'tag', pattern: 'ABABB', shot: 0, hits: 0, done: false, phase: 'standoff', phaseAt: 0, guard: 'garurumon', shooter: 'greymon' } });
  h.nextTrainGen = () => {}; h.persist = () => {}; h.scheduleTrainResultPose = () => {};
  UI.trainInput(h, 'A');
  eq([h.train.phase, h.train.shot, h.train.hits], ['shot', 0, 1], '4: standoff press fires round 1');
  UI.trainInput(h, 'B'); UI.trainInput(h, 'A');
  eq([h.train.phase, h.train.shot, h.train.hits], ['shot', 0, 1], '4: presses during the shot are ignored');
  h.train.phase = 'after';
  UI.trainInput(h, 'B');
  eq([h.train.phase, h.train.shot, h.train.hits], ['after', 0, 1], '4: presses during the after pose are ignored');
  h.view = 'train';
  at(realNow() + 10 * 60 * 1000, () => { h.train.phaseAt = Date.now() - 4000; UI.tickMinigame(h); });
  eq([h.train.phase, h.train.shot], ['intro', 1], '4: round 2 intro opens only after the 4000ms after pose');
  at(realNow() + 10 * 60 * 1000 + 2000, () => { h.train.phaseAt = Date.now() - 1250; UI.tickMinigame(h); });
  eq([h.train.phase, h.train.shot], ['standoff', 1], '4: round 2 standoff follows the Ver.1 intro');
  UI.trainInput(h, 'B');
  eq([h.train.phase, h.train.hits], ['shot', 2], '4: round 2 accepts its press');
}

console.log('v241-dm20-tag-fixes: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

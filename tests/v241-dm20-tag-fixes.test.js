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
    blitMon: (id, x, y, s, fr, flip) => calls.push({ k: 'mon', id, x: x / DOT, y: y / DOT, fr }),
    blitItem: (n, x, y) => calls.push({ k: 'item', n, x: x / DOT, y: y / DOT }),
    drawShot: (fromRight, u, yDot, mon, variant) => calls.push({ k: 'shot', fromRight, yDot, mon, variant }),
    drawBang: () => calls.push({ k: 'bang' }), drawPowerBar: () => calls.push({ k: 'bar' }),
    items: () => ({ drawNumber() {} }), animTick: () => 0, lcdBg() {},
    attackItem: (m, v) => 'atk_' + v,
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

// 2 + 5. tag battle
const log = [
  { side: 'self', dmg: 5, hit: true, selfHp: 30, foeHp: 25, rank: 'weak' },
  { side: 'foe', dmg: 2, hit: true, selfHp: 28, foeHp: 25 },
  { side: 'self', dmg: 10, hit: true, selfHp: 28, foeHp: 15, rank: 'doubleStrong' },
  { side: 'foe', dmg: 2, hit: false, selfHp: 28, foeHp: 15 },
  { side: 'self', dmg: 14, hit: true, selfHp: 28, foeHp: 1, rank: 'critical' },
  { side: 'self', dmg: 8, hit: true, selfHp: 28, foeHp: 0, rank: 'doubleWeak' }
];
const shown = [];
for (let t = 0; t < log.length * 2 + 2; t++) {
  const h = host({ battleFx: { t, tag: true, log, hpMax: 30, foe: 'devimon', partner: 'garurumon', foePartner: 'meramon', result: 'win' } });
  UI.drawBattle(h);
  const ms = mons(h);
  ok(ms.length === 2, '2: t=' + t + ' two Digimon drawn (one per cell)');
  ok(ms.every(inGlass) && noOverlap(ms), '2: t=' + t + ' on the glass, no overlap');
  eq(ms.map((m) => m.x), [0, 16], '2: t=' + t + ' cells x=0 and x=16');
  shown.push(ms.map((m) => m.id).join('/'));
  const shots = h.calls.filter((c) => c.k === 'shot');
  const cur = log[Math.floor(t / 2)];
  if (cur && cur.rank) {
    const want = { weak: ['weak'], strong: ['strong'], doubleWeak: ['weak', 'weak'], doubleStrong: ['strong', 'strong'], critical: ['strong', 'strong'] }[cur.rank];
    eq(shots.map((s) => s.variant), want, '5: t=' + t + ' ' + cur.rank + ' draws by rank');
  }
}
eq(shown[0], 'greymon/devimon', '2: your 1st shot: fighter');
eq(shown[4], 'garurumon/devimon', '2: your 2nd shot: partner');
eq(shown[2], 'greymon/devimon', '2: foe 1st shot: foe fighter');
eq(shown[6], 'garurumon/meramon', '2: foe 2nd shot: foe partner');
{
  const h = host({ battleFx: { t: 0, tag: false, log: [{ side: 'self', dmg: 4, hit: true, selfHp: 10, foeHp: 6 }], hpMax: 10, foe: 'devimon', result: 'win' } });
  UI.drawBattle(h);
  eq(mons(h).map((m) => [m.id, m.x]), [['greymon', 0], ['devimon', 16]], '2: single battle layout unchanged');
  eq(h.calls.filter((c) => c.k === 'shot').map((s) => s.variant), ['strong', 'strong'], '5: single battle effect unchanged (4 pt = two strong)');
}
const src = fs.readFileSync(path.join(root, 'js/devices/dm20/ui.js'), 'utf8');
ok(!/selfHits % 2|foeHits % 2/.test(src), '2: hit-count front/back swap removed');
const battleFn = (src.match(/function drawDm20Battle\([\s\S]*?\n  \}/) || [''])[0];
ok(battleFn.length > 0 && !/fx\(-4\)|fx\(24\), fy\(0\)/.test(battleFn), '2: tag battle draws no Digimon at x=-4 or x=24');

// 3. inter-round entrance/break screen (v247, Eric t358u):
// no hit burst between rounds; guard at x=-8 with top 2 = shooter's own attack effect
// and bottom 2 = guard's own attack effect on cols 16 & 24.
for (const btn of ['A', 'B']) {
  const h = host({
    attackItem: (id) => 'atk_' + id,
    train: { mode: 'tag', pattern: 'ABABB', shot: 0, hits: 1, done: false, phase: 'result', phaseAt: 1000, lastBtn: btn, lastHit: true, guard: 'garurumon', shooter: 'greymon' }
  });
  at(1000, () => UI.drawTag(h));
  const hit = h.calls.filter((c) => c.k === 'item' && c.n === 'hit');
  const ms = mons(h);
  const shots = h.calls.filter((c) => c.k === 'item' && (c.n === 'atk_greymon' || c.n === 'atk_garurumon'));
  ok(hit.length === 0 && ms.length === 1 && ms[0].id === 'garurumon' && ms[0].x === 0, '3: ' + btn + ' break has no hit burst and guard whole at x=0 (v248)');
  ok(shots.length === 4 &&
     shots.some((s) => s.n === 'atk_greymon' && s.x === 16 && s.y === 0) &&
     shots.some((s) => s.n === 'atk_greymon' && s.x === 24 && s.y === 0) &&
     shots.some((s) => s.n === 'atk_garurumon' && s.x === 16 && s.y === 8) &&
     shots.some((s) => s.n === 'atk_garurumon' && s.x === 24 && s.y === 8),
     '3: ' + btn + ' break draws top 2 shooter + bottom 2 guard attack effects on cols 16 & 24');
}

// 4. input ignored mid-animation
{
  const h = host({ train: { mode: 'tag', pattern: 'ABABB', shot: 0, hits: 0, done: false, phase: 'standoff', phaseAt: 0, guard: 'garurumon', shooter: 'greymon' } });
  h.nextTrainGen = () => {}; h.persist = () => {}; h.scheduleTrainResultPose = () => {};
  UI.trainInput(h, 'A');
  eq([h.train.phase, h.train.shot, h.train.hits], ['shot', 0, 1], '4: standoff press fires round 1');
  UI.trainInput(h, 'B'); UI.trainInput(h, 'A');
  eq([h.train.phase, h.train.shot, h.train.hits], ['shot', 0, 1], '4: presses during the shot are ignored');
  h.train.phase = 'result';
  UI.trainInput(h, 'B');
  eq([h.train.phase, h.train.shot, h.train.hits], ['result', 0, 1], '4: presses during the hit / block are ignored');
  h.view = 'train';
  at(realNow() + 10 * 60 * 1000, () => { h.train.phaseAt = Date.now() - 1250; UI.tickMinigame(h); });
  eq([h.train.phase, h.train.shot], ['standoff', 1], '4: round 2 opens only after the animation');
  UI.trainInput(h, 'B');
  eq([h.train.phase, h.train.hits], ['shot', 2], '4: round 2 accepts its press');
}

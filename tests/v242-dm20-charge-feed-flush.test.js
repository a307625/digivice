/* v242 (Eric pt348u notes 1, 4, 5 + pt349u mark 1): DM20 charge screens,
   two-pet feeding and two-pet flush.
   1 charge: your Digimon on the right (x = 16, facing left), meters on the
     left, no foe; tag charge chevrons (solid = meter level, hollow below);
     the clash (drawDm20Battle) still puts you on the left.
   2 two-pet feeding: one pet at a time in the DM20 feeding layout (x = 8,
     food at x = 24), each fed pet gets its own whole meal, no piles.
   3 two-pet flush: pets keep the poop-avoiding columns and stay put, piles
     drawn and washed down (drawPoop), no 1997 sideways wave. */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.join(__dirname, '..');
let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } }
function eq(a, b, m) { ok(JSON.stringify(a) === JSON.stringify(b), m + ' (got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b) + ')'); }

global.window = global;
const UI = require(path.join(root, 'js/devices/dm20/ui.js'));
const DOT = 4;
function host(extra) {
  const calls = [];
  const ctx = { fillStyle: '', fillRect(x, y, w, h) { calls.push({ k: 'dot', x: x / DOT, y: y / DOT, w: w / DOT, h: h / DOT }); }, save() {}, restore() {}, beginPath() {}, rect() {}, clip() {} };
  const h = Object.assign({
    DOT, MON: 1, ITEM: 1, INK: '#000', ctx,
    fx: (d) => d * DOT, fy: (d) => d * DOT,
    blitMon: (id, x, y, s, fr, flip) => calls.push({ k: 'mon', id, x: x / DOT, y: y / DOT, fr, flip: !!flip }),
    blitItem: (n, x, y) => calls.push({ k: 'item', n, x: x / DOT, y: y / DOT }),
    drawShot: (fromRight, u, yDot, mon, variant) => calls.push({ k: 'shot', fromRight, yDot, mon, variant }),
    drawBang: (x) => calls.push({ k: 'bang', x: x / DOT }), drawPowerBar: (x) => calls.push({ k: 'bar', x: x / DOT }),
    items: () => ({ drawNumber() {} }), animTick: () => 0, lcdBg() {},
    attackItem: (m, v) => 'atk_' + v,
    state: { mon: 'greymon', strength: 4 }, train: {}, charge: {}, battleFx: {}
  }, extra || {});
  h.calls = calls;
  return h;
}
const mons = (h) => h.calls.filter((c) => c.k === 'mon');
const dotsLeftOf = (h, col) => h.calls.filter((c) => c.k === 'dot' && c.w === 1 && c.h === 1 && c.x < col);

console.log('1) charge screens');
for (const tag of [false, true]) {
  for (const phase of tag ? ['ready', 'meter', 'go'] : ['ready', 'go']) {
    const h = host({ charge: { on: true, tag, phase, presses: 6, meter: 3, meterIdx: 2, foe: 'devimon', partner: 'garurumon', foePartner: 'meramon' } });
    UI.drawCharge(h);
    eq(mons(h).map((m) => [m.id, m.x, m.flip, m.fr]), [['greymon', 16, false, (phase === 'go' || phase === 'meter') ? 'idle1' : 'idle0']], (tag ? 'tag' : 'single') + ' ' + phase + ': only your Digimon, x = 16, facing left');
    const bars = h.calls.filter((c) => c.k === 'bar');
    if (phase === 'go') ok(bars.length === 1 && bars[0].x + 2 <= 16, (tag ? 'tag' : 'single') + ' go: mash bar on the left half');
    else ok(bars.length === 0, (tag ? 'tag' : 'single') + ' ' + phase + ': no mash bar yet');
  }
}
{
  const h = host({ charge: { on: true, tag: false, phase: 'go', presses: 6 } });
  UI.drawCharge(h);
  eq(h.calls.filter((c) => c.k === 'bar').map((c) => c.x), [8], 'single go = wall-training go layout (bar x = 8, no "!")');
  ok(h.calls.filter((c) => c.k === 'bang').length === 0, 'single go: "!" is gone once mashing starts');
}
for (let idx = 0; idx < 4; idx++) {
  const h = host({ charge: { on: true, tag: true, phase: 'meter', meterIdx: idx } });
  UI.drawCharge(h);
  const d = dotsLeftOf(h, 7);
  const solidRow = 13 - idx * 4 + 2;
  ok(d.filter((c) => c.y === solidRow).length === 7, 'tag meter ' + idx + ': solid chevron at the meter level');
  for (let lv = 0; lv < idx; lv++) ok(d.filter((c) => c.y === 13 - lv * 4 + 2).length === 2, 'tag meter ' + idx + ': hollow chevron at level ' + lv);
  for (let lv = idx + 1; lv < 4; lv++) ok(d.filter((c) => c.y >= 13 - lv * 4 && c.y <= 15 - lv * 4).length === 0, 'tag meter ' + idx + ': nothing above the meter (level ' + lv + ')');
  ok(d.every((c) => c.x >= 0 && c.x < 7 && c.y >= 0 && c.y < 16), 'tag meter ' + idx + ': chevrons inside cols 0-6');
}
{
  const h = host({ charge: { on: true, tag: true, phase: 'go', meter: 2, presses: 3 } });
  UI.drawCharge(h);
  ok(dotsLeftOf(h, 7).filter((c) => c.y === 11).length === 7, 'tag go: the stopped level stays solid');
  ok(h.calls.filter((c) => c.k === 'bang').length === 0, 'tag go: no "!" (video)');
}
{
  const h = host({ battleFx: { t: 0, tag: false, log: [{ side: 'self', dmg: 2, hit: true, selfHp: 10, foeHp: 8 }], hpMax: 10, foe: 'devimon', result: 'win' } });
  UI.drawBattle(h);
  eq(mons(h).map((m) => [m.id, m.x]), [['greymon', 16]], 'v251 hardware-aligned battle puts your attacker on the right (x=16)');
}
const dm20src = fs.readFileSync(path.join(root, 'js/devices/dm20/ui.js'), 'utf8');
ok(/selfDmgCount/.test(dm20src) && /foeDmgCount/.test(dm20src), 'official Bandai Tag rule: swap partner on taking damage (hit === true)');
ok(!/DM20_CRIT_WAVE/.test(dm20src), 'Critical art left as it was');
ok(!/meter: 3, presses: 11/.test(fs.readFileSync(path.join(root, 'js/devices/dm20/battle.js'), 'utf8')), 'no invented (3,11) tag row');

console.log('2/3) two-pet feeding and flush (ui.js drawDm20Dual in a sandbox)');
const ui = fs.readFileSync(path.join(root, 'js/ui.js'), 'utf8');
function grab(name) {
  const i = ui.indexOf('  function ' + name + '(');
  if (i < 0) return '';
  let d = 0, j = ui.indexOf('{', i);
  for (let k = j; k < ui.length; k++) { if (ui[k] === '{') d++; else if (ui[k] === '}') { d--; if (d === 0) return ui.slice(i, k + 1); } }
  return '';
}
const dual = grab('drawDm20Dual');
const pickSrc = grab('dm20EatPetIdx');
ok(dual && pickSrc, 'drawDm20Dual + dm20EatPetIdx found');
ok(!/wave97/.test(dual), 'no 1997 sideways wave in the two-pet view');
ok(!/flShift/.test(dual), 'pets are not pushed sideways during the flush');
ok(!/if \(!flushAnim\.on\) drawPoop\(\)/.test(dual) && /drawPoop\(\);/.test(dual), 'piles drawn during the flush');
function run(opts) {
  const calls = [];
  const pets = [{ mon: 'greymon', sleeping: !!opts.sleep0 }, { mon: 'garurumon' }];
  const sb = {
    calls, Math, DOT: 4, MON: 1, ITEM: 1, FW: 32,
    state: { activeView: 'both' },
    window: { Engine: { dm20SecondSlotFree: () => false, dm20HasTwo: () => true, dm20Pet: (s, i) => pets[i], dm20BlanketMode: () => 'none' } },
    performance: { now: () => 0 },
    poseFx: { name: null, until: 0 }, eatAnim: opts.eat || { on: false }, flushAnim: opts.flush || { on: false },
    animTick: () => 0, dm20PetFrame: () => 'idle0', isEggId: () => false, poseBeatNow: () => 0,
    fx: (d) => d * 4, fy: (d) => d * 4,
    blitMon: (id, x, y, s, fr, flip) => calls.push({ k: 'mon', id, x: x / 4, fr, flip: !!flip }),
    blitItem: (n, x, y) => calls.push({ k: 'item', n, x: x / 4, y: y / 4 }),
    blitGlyph97: (n, x, y) => calls.push({ k: 'glyph', n, x, y }),
    eatFoodSprite: (a) => (a && a.on ? { food: a.t >= 3 ? 'empty_meat' : 'meat', xDots: 24, yDots: 8 } : null),
    dm20MonCol: (c) => Math.min(c, 32 - 16 - 8 * Math.ceil((opts.poop || 0) / 2)),
    drawPoop: () => calls.push({ k: 'poop' }), drawSleepZ() {}, drawDm20Blanket() {}, drawDm20ViewMark() {}, items: () => ({}), kanaApi: () => null
  };
  vm.createContext(sb);
  vm.runInContext(pickSrc + '\n' + dual + '\nthis.out = drawDm20Dual();', sb);
  return calls;
}
{
  const c = run({ eat: { on: true, t: 0, kind: 'meat', pets: [0, 1], petIdx: 0 }, poop: 2 });
  eq(c.filter((x) => x.k === 'mon').map((m) => [m.id, m.x, m.flip]), [['greymon', 8, true]], 'meal 1: only the first fed pet, x = 8 facing the food');
  eq(c.filter((x) => x.k === 'item').map((i) => [i.n, i.x]), [['meat', 24]], 'meal 1: food at x = 24');
  ok(!c.some((x) => x.k === 'poop'), 'meal: no piles drawn');
  const c2 = run({ eat: { on: true, t: 0, kind: 'meat', pets: [0, 1], petIdx: 1 }, poop: 2 });
  eq(c2.filter((x) => x.k === 'mon').map((m) => [m.id, m.x]), [['garurumon', 8]], 'meal 2: the second pet, same layout');
  eq(c2.filter((x) => x.k === 'item').map((i) => i.n), ['meat'], 'meal 2 starts with a whole meal, not the bone');
  const c3 = run({ eat: { on: true, t: 4, kind: 'meat', pets: [1], petIdx: 0 } });
  eq(c3.filter((x) => x.k === 'mon').map((m) => m.id), ['garurumon'], 'only the pet that ate is shown');
  const c4 = run({ eat: { on: true, t: 4, kind: 'meat' }, sleep0: true });
  eq(c4.filter((x) => x.k === 'mon').map((m) => m.id), ['garurumon'], 'no list: the awake pet eats');
}
for (const poop of [2, 4]) {
  const want1 = poop === 2 ? 8 : 0;
  for (const off of [0, 8, 16, 23]) {
    const c = run({ flush: { on: true, off, n: poop }, poop });
    eq(c.filter((x) => x.k === 'mon').map((m) => m.x), [want1 - 16 < -8 ? -8 : Math.min(0, want1 - 16), want1], poop + ' piles, flush off ' + off + ': pets keep their pile-free columns');
    ok(c.some((x) => x.k === 'poop'), poop + ' piles, flush off ' + off + ': piles drawn');
    ok(!c.some((x) => x.k === 'glyph'), poop + ' piles, flush off ' + off + ': no 1997 wave');
  }
}

console.log('4) feeding flow');
const feed = grab('doFeed');
ok(/dm20Both\(\) && r\.results/.test(feed) && /rr\.ok && !rr\.refused/.test(feed) && /eatAnim\.pets = ate/.test(feed), 'doFeed lists only the pets that ate');
ok(/eatAnim\.pets && \(eatAnim\.petIdx \|\| 0\) \+ 1 < eatAnim\.pets\.length\)[\s\S]{0,160}eatAnim\.petIdx = \(eatAnim\.petIdx \|\| 0\) \+ 1;\s*eatAnim\.t = 0;/.test(ui), 'the next pet gets its own meal from t = 0');
const eng = fs.readFileSync(path.join(root, 'js/engine.js'), 'utf8');
ok(/function dm20Feed\(state, kind\) \{\s*return dm20Wrap\(dm20ForEachOnScreen\(/.test(eng), 'feeding still follows the pet(s) on screen (Humulos: C picks the pet)');

console.log('v242 charge / feed / flush: ' + pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);

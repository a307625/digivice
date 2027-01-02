'use strict';
// v355 regression: Phase 1 hit must show the projectile flight, then the 2-frame
// local explosion; Phase 2 win must show projectiles and the full-screen burst.
const D = require('../js/devices/dmc-godzilla/data.js');
const E = require('../js/devices/dmc-godzilla/engine.js');
const Sp = require('../js/devices/dmc-godzilla/sprites.js');
const UI = require('../js/devices/dmc-godzilla/ui.js');
global.DmgzData = D; global.DmgzEngine = E; global.DmgzSprites = Sp;

let passed = 0, failed = 0;
function ok(c, m) { if (c) passed++; else { failed++; console.error('FAIL:', m); } }

function makeHost(st) {
  const ops = [];
  const ctx = {
    fillStyle: '#000', clearRect() {},
    fillRect(x, y, w, h) { ops.push({ kind: 'rect', color: this.fillStyle }); },
    drawImage() { ops.push({ kind: 'img' }); },
    save() {}, restore() {}, translate() {}, scale() {}
  };
  let view = 'play', sel = -1;
  return {
    ops, ctx, state: st,
    get view() { return view; }, setView(v) { view = v; },
    getSel() { return sel; }, setSel(v) { sel = v; },
    DOT: 4, LCD_W: 128, LCD_H: 64, ITEM: 4, MON: 4,
    fx(c) { return c * 4; }, fy(r) { return r * 4; },
    animTick() { return 0; }, blitItem() {}, blitMon() {}, persist() {}, isSoundOn() { return false; }
  };
}

// Record shot draws by wrapping the sprite module's blitShot.
const shots = [];
const origBlit = Sp.blitShot;
Sp.blitShot = function (ctx, name, x, y, sc, flip) { shots.push({ name, x, y }); return origBlit ? origBlit.apply(this, arguments) : true; };

const st = E.defaultState('dmgz_egg_black');
E.enterForm(st, 'dmgz_agumon', false);
st.dp = 30; st.strength = 4;
const h = makeHost(st);
UI.resetUi();
UI.startTraining(h);
const tr = UI._state().train;

// Phase 1 hit: projectile during the first 280 ms
tr.phase = 'p1_hit'; tr.shotHeight = 0; tr.wave = 0;
tr.phaseAt = performance.now() - 120;
shots.length = 0; UI.draw(h);
ok(shots.length >= 1, 'Phase 1 hit draws the attack projectile at 120ms (got ' + shots.length + ')');

// then explosion frame 1 (small spark) and frame 2 (larger star)
tr.phaseAt = performance.now() - 500;
shots.length = 0; h.ops.length = 0; UI.draw(h);
const spark = h.ops.filter(o => o.kind === 'rect' && ['#d82018', '#ff7018', '#ffe838', '#ffffff'].includes(o.color)).length;
ok(shots.length === 0 && spark > 0, 'Phase 1 hit shows explosion frame 1 after the projectile (spark px ' + spark + ')');
tr.phaseAt = performance.now() - 1000;
h.ops.length = 0; UI.draw(h);
const star = h.ops.filter(o => o.kind === 'rect' && ['#d82018', '#ff7018', '#ffe838', '#ffffff'].includes(o.color)).length;
ok(star > spark, 'Phase 1 hit shows larger explosion frame 2 (spark ' + spark + ', star ' + star + ')');

// Phase 1 hit lasts through flight + 2 x 500ms explosion
tr.phaseAt = performance.now() - 1200;
UI.tickMinigame(h);
ok(tr.phase === 'p1_hit', 'Phase 1 hit still running at 1200ms');
tr.phaseAt = performance.now() - 1300;
UI.tickMinigame(h);
ok(tr.phase !== 'p1_hit', 'Phase 1 hit ends after flight + 1000ms explosion');

// Phase 2 win: projectiles, then full-screen burst frames
tr.phase = 'p2_fire'; tr.p2Won = true;
tr.phaseAt = performance.now() - 450;
shots.length = 0; UI.draw(h);
ok(shots.length >= 2, 'Phase 2 win fires two projectiles from the monster (got ' + shots.length + ')');
tr.phaseAt = performance.now() - 1000;
shots.length = 0; UI.draw(h);
ok(shots.length >= 1, 'Phase 2 win projectiles reach M.O.G.E.R.A. (got ' + shots.length + ')');
tr.phaseAt = performance.now() - 1200;
h.ops.length = 0; UI.draw(h);
ok(h.ops.some(o => o.color === '#ffd700'), 'Phase 2 win shows full-screen burst frame A');
tr.phaseAt = performance.now() - 1330;
h.ops.length = 0; UI.draw(h);
ok(h.ops.some(o => o.color === '#f7f7ff'), 'Phase 2 win shows full-screen burst frame B');

console.log('Training FX regression test: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);

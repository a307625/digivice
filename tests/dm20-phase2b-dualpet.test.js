#!/usr/bin/env node
/**
 * v223 DM20 Phase 2B — two pets on one DM20 (schema 2 save).
 * Migration (v1 DM20 → schema 2, idempotent; 1997 untouched), second egg
 * unlock at Rookie, A+B / B hatch into slots[1], C view cycling, two-pet
 * tick / catch-up with the shared 4-poop cap, menus that follow activeView
 * (feed, lights / nap, medical, wall vs 2-pet tag training), the shared
 * blanket rule, the CALL light for either pet and the Tag battle partner.
 */
'use strict';
global.EvolutionData = require('../js/evolution-data.js');
global.Evolution = require('../js/evolution.js');
const Devices = require('../js/devices/registry.js');
global.Devices = Devices;
const Engine = require('../js/engine.js');
const Slots = require('../js/devices/dm20/slots.js');

let passed = 0, failed = 0;
function ok(c, m) { if (c) passed++; else { failed++; console.log('  FAIL  ' + m); } }
function eq(a, b, m) { ok(a === b, m + ' (got ' + JSON.stringify(a) + ', expected ' + JSON.stringify(b) + ')'); }
const M = global.EvolutionData.MONSTERS;
const J = (o) => JSON.stringify(o);

function mk(egg, monId, extra) {
  const s = egg ? Engine.defaultState(1, egg) : Engine.defaultState(1);
  s.mon = monId;
  s.clockInitialized = true;
  Engine.applySpeciesCare(s, { setWeight: true });
  s.gameTime = 0; s.simAt = 0; s.stageEnteredGame = 0;
  s.lastReal = 1e12; s.speed = 1;
  s.sleeping = false; s.lights = true; s.napUntil = 0; s.awakeUntil = 0;
  s.hunger = 4; s.strength = 4; s.dead = false; s.poop = 0; s.injured = false; s.injuries = 0;
  s.lastHungerTick = 0; s.lastStrTick = 0; s.lastPoopAt = 0; s.awakeInStage = 0;
  s.calls = 0; s.cmForm = 0; s.sleepDist = 0;
  s.dp = s.dpMax || 0;
  s.clockOffset = 10 * 3600; // 10:00
  if (extra) Object.assign(s, extra);
  return s;
}
function run(s, sec, hook) {
  for (let t = 0; t < sec && !s.dead; t += 60) {
    Engine.tick(s, s.lastReal + 60000);
    if (hook) hook(s);
  }
}
const pet = (s, i) => Engine.dm20Pet(s, i);
const stageOf = (p) => p && M[p.mon] && M[p.mon].stage;
/* Two living Rookies on one DM20, both view. */
function twoRookies() {
  const s = mk('zuba', 'zubamon');
  Engine.migrateState(s);
  const r = Engine.dm20HatchSecond(s, null, 'dra_blue');
  ok(r.ok, 'hatch second for the fixture');
  Engine.dm20WithPet(s, 1, (p) => {
    p.mon = 'dracomon'; Engine.applySpeciesCare(p, { setWeight: true });
    p.hunger = 4; p.strength = 4; p.dp = p.dpMax || 0; p.awakeInStage = 0; p.stageEnteredGame = s.gameTime;
    p.lastHungerTick = s.gameTime; p.lastStrTick = s.gameTime; p.lastPoopAt = s.gameTime;
  });
  s.activeView = 'both';
  Engine.dm20ApplyView(s);
  return s;
}

console.log('1) schema 2 migration');
{
  const s = mk('zuba', 'zubamon', { train: 7, wins: 3, battles: 5, weight: 21 });
  s.album = ['egg_zuba', 'zubamon'];
  const before = J(s);
  Engine.migrateState(s);
  eq(s.schema, 2, 'DM20 save upgraded to schema 2');
  ok(Array.isArray(s.slots) && s.slots.length === 2, 'two slots');
  eq(s.slots[1], null, 'slots[1] empty');
  eq(s.slots[0].mon, 'zubamon', 'slots[0] is the old pet');
  eq(s.slots[0].train, 7, 'slots[0] keeps effort count');
  eq(s.slots[0].wins, 3, 'slots[0] keeps wins');
  eq(s.slots[0].weight, 21, 'slots[0] keeps weight');
  eq(s.mon, 'zubamon', 'top level still the same pet (legacy readers)');
  eq(J(s.album), J(['egg_zuba', 'zubamon']), 'album kept (device level)');
  ok(!('album' in s.slots[0]) && !('poop' in s.slots[0]) && !('gameTime' in s.slots[0]), 'device fields are not per pet');
  eq(s.activeView, 'left', 'one pet → left view');
  eq(s.secondEggUnlocked, true, 'Rookie save → 2nd egg unlocked');
  eq(s.dm20Shell, 'dm20-zuba', 'shell pinned');
  const once = J(s);
  Engine.migrateState(s);
  eq(J(s), once, 'migration idempotent (run twice)');
  const re = JSON.parse(once);
  Engine.migrateState(re);
  eq(J(re), once, 'saved + reloaded schema 2 is stable');
  ok(before !== once, 'sanity: migration changed the v1 save');

  const b = mk('zuba', 'koromon');
  Engine.migrateState(b);
  eq(b.secondEggUnlocked, false, 'Baby II save → 2nd egg still locked');
  eq(Engine.dm20CycleView(b), null, 'C does nothing while locked');

  // Ver.1 egg raised on a DM20 body
  const v = mk(null, 'agumon', { deviceFamily: 'dm20' });
  Engine.migrateState(v);
  eq(v.schema, 2, 'Ver.1 egg on DM20 body also schema 2');
}

console.log('2) 1997 saves untouched');
{
  for (let ver = 1; ver <= 5; ver++) {
    const s = Engine.defaultState(ver);
    s.clockInitialized = true;
    const a = JSON.parse(J(s));
    Engine.migrateState(a);
    Engine.migrateState(a);
    ok(a.schema === undefined && a.slots === undefined && a.activeView === undefined && a.deviceFamily === undefined,
      'Ver.' + ver + ': no schema / slots / view fields');
    ok(!Engine.isDm20Dual(a), 'Ver.' + ver + ': not dual');
    Engine.tick(a, a.lastReal + 3600 * 1000);
    ok(a.slots === undefined, 'Ver.' + ver + ': tick keeps single-pet shape');
    eq(Engine.dm20CycleView(a), null, 'Ver.' + ver + ': C cycle is a no-op');
    eq(Engine.isCallLit(a), Engine.isCallLit(a), 'Ver.' + ver + ': isCallLit callable');
  }
  // a mature 1997 save with all fields
  const old = Engine.defaultState(2); old.mon = 'betamon'; old.wins = 4; old.battles = 6;
  const j0 = J(old); const c = JSON.parse(j0); Engine.migrateState(c);
  eq(c.wins, 4, '1997 wins kept'); eq(c.mon, 'betamon', '1997 species kept');
  ok(Devices.profileFor(c).family === 'dm1997', '1997 profile unchanged');
}

console.log('3) 2nd egg unlock, hatch, C view cycling');
{
  const s = mk('zuba', 'babydmon');
  Engine.migrateState(s);
  eq(s.secondEggUnlocked, false, 'Baby II: locked');
  eq(Engine.dm20HatchSecond(s, 1, null).ok, false, 'cannot hatch while locked');
  Engine.evolveTo(s, 'zubamon', 'test');
  run(s, 60);
  eq(s.secondEggUnlocked, true, 'evolving to Rookie unlocks the 2nd egg');
  eq(Engine.dm20CycleView(s), 'right', 'C: left → right (? EGG)');
  ok(Engine.dm20SecondSlotFree(s), 'right slot free');
  eq(s.mon, 'zubamon', 'focus stays on the left pet while ? EGG is shown');
  eq(Engine.dm20CycleView(s), 'left', 'C: right → left');
  Engine.dm20CycleView(s);
  const h = Engine.dm20HatchSecond(s, 3, null);
  ok(h.ok, 'A+B picks a Ver.3 egg into slots[1]');
  eq(s.activeView, 'both', 'two pets → both view');
  eq(stageOf(pet(s, 1)), 'egg', 'slots[1] starts as an egg');
  eq(Engine.dm20HatchSecond(s, 1, null).reason, 'occupied', 'cannot hatch over a living pet');
  ok(s.album.indexOf(pet(s, 1).mon) >= 0, 'album gets the new egg');
  run(s, 120);
  eq(stageOf(pet(s, 1)), 'baby1', 'DM20 rules: 2nd egg hatches after 1 minute');
  ok(Engine.isDm20(pet(s, 1)), 'Ver.3 egg on DM20 runs DM20 rules');
  eq(Devices.profileFor(s).id, 'dm20-zuba', 'shell stays pinned');
  // Official Ver.20th C cycle: left -> both -> right -> left
  eq(Engine.dm20CycleView(s), 'right', 'C: both → right');
  eq(s.mon, pet(s, 1).mon, 'right view focuses slot 1');
  eq(Devices.profileFor(s).id, 'dm20-zuba', 'shell pinned while the Ver.3 pet is focused');
  eq(Engine.dm20CycleView(s), 'left', 'C: right → left');
  eq(s.mon, 'zubamon', 'left view focuses slot 0');
  eq(Engine.dm20CycleView(s), 'both', 'C: left → both');
  eq(s.dm20Focus, 0, 'both view focuses slot 0');
  eq(s.slots[0].mon, 'zubamon', 'mirror slot 0 synced');
  // reload while focused on the right pet
  Engine.dm20CycleView(s); // both -> right
  const re = JSON.parse(J(s)); Engine.migrateState(re);
  eq(re.mon, pet(s, 1).mon, 'reload keeps the right pet in focus');
  eq(J(re), J(s), 'reload of a focused-right save is identical');
}

console.log('4) two-pet tick / catch-up');
{
  const s = twoRookies();
  const h0 = [pet(s, 0).hunger, pet(s, 1).hunger];
  // one long catch-up equals many short ticks
  const a = JSON.parse(J(s)), b = JSON.parse(J(s));
  Engine.tick(a, a.lastReal + 6 * 3600 * 1000);
  for (let i = 0; i < 360; i++) Engine.tick(b, b.lastReal + 60000);
  eq(J(a), J(b), 'catch-up == open play for two pets (6 h)');
  run(s, 3 * 3600);
  ok(pet(s, 0).hunger < h0[0], 'left hunger decays');
  ok(pet(s, 1).hunger < h0[1], 'right hunger decays');
  ok(pet(s, 0).awakeInStage >= 3 * 3600 - 60 && pet(s, 1).awakeInStage >= 3 * 3600 - 60, 'both evolution timers run');
  ok(s.poop <= 4, 'shared poop never over 4 (' + s.poop + ')');
  // nap: right pet only
  const n = twoRookies();
  Engine.dm20Feed(n, 'meat');
  Engine.dm20CycleView(n); // both -> right
  eq(n.activeView, 'right', 'right view');
  n.slots && Engine.dm20Light(n, 1);
  ok(pet(n, 1).sleeping && pet(n, 1).napUntil > 0, 'Lights Off on right → right naps');
  ok(!pet(n, 0).sleeping, 'left stays awake');
  Engine.dm20WithPet(n, 1, (p) => { p.dp = 0; });
  const aw0 = pet(n, 0).awakeInStage, aw1 = pet(n, 1).awakeInStage;
  run(n, 3600 + 60);
  eq(pet(n, 1).dp, 10, 'sleeping right pet: +10 DP after 1 h');
  eq(pet(n, 1).awakeInStage, aw1, 'sleeping right pet: evolution timer paused');
  ok(pet(n, 0).awakeInStage > aw0, 'awake left pet: evolution timer runs');
  // baby in slot 1 evolves on its own (awake only)
  const e = mk('zuba', 'zubamon'); Engine.migrateState(e);
  Engine.dm20HatchSecond(e, null, 'zuba');
  run(e, 60 * 4, (x) => { x.poop = 0; });
  eq(stageOf(pet(e, 1)), 'baby1', '2nd egg hatched to Baby I');
  run(e, 60 * 12, (x) => { x.poop = 0; });
  eq(stageOf(pet(e, 1)), 'baby2', 'Baby I evolves after 10 awake minutes');
  eq(stageOf(pet(e, 0)), 'rookie', 'left Rookie unchanged');
}

console.log('5) shared poop cap 4 injures awake pets');
{
  const s = twoRookies();
  run(s, 2 * 3600, (x) => { Engine.dm20Feed(x, 'meat'); Engine.dm20WithPet(x, 0, (p) => { p.strength = 4; }); Engine.dm20WithPet(x, 1, (p) => { p.strength = 4; }); });
  eq(s.poop, 4, 'shared poop stops at 4');
  ok(pet(s, 0).injured && pet(s, 1).injured, 'both awake pets injured at the cap');
  const inj = [pet(s, 0).injuries, pet(s, 1).injuries];
  s.activeView = 'both'; Engine.dm20Heal(s);
  run(s, 3600, (x) => { Engine.dm20Feed(x, 'meat'); });
  eq(s.dead, false, 'still alive after heal');
  eq(J([pet(s, 0).injuries, pet(s, 1).injuries]), J(inj), 'no more piles / injuries until flushed');
  Engine.flush(s);
  eq(s.poop, 0, 'flush cleans the shared poop');
}

console.log('6) menus follow activeView');
{
  // feed
  const s = twoRookies();
  Engine.dm20WithPet(s, 0, (p) => { p.hunger = 0; }); Engine.dm20WithPet(s, 1, (p) => { p.hunger = 0; });
  let r = Engine.dm20Feed(s, 'meat');
  ok(r.ok, 'feed both ok');
  eq(J([pet(s, 0).hunger, pet(s, 1).hunger]), J([1, 1]), 'both view: one meat feeds both');
  Engine.dm20CycleView(s); Engine.dm20CycleView(s); // both -> right -> left
  Engine.dm20Feed(s, 'meat');
  eq(J([pet(s, 0).hunger, pet(s, 1).hunger]), J([2, 1]), 'left view feeds left only');
  Engine.dm20CycleView(s); Engine.dm20CycleView(s); // left -> both -> right
  Engine.dm20Feed(s, 'meat');
  eq(J([pet(s, 0).hunger, pet(s, 1).hunger]), J([2, 2]), 'right view feeds right only');
  // lights
  const l = twoRookies();
  Engine.dm20Light(l, 1);
  ok(pet(l, 0).sleeping && pet(l, 1).sleeping, 'both view: Lights Off naps both');
  Engine.dm20CycleView(l); Engine.dm20CycleView(l); // both -> right -> left
  Engine.dm20Light(l, 0);
  ok(!pet(l, 0).sleeping && pet(l, 1).sleeping, 'left view: Lights On wakes left only');
  eq(Engine.dm20AllAsleep(l), false, 'left view awake → menus usable');
  // medical
  const m = twoRookies();
  Engine.dm20WithPet(m, 0, (p) => Engine.injure(p, 't')); Engine.dm20WithPet(m, 1, (p) => Engine.injure(p, 't'));
  Engine.dm20CycleView(m); Engine.dm20CycleView(m); // both -> right -> left
  r = Engine.dm20Heal(m);
  ok(r.ok && !pet(m, 0).injured && pet(m, 1).injured, 'left view: medical heals left only');
  Engine.dm20CycleView(m); // left -> both
  r = Engine.dm20Heal(m);
  ok(r.ok && !pet(m, 1).injured, 'both view: medical heals whichever is injured');
  eq(Engine.dm20Heal(m).ok, false, 'both healthy → nothing to heal');
  // wall training (single pet on screen)
  const w = twoRookies();
  const t0 = [pet(w, 0).train || 0, pet(w, 1).train || 0];
  Engine.dm20CycleView(w); Engine.dm20CycleView(w); // both -> right -> left
  eq(Engine.dm20CanTagTrain(w), false, 'left view → no tag training');
  Engine.dm20WithPet(w, 0, (p) => { p.strength = 0; });
  let wr = Engine.finishDm20Training(w, 13);
  ok(wr.ok && wr.tier === 3, '13 presses destroy the wall');
  eq(J([pet(w, 0).train, pet(w, 1).train]), J([t0[0] + 1, t0[1]]), 'left wall: effort only for left');
  eq(pet(w, 0).strength, 2, 'left wall: +2 strength');
  Engine.dm20CycleView(w); Engine.dm20CycleView(w); // left -> both -> right
  Engine.dm20WithPet(w, 1, (p) => { p.strength = 0; });
  wr = Engine.finishDm20Training(w, 4);
  ok(wr.ok && !wr.success, '4 presses: half wall, a loss');
  eq(J([pet(w, 0).train, pet(w, 1).train]), J([t0[0] + 1, t0[1] + 1]), 'right wall (lost): effort only for right');
  eq(pet(w, 1).strength, 0, 'lost wall: no strength');
  eq(Engine.dm20TrainTier(9), 2, '9 presses = wrecked');
  // tag training (both on screen)
  const g = twoRookies();
  Engine.dm20WithPet(g, 0, (p) => { p.strength = 0; p.train = 0; p.weight = 30; });
  Engine.dm20WithPet(g, 1, (p) => { p.strength = 0; p.train = 0; p.weight = 30; });
  ok(Engine.dm20CanTagTrain(g), 'both Rookies on screen → tag training');
  const gr = Engine.dm20TagTrainBoth(g, 5);
  ok(gr.ok && gr.success && gr.both, 'tag 5/5 succeeds');
  eq(J([pet(g, 0).train, pet(g, 1).train]), J([1, 1]), 'tag: effort for BOTH');
  eq(J([pet(g, 0).strength, pet(g, 1).strength]), J([2, 2]), 'tag win: strength for BOTH');
  eq(J([pet(g, 0).weight, pet(g, 1).weight]), J([28, 28]), 'tag: both lose 2 g');
  Engine.dm20TagTrainBoth(g, 1);
  eq(J([pet(g, 0).train, pet(g, 1).train]), J([2, 2]), 'tag loss: effort still for both');
  eq(J([pet(g, 0).strength, pet(g, 1).strength]), J([2, 2]), 'tag loss: no strength');
  g.dm20TagActive = true;
  Engine.cancelTraining(g);
  eq(J([pet(g, 0).train, pet(g, 1).train]), J([2, 2]), 'cancelled tag credits neither');
  // tag needs both trainable
  const y = mk('zuba', 'zubamon'); Engine.migrateState(y); Engine.dm20HatchSecond(y, 1, null);
  run(y, 120);
  eq(y.activeView, 'both', 'egg hatched → both');
  eq(Engine.dm20CanTagTrain(y), true, 'v226: a Baby I partner can tag train (only the egg cannot)');
}

console.log('7) shared blanket, CALL light, tag battle partner, pet death');
{
  const s = twoRookies();
  eq(Engine.dm20BlanketMode(s), 'none', 'awake → no blanket');
  Engine.dm20Light(s, 1);
  eq(Engine.dm20BlanketMode(s), 'shared', 'both asleep, no poop → shared blanket');
  s.poop = 1;
  eq(Engine.dm20BlanketMode(s), 'individual', 'both asleep, poop → individual blankets');
  s.poop = 0;
  Engine.dm20CycleView(s); Engine.dm20Light(s, 0);
  eq(Engine.dm20BlanketMode(s), 'individual', 'only one asleep → individual');

  const c = twoRookies();
  run(c, 60);
  eq(Engine.isCallLit(c), false, 'no call');
  Engine.dm20WithPet(c, 1, (p) => { p.hunger = 0; });
  run(c, 60);
  ok(Engine.isCallLit(c), 'right pet hungry → CALL lit while left is in focus');
  eq(c.mon, 'zubamon', 'focus untouched by the call check');

  ok(Engine.dm20Pet(c, 1).mon === 'dracomon', 'tag partner = slots[1]');

  const d = twoRookies();
  Engine.dm20WithPet(d, 0, (p) => { p.cmForm = 25; });
  run(d, 60);
  eq(d.dead, false, 'left died, survivor keeps the device running');
  eq(d.mon, 'dracomon', 'survivor moved to the left slot');
  ok(d.slots[1] && d.slots[1].dead && d.slots[1].mon === 'zubamon', 'dead pet is the right-hand grave');
  eq(d.activeView, 'left', 'view back to left');
  ok(Engine.dm20SecondSlotFree(d), 'grave slot can take a new egg');
  ok(Engine.dm20HatchSecond(d, 2, null).ok, 'A+B on the grave hatches a new 2nd egg');
}

console.log('8) UI wiring (ui.js / dm20/ui.js / index.html / sw.js)');
{
  const fs = require('fs'), path = require('path');
  const R = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const ui = R('js/ui.js'), d20 = R('js/devices/dm20/ui.js'), html = R('index.html'), sw = R('sw.js');
  ok(/dm20DualOn\(\) && window\.Engine\.dm20CycleView\(state\)/.test(ui), 'C on the idle screen cycles the DM20 view');
  ok(/keyA && keyB && dm20EggSlotShown\(\)/.test(ui), 'A+B on ? EGG / grave opens the 2nd egg picker');
  ok(/sel < 0 && dm20EggSlotShown\(\)\) \{ openSecondEggPicker\(\)/.test(ui), 'B alone on ? EGG also opens the picker (touch fallback)');
  ok(/dm20HatchSecond\(state, isVer/.test(ui), 'egg picker hatches into slots[1] in 2nd-egg mode');
  ok(/window\.Engine\.dm20Feed\(state, kind\)/.test(ui), 'Feed follows activeView');
  ok(/window\.Engine\.dm20Light\(state, lightSel\)/.test(ui), 'Lights follow activeView');
  ok(/window\.Engine\.dm20Heal\(state\)/.test(ui), 'Medical follows activeView');
  ok(/dm20Ui\(\)\.startTag\(dm20Host\(\), state\.mon, window\.Engine\.dm20Pet\(state, 1\)\.mon\)/.test(ui), 'both view: Train starts 2-pet tag training');
  ok(/H\.train\.both && root\.Engine\.dm20TagTrainBoth/.test(d20), 'tag result credited to both pets');
  ok(/partnerStrength: partner \? \(partner\.strength \|\| 0\) : 0/.test(d20), 'Tag battle uses slots[1] as partner');
  ok(/function drawDm20Dual\(\)/.test(ui) && /dm20BlanketMode\(state\)/.test(ui), 'two pets drawn side by side with blankets');
  ok(/statusPet = statusPet \? 0 : 1/.test(ui), 'Status: left pages, then right pages');
  ok(html.indexOf('./js/devices/dm20/slots.js') > 0 && html.indexOf('./js/devices/dm20/slots.js') < html.indexOf('./js/engine.js'), 'slots.js loads before engine.js');
  ok(sw.indexOf("'./js/devices/dm20/slots.js'") > 0, 'slots.js precached');
  const es5 = (src) => !/\b(let|const)\s|=>|`/.test(src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, ''));
  ok(es5(R('js/devices/dm20/slots.js')), 'slots.js is ES5');
  const eng = R('js/engine.js');
  const sect = eng.slice(eng.indexOf('v223 DM20 Phase 2B: two pets on one device (schema 2)'), eng.indexOf('root.Engine = {'));
  ok(sect.length > 1000 && es5(sect), 'engine.js Phase 2B section is ES5');
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);

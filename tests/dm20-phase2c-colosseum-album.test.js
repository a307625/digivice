#!/usr/bin/env node
/**
 * v224 DM20 Phase 2C — Colosseum (Single / Tag, 100 rounds, Start / Continue),
 * S / T device record (cap 999), 4-tab Album (DIGI / COPY / REC / NAME),
 * Tamer Name, Copymon stock (max 2) and Jogress (5 Tag battles together).
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
global.EvolutionData = require('../js/evolution-data.js');
global.Evolution = require('../js/evolution.js');
global.SpriteAtlas = (function () { global.window = global; require('../js/sprites.js'); return global.SpriteAtlas; })();
const Devices = require('../js/devices/registry.js');
global.Devices = Devices;
const Engine = require('../js/engine.js');
const C = require('../js/devices/dm20/colosseum.js');
const Slots = require('../js/devices/dm20/slots.js');

let passed = 0, failed = 0;
function ok(c, m) { if (c) passed++; else { failed++; console.log('  FAIL  ' + m); } }
function eq(a, b, m) { ok(a === b, m + ' (got ' + JSON.stringify(a) + ', expected ' + JSON.stringify(b) + ')'); }
const M = global.EvolutionData.MONSTERS;
const SP = global.SpriteAtlas.SPRITES;
const R = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

function mk(egg, monId) {
  const s = Engine.defaultState(1, egg);
  s.mon = monId;
  s.clockInitialized = true;
  Engine.applySpeciesCare(s, { setWeight: true });
  s.gameTime = 0; s.simAt = 0; s.stageEnteredGame = 0; s.lastReal = 1e12; s.speed = 1;
  s.sleeping = false; s.lights = true; s.hunger = 4; s.strength = 4; s.dead = false; s.poop = 0; s.injured = false;
  s.dp = s.dpMax || 10; s.clockOffset = 10 * 3600;
  Engine.migrateState(s);
  return s;
}
function two(monA, monB) {
  const s = mk('zuba', monA);
  const r = Engine.dm20HatchSecond(s, null, 'dra_blue');
  ok(r.ok, 'fixture: second egg hatched');
  Engine.dm20WithPet(s, 1, (p) => { p.mon = monB; Engine.applySpeciesCare(p, { setWeight: true }); p.hunger = 4; p.strength = 4; p.dp = p.dpMax || 10; });
  s.activeView = 'both';
  Engine.dm20ApplyView(s);
  return s;
}

console.log('1) Colosseum round tables');
{
  const T = C.roundTables();
  ['single', 'tag'].forEach((k) => {
    eq(T[k].length, 100, k + ': 100 rounds');
    let allOk = true, monotone = true, prevRank = 0;
    T[k].forEach((r, i) => {
      if (r.round !== i + 1) allOk = false;
      if (!M[r.foe] || !SP[r.foe]) { allOk = false; console.log('   bad foe', k, r.round, r.foe); }
      if (k === 'tag' && (!M[r.partner] || !SP[r.partner])) allOk = false;
      const rk = C.STAGE_RANK[M[r.foe].stage];
      if (rk < prevRank) monotone = false;
      prevRank = rk;
    });
    ok(allOk, k + ': every round 1..100 uses a species in EvolutionData and SpriteAtlas');
    if (k === 'single') {
      // Official Ver.20th Single Colosseum fixed 100-round roster (Humulos)
      eq(T.single[0].foe, 'kunemon', 'single R1 is Kunemon');
      eq(T.single[49].foe, 'garurumon', 'single R50 is Garurumon');
      eq(T.single[71].foe, 'magnamon', 'single R72 is Magnamon');
      eq(T.single[82].foe, 'dukemon', 'single R83 is Dukemon');
      eq(T.single[89].foe, 'alphamon', 'single R90 is Alphamon');
      eq(T.single[99].foe, 'lucemon_fm', 'single R100 boss is Lucemon: Falldown Mode');
      eq(T.single[0].foeExtra.strength, 0, 'single CPU uses official base power without extra strength inflation');
    } else {
      ok(monotone, k + ': stage never drops as rounds go up');
      eq(M[T[k][0].foe].stage, 'rookie', k + ' R1 rookie');
      eq(M[T[k][14].foe].stage, 'rookie', k + ' R15 rookie');
      eq(M[T[k][15].foe].stage, 'champion', k + ' R16 champion');
      eq(M[T[k][44].foe].stage, 'champion', k + ' R45 champion');
      eq(M[T[k][45].foe].stage, 'ultimate', k + ' R46 ultimate');
      eq(M[T[k][75].foe].stage, 'mega', k + ' R76 mega');
      eq(M[T[k][95].foe].stage, 'super', k + ' R96 super');
      eq(T[k][99].foe, 'omegamon', k + ' R100 boss is Omegamon');
    }
    ok(T[k][99].foeExtra.presses >= T[k][0].foeExtra.presses, k + ': foe mash grows');
  });
}

console.log('2) Start / Continue / result / record');
{
  const s = mk('zuba', 'zubamon');
  eq(s.schema, 2, 'schema 2');
  eq(JSON.stringify(s.colosseum && [s.colosseum.singleRound, s.colosseum.tagRound]), '[1,1]', 'default rounds 1');
  eq(JSON.stringify(s.record), JSON.stringify({ singleBattles: 0, singleWins: 0, tagBattles: 0, tagWins: 0 }), 'default record');
  eq(C.startRound(s, 'single', 'start').round, 1, 'Start = round 1');
  let r = C.applyResult(s, 'single', 1, true);
  eq(r.nextRound, 2, 'win advances');
  r = C.applyResult(s, 'single', 2, true);
  eq(C.startRound(s, 'single', 'continue').round, 3, 'Continue resumes saved round');
  C.applyResult(s, 'single', 3, false);
  eq(C.savedRound(s, 'single'), 3, 'loss keeps the round');
  eq(C.startRound(s, 'single', 'continue').round, 3, 'Continue retries the lost round');
  eq(C.startRound(s, 'single', 'start').round, 1, 'Start resets to round 1');
  eq(C.savedRound(s, 'single'), 1, 'Start saves round 1');
  s.colosseum.tagRound = 100;
  r = C.applyResult(s, 'tag', 100, true);
  eq(r.nextRound, 1, 'clearing round 100 wraps to 1');
  ok(r.cleared && s.colosseum.tagClears === 1, 'clear recorded');
  eq(s.record.singleBattles, 3, 'S battles');
  eq(s.record.singleWins, 2, 'S wins');
  eq(s.record.tagBattles, 1, 'T battles');
  eq(s.record.tagWins, 1, 'T wins');
  const sum = C.recordSummary(s);
  eq(sum.S.pct, 66, 'S win %');
  s.record.singleBattles = 999; s.record.singleWins = 999;
  C.applyResult(s, 'single', 1, true);
  eq(s.record.singleBattles, 999, 'S battles cap 999');
  eq(s.record.singleWins, 999, 'S wins cap 999');
  s.record.tagBattles = 5000; C.ensureDevice(s);
  eq(s.record.tagBattles, 999, 'ensureDevice caps at 999');
  // Engine wrapper updates the device record; pet battles are via recordBattle
  const s2 = mk('zuba', 'zubamon');
  const before = s2.battles || 0;
  Engine.recordBattle(s2, 'win');
  const fin = Engine.dm20ColoFinish(s2, 'single', 1, 'win', null);
  eq(fin.nextRound, 2, 'dm20ColoFinish advances');
  eq(s2.record.singleWins, 1, 'dm20ColoFinish records S win');
  eq((s2.battles || 0) - before, 1, 'pet battles counted for evolution');
}

console.log('3) Album + Tamer Name');
{
  eq(JSON.stringify(C.ALBUM_TABS), JSON.stringify(['DIGI', 'COPY', 'REC', 'NAME']), '4 tabs');
  eq(C.normalizeTamerName('ab-c9xyz'), 'ABC9', 'name normalised to 4 upper alnum');
  eq(C.normalizeTamerName(''), 'DM20', 'empty -> DM20');
  eq(C.normalizeTamerName(null), 'DM20', 'null -> DM20');
  const s = mk('zuba', 'zubamon');
  eq(s.tamerName, 'DM20', 'default tamer');
  s.tamerName = 'eric';
  Engine.migrateState(s);
  eq(s.tamerName, 'ERIC', 'tamer persisted + normalised');
  Engine.evolveTo(s, 'zubaeagermon', 'test');
  ok(s.album.indexOf('zubaeagermon') >= 0, 'evolution registers in album');
  // a whole new DM20 game on this device keeps album / record / tamer / copymon
  s.record.singleWins = 7;
  C.addCopymon(s, C.copymonOf('agumon'));
  s.dead = true;
  const n = Engine.hatchIfEggSelect(s, 'special', false, 'dra_blue');
  ok(n.album.indexOf('zubaeagermon') >= 0 && n.album.indexOf(n.mon) >= 0, 'album persists across death / new egg');
  eq(n.tamerName, 'ERIC', 'tamer persists');
  eq(n.record.singleWins, 7, 'record persists');
  eq(n.copymon[0] && n.copymon[0].mon, 'agumon', 'copymon persists');
  // 1997 new egg never inherits DM20 device fields
  const n97 = Engine.hatchIfEggSelect(Engine.defaultState(1), 1, false, null);
  ok(n97.record === undefined && n97.copymon === undefined, '1997 save untouched');
  // shared across both pets
  ['colosseum', 'record', 'copymon', 'jogressPairs', 'tamerName', 'album'].forEach((k) => ok(Slots.isShared(k), k + ' is device-level'));
}

console.log('4) Copymon stock');
{
  const s = mk('zuba', 'zubamon');
  eq(C.makeCopymonFromSlot({ mon: 'zurumon' }), null, 'baby cannot be copied');
  eq(C.makeCopymonFromSlot({ mon: 'agumon', dead: true }), null, 'dead cannot be copied');
  let r = C.addCopymon(s, C.copymonOf('agumon'));
  eq(r.slot, 0, 'first fills slot 0');
  r = C.addCopymon(s, C.copymonOf('gabumon'));
  eq(r.slot, 1, 'second fills slot 1');
  r = C.addCopymon(s, C.copymonOf('patamon'));
  ok(!r.ok && r.needsOverwrite, '3rd needs overwrite');
  eq(s.copymon[0].mon + ',' + s.copymon[1].mon, 'agumon,gabumon', 'stock unchanged');
  r = C.addCopymon(s, C.copymonOf('patamon'), 1);
  ok(r.ok && r.overwrote, 'overwrite slot 2');
  eq(s.copymon[1].mon, 'patamon', 'slot 2 replaced');
  eq(s.copymon.length, 2, 'max 2');
  r = Engine.dm20CopyPet(s, 0, 0);
  ok(r.ok && s.copymon[0].mon === 'zubamon', 'Album COPY: own pet copied');
  s.lastLinkFoe = { mon: 'greymon' };
  r = Engine.dm20CopyLink(s, 1);
  ok(r.ok && s.copymon[1].mon === 'greymon' && s.copymon[1].from === 'link', 'Copymon received via link');
  const opts = Engine.dm20TagOptions(s);
  eq(opts.map((o) => o.label).join(','), 'COPY1,COPY2', 'Tag options: the two Copymon');
  const fin = Engine.dm20ColoFinish(s, 'tag', 1, 'win', opts[1]);
  eq(s.record.tagWins, 1, 'Tag battle with a Copymon records T');
  ok(fin && fin.jogress === null, 'not a Jogress pair');
}

console.log('5) Jogress');
{
  const pairs = C.jogressPairs();
  ok(pairs.length >= 5, 'pairs configured');
  pairs.forEach((j) => ok(M[j.a] && M[j.b] && M[j.to] && SP[j.to] && C.findJogressResult(j.a, j.b).to === j.to && C.findJogressResult(j.b, j.a).to === j.to, j.a + ' + ' + j.b + ' -> ' + j.to));
  eq(C.findJogressResult('agumon', 'gabumon'), null, 'non pair -> null');

  // two live pets
  const s = two('slayerdramon', 'breakdramon');
  const opts = Engine.dm20TagOptions(s);
  eq(opts[0] && opts[0].type, 'pet', 'partner option: the other pet');
  let fin;
  for (let i = 0; i < 4; i++) fin = Engine.dm20ColoFinish(s, 'tag', 1, i % 2 ? 'win' : 'loss', opts[0]);
  ok(fin.jogress === null, '4 Tag battles: no Jogress yet');
  eq(fin.jogressCount, 4, 'count 4');
  fin = Engine.dm20ColoFinish(s, 'tag', 1, 'win', opts[0]);
  ok(fin.jogress && fin.jogress.mode === 'pair' && fin.jogress.to === 'examon', '5th Tag battle triggers Jogress');
  const jr = Engine.dm20ApplyJogress(s, fin.jogress);
  ok(jr.ok, 'Jogress applied');
  eq(Slots.slot(s, 0).mon, 'examon', 'slots[0] became Examon');
  eq(s.slots[1], null, 'slots[1] emptied');
  ok(s.album.indexOf('examon') >= 0, 'Examon in album');
  eq(s.activeView, 'left', 'view back to left');
  ok(!Engine.dm20HasTwo(s) && Engine.dm20SecondSlotFree(s), 'slot 2 free for a new egg');
  eq(C.jogressCount(s, 'slayerdramon', 'breakdramon'), 0, 'pair count reset');
  const h = Engine.dm20HatchSecond(s, null, 'zuba');
  ok(h.ok, 'new egg hatches in slot 2 after Jogress');

  // live pet + Copymon (NHOKO Ver.20th: consumed Copymon disappears from stock)
  const t = mk('corona', 'apollomon');
  C.addCopymon(t, C.copymonOf('dianamon', { strength: 4 }));
  C.addCopymon(t, C.copymonOf('wargreymon', { strength: 3 }));
  const o2 = Engine.dm20TagOptions(t);
  eq(o2[0].type, 'copymon', 'Copymon partner offered');
  let f2;
  for (let i = 0; i < 5; i++) f2 = Engine.dm20ColoFinish(t, 'tag', 1, 'win', o2[0]);
  ok(f2.jogress && f2.jogress.mode === 'copymon' && f2.jogress.to === 'gracenovamon', 'live + Copymon ready after 5');
  const j2 = Engine.dm20ApplyJogress(t, f2.jogress);
  ok(j2.ok, 'applied');
  eq(t.mon, 'gracenovamon', 'live pet evolved');
  ok(t.album.indexOf('gracenovamon') >= 0, 'GraceNovamon registered');
  eq(t.copymon.length, 2, 'copymon stock keeps 2 slots');
  eq(t.copymon[0], null, 'consumed Copymon removed from stock');
  eq(t.copymon[1] && t.copymon[1].mon, 'wargreymon', 'other Copymon slot untouched');

  // pure applyJogress with a stub host
  const st = { album: [], jogressPairs: { 'a+b': 5 } };
  const calls = [];
  C.applyJogress(st, { mode: 'pair', to: 'omegamon', key: 'a+b' }, { evolve: (i, to) => calls.push('e' + i + to), clearSlot: (i) => calls.push('c' + i) });
  eq(calls.join(','), 'e0omegamon,c1', 'pure pair Jogress: evolve slot 0, clear slot 1');
}

console.log('6) Eggs stay unlocked; v223 save hydrates');
{
  const DM20 = Devices.DM20_EGGS;
  Object.keys(DM20).forEach((k) => ok(!Devices.isEggEnabled || Devices.isEggEnabled(k), k + ' selectable'));
  for (let v = 1; v <= 5; v++) ok(!Devices.isEggEnabled || Devices.isEggEnabled(String(v)), 'Ver.' + v + ' selectable');
  const ui = R('js/ui.js');
  ok(!/winsToUnlock|unlockEgg|eggLocked\(/.test(ui), 'no egg lock code');
  // v223-style schema 2 save without Phase 2C fields
  const s = two('agumon', 'gabumon');
  ['colosseum', 'record', 'copymon', 'jogressPairs'].forEach((k) => delete s[k]);
  delete s.tamerName;
  const snap = JSON.stringify(s.slots);
  const loaded = JSON.parse(JSON.stringify(s));
  Engine.migrateState(loaded);
  eq(loaded.colosseum.singleRound, 1, 'colosseum default');
  eq(loaded.record.tagBattles, 0, 'record default');
  eq(JSON.stringify(loaded.copymon), '[null,null]', 'copymon default');
  eq(loaded.tamerName, 'DM20', 'tamer default');
  eq(Slots.slot(loaded, 0).mon + ',' + Slots.slot(loaded, 1).mon, 'agumon,gabumon', 'pets kept');
  eq(JSON.stringify(JSON.parse(snap).map((p) => p && p.mon)), JSON.stringify(loaded.slots.map((p) => p && p.mon)), 'slots intact');
  const again = JSON.stringify(loaded);
  Engine.migrateState(loaded);
  eq(JSON.stringify(loaded), again, 'migration idempotent');
}

console.log('7) Wiring');
{
  const html = R('index.html'), sw = R('sw.js'), ui = R('js/ui.js'), d20 = R('js/devices/dm20/ui.js');
  ok(html.indexOf('./js/devices/dm20/colosseum.js') > 0 && html.indexOf('./js/devices/dm20/colosseum.js') < html.indexOf('./js/engine.js'), 'colosseum.js loads before engine.js');
  ok(sw.indexOf("'./js/devices/dm20/colosseum.js'") > 0, 'colosseum.js precached');
  ok(/function openDm20Colosseum\(\)[\s\S]*?view = 'dm20Colo'/.test(ui), 'COLOSSEUM opens the Single / Tag -> Start / Continue flow');
  ok(/\['CONT', 'START'\]/.test(ui), 'Start / Continue menu');
  ok(/H\.colo && H\.colo\.foe/.test(d20) && /H\.coloDone\(fought\.result\)/.test(d20), 'fight uses round foe and reports back');
  ok(/dm20ApplyJogress\(state, info\)/.test(ui), 'Jogress applied after the fight replay');
  const es5 = (src) => !/\b(let|const)\s|=>|`/.test(src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, ''));
  ok(es5(R('js/devices/dm20/colosseum.js')), 'colosseum.js is ES5');
  const eng = R('js/engine.js');
  const sect = eng.slice(eng.indexOf('v224 DM20 Phase 2C: Colosseum, Copymon, Jogress'), eng.indexOf('root.Engine = {'));
  ok(sect.length > 500 && es5(sect), 'engine.js Phase 2C section is ES5');
  const us = ui.slice(ui.indexOf('v224 DM20 Phase 2C, Colosseum'), ui.indexOf('function fillJogress()'));
  ok(us.length > 1000 && es5(us), 'ui.js Phase 2C section is ES5');
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);

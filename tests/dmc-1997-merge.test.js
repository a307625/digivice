#!/usr/bin/env node
'use strict';
/**
 * Digital Monster Color extras merged separately onto 1997 Ver.1–5.
 * Original 1997 routes keep their own conditions. Color extras use official
 * Color conditions and are checked first when they are stricter.
 * DM20 stays 20th-only. 1997 Perfect / care rules are unchanged.
 */
const data = require('../js/evolution-data.js');
const evo = require('../js/evolution.js');
global.EvolutionData = data;
global.Evolution = evo;
const Engine = require('../js/engine.js');

let passed = 0, failed = 0;
function ok(cond, msg) {
  if (cond) passed++;
  else { failed++; console.log('  FAIL  ' + msg); }
}

console.log('DMC extras on 1997 Ver.1–5');

const extras = {
  1: ['shinmonzaemon'],
  2: ['ebemon'],
  3: ['chimairamon', 'gokumon', 'bancholeomon'],
  4: ['darkdramon', 'bloomlordmon', 'gankoomon'],
  5: ['raidenmon', 'gaioumon'],
};
for (const [v, ids] of Object.entries(extras)) {
  ids.forEach((id) => {
    ok(data.MONSTERS[id] && Number(data.MONSTERS[id].version) === Number(v), `Ver.${v} has ${id}`);
  });
}

function stats(extra) {
  return Object.assign({
    timeInStage: 99999, battles: 15, wins: 15, winRate: 1,
    stageBattles: 15, stageWins: 15, lifeWinRate: 1,
    perfectEligible: true
  }, extra);
}
function hit(from, extra) {
  return evo.resolveEvolution(data, from, stats(extra));
}

ok(hit('monzaemon', { calls: 0, family: 'dm1997' }).to === 'shinmonzaemon', '1997 Ver.1 Monzaemon → ShinMonzaemon');
ok(hit('monzaemon', { calls: 2, family: 'dm1997' }).stayed, '1997 Monzaemon 2 CM stays (Color needs 0–1)');
ok(hit('monzaemon', { calls: 0, family: 'dm1997', stageBattles: 14 }).stayed, '1997 Monzaemon 14 battles stays');
ok(hit('monzaemon', { calls: 0, family: 'dm1997', lifeWinRate: 0.79 }).stayed, '1997 Monzaemon 79% WR stays');
ok(hit('vademon', { calls: 1, family: 'dm1997' }).to === 'ebemon', '1997 Ver.2 Vademon → Ebemon');
ok(hit('giromon', { calls: 1, family: 'dm1997' }).to === 'gokumon', '1997 Ver.3 Giromon → Gokumon');
ok(hit('piccolomon', { calls: 0, family: 'dm1997' }).to === 'bloomlordmon', '1997 Ver.4 Piccolomon → BloomLordmon');
ok(hit('nanomon', { calls: 0, family: 'dm1997' }).to === 'raidenmon', '1997 Ver.5 Nanomon → Raidenmon');
ok(hit('chimairamon', { calls: 0, family: 'dm1997' }).to === 'bancholeomon', '1997 Chimairamon → BanchoLeomon');

ok(hit('unimon', { train: 0, family: 'dm1997' }).to === 'andromon', '1997 Unimon Perfect still goes Andromon when train is low');
ok(hit('unimon', { train: 32, family: 'dm1997' }).to === 'chimairamon', '1997 Unimon Color gate → Chimairamon');
ok(hit('unimon', { train: 32, family: 'dm1997', lifeWinRate: 0.5 }).to === 'andromon', '1997 Unimon 32 train but WR under 80% stays Andromon');
ok(hit('unimon', { train: 31, family: 'dm1997' }).to === 'andromon', '1997 Unimon 31 train stays Andromon');
ok(hit('sukamon', { train: 40, family: 'dm1997' }).to === 'chimairamon', '1997 Sukamon Color gate → Chimairamon');
ok(hit('sukamon', { train: 40, family: 'dm1997', stageBattles: 10 }).to === 'etemon', '1997 Sukamon 40 train but under 15 form battles stays Etemon');
ok(hit('unimon', { train: 40, family: 'dm20' }).to === 'andromon', 'DM20 Unimon stays Andromon');

ok(hit('etemon', { calls: 0, family: 'dm1997' }).to === 'bancholeomon', '1997 Etemon Color gate → BanchoLeomon');
ok(hit('etemon', { calls: 1, family: 'dm1997' }).to === 'bancholeomon', '1997 Etemon 1 CM Color gate → BanchoLeomon');
ok(hit('etemon', { calls: 2, family: 'dm1997' }).to === 'kingetemon', '1997 Etemon 2 CM still → KingEtemon');
ok(hit('etemon', { calls: 0, family: 'dm1997', stageBattles: 8, lifeWinRate: 1 }).to === 'kingetemon', '1997 Etemon 0 CM but under 15 form battles → KingEtemon');
ok(hit('etemon', { calls: 0, family: 'dm1997', lifeWinRate: 0.7 }).to === 'kingetemon', '1997 Etemon 0 CM but WR under 80% → KingEtemon');
ok(hit('etemon', { calls: 3, family: 'dm1997' }).stayed, '1997 Etemon 3 CM stays');
ok(hit('etemon', { calls: 0, family: 'dm20' }).to === 'kingetemon', 'DM20 Etemon → KingEtemon');
ok(hit('megadramon', { calls: 1, family: 'dm1997' }).to === 'darkdramon', '1997 Megadramon Color gate → Darkdramon');
ok(hit('megadramon', { calls: 2, family: 'dm1997' }).to === 'aegisdramon', '1997 Megadramon 2 CM still → Aegisdramon');
ok(hit('digitamamon', { calls: 0, family: 'dm1997' }).to === 'gankoomon', '1997 Digitamamon Color gate → Gankoomon');
ok(hit('digitamamon', { calls: 2, family: 'dm1997' }).to === 'titamon', '1997 Digitamamon 2 CM still → Titamon');
ok(hit('extyranomon', { calls: 0, family: 'dm1997' }).to === 'gaioumon', '1997 ExTyranomon Color gate → Gaioumon');
ok(hit('extyranomon', { calls: 2, family: 'dm1997' }).to === 'pinochimon', '1997 ExTyranomon 2 CM still → Pinochimon');

function readyMega(ver, id) {
  const s = Engine.defaultState(ver);
  s.mon = id;
  Engine.applySpeciesCare(s, { setWeight: true });
  s.clockInitialized = true;
  s.calls = 0;
  s.awakeInStage = 48 * 3600;
  s.gameTime = 48 * 3600;
  s.stageEnteredGame = 0;
  s.megaChecked = false;
  s.battles = 15; s.wins = 15;
  s.stageWins = 15; s.stageLosses = 0;
  s.lifeBattles = 15; s.lifeWins = 15;
  return s;
}

{
  const s = readyMega(1, 'monzaemon');
  const ev = Engine.tryEvolve(s, () => 0);
  ok(ev && s.mon === 'shinmonzaemon', 'engine 1997 Monzaemon evolves to ShinMonzaemon');
}
{
  const s = Engine.defaultState(1, 'zuba');
  s.mon = 'monzaemon';
  Engine.applySpeciesCare(s, { setWeight: true });
  s.calls = 0; s.awakeInStage = 48 * 3600; s.gameTime = 200 * 3600; s.stageEnteredGame = 0;
  s.clockInitialized = true; s.megaChecked = false;
  s.evoDueAt = 104 * 60;
  s.stageWins = 15; s.stageLosses = 0; s.lifeBattles = 15; s.lifeWins = 15;
  const ev = Engine.tryEvolve(s, () => 0);
  ok(!ev && s.mon === 'monzaemon', 'DM20 Monzaemon still has no Mega');
}
{
  const s = Engine.defaultState(3);
  s.mon = 'unimon';
  Engine.applySpeciesCare(s, { setWeight: true });
  s.calls = 0; s.train = 32; s.battles = 15; s.wins = 15; s.winScore = 15;
  s.stageWins = 15; s.stageLosses = 0; s.lifeBattles = 15; s.lifeWins = 15;
  s.perfectQualified = true; s.perfectRolledThisStage = true;
  s.gameTime = 200 * 3600; s.stageEnteredGame = 0; s.evoDueAt = 120 * 60;
  s.clockInitialized = true;
  const ev = Engine.tryEvolve(s, () => 0);
  ok(ev && s.mon === 'chimairamon', 'engine 1997 Unimon Color gate evolves to Chimairamon');
}
{
  const s = Engine.defaultState(3);
  s.mon = 'unimon';
  Engine.applySpeciesCare(s, { setWeight: true });
  s.calls = 0; s.train = 20; s.battles = 15; s.wins = 15; s.winScore = 15;
  s.stageWins = 15; s.stageLosses = 0; s.lifeBattles = 15; s.lifeWins = 15;
  s.perfectQualified = true; s.perfectRolledThisStage = true;
  s.gameTime = 200 * 3600; s.stageEnteredGame = 0; s.evoDueAt = 120 * 60;
  s.clockInitialized = true;
  const ev = Engine.tryEvolve(s, () => 0);
  ok(ev && s.mon === 'andromon', 'engine 1997 Unimon Perfect with 20 train still Andromon');
}
{
  const s = readyMega(3, 'etemon');
  const ev = Engine.tryEvolve(s, () => 0);
  ok(ev && s.mon === 'bancholeomon', 'engine 1997 Etemon Color gate evolves to BanchoLeomon');
}
{
  const s = readyMega(3, 'etemon');
  s.calls = 2;
  const ev = Engine.tryEvolve(s, () => 0);
  ok(ev && s.mon === 'kingetemon', 'engine 1997 Etemon 2 CM still KingEtemon');
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);

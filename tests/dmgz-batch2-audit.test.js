'use strict';
const D = require('../js/devices/dmc-godzilla/data.js');
const E = require('../js/devices/dmc-godzilla/engine.js');
const UI = require('../js/devices/dmc-godzilla/ui.js');

global.DmgzData = D;
global.DmgzEngine = E;

let passed = 0, failed = 0;
function ok(cond, msg) { if (cond) passed++; else { failed++; console.error('FAIL:', msg); } }
function eq(a, b, msg) { ok(JSON.stringify(a) === JSON.stringify(b), msg + ' (got ' + JSON.stringify(a) + ', expected ' + JSON.stringify(b) + ')'); }

// 1. Quest DP (-1) and Weight (-6g) charged ONCE per stage attempt (Bandai p.14, nhoko)
{
  const st = E.defaultState('dmgz_egg_black');
  E.enterForm(st, 'dmgz_agumon', false);
  st.dp = 30;
  st.weight = 35; // Agumon minWt = 20
  let n = 0;
  E.resolveBattle(st, { mon: 'dmgz_agumon', attr: 'Vaccine', power: 10 }, { chargeCost: true, rng: () => (n++ < 5 ? 0.01 : 0.99) });
  eq(st.dp, 29, 'Quest round 1 deducts 1 DP');
  eq(st.weight, 29, 'Quest round 1 deducts 6g weight');
  n = 0;
  E.resolveBattle(st, { mon: 'dmgz_agumon', attr: 'Vaccine', power: 10 }, { chargeCost: false, rng: () => (n++ < 5 ? 0.01 : 0.99) });
  eq(st.dp, 29, 'Quest round 2 does NOT double-charge DP (Bandai p.14)');
  eq(st.weight, 29, 'Quest round 2 does NOT double-charge weight');
}

// 2. Link Battle Weight (-4g) floors at m.minWt
{
  const st = E.defaultState('dmgz_egg_black');
  E.enterForm(st, 'dmgz_agumon', false);
  const minW = D.monster('dmgz_agumon').minWt;
  st.weight = minW + 2;
  st.dp = 30;
  let n = 0;
  E.resolveLinkBattle(st, { mon: 'dmgz_agumon', attr: 'Vaccine', power: 10 }, { rng: () => (n++ === 0 ? 0.01 : 0.99) });
  eq(st.weight, minW, 'Link battle weight floors at species minWt (' + minW + ')');
}

// 3. Quest Area unlock gating (Bandai p.14: next stage hidden until previous BOSS cleared)
{
  const st = E.defaultState('dmgz_egg_black');
  E.enterForm(st, 'dmgz_agumon', false);
  eq(E.unlockedQuestAreas(st).map(a => a.id), ['area1'], 'Fresh save only unlocks Area 1');
  E.completeQuestArea(st, 'area1');
  eq(E.unlockedQuestAreas(st).map(a => a.id), ['area1', 'area2'], 'Clearing Area 1 unlocks Area 2');
  for (let i = 2; i <= 9; i++) E.completeQuestArea(st, 'area' + i);
  eq(E.unlockedQuestAreas(st).length, 10, 'Clearing Area 1..9 unlocks all 10 areas including Area F');
  eq(E.unlockedQuestAreas(st)[9].id, 'areaF', '10th unlocked area is areaF');
}

console.log('Batch 2 audit test: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);

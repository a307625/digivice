'use strict';
const path = require('path');
const assert = require('assert');

const ROOT = path.resolve(__dirname, '..');
global.VpetItems = { ITEMS: {} };
const Evo = require(path.join(ROOT, 'js/evolution-data.js'));
const Atk = require(path.join(ROOT, 'js/attack-dots.js'));

let passed = 0;
function ok(cond, msg) {
  assert.ok(cond, msg);
  passed++;
}
function eq(a, b, msg) {
  assert.strictEqual(a, b, `${msg} (got ${a}, expected ${b})`);
  passed++;
}

// 1. Every single non-egg species in EvolutionData (130 raisable DM20 Digimon) has a valid DM20 attack dot
const nonEggs = Object.keys(Evo.MONSTERS).filter(k => Evo.MONSTERS[k].stage !== 'egg');
eq(nonEggs.length, 132, '132 raisable DM20 Digimon in EvolutionData (incl. greymon_anime & garurumon_anime)');
for (const id of nonEggs) {
  const strong = Atk.itemFor(id, 'dm20');
  const weak = Atk.itemFor(id, 'dm20', 'weak');
  ok(strong && global.VpetItems.ITEMS[strong], `${id} strong DM20 item registered (${strong})`);
  ok(weak && global.VpetItems.ITEMS[weak], `${id} weak DM20 item registered (${weak})`);
}

// 2. Spot-check key DM20 corrections vs 1997 / Pendulum
eq(Atk.itemFor('agumon', 'dm20'), 'atk_fire', 'Agumon DM20 strong = fire');
eq(Atk.itemFor('agumon', 'dm20', 'weak'), 'atk_fang', 'Agumon DM20 weak = fang');
eq(Atk.itemFor('greymon', 'dm20', 'weak'), 'atk_horn', 'Ver.1 Greymon DM20 weak = horn');
eq(Atk.itemFor('greymon_anime', 'dm20'), 'atk_flame', 'Taichi Greymon DM20 strong = flame');
eq(Atk.itemFor('greymon_anime', 'dm20', 'weak'), 'atk_hari', 'Taichi Greymon DM20 weak = hari');
eq(Atk.itemFor('garurumon', 'dm20', 'weak'), 'atk_hari', 'Ver.2 Garurumon DM20 weak = hari');
eq(Atk.itemFor('garurumon_anime', 'dm20'), 'atk_flame', 'Yamato Garurumon DM20 strong = flame');
eq(Atk.itemFor('garurumon_anime', 'dm20', 'weak'), 'atk_fang', 'Yamato Garurumon DM20 weak = fang');
eq(Atk.itemFor('monzaemon', 'dm1997'), 'atk_heart', 'Monzaemon 1997 = heart (preserved)');
eq(Atk.itemFor('monzaemon', 'dm20'), 'atk_heart3', 'Monzaemon DM20 strong = heart3');
eq(Atk.itemFor('monzaemon', 'dm20', 'weak'), 'atk_punch', 'Monzaemon DM20 weak = punch');
eq(Atk.itemFor('whamon', 'dm1997'), 'atk_hari', 'Whamon 1997 = hari (preserved)');
eq(Atk.itemFor('whamon', 'dm20'), 'atk_nami', 'Whamon DM20 strong = nami');
eq(Atk.itemFor('whamon', 'dm20', 'weak'), 'atk_hari', 'Whamon DM20 weak = hari');
eq(Atk.itemFor('skullgreymon', 'dm1997'), 'atk_missile', 'SkullGreymon 1997 = missile (preserved)');
eq(Atk.itemFor('skullgreymon', 'dm20'), 'atk_missile2', 'SkullGreymon DM20 strong = missile2');
eq(Atk.itemFor('skullgreymon', 'dm20', 'weak'), 'atk_missile', 'SkullGreymon DM20 weak = missile');
eq(Atk.itemFor('blitzgreymon', 'dm20'), 'atk_toge', 'BlitzGreymon DM20 strong = toge');
eq(Atk.itemFor('blitzgreymon', 'dm20', 'weak'), 'atk_thunder', 'BlitzGreymon DM20 weak = thunder');
eq(Atk.itemFor('banchomamemon', 'dm20'), 'atk_prog', 'BanchoMamemon DM20 strong = prog');
eq(Atk.itemFor('banchomamemon', 'dm20', 'weak'), 'atk_shock', 'BanchoMamemon DM20 weak = shock');
eq(Atk.itemFor('mugendramon', 'pendulum'), 'atk_blast', 'Mugendramon Pendulum = blast (preserved)');
eq(Atk.itemFor('mugendramon', 'dm20'), 'atk_prog', 'Mugendramon DM20 strong = prog');
eq(Atk.itemFor('mugendramon', 'dm20', 'weak'), 'atk_horn', 'Mugendramon DM20 weak = horn');
eq(Atk.itemFor('pinochimon', 'pendulum'), 'atk_hammer', 'Pinochimon Pendulum = hammer (preserved)');
eq(Atk.itemFor('pinochimon', 'dm20'), 'atk_flower2', 'Pinochimon DM20 strong = flower2');
eq(Atk.itemFor('pinochimon', 'dm20', 'weak'), 'atk_onpu2', 'Pinochimon DM20 weak = onpu2');
eq(Atk.itemFor('wargreymon', 'pendulum'), 'atk_gaia', 'WarGreymon Pendulum = gaia (preserved)');
eq(Atk.itemFor('wargreymon', 'dm20'), 'atk_b-pearl', 'WarGreymon DM20 strong = b-pearl');
eq(Atk.itemFor('wargreymon', 'dm20', 'weak'), 'atk_fang', 'WarGreymon DM20 weak = fang');
eq(Atk.itemFor('metalgarurumon', 'pendulum'), 'atk_flame2', 'MetalGarurumon Pendulum = flame2 (preserved)');
eq(Atk.itemFor('metalgarurumon', 'dm20'), 'atk_fire4', 'MetalGarurumon DM20 strong = fire4');
eq(Atk.itemFor('metalgarurumon', 'dm20', 'weak'), 'atk_horn', 'MetalGarurumon DM20 weak = horn');
eq(Atk.itemFor('omegamon', 'pendulum'), 'atk_slash-o', 'Omegamon Pendulum = slash-o (preserved)');
eq(Atk.itemFor('omegamon', 'dm20'), 'atk_slash3', 'Omegamon DM20 strong = slash3');
eq(Atk.itemFor('omegamon', 'dm20', 'weak'), 'atk_flame2', 'Omegamon DM20 weak = flame2');
eq(Atk.itemFor('omegamon_alters', 'dm20'), 'atk_flame2', 'Omegamon Alter-S DM20 strong = flame2');
eq(Atk.itemFor('omegamon_alters', 'dm20', 'weak'), 'atk_slash3', 'Omegamon Alter-S DM20 weak = slash3');
eq(Atk.itemFor('examon', 'dm20'), 'atk_prog', 'Examon DM20 strong = prog');
eq(Atk.itemFor('examon', 'dm20', 'weak'), 'atk_slash3', 'Examon DM20 weak = slash3');
eq(Atk.itemFor('lasttyranomon', 'dm20'), 'atk_flame', 'RustTyranomon DM20 strong = flame');
eq(Atk.itemFor('lasttyranomon', 'dm20', 'weak'), 'atk_shock', 'RustTyranomon DM20 weak = shock');
eq(Atk.itemFor('gracenovamon', 'dm20'), 'atk_fire4', 'GraceNovamon DM20 strong = fire4');
eq(Atk.itemFor('gracenovamon', 'dm20', 'weak'), 'atk_toge', 'GraceNovamon DM20 weak = toge');
eq(Atk.itemFor('coredramon_blue', 'dm20'), 'atk_flame2', 'Coredramon Blue DM20 strong = flame2');
eq(Atk.itemFor('coredramon_blue', 'dm20', 'weak'), 'atk_shot', 'Coredramon Blue DM20 weak = shot');
eq(Atk.itemFor('alphamon', 'dm20'), 'atk_hari', 'Alphamon DM20 strong = hari');
eq(Atk.itemFor('alphamon', 'dm20', 'weak'), 'atk_tama', 'Alphamon DM20 weak = tama');
eq(Atk.itemFor('jesmon', 'dm20'), 'atk_slash3', 'Jesmon DM20 strong = slash3');
eq(Atk.itemFor('jesmon', 'dm20', 'weak'), 'atk_virus', 'Jesmon DM20 weak = virus');
eq(Atk.itemFor('durandamon', 'dm20'), 'atk_blade', 'Durandamon DM20 strong = blade');
eq(Atk.itemFor('durandamon', 'dm20', 'weak'), 'atk_slash', 'Durandamon DM20 weak = slash');
eq(Atk.itemFor('rasielmon', 'dm20'), 'atk_tama', 'Rasielmon DM20 strong = tama');
eq(Atk.itemFor('rasielmon', 'dm20', 'weak'), 'atk_star', 'Rasielmon DM20 weak = star');

// 3. All 20 enemy-only Colosseum bosses also have valid DM20 attack dots
const bosses = [
  'gankoomon', 'magnamon', 'dukemon', 'sleipmon', 'duftmon', 'dynasmon',
  'lordknightmon', 'craniummon', 'ulforcevdramon', 'imperialdramon_pm',
  'murmukusmon', 'deathmon', 'leviamon', 'barbamon', 'lilithmon',
  'beelzebumon', 'belialvamdemon', 'belphemon_rm', 'demon', 'lucemon_fm'
];
for (const id of bosses) {
  const s = Atk.itemFor(id, 'dm20');
  const w = Atk.itemFor(id, 'dm20', 'weak');
  ok(s && global.VpetItems.ITEMS[s], `Colosseum boss ${id} strong (${s})`);
  ok(w && global.VpetItems.ITEMS[w], `Colosseum boss ${id} weak (${w})`);
}

// 4. Verify 25th Anniversary Digital Monster COLOR sprites (44/45 DM20 dots + 87 total)
const CHARS = '0123456789abcdefghijklmnopqrstuvwxyz';
const dm20Used = new Set();
for (const [id, rec] of Object.entries(Atk.BY)) {
  if (rec.dm20) dm20Used.add(rec.dm20);
  if (rec.dm20Weak) dm20Used.add(rec.dm20Weak);
}
let dm20Colored = 0;
for (const dot of dm20Used) {
  const it = global.VpetItems.ITEMS['atk_' + dot];
  ok(it && it.w === 8 && it.h === 8, `DM20 dot ${dot} registered as 8x8`);
  if (dot !== 'shot') {
    eq(it.src, 'official-dmc-color', `DM20 dot ${dot} uses official DMC color sprite`);
    dm20Colored++;
  }
  const rows = it.frames.idle0;
  eq(rows.length, 8, `DM20 dot ${dot} has 8 rows`);
  for (const r of rows) {
    eq(r.length, 8, `DM20 dot ${dot} row len 8`);
    for (const ch of r) {
      const idx = CHARS.indexOf(ch);
      ok(idx >= 0 && idx < it.pal.length, `DM20 dot ${dot} palette index '${ch}' in range`);
    }
  }
}
eq(dm20Colored, 43, '43 of 44 DM20 attack dots use official DMC color sprites (only shot has no color counterpart)');

let totalColored = 0;
for (const dot of Object.keys(Atk.DOTS)) {
  const it = global.VpetItems.ITEMS['atk_' + dot];
  if (it && it.src === 'official-dmc-color') {
    totalColored++;
    for (const c of it.pal) {
      ok(/^#[0-9a-f]{8}$/i.test(c), `dot ${dot} valid RGBA hex ${c}`);
    }
  }
}
eq(totalColored, 87, '87 total attack dots have official DMC color sprites');

console.log(`DM20 attack dots test: ${passed} passed, 0 failed`);


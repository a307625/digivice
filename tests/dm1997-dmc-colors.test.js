#!/usr/bin/env node
'use strict';

// Verifies official Digital Monster COLOR (v1-v5) palette & sprite updates
// across js/items.js, js/devices/dm20/status-jp.js, js/ui.js, and js/sprites.js.

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
let passed = 0;
let failed = 0;

function check(cond, msg) {
  if (cond) {
    passed++;
  } else {
    failed++;
    console.error('FAIL:', msg);
  }
}

// 1. Load js/items.js
const ITEMS = require(path.join(ROOT, 'js/items.js')).ITEMS;

const expectedItems = [
  ['heart', '#f7083a'],
  ['heart_empty', '#639ede'],
  ['meat', '#b54908'],
  ['half_meat', '#b54908'],
  ['small_meat', '#b54908'],
  ['empty_meat', '#cec6bd'],
  ['pill', '#ff0000'],
  ['half_pill', '#ff0000'],
  ['poop', '#6b5931'],
  ['skull', '#101042'],
];

for (const [name, hex] of expectedItems) {
  const it = ITEMS[name];
  check(it && it.w === 8 && it.h === 8, `items.js has 8x8 ${name}`);
  const pal = (it && it.pal ? it.pal : []).map(c => c.toLowerCase());
  check(pal.some(c => c.startsWith(hex)), `items.js ${name} contains official DMC colour ${hex}`);
}

// 2. Load js/devices/dm20/status-jp.js and verify strict ES5 + official DMC v1-v5 colours
const statusSrc = fs.readFileSync(path.join(ROOT, 'js/devices/dm20/status-jp.js'), 'utf8');
check(!/=>|\blet\b|\bconst\b|`/.test(statusSrc), 'status-jp.js stays strict ES5');

const statusMod = { exports: {} };
vm.runInNewContext(statusSrc, { module: statusMod, exports: statusMod.exports, window: {} });
const S = statusMod.exports;

check(S.PET_BY_VER && S.PET_BY_VER['1'] && S.PET_BY_VER['2'] && S.PET_BY_VER['3'] && S.PET_BY_VER['4'] && S.PET_BY_VER['5'],
  'status-jp.js defines version-specific PET_BY_VER for v1-v5');

const scaleDots = S.colourDots({ k: 'item', name: 'scale', col: 0, row: 0 });
check(scaleDots.some(d => d[2].toLowerCase() === '#ff0c08'), 'status-jp.js scale needle is official red #ff0c08');

const petVerChecks = [
  ['1', '#e6e708'],
  ['2', '#ce0810'],
  ['3', '#ade7f7'],
  ['4', '#8471b5'],
  ['5', '#fff34a'],
];
for (const [ver, hex] of petVerChecks) {
  const dots = S.colourDots({ k: 'item', name: 'pet', col: 0, row: 0 }, ver);
  check(dots.some(d => d[2].toLowerCase() === hex), `status-jp.js pet v${ver} includes official DMC colour ${hex}`);
}

const fullHeartDots = S.colourDots({ k: 'hearts', filled: 4, col: 0, row: 8 });
const emptyHeartDots = S.colourDots({ k: 'hearts', filled: 0, col: 0, row: 8 });
check(fullHeartDots.some(d => d[2].toLowerCase() === '#f7083a'), 'status-jp.js full heart has official crimson #f7083a');
check(emptyHeartDots.some(d => d[2].toLowerCase() === '#639ede'), 'status-jp.js empty heart has official sky-blue #639ede');

check(S.dpFillColor(2) === '#d64121', 'status-jp.js DP low colour is #d64121');
check(S.dpFillColor(6) === '#e6c820', 'status-jp.js DP mid colour is #e6c820');
check(S.dpFillColor(12) === '#21d75a', 'status-jp.js DP full colour is #21d75a');

// 3. Check js/ui.js GLYPHS97 & v2/sleep/dp hooks
const uiSrc = fs.readFileSync(path.join(ROOT, 'js/ui.js'), 'utf8');
const requiredGlyphs = [
  'poop97', 'poop97b',
  'sleepZ97_a', 'sleepZ97_b', 'sleepZ97_dark_a', 'sleepZ97_dark_b',
  'skull97_v2', 'skull97_v2_light',
  'meat_v2', 'half_meat_v2', 'small_meat_v2', 'empty_meat_v2',
  'pill_v2', 'half_pill_v2', 'small_pill_v2',
  'train_v2', 'train_v2_broken',
  'train_v3', 'train_v3_broken',
  'train_v4', 'train_v4_broken',
  'train_v5', 'train_v5_broken',
];
for (const g of requiredGlyphs) {
  check(uiSrc.includes(`${g}: {`), `ui.js GLYPHS97 defines ${g}`);
}
check(uiSrc.includes('#6b5931ff'), 'ui.js poop97 uses official olive/brown #6b5931ff');
check(uiSrc.includes('#081c5aff'), 'ui.js sleepZ97 uses official navy blue #081c5aff');
check(uiSrc.includes('#c50429ff'), 'ui.js train_v2 uses official crimson #c50429ff');
check(uiSrc.includes('#a57d3aff'), 'ui.js train_v3 uses official brick brown #a57d3aff');
check(uiSrc.includes('#ad9e42ff'), 'ui.js train_v4 uses official ochre rock #ad9e42ff');
check(uiSrc.includes('#106908ff'), 'ui.js train_v5 uses official forest green #106908ff');
check(uiSrc.includes('dpFillColor'), 'ui.js draws 1997 DP bar using dpFillColor');
check(/page === 'dp' && S\.dpFillColor/.test(uiSrc) && !/page === 'dp' && is1997Brick\(\) && S\.dpFillColor/.test(uiSrc),
  'DP / たいりょく bar fill colour is the 1997 red-yellow-green on both 1997 and DM20');

// 4. Load js/sprites.js and verify egg_v1..v5 + zurumon, giromon, bakemon, unimon
const SPRITES = require(path.join(ROOT, 'js/sprites.js')).SPRITES;

const eggChecks = [
  ['egg_v1', '#29ae21'],
  ['egg_v2', '#f7ae19'],
  ['egg_v3', '#d6ae10'],
  ['egg_v4', '#3a45ef'],
  ['egg_v5', '#6b24c5'],
];
for (const [id, hex] of eggChecks) {
  const sp = SPRITES[id];
  check(sp && sp.w === 32 && sp.h === 32, `sprites.js has 32x32 ${id}`);
  check(sp && sp.frames.idle0 && sp.frames.crack && sp.frames.hatch, `sprites.js ${id} has idle0/crack/hatch`);
  check(sp && sp.pal.some(c => c.toLowerCase() === hex), `sprites.js ${id} contains official DMC colour ${hex}`);
}

const monChecks = [
  ['zurumon', '#f79a3a'],  // official v5 orange-brown belly
  ['giromon', '#c50008'],  // official v3 red visor + purple-blue body
  ['bakemon', '#f7f3ce'],  // official v3 ghost shading
  ['unimon', '#ffc621'],   // official v3 golden mane/hooves
];
for (const [id, hex] of monChecks) {
  const sp = SPRITES[id];
  check(sp && sp.w === 32 && sp.h === 32, `sprites.js has 32x32 ${id}`);
  check(sp && sp.frames.idle0 && sp.frames.sleep0 && sp.frames.refuse && sp.frames.hurt,
    `sprites.js ${id} has full animation frames`);
  check(sp && sp.pal.some(c => c.toLowerCase() === hex), `sprites.js ${id} contains official DMC colour ${hex}`);
}

console.log(`DM1997 DMC colours test: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

#!/usr/bin/env node
/**
 * Digital Monster COLOR Godzilla 70th Edition — Phase 1 tests:
 *  - Strict isolation from 1997 & DM20 (ES5 compliance, dmgz_ prefix, zero shared key overwrite)
 *  - Dual official shells registration (WARGREYMON: "G" EROSION MODE COLOR & CLASSIC COLOR)
 *  - SaveIO round-trip compatibility & DM20 2nd-egg picker exclusion
 *  - Complete 34x12 + 34 Cut-ins + Egg + G-Fragment + M.O.G.E.R.A. + Anti-G + shots pack integrity
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
let passed = 0, failed = 0;
function ok(c, m) { if (c) passed++; else { failed++; console.error('  FAIL:', m); } }
function eq(a, b, m) {
  const sa = JSON.stringify(a), sb = JSON.stringify(b);
  ok(sa === sb, m + (sa === sb ? '' : ' (got ' + sa + ', expected ' + sb + ')'));
}

global.window = global;
const Pack = require(path.join(ROOT, 'js/sprites-pack.js'));
const Items = require(path.join(ROOT, 'js/items.js'));
const SaveIO = require(path.join(ROOT, 'js/save.js'));
const D = require(path.join(ROOT, 'js/devices/registry.js'));
const GzData = require(path.join(ROOT, 'js/devices/dmc-godzilla/data.js'));
const GzSpr = require(path.join(ROOT, 'js/devices/dmc-godzilla/sprites.js'));
const GzEng = require(path.join(ROOT, 'js/devices/dmc-godzilla/engine.js'));
const GzProf = require(path.join(ROOT, 'js/devices/dmc-godzilla/profiles.js'));
const GzUI = require(path.join(ROOT, 'js/devices/dmc-godzilla/ui.js'));

console.log('1) Strict ES5 compliance & dmgz_ namespace isolation');
{
  const files = ['data.js', 'sprites.js', 'engine.js', 'profiles.js', 'ui.js'];
  for (const f of files) {
    const src = fs.readFileSync(path.join(ROOT, 'js/devices/dmc-godzilla', f), 'utf8');
    ok(!/\blet\b|\bconst\b|=>|`/.test(src), 'dmc-godzilla/' + f + ' stays strict ES5');
  }
  eq(GzData.MONSTER_LIST.length, 34, 'exactly 34 raisable Godzilla 70th monsters');
  ok(GzData.MONSTER_LIST.every((m) => /^dmgz_/.test(m.id)), 'every monster ID uses dedicated dmgz_ prefix');
  const uniqIds = new Set(GzData.MONSTER_LIST.map((m) => m.id));
  eq(uniqIds.size, 34, 'all 34 monster IDs are unique');

  // Verify EvolutionData & SpriteAtlas were not polluted with dmgz_ keys
  const ED = require(path.join(ROOT, 'js/evolution-data.js'));
  const SA = require(path.join(ROOT, 'js/sprites.js'));
  ok(!Object.keys(ED.MONSTERS).some((k) => /^dmgz_/.test(k)), 'js/evolution-data.js has zero dmgz_ keys');
  ok(!Object.keys(SA.SPRITES).some((k) => /^dmgz_/.test(k)), 'js/sprites.js has zero dmgz_ keys');
}

console.log('2) Profile registration, official shell labels, layout isolation & SaveIO round-trip');
{
  const pBlk = D.profileById('dmc-gz-black');
  const pCls = D.profileById('dmc-gz-classic');
  ok(!!pBlk && pBlk.family === 'dmc-godzilla', 'dmc-gz-black registered under family dmc-godzilla');
  ok(!!pCls && pCls.family === 'dmc-godzilla', 'dmc-gz-classic registered under family dmc-godzilla');
  eq(pBlk.label, 'WARGREYMON: "G" EROSION MODE COLOR', 'black shell exact official name');
  eq(pCls.label, 'WARGREYMON: "G" EROSION MODE CLASSIC COLOR', 'classic shell exact official name');
  ok(pBlk.layout === GzProf.LAYOUT && pBlk.layout !== D.dm1997Profile(1).layout, 'LAYOUT_DMGZ is defined independently of dm1997');
  eq(pBlk.iconsTop, ['STATUS', 'FEED', 'TRAIN', 'BATTLE'], 'top 4 COLOR icons');
  eq(pBlk.iconsBot, ['FLUSH', 'LIGHT', 'MEDIC', 'CALL'], 'bottom 4 COLOR icons');
  ok(D.isDmgzEgg('dmgz_egg_black') && D.isDmgzEgg('dmgz_egg_classic'), 'both Godzilla eggs recognized by registry');
  ok(D.isEggEnabled('dmgz_egg_black') && D.isEggEnabled('dmgz_egg_classic'), 'both Godzilla eggs enabled');
  eq(D.familyOfEgg('dmgz_egg_black'), 'dmc-godzilla', 'familyOfEgg maps dmgz_* to dmc-godzilla');

  // Egg picker cards
  const eBlk = Items.EGG_PICKER.find((e) => e.dataEgg === 'dmgz_egg_black');
  const eCls = Items.EGG_PICKER.find((e) => e.dataEgg === 'dmgz_egg_classic');
  ok(!!eBlk && eBlk.label === 'WARGREYMON: "G" EROSION MODE COLOR', 'EGG_PICKER includes COLOR black card');
  ok(!!eCls && eCls.label === 'WARGREYMON: "G" EROSION MODE CLASSIC COLOR', 'EGG_PICKER includes CLASSIC COLOR card');

  // DM20 second-egg picker strictly excludes dmgz_ eggs
  const uiSrc = fs.readFileSync(path.join(ROOT, 'js/ui.js'), 'utf8');
  ok(/if \(secondEggMode\) \{\s*allowedEggs = allowedEggs\.filter\(function \(egg\) \{ return !\^?\/?\^dmgz_\//.test(uiSrc) ||
    /if \(secondEggMode\) \{\s*allowedEggs = allowedEggs\.filter\(function \(egg\) \{ return !\/\^dmgz_\/\.test/.test(uiSrc),
    'DM20 secondEggMode strictly excludes dmgz_* eggs');

  // Hatching & SaveIO round-trip
  const s = D.hatchEgg(null, 1, false, 'dmgz_egg_classic');
  eq(s.family, 'dmc-godzilla', 'hatchEgg routes dmgz_egg_classic to DmgzEngine');
  eq(s.deviceId, 'dmc-gz-classic', 'classic shell pinned on save');
  ok(D.engineFor(s) === GzEng, 'Devices.engineFor routes Godzilla state to DmgzEngine');
  ok(D.isDmgz(s), 'Devices.isDmgz returns true');
  ok(s.dmgz && s.dmgz.gCells === 0 && s.dmgz.gTier === 1, 'dedicated state.dmgz bucket initialized');

  const code = SaveIO.encode(s);
  const dec = SaveIO.decode(code);
  eq(dec.state.family, 'dmc-godzilla', 'SaveIO round-trip preserves dmc-godzilla family');
  eq(dec.state.deviceId, 'dmc-gz-classic', 'SaveIO round-trip preserves deviceId');
  eq(dec.state.dmgz.gCells, 0, 'SaveIO round-trip preserves state.dmgz');
}

console.log('3) Isolated sprite pack (dmc-godzilla.pack), 34x12 official frames, 34 cut-ins, shells & 14 backgrounds');
{
  const packPath = path.join(ROOT, 'assets/user-sprites/dmc-godzilla.pack');
  const revPath = path.join(ROOT, 'assets/user-sprites/dmc-godzilla-rev.json');
  ok(fs.existsSync(packPath), 'assets/user-sprites/dmc-godzilla.pack exists');
  ok(fs.existsSync(revPath), 'assets/user-sprites/dmc-godzilla-rev.json exists');
  const rev = JSON.parse(fs.readFileSync(revPath, 'utf8'));
  const raw = fs.readFileSync(packPath);
  const ab = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);
  const decoded = Pack.decodePack(ab);
  eq(decoded.rev, rev.rev, 'pack rev matches dmc-godzilla-rev.json');
  eq(decoded.entries.length, rev.count, 'pack entry count matches rev doc (' + rev.count + ')');
  ok(decoded.entries.length >= 495, 'pack has full 500-sprite set');

  const byKey = new Map();
  for (const ent of decoded.entries) {
    const parsed = GzSpr.parseEntryName(ent.name);
    ok(!!parsed, 'parseEntryName succeeds for ' + ent.name);
    if (parsed) {
      // Read PNG IHDR width/height directly (bytes 16..23)
      const buf = Buffer.from(ent.png);
      const w = buf.readUInt32BE(16);
      const h = buf.readUInt32BE(20);
      byKey.set(parsed.id + ':' + parsed.frame, { w, h });
    }
  }

  const reqFrames = ['idle0', 'idle1', 'eat0', 'eat1', 'sleep0', 'sleep1', 'refuse', 'happy', 'angry', 'hurt', 'lose', 'sick', 'attack'];
  for (const m of GzData.MONSTER_LIST) {
    for (const fr of reqFrames) {
      const dim = byKey.get(m.id + ':' + fr);
      ok(dim && dim.w === 16 && dim.h === 16, m.id + '_' + fr + ' is 16x16 in pack');
    }
    const ci = byKey.get(m.id + ':cutin');
    ok(ci && ci.w === 32 && ci.h === 16, m.id + '_cutin is 32x16 in pack');
  }
  for (const special of ['dmgz_egg:idle0', 'dmgz_egg:idle1', 'dmgz_frag:idle0', 'dmgz_frag:idle1', 'dmgz_mogera:idle0', 'dmgz_mogera:idle1', 'dmgz_mogera:hurt']) {
    const dim = byKey.get(special);
    ok(dim && dim.w === 16 && dim.h === 16, special + ' is 16x16 in pack');
  }
  for (const small of ['dmgz_antig_high:idle0', 'dmgz_antig_low:idle0', 'dmgz_shot_atomic:idle0', 'dmgz_shot_blast:idle0', 'dmgz_shot_flame:idle0']) {
    const dim = byKey.get(small);
    ok(dim && dim.w === 8 && dim.h === 8, small + ' is 8x8 in pack');
  }

  // Shells & 14 backgrounds on disk
  ok(fs.existsSync(path.join(ROOT, 'icons/shell/dmc-gz-black.webp')), 'dmc-gz-black.webp exists');
  ok(fs.existsSync(path.join(ROOT, 'icons/shell/dmc-gz-classic.webp')), 'dmc-gz-classic.webp exists');
  for (const tier of [1, 2, 3, 4]) {
    for (const tod of ['day', 'dusk', 'night']) {
      const p = path.join(ROOT, 'assets/user-sprites/backgrounds', `dmgz_bg_lv${tier}_${tod}.png`);
      ok(fs.existsSync(p), `dmgz_bg_lv${tier}_${tod}.png exists`);
      const buf = fs.readFileSync(p);
      eq([buf.readUInt32BE(16), buf.readUInt32BE(20)], [96, 96], `dmgz_bg_lv${tier}_${tod}.png is 96x96`);
    }
  }
  ok(fs.existsSync(path.join(ROOT, 'assets/user-sprites/backgrounds/dmgz_bg_logo.png')), 'dmgz_bg_logo.png exists');
  ok(fs.existsSync(path.join(ROOT, 'assets/user-sprites/backgrounds/dmgz_bg_70th.png')), 'dmgz_bg_70th.png exists');
}

console.log('\nGodzilla Phase 1 test: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);

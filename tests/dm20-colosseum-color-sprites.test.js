#!/usr/bin/env node
/**
 * DM20 Colosseum Full-Color Sprite Regression Test (v336):
 *  - Verifies ALL 138 DM20 Colosseum roster species (Single R1-100 & Tag R1-100)
 *    have non-grayscale colored pixels (zero B/W-only monsters remain).
 *  - Verifies all 19 Royal Knight / Seven Great Demon Lord enemy bosses in
 *    js/sprites.js have multi-tone color palettes, #0a0a0a dark outline, valid
 *    base-36 indices, and non-grayscale colored pixels in idle0/idle1/attack/hurt.
 *  - Verifies 1997 / dmc-godzilla namespaces remain isolated and untouched.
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
const ED = require(path.join(ROOT, 'js/evolution-data.js'));
const SA = require(path.join(ROOT, 'js/sprites.js'));
const Pack = require(path.join(ROOT, 'js/sprites-pack.js'));
const Dm20Battle = require(path.join(ROOT, 'js/devices/dm20/battle.js'));
const Colo = require(path.join(ROOT, 'js/devices/dm20/colosseum.js'));

function isChromaticHex(hex) {
  if (!hex || typeof hex !== 'string' || hex === '#00000000' || hex.length < 7) return false;
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return Math.max(r, g, b) - Math.min(r, g, b) > 10;
}

const BOSSES_19 = [
  'imperialdramon_pm', 'dukemon', 'magnamon', 'dynasmon', 'lordknightmon',
  'ulforcevdramon', 'craniummon', 'sleipmon', 'duftmon',
  'lucemon_fm', 'leviamon', 'beelzebumon', 'lilithmon', 'belphemon_rm',
  'barbamon', 'demon', 'belialvamdemon', 'murmukusmon', 'deathmon'
];

console.log('1) All 19 Royal Knight / Seven Great Demon Lord bosses in js/sprites.js are full-color');
{
  for (const id of BOSSES_19) {
    const sp = SA.SPRITES[id];
    ok(!!sp, id + ' exists in SpriteAtlas.SPRITES');
    if (!sp) continue;
    eq([sp.w, sp.h], [32, 32], id + ' keeps 32x32 cell size');
    eq(sp.pal[0], '#00000000', id + ' pal[0] is transparent');
    eq(sp.pal[1], '#0a0a0a', id + ' pal[1] uses crisp #0a0a0a COLOR outline');
    ok(sp.pal.length >= 8 && sp.pal.length <= 36, id + ' palette has rich multi-tone depth (' + sp.pal.length + ' colors, base-36 safe)');
    const chromaticCount = sp.pal.filter(isChromaticHex).length;
    ok(chromaticCount >= 4, id + ' has >= 4 non-grayscale chromatic palette colors (got ' + chromaticCount + ')');

    for (const fr of ['idle0', 'idle1', 'attack', 'hurt']) {
      const rows = sp.frames[fr];
      ok(Array.isArray(rows) && rows.length === 32, id + '.' + fr + ' has 32 rows');
      let chromPx = 0, outOfRange = 0, opaquePx = 0;
      for (const row of rows) {
        if (row.length !== 32) outOfRange++;
        for (let i = 0; i < row.length; i++) {
          const idx = SA.decodeIndex(row[i]);
          if (idx < 0 || idx >= sp.pal.length) outOfRange++;
          else if (idx > 0) {
            opaquePx++;
            if (isChromaticHex(sp.pal[idx])) chromPx++;
          }
        }
      }
      eq(outOfRange, 0, id + '.' + fr + ' has zero invalid palette indices');
      ok(opaquePx >= 100 && chromPx >= 40, id + '.' + fr + ' renders rich chromatic pixels (' + chromPx + '/' + opaquePx + ')');
    }
  }
}

console.log('2) All 138 DM20 Colosseum roster monsters (Single + Tag) are non-grayscale color');
{
  const rt = Colo.roundTables();
  const coloSpecies = new Set();
  for (const r of rt.single) coloSpecies.add(r.foe);
  for (const r of rt.tag) {
    coloSpecies.add(r.foe);
    if (r.partner) coloSpecies.add(r.partner);
  }
  eq(coloSpecies.size, 138, 'DM20 Colosseum covers all 138 unique species');

  // Verify dm1997.pack coverage + SpriteAtlas chromatic palettes
  const packRaw = fs.readFileSync(path.join(ROOT, 'assets/user-sprites/dm1997.pack'));
  const dec = Pack.decodePack(packRaw.buffer.slice(packRaw.byteOffset, packRaw.byteOffset + packRaw.byteLength));
  const packSpecies = new Set();
  for (const e of dec.entries) {
    const m = /^dm1997\/([a-z0-9_]+)_[a-z0-9]+\.png$/i.exec(e.name);
    if (m) packSpecies.add(m[1].toLowerCase());
  }

  const bwFound = [];
  for (const id of [...coloSpecies].sort()) {
    const sp = SA.SPRITES[id];
    const hasColorAtlas = !!(sp && sp.pal && sp.pal.some(isChromaticHex));
    const inPack = packSpecies.has(id);
    if (!hasColorAtlas && !inPack) bwFound.push(id);
  }
  eq(bwFound, [], 'zero B/W-only monsters remain across all 138 DM20 Colosseum opponents');

  // Also ensure zero non-egg, non-overlay B/W monsters remain anywhere in SpriteAtlas.SPRITES
  const remainingBw = Object.entries(SA.SPRITES)
    .filter(([id, sp]) => !id.startsWith('egg_') && !id.startsWith('overlay_') && !(sp.pal || []).some(isChromaticHex))
    .map(([id]) => id);
  eq(remainingBw, [], 'zero non-egg B/W monsters remain in js/sprites.js');
}

console.log('3) Isolation check: 1997 sprites & dmc-godzilla unaffected');
{
  ok(!Object.keys(SA.SPRITES).some((k) => /^dmgz_/.test(k)), 'js/sprites.js still has zero dmgz_ keys');
  ok(SA.SPRITES.agumon && SA.SPRITES.agumon.pal.some(isChromaticHex), '1997 agumon sprite intact');
  ok(SA.SPRITES.examon && SA.SPRITES.examon.pal.some(isChromaticHex), 'DM20 examon sprite intact');
}

console.log('\nDM20 Colosseum color sprites test: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);

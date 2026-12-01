#!/usr/bin/env node
'use strict';
/**
 * Build assets/user-sprites/dm1997.pack from manifest.json + PNG files.
 * Writes assets/user-sprites/revision.json (bump --rev N or auto from file).
 *
 * Run before deploy when PNGs change: node scripts/build-sprites-pack.js
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const Pack = require(path.join(ROOT, 'js/sprites-pack.js'));
const SPRITES = path.join(ROOT, 'assets/user-sprites');
const REV_FILE = path.join(SPRITES, '.sprites-rev');
const MANIFEST = path.join(SPRITES, 'manifest.json');
const OUT_PACK = path.join(SPRITES, 'dm1997.pack');
const OUT_REV = path.join(SPRITES, 'revision.json');

function readRev(argv) {
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === '--rev' && argv[i + 1]) return parseInt(argv[i + 1], 10) >>> 0;
  }
  let n = 1;
  if (fs.existsSync(REV_FILE)) n = (parseInt(fs.readFileSync(REV_FILE, 'utf8'), 10) || 0) + 1;
  return n;
}

function main() {
  const rev = readRev(process.argv);
  const manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
  const files = (manifest.files || []).filter((f) => typeof f === 'string' && f.startsWith('dm1997/'));
  if (!files.length) {
    console.error('manifest has no dm1997/* entries');
    process.exit(1);
  }
  const entries = [];
  for (const name of files) {
    const p = path.join(SPRITES, name);
    if (!fs.existsSync(p)) {
      console.error('missing', name);
      process.exit(1);
    }
    entries.push({ name: name, png: fs.readFileSync(p) });
  }
  entries.sort((a, b) => a.name.localeCompare(b.name));
  const pack = Pack.encodePack(rev, entries);
  fs.writeFileSync(OUT_PACK, Buffer.from(pack));
  const revision = {
    rev: rev,
    pack: 'dm1997.pack',
    count: entries.length,
    built: new Date().toISOString().slice(0, 10),
  };
  fs.writeFileSync(OUT_REV, JSON.stringify(revision, null, 2) + '\n');
  fs.writeFileSync(REV_FILE, String(rev) + '\n');
  console.log('Wrote', OUT_PACK, '(' + pack.length + ' bytes,', entries.length, 'sprites) revision', rev);
}

main();
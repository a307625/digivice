#!/usr/bin/env node
'use strict';
/**
 * Build assets/user-sprites/dmc-godzilla.pack from assets/user-sprites/dmc-godzilla/*.png.
 * Writes assets/user-sprites/dmc-godzilla-rev.json.
 * Strictly isolated from dm1997.pack / manifest.json / revision.json.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const Pack = require(path.join(ROOT, 'js/sprites-pack.js'));
const SPRITES_ROOT = path.join(ROOT, 'assets/user-sprites');
const DMGZ_DIR = path.join(SPRITES_ROOT, 'dmc-godzilla');
const OUT_PACK = path.join(SPRITES_ROOT, 'dmc-godzilla.pack');
const OUT_REV = path.join(SPRITES_ROOT, 'dmc-godzilla-rev.json');

function readRev(argv) {
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === '--rev' && argv[i + 1]) return parseInt(argv[i + 1], 10) >>> 0;
  }
  if (fs.existsSync(OUT_REV)) {
    try {
      const cur = JSON.parse(fs.readFileSync(OUT_REV, 'utf8'));
      if (cur && cur.rev) return (cur.rev + 1) >>> 0;
    } catch (e) {}
  }
  return 1;
}

function main() {
  if (!fs.existsSync(DMGZ_DIR)) {
    console.error('Missing directory:', DMGZ_DIR);
    process.exit(1);
  }
  const files = fs.readdirSync(DMGZ_DIR).filter((f) => f.endsWith('.png')).sort();
  if (!files.length) {
    console.error('No PNG sprites found in', DMGZ_DIR);
    process.exit(1);
  }
  const rev = readRev(process.argv);
  const entries = files.map((f) => ({
    name: 'dmc-godzilla/' + f,
    png: fs.readFileSync(path.join(DMGZ_DIR, f))
  }));
  const pack = Pack.encodePack(rev, entries);
  fs.writeFileSync(OUT_PACK, Buffer.from(pack));
  const revDoc = {
    rev: rev,
    pack: 'dmc-godzilla.pack',
    count: entries.length,
    built: new Date().toISOString().slice(0, 10)
  };
  fs.writeFileSync(OUT_REV, JSON.stringify(revDoc, null, 2) + '\n');
  console.log('Wrote', OUT_PACK, '(' + pack.length + ' bytes,', entries.length, 'sprites) rev', rev);
}

main();

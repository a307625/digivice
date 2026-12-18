#!/usr/bin/env node
'use strict';

// Verifies DM20 parity fixes for:
// 1) Dual-pet mode (both pets remain visible during eat/pose/flush, lightSel reset)
// 2) Tag training animation (standoff -> shot -> result, shield & projectile)
// 3) Colosseum Tag battle (2v2 sprites, scaled HP bar, 5-shot fallback, slot-1 fallback)

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const B20 = require(path.join(ROOT, 'js/devices/dm20/battle.js'));
const Dm20UI = require(path.join(ROOT, 'js/devices/dm20/ui.js'));
const uiSrc = fs.readFileSync(path.join(ROOT, 'js/ui.js'), 'utf8');
const dm20UiSrc = fs.readFileSync(path.join(ROOT, 'js/devices/dm20/ui.js'), 'utf8');

let passed = 0;
let failed = 0;
function check(cond, msg) {
  if (cond) passed++;
  else { failed++; console.error('FAIL:', msg); }
}

// 1. dm20TagShots: exact Humulos rows + 5-shot fallback for any other combo
check(JSON.stringify(B20.dm20TagShots(3, 9)) === '[12,8,6,8,12]', 'Humulos row (3,9) preserved');
check(JSON.stringify(B20.dm20TagShots(3, 12)) === '[12,6,8,8,12]', 'Humulos row (3,12) preserved');
check(JSON.stringify(B20.dm20TagShots(2, 12)) === '[8,12,8,8,8]', 'Humulos row (2,12) preserved');

// v241 (pt347u): only the three Humulos rows are published. Other meter /
// press pairs return null (no invented rows); resolveDm20 then uses the mash order.
for (let m = 1; m <= 4; m++) {
  for (let p = 0; p <= 12; p += 3) {
    if ((m === 3 && (p === 9 || p === 12)) || (m === 2 && p === 12)) continue;
    check(B20.dm20TagShots(m, p) === null, `dm20TagShots(${m}, ${p}) is unpublished -> null`);
  }
}

// 2. Tag training standoff -> shot -> result & 2v2 battle wiring
check(dm20UiSrc.includes("H.train.phase = 'shot'"), 'Dm20UI tag training enters shot phase');
check(dm20UiSrc.includes("H.train.phase = 'result'"), 'Dm20UI tag training enters result phase');
check(dm20UiSrc.includes("H.battleFx.tag && H.battleFx.partner"), 'Dm20UI battle draws player tag partner');
check(dm20UiSrc.includes("H.battleFx.tag && H.battleFx.foePartner"), 'Dm20UI battle draws foe tag partner');
check(!/function drawDm20Tag\(\)[\s\S]{0,1200}drawNumber/.test(dm20UiSrc), 'drawDm20Tag does not call drawNumber');

// 3. ui.js dual-pet eat/pose/flush + lightSel + Colosseum foePartner & slot fallback
check(!uiSrc.includes("if (eatAnim.on || flushAnim.on || (poseFx.name && performance.now() < poseFx.until)) return false;"),
  'drawDm20Dual no longer hides the right pet during eat/pose/flush');
check(uiSrc.includes("foePartner: info.partner || null"), 'dm20ColoGo passes foePartner');
check(uiSrc.includes("!E.dm20PetCanFight(state, 0) && E.dm20PetCanFight(state, 1)"),
  'dm20ColoConfirm falls back to slot 1 when slot 0 cannot fight in TAG');
check(uiSrc.includes("lightSel = state.lights === false ? 1 : 0;"), 'doLights resets lightSel for DM20');


check(dm20UiSrc.includes("no shield shown (do not telegraph guard choice)") && dm20UiSrc.includes("if (ph === 'shot')"),
  'Dm20UI tag training standoff does not leak guard position');
check(uiSrc.includes("var tg = train.guard; train.guard = train.shooter; train.shooter = tg;"),
  'startTrain randomizes guard/shooter side in DM20 tag training');


check(dm20UiSrc.includes("blitMon(guardId, fx(0), fy(0), H.MON, fr, true)") &&
      dm20UiSrc.includes("blitMon(shotId, fx(16), fy(0), H.MON, fr, false)"),
  'drawDm20Tag faces guard (x=0) and shooter (x=16) toward each other, both whole on screen (v248)');
check(dm20UiSrc.includes("drawPowerBar(fx(8), H.train.presses, 13)") &&
      dm20UiSrc.includes("blitMon(H.state.mon, fx(16), fy(0), H.MON, 'attack', false)") &&
      dm20UiSrc.includes("drawWallTier(0);") &&
      dm20UiSrc.includes("drawDots(DM20_SPARK, 4, 4);"),
  'drawDm20Wall matches real DM20 hardware: stacked power bar at x=8, 2-stage launch -> wall impact cut');
check(dm20UiSrc.includes("blitItem(shotNm, fx(shotCol), fy(high ? 0 : 8), H.ITEM, false)") &&
      dm20UiSrc.includes("attackItem(shotId, high ? 'strong' : 'weak')"),
  'drawDm20Tag fires shooter strong attack on A (top) and weak attack on B (bottom), unflipped (v249 t362u)');

console.log(`DM20 parity fixes test: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

check(dm20UiSrc.includes("var shdY = (want === 'A') ? 8 : 0;") &&
      dm20UiSrc.includes("blitItem('letter_V', fx(11), fy(9), H.ITEM)"),
  'drawDm20Tag puts shield opposite winning lane and renders X VS Y scoreboard');

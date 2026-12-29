/**
 * Digital Monster Ver.20th (DM20 brick) device UI — phase 1 split (v221 dev).
 *
 * MOVE-ONLY: every function below was moved line-for-line out of js/ui.js
 * (the big shared IIFE). Behaviour is unchanged. ui.js keeps 1997 + shared
 * LCD / state / sound / save helpers and hands them in through a host
 * object (same idea as penHost() for Pen20 / Pendulum / Digivice):
 *
 *   host.state / train / charge / battleFx / view ... live getters
 *   host.setTrain / setCharge / setBattleFx / setView ... setters
 *   host.fx / fy / blitMon / blitItem / drawShot ...   shared LCD helpers
 *
 * Classic <script>, ES5. Loads before js/ui.js and reads no other global at
 * load time. Exports root.Dm20UI (and module.exports under Node).
 */
(function (root) {
  'use strict';

  var H = null; // host of the entry point currently running

  /* DM20 (Ver.20th) single training + single battle charge (v32).
     Bandai manual: the Digimon shows "!" and THEN you mash A; B does not
     count. Timed in real milliseconds (v31 counted rAF frames, so the window
     doubled to ~6.7 s when iOS throttled to 30 fps). Durations are not
     published: READY / WINDOW are PLACEHOLDER; battle charge 3 s follows the
     manual's "After 3 seconds, the battle will start" (tag charge). */
  var DM20_READY_MS = 800;
  var DM20_TRAIN_WINDOW_MS = 3000;
  var DM20_CHARGE_MS = 3000;
  var DM20_CHARGE_HOLD_MS = 750;       // brief post-mash result display before battle (manual p. 16)
  var DM20_TAG_METER_TIMEOUT_MS = 15000; // manual p. 17: 15s auto-stop at 1 chevron
  /* Official LCD shot step (TRAIN_SHOT_SPEED / battle): 0.012 格/ms, whole dots. */
  var DM20_SHOT_SPEED = 0.012;
  /* Launch shot: 8-dot attack appears 1 dot left of the Digimon (x=16)
     when the attack pose starts, then steps left to col 0. */
  var DM20_WALL_SHOT_DOTS = 8;
  var DM20_WALL_LAUNCH_GAP = 1;
  var DM20_WALL_LAUNCH_COL = 16 - DM20_WALL_LAUNCH_GAP - DM20_WALL_SHOT_DOTS; // 7
  var DM20_WALL_LAUNCH_MS = Math.round(DM20_WALL_LAUNCH_COL / DM20_SHOT_SPEED);
  /* Incoming 8-dot shots start fully off the right edge (col 32) and step
     left one LCD 格 at a time, so they slide in instead of popping in whole.
     Wall is cols 0-7. The first wave triggers the small blast when it is
     exactly 4 dots to the right of the wall (left edge col 12). Shot pixels
     that enter the left 16x16 vanish one column at a time; the rest of the
     shot stays. Waves are 3 empty dots apart (pitch 11). */
  var DM20_WALL_ENTER_COL = 32;
  var DM20_WALL_FIRST_HIT_COL = 12;
  var DM20_WALL_BLAST_START_STEPS = DM20_WALL_ENTER_COL - DM20_WALL_FIRST_HIT_COL; // 20
  var DM20_WALL_WAVE_MS = DM20_WALL_BLAST_START_STEPS / DM20_SHOT_SPEED; // 1666.67
  var DM20_WALL_WAVE_GAP_DOTS = 3;
  var DM20_WALL_WAVE_PITCH = DM20_WALL_SHOT_DOTS + DM20_WALL_WAVE_GAP_DOTS; // 11
  var DM20_WALL_WAVES = 4;
  var DM20_WALL_BOX_COL = 16; // left 16x16 blast box is cols 0-15
  var DM20_WALL_EATEN_COL = DM20_WALL_BOX_COL - DM20_WALL_SHOT_DOTS; // 8, fully inside
  var DM20_WALL_WAVE4_GONE_STEPS = (DM20_WALL_WAVES - 1) * DM20_WALL_WAVE_PITCH +
    (DM20_WALL_ENTER_COL - DM20_WALL_EATEN_COL); // 33 + 24 = 57
  var DM20_WALL_IN_MS = DM20_WALL_WAVE4_GONE_STEPS / DM20_SHOT_SPEED; // 4750
  /* Eight small/large blasts share the time from the 4-dot trigger until
     wave 4 has fully vanished into the 16x16. 37 dots / 0.012 ≈ 3083 ms. */
  var DM20_WALL_BLAST_MS = (DM20_WALL_WAVE4_GONE_STEPS - DM20_WALL_BLAST_START_STEPS) / DM20_SHOT_SPEED;
  var DM20_WALL_BLAST_FRAME_MS = DM20_WALL_BLAST_MS / 8;
  var DM20_WALL_RUBBLE_MS = 3000; // hardware holds the damaged wall ~3 s after the blast
  /* Hardware launch wind-up (user video 2026-12-20): hop back 4 dots,
     hold, then slide home, then fire. Right edge clips at the glass. */
  var DM20_WALL_HOME_X = 16;
  var DM20_WALL_HOP_DOTS = 4;
  var DM20_WALL_HOP_MS = 200;
  var DM20_WALL_HOLD_MS = 100;
  var DM20_WALL_SLIDE_MS = 200;
  var DM20_WALL_RECOIL_MS = DM20_WALL_HOP_MS + DM20_WALL_HOLD_MS + DM20_WALL_SLIDE_MS;
  var DM20_RESULT_MS = DM20_WALL_RECOIL_MS + DM20_WALL_LAUNCH_MS + DM20_WALL_IN_MS + DM20_WALL_RUBBLE_MS;

  // Shared helpers owned by js/ui.js; reached through the host.
  function fx(d) { return H.fx.apply(H, arguments); }
  function fy(d) { return H.fy.apply(H, arguments); }
  function blitMon(id, x, y, scale, frameName, flip) { return H.blitMon.apply(H, arguments); }
  function blitItem(name, x, y, scale, flip) { return H.blitItem.apply(H, arguments); }
  function items() { return H.items.apply(H, arguments); }
  function animTick() { return H.animTick.apply(H, arguments); }
  function drawBang(x, y) { return H.drawBang.apply(H, arguments); }
  function drawPowerBar(x, presses, full) { return H.drawPowerBar.apply(H, arguments); }
  function drawShot(fromRight, u, yDot, monId) { return H.drawShot.apply(H, arguments); }
  function lcdBg() { return H.lcdBg.apply(H, arguments); }
  function drawDots(rows, col, row) { return H.drawDots.apply(H, arguments); }
  function battle97Phase(ms, win, loss) { return H.battle97Phase.apply(H, arguments); }
  function drawBattle1997(fxOverride) { return H.drawBattle1997.apply(H, arguments); }
  function attackItem(monId) { return H.attackItem.apply(H, arguments); }
  function shotDot97(col, from, to) { return H.shotDot97.apply(H, arguments); }
  function drawHitBurst(dark) { return H.drawHitBurst.apply(H, arguments); }
  function endLinkFight(won) { return H.endLinkFight.apply(H, arguments); }
  function finishLinkToPlay(won) { return H.finishLinkToPlay.apply(H, arguments); }
  function nextTrainGen() { return H.nextTrainGen.apply(H, arguments); }
  function persist() { return H.persist.apply(H, arguments); }
  function scheduleTrainResultPose(success, delay, poseMs) { return H.scheduleTrainResultPose.apply(H, arguments); }

  /* Real Ver.20th / 1997 hardware BATTLE banner (identical to BATTLE_BANNER_97). */
  var BATTLE_BANNER_DM20 = [
    '##....##.....#...#.....#....#..#',
    '###..####...###.###...###..##.##',
    '##########.#########.####.######',
    '################################',
    '##...###..##...#...##.####....##',
    '##....#....#...#...##.####....##',
    '##.##.#.##.##.###.###.####.#####',
    '##....#.##.##.###.###.####...###',
    '##....#....##.###.###.####...###',
    '##.##.#.##.##.###.###.####.#####',
    '##....#.##.##.###.###....#....##',
    '##...##.##.##.###.###....#....##',
    '################################',
    '####.######.######.#############',
    '###..#.###...####...####..###.##',
    '##......#.....##.....##....#...#'
  ];


  /* Real DM20 single-training 8x16 brick wall tiers & 7x7 impact spark
     (user LCD crops 2026-12-20; hardware videos PQgFMuwkpow & hu5ibonk64E).
     Colour base is the 1997 Ver.3 wall; damage follows the 4 DM20 stages. */
  var DM20_WALL_TIERS = [
    [
      '########',
      '#..#...#',
      '#..#...#',
      '########',
      '#....#.#',
      '#....#.#',
      '########',
      '#..#...#',
      '#..#...#',
      '########',
      '#....#.#',
      '#....#.#',
      '########',
      '#..#...#',
      '#..#...#',
      '########'
    ],
    [
      '........',
      '........',
      '........',
      '........',
      '........',
      '##......',
      '####....',
      '#..##...',
      '#..###..',
      '#######.',
      '#....#.#',
      '#....#.#',
      '########',
      '#..#...#',
      '#..#...#',
      '########'
    ],
    [
      '........',
      '........',
      '........',
      '........',
      '........',
      '........',
      '........',
      '........',
      '........',
      '........',
      '##......',
      '###.....',
      '####.#..',
      '#..###..',
      '#..#.##.',
      '########'
    ],
    [
      '........',
      '........',
      '........',
      '........',
      '........',
      '........',
      '........',
      '........',
      '........',
      '........',
      '........',
      '........',
      '........',
      '........',
      '....#...',
      '.#..##.#'
    ]
  ];
  /* v318: Real JP Ver.20th 2-frame explosion transcribed dot-for-dot from
     unobstructed 1600x1800 Wall-Break training videos (0ZjH4Sc_Rps, q5P3pWSyiTo)
     and Tag Colosseum (3ZHCI8jMrDI), coloured with a 5-tone DMC fire palette:
     - DM20_HIT_SPARK: 8x8 180-deg symmetric hollow pinwheel star (cols 4..11, rows 4..11)
     - DM20_BLAST_LARGE: full 16x16 unobstructed asymmetrical diagonal-X jagged starburst
     Shared by Wall-Break training and Tag Colosseum impact; keeps ITEMS.hit
     in js/items.js untouched for non-DM20 devices. */
  var DM20_BLAST_PAL = ['', '#fff370', '#ffc418', '#ff6900', '#ce2008', '#4a1608'];
  var DM20_HIT_SPARK = [
    '...5....',
    '...43...',
    '..31.1..',
    '542..13.',
    '.31..245',
    '..1.13..',
    '...34...',
    '....5...'
  ];
  var DM20_BLAST_LARGE = [
    '.55......5..55..',
    '.5544...5..445..',
    '..4.433..334.4.5',
    '..43.32222..3..5',
    '5.43...11..33.5.',
    '.4.32.....123...',
    '44.22....1122344',
    '..32.1.....1..4.',
    '.43.........23..',
    '44322.....122...',
    '....2.1..11.....',
    '...332.11.23..5.',
    '..433.2...333...',
    '.5444.3..3.444..',
    '5.544.....4.45..',
    '..55......4..55.'
  ];

  function drawDm20ColorPattern(rows, pal, col, row) {
    if (!H.ctx || !H.DOT) return;
    for (var r = 0; r < rows.length; r++) {
      var line = rows[r];
      for (var c = 0; c < line.length; c++) {
        var ch = line.charAt(c);
        if (ch === '.' || ch === '0') continue;
        var pi = parseInt(ch, 10);
        H.ctx.fillStyle = (pal && pi && pal[pi]) ? pal[pi] : H.INK;
        H.ctx.fillRect(fx(col + c), fy(row + r), H.DOT, H.DOT);
      }
    }
  }

  /* 1997 Ver.3 wall (DMC train_v3 / train_v3_broken). DM20 keeps 4 damage
     stages: intact and half-broken use the complete wall; wrecked is the
     1997 broken wall; destroyed leftover dots keep the same brick tones. */
  var WALL_V3_PAL = ['#312810', '#a57d3a', '#8c6121', '#735519'];
  var WALL_V3_IDLE = [
    '11111111', '12331231', '14441441', '11111111',
    '12123331', '14144441', '11111111', '12331231',
    '14441441', '11111111', '12123331', '14144441',
    '11111111', '12331231', '14441441', '11111111'
  ];
  var WALL_V3_BROKEN = [
    '00000000', '00000000', '00000000', '00000000',
    '00000000', '00000000', '00000000', '00000000',
    '00000000', '00000000', '01000000', '12100000',
    '11110110', '13441311', '12211221', '11111111'
  ];
  var WALL_V3_BROKEN_PAL = ['#312810', '#735519', '#a57d3a', '#8c6121'];

  function wallRowSpan(row) {
    var left = 8, right = -1, c;
    if (!row) return { left: 0, right: -1 };
    for (c = 0; c < row.length; c++) {
      if (row.charAt(c) === '#') {
        if (c < left) left = c;
        if (c > right) right = c;
      }
    }
    return { left: left, right: right };
  }

  function paintWallDot(c, r, color) {
    if (!H.ctx || !H.DOT || !color) return;
    H.ctx.fillStyle = color;
    H.ctx.fillRect(fx(c), fy(r), H.DOT, H.DOT);
  }

  function paintIndexedWall(src, pal, mask) {
    var r, c, ch, pi, span, keep;
    for (r = 0; r < 16; r++) {
      keep = mask ? mask[r] : null;
      span = keep ? wallRowSpan(keep) : { left: 0, right: 7 };
      if (span.right < span.left) continue;
      for (c = span.left; c <= span.right; c++) {
        ch = src[r].charAt(c);
        pi = ch ? parseInt(ch, 10) : 0;
        if (!pi) continue;
        paintWallDot(c, r, pal[pi - 1] || pal[0]);
      }
    }
  }

  function paintDestroyedDots() {
    var mask = DM20_WALL_TIERS[3], r, c;
    for (r = 0; r < 16; r++) {
      for (c = 0; c < 8; c++) {
        if (mask[r].charAt(c) !== '#') continue;
        paintWallDot(c, r, ((r + c) % 2) ? WALL_V3_BROKEN_PAL[1] : WALL_V3_BROKEN_PAL[0]);
      }
    }
  }

  function drawWallTier(tier) {
    // 0 untouched: 1997 complete wall.
    // 1 half-broken: same wall, top broken off and remaining bricks filled.
    // 2 wrecked: 1997 broken wall.
    // 3 destroyed: leftover dots, coloured with the broken-wall tones.
    var idx = Math.max(0, Math.min(3, tier || 0));
    if (!H.ctx || !H.DOT) {
      drawDots(DM20_WALL_TIERS[idx], 0, 0);
      return;
    }
    if (idx === 0) paintIndexedWall(WALL_V3_IDLE, WALL_V3_PAL, null);
    else if (idx === 1) paintIndexedWall(WALL_V3_IDLE, WALL_V3_PAL, DM20_WALL_TIERS[1]);
    else if (idx === 2) paintIndexedWall(WALL_V3_BROKEN, WALL_V3_BROKEN_PAL, null);
    else paintDestroyedDots();
  }

  function dm20Clamp01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }
  function dm20Lerp(a, b, t) { return a + (b - a) * t; }

  /* Launch + wall waves (Eric 2026-12-20):
     無: launch 一大; wall 一大 二小 一大 二小
     弱: launch 二小; wall 二小 一大 二大 二大
     中/強: launch 二大; wall 二大 二大 二小 二大
     一大 = one strong at the same height as the top shot of a pair;
     二小 / 二大 = stacked pair on rows 0 and 8. */
  var DM20_WALL_LAUNCH_WAVE = [
    { n: 1, strong: true },
    { n: 2, strong: false },
    { n: 2, strong: true },
    { n: 2, strong: true }
  ];
  var DM20_WALL_IN_WAVES = [
    [{ n: 1, strong: true }, { n: 2, strong: false }, { n: 1, strong: true }, { n: 2, strong: false }],
    [{ n: 2, strong: false }, { n: 1, strong: true }, { n: 2, strong: true }, { n: 2, strong: true }],
    [{ n: 2, strong: true }, { n: 2, strong: true }, { n: 2, strong: false }, { n: 2, strong: true }],
    [{ n: 2, strong: true }, { n: 2, strong: true }, { n: 2, strong: false }, { n: 2, strong: true }]
  ];
  function wallTierIdx(tier) {
    var idx = tier || 0;
    if (idx < 0) return 0;
    if (idx > 3) return 3;
    return idx;
  }
  function drawWallWave(monId, wave, xDot) {
    var nm = attackItem(monId, wave.strong ? 'strong' : 'weak');
    if (wave.n === 1) {
      blitItem(nm, fx(xDot), fy(0), H.ITEM, false);
    } else {
      blitItem(nm, fx(xDot), fy(0), H.ITEM, false);
      blitItem(nm, fx(xDot), fy(8), H.ITEM, false);
    }
  }
  function wallSteps(wallDt) {
    return Math.floor(wallDt * DM20_SHOT_SPEED + 1e-9);
  }
  function wallWaveCol(wallDt, waveIndex) {
    return DM20_WALL_ENTER_COL - (wallSteps(wallDt) - waveIndex * DM20_WALL_WAVE_PITCH);
  }
  function drawWallVolley(monId, tier, wallDt, blasting) {
    var waves = DM20_WALL_IN_WAVES[wallTierIdx(tier)], i, col;
    for (i = 0; i < waves.length; i++) {
      col = wallWaveCol(wallDt, i);
      if (col >= DM20_WALL_ENTER_COL) continue;
      if (col + DM20_WALL_SHOT_DOTS <= 0) continue;
      if (blasting && col <= DM20_WALL_EATEN_COL) continue;
      drawWallWave(monId, waves[i], col);
    }
  }
  function wallBlastKind(wallDt) {
    var t, idx;
    if (wallDt + 1e-6 < DM20_WALL_WAVE_MS) return '';
    t = wallDt - DM20_WALL_WAVE_MS;
    if (t < 0) t = 0;
    if (t >= DM20_WALL_BLAST_MS) return '';
    idx = Math.floor(t / DM20_WALL_BLAST_FRAME_MS);
    if (idx < 0) idx = 0;
    if (idx > 7) idx = 7;
    return (idx % 2 === 0) ? 'small' : 'large';
  }
  function drawWallBlast(kind) {
    if (kind === 'small') drawDm20ColorPattern(DM20_HIT_SPARK, DM20_BLAST_PAL, 4, 4);
    else if (kind === 'large') drawDm20ColorPattern(DM20_BLAST_LARGE, DM20_BLAST_PAL, 0, 0);
  }

  function wallLcdClip(on) {
    var can = !!(H.ctx && H.ctx.save && H.ctx.beginPath && H.ctx.rect && H.ctx.clip && H.ctx.restore);
    if (!can) return false;
    if (on) {
      H.ctx.save();
      H.ctx.beginPath();
      H.ctx.rect(fx(0), fy(0), 32 * H.DOT, 16 * H.DOT);
      H.ctx.clip();
    } else {
      H.ctx.restore();
    }
    return true;
  }
  function wallEatClip(on) {
    var can = !!(H.ctx && H.ctx.save && H.ctx.beginPath && H.ctx.rect && H.ctx.clip && H.ctx.restore);
    if (!can) return false;
    if (on) {
      H.ctx.save();
      H.ctx.beginPath();
      H.ctx.rect(fx(DM20_WALL_BOX_COL), fy(0), (32 - DM20_WALL_BOX_COL) * H.DOT, 16 * H.DOT);
      H.ctx.clip();
    } else {
      H.ctx.restore();
    }
    return true;
  }

  function wallRecoilX(dt) {
    var back = DM20_WALL_HOME_X + DM20_WALL_HOP_DOTS;
    if (dt < DM20_WALL_HOP_MS + DM20_WALL_HOLD_MS) return back;
    var slideDt = dt - DM20_WALL_HOP_MS - DM20_WALL_HOLD_MS;
    var step = Math.min(DM20_WALL_HOP_DOTS, Math.floor((slideDt / DM20_WALL_SLIDE_MS) * DM20_WALL_HOP_DOTS));
    return back - step;
  }

  function drawDm20Wall() {
    var now = Date.now();
    if (H.train.phase === 'ready' || H.train.phase === 'go') {
      // Hardware: Digimon on the right facing left. Ready shows the 8x8 "!"
      // at x=8 (rightmost ink 2 dots from the pet). Mash replaces it with the
      // 6-dot stacked bar at x=8 (bottom-right 4 dots from the pet).
      // Hardware: ready "!" shows attack pose; mash ('go') returns to idle1, no bob.
      blitMon(H.state.mon, fx(16), fy(0), H.MON, H.train.phase === 'ready' ? 'attack' : 'idle1', false);
      if (H.train.phase === 'ready') drawBang(fx(8), fy(0));
      else drawPowerBar(fx(8), H.train.presses, 13);
      return;
    }
    // Real DM20 hardware 2-stage result cut. Shots step one whole LCD 格
    // at official 0.012 格/ms (same as battle / tag / 1997 TRAIN_SHOT_SPEED):
    //   recoil:  hop back 4 dots (x=20), hold, slide home to x=16.
    //   launch:  Digimon attack pose; shot appears 1 dot left of the pet, col 7→0.
    //   wall:    Digimon gone; 8x16 wall at x=0; four waves slide in from col 32.
    //   blast:   first wave is exactly 4 dots right of the wall; small then
    //            large at the calculated frame time. Shot pixels that enter
    //            the 16x16 vanish one column at a time. Eight blast frames
    //            last until wave 4 is fully gone.
    //   rubble:  damaged wall alone for 3 s, then the result pose.
    var dt = Math.max(0, now - H.train.doneAt);
    var launchAt = DM20_WALL_RECOIL_MS;
    var wallAt = launchAt + DM20_WALL_LAUNCH_MS;
    var rubbleAt = wallAt + DM20_WALL_IN_MS;
    if (dt < launchAt) {
      var clipped = wallLcdClip(true);
      blitMon(H.state.mon, fx(wallRecoilX(dt)), fy(0), H.MON, 'idle0', false);
      if (clipped) wallLcdClip(false);
      return;
    }
    if (dt < wallAt) {
      var launchDt = dt - launchAt;
      var dOut = Math.min(DM20_WALL_LAUNCH_COL, wallSteps(launchDt));
      blitMon(H.state.mon, fx(DM20_WALL_HOME_X), fy(0), H.MON, 'attack', false);
      drawWallWave(H.state.mon, DM20_WALL_LAUNCH_WAVE[wallTierIdx(H.train.tier)], DM20_WALL_LAUNCH_COL - dOut);
      return;
    }
    if (dt < rubbleAt) {
      var wallDt = dt - wallAt;
      var blast = wallBlastKind(wallDt);
      var clippedWall = wallLcdClip(true);
      var eaten = false;
      if (!blast) drawWallTier(0);
      if (blast) eaten = wallEatClip(true);
      drawWallVolley(H.state.mon, H.train.tier, wallDt, !!blast);
      if (eaten) wallEatClip(false);
      if (blast) drawWallBlast(blast);
      if (clippedWall) wallLcdClip(false);
      return;
    }
    drawWallTier(H.train.tier);
  }

  /* Real DM20 tag training 8x8 pointed-bottom shield with inner cross,
     verified dot-for-dot on two real-device videos (youtu.be/l4e71eTssFE
     and youtu.be/Qsvz6JyGtko): attack frames and the "3 VS 2" scoreboard. */
  var DM20_TAG_SHIELD = [
    '..####..',
    '.#....#.',
    '#..##..#',
    '#.####.#',
    '#..##..#',
    '.#.##.#.',
    '..#..#..',
    '...##...'
  ];
  /* Scoreboard (video l4e71eTssFE 62.6-63.0 s, "3 VS 2"): fixed 8x6 Botamon
     mark at col 3 row 0, full 8x8 shield at col 23 row 0, and 3x5 glyphs on
     row 10 (hits col 6, V col 13, S col 18, blocks col 24). Plain dot glyphs. */
  var DM20_TAG_SCORE_MARK = [
    '.#....#.',
    '.######.',
    '.#.##.#.',
    '.######.',
    '.##..##.',
    '########'
  ];
  var DM20_TAG_SDIGIT = [
    ['###', '#.#', '#.#', '#.#', '###'],
    ['.#.', '##.', '.#.', '.#.', '.#.'],
    ['###', '..#', '###', '#..', '###'],
    ['###', '..#', '###', '..#', '###'],
    ['#.#', '#.#', '###', '..#', '..#'],
    ['###', '#..', '###', '..#', '###']
  ];
  var DM20_TAG_SV = ['#.#', '#.#', '#.#', '#.#', '.#.'];
  var DM20_TAG_SS = ['.##', '#..', '###', '..#', '##.'];
  var DM20_VER_BABY1 = {
    ver1: 'botamon', ver2: 'punimon', ver3: 'poyomon', ver4: 'yuramon', ver5: 'zurumon',
    '1': 'botamon', '2': 'punimon', '3': 'poyomon', '4': 'yuramon', '5': 'zurumon'
  };
  var dm20Baby1Parents = null;
  function buildDm20Baby1Parents() {
    if (dm20Baby1Parents) return dm20Baby1Parents;
    var ED = root.EvolutionData;
    var p = {};
    if (!ED) return p;
    var k, i, rules, to, jList, j;
    if (ED.BRANCHES) {
      for (k in ED.BRANCHES) {
        if (!Object.prototype.hasOwnProperty.call(ED.BRANCHES, k)) continue;
        rules = ED.BRANCHES[k];
        if (!rules || !rules.length) continue;
        for (i = 0; i < rules.length; i++) {
          to = rules[i] && rules[i].to;
          if (!to) continue;
          if (!p[to]) p[to] = [];
          if (p[to].indexOf(k) < 0) p[to].push(k);
        }
      }
    }
    if (ED.JOGRESS) {
      jList = Array.isArray(ED.JOGRESS) ? ED.JOGRESS : [];
      if (!jList.length) {
        for (k in ED.JOGRESS) {
          if (Object.prototype.hasOwnProperty.call(ED.JOGRESS, k)) jList.push(ED.JOGRESS[k]);
        }
      }
      for (i = 0; i < jList.length; i++) {
        j = jList[i];
        if (!j || !j.to) continue;
        if (!p[j.to]) p[j.to] = [];
        if (j.a && p[j.to].indexOf(j.a) < 0) p[j.to].push(j.a);
        if (j.b && p[j.to].indexOf(j.b) < 0) p[j.to].push(j.b);
        if (j.from && p[j.to].indexOf(j.from) < 0) p[j.to].push(j.from);
      }
    }
    dm20Baby1Parents = p;
    return p;
  }
  function dm20Baby1FromEggKind(eggKind) {
    if (!eggKind) return null;
    if (DM20_VER_BABY1[eggKind]) return DM20_VER_BABY1[eggKind];
    var ED = root.EvolutionData;
    if (ED && ED.SPECIAL_EGGS && ED.SPECIAL_EGGS[eggKind] && ED.SPECIAL_EGGS[eggKind].hatch) {
      return ED.SPECIAL_EGGS[eggKind].hatch;
    }
    return null;
  }
  function dm20FindSlotEggKind(monId, state) {
    if (!state) return null;
    if (state.mon === monId && state.eggKind) return state.eggKind;
    var DS = root.Dm20Slots;
    if (DS && DS.slot) {
      var s0 = DS.slot(state, 0), s1 = DS.slot(state, 1);
      if (s0 && s0.mon === monId && s0.eggKind) return s0.eggKind;
      if (s1 && s1.mon === monId && s1.eggKind) return s1.eggKind;
    }
    return null;
  }
  function dm20Baby1For(monId, state) {
    var ED = root.EvolutionData;
    var M = ED && ED.MONSTERS;
    if (!monId || !M) return 'botamon';
    if (M[monId] && M[monId].stage === 'baby1') return monId;
    if (M[monId] && M[monId].stage === 'egg') {
      var ek0 = dm20FindSlotEggKind(monId, state);
      var bEgg = dm20Baby1FromEggKind(ek0);
      if (bEgg) return bEgg;
      var br = ED.BRANCHES && ED.BRANCHES[monId];
      if (br && br[0] && br[0].to) return br[0].to;
    }
    var parents = buildDm20Baby1Parents();
    var cands = [];
    var stack = [monId];
    var seen = {};
    while (stack.length) {
      var cur = stack.pop();
      if (!cur || seen[cur]) continue;
      seen[cur] = true;
      if (M[cur] && M[cur].stage === 'baby1') {
        if (cands.indexOf(cur) < 0) cands.push(cur);
        continue;
      }
      var ps = parents[cur];
      if (ps) {
        for (var i = 0; i < ps.length; i++) stack.push(ps[i]);
      }
    }
    if (cands.length === 1) return cands[0];
    if (cands.length > 1) {
      var ek = dm20FindSlotEggKind(monId, state);
      var bFromEk = dm20Baby1FromEggKind(ek);
      if (bFromEk && cands.indexOf(bFromEk) >= 0) return bFromEk;
      // Deterministic primary baby1 for multi-lineage mons without slot eggKind
      if (cands.indexOf('botamon') >= 0) return 'botamon';
      if (cands.indexOf('punimon') >= 0) return 'punimon';
      return cands[0];
    }
    return dm20Baby1FromEggKind(dm20FindSlotEggKind(monId, state)) || 'botamon';
  }

  function drawDm20TagScore(hits, blocks, shooterId) {
    // Scoreboard left icon: always the same coloured Botamon used on the
    // DM20 Age/Weight status page (level yellow eyes, red mouth, 1-row-wide
    // base with row 4 col 0 & col 7 trimmed).
    var babyId = 'botamon';
    if (H.blitResultMon) H.blitResultMon(babyId, 3, 'age');
    else drawDots(DM20_TAG_SCORE_MARK, 3, 0);
    if (H.blitShield97) H.blitShield97(23, 0);
    else drawDots(DM20_TAG_SHIELD, 23, 0);
    drawDots(DM20_TAG_SDIGIT[hits], 6, 10);
    drawDots(DM20_TAG_SV, 13, 10);
    drawDots(DM20_TAG_SS, 18, 10);
    drawDots(DM20_TAG_SDIGIT[blocks], 24, 10);
  }

  /* Tag training fight = 1997 Ver.1 slots / timing. Intro is a camera pan
     over a lineup already standing L→R: other pet, you (facing left), then
     the 4 entrance cells (shooter strong top / weak bottom). The camera
     starts on the right and slides left until both Digimon fill the glass. */
  var DM20_TAG_INTRO0_MS = 500;
  var DM20_TAG_SLIDE_STEP_MS = 250;
  var DM20_TAG_SLIDE_STEPS = 3;
  var DM20_TAG_INTRO_MS = DM20_TAG_INTRO0_MS + DM20_TAG_SLIDE_STEP_MS * DM20_TAG_SLIDE_STEPS;
  var DM20_TAG_HIT_NEAR_MS = Math.round(8 / DM20_SHOT_SPEED);
  var DM20_TAG_HIT_FAR_MS = 690;
  var DM20_TAG_BLOCK_MS = 1000;
  var DM20_TAG_AFTER_MS = 4000;
  var DM20_TAG_RESULT_MS = 1750;
  var DM20_TAG_SLOT = { shadow: -8, shield: 8, shotNear: 16, shotFar: 8, self: 24, centre: 8 };

  function dm20TagAttackMs(hit) {
    return hit ? (DM20_TAG_HIT_NEAR_MS + DM20_TAG_HIT_FAR_MS) : DM20_TAG_BLOCK_MS;
  }

  function drawDm20TagBreak(guardId, shotId, elapsed) {
    var p = elapsed < DM20_TAG_INTRO0_MS
      ? 0
      : dm20Clamp01((elapsed - DM20_TAG_INTRO0_MS) / (DM20_TAG_SLIDE_STEP_MS * DM20_TAG_SLIDE_STEPS));
    // Camera pans right→left: content slides right 24 dots (v1 500ms + 3×250ms).
    var slideTotal = 8 * DM20_TAG_SLIDE_STEPS;
    var offset = p * slideTotal;
    var topShot = attackItem(shotId, 'strong');
    var botShot = attackItem(shotId, 'weak');
    // Both Digimon start already spaced at their exact standoff slots (-8 and 24),
    // shifted left by slideTotal (24 dots) -> guard at -32, shooter at 0, FX at 16 & 24.
    // When offset reaches 24, guard lands cleanly at -8 and shooter at 24 with zero jump!
    blitMon(guardId, fx(DM20_TAG_SLOT.shadow - slideTotal + offset), fy(0), H.MON, 'idle0', true);
    blitMon(shotId, fx(DM20_TAG_SLOT.self - slideTotal + offset), fy(0), H.MON, 'idle0', false);
    for (var c = 16; c < 32; c += 8) {
      var col = shotDot97(c + offset, c, c + slideTotal);
      blitItem(topShot, fx(col), fy(0), H.ITEM, false);
      blitItem(botShot, fx(col), fy(8), H.ITEM, false);
    }
  }

  function drawDm20TagAfter(shotId, elapsed, roundWin) {
    var beatMs = H.EMO97_BEAT_MS || 500;
    var beats = H.EMO97_BEATS || 8;
    var beatIdx = Math.floor(Math.max(0, elapsed) / beatMs);
    var inWindow = beatIdx < beats;
    var poseOn = inWindow && ((beatIdx % 2) === 1);
    blitMon(shotId, fx(DM20_TAG_SLOT.centre), fy(0), H.MON,
      roundWin ? (poseOn ? 'happy' : 'idle0') : (poseOn ? 'angry' : 'idle0'), false);
    if (inWindow) {
      if (roundWin) {
        if (poseOn && H.blitSun97) H.blitSun97(24, 0);
      } else if (H.drawTrainLoseBeats97) {
        H.drawTrainLoseBeats97(elapsed, beatIdx, true);
      }
    }
  }

  function drawDm20Tag() {
    var ph = H.train.phase || 'standoff';
    var shotIdx = Math.min(4, H.train.shot || 0);
    var want = (H.train.pattern || 'A').charAt(shotIdx);
    var shdY = (want === 'A') ? 8 : 0;
    var high = (H.train.lastBtn === 'A');
    var guardId = H.train.guard || H.state.mon;
    var shotId = H.train.shooter || H.state.mon;

    if (H.train.done) {
      var hits = Math.min(5, Math.max(0, H.train.hits || 0));
      var blocks = Math.max(0, 5 - hits);
      drawDm20TagScore(hits, blocks, shotId);
      return;
    }

    var canClip = !!(H.ctx && H.ctx.save && H.ctx.beginPath && H.ctx.rect && H.ctx.clip && H.ctx.restore);
    if (canClip) {
      H.ctx.save();
      H.ctx.beginPath();
      H.ctx.rect(fx(0), fy(0), 32 * H.DOT, 16 * H.DOT);
      H.ctx.clip();
    }

    if (ph === 'intro') {
      drawDm20TagBreak(guardId, shotId, Math.max(0, Date.now() - (H.train.phaseAt || Date.now())));
      if (canClip) H.ctx.restore();
      return;
    }
    if (ph === 'after') {
      drawDm20TagAfter(shotId, Math.max(0, Date.now() - (H.train.phaseAt || Date.now())), !!H.train.lastHit);
      if (canClip) H.ctx.restore();
      return;
    }

    // Standoff: idle0 facing each other, no shield shown (do not telegraph guard choice).
    var fr = (ph === 'shot') ? 'attack' : 'idle0';
    blitMon(guardId, fx(DM20_TAG_SLOT.shadow), fy(0), H.MON, fr, true);
    blitMon(shotId, fx(DM20_TAG_SLOT.self), fy(0), H.MON, fr, false);

    if (ph === 'shot') {
      var elapsed = Math.max(0, Date.now() - (H.train.phaseAt || Date.now()));
      if (H.blitShield97) H.blitShield97(DM20_TAG_SLOT.shield, shdY);
      else drawDots(DM20_TAG_SHIELD, DM20_TAG_SLOT.shield, shdY);
      var shotCol = DM20_TAG_SLOT.shotNear;
      var hit = !!H.train.lastHit;
      if (hit) {
        if (elapsed < DM20_TAG_HIT_NEAR_MS) {
          shotCol = shotDot97(dm20Lerp(DM20_TAG_SLOT.shotNear, DM20_TAG_SLOT.shield, dm20Clamp01(elapsed / DM20_TAG_HIT_NEAR_MS)), DM20_TAG_SLOT.shotNear, DM20_TAG_SLOT.shield);
        } else {
          shotCol = shotDot97(dm20Lerp(DM20_TAG_SLOT.shield, DM20_TAG_SLOT.shotFar, dm20Clamp01((elapsed - DM20_TAG_HIT_NEAR_MS) / DM20_TAG_HIT_FAR_MS)), DM20_TAG_SLOT.shield, DM20_TAG_SLOT.shotFar);
        }
      } else {
        var blockStop = DM20_TAG_SLOT.shield + 8;
        shotCol = shotDot97(dm20Lerp(DM20_TAG_SLOT.shotNear, blockStop, dm20Clamp01(elapsed / Math.max(1, DM20_TAG_HIT_NEAR_MS))), DM20_TAG_SLOT.shotNear, blockStop);
      }
      var shotNm = attackItem(shotId, high ? 'strong' : 'weak');
      blitItem(shotNm, fx(shotCol), fy(high ? 0 : 8), H.ITEM, false);
    }

    if (canClip) H.ctx.restore();
  }

  /* Real JP Ver.20th hardware tag charge:
     - "!" sits at top-left (x = 0, y = 0), leader on the right (x = 16) in attack pose.
     - After "!" disappears, leader crouches (idle1) while 6-4-2 trapezoids run at 1.5x speed (167 ms/step).
     - After locking trapezoids, leader flashes attack then returns to idle1 for mashing;
       power bar sits at x = 7 (1-dot gap after 6-wide trapezoid), empty at 0 presses. */
  var DM20_CHEVRON_HOLLOW = ['..##..', '.#..#.', '#....#'];
  var DM20_CHEVRON_SOLID = ['..##..', '.####.', '######'];
  var DM20_TAG_METER_STEP_MS = 167;
  var DM20_TAG_LOCK_FLASH_MS = 200;
  function drawChevron(rows, col, row) {
    H.ctx.fillStyle = H.INK;
    for (var r = 0; r < rows.length; r++) {
      for (var c = 0; c < rows[r].length; c++) {
        if (rows[r].charAt(c) === '#') H.ctx.fillRect(fx(col + c), fy(row + r), H.DOT, H.DOT);
      }
    }
  }
  function drawMeterStops(idx) {
    var top = Math.max(0, Math.min(3, idx || 0));
    for (var i = 0; i <= top; i++) {
      drawChevron(i === top ? DM20_CHEVRON_SOLID : DM20_CHEVRON_HOLLOW, 0, 13 - i * 4);
    }
  }

  function chargeInIntro(now) {
    var c = H.charge;
    if (!c) return false;
    if (c.postBannerUntil && now < c.postBannerUntil) return true;
    if (c.bannerUntil && now < c.bannerUntil) return true;
    return false;
  }

  function drawClippedMon(monId, xDot, yDot, frame, flip) {
    if (!monId) return;
    if (H.ctx && H.ctx.save && H.ctx.clip) {
      H.ctx.save();
      H.ctx.beginPath();
      H.ctx.rect(fx(0), fy(0), 32 * H.DOT, 16 * H.DOT);
      H.ctx.clip();
      blitMon(monId, fx(xDot), fy(yDot), H.MON, frame, flip);
      H.ctx.restore();
    } else {
      blitMon(monId, fx(xDot), fy(yDot), H.MON, frame, flip);
    }
  }

  function drawCharge() {
    lcdBg();
    if (!H.state) return;
    var now = Date.now();
    var c = H.charge;
    // Real JP Ver.20th hardware pre-charge cutscenes:
    // - Tag: enemy team (leader idle1 + partner attack -> swap leader attack + partner idle1),
    //   then self team (leader idle1 + partner attack -> swap leader attack + partner idle1),
    //   then BATTLE banner -> step right x=8->12->16.
    // - Single: enemy on left (x=0) -> self on right (x=16) -> BATTLE -> wait on right.
    if (c.introEnemyUntil && now < c.introEnemyUntil) {
      if (c.tag) {
        var eBeatTag = Math.max(0, now - (c.introAt || 0)) >= 500 ? 1 : 0;
        var foeLeadFr = eBeatTag ? 'attack' : 'idle1';
        var foePartFr = eBeatTag ? 'idle1' : 'attack';
        if (c.foePartner) drawClippedMon(c.foePartner, -8, 0, foePartFr, true);
        drawClippedMon(c.foe, 8, 0, foeLeadFr, true);
      } else {
        var eBeat = Math.max(0, now - (c.introAt || 0)) >= 400 ? 1 : 0;
        drawClippedMon(c.foe, 0, 0, eBeat ? 'attack' : 'idle1', true);
      }
      return;
    }
    if (c.introSelfUntil && now < c.introSelfUntil) {
      if (c.tag) {
        var sBeatTag = Math.max(0, now - (c.introEnemyUntil || 0)) >= 500 ? 1 : 0;
        var selfLeadFr = sBeatTag ? 'attack' : 'idle1';
        var selfPartFr = sBeatTag ? 'idle1' : 'attack';
        drawClippedMon(H.state.mon, 8, 0, selfLeadFr, false);
        if (c.partner) drawClippedMon(c.partner, 24, 0, selfPartFr, false);
      } else {
        var sBeat = Math.max(0, now - (c.introEnemyUntil || 0)) >= 400 ? 1 : 0;
        drawClippedMon(H.state.mon, 16, 0, sBeat ? 'attack' : 'idle1', false);
      }
      return;
    }
    if (c.bannerUntil && now < c.bannerUntil) {
      drawDots(BATTLE_BANNER_DM20, 0, 0);
      return;
    }
    if (c.postBannerUntil && now < c.postBannerUntil) {
      if (c.tag) {
        var pEl = Math.max(0, now - (c.bannerUntil || 0));
        var px = pEl < 500 ? 8 : (pEl < 1000 ? 12 : 16);
        // After BATTLE banner (real hardware video 0:39.50-0:41.00, 3 x 500ms beats):
        // - Beat 0 (px=8,  0..500ms):    leader idle1  + partner attack
        // - Beat 1 (px=12, 500..1000ms): leader attack + partner idle1
        // - Beat 2 (px=16, 1000..1500ms): leader alone in idle1 -> then attack when "!" appears
        var leadFr = (pEl >= 500 && pEl < 1000) ? 'attack' : 'idle1';
        var partFr = pEl < 500 ? 'attack' : 'idle1';
        drawClippedMon(H.state.mon, px, 0, leadFr, false);
        if (c.partner && px < 16) drawClippedMon(c.partner, px + 16, 0, partFr, false);
      } else {
        blitMon(H.state.mon, fx(16), fy(0), H.MON, 'idle1', false);
      }
      return;
    }
    var ph = c.phase;
    var holdCleared = (ph === 'hold' && c.holdUntil && (c.holdUntil - now) <= 250);
    var monFr = 'idle1';
    if (ph === 'ready') {
      monFr = 'attack';
    } else if (ph === 'meter') {
      monFr = 'idle1';
    } else if (ph === 'go') {
      var lockFlash = !!(c.tag && c.meterLockedAt && (now - c.meterLockedAt) < DM20_TAG_LOCK_FLASH_MS);
      monFr = lockFlash ? 'attack' : 'idle1';
    } else if (ph === 'hold') {
      monFr = 'attack';
    }
    blitMon(H.state.mon, fx(16), fy(0), H.MON, monFr, false);
    if (holdCleared) return;
    if (c.tag) {
      if (ph === 'ready') {
        drawBang(fx(0), fy(0));
      } else if (ph === 'meter') {
        drawMeterStops(c.meterIdx || 0);
      } else if (ph === 'go' || ph === 'hold') {
        drawMeterStops((c.meter || 1) - 1);
        drawPowerBar(fx(7), c.presses, 12, false);
      }
      return;
    }
    // Single: "!" at x=8, then stacked power bar at x=8 (empty at 0 presses).
    if (ph === 'ready') drawBang(fx(8), fy(0));
    else if (ph === 'go' || ph === 'hold') drawPowerBar(fx(8), c.presses, 11, false);
  }

  function drawHpTicks(x, y, hp, maxHp) {
    var i;
    for (i = 0; i < maxHp; i++) {
      H.ctx.fillStyle = i < hp ? H.INK : 'rgba(30, 36, 28, 0.28)';
      H.ctx.fillRect(x + i * H.DOT, y, H.DOT - 1, H.DOT - 1);
    }
  }

  /* Real JP Ver.20th hardware Colosseum Single & Tag battle:
     - Stance: idle1 (crouched) during attack wind-up, incoming defense, dodge jump-back,
       and Tag partner swap hops.
     - Tag Partner Swap (optional 1200 ms before Attack wind-up when a team swapped on hit):
       1) Outgoing teammate slides backward off screen (320 ms, idle1).
       2) Incoming partner enters at 2 dots from edge (idle0), +2 dots (idle1, 4 dots in),
          then 3 hops of (+2 fwd, -2 up) -> (+2 fwd, 0 down) in idle1 to land at homeX
          (2 + 2 + 4 + 4 + 4 = 16 dots = exact homeX), then immediately starts Attack flow.
     - Attack Wind-up (600 ms, 6 discrete 100 ms steps in idle1):
       (+1 back, -1 up) -> (+2, -2) -> (+3, -1) -> (+4, 0) -> (+3, 0) -> (+2, 0),
       then immediately fires!
     - Outgoing (800 ms): attack pose at homeX, shot(s) step 16 dots @ 50 ms/dot (y=0 single; y=0 & 8 double).
     - Incoming + Hit/Dodge (2000 ms total):
       - Hit: 800 ms incoming (16 dots @ 50 ms/dot, idle1 + HP bar) + 1200 ms impact
         (Single: 200 ms white burst -> 200 ms dark burst -> 800 ms hurt + gridded HP bar;
          Tag: 4x250 ms spark ✦ <-> 16x16 hit burst over smooth 32-col HP bar).
       - Dodge: 700 ms incoming stopping 2 dots in front of defender (14 dots @ 50 ms/dot)
         -> 1300 ms dodge: 4 jump-back steps in idle1 (+1,-1 -> +2,-2 -> +3,-1 -> +4,0)
         with HP bar, then 4 walk-forward steps alternating idle0/idle1
         (+3 idle0 -> +2 idle1 -> +1 idle0 -> 0 idle1) flowing straight into Attack flow.
     - Clear (200 ms): brief transition on hit; dodge ends straight at homeX idle1 for next turn. */
  var DM20_BATTLE_SWAP_OUT_MS = 320;
  var DM20_BATTLE_SWAP_STEP_MS = 110;
  var DM20_BATTLE_SWAP_MS = DM20_BATTLE_SWAP_OUT_MS + 8 * DM20_BATTLE_SWAP_STEP_MS; // 1200
  var DM20_BATTLE_WINDUP_STEP_MS = 100;
  var DM20_BATTLE_LAUNCH_MS = 6 * DM20_BATTLE_WINDUP_STEP_MS; // 600
  var DM20_BATTLE_SHOT_MS = 800;
  var DM20_BATTLE_IN_MS = 800;
  var DM20_BATTLE_IN_DODGE_MS = 700;
  var DM20_BATTLE_HIT_MS = 1200;
  var DM20_BATTLE_DODGE_MS = 1300;
  var DM20_BATTLE_CLEAR_MS = 200;
  var DM20_BATTLE_STEP_MS = DM20_BATTLE_LAUNCH_MS + DM20_BATTLE_SHOT_MS + DM20_BATTLE_IN_MS + DM20_BATTLE_HIT_MS + DM20_BATTLE_CLEAR_MS; // 3600
  var DM20_BATTLE_END_MS = 4000;

  /* 6-step attack wind-up table: [backDots, yDot] in idle1. */
  var DM20_ATK_WINDUP = [
    [1, -1], [2, -2], [3, -1], [4, 0], [3, 0], [2, 0]
  ];
  /* 8-step Tag partner entry table: [fwdDotsFromEdge, jumpTop, frame].
     v314: airborne beats (indices 2, 4, 6 = 3rd, 5th, 7th steps) switch to
     tall idle0 and align its top opaque pixel flush with LCD row 0 (y = -minY). */
  var DM20_TAG_SWAP_STEPS = [
    [2,  false, 'idle0'],
    [4,  false, 'idle1'],
    [6,  true,  'idle0'],
    [8,  false, 'idle1'],
    [10, true,  'idle0'],
    [12, false, 'idle1'],
    [14, true,  'idle0'],
    [16, false, 'idle1']
  ];

  function tagSwapJumpY(monId) {
    if (H.monTopGapDots) {
      var top = H.monTopGapDots(monId, 'idle0');
      if (typeof top === 'number' && top >= 0) return top ? -top : 0;
    }
    var atlas = root && root.SpriteAtlas;
    var sp = atlas && atlas.SPRITES && atlas.SPRITES[monId];
    var rows = sp && sp.frames && sp.frames.idle0;
    if (rows && rows.length) {
      var dotRows = Math.max(1, Math.round(rows.length / 16));
      for (var r = 0; r < rows.length; r++) {
        if (/[^0]/.test(rows[r])) {
          var minY = Math.floor(r / dotRows);
          return minY ? -minY : 0;
        }
      }
    }
    return 0;
  }

  function turnHasTagSwap(bfx, idx) {
    if (!bfx || !bfx.tag || !bfx.log || idx <= 0 || idx >= bfx.log.length) return false;
    var cur = bfx.log[idx];
    var prev = bfx.log[idx - 1];
    if (!cur || !prev || !prev.hit) return false;
    if (cur.side === 'self' && prev.side === 'foe' && bfx.partner) return true;
    if (cur.side === 'foe' && prev.side === 'self' && bfx.foePartner) return true;
    return false;
  }

  function battleTurnDurationMs(bfx, idx) {
    return DM20_BATTLE_STEP_MS + (turnHasTagSwap(bfx, idx) ? DM20_BATTLE_SWAP_MS : 0);
  }

  function battleStepsMs(bfx) {
    if (!bfx || !bfx.log) return 0;
    var total = 0;
    for (var i = 0; i < bfx.log.length; i++) total += battleTurnDurationMs(bfx, i);
    return total;
  }

  function battleEndMs(bfx) {
    if (!bfx) return DM20_BATTLE_END_MS;
    if (bfx.result === 'draw') return 2500;
    return 4000;
  }

  /* Real hardware 8x8 win celebration sun (video 1:22.50 / 1:24.50). */
  var DM20_SUN_8X8 = [
    '.#..#..#',
    '..#....#',
    '...##...',
    '#.#..#.#',
    '...#..#.',
    '...##...',
    '..#..#..',
    '.#....#.'
  ];
  function drawDm20Pattern(rows, col, row) {
    H.ctx.fillStyle = H.INK;
    for (var r = 0; r < rows.length; r++) {
      for (var c = 0; c < rows[r].length; c++) {
        if (rows[r].charAt(c) === '#') H.ctx.fillRect(fx(col + c), fy(row + r), H.DOT, H.DOT);
      }
    }
  }
  var DM20_SKULL_7X8 = [
    '.......',
    '#.##.#.',
    '#######',
    '#######',
    '#..#..#',
    '#######',
    '.#####.',
    '.#...#.'
  ];
  function drawDm20Sun(col, row) {
    if (H.blitSun97) { H.blitSun97(col, row); return; }
    drawDm20Pattern(DM20_SUN_8X8, col, row);
  }
  function drawDm20Skull(col, row) {
    var I = H.items && H.items();
    if (I && I.ITEMS && I.ITEMS.skull97_v2) {
      blitItem('skull97_v2', fx(col), fy(row), H.ITEM, false);
      return;
    }
    // 7-wide skull97_v2 right-aligned inside the 8-wide middle gap (col blank, col+1..col+7 inked)
    drawDm20Pattern(DM20_SKULL_7X8, col + 1, row);
  }
  function drawFourCornerSuns() {
    drawDm20Sun(0, 0);
    drawDm20Sun(0, 8);
    drawDm20Sun(24, 0);
    drawDm20Sun(24, 8);
  }
  function drawFourCornerSkulls() {
    drawDm20Skull(0, 0);
    drawDm20Skull(0, 8);
    drawDm20Skull(24, 0);
    drawDm20Skull(24, 8);
  }

  function dm20HpSegs(hp, hpMax) {
    if (!hpMax || hp <= 0) return 0;
    return Math.max(1, Math.min(10, Math.ceil((hp / hpMax) * 10)));
  }

  function drawDm20BattleShot(name, col, yDot, flip) {
    if (name === 'poop97') flip = false;
    H.ctx.save();
    H.ctx.beginPath();
    H.ctx.rect(fx(0), fy(0), 32 * H.DOT, 16 * H.DOT);
    H.ctx.clip();
    blitItem(name, fx(Math.round(col)), fy(yDot), H.ITEM, flip);
    H.ctx.restore();
  }

  function drawDm20Battle() {
    var self = H.state && H.state.mon;
    var log = H.battleFx.log || [];
    var hpMax = H.battleFx.hpMax || 10;
    var ms = (typeof H.battleFx.ms === 'number') ? H.battleFx.ms
      : (H.battleFx.at ? Math.max(0, Date.now() - H.battleFx.at) : (H.battleFx.t || 0) * 500);
    var totalStepsMs = battleStepsMs(H.battleFx);
    var idx = log.length;
    var subMs = 0;
    var accMs = 0;
    for (var ti = 0; ti < log.length; ti++) {
      var td = battleTurnDurationMs(H.battleFx, ti);
      if (ms < accMs + td) {
        idx = ti;
        subMs = ms - accMs;
        break;
      }
      accMs += td;
    }
    var over = idx >= log.length;

    if (over) {
      var overMs = Math.max(0, ms - totalStepsMs);
      var beat = Math.floor(overMs / 500);
      var on = (beat % 2) === 1;
      if (H.battleFx.result === 'win') {
        if (H.battleFx.tag && H.battleFx.partner) {
          // Real JP Ver.20th hardware 3-stage Tag victory (2 Hz blinking, grounded, no 1-dot hop):
          // Stage 1 (0..1000 ms): Fighter 1 solo centered + 4 corner suns
          // Stage 2 (1000..2000 ms): Partner solo centered + 4 corner suns
          // Stage 3 (2000..4000 ms): Left 12 cols (-4..11, facing right) + Right 12 cols (20..31, facing left)
          //                          with 2 stacked 8x8 suns filling the 8-col middle gap (12..19), 2 Hz blink
          if (overMs < 1000) {
            blitMon(self, fx(8), fy(0), H.MON, on ? 'happy' : 'idle0', false);
            if (on) drawFourCornerSuns();
          } else if (overMs < 2000) {
            blitMon(H.battleFx.partner, fx(8), fy(0), H.MON, on ? 'happy' : 'idle0', false);
            if (on) drawFourCornerSuns();
          } else {
            drawClippedMon(self, -4, 0, on ? 'happy' : 'idle0', true);
            drawClippedMon(H.battleFx.partner, 20, 0, on ? 'happy' : 'idle0', false);
            if (on) {
              drawDm20Sun(12, 0);
              drawDm20Sun(12, 8);
            }
          }
        } else {
          // Single victory: centered on ground + 4 corner suns blinking at 2 Hz
          blitMon(self, fx(8), fy(0), H.MON, on ? 'happy' : 'idle0', false);
          if (on) drawFourCornerSuns();
        }
      } else if (H.battleFx.result === 'draw') {
        var drawHop = (animTick() % 2) === 1;
        if (H.battleFx.tag && H.battleFx.partner) {
          blitMon(self, fx(0), fy(0), H.MON, drawHop ? 'idle1' : 'idle0', true);
          blitMon(H.battleFx.partner, fx(16), fy(0), H.MON, drawHop ? 'idle1' : 'idle0', false);
        } else {
          blitMon(self, fx(8), fy(0), H.MON, drawHop ? 'idle1' : 'idle0', false);
        }
      } else {
        // v313 (Bandai Ver.20th manual p. 18 & hardware parity): defeat uses downcast hurt pose
        // (no angry, no vertical hop) blinking at 2 Hz with Ver.20th horned skulls (skull97_v2):
        // - Single: centered (8, 0) + 4 corner skulls blinking at 2 Hz
        // - Tag: left (-4..11) & right (20..31) unflipped + 2 stacked center skulls (12, 0)/(12, 8) blinking at 2 Hz
        if (H.battleFx.tag && H.battleFx.partner) {
          drawClippedMon(self, -4, 0, on ? 'hurt' : 'idle0', false);
          drawClippedMon(H.battleFx.partner, 20, 0, on ? 'hurt' : 'idle0', false);
          if (on) {
            drawDm20Skull(12, 0);
            drawDm20Skull(12, 8);
          }
        } else {
          blitMon(self, fx(8), fy(0), H.MON, on ? 'hurt' : 'idle0', false);
          if (on) drawFourCornerSkulls();
        }
      }
      return;
    }

    var cur = log[idx];
    var selfAtk = cur.side === 'self';
    var hasSwap = turnHasTagSwap(H.battleFx, idx);

    /* Bandai manual pp. 16-17: in Tag battle, a team swaps to its partner
       whenever that team takes damage (hit === true) on a completed turn. */
    var selfMon = self, foeMon = H.battleFx.foe;
    if (H.battleFx.tag) {
      var selfDmgCount = 0, foeDmgCount = 0;
      for (var si = 0; si < idx && si < log.length; si++) {
        if (log[si].side === 'foe' && log[si].hit) selfDmgCount++;
        if (log[si].side === 'self' && log[si].hit) foeDmgCount++;
      }
      if (H.battleFx.partner && (selfDmgCount % 2) === 1) selfMon = H.battleFx.partner;
      if (H.battleFx.tag && H.battleFx.foePartner && (foeDmgCount % 2) === 1) foeMon = H.battleFx.foePartner;
    }

    var shooter = selfAtk ? selfMon : foeMon;
    var homeX = selfAtk ? 16 : 0;
    var backDir = selfAtk ? 1 : -1;
    var atkVar, isDouble;
    if (cur.rank) {
      atkVar = (cur.rank === 'weak' || cur.rank === 'doubleWeak') ? 'weak' : 'strong';
      isDouble = (cur.rank === 'doubleWeak' || cur.rank === 'doubleStrong' || cur.rank === 'critical');
    } else {
      atkVar = (cur.dmg != null && cur.dmg <= 1) ? 'weak' : 'strong';
      isDouble = (cur.dmg >= 3);
    }
    var shotName = attackItem(shooter, atkVar);

    /* Optional Sub-phase 0 (Tag partner swap, 0..1200 ms):
       1) Outgoing teammate slides backward off screen (0..320 ms, idle1).
       2) Incoming partner enters at 2 dots from edge (idle0), +2 (idle1, 4 dots in),
          then 3 hops switching to tall idle0 flushed to row 0 (y = -minY) and landing
          in idle1 at y = 0 until reaching homeX. */
    if (hasSwap) {
      if (subMs < DM20_BATTLE_SWAP_MS) {
        if (subMs < DM20_BATTLE_SWAP_OUT_MS) {
          var prevShooter = selfAtk
            ? ((selfMon === self) ? H.battleFx.partner : self)
            : ((foeMon === H.battleFx.foe) ? H.battleFx.foePartner : H.battleFx.foe);
          var outDots = Math.round((subMs / DM20_BATTLE_SWAP_OUT_MS) * 16);
          drawClippedMon(prevShooter, homeX + outDots * backDir, 0, 'idle1', !selfAtk);
        } else {
          var stepIdx = Math.min(DM20_TAG_SWAP_STEPS.length - 1,
            Math.floor((subMs - DM20_BATTLE_SWAP_OUT_MS) / DM20_BATTLE_SWAP_STEP_MS));
          var sw = DM20_TAG_SWAP_STEPS[stepIdx];
          var edgeX = selfAtk ? 32 : -16;
          var fwdDir = -backDir;
          var swY = sw[1] ? tagSwapJumpY(shooter) : 0;
          drawClippedMon(shooter, edgeX + sw[0] * fwdDir, swY, sw[2], !selfAtk);
        }
        return;
      }
      subMs -= DM20_BATTLE_SWAP_MS;
    }

    /* Sub-phase 1 (0..600 ms): 6-step Attack wind-up in idle1:
       (+1,-1) -> (+2,-2) -> (+3,-1) -> (+4,0) -> (+3,0) -> (+2,0), then immediately fires! */
    if (subMs < DM20_BATTLE_LAUNCH_MS) {
      var wIdx = Math.min(DM20_ATK_WINDUP.length - 1, Math.floor(subMs / DM20_BATTLE_WINDUP_STEP_MS));
      var wStep = DM20_ATK_WINDUP[wIdx];
      drawClippedMon(shooter, homeX + wStep[0] * backDir, wStep[1], 'idle1', !selfAtk);
      return;
    }

    /* Sub-phase 2 (600..1400 ms): attacker fires across 16 whole LCD dots at 50 ms/dot (0.020 dot/ms), no HP bar.
       Both Single and Tag fire single shots at y = 0 (top half) and double/critical at y = 0 & y = 8. */
    var shotStart = DM20_BATTLE_LAUNCH_MS;
    if (subMs < shotStart + DM20_BATTLE_SHOT_MS) {
      var shotMs = subMs - shotStart;
      var dOut = Math.min(15, Math.floor((shotMs / DM20_BATTLE_SHOT_MS) * 16));
      if (selfAtk) {
        blitMon(selfMon, fx(16), fy(0), H.MON, 'attack', false);
        var outColL = 8 - dOut;
        if (isDouble) {
          drawDm20BattleShot(shotName, outColL, 0, false);
          drawDm20BattleShot(shotName, outColL, 8, false);
        } else {
          drawDm20BattleShot(shotName, outColL, 0, false);
        }
      } else {
        blitMon(foeMon, fx(0), fy(0), H.MON, 'attack', true);
        var outColR = 16 + dOut;
        if (isDouble) {
          drawDm20BattleShot(shotName, outColR, 0, true);
          drawDm20BattleShot(shotName, outColR, 8, true);
        } else {
          drawDm20BattleShot(shotName, outColR, 0, true);
        }
      }
      return;
    }

    var prevEntry = idx > 0 ? log[idx - 1] : null;
    var prevHp = selfAtk ? (prevEntry ? prevEntry.foeHp : hpMax) : (prevEntry ? prevEntry.selfHp : hpMax);
    var postHp = selfAtk ? cur.foeHp : cur.selfHp;
    var prevSegs = dm20HpSegs(prevHp, hpMax);
    var postSegs = dm20HpSegs(postHp, hpMax);
    var isGriddedHp = !H.battleFx.tag;
    var defMon = selfAtk ? foeMon : selfMon;
    var defX = selfAtk ? 0 : 16;
    var defFlip = selfAtk;
    var defBackDir = selfAtk ? -1 : 1;

    /* Sub-phase 3 (Incoming): defender crouches in idle1 WITH bottom HP bar!
       - Hit: 800 ms (16 dots @ 50 ms/dot) reaching defender.
       - Dodge: 700 ms (14 dots @ 50 ms/dot) stopping 2 dots in front of defender
         (col 18 in front of foe 0..15; col 6 -> right edge 14 in front of self 16..31)
         and immediately triggering the dodge! */
    var inStart = shotStart + DM20_BATTLE_SHOT_MS;
    var inDur = cur.hit ? DM20_BATTLE_IN_MS : DM20_BATTLE_IN_DODGE_MS;
    if (subMs < inStart + inDur) {
      var inMs = subMs - inStart;
      var maxDots = cur.hit ? 16 : 14;
      var dIn = Math.min(maxDots - 1, Math.floor((inMs / inDur) * maxDots));
      if (selfAtk) {
        blitMon(foeMon, fx(0), fy(0), H.MON, 'idle1', true);
        var inColL = 31 - dIn;
        if (isDouble) {
          drawDm20BattleShot(shotName, inColL, 0, false);
          drawDm20BattleShot(shotName, inColL, 8, false);
        } else {
          drawDm20BattleShot(shotName, inColL, 0, false);
        }
      } else {
        blitMon(selfMon, fx(16), fy(0), H.MON, 'idle1', false);
        var inColR = -7 + dIn;
        if (isDouble) {
          drawDm20BattleShot(shotName, inColR, 0, true);
          drawDm20BattleShot(shotName, inColR, 8, true);
        } else {
          drawDm20BattleShot(shotName, inColR, 0, true);
        }
      }
      drawDm20BattleHpBar(prevSegs, prevSegs, -1, isGriddedHp);
      return;
    }

    /* Sub-phase 4: Impact (1200 ms) OR Dodge (1300 ms). */
    var hitStart = inStart + inDur;
    var hitDur = cur.hit ? DM20_BATTLE_HIT_MS : DM20_BATTLE_DODGE_MS;
    if (subMs < hitStart + hitDur) {
      var holdMs = subMs - hitStart;
      if (cur.hit) {
        if (!H.battleFx.tag) {
          // Single Colosseum hardware hit (單人競技場.mp4 0:18.3-0:19.9 / 0:23.1-0:24.5):
          // 0..200 ms white full-screen jagged burst -> 200..400 ms dark jagged burst ->
          // 400..1200 ms defender hurt pose over 10-box gridded HP bar blinking lost boxes.
          if (holdMs < 400) {
            if (H.drawHitBurst) drawHitBurst(holdMs >= 200);
            else drawDm20ColorPattern(DM20_BLAST_LARGE, DM20_BLAST_PAL, defX, 0);
          } else {
            blitMon(defMon, fx(defX), fy(0), H.MON, 'hurt', defFlip);
            drawDm20BattleHpBar(prevSegs, postSegs, holdMs - 400, true);
          }
        } else {
          // Tag Colosseum hardware hit (v318: Ver.20th 3ZHCI8jMrDI + 0ZjH4Sc_Rps):
          // 4 alternating 250 ms beats of DMC-coloured 8x8 hollow star <-> 16x16 diagonal-X burst.
          var hitBeat = Math.floor(holdMs / 250);
          if (postHp <= 0 && holdMs >= 950) {
            blitMon(defMon, fx(defX), fy(0), H.MON, 'hurt', defFlip);
          } else if (holdMs >= 1000) {
            drawDm20ColorPattern(DM20_BLAST_LARGE, DM20_BLAST_PAL, defX, 0);
          } else if ((hitBeat % 2) === 0) {
            drawDm20ColorPattern(DM20_HIT_SPARK, DM20_BLAST_PAL, defX + 4, 4);
          } else {
            drawDm20ColorPattern(DM20_BLAST_LARGE, DM20_BLAST_PAL, defX, 0);
          }
          if (holdMs < 500) {
            drawDm20BattleHpBar(prevSegs, prevSegs, -1, false);
          } else {
            drawDm20BattleHpBar(prevSegs, postSegs, holdMs - 500, false);
          }
        }
      } else {
        // Real JP Ver.20th hardware dodge (triggered 2 dots before impact):
        // Part A (0..700 ms): 4-step jump back in idle1:
        //   (+1,-1) -> (+2,-2) -> (+3,-1) -> (+4,0) with HP bar visible.
        // Part B (700..1300 ms): 4-step walk forward alternating tall idle0 / crouched idle1:
        //   (+3 idle0) -> (+2 idle1) -> (+1 idle0) -> (0 idle1), ready for Attack flow!
        var dBack = 0, dY = 0, dFr = 'idle1', showHp = true;
        if (holdMs < 130) { dBack = 1; dY = -1; }
        else if (holdMs < 260) { dBack = 2; dY = -2; }
        else if (holdMs < 390) { dBack = 3; dY = -1; }
        else if (holdMs < 700) { dBack = 4; dY = 0; }
        else {
          showHp = false;
          if (holdMs < 850) { dBack = 3; dFr = 'idle0'; }
          else if (holdMs < 1000) { dBack = 2; dFr = 'idle1'; }
          else if (holdMs < 1150) { dBack = 1; dFr = 'idle0'; }
          else { dBack = 0; dFr = 'idle1'; }
        }
        drawClippedMon(defMon, defX + dBack * defBackDir, dY, dFr, defFlip);
        if (showHp) drawDm20BattleHpBar(prevSegs, prevSegs, -1, isGriddedHp);
      }
      return;
    }

    /* Sub-phase 5 (3400..3600 ms):
       - After dodge: hold defender at homeX in idle1 straight into next turn's attack.
       - Single Colosseum after non-KO hit: HP bar disappears, defender stays in place
         and switches to idle1 straight into next turn's attack flow (no blank flash).
       - Tag after hit / KO: brief blank transition. */
    if (!cur.hit || (!H.battleFx.tag && postHp > 0)) {
      drawClippedMon(defMon, defX, 0, 'idle1', defFlip);
    }
  }

  /* Single vs Tag bottom HP bar dispatcher:
     - Single Colosseum (10 HP, 單人競技場.mp4): 10 discrete gridded cells spanning
       the full 32-col LCD (cols 0..31, rows 12..15): boxes 1..9 are 2x2 dots
       (dividers at 0, 3, ..., 24), and the rightmost 10th box is 3x2 dots
       (cols 28..30, divider at 27, right border at 31) so the bar fills all 32 cols.
     - Tag Colosseum (30 HP, Round 91-100): smooth 32-col bar (cols 0..31, inner 30 cols)
       without internal dividers. */
  function drawDm20BattleHpBar(prevSegs, postSegs, holdMs, gridded) {
    if (!gridded) {
      drawDm20LinkHpBar(prevSegs, postSegs, holdMs);
      return;
    }
    var totalSegs = 10;
    var safePrev = Math.max(0, Math.min(totalSegs, Number(prevSegs) || 0));
    var safePost = Math.max(0, Math.min(totalSegs, Number(postSegs) || 0));

    // Blink lost boxes twice over 0..800 ms (0..200 post, 200..400 prev, 400..600 post, 600..800 post)
    var showPrev = false;
    if (typeof holdMs === 'number' && holdMs >= 200 && holdMs < 400 && safePrev > safePost) {
      showPrev = true;
    }
    var activeSegs = showPrev ? safePrev : safePost;
    var lostSegs = totalSegs - activeSegs;

    var D = H.DOT;
    H.ctx.save();
    // Paper mask over all 10 cell interiors (cols 1..30, rows 13..14) so feet never bleed through.
    H.ctx.fillStyle = H.PAPER || '#c6cbb8';
    H.ctx.fillRect(fx(1), fy(13), 30 * D, 2 * D);
    H.ctx.fillStyle = H.INK;
    // Outer top/bottom borders spanning full 32 LCD columns (cols 0..31)
    H.ctx.fillRect(fx(0), fy(12), 32 * D, D);
    H.ctx.fillRect(fx(0), fy(15), 32 * D, D);
    // 10 left/inner dividers at cols 0, 3, 6, ..., 27 + right outer border at col 31 (10th box is 3 cols wide)
    for (var b = 0; b < totalSegs; b++) {
      H.ctx.fillRect(fx(b * 3), fy(12), D, 4 * D);
    }
    H.ctx.fillRect(fx(31), fy(12), D, 4 * D);
    // Fill lost HP boxes from left (boxes 0..8 are 2x2, rightmost box 9 is 3x2)
    for (var fi = 0; fi < lostSegs; fi++) {
      var boxW = (fi === totalSegs - 1) ? 3 : 2;
      H.ctx.fillRect(fx(1 + fi * 3), fy(13), boxW * D, 2 * D);
    }
    H.ctx.restore();
  }

  // Real JP Ver.20th hardware bottom HP bar (video Round 91-100 0:50.0 / 0:55.0):
  // - Full 32-column frame: left col 0, right col 31, top row 12, bottom row 15.
  // - Inner 30 columns (col 1..30, rows 13..14) masked to LCD paper, then filled
  //   from left in INK for HP lost (empty at full HP, solid black at 0 HP).
  function drawDm20LinkHpBar(prevSegs, postSegs, holdMs) {
    var totalSegs = 10;
    var innerCols = 30;  // col 1..30

    var safePrev = Math.max(0, Math.min(totalSegs, Number(prevSegs) || 0));
    var safePost = Math.max(0, Math.min(totalSegs, Number(postSegs) || 0));

    var showPrev = false;
    if (typeof holdMs === 'number' && holdMs >= 250 && holdMs < 500 && safePrev > safePost) {
      showPrev = true;
    }
    var activeSegs = showPrev ? safePrev : safePost;
    var lostSegs = totalSegs - activeSegs;
    var fillCols = lostSegs <= 0 ? 0 : (activeSegs <= 0 ? innerCols : Math.round(lostSegs * innerCols / totalSegs));

    var D = H.DOT;
    H.ctx.save();
    // Hardware sits the bar on rows 12..15 over the feet. Empty interior
    // cells must be LCD paper (not transparent) so sprite pixels do not show through.
    H.ctx.fillStyle = H.PAPER || '#c6cbb8';
    H.ctx.fillRect(fx(1), fy(13), innerCols * D, 2 * D);
    // Full 32-column outer frame (cols 0..31, rows 12..15) + lost HP filled from left
    H.ctx.fillStyle = H.INK;
    H.ctx.fillRect(fx(0), fy(12), D, 4 * D);
    H.ctx.fillRect(fx(31), fy(12), D, 4 * D);
    H.ctx.fillRect(fx(0), fy(12), 32 * D, D);
    H.ctx.fillRect(fx(0), fy(15), 32 * D, D);
    if (fillCols > 0) H.ctx.fillRect(fx(1), fy(13), fillCols * D, 2 * D);
    H.ctx.restore();
  }

  function renderDm20LinkFrame(v) {
    var selfMain = (H.state && H.state.mon) || v.mySpecies;
    var foeMain = v.oppSpecies || (H.battleFx && H.battleFx.foe) || 'gabumon';
    var isTag = !!(v.mode === 'tag' && v.myPartner);
    var selfPartner = isTag ? v.myPartner : null;
    var foePartner = (isTag && v.oppPartner) ? v.oppPartner : null;
    var ms = v.ms || 0;
    var effectiveWon = H.linkEnded ? !!H.linkResultWon : !!v.won;
    var hasDecidedResult = !!(v.outcomeReady || H.linkEnded || v.done);
    var win = hasDecidedResult && effectiveWon;
    var loss = hasDecidedResult && !effectiveWon;
    var ph = battle97Phase(ms, win, loss);

    var syncHits = Array.isArray(v.hits) ? v.hits.slice(0, 4) : [false, false, false, false];
    while (syncHits.length < 4) syncHits.push(false);
    if (loss) syncHits[3] = true;

    lcdBg();

    // 1. 開場 Banner 使用 20 週年專屬點陣圖
    if (ph === 'banner') {
      drawDots(BATTLE_BANNER_DM20, 0, 0);
      return;
    }

    // 2a. DM20 Link Result (v313 + v321): unified with DM20 Colosseum Single & Tag victory/defeat
    if (ph === 'result') {
      var resElapsed = Math.max(0, ms - 23500);
      var resBeat = Math.floor(resElapsed / 500);
      var maxBeats = H.EMO97_BEATS || 8;
      var onRes = resBeat < maxBeats && ((resBeat % 2) === 0);
      if (!isTag || !selfPartner) {
        blitMon(selfMain, fx(8), fy(0), H.MON, win ? (onRes ? 'happy' : 'idle0') : (onRes ? 'hurt' : 'idle0'), false);
        if (onRes) {
          if (win) drawFourCornerSuns();
          else drawFourCornerSkulls();
        }
        return;
      }
      if (win) {
        // 3-stage Ver.20th Tag victory: main solo -> partner solo -> both facing center + 2 stacked suns
        if (resElapsed < 1000) {
          blitMon(selfMain, fx(8), fy(0), H.MON, onRes ? 'happy' : 'idle0', false);
          if (onRes) drawFourCornerSuns();
        } else if (resElapsed < 2000) {
          blitMon(selfPartner, fx(8), fy(0), H.MON, onRes ? 'happy' : 'idle0', false);
          if (onRes) drawFourCornerSuns();
        } else {
          drawClippedMon(selfMain, -4, 0, onRes ? 'happy' : 'idle0', true);
          drawClippedMon(selfPartner, 20, 0, onRes ? 'happy' : 'idle0', false);
          if (onRes) {
            drawDm20Sun(12, 0);
            drawDm20Sun(12, 8);
          }
        }
      } else {
        // Ver.20th Tag defeat: both unflipped hurt/idle0 + 2 stacked center horned skulls
        drawClippedMon(selfMain, -4, 0, onRes ? 'hurt' : 'idle0', false);
        drawClippedMon(selfPartner, 20, 0, onRes ? 'hurt' : 'idle0', false);
        if (onRes) {
          drawDm20Skull(12, 0);
          drawDm20Skull(12, 8);
        }
      }
      return;
    }

    // 2b. Intro / VS / Ready / Hold 階段
    if (ph === 'intro' && isTag && selfPartner) {
      // DM20 Tag pre-battle duo lineup: main & partner alternate idle1 / attack
      var introBeat = Math.floor(Math.max(0, ms - 3000) / 500) % 2;
      drawClippedMon(selfMain, 0, 0, introBeat === 0 ? 'idle1' : 'attack', false);
      drawClippedMon(selfPartner, 16, 0, introBeat === 0 ? 'attack' : 'idle1', false);
      return;
    }
    if (ph === 'vs' || ph === 'intro' || ph === 'ready' || (ph === 'hold' && ms >= 23500)) {
      drawBattle1997({
        t: Math.floor(ms / 500),
        ms: ms,
        foe: foeMain,
        result: hasDecidedResult ? (effectiveWon ? 'win' : 'loss') : '',
        hits: syncHits,
        dodged: syncHits.map(function (h, idx) {
          return (idx === 3 && loss) ? false : (h === false);
        }),
        active: true
      });
      return;
    }

    // 3. 四回合交鋒（7500ms ~ 23500ms，每回合 4000ms，與 1997 版完全同步）
    var rel = Math.max(0, ms - 7500);
    var round = Math.min(3, Math.floor(rel / 4000));
    var u = rel - round * 4000;
    var isRound4 = (round === 3);

    // v321: in Tag mode, rotate active self/foe fighter based on prior hits / activeSlots
    var mySlots = Array.isArray(v.myActiveSlots) ? v.myActiveSlots : null;
    var oppSlots = Array.isArray(v.oppActiveSlots) ? v.oppActiveSlots : null;
    var selfSlotAt = function (rIdx) {
      if (!isTag || !selfPartner) return 0;
      if (mySlots && typeof mySlots[rIdx] === 'number') return mySlots[rIdx] ? 1 : 0;
      var hitsBefore = 0;
      for (var k = 0; k < rIdx; k++) if (syncHits[k]) hitsBefore++;
      return (hitsBefore % 2) === 1 ? 1 : 0;
    };
    var curSelfSlot = selfSlotAt(round);
    var prevSelfSlot = round > 0 ? selfSlotAt(round - 1) : curSelfSlot;
    var didSelfSwap = !!(isTag && selfPartner && round > 0 && curSelfSlot !== prevSelfSlot);
    var self = (curSelfSlot === 1 && selfPartner) ? selfPartner : selfMain;
    var foe = (isTag && foePartner && oppSlots && oppSlots[round] === 1) ? foePartner : foeMain;

    function shotAtClipped(name, col, y, flip) {
      if (name === 'poop97') flip = false;
      H.ctx.save();
      H.ctx.beginPath();
      H.ctx.rect(fx(0), fy(0), 32 * H.DOT, 16 * H.DOT);
      H.ctx.clip();
      blitItem(name, fx(col), fy(y), H.ITEM, flip);
      H.ctx.restore();
    }

    // 3a. 我方攻擊階段（u: 0 ~ 1000ms）：Tag 換人先播換人跳躍進場，再發射攻擊；第 4 回合贏家雙發
    if (ph === 'shot') {
      var swapWindow = didSelfSwap ? 450 : 0;
      if (didSelfSwap && u < swapWindow) {
        if (u < 130) {
          var prevSelf = (curSelfSlot === 1) ? selfMain : selfPartner;
          var outDots = Math.round((u / 130) * 16);
          drawClippedMon(prevSelf, 16 + outDots, 0, 'idle1', false);
        } else {
          var swIdx = Math.min(DM20_TAG_SWAP_STEPS.length - 1,
            Math.floor(((u - 130) / (swapWindow - 130)) * DM20_TAG_SWAP_STEPS.length));
          var sw = DM20_TAG_SWAP_STEPS[swIdx];
          var swY = sw[1] ? tagSwapJumpY(self) : 0;
          drawClippedMon(self, 32 - sw[0], swY, sw[2], false);
        }
        return;
      }
      var shotSpan = Math.max(1, 1000 - swapWindow);
      var pOut = Math.max(0, Math.min(1, (u - swapWindow) / shotSpan));
      var outCol = shotDot97(8 - pOut * 12, 8, -4);
      var selfAtk = attackItem(self);
      blitMon(self, fx(16), fy(0), H.MON, 'attack', false);
      shotAtClipped(selfAtk, outCol, 0, false);
      if (isRound4 && win && !loss) {
        shotAtClipped(selfAtk, outCol, 8, false);
      }
      return;
    }

    // 計算本回合血條格數（第 4 回合贏家必閃避不扣血、輸家必命中且血條歸 0）
    var prevSegs = typeof v.myPrevHpSegments === 'number' ? v.myPrevHpSegments : 10;
    var postSegs = typeof v.myPostHpSegments === 'number' ? v.myPostHpSegments : prevSegs;
    var roundDodged = (isRound4 && hasDecidedResult) ? win : (syncHits[round] === false);

    if (roundDodged) {
      postSegs = prevSegs;
    } else if (isRound4 && loss) {
      postSegs = 0;
    } else if (postSegs >= prevSegs && prevSegs > 0) {
      postSegs = prevSegs - 1;
    }

    // 3b. 對手攻擊階段（u: 1000 ~ 2000ms）：顯示扣血前血條；第 4 回合輸家承受雙發（row 0 與 row 8）
    if (ph === 'incoming') {
      var pIn = Math.max(0, Math.min(1, (u - 1000) / 1000));
      var inCol = shotDot97(-4 + pIn * 12, -4, 8);
      var foeAtk = attackItem(foe);
      blitMon(self, fx(16), fy(0), H.MON, 'idle0', false);
      shotAtClipped(foeAtk, inCol, 0, true);
      if (isRound4 && loss && !win) {
        shotAtClipped(foeAtk, inCol, 8, true);
      }
      drawDm20LinkHpBar(prevSegs, prevSegs, -1);
      return;
    }

    // 3c. 命中 / 閃避判定階段（u: 2000 ~ 3000ms）
    // v316: 對齊單人競技場規格，命中僅短閃 2 拍（400ms：0..199 白底、200..399 黑底）即切入 hurt + 血條閃爍
    if (ph === 'hit') {
      var bu = u - 2000;
      if (roundDodged) {
        var sp = root.SpriteAtlas && root.SpriteAtlas.SPRITES && root.SpriteAtlas.SPRITES[self];
        var hasBack = !!(sp && sp.frames && sp.frames.back);
        var hasDodge = !!(sp && sp.frames && sp.frames.dodge);
        var dodgeFr = hasBack ? 'back' : (hasDodge ? 'dodge' : ((Math.floor(bu / 250) % 2) === 0 ? 'idle0' : 'idle1'));
        var dodgeFlip = !(hasBack || hasDodge);
        blitMon(self, fx(16), fy(0), H.MON, dodgeFr, dodgeFlip);
        drawDm20LinkHpBar(prevSegs, prevSegs, -1);
      } else if (bu < 400) {
        drawHitBurst(bu >= 200);
      } else {
        blitMon(self, fx(16), fy(0), H.MON, 'hurt', false);
        drawDm20LinkHpBar(prevSegs, postSegs, bu - 400);
      }
      return;
    }

    // 3d. 回合收尾階段（u: 3000 ~ 4000ms）：延續受擊姿勢（u < 3200 為滿 800ms hurt + 血格閃爍），之後回 idle0
    var postBurstMs = u - 2400;
    var selfFr = (!roundDodged && postBurstMs < 800) ? 'hurt' : 'idle0';
    blitMon(self, fx(16), fy(0), H.MON, selfFr, false);
    drawDm20LinkHpBar(prevSegs, postSegs, roundDodged ? -1 : postBurstMs);
  }

  function drawDm20LinkBattle() {
    if (H.linkBattleDone) return;
    if (root.LinkRoom && typeof root.LinkRoom.animTick === 'function') {
      root.LinkRoom.animTick();
    }
    var v = (root.LinkRoom && root.LinkRoom.view) ? root.LinkRoom.view() : null;
    if (!v) {
      if (H.linkEnded) { finishLinkToPlay(!!H.linkResultWon); return; }
      lcdBg();
      drawDots(BATTLE_BANNER_DM20, 0, 0);
      return;
    }
    if (v.outcomeReady && v.done && !H.linkEnded) endLinkFight(!!v.won);
    if (v.outcomeReady && v.phase === 'end') H.setLinkEndPose(v.won ? 'win' : 'lose');

    renderDm20LinkFrame(v);

    var effectiveWon = H.linkEnded ? !!H.linkResultWon : !!v.won;
    if (v.outcomeReady && v.phase === 'end' && (v.ms || 0) >= 23500 + H.EMO20_MS) {
      finishLinkToPlay(effectiveWon);
    }
  }

  function startDm20Wall() {
    nextTrainGen();
    var t0 = Date.now();
    H.setTrain({ mode: 'wall', phase: 'ready', startAt: t0, goAt: t0 + DM20_READY_MS,
      endAt: t0 + DM20_READY_MS + DM20_TRAIN_WINDOW_MS, presses: 0, done: false, success: false, tier: 0 });
    H.setView('train');
  }

  function startDm20Tag(guardId, shooterId) {
    nextTrainGen();
    var pattern = root.Engine.dm20TagPattern ? root.Engine.dm20TagPattern(H.state.dm20TagRound || 0) : 'ABABB';
    H.state.dm20TagActive = true;
    var gId = guardId || H.state.mon;
    var sId = shooterId || H.state.mon;
    H.setTrain({
      mode: 'tag', pattern: pattern, shot: 0, hits: 0, done: false, success: false,
      phase: 'intro', phaseAt: Date.now(), lastBtn: 'A', lastHit: false,
      guard: gId, shooter: sId
    });
    H.setView('train');
  }

  function finishDm20Wall() {
    if (H.train.done) return;
    var r = root.Engine.finishDm20Training(H.state, H.train.presses);
    H.train.done = true;
    H.train.phase = 'result';
    H.train.doneAt = Date.now();
    H.train.tier = (r && r.tier) || 0;
    H.train.success = !!(r && r.success);
    persist();
    scheduleTrainResultPose(H.train.success, DM20_RESULT_MS, 1500);
  }

  function finishDm20Tag() {
    if (H.train.done) return;
    // v223 Phase 2B: two pets on screen → both get effort / strength / weight.
    var hits = H.train.hits || 0;
    var r = (H.train.both && root.Engine.dm20TagTrainBoth)
      ? root.Engine.dm20TagTrainBoth(H.state, hits)
      : root.Engine.finishDm20TagTraining(H.state, hits);
    H.train.done = true;
    H.train.doneAt = Date.now();
    H.train.success = !!(r && r.success);
    persist();
    // v307 (Ver.20th hardware l4e71eTssFE 01:02-01:06 & 01:26-01:30): after the
    // X VS Y scoreboard, no loser angry animation plays; the winning Digimon
    // (attacker when hits >= 3, defender when hits < 3) stands solo at center
    // (x=8) and plays the 8-beat happy + top-right sun97 celebration.
    var winnerMon = (hits >= 3) ? (H.train.shooter || H.state.mon) : (H.train.guard || H.state.mon);
    scheduleTrainResultPose(true, DM20_TAG_RESULT_MS, (H.EMO97_BEAT_MS || 500) * (H.EMO97_BEATS || 8), winnerMon);
  }

  function stopTagMeter() {
    if (!H.charge.on || H.charge.phase !== 'meter') return;
    H.charge.meter = (H.charge.meterIdx || 0) + 1;
    H.charge.phase = 'go';
    H.charge.presses = 0;
    var now = Date.now();
    H.charge.meterLockedAt = now;
    H.charge.goAt = now;
    H.charge.endAt = now + DM20_CHARGE_MS;
  }

  function finishCharge() {
    if (!H.charge.on) return;
    var tag = !!H.charge.tag;
    var presses = H.charge.presses || 0;
    var meter = H.charge.meter || ((H.charge.meterIdx || 0) + 1);
    var shots = (tag && root.Battle.dm20TagShots) ? root.Battle.dm20TagShots(meter, presses) : null;
    var partner = tag ? tagPartner() : null;
    var bonus = root.Battle.dm20ShotBonus ? root.Battle.dm20ShotBonus(H.state.strength || 0, tag, partner ? (partner.strength || 0) : 0) : 0;
    // v241: keep the base tag shots here. resolveDm20 adds the Strength bonus
    // (it used to be added twice: here and again in resolveDm20).
    H.charge.on = false;
    H.charge.shots = shots;
    H.charge.shotBonus = bonus;
    var tier = tag ? 0 : (root.Battle.chargeTier ? root.Battle.chargeTier(presses) : 0);
    H.cpuBattle(tag, tier);
  }

  /* ---- entry points called from js/ui.js (each one binds the host) ---- */

  // drawTrain(): wall / tag training screens.
  function drawWall(host) { H = host; drawDm20Wall(); }
  function drawTag(host) { H = host; drawDm20Tag(); }
  // view === 'charge'
  function drawChargeScreen(host) { H = host; drawCharge(); }
  // drawBattleFx(): single 20th-brick fight.
  function drawBattle(host) { H = host; drawDm20Battle(); }
  // draw(): view === 'link' on the 20th brick.
  function drawLinkBattle(host) { H = host; drawDm20LinkBattle(); }

  function startWall(host) { H = host; startDm20Wall(); }
  function startTag(host, guardId, shooterId) { H = host; startDm20Tag(guardId, shooterId); }
  function finishWall(host) { H = host; finishDm20Wall(); }
  function finishTag(host) { H = host; finishDm20Tag(); }

  // trainInput(): tag / wall presses (ui.js has already checked train.done).
  function trainInput(host, btn) {
    H = host;
    var mode = H.train.mode || 'meter';
    if (mode === 'tag') {
      // Humulos chart: A high, B low. v241: a press only counts in the
      // standoff; while the shot flies or the hit / block plays, presses are
      // ignored (they used to skip the animation and answer the next round).
      if (btn !== 'A' && btn !== 'B') return;
      if (H.train.phase && H.train.phase !== 'standoff') return;
      var want = (H.train.pattern || '').charAt(H.train.shot || 0);
      var hit = (btn === want);
      if (hit) H.train.hits = (H.train.hits || 0) + 1;
      H.train.lastBtn = btn;
      H.train.lastHit = hit;
      H.train.phase = 'shot';
      H.train.phaseAt = Date.now();
      return;
    }
    if (mode === 'wall') {
      // Only A. "!" is the mash signal, so ready and go both count (B never does).
      if (btn === 'A' && (H.train.phase === 'go' || H.train.phase === 'ready')) H.train.presses++;
      return;
    }
  }

  // cpuBattle(): the 20th brick opens with the charge screen.
  function beginCharge(host, isTag) {
    H = host;
    // Single: mash A after "!". Tag: stop the first meter, then mash A.
    var c0 = Date.now();
    var p = isTag ? tagPartner() : null;
    H.setCharge({ on: true, tag: !!isTag, phase: 'ready', goAt: c0 + DM20_READY_MS,
      endAt: c0 + DM20_READY_MS + DM20_CHARGE_MS, presses: 0,
      partner: p ? p.mon : null,
      foe: (H.colo && H.colo.foe) ? H.colo.foe : root.Battle.pickCpuFoe(H.state.mon),
      foePartner: (H.colo && H.colo.foePartner) ? H.colo.foePartner : null,
      meterIdx: 0, meterDir: 1,
      shots: null, shotBonus: 0 });
    H.setView('charge');
  }

  // cpuBattle(): resolve the fight with Battle.resolveDm20 and start the replay.
  /* v223 Phase 2B: with both pets on screen, Tag uses the real right-hand
     pet as the partner (slots[1]); otherwise Tag keeps the old solo maths. */
  function tagPartner() {
    var E = root.Engine;
    // v224 Phase 2C: a Colosseum Tag fight uses the chosen partner (the other
    // pet or a Copymon from the stock).
    if (H.colo && H.colo.kind === 'tag' && H.colo.partner) {
      var cp = H.colo.partner;
      if (cp.type === 'pet' && E && E.dm20Pet) return E.dm20Pet(H.state, cp.idx);
      return { mon: cp.mon, strength: cp.strength || 0, copymon: true };
    }
    if (!E || !E.dm20HasTwo || !E.dm20HasTwo(H.state) || H.state.activeView !== 'both') return null;
    return E.dm20Pet(H.state, 1);
  }

  function fightCpu(host, foe, isTag) {
    H = host;
    var colo = H.colo || null;
    var partner = isTag ? tagPartner() : null;
    var partnerIdx = (colo && colo.partner && colo.partner.type === 'pet') ? colo.partner.idx : 1;
    if (colo && colo.foe) foe = colo.foe;
    var foeX = (colo && colo.foeExtra) ? {
      strength: colo.foeExtra.strength || 0,
      presses: colo.foeExtra.presses,
      hunger: colo.foeExtra.hunger,
      weight: colo.foeExtra.weight,
      meter: colo.foeExtra.meter,
      partnerId: (isTag && colo.foePartner) ? colo.foePartner : null
    } : { strength: 0, hunger: 4, weight: 30, presses: 8 };
    var fought = root.Battle.resolveDm20(H.state.mon, foe, Date.now() >>> 0, {
      strength: H.state.strength || 0,
      weight: H.state.weight || 0,
      hunger: H.state.hunger || 0,
      presses: H.charge.presses || 0,
      meter: H.charge.meter || ((H.charge.meterIdx || 0) + 1),
      tag: !!isTag,
      partnerId: partner ? partner.mon : null,
      partnerStrength: partner ? (partner.strength || 0) : 0,
      partnerWeight: (partner && partner.weight != null) ? partner.weight : 30,
      partnerHunger: (partner && partner.hunger != null) ? partner.hunger : 4,
      shots: (isTag && H.charge.shots) ? H.charge.shots : null
    }, foeX);
    H.hideAllOverlays();
    H.setBattleFx({
      t: 0, at: Date.now(), foe: foe, result: fought.result, active: true, log: fought.log, hpMax: fought.hpMax,
      tag: !!isTag, partner: partner ? partner.mon : null,
      foePartner: (colo && colo.foePartner) ? colo.foePartner : null
    });
    H.setView('battle');
    root.Engine.recordBattle(H.state, fought.result);
    if (isTag && fought.result === 'win') root.Engine.addTagWin(H.state);
    if (partner && !partner.copymon && root.Engine.dm20WithPet) {
      root.Engine.dm20WithPet(H.state, partnerIdx, function (s) {
        root.Engine.recordBattle(s, fought.result);
        if (fought.result === 'win') root.Engine.addTagWin(s);
      });
    }
    if (colo && H.coloDone) H.coloDone(fought.result);
    H.persist();
  }

  // Key handlers while view === 'charge'.
  function chargeA(host) {
    H = host;
    if (!H.charge.on) return;
    if (chargeInIntro(Date.now())) return;
    // Real JP Ver.20th hardware (單人競技場.mp4 0:06.1-0:06.7):
    // Tag meter stops on A or B. Single mash ONLY starts AFTER "!" disappears (phase === 'go'),
    // never while "!" (ready) is still on screen!
    if (H.charge.tag && H.charge.phase === 'meter') { stopTagMeter(); return; }
    if (H.charge.phase === 'go') H.charge.presses++;
  }
  function chargeB(host) {
    H = host;
    if (chargeInIntro(Date.now())) return;
    // Tag battle: A or B stops the first meter. Single battle ignores B.
    if (H.charge.tag && H.charge.phase === 'meter') stopTagMeter();
  }
  function chargeC(host) { H = host; H.charge.on = false; H.setView('play'); }

  // tick(): wall window and charge meter clocks.
  function tickMinigame(host) {
    H = host;
    if (H.view === 'train' && H.train.mode === 'tag' && !H.train.done) {
      var nowT = Date.now();
      var elapsedT = nowT - (H.train.phaseAt || 0);
      if (H.train.phase === 'intro' && elapsedT >= DM20_TAG_INTRO_MS) {
        H.train.phase = 'standoff';
        H.train.phaseAt = nowT;
      } else if (H.train.phase === 'shot' && elapsedT >= dm20TagAttackMs(!!H.train.lastHit)) {
        // Real JP Ver.20th hardware (l4e71eTssFE 00:44-01:29): no per-round happy/angry
        // reaction between rounds; advance directly to next round pan, then X VS Y scoreboard
        // after round 5 followed by the final win/loss reaction.
        H.train.shot = (H.train.shot || 0) + 1;
        if (H.train.shot >= 5) finishDm20Tag();
        else { H.train.phase = 'intro'; H.train.phaseAt = nowT; }
      }
    }
    if (H.view === 'train' && H.train.mode === 'wall' && !H.train.done) {
      var nowW = Date.now();
      if (H.train.phase === 'ready' && nowW >= H.train.goAt) H.train.phase = 'go';
      if (H.train.phase === 'go' && nowW >= H.train.endAt) finishDm20Wall();
    }
    if (H.view === 'charge' && H.charge.on) {
      var nowC = Date.now();
      if (H.charge.phase === 'ready' && nowC >= H.charge.goAt) {
        H.charge.phase = H.charge.tag ? 'meter' : 'go';
        H.charge.meterIdx = 0;
        H.charge.meterDir = 1;
        H.charge.meterAcc = 0;
        H.charge.meterAt = nowC;
        H.charge.meterStartAt = nowC;
      }
      if (H.charge.phase === 'meter') {
        if (!H.charge.meterStartAt) H.charge.meterStartAt = nowC;
        if (nowC - H.charge.meterStartAt >= DM20_TAG_METER_TIMEOUT_MS) {
          // Bandai manual p. 17: after ~15s, auto-advance with 1 chevron.
          H.charge.meterIdx = 0;
          stopTagMeter();
        } else {
          H.charge.meterAcc = (H.charge.meterAcc || 0) + (nowC - (H.charge.meterAt || nowC));
          H.charge.meterAt = nowC;
          while (H.charge.meterAcc >= DM20_TAG_METER_STEP_MS) {
            H.charge.meterAcc -= DM20_TAG_METER_STEP_MS;
            var mi = H.charge.meterIdx || 0;
            var md = H.charge.meterDir || 1;
            mi += md;
            if (mi >= 3) { mi = 3; md = -1; }
            if (mi <= 0) { mi = 0; md = 1; }
            H.charge.meterIdx = mi;
            H.charge.meterDir = md;
          }
        }
      }
      if (H.charge.phase === 'go' && nowC >= H.charge.endAt) {
        H.charge.phase = 'hold';
        H.charge.holdUntil = nowC + DM20_CHARGE_HOLD_MS;
      } else if (H.charge.phase === 'hold' && nowC >= (H.charge.holdUntil || 0)) {
        finishCharge();
      }
    }
  }

  var api = {
    READY_MS: DM20_READY_MS,
    TRAIN_WINDOW_MS: DM20_TRAIN_WINDOW_MS,
    CHARGE_MS: DM20_CHARGE_MS,
    CHARGE_HOLD_MS: DM20_CHARGE_HOLD_MS,
    TAG_METER_TIMEOUT_MS: DM20_TAG_METER_TIMEOUT_MS,
    TAG_METER_STEP_MS: DM20_TAG_METER_STEP_MS,
    BATTLE_SWAP_OUT_MS: DM20_BATTLE_SWAP_OUT_MS,
    BATTLE_SWAP_STEP_MS: DM20_BATTLE_SWAP_STEP_MS,
    BATTLE_SWAP_MS: DM20_BATTLE_SWAP_MS,
    BATTLE_WINDUP_STEP_MS: DM20_BATTLE_WINDUP_STEP_MS,
    BATTLE_LAUNCH_MS: DM20_BATTLE_LAUNCH_MS,
    BATTLE_SHOT_MS: DM20_BATTLE_SHOT_MS,
    BATTLE_IN_MS: DM20_BATTLE_IN_MS,
    BATTLE_IN_DODGE_MS: DM20_BATTLE_IN_DODGE_MS,
    BATTLE_HIT_MS: DM20_BATTLE_HIT_MS,
    BATTLE_DODGE_MS: DM20_BATTLE_DODGE_MS,
    BATTLE_CLEAR_MS: DM20_BATTLE_CLEAR_MS,
    BATTLE_STEP_MS: DM20_BATTLE_STEP_MS,
    turnHasTagSwap: turnHasTagSwap,
    battleTurnDurationMs: battleTurnDurationMs,
    battleStepsMs: battleStepsMs,
    battleEndMs: battleEndMs,
    RESULT_MS: DM20_RESULT_MS,
    TAG_RESULT_MS: DM20_TAG_RESULT_MS,
    TAG_INTRO_MS: DM20_TAG_INTRO_MS,
    TAG_AFTER_MS: DM20_TAG_AFTER_MS,
    BATTLE_BANNER: BATTLE_BANNER_DM20,
    BLAST_PAL: DM20_BLAST_PAL,
    HIT_SPARK: DM20_HIT_SPARK,
    BLAST_LARGE: DM20_BLAST_LARGE,
    drawWall: drawWall,
    drawTag: drawTag,
    dm20Baby1For: dm20Baby1For,
    drawCharge: drawChargeScreen,
    drawBattle: drawBattle,
    drawLinkBattle: drawLinkBattle,
    startWall: startWall,
    startTag: startTag,
    finishWall: finishWall,
    finishTag: finishTag,
    trainInput: trainInput,
    beginCharge: beginCharge,
    fightCpu: fightCpu,
    chargeA: chargeA,
    chargeB: chargeB,
    chargeC: chargeC,
    tickMinigame: tickMinigame
  };

  root.Dm20UI = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

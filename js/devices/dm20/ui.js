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
  var DM20_RESULT_MS = 1400;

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

  /* 20th-brick link battle banner (also used by ui.js's link-wait screen). */
  var BATTLE_BANNER_DM20 = [
    '..####..#####.###.#####.####.##.',
    '...##....###...#...###...##..#..',
    '..........#.........#....#......',
    '................................',
    '..###...##..###.###..#....####..',
    '..####.####.###.###..#....####..',
    '..#..#.#..#..#...#...#....#.....',
    '..####.#..#..#...#...#....###...',
    '..####.####..#...#...#....###...',
    '..#..#.#..#..#...#...#....#.....',
    '..####.#..#..#...#...####.####..',
    '..###..#..#..#...#...####.####..',
    '................................',
    '....#......#......#.............',
    '...##.#...###....###....##...#..',
    '..######.#####..#####..####.###.'
  ];


  /* Real DM20 single-training 8x16 brick wall tiers & 7x7 impact spark
     (verified frame-by-frame against Bandai DM20 hardware videos PQgFMuwkpow & hu5ibonk64E). */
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
      '..#.....',
      '##..#.#.'
    ]
  ];
  var DM20_SPARK = [
    '...#...',
    '..#.#..',
    '.#...#.',
    '#..#..#',
    '.#...#.',
    '..#.#..',
    '...#...'
  ];

  function drawWallTier(tier) {
    // 0 untouched, 1 half-broken, 2 wrecked, 3 destroyed (NHOKO Ver.20th table).
    // Real DM20 hardware draws an 8x16 brick wall on the far left (cols 0-7).
    var idx = Math.max(0, Math.min(3, tier || 0));
    drawDots(DM20_WALL_TIERS[idx], 0, 0);
  }

  /* Wall training matches 1997 Ver.3 (brick wall): same 8x16 mortar lines as
     COLOR train_v3, Power 14-bar while mashing, shot at 0.012 格/ms, then the
     official hit-burst / broken-wall cuts. */
  var DM20_SHOT_SPEED = 0.012;
  var DM20_WALL_HOLD_MS = 500;
  var DM20_WALL_FROM = 16;
  var DM20_WALL_TO = 8;
  var DM20_WALL_SHOT_MS = Math.round((DM20_WALL_FROM - DM20_WALL_TO) / DM20_SHOT_SPEED);
  var DM20_WALL_BURST_MS = 1000;
  var DM20_WALL_BROKEN_MS = 1000;
  var DM20_WALL_RESULT_MS = DM20_WALL_HOLD_MS + DM20_WALL_SHOT_MS + DM20_WALL_BURST_MS + DM20_WALL_BROKEN_MS;

  function dm20Clamp01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }
  function dm20Lerp(a, b, t) { return a + (b - a) * t; }

  function drawWallTarget(frame) {
    if (H.drawV25Target) H.drawV25Target(3, frame || 'idle0', 0);
    else drawWallTier(frame === 'broken' ? 3 : 0);
  }

  function drawWallShot(monId, tier, xDot) {
    // Same layout as DM20 battle: a single 8x8 cell is centred on row 4;
    // a stacked pair sits on rows 0 and 8. X is already a whole LCD 格
    // (shotDot97), so the sprite steps one 格 at a time at 0.012 格/ms.
    var strong = (tier || 0) >= 2;
    var nm = attackItem(monId, strong ? 'strong' : 'weak');
    var col = Math.round(xDot);
    if (strong) {
      blitItem(nm, fx(col), fy(0), H.ITEM, false);
      blitItem(nm, fx(col), fy(8), H.ITEM, false);
    } else {
      blitItem(nm, fx(col), fy(4), H.ITEM, false);
    }
  }

  function drawDm20Wall() {
    var now = Date.now();
    if (H.train.phase === 'ready') {
      blitMon(H.state.mon, fx(16), fy(0), H.MON, (animTick() % 2) ? 'idle1' : 'idle0', false);
      return;
    }
    if (H.train.phase === 'go') {
      // Ver.3 mash screen: "Power" header + 14-bar meter. 13 presses fill it.
      if (H.drawPowerHeader) H.drawPowerHeader();
      else if (H.drawDots) H.drawDots(['###....................'], 0, 1);
      var bars = Math.max(0, Math.min(14, Math.round(14 * (H.train.presses || 0) / 13)));
      if (H.drawV25Bar14) H.drawV25Bar14(Math.round(bars * 10 / 14), 0, 9);
      else drawPowerBar(fx(0), H.train.presses, 13);
      return;
    }
    var dt = Math.max(0, now - H.train.doneAt);
    var flyStart = DM20_WALL_HOLD_MS;
    var flyEnd = flyStart + DM20_WALL_SHOT_MS;
    var burstEnd = flyEnd + DM20_WALL_BURST_MS;
    if (dt < flyEnd) {
      drawWallTarget('idle0');
      if (dt < flyStart) {
        blitMon(H.state.mon, fx(24), fy(0), H.MON, 'idle0', false);
      } else {
        var u = dm20Clamp01((dt - flyStart) / Math.max(1, DM20_WALL_SHOT_MS));
        var col = shotDot97(dm20Lerp(DM20_WALL_FROM, DM20_WALL_TO, u), DM20_WALL_FROM, DM20_WALL_TO);
        blitMon(H.state.mon, fx(24), fy(0), H.MON, 'attack', false);
        drawWallShot(H.state.mon, H.train.tier, col);
      }
      return;
    }
    if (dt < burstEnd) {
      drawHitBurst((Math.floor((dt - flyEnd) / 500) % 2) === 1);
      return;
    }
    drawWallTarget('broken');
    blitMon(H.state.mon, fx(24), fy(0), H.MON, 'idle0', false);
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
    // v249 (Eric t361u): the scoreboard's left icon is always the coloured
    // Botamon (idle1, one-dot base), whatever Digimon is raised. This replaces
    // the v247 baby-of-the-controlled-Digimon icon. blitResultMon draws a
    // sprite 8 dots tall or less at native dot size (no shrink).
    var babyId = 'botamon';
    if (H.blitResultMon) H.blitResultMon(babyId, 3, 'idle1');
    else drawDots(DM20_TAG_SCORE_MARK, 3, 0);
    if (H.blitShield97) H.blitShield97(23, 0);
    else drawDots(DM20_TAG_SHIELD, 23, 0);
    drawDots(DM20_TAG_SDIGIT[hits], 6, 10);
    drawDots(DM20_TAG_SV, 13, 10);
    drawDots(DM20_TAG_SS, 18, 10);
    drawDots(DM20_TAG_SDIGIT[blocks], 24, 10);
  }

  /* Tag training = 1997 Ver.1 shadow training (same 4 slots, same intro
     hold + continuous 8-dot/250ms slide, same shot flight), except the
     left Digimon is the other pet. The 4 entrance cells stay shooter
     strong (top) / weak (bottom) as previously specified. */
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
    var offset = p * (8 * DM20_TAG_SLIDE_STEPS);
    var topShot = attackItem(shotId, 'strong');
    var botShot = attackItem(shotId, 'weak');
    blitMon(guardId, fx(DM20_TAG_SLOT.shadow + offset), fy(0), H.MON, 'idle0', true);
    for (var c = 16; c < 32; c += 8) {
      var col = shotDot97(c + offset, c, c + 24);
      blitItem(topShot, fx(col), fy(0), H.ITEM, false);
      blitItem(botShot, fx(col), fy(8), H.ITEM, false);
    }
  }

  function drawDm20TagAfter(shotId, elapsed, roundWin) {
    var beatMs = H.EMO97_BEAT_MS || 500;
    var beats = H.EMO97_BEATS || 8;
    var beatIdx = Math.floor(Math.max(0, elapsed) / beatMs);
    var inWindow = beatIdx < beats;
    var poseOn = inWindow && ((beatIdx % 2) === 0);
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

  /* v242 (Eric pt348u note 1): the charge screen is laid out like wall
     training. Your Digimon stands on the right (x = 16) facing left and the
     meters sit on the left; the foe is not on this screen. The clash itself
     (drawDm20Battle) keeps you on the left. Tag charge (real DM20 video
     youtu.be/RcOqqEzddz8 0:12-0:18): chevrons stack up from the bottom on
     the left, the one the meter is on is solid and the ones under it are
     hollow; after B the stopped stack stays and the mash bar rises beside it,
     with no "!" cue. Plain fillRect dots, no art asset. */
  var DM20_CHEVRON_HOLLOW = ['..###..', '.#...#.', '#.....#'];
  var DM20_CHEVRON_SOLID = ['..###..', '.#####.', '#######'];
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

  function drawCharge() {
    lcdBg();
    if (!H.state) return;
    if (H.charge.bannerUntil && Date.now() < H.charge.bannerUntil) {
      drawDots(BATTLE_BANNER_DM20, 0, 0);
      return;
    }
    var ph = H.charge.phase;
    var mashing = ph === 'go' || ph === 'meter';
    blitMon(H.state.mon, fx(16), fy(0), H.MON, mashing ? ((animTick() % 2) ? 'train1' : 'train0') : 'idle0', false);
    if (H.charge.tag) {
      if (ph === 'meter') {
        drawMeterStops(H.charge.meterIdx || 0);
      } else if (ph === 'go') {
        drawMeterStops((H.charge.meter || 1) - 1);
        drawPowerBar(fx(11), H.charge.presses, 12);
      }
      return;
    }
    // Single: the wall-training "go" layout without the wall.
    if (ph === 'go') {
      drawPowerBar(fx(4), H.charge.presses, 11);
      drawBang(fx(12), fy(1));
    }
  }

  function drawHpTicks(x, y, hp, maxHp) {
    var i;
    for (i = 0; i < maxHp; i++) {
      H.ctx.fillStyle = i < hp ? H.INK : 'rgba(30, 36, 28, 0.28)';
      H.ctx.fillRect(x + i * H.DOT, y, H.DOT - 1, H.DOT - 1);
    }
  }

  /* v251 (Eric t365u/t366u/t367u): DM20 Colosseum Single & Tag battle aligned
     with real Ver.20th hardware (RcOqqEzddz8.mp4 JP + c1AVdeEjN2A.mp4 EN):
     - One Digimon on screen at a time: yours on the right (x = 16, facing left),
       the foe on the left (x = 0, facing right).
     - Each shot plays 3 x 1000 ms sub-phases (3000 ms/step):
       1) Outgoing (0..1000 ms): attacker in attack pose, no HP bar, projectile(s)
          step 1 whole LCD dot at a time across 12 dots (0.012 格/ms = TRAIN_SHOT_SPEED).
       2) Incoming (1000..2000 ms): defender in idle0, no HP bar, projectile(s)
          enter from the opposite edge 1 whole LCD dot at a time (0.012 格/ms).
       3) Impact / Dodge (2000..3000 ms): hit burst + hurt pose (or dodge), plus
          the bottom red 10-segment HP bar blinking from prevHp to postHp.
     - Single shots fly at y = 4; double / critical shots stack at y = 0 and y = 8.
     - No invented floating damage numbers on the LCD. */
  var DM20_BATTLE_SHOT_MS = 1000;
  var DM20_BATTLE_IN_MS = 1000;
  var DM20_BATTLE_HIT_MS = 1000;
  var DM20_BATTLE_STEP_MS = DM20_BATTLE_SHOT_MS + DM20_BATTLE_IN_MS + DM20_BATTLE_HIT_MS;
  var DM20_BATTLE_END_MS = 2000;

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
    var idx = Math.floor(ms / DM20_BATTLE_STEP_MS);
    var subMs = ms - idx * DM20_BATTLE_STEP_MS;
    var over = idx >= log.length;

    if (over) {
      var hop = (animTick() % 2) === 1;
      var dy = hop ? -H.DOT : 0;
      if (H.battleFx.result === 'win') {
        if (H.battleFx.tag && H.battleFx.partner) {
          blitMon(self, fx(0), fy(0) + dy, H.MON, 'happy', true);
          blitMon(H.battleFx.partner, fx(16), fy(0) + dy, H.MON, 'happy', false);
        } else {
          blitMon(self, fx(8), fy(0) + dy, H.MON, 'happy', false);
        }
      } else {
        blitMon(self, fx(8), fy(0), H.MON, hop ? 'angry' : 'hurt', false);
      }
      return;
    }

    var cur = log[idx];
    var selfAtk = cur.side === 'self';

    /* Tag battle: each team alternates fighter (1st, 3rd, 5th) and partner (2nd, 4th)
       by that team's own shot count. */
    var selfMon = self, foeMon = H.battleFx.foe;
    if (H.battleFx.tag) {
      var selfShots = 0, foeShots = 0;
      for (var si = 0; si <= idx && si < log.length; si++) {
        if (log[si].side === 'self') selfShots++; else foeShots++;
      }
      if (H.battleFx.partner && selfShots > 0 && (selfShots - 1) % 2 === 1) selfMon = H.battleFx.partner;
      if (H.battleFx.tag && H.battleFx.foePartner && foeShots > 0 && (foeShots - 1) % 2 === 1) foeMon = H.battleFx.foePartner;
    }

    var shooter = selfAtk ? selfMon : foeMon;
    var atkVar, isDouble;
    if (cur.rank) {
      atkVar = (cur.rank === 'weak' || cur.rank === 'doubleWeak') ? 'weak' : 'strong';
      isDouble = (cur.rank === 'doubleWeak' || cur.rank === 'doubleStrong' || cur.rank === 'critical');
    } else {
      atkVar = (cur.dmg != null && cur.dmg <= 1) ? 'weak' : 'strong';
      isDouble = (cur.dmg >= 3);
    }
    var shotName = attackItem(shooter, atkVar);

    /* Sub-phase 1 (0..1000 ms): attacker fires across 12 whole LCD dots (0.012 格/ms). */
    if (subMs < DM20_BATTLE_SHOT_MS) {
      var dOut = Math.min(12, Math.floor((subMs / DM20_BATTLE_SHOT_MS) * 12));
      if (selfAtk) {
        blitMon(selfMon, fx(16), fy(0), H.MON, 'attack', false);
        var outColL = 8 - dOut;
        if (isDouble) {
          drawDm20BattleShot(shotName, outColL, 0, false);
          drawDm20BattleShot(shotName, outColL, 8, false);
        } else {
          drawDm20BattleShot(shotName, outColL, 4, false);
        }
      } else {
        blitMon(foeMon, fx(0), fy(0), H.MON, 'attack', true);
        var outColR = 16 + dOut;
        if (isDouble) {
          drawDm20BattleShot(shotName, outColR, 0, true);
          drawDm20BattleShot(shotName, outColR, 8, true);
        } else {
          drawDm20BattleShot(shotName, outColR, 4, true);
        }
      }
      return;
    }

    /* Sub-phase 2 (1000..2000 ms): defender receives incoming shot across 12 whole LCD dots. */
    if (subMs < DM20_BATTLE_SHOT_MS + DM20_BATTLE_IN_MS) {
      var inMs = subMs - DM20_BATTLE_SHOT_MS;
      var dIn = Math.min(12, Math.floor((inMs / DM20_BATTLE_IN_MS) * 12));
      if (selfAtk) {
        blitMon(foeMon, fx(0), fy(0), H.MON, 'idle0', true);
        var inColL = 28 - dIn;
        if (isDouble) {
          drawDm20BattleShot(shotName, inColL, 0, false);
          drawDm20BattleShot(shotName, inColL, 8, false);
        } else {
          drawDm20BattleShot(shotName, inColL, 4, false);
        }
      } else {
        blitMon(selfMon, fx(16), fy(0), H.MON, 'idle0', false);
        var inColR = -4 + dIn;
        if (isDouble) {
          drawDm20BattleShot(shotName, inColR, 0, true);
          drawDm20BattleShot(shotName, inColR, 8, true);
        } else {
          drawDm20BattleShot(shotName, inColR, 4, true);
        }
      }
      return;
    }

    /* Sub-phase 3 (2000..3000 ms): impact burst / dodge + defender bottom HP bar. */
    var holdMs = subMs - DM20_BATTLE_SHOT_MS - DM20_BATTLE_IN_MS;
    var prevEntry = idx > 0 ? log[idx - 1] : null;
    var prevHp = selfAtk ? (prevEntry ? prevEntry.foeHp : hpMax) : (prevEntry ? prevEntry.selfHp : hpMax);
    var postHp = selfAtk ? cur.foeHp : cur.selfHp;
    var prevSegs = dm20HpSegs(prevHp, hpMax);
    var postSegs = dm20HpSegs(postHp, hpMax);
    var defMon = selfAtk ? foeMon : selfMon;
    var defX = selfAtk ? 0 : 16;
    var defFlip = selfAtk;

    if (cur.hit) {
      if (holdMs >= 300) {
        blitMon(defMon, fx(defX), fy(0), H.MON, 'hurt', defFlip);
      }
      if (holdMs < 400) {
        blitItem('hit', fx(selfAtk ? 4 : 20), fy(2), H.ITEM);
      }
      drawDm20LinkHpBar(prevSegs, postSegs, holdMs);
    } else {
      blitMon(defMon, fx(defX), fy(0), H.MON, 'idle0', defFlip);
      drawDm20LinkHpBar(prevSegs, prevSegs, -1);
    }
  }

  // 20週年對戰底部血條（v253，對照日版 Ver.20th 實機 RcOqqEzddz8）：
  // - 外框：左框 col 0、右框 col 30、上框 row 12、下框 row 15（佔 row 12..15）
  // - 框內 row 13..14、col 1..29 共 29 欄，從左邊開始連續填滿，沒有分格線、不是斜格
  // - 顏色與框、怪獸相同，都是 LCD 墨色 INK（實機影片中血條與怪獸同為深色）
  // v254: on the hardware the filled part is the HP already lost: the inside is
  // empty at battle start and grows from the left after each hit (RcOqqEzddz8
  // 22.1s empty -> 22.2s 8 cols -> 31.7s 15 cols -> 41.6s 21 cols), so fill = 10 - remaining.
  // Blink: after a hit show post-hit ~250ms, then pre-hit ~250ms, then stay post-hit.
  function drawDm20LinkHpBar(prevSegs, postSegs, holdMs) {
    var totalSegs = 10;
    var innerCols = 29;  // col 1..29

    var safePrev = Math.max(0, Math.min(totalSegs, Number(prevSegs) || 0));
    var safePost = Math.max(0, Math.min(totalSegs, Number(postSegs) || 0));

    // 扣血閃爍：holdMs (0..1000ms) 每 250ms 一拍 -> beat 0, 2 顯示扣血前格數；beat 1, 3 顯示扣血後格數
    // v254 blink (hardware): 0..250ms after the hit shows post-hit, 250..500ms pre-hit, then post-hit
    var showPrev = false;
    if (typeof holdMs === 'number' && holdMs >= 250 && holdMs < 500 && safePrev > safePost) {
      showPrev = true;
    }
    var activeSegs = showPrev ? safePrev : safePost;
    var lostSegs = totalSegs - activeSegs;
    var fillCols = lostSegs <= 0 ? 0 : (activeSegs <= 0 ? innerCols : Math.round(lostSegs * innerCols / totalSegs));

    var D = H.DOT;
    H.ctx.save();
    H.ctx.fillStyle = H.INK;
    // 外框
    H.ctx.fillRect(fx(0), fy(12), D, 4 * D);
    H.ctx.fillRect(fx(30), fy(12), D, 4 * D);
    H.ctx.fillRect(fx(0), fy(12), 31 * D, D);
    H.ctx.fillRect(fx(0), fy(15), 31 * D, D);
    // 框內由左填滿
    if (fillCols > 0) H.ctx.fillRect(fx(1), fy(13), fillCols * D, 2 * D);
    H.ctx.restore();
  }

  function renderDm20LinkFrame(v) {
    var self = H.state && H.state.mon;
    var foe = v.oppSpecies || (H.battleFx && H.battleFx.foe) || 'gabumon';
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

    // 2. Intro / VS / Ready / Result 階段完全沿用 1997 版節拍與演出
    if (ph === 'vs' || ph === 'intro' || ph === 'ready' || ph === 'result' || (ph === 'hold' && ms >= 23500)) {
      drawBattle1997({
        t: Math.floor(ms / 500),
        ms: ms,
        foe: foe,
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

    function shotAtClipped(name, col, y, flip) {
      if (name === 'poop97') flip = false;
      H.ctx.save();
      H.ctx.beginPath();
      H.ctx.rect(fx(0), fy(0), 32 * H.DOT, 16 * H.DOT);
      H.ctx.clip();
      blitItem(name, fx(col), fy(y), H.ITEM, flip);
      H.ctx.restore();
    }

    // 3a. 我方攻擊階段（u: 0 ~ 1000ms）：不顯示血條，第 4 回合贏家發射雙發（row 0 與 row 8）
    if (ph === 'shot') {
      var pOut = Math.max(0, Math.min(1, u / 1000));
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
    if (ph === 'hit') {
      var bu = u - 2000;
      if (roundDodged) {
        var sp = root.SpriteAtlas && root.SpriteAtlas.SPRITES && root.SpriteAtlas.SPRITES[self];
        var hasBack = !!(sp && sp.frames && sp.frames.back);
        var hasDodge = !!(sp && sp.frames && sp.frames.dodge);
        var dodgeFr = hasBack ? 'back' : (hasDodge ? 'dodge' : ((Math.floor(bu / 250) % 2) === 0 ? 'idle0' : 'idle1'));
        var dodgeFlip = !(hasBack || hasDodge);
        blitMon(self, fx(16), fy(0), H.MON, dodgeFr, dodgeFlip);
        console.log('hit >>>>drawDm20LinkHpBar3~~~~~~>', prevSegs, prevSegs, -1);
        drawDm20LinkHpBar(prevSegs, prevSegs, -1);
      } else {
        console.log('hit >>>>drawDm20LinkHpBar4~~~~~~>', prevSegs, postSegs, -1);
        drawHitBurst((Math.floor(bu / 200) % 2) === 1);
        drawDm20LinkHpBar(prevSegs, postSegs, -1);
      }
      return;
    }

    // 3d. 回合收尾階段（u: 3000 ~ 4000ms）：受擊姿勢 + 扣除血格閃爍兩下
    var holdMs = u - 3000;
    var selfFr = (!roundDodged && holdMs < 500) ? 'hurt' : 'idle0';
    blitMon(self, fx(16), fy(0), H.MON, selfFr, false);
    drawDm20LinkHpBar(prevSegs, postSegs, holdMs);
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
    scheduleTrainResultPose(H.train.success, DM20_WALL_RESULT_MS, 1500);
  }

  function finishDm20Tag() {
    if (H.train.done) return;
    // v223 Phase 2B: two pets on screen → both get effort / strength / weight.
    var r = (H.train.both && root.Engine.dm20TagTrainBoth)
      ? root.Engine.dm20TagTrainBoth(H.state, H.train.hits || 0)
      : root.Engine.finishDm20TagTraining(H.state, H.train.hits || 0);
    H.train.done = true;
    H.train.doneAt = Date.now();
    H.train.success = !!(r && r.success);
    persist();
    scheduleTrainResultPose(H.train.success, DM20_TAG_RESULT_MS, 1500);
  }

  function stopTagMeter() {
    if (!H.charge.on || H.charge.phase !== 'meter') return;
    H.charge.meter = (H.charge.meterIdx || 0) + 1;
    H.charge.phase = 'go';
    H.charge.presses = 0;
    var now = Date.now();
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
      // Only A, only after "!" (Bandai manual). B / early presses do nothing.
      if (btn === 'A' && H.train.phase === 'go') H.train.presses++;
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
    var foeX = (colo && colo.foeExtra) ? colo.foeExtra : { strength: 0, hunger: 4, weight: 30, presses: 8 };
    var fought = root.Battle.resolveDm20(H.state.mon, foe, Date.now() >>> 0, {
      strength: H.state.strength || 0,
      weight: H.state.weight || 0,
      hunger: H.state.hunger || 0,
      presses: H.charge.presses || 0,
      tag: !!isTag,
      partnerStrength: partner ? (partner.strength || 0) : 0,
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
  function chargeA(host) { H = host; if (H.charge.on && H.charge.phase === 'go') H.charge.presses++; }
  function chargeB(host) {
    H = host;
    // Tag battle: B stops the first meter. Single battle ignores B.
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
        H.train.phase = 'after';
        H.train.phaseAt = nowT;
      } else if (H.train.phase === 'after' && elapsedT >= DM20_TAG_AFTER_MS) {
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
      }
      if (H.charge.phase === 'meter') {
        H.charge.meterAcc = (H.charge.meterAcc || 0) + (nowC - (H.charge.meterAt || nowC));
        H.charge.meterAt = nowC;
        while (H.charge.meterAcc >= 350) {
          H.charge.meterAcc -= 350;
          var mi = H.charge.meterIdx || 0;
          var md = H.charge.meterDir || 1;
          mi += md;
          if (mi >= 3) { mi = 3; md = -1; }
          if (mi <= 0) { mi = 0; md = 1; }
          H.charge.meterIdx = mi;
          H.charge.meterDir = md;
        }
      }
      if (H.charge.phase === 'go' && nowC >= H.charge.endAt) finishCharge();
    }
  }

  var api = {
    READY_MS: DM20_READY_MS,
    TRAIN_WINDOW_MS: DM20_TRAIN_WINDOW_MS,
    CHARGE_MS: DM20_CHARGE_MS,
    RESULT_MS: DM20_RESULT_MS,
    WALL_RESULT_MS: DM20_WALL_RESULT_MS,
    TAG_RESULT_MS: DM20_TAG_RESULT_MS,
    TAG_INTRO_MS: DM20_TAG_INTRO_MS,
    TAG_AFTER_MS: DM20_TAG_AFTER_MS,
    BATTLE_BANNER: BATTLE_BANNER_DM20,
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

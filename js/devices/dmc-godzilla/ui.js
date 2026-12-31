/**
 * Digital Monster COLOR Godzilla 70th Edition — standalone COLOR LCD UI & controller.
 * Completely independent from 1997 / DM20 UI logic. Renders transparent over #screen97
 * (4-tier G-Cell 96x96 COLOR backgrounds) using DmgzSprites (16x16 sprites, 32x16 cut-ins,
 * 8x8 colored projectiles, M.O.G.E.R.A., Anti-G weapons).
 * Strictly ES5 classic script.
 */
(function (root) {
  'use strict';

  function E() {
    if (root.DmgzEngine) return root.DmgzEngine;
    if (typeof module !== 'undefined' && module.exports && typeof require === 'function') {
      try { return require('./engine.js'); } catch (e) { return null; }
    }
    return null;
  }
  function D() {
    if (root.DmgzData) return root.DmgzData;
    if (typeof module !== 'undefined' && module.exports && typeof require === 'function') {
      try { return require('./data.js'); } catch (e) { return null; }
    }
    return null;
  }
  function S() {
    if (root.DmgzSprites) return root.DmgzSprites;
    if (typeof module !== 'undefined' && module.exports && typeof require === 'function') {
      try { return require('./sprites.js'); } catch (e) { return null; }
    }
    return null;
  }

  var SELECTABLE = ['STATUS', 'FEED', 'TRAIN', 'BATTLE', 'FLUSH', 'LIGHT', 'MEDIC'];
  var STATUS_PAGES = ['name', 'age', 'gcells', 'hunger', 'strength', 'dp', 'win', 'quest'];

  // Local UI state (never mutates 1997/DM20 variables)
  var statusPage = 0;
  var foodSel = 0;       // 0 = MEAT, 1 = PROTEIN
  var lightSel = 0;      // 0 = ON, 1 = OFF, 2 = COLD MODE
  var questSel = 0;      // 0..9 (Area 1..9, Area F)
  var clockSet = { on: false, h: 12, m: 0, field: 0 };

  var walk = { x: 8, dir: -1, lastTick: -1 };
  var eatFx = { on: false, kind: 'meat', t: 0, startedAt: 0 };
  var flushFx = { on: false, startedAt: 0, hadPoop: false, asleep: false };
  var poseFx = { name: null, until: 0, startedAt: 0, badge: null };

  // Two-phase training state
  // phase: 'idle' | 'p1_intro' | 'p1_wave' | 'p1_hit' | 'p1_fail' | 'p2_intro' | 'p2_ready' | 'p2_mash' | 'p2_fire' | 'p2_result'
  var train = {
    on: false,
    phase: 'idle',
    phaseAt: 0,
    wave: 0,
    waves: [],       // array of 5 targets: 0 (high) or 1 (low)
    shotHeight: 0,
    mash: 0,
    p2Won: false,
    gDelta: 0
  };

  // Quest & Random Encounter battle state
  // phase: 'idle' | 'warn' | 'cutin_foe' | 'cutin_self' | 'charge' | 'clash' | 'round_end' | 'area_clear'
  var battle = {
    on: false,
    isEncounter: false,
    areaIdx: 0,
    roundIdx: 0,
    phase: 'idle',
    phaseAt: 0,
    mash: 0,
    foe: null,        // { mon, attr, power }
    result: null,     // return of E().resolveBattle
    clashIdx: 0,
    unlockMsg: null
  };

  var lastEncounterPlayed = 0;

  function nowMs() {
    return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  }

  // Play brief 8-bit Godzilla theme alert motif when Random Encounter triggers
  function playGodzillaMotif(host) {
    if (!host || (host.isSoundOn && !host.isSoundOn())) return;
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return;
    try {
      var ac = new AC();
      // Classic Godzilla chromatic bass motif: D4 C#4 C4, D4 C#4 C4
      var notes = [293.66, 277.18, 261.63, 0, 293.66, 277.18, 261.63];
      var t = ac.currentTime + 0.02;
      for (var i = 0; i < notes.length; i++) {
        var f = notes[i];
        var dur = (i === 2 || i === 6) ? 0.22 : 0.11;
        if (f > 0) {
          var osc = ac.createOscillator();
          var g = ac.createGain();
          osc.type = 'square';
          osc.frequency.setValueAtTime(f, t);
          g.gain.setValueAtTime(0.06, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + dur);
          osc.connect(g);
          g.connect(ac.destination);
          osc.start(t);
          osc.stop(t + dur + 0.01);
        }
        t += dur + 0.02;
      }
    } catch (e) {}
  }

  function beep(host, freq, dur) {
    if (host && host.isSoundOn && !host.isSoundOn()) return;
    if (root.AudioFx && typeof root.AudioFx.beep === 'function') {
      try { root.AudioFx.beep(freq || 1200, dur || 55); return; } catch (e) {}
    }
  }

  function todOf(state) {
    var Eng = E();
    var sec = Eng ? Eng.clockSeconds(state) : 43200;
    var h = Math.floor(sec / 3600);
    if (h >= 6 && h < 16) return 'day';
    if (h >= 16 && h < 19) return 'dusk';
    return 'night';
  }

  // Exposed to js/ui.js updateScreen97() for #screen97 96x96 COLOR glass rendering
  function backdropFor(state) {
    var Da = D(), Sp = S();
    if (!state || !Da || !Sp) return null;
    var gz = state.dmgz || {};
    var bgKey = gz.activeBg || 'gcell';
    if (bgKey === 'gcell') {
      var tier = Da.gCellsTier(gz.gCells || 0);
      bgKey = Da.GCELL.TIERS[tier - 1].bg;
    }
    var tod = todOf(state);
    return {
      key: bgKey + '_' + tod,
      bgKey: bgKey,
      tod: tod,
      img: Sp.bgImage(bgKey, tod)
    };
  }

  function dotScale(host) {
    return host.DOT || 4;
  }

  function clearGlass(host) {
    host.ctx.clearRect(0, 0, host.LCD_W, host.LCD_H);
  }

  function fillPanel(host, bgColor, borderColor) {
    var ctx = host.ctx;
    ctx.fillStyle = bgColor || 'rgba(14, 18, 28, 0.88)';
    ctx.fillRect(0, 0, host.LCD_W, host.LCD_H);
    if (borderColor) {
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = Math.max(1, Math.round(dotScale(host) / 2));
      ctx.strokeRect(1, 1, host.LCD_W - 2, host.LCD_H - 2);
    }
  }

  function drawTxt(host, str, col, row, color, maxDots) {
    var ctx = host.ctx;
    var d = dotScale(host);
    var I = host.items && host.items();
    var s = String(str || '').toUpperCase();
    // Draw crisp dark shadow/plate or direct pixel font via VpetItems if dark ink, else crisp pixel canvas text
    if (!color && I && I.drawTextFit && maxDots) {
      I.drawTextFit(ctx, s, host.fx(col), host.fy(row), host.ITEM, maxDots);
      return;
    }
    if (!color && I && I.drawText) {
      I.drawText(ctx, s, host.fx(col), host.fy(row), host.ITEM);
      return;
    }
    // Colored crisp bitmap-style text on dark COLOR panels
    ctx.save();
    ctx.fillStyle = color || '#f2f6ff';
    ctx.font = 'bold ' + Math.round(5.5 * d) + 'px monospace';
    ctx.textBaseline = 'top';
    if (maxDots) {
      ctx.beginPath();
      ctx.rect(host.fx(col), host.fy(row) - 2, maxDots * d, 8 * d);
      ctx.clip();
    }
    ctx.fillText(s, host.fx(col), host.fy(row));
    ctx.restore();
  }

  function drawMon(host, monId, col, row, frame, flip) {
    var Sp = S();
    if (!Sp) return false;
    return Sp.blit(host.ctx, monId, frame || 'idle0', host.fx(col), host.fy(row), dotScale(host), !!flip);
  }

  function drawCutin(host, monId, flip) {
    var Sp = S();
    if (!Sp) return false;
    return Sp.blitCutin(host.ctx, monId, host.fx(0), host.fy(0), dotScale(host), !!flip);
  }

  function drawShot(host, shotName, col, row, flip) {
    var Sp = S();
    if (!Sp) return false;
    return Sp.blitShot(host.ctx, shotName, host.fx(col), host.fy(row), dotScale(host), !!flip);
  }

  function setPose(name, ms, badge) {
    var t = nowMs();
    poseFx = { name: name, until: t + (ms || 2000), startedAt: t, badge: badge || null };
  }

  function poseActive() {
    return !!(poseFx.name && nowMs() < poseFx.until);
  }

  function updateWalk(host, state) {
    var tk = host.animTick();
    if (tk === walk.lastTick) return;
    walk.lastTick = tk;
    if (!state || state.dead || state.sleeping || state.injured || state.stage === 'egg' ||
        state.dmgz.coldMode || eatFx.on || flushFx.on || poseActive() || state.dmgz.encounter) {
      return;
    }
    var pCols = Math.ceil((state.poop || 0) / 2);
    var maxX = Math.max(0, 32 - 16 - pCols * 8);
    if (maxX <= 0) { walk.x = 0; walk.dir = -1; return; }
    var nx = walk.x + walk.dir * 2;
    if (nx < 0) { nx = 0; walk.dir = 1; }
    else if (nx > maxX) { nx = maxX; walk.dir = -1; }
    else if ((tk % 7) === 0) { walk.dir = -walk.dir; }
    walk.x = nx;
  }

  function drawPlay(host) {
    var s = host.state, Da = D(), Sp = S();
    var ctx = host.ctx, d = dotScale(host);
    if (Sp && !Sp.isLoaded()) Sp.load();
    clearGlass(host);

    // Check Random Encounter alert melody
    if (s.dmgz && s.dmgz.encounter && s.dmgz.encounter.triggeredAt !== lastEncounterPlayed) {
      lastEncounterPlayed = s.dmgz.encounter.triggeredAt;
      playGodzillaMotif(host);
    }

    // Dead / G-Cell Fragment / Traited Egg screen
    if (s.dead) {
      var beatD = host.animTick() % 2;
      if (s.dmgz.pendingFragment) {
        drawMon(host, 'dmgz_frag', 8, 0, beatD ? 'idle1' : 'idle0', false);
        ctx.fillStyle = beatD ? '#ff3840' : '#40d8ff';
        ctx.fillRect(host.fx(4), host.fy(2), d, d);
        ctx.fillRect(host.fx(26), host.fy(3), d, d);
        ctx.fillRect(host.fx(25), host.fy(11), d, d);
        drawTxt(host, 'G-FRAG', 4, 10, '#ffe868');
      } else if (s.dmgz.pendingTraited) {
        drawMon(host, 'dmgz_egg', 8, 0, beatD ? 'idle1' : 'idle0', false);
        drawTxt(host, 'TRAIT', 6, 10, '#88e8ff');
      } else {
        host.blitItem('grave', host.fx(8), host.fy(0), host.ITEM);
      }
      return;
    }

    // Egg / G-Cell Fragment hatching
    if (s.stage === 'egg') {
      var eggId = s.dmgz.fromFragment ? 'dmgz_frag' : 'dmgz_egg';
      drawMon(host, eggId, 8, 0, (host.animTick() % 2) ? 'idle1' : 'idle0', false);
      return;
    }

    // Flush animation
    if (flushFx.on) {
      var fEl = nowMs() - flushFx.startedAt;
      var frac = Math.min(1, fEl / 1600);
      var waveX = Math.round(32 - frac * 40);
      drawMon(host, s.mon, 8, 0, s.sleeping ? 'sleep0' : 'idle0', false);
      ctx.fillStyle = '#38a8ff';
      ctx.fillRect(host.fx(waveX), host.fy(0), 6 * d, 16 * d);
      ctx.fillStyle = '#c8f0ff';
      ctx.fillRect(host.fx(waveX + 1), host.fy(0), 2 * d, 16 * d);
      if (fEl >= 1600) {
        flushFx.on = false;
        if (flushFx.hadPoop && !flushFx.asleep) setPose('happy', 2000, 'sun');
      }
      return;
    }

    // Feeding animation (3-beat chew: t=0 drop y=0 -> t=1..4 chew y=8)
    if (eatFx.on) {
      var eBeat = Math.floor((nowMs() - eatFx.startedAt) / host.ANIM_MS);
      var frE = eBeat === 0 ? 'idle0' : ((eBeat % 2 === 1) ? 'eat1' : 'eat0');
      drawMon(host, s.mon, 10, 0, frE, false);
      var foodKey = null;
      if (eatFx.kind === 'protein') {
        if (eBeat <= 1) foodKey = 'pill';
        else if (eBeat <= 3) foodKey = 'half_pill';
      } else {
        if (eBeat <= 1) foodKey = 'meat';
        else if (eBeat <= 3) foodKey = 'half_meat';
        else foodKey = 'empty_meat';
      }
      if (foodKey) host.blitItem(foodKey, host.fx(0), host.fy(eBeat === 0 ? 0 : 8), host.ITEM);
      if (eBeat >= 5) {
        eatFx.on = false;
        host.setView('food');
        host.setSel(SELECTABLE.indexOf('FEED'));
      }
      return;
    }

    // Lights off night glass
    if (s.sleeping && !s.lights) {
      ctx.fillStyle = 'rgba(8, 12, 26, 0.88)';
      ctx.fillRect(0, 0, host.LCD_W, host.LCD_H);
      drawTxt(host, (host.animTick() % 2) ? 'Z' : 'z', 20, 3, '#72a8ff');
      return;
    }

    // Cold Mode (frozen stasis)
    if (s.dmgz.coldMode) {
      drawMon(host, s.mon, 8, 0, 'idle0', false);
      ctx.fillStyle = 'rgba(120, 210, 255, 0.34)';
      ctx.fillRect(0, 0, host.LCD_W, host.LCD_H);
      drawTxt(host, 'COLD', 1, 0, '#dff6ff');
      return;
    }

    // Standard Play + Poses + Encounters
    updateWalk(host, s);
    var pActive = poseActive();
    var beat = host.animTick() % 2;
    var monCol = walk.x;
    var flip = walk.dir > 0;
    var fr = beat ? 'idle1' : 'idle0';

    if (pActive) {
      monCol = 8;
      flip = poseFx.name === 'refuse' ? (beat === 1) : false;
      var pb = Math.floor((nowMs() - poseFx.startedAt) / host.ANIM_MS);
      if (poseFx.name === 'happy') fr = (pb % 2 === 1) ? 'happy' : 'idle0';
      else if (poseFx.name === 'angry') fr = (pb % 2 === 1) ? 'angry' : 'idle0';
      else fr = poseFx.name;
    } else if (s.dmgz.encounter) {
      monCol = 8;
      flip = false;
      fr = beat ? 'attack' : 'idle1';
    } else if (s.sleeping) {
      monCol = 8;
      flip = false;
      fr = beat ? 'sleep1' : 'sleep0';
    } else if (s.injured) {
      monCol = 8;
      flip = false;
      fr = beat ? 'hurt' : 'sick';
    }

    drawMon(host, s.mon, monCol, 0, fr, flip);

    // Emotion badge (sun or angry sparks)
    if (pActive && poseFx.badge === 'sun') {
      var sb = Math.floor((nowMs() - poseFx.startedAt) / host.ANIM_MS);
      if (sb % 2 === 1) {
        ctx.fillStyle = '#ffe038';
        ctx.fillRect(host.fx(26), host.fy(2), 3 * d, 3 * d);
        ctx.fillRect(host.fx(27), host.fy(0), d, d);
        ctx.fillRect(host.fx(27), host.fy(6), d, d);
        ctx.fillRect(host.fx(24), host.fy(3), d, d);
        ctx.fillRect(host.fx(30), host.fy(3), d, d);
      }
    } else if (pActive && poseFx.badge === 'angry') {
      var ab = Math.floor((nowMs() - poseFx.startedAt) / host.ANIM_MS);
      ctx.fillStyle = ab % 2 === 1 ? '#ff3838' : '#ffaa38';
      ctx.fillRect(host.fx(25), host.fy(1), 2 * d, d);
      ctx.fillRect(host.fx(28), host.fy(3), 2 * d, d);
    }

    // Sleep Z when lights are still on
    if (s.sleeping) {
      drawTxt(host, beat ? 'Z' : 'z', 24, 1, '#dceeff');
    }

    // Poop piles (up to 8, stacked right-to-left)
    var poop = Math.min(8, s.poop || 0);
    if (!pActive && poop > 0) {
      for (var pi = 0; pi < poop; pi++) {
        var pc = 24 - Math.floor(pi / 2) * 8;
        var pr = (pi % 2 === 0) ? 8 : 0;
        host.blitItem('poop', host.fx(pc), host.fy(pr), host.ITEM);
      }
    }

    // Injured skull
    if (s.injured && !pActive) {
      host.blitItem('skull', host.fx(24), host.fy(0), host.ITEM);
    }

    // Random Encounter flashing warning bar
    if (s.dmgz.encounter && !pActive) {
      ctx.fillStyle = beat ? 'rgba(210, 28, 28, 0.92)' : 'rgba(40, 12, 16, 0.88)';
      ctx.fillRect(host.fx(0), host.fy(0), 32 * d, 6 * d);
      drawTxt(host, 'RAID! A/B', 1, 0.5, beat ? '#fff060' : '#ff6868');
    }

    // Subtle G-Cell tier corner pip on home screen (non-intrusive 3x1 color bar at bottom-left)
    if (Da && !s.dmgz.encounter && !pActive) {
      var ti = Da.GCELL.TIERS[(s.dmgz.gTier || 1) - 1];
      ctx.fillStyle = ti.color;
      ctx.fillRect(host.fx(0), host.fy(15), 3 * d, d);
    }
  }

  function drawClock(host) {
    var s = host.state, Eng = E();
    fillPanel(host, 'rgba(12, 18, 30, 0.92)', '#3a9eff');
    var sec = Eng ? Eng.clockSeconds(s) : 0;
    var h = clockSet.on ? clockSet.h : Math.floor(sec / 3600);
    var m = clockSet.on ? clockSet.m : Math.floor((sec % 3600) / 60);
    var pad2 = function (n) { return (n < 10 ? '0' : '') + n; };
    drawTxt(host, clockSet.on ? 'SET TIME' : 'CLOCK', 2, 1, '#78c8ff');
    var blink = (host.animTick() % 2) === 0;
    var hs = (clockSet.on && clockSet.field === 0 && !blink) ? '  ' : pad2(h);
    var ms = (clockSet.on && clockSet.field === 1 && !blink) ? '  ' : pad2(m);
    drawTxt(host, hs + ':' + ms, 5, 8, '#ffffff');
  }

  function drawStatus(host) {
    var s = host.state, Eng = E(), Da = D();
    var ctx = host.ctx, d = dotScale(host);
    var page = STATUS_PAGES[statusPage % STATUS_PAGES.length];
    var m = Eng ? Eng.currentMon(s) : null;
    fillPanel(host, 'rgba(14, 18, 28, 0.92)', '#4888d8');

    if (page === 'name') {
      var nm = m ? m.nameEn : (s.dmgz.fromFragment ? 'G-FRAGMENT' : 'DIGITAMA');
      drawTxt(host, nm, 1, 1, '#ffffff', 30);
      var stg = m ? ('STG ' + m.stage + ' ' + m.attr.slice(0, 2).toUpperCase()) : 'EGG';
      drawTxt(host, stg, 1, 8, '#78d0ff');
      if (s.dmgz.fromFragment) {
        ctx.fillStyle = '#d82830';
        ctx.fillRect(host.fx(24), host.fy(8), 7 * d, 6 * d);
        drawTxt(host, 'GF', 25, 8.5, '#ffe868');
      }
    } else if (page === 'age') {
      drawTxt(host, 'AGE ' + (s.age || 0) + 'D', 2, 1, '#ffffff');
      drawTxt(host, 'WT  ' + (s.weight || 0) + 'G', 2, 8, '#b8e0ff');
    } else if (page === 'gcells') {
      var gc = Da.gCellsBreakdown(s.dmgz.gCells || 0);
      drawTxt(host, 'G-LV' + gc.tier + ' ' + gc.pts, 1, 1, gc.tierInfo.color);
      // 4-tier visual bar (14 blue + 10 yellow + 20 red mapped cleanly to 28 dots)
      ctx.fillStyle = '#242c3e';
      ctx.fillRect(host.fx(2), host.fy(8), 28 * d, 4 * d);
      var fillW = Math.round((gc.pts / Da.GCELL.MAX) * 28);
      if (fillW > 0) {
        ctx.fillStyle = gc.tierInfo.color;
        ctx.fillRect(host.fx(2), host.fy(8), fillW * d, 4 * d);
      }
      // Tier tick marks at 112, 232, 352
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(host.fx(2 + Math.round((112 / 472) * 28)), host.fy(8), 1, 4 * d);
      ctx.fillRect(host.fx(2 + Math.round((232 / 472) * 28)), host.fy(8), 1, 4 * d);
      ctx.fillRect(host.fx(2 + Math.round((352 / 472) * 28)), host.fy(8), 1, 4 * d);
      drawTxt(host, gc.tierInfo.name, 2, 12.5, '#c8d6f0', 28);
    } else if (page === 'hunger') {
      drawTxt(host, 'HUNGER', 2, 1, '#ffd480');
      var I = host.items && host.items();
      if (I && I.drawHearts) I.drawHearts(ctx, host.fx(0), host.fy(8), s.hunger || 0, 4, host.ITEM);
    } else if (page === 'strength') {
      drawTxt(host, 'STRENGTH', 2, 1, '#ff9080');
      var I2 = host.items && host.items();
      if (I2 && I2.drawHearts) I2.drawHearts(ctx, host.fx(0), host.fy(8), s.strength || 0, 4, host.ITEM);
    } else if (page === 'dp') {
      var pow = Eng ? Eng.effectivePower(s) : 0;
      drawTxt(host, 'DP ' + (s.dp || 0) + '/' + (s.dpMax || 0), 2, 1, '#78f0a8');
      drawTxt(host, 'PW ' + pow, 2, 8, '#ffe066');
    } else if (page === 'win') {
      var wr = Eng ? Eng.winRatio(s) : 0;
      drawTxt(host, 'WIN ' + wr + '%', 2, 1, '#80e0ff');
      drawTxt(host, (s.wins || 0) + 'W ' + (s.losses || 0) + 'L', 2, 8, '#dce8ff');
    } else if (page === 'quest') {
      var qCnt = Object.keys(s.dmgz.questCleared || {}).length;
      var aCnt = Object.keys(s.dmgz.album || {}).length;
      drawTxt(host, 'Q:' + qCnt + '/10 D:' + aCnt, 1, 1, '#ffe068');
      var bgName = s.dmgz.activeBg === 'dmgz_bg_logo' ? 'BG:LOGO'
        : (s.dmgz.activeBg === 'dmgz_bg_70th' ? 'BG:70TH' : 'BG:G-CELL');
      drawTxt(host, bgName, 1, 8, '#88d8ff');
    }
  }

  function drawFoodMenu(host) {
    fillPanel(host, 'rgba(14, 18, 28, 0.92)', '#e89038');
    drawTxt(host, (foodSel === 0 ? '>' : ' ') + 'MEAT', 1, 1, foodSel === 0 ? '#ffe868' : '#b8c4d8');
    drawTxt(host, (foodSel === 1 ? '>' : ' ') + 'PROT -4G', 1, 8, foodSel === 1 ? '#ff7878' : '#b8c4d8');
  }

  function drawLightMenu(host) {
    var s = host.state;
    fillPanel(host, 'rgba(14, 18, 28, 0.92)', '#68b8ff');
    var labels = ['LIGHT ON', 'LIGHT OFF', s.dmgz.coldMode ? 'COLD:ON' : 'COLD:OFF'];
    var start = lightSel === 2 ? 1 : 0;
    for (var i = 0; i < 2; i++) {
      var idx = start + i;
      var active = idx === lightSel;
      drawTxt(host, (active ? '>' : ' ') + labels[idx], 1, i === 0 ? 1 : 8, active ? '#ffe868' : '#b0c0d8');
    }
  }

  function drawQuestMenu(host) {
    var Da = D(), s = host.state;
    fillPanel(host, 'rgba(14, 18, 28, 0.92)', '#f04848');
    var area = Da.QUEST_AREAS[questSel] || Da.QUEST_AREAS[0];
    var cleared = !!(s.dmgz.questCleared && s.dmgz.questCleared[area.id]);
    drawTxt(host, 'QUEST', 1, 1, '#ff7878');
    drawTxt(host, '>' + area.label + (cleared ? '*' : ''), 1, 8, '#ffe868');
  }

  // ---- Two-Phase Training (Phase 1 Anti-G Weapons -> Phase 2 M.O.G.E.R.A.) ----
  function startTraining(host) {
    var Eng = E();
    if (!Eng || !Eng.canTrain(host.state)) {
      setPose('refuse', 1100);
      host.setView('play');
      return;
    }
    var waves = [];
    for (var i = 0; i < 5; i++) waves.push(Math.random() < 0.5 ? 0 : 1);
    train = {
      on: true,
      phase: 'p1_intro',
      phaseAt: nowMs(),
      wave: 0,
      waves: waves,
      shotHeight: 0,
      mash: 0,
      p2Won: false,
      gDelta: 0
    };
    host.setView('train');
  }

  function tickTraining(host) {
    if (!train.on) return;
    var el = nowMs() - train.phaseAt;
    var Eng = E();

    if (train.phase === 'p1_intro' && el >= 900) {
      train.phase = 'p1_wave';
      train.phaseAt = nowMs();
    } else if (train.phase === 'p1_wave' && el >= 1800) {
      // Timed out without intercepting -> Phase 1 Fail (-2 G, 0 Str)
      var rFail = Eng.applyTrainPhase1Fail(host.state);
      train.gDelta = rFail.gDelta || -2;
      train.phase = 'p1_fail';
      train.phaseAt = nowMs();
      host.persist();
    } else if (train.phase === 'p1_hit' && el >= 550) {
      train.wave++;
      if (train.wave >= 5) {
        train.phase = 'p2_intro';
        train.phaseAt = nowMs();
      } else {
        train.phase = 'p1_wave';
        train.phaseAt = nowMs();
      }
    } else if (train.phase === 'p1_fail' && el >= 1500) {
      train.on = false;
      host.setView('play');
      setPose('angry', 2000, 'angry');
    } else if (train.phase === 'p2_intro' && el >= 1000) {
      train.phase = 'p2_ready';
      train.phaseAt = nowMs();
    } else if (train.phase === 'p2_ready' && el >= 600) {
      train.phase = 'p2_mash';
      train.phaseAt = nowMs();
      train.mash = 0;
    } else if (train.phase === 'p2_mash' && el >= 3000) {
      var segs = Math.min(4, Math.floor(train.mash / 3));
      train.p2Won = segs >= 4;
      var r2 = Eng.applyTrainPhase2(host.state, train.p2Won);
      train.gDelta = r2.gDelta || (train.p2Won ? 4 : 2);
      train.phase = 'p2_fire';
      train.phaseAt = nowMs();
      host.persist();
    } else if (train.phase === 'p2_fire' && el >= 1100) {
      train.phase = 'p2_result';
      train.phaseAt = nowMs();
    } else if (train.phase === 'p2_result' && el >= 1500) {
      train.on = false;
      host.setView('play');
      setPose(train.p2Won ? 'happy' : 'idle0', 2000, train.p2Won ? 'sun' : null);
    }
  }

  function handleTrainPress(host, btn) {
    if (!train.on) return false;
    var Eng = E();
    if (btn === 'C') {
      // Cancel before M.O.G.E.R.A. attack grants no rewards
      if (train.phase !== 'p2_fire' && train.phase !== 'p2_result' && train.phase !== 'p1_fail') {
        train.on = false;
        host.setView('play');
        return true;
      }
      return true;
    }
    if (train.phase === 'p1_wave' && (btn === 'A' || btn === 'B')) {
      var chosen = (btn === 'A') ? 0 : 1; // A = High, B = Low
      train.shotHeight = chosen;
      var target = train.waves[train.wave];
      if (chosen === target) {
        beep(host, 1500, 45);
        train.phase = 'p1_hit';
        train.phaseAt = nowMs();
      } else {
        beep(host, 360, 120);
        var rFail = Eng.applyTrainPhase1Fail(host.state);
        train.gDelta = rFail.gDelta || -2;
        train.phase = 'p1_fail';
        train.phaseAt = nowMs();
        host.persist();
      }
      return true;
    }
    if (train.phase === 'p2_mash' && (btn === 'A' || btn === 'B')) {
      train.mash++;
      beep(host, 1100 + Math.min(12, train.mash) * 60, 25);
      if (train.mash >= 12) {
        train.p2Won = true;
        var r2 = Eng.applyTrainPhase2(host.state, true);
        train.gDelta = r2.gDelta || 4;
        train.phase = 'p2_fire';
        train.phaseAt = nowMs();
        host.persist();
      }
      return true;
    }
    return true;
  }

  function drawTraining(host) {
    var s = host.state, Eng = E();
    var m = Eng ? Eng.currentMon(s) : null;
    var shot = (m && m.shot) || 'atomic';
    var ctx = host.ctx, d = dotScale(host);
    var el = nowMs() - train.phaseAt;
    clearGlass(host);

    if (train.phase === 'p1_intro') {
      fillPanel(host, 'rgba(18, 22, 34, 0.90)', '#40b8ff');
      drawTxt(host, 'ANTI-G', 4, 1, '#ff6868');
      drawTxt(host, 'A:HI B:LO', 1, 8, '#ffe868');
      return;
    }
    if (train.phase === 'p1_wave') {
      var target = train.waves[train.wave];
      var wx = Math.min(12, Math.floor((el / 1800) * 14));
      var wy = target === 0 ? 0 : 8;
      var wId = target === 0 ? 'dmgz_antig_high' : 'dmgz_antig_low';
      drawMon(host, wId, wx, wy, 'idle0', false);
      drawMon(host, s.mon, 16, 0, 'idle1', false);
      // Wave progress pips
      for (var i = 0; i < 5; i++) {
        ctx.fillStyle = i < train.wave ? '#40ff90' : (i === train.wave ? '#ffe848' : '#3a4658');
        ctx.fillRect(host.fx(2 + i * 2), host.fy(target === 0 ? 14 : 1), d, d);
      }
      return;
    }
    if (train.phase === 'p1_hit') {
      var sy = train.shotHeight === 0 ? 0 : 8;
      var sx = Math.max(2, 12 - Math.floor((el / 550) * 10));
      drawMon(host, s.mon, 16, 0, 'attack', false);
      drawShot(host, shot, sx, sy, false);
      if (el > 280) {
        ctx.fillStyle = '#fff060';
        ctx.fillRect(host.fx(2), host.fy(sy + 1), 6 * d, 6 * d);
      }
      return;
    }
    if (train.phase === 'p1_fail') {
      fillPanel(host, 'rgba(42, 12, 14, 0.90)', '#ff3838');
      drawTxt(host, 'MISS!', 6, 1, '#ff6060');
      drawTxt(host, 'G ' + train.gDelta, 7, 8, '#ffe080');
      return;
    }
    if (train.phase === 'p2_intro') {
      fillPanel(host, 'rgba(18, 22, 34, 0.92)', '#ffe040');
      drawTxt(host, 'MOGERA!', 3, 1, '#ffe868');
      drawTxt(host, 'MASH A/B', 2, 8, '#78e0ff');
      return;
    }
    if (train.phase === 'p2_ready') {
      drawMon(host, 'dmgz_mogera', 0, 0, 'idle0', true);
      drawMon(host, s.mon, 16, 0, 'attack', false);
      drawTxt(host, '!', 13, 2, '#ffe840');
      return;
    }
    if (train.phase === 'p2_mash') {
      drawMon(host, 'dmgz_mogera', 0, 0, (host.animTick() % 2) ? 'idle1' : 'idle0', true);
      drawMon(host, s.mon, 16, 0, (train.mash % 2) ? 'attack' : 'idle1', false);
      // 4-segment COLOR gauge on bottom left
      var segs = Math.min(4, Math.floor(train.mash / 3));
      ctx.fillStyle = 'rgba(10, 14, 24, 0.85)';
      ctx.fillRect(host.fx(1), host.fy(12), 14 * d, 4 * d);
      for (var sg = 0; sg < 4; sg++) {
        ctx.fillStyle = sg < segs ? (sg === 3 ? '#ff3838' : '#40d8ff') : '#2a3448';
        ctx.fillRect(host.fx(2 + sg * 3), host.fy(13), 2 * d, 2 * d);
      }
      return;
    }
    if (train.phase === 'p2_fire') {
      var bx = Math.max(4, 14 - Math.floor((el / 900) * 12));
      drawMon(host, 'dmgz_mogera', 0, 0, el > 500 ? 'hurt' : 'idle0', true);
      drawMon(host, s.mon, 16, 0, 'attack', false);
      drawShot(host, shot, bx, 4, false);
      if (el > 650) {
        ctx.fillStyle = train.p2Won ? '#ff5030' : '#ffd848';
        ctx.fillRect(host.fx(2), host.fy(2), 10 * d, 10 * d);
      }
      return;
    }
    if (train.phase === 'p2_result') {
      fillPanel(host, 'rgba(14, 22, 34, 0.92)', train.p2Won ? '#40ff90' : '#ffd048');
      drawTxt(host, train.p2Won ? 'GREAT!' : 'GOOD!', 5, 1, train.p2Won ? '#60ffa8' : '#ffe868');
      drawTxt(host, 'STR+1 G+' + train.gDelta, 1, 8, '#ffffff');
    }
  }

  // ---- Quest Mode & Random Encounter Battle (with 32x16 COLOR Cut-in!) ----
  function startQuestArea(host, areaIdx) {
    var Da = D(), Eng = E();
    if (!Eng || !Eng.canBattle(host.state)) {
      setPose('refuse', 1100);
      host.setView('play');
      return;
    }
    var area = Da.QUEST_AREAS[areaIdx] || Da.QUEST_AREAS[0];
    battle = {
      on: true,
      isEncounter: false,
      areaIdx: areaIdx,
      roundIdx: 0,
      phase: 'cutin_foe',
      phaseAt: nowMs(),
      mash: 0,
      foe: area.rounds[0],
      result: null,
      clashIdx: 0,
      unlockMsg: null
    };
    host.setView('battle');
  }

  function startEncounterBattle(host) {
    var s = host.state, Da = D(), Eng = E();
    if (!s.dmgz || !s.dmgz.encounter || !Eng.canBattle(s)) return false;
    var foeMon = Da.monster(s.dmgz.encounter.foe) || Da.monster('dmgz_godzilla_1954');
    battle = {
      on: true,
      isEncounter: true,
      areaIdx: -1,
      roundIdx: 0,
      phase: 'warn',
      phaseAt: nowMs(),
      mash: 0,
      foe: { mon: foeMon.id, attr: foeMon.attr, power: foeMon.power },
      result: null,
      clashIdx: 0,
      unlockMsg: null
    };
    host.setView('battle');
    return true;
  }

  function tickBattle(host) {
    if (!battle.on) return;
    var el = nowMs() - battle.phaseAt;
    var Eng = E(), Da = D();

    if (battle.phase === 'warn' && el >= 900) {
      battle.phase = 'cutin_foe';
      battle.phaseAt = nowMs();
    } else if (battle.phase === 'cutin_foe' && el >= 950) {
      battle.phase = 'cutin_self';
      battle.phaseAt = nowMs();
    } else if (battle.phase === 'cutin_self' && el >= 950) {
      battle.phase = 'charge';
      battle.phaseAt = nowMs();
      battle.mash = 0;
    } else if (battle.phase === 'charge' && el >= 2200) {
      var lvl = Math.min(4, Math.floor(battle.mash / 3));
      battle.result = Eng.resolveBattle(host.state, battle.foe, {
        chargeLevel: lvl,
        isEncounter: battle.isEncounter
      });
      battle.clashIdx = 0;
      battle.phase = 'clash';
      battle.phaseAt = nowMs();
      host.persist();
    } else if (battle.phase === 'clash' && el >= 800) {
      battle.clashIdx++;
      if (!battle.result || battle.clashIdx >= battle.result.rounds.length) {
        battle.phase = 'round_end';
        battle.phaseAt = nowMs();
      } else {
        battle.phaseAt = nowMs();
      }
    } else if (battle.phase === 'round_end' && el >= 1500) {
      var won = !!(battle.result && battle.result.won);
      if (!battle.isEncounter && won) {
        var area = Da.QUEST_AREAS[battle.areaIdx];
        if (area && battle.roundIdx + 1 < area.rounds.length) {
          battle.roundIdx++;
          battle.foe = area.rounds[battle.roundIdx];
          battle.result = null;
          battle.phase = 'cutin_foe';
          battle.phaseAt = nowMs();
          return;
        }
        if (area) {
          var cr = Eng.completeQuestArea(host.state, area.id);
          battle.unlockMsg = cr.unlocked === 'area7_evo' ? 'EVO UNLOCK!'
            : (cr.unlocked === 'dmgz_bg_logo' ? 'LOGO BG!'
              : (cr.unlocked === 'dmgz_bg_70th' ? '70TH BG!'
                : (cr.unlocked === 'gcell_bg2' ? 'G-BG2!' : 'AREA CLEAR!')));
          battle.phase = 'area_clear';
          battle.phaseAt = nowMs();
          host.persist();
          return;
        }
      }
      battle.on = false;
      host.setView('play');
      setPose(won ? 'happy' : 'hurt', 2000, won ? 'sun' : 'angry');
    } else if (battle.phase === 'area_clear' && el >= 1800) {
      battle.on = false;
      host.setView('play');
      setPose('happy', 2000, 'sun');
    }
  }

  function handleBattlePress(host, btn) {
    if (!battle.on) return false;
    if (battle.phase === 'charge' && (btn === 'A' || btn === 'B')) {
      battle.mash++;
      beep(host, 1200 + Math.min(12, battle.mash) * 50, 22);
      return true;
    }
    return true;
  }

  function drawBattle(host) {
    var s = host.state, Da = D(), Eng = E();
    var ctx = host.ctx, d = dotScale(host);
    var el = nowMs() - battle.phaseAt;
    var selfMon = Eng ? Eng.currentMon(s) : null;
    var foeMon = battle.foe ? Da.monster(battle.foe.mon) : null;
    clearGlass(host);

    if (battle.phase === 'warn') {
      fillPanel(host, (host.animTick() % 2) ? '#881418' : '#240c14', '#ff3838');
      drawTxt(host, 'WARNING!', 3, 1, '#ffe840');
      drawTxt(host, 'KAIJU RAID', 1, 8, '#ffffff');
      return;
    }
    if (battle.phase === 'cutin_foe') {
      fillPanel(host, '#1a0c18', '#ff3840');
      // Speedlines behind enemy 32x16 Cut-in
      ctx.fillStyle = 'rgba(255, 64, 64, 0.35)';
      ctx.fillRect(host.fx(0), host.fy(2), 32 * d, 2 * d);
      ctx.fillRect(host.fx(0), host.fy(12), 32 * d, 2 * d);
      if (foeMon) drawCutin(host, foeMon.id, true);
      return;
    }
    if (battle.phase === 'cutin_self') {
      fillPanel(host, '#0c182a', '#40c0ff');
      ctx.fillStyle = 'rgba(64, 192, 255, 0.35)';
      ctx.fillRect(host.fx(0), host.fy(2), 32 * d, 2 * d);
      ctx.fillRect(host.fx(0), host.fy(12), 32 * d, 2 * d);
      drawCutin(host, s.mon, false);
      return;
    }
    if (battle.phase === 'charge') {
      if (foeMon) drawMon(host, foeMon.id, 0, 0, 'idle1', true);
      drawMon(host, s.mon, 16, 0, (battle.mash % 2) ? 'attack' : 'idle1', false);
      var lvl = Math.min(4, Math.floor(battle.mash / 3));
      ctx.fillStyle = 'rgba(10, 14, 24, 0.86)';
      ctx.fillRect(host.fx(8), host.fy(12), 16 * d, 4 * d);
      for (var i = 0; i < 4; i++) {
        ctx.fillStyle = i < lvl ? '#40e8ff' : '#2a3448';
        ctx.fillRect(host.fx(9 + i * 3.5), host.fy(13), 2.5 * d, 2 * d);
      }
      return;
    }
    if (battle.phase === 'clash' && battle.result) {
      var rd = battle.result.rounds[Math.min(battle.clashIdx, battle.result.rounds.length - 1)];
      var pHit = rd ? rd.playerHit : true;
      var frac = Math.min(1, el / 600);
      var pFr = pHit ? 'attack' : (el > 450 ? 'hurt' : 'idle1');
      var fFr = !pHit ? 'attack' : (el > 450 ? 'hurt' : 'idle1');
      if (foeMon) drawMon(host, foeMon.id, 0, 0, fFr, true);
      drawMon(host, s.mon, 16, 0, pFr, false);
      var shotName = pHit ? ((selfMon && selfMon.shot) || 'atomic') : ((foeMon && foeMon.shot) || 'blast');
      var sx = pHit ? Math.round(14 - frac * 10) : Math.round(10 + frac * 10);
      drawShot(host, shotName, sx, 4, !pHit);
      // Live 3-pip HP bars
      var eHp = rd ? rd.eHp : 3;
      var pHp = rd ? rd.pHp : 3;
      for (var h = 0; h < 3; h++) {
        ctx.fillStyle = h < eHp ? '#ff4848' : '#2c2028';
        ctx.fillRect(host.fx(1 + h * 3), host.fy(14), 2 * d, 2 * d);
        ctx.fillStyle = h < pHp ? '#40ff90' : '#202c28';
        ctx.fillRect(host.fx(22 + h * 3), host.fy(14), 2 * d, 2 * d);
      }
      return;
    }
    if (battle.phase === 'round_end' && battle.result) {
      var won = battle.result.won;
      var gd = battle.result.gDelta || 0;
      fillPanel(host, won ? 'rgba(14, 34, 24, 0.92)' : 'rgba(42, 14, 18, 0.92)', won ? '#40ff90' : '#ff4848');
      drawTxt(host, won ? 'WIN!' : 'LOSE', 6, 1, won ? '#60ffa8' : '#ff7070');
      drawTxt(host, 'G ' + (gd >= 0 ? '+' : '') + gd, 6, 8, '#ffe868');
      return;
    }
    if (battle.phase === 'area_clear') {
      fillPanel(host, 'rgba(18, 28, 46, 0.94)', '#ffe040');
      drawTxt(host, 'CLEAR!', 5, 1, '#ffe868');
      drawTxt(host, battle.unlockMsg || 'VICTORY', 1, 8, '#78e8ff');
    }
  }

  function drawEvo(host) {
    var s = host.state, Sp = S();
    var ctx = host.ctx, d = dotScale(host);
    if (Sp && !Sp.isLoaded()) Sp.load();
    clearGlass(host);
    var ef = host.evoFx || { t: 0, from: s.mon, to: s.mon };
    var t = ef.t || 0;
    var fromId = ef.from || s.mon;
    var toId = ef.to || s.mon;
    var isHatch = (fromId === 'dmgz_egg' || fromId === 'dmgz_frag');
    var isFrag = (fromId === 'dmgz_frag');
    var beat = t % 2;

    if (isHatch) {
      if (t < 4) {
        var dx = beat ? 1 : -1;
        drawMon(host, fromId, 8 + dx, 0, beat ? 'idle1' : 'idle0', false);
        ctx.fillStyle = isFrag ? (beat ? '#ff3840' : '#40d8ff') : (beat ? '#ffe868' : '#ffffff');
        ctx.fillRect(host.fx(5), host.fy(3), d, d);
        ctx.fillRect(host.fx(26), host.fy(3), d, d);
        ctx.fillRect(host.fx(6), host.fy(12), d, d);
        ctx.fillRect(host.fx(25), host.fy(12), d, d);
      } else if (t < 6) {
        ctx.fillStyle = isFrag ? 'rgba(64, 216, 255, 0.55)' : 'rgba(255, 255, 255, 0.65)';
        ctx.fillRect(0, 0, host.LCD_W, host.LCD_H);
        drawMon(host, toId, 8, 0, 'idle0', false);
      } else {
        drawMon(host, toId, 8, 0, beat ? 'happy' : 'idle0', false);
        if (beat) {
          ctx.fillStyle = '#ffe038';
          ctx.fillRect(host.fx(25), host.fy(2), 2 * d, 2 * d);
        }
      }
      return;
    }

    if (t < 6) {
      ctx.fillStyle = beat ? 'rgba(64, 200, 255, 0.35)' : 'rgba(255, 64, 64, 0.25)';
      ctx.fillRect(0, 0, host.LCD_W, host.LCD_H);
      drawMon(host, beat ? toId : fromId, 8, 0, 'idle0', false);
    } else {
      drawMon(host, toId, 8, 0, beat ? 'attack' : 'happy', false);
      if (beat) {
        ctx.fillStyle = '#ffe048';
        ctx.fillRect(host.fx(4), host.fy(2), 2 * d, 2 * d);
        ctx.fillRect(host.fx(26), host.fy(2), 2 * d, 2 * d);
      }
    }
  }

  function drawDying(host) {
    var s = host.state, Sp = S();
    var ctx = host.ctx;
    if (Sp && !Sp.isLoaded()) Sp.load();
    clearGlass(host);
    var beat = host.animTick() % 2;
    ctx.fillStyle = beat ? 'rgba(18, 10, 14, 0.55)' : 'rgba(36, 12, 16, 0.35)';
    ctx.fillRect(0, 0, host.LCD_W, host.LCD_H);
    if (!beat) drawMon(host, s.mon, 8, 0, 'hurt', false);
    host.blitItem('skull', host.fx(24), host.fy(0), host.ITEM);
  }

  // ---- Main Draw Dispatch ----
  function draw(host) {
    if (!host || !host.state) return;
    var v = host.view || 'play';
    if (v === 'evo') drawEvo(host);
    else if (v === 'dying') drawDying(host);
    else if (v === 'train' && train.on) drawTraining(host);
    else if (v === 'battle' && battle.on) drawBattle(host);
    else if (v === 'clock') drawClock(host);
    else if (v === 'status') drawStatus(host);
    else if (v === 'food') drawFoodMenu(host);
    else if (v === 'lightMenu') drawLightMenu(host);
    else if (v === 'battleMenu') drawQuestMenu(host);
    else drawPlay(host);
  }

  // ---- Input Handlers (A / B / C / Chords) ----
  function pressA(host) {
    var s = host.state, v = host.view || 'play';
    if (!s) return true;
    if (v === 'evo' || v === 'dying') return true;
    if (v === 'train' && train.on) return handleTrainPress(host, 'A');
    if (v === 'battle' && battle.on) return handleBattlePress(host, 'A');
    if (eatFx.on || flushFx.on) return true;

    if (v === 'clock') {
      if (clockSet.on) {
        if (clockSet.field === 0) clockSet.h = (clockSet.h + 1) % 24;
        else clockSet.m = (clockSet.m + 1) % 60;
      }
      return true;
    }
    if (v === 'status') { statusPage = (statusPage + 1) % STATUS_PAGES.length; return true; }
    if (v === 'food') { foodSel = (foodSel + 1) % 2; return true; }
    if (v === 'lightMenu') { lightSel = (lightSel + 1) % 3; return true; }
    if (v === 'battleMenu') { questSel = (questSel + 1) % D().QUEST_AREAS.length; return true; }

    // Home screen: if Random Encounter is calling & no icon selected, A accepts Raid!
    if (v === 'play' && s.dmgz && s.dmgz.encounter && host.getSel() < 0) {
      return startEncounterBattle(host);
    }
    if (s.dead || s.stage === 'egg') return true;
    var cur = host.getSel();
    host.setSel(cur >= SELECTABLE.length - 1 ? -1 : cur + 1);
    return true;
  }

  function pressB(host) {
    var s = host.state, v = host.view || 'play', Eng = E();
    if (!s) return true;
    if (v === 'evo' || v === 'dying') return true;
    if (v === 'train' && train.on) return handleTrainPress(host, 'B');
    if (v === 'battle' && battle.on) return handleBattlePress(host, 'B');
    if (eatFx.on || flushFx.on) return true;

    if (v === 'clock') {
      if (clockSet.on) {
        if (clockSet.field === 0) clockSet.field = 1;
        else {
          var sec = clockSet.h * 3600 + clockSet.m * 60;
          s.clockOffset = (((sec - (s.gameTime || 0)) % 86400) + 86400) % 86400;
          s.clockAnchor = { value: sec, at: Date.now() };
          s.clockSyncOffset = s.clockOffset;
          clockSet.on = false;
          host.persist();
        }
      } else {
        host.setView(s.dead ? 'grave' : 'play');
      }
      return true;
    }
    if (v === 'status') {
      if (STATUS_PAGES[statusPage % STATUS_PAGES.length] === 'quest') {
        Eng.cycleActiveBg(s);
        host.persist();
      } else {
        statusPage = (statusPage + 1) % STATUS_PAGES.length;
      }
      return true;
    }
    if (v === 'food') {
      var kind = foodSel === 0 ? 'meat' : 'protein';
      var r = Eng.feed(s, kind);
      host.setView('play');
      if (!r || !r.ok || r.refused) {
        setPose('refuse', 1100);
        host.returnToFoodSoon(1100);
      } else {
        eatFx = { on: true, kind: kind, t: 0, startedAt: nowMs() };
        host.persist();
      }
      return true;
    }
    if (v === 'lightMenu') {
      if (lightSel === 0) Eng.setLights(s, true);
      else if (lightSel === 1) Eng.setLights(s, false);
      else Eng.setColdMode(s, !s.dmgz.coldMode);
      host.setView('play');
      host.setSel(-1);
      host.persist();
      return true;
    }
    if (v === 'battleMenu') {
      startQuestArea(host, questSel);
      return true;
    }

    // Home screen
    if (v === 'play' && s.dmgz && s.dmgz.encounter && host.getSel() < 0) {
      return startEncounterBattle(host);
    }
    var cur = host.getSel();
    if (cur < 0) {
      clockSet.on = false;
      host.setView('clock');
      return true;
    }
    if (s.dead || s.stage === 'egg') return true;
    var icon = SELECTABLE[cur];
    if (icon === 'STATUS') { statusPage = 0; host.setView('status'); }
    else if (icon === 'FEED') { foodSel = 0; host.setView('food'); }
    else if (icon === 'TRAIN') { startTraining(host); }
    else if (icon === 'BATTLE') {
      if (!Eng.canBattle(s)) { setPose('refuse', 1100); return true; }
      host.setView('battleMenu');
    } else if (icon === 'FLUSH') {
      var fr = Eng.flush(s);
      if (fr && fr.ok) {
        flushFx = { on: true, startedAt: nowMs(), hadPoop: fr.hadPoop, asleep: fr.asleep };
        host.persist();
      }
    } else if (icon === 'LIGHT') {
      lightSel = s.dmgz.coldMode ? 2 : (s.lights ? 0 : 1);
      host.setView('lightMenu');
    } else if (icon === 'MEDIC') {
      var hr = Eng.heal(s);
      if (hr && hr.ok) {
        setPose(hr.cured ? 'happy' : 'angry', 2000, hr.cured ? 'sun' : 'angry');
        host.persist();
      } else {
        setPose('refuse', 1100);
      }
    }
    return true;
  }

  function pressC(host) {
    var s = host.state, v = host.view || 'play', Eng = E();
    if (!s) return true;
    if (v === 'evo' || v === 'dying') return true;
    if (v === 'train' && train.on) return handleTrainPress(host, 'C');
    if (v === 'battle' && battle.on) return true;
    if (eatFx.on || flushFx.on) return true;

    if (v === 'clock' && clockSet.on) {
      var sec = clockSet.h * 3600 + clockSet.m * 60;
      s.clockOffset = (((sec - (s.gameTime || 0)) % 86400) + 86400) % 86400;
      s.clockAnchor = { value: sec, at: Date.now() };
      s.clockSyncOffset = s.clockOffset;
      clockSet.on = false;
      host.persist();
      return true;
    }
    if (v === 'play' && s.dmgz && s.dmgz.encounter && host.getSel() < 0) {
      Eng.declineEncounter(s);
      host.persist();
      return true;
    }
    if (s.dead) {
      host.setView('grave');
      host.setSel(-1);
      return true;
    }
    host.setView('play');
    host.setSel(-1);
    return true;
  }

  function maybeChord(host, keyA, keyC) {
    var s = host.state, v = host.view || 'play', Eng = E();
    if (!s || !(keyA && keyC)) return false;
    if (v === 'evo' || v === 'dying') return false;
    if (v === 'clock' && !clockSet.on) {
      var sec = Eng ? Eng.clockSeconds(s) : 0;
      clockSet = { on: true, h: Math.floor(sec / 3600), m: Math.floor((sec % 3600) / 60), field: 0 };
      return true;
    }
    if (s.dead) {
      Eng.hatchNext(s);
      host.setView('play');
      host.setSel(-1);
      host.persist();
      return true;
    }
    if (v === 'play' && host.setSoundOn && host.isSoundOn) {
      var nextOn = !host.isSoundOn();
      host.setSoundOn(nextOn);
      if (host.toast) host.toast(nextOn ? '音效：開' : '音效：關');
      return true;
    }
    return false;
  }

  function maybeAB(host, keyA, keyB) {
    var s = host.state, v = host.view || 'play', Eng = E();
    if (!s || !(keyA && keyB)) return false;
    if (v === 'evo' || v === 'dying') return false;
    if (s.dead) {
      Eng.hatchNext(s);
      host.setView('play');
      host.setSel(-1);
      host.persist();
      return true;
    }
    return false;
  }

  function resetUi() {
    statusPage = 0;
    foodSel = 0;
    lightSel = 0;
    questSel = 0;
    clockSet = { on: false, h: 12, m: 0, field: 0 };
    walk = { x: 8, dir: -1, lastTick: -1 };
    eatFx = { on: false, kind: 'meat', t: 0, startedAt: 0 };
    flushFx = { on: false, startedAt: 0, hadPoop: false, asleep: false };
    poseFx = { name: null, until: 0, startedAt: 0, badge: null };
    train.on = false;
    train.phase = 'idle';
    battle.on = false;
    battle.phase = 'idle';
    lastEncounterPlayed = 0;
  }

  function tickMinigame(host) {
    if (!host || !host.state) return;
    if (host.view === 'evo' || host.view === 'dying') {
      train.on = false;
      battle.on = false;
      eatFx.on = false;
      flushFx.on = false;
      if (host.getSel && host.getSel() >= 0 && host.setSel) host.setSel(-1);
      return;
    }
    if (train.on && host.view !== 'train') train.on = false;
    if (battle.on && host.view !== 'battle') battle.on = false;
    if (train.on) tickTraining(host);
    if (battle.on) tickBattle(host);
  }

  function isCallLit(state) {
    var Eng = E();
    return !!(Eng && Eng.isCallLit(state));
  }

  var api = {
    SELECTABLE: SELECTABLE,
    STATUS_PAGES: STATUS_PAGES,
    backdropFor: backdropFor,
    draw: draw,
    pressA: pressA,
    pressB: pressB,
    pressC: pressC,
    maybeChord: maybeChord,
    maybeAB: maybeAB,
    resetUi: resetUi,
    tickMinigame: tickMinigame,
    isCallLit: isCallLit,
    startTraining: startTraining,
    startQuestArea: startQuestArea,
    startEncounterBattle: startEncounterBattle,
    _state: function () { return { statusPage: statusPage, foodSel: foodSel, lightSel: lightSel, questSel: questSel, train: train, battle: battle, eatFx: eatFx, flushFx: flushFx }; }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.DmgzUI = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

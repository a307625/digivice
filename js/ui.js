/**
 * Official-device Digital Monster UI.
 * Button mapping, icon order, status pages, items and sleep rules:
 * see /workspace/ui-research/ui-spec.md.
 */
(function () {
  'use strict';

  var LCD_W = 160, LCD_H = 96, MON = 2;
  /* Official 1997 playfield is 32×16 dots. A 16-dot-tall monster is a 32×32
     cell drawn at MON=2, so 1 original dot = 4 canvas px. Items and glyphs
     use the same scale (ITEM=4). The 1997 / DM20 glass is that 2:1 field
     edge to edge (128×64). Other families keep a centered field on 160×96. */
  var DOT = 4;
  var FW = 32, FH = 16;
  var OX = 16, OY = 16;
  var ITEM = 4;
  var ANIM_MS = 500;  /* official 2 Hz LCD frame (firmware heartbeat) */
  /* v180 (Eric 2026-12-06, t229u): back to the v176 rule. Every 1997 happy+sun
     / angry+cross / skull result animation plays EXACTLY 4 times = 8 beats of
     500 ms. The emotion shows on the even beats 0, 2, 4, 6 and idle0 on the odd
     beats 1, 3, 5, 7 (4000 ms). (v177 had made it 3 times; reverted.)
     Always counted from the pose's own start time, never from the global tick,
     so the first beat is always an emotion beat. */
  var EMO97_BEAT_MS = 500;
  var EMO97_BEATS = 8;
  var EMO97_MS = EMO97_BEAT_MS * EMO97_BEATS; // 4000
  var EMO20_BEAT_MS = 500;
  var EMO20_BEATS = 8;
  var EMO20_MS = EMO20_BEAT_MS * EMO20_BEATS; // 4000
  var FLUSH_MS = 50;  /* flush is 10× the walk clock (berational) */
  function fx(d) { return OX + d * DOT; }
  function fy(d) { return OY + d * DOT; }
  var shotAnimAt = 0;
  var lastAnimAt = 0;
  var flushLastAt = 0;
  function animNow() {
    if (shotMode) return shotAnimAt;
    return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  }
  function animTick() { return Math.floor(animNow() / ANIM_MS); }

  var SELECTABLE = (window.VpetItems && window.VpetItems.SELECTABLE) ||
    ['STATUS', 'FEED', 'TRAIN', 'BATTLE', 'FLUSH', 'LIGHT', 'MEDIC'];
  var SPEEDS = [1, 10, 60, 120, 600];
  var PAPER = '#c6cbb8';
  var NIGHT = '#10141c';
  var INK = '#1a1c16';

  var canvas, ctx;
  var state = null;
  var view = 'play';
  var sel = -1;
  var statusPage = 0;
  var foodSel = 0;
  var battleSel = 0;
  var frame = 0;
  var lastSave = 0;
  var lastKeyAt = 0;
  var shotMode = false;
  var cache = {};
  var scanTimer = null;
  var scanStream = null;
  var train = { t: 0, pos: 0, dir: 1, done: false, success: false };
  // v178: session token so a leftover result timeout cannot yank a newer
  // training session (or fire playPose after the player already left).
  var trainGen = 0;
  function nextTrainGen() {
    trainGen += 1;
    return trainGen;
  }
  function scheduleTrainResultPose(success, delay, poseMs, soloMon) {
    var gen = trainGen;
    var ok = !!success;
    var ms = poseMs;
    var solo = soloMon || null;
    setTimeout(function () {
      if (gen !== trainGen) return;
      if (view !== 'train') return;
      view = 'play';
      playPose(ok ? 'happy' : 'angry', ms, 'train', solo);
    }, delay);
  }
  var charge = { on: false };
  var evoFx = { t: 0, from: '', to: '' };
  var battleFx = { t: 0, foe: '', result: '', active: false };
  var poseFx = { name: null, until: 0, extra: null, soloMon: null };
  var poopSeen = null;
  var eatAnim = { on: false, t: 0, kind: 'meat', refused: false };
  var flushAnim = { on: false, t: 0, n: 0, off: 0 };
  var walk = { x: 8, dir: -1, pose: null };
  var walkDual = [{ x: -2, dir: 1, pose: null }, { x: 18, dir: -1, pose: null }];
  var dm20Scroll = { on: false, started: 0, dur: 640, fromView: '', toView: '' };
  var suppressLcdBg = false;
  var dm20EggPickList = [];
  var dm20EggPickSel = 0;
  var dyingT = 0;
  var dyingMon = null;
  var dyingSlotOnly = false;
  var motionOn = false;
  var pedometer = null;
  var healthAppliedThisSession = false;
  // v36, Eric's decision: sound is ON by default (the bricks beep out of
  // the box). A stored '0' (the player turned it off) is still respected.
  var soundOn = true;
  var audioCtx = null;
  var suppressClickBeep = false;
  var keyA = false, keyB = false, keyC = false;
  var chordAt = 0;

  var lightSel = 0;
  var albumSel = 0;
  var dm20BattleKind = '';
  var dm20AlbumSel = 0;
  // v224 DM20 Phase 2C: 4-tab Album, Colosseum flow, pending Jogress.
  var dm20AlbumTab = 0, dm20AlbumIn = false, dm20CopySel = 0, dm20CopySrc = null, dm20CopySrcSel = 0, dm20RecPage = 0;
  var dm20ColoStep = 'kind', dm20ColoSel = 0, dm20ColoKind = 'single', dm20ColoRound = null, dm20ColoOpts = [];
  var dm20Colo = null, dm20ColoRestore = false, dm20JogressPending = null;
  // v306 + v321: DM20 Connect menu (BATTLE 20th Single/Tag / OTHER, COPY SEND/RECEIVE + overwrite picker).
  var dm20ConnStep = 'top', dm20ConnSel = 0, dm20ConnMode = 'single', dm20ConnOpts = [];
  var dm20ConnPartnerOpts = [], dm20ConnFighter = 0, dm20ConnPartner = null;
  var dm20LinkSession = null;
  var dm20CopyWait = { on: false, mode: 'send', msg: 'WAIT...', pending: null };
  // v223 DM20 Phase 2B: second-egg picker mode and which pet Status shows.
  var secondEggMode = false;
  var eggPickerDevice = 'dm1997';
  var statusPet = 0;
  var statusDeadRight = false;
  var connectSel = 0;
  var albumPose = 0;

  /* v186: every image URL carries the build (?v=, set by index.html's boot
     script) so a page can never mix files of two builds in its memory
     cache; the service worker serves them from its own version's cache. */
  var ASSET_V = (typeof window !== 'undefined' && window.__ASSET_V) || '';
  function assetUrl(p) { return ASSET_V ? p + '?v=' + ASSET_V : p; }
  var SHELL_LAYOUT = {
    lcd: { left: 12.249, top: 39.634, width: 33.4, height: 23.819 },
    buttons: {
      a: { cx: 81.459, cy: 26.422, w: 11.379, h: 16.393 },
      b: { cx: 81.459, cy: 50.53, w: 11.379, h: 16.393 },
      c: { cx: 81.459, cy: 72.71, w: 11.379, h: 16.393 },
      reset: { cx: 75.435, cy: 61.62, w: 4.819, h: 6.943 }
    },
    icons_top: [
      { left: 14.19, top: 29.315, width: 6.493, height: 7.425 },
      { left: 21.754, top: 29.219, width: 6.627, height: 7.522 },
      { left: 30.254, top: 29.026, width: 5.154, height: 7.811 },
      { left: 37.751, top: 29.026, width: 5.288, height: 7.907 }
    ],
    icons_bot: [
      { left: 14.659, top: 66.249, width: 5.556, height: 7.811 },
      { left: 23.025, top: 66.152, width: 4.016, height: 8.004 },
      { left: 29.987, top: 66.056, width: 5.689, height: 8.1 },
      { left: 37.483, top: 66.635, width: 6.225, height: 6.461 }
    ],
    names_top: ['STATUS', 'FEED', 'TRAIN', 'BATTLE'],
    names_bot: ['FLUSH', 'LIGHT', 'MEDIC', 'CALL']
  };

  var DM20_EGGS = {
    zuba: 'dm20-zuba', meicoo: 'dm20-zuba',
    corona: 'dm20-omega',
    luna: 'dm20-alpha', doru: 'dm20-alpha',
    hack: 'dm20-brown', dra_blue: 'dm20-brown', dra_green: 'dm20-brown',
    anime_agumon: 'dm20-brown', anime_gabumon: 'dm20-brown'
  };

  function syncLcdBox() {
    var d = currentDevice();
    var fam = d && d.family;
    var fill = fam === 'dm1997' || fam === 'dm20' || fam === 'dmc-godzilla';
    var w = fill ? FW * DOT : 160;
    var h = fill ? FH * DOT : 96;
    var ox = fill ? 0 : 16;
    var oy = fill ? 0 : 16;
    var changed = LCD_W !== w || LCD_H !== h || OX !== ox || OY !== oy;
    LCD_W = w;
    LCD_H = h;
    OX = ox;
    OY = oy;
    if (canvas && (changed || canvas.width !== w || canvas.height !== h)) {
      canvas.width = w;
      canvas.height = h;
      if (ctx) ctx.imageSmoothingEnabled = false;
    }
    var win = $('lcd-window');
    if (win) win.classList.toggle('is-dark', lcdGlassDark());
    if (lcdFit) updateScreen97();
  }

  function currentDevice() {
    if (window.Devices && window.Devices.profileFor) {
      return window.Devices.profileFor(state);
    }
    var kind = (state && state.eggKind) || '';
    var ver = parseInt((state && state.version), 10);
    if (kind && DM20_EGGS[kind]) {
      return { family: 'dm20', shell: DM20_EGGS[kind], orient: 'landscape', version: 20 };
    }
    if (kind && /^ver[1-5]$/.test(String(kind))) ver = parseInt(String(kind).charAt(3), 10);
    if (!(ver >= 1 && ver <= 5)) ver = 1;
    return { family: 'dm1997', shell: 'dm1997-v' + ver, orient: 'landscape', version: ver };
  }

  function isPendulum() {
    var d = currentDevice();
    return !!(d && d.family === 'pendulum');
  }

  function isPen20() {
    var d = currentDevice();
    return !!(d && d.family === 'pen20');
  }

  function isDigivice() {
    var d = currentDevice();
    return !!(d && d.family === 'digivice');
  }

  function isDmgz() {
    var d = currentDevice();
    return !!(d && d.family === 'dmc-godzilla');
  }

  function engine() {
    if (window.Devices && window.Devices.engineFor) return window.Devices.engineFor(state);
    return window.Engine;
  }

  function selectable() {
    var d = currentDevice();
    if (d && d.selectable) return d.selectable;
    if (d && d.family === 'dm20') {
      // v222 Phase 2A: DM20 10-icon face, 9 selectable (Call is alert-only).
      return ['STATUS', 'FEED', 'TRAIN', 'COLOSSEUM', 'FLUSH', 'LIGHT', 'MEDIC', 'ALBUM', 'CONNECT'];
    }
    return ['STATUS', 'FEED', 'TRAIN', 'BATTLE', 'FLUSH', 'LIGHT', 'MEDIC'];
  }

  function statusPages() {
    var d = currentDevice();
    if (d && d.statusPages) return d.statusPages;
    if (d && d.family === 'dm20') {
      return ['name', 'age', 'hunger', 'strength', 'effort', 'dp', 'win'];
    }
    return ['age', 'hunger', 'strength', 'dp', 'win'];
  }

  function syncShellAspect() {
    var img = $('shell-art');
    if (!img || !img.naturalWidth || !img.naturalHeight || !img.complete) return;
    var rootEl = document.documentElement;
    rootEl.style.setProperty('--shell-aw', String(img.naturalWidth));
    rootEl.style.setProperty('--shell-ah', String(img.naturalHeight));
  }

  function applyShellLayout() {
    var d = currentDevice();
    var L = (d && d.layout) ? d.layout : SHELL_LAYOUT;
    var rootEl = document.documentElement;
    if (rootEl && L.lcd) {
      rootEl.style.setProperty('--lcd-l', L.lcd.left + '%');
      rootEl.style.setProperty('--lcd-t', L.lcd.top + '%');
      rootEl.style.setProperty('--lcd-w', L.lcd.width + '%');
      rootEl.style.setProperty('--lcd-h', L.lcd.height + '%');
    }
    if (rootEl && L.aspectW && L.aspectH) {
      rootEl.style.setProperty('--shell-aw', String(L.aspectW));
      rootEl.style.setProperty('--shell-ah', String(L.aspectH));
    }
    syncShellAspect(); // the loaded art's own size wins (v33)
    // Show only this model's printed-icon highlights. CONNECT is Pendulum's
    // 4th top icon; 1997/DM20 keep BATTLE in that slot.
    var shown = {};
    (L.names_top || []).concat(L.names_bot || []).forEach(function (n) { shown[n] = true; });
    document.querySelectorAll('.face-icon').forEach(function (el) {
      var id = el.getAttribute('data-icon');
      el.style.display = shown[id] ? '' : 'none';
    });
    var chamber = document.getElementById('pendulum-chamber');
    if (chamber) {
      if (L.chamber) {
        chamber.hidden = false;
        chamber.style.left = L.chamber.cx + '%';
        chamber.style.top = L.chamber.cy + '%';
        chamber.style.width = (L.chamber.r * 2) + '%';
        chamber.style.height = (L.chamber.r * 2 * (L.aspectW || 1600) / (L.aspectH || 1024)) + '%';
        // keep a circle: width in % of shell width; height must match in px — use aspect-ratio
        chamber.style.aspectRatio = '1 / 1';
        chamber.style.height = 'auto';
        chamber.style.width = (L.chamber.r * 2) + '%';
      } else {
        chamber.hidden = true;
      }
    }
    var fake = document.getElementById('btn-shake-fallback');
    if (fake) fake.hidden = !(d && (d.family === 'pendulum' || d.family === 'pen20' || d.family === 'digivice'));
    function placeIcon(id, box) {
      var el = document.getElementById('icon-' + id);
      if (!el || !box) return;
      el.style.left = box.left + '%';
      el.style.top = box.top + '%';
      el.style.width = box.width + '%';
      el.style.height = box.height + '%';
    }
    L.names_top.forEach(function (n, i) { placeIcon(n, L.icons_top[i]); });
    L.names_bot.forEach(function (n, i) { placeIcon(n, L.icons_bot[i]); });
    renderIconArt(L);
    function placePad(id, b) {
      var el = $(id);
      if (!el || !b) return;
      el.style.left = b.cx + '%';
      el.style.top = b.cy + '%';
      el.style.width = b.w + '%';
      el.style.height = b.h + '%';
    }
    placePad('btn-a', L.buttons.a);
    placePad('btn-b', L.buttons.b);
    placePad('btn-c', L.buttons.c);
    placePad('btn-reset', L.buttons.reset);
  }

  // v35: shells whose printed icon panel is masked (layout.iconArt) get the
  // icons drawn by the app: v34's own icon art over a panel-coloured mask.
  // Idle = faint, selected (.on) = full ink, CALL stays full ink while a call is active (v202).
  // v185: the printed 1997 icons, lifted off the Ver.1 shell art
  // (icons/shell/dm1997-icons/<id>.png). Box = ink position inside the slot,
  // % of the slot box, so they sit exactly where the shell printed them.
  var GLYPH97 = {
    STATUS: [8.9, 10.97, 81.97, 77.08], FEED: [8.82, 12.11, 82.58, 76.09],
    TRAIN: [12.23, 11.36, 77.09, 77.42], BATTLE: [11.91, 9.86, 76.55, 79.21],
    FLUSH: [11.4, 10.42, 78.25, 78.81], LIGHT: [-5.89, 10.03, 115.73, 79.6],
    MEDIC: [11.82, 11.09, 76.43, 77.33], CALL: [7.2, 13.3, 83.09, 71.87]
  };
  function renderGlyph97(on, full, dir, names) {
    var gdir = dir || 'dm1997-icons';
    document.querySelectorAll('.face-icon').forEach(function (el) {
      var id = el.getAttribute('data-icon');
      var old = el.querySelector('.icon97');
      // v222: DM20 draws its own 10 glyphs (layout.glyphDir), one per slot.
      var box = on && (dir ? (names && names[id] ? [0, 0, 100, 100] : null) : GLYPH97[id]);
      if (old && (old._gdir || 'dm1997-icons') !== gdir) {
        old.parentNode.removeChild(old);
        old = null;
      }
      // v187: the COLOR layout's slots are the ink boxes themselves.
      if (box && full) box = [0, 0, 100, 100];
      if (!box) {
        if (old) old.parentNode.removeChild(old);
        el.classList.remove('glyph97');
        return;
      }
      if (!old) {
        old = document.createElement('img');
        old.className = 'icon97';
        old.alt = '';
        old.draggable = false;
        old._gdir = gdir;
        old.src = dir ? assetUrl('./icons/shell/' + gdir + '/' + id.toLowerCase() + '.png')
          : assetUrl('./icons/shell/dm1997-icons/' + id.toLowerCase() + '.png');
        el.appendChild(old);
      }
      old.style.left = box[0] + '%';
      old.style.top = box[1] + '%';
      old.style.width = box[2] + '%';
      old.style.height = box[3] + '%';
      el.classList.add('glyph97');
    });
  }
  function renderIconArt(L) {
    var dev = currentDevice();
    var gdir = (dev && (dev.family === 'dm20' || dev.family === 'dmc-godzilla') && L && L.glyphDir) ? L.glyphDir : null;
    if (gdir) {
      var gnames = {};
      (L.names_top || []).concat(L.names_bot || []).forEach(function (n) { gnames[n] = true; });
      renderGlyph97(true, true, gdir, gnames);
    } else {
      renderGlyph97(!!(dev && dev.family === 'dm1997'), !!(L && L.glyphFull));
    }
    var art = L && L.iconArt;
    var top = {};
    (L && L.names_top || []).forEach(function (n) { top[n] = true; });
    document.querySelectorAll('.face-icon').forEach(function (el) {
      var id = el.getAttribute('data-icon');
      var old = el.querySelector('.icon-art');
      var file = art && art.src && art.src[id];
      if (!file) {
        if (old) old.parentNode.removeChild(old);
        el.classList.remove('has-art');
        return;
      }
      var row = top[id] ? 'row-top' : 'row-bot';
      if (!old || old.getAttribute('data-file') !== file || !old.classList.contains(row)) {
        if (old) old.parentNode.removeChild(old);
        old = document.createElement('div');
        old.className = 'icon-art ' + row;
        old.setAttribute('data-file', file);
        var im = document.createElement('img');
        im.src = './icons/bezel/' + file + '.png';
        im.alt = '';
        im.draggable = false;
        // mask (panel colour) + glyph box exactly on the slot
        var mask = document.createElement('div');
        mask.className = 'icon-mask';
        var glyph = document.createElement('div');
        glyph.className = 'icon-glyph';
        glyph.appendChild(im);
        old.appendChild(mask);
        old.appendChild(glyph);
        el.appendChild(old);
      }
      old.firstChild.style.background = top[id] ? art.bgTop : art.bgBot;
      el.classList.add('has-art');
    });
  }

  // v181 (Eric t231u): no orientation lock. The app used to call
  // screen.orientation.lock('landscape') and cover a portrait screen with a
  // "please rotate to landscape" overlay (#rotate-hint). Both are gone: the
  // shell scales to fit either way. Kept as a no-op so the layout pass and
  // its tests still have one place to call.
  function updateRotateHint() {
    var el = $('rotate-hint');
    if (el) el.classList.remove('show');
  }

  var DV_PARTNER_SHELL = {
    agumon: 'digivice-v1', gabumon: 'digivice-yamato',
    piyomon: 'digivice-sora', tentomon: 'digivice-koushiro',
    palmon: 'digivice-mimi', gomamon: 'digivice-jou',
    patamon: 'digivice-takeru', tailmon: 'digivice-v2'
  };

  function applyShell() {
    syncLcdBox();
    var d = currentDevice();
    var dev = $('device');
    var img = $('shell-art');
    var shellName = d.shell;
    if (d && d.family === 'digivice' && state && window.DigiviceEngine) {
      var partner = window.DigiviceEngine.active(state);
      var starter = partner && (partner.starter || partner.mon);
      if (starter && DV_PARTNER_SHELL[starter]) shellName = DV_PARTNER_SHELL[starter];
    }
    var src = assetUrl('./icons/shell/' + shellName + '.webp');
    // v186: before the save is read (bind() lays out first), keep the shell
    // index.html's boot script already picked from the save, never Ver.1.
    var bootShell = (typeof window !== 'undefined' && window.__bootShell) || null;
    if (!state && bootShell && bootShell.src) src = bootShell.src;
    if (img && img.getAttribute('src') !== src) img.setAttribute('src', src);
    // v186: the picture behind a 1997 screen follows the shell that is
    // actually painted (data-shown), so shell and picture never disagree.
    if (img && !img.__shownHook) {
      img.__shownHook = true;
      var markShown = function () {
        var m = /\/shell\/([\w-]+)\.webp/.exec(img.getAttribute('src') || '');
        img.setAttribute('data-shown', m && img.naturalWidth > 0 ? m[1] : '');
        lastBleedKey = '';
        lastScreen97Key = '';
      };
      img.addEventListener('load', markShown);
      img.addEventListener('error', function () { img.setAttribute('data-shown', ''); });
      if (img.complete && img.naturalWidth > 0) markShown();
    }
    // v33: the shell box always takes the art's own aspect ratio, so the
    // shell is scaled uniformly (never stretched) even if a profile's
    // aspect constants drift from the WebP; screen/buttons are % of it.
    if (img && !img.__aspectHook) {
      img.__aspectHook = true;
      img.addEventListener('load', syncShellAspect);
    }
    syncShellAspect();
    if (dev) {
      dev.setAttribute('data-model', d.family);
      dev.setAttribute('data-shell', d.shell);
      dev.setAttribute('data-orient', d.orient);
      dev.setAttribute('data-buttons', d.buttonStyle || '');
    }
    applyShellLayout();
    var c = $('screen');
    if (c) {
      if (d && d.family === 'digivice') {
        if (c.width !== 144 || c.height !== 144) { c.width = 144; c.height = 144; }
      } else if (c.width !== 160 || c.height !== 96) {
        c.width = 160; c.height = 96;
      }
    }
    var ba = $('btn-a'), bb = $('btn-b'), bc = $('btn-c');
    if (d && d.family === 'digivice') {
      if (ba) ba.setAttribute('aria-label', '左（A）決定');
      if (bb) bb.setAttribute('aria-label', '右上 選擇');
      if (bc) bc.setAttribute('aria-label', '右下 返回');
    } else {
      if (ba) ba.setAttribute('aria-label', 'A 選擇');
      if (bb) bb.setAttribute('aria-label', 'B 決定');
      if (bc) bc.setAttribute('aria-label', 'C 取消');
    }
    updateRotateHint();
    sizeLcd();
  }

  /* v33: cursor ink is 4 dots (cols 1-4); the label starts at col 6 and
     owns cols 6-31 (26 dots). Same dot size as everything else; a label that
     is wider scrolls sideways while selected (clipped at its start
     otherwise) instead of running off the 32x16 LCD. */
  var MENU_LABEL_X = 6, MENU_LABEL_DOTS = FW - 6;
  function menuItem(I, selected, y, label) {
    blitItem(selected ? 'triangle' : 'empty_triangle', fx(1), y, ITEM);
    if (!I) return;
    if (I.drawTextFit) I.drawTextFit(ctx, label, fx(MENU_LABEL_X), y, ITEM, MENU_LABEL_DOTS, 0, selected ? animNow() : 0);
    else if (I.drawText) I.drawText(ctx, label, fx(MENU_LABEL_X), y, ITEM, 0);
  }
  /* Two 6-dot rows fit the 16-dot LCD (rows 2-7 and 10-15). Longer lists
     page two at a time, following the cursor, like the real menus. */
  function menuList(I, list, selIdx) {
    var page = Math.floor(Math.max(0, selIdx) / 2) * 2;
    for (var r = 0; r < 2 && page + r < list.length; r++) {
      menuItem(I, selIdx === page + r, fy(r === 0 ? 2 : 10), list[page + r]);
    }
  }


  function $(id) { return document.getElementById(id); }
  function items() { return window.VpetItems; }
  function mon() { return (window.EvolutionData.MONSTERS[state && state.mon]) || null; }

  function toast(msg, ms) {
    var b = $('banner');
    if (!b) return;
    b.textContent = msg;
    b.classList.remove('hidden');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () {
      if (b.textContent === msg) b.classList.add('hidden');
    }, ms || 1800);
  }

  function showOverlay(id, on) {
    var el = $(id);
    if (!el) return;
    if (on) el.classList.add('show');
    else el.classList.remove('show');
  }
  function hideAllOverlays() {
    secondEggMode = false;
    document.querySelectorAll('.overlay').forEach(function (el) { el.classList.remove('show'); });
    stopScan();
  }
  function anyOverlay() {
    return !!document.querySelector('.overlay.show');
  }

  function soundEnabled() {
    // The original device mute (Pendulum A+C sound Off, or the settings
    // toggle which shares this flag) is authoritative. Never beep over it.
    if (state && state.soundMuted) return false;
    return !!soundOn;
  }
  function unlockAudio() {
    if (window.DeviceAudio) window.DeviceAudio.unlock();
  }
  function beep() {
    if (suppressClickBeep) { suppressClickBeep = false; return; }
    if (!soundEnabled()) return;
    if (window.DeviceAudio) { window.DeviceAudio.beep(true); return; }
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      var o = audioCtx.createOscillator();
      var g = audioCtx.createGain();
      o.type = 'square';
      o.frequency.value = 880;
      g.gain.value = 0.045;
      o.connect(g);
      g.connect(audioCtx.destination);
      o.start();
      o.stop(audioCtx.currentTime + 0.05);
    } catch (e) {}
  }

  function playPose(name, ms, extra, soloMon, slotPoses) {
    poseFx = {
      name: name,
      until: performance.now() + (ms || 1000),
      extra: extra || null,
      started: performance.now(),
      soloMon: soloMon || null,
      slotPoses: slotPoses || null
    };
  }

  // Beat number (0..) of the running pose, counted from poseFx.started.
  function poseBeatNow() {
    var n = performance.now();
    return Math.floor(Math.max(0, n - (poseFx.started || n)) / EMO97_BEAT_MS);
  }

  function isHealingMore() {
    return !!(poseFx.name === 'heal_more' && performance.now() < poseFx.until);
  }

  // v182 (Eric t234u): while the injured 1997 Digimon refuses food it shakes
  // its head in place and the skull is hidden; the skull returns as soon as
  // the refuse pose ends.
  function isRefusePose() {
    return !!(poseFx.name === 'refuse' && performance.now() < poseFx.until);
  }

  // A new pile, while the pet is on screen and awake, plays the squat then the sit.
  // Catch-up that happens off the play screen only leaves the pile.
  function notePoop() {
    if (!state) return;
    var n = state.poop || 0;
    if (poopSeen == null) { poopSeen = n; return; }
    // v93 (Eric: follow the original): on the 1997 bricks the squat is ROM mode A,
    // reached only from mode 0 (plain home screen, no icon lit). A pile that falls
    // due with an icon lit or a menu open (modes 2-8) is just added (disassembly §10).
    var v1Quiet = is1997Brick() && sel >= 0;
    if (n > poopSeen && view === 'play' && !v1Quiet && !state.dead && !state.sleeping && !eatAnim.on && !flushAnim.on) {
      playPose('poop', 2000);
    }
    poopSeen = n;
  }

  function decodeIndex(ch) {
    if (window.SpriteAtlas && window.SpriteAtlas.decodeIndex) return window.SpriteAtlas.decodeIndex(ch);
    var n = parseInt(ch, 36);
    return isNaN(n) ? 0 : n;
  }

  // v101: an egg's own crack / hatch / burst cell yields only to a user PNG
  // of that exact frame, never to the user idle0 / idle1 fallback.
  function keepOfficialEggCell(US, fam, id, sp, frameName) {
    var eggCell = !!(id && id.indexOf('egg_') === 0 && sp && sp.frames[frameName] &&
      /^(crack|hatch|burst\d*)$/.test(frameName || ''));
    return eggCell && !(US.getExact && US.getExact(fam, id, frameName));
  }

  function bytesEqual(a, b) {
    if (!a || !b || a.length !== b.length) return false;
    for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  }

  function spriteCanvas(id, frameName, scale, flip) {
    scale = scale || 1;
    var key = ((currentDevice() && currentDevice().family) || '') + ':' + id + ':' + (frameName || 'idle0') + ':' + scale + ':' + (flip ? 1 : 0);
    if (cache[key]) return cache[key];
    var atlas = window.SpriteAtlas;
    if (!atlas || !atlas.SPRITES[id]) return null;
    var sp = atlas.SPRITES[id];
    var fr = frameName;
    if (!sp.frames[fr]) {
      if (fr === 'sleep1') fr = 'sleep0';
      else if (fr === 'sleep0' && sp.frames.sleep) fr = 'sleep';
      else if (fr === 'eat1') fr = 'eat0';
      else if (fr === 'train1') fr = 'train0';
      else if (fr === 'train0' && sp.frames.attack) fr = 'attack';
      else if (fr === 'sick' && sp.frames.hurt) fr = 'hurt';
      else if (fr === 'lose' && sp.frames.hurt) fr = 'hurt';
      else if (fr === 'hatch' && sp.frames.idle1) fr = 'idle1';
      else fr = 'idle0';
    }
    if (!sp.frames[fr]) fr = 'idle0';
    // DM20 artbook mons store the same official action cell as eat0 and
    // eat1. Play official idle (closed) as eat0 so the 2 Hz bite alternates
    // with the official open/action cell. Official pixels are not retouched.
    if (frameName === 'eat0' && sp.frames.eat0 && sp.frames.eat1 && sp.frames.idle0 &&
        framesEqual(sp.frames.eat0, sp.frames.eat1) &&
        !framesEqual(sp.frames.eat0, sp.frames.idle0)) {
      fr = 'idle0';
    }
    // v309 + v311: when angry or refuse is identical to idle0 (e.g. whamon, Color-extra
    // 2-frame mons), fall back to a distinct official action/hurt/idle1 cell so
    // 2 Hz angry/refuse poses visibly animate instead of freezing on idle0.
    if (frameName === 'angry' && sp.frames.idle0 && framesEqual(sp.frames[fr], sp.frames.idle0)) {
      if (sp.frames.attack && !framesEqual(sp.frames.attack, sp.frames.idle0)) fr = 'attack';
      else if (sp.frames.idle1 && !framesEqual(sp.frames.idle1, sp.frames.idle0)) fr = 'idle1';
    } else if (frameName === 'refuse' && sp.frames.idle0 && framesEqual(sp.frames[fr], sp.frames.idle0)) {
      if (sp.frames.hurt && !framesEqual(sp.frames.hurt, sp.frames.idle0)) fr = 'hurt';
      else if (sp.frames.idle1 && !framesEqual(sp.frames.idle1, sp.frames.idle0)) fr = 'idle1';
    }
    // v311: on real 1997 & DM20 hardware, single-frame sleep (sleep1===sleep0) and
    // single-frame injured (sick===hurt) stay grounded at y=0 (never shifted down
    // 1 px/dot, which clipped bottom-row pixels); sleep Z and skull blink at 2 Hz.
    if (frameName === 'sleep1' && sp.frames.sleep0 &&
        (!sp.frames.sleep1 || framesEqual(sp.frames.sleep1, sp.frames.sleep0))) {
      fr = 'sleep0';
    }
    // v35: a user PNG (assets/user-sprites/<family>/<id>_<frame>.png) for the
    // requested frame, else for the resolved frame, replaces the built-in one
    // in the same box at the same dot size. v101: not for an egg's official
    // crack / hatch / burst cell (Eric's v100 Color cells in sprites.js): the
    // user egg idle PNGs used to win through the fallback chain and hid them.
    var US = window.UserSprites;
    if (US) {
      var famU = (currentDevice() && currentDevice().family) || 'dm1997';
      var uFrame = frameName || 'idle0';
      if (US.get && !keepOfficialEggCell(US, famU, id, sp, uFrame)) {
        var uCur = US.get(famU, id, uFrame);
        var uIdle = US.get(famU, id, 'idle0');
        var uHurt = US.get(famU, id, 'hurt');
        if (uFrame === 'angry' && uCur && uIdle && bytesEqual(uCur.data, uIdle.data)) {
          var uAtk = US.get(famU, id, 'attack');
          var uI1 = US.get(famU, id, 'idle1');
          if (uAtk && !bytesEqual(uAtk.data, uIdle.data)) uFrame = 'attack';
          else if (uI1 && !bytesEqual(uI1.data, uIdle.data)) uFrame = 'idle1';
        } else if (uFrame === 'refuse' && uCur && uIdle && bytesEqual(uCur.data, uIdle.data)) {
          var uI1r = US.get(famU, id, 'idle1');
          if (uHurt && !bytesEqual(uHurt.data, uIdle.data)) uFrame = 'hurt';
          else if (uI1r && !bytesEqual(uI1r.data, uIdle.data)) uFrame = 'idle1';
        }
      }
      var userC = keepOfficialEggCell(US, famU, id, sp, frameName) ? null :
        US.canvasFor(famU, id, uFrame, sp.w * scale, sp.h * scale, flip);
      if (userC) {
        if (isDigitamaEggSprite(id)) snapDm20EggDots(userC);
        cache[key] = userC;
        return userC;
      }
    }
    var img = atlas.renderToImageData(sp, fr, 1);
    var w = sp.w, h = sp.h;
    var out = document.createElement('canvas');
    out.width = w * scale;
    out.height = h * scale;
    var o = out.getContext('2d');
    o.imageSmoothingEnabled = false;
    if (flip) {
      o.translate(out.width, 0);
      o.scale(-1, 1);
    }
    o.drawImage(img, 0, 0, out.width, out.height);
    if (isDigitamaEggSprite(id)) snapDm20EggDots(out);
    cache[key] = out;
    return out;
  }

  /* pt354u item 1: "20th anniversary eggs have a pixel grid that does not
     match and are smaller". The built-in DM20 egg cells are drawn in half-dots
     (neighbouring half-dot rows / columns differ, outline one half-dot thick),
     so on screen their pixels are half the size of an LCD dot. The 1997 eggs
     (Eric's PNGs and the built-in cells) are whole LCD dots, and so is the real
     DM20 egg. Each picture is snapped to the LCD dot grid when drawn: one LCD
     dot = a 2x2 block of the 32x32 cell. Silhouette-edge dots become a true-
     black wrap like Ver.1-5; interior dots keep their majority fill so the
     lower-right grey drop-shadow is not eaten into black. Empty blocks stay
     empty. Only the picture on screen changes; no art file is touched.
     Ver.1-5 Digitama (egg_v1..egg_v5) get the same wrap so the picker matches
     the LCD. Pendulum and Digivice 1999 eggs are left alone. */
  function isDm20EggSprite(id) {
    id = String(id || '');
    return id.indexOf('egg_') === 0 && id.indexOf('egg_v') !== 0 &&
      id.indexOf('egg_pen') !== 0 && id.indexOf('egg_dv') !== 0;
  }
  function isDigitamaEggSprite(id) {
    id = String(id || '');
    if (id.indexOf('egg_v') === 0 && /^egg_v[1-5]$/.test(id)) return true;
    return isDm20EggSprite(id);
  }
  function snapDm20EggDots(c) {
    if (!c || !c.getContext || typeof document === 'undefined') return c;
    var w = c.width, h = c.height;
    var b = Math.round(w / 16); // canvas px per LCD dot
    if (b < 2 || b * 16 !== w || h % b) return c;
    var g = c.getContext('2d');
    var img;
    try { img = g.getImageData(0, 0, w, h); } catch (e) { return c; }
    var d = img.data, bx, by, x, y, i, k, cx, cy;
    var area = b * b;
    var cellsX = w / b, cellsY = Math.floor(h / b);
    var occ = new Array(cellsX * cellsY);
    var fillR = new Array(cellsX * cellsY);
    var fillG = new Array(cellsX * cellsY);
    var fillB = new Array(cellsX * cellsY);
    var fillA = new Array(cellsX * cellsY);
    for (cy = 0; cy < cellsY; cy++) {
      by = cy * b;
      for (cx = 0; cx < cellsX; cx++) {
        bx = cx * b;
        var keys = [], counts = [], inked = 0;
        for (y = by; y < by + b; y++) for (x = bx; x < bx + b; x++) {
          i = (y * w + x) * 4;
          if (d[i + 3] < 20) continue;
          inked++;
          k = ((d[i] << 24) | (d[i + 1] << 16) | (d[i + 2] << 8) | d[i + 3]) >>> 0;
          var at = keys.indexOf(k);
          if (at < 0) { keys.push(k); counts.push(1); } else counts[at]++;
        }
        var best = -1;
        for (k = 0; k < keys.length; k++) if (best < 0 || counts[k] > counts[best]) best = k;
        var on = best >= 0 && inked * 4 >= area;
        var idx = cy * cellsX + cx;
        occ[idx] = on;
        if (on) {
          /* Interior keeps the majority fill (1997 lower-right grey shadow).
             A dark half-dot must not paint the whole LCD cell black. */
          fillR[idx] = (keys[best] >>> 24) & 255;
          fillG[idx] = (keys[best] >>> 16) & 255;
          fillB[idx] = (keys[best] >>> 8) & 255;
          fillA[idx] = keys[best] & 255;
        }
      }
    }
    for (cy = 0; cy < cellsY; cy++) {
      by = cy * b;
      for (cx = 0; cx < cellsX; cx++) {
        bx = cx * b;
        var idx2 = cy * cellsX + cx;
        var r = 0, gg = 0, bb = 0, aa = 0;
        if (occ[idx2]) {
          var edge = (cx === 0 || !occ[idx2 - 1]) ||
            (cx === cellsX - 1 || !occ[idx2 + 1]) ||
            (cy === 0 || !occ[idx2 - cellsX]) ||
            (cy === cellsY - 1 || !occ[idx2 + cellsX]);
          if (edge) {
            r = 0; gg = 0; bb = 0; aa = 255;
          } else {
            r = fillR[idx2]; gg = fillG[idx2]; bb = fillB[idx2]; aa = fillA[idx2];
          }
        }
        for (y = by; y < by + b; y++) for (x = bx; x < bx + b; x++) {
          i = (y * w + x) * 4;
          d[i] = r; d[i + 1] = gg; d[i + 2] = bb; d[i + 3] = aa;
        }
      }
    }
    g.putImageData(img, 0, 0);
    return c;
  }

  function blitMon(id, x, y, scale, frameName, flip) {
    var c = spriteCanvas(id, frameName, scale || MON, flip);
    if (frameName === 'idle1' && isDm20EggId(id) && isDm20Device()) {
      var sq = dm20EggSquashCanvas(id, scale || MON);
      if (sq) c = sq;
    }
    if (c) ctx.drawImage(c, Math.round(x), Math.round(y));
  }

  // v309: measure trailing transparent LCD-dot rows at the bottom of a sprite
  // canvas so album/profile previews (koromon, coelamon, aegisdramon, dianamon)
  // sit flush on the bottom row without touching official PNG/pack files.
  function spriteBottomGapDots(c) {
    if (!c || !c.getContext) return 0;
    if (typeof c._botGapDots === 'number') return c._botGapDots;
    var w = c.width, h = c.height;
    var dotPx = Math.max(1, Math.round(h / 16));
    var gapDots = 0;
    try {
      var data = c.getContext('2d').getImageData(0, 0, w, h).data;
      var lastY = -1;
      for (var y = h - 1; y >= 0; y--) {
        for (var x = 0; x < w; x++) {
          if (data[(y * w + x) * 4 + 3] >= 20) { lastY = y; break; }
        }
        if (lastY >= 0) break;
      }
      if (lastY >= 0 && lastY < h - 1) {
        gapDots = Math.floor((h - 1 - lastY) / dotPx);
      }
    } catch (e) { gapDots = 0; }
    c._botGapDots = gapDots;
    return gapDots;
  }

  function blitMonBottomAligned(id, x, y, scale, frameName, flip) {
    var c = spriteCanvas(id, frameName, scale || MON, flip);
    if (!c) return;
    var dy = spriteBottomGapDots(c) * DOT;
    ctx.drawImage(c, Math.round(x), Math.round(y + dy));
  }

  /* DM20 egg hatch = the 1997 egg hatch (Eric pt352u: "1997 general is
     correct, DM20 must be the same"). On 1997 the waiting egg alternates
     Eric's tall idle0 and squashed idle1 PNGs (press-and-stretch), while the
     built-in DM20 idle1 is the egg moved one dot sideways, so DM20 eggs
     wobbled left / right. No DM20 squash cell exists, so the squashed cell is
     made here from the egg's own idle0 cell with the 1997 deformation,
     measured on Eric's Ver.1-5 egg PNGs (dot rows; bottom stays on row 15):
       squash row  6  7  8  9 10 11 12 13 14 15
       from row    4  5  7  9  9 10 11 13 14 15
       wider by    0  0  0  0  0  2  2  4  4  4 dots
     Worked on the sprite's own pixel grid (DM20 eggs carry half-dot detail).
     Only the picture on screen changes; no art file is touched. */
  var DM20_SQUASH_SRC = [4, 5, 7, 9, 9, 10, 11, 13, 14, 15];
  var DM20_SQUASH_SRC_13 = [3, 4, 6, 8, 9, 10, 11, 13, 14, 15];
  var DM20_SQUASH_WIDER = [0, 0, 0, 0, 0, 2, 2, 4, 4, 4];
  var dm20SquashCache = {};
  function isDm20Device() {
    var d = currentDevice();
    return !!(d && d.family === 'dm20');
  }
  function isDm20EggId(id) {
    id = String(id || '');
    return id.indexOf('egg_') === 0;
  }
  function dm20EggSquashCanvas(id, scale) {
    var key = id + ':' + scale;
    if (dm20SquashCache[key]) return dm20SquashCache[key];
    var atlas = window.SpriteAtlas;
    var sp = atlas && atlas.SPRITES[id];
    if (!sp || typeof document === 'undefined') return null;
    var src = spriteCanvas(id, 'idle0', 1, false);
    if (!src || !src.getContext) return null;
    var w = src.width, h = src.height;
    var px = src.getContext('2d').getImageData(0, 0, w, h).data;
    var out = document.createElement('canvas');
    out.width = w * scale; out.height = h * scale;
    var o = out.getContext('2d');
    var img = o.createImageData(w, h);
    var dst = img.data;
    // grid step: sprite pixels per LCD dot / 2 (half-dot), at least 1
    var unit = Math.max(1, Math.round(w / 32));
    var rows = Math.floor(h / unit), cols = Math.floor(w / unit);
    function filled(r, c) { return px[(r * w + c) * 4 + 3] >= 20; }
    function copyCell(sr, sc, dr, dc) {
      if (dr < 0 || dc < 0 || dr >= rows || dc >= cols) return;
      for (var yy = 0; yy < unit; yy++) for (var xx = 0; xx < unit; xx++) {
        var si = ((sr * unit + yy) * w + sc * unit + xx) * 4;
        var di = ((dr * unit + yy) * w + dc * unit + xx) * 4;
        dst[di] = px[si]; dst[di + 1] = px[si + 1]; dst[di + 2] = px[si + 2]; dst[di + 3] = px[si + 3];
      }
    }
    // v305: measure BOTH top and bottom of the tall egg (standard 12-dot eggs: 4..15;
    // Dracomon 13-dot eggs: 3..15) and map head-to-tail so bottom outline (row 15) is
    // never lost and widened rows stay strictly clamped inside [0, cols - 1].
    var top = rows, bot = -1, r, c;
    for (r = 0; r < rows; r++) {
      for (c = 0; c < cols; c++) {
        if (filled(r, c)) {
          if (r < top) top = r;
          if (r > bot) bot = r;
        }
      }
    }
    if (top >= rows || bot < 0) return null;
    var topDot = Math.floor(top / (2 * unit));
    var botDot = Math.floor(bot / (2 * unit));
    for (var i = 0; i < 20; i++) {
      var idx = Math.floor(i / 2);
      var sDot;
      if (topDot === 4 && botDot === 15) sDot = DM20_SQUASH_SRC[idx];
      else if (topDot === 3 && botDot === 15) sDot = DM20_SQUASH_SRC_13[idx];
      else sDot = Math.round(topDot + (idx / 9) * (botDot - topDot));
      var sr = sDot * 2 * unit + (i % 2) * unit;
      var dr = (12 + i) * unit;
      if (sr < 0 || sr >= rows || dr >= rows) continue;
      var la = -1, ra = -1;
      for (c = 0; c < cols; c++) {
        if (filled(sr, c)) { if (la < 0) la = c; ra = c; }
      }
      if (la < 0) continue;
      var ex = DM20_SQUASH_WIDER[idx] * 2 * unit;
      var lb = Math.max(0, la - Math.ceil(ex / 2));
      var rb = Math.min(cols - 1, ra + Math.floor(ex / 2));
      var wa = ra - la + 1, wb = Math.max(1, rb - lb + 1);
      for (c = lb; c <= rb; c++) {
        var sc;
        if (c === lb) sc = la;
        else if (c === rb) sc = ra;
        else sc = la + Math.round((c - lb) * (wa - 1) / Math.max(1, wb - 1));
        copyCell(sr, sc, dr, c);
      }
    }
    var tmp = document.createElement('canvas');
    tmp.width = w; tmp.height = h;
    tmp.getContext('2d').putImageData(img, 0, 0);
    o.imageSmoothingEnabled = false;
    o.drawImage(tmp, 0, 0, out.width, out.height);
    snapDm20EggDots(out);
    dm20SquashCache[key] = out;
    return out;
  }

  function blitItem(name, x, y, scale, flip) {
    if (items()) items().blit(ctx, name, x, y, scale != null ? scale : ITEM, flip);
  }

  function framesEqual(a, b) {
    if (!a || !b) return false;
    if (a === b) return true;
    if (a.length !== b.length) return false;
    var i;
    for (i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  }

  // 1997 Ver.1–5 and the 20th brick single-pet feed share this 7-beat (t=0..6)
  // 2 Hz eat sequence:
  //   t=0: whole food drops in at top (y=0) while Digimon watches (idle0)
  //   t=1..6: 3 bites (odd t=1,3,5 open eat1; even t=2,4,6 close eat0) at y=8
  //   Meat: full (0..1) -> half_meat (2..3) -> empty_meat bone (4..6, bone stays at t=6)
  //   Protein: pill (0..1) -> half_pill (2..3) -> small_pill remnant (4..5) -> gone (6)
  // Pendulum and Pen20 keep the older table below.
  function eatFoodSprite(anim) {
    anim = anim || eatAnim;
    if (!anim || !anim.on || anim.refused) return null;
    var phase = anim.t;
    var kind = anim.kind;
    // v306 + v323 + v325 + v328 + v329 + v331 + v333: Real DM20 hardware feeding:
    // - Dual feeding (yZW9JuqgDrk 00:37.50-00:49.75, OxIS2HVHhVc 00:03.75-00:09.25):
    //   10 cols exposed on left (0..9) and right (22..31); 2-beat drop y=-8 (t=0) -> -4 (t=1)
    //   in idle0, then 4 bites (t=2..9: even=eat1 open keeping current stage -> odd=eat0 chomp)
    //   where Bite 1 keeps food intact and Bites 2-4 shrink on close, plus t=10 idle0 hold
    //   (maxT=11 = 5.5 s for both meat & protein):
    //   * Drop:   t=0 (-8), t=1 (-4) idle0: dual_meat / dual_pill.
    //   * Bite 1: t=2 eat1 (y=0, full) -> t=3 eat0 (still full, no bite mark yet).
    //   * Bite 2: t=4 eat1 (full) -> t=5 eat0 (shrinks to dual_meat_1 / dual_pill_1).
    //   * Bite 3: t=6 eat1 (_1) -> t=7 eat0 (shrinks to dual_meat_2 / dual_pill_2).
    //   * Bite 4: t=8 eat1 (_2) -> t=9 eat0 (dual_meat_bone persists / null pill gone).
    //   * Hold:   t=10 idle0 (dual_meat_bone / null, no extra open mouth).
    //   * Giant Meat: 12x16 at x=10 (cols 10..21); Giant Protein: 10x16 at x=11 (cols 11..20).
    // - Single feeding (NACV-iQXcns 00:42-00:51, hu5ibonk64E 02:36.50-02:44.25, yokfVCqYmFM 02:52.50):
    //   Symmetric maxT=5 (2.5 s, 2 bites) for both meat & protein (no small_pill):
    //   * Meat:    t=0 (24,0) meat idle0 -> t=1 (24,8) meat eat1 -> t=2 (24,8) half_meat eat0 ->
    //              t=3 (24,8) half_meat eat1 -> t=4 (24,8) empty_meat eat0.
    //   * Protein: t=0 (24,0) pill idle0 -> t=1 (24,8) pill eat1 -> t=2 (24,8) half_pill eat0 ->
    //              t=3 (24,8) half_pill eat1 -> t=4 null eat0.
    if (typeof dm20Jp === 'function' && dm20Jp()) {
      if (anim.pets && anim.pets.length >= 2) {
        var dualDropY = (phase === 0) ? -8 : (phase === 1 ? -4 : 0);
        var dualPiece = null;
        if (kind === 'protein') {
          if (phase <= 4) dualPiece = 'dual_pill';
          else if (phase <= 6) dualPiece = 'dual_pill_1';
          else if (phase <= 8) dualPiece = 'dual_pill_2';
          if (!dualPiece) return null;
          return { food: dualPiece, xDots: 11, yDots: dualDropY };
        }
        if (phase <= 4) dualPiece = 'dual_meat';
        else if (phase <= 6) dualPiece = 'dual_meat_1';
        else if (phase <= 8) dualPiece = 'dual_meat_2';
        else dualPiece = 'dual_meat_bone';
        return { food: dualPiece, xDots: 10, yDots: dualDropY };
      }
      var dmPiece = null;
      if (kind === 'protein') {
        if (phase <= 1) dmPiece = 'pill';
        else if (phase <= 3) dmPiece = 'half_pill';
      } else if (phase <= 1) dmPiece = 'meat';
      else if (phase <= 3) dmPiece = 'half_meat';
      else dmPiece = 'empty_meat';
      if (!dmPiece) return null;
      return { food: dmPiece, xDots: 24, yDots: (phase === 0) ? 0 : 8 };
    }
    if (brickThreeBite()) {
      var piece = null;
      if (kind === 'protein') {
        if (phase <= 1) piece = 'pill';
        else if (phase <= 3) piece = 'half_pill';
        else if (phase <= 5) piece = 'small_pill';
      } else if (phase <= 1) piece = 'meat';
      else if (phase <= 3) piece = 'half_meat';
      else if (phase <= 5) piece = 'small_meat';
      else piece = 'empty_meat';
      if (!piece) return null;
      // v329 + v330 + v332 (Ver.1 ap9wKbcLuOs, Ver.2 l1qiXQWgyPs, Ver.3 Qluw_WRVEU4, nhoko 16-i.html):
      // food drops at far-left x=0 (y=0 -> 8), Digimon stands closely beside it at x=10 (facing left);
      // 4-stage symmetric progression across 8 beats (t=0..7):
      //   meat:    t=0..1 meat -> t=2..3 half_meat -> t=4..5 small_meat -> t=6..7 empty_meat
      //   protein: t=0..1 pill -> t=2..3 half_pill -> t=4..5 small_pill -> t=6..7 null
      // Ver.2 & Ver.4 share drumstick meat (_v2) and round scored tablet protein (_v2);
      // Ver.1, Ver.3 & Ver.5 use standard bone-in meat and capsule protein.
      if (is1997Brick()) {
        var bv = backdropVersion();
        if ((bv === 2 || bv === 4) && glyph97(piece + '_v2')) piece = piece + '_v2';
        return { food: piece, xDots: 0, yDots: (phase === 0) ? 0 : 8 };
      }
      return { food: piece, xDots: 24, yDots: (phase === 0) ? 0 : 8 };
    }
    var food = 'meat';
    if (kind === 'protein') {
      food = phase >= 3 ? 'half_pill' : 'pill';
    } else {
      if (phase >= 4) food = 'empty_meat';
      else if (phase >= 2) food = 'half_meat';
      else food = 'meat';
    }
    return { food: food, xDots: 24, yDots: (phase === 0) ? 0 : 8 };
  }

  function idleFrame() {
    if ((is1997Brick() || (typeof dm20Jp === 'function' && dm20Jp())) && !isEggStage() && walk && walk.pose === 'eat1') return 'eat1';
    return (animTick() % 2) ? 'idle1' : 'idle0';
  }

  function monFrame() {
    if (!state) return 'idle0';
    if (state.dead && view !== 'dying') return 'lose';
    if (state.sleeping) return (animTick() % 2) ? 'sleep1' : 'sleep0';
    if (poseFx.name && performance.now() < poseFx.until) {
      var isDm20F = (typeof dm20Jp === 'function' ? dm20Jp() : !!(typeof currentDevice === 'function' && currentDevice() && currentDevice().family === 'dm20'));
      if (poseFx.name === 'sleep') return (animTick() % 2) ? 'sleep1' : 'sleep0';
      if (poseFx.name === 'eat') return (animTick() % 2) ? 'eat1' : 'eat0';
      if (poseFx.name === 'happy') {
        if ((is1997Brick() && (poseFx.extra === 'train' || poseFx.extra === 'flush' || poseFx.extra === 'heal')) || isDm20F) {
          // v320 (Ver.1 ap9wKbcLuOs / COLOR 7_RtnpxCDwc): 8 beats = 4 cheers;
          // even beats (0, 2, 4, 6) = idle0, odd beats (1, 3, 5, 7) = happy + sun97.
          var hBeat = poseBeatNow();
          return (hBeat < EMO97_BEATS && hBeat % 2 === 1) ? 'happy' : 'idle0';
        }
        return 'happy';
      }
      // One angry cell, swapped with the standing cell at 2 Hz. A frozen roar is not the fail pose.
      if (poseFx.name === 'angry') {
        if ((is1997Brick() && poseFx.extra === 'train') || isDm20F) {
          // v320 (Ver.1 ap9wKbcLuOs 02:04.8-02:05.8): even beats = idle0 + squares, odd beats = angry + crosses.
          var aBeat = poseBeatNow();
          return (aBeat < EMO97_BEATS && aBeat % 2 === 1) ? 'angry' : 'idle0';
        }
        return (animTick() % 2) ? 'angry' : 'idle0';
      }
      if (poseFx.name === 'refuse') return 'refuse';
      // A dose that does not finish the cure. Hold the pain cell; the
      // standing injured loop (hurt / sick) is not this treatment effect.
      if (poseFx.name === 'hurt') return 'hurt';
      if (poseFx.name === 'heal_more') {
        // 1997 & DM20 (yokfVCqYmFM 04:25-04:28 / ap9wKbcLuOs): 8 beats (EMO97_BEATS / 4000 ms),
        // even beats (0, 2, 4, 6) = idle0 + squares, odd beats (1, 3, 5, 7) = angry + crosses.
        // Other devices (e.g. pen20) keep the older 7-beat / 3500 ms window (crosses even, squares beat 1).
        var hmBeat = poseBeatNow();
        var hmFull = is1997Brick() || isDm20F;
        var hmBeats = hmFull ? EMO97_BEATS : 7;
        if (hmBeat < hmBeats) return (hmBeat % 2 === (hmFull ? 1 : 0)) ? 'angry' : 'idle0';
        return 'idle0';
      }
      // Poop reuses two existing cells: squat is refuse, then the sit is happy.
      // DVPet SpriteAnim poop() is sheet frame 4 then frame 5. No separate poop body.
      if (poseFx.name === 'poop') {
        var span = (poseFx.until - (poseFx.started || poseFx.until)) || 1;
        return (performance.now() - (poseFx.started || 0) < span / 2) ? 'refuse' : 'happy';
      }
    } else if (poseFx.name && performance.now() >= poseFx.until) {
      poseFx = { name: null, until: 0, extra: null };
    }
    if (eatAnim.on && !eatAnim.refused) {
      // v329 + v330 + v331 + v333:
      // - 1997 (8 beats t=0..7 = 4.0 s): t=0 drop (idle0), 3 bites (odd=eat1, even=eat0), t=7 hold (idle0).
      // - DM20 single (both meat & protein: 5 beats t=0..4 = 2.5 s / 2 bites):
      //   t=0 drop (idle0), odd=eat1, even=eat0.
      if ((typeof dm20Jp === 'function' && dm20Jp()) || brickThreeBite()) {
        return (eatAnim.t === 0 || eatAnim.t >= 7) ? 'idle0' : ((eatAnim.t % 2 === 1) ? 'eat1' : 'eat0');
      }
      return (eatAnim.t % 2) ? 'eat1' : 'eat0';
    }
    if (state.injured) {
      // Injured 1 / Injured 2. Do not cut back to the standing walk.
      return (animTick() % 2) ? 'hurt' : 'sick';
    }
    return idleFrame();
  }

  function isCalling() {
    if (typeof isDmgz === 'function' && isDmgz() && window.DmgzUI && window.DmgzUI.isCallLit) return window.DmgzUI.isCallLit(state);
    var E = engine();
    if (E && E.isCallLit) return E.isCallLit(state);
    if (!state || state.dead) return false;
    if (state.hunger <= 0 || state.strength <= 0) return true;
    if (state.sleeping && state.lights && state.callLightsAt != null) return true;
    return false;
  }

  // v36: on the 1997 brick every LCD dot is a whole number of DEVICE
  // pixels, so no dot renders 10 px next to an 11 px one. The old integer
  // sizer looked for a missing .lcd-well and a second sizeLcd cleared the
  // size, leaving a fractional CSS scale. Other devices keep the CSS
  // contain fit (one device at a time).
  //
  // v36 fix (border bug): an integer scale cannot fill the window exactly,
  // so a few device px are left on each side. Those margins used to show the
  // plain LCD paper as a grey-green frame. Now (a) the dot grid comes from
  // the logical LCD size (FW x FH), not from a canvas buffer that may still
  // hold another device's size, (b) the canvas is placed on whole device
  // pixels, and (c) the window behind the margins is painted with the
  // scene's own edge colours row by row (lcdBleed), so the backdrop simply
  // continues to the window edge. No frame, dots stay square and equal.
  function lcdIntegerSize(availW, availH, dotsW, dotsH, dpr) {
    dpr = dpr || 1;
    var k = Math.floor(Math.min(availW * dpr / dotsW, availH * dpr / dotsH));
    if (!(k >= 1)) return null;
    return { k: k, w: dotsW * k / dpr, h: dotsH * k / dpr };
  }
  // Integer-pixel placement inside the window: offsets in CSS px that land
  // the canvas on whole device pixels (winLeft/winTop are the window's page
  // position in CSS px).
  function lcdPlace(winLeft, winTop, winW, winH, fit, dpr) {
    dpr = dpr || 1;
    var wantL = winLeft * dpr + (winW * dpr - fit.w * dpr) / 2;
    var wantT = winTop * dpr + (winH * dpr - fit.h * dpr) / 2;
    return {
      left: (Math.round(wantL) - winLeft * dpr) / dpr,
      top: (Math.round(wantT) - winTop * dpr) / dpr
    };
  }
  var lcdFit = null;
  function sizeLcd() {
    var c = $('screen');
    if (!c) return;
    var win = $('lcd-window');
    c.style.width = '';
    c.style.height = '';
    c.style.position = '';
    c.style.left = '';
    c.style.top = '';
    lcdFit = null;
    if (win) { win.style.removeProperty('--lcd-bleed'); win.classList.remove('has-bleed'); win.classList.remove('has-fullbg'); win.classList.remove('fit97'); }
    lastBleedKey = '';
    lastScreen97Key = '';
    placeScreen97();
    if (!colorGlass()) return;
    if (!win || !win.clientWidth || !win.clientHeight) return;
    var dotsW = FW, dotsH = FH;
    var dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
    var r = win.getBoundingClientRect();
    var ww = r.width || win.clientWidth, wh = r.height || win.clientHeight;
    var fit = lcdIntegerSize(ww, wh, dotsW, dotsH, dpr);
    if (!fit) return;
    var pos = lcdPlace(r.left, r.top, ww, wh, fit, dpr);
    c.style.position = 'absolute';
    c.style.left = pos.left + 'px';
    c.style.top = pos.top + 'px';
    c.style.width = fit.w + 'px';
    c.style.height = fit.h + 'px';
    lcdFit = { left: pos.left, top: pos.top, w: fit.w, h: fit.h, dot: fit.h / dotsH, winW: ww, winH: wh };
    // v187: the glass is drawn by #screen97 around the dots; the window
    // itself paints nothing (lights off darkens only the canvas).
    win.classList.add('fit97');
    if (is1997Brick()) updateLcdBleed();
    else { updateScreen97(); syncDm20IconBar(); }
  }
  // v294: keep DM20's top & bottom 5-icon rows strictly inside the actual
  // integer-snapped 32x16 LCD dot grid width with a clean vertical gap.
  function syncDm20IconBar() {
    var d = currentDevice();
    if (!d || d.family !== 'dm20' || !lcdFit) return;
    var L = d.layout;
    if (!L || !L.names_top || !L.names_bot) return;
    var dev = $('device'), scr = $('screen');
    if (!dev || !scr) return;
    var dr = dev.getBoundingClientRect(), cr = scr.getBoundingClientRect();
    if (!(dr.width > 0 && dr.height > 0 && cr.width > 0 && cr.height > 0)) return;
    var lcdL = (cr.left - dr.left) / dr.width * 100;
    var lcdT = (cr.top - dr.top) / dr.height * 100;
    var lcdW = cr.width / dr.width * 100;
    var lcdH = cr.height / dr.height * 100;
    // v298: preserve large ~5.65-dot icon size (matching hardware & v297) while
    // pulling both 5-icon rows as far inward toward col 3..29 as cleanly fits (~1.8-2.3 dots inset).
    var insetX = lcdW * (1.6 / 32);
    var barL = lcdL + insetX;
    var barW = lcdW - insetX * 2;
    var iconW = Math.min(lcdW * (5.65 / 32), barW / 5.08);
    var iconH = Math.min(lcdH * 0.315, iconW * (dr.width / dr.height) * 0.87);
    var gapY = lcdH * 0.135;
    var topY = lcdT - gapY - iconH;
    var botY = lcdT + lcdH + gapY;
    var placeRow = function (names, yPct) {
      var n = names.length;
      var step = n > 1 ? (barW - iconW) / (n - 1) : 0;
      for (var i = 0; i < n; i++) {
        var el = document.getElementById('icon-' + names[i]);
        if (!el) continue;
        el.style.left = (barL + i * step) + '%';
        el.style.top = yPct + '%';
        el.style.width = iconW + '%';
        el.style.height = iconH + '%';
      }
    };
    placeRow(L.names_top, topY);
    placeRow(L.names_bot, botY);
  }
  /* v228 (Eric t334u items 2 / 4): the DM20 glass works like the 1997 one:
     ONE picture (the egg's dm1997_vN_dusk / _night) under the shell over the
     whole open screen panel, icons drawn on top, no picture baked into the
     shell art. Its size is the pre-v187 (6f91833) 1997 screen: dots fill the
     LAYOUT_1997 LCD box (33.4 x 23.819 %) with whole-pixel dots and the panel
     is the v185 one (shell px 140-632 x 244-712, SCREEN97_BOX). */
  function colorGlass() {
    var d = currentDevice();
    return !!(d && (d.family === 'dm1997' || d.family === 'dm20' || d.family === 'dmc-godzilla'));
  }

  // Edge colour of each backdrop row (left = col 0, right = col 31). The
  // canvas scanlines (1 canvas px of rgba(20,30,20,.05) every 2 canvas px)
  // are continued on top, phase-locked to the canvas, so the margin has the
  // same texture as the scene.
  function bleedColour(hex) { return hex; }
  function lcdBleedGradient(bg, col, fit) {
    var stops = [], y, c, y0, y1;
    for (y = 0; y < 16; y++) {
      c = bleedColour(bg.pal[bg.rows[y].charCodeAt(col) - 48]);
      y0 = y === 0 ? 0 : fit.top + y * fit.dot;
      y1 = y === 15 ? fit.winH : fit.top + (y + 1) * fit.dot;
      stops.push(c + ' ' + y0.toFixed(3) + 'px', c + ' ' + y1.toFixed(3) + 'px');
    }
    return 'linear-gradient(to bottom, ' + stops.join(', ') + ')';
  }
  var lastBleedKey = '';
  function updateLcdBleed() {
    var win = $('lcd-window');
    if (!win || !lcdFit || !is1997Brick()) return;
    var ver = backdropVersion();
    var up = bg97Image(ver);
    var key = ver + ':' + (up ? 'img:' + bg97TimeOfDay() : 'card') + ':' + lcdFit.top + ':' + lcdFit.dot + ':' + lcdFit.winH;
    if (key === lastBleedKey) { updateScreen97(); return; }
    lastBleedKey = key;
    // v185: with Eric's full 96x96 COLOR picture the canvas stays clear and
    // the picture under the shell (#screen97) shows through the whole window:
    // icon rows, LCD and margins are one image, so nothing is painted here.
    win.classList.toggle('has-fullbg', !!up);
    updateScreen97();
    if (up) return;
    var bg = DM1997_BG[ver] || DM1997_BG[1];
    var q = lcdFit.dot / DOT; // one canvas px in CSS px
    var phase = ((lcdFit.top % (2 * q)) + 2 * q) % (2 * q);
    var lines = 'repeating-linear-gradient(to bottom, rgba(20,30,20,0.05) 0px, rgba(20,30,20,0.05) ' + q.toFixed(3) +
      'px, rgba(0,0,0,0) ' + q.toFixed(3) + 'px, rgba(0,0,0,0) ' + (2 * q).toFixed(3) + 'px) 0px ' + phase.toFixed(3) + 'px / 100% ' + (2 * q).toFixed(3) + 'px repeat, ';
    var css = lines + lcdBleedGradient(bg, 0, lcdFit) + ' left top / 50% 100% no-repeat, ' +
      lcdBleedGradient(bg, 31, lcdFit) + ' right top / 50% 100% no-repeat';
    win.style.setProperty('--lcd-bleed', css);
    win.classList.add('has-bleed');
  }

  // 1997 lamp-off: the play screen is fully dark (Bandai Ver.1 manual).
  // Sleep is still the clock, not the lamp.
  // DM20 does not go dark; the sleep cell and a Z stay visible when sleeping.
  function lcdGlassDark() {
    var d = currentDevice();
    var fam = d && d.family;
    if (fam === 'dm1997' || fam === 'dm20') return is1997PlayDark();
    // Pendulum lamp-off paints a black LCD. The letterbox has to match.
    if (fam === 'pendulum' && view === 'play') {
      var LO = (typeof window !== 'undefined' && window.LightsOff) || null;
      if (LO && LO.playfieldMode) {
        var mode = LO.playfieldMode(state, view, 'pendulum');
        return mode === 'black' || mode === 'black-z';
      }
    }
    return false;
  }
  // Eat, flush, heal and the faces that follow them run on the home view.
  // The lamp-off home is black, so those actions would play unseen.
  // Keep the glass lit until the action ends. A poop squat is not one of
  // these; the idle home stays dark.
  function v1ActionOnGlass() {
    if (!is1997Brick()) return false;
    if (eatAnim.on || flushAnim.on || feedReturnPending) return true;
    if (!poseFx.name || poseFx.name === 'poop') return false;
    return performance.now() < poseFx.until;
  }
  function is1997PlayDark() {
    if (v1ActionOnGlass()) return false;
    var d = currentDevice();
    var fam = d && d.family;
    var LO = (typeof window !== 'undefined' && window.LightsOff) || (typeof globalThis !== 'undefined' && globalThis.LightsOff);
    if (LO && LO.playfieldMode) {
      return LO.playfieldMode(state, view, fam) === 'blank-dark';
    }
    return !!(state && !state.lights && view === 'play' && fam === 'dm1997');
  }
  function isClockSetView() {
    var E = engine();
    return !!(state && E && E.isClockSet && E.isClockSet(state));
  }
  // 1997 cardboard behind the LCD, one day scene per version.
  // Same five cards as the COLOR backgrounds: Ver.1 野原, Ver.2 荒野,
  // Ver.3 森林, Ver.4 高原, Ver.5 海岸. 32×16 dots, playfield grid.
  var DM1997_BG = {
    1: { pal: ['#87c8ee', '#f4fbff', '#6d8eb8', '#8dce6a', '#4eae45', '#2f7a32'], rows: [
      '00000011110000000000011110000000',
      '00000111111000000000111111000000',
      '00000011110000000000011110000000',
      '00000000000000000000000000000000',
      '00002222220000000022222200000000',
      '00222222222200022222222222000000',
      '22222222222222222222222222222222',
      '33333333333333333333333333333333',
      '33343333333433333334333333343333',
      '33333333333333333333333333333333',
      '44444444444444444444444444444444',
      '44454444444444544444444444454444',
      '44444444444444444444444444444444',
      '44444445444444444445444444444444',
      '55555555555555555555555555555555',
      '44444444444444444444444444444444'
    ]},
    2: { pal: ['#79c8ee', '#fff6d0', '#d2a86a', '#a07840', '#e8d7a4', '#c4a56a'], rows: [
      '00000011111000000000000000000000',
      '00000111111110000000000000000000',
      '00000011111000000000000000000000',
      '00000000000000000000000000000000',
      '22222000000000000000000000222222',
      '33322200000000000000000002222333',
      '33333220000000000000000222233333',
      '44444330000000000000003333444444',
      '44444444000000000000444444444444',
      '44444444440000000044444444444444',
      '55555555544000004455555555555555',
      '44444444444444444444444444444444',
      '44444444454444444445444444444444',
      '44444444444444444444444444444444',
      '55555555555555555555555555555555',
      '44444444444444444444444444444444'
    ]},
    3: { pal: ['#b7e4f4', '#d7ef78', '#3e9a48', '#1f5e30', '#8dce6a', '#3f8a40'], rows: [
      '00000000000000000000000000000000',
      '11122211100000000000111222111111',
      '22112211220000000000221122112222',
      '22222222222000000000222222222222',
      '33222332223000000000332223322233',
      '33333333333000000000333333333333',
      '33333333333400000043333333333333',
      '44444444444400004444444444444444',
      '44444444444444444444444444444444',
      '55544444444444444444444444455555',
      '44455544444444444444444455544444',
      '44444444444444444444444444444444',
      '44445444444444444444444445444444',
      '44444444444444444444444444444444',
      '55555555555555555555555555555555',
      '44444444444444444444444444444444'
    ]},
    // v181: tint only (rows unchanged): the COLOR Ver.4 card has blue-violet
    // mountains over pale grey-white ground (red Ver.4 photos), not green fields.
    4: { pal: ['#8ec8ea', '#f7fbff', '#8aa0b4', '#9a9cc4', '#c6cad8', '#dfe2ea'], rows: [
      '00000000000000000000000000000000',
      '00000111000000000000111000000000',
      '00001111110000000011111100000000',
      '00111111111000011111111110000000',
      '01111222111102211112221111000000',
      '33322222221122222222222222333333',
      '33333222222222222222222233333333',
      '44444333222222222222223334444444',
      '44444444333333333333334444444444',
      '55544444444444444444444444444555',
      '55555544444444444444444444555555',
      '55555555555555555555555555555555',
      '55555555545555555554555555555555',
      '55555555555555555555555555555555',
      '55545555555555555555555555545555',
      '55555555555555555555555555555555'
    ]},
    5: { pal: ['#b7e3f6', '#f4fbff', '#3aa0d0', '#7ec8e8', '#f0e2b8', '#d7c48a'], rows: [
      '00000011110000000000111100000000',
      '00000111111000000001111110000000',
      '00000011110000000000111100000000',
      '00000000000000000000000000000000',
      '22222222222222222222222222222222',
      '33333333333333333333333333333333',
      '22222222222222222222222222222222',
      '33333333333333333333333333333333',
      '22222222222222222222222222222222',
      '44444444444444444444444444444444',
      '54444444444444444444444444444445',
      '44444444444444444444444444444444',
      '44454444444444454444444444454444',
      '44444444444444444444444444444444',
      '55555555555555555555555555555555',
      '44444444444444444444444444444444'
    ]}
  };

  // v36: the version can be unset (no save yet, egg picker, lobby, an old
  // save without `version`). parseInt gave NaN, NaN passed the old range
  // check, DM1997_BG[NaN] was undefined and `.rows` threw every frame.
  // v186 (Eric t239u: orange Ver.3 shell with the Ver.1 picture): the scene
  // version is the version of the 1997 shell on screen (data-shown), else the
  // device profile's version, which is what picks the shell (eggKind verN
  // wins over state.version there). The save's own version / the monster's
  // version are only used when neither is known.
  function shownShellVersion() {
    var img = (typeof document !== 'undefined') ? $('shell-art') : null;
    var m = img && /^dm1997-v([1-5])$/.exec(img.getAttribute('data-shown') || '');
    return m ? parseInt(m[1], 10) : 0;
  }
  function backdropVersion() {
    var sv = shownShellVersion();
    if (sv) return sv;
    var bs = (typeof window !== 'undefined' && window.__bootShell) || null;
    if (!state && bs && bs.ver >= 1 && bs.ver <= 5) return bs.ver;
    var dv = null;
    try { dv = currentDevice(); } catch (eD0) { dv = null; }
    var pv = dv && dv.family === 'dm1997' ? parseInt(dv.version, 10) : NaN;
    if (pv >= 1 && pv <= 5) return pv;
    var cand = [];
    if (state) {
      cand.push(state.version);
      var m = null;
      try { m = state.mon && window.Engine && window.Engine.mon ? window.Engine.mon(state) : null; } catch (eM) { m = null; }
      if (m) cand.push(m.version);
    }
    var d = null;
    try { d = currentDevice(); } catch (eD) { d = null; }
    if (d) cand.push(d.version);
    for (var i = 0; i < cand.length; i++) {
      var v = parseInt(cand[i], 10);
      if (v >= 1 && v <= 5) return v;
    }
    return 1;
  }
  /* v181: official COLOR backgrounds (Bandai art) are NOT drawn or shipped
     by the app. When the owner uploads them, assets/user-sprites/manifest.json
     lists them under "backgrounds": { "dm1997": { "1": { "day": "backgrounds/
     dm1997_v1_day.png", "dusk": ..., "night": ... }, ... } } (or a plain
     string = day only). Each file is the full 96x96 COLOR screen; the
     playfield is its middle band (y 24-71, 96x48 = 32x16 dots at 3 px), drawn
     over the whole 32x16 glass. Without a file the drawn placeholder card
     (DM1997_BG) stays. Day 6:00-15:59, dusk 16:00-18:59, night 19:00-5:59 on
     the device clock (nhoko dc-op / humulos manual).
     source: https://humulos.com/digimon/dmc/manual/ */
  var BG97_CROP = { y: 24 / 96, h: 48 / 96 };
  var BG97_IMG = {};
  var bg97Requested = false;
  function bg97TimeOfDay() {
    var sec = null;
    try { if (state && window.Engine && window.Engine.clockSeconds) sec = window.Engine.clockSeconds(state); } catch (e) { sec = null; }
    var h = (typeof sec === 'number' && isFinite(sec)) ? Math.floor(sec / 3600) % 24 : new Date().getHours();
    if (h >= 6 && h < 16) return 'day';
    if (h >= 16 && h < 19) return 'dusk';
    return 'night';
  }
  function bg97Files(entry) {
    if (!entry) return null;
    if (typeof entry === 'string') return { day: entry };
    return (typeof entry === 'object') ? entry : null;
  }
  // v186: the manifest is read once; a picture is fetched only when its
  // version is on screen (a Ver.3 save never loads the Ver.1 picture).
  var BG97_SET = null; // null = manifest not read yet, false = none
  var BG97_STATE = {}; // 'v:tod' -> 'loading' | 'ok' | 'error'
  function requestBg97() {
    if (bg97Requested || typeof fetch !== 'function' || typeof Image === 'undefined') return;
    bg97Requested = true;
    fetch(assetUrl('./assets/user-sprites/manifest.json')).then(function (r) { return r.ok ? r.json() : null; }).then(function (m) {
      BG97_SET = (m && m.backgrounds && m.backgrounds.dm1997) || false;
      lastBleedKey = '';
      lastScreen97Key = '';
    }).catch(function () { BG97_SET = false; });
  }
  function bg97File(ver, tod) {
    var files = BG97_SET && bg97Files(BG97_SET[String(ver)]);
    var f = files && files[tod];
    return (typeof f === 'string' && /^(day|dusk|night)$/.test(tod)) ? f : null;
  }
  function loadBg97(ver, tod) {
    var key = ver + ':' + tod, f = bg97File(ver, tod);
    if (!f || BG97_STATE[key]) return;
    BG97_STATE[key] = 'loading';
    var im = new Image();
    im.onload = function () {
      if (!(im.naturalWidth > 0 && im.naturalHeight > 0)) { BG97_STATE[key] = 'error'; return; }
      BG97_IMG[key] = { img: im, edge: null };
      BG97_STATE[key] = 'ok';
      lastBleedKey = '';
      lastScreen97Key = '';
      try { if (state && canvas) draw(); } catch (eDraw) {}
    };
    im.onerror = function () { BG97_STATE[key] = 'error'; };
    im.src = assetUrl('./assets/user-sprites/' + f.replace(/^\.?\//, ''));
  }
  function bg97Image(ver) {
    requestBg97();
    var tod = bg97TimeOfDay();
    if (BG97_SET) { loadBg97(ver, tod); if (tod !== 'day') loadBg97(ver, 'day'); }
    return BG97_IMG[ver + ':' + tod] || BG97_IMG[ver + ':day'] || null;
  }
  // Boot gate: the current version's picture is decoded, or will never be.
  function bg97Settled(ver) {
    if (BG97_SET === null) return false;
    if (BG97_SET === false) return true;
    var tod = bg97TimeOfDay();
    if (BG97_IMG[ver + ':' + tod] || BG97_IMG[ver + ':day']) return true;
    var a = bg97File(ver, tod) ? BG97_STATE[ver + ':' + tod] : 'error';
    var b = bg97File(ver, 'day') ? BG97_STATE[ver + ':day'] : 'error';
    return a === 'error' && b === 'error';
  }
  // Edge colours of an uploaded background, in the DM1997_BG shape the bleed
  // code reads (col 0 / col 31 of each of the 16 rows).
  function bg97Edge(e) {
    if (e.edge) return e.edge;
    var pal = [], rows = [], y, i;
    try {
      var c = document.createElement('canvas');
      c.width = 32; c.height = 16;
      var x = c.getContext('2d');
      x.imageSmoothingEnabled = true;
      var im = e.img, sh = im.naturalHeight * BG97_CROP.h;
      x.drawImage(im, 0, im.naturalHeight * BG97_CROP.y, im.naturalWidth, sh, 0, 0, 32, 16);
      var d = x.getImageData(0, 0, 32, 16).data;
      var hex = function (o) { return '#' + [d[o], d[o + 1], d[o + 2]].map(function (n) { return ('0' + n.toString(16)).slice(-2); }).join(''); };
      for (y = 0; y < 16; y++) {
        pal.push(hex((y * 32) * 4), hex((y * 32 + 31) * 4));
        var row = '';
        for (i = 0; i < 32; i++) row += String.fromCharCode(48 + (i < 16 ? 2 * y : 2 * y + 1));
        rows.push(row);
      }
      e.edge = { pal: pal, rows: rows };
    } catch (err) { e.edge = null; }
    return e.edge;
  }
  /* v185 (Eric t238u): the COLOR device shows ONE picture over the whole
     square screen: top icon row, 32x16 dots, bottom icon row. #screen97 sits
     under the shell (whose screen panel is open) and draws the 96x96 picture
     so that its middle 96x48 band (BG97_CROP) lands exactly on the canvas
     rect: 3 picture px per dot, crisp, no separate stretch. Whatever the
     square leaves of the panel continues the picture's edge pixels, and the
     canvas scanlines carry on over it. Lights off paints the night glass.
     Without a picture the placeholder card is used the same way (its top and
     bottom rows run up and down behind the icons). */
  var lastScreen97Key = '';
  var card97 = {};
  function card97Canvas(ver) {
    if (card97[ver]) return card97[ver];
    var c = document.createElement('canvas');
    c.width = 32; c.height = 16;
    var x = c.getContext('2d');
    var bg = DM1997_BG[ver] || DM1997_BG[1];
    for (var y = 0; y < 16; y++) for (var i = 0; i < 32; i++) {
      x.fillStyle = bg.pal[bg.rows[y].charCodeAt(i) - 48];
      x.fillRect(i, y, 1, 1);
    }
    card97[ver] = c;
    return c;
  }
  /* v186 (Eric t239u, rotate glitch): the box used to be snapped once per
     layout pass into inline px. While iOS rotates, the page re-flows before
     the relayout runs, so the box (old px) and the dot canvas disagreed and
     the edge fill stretched the last picture row over the bottom half
     (vertical stripes). Now the box is recomputed from the live device rect
     on every update, a stale dot fit is refreshed first, and the edges are
     filled from the picture itself (no canvas-to-itself copy). */
  var SCREEN97_BOX = { left: 10.495, top: 26.35, width: 36.882, height: 50.54 }; // % of the shell
  // v189 (Eric t243u, close-up photo): the LCD is a SHARP-cornered square, no
  // rounded rim. What the 1997 shell's hole shows around the picture (the
  // integer dot fit leaves ~1-2% each side) is the module's dark bezel, a flat
  // navy; the thin bezel line, the recessed well, the top contact shadow and
  // the faint sheen are part of the shell art (icons/shell/dm1997-vN.webp,
  // rebuilt by recess.py). There is no rim stroke and no corner radius.
  var BEZEL97 = '#0b0b18';
  var screen97Busy = false;
  function placeScreen97() {
    lastScreen97Key = '';
    var b = $('screen97');
    if (b && !colorGlass()) b.hidden = true;
  }
  function lcdFitStale() {
    var win = $('lcd-window');
    if (!win || !lcdFit) return false;
    var r = win.getBoundingClientRect();
    return Math.abs(r.width - lcdFit.winW) > 0.5 || Math.abs(r.height - lcdFit.winH) > 0.5;
  }
  function updateScreen97() {
    var box = $('screen97');
    if (!box || screen97Busy) return;
    if (!colorGlass() || !lcdFit) { box.hidden = true; lastScreen97Key = ''; return; }
    var isDmgzGlass = (typeof isDmgz === 'function' && isDmgz());
    var isDm20Glass = !is1997Brick() && !isDmgzGlass;
    if (lcdFitStale()) {
      screen97Busy = true;
      try { sizeLcd(); } finally { screen97Busy = false; }
      if (!lcdFit) { box.hidden = true; return; }
    }
    var cv = box.querySelector('canvas'), scr = $('screen'), dev = $('device');
    if (!cv || !scr || !dev) return;
    var dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
    var d = dev.getBoundingClientRect(), cr = scr.getBoundingClientRect();
    if (!(d.width > 0 && d.height > 0 && cr.width > 0 && cr.height > 0)) { box.hidden = true; lastScreen97Key = ''; return; }
    // box from the live shell rect, snapped to whole device pixels
    var bl = Math.round((d.left + d.width * SCREEN97_BOX.left / 100) * dpr);
    var bt = Math.round((d.top + d.height * SCREEN97_BOX.top / 100) * dpr);
    var bw = Math.round(d.width * SCREEN97_BOX.width / 100 * dpr);
    var bh = Math.round(d.height * SCREEN97_BOX.height / 100 * dpr);
    var dmgzBg = (isDmgzGlass && typeof window !== 'undefined' && window.DmgzUI && window.DmgzUI.backdropFor)
      ? window.DmgzUI.backdropFor(state) : null;
    var ver = isDmgzGlass ? ('dmgz-' + (dmgzBg ? dmgzBg.key : 'lv1'))
      : (isDm20Glass ? 'dm20-' + (dm20EggKindForBg() || 'none') : backdropVersion());
    var up;
    if (isDmgzGlass) { up = (dmgzBg && dmgzBg.img) ? { img: dmgzBg.img } : null; }
    else if (isDm20Glass) { var dim = dm20BgImage(); up = dim ? { img: dim } : null; }
    else up = bg97Image(ver);
    var key = [ver, up ? 'img:' + ((isDm20Glass || isDmgzGlass) ? '' : bg97TimeOfDay()) : 'card', bl, bt, bw, bh, cr.left, cr.top, cr.width, cr.height, dpr].join(':');
    if (key === lastScreen97Key && !box.hidden) return;
    lastScreen97Key = key;
    box.style.left = (bl / dpr - d.left) + 'px';
    box.style.top = (bt / dpr - d.top) + 'px';
    box.style.width = (bw / dpr) + 'px';
    box.style.height = (bh / dpr) + 'px';
    box.setAttribute('data-ver', String(ver));
    box.hidden = false;
    var W = Math.max(1, bw), H = Math.max(1, bh);
    if (cv.width !== W) cv.width = W;
    if (cv.height !== H) cv.height = H;
    var g = cv.getContext('2d');
    if (!g) return;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, W, H);
    var src, sw, sh, midY, midH;
    if (up) { src = up.img; sw = src.naturalWidth; sh = src.naturalHeight; midY = sh * BG97_CROP.y; midH = sh * BG97_CROP.h; }
    else if (isDm20Glass || isDmgzGlass) { src = null; sw = 0; sh = 0; }
    else { src = card97Canvas(ver); sw = 32; sh = 16; midY = 0; midH = 16; }
    // dot area (the canvas) in backdrop pixels
    var dx = Math.round(cr.left * dpr) - bl, dy = Math.round(cr.top * dpr) - bt;
    var dw = Math.round(cr.width * dpr), dh = Math.round(cr.height * dpr);
    /* v187 (Eric t242): the glass is the square 96x96 picture, like the
       COLOR: picture rows 24-71 on the dots (3 px per dot), rows 0-23 /
       72-95 above and below. v189: sharp corners, no drawn rim. v199
       (Eric t275u): the integer-dot fit leaves a ~1 CSS px (2 device px
       at iPhone 7 @2x) gap between that square and the shell's inner
       frame; the navy bezel fill showed as a hairline down the right
       edge. After the 1:1 square is drawn, continue the picture's edge
       pixels out to the backdrop box (which already sits under the
       opaque frame) so percent rounding cannot leave a gap. */
    var pw = dw, ph = 2 * dh, px = dx, py = dy - Math.round(dh / 2);
    g.fillStyle = BEZEL97;
    g.fillRect(0, 0, W, H);
    g.save();
    // sharp square clip (rad 0): the picture's four corners are right angles
    g.beginPath();
    g.rect(px, py, pw, ph);
    g.clip();
    if (up) {
      g.drawImage(src, 0, 0, sw, sh, px, py, pw, ph);
    } else if (isDm20Glass) {
      g.fillStyle = PAPER;
      g.fillRect(0, 0, W, H);
    } else if (isDmgzGlass) {
      g.fillStyle = '#141c28';
      g.fillRect(0, 0, W, H);
    } else {
      // no picture file: the card on the dots, its top / bottom rows behind the icons
      g.drawImage(src, 0, 0, sw, sh, dx, dy, dw, dh);
      g.drawImage(src, 0, 0, sw, 1, px, py, pw, dy - py);
      g.drawImage(src, 0, sh - 1, sw, 1, px, dy + dh, pw, py + ph - dy - dh);
    }
    // canvas scanlines (1 canvas px every 2), phase-locked to the dots
    var q = dh / LCD_H;
    if (q > 0.5) {
      g.fillStyle = 'rgba(20, 30, 20, 0.05)';
      var y0 = dy - Math.ceil((dy - py) / (2 * q)) * 2 * q;
      for (var y = y0; y < py + ph; y += 2 * q) g.fillRect(px, Math.round(y), pw, Math.max(1, Math.round(y + q) - Math.round(y)));
    }
    g.restore();
    // v199: cover the integer-fit / rounding margins with the picture's
    // own edge pixels (not a canvas-to-itself copy).
    var leftW = px, rightX = px + pw, rightW = W - rightX, topH = py, botY = py + ph, botH = H - botY;
    if (src && sw && sh) {
      if (leftW > 0) g.drawImage(src, 0, 0, 1, sh, 0, py, leftW, ph);
      if (rightW > 0) g.drawImage(src, sw - 1, 0, 1, sh, rightX, py, rightW, ph);
      if (topH > 0) {
        if (leftW > 0) g.drawImage(src, 0, 0, 1, 1, 0, 0, leftW, topH);
        g.drawImage(src, 0, 0, sw, 1, px, 0, pw, topH);
        if (rightW > 0) g.drawImage(src, sw - 1, 0, 1, 1, rightX, 0, rightW, topH);
      }
      if (botH > 0) {
        if (leftW > 0) g.drawImage(src, 0, sh - 1, 1, 1, 0, botY, leftW, botH);
        g.drawImage(src, 0, sh - 1, sw, 1, px, botY, pw, botH);
        if (rightW > 0) g.drawImage(src, sw - 1, sh - 1, 1, 1, rightX, botY, rightW, botH);
      }
    }
    box.setAttribute('data-glass', [px, py, pw, ph].join(','));
    // v186 (Eric): lights off darkens only the dot area (the canvas paints
    // the night itself, see lcdBg / .lcd-window.fit97.is-dark #screen); the
    // icon rows keep the picture, so nothing dark is painted here.
  }
  // v186: html.booting hides the device until the saved device's shell (and,
  // for a 1997 brick, its picture) has decoded and a frame is drawn, so a
  // launch never shows the Ver.1 default, a half-built device or the bare
  // pale LCD paper (#c6cbb8) on the dark desk. 2.5 s cap.
  var bootAt = Date.now();
  function bootReady() {
    var img = $('shell-art');
    if (!img || !(img.complete && img.naturalWidth > 0) || !img.getAttribute('data-shown')) return false;
    if (!state) return true;
    if (!is1997Brick()) return true;
    return bg97Settled(backdropVersion()) && !!lcdFit;
  }
  function checkBoot() {
    var de = document.documentElement;
    if (!de.classList.contains('booting')) return;
    if (bootReady() || Date.now() - bootAt > 2500) {
      try { if (state && canvas) draw(); } catch (e) {}
      de.classList.remove('booting');
    }
  }
  function draw1997Backdrop() {
    var ver = backdropVersion();
    if (lcdFit) updateLcdBleed();
    var up = bg97Image(ver);
    if (up && lcdFit) {
      // v185: the picture is drawn once under the shell (#screen97) and the
      // dots sit on it, so the glass stays clear here (a clip, e.g. the flush
      // sweep, clears only its strip).
      ctx.clearRect(0, 0, LCD_W, LCD_H);
      return;
    }
    if (up) {
      var im = up.img;
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(im, 0, im.naturalHeight * BG97_CROP.y, im.naturalWidth, im.naturalHeight * BG97_CROP.h, 0, 0, 32 * DOT, 16 * DOT);
      ctx.restore();
      ctx.fillStyle = 'rgba(20, 30, 20, 0.05)';
      for (var yy = 0; yy < LCD_H; yy += 2) ctx.fillRect(0, yy, LCD_W, 1);
      return;
    }
    var bg = DM1997_BG[ver] || DM1997_BG[1];
    var y, x, row;
    for (y = 0; y < 16; y++) {
      row = bg.rows[y];
      for (x = 0; x < 32; x++) {
        ctx.fillStyle = bg.pal[row.charCodeAt(x) - 48];
        ctx.fillRect(x * DOT, y * DOT, DOT, DOT);
      }
    }
    ctx.fillStyle = 'rgba(20, 30, 20, 0.05)';
    for (y = 0; y < LCD_H; y += 2) ctx.fillRect(0, y, LCD_W, 1);
  }

  /* v227 (Eric t333u item 2): each DM20 egg in egg-picker order from Zuba
     shows one of Eric's COLOR pictures behind the dots: Zuba, Hack, Dracomon
     blue, Dracomon green, Doru -> dm1997_v1..v5_dusk; Anime Agumon, Anime
     Gabumon, Corona, Luna, Meicoo -> dm1997_v1..v5_night. The 96x96 picture's
     middle 96x48 band lands on the 32x16 dots (like the 1997 glass). */
  var DM20_EGG_BG = {
    zuba: 'dm1997_v1_dusk.png', hack: 'dm1997_v2_dusk.png', dra_blue: 'dm1997_v3_dusk.png',
    dra_green: 'dm1997_v4_dusk.png', doru: 'dm1997_v5_dusk.png',
    anime_agumon: 'dm1997_v1_night.png', anime_gabumon: 'dm1997_v2_night.png', corona: 'dm1997_v3_night.png',
    luna: 'dm1997_v4_night.png', meicoo: 'dm1997_v5_night.png'
  };
  var DM20_BG_IMG = {};
  function dm20EggKindForBg() {
    if (!state) return null;
    var sh = String(state.dm20Shell || '').replace(/^dm20-/, '');
    if (DM20_EGG_BG[sh]) return sh;
    if (DM20_EGG_BG[state.eggKind]) return state.eggKind;
    return null;
  }
  function dm20BgImage() {
    var k = dm20EggKindForBg();
    var f = k && DM20_EGG_BG[k];
    if (!f || typeof Image === 'undefined') return null;
    var e = DM20_BG_IMG[f];
    if (!e) {
      e = DM20_BG_IMG[f] = { img: new Image(), ok: false };
      e.img.onload = function () { e.ok = e.img.naturalWidth > 0; try { if (state && canvas) draw(); } catch (eD) {} };
      e.img.src = assetUrl('./assets/user-sprites/backgrounds/' + f);
    }
    return e.ok ? e.img : null;
  }
  function drawDm20Backdrop() {
    var im = dm20BgImage();
    if (!im) return false;
    // v228: with the whole-pixel fit the picture is drawn once under the
    // shell (#screen97, like the 1997 glass); the dots canvas stays clear.
    if (lcdFit) {
      updateScreen97();
      ctx.clearRect(0, 0, LCD_W, LCD_H);
      return true;
    }
    var W = im.naturalWidth, H = im.naturalHeight;
    var bx = fx(0), by = fy(0), bw = 32 * DOT, bh = 16 * DOT;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    // edges first (the canvas margins), then the 1:1 band over the dots
    ctx.drawImage(im, 0, H * 0.25, 1, H * 0.5, 0, by, Math.max(1, bx), bh);
    ctx.drawImage(im, W - 1, H * 0.25, 1, H * 0.5, bx + bw, by, Math.max(1, LCD_W - bx - bw), bh);
    ctx.drawImage(im, 0, 0, W, H * 0.25, 0, by - bh / 2, LCD_W, bh / 2);
    ctx.drawImage(im, 0, H * 0.75, W, H * 0.25, 0, by + bh, LCD_W, bh / 2);
    ctx.drawImage(im, 0, H * 0.25, W, H * 0.5, bx, by, bw, bh);
    ctx.restore();
    return true;
  }
  function lcdBg() {
    if (suppressLcdBg) return;
    var blank = is1997PlayDark();
    var fam = currentDevice() && currentDevice().family;
    if (blank) {
      ctx.fillStyle = NIGHT;
      ctx.fillRect(0, 0, LCD_W, LCD_H);
      return;
    }
    if (fam === 'dm1997') {
      draw1997Backdrop();
      return;
    }
    if (fam === 'dm20' && drawDm20Backdrop()) return;
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, LCD_W, LCD_H);
    ctx.fillStyle = 'rgba(80, 86, 70, 0.07)';
    for (var y = 0; y < LCD_H; y += 2) ctx.fillRect(0, y, LCD_W, 1);
    ctx.fillStyle = 'rgba(70, 80, 55, 0.18)';
    ctx.fillRect(0, LCD_H - 3, LCD_W, 3);
  }
  function drawDm20SleepZAt(col, maxRightCol) {
    var I = items();
    var big = (animTick() % 2) === 0;
    var zGlyph = big ? 'sleepZ97_b' : 'sleepZ97_a';
    var rightLim = (typeof maxRightCol === 'number') ? maxRightCol : FW;
    if (rightLim < 8) return;
    var zCol = Math.max(0, Math.min(col, rightLim - 8));
    var hasClip = !!(ctx && ctx.save && ctx.beginPath && ctx.rect && ctx.clip && ctx.restore);
    if (hasClip) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(fx(0), fy(0), rightLim * DOT, FH * DOT);
      ctx.clip();
    }
    if (typeof glyph97 === 'function' && glyph97(zGlyph)) {
      blitItem(zGlyph, fx(zCol), fy(0), ITEM);
    } else if (I && I.drawText) {
      I.drawText(ctx, 'Z', fx(zCol), fy(big ? 0 : 1), ITEM);
    }
    if (hasClip) ctx.restore();
  }

  function drawSleepZ() {
    if (!state || !state.sleeping || state.injured) return;
    var fam = currentDevice().family;
    if (fam !== 'dm20' && fam !== 'dm1997') return;
    var I = items();
    if (!I || !I.drawText) return;
    var mx = fx(Math.floor((FW - 16) / 2));
    if (fam === 'dm1997') {
      // v225 (Eric t330u): during the 1997 flush the Z is part of the frozen
      // picture: it slides left with the wave by the same flush97Shift as the
      // Digimon and the piles, and is gone once it has left the left edge.
      var zFlush = !!flushAnim.on;
      if (zFlush) mx -= flush97Shift() * DOT;
      var zCol = Math.round((mx - fx(0)) / DOT) + 14;
      if (zFlush && zCol <= -5) return;
      // 1997: official DMC navy-blue sleep Z sprites (535/536) alternating at 2 Hz.
      var big = (animTick() % 2) === 0;
      var zGlyph = big ? 'sleepZ97_b' : 'sleepZ97_a';
      if (typeof glyph97 === 'function' && glyph97(zGlyph)) blitItem(zGlyph, mx + 14 * DOT, fy(0), ITEM);
      else I.drawText(ctx, 'Z', mx + 14 * DOT, fy(big ? 0 : 1), ITEM);
      return;
    }
    // v309 (DM20 single-pet): official 2 Hz alternating sleep Z (sleepZ97_a / sleepZ97_b)
    // positioned beside the sleeper and strictly clamped left of any poop piles.
    var pColsZ = (typeof poopCols === 'function') ? poopCols() : 0;
    var leftPileZ = FW - pColsZ * 8;
    var monColZ = dm20MonCol(Math.floor((FW - 16) / 2));
    var zColDm = Math.max(0, Math.min(monColZ + 14, leftPileZ - 8));
    var bigDm = (animTick() % 2) === 0;
    var zGlyphDm = bigDm ? 'sleepZ97_b' : 'sleepZ97_a';
    var hasClipDm = !!(ctx && ctx.save && ctx.beginPath && ctx.rect && ctx.clip && ctx.restore);
    if (hasClipDm) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(fx(0), fy(0), leftPileZ * DOT, FH * DOT);
      ctx.clip();
    }
    if (typeof glyph97 === 'function' && glyph97(zGlyphDm)) {
      blitItem(zGlyphDm, fx(zColDm), fy(0), ITEM);
    } else {
      I.drawText(ctx, 'Z', fx(zColDm), fy(bigDm ? 0 : 1), ITEM);
    }
    if (hasClipDm) ctx.restore();
  }

  function poopCount() {
    var cap = (typeof dm20Jp === 'function' && dm20Jp()) ? 4 : 8;
    return flushAnim.on ? flushAnim.n : Math.min(cap, (state && state.poop) || 0);
  }

  function poopCols() {
    return Math.ceil(poopCount() / 2);
  }

  function isRefusingFood() {
    return !!(poseFx && poseFx.name === 'refuse' && performance.now() < poseFx.until);
  }

  function isDm20DualEmotionPose() {
    if (!(typeof dm20Both === 'function' && dm20Both())) return false;
    if (!poseFx || !poseFx.name || performance.now() >= poseFx.until) return false;
    return poseFx.name === 'happy' || poseFx.name === 'angry' || poseFx.name === 'heal_more';
  }

  /* Ver.1–5 share this system graphic (not a per-version minigame).
     Piles: lower row y=8, upper row y=0, columns from the right.
     Flush: piles slide down, and a column of waves scrolls in front
     of them, 1 dot / 50 ms, until they leave the 16-dot glass. */
  function drawPoop() {
    if (!state && !flushAnim.on) return;
    // 進食中、拒食搖頭或 DM20 雙隻情緒演出時，地上大便暫不顯示；結束後會重新顯示
    if (!flushAnim.on && ((eatAnim.on && !eatAnim.refused) || isRefusingFood() || (typeof isDm20DualEmotionPose === 'function' && isDm20DualEmotionPose()))) return;
    var n = poopCount();
    if (n <= 0) return;
    var v97 = is1997Brick();
    var v1f = flushAnim.on && v97;
    var off = (flushAnim.on && !v1f) ? flushAnim.off : 0;
    // Sitting poop wiggles. During a flush the scroll is the motion;
    // mirroring the wave makes the water flip instead of flow.
    // v179 (1997): the pile never mirrors; frame A / B swap the stink dots
    // and highlights. A flush freezes the frame it started on.
    var flip = !v97 && !flushAnim.on && (animTick() % 2) === 1;
    var phase97 = v1f ? (flushAnim.poopPhase || 0) : (animTick() % 2);
    var name97 = phase97 ? 'poop97b' : 'poop97';
    var wave97 = v1f ? flush97WaveCol() : FW;
    var pw = 8;
    var cols = Math.ceil(n / 2);
    var i, c, t, x, y, wy;
    for (i = 0; i < n; i++) {
      c = Math.floor(i / 2);
      x = FW - pw - pw * c;
      y = ((i % 2 === 0) ? pw : 0) + off;
      // 1997 piles use DMC sprite 533 (the brown stack on the COLOR glass).
      // The shared poop cell is near-black ink on a colour brick.
      // v181: no squeezing. The frozen piles move only with the whole
      // picture, once the wave has touched the first object (flush97Shift).
      if (v1f) x -= flush97Shift();
      if (v1f && x <= -pw) continue;
      if (v97) glyph97(name97);
      if (y < FH) blitItem(v97 ? name97 : 'poop', fx(x), fy(y), ITEM, flip);
    }
    if (!flushAnim.on || v1f) return;
    for (c = 0; c < cols; c++) {
      x = FW - pw - pw * c;
      for (t = -1; t <= 2; t++) {
        wy = t * pw + (off % pw);
        if (wy > -pw && wy < FH) blitItem('poopwave', fx(x), fy(wy), ITEM, false);
      }
    }
  }

  function isEggStage() {
    if (!state) return false;
    try {
      var E = engine();
      var m = E && E.mon && E.mon(state);
      if (m && m.stage === 'egg') return true;
    } catch (e) {}
    var id = String(state.mon || '');
    return id === 'pen_egg' || id.indexOf('egg_') === 0;
  }

  // Rightmost walk position: the Digimon stays left of the piles.
  function walkMaxX() {
    return Math.max(0, FW - 16 - poopCols() * 8);
  }
  // v228 + v306: a DM20 Digimon column clamped left of the piles (x + 16 <= leftPile),
  // preserving left-shifted negative walk positions when piles narrow the screen.
  function dm20MonCol(col) {
    var minC = poopCols() > 0 ? -8 : 0;
    return Math.max(minC, Math.min(col, walkMaxX()));
  }

  function walkUpdate() {
    // v306: DM20 two-pet walking viewport shifts cleanly left by poop columns so
    // the rightmost pet ALWAYS satisfies x + 16 <= leftPile (never enters poop),
    // and left overflow is clipped naturally by the left edge of the 32x16 glass.
    if (typeof dm20Both === 'function' && dm20Both()) {
      if (view !== 'play' || poseFx.name || eatAnim.on || flushAnim.on) return;
      var E2 = window.Engine;
      var p0 = E2.dm20Pet(state, 0), p1 = E2.dm20Pet(state, 1);
      var pColsW = poopCols();
      // v319 (Ver.20th TuYox9LDx_4 03:12-03:44): when either pet is injured in dual view,
      // both pets pause walking so neither walks into the skull or the other pet.
      if ((p0 && !p0.dead && p0.injured) || (p1 && !p1.dead && p1.injured)) {
        walkDual[0].pose = null;
        walkDual[1].pose = null;
        return;
      }
      var stepDual = function (w, p, lo, hi, restX, otherAsleep) {
        if (!p || p.dead || p.sleeping || p.injured || isEggId(p.mon)) {
          w.x = restX;
          w.dir = -1;
          w.pose = null;
          return;
        }
        // When one pet is asleep and the other is awake, the awake pet moves at a drowsier cadence.
        if (otherAsleep && (animTick() % 2) === 1) return;
        // v304 (Ver.20th yokfVCqYmFM 01:33-01:49): occasional 3rd idle expression (mouth-open eat1)
        if (w.pose === 'eat1') { w.pose = null; return; }
        if ((animTick() % 2) === 0 && Math.random() < 0.16) { w.pose = 'eat1'; return; }
        w.pose = null;
        if (w.x < lo) { w.x = lo; w.dir = 1; }
        else if (w.x > hi) { w.x = hi; w.dir = -1; }
        if (hi <= lo) { w.x = lo; w.dir = -1; return; }
        if (w.x > lo && w.x < hi && Math.random() < 0.14) w.dir = -w.dir;
        w.x += w.dir;
        if (w.x <= lo) { w.x = lo; w.dir = 1; }
        else if (w.x >= hi) { w.x = hi; w.dir = -1; }
      };
      if (pColsW === 0) {
        if (p1 && p1.injured && !(p0 && p0.injured)) {
          // Only p1 is injured (p1 at 8..23, skull at 24..31): keep healthy p0 left of x=8.
          stepDual(walkDual[0], p0, -16, -8, -8, !!(p1 && p1.sleeping));
          stepDual(walkDual[1], p1, 8, 8, 8, !!(p0 && p0.sleeping));
        } else {
          stepDual(walkDual[0], p0, -8, 0, 0, !!(p1 && p1.sleeping));
          stepDual(walkDual[1], p1, 16, 24, 16, !!(p0 && p0.sleeping));
        }
      } else if (pColsW === 1) {
        // 1-2 poops at 24..31: viewport shifted -8; p0 in [-16..-8], p1 in [max(0, x0+16)..8] (x1+16 <= 24)
        stepDual(walkDual[0], p0, -16, -8, -8, !!(p1 && p1.sleeping));
        var rLo1 = Math.min(8, Math.max(0, walkDual[0].x + 16));
        stepDual(walkDual[1], p1, rLo1, 8, 8, !!(p0 && p0.sleeping));
      } else {
        // 3-4 poops at 16..31: viewport shifted -16; p1 in [-8..0] (x1+16 <= 16), p0 left of p1 in [-24..-16]
        stepDual(walkDual[1], p1, -8, 0, 0, !!(p0 && p0.sleeping));
        var lHi2 = Math.min(-16, walkDual[1].x - 16);
        stepDual(walkDual[0], p0, -24, lHi2, -16, !!(p1 && p1.sleeping));
      }
      return;
    }
    // v96 + v311: on both 1997 and DM20 bricks a call only lights the CALL icon
    // and beeps; the Digimon keeps walking grounded (no centered hop).
    var isDm20W = (typeof dm20Jp === 'function' ? dm20Jp() : !!(typeof currentDevice === 'function' && currentDevice() && currentDevice().family === 'dm20'));
    if (!state || state.dead || state.sleeping || state.injured || (!is1997Brick() && !isDm20W && isCalling()) || poseFx.name || eatAnim.on || flushAnim.on) {
      walk.pose = null;
      return;
    }
    if (view !== 'play') return;
    // 1997 egg: two frames rock it by one dot, in the center. It does not
    // patrol the glass the way a hatched Digimon does. Same on DM20.
    if (isEggStage()) {
      walk.x = 8;
      walk.dir = -1;
      walk.pose = null;
      return;
    }
    // v303 + v304 (Ver.20th / 1997 hardware): occasional mouth-open (eat1) 3rd idle expression
    if ((is1997Brick() || isDm20W) && !isCalling()) {
      if (walk.pose === 'eat1') { walk.pose = null; return; }
      if ((animTick() % 2) === 0 && Math.random() < 0.16) { walk.pose = 'eat1'; return; }
    }
    walk.pose = null;
    var maxX = walkMaxX();
    if (typeof dm20PeekEggShown === 'function' && dm20PeekEggShown()) maxX = Math.min(maxX, 8);
    // v306: DM20 single-pet shifts its walk range left when poop narrows the right side,
    // so at 3-4 poops (maxX=0) the pet patrols [-8..0] instead of freezing at 0.
    var minX = (isDm20W && poopCols() > 0) ? -8 : 0;
    // v303: allow natural mid-screen random turnaround (not just bouncing off edges).
    if ((is1997Brick() || isDm20W) && walk.x > minX && walk.x < maxX && Math.random() < 0.14) {
      walk.dir = -walk.dir;
    }
    walk.x += walk.dir;
    if (walk.x <= minX) { walk.x = minX; walk.dir = 1; }
    if (walk.x >= maxX) { walk.x = maxX; walk.dir = -1; }
  }

  function drawMonAt(x, y, fr, flip) {
    if (!state || !state.mon) return;
    blitMon(state.mon, x, y, MON, fr, flip);
    // v272 (Eric 2026-12-20): head-shake refuse shows only the Digimon.
    // Skull / other status marks stay off until the refuse pose ends.
    // v302: DM20 uses blinking skull97_v2 positioned outside the Digimon in drawPlay / drawDm20Dual.
    var isDm20Mon = (typeof dm20Jp === 'function' ? dm20Jp() : !!(typeof currentDevice === 'function' && currentDevice() && currentDevice().family === 'dm20'));
    if (state.injured && !isHealingMore() && !isRefusePose() && view !== 'dying' && view !== 'grave' && !state.dead && !is1997Brick() && !isDm20Mon) {
      if ((animTick() % 2) === 0) blitItem('skull', x + 8 * DOT, y, ITEM);
    }
  }

  function drawPlay() {
    lcdBg();
    if (!state) return;
    // Lamp off (Bandai Ver.1 manual): the play screen is fully dark; only the
    // small z + big Z show, in light dots, while the Digimon sleeps.
    if (is1997PlayDark()) { drawDarkSleepZ(); return; }
    if (state.dead && view !== 'dying') {
      drawGrave();
      return;
    }
    if (view !== 'dying' && dm20DualOn() && drawDm20Dual()) return;
    var fr = monFrame();
    var monW = 16;
    var my = fy(0);
    var mx = fx(walk.x);
    var flip = false;
    var v1 = is1997Brick();
    var isDm20Draw = (typeof dm20Jp === 'function' ? dm20Jp() : !!(typeof currentDevice === 'function' && currentDevice() && currentDevice().family === 'dm20'));
    // v96 + v311: 1997 & DM20 call = icon + beep only, no centring or hop.
    var calling = !v1 && !isDm20Draw && isCalling() && !state.sleeping && !eatAnim.on && !poseFx.name && !state.injured;
    if (isEggStage()) {
      mx = fx(8);
      flip = false;
    } else if (state.sleeping) {
      mx = fx(Math.floor((FW - monW) / 2));
      flip = false;
    } else if (eatAnim.on && is1997Brick()) {
      // v329 + v330 (Ver.1 ap9wKbcLuOs / Ver.2 l1qiXQWgyPs / Ver.3 Qluw_WRVEU4):
      // food at far left (x=0, cols 0..7), Digimon closely beside it at x=10 (cols 10..25) facing left.
      mx = fx(10);
      flip = false;
    } else if (eatAnim.on) {
      // Official DM20 (hu5ibonk64E 02:43 & FrbezXl-u-g 11:43): Digimon at x=8 facing right toward food at x=24.
      mx = fx(8);
      flip = true;
    } else if (poseFx.name === 'refuse') {
      flip = (animTick() % 2) === 1;
      // v96: 1997 head-shake happens where the Digimon stands (left of any
      // piles), as in the real-device video; others keep the centre.
      mx = v1 ? fx(Math.min(walk.x, walkMaxX())) : fx(Math.floor((FW - monW) / 2));
      // v192: an injured 1997 pet is drawn centred, but walk.x is left at the
      // last walk spot. A sick refuse must use that same centred x (still
      // never over the piles), not jump back and shake where it used to walk.
      if (v1 && state.injured) mx = fx(Math.min(Math.floor((FW - monW) / 2), walkMaxX()));
    } else if (flushAnim.on && v1) {
      // v96: the Digimon stays where it was until the wave sweeps it away.
      mx = fx(Math.min(walk.x, walkMaxX()));
      flip = walk.dir > 0;
    } else if (poseFx.name) {
      mx = fx(Math.floor((FW - monW) / 2));
      flip = false;
      // v180 + v311: 1997 & DM20 happy poses stay grounded (my = fy(0)); no 1-dot hop.
      if (poseFx.name === 'happy' && (poseFx.extra === 'flush' || poseFx.extra === 'heal' || poseFx.extra === 'train') && is1997Brick()) {
        // v180 + v320: 沖水歡呼、治療成功、訓練結算：同一套 8 拍（4 次），
        // 偶數拍 (0,2,4,6) idle0，奇數拍 (1,3,5,7) happy + sun97；拍子從 poseFx.started 算起。
        fr = monFrame();
      }
    } else if (state.injured && v1) {
      // v96: injured stays put, centred but never over the piles; the skull
      // blinks on its own in the top-right corner (drawn below).
      mx = fx(Math.min(Math.floor((FW - monW) / 2), walkMaxX()));
      flip = false;
    } else if (state.injured || calling) {
      // Sick, or the attention hop: stay put. A call lifts the sprite one dot.
      // v302: DM20 injured shifts left to x=0 when poop is present so the blinking
      // skull97_v2 sits cleanly left of the poop column (x=16 for 1-2, x=8 for 3-4).
      var sickCol = (typeof dm20Jp === 'function' && dm20Jp() && state.injured && poopCols() > 0) ? 0 : Math.floor((FW - monW) / 2);
      mx = fx(sickCol);
      flip = false;
      if (calling && (animTick() % 2) === 1) my = fy(0) - DOT;
    } else {
      flip = walk.dir > 0;
    }
    if (view === 'dying') {
      mx = fx(Math.floor((FW - monW) / 2));
      fr = (animTick() % 2) ? 'hurt' : 'lose';
      flip = false;
      var dyId = dyingMon || state.mon;
      blitMon(dyId, mx, my, MON, fr, false);
      if (typeof dm20Jp === 'function' && dm20Jp() && (animTick() % 2) === 0) blitGlyph97('skull97', 24, 0);
      return;
    }
    // v228 (Eric): on the DM20 every pose (walking, sick / injured, call
    // hop, sleep, cheer, refuse) stays left of the piles, so 3-4 piles (two
    // columns) shrink the room and never sit on the Digimon.
    var dm20NowPose = performance.now();
    var dm20HasEmo = !!(poseFx && poseFx.name && dm20NowPose < poseFx.until &&
      (poseFx.name === 'happy' || poseFx.name === 'angry' || poseFx.name === 'heal_more'));
    if (!v1 && currentDevice().family === 'dm20' && !isEggStage() && !eatAnim.on && view !== 'dying') {
      mx = fx(dm20MonCol(Math.round((mx - fx(0)) / DOT)));
      // v303 + v306 (Ver.20th hardware): when poop is present and the pet shows a
      // right-side 8-dot mark (injured skull, happy sun, angry/heal_more beats),
      // shift the Digimon left by poopCols()*8 (0 for 1-2 poops, -8 for 3-4 poops)
      // so Digimon, right-side icon (16..23 / 8..15), and poop never overlap.
      var pColsPlay = poopCols();
      if (pColsPlay > 0 && (dm20HasEmo || (state.injured && !isRefusePose()))) {
        mx = fx(8 - pColsPlay * 8);
      }
    }
    // v181 (Eric t230u, 1997 flush): the whole screen is frozen on the frame
    // the flush started with. Nothing moves while the wave comes in from the
    // right. The moment its front touches the first object (a pile, or the
    // Digimon when there is none), the whole frozen picture slides left with
    // the wave, keeping its spacing, and is wiped off the left edge. Behind
    // the wave the glass is clean. The Digimon is back only after the sweep.
    var monGone = false;
    if (v1 && flushAnim.on) {
      if (flushAnim.fr) fr = flushAnim.fr;
      var col0 = Math.round((mx - fx(0)) / DOT);
      if (typeof flushAnim.trig !== 'number') {
        flushAnim.monCol = col0;
        var monRight97 = monVisibleRight(fr, flip, monW);
        // v225: a sleeping Digimon's Z (cols col0+14 .. col0+19) can reach past
        // the sprite, so the picture starts sliding when the wave touches it.
        if (state.sleeping && !state.injured) monRight97 = Math.max(monRight97, 14 + 5);
        flushAnim.trig = flush97TriggerCol(col0, monRight97);
      }
      var colW = col0 - flush97Shift();
      mx = fx(colW);
      monGone = colW <= -monW;
    }
    if (!monGone) {
      if (mx < fx(0) && ctx && ctx.save && ctx.clip) {
        ctx.save(); ctx.beginPath(); ctx.rect(fx(0), fy(0), FW * DOT, FH * DOT); ctx.clip();
        drawMonAt(mx, my, fr, flip);
        ctx.restore();
      } else {
        drawMonAt(mx, my, fr, flip);
      }
    }
    // v96 (1997): injury skull, DMC dark skull, top-right corner, blinking.
    // A fight applies the injury at the start, but the skull waits until the
    // win/loss face on the home screen has finished. v182: hidden while the
    // refuse head-shake plays.
    if (v1 && state.injured && !isHealingMore() && !isRefusePose() && !battleHoldAlerts() && view !== 'dying' && !state.dead && (animTick() % 2) === 0) {
      blitGlyph97('skull97', SKULL97_COL, SKULL97_ROW);
    }
    // v302 + v306 + v319 (Ver.20th yokfVCqYmFM 04:16-04:24): steady (non-blinking)
    // Ver.20th horned skull (skull97_v2), no bob.
    // 0 poop -> mon 8..23, skull 24..31; 1-2 poops -> mon 0..15, skull 16..23; 3-4 poops -> mon -8..7, skull 8..15.
    var isDm20Play = isDm20Draw;
    if (isDm20Play && state.injured && !isHealingMore() && !isRefusePose() && !battleHoldAlerts() && view !== 'dying' && !state.dead && !eatAnim.on) {
      var dm20SkCol = Math.max(0, FW - poopCols() * 8 - 8);
      blitGlyph97('skull97', dm20SkCol, 0);
    }

    var nowPlay = performance.now();
    var poseElapsed = Math.max(0, nowPlay - (poseFx.started || nowPlay));
    var poseBeat = Math.floor(poseElapsed / EMO97_BEAT_MS);
    var emoColOff = isDm20Play ? (-poopCols() * 8) : 0;

    if (nowPlay < poseFx.until) {
      // 1997 & DM20 (yokfVCqYmFM 04:25-04:28, v320): squares on even beats (0,2,4,6), cross on odd beats (1,3,5,7), EMO97_BEATS (8).
      // Other devices keep the older 7-beat drawing (see drawTrainLoseBeats97).
      var hmFullPlay = v1 || isDm20Play;
      if (poseFx.name === 'heal_more' && poseBeat < (hmFullPlay ? EMO97_BEATS : 7)) {
        drawTrainLoseBeats97(poseElapsed, poseBeat, hmFullPlay, emoColOff);
      }
    }

    if ((v1 || isDm20Play) && nowPlay < poseFx.until) {
      if (poseFx.name === 'angry' && poseBeat < EMO97_BEATS) {
        if (poseFx.extra === 'train_lose') {
          drawTrainLoseBeats97(poseElapsed, undefined, true, emoColOff);
        } else if (poseFx.extra === 'train') {
          drawTrainLoseBeats97(poseElapsed, poseBeat, true, emoColOff);
        }
      }
    }
    // v96 (1997) + v302 (DM20) + v320 + v326: sun = Ver.1 shape in DMC colours, top right.
    // Training, heal and single-pet after-flush cheer blink it at 2 Hz on odd happy beats (1, 3, 5, 7)
    // (real single-pet DM20 _h0Dcx-s9ts / Sbq8Z8n5WvQ: sun sits at top-right col 24, same side as 1997).
    if ((v1 || isDm20Play) && poseFx.name === 'happy' && nowPlay < poseFx.until) {
      // v320 (Ver.1 ap9wKbcLuOs / COLOR 7_RtnpxCDwc): sun on the odd happy beats (1, 3, 5, 7).
      if (poseBeat < EMO97_BEATS && (poseBeat % 2) === 1) {
        var sunCol = isDm20Play ? Math.max(0, FW - poopCols() * 8 - 8) : SUN97_COL;
        if (poseFx.extra === 'train') blitGlyph97('sun97', sunCol, 0);
        else if (poseFx.extra === 'heal' || poseFx.extra === 'flush') blitGlyph97('sun97', sunCol, 1);
      }
    }

    if (eatAnim.on && !eatAnim.refused) {
      // v294: DM20 single-pet feed peek — when the other live pet is hungry (meat)
      // or has 0 strength (protein), it peeks in from the left edge.
      if (eatAnim.peekMon && currentDevice().family === 'dm20') {
        var peekFr = (eatAnim.t === 0) ? 'idle0' : ((eatAnim.t % 2 === 1) ? 'eat1' : 'idle0');
        if (ctx && ctx.save && ctx.clip) {
          ctx.save(); ctx.beginPath(); ctx.rect(fx(0), fy(0), FW * DOT, FH * DOT); ctx.clip();
          blitMon(eatAnim.peekMon, fx(-10), fy(0), MON, peekFr, true);
          ctx.restore();
        } else {
          blitMon(eatAnim.peekMon, fx(-10), fy(0), MON, peekFr, true);
        }
      }
      var food = eatFoodSprite(eatAnim);
      if (food && food.food) blitItem(food.food, fx(food.xDots), fy(food.yDots), ITEM, false);
    }
    drawPoop();
    // v225: the Z is drawn before the wave, so the wave covers it and the
    // cleaned glass behind the wave stays clean (it used to be redrawn on top).
    drawSleepZ();
    if (v1 && flushAnim.on) drawFlushSweep97();
    // v303 (Ver.20th yokfVCqYmFM 05:40-06:12): once the 1st pet reaches Rookie and
    // the 2nd slot is open (unhatched ? egg), peek half the ? egg at the right edge.
    if (typeof dm20PeekEggShown === 'function' && dm20PeekEggShown()) {
      var peekS1 = state.slots && state.slots[1];
      if (peekS1 && peekS1.dead) {
        if (ctx && ctx.save && ctx.clip) {
          ctx.save(); ctx.beginPath(); ctx.rect(fx(0), fy(0), FW * DOT, FH * DOT); ctx.clip();
          blitItem('grave', fx(24), fy(0), ITEM);
          ctx.restore();
        }
      } else {
        drawDm20QuestionEgg(24);
      }
    }
    if (dm20DualOn()) drawDm20ViewMark();
  }

  /* ---- v223 DM20 Phase 2B: two pets on the 32x16 glass -------------- */
  function dm20DualOn() {
    var E = window.Engine;
    return !!(state && E && E.isDm20Dual && currentDevice().family === 'dm20' && E.isDm20Dual(state));
  }
  function dm20Both() {
    return dm20DualOn() && state.activeView === 'both' && window.Engine.dm20HasTwo(state);
  }
  // The right-hand view with no living second pet: "? EGG" or its grave.
  function dm20EggSlotShown() {
    return dm20DualOn() && view === 'play' && !!state.secondEggUnlocked &&
      state.activeView === 'right' && window.Engine.dm20SecondSlotFree(state);
  }
  // v305: Distinguish the right-hand dead grave from an empty "? EGG" slot.
  function dm20RightGraveShown() {
    return dm20EggSlotShown() && !!(state && state.slots && state.slots[1] && state.slots[1].dead);
  }
  // v303: On DM20 idle left view after Rookie unlock (before 2nd pet hatches),
  // show half of the "?" egg peeking in from the right edge (x = 24..31).
  function dm20PeekEggShown() {
    if (!dm20DualOn() || view !== 'play' || !state || !state.secondEggUnlocked) return false;
    if (state.activeView !== 'left' || !window.Engine.dm20SecondSlotFree(state)) return false;
    if (state.dead || state.sleeping || state.injured || eatAnim.on || flushAnim.on || isEggStage()) return false;
    if (poseFx && poseFx.name && performance.now() < poseFx.until) return false;
    if (poopCols() > 0) return false;
    return true;
  }
  function dm20AvailableEggs() {
    var I = items();
    var ED = window.EvolutionData;
    var list = [];
    var src = (I && I.EGG_PICKER) || [];
    for (var i = 0; i < src.length; i++) {
      var e = src[i];
      if (!e || !eggAllowed(e.dataEgg)) continue;
      var isVer = /^[1-5]$/.test(e.dataEgg);
      var isDm20Sp = !!(ED && ED.SPECIAL_EGGS && ED.SPECIAL_EGGS[e.dataEgg]);
      if (!isVer && !isDm20Sp) continue;
      var spId = e.id || (isVer ? ('egg_v' + e.dataEgg) : (ED.SPECIAL_EGGS[e.dataEgg].eggId || 'egg_v1'));
      list.push({ dataEgg: e.dataEgg, ver: isVer ? parseInt(e.dataEgg, 10) : 1, special: isVer ? null : e.dataEgg, sprite: spId, label: e.label });
    }
    return list;
  }
  function openSecondEggPicker() {
    hideAllOverlays();
    dm20EggPickList = dm20AvailableEggs();
    dm20EggPickSel = 0;
    if (!dm20EggPickList.length) {
      // Fallback to overlay if egg catalog unavailable
      fillEggGrid();
      secondEggMode = true;
      showOverlay('overlay-egg', true);
      toast('選擇第二顆蛋');
      return;
    }
    view = 'dm20EggPick';
    sel = -1;
    toast(dm20EggPickList[0].label + '（A 換蛋 / B 決定）');
  }
  function drawDm20EggPick() {
    lcdBg();
    var list = dm20EggPickList;
    if (!list || !list.length) list = dm20AvailableEggs();
    var cur = list[dm20EggPickSel % Math.max(1, list.length)];
    var fr = (animTick() % 2) ? 'idle1' : 'idle0';
    if (cur && cur.sprite) blitMon(cur.sprite, fx(8), fy(0), MON, fr, false);
    // Left "◀" (cols 2..5, rows 5..11) and Right "▶" (cols 26..29, rows 5..11)
    ctx.fillStyle = INK;
    var r, w;
    for (r = 0; r < 7; r++) {
      w = 4 - Math.abs(3 - r);
      ctx.fillRect(fx(6 - w), fy(5 + r), w * DOT, DOT);
      ctx.fillRect(fx(26), fy(5 + r), w * DOT, DOT);
    }
  }
  function dm20EggPickA() {
    if (!dm20EggPickList.length) dm20EggPickList = dm20AvailableEggs();
    if (!dm20EggPickList.length) return;
    dm20EggPickSel = (dm20EggPickSel + 1) % dm20EggPickList.length;
    toast(dm20EggPickList[dm20EggPickSel].label);
  }
  function dm20EggPickB() {
    if (!dm20EggPickList.length) dm20EggPickList = dm20AvailableEggs();
    var cur = dm20EggPickList[dm20EggPickSel % Math.max(1, dm20EggPickList.length)];
    if (!cur || !state || !window.Engine.dm20HatchSecond) { view = 'play'; return; }
    var r2 = window.Engine.dm20HatchSecond(state, cur.ver, cur.special);
    if (r2 && r2.ok) { view = 'play'; sel = -1; persist(); }
    else { toast('現在不能孵第二顆蛋'); view = 'play'; }
  }
  function startDm20Scroll(fromView, toView) {
    if (!fromView || !toView || fromView === toView) { dm20Scroll.on = false; return; }
    dm20Scroll = { on: true, started: performance.now(), dur: 640, fromView: fromView, toView: toView };
  }
  // A one-dot marker in the bottom corner shows which pet the view is on.
  /* v228 (Eric): the 1-dot left / right view mark in the bottom corner is
     gone; the DM20 glass corners stay clean. Kept as a no-op for callers. */
  function drawDm20ViewMark() {}
  var DM20_BLANKET_ROWS = ['################', '#.#.#.#.#.#.#.#.', '.#.#.#.#.#.#.#.#', '#.#.#.#.#.#.#.#.', '.#.#.#.#.#.#.#.#', '################'];
  function drawDm20Blanket(col, width) {
    var rows = [], i;
    for (i = 0; i < DM20_BLANKET_ROWS.length; i++) {
      var r = '';
      while (r.length < width) r += DM20_BLANKET_ROWS[i];
      rows.push(r.slice(0, width));
    }
    drawDots(rows, col, 16 - rows.length);
  }
  function dm20PetFrame(p, idx) {
    if (p.sleeping) return (animTick() % 2) ? 'sleep1' : 'sleep0';
    if (p.injured) return (animTick() % 2) ? 'hurt' : 'sick';
    if (!isEggId(p.mon) && typeof idx === 'number' && typeof walkDual !== 'undefined' && walkDual && walkDual[idx] && walkDual[idx].pose === 'eat1') {
      return 'eat1';
    }
    return (animTick() % 2) ? 'idle1' : 'idle0';
  }
  /* Returns true when it drew the whole play screen. Eating, flushing and
     reaction poses fall back to the normal single-pet screen (left pet). */
  function isEggId(id) { id = String(id || ''); return id === 'pen_egg' || id.indexOf('egg_') === 0; }
  /* v242: the pet whose meal is playing in the two-pet view. */
  function dm20EatPetIdx(p0, p1) {
    var list = eatAnim.pets;
    if (list && list.length) return list[Math.min(eatAnim.petIdx || 0, list.length - 1)];
    return (p0 && !p0.sleeping) ? 0 : 1;
  }
  // v294: Official DM20 Ver.20th "?" Digitama icon (12x12 oval egg with "?" inside,
  // matching egg_v1 silhouette, rendered cleanly at x = 8 on the 2nd-egg slot screen).
  var DM20_Q_EGG = [
    '................',
    '................',
    '................',
    '................',
    '......####......',
    '.....#wwww#.....',
    '....#ww##ws#....',
    '...#ww#ww#ws#...',
    '...#wwwww#ws#...',
    '..#wwwww#wwss#..',
    '..#wwww#wwwss#..',
    '..#wwwwwwwwss#..',
    '..#wwww#wwwss#..',
    '...#wwwwwwss#...',
    '....#ssssss#....',
    '.....######.....'
  ];
  function drawDm20QuestionEgg(col) {
    var pal = { '#': '#000000', 'w': '#eff3f7', 's': '#b5c6ce' };
    var y, x, ch, gx;
    for (y = 0; y < DM20_Q_EGG.length; y++) {
      for (x = 0; x < DM20_Q_EGG[y].length; x++) {
        gx = col + x;
        if (gx < 0 || gx >= FW) continue;
        ch = DM20_Q_EGG[y].charAt(x);
        if (!pal[ch]) continue;
        ctx.fillStyle = pal[ch];
        ctx.fillRect(fx(gx), fy(y), DOT, DOT);
      }
    }
  }
  function drawDm20Dual() {
    var E = window.Engine;
    var v = state.activeView;
    if (v === 'right' && E.dm20SecondSlotFree(state)) {
      if (!state.secondEggUnlocked) return false;
      var s1 = state.slots && state.slots[1];
      if (s1 && s1.dead) {
        blitItem('grave', fx(8), fy(0), ITEM);
      } else {
        drawDm20QuestionEgg(8);
      }
      drawDm20ViewMark();
      return true;
    }
    if (v !== 'both' || !E.dm20HasTwo(state)) return false;
    var p0 = E.dm20Pet(state, 0), p1 = E.dm20Pet(state, 1);
    var hop = (animTick() % 2) === 1;
    var nowMs = performance.now();
    var poseActive = !!(poseFx.name && nowMs < poseFx.until);
    var eating = !!(eatAnim.on && !eatAnim.refused);
    var fr0 = dm20PetFrame(p0, 0), fr1 = dm20PetFrame(p1, 1);
    var slotPoses = (poseActive && poseFx.slotPoses) ? poseFx.slotPoses : null;
    if (eating) {
      var eatFr = (eatAnim.t === 0) ? 'idle0' : ((eatAnim.t % 2 === 1) ? 'eat1' : 'eat0');
      if (!p0.sleeping) fr0 = eatFr;
      if (!p1.sleeping) fr1 = eatFr;
    } else if (poseActive) {
      // v315 + v319 + v320: sync dual-pet happy / angry / heal_more frames to poseBeatNow()
      // (even beats 0,2,4,6 = idle0 + off/squares; odd beats 1,3,5,7 = emotion + sun97/crosses).
      // When poseFx.slotPoses is set (dual bandage heal), each slot plays its own
      // result ('happy', 'heal_more', or null = keep calm idle/sleep frame).
      var pBeat = poseBeatNow();
      var resolveSlotFrame = function (poseName) {
        if (!poseName) return null;
        if (poseName === 'happy') return (pBeat < EMO97_BEATS && pBeat % 2 === 1) ? 'happy' : 'idle0';
        if (poseName === 'angry' || poseName === 'heal_more') return (pBeat < EMO97_BEATS && pBeat % 2 === 1) ? 'angry' : 'idle0';
        return poseName;
      };
      if (slotPoses) {
        var sp0 = resolveSlotFrame(slotPoses[0]);
        var sp1 = resolveSlotFrame(slotPoses[1]);
        if (sp0 && !p0.sleeping) fr0 = sp0;
        if (sp1 && !p1.sleeping) fr1 = sp1;
      } else {
        var pFr = resolveSlotFrame(poseFx.name);
        if (pFr && !p0.sleeping) fr0 = pFr;
        if (pFr && !p1.sleeping) fr1 = pFr;
      }
    }
    // v303 + v306 + v323 + v325 + v328 + v331 + v333 + v338 + v339:
    // When both pets eat, each Digimon exposes 10 cols on left (-6..9 -> 0..9) and right
    // (22..37 -> 22..31). Giant Meat (12x16 at x=10, bone persists) or Giant Protein pill
    // (10x16 at x=11) drops y=-8 (t=0) -> -4 (t=1) in idle0, then 4 bites at y=0 (t=2..9:
    // even t=2,4,6,8 open eat1 keeping stage -> odd t=3,5,7,9 close eat0; Bite 1 keeps food
    // intact, Bites 2-4 shrink at t=5,7,9), and t=10 holds idle0 (maxT=11 = 5.5 s).
    // If only one pet could eat, that pet eats solo at x=8 with standard 8x8 food (5 beats meat & protein).
    if (eating) {
      var food = eatFoodSprite(eatAnim);
      var bothAte = !!(eatAnim.pets && eatAnim.pets.length >= 2);
      var eatFr1 = bothAte
        ? ((eatAnim.t < 2 || eatAnim.t >= 10) ? 'idle0' : ((eatAnim.t % 2 === 0) ? 'eat1' : 'eat0'))
        : ((eatAnim.t === 0) ? 'idle0' : ((eatAnim.t % 2 === 1) ? 'eat1' : 'eat0'));
      if (bothAte) {
        if (typeof ctx !== 'undefined' && ctx && ctx.save && ctx.clip) {
          ctx.save(); ctx.beginPath(); ctx.rect(fx(0), fy(0), FW * DOT, FH * DOT); ctx.clip();
          blitMon(p0.mon, fx(-6), fy(0), MON, eatFr1, true);
          blitMon(p1.mon, fx(22), fy(0), MON, eatFr1, false);
          if (food && food.food) blitItem(food.food, fx(food.xDots), fy(food.yDots), ITEM, false);
          ctx.restore();
        } else {
          blitMon(p0.mon, fx(-6), fy(0), MON, eatFr1, true);
          blitMon(p1.mon, fx(22), fy(0), MON, eatFr1, false);
          if (food && food.food) blitItem(food.food, fx(food.xDots), fy(food.yDots), ITEM, false);
        }
      } else {
        var eatIdx = dm20EatPetIdx(p0, p1);
        var eatPet = eatIdx === 1 ? p1 : p0;
        blitMon(eatPet.mon, fx(8), fy(0), MON, eatFr1, true);
        if (food && food.food) blitItem(food.food, fx(food.xDots), fy(food.yDots), ITEM, false);
      }
      return true;
    }
    // v307 + v320 (Ver.20th Tag Training hardware l4e71eTssFE 01:02-01:06 & 01:26-01:30):
    // winner celebrates solo at center (x=8) with top-right sun97 for 8 beats
    // (even beats: idle0; odd beats: happy + sun97), poop hidden until done.
    if (poseActive && poseFx.soloMon) {
      var soloBeat = poseBeatNow();
      var soloOn = soloBeat < EMO97_BEATS && (soloBeat % 2) === 1;
      blitMon(poseFx.soloMon, fx(8), fy(0), MON, soloOn ? 'happy' : 'idle0', false);
      if (soloOn) blitGlyph97('sun97', SUN97_COL, 0);
      return true;
    }
    // v326 + v327 (Ver.20th dual flush hardware WbG8eJvZDfM 00:05.75-00:09.50): 3-stage 8-beat (4000ms)
    // celebration when both pets are awake & healthy:
    // - Beats 0-1: left pet p0 solo centered (x=8), beat 0 idle0 / beat 1 happy + top-left sun (0, 0).
    // - Beats 2-3: right pet p1 solo centered (x=8), beat 2 idle0 / beat 3 happy + top-right sun (24, 0).
    // - Beats 4-7: both pets in 12+8+12 framing (p0 at -4 exposing 0..11 facing right, p1 at 20
    //   exposing 20..31 facing left, clipped to [0, 32)), beats 4/6 idle0 / beats 5/7 happy +
    //   top-center sun (12, 0) cleanly inside the 8-col gap 12..19 with zero overlap.
    if (poseActive && poseFx.name === 'happy' && poseFx.extra === 'flush' && !slotPoses) {
      var flBeat = poseBeatNow();
      var flOn = flBeat < EMO97_BEATS && (flBeat % 2) === 1;
      var flFr = flOn ? 'happy' : 'idle0';
      if (flBeat < 2) {
        blitMon(p0.mon, fx(8), fy(0), MON, flFr, false);
        if (flOn) blitGlyph97('sun97', 0, 0);
      } else if (flBeat < 4) {
        blitMon(p1.mon, fx(8), fy(0), MON, flFr, false);
        if (flOn) blitGlyph97('sun97', SUN97_COL, 0);
      } else {
        if (typeof ctx !== 'undefined' && ctx && ctx.save && ctx.clip) {
          ctx.save(); ctx.beginPath(); ctx.rect(fx(0), fy(0), FW * DOT, FH * DOT); ctx.clip();
          blitMon(p0.mon, fx(-4), fy(0), MON, flFr, true);
          blitMon(p1.mon, fx(20), fy(0), MON, flFr, false);
          ctx.restore();
        } else {
          blitMon(p0.mon, fx(-4), fy(0), MON, flFr, true);
          blitMon(p1.mon, fx(20), fy(0), MON, flFr, false);
        }
        if (flOn) blitGlyph97('sun97', 12, 0);
      }
      return true;
    }
    // v306: DM20 two-pet viewport shifted left cleanly by poop columns:
    // - Active dual emotion pose (happy / angry / heal_more): poop temporarily hidden,
    //   p0 at -4 (0..11, facing right) & p1 at 20 (20..31, facing left), effects in center 12..19.
    // - 0 poop (leftPile=32): p0 in [-8..0], p1 in [16..24].
    // - 1-2 poops (leftPile=24): p0 in [-16..-8], p1 in [max(0, x0+16)..8] (x1+16 <= 24).
    // - 3-4 poops (leftPile=16): p1 in [-8..0] (x1+16 <= 16, never enters poop), p0 in [-24..-16]
    //   clipped naturally at x=0.
    var wd = (typeof walkDual !== 'undefined' && walkDual) ? walkDual : null;
    var poopN = (typeof poopCount === 'function') ? poopCount() : (state.poop || 0);
    var pCols = Math.ceil(poopN / 2);
    var leftPile = FW - pCols * 8;
    var x1 = dm20MonCol(16);
    var x0 = Math.max(-8, Math.min(0, x1 - 16));
    var flip0 = false, flip1 = false;
    var refuseFlip = !!(poseActive && poseFx.name === 'refuse');
    var dualEmoPose = !!(poseActive && (poseFx.name === 'happy' || poseFx.name === 'angry' || poseFx.name === 'heal_more'));
    var p0Inj = !!(p0 && !p0.dead && p0.injured);
    var p1Inj = !!(p1 && !p1.dead && p1.injured);
    var bothInj = p0Inj && p1Inj;
    var anyInj = p0Inj || p1Inj;
    var p0Walk = !!(wd && !p0.sleeping && !anyInj && !isEggId(p0.mon) && !poseActive && !flushAnim.on);
    var p1Walk = !!(wd && !p1.sleeping && !anyInj && !isEggId(p1.mon) && !poseActive && !flushAnim.on);
    if (dualEmoPose) {
      x0 = -4; flip0 = slotPoses ? (slotPoses[0] === 'happy') : (poseFx.name === 'happy');
      x1 = 20; flip1 = false;
    } else if (refuseFlip) {
      // v319: during refuse, poop and skulls are temporarily hidden so both pets
      // stay cleanly on screen (0..15 and 16..31) without clipping or overlap;
      // sleeping pets do not shake their heads.
      x0 = 0; flip0 = p0.sleeping ? false : hop;
      x1 = 16; flip1 = p1.sleeping ? false : hop;
    } else if (pCols === 0) {
      if (bothInj) {
        // v310 + v319: 0 poop + both injured -> 12+8+12 framing (p0 at -4..11, p1 at 20..31,
        // both steady skulls stacked in center 12..19) so skulls never overlap either Digimon.
        x0 = -4; flip0 = false;
        x1 = 20; flip1 = false;
      } else if (p0Inj) {
        // 0 poop + only p0 injured -> p0 at -8..7, sk0 at 8..15, p1 paused at 16..31.
        x0 = -8; flip0 = false;
        x1 = 16; flip1 = false;
      } else if (p1Inj) {
        // 0 poop + only p1 injured -> p0 paused at -8..7, p1 at 8..23, sk1 at 24..31.
        x0 = -8; flip0 = false;
        x1 = 8; flip1 = false;
      } else {
        if (p0Walk) { x0 = Math.max(-8, Math.min(0, wd[0].x)); flip0 = wd[0].dir > 0; }
        else { x0 = 0; flip0 = false; }
        if (p1Walk) { x1 = Math.max(16, Math.min(24, wd[1].x)); flip1 = wd[1].dir > 0; }
        else { x1 = 16; flip1 = false; }
      }
    } else if (pCols === 1) {
      if (poopN === 1 && p1Inj && !p0Inj) {
        // v319 (Ver.20th TuYox9LDx_4 03:12): 1 poop sits at bottom-right (24,8) leaving
        // top-right (24,0) free for sk1; p1 sits at 8..23 and p0 remains visible at -8..7.
        x0 = -8; flip0 = false;
        x1 = 8; flip1 = false;
      } else if (bothInj || p1Inj) {
        // 1-2 poops (24..31) + p1/both injured -> p1 at 0..15, skull(s) at 16..23, p0 off-screen left.
        x0 = -16; flip0 = false;
        x1 = 0; flip1 = false;
      } else if (p0Inj) {
        // 1-2 poops (24..31) + only p0 injured -> p0 at 0..15, sk0 at 16..23, p1 off-screen left.
        x0 = 0; flip0 = false;
        x1 = -16; flip1 = false;
      } else {
        if (p0Walk) { x0 = Math.max(-16, Math.min(-8, wd[0].x)); flip0 = wd[0].dir > 0; }
        else { x0 = -8; flip0 = false; }
        var rLo = Math.min(8, Math.max(0, x0 + 16));
        if (p1Walk) { x1 = Math.max(rLo, Math.min(8, wd[1].x)); flip1 = wd[1].dir > 0; }
        else { x1 = 8; flip1 = false; }
      }
    } else {
      if (p0Inj && !p1Inj) {
        // 3-4 poops (16..31) + only p0 injured -> p0 at -8..7, sk0 at 8..15, p1 off-screen left.
        x0 = -8; flip0 = false;
        x1 = -24; flip1 = false;
      } else {
        if (p1Walk) { x1 = Math.max(-8, Math.min(0, wd[1].x)); flip1 = wd[1].dir > 0; }
        else { x1 = (p1Inj || bothInj) ? -8 : 0; flip1 = false; }
        var lHi = Math.min(-16, x1 - 16);
        if (p0Walk) { x0 = Math.max(-24, Math.min(lHi, wd[0].x)); flip0 = wd[0].dir > 0; }
        else { x0 = lHi; flip0 = false; }
      }
    }
    var hidePoopDual = dualEmoPose || refuseFlip;
    var clipW = (hidePoopDual ? FW : (pCols > 0 ? leftPile : FW)) * DOT;
    if (typeof ctx !== 'undefined' && ctx && ctx.save && ctx.clip) {
      ctx.save(); ctx.beginPath(); ctx.rect(fx(0), fy(0), clipW, FH * DOT); ctx.clip();
      blitMon(p0.mon, fx(x0), fy(0), MON, fr0, flip0);
      blitMon(p1.mon, fx(x1), fy(0), MON, fr1, flip1);
      ctx.restore();
    } else {
      blitMon(p0.mon, fx(x0), fy(0), MON, fr0, flip0);
      blitMon(p1.mon, fx(x1), fy(0), MON, fr1, flip1);
    }
    var bl = E.dm20BlanketMode(state);
    var blanketLim = hidePoopDual ? FW : leftPile;
    if (bl === 'shared') drawDm20Blanket(0, 32);
    else if (bl === 'individual') {
      if (p0.sleeping && !p0.lights) {
        var b0L = Math.max(0, x0), b0R = Math.min(blanketLim, x0 + 16);
        if (b0R > b0L) drawDm20Blanket(b0L, b0R - b0L);
      }
      if (p1.sleeping && !p1.lights) {
        var b1L = Math.max(0, x1), b1R = Math.min(blanketLim, x1 + 16);
        if (b1R > b1L) drawDm20Blanket(b1L, b1R - b1L);
      }
    }
    // v302 + v310 + v319: steady (non-blinking, verified on yokfVCqYmFM & TuYox9LDx_4)
    // Ver.20th horned skull (skull97_v2) for injured pets in dual view.
    // Skulls sit strictly outside every visible Digimon and never overlap poop:
    // - Both injured: stacked pair (y=0 & y=8) at col 12 (0 poop), col 16 (1-2 poops), col 8 (3-4 poops).
    // - Only p0 injured: col 8 (0 poop), col 16 (1-2 poops), col 8 (3-4 poops).
    // - Only p1 injured: col 24 (0 poop or 1 poop at 24,8), col 16 (2 poops), col 8 (3-4 poops).
    if (!isHealingMore() && !isRefusePose() && !dualEmoPose && !flushAnim.on) {
      if (bothInj) {
        var skBoth = pCols === 0 ? 12 : (pCols === 1 ? 16 : 8);
        blitGlyph97('skull97', skBoth, 0);
        blitGlyph97('skull97', skBoth, 8);
      } else if (p0Inj) {
        var sk0 = pCols === 0 ? 8 : (pCols === 1 ? 16 : 8);
        blitGlyph97('skull97', sk0, 0);
      } else if (p1Inj) {
        var sk1 = (pCols === 0 || poopN === 1) ? 24 : (pCols === 1 ? 16 : 8);
        blitGlyph97('skull97', sk1, 0);
      }
    }
    // v302 + v306 + v319: dual-view heal / flush / train sun97 & angry/heal_more beats centered in 12..19 gap.
    if (dualEmoPose) {
      var dualBeat = poseBeatNow();
      var dualElapsed = Math.max(0, nowMs - (poseFx.started || nowMs));
      if (poseFx.name === 'heal_more' && dualBeat < EMO97_BEATS) {
        drawTrainLoseBeats97(dualElapsed, dualBeat, true, -12);
      } else if (poseFx.name === 'angry' && (poseFx.extra === 'train' || poseFx.extra === 'train_lose') && dualBeat < EMO97_BEATS) {
        drawTrainLoseBeats97(dualElapsed, dualBeat, true, -12);
      } else if (poseFx.name === 'happy' && (poseFx.extra === 'heal' || poseFx.extra === 'flush' || poseFx.extra === 'train') && dualBeat < EMO97_BEATS && (dualBeat % 2) === 1) {
        blitGlyph97('sun97', 12, 0);
      }
    }
    if (!hidePoopDual) drawPoop();
    // v309: DM20 dual-pet 2 Hz sleep Z placed per sleeping pet inside [0, leftPile),
    // never overlapping poop or the other pet.
    if (!dualEmoPose && typeof drawDm20SleepZAt === 'function') {
      if (bl === 'shared') {
        if (p0 && !p0.dead && p0.sleeping && !p0.injured) drawDm20SleepZAt(8, 16);
        if (p1 && !p1.dead && p1.sleeping && !p1.injured) drawDm20SleepZAt(24, leftPile);
      } else {
        if (p0 && !p0.dead && p0.sleeping && !p0.injured && x0 + 16 > 0) {
          var p0RightLim = Math.min(leftPile, Math.max(8, x1));
          drawDm20SleepZAt(x0 + 8, p0RightLim);
        }
        if (p1 && !p1.dead && p1.sleeping && !p1.injured && x1 + 16 > 0) {
          var p1LeftMin = Math.max(0, x1);
          var p1ZCol = Math.max(p1LeftMin, Math.min(x1 + 8, leftPile - 8));
          drawDm20SleepZAt(p1ZCol, leftPile);
        }
      }
    }
    return true;
  }

  /* v96: 1997 flush (real-device video, about 1.2 s): one upright wave
     column enters at the right edge and sweeps left across the whole glass;
     everything it has passed (piles and the Digimon) is gone behind it. */
  function flush97WaveCol() {
    return FW - (flushAnim.off || 0);
  }
  // v181: the rightmost occupied column of the frozen picture: a pile (piles
  // fill from the right edge) or the Digimon's visible right edge.
  function flush97TriggerCol(monCol, monRight) {
    var t = (typeof monCol === 'number' && typeof monRight === 'number') ? monCol + monRight : -Infinity;
    if ((flushAnim.n || 0) > 0) t = Math.max(t, FW);
    return isFinite(t) ? t : FW;
  }
  // How far the whole frozen picture has slid left: 0 until the wave front
  // (its left column) touches the trigger column, then 1 dot per wave step.
  function flush97Shift() {
    if (!flushAnim.on) return 0;
    var trig = (typeof flushAnim.trig === 'number') ? flushAnim.trig : flush97TriggerCol();
    return Math.max(0, trig - flush97WaveCol());
  }
  // Visible right edge of the Digimon cell in dots (1..monW), from its
  // opaque pixels; the full cell when the canvas cannot be read.
  function monVisibleRight(fr, flip, monW) {
    try {
      var c = state && state.mon ? spriteCanvas(state.mon, fr, MON, flip) : null;
      if (!c || !c.getContext) return monW;
      var w = c.width, h = c.height;
      var d = c.getContext('2d').getImageData(0, 0, w, h).data;
      var px = w / monW;
      for (var x = w - 1; x >= 0; x--) {
        for (var y = 0; y < h; y++) if (d[(y * w + x) * 4 + 3] > 0) return Math.floor(x / px) + 1;
      }
      return 0;
    } catch (e) { return monW; }
  }
  // v228: the grave screen fills the glass up to col 29 (the age), so it
  // starts sliding as soon as the wave front reaches it.
  function grave97FlushShift() {
    if (!flushAnim.on) return 0;
    if (typeof flushAnim.trig !== 'number') flushAnim.trig = FW;
    return flush97Shift();
  }
  function startGraveFlush97() {
    if (!state || flushAnim.on) return;
    var gn = state.poop || 0;
    // asleep: true keeps every after-flush cheer off; the tick also skips it for a dead pet.
    flushAnim = { on: true, t: 0, n: gn, off: 0, asleep: true, empty: gn <= 0, grave: true,
      trig: FW, fr: null, poopPhase: animTick() % 2 };
    flushLastAt = 0;
    if (gn > 0 && window.Engine.flush) { window.Engine.flush(state); persist(); }
  }
  function drawFlushSweep97() {
    var wx = flush97WaveCol();
    var clearFrom = Math.max(0, wx + 8);
    if (clearFrom < FW) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(fx(clearFrom), 0, LCD_W - fx(clearFrom), LCD_H);
      ctx.clip();
      draw1997Backdrop();
      ctx.restore();
    }
    if (wx < FW && wx > -8) blitGlyph97('wave97', wx, 0);
  }

  // v36: small z + big Z on the dark lights-off screen (manual mock-up: a
  // small z left of a big Z, right of centre). Same dot size as everything
  // else; drawn as light dots on the NIGHT fill.
  var DARK_Z_SMALL = ['111', '001', '010', '111'];
  var DARK_Z_BIG = ['11111', '00010', '00100', '01000', '11111'];
  function drawDarkSleepZ() {
    if (!state || !state.sleeping || state.dead || state.injured) return;
    var blink = shotMode ? 0 : (animTick() % 2);
    var zDark = blink ? 'sleepZ97_dark_a' : 'sleepZ97_dark_b';
    if (glyph97(zDark)) {
      blitItem(zDark, fx(20), fy(4 + blink), ITEM);
      return;
    }
    ctx.fillStyle = '#e8eef0';
    function zz(rows, cx, cy) {
      for (var r = 0; r < rows.length; r++) {
        for (var c = 0; c < rows[r].length; c++) {
          if (rows[r].charAt(c) === '1') ctx.fillRect(fx(cx + c), fy(cy + r), DOT, DOT);
        }
      }
    }
    zz(DARK_Z_SMALL, 17, 7 + blink);
    zz(DARK_Z_BIG, 21, 4 + blink);
  }

  function drawClock() {
    lcdBg();
    if (!state) return;
    var setting = isClockSetView();
    var sec = window.Engine.clockSeconds(state);
    var h24 = Math.floor(sec / 3600);
    var min = Math.floor((sec % 3600) / 60);
    var s = Math.floor(sec % 60);
    var isAM = h24 < 12;
    var h = h24 % 12;
    var jpHour = is1997Brick();
    if (h === 0 && !jpHour) h = 12;
    var I = items();
    var blinkOn = !setting || shotMode || (animTick() % 2) === 0;
    if (jpHour) { drawClock1997(I, setting, blinkOn, isAM, h, min, s); return; }
    if (setting) I.drawText(ctx, 'SET', fx(14), fy(10), ITEM);
    if (blinkOn) blitItem(isAM ? 'am' : 'pm', fx(0), fy(8), ITEM);
    var dx = fx(8);
    var dy = fy(2);
    if (blinkOn) {
      I.drawNumber(ctx, h, dx, dy, ITEM, 2);
    }
    dx += 5 * ITEM * 2;
    ctx.fillStyle = INK;
    ctx.fillRect(dx, dy + 1 * ITEM, DOT, DOT);
    ctx.fillRect(dx, dy + 5 * ITEM, DOT, DOT);
    dx += 2 * ITEM;
    if (blinkOn) I.drawNumber(ctx, min, dx, dy, ITEM, 2);
    if (setting) return;
    var triY = fy(11);
    var triX0 = fx(14);
    var i, j, k;
    for (i = 0; i < 5; i++) blitItem('empty_triangle', triX0 + i * 3 * DOT, triY, ITEM);
    var rem = s % 10;
    if (rem <= 5) {
      for (j = 0; j < rem; j++) blitItem('triangle', triX0 + j * 3 * DOT, triY, ITEM);
    } else {
      var dark = 10 - rem;
      for (k = 0; k < dark; k++) blitItem('triangle', triX0 + 4 * 3 * DOT - k * 3 * DOT, triY, ITEM);
    }
  }

  // v36: 1997 clock as in the Bandai Ver.1 manual SET mock-up
  // ("0:00 00" on top, "AM  SET" below): big hour (no leading zero, 0 for
  // the 12 o'clock hour), colon, big minutes, then small seconds digits
  // bottom-aligned on the right. No triangles. Every glyph is drawn at the
  // same ITEM scale, so all dots are the same size.
  //   hour cols 0-8, colon col 10, minutes cols 12-20 (rows 1-7);
  //   seconds 3x5 digits at cols 23-25 and 27-29 (rows 3-7);
  //   AM/PM at col 0 rows 8-15; SET at col 14 row 10.
  function clock1997Layout() {
    return { hourX: 0, colonX: 10, minX: 12, bigY: 1, secX: 23, secY: 3, amX: 0, amY: 8, setX: 14, setY: 10 };
  }
  function drawClock1997(I, setting, blinkOn, isAM, h, min, s) {
    var L = clock1997Layout();
    if (setting) I.drawText(ctx, 'SET', fx(L.setX), fy(L.setY), ITEM);
    if (blinkOn) blitItem(isAM ? 'am' : 'pm', fx(L.amX), fy(L.amY), ITEM);
    if (blinkOn) I.drawNumber(ctx, h, h < 10 ? fx(L.hourX + 5) : fx(L.hourX), fy(L.bigY), ITEM, 0);
    ctx.fillStyle = INK;
    ctx.fillRect(fx(L.colonX), fy(L.bigY + 1), DOT, DOT);
    ctx.fillRect(fx(L.colonX), fy(L.bigY + 5), DOT, DOT);
    if (blinkOn) I.drawNumber(ctx, min, fx(L.minX), fy(L.bigY), ITEM, 2);
    // Seconds keep running on the face; on the SET screen they read 00
    // (the manual mock-up) because SET zeroes the seconds.
    var shownSec = setting ? 0 : s;
    if (I.drawSmallNumber) I.drawSmallNumber(ctx, shownSec, fx(L.secX), fy(L.secY), ITEM, 2);
  }

  function drawStatus() {
    lcdBg();
    if (!state) return;
    var I = items();
    var targetSt = state;
    if (statusDeadRight && state.slots && state.slots[1] && state.slots[1].dead) {
      targetSt = (window.Dm20Slots && window.Dm20Slots.petView)
        ? window.Dm20Slots.petView(state, 1)
        : Object.assign({}, state, state.slots[1]);
    }
    var s = window.Engine.status(targetSt);
    if (s && dm20Jp() && (statusDeadRight || state.dead)) {
      s = Object.assign({}, s, { weight: 0, mon: targetSt.mon });
    }
    var pages = statusPages();
    var page = pages[statusPage] || pages[0];
    // v230 (Eric t340u): the Japanese Ver.20th pages, dot for dot from his
    // real-device video (js/devices/dm20/status-jp.js).
    // v231 (Eric t341u): the 1997 Ver.1-5 pages that show the same info
    // (age / weight, hunger, strength, DP, win rate) draw the very same page.
    if ((dm20Jp() || is1997Brick()) && dm20StatusJp()) { drawStatusDm20Jp(I, s, page); return; }
    if (page === 'name') {
      var nm = (s.nameJp || s.nameEn || s.nameZh || '').toString();
      // One line at the native dot size; long names scroll sideways (v33 + v312).
      if (I.drawTextFit) I.drawTextFit(ctx, nm, fx(0), fy(5), ITEM, FW, 1, animNow());
      else I.drawText(ctx, nm, fx(0), fy(5), ITEM);
    } else if (page === 'age') {
      // v228: the Japanese DM20 status (NHOKO 年齢・体重) uses the same 才 / G page.
      if ((is1997Brick() || dm20Jp()) && kanaApi()) {
        // Bandai Ver.1 manual: "1才" / "5G", numbers right-aligned in front
        // of the unit, no leading zeros.
        blitItem('age', fx(1), fy(0), ITEM);
        drawRightNumber(I, s.age, 25, 1);
        kanaApi().drawKana(ctx, '才', fx(26), fy(1), ITEM);
        blitItem('weight', fx(1), fy(8), ITEM);
        drawRightNumber(I, s.weight, 25, 9);
        I.drawText(ctx, 'G', fx(27), fy(10), ITEM);
      } else {
        // 7-dot digits: rows 1-7 and 9-15 keep both inside the 16-row LCD.
        blitItem('age', fx(1), fy(0), ITEM);
        I.drawNumber(ctx, s.age, fx(10), fy(1), ITEM, 2);
        blitItem('weight', fx(1), fy(8), ITEM);
        I.drawNumber(ctx, s.weight, fx(10), fy(9), ITEM, 2);
      }
    } else if (page === 'hunger') {
      if (statusLabel('おなか')) I.drawHearts(ctx, fx(0), fy(8), s.hunger, 4, ITEM);
      else I.drawHearts(ctx, fx(0), fy(4), s.hunger, 4, ITEM);
    } else if (page === 'strength') {
      if (statusLabel('きんりょく')) I.drawHearts(ctx, fx(0), fy(8), s.strength, 4, ITEM);
      else I.drawHearts(ctx, fx(0), fy(4), s.strength, 4, ITEM);
    } else if (page === 'effort') {
      var effort = Math.min(4, Math.floor((s.train || 0) / 4));
      // v228: Japanese Ver.20th どりょく (NHOKO) over the hearts.
      if (statusLabel('どりょく')) I.drawHearts(ctx, fx(0), fy(8), effort, 4, ITEM);
      else I.drawHearts(ctx, fx(0), fy(4), effort, 4, ITEM);
    } else if (page === 'dp') {
      if (dm20Jp() && kanaApi()) {
        // v228: Japanese Ver.20th たいりょく (NHOKO, DP), then DP / max on the lower half.
        statusLabel('たいりょく');
        var jDp = Math.max(0, Math.min(99, s.dp || 0)), jMax = Math.max(0, Math.min(99, s.dpMax || 0));
        drawRightNumber(I, jDp, 13, 9);
        drawSlashDots(15, 9);
        drawRightNumber(I, jMax, 28, 9);
      } else if (is1997Brick()) {
        // Bandai Ver.1 manual: たいりょく over a segmented meter
        // (満タン / ふつう / カラ). 14 bars, floor(14 x energy / default)
        // (BladeSabre real-device measurement). Overfill reads full.
        statusLabel('たいりょく');
        drawEnergyBar(energyBars(s.dp, s.dpMax));
      } else {
        // DM20: label on the left, two digits on the right.
        // MAX is 16 dots (cols 1–16). A number starting at col 14 covered
        // the X, so the glass read "MA". Digits are 7 rows, letters 6;
        // the number starts one row higher so the bottoms line up.
        // Values sit in cols 22–30 (a 2-digit field).
        var shownDp = Math.max(0, Math.min(99, s.dp || 0));
        var shownMax = Math.max(0, Math.min(99, s.dpMax || 0));
        I.drawText(ctx, 'DP', fx(1), fy(2), ITEM);
        I.drawNumber(ctx, shownDp, fx(22), fy(1), ITEM, 2);
        if (shownMax) {
          I.drawText(ctx, 'MAX', fx(1), fy(10), ITEM);
          I.drawNumber(ctx, shownMax, fx(22), fy(9), ITEM, 2);
        }
      }
    } else {
      var pct = Math.round((s.winRate || 0) * 100);
      if (statusLabel('しょうりつ')) {
        // Manual: しょうりつ, then "20%" on the lower half, right side.
        var nd = String(Math.max(0, pct | 0)).length;
        var px0 = 31 - 8 - 1 - (nd * 5 - 1);
        I.drawNumber(ctx, pct, fx(px0), fy(9), ITEM, 0);
        blitItem('percent', fx(31 - 8), fy(8), ITEM);
      } else {
        var w = I.drawNumber(ctx, pct, fx(6), fy(4), ITEM, 0);
        blitItem('percent', fx(6) + w + DOT, fy(4), ITEM);
      }
    }
  }

  /* v230 (Eric t340u): DM20 Japanese status, page layouts from his video. */
  function dm20StatusJp() {
    var S = (typeof window !== 'undefined' && window.Dm20StatusJp) || null;
    return S && S.ops ? S : null;
  }
  var dm20NameT0 = 0, dm20NameLast = -1, dm20NameKey = '';
  function dm20TagPct() {
    var C = dm20Col();
    if (!C || !C.recordSummary || !state) return 0;
    var r = C.recordSummary(state);
    return (r && r.T && r.T.pct) || 0;
  }
  /* v249 (Eric t361u): DM20 status. The name page shows the current pet
     (its own sprite, native dot size) on the left instead of the Botamon
     icon; the age page's left Botamon is the coloured Botamon idle1 sprite
     (one-dot base) instead of the 2-row-base status icon. 1997 unchanged. */
  function blitStatusSpriteDots(id, inkCol, inkRow, frame, ground) {
    frame = frame || 'idle0';
    var b = monInkBox(id, frame);
    var left = b ? fx(inkCol) - b.x0 : fx(inkCol - 4);
    var top = b ? fy(inkRow) - b.y0 : fy(inkRow - 10);
    // ground: put the ink bottom on the last LCD row (row 15).
    if (ground && b) top = fy(16) - (b.y1 + 1);
    blitMon(id, left, top, MON, frame, false);
  }
  function drawStatusDm20Jp(I, s, page) {
    var S = dm20StatusJp();
    var now = animNow();
    var K = kanaApi();
    var nm = String(s.nameJp || s.nameEn || s.nameZh || '');
    var key = statusPet + ':' + statusPage + ':' + nm;
    // The name starts cleanly from the right edge each time the page is opened.
    if (key !== dm20NameKey || dm20NameLast < 0 || now - dm20NameLast > 400 || now < dm20NameLast) {
      dm20NameT0 = now; dm20NameKey = key;
    }
    dm20NameLast = now;
    var d = {
      name: nm,
      age: s.age, weight: s.weight,
      hunger: s.hunger, strength: s.strength,
      effort: Math.min(4, Math.floor((s.train || 0) / 4)),
      bars: energyBars(s.dp, s.dpMax),
      pct: Math.round((s.winRate || 0) * 100),
      tagPct: dm20TagPct(),
      hideWinLetter: is1997Brick(),
      nameOffset: S.nameOffset(S.textW(nm, I.ITEMS, K), now - dm20NameT0)
    };
    var list = S.ops(page, d);
    for (var i = 0; i < list.length; i++) {
      var op = list[i], j;
      if (op.k === 'dots') {
        var dpFill = (page === 'dp' && S.dpFillColor) ? S.dpFillColor(d.bars) : null;
        for (j = 0; j < op.pts.length; j++) {
          var px = op.pts[j][0], py = op.pts[j][1];
          ctx.fillStyle = (dpFill && py >= 12 && py <= 13 && px >= 2 && px <= 28) ? dpFill : INK;
          ctx.fillRect(fx(px), fy(py), DOT, DOT);
        }
      } else if (op.k === 'item' || op.k === 'hearts') {
        // Official DMC v1-v5 colours: version-specific baby1 pet icon, red-needle scale, red/blue hearts.
        if (op.k === 'item' && op.name === 'pet' && dm20Jp() && state && (s.mon || state.mon)) {
          var statusMon = s.mon || state.mon;
          // v250 (Eric t364u): Botamon on the name page stands on the ground,
          // its ink bottom on row 15 as in its idle on the main screen (v249
          // aligned the ink to the top, so it looked as if it floated).
          if (page === 'name') { blitStatusSpriteDots(statusMon, 0, 0, null, statusMon === 'botamon'); continue; }
          // v251 (Eric t363u + answer): the age page uses the original
          // coloured status Botamon (the v248 expression), minus only the
          // two cells at column 0 and column 7 on row 4.
          if (page === 'age') { op = { k: op.k, name: op.name, col: op.col, row: op.row, ageBaseTrim: true }; }
        }
        var cd = S.colourDots(op, is1997Brick() ? backdropVersion() : 1);
        if (!cd) { blitItem(op.name, fx(op.col), fy(op.row), ITEM); continue; }
        for (j = 0; j < cd.length; j++) {
          if (op.ageBaseTrim && cd[j][1] === op.row + 4 && (cd[j][0] === op.col || cd[j][0] === op.col + 7)) continue;
          ctx.fillStyle = cd[j][2];
          ctx.fillRect(fx(cd[j][0]), fy(cd[j][1]), DOT, DOT);
        }
      } else if (op.k === 'number') {
        // v233 (Eric markup 3): status digits in one solid text black.
        var nd = S.numberDots ? S.numberDots(op.n, op.endCol, op.row) : null;
        if (!nd) { drawRightNumber(I, op.n, op.endCol, op.row); continue; }
        for (j = 0; j < nd.length; j++) {
          ctx.fillStyle = nd[j][2];
          ctx.fillRect(fx(nd[j][0]), fy(nd[j][1]), DOT, DOT);
        }
      } else if (op.k === 'box') {
        ctx.fillStyle = INK;
        ctx.fillRect(fx(op.col), fy(op.row), op.w * DOT, op.h * DOT);
      } else if (op.k === 'invText') {
        drawDm20InvText(I, op);
      }
    }
  }
  // Light letters / katakana inside the black name box, clipped to the box columns.
  function drawDm20InvText(I, op) {
    var items = I.ITEMS || {};
    var S = dm20StatusJp();
    var K = kanaApi();
    var x = op.col, t = String(op.text || '');
    ctx.fillStyle = PAPER;
    for (var j = 0; j < t.length; j++) {
      var ch = t.charAt(j);
      if (ch === ' ') { x += 4; continue; }
      var gl = (S && S.invGlyph) ? S.invGlyph(ch, items, K) : null;
      if (!gl) {
        var u = ch.toUpperCase();
        var it = items['letter_' + u] || items['digit_' + u];
        if (!it) continue;
        gl = { w: it.w, rows: it.frames.idle0, dy: (it.h > 6 ? -1 : 0) };
      }
      var rows = gl.rows;
      var dy = gl.dy || 0;
      for (var yy = 0; yy < rows.length; yy++) {
        for (var xx = 0; xx < rows[yy].length; xx++) {
          var cx = x + xx;
          if (rows[yy].charAt(xx) === '0' || cx < op.clipCol || cx >= op.clipCol + op.clipW) continue;
          ctx.fillRect(fx(cx), fy(op.row + dy + yy), DOT, DOT);
        }
      }
      x += gl.w + 1;
    }
  }

  function kanaApi() {
    var K = (typeof window !== 'undefined' && window.LcdKana) || null;
    return K && K.drawKana ? K : null;
  }
  // 1997 status label on the top row (rows 0-6). Returns true when drawn.
  function statusLabel(word) {
    if (!(is1997Brick() || dm20Jp()) || !kanaApi()) return false;
    kanaApi().drawKana(ctx, word, fx(1), fy(0), ITEM);
    return true;
  }
  // v228: a 3 x 7 slash between two numbers (DM20 たいりょく, せんせき).
  function drawSlashDots(col, row) {
    var pts = [[2, 0], [2, 1], [1, 2], [1, 3], [1, 4], [0, 5], [0, 6]];
    ctx.fillStyle = INK;
    for (var i = 0; i < pts.length; i++) ctx.fillRect(fx(col + pts[i][0]), fy(row + pts[i][1]), DOT, DOT);
  }
  /* v228 (Eric: every remaining DM20 page in Japanese, NHOKO Ver.20th words). */
  var DM20_JP = {
    DIGI: 'デジモン', COPY: 'ストック', REC: 'せんせき', NAME: 'なまえ',
    START: 'さいしょ', CONT: 'つづき', SINGLE: 'シングル', TAG: 'タッグ',
    LEFT: 'ひだり', RIGHT: 'みぎ', PET: 'デジモン', LINK: 'つうしん',
    PAIR: 'なかま', COPY1: 'コピー1', COPY2: 'コピー2', NONE: 'なし', ERROR: 'エラー', EGG: 'デジタマ',
    BATTLE: 'バトル', COPY_MENU: 'コピー', VER20: '20th', OTHER: 'そのた', SEND: 'おくる', RECEIVE: 'もらう'
  };
  function dm20JpWord(w) { return DM20_JP[w] || w; }
  // Kana list with the arrow, two lines a page (like menuList).
  function drawKanaList(words, selIdx) {
    var page = Math.floor(Math.max(0, selIdx) / 2) * 2;
    drawKanaMenu(words.slice(page, page + 2).map(dm20JpWord), selIdx - page);
  }
  // Number whose last digit ends on LCD column `endCol` (4-wide digits, 1 gap).
  function drawRightNumber(I, n, endCol, row) {
    var str = String(Math.max(0, n | 0));
    var x0 = endCol - (str.length * 5 - 1) + 1;
    I.drawNumber(ctx, n, fx(x0), fy(row), ITEM, 0);
  }

  // v36: 1997 energy meter. 14 bars = floor(14 x energy / species default)
  // (BladeSabre real-device test); overfill (Ver.1 wrap) reads full.
  // One battle from the default loses the rightmost bar (DMComm).
  var ENERGY_BARS = 14;
  function energyBars(dp, dpMax) {
    dp = dp || 0; dpMax = dpMax || 0;
    if (dp <= 0 || dpMax <= 0) return 0;
    return Math.max(0, Math.min(ENERGY_BARS, Math.floor(ENERGY_BARS * dp / dpMax)));
  }
  // Frame cols 0-30 / rows 9-15, cap at col 31, bars 1 dot wide on cols
  // 2,4,..,28 rows 11-13. Every mark is one whole LCD dot.
  function drawEnergyBar(bars) {
    ctx.fillStyle = INK;
    var x, y;
    for (x = 0; x <= 30; x++) { ctx.fillRect(fx(x), fy(9), DOT, DOT); ctx.fillRect(fx(x), fy(15), DOT, DOT); }
    for (y = 9; y <= 15; y++) { ctx.fillRect(fx(0), fy(y), DOT, DOT); ctx.fillRect(fx(30), fy(y), DOT, DOT); }
    for (y = 11; y <= 13; y++) ctx.fillRect(fx(31), fy(y), DOT, DOT);
    for (var i = 0; i < bars; i++) {
      for (y = 11; y <= 13; y++) ctx.fillRect(fx(2 + 2 * i), fy(y), DOT, DOT);
    }
  }

  // v36: 1997 two-word menus from the Bandai Ver.1 manual: an arrow on
  // the chosen line, words in kana (→エサ / プロテイン, →おん / おふ).
  // v227 (Eric t333u item 7): the DM20 is the Japanese Ver.20th.
  function dm20Jp() { var d = currentDevice(); return !!(d && d.family === 'dm20'); }
  function drawKanaMenu(words, selIdx) {
    var K = kanaApi();
    for (var i = 0; i < words.length; i++) {
      var row = i === 0 ? 0 : 8;
      if (i === selIdx) K.drawKana(ctx, '→', fx(0), fy(row), ITEM);
      K.drawKana(ctx, words[i], fx(7), fy(row), ITEM);
    }
  }

  function drawFoodMenu() {
    lcdBg();
    if ((is1997Brick() || dm20Jp()) && kanaApi()) { drawKanaMenu(['エサ', 'プロテイン'], foodSel); return; }
    var foodV2 = is1997Brick() && (backdropVersion() === 2 || backdropVersion() === 4);
    blitItem(foodSel === 0 ? 'triangle' : 'empty_triangle', fx(1), fy(2), ITEM);
    blitItem((foodV2 && glyph97('meat_v2')) ? 'meat_v2' : 'meat', fx(10), fy(0), ITEM);   // v33: 8-row icons on rows 0-7 / 8-15
    blitItem(foodSel === 1 ? 'triangle' : 'empty_triangle', fx(1), fy(10), ITEM);
    blitItem((foodV2 && glyph97('pill_v2')) ? 'pill_v2' : 'pill', fx(10), fy(8), ITEM);
  }

  function is1997Brick() {
    var d = currentDevice();
    return !!(d && d.family === 'dm1997');
  }

  // Three-bite meal: original 1997 brick and the 20th brick.
  function brickThreeBite() {
    var d = currentDevice();
    var fam = d && d.family;
    return fam === 'dm1997' || fam === 'dm20';
  }

  function battleMenuItems() {
    // 1997 has no battle list. DM20 is Single / Tag / Link.
    // Anything else that still shares this screen (should not) is not a 1997 menu.
    // v222 Phase 2A: on the 10-icon face Colosseum is the CPU fight (Single /
    // Tag) and Connect is the link; the old 3-row list stays for any caller.
    if (currentDevice().family === 'dm20') return dm20BattleKind === 'colo' ? ['SINGLE', 'TAG'] : ['SINGLE', 'TAG', 'LINK'];
    return ['1P', 'LINK'];
  }

  function drawBattleMenu() {
    lcdBg();
    var I = items();
    menuList(I, battleMenuItems(), battleSel);
  }

  function drawLightMenu() {
    lcdBg();
    var I = items();
    // Humulos DM20 manual: "you are given an option for On and Off".
    // Bandai English: "LIGHTS (wake up/put to sleep)". LCD labels are ON / OFF.
    if (is1997Brick() && kanaApi()) { drawKanaMenu(['おん', 'おふ'], lightSel); return; }
    // v227: Japanese Ver.20th 電気 menu = おこす (wake) / ねかす (put to sleep), NHOKO.
    if (dm20Jp() && kanaApi()) { drawKanaMenu(['おこす', 'ねかす'], lightSel); return; }
    menuItem(I, lightSel === 0, fy(2), 'ON');
    menuItem(I, lightSel === 1, fy(10), 'OFF');
  }

  function drawAlbumMenu() {
    lcdBg();
    var I = items();
    if (view === 'albumView') {
      if (!state) return;
      var poses = ['idle0', 'eat0', 'sleep0', 'happy'];
      var fr = poses[albumPose % poses.length];
      blitMonBottomAligned(state.mon, fx(8), fy(0), MON, fr, false);
      return;
    }
    menuList(I, ['DIGIMON', 'RECORD', 'TAMER', 'COPYMON'], albumSel);
  }

  function drawConnectMenu() {
    lcdBg();
    var I = items();
    menuList(I, ['BATTLE', 'OTHER', 'COPYMON'], connectSel);
  }

  function drawAlbumRecord() {
    lcdBg();
    if (!state) return;
    var I = items();
    var s = window.Engine.status(state);
    var pct = Math.round((s.winRate || 0) * 100);
    var w = I.drawNumber(ctx, pct, fx(6), fy(4), ITEM, 0);
    blitItem('percent', fx(6) + w + DOT, fy(4), ITEM);
  }

  function drawTrain() {
    lcdBg();
    if (!state) return;
    var I = items();
    var mode = train.mode || 'meter';
    var fr = train.done
      ? (train.success ? 'happy' : ((animTick() % 2) ? 'angry' : 'idle0'))
      : ((animTick() % 2) ? 'train1' : 'train0');
    if (mode === 'wall') { if (dm20Ui()) dm20Ui().drawWall(dm20Host()); return; }
    if (mode === 'tag') { if (dm20Ui()) dm20Ui().drawTag(dm20Host()); return; }
    // Monster on the left. The minigame is drawn after it so the bar,
    // number, and HI/LO stay readable instead of disappearing under the sprite.
    if (mode === 'highlow') { drawVer1Train(); return; }
    if (V25_MODES[mode]) { drawVer25Train(); return; }
    blitMon(state.mon, fx(0), fy(0), MON, fr, true);
  }

  /* v100 (Eric 「改 Ver.2 到 Ver.5」): Ver.2-5 training, original screens.
     Ver.2 Bandai manual (トレーニングアイコン): a "Power" meter grows to the
     right; A or B stops it; stopped full (満タン) = the sandbag (サンドバッグ)
     on the LEFT is wrecked by the shot from you (自分) on the RIGHT and
     strength goes up; stopped anywhere else = no strength. C cancels.
     Real-device videos: Ver.2 (grZ127fKVqM 0:15-0:21: Power + meter, shot
     from the right, burst, broken bag, happy + sun) and Ver.4 (5aK_-ohyp8o:
     "Power" + "NN%" in 10 % steps about every 0.25 s, 100 % wins, then shot,
     burst, happy + sun). NHOKO: Ver.4 stops the count on 100 %, Ver.5 is
     Ver.2 with a slower meter; Wikimon/NHOKO: Ver.3 mashes B to fill it.
     After the scene the happy + sun (or angry) pose is Ver.1's.
     The meter, letters and digits are LCD ink. The target is Eric's art if
     he uploads assets/user-sprites/dm1997/train_v<N>_idle0.png and
     train_v<N>_broken.png (8x16); until then a plain placeholder outline
     (our own UI glyph, not Bandai art) stands in. */
  /* 備註：未來新增任何機體的攻擊特效（訓練 / 對戰等），其飛行速度皆需參照此基準常數 0.012 格/ms */
  var TRAIN_SHOT_SPEED = 0.012; // 格/ms

  var V25_MODES = { meter: 2, mash: 3, number: 4, meter_slow: 5 };
  var V25 = {
    segs: 10,
    warmupMs: 0,
    step: { meter: 150, number: 250, meter_slow: 300 },
    mashNeed: 16,
    mashMs: 5000,
    shotNear: 500,
    shotHold: 500, // 發射前怪獸不動 0.5 秒
    shot: Math.round(8 / TRAIN_SHOT_SPEED), // v179: default Ver.2 flight, 8 格 ÷ 0.012 格/ms = 667 ms (see V25_LAYOUT)
    burst: 1000,
    broken: 1000,
    miss: 1000,
    pose: EMO97_MS
  };
  /* v179: per-version layout, measured on the Digital Monster COLOR photos
     (Ver.2 sandbag, Ver.3 brick wall, Ver.4 rock, Ver.5 tree). The target
     fills cols 0-7; the Digimon's 16-dot cell starts at col 24, so only its
     front half is on the glass. The shot (8 dots wide) starts right in front
     of the Digimon (mon - 8) and stops on the target's right edge, so the
     flight time follows the distance at TRAIN_SHOT_SPEED. Change mon /
     target here and the shot start, end and time all follow. */
  var V25_LAYOUT = {
    2: { mon: 24, target: 0, targetW: 8 },   // v183: hung v181 bag, right edge col 7 on every row
    3: { mon: 24, target: 0, targetW: 8 },
    4: { mon: 24, target: 0, targetW: 8 },
    5: { mon: 24, target: 0, targetW: 8 }
  };
  function v25Layout(mode) {
    var L = V25_LAYOUT[V25_MODES[mode]] || V25_LAYOUT[2];
    var from = L.mon - 8;
    var to = L.target + L.targetW;
    return { mon: L.mon, target: L.target, from: from, to: to,
      shotMs: Math.round(Math.max(0, from - to) / TRAIN_SHOT_SPEED) };
  }
  var V25_BAG = ['00011000', '00011000', '00111100', '01111110', '01000010', '01000010', '01000010', '01000010',
    '01000010', '01000010', '01000010', '01000010', '01000010', '01111110', '00111100', '00000000'];
  /* v101 (Eric: Ver.3 uses the colour-version rule): fill the meter with B
     within 5 s; the presses needed grow with the stage. NHOKO (DMC page,
     【Ver.３式】): 5 s limit, 幼年期 7 presses, 究極体 (Mega) about 20;
     Humulos DMC manual: fill it before the time runs out. The stages in
     between are not published: rookie 10, champion 13, ultimate 16 are an
     even spread between the published 7 and 20. */
  var V25_MASH_BY_STAGE = { baby1: 7, baby2: 7, rookie: 10, champion: 13, ultimate: 16, mega: 20 };
  function v25MashNeed(stage) { return V25_MASH_BY_STAGE[stage] || V25.mashNeed; }
  function v25Level(mode, t) {
    var need = (t && t.mashNeed) || V25.mashNeed;
    if (mode === 'mash') return Math.floor(Math.min(need, t.mash || 0) * V25.segs / need);
    return t.level || 0;
  }
  // Pure layout of one Ver.2-5 training frame, in LCD dots (32x16).
  function ver25TrainScene(mode, phase, ms, level, success) {
    var o = [];
    if (!phase) {
      o.push({ kind: 'power', col: 0, row: 1 });
      if (mode === 'number') {
        var n = level * 10;
        var len = String(n).length;
        o.push({ kind: 'number', n: n, col: 24 - 5 * len, row: 9 });
        o.push({ kind: 'icon', name: 'percent', col: 24, row: 8 });
      } else {
        o.push({ kind: 'bar14', level: level, col: 0, row: 9 });
      }
      return o;
    }
    var lay = v25Layout(mode);
    if (phase === 'shot') {
      o.push({ kind: 'target', frame: 'idle0', col: lay.target });
      if (ms < V25.shotHold) {
        // 前 0.5 秒：怪獸保持靜止，尚未發射
        o.push({ kind: 'mon', x: lay.mon, frame: 'idle0', flip: false });
      } else {
        // 0.5 秒後：怪獸進入 attack，子彈從怪獸前方飛到目標右緣
        var flyMs = ms - V25.shotHold;
        var u = clamp01(flyMs / Math.max(1, lay.shotMs));
        var shotCol = shotDot97(lerp(lay.from, lay.to, u), lay.from, lay.to);
        o.push({ kind: 'mon', x: lay.mon, frame: 'attack', flip: false });
        // v228 (Eric t334u item 3): same height as a single battle shot (rounds 1-3).
        o.push({ kind: 'shot', col: shotCol, row: 0 }); // = SHOT97_ROW
      }
    } else if (phase === 'burst') {
      o.push({ kind: 'burst', dark: (Math.floor(ms / 500) % 2) === 1 });
    } else if (phase === 'broken') {
      o.push({ kind: 'target', frame: 'broken', col: lay.target });
      o.push({ kind: 'mon', x: lay.mon, frame: 'idle0', flip: false });
    } else if (phase === 'miss') {
      o.push({ kind: 'target', frame: 'idle0', col: lay.target });
      // v176: the angry face belongs to the 3-time end pose that follows, so the
      // 1 s miss scene itself keeps the Digimon standing (else it would be a 4th shout).
      o.push({ kind: 'mon', x: lay.mon, frame: 'idle0', flip: false });
    }
    return o;
  }
  function ver25PhaseMs(phase, mode) {
    if (phase === 'shot') return V25.shotHold + (mode ? v25Layout(mode).shotMs : V25.shot);
    if (phase === 'burst') return V25.burst;
    if (phase === 'broken') return V25.broken;
    if (phase === 'miss') return V25.miss;
    return Infinity;
  }
  function ver25NextPhase(phase, success) {
    if (phase === 'shot') return success ? 'burst' : 'miss';
    if (phase === 'burst') return 'broken';
    return 'end';
  }
  var v25TargetCache = {};
  function v25TargetCanvas(ver, frame) {
    var US = window.UserSprites;
    var id = 'train_v' + ver;
    if (!US || !US.getExact || !US.getExact('dm1997', id, frame) || !US.canvasFor) return null;
    var key = id + '_' + frame + '@' + DOT;
    if (!v25TargetCache[key]) v25TargetCache[key] = US.canvasFor('dm1997', id, frame, 8 * DOT, 16 * DOT, false);
    return v25TargetCache[key];
  }
  function drawV25Target(ver, frame, col) {
    var art = v25TargetCanvas(ver, frame);
    if (art && art.getContext) { ctx.drawImage(art, fx(col), fy(0)); return; }
    var gName = 'train_v' + ver + (frame === 'broken' ? '_broken' : '');
    if (glyph97(gName)) { blitGlyph97(gName, col, 0); return; }
    // Fallback outline only if item renderer is absent.
    drawDots(frame === 'broken' ? V25_BAG.slice(11) : V25_BAG, col, frame === 'broken' ? 11 : 0);
  }
  /* v227 (Eric t333u items 8 / 9, photo of the COLOR Ver.2 screen): the
     header is "Power" (tall P, lowercase ower), 7 rows, cols 0-21. */
  var POWER97_ROWS = [
    '###....................',
    '#..#...................',
    '#..#.###.#.#.#.###.#.#.',
    '###..#.#.#.#.#.#.#.##..',
    '#....#.#.#.#.#.###.#...',
    '#....#.#.#.#.#.#...#...',
    '#....###..#.#..###.#...'
  ];
  /* Ver.2 / Ver.5 meter (same photo): two 1-dot marks above the frame (left
     edge col 0 and the middle col 15), a 32 x 6 frame (rows +1..+6 from the
     marks' row), and 1-dot-wide bars two rows tall on cols 2, 4, .. 28 with a
     1-dot gap. 14 bars = full; the 10-step meter logic is unchanged and only
     scaled to the 14 bars. */
  var BAR14_MAX = 14;
  function bar14Count(level) {
    return Math.max(0, Math.min(BAR14_MAX, Math.round((level || 0) * BAR14_MAX / V25.segs)));
  }
  function drawV25Bar14(level, col, row) {
    ctx.fillStyle = INK;
    var x, y, top = row + 1, bot = row + 6;
    ctx.fillRect(fx(col), fy(row), DOT, DOT);
    ctx.fillRect(fx(col + 15), fy(row), DOT, DOT);
    ctx.fillRect(fx(col + 31), fy(row), DOT, DOT);
    for (x = col; x < col + 32; x++) {
      if (x !== col && x !== col + 31) {
        ctx.fillRect(fx(x), fy(top), DOT, DOT); 
        ctx.fillRect(fx(x), fy(bot), DOT, DOT);
      }
    }
    for (y = top-1; y <= bot-1; y++) {
      if (y !== top) {
        ctx.fillRect(fx(col), fy(y), DOT, DOT);
        ctx.fillRect(fx(col + 31), fy(y), DOT, DOT);
      }
    }
    var n = bar14Count(level);
    for (var i = 0; i < n; i++) ctx.fillRect(fx(col + 2 + 2 * i), fy(top + 2), DOT, 2 * DOT);
  }
  function drawVer25Train() {
    var I = items();
    var mode = train.mode;
    var ver = V25_MODES[mode];
    var ms = Date.now() - (train.phaseAt || Date.now());
    if (typeof train.clockMs === 'number') ms = train.clockMs;
    var scene = ver25TrainScene(mode, train.phase, ms, v25Level(mode, train), train.success);
    for (var i = 0; i < scene.length; i++) {
      var e = scene[i];
      if (e.kind === 'text') { ctx.fillStyle = INK; I.drawText(ctx, e.s, fx(e.col), fy(e.row), ITEM); }
      else if (e.kind === 'number') I.drawNumber(ctx, e.n, fx(e.col), fy(e.row), ITEM, 0);
      else if (e.kind === 'icon') blitItem(e.name, fx(e.col), fy(e.row), ITEM);
      else if (e.kind === 'bar14') drawV25Bar14(e.level, e.col, e.row);
      else if (e.kind === 'power') drawDots(POWER97_ROWS, e.col, e.row);
      else if (e.kind === 'target') drawV25Target(ver, e.frame, e.col);
      else if (e.kind === 'mon') blitMon(state.mon, fx(e.x), fy(0), MON, e.frame, e.flip);
      else if (e.kind === 'shot') blitItem(attackItem(state.mon), fx(e.col), fy(e.row), ITEM, false);
      else if (e.kind === 'burst') drawHitBurst(!!e.dark);
    }
  }
  function beginVer25Shot(success) {
    if (train.done) return;
    train.success = !!success;
    train.done = true;
    train.phase = 'shot';
    train.phaseAt = Date.now();
    window.Engine.finishTraining(state, train.success, true);
    persist();
  }
  function ver25TrainTick(now) {
    if (!train.done) {
      var mode = train.mode;
      var runAt = train.runAt || train.startAt || now;
      if (now < runAt) {
        train.lastMs = now;
        return;
      }
      if (!train.startAt || train.startAt < runAt) {
        train.startAt = runAt;
      }
      if (mode === 'mash') {
        if (now - train.startAt > V25.mashMs) beginVer25Shot(false);
        return;
      }
      var dt = Math.min(250, Math.max(0, now - (train.lastMs || runAt)));
      train.lastMs = now;
      train.acc = (train.acc || 0) + dt;
      var step = V25.step[mode] || 150;
      while (train.acc >= step) {
        train.acc -= step;
        // Grows one 10 % segment a step; after full it starts again from empty.
        train.level = ((train.level || 0) + 1) % (V25.segs + 1);
      }
      train.num = (train.level || 0) * 10;
      train.pos = (train.level || 0) / V25.segs;
      return;
    }
    if (!train.phase || train.phase === 'end') return;
    if (now - (train.phaseAt || now) < ver25PhaseMs(train.phase, train.mode)) return;
    var next = ver25NextPhase(train.phase, train.success);
    train.phase = next;
    train.phaseAt = now;
    if (next === 'end') {
      if (view === 'train') view = 'play';
      playPose(train.success ? 'happy' : 'angry', V25.pose, 'train');
    }
  }

  // v88: Ver.1 shadow training, frame by frame.
  // Layout: Bandai Ver.1 manual (トレーニングアイコン mock-up): shadow 分身 on
  // the LEFT with its shield 防御, you 自分 on the RIGHT, your shot 攻撃
  // between; result 「5回戦後結果」 = icon + shield on top, "3 VS 2" below.
  // Frame order, positions and timing: a frame-by-frame real-device
  // recreation (クロモニウム, 2013) of the same screens. The LCD is four
  // 8-dot slots: shadow 0-7 | shield 8-15 | shot 16-23 | you 24-31, so
  // both Digimon are cut by the LCD edge exactly as on the device.
  // Round: intro (shots slide right while you slide in, 8 dots / 250 ms)
  // → stand-off (wait for A high / B low; the shield is hidden) → attack
  // (shield and shot appear; blocked = the shot stays by the shield 1 s;
  // hit = 230 ms there, then 690 ms past it at cols 8-15) → you alone,
  // centred → next round. 5 rounds, 3 hits win.
  /* 備註：未來新增任何機體的攻擊特效（訓練 / 對戰等），其飛行速度皆需參照此基準常數 0.012 格/ms */
  // v320: after = 8 拍 × 500ms = 4000ms 以 1997 黑白元祖 Ver.1 實機（ap9wKbcLuOs 01:45.5-01:49.5, 01:58.75-02:03.0）為準；
  // COLOR Ver.1（7_RtnpxCDwc 01:08.0-01:10.0）才將回合間縮為 4 拍，結算後 pose 兩者皆為 8 拍。
  var V1T = { intro0: 500, introStep: 250, introSteps: 3, block: 1000, hitNear: 8 / TRAIN_SHOT_SPEED, hitFar: 690,
    after: EMO97_MS, result: 1750, pose: EMO97_MS }; // after: 1997 元祖為 8 拍（COLOR 版才縮為 4 拍）
  var V1_SLOT = { shadow: -8, shield: 8, shotNear: 16, shotFar: 8, self: 24, centre: 8 };
  // Our own UI glyphs (not Bandai art): a ringed buckler, an energy ball
  // with a dashed trail, and 3x5 V / S to match the 3x5 result digits.
  var V1_SHIELD = ['00111100', '01000010', '10011001', '10100101', '10100101', '10011001', '01000010', '00111100'];
  var V1_SHOT = ['00111000', '01111101', '11111100', '11111101', '11111100', '01111101', '00111000'];
  var V1_V = ['101', '101', '101', '101', '010'];
  var V1_S = ['111', '100', '111', '001', '111'];
  function ver1RoundHit(attack, guard) { return attack !== guard; }
  function ver1PhaseMs(phase, hit) {
    if (phase === 'intro') return V1T.intro0 + V1T.introStep * V1T.introSteps;
    if (phase === 'attack') return hit ? V1T.hitNear + V1T.hitFar : V1T.block;
    if (phase === 'after') return V1T.after; // 笑或怒各 4 次（8 拍 × 500ms）
    if (phase === 'result') return V1T.result;
    return Infinity; // stand-off waits for A / B
  }
  function isReactionMoodActive() {
    if (view === 'train' && train && train.mode === 'highlow' && !train.done && train.phase === 'after') {
      return true;
    }
    if (view === 'train' && train && train.mode === 'tag' && !train.done && train.phase === 'after') {
      return true;
    }
    if (view === 'play' && poseFx && poseFx.name && performance.now() < poseFx.until) {
      return poseFx.name === 'happy' || poseFx.name === 'angry';
    }
    return false;
  }
  
  // v206 (Eric t284u): while a heal reaction plays (heal_more, or
  // the healed happy; doHeal tags both with extra 'heal'), the first B only
  // ends that reaction animation and does nothing else. The next B then
  // heals through the normal path (confirmSel -> doHeal, cursor still on
  // MEDIC). One press never both skips and heals. No cursor requirement,
  // the same as the existing happy / angry skip (skipReactionMood), which
  // already skips a heal happy. The 1997 busy lock swallowed B during
  // heal_more, so this runs before it.
  function isHealReactionPose() {
    if (view !== 'play' || !poseFx || !poseFx.name) return false;
    if (performance.now() >= poseFx.until) return false;
    if (poseFx.extra !== 'heal') return false;
    return poseFx.name === 'heal_more' || poseFx.name === 'happy' || poseFx.name === 'angry';
  }

  function skipHealReactionByB() {
    if (!isHealReactionPose()) return false;
    poseFx.name = null;
    poseFx.until = 0;
    poseFx.extra = null;
    return true;
  }

  function skipReactionMood() {
    if (!isReactionMoodActive()) return false;
    if (view === 'train' && train && train.mode === 'highlow' && !train.done && train.phase === 'after') {
      if ((train.round || 0) >= 5) {
        decideVer1Train();
        setVer1Phase('result');
      } else {
        train.guard = Math.random() < 0.5 ? 1 : 0;
        setVer1Phase('intro');
      }
      return true;
    }
    if (view === 'train' && train && train.mode === 'tag' && !train.done && train.phase === 'after') {
      train.shot = (train.shot || 0) + 1;
      if (train.shot >= 5) {
        if (dm20Ui()) dm20Ui().finishTag(dm20Host());
      } else {
        train.phase = 'intro';
        train.phaseAt = Date.now();
      }
      return true;
    }
    if (poseFx && poseFx.name && (poseFx.name === 'happy' || poseFx.name === 'angry')) {
      poseFx.name = null;
      poseFx.until = 0;
      poseFx.extra = null;
      return true;
    }
    return false;
  }
  // Pure layout of one Ver.1 training frame, in LCD dots (32x16).
  function clamp01(v) {
    return v < 0 ? 0 : (v > 1 ? 1 : v);
  }
  function lerp(a, b, t) {
    return a + (b - a) * t;
  }
  /* v181 (Eric t233u): 1997 attack shots move in whole LCD dots. The
     interpolated column is rounded to the nearest dot (clamped to the flight
     span), so the speed and the total flight time are unchanged: the shot
     leaves its start cell half a dot-time in, and sits on the target edge /
     shield for the last half dot-time before the hit, so it never looks
     short of the target and never passes it. (Snapping toward the start
     would show the end cell for 0 ms; snapping toward the end would arrive
     a whole step early.) */
  /* v228: the row of a single 1997 attack shot in battle rounds 1-3 (8x8
     cell on rows 0-7); Ver.2-5 training fires at the same height. */
  var SHOT97_ROW = 0;
  function shotDot97(col, from, to) {
    var lo = Math.min(from, to), hi = Math.max(from, to);
    var c = Math.round(col + (to < from ? -1e-9 : 1e-9));
    return c < lo ? lo : (c > hi ? hi : c);
  }
  var SHIELD97 = {
    w: 8,
    h: 8,
    pal: ['#00000000', '#949aa8ff', '#c8cedaff', '#ffffffff', '#e82838ff', '#b01828ff'],
    // v181 (Eric t232u): top edge all outline grey; row 0 was '00122100'.
    frames: {
      idle0: [
        '00111100',
        '01333310',
        '13344331',
        '13444431',
        '13344331',
        '01355310',
        '00133100',
        '00011000'
      ]
    },
    src: 'v1-shield-color'
  };
  var FRUSTRATED97 = {
    w: 8,
    h: 8,
    pal: ['#00000000', '#2a1038ff', '#8b1e24ff', '#e04826ff', '#ff9e38ff', '#fff0a8ff'],
    frames: {
      idle0: [
        '01000010',
        '12300321',
        '01344310',
        '00255200',
        '00255200',
        '01344310',
        '12300321',
        '01000010'
      ]
    },
    src: 'v1-frustrated-color'
  };

  function ensureShield97() {
    var I = items();
    if (I && I.ITEMS) {
      I.ITEMS.shield97 = SHIELD97;
      if (!I.ITEMS.frustrated97) I.ITEMS.frustrated97 = FRUSTRATED97;
    }
  }

  function blitShield97(col, row) {
    ensureShield97();
    var I = items();
    if (I && I.ITEMS && I.ITEMS.shield97) {
      blitItem('shield97', fx(col), fy(row), ITEM, false);
    } else {
      drawDots(V1_SHIELD, col, row);
    }
  }

  function blitSun97(col, row) {
    ensureShield97();
    var I = items();
    if (I && I.ITEMS && I.ITEMS.sun97) {
      blitItem('sun97', fx(col), fy(row), ITEM, false);
    } else if (glyph97('sun97')) {
      blitGlyph97('sun97', col, row);
    }
  }

  var LOSE_BEAT_COLOR = '#081C5A';

  // 第一拍：兩塊正方形（左下小正方、右上大正方）
  var BEAT_SMALL_SQ = [
    '1',
  ];
  var BEAT_LARGE_SQ = [
    '11',
    '11',
  ];

  // 第二拍：兩塊十字（左下小十字、右上不對稱大十字）
  var BEAT_SMALL_CROSS = [
    '010',
    '111',
    '010'
  ];
  // 不對稱大十字：上下臂較短、左臂 2 格、右臂延伸到右側邊緣（共 6 欄）
  var BEAT_LARGE_CROSS = [
    '01100',
    '01111',
    '11111',
    '11110',
    '00110',
  ];

  function fillBitmap97(rows, startCol, startRow) {
    for (var r = 0; r < rows.length; r++) {
      var line = rows[r];
      for (var c = 0; c < line.length; c++) {
        if (line.charAt(c) === '1') {
          ctx.fillRect(fx(startCol + c), fy(startRow + r), DOT, DOT);
        }
      }
    }
  }

  // v320 (Ver.1 ap9wKbcLuOs / COLOR 7_RtnpxCDwc / DM20 yokfVCqYmFM):
  // fullRun (1997 & DM20): EMO97_BEATS (8) of 500 ms (4000 ms), square pair on
  // even beats 0, 2, 4, 6 (idle0) and crosses on odd beats 1, 3, 5, 7 (4 angry
  // shouts). Stop drawing once ms >= EMO97_MS so a 5th flash never appears.
  // Without it (legacy non-brick heal_more, e.g. pen20) the older drawing is
  // kept: 7 beats, crosses on even beats and squares on beat 1 only.
  function drawTrainLoseBeats97(ms, beatOverride, fullRun, colOffset) {
    var t = Math.max(0, ms || 0);
    var beat = (typeof beatOverride === 'number') ? beatOverride : Math.floor(t / EMO97_BEAT_MS);
    var lastBeat = fullRun ? (EMO97_BEATS - 1) : 6;
    if (typeof beatOverride !== 'number' && t >= (lastBeat + 1) * EMO97_BEAT_MS) return;
    if (beat < 0 || beat > lastBeat) return;
    var dx = (typeof colOffset === 'number') ? colOffset : 0;

    ctx.save();
    ctx.fillStyle = LOSE_BEAT_COLOR;

    if (fullRun) {
      if ((beat % 2) === 1) {
        // 喊叫拍（奇數拍 1, 3, 5, 7，angry）：大小十字
        fillBitmap97(BEAT_SMALL_CROSS, 25 + dx, 6);
        fillBitmap97(BEAT_LARGE_CROSS, 27 + dx, 1);
      } else {
        // 起手／間隔拍（偶數拍 0, 2, 4, 6，idle0）：大小方塊組
        fillBitmap97(BEAT_SMALL_SQ, 26 + dx, 8);
        fillBitmap97(BEAT_LARGE_SQ, 27 + dx, 6);
      }
    } else if ((beat % 2) === 0) {
      // legacy non-brick 7-beat drawing (e.g. pen20)
      fillBitmap97(BEAT_SMALL_CROSS, 25 + dx, 6);
      fillBitmap97(BEAT_LARGE_CROSS, 27 + dx, 1);
    } else if (beat === 1) {
      fillBitmap97(BEAT_SMALL_SQ, 26 + dx, 8);
      fillBitmap97(BEAT_LARGE_SQ, 27 + dx, 6);
    }

    ctx.restore();
  }

  function blitFrustrated97(ms) {
    ensureShield97();
    var bob = (Math.floor((ms || 0) / 250) % 2) === 1 ? -DOT : 0;
    var I = items();
    if (I && I.ITEMS && I.ITEMS.frustrated97) {
      blitItem('frustrated97', fx(24), Math.max(0, fy(0) + bob), ITEM, false);
    } else if (glyph97('skull97')) {
      blitGlyph97('skull97', 24, 0);
    }
  }

  // v183 (Eric t235u): the Ver.1 result's left icon is ALWAYS Botamon,
  // whatever you are raising: the normal Botamon sprite (a user-sprites PNG
  // wins, as everywhere), idle cell, normal monster scale. Its ink is
  // centred on the shield's rows 0-7 with its left edge on col `col`, and
  // clipped to the top half so it can never touch "N VS M" below.
  var RESULT97_MON = 'botamon';
  var monInkCache = {};
  function monInkBox(id, frame) {
    var c = spriteCanvas(id, frame, MON, false);
    if (!c || !c.getContext) return null;
    var hit = monInkCache[id + ':' + frame];
    if (hit && hit.canvas === c) return hit;
    var d;
    try { d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; } catch (err) { return null; }
    var x0 = c.width, y0 = c.height, x1 = -1, y1 = -1, x, y;
    for (y = 0; y < c.height; y++) for (x = 0; x < c.width; x++) {
      if (d[(y * c.width + x) * 4 + 3] > 0) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    if (x1 < 0) return null;
    hit = { canvas: c, x0: x0, y0: y0, x1: x1, y1: y1 };
    monInkCache[id + ':' + frame] = hit;
    return hit;
  }
  // v314: top transparent LCD-dot rows above a monster's visible ink (0..15),
  // used by DM20 Tag partner swap entry to flush idle0's top to LCD row 0.
  function monTopGapDots(id, frame) {
    var b = monInkBox(id, frame || 'idle0');
    if (b && b.canvas && b.canvas.height > 0) {
      var dotPx = Math.max(1, Math.round(b.canvas.height / 16));
      return Math.max(0, Math.min(15, Math.floor(b.y0 / dotPx)));
    }
    return 0;
  }
  function blitResultBotamon97(col) {
    var b = monInkBox(RESULT97_MON, 'idle0');
    // Fallback = built-in Botamon ink (cell cols 4-11, rows 10-15): up 9 rows.
    var left = b ? fx(col) - b.x0 : fx(col - 4);
    var top = b ? fy(0) + Math.round(((8 * DOT) - (b.y1 - b.y0 + 1)) / (2 * DOT)) * DOT - b.y0 : fy(-9);
    ctx.save();
    ctx.beginPath();
    ctx.rect(fx(0), fy(0), 32 * DOT, 8 * DOT);
    ctx.clip();
    blitMon(RESULT97_MON, left, top, MON, 'idle0', false);
    ctx.restore();
  }

  // v247 (Eric t357u): DM20 tag-training scoreboard left icon shows the
  // coloured baby1 (幼年體) sprite of the player-controlled Digimon, centred in
  // rows 0-7 at col `col`. Babies <= 8 dots tall draw at 1:1 normal scale
  // (same as blitResultBotamon97); taller DM20 special-egg babies scale down
  // proportionally with nearest-neighbour so their head/feet are never clipped.
  function blitResultMon(id, col, frame) {
    var monId = id || RESULT97_MON;
    frame = frame || 'idle0';
    // DM20 scoreboard Botamon: matches the DM20 Age/Weight status page
    // (original coloured status Botamon, minus col 0 and col 7 on row 4),
    // centred vertically inside rows 0-7 (rows 1-6).
    if (monId === 'botamon' && frame === 'age' && typeof window !== 'undefined' && window.Dm20StatusJp && window.Dm20StatusJp.colourDots) {
      var ageRow = 1;
      var cd = window.Dm20StatusJp.colourDots({ k: 'item', name: 'pet', col: col, row: ageRow }, 1);
      if (cd) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(fx(0), fy(0), 32 * DOT, 8 * DOT);
        ctx.clip();
        for (var j = 0; j < cd.length; j++) {
          if (cd[j][1] === ageRow + 4 && (cd[j][0] === col || cd[j][0] === col + 7)) continue;
          ctx.fillStyle = cd[j][2];
          ctx.fillRect(fx(cd[j][0]), fy(cd[j][1]), DOT, DOT);
        }
        ctx.restore();
        return;
      }
      frame = 'idle0';
    }
    var c = spriteCanvas(monId, frame, MON, false);
    var b = monInkBox(monId, frame);
    ctx.save();
    ctx.beginPath();
    ctx.rect(fx(0), fy(0), 32 * DOT, 8 * DOT);
    ctx.clip();
    if (c && b) {
      var inkW = b.x1 - b.x0 + 1;
      var inkH = b.y1 - b.y0 + 1;
      var maxH = 8 * DOT;
      if (inkH <= maxH) {
        var left = fx(col) - b.x0;
        var top = fy(0) + Math.round((maxH - inkH) / (2 * DOT)) * DOT - b.y0;
        blitMon(monId, left, top, MON, frame, false);
      } else {
        var scale = maxH / inkH;
        var drawW = Math.max(1, Math.round(inkW * scale));
        var dx = fx(col) + Math.round((8 * DOT - drawW) / 2);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(c, b.x0, b.y0, inkW, inkH, dx, fy(0), drawW, maxH);
      }
    } else {
      blitMon(monId, fx(col - 4), fy(-9), MON, frame, false);
    }
    ctx.restore();
  }

  function ver1TrainScene(phase, ms, attack, guard, hit, hits, shotSprite, fallbackShot) {
    var o = [];
    var atkName = shotSprite || fallbackShot || 'shot97Warm';
    var roundIdx = Math.max(0, (train.round || 1) - 1);
    var roundWin = (typeof train.lastRoundWin === 'boolean') ? train.lastRoundWin : !!hit;
  
    if (phase === 'intro') {
      var slideTotalMs = V1T.introStep * V1T.introSteps;
      var p = ms < V1T.intro0 ? 0 : clamp01((ms - V1T.intro0) / slideTotalMs);
      var offset = p * (8 * V1T.introSteps);
      o.push({ kind: 'mon', who: 'self', x: -8 + offset, frame: 'idle0', flip: false });
      // v183: the baby bubble is a full 8 x 8 cell again (official 'awa'
      // size), so the intro pair fills the two halves like every other shot.
      var introHi = 0;
      var introLo = 8;
      for (var c = 16; c < 32; c += 8) {
        o.push({ kind: 'shot', item: atkName, col: shotDot97(c + offset, c, c + 24), row: introHi });
        o.push({ kind: 'shot', item: atkName, col: shotDot97(c + offset, c, c + 24), row: introLo });
      }
    } else if (phase === 'standoff') {
      o.push({ kind: 'mon', who: 'shadow', x: V1_SLOT.shadow, frame: 'idle0', flip: true });
      o.push({ kind: 'mon', who: 'self', x: V1_SLOT.self, frame: 'idle0', flip: false });
    } else if (phase === 'attack') {
      o.push({ kind: 'mon', who: 'shadow', x: V1_SLOT.shadow, frame: 'attack', flip: true });
      o.push({ kind: 'mon', who: 'self', x: V1_SLOT.self, frame: 'attack', flip: false });
      o.push({ kind: 'shield', col: V1_SLOT.shield, row: guard === 1 ? 0 : 8 });
      var shotRow = attack === 1 ? 0 : 8;
      var shotCol = V1_SLOT.shotNear;
      if (hit) {
        if (ms < V1T.hitNear) {
          shotCol = shotDot97(lerp(V1_SLOT.shotNear, V1_SLOT.shield, clamp01(ms / V1T.hitNear)), V1_SLOT.shotNear, V1_SLOT.shield);
        } else {
          shotCol = shotDot97(lerp(V1_SLOT.shield, V1_SLOT.shotFar, clamp01((ms - V1T.hitNear) / V1T.hitFar)), V1_SLOT.shield, V1_SLOT.shotFar);
        }
      } else {
        var blockStopCol = V1_SLOT.shield + 8;
        var blockSpanMs = Math.max(1, V1T.hitNear || 500);
        var uBlock = clamp01(ms / blockSpanMs);
        shotCol = shotDot97(lerp(V1_SLOT.shotNear, blockStopCol, uBlock), V1_SLOT.shotNear, blockStopCol);
      }
      // One lane, same as every other species (v183: the 8 x 8 bubble fills
      // its half, no nudge).
      o.push({ kind: 'shot', item: atkName, col: shotCol, row: shotRow });
    } else if (phase === 'after') {
      // v320（1997 元祖 Ver.1 ap9wKbcLuOs / COLOR 7_RtnpxCDwc 實機拍序）：
      // 每 500ms 一拍，1997 元祖共 8 拍（4000ms）= 4 次（COLOR 版才縮為 4 拍）
      // 偶數拍（0, 2, 4, 6）：起手 idle0（贏：無太陽；輸：idle0 + 右上小方塊）
      // 奇數拍（1, 3, 5, 7）：贏 happy + sunBadge；輸 angry + 右上十字組
      var beatIdx = Math.floor(Math.max(0, ms) / EMO97_BEAT_MS);
      var inWindow = beatIdx < EMO97_BEATS;
      var poseOn = inWindow && ((beatIdx % 2) === 1);
      o.push({
        kind: 'mon',
        who: 'self',
        x: V1_SLOT.centre,
        yOffset: 0,
        frame: roundWin
          ? (poseOn ? 'happy' : 'idle0')
          : (poseOn ? 'angry' : 'idle0'),
        flip: false
      });
      if (inWindow) {
        if (roundWin) {
          if (poseOn) o.push({ kind: 'sunBadge', ms: ms, round: roundIdx, beat: beatIdx });
        } else {
          o.push({ kind: 'trainLoseBeat', ms: ms, round: roundIdx, beat: beatIdx });
        }
      }
    } else if (phase === 'result') {
      // v181 (Eric t232u, Ver.1 result photo "3 VS 2"): the left icon is
      // always the same fixed 8x8 "you" mark (black blob, two ear points,
      // yellow eyes, red mouth), shield-sized, on the shield's row. It is
      // not a copy of your own Digimon (v178 drew state.mon at scale 1).
      o.push({ kind: 'resultMon', col: 1, row: 0 });
      o.push({ kind: 'shield', col: 22, row: 0 });
      o.push({ kind: 'digit', n: hits, col: 6, row: 10 });
      o.push({ kind: 'glyph', g: 'V', col: 13, row: 10 });
      o.push({ kind: 'glyph', g: 'S', col: 17, row: 10 });
      o.push({ kind: 'digit', n: 5 - hits, col: 24, row: 10 });
    }
    return o;
  }

  function drawDots(rows, col, row) {
    ctx.fillStyle = INK;
    for (var r = 0; r < rows.length; r++) {
      for (var c = 0; c < rows[r].length; c++) {
        if (rows[r].charAt(c) === '1' || rows[r].charAt(c) === '#') ctx.fillRect(fx(col + c), fy(row + r), DOT, DOT);
      }
    }
  }
  // The 3x5 result digits in solid LCD ink, like the V / S beside them
  // (the shared small-digit bitmaps, every lit cell drawn as one dot).
  function ver1DigitRows(I, n) {
    var g = I && I.ITEMS && I.ITEMS['sdigit_' + (Math.abs(n | 0) % 10)];
    var rows = g ? (g.frames.idle0 || []) : [];
    var out = [];
    for (var r = 0; r < rows.length; r++) out.push(rows[r].replace(/[^0]/g, '1'));
    return out;
  }
  function ver1TrainMs() {
    if (typeof train.clockMs === 'number') return train.clockMs;
    return Date.now() - (train.phaseAt || Date.now());
  }
  function drawVer1Train() {
    ensureShield97();
    var I = items();
    var ph = train.phase || 'standoff';
    var atkName = attackItem(state && state.mon);
    var fallbackShot = resolveShot97Key(state && state.mon);
    var scene = ver1TrainScene(ph, ver1TrainMs(), train.attack, train.guard, train.hit, train.hits || 0, atkName, fallbackShot);
    for (var i = 0; i < scene.length; i++) {
      var e = scene[i];
      if (e.kind === 'mon') blitMon(state.mon, fx(e.x), fy(0) + (e.yOffset || 0), MON, e.frame, e.flip);
      else if (e.kind === 'shield') blitShield97(e.col, e.row);
      else if (e.kind === 'shot') {
        if (e.item && I && I.ITEMS && I.ITEMS[e.item]) {
          blitItem(e.item, fx(e.col), fy(e.row), ITEM, false);
        } else if (e.item && glyph97(e.item)) {
          blitGlyph97(e.item, e.col, e.row);
        } else {
          drawDots(V1_SHOT, e.col, e.row + 1);
        }
      }
      else if (e.kind === 'sunBadge') blitSun97(24, 0);
      else if (e.kind === 'trainLoseBeat') drawTrainLoseBeats97(e.ms, e.beat, true);
      else if (e.kind === 'frustratedBadge') blitFrustrated97(e.ms);
      else if (e.kind === 'resultMon') {
        blitResultBotamon97(e.col);
      }
      else if (e.kind === 'icon') blitItem(e.name, fx(e.col), fy(e.row), ITEM);
      else if (e.kind === 'glyph') drawDots(e.g === 'V' ? V1_V : V1_S, e.col, e.row);
      else if (e.kind === 'digit') drawDots(ver1DigitRows(I, e.n), e.col, e.row);
    }
  }

  var DM20_BANG = [
    '.#.##.#.',
    '...##...',
    '#..##..#',
    '...##...',
    '#..##..#',
    '........',
    '.#.##.#.',
    '...##...'
  ];
  function drawBang(x, y) {
    // DM20 "!" cue: 8x8, 2-dot stem, rays on rows 0/2/4/6 (user LCD crop).
    ctx.fillStyle = INK;
    for (var r = 0; r < 8; r++) {
      for (var c = 0; c < 8; c++) {
        if (DM20_BANG[r].charAt(c) === '#') ctx.fillRect(x + c * DOT, y + r * DOT, DOT, DOT);
      }
    }
  }
  function drawPowerBar(x, presses, full, showBase) {
    // Real DM20 stacked charge: each level is 2 dots tall, top 4 wide, bottom 6 wide.
    // Up to 7 levels rise from row 15. x is the left of the 6-dot base.
    // In battle charge (showBase=true), 0 presses still draws the 1-dot bottom base line.
    var p = presses || 0;
    var cap = full || 13;
    var levels = p > 0 ? Math.min(7, Math.max(1, Math.round(7 * p / cap))) : 0;
    ctx.fillStyle = INK;
    if (levels === 0 && showBase) {
      ctx.fillRect(x + DOT, fy(15), 4 * DOT, DOT);
      return;
    }
    for (var i = 0; i < levels; i++) {
      var bot = 15 - i * 2;
      ctx.fillRect(x + DOT, fy(bot - 1), 4 * DOT, DOT);
      ctx.fillRect(x, fy(bot), 6 * DOT, DOT);
    }
  }

  /* v96 (1997): no cream wash (a B/W or DMC LCD cannot show a translucent
     layer). Evolution plays the old and new forms alternating at 2 Hz, then
     the new form (no Ver.1 footage of evolution was found: low confidence).
     Hatch: egg, cracked egg, burst shell if Eric's user frames exist
     (<egg>_crack.png, <egg>_burst0.png, <egg>_burst1.png), else as before. */
  function v1HatchFrame(eggId, name) {
    var US = window.UserSprites;
    return !!(US && US.getExact && US.getExact('dm1997', eggId, name));
  }
  function evo97Pick(t) {
    var from = evoFx.from, to = evoFx.to;
    var isEgg = from && from.indexOf && from.indexOf('egg_') === 0;
    if (!isEgg) {
      if (t >= 6) return { id: to, fr: idleFrame() };
      return { id: (t % 2 === 0) ? from : to, fr: 'idle0' };
    }
    var crack = v1HatchFrame(from, 'crack');
    var burst0 = v1HatchFrame(from, 'burst0');
    var burst1 = v1HatchFrame(from, 'burst1');
    if (t < 2) return { id: from, fr: idleFrame() };
    // Ver.1–5: official Color split shell, then the newborn in that shell.
    // A user crack PNG still replaces the first of those two.
    // v101 (Eric): the hatch cell stays about 2 s (t 3-6 on the 2 Hz clock),
    // like the real Ver.1 (video 28.0-29.5 s), then the baby.
    if (t < 7) {
      if (t === 2 && (crack || from.indexOf('egg_v') === 0)) return { id: from, fr: 'crack' };
      if (burst0 && t >= 5) return { id: from, fr: (t === 6 && burst1) ? 'burst1' : 'burst0' };
      return { id: from, fr: 'hatch' };
    }
    return { id: to, fr: idleFrame() };
  }
  /* v227 (Eric t333u item 1, real-device hatch video): on the 2 Hz evo
     clock: t 0-1 the egg rocks as usual; t 2-7 the egg shakes fast side to
     side; t 8-10 the shell splits, the top half pops up with a gap and the
     baby sits in the bottom half; t 11-12 the baby alone; then home.
     v228 (Eric t334u item 1): no dark full-LCD flash and no drawn crack on
     1997, and the DM20 hatch is the very same sequence (both devices use the
     egg's official split cell when it has one, else the split drawn from the
     egg's own idle cell; no new monster art). */
  var HATCH_END_T = 12;
  function hatchPhase(t) {
    if (t < 2) return 'rock';
    if (t < 8) return 'shake';
    if (t < 11) return 'split';
    return 'baby';
  }
  function evoIsHatch() {
    var f = evoFx && evoFx.from;
    return !!(f && f.indexOf && f.indexOf('egg_') === 0);
  }
  function hatchShakeDots() {
    return (Math.floor(performance.now() / 90) % 2) ? 1 : -1;
  }
  function drawHatchSplit(from, to) {
    var x = fx(8), y = fy(0);
    var c = spriteCanvas(from, 'idle0', MON, false);
    blitMon(to, x, y, MON, 'idle0', false);
    if (!c) return;
    var cut = Math.round(c.height * 10 / 16); // shell splits on row 10
    ctx.drawImage(c, 0, cut, c.width, c.height - cut, x, y + cut, c.width, c.height - cut);
    ctx.drawImage(c, 0, 0, c.width, cut, x, y - 3 * DOT, c.width, cut);
  }
  /* Offsets in half-dots (sprite pixels of a 32x32 cell), read off the 1997
     split cells: top pieces go up about 4-5 dots and out about 4 dots. */
  function drawDm20HatchSplit(from, to) {
    var egg = spriteCanvas(from, 'idle0', 1, false);
    var baby = spriteCanvas(to, 'idle0', 1, false);
    if (!egg || !baby || !egg.getContext || typeof document === 'undefined') return false;
    var w = egg.width, h = egg.height;
    var unit = Math.max(1, Math.round(w / 32));
    var cut = 20 * unit; // shell splits on dot row 10, as 1997
    var out = dm20SquashCache['split:' + from + ':' + to];
    if (!out) {
      out = document.createElement('canvas');
      out.width = w; out.height = h;
      var o = out.getContext('2d');
      // baby: 1997 Baby I sprites sit low (bottom rows only); lift them so
      // they sit in the bottom half with the head above the rim.
      var bd = baby.getContext('2d').getImageData(0, 0, baby.width, baby.height).data;
      var top = -1, bot = -1, y, x;
      for (y = 0; y < baby.height; y++) for (x = 0; x < baby.width; x++) {
        if (bd[(y * baby.width + x) * 4 + 3] >= 20) { if (top < 0) top = y; bot = y; break; }
      }
      var lift = 0;
      if (top >= cut) lift = bot - (cut - unit);
      var bx = Math.round((w - baby.width) / 2), by = Math.round((h - baby.height) / 2) - lift;
      o.drawImage(baby, bx, by);
      // bottom half of the shell stays where it is, over the baby's lower part
      o.drawImage(egg, 0, cut, w, h - cut, 0, cut, w, h - cut);
      // top half broken in two: left piece up-left, right piece up-right
      var half = Math.round(w / 2);
      o.drawImage(egg, 0, 0, half, cut, -8 * unit, -8 * unit, half, cut);
      o.drawImage(egg, half, 0, w - half, cut, half + 8 * unit, -10 * unit, w - half, cut);
      dm20SquashCache['split:' + from + ':' + to] = out;
    }
    var k = MON;
    ctx.drawImage(out, fx(8), fy(0), out.width * k, out.height * k);
    return true;
  }
  function drawHatch() {
    var t = evoFx.t, from = evoFx.from, to = evoFx.to;
    var ph = hatchPhase(t);
    if (ph === 'rock') { blitMon(from, fx(8), fy(0), MON, idleFrame(), false); return; }
    if (ph === 'shake') {
      // v228: just the egg shaking fast side to side (no crack, no flash).
      blitMon(from, fx(8) + hatchShakeDots() * DOT, fy(0), MON, 'idle0', false);
      return;
    }
    if (ph === 'split') {
      // DM20 eggs: the built-in "hatch" cell is only a cracked egg and hides
      // the baby. The 1997 split cell shows the shell broken open: bottom
      // half in place, the top broken into two pieces thrown up and apart,
      // the baby sitting in the bottom half. DM20 draws that from the egg's
      // own idle0 cell and the baby's own idle0 cell (no new art).
      if (isDm20EggId(from) && isDm20Device() && drawDm20HatchSplit(from, to)) return;
      // Eric's official COLOR split-shell cell when the egg has one (1997 and DM20 alike).
      var sp = window.SpriteAtlas && window.SpriteAtlas.SPRITES[from];
      if (sp && sp.frames.hatch && !framesEqual(sp.frames.hatch, sp.frames.idle0)) {
        blitMon(from, fx(8), fy(0), MON, 'hatch', false);
      } else drawHatchSplit(from, to);
      return;
    }
    blitMon(to, fx(8), fy(0), MON, idleFrame(), false);
  }
  function drawEvo() {
    lcdBg();
    var t = evoFx.t;
    if (evoIsHatch()) { drawHatch(); return; }
    if (is1997Brick()) {
      var pk = evo97Pick(t);
      if (pk.id) blitMon(pk.id, fx(8), fy(0), MON, pk.fr, false);
      return;
    }
    if (t % 2 === 0) {
      ctx.fillStyle = 'rgba(255, 248, 210, 0.45)';
      ctx.fillRect(0, 0, LCD_W, LCD_H);
    }
    var id = t < 4 ? evoFx.from : evoFx.to;
    var efr = 'idle0';
    if (id && id.indexOf && id.indexOf('egg_') === 0 && t < 4) {
      if (t > 2) efr = 'hatch';
      else if (t > 1 && id.indexOf('egg_v') === 0) efr = 'crack';
      else if (t > 1) efr = 'hatch';
      else efr = idleFrame();
    }
    else efr = idleFrame();
    if (id) blitMon(id, fx(8), fy(0), MON, efr, false);
  }

  // Official 8×8 技ドット for this species. Right-pointing art; flip when
  // the shot travels left. No published cell → the shared shot.
  // v182 (Eric t234u): every 1997 Baby I / Baby II fires the same bubble.
  // NHOKO 技ドット (16-w2.html) lists Botamon/Koromon, Punimon/Tsunomon,
  // Poyomon/Tokomon, Yuramon/Tanemon (酸性のアワ) and Zurumon/Pagumon
  // (毒性のアワ) all with the one dot w/awa.gif, which attack-dots.js keeps as
  // 'awa'. So the check is data-driven: baby1/baby2 stage in EvolutionData
  // and the official 'awa' cell, no hard-coded species list. The colour
  // device shows that bubble as the pale-blue puff below (training only;
  // babies cannot battle). attack-dots.js is unchanged.
  function isBabyBubble97(monId) {
    if (!is1997Brick() || !monId) return false;
    var D = window.EvolutionData;
    var m = D && D.MONSTERS ? D.MONSTERS[String(monId).toLowerCase()] : null;
    if (!m || (m.stage !== 'baby1' && m.stage !== 'baby2')) return false;
    var A = window.VpetAttack;
    var name = A && A.itemFor ? A.itemFor(String(monId).toLowerCase(), 'dm1997') : null;
    return name === 'atk_awa' || name === 'awa';
  }

  function attackItem(monId, variant) {
    if (isBabyBubble97(monId)) {
      glyph97('shot97Bubble');
      return 'shot97Bubble';
    }
    var A = window.VpetAttack;
    var fam = (currentDevice() && currentDevice().family) || '';
    var name = A && monId ? A.itemFor(monId, fam, variant) : null;
    // v181 (Eric t230u): on the 1997 bricks a poop attack ('un' in
    // attack-dots.js: Numemon, Sukamon, Nanimon, ...) throws the same pile
    // as the one on the ground (poop97, COLOR art, ground orientation).
    // attack-dots.js itself is unchanged.
    if ((name === 'atk_un' || name === 'un') && is1997Brick() && glyph97('poop97')) return 'poop97';
    if ((name === 'atk_un' || name === 'un') && dm20Jp() && glyph97('poop97')) return 'poop97';
    var I = items();
    if (name && I && I.ITEMS && I.ITEMS[name]) return name;
    return 'shot';
  }

  function drawShot(fromRight, u, yDot, monId, variant) {
    var start = fromRight ? fx(20) : fx(12);
    var end = fromRight ? fx(8) : fx(24);
    var px = start + (end - start) * u;
    var shotName = attackItem(monId, variant);
    blitItem(shotName, px, fy(yDot), ITEM, fromRight && shotName !== 'poop97');
    if (u > 0.55) blitItem('hit', end - 4 * DOT, fy(yDot - 2), ITEM);
  }

  /* 1997 battle, from a frame trace of the real LCD (クロモニウム
     アグモン VS ベタモン, the same source as the Ver.1 training frames).
     Banner 3 s, the Digimon blinks, "VS", then it stands on the right.
     Four rounds: your 8-dot attack steps left 4 dots every 250 ms
     (x = 8, 4, 0, -4, art stays right-pointing), the foe's attack steps
     in from the left flipped (x = -4, 0, 4, 8), then the two full-screen
     hit pictures alternate at 200 ms. The loser skips the last hit flash.
     On the fourth exchange the winner fires a second copy eight dots lower;
     the loser still fires one, so the loser's incoming flight is the
     pair. Win blinks four round suns; loss blinks the four corner marks. */
  var BATTLE97_MS = 27500; // v180: 23500 + 8 beats (4 times)
  var SUN_DOTS = ['1001001', '0101010', '0011100', '1111111', '0011100', '0101010', '1001001'];
  /* v96: 1997 system glyphs in official Digital Monster COLOR colours
     (tero0x/dmc-sprites original/dmc/v1, 24 px = 8 dots x3).
     sun97: DMC sprite 540 verbatim (Eric, v96: filled centre, official
       colours). Same 8 outer dots and ring outline as the Ver.1 manual sun.
     skull97: DMC sprite 543 (dark skull), as on the manual's medical / loss
       screens. skull97_light: DMC 544, used only on the dark hit burst.
     wave97: DMC sprite 534, the upright flush wave column (8 x 16).
     poop97: DMC sprite 533, the brown pile on the glass (cream highlight).
       Sprite 16 is the smaller menu icon; 533 is what sits on the field. */
  var GLYPHS97 = {
    shot97Bubble: {
      w: 8,
      h: 8,
      // v183 (Eric t235u): same 8 x 8 size as the official uncoloured 'awa'
      // circle, COLOR look: pale blue rim, white centre, no dark outline.
      pal: ['#00000000', '#a8d8f4ff', '#d4eefcff', '#ffffffff'],
      frames: {
        idle0: [
          '00111100',
          '01222210',
          '12332221',
          '12322221',
          '12322221',
          '12322221',
          '01222210',
          '00111100'
        ]
      },
      src: 'v183-shot-bubble'
    },
    shot97Warm: {
      w: 8,
      h: 8,
      pal: ['#00000000', '#9c2208ff', '#e85018ff', '#ffa828ff', '#fff4b8ff'],
      frames: {
        idle0: [
          '00111000',
          '01232102',
          '12343210',
          '13444323',
          '13444320',
          '12343213',
          '01232102',
          '00111000'
        ]
      },
      src: 'v1-shot-warm'
    },
    shot97Cool: {
      w: 8,
      h: 8,
      pal: ['#00000000', '#18388cff', '#2878e8ff', '#68c8ffff', '#e8fbffff'],
      frames: {
        idle0: [
          '00111000',
          '01232102',
          '12343210',
          '13444323',
          '13444320',
          '12343213',
          '01232102',
          '00111000'
        ]
      },
      src: 'v1-shot-cool'
    },
    shot97: {
      w: 8,
      h: 8,
      pal: ['#00000000', '#9c2208ff', '#e85018ff', '#ffa828ff', '#fff4b8ff'],
      frames: {
        idle0: [
          '00111000',
          '01232102',
          '12343210',
          '13444323',
          '13444320',
          '12343213',
          '01232102',
          '00111000'
        ]
      },
      src: 'v1-shot-color'
    },
    sun97: { w: 8, h: 8, pal: ['#00000000', '#ff6900ff', '#ff9a52ff', '#f7c6a5ff', '#ce5500ff'],
      frames: { idle0: ['00001000', '01000010', '00021000', '10231101', '00111400', '00044000', '01000001', '00010100'] }, src: 'dmc-color-540' },
    skull97: { w: 8, h: 8, pal: ['#00000000', '#101042ff', '#3a358cff', '#9c96e6ff', '#e6ebadff', '#191863ff', '#8c8e84ff'],
      frames: { idle0: ['00000000', '00111120', '01333112', '01445442', '01112112', '02516152', '00515120', '00202020'] }, src: 'dmc-color-543' },
    skull97_light: { w: 8, h: 8, pal: ['#00000000', '#9c9eb5ff', '#c5c2deff', '#7b7dc5ff', '#f7f7ffff', '#cecaefff', '#525573ff', '#9492c5ff', '#b5b6d6ff'],
      frames: { idle0: ['00000000', '00122330', '01444553', '02665663', '02552553', '07856583', '00858570', '00505050'] }, src: 'dmc-color-544' },
    wave97: { w: 8, h: 16, pal: ['#00000000', '#295dd6ff', '#3a8af7ff', '#def7ffff'],
      frames: { idle0: ['00123200', '01232000', '12320000', '01232000', '00123200', '01232000', '12320000', '01232000',
        '00123200', '01232000', '12320000', '01232000', '00123200', '01232000', '12320000', '01232000'] }, src: 'dmc-color-534' },
    // v179: COLOR-device photos: an 8-wide brown pile, tip left of centre,
    // two white highlights, tan stink dots that jump between two places
    // (frame A / B at 2 Hz). The pile itself does not mirror.
    // v181 (Eric t230u): the v179 base was left-right reversed; both frames
    // are now mirrored (tip right of centre, long slope to the left).
    poop97: { w: 8, h: 8, pal: ['#00000000', '#6b5931ff', '#211408ff', '#312010ff', '#ded7ceff'], frames: { idle0: ['00000001', '01000010', '10000001', '01020000', '00023000', '00224300', '02233430', '02333330'] }, src: 'dmc-color-533' },
    poop97b: { w: 8, h: 8, pal: ['#00000000', '#6b5931ff', '#211408ff', '#312010ff', '#ded7ceff'], frames: { idle0: ['10000000', '01000010', '10000001', '00020010', '00022000', '00334200', '03433220', '03333320'] }, src: 'dmc-color-578' },
    sleepZ97_a: { w: 8, h: 8, pal: ['#00000000', '#081c5aff'], frames: { idle0: ['00000000', '00000000', '00001111', '00000010', '00000100', '01101111', '00100000', '10000000'] }, src: 'dmc-color-535' },
    sleepZ97_b: { w: 8, h: 8, pal: ['#00000000', '#081c5aff'], frames: { idle0: ['00000000', '00000000', '01111100', '00001000', '00010000', '00100000', '01000000', '11111000'] }, src: 'dmc-color-536' },
    sleepZ97_dark_a: { w: 8, h: 8, pal: ['#00000000', '#3155adff'], frames: { idle0: ['00000000', '00000000', '00001111', '00000010', '00000100', '01101111', '00100000', '10000000'] }, src: 'dmc-color-537' },
    sleepZ97_dark_b: { w: 8, h: 8, pal: ['#00000000', '#3155adff'], frames: { idle0: ['00000000', '00000000', '01111100', '00001000', '00010000', '00100000', '01000000', '11111000'] }, src: 'dmc-color-538' },
    skull97_v2: { w: 8, h: 8, pal: ['#00000000', '#101042ff', '#3a358cff', '#9c96e6ff', '#e6ebadff'], frames: { idle0: ['00000000', '01011202', '01133122', '01311112', '01441442', '01111122', '00122220', '00200020'] }, src: 'dmc-color-v2-543' },
    skull97_v2_light: { w: 8, h: 8, pal: ['#00000000', '#cecaefff', '#c5c2deff', '#7b7dc5ff', '#9492c5ff', '#9c9eb5ff', '#f7f7ffff', '#525573ff'], frames: { idle0: ['00000000', '01022304', '02566134', '05611113', '02771773', '04111143', '00133330', '00400040'] }, src: 'dmc-color-v2-544' },
    meat_v2: { w: 8, h: 8, pal: ['#00000000', '#b54908ff', '#944510ff', '#bd5510ff', '#e69a6bff', '#ad4d10ff', '#733910ff', '#cec6bdff', '#7b716bff'], frames: { idle0: ['01110000', '12341000', '25334100', '62533500', '06254200', '00666788', '00000878', '00000880'] }, src: 'dmc-color-v2-526' },
    half_meat_v2: { w: 8, h: 8, pal: ['#00000000', '#b54908ff', '#e69a6bff', '#944510ff', '#ad4d10ff', '#bd5510ff', '#733910ff', '#cec6bdff', '#7b716bff'], frames: { idle0: ['01000000', '12100000', '34510000', '63455400', '06342300', '00666788', '00000878', '00000880'] }, src: 'dmc-color-v2-527' },
    small_meat_v2: { w: 8, h: 8, pal: ['#00000000', '#b54908ff', '#e69a6bff', '#944510ff', '#ad4d10ff', '#bd5510ff', '#733910ff', '#cec6bdff', '#7b716bff'], frames: { idle0: ['00000000', '08800000', '08780000', '01578000', '06347800', '00666788', '00000878', '00000880'] }, src: 'dmc-color-v2-528-remnant-v332' },
    empty_meat_v2: { w: 8, h: 8, pal: ['#00000000', '#7b716bff', '#cec6bdff'], frames: { idle0: ['00000000', '01100000', '01210000', '00121000', '00012100', '00001211', '00000121', '00000110'] }, src: 'dmc-color-v2-529' },
    pill_v2: { w: 8, h: 8, pal: ['#00000000', '#736d42ff', '#efe7bdff', '#e6db9cff', '#ded273ff', '#ceba52ff', '#a5964aff'], frames: { idle0: ['00111100', '01123310', '12313441', '13341441', '11444111', '15111161', '01555610', '00111100'] }, src: 'dmc-color-v2-530' },
    half_pill_v2: { w: 8, h: 8, pal: ['#00000000', '#736d42ff', '#efe7bdff', '#e6db9cff', '#ded273ff', '#ceba52ff', '#a5964aff'], frames: { idle0: ['00000000', '01100000', '12310000', '13341000', '11444100', '15111110', '01555610', '00111100'] }, src: 'dmc-color-v2-531' },
    small_pill_v2: { w: 8, h: 8, pal: ['#00000000', '#736d42ff', '#efe7bdff', '#e6db9cff', '#ded273ff', '#ceba52ff', '#a5964aff'], frames: { idle0: ['00000000', '00000000', '00000000', '00000000', '01110000', '14561000', '15561000', '01110000'] }, src: 'dmc-color-v2-532-remnant-v330' },
    train_v2: { w: 8, h: 16, pal: ['#00000000', '#000000ff', '#a50019ff', '#c50429ff', '#8c0019ff', '#e60429ff', '#d6556bff', '#f79aadff'], frames: { idle0: ['00001000', '00223320', '04235532', '04236772', '04235672', '04235562', '04235572', '04235562', '04235562', '04235532', '04235532', '04235532', '04235532', '04223322', '00422240', '00000000'] }, src: 'dmc-color-v2-568' },
    train_v2_broken: { w: 8, h: 16, pal: ['#00000000', '#000000ff', '#a50019ff', '#c50429ff', '#8c0019ff', '#e60429ff', '#d6556bff', '#f79aadff'], frames: { idle0: ['00001000', '00223320', '04235532', '04236772', '04235672', '04235562', '04235572', '00205062', '00000000', '00000000', '00000000', '00000000', '00000000', '00000000', '00000000', '00000000'] }, src: 'dmc-color-v2-569' },
    train_v3: { w: 8, h: 16, pal: ['#00000000', '#312810ff', '#a57d3aff', '#8c6121ff', '#735519ff'], frames: { idle0: ['11111111', '12331231', '14441441', '11111111', '12123331', '14144441', '11111111', '12331231', '14441441', '11111111', '12123331', '14144441', '11111111', '12331231', '14441441', '11111111'] }, src: 'dmc-color-v3-598' },
    train_v3_broken: { w: 8, h: 16, pal: ['#00000000', '#312810ff', '#735519ff', '#a57d3aff', '#8c6121ff'], frames: { idle0: ['00000000', '00000000', '00000000', '00000000', '00000000', '00000000', '00000000', '00000000', '00000000', '00000000', '01000000', '12100000', '11110110', '13441311', '12211221', '11111111'] }, src: 'dmc-color-v3-599' },
    train_v4: { w: 8, h: 16, pal: ['#00000000', '#524d19ff', '#ad9e42ff', '#d6c663ff', '#8c7d31ff', '#736529ff', '#ded79cff'], frames: { idle0: ['11100000', '23310000', '44111000', '51236100', '11223100', '51422100', '21544110', '63555161', '33251131', '22415121', '24146321', '45143321', '55554451', '55515511', '11154231', '11111111'] }, src: 'dmc-color-v4-583' },
    train_v4_broken: { w: 8, h: 16, pal: ['#00000000', '#524d19ff', '#736529ff', '#ad9e42ff', '#d6c663ff'], frames: { idle0: ['00000000', '00000000', '00000000', '00000000', '00000000', '00000000', '00000000', '00000000', '00000000', '00000000', '00000000', '00000000', '11110110', '23411341', '12112231', '11111111'] }, src: 'dmc-color-v4-584' },
    train_v5: { w: 8, h: 16, pal: ['#00000000', '#104d08ff', '#106908ff', '#21be10ff', '#105508ff', '#292808ff', '#4a4910ff', '#7b7519ff'], frames: { idle0: ['00011000', '00123100', '01422310', '01423210', '14222321', '14224231', '14222421', '14224241', '14222421', '14422221', '14422221', '01442210', '00567500', '00567500', '05677750', '00555500'] }, src: 'dmc-color-v5-584' },
    train_v5_broken: { w: 8, h: 16, pal: ['#00000000', '#292808ff', '#4a4910ff', '#7b7519ff'], frames: { idle0: ['00000000', '00000000', '00000000', '00000000', '00000000', '00000000', '00000000', '00000000', '00000000', '00000000', '00000000', '00110000', '00121100', '00123100', '01233310', '00111100'] }, src: 'dmc-color-v5-585' }
  };
  function registerGlyphs97() {
    var I = items();
    if (!I || !I.ITEMS) return;
    var n;
    for (n in GLYPHS97) if (!I.ITEMS[n]) I.ITEMS[n] = GLYPHS97[n];
  }
  function glyph97(name) {
    var I = items();
    if (!I || !I.ITEMS) return null;
    if (!I.ITEMS[name] && GLYPHS97[name]) I.ITEMS[name] = GLYPHS97[name];
    return I.ITEMS[name] ? name : null;
  }
  function blitGlyph97(name, col, row) {
    if (name === 'skull97' && ((is1997Brick() && backdropVersion() === 2) || (typeof dm20Jp === 'function' && dm20Jp())) && glyph97('skull97_v2')) name = 'skull97_v2';
    if (glyph97(name)) blitItem(name, fx(col), fy(row), ITEM);
  }
  function resolveShot97Key(mon) {
    var raw = mon && (mon.attr || mon.attribute || mon.type || mon.family || '');
    var s = String(raw).trim().toLowerCase();
    if (s === 'da' || s === 'data' || s === '資料' || s === '資料種') {
      return 'shot97Cool';
    }
    return 'shot97Warm';
  }
  var SUN97_COL = 24;   // 8-dot cell, right edge on column 31 like the old 7-dot sun
  var SKULL97_COL = 24, SKULL97_ROW = 1;
  var FLUSH97_MS = 30;  // 40 one-dot steps = 1.2 s sweep (real-device video)
  var FLUSH97_STEPS = 40;
  var FLUSH97_HAPPY_MS = EMO97_MS; // 4 cheers = 8 beats of 500 ms
  var LCD_LIGHT = '#e8eef0';
  function normalizeBattleResult(tag) {
    if (tag === 'win') return 'win';
    if (tag === 'loss' || tag === 'lose') return 'loss';
    return '';
  }
  function battle97Phase(ms, win, loss) {
    if (ms < 3000) return 'banner';
    if (ms < 5500) return 'intro';
    if (ms < 6500) return 'vs';
    if (ms < 7500) return 'ready';
    var rel = ms - 7500;
    var round = Math.floor(rel / 4000);
    if (round >= 4) return (win || loss) ? 'result' : 'hold';
    var u = rel - round * 4000;
    if (u < 1000) return 'shot';
    if (u < 2000) return 'incoming';
    if (u < 3000) return 'hit';
    return 'hold';
  }
  function battle97Done(ms) { return ms >= BATTLE97_MS; }
  function battle97Clock() {
    if (battleFx && typeof battleFx.ms === 'number') return battleFx.ms;
    if (battleFx && battleFx.at) return Date.now() - battleFx.at;
    return ((battleFx && battleFx.t) || 0) * 500;
  }
  function zig(x) { return [0, 1, 2, 1][x % 4]; }
  function drawBattleBanner() {
    var I = items();
    ctx.fillStyle = INK;
    for (var x = 0; x < 32; x++) {
      for (var y = 0; y < 16; y++) {
        var inBand = y >= 4 && y <= 11;
        var edge = y < 4 ? (y >= 3 - zig(x)) : (y > 11 ? (y <= 12 + zig(x + 2)) : false);
        if (!inBand && edge) ctx.fillRect(fx(x), fy(y), DOT, DOT);
      }
    }
    I.drawText(ctx, 'BATTLE', fx(0), fy(5), ITEM);
  }
  function drawHitBurst(dark) {
    // Jagged starburst over the whole glass, skull in the middle.
    for (var x = 0; x < 32; x++) {
      var top = zig(x), bot = 15 - zig(x + 2);
      for (var y = 0; y < 16; y++) {
        var inside = y >= top && y <= bot && x >= zig(y) && x <= 31 - zig(y + 2);
        var border = inside && (y === top || y === bot || x === zig(y) || x === 31 - zig(y + 2));
        if (dark ? inside : border) { ctx.fillStyle = INK; ctx.fillRect(fx(x), fy(y), DOT, DOT); }
      }
    }
    // v96: DMC skulls (light 544 on the dark burst, dark 543 on the light one).
    if (glyph97('skull97') && glyph97('skull97_light')) {
      var sk2 = ((is1997Brick() && backdropVersion() === 2) || dm20Jp()) && glyph97('skull97_v2');
      blitItem(dark ? (sk2 ? 'skull97_v2_light' : 'skull97_light') : (sk2 ? 'skull97_v2' : 'skull97'), fx(12), fy(4), ITEM);
      return;
    }
    var sk = items() && items().ITEMS && items().ITEMS.skull;
    var rows = sk && sk.frames && sk.frames.idle0;
    if (rows) {
      // Skull silhouette with its eye holes: light on the dark burst,
      // LCD ink on the light one.
      ctx.fillStyle = dark ? LCD_LIGHT : INK;
      for (var r = 0; r < rows.length; r++) {
        for (var c = 0; c < rows[r].length; c++) {
          if (rows[r].charAt(c) !== '0') ctx.fillRect(fx(12 + c), fy(4 + r), DOT, DOT);
        }
      }
    } else {
      blitItem('skull', fx(12), fy(4), ITEM);
    }
  }
  var BATTLE_BANNER_97 = [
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
  function drawBattle1997(fxOverride) {
    var fxData = fxOverride || battleFx;
    var self = state && state.mon;
    var foe = fxData && fxData.foe;
    var ms = (fxData && typeof fxData.ms === 'number') ? fxData.ms
      : (fxData && fxData.at) ? (Date.now() - fxData.at)
      : (((fxData && fxData.t) || 0) * 500);
    var res = normalizeBattleResult(fxData.result);
    var win = res === 'win';
    var loss = res === 'loss';
    var ph = battle97Phase(ms, win, loss);
    var vs = [
      '................................',
      '.........####..#...#..#.........',
      '........#....#.#..#...#.........',
      '........#....#.#.#....#.........',
      '........#....#.###....#.........',
      '........#....#.#..#...#.........',
      '........#....#.#...#............',
      '.........####..#...#..#.........',
      '................................',
      '................................',
      '................................',
      '................................',
      '................................',
      '................................',
      '................................',
      '................................'
    ];
    var burstA = [
      '...#.......#...#......#..#....##',
      '...##.....##..###..#.##.###.####',
      '...###.#.###.###################',
      '###############################.',
      '.##############################.',
      '..############.....###########..',
      '...##########.#####.###########.',
      '..###########...#...############',
      '.############.#####.###########.',
      '#############..#.#..##########..',
      '#.############.....###########..',
      '...###########.#.#.############.',
      '..#############################.',
      '..#######.###########.#####.####',
      '.####..##..###.##.##...###...###',
      '.##.....#...#.....#.....#.....##'
    ];
    var burstB = [
      '...#.......#...#......#..#....##',
      '...##.....##..#.#..#.##.#.#.##.#',
      '...#.#.#.#.#.#...##.#.##..##...#',
      '###...#.#..##.........#...#...#.',
      '.#............#####...........#.',
      '..#..........#######.........#..',
      '...#.........#..#..#..........#.',
      '..#..........#######...........',
      '.#...........###.###..........#.',
      '#.............#####..........#..',
      '###...........#.#.#..........#..',
      '...#..........................#.',
      '..#...#..#...........#.....#..#.',
      '..#..##.#.#...#..#..#.#...#.#..#',
      '.#.##..##..#.#.##.##...#.#...#.#',
      '.##.....#...#.....#.....#.....##'
    ];
    function shotAt(name, col, y, flip) {
      if (name === 'poop97') flip = false; // v181: the pile keeps its ground orientation
      ctx.save();
      ctx.beginPath();
      ctx.rect(fx(0), fy(0), 32 * DOT, 16 * DOT);
      ctx.clip();
      blitItem(name, fx(col), fy(y), ITEM, flip);
      ctx.restore();
    }
    function isRoundDodged(r) {
      // 第 4 回合（r === 3）若判定為輸，必須命中且不可閃避
      if (r === 3 && loss && !win) return false;
      if (Array.isArray(fxData.dodged) && typeof fxData.dodged[r] === 'boolean') {
        return fxData.dodged[r];
      }
      if (Array.isArray(fxData.hits) && typeof fxData.hits[r] === 'boolean') {
        return fxData.hits[r] === false;
      }
      return false;
    }
    function hasDodgeFrame(monId, frameName) {
      var sp = window.SpriteAtlas && window.SpriteAtlas.SPRITES && window.SpriteAtlas.SPRITES[monId];
      if (sp && sp.frames && sp.frames[frameName]) return true;
      var US = window.UserSprites;
      var fam = (currentDevice && currentDevice().family) || 'dm1997';
      return !!(US && US.getExact && US.getExact(fam, monId, frameName));
    }

    function resolveDodgePose(monId, buMs) {
      if (hasDodgeFrame(monId, 'back')) return { frame: 'back', flip: false };
      if (hasDodgeFrame(monId, 'dodge')) return { frame: 'dodge', flip: false };
      var step = Math.floor(buMs / 250) % 2;
      return { frame: step === 0 ? 'idle0' : 'idle1', flip: true };
    }
    if (ph === 'banner') { drawDots(BATTLE_BANNER_97, 0, 0); return; }
    if (ph === 'vs') { drawDots(vs, 0, 0); return; }
    if (ph === 'hit') {
      var hitRound = Math.floor((ms - 7500) / 4000);
      var forcedRound4Hit = (hitRound === 3 && loss && !win);
      var bu = (ms - 7500) % 4000 - 2000;
      if (!forcedRound4Hit && isRoundDodged(hitRound)) {
        var pose = resolveDodgePose(self, bu);
        blitMon(self, fx(16), fy(0), MON, pose.frame, pose.flip);
        return;
      }
      drawDots((Math.floor(bu / 200) % 2) === 0 ? burstA : burstB, 0, 0);
      if (!win && glyph97('skull97') && glyph97('skull97_light')) {
        var darkBurst = ((Math.floor(bu / 200) % 2) === 1);
        var sk2b = is1997Brick() && backdropVersion() === 2 && glyph97('skull97_v2');
        blitItem(darkBurst ? (sk2b ? 'skull97_v2_light' : 'skull97_light') : (sk2b ? 'skull97_v2' : 'skull97'), fx(12), fy(4), ITEM);
      }
      return;
    }
    if (ph === 'intro') {
      var blink = Math.floor((ms - 3000) / 500) % 2;
      blitMon(self, fx(8), fy(0), MON, blink ? 'angry' : 'idle0', false);
      return;
    }
    if (ph === 'result') {
      var resElapsed = Math.max(0, ms - 23500);
      var resBeat = Math.floor(resElapsed / 500);
      // v180: 8 beats (23500 → 27500 ms) = exactly 4 times; emotion on 0, 2, 4, 6.
      var inResWindow = resBeat < EMO97_BEATS;
      var on = inResWindow && ((resBeat % 2) === 0);
      var resFrame = win
        ? (on ? 'happy' : 'idle0')
        : (on ? 'angry' : 'idle0');
      blitMon(self, fx(8), fy(0), MON, resFrame, false);
      if (win) {
        if (on) {
          var corners = [
            [0, 0],
            [24, 0],
            [0, 8],
            [24, 8]
          ];
          for (var ci = 0; ci < corners.length; ci++) {
            blitGlyph97('sun97', corners[ci][0], corners[ci][1]);
          }
        }
      } else if (on) {
        // v176: back to the original loss screen (Ver.1 / Ver.2 manuals, real
        // device): the DMC dark skull in all four corners, blinking with the
        // beat, 4 times (v180). The training-fail cross is not used here.
        blitGlyph97('skull97', 0, 0);
        blitGlyph97('skull97', SKULL97_COL, 0);
        blitGlyph97('skull97', 0, 8);
        blitGlyph97('skull97', SKULL97_COL, 8);
      }
      return;
    }
    if (ph === 'hold' && ms >= 23500) {
      blitMon(self, fx(8), fy(0), MON, 'idle0', false);
      return;
    }
    var round = 0;
    var progress = 0;
    if (ph === 'shot' || ph === 'incoming') {
      var rel = (ms - 7500) % 4000;
      var localMs = ph === 'shot' ? rel : rel - 1000;
      progress = Math.max(0, Math.min(1, localMs / 1000));
      round = Math.floor((ms - 7500) / 4000);
    }

    var selfFr = (ph === 'shot') ? 'attack' : 'idle0';
    blitMon(self, fx(16), fy(0), MON, selfFr, false);

    var isRound4 = (round === 3);
    var outCol = shotDot97(8 - progress * 12, 8, -4);   // v181: whole-dot steps
    var inCol = shotDot97(-4 + progress * 12, -4, 8);

    if (ph === 'shot') {
      var selfAtk = attackItem(self);
      var selfRow0 = 0; // v183: 8 x 8 bubble, no nudge (= SHOT97_ROW)
      shotAt(selfAtk, outCol, selfRow0, false);
      if (isRound4 && win && !loss) {
        shotAt(selfAtk, outCol, selfRow0 + 8, false);
      }
    }
    if (ph === 'incoming') {
      var foeAtk = attackItem(foe);
      var foeRow0 = 0; // = SHOT97_ROW
      shotAt(foeAtk, inCol, foeRow0, true);
      if (isRound4 && loss && !win) {
        shotAt(foeAtk, inCol, foeRow0 + 8, true);
      }
    }
  }

  var linkCountdownShown = null;
  var linkFightStarted = false;
  var linkStartTimer = null;
  var linkStartGuard = 0;
  var linkBattleDone = false;
  var linkEndPending = false;
  var linkEndPose = null;
  var linkEndTimer = null;
  var linkEnded = false;
  var linkResultWon = null;
  var cpuBattleCloseAt = 0;

  function clearLinkEndTimer() {
    if (linkEndTimer) {
      clearTimeout(linkEndTimer);
      linkEndTimer = null;
    }
  }


  function resetLinkState() {
    linkCountdownShown = null;
    linkFightStarted = false;
    linkBattleDone = false;
    linkEndPending = false;
    linkEndPose = null;
    linkEnded = false;
    linkResultWon = null;
    cpuBattleCloseAt = 0;
    if (linkEndTimer) {
      clearTimeout(linkEndTimer);
      linkEndTimer = null;
    }
    if (linkStartTimer) {
      clearTimeout(linkStartTimer);
      linkStartTimer = null;
    }
    linkStartGuard = 0;
  }

  function cleanupLinkSession() {
    var wasLinkView = (view === 'link' || view === 'linkWait');
    var shouldMarkLeft = (view === 'link') && !linkEnded && !linkEndPending && !linkBattleDone;
    resetLinkState();
    if (wasLinkView && window.LinkRoom && typeof window.LinkRoom.close === 'function') {
      window.LinkRoom.close(shouldMarkLeft);
    }
    if (dm20CopyWait && dm20CopyWait.on) {
      dm20CopyWait.on = false;
      dm20CopyWait.pending = null;
      if (window.LinkRoom && typeof window.LinkRoom.closeCopy === 'function') window.LinkRoom.closeCopy();
    }
  }

  
  function finishLinkToPlay(won) {
    if (linkBattleDone) return;
    linkBattleDone = true;
    clearLinkEndTimer();
    var res = (won !== undefined && won !== null) ? !!won : !!linkResultWon;
    var targetState = state;
    var lv = (window.LinkRoom && typeof window.LinkRoom.view === 'function') ? window.LinkRoom.view() : null;
    var sess = (typeof dm20LinkSession !== 'undefined') ? dm20LinkSession : null;
    if (typeof dm20LinkSession !== 'undefined') dm20LinkSession = null;
    if (typeof dm20NoteLinkFoe === 'function') dm20NoteLinkFoe(targetState);
    resetLinkState();
    var isDm20Link = (typeof currentDevice === 'function' && currentDevice() && currentDevice().family === 'dm20');
    var jogressReady = false;
    if (targetState && window.Engine) {
      if (isDm20Link && typeof window.Engine.dm20LinkFinish === 'function') {
        var linkMode = (lv && lv.mode) || (sess && sess.mode) || 'single';
        var linkPartner = (linkMode === 'tag' && sess && sess.partner) ? sess.partner : null;
        var lf = window.Engine.dm20LinkFinish(targetState, linkMode, res ? 'win' : 'loss', linkPartner);
        if (lf && lf.jogress && typeof dm20JogressPending !== 'undefined') {
          dm20JogressPending = lf.jogress;
          jogressReady = true;
        }
        if (typeof dm20DualOn === 'function' && dm20DualOn() && typeof window.Engine.dm20ApplyView === 'function') {
          window.Engine.dm20ApplyView(targetState);
        }
      } else if (typeof window.Engine.recordBattle === 'function') {
        window.Engine.recordBattle(targetState, res ? 'win' : 'loss');
      }
    }
    state = targetState;
    persist();
    if (window.LinkRoom && typeof window.LinkRoom.close === 'function') {
      window.LinkRoom.close(false);
    }
    linkWaitMsg = 'WAIT...';
    view = 'play';
    // v187 (Eric t242): the fight's end used to clear the icon here. On the
    // 1997 brick the cursor IS the mode (ROM: BATTLE = mode 5, the fight is
    // its sub-step), so BATTLE stays lit and the 60 s idle count starts now.
    if (is1997Brick()) battleOverToPlay();
    else sel = -1;
    if (jogressReady && typeof dm20ColoAfterFight === 'function') {
      dm20ColoAfterFight();
    }
  }

  function endLinkFight(won) {
    if (linkBattleDone) return;
    if (won !== undefined && won !== null) {
      linkResultWon = (won === true || won === 'win');
    }
    if (linkEnded) return;
    linkEnded = true;
    var v = (window.LinkRoom && window.LinkRoom.view) ? window.LinkRoom.view() : null;
    var curMs = (v && typeof v.ms === 'number') ? v.ms : BATTLE97_MS;
    // v180: let the whole result window play (23500 ms + 8 beats = 27500 ms,
    // beat 6, the last emotion, ends at 27000), plus 200 ms of margin → 27700 ms.
    var targetEndMs = Math.max(BATTLE97_MS, 23500 + EMO97_MS + 200);
    var remainMs = Math.max(1200, targetEndMs - curMs);
    clearLinkEndTimer();
    linkEndPending = true;
    linkEndTimer = setTimeout(function () {
      finishLinkToPlay(linkResultWon);
    }, remainMs);
  }

  
  function drawLinkBattle() {
    if (linkBattleDone) return;
    if (window.LinkRoom && typeof window.LinkRoom.animTick === 'function') {
      window.LinkRoom.animTick();
    }
    var v = (window.LinkRoom && window.LinkRoom.view) ? window.LinkRoom.view() : null;
    if (!v) {
      if (linkEnded) {
        finishLinkToPlay(!!linkResultWon);
        return;
      }
      lcdBg();
      drawDots(BATTLE_BANNER_97, 0, 0);
      return;
    }

    if (v.outcomeReady && v.done && !linkEnded) {
      endLinkFight(!!v.won);
    }

    if (v.outcomeReady && v.phase === 'end') {
      linkEndPose = v.won ? 'win' : 'lose';
    }

    var effectiveWon = linkEnded ? !!linkResultWon : !!v.won;
    var hasDecidedResult = !!(v.outcomeReady || linkEnded || v.done);
    var isKnownLoss = hasDecidedResult && !effectiveWon;
    var syncHits = Array.isArray(v.hits) ? v.hits.slice(0, 4) : [false, false, false, false];
    while (syncHits.length < 4) syncHits.push(false);
    if (isKnownLoss) {
      syncHits[3] = true;
    }
    var syncDodged = syncHits.map(function (h, idx) {
      if (idx === 3 && isKnownLoss) return false;
      return h === false;
    });

    var linkFx = {
      t: Math.floor((v.ms || 0) / 500),
      ms: v.ms || 0,
      foe: v.oppSpecies || (battleFx && battleFx.foe) || 'gabumon',
      result: (v.outcomeReady || linkEnded || v.done) ? (effectiveWon ? 'win' : 'loss') : '',
      hits: syncHits,
      dodged: syncDodged,
      active: true
    };

    lcdBg();
    drawBattle1997(linkFx);

    if (v.outcomeReady && v.phase === 'end' && (v.ms || 0) >= 23500 + EMO97_MS) {
      finishLinkToPlay(effectiveWon);
    }
  }

  function startLinkWait(opts) {
    if (!state || state.dead) return;
    if (view === 'evo' || view === 'battle' || view === 'link' || view === 'linkWait' || view === 'dying') return;
    if (dm20Asleep()) return;
    disturb('battle');
    if (!window.Engine.canBattle(state)) { view = 'play'; playPose('refuse', 2000); return; }
    if (!window.LinkRoom || !window.LinkRoom.configured()) { view = 'play'; playPose('refuse', 2000); return; }
    var isDm20Dev = !!(currentDevice() && currentDevice().family === 'dm20');
    var linkMode;
    if (opts && (opts.mode === 'single' || opts.mode === 'tag' || opts.mode === 'other')) {
      linkMode = opts.mode;
    } else if (is1997Brick()) {
      linkMode = 'other';
    } else if (dm20LinkSession && (dm20LinkSession.mode === 'single' || dm20LinkSession.mode === 'tag' || dm20LinkSession.mode === 'other')) {
      linkMode = dm20LinkSession.mode;
    } else if (isDm20Dev && (dm20ConnMode === 'tag' || dm20ConnMode === 'other')) {
      linkMode = dm20ConnMode;
    } else {
      linkMode = 'single';
    }
    var linkPartner = (linkMode === 'tag')
      ? ((opts && opts.partner) || (dm20LinkSession && dm20LinkSession.partner) || dm20ConnPartner || null)
      : null;
    if (isDm20Dev) {
      dm20LinkSession = {
        mode: linkMode,
        fighterIdx: (opts && typeof opts.fighterIdx === 'number') ? opts.fighterIdx
          : ((dm20LinkSession && typeof dm20LinkSession.fighterIdx === 'number') ? dm20LinkSession.fighterIdx : dm20ConnFighter),
        partner: linkPartner
      };
    } else {
      dm20LinkSession = null;
    }
    resetLinkState();
    linkWaitMsg = 'WAIT...';
    view = 'linkWait';
    window.LinkRoom.open({
      code: lobbyCode(),
      mode: linkMode,
      card: function () { return linkCard({ mode: linkMode, partner: linkPartner }); },
      onStatus: function (text) {
        if (text && text.indexOf('連不到') >= 0) linkWaitMsg = 'ERR';
        else linkWaitMsg = 'WAIT...';
      },
      onFight: beginLinkFight,
      onResult: endLinkFight
    });
  }
  
  function cancelLinkWait() {
    if (window.LinkRoom) window.LinkRoom.close(false);
    dm20LinkSession = null;
    if (dm20DualOn() && window.Engine && typeof window.Engine.dm20ApplyView === 'function') {
      window.Engine.dm20ApplyView(state);
    }
    linkWaitMsg = 'WAIT...';
    view = 'play';
    sel = -1;
  }

  function handleLinkBackgrounded() {
    if (view === 'linkCopyWait') {
      cancelCopyWait();
      return;
    }
    if (view === 'linkWait') {
      cancelLinkWait();
      return;
    }
    if (view === 'link') {
      var shouldMarkLeft = !linkEnded && !linkEndPending && !linkBattleDone;
      dm20LinkSession = null;
      resetLinkState();
      if (window.LinkRoom && typeof window.LinkRoom.close === 'function') {
        window.LinkRoom.close(shouldMarkLeft);
      }
      if (dm20DualOn() && window.Engine && typeof window.Engine.dm20ApplyView === 'function') {
        window.Engine.dm20ApplyView(state);
      }
      view = 'play';
      sel = -1;
    }
  }

  function drawLinkWait() {
    lcdBg();
    var I = items();
    if (linkWaitMsg === 'ERR') {
      if (dm20Jp() && kanaApi()) { kanaApi().drawKana(ctx, 'エラー', fx(8), fy(4), ITEM); return; }
      if (I && I.drawText) I.drawText(ctx, 'ERROR', fx(4), fy(5), ITEM);
      return;
    }
    if (is1997Brick()) {
      drawDots(BATTLE_BANNER_97, 0, 0);
      return;
    }
    if (!is1997Brick()) {
      drawDots(dm20Ui() ? dm20Ui().BATTLE_BANNER : [], 0, 0);
      return;
    }
  }

  function drawBattleFx() {
    lcdBg();
    if (is1997Brick()) { drawBattle1997(); return; }
    if (currentDevice().family === 'dm20' && battleFx.log) { if (dm20Ui()) dm20Ui().drawBattle(dm20Host()); return; }
    var self = state && state.mon;
    var t = battleFx.t;
    var selfFr = 'idle0', foeFr = 'idle0';
    if (t < 2) { selfFr = idleFrame(); foeFr = idleFrame(); }
    else if (t < 5) {
      if (battleFx.result === 'win') { selfFr = 'attack'; foeFr = 'hurt'; }
      else { selfFr = 'hurt'; foeFr = 'attack'; }
    } else {
      var hop = (animTick() % 2) === 1;
      if (battleFx.result === 'win') { selfFr = hop ? 'happy' : 'idle0'; foeFr = hop ? 'hurt' : 'idle0'; }
      else { selfFr = hop ? 'hurt' : 'idle0'; foeFr = hop ? 'happy' : 'idle0'; }
    }
    blitMon(self, fx(0), fy(0), MON, selfFr, true);
    blitMon(battleFx.foe, fx(16), fy(0), MON, foeFr, false);
    if (t >= 2 && t < 5) {
      var goingRight = battleFx.result === 'win';
      drawShot(!goingRight, (t - 2) / 3, 4, goingRight ? self : battleFx.foe);
    }
    if (battleFx.shots && battleFx.shots.length && t >= 1) {
      var I2 = items();
      var si = Math.min(battleFx.shots.length - 1, Math.floor((t - 1) / 2));
      if (I2 && I2.drawNumber) I2.drawNumber(ctx, battleFx.shots[si], fx(12), fy(9), ITEM, 0);
    }
  }

  function drawGrave() {
    lcdBg();
    if (is1997Brick() && state) {
      // v36: Bandai Ver.1 manual (デジモンの最期): the grave appears with the
      // Digimon's survival record shown as a number (its age).
      // v228 (Eric t334u item 5): Flush on the grave washes the whole screen
      // (grave + age) left with the wave, like a live pet's flush.
      var gs = flushAnim.on ? grave97FlushShift() : 0;
      ctx.save();
      ctx.beginPath();
      ctx.rect(fx(0), fy(0), FW * DOT, FH * DOT);
      ctx.clip();
      blitItem('grave', fx(2 - gs), fy(0), ITEM);
      var I = items();
      var age = 0;
      try { age = window.Engine.status(state).age || 0; } catch (eA) { age = state.age || 0; }
      if (29 - gs >= 0) drawRightNumber(I, age, 29 - gs, 5);
      ctx.restore();
      if (flushAnim.on) drawFlushSweep97();
      return;
    }
    blitItem('grave', fx(8), fy(0), ITEM);
  }

  /* DM20 (Ver.20th) UI lives in js/devices/dm20/ui.js (root.Dm20UI). It
     reaches the shared LCD / state helpers through this host; the getters
     are live because state / train / charge / battleFx are reassigned here. */
  function dm20Ui() { return window.Dm20UI || null; }
  var dm20HostObj = null;
  function dm20Host() {
    if (dm20HostObj) return dm20HostObj;
    dm20HostObj = {
      get ctx() { return ctx; },
      get DOT() { return DOT; },
      get ITEM() { return ITEM; },
      get MON() { return MON; },
      get INK() { return INK; },
      get PAPER() { return PAPER; },
      get EMO20_MS() { return EMO20_MS; },
      get state() { return state; },
      get train() { return train; },
      get charge() { return charge; },
      get battleFx() { return battleFx; },
      get view() { return view; },
      get linkEnded() { return linkEnded; },
      get linkResultWon() { return linkResultWon; },
      get linkBattleDone() { return linkBattleDone; },
      get colo() { return dm20Colo; },
      coloDone: function (res) { return dm20ColoDone(res); },
      setTrain: function (v) { train = v; },
      setCharge: function (v) { charge = v; },
      setBattleFx: function (v) { battleFx = v; },
      setView: function (v) { view = v; },
      setLinkEndPose: function (v) { linkEndPose = v; },
      fx: fx, fy: fy, blitMon: blitMon, blitItem: blitItem, monTopGapDots: monTopGapDots,
      blitShield97: blitShield97, blitResultMon: blitResultMon, blitSun97: blitSun97,
      items: items, animTick: animTick,
      drawBang: drawBang, drawPowerBar: drawPowerBar, drawShot: drawShot,
      lcdBg: lcdBg, drawDots: drawDots,
      drawV25Target: drawV25Target, drawV25Bar14: drawV25Bar14,
      drawPowerHeader: function () { drawDots(POWER97_ROWS, 0, 1); },
      drawTrainLoseBeats97: drawTrainLoseBeats97,
      get EMO97_BEAT_MS() { return EMO97_BEAT_MS; },
      get EMO97_BEATS() { return EMO97_BEATS; },
      battle97Phase: battle97Phase, drawBattle1997: drawBattle1997,
      attackItem: attackItem, shotDot97: shotDot97, drawHitBurst: drawHitBurst,
      endLinkFight: endLinkFight, finishLinkToPlay: finishLinkToPlay,
      nextTrainGen: nextTrainGen, persist: persist,
      scheduleTrainResultPose: scheduleTrainResultPose,
      hideAllOverlays: hideAllOverlays,
      cpuBattle: cpuBattle
    };
    return dm20HostObj;
  }

  function penHost() {
    return {
      ctx: ctx,
      state: state,
      view: view,
      profile: currentDevice(),
      setView: function (v) { view = v; },
      getSel: function () { return sel; },
      setSel: function (v) { sel = v; },
      fx: fx, fy: fy, blitItem: blitItem, blitMon: blitMon,
      items: items, animTick: animTick,
      PAPER: PAPER, NIGHT: NIGHT, INK: INK,
      DOT: DOT, ITEM: ITEM, OX: OX, OY: OY, FW: FW, FH: FH,
      LCD_W: LCD_W, LCD_H: LCD_H, MON: MON, ANIM_MS: ANIM_MS,
      walk: walk, eatAnim: eatAnim, eatFoodSprite: eatFoodSprite, poseFx: poseFx, evoFx: evoFx,
      shotMode: shotMode,
      persist: persist,
      applyShell: applyShell,
      playPose: playPose,
      toast: toast,
      isSoundOn: function () { return soundEnabled(); },
      setSoundOn: function (on) {
        soundOn = !!on;
        if (state) state.soundMuted = !on;
        try { localStorage.setItem('digivice-sound', soundOn ? '1' : '0'); } catch (e) {}
        updateSoundBtn();
      },
      openJogressOverlay: function () {
        if (typeof fillJogress === 'function') fillJogress();
      },
      startFlush: function (n) {
        flushAnim = { on: true, t: 0, n: n || 1, off: 0 };
        flushLastAt = 0;
      },
      returnToFoodSoon: function (ms) {
        setTimeout(function () {
          if (view === 'play' || view === 'food') {
            view = 'food';
            var fi = selectable().indexOf('FEED');
            if (fi >= 0) sel = fi;
          }
        }, ms || 1100);
      }
    };
  }

  function draw() {
    if (!ctx) return;
    syncLcdBox();
    ctx.imageSmoothingEnabled = false;
    if (view === 'link') {
      var linkV = (window.LinkRoom && typeof window.LinkRoom.view === 'function') ? window.LinkRoom.view() : null;
      var isOtherLink = !!((linkV && linkV.mode === 'other') || (!linkV && dm20LinkSession && dm20LinkSession.mode === 'other'));
      if (is1997Brick() || isOtherLink) {
        drawLinkBattle();
      } else {
        if (dm20Ui()) dm20Ui().drawLinkBattle(dm20Host());
      }
      updateIcons();
      return;
    }
    if (view === 'linkWait') { drawLinkWait(); updateIcons(); return; }
    if (view === 'linkCopyWait') { drawDm20CopyWait(); updateIcons(); return; }
    if (typeof isDmgz === 'function' && isDmgz() && window.DmgzUI) {
      updateScreen97();
      window.DmgzUI.draw(penHost());
      updateIcons();
      return;
    }
    if (isDigivice() && window.Dv1999UI) {
      window.Dv1999UI.draw(penHost());
      updateIcons();
      return;
    }
    if (isPen20() && window.Pen20UI) {
      window.Pen20UI.draw(penHost());
      updateIcons();
      return;
    }
    if (isPendulum() && window.PendulumUI) {
      window.PendulumUI.draw(penHost());
      updateIcons();
      return;
    }
    if (view === 'clock') drawClock();
    else if (view === 'status') drawStatus();
    else if (view === 'food') drawFoodMenu();
    else if (view === 'battleMenu') drawBattleMenu();
    else if (view === 'lightMenu') drawLightMenu();
    else if (view === 'dm20Album') drawDm20Album();
    else if (view === 'dm20Colo') drawDm20Colo();
    else if (view === 'dm20Connect') drawDm20Connect();
    else if (view === 'dm20EggPick') drawDm20EggPick();
    else if (view === 'album' || view === 'albumView') drawAlbumMenu();
    else if (view === 'albumRecord') drawAlbumRecord();
    else if (view === 'connect') drawConnectMenu();
    else if (view === 'train') drawTrain();
    else if (view === 'charge') { if (dm20Ui()) dm20Ui().drawCharge(dm20Host()); }
    else if (view === 'evo') drawEvo();
    else if (view === 'battle') drawBattleFx();
    else if (view === 'grave') drawGrave();
    else if (dm20Scroll && dm20Scroll.on && dm20Scroll.fromView && dm20Scroll.toView && state) {
      var scEl = performance.now() - (dm20Scroll.started || 0);
      var scDur = dm20Scroll.dur || 640;
      if (scEl >= scDur) {
        dm20Scroll.on = false;
        drawPlay();
      } else {
        // v305: real DM20 hardware C-scroll keeps LCD backdrop & grid stationary and
        // pans the shared world cleanly without duplicating pets or the "?" egg:
        // - 1 pet (left <-> right ? egg/grave): single 16-dot pan (egg slides x=24 <-> x=8).
        // - 2 pets (left -> both -> right): single 16-dot pan across the 64-dot dual world.
        // - 2 pets wrap (right -> left): 32-dot wrap pan.
        var EScroll = window.Engine;
        var hasTwoSc = !!(EScroll && EScroll.dm20HasTwo && EScroll.dm20HasTwo(state));
        var fv = dm20Scroll.fromView, tv = dm20Scroll.toView;
        var savedView = state.activeView;
        lcdBg();
        ctx.save();
        ctx.beginPath(); ctx.rect(fx(0), fy(0), FW * DOT, FH * DOT); ctx.clip();
        suppressLcdBg = true;
        try {
          if (!hasTwoSc && ((fv === 'left' && tv === 'right') || (fv === 'right' && tv === 'left'))) {
            // v306: With 0 poop the "?" egg peeks at x=24 so a 16-dot pan slides it 24 <-> 8.
            // With poop present (no peek egg), pan 32 dots so pet0 AND poop translate together
            // by -cam off the left edge while the "?" egg / grave enters cleanly from the right.
            var pColsSc = poopCols();
            var p0s = EScroll && EScroll.dm20Pet ? EScroll.dm20Pet(state, 0) : state;
            var s1s = state.slots && state.slots[1];
            var p0Col = (p0s && p0s.sleeping) ? dm20MonCol(8) : Math.min(walk.x, walkMaxX(), pColsSc > 0 ? walkMaxX() : 8);
            var p0Fr = p0s ? dm20PetFrame(p0s) : idleFrame();
            var p0Flip = (!p0s || (!p0s.sleeping && !p0s.injured)) ? (walk.dir > 0) : false;
            var cam, eggWorldX;
            if (pColsSc > 0) {
              var step16 = Math.min(15, Math.max(1, Math.floor((scEl / scDur) * 16)));
              cam = (fv === 'left') ? (step16 * 2) : (32 - step16 * 2);
              eggWorldX = 40;
            } else {
              var step8 = Math.min(7, Math.max(1, Math.floor((scEl / scDur) * 8)));
              cam = (fv === 'left') ? (step8 * 2) : (16 - step8 * 2);
              eggWorldX = 24;
            }
            if (p0s && p0s.mon) blitMon(p0s.mon, fx(p0Col - cam), fy(0), MON, p0Fr, p0Flip);
            if (pColsSc > 0) {
              ctx.save(); ctx.translate(-cam * DOT, 0); drawPoop(); ctx.restore();
            }
            if (s1s && s1s.dead) blitItem('grave', fx(eggWorldX - cam), fy(0), ITEM);
            else drawDm20QuestionEgg(eggWorldX - cam);
          } else if (hasTwoSc && ((fv === 'left' && tv === 'both') || (fv === 'both' && tv === 'right'))) {
            // 64-dot dual-room 16-dot pan: cam 0 -> 16 (left->both) or 16 -> 32 (both->right).
            // Left pet sits in left room (world x0w in [8..16]), right pet in right room (world x1w in [32..40]).
            var step8b = Math.min(7, Math.max(1, Math.floor((scEl / scDur) * 8)));
            var camB = (fv === 'left' ? 0 : 16) + step8b * 2;
            var dp0 = EScroll.dm20Pet(state, 0), dp1 = EScroll.dm20Pet(state, 1);
            var x0w = Math.max(8, Math.min(16, 16 + (walkDual[0] ? walkDual[0].x : 0)));
            var x1w = Math.max(32, Math.min(40, 16 + (walkDual[1] ? walkDual[1].x : 16)));
            var leftPileSc = FW - poopCols() * 8;
            ctx.save(); ctx.beginPath(); ctx.rect(fx(0), fy(0), leftPileSc * DOT, FH * DOT); ctx.clip();
            if (dp0 && dp0.mon) blitMon(dp0.mon, fx(x0w - camB), fy(0), MON, dm20PetFrame(dp0, 0), !dp0.sleeping && !dp0.injured && walkDual[0].dir > 0);
            if (dp1 && dp1.mon) blitMon(dp1.mon, fx(x1w - camB), fy(0), MON, dm20PetFrame(dp1, 1), !dp1.sleeping && !dp1.injured && walkDual[1].dir > 0);
            ctx.restore();
            drawPoop();
          } else if (hasTwoSc && fv === 'right' && tv === 'left') {
            // v307: Dual-pet wraparound (right -> left) matches left->both->right:
            // keep the shared poop wall fixed on the right and pan only the pet area [0, leftPileWrap).
            var leftPileWrap = FW - poopCols() * 8;
            var wrapU = Math.min(0.99, Math.max(0.06, scEl / scDur));
            var wp0 = EScroll.dm20Pet(state, 0), wp1 = EScroll.dm20Pet(state, 1);
            var p1Base = (wp1 && wp1.sleeping) ? dm20MonCol(8) : dm20MonCol(walk.x);
            var p0Base = (wp0 && wp0.sleeping) ? dm20MonCol(8) : dm20MonCol(walk.x);
            var xOut = p1Base - Math.round((wrapU * (p1Base + 16)) / 2) * 2;
            var xIn = leftPileWrap - Math.round((wrapU * (leftPileWrap - p0Base)) / 2) * 2;
            var wFlip1 = !!(wp1 && !wp1.sleeping && !wp1.injured && walk.dir > 0);
            var wFlip0 = !!(wp0 && !wp0.sleeping && !wp0.injured && walk.dir > 0);
            ctx.save(); ctx.beginPath(); ctx.rect(fx(0), fy(0), leftPileWrap * DOT, FH * DOT); ctx.clip();
            if (wp1 && wp1.mon) blitMon(wp1.mon, fx(xOut), fy(0), MON, dm20PetFrame(wp1, 1), wFlip1);
            if (wp0 && wp0.mon) blitMon(wp0.mon, fx(xIn), fy(0), MON, dm20PetFrame(wp0, 0), wFlip0);
            ctx.restore();
            drawPoop();
          } else {
            var stepIdx = Math.min(15, Math.max(1, Math.floor((scEl / scDur) * 16)));
            var shDots = stepIdx * 2;
            state.activeView = fv;
            if (EScroll && EScroll.dm20ApplyView) EScroll.dm20ApplyView(state);
            ctx.save(); ctx.translate(-shDots * DOT, 0); drawPlay(); ctx.restore();
            state.activeView = tv;
            if (EScroll && EScroll.dm20ApplyView) EScroll.dm20ApplyView(state);
            ctx.save(); ctx.translate((FW - shDots) * DOT, 0); drawPlay(); ctx.restore();
          }
        } finally {
          suppressLcdBg = false;
          state.activeView = savedView;
          if (EScroll && EScroll.dm20ApplyView) EScroll.dm20ApplyView(state);
          ctx.restore();
        }
      }
    } else drawPlay();
    updateIcons();
  }

  function updateIcons() {
    var current = (view === 'play' || view === 'clock' || view === 'dying' || view === 'grave' ||
                   view === 'eat' || view === 'flush') ? (sel >= 0 ? selectable()[sel] : null) : (
      view === 'status' ? 'STATUS' :
      view === 'food' ? 'FEED' :
      view === 'train' ? 'TRAIN' :
      (view === 'lightMenu') ? 'LIGHT' :
      (view === 'album' || view === 'albumView' || view === 'albumRecord') ? 'ALBUM' :
      (view === 'connect') ? 'CONNECT' :
      (view === 'healMenu') ? 'MEDIC' :
      (view === 'coloMenu' || view === 'colo') ? 'COLOSSEUM' :
      (view === 'eggPick') ? 'STATUS' :
      (view === 'battle' || view === 'battleMenu' || view === 'link' || view === 'linkWait') ? 'BATTLE' : (sel >= 0 ? selectable()[sel] : null)
    );
    // The pendulum shell's battle mark is CONNECT. BATTLE is not on that bezel.
    if (isPendulum() && current === 'BATTLE') current = 'CONNECT';
    // v222 DM20 10-icon face: no BATTLE icon. A link lights CONNECT, a CPU
    // fight (and its menu / charge) lights COLOSSEUM; the album lights ALBUM.
    var devIcons = (typeof currentDevice === 'function') ? currentDevice() : null;
    if (devIcons && devIcons.family === 'dm20') {
      if (view === 'dm20Album') current = 'ALBUM';
      else if (view === 'dm20Colo') current = 'COLOSSEUM';
      else if (view === 'dm20Connect' || view === 'linkCopyWait') current = 'CONNECT';
      else if (view === 'charge') current = 'COLOSSEUM';
      else if (current === 'BATTLE') current = (view === 'link' || view === 'linkWait') ? 'CONNECT' : 'COLOSSEUM';
    }
    document.querySelectorAll('.face-icon').forEach(function (el) {
      var id = el.getAttribute('data-icon');
      var lit = (id === current && id !== 'CALL');
      el.classList.toggle('on', lit);
      el.setAttribute('data-selected', lit ? '1' : '0');
      if (id === 'CALL') el.classList.toggle('call-blink', isCalling() && !battleHoldAlerts());
      else el.classList.remove('call-blink');
    });
  }

  function persist() {
    if (!state || shotMode) return;
    try {
      if (window.Engine && window.Engine.dm20Sync) window.Engine.dm20Sync(state);
      window.SaveIO.saveLocal(state);
      if (window.Steps) window.Steps.syncLedger(state);
      lastSave = Date.now();
    } catch (e) {}
  }

  function settlePendingSteps(s) {
    if (!s || !window.Steps) return 0;
    window.Steps.ensure(s);
    window.Steps.mergeLedgerInto(s, window.Steps.loadLedger());
    var total = 0;
    var days = s.steps.days || {};
    Object.keys(days).forEach(function (d) {
      total += (window.Steps.settleDay(s, d).delta || 0);
    });
    window.Steps.syncLedger(s);
    return total;
  }

  function openFirstClockSetIfNeeded() {
    if (!state || state.dead || state.clockInitialized) return;
    var E = engine();
    if (!E || !E.beginClockSet) return;
    E.beginClockSet(state);
    view = 'clock';
    sel = -1;
  }

  function loadGame(s) {
    nextTrainGen();
    cleanupLinkSession();
    state = (window.Devices && window.Devices.migrate) ? window.Devices.migrate(s)
      : ((window.Engine && window.Engine.migrateState) ? window.Engine.migrateState(s) : s);
    settlePendingSteps(state);
    // v31: keep lastReal from the save so the first tick catches up the time
    // the app was closed (was reset to now, which froze the clock and the
    // pet at the moment the app was last closed). Reset only if missing or
    // in the future (device clock moved backwards).
    var nowLoad = Date.now();
    if (typeof state.lastReal !== 'number' || !isFinite(state.lastReal) || state.lastReal > nowLoad) {
      state.lastReal = nowLoad;
    }
    view = state.dead ? 'grave' : 'play';
    sel = -1;
    if (typeof isDmgz === 'function' && isDmgz()) {
      if (window.DmgzUI && window.DmgzUI.resetUi) window.DmgzUI.resetUi();
      if (window.DmgzSprites && !window.DmgzSprites.isLoaded()) window.DmgzSprites.load();
    }
    openFirstClockSetIfNeeded();
    persist();
    fillStepsPanels();
    applyShell();
  }

  function newEgg(version, special, randomize) {
    var deviceFamily = arguments.length > 3 ? arguments[3] : null;
    nextTrainGen();
    cleanupLinkSession();
    if (!eggAllowed(special || String(version))) { toast('這個版本目前暫停使用'); return; }
    if (window.Devices && window.Devices.hatchEgg) {
      state = window.Devices.hatchEgg(state, version, !!randomize, special || null, deviceFamily || null);
    } else {
      state = window.Engine.hatchIfEggSelect(state, version, !!randomize, special || null, deviceFamily || null);
    }
    view = 'play';
    sel = -1;
    if (typeof isDmgz === 'function' && isDmgz()) {
      if (window.DmgzUI && window.DmgzUI.resetUi) window.DmgzUI.resetUi();
      if (window.DmgzSprites && !window.DmgzSprites.isLoaded()) window.DmgzSprites.load();
    }
    hideAllOverlays();
    openFirstClockSetIfNeeded();
    persist();
    fillStepsPanels();
    applyShell();
  }

  /* v99: only the lines in Devices.ENABLED_FAMILIES can be picked or
     started. A save of a hidden line is never loaded and never deleted:
     its raw JSON is also copied to PARKED_PREFIX + family, so it survives
     even after a new egg is started in the main slot. */
  var PARKED_PREFIX = 'digivice-save-v1-parked-';
  function eggAllowed(dataEgg) {
    var D = window.Devices;
    return !(D && D.isEggEnabled) || D.isEggEnabled(dataEgg);
  }
  function stateAllowed(s) {
    var D = window.Devices;
    return !(D && D.isStateEnabled) || D.isStateEnabled(s);
  }
  function parkHiddenSave(raw) {
    try {
      var D = window.Devices;
      var fam = (D && D.stateFamily) ? D.stateFamily(raw) : 'hidden';
      var key = PARKED_PREFIX + fam;
      var json = JSON.stringify(raw);
      if (localStorage.getItem(key) !== json) localStorage.setItem(key, json);
      return key;
    } catch (e) { return null; }
  }
  function showPickerOnly(note) {
    state = null;
    fillEggGrid();
    var cancel = $('egg-cancel');
    if (cancel) cancel.style.display = 'none';
    showOverlay('overlay-egg', true);
    if (note) toast(note, 3200);
  }

  function shotSelectsHidden(name, egg) {
    if (egg && !eggAllowed(egg)) return true;
    var n = String(name || '');
    if (/^(pen-|pen_|night-pen)/.test(n) && !eggAllowed('pen_1_0')) return true;
    if (/^pen-20th/.test(n) && !eggAllowed('pen_20th_sk')) return true;
    if (/^digivice/.test(n) && !eggAllowed('dv1999_v1')) return true;
    return false;
  }

  function confirmOverwrite(msg, fn) {
    if (state && !state.dead && window.SaveIO.hasLocal()) {
      if (!window.confirm(msg || '將覆蓋目前的育成進度，確定嗎？')) return;
    }
    fn();
  }

  function goHome() {
    if (view === 'evo' || view === 'battle' || view === 'link' || view === 'dying') return;
    if (view === 'grave') return;
    var famHome = (typeof currentDevice === 'function' && currentDevice()) ? currentDevice().family : '';
    var isBrickHome = is1997Brick() || famHome === 'dm20';
    if (isBrickHome && state && state.dead && !(typeof dm20EggSlotShown === 'function' && dm20EggSlotShown())) {
      view = 'grave'; sel = -1; eatAnim.on = false; return;
    }
    if (typeof dm20DualOn === 'function' && dm20DualOn()) { window.Engine.dm20ApplyView(state); statusPet = 0; statusDeadRight = false; }
    view = 'play';
    sel = -1;
    eatAnim.on = false;
  }

  // v90 button audit (1997 brick) + DM20 A/B/C parity. On the real unit the
  // icon cursor IS the mode and cannot move while an action plays out.
  // Exceptions handled before this lock: B / C skip the meal (skipEatAnim97),
  // B skips heal reaction (skipHealReactionByB), and C ends happy / angry /
  // skull / battle-result animations (endEmotionByC97).
  var feedReturnPending = false;
  function v1ActionBusy() {
    if (!is1997Brick() && !(typeof currentDevice === 'function' && currentDevice() && currentDevice().family === 'dm20')) return false;
    if (view !== 'play' || !state) return false;
    if (eatAnim.on || flushAnim.on || feedReturnPending) return true;
    return !!(poseFx.name && performance.now() < poseFx.until);
  }

  // v90: Bandai Ver.1 manual (JP p1 「デジモンが生まれるまで時計・リセット以外の
  // 操作はできません」; US manual: "During the hatching period, you will only
  // be able to access the Timer and Reset Button functions"). On the egg,
  // A and C do nothing and B shows the clock.
  function v1EggLocked() {
    // v227 (Eric t333u item 3): DM20 too. While the focused screen shows only
    // an unhatched egg, the icons cannot be chosen; B shows the clock.
    var fam = currentDevice() && currentDevice().family;
    return (fam === 'dm1997' || fam === 'dm20') && view === 'play' && !!state && !state.dead && isEggStage();
  }

  function v1IdleHome() {
    if (!is1997Brick() && !(typeof currentDevice === 'function' && currentDevice() && currentDevice().family === 'dm20')) return false;
    if (!state) return false;
    if (view === 'status' || view === 'food' || view === 'lightMenu' || view === 'dm20Colo' || view === 'dm20Album' || view === 'dm20Connect') {
      if (typeof dm20DualOn === 'function' && dm20DualOn() && window.Engine && window.Engine.dm20ApplyView) {
        window.Engine.dm20ApplyView(state); statusPet = 0;
      }
      if (typeof dm20CopyWait !== 'undefined' && dm20CopyWait) dm20CopyWait.pending = null;
      view = 'play';
      sel = -1;
      return true;
    }
    if (view === 'train' && train && !train.done &&
        (((train.mode === 'highlow' || train.mode === 'tag') && (train.phase === 'standoff' || train.phase === 'intro')) ||
         V25_MODES[train.mode])) {
      // v100: Ver.2 runs Ver.1's program (0x0866), so a meter left running
      // 60 s goes home too; Ver.3-5 and DM20 tag standoff follow it.
      // Same as C before the attack: the session still counts on Ver.1.
      if (window.Engine && window.Engine.cancelTraining && !train.decided) window.Engine.cancelTraining(state);
      persist();
      view = 'play';
      sel = -1;
      return true;
    }
    return false;
  }

  function isMenuView() {
    return view === 'clock' || view === 'status' || view === 'food' ||
      view === 'battleMenu' || view === 'lightMenu' || view === 'album' ||
      view === 'albumView' || view === 'albumRecord' || view === 'connect' ||
      view === 'dm20EggPick' || view === 'dm20Connect' || view === 'dm20Album' || view === 'dm20Colo';
  }

  // v227 (Eric t333u item 4): on the 1997 (and DM20 single-dead) grave A still
  // moves the icon cursor over every icon; Feed / Train / Battle / Colosseum /
  // Connect / Medical do nothing.
  var GRAVE97_OFF = { FEED: 1, TRAIN: 1, BATTLE: 1, MEDIC: 1 };
  function grave97Home() {
    var fam = (typeof currentDevice === 'function' && currentDevice()) ? currentDevice().family : '';
    if (!(is1997Brick() || fam === 'dm20')) return false;
    if (fam === 'dm20' && typeof dm20EggSlotShown === 'function' && dm20EggSlotShown()) return false;
    return !!state && !!state.dead && (view === 'grave' || view === 'play');
  }
  function cycleSel() {
    var fam = (typeof currentDevice === 'function' && currentDevice()) ? currentDevice().family : '';
    var isBrick = is1997Brick() || fam === 'dm20';
    if (grave97Home()) {
      var gl = selectable();
      sel = sel + 1;
      if (sel >= gl.length) sel = -1;
      return;
    }
    if (view === 'train' || view === 'clock') return;
    if (view === 'evo' || view === 'battle' || view === 'link' || view === 'dying' || view === 'grave') return;
    // The icon row moves only on the home screen. A second-level screen
    // stays open, and the icon index behind it stays put. A choice list
    // (meat / protein, on / off, the battle rows) moves only its own cursor.
    if (view !== 'play') {
      // v36: Bandai Ver.1 & DM20 manual (ステータス): A or B turns the status page.
      if (view === 'status' && isBrick) {
        statusPage = statusPage + 1;
        if (statusPage >= statusPages().length) {
          statusPage = 0;
          if (typeof dm20Both === 'function' && dm20Both()) {
            statusPet = statusPet ? 0 : 1;
            window.Engine.dm20Focus(state, statusPet);
          }
        }
        return;
      }
      if (view === 'food') foodSel = (foodSel + 1) % 2;
      else if (view === 'battleMenu' && !is1997Brick()) {
        battleSel = (battleSel + 1) % battleMenuItems().length;
      } else if (view === 'lightMenu') lightSel = (lightSel + 1) % 2;
      else if (view === 'album') albumSel = (albumSel + 1) % 4;
      else if (view === 'albumView') albumPose = (albumPose + 1) % 4;
      else if (view === 'connect') connectSel = (connectSel + 1) % 3;
      else if (view === 'dm20Album') dm20AlbumA();
      else if (view === 'dm20Colo') dm20ColoSel = (dm20ColoSel + 1) % Math.max(1, dm20ColoItems().length);
      else if (view === 'dm20Connect') dm20ConnectA();
      else if (view === 'dm20EggPick') dm20EggPickA();
      return;
    }
    var list = selectable();
    sel = (sel + 1);
    // v36: 1997 firmware (disassembly §9, measured) + DM20 A-key parity:
    // A on the last icon wraps the mode to -1 = home with no icon selected.
    // The next A starts again at STATUS.
    if (isBrick && sel >= list.length) { sel = -1; return; }
    if (sel < 0 || sel >= list.length) {
      // 治療 is the last icon. The next A returns to 儀表板 (STATUS)
      // on Pendulum / other devices.
      var home = list.indexOf('STATUS');
      sel = home >= 0 ? home : 0;
    }
  }

  function disturb(reason) {
    if (!state) return;
    window.Engine.disturbSleep(state, reason);
    persist();
  }

  function openStatus() {
    if (!state) return;
    statusPage = 0;
    statusPet = 0;
    statusDeadRight = !!(typeof dm20RightGraveShown === 'function' && dm20RightGraveShown());
    if (dm20DualOn() && !statusDeadRight) window.Engine.dm20ApplyView(state);
    view = 'status';
  }

  function openFood() {
    if (!state || state.dead) return;
    var m = mon();
    if (!m || m.stage === 'egg') { playPose('refuse', 900); return; }
    if (dm20Asleep()) return;
    disturb('food');
    // 1997 & DM20: opening the meal menu from the home screen starts on エサ.
    // A meal that returns to this same menu does not call openFood, so the
    // arrow stays and the next B feeds another of the same item.
    var famFood = currentDevice() && currentDevice().family;
    if (is1997Brick() || famFood === 'dm20') foodSel = 0;
    view = 'food';
  }

  function doFeed() {
    if (!state) return;
    var kind = foodSel === 1 ? 'protein' : 'meat';
    var r = dm20DualOn() ? window.Engine.dm20Feed(state, kind)
      : (kind === 'protein' ? window.Engine.feedProtein(state) : window.Engine.feedMeat(state));
    persist();
    view = 'play';
    if (!r.ok || r.refused) {
      eatAnim.on = false;
      playPose('refuse', 1100);
      feedReturnPending = true;
      setTimeout(function () {
        feedReturnPending = false;
        if (view === 'play' || view === 'food') {
          view = 'food';
          var fi = selectable().indexOf('FEED');
          if (fi >= 0) sel = fi;
        }
      }, 1100);
      return;
    }
    eatAnim = { on: true, t: 0, kind: kind, refused: false, returnToFood: true };
    // v242: with both DM20 pets on screen, each one that ate gets its own meal.
    if (dm20Both() && r.results) {
      var ate = [];
      for (var ri = 0; ri < r.results.length; ri++) {
        var rr = r.results[ri];
        if (rr && rr.ok && !rr.refused && typeof rr.slot === 'number') ate.push(rr.slot);
      }
      if (ate.length) { eatAnim.pets = ate; eatAnim.petIdx = 0; }
    } else if (dm20DualOn() && window.Engine.dm20HasTwo(state)) {
      // v294: feeding one pet while the other has 0 hunger (meat) or 0 strength
      // (protein) makes the other pet peek in from the left edge.
      var curIdx = (state.activeView === 'right') ? 1 : 0;
      var otherPet = window.Engine.dm20Pet(state, 1 - curIdx);
      if (otherPet && !otherPet.dead && !otherPet.sleeping && !otherPet.injured && !isEggId(otherPet.mon)) {
        var wantPeek = (kind === 'meat' && (otherPet.hunger || 0) <= 0) ||
                       (kind === 'protein' && (otherPet.strength || 0) <= 0);
        if (wantPeek) eatAnim.peekMon = otherPet.mon;
      }
    }
    // Hold bite 1 for a full half-second. Otherwise the clock can
    // advance in the same beat the meal starts and the first chomp vanishes.
    if (brickThreeBite()) lastAnimAt = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  }

  function dm20Asleep() {
    // DM20: a sleeping Digimon has to be woken with LIGHTS → ON first; then it
    // stays up 15 min for feeding / training (Bandai manual, NHOKO). Feed /
    // train / battle while asleep do nothing (no wake, no disturbance).
    if (dm20DualOn()) return window.Engine.dm20AllAsleep(state);
    if (currentDevice().family === 'dm20' && state && state.sleeping) return true;
    // v36, 1997: a sleep disturbance needs the lights ON (NHOKO 初代 「電気を
    // つけながら寝ている時」, CUBE blog). With the lights off it sleeps on:
    // food / train / battle do nothing, no wake, no count.
    return !!(state && window.Engine.asleepInDark && window.Engine.asleepInDark(state));
  }

  function startTrain() {
    nextTrainGen();
    if (!state || state.dead) return;
    var m = mon();
    if (dm20Asleep()) { view = 'play'; return; }
    disturb('train');
    // 1997: Baby I and Baby II can train. The egg cannot, and neither can
    // a DM20 baby (Engine.canTrain). Battle stays Child and up.
    if (!window.Engine.canTrain(state)) {
      playPose('refuse', 2000);
      view = 'play';
      return;
    }
    if (window.Engine.noteTrainingOpened) window.Engine.noteTrainingOpened(state);
    var d = currentDevice();
    var mode = 'meter';
    if (d.family === 'dm20') {
      // Bandai: one Digimon on screen is the wall. Two on screen is tag.
      // v223 Phase 2B: both pets shown → 2-pet tag training credited to both.
      if (dm20Both()) {
        if (!window.Engine.dm20CanTagTrain(state)) { playPose('refuse', 2000); view = 'play'; return; }
        if (dm20Ui()) {
          dm20Ui().startTag(dm20Host(), state.mon, window.Engine.dm20Pet(state, 1).mon);
          if (train) {
            train.both = true;
            if (Math.random() < 0.5) { var tg = train.guard; train.guard = train.shooter; train.shooter = tg; }
          }
        }
        return;
      }
      if (dm20Ui()) dm20Ui().startWall(dm20Host());
      return;
    }
    if (d.version === 1) mode = 'highlow';
    else if (d.version === 3) mode = 'mash';
    else if (d.version === 4) mode = 'number';
    else if (d.version === 5) mode = 'meter_slow';
    var nowStart = Date.now();
    var runAt = nowStart + V25.warmupMs;
    train = {
      t: 0, pos: 0, dir: 1, done: false, success: false,
      mode: mode, mash: 0, round: 0, hits: 0,
      target: Math.random() < 0.5 ? 1 : 0,
      guard: Math.random() < 0.5 ? 1 : 0, attack: 1, hit: false, decided: false,
      phase: mode === 'highlow' ? 'intro' : null, phaseAt: nowStart,
      num: 0, level: 0, startAt: runAt, runAt: runAt, lastMs: runAt, acc: 0,
      mashNeed: mode === 'mash' ? v25MashNeed(m && m.stage) : 0
    };
    view = 'train';
  }

  // Ver.1: strength / weight apply the moment the session is decided
  // (3 hits, or 3 blocks), as on the original (NHOKO: 初代の判定は「成功・
  // 失敗が決定した瞬間」). The rounds still play out to "N VS M".
  function decideVer1Train() {
    if (train.decided) return;
    var hits = train.hits || 0, blocks = (train.round || 0) - hits;
    if (hits < 3 && blocks < 3) return;
    train.decided = true;
    train.success = hits >= 3;
    window.Engine.finishTraining(state, train.success, true);
    persist();
  }
  function setVer1Phase(ph) {
    train.phase = ph;
    train.phaseAt = Date.now();
  }
  // Advance the Ver.1 timeline (called every frame from the tick loop).
  function ver1TrainTick(now) {
    if (train.frozen || train.done) return;
    var ph = train.phase || 'standoff';
    if (now - (train.phaseAt || now) < ver1PhaseMs(ph, train.hit)) return;
    if (ph === 'intro') setVer1Phase('standoff');
    else if (ph === 'attack') {
      train.lastRoundWin = !!train.hit;
      setVer1Phase('after');
    }
    else if (ph === 'after') {
      if ((train.round || 0) >= 5) { decideVer1Train(); setVer1Phase('result'); }
      else { train.guard = Math.random() < 0.5 ? 1 : 0; setVer1Phase('intro'); }
    } else if (ph === 'result') finishVer1Train();
  }
  // After "N VS M": straight to the happy (sun) or angry animation.
  function finishVer1Train() {
    if (train.done) return;
    decideVer1Train();
    train.done = true;
    if (view === 'train') view = 'play';
    playPose(train.success ? 'happy' : 'angry', V1T.pose, 'train');
  }
  // Ver.1 / Ver.2: C cancels only before the command (NHOKO); once a shot
  // is on its way, or on the result, C does nothing.
  function ver1CancelLocked() {
    // v100: Ver.2-5 too, once A/B has stopped the meter (the shot scene is an action).
    if (train && V25_MODES[train.mode] && train.done) return true;
    if (train && train.mode === 'tag' && !train.done && train.phase === 'shot') return true;
    return !!(train && train.mode === 'highlow' && !train.done &&
      (train.phase === 'attack' || train.phase === 'after' || train.phase === 'result'));
  }

  function finishTrainRound(success) {
    if (train.done) return;
    train.success = !!success;
    train.done = true;
    window.Engine.finishTraining(state, train.success, true);
    persist();
    scheduleTrainResultPose(train.success, 700, 2000);
  }

  function resolveTrain() {
    if (train.done) return;
    var mode = train.mode || 'meter';
    if (mode === 'mash') {
      // Ver.3: the bar has to be full before the time runs out.
      beginVer25Shot(train.mash >= (train.mashNeed || V25.mashNeed));
      return;
    }
    if (mode === 'highlow') return;
    // v100: Ver.2 / Ver.5 meter and Ver.4 "NN%" grow in 10 % steps; only a
    // stop on full (満タン, 100 %) wins (Ver.2 manual, Ver.4 video, NHOKO).
    if (V25_MODES[mode]) { beginVer25Shot((train.level || 0) === V25.segs); return; }
    finishTrainRound(false);
  }

  function trainInput(btn) {
    if (train.done) return;
    var mode = train.mode || 'meter';
    if (mode === 'tag' || mode === 'wall') {
      if (dm20Ui()) dm20Ui().trainInput(dm20Host(), btn);
      return;
    }
    if (mode === 'highlow') {
      if (btn !== 'A' && btn !== 'B') return;
      if ((train.phase || 'standoff') !== 'standoff') return; // one press per round, at the stand-off
      var attack = (btn === 'A') ? 1 : 0;     // A high, B low
      train.attack = attack;
      train.hit = ver1RoundHit(attack, train.guard);
      if (train.hit) train.hits++;
      train.round++;
      decideVer1Train();
      setVer1Phase('attack');
      return;
    }
    if (mode === 'mash') {
      // Wikimon Ver.3: only B fills the bar. A does nothing.
      if (btn !== 'B') return;
      train.mash = (train.mash || 0) + 1;
      var need = train.mashNeed || V25.mashNeed;
      train.pos = Math.min(1, train.mash / need);
      if (train.mash >= need) beginVer25Shot(true);
      return;
    }
    resolveTrain();
  }

  function doFlush() {
    if (!state || state.dead) return;
    var n = state.poop || 0;
    var v97 = is1997Brick();
    if (n <= 0 && !v97) { playPose('refuse', 900); return; }
    // asleep (lights on or off) when it starts: the pile is cleaned but there is no cheer.
    // v179 (1997): an empty flush is allowed: the same frozen screen and
    // sweep washes the Digimon away, but nothing is cleaned, no stat or care
    // count changes, and there is no cheer (only a flush with poop cleans).
    flushAnim = { on: true, t: 0, n: n, off: 0, asleep: !!state.sleeping, empty: n <= 0,
      fr: monFrame(), poopPhase: animTick() % 2 };
    if (n > 0) {
      window.Engine.flush(state);
      persist();
    }
  }

  function doLights() {
    if (!state) return;
    if (currentDevice().family === 'dm20') {
      lightSel = state.lights === false ? 1 : 0;
      view = 'lightMenu';
      return;
    }
    // v36: Bandai Ver.1 manual (電気アイコン): B opens おん / おふ; A moves
    // the arrow, B sets the lamp, C cancels. The arrow starts on the
    // current lamp state.
    if (is1997Brick()) {
      lightSel = state.lights === false ? 1 : 0;
      view = 'lightMenu';
      return;
    }
    window.Engine.toggleLights(state);
    persist();
  }

  function confirmLight() {
    if (!state) return;
    if (is1997Brick()) {
      // 1997: the lamp only; it does not wake or put the pet to sleep.
      window.Engine.setLights(state, lightSel === 0);
      persist();
      view = 'play';
      return;
    }
    // Humulos DM20: On (sel 0) / Off (sel 1). Engine always turns the lamp
    // on for On, so lights can never get stuck off. 1997 uses doLights toggle.
    if (dm20DualOn()) {
      window.Engine.dm20Light(state, lightSel);
      persist();
    } else if (window.Engine && window.Engine.confirmDm20Light) {
      window.Engine.confirmDm20Light(state, lightSel);
      persist();
    }
    view = 'play';
  }

  function confirmAlbum() {
    if (albumSel === 0) { albumPose = 0; view = 'albumView'; return; }
    if (albumSel === 1) { view = 'albumRecord'; return; }
    // TAMER / COPYMON: no engine data — stay on the menu (LCD already lists them)
  }

  function confirmConnect() {
    if (connectSel === 0 || connectSel === 1) {
      fillJogress();
      return;
    }
    // Copymon: no engine support
  }

  function doHeal() {
    if (!state) return;
    var isDual = dm20DualOn();
    var r = isDual ? window.Engine.dm20Heal(state) : window.Engine.heal(state);
    persist();
    var isDm20H = (typeof dm20Jp === 'function' ? dm20Jp() : !!(typeof currentDevice === 'function' && currentDevice() && currentDevice().family === 'dm20'));
    var healMs = (is1997Brick() || isDm20H) ? EMO97_MS : 3500;
    var happyMs = (is1997Brick() || isDm20H) ? EMO97_MS : 1600;
    var slotPoses = null;
    if (isDual && dm20Both() && r && r.ok && r.results && r.results.length >= 2) {
      slotPoses = [null, null];
      for (var i = 0; i < r.results.length; i++) {
        var rr = r.results[i];
        if (rr && rr.ok && typeof rr.slot === 'number') {
          slotPoses[rr.slot] = rr.needMore ? 'heal_more' : 'happy';
        }
      }
    }
    // 1997 & DM20: heal animations play 8 beats (EMO97_MS = 4000 ms).
    // Other devices (e.g. pen20) keep their legacy windows (3500 / 1600 ms).
    if (r && r.ok && r.needMore) playPose('heal_more', healMs, 'heal', null, slotPoses);
    else if (r && r.ok) playPose('happy', happyMs, 'heal', null, slotPoses);
    else playPose('refuse', 1200);
  }

  function openBattleMenu() {
    if (!state || state.dead) return;
    if (dm20Asleep()) return;
    disturb('battle');
    // Official: Baby I/II/Egg cannot; need DP; must not be injured.
    // Engine.canBattle covers stage, DP, injury, and species.canBattle.
    if (!window.Engine.canBattle(state)) { playPose('refuse', 2000); return; }
    // 1997 has no battle menu. B on the battle icon starts the fight.
    // A does not open a second list, and LINK stays in 其他功能.
    // DM20 keeps Single / Tag / Link.
    if (is1997Brick()) {
      startLinkWait();
      return;
    }
    battleSel = 0;
    dm20BattleKind = '';
    view = 'battleMenu';
  }

  /* v222 DM20 Phase 2A, Colosseum (trophy): the existing DM20 CPU fight
     (Single / Tag with the "!" charge). Phase 2C replaces this with the
     100-round Colosseum. */
  function openDm20Colosseum() {
    if (!state || state.dead) return;
    if (dm20Asleep()) return;
    disturb('battle');
    // Injured / no DP / too young: refuse unless the other on-screen pet can fight.
    var coloCan = window.Engine.canBattle(state);
    var coloHasTwo = dm20DualOn() && window.Engine.dm20HasTwo && window.Engine.dm20HasTwo(state);
    if (!coloCan && coloHasTwo && window.Engine.dm20PetCanFight) {
      coloCan = window.Engine.dm20PetCanFight(state, 0) || window.Engine.dm20PetCanFight(state, 1);
    }
    if (!coloCan) {
      playPose('refuse', 2000); return;
    }
    dm20Colo = null;
    dm20ColoStep = 'kind';
    dm20ColoSel = 0;
    dm20ColoOpts = [];
    view = 'dm20Colo';
  }

  /* v224 DM20 Phase 2C, Colosseum. v252 (Eric t368u): order follows the
     Japanese Ver.20th hardware (RcOqqEzddz8): SINGLE / TAG -> pick the
     participating Digimon (monster picture + left arrow on the right edge)
     -> (Tag only) pick the partner on the なかま screen (picture + arrow)
     -> つづき / さいしょ -> "!" charge -> fight against the round's foe
     (js/devices/dm20/colosseum.js). Win = next round (100 wraps to 1),
     loss = stay on the round. C steps back. */
  function dm20Col() { return window.Dm20Colosseum || null; }
  var dm20ColoFighter = 0, dm20ColoPartner = null, dm20ColoPartnerOpts = [];
  function dm20ColoItems() {
    if (dm20ColoStep === 'kind') return ['SINGLE', 'TAG'];
    if (dm20ColoStep === 'mode') return ['CONT', 'START'];
    var src = dm20ColoStep === 'partner' ? dm20ColoPartnerOpts : dm20ColoOpts;
    var out = [];
    for (var i = 0; i < src.length; i++) out.push(src[i].label);
    return out;
  }
  function dm20ColoFighterOpts() {
    var E = window.Engine;
    var out = [];
    // Real DM20 hardware: Colosseum fighter selection lists ALL battle-ready
    // living Digimon regardless of whether home-screen C-view shows 1 pet or both.
    var hasTwo = dm20DualOn() && E.dm20HasTwo && E.dm20HasTwo(state);
    if (hasTwo && E.dm20PetCanFight(state, 0) && E.dm20PetCanFight(state, 1)) {
      out.push({ type: 'fighter', idx: 0, mon: E.dm20Pet(state, 0).mon, label: 'LEFT' });
      out.push({ type: 'fighter', idx: 1, mon: E.dm20Pet(state, 1).mon, label: 'RIGHT' });
    } else {
      var only = (hasTwo && !E.dm20PetCanFight(state, 0) && E.dm20PetCanFight(state, 1)) ? 1
        : (hasTwo && E.dm20PetCanFight(state, 0) && !E.dm20PetCanFight(state, 1)) ? 0
        : (dm20DualOn() ? window.Dm20Slots.focusIdx(state) : 0);
      var p = E.dm20Pet(state, only);
      out.push({ type: 'fighter', idx: only, mon: p ? p.mon : state.mon, label: 'PET' });
    }
    return out;
  }
  function dm20ColoPartnerList(fighterIdx) {
    var E = window.Engine;
    if (dm20DualOn()) E.dm20Focus(state, fighterIdx);
    var opts = E.dm20TagOptions ? E.dm20TagOptions(state) : [];
    var out = [];
    for (var i = 0; i < opts.length; i++) {
      if (opts[i].type === 'pet' && !E.dm20PetCanFight(state, opts[i].idx)) continue;
      out.push(opts[i]);
    }
    if (dm20DualOn()) E.dm20ApplyView(state);
    return out;
  }
  // Real JP Ver.20th hardware pick cursor (both Single & Tag fighter/partner pick):
  // 6-wide x 7-tall right-pointing arrow (cols 24..29, rows 4..10) —
  // 2-wide x 3-tall tail (cols 24..25, rows 6..8) + base-7 right-pointing triangle (cols 26..29).
  function dm20ColoLeftArrow() {
    ctx.fillStyle = INK;
    var spans = [[26, 1], [26, 2], [24, 5], [24, 6], [24, 5], [26, 2], [26, 1]];
    for (var r = 0; r < spans.length; r++) {
      ctx.fillRect(fx(spans[r][0]), fy(4 + r), spans[r][1] * DOT, DOT);
    }
  }
  function dm20ColoPicture(mon, topRow) {
    if (!mon) return;
    var c = spriteCanvas(mon, 'idle0', MON, false);
    var wDots = c ? c.width / DOT : 16;
    var x = Math.max(0, Math.round((16 - wDots) / 2));
    blitMon(mon, fx(x), fy(topRow || 0), MON, 'idle0', false);
  }
  function drawDm20Colo() {
    lcdBg();
    // v227: Japanese Ver.20th バトル = シングル / タッグ (NHOKO).
    if (dm20ColoStep === 'kind' && kanaApi()) { drawKanaMenu(['シングル', 'タッグ'], dm20ColoSel); return; }
    if ((dm20ColoStep === 'pick' || dm20ColoStep === 'partner') && kanaApi()) {
      var src = dm20ColoStep === 'partner' ? dm20ColoPartnerOpts : dm20ColoOpts;
      var o = src[dm20ColoSel] || src[0];
      // Real JP Ver.20th hardware: both fighter pick and tag partner pick draw
      // the Digimon on the left (cols 0..15) and the 5x5 diamond cursor on the right.
      dm20ColoLeftArrow();
      dm20ColoPicture(o && o.mon, 0);
      return;
    }
    // v228: つづき / さいしょ.
    if (kanaApi()) { drawKanaList(dm20ColoItems(), dm20ColoSel); return; }
    menuList(items(), dm20ColoItems(), dm20ColoSel);
  }
  function dm20ColoBack() {
    var idx;
    if (dm20ColoStep === 'mode') {
      if (dm20ColoKind === 'tag') {
        dm20ColoStep = 'partner';
        idx = 0;
        for (var i = 0; i < dm20ColoPartnerOpts.length; i++) if (dm20ColoPartnerOpts[i] === dm20ColoPartner) idx = i;
        dm20ColoSel = idx;
      } else { dm20ColoStep = 'pick'; dm20ColoSel = 0; }
      return true;
    }
    if (dm20ColoStep === 'partner') { dm20ColoStep = 'pick'; dm20ColoSel = 0; if (dm20DualOn()) window.Engine.dm20ApplyView(state); return true; }
    if (dm20ColoStep === 'pick') { dm20ColoStep = 'kind'; dm20ColoSel = dm20ColoKind === 'tag' ? 1 : 0; if (dm20DualOn()) window.Engine.dm20ApplyView(state); return true; }
    return false;
  }
  function dm20ColoConfirm() {
    var C = dm20Col(), E = window.Engine;
    if (!C || !state) { view = 'play'; return; }
    if (dm20ColoStep === 'kind') {
      dm20ColoKind = dm20ColoSel === 1 ? 'tag' : 'single';
      dm20ColoOpts = dm20ColoFighterOpts();
      if (dm20ColoKind === 'tag') {
        var tagFighters = [];
        for (var ti = 0; ti < dm20ColoOpts.length; ti++) {
          if (dm20ColoPartnerList(dm20ColoOpts[ti].idx).length) tagFighters.push(dm20ColoOpts[ti]);
        }
        if (!tagFighters.length) {
          toast('TAG：需要第二隻或複製獸');
          playPose('refuse', 1500);
          if (dm20DualOn()) E.dm20ApplyView(state);
          view = 'play';
          return;
        }
        dm20ColoOpts = tagFighters;
      }
      dm20ColoPartnerOpts = [];
      dm20ColoPartner = null;
      dm20ColoStep = 'pick';
      dm20ColoSel = 0;
      return;
    }
    if (dm20ColoStep === 'pick') {
      var f = dm20ColoOpts[dm20ColoSel] || dm20ColoOpts[0];
      if (!f) return;
      dm20ColoFighter = f.idx;
      if (dm20ColoKind === 'tag') {
        dm20ColoPartnerOpts = dm20ColoPartnerList(f.idx);
        if (!dm20ColoPartnerOpts.length) { toast('TAG：需要第二隻或複製獸'); playPose('refuse', 1500); if (dm20DualOn()) E.dm20ApplyView(state); view = 'play'; return; }
        dm20ColoStep = 'partner';
        dm20ColoSel = 0;
        return;
      }
      dm20ColoPartner = null;
      dm20ColoStep = 'mode';
      dm20ColoSel = 0;
      toast('SINGLE CONTINUE：第 ' + C.savedRound(state, 'single') + ' 輪');
      return;
    }
    if (dm20ColoStep === 'partner') {
      var po = dm20ColoPartnerOpts[dm20ColoSel];
      if (!po) return;
      dm20ColoPartner = po;
      dm20ColoStep = 'mode';
      dm20ColoSel = 0;
      toast('TAG CONTINUE：第 ' + C.savedRound(state, 'tag') + ' 輪');
      return;
    }
    if (dm20ColoStep === 'mode') {
      dm20ColoRound = C.startRound(state, dm20ColoKind, dm20ColoSel === 0 ? 'continue' : 'start');
      persist();
      dm20ColoGo(dm20ColoFighter, dm20ColoKind === 'tag' ? dm20ColoPartner : null);
      return;
    }
  }
  function dm20ColoGo(fighterIdx, partner) {
    var E = window.Engine;
    if (dm20DualOn()) E.dm20Focus(state, fighterIdx);
    if (!E.canBattle(state)) { playPose('refuse', 2000); if (dm20DualOn()) E.dm20ApplyView(state); view = 'play'; return; }
    var info = dm20ColoRound;
    dm20Colo = {
      kind: dm20ColoKind, round: info.round, foe: info.foe, foePartner: info.partner || null, foeExtra: info.foeExtra,
      partner: partner, fighterIdx: fighterIdx
    };
    dm20ColoRestore = true;
    toast((dm20ColoKind === 'tag' ? 'TAG' : 'SINGLE') + ' 第 ' + info.round + ' 輪');
    view = 'play';
    cpuBattle(dm20ColoKind === 'tag');
    // Real JP Ver.20th hardware pre-charge intro:
    // - Tag (video Round 91-100 0:36.5-0:41.0): enemy team (1.0s) -> self team (1.0s) ->
    //   BATTLE (1.0s) -> step right x=8->12->16 (1.25s) -> "!" charge.
    // - Single (video 0:02.7-0:06.1): enemy on left (0.8s) -> self on right (0.8s) ->
    //   BATTLE (1.0s) -> brief ready pause on right (0.6s) -> "!" charge.
    if (view === 'charge' && charge && charge.on) {
      var nowIntro = Date.now();
      var isTagIntro = dm20ColoKind === 'tag';
      var tEnemy = isTagIntro ? 1000 : 800;
      var tSelf = isTagIntro ? 1000 : 800;
      var tBanner = 1000;
      var tPost = isTagIntro ? 1500 : 600;
      var introTotalMs = tEnemy + tSelf + tBanner + tPost;
      charge.introAt = nowIntro;
      charge.introEnemyUntil = nowIntro + tEnemy;
      charge.introSelfUntil = nowIntro + tEnemy + tSelf;
      charge.bannerUntil = nowIntro + tEnemy + tSelf + tBanner;
      charge.postBannerUntil = nowIntro + introTotalMs;
      charge.goAt += introTotalMs;
      charge.endAt += introTotalMs;
    }
  }
  /* C during the Colosseum charge: no fight, the shown pet goes back in focus. */
  function dm20ColoCancel() {
    if (!dm20Colo) return;
    dm20Colo = null;
    dm20ColoRestore = false;
    if (dm20DualOn()) window.Engine.dm20ApplyView(state);
  }
  /* Called by Dm20UI.fightCpu with the fight result. */
  function dm20ColoDone(result) {
    var c = dm20Colo;
    dm20Colo = null;
    if (!c || !window.Engine.dm20ColoFinish) return null;
    var out = window.Engine.dm20ColoFinish(state, c.kind, c.round, result, c.kind === 'tag' ? c.partner : null);
    if (out && out.jogress) dm20JogressPending = out.jogress;
    persist();
    return out;
  }
  /* End of the fight replay: put the shown pet back in focus and run a
     pending Jogress (evolution screen). Returns true when it took over. */
  function dm20ColoAfterFight() {
    if (!dm20ColoRestore && !dm20JogressPending) return false;
    dm20ColoRestore = false;
    var E = window.Engine;
    if (dm20JogressPending && E.dm20ApplyJogress) {
      var info = dm20JogressPending;
      dm20JogressPending = null;
      var jr = E.dm20ApplyJogress(state, info);
      if (dm20DualOn()) E.dm20ApplyView(state);
      persist();
      if (jr && jr.ok) {
        evoFx = { t: 0, from: jr.from, to: jr.to };
        view = 'evo';
        toast('合體進化！');
        return true;
      }
    }
    if (dm20DualOn()) E.dm20ApplyView(state);
    return false;
  }
  /* Remember the last DM20 link opponent so the Album COPY tab can store it. */
  function dm20NoteLinkFoe(target) {
    try {
      if (!target || currentDevice().family !== 'dm20' || !window.LinkRoom || !window.LinkRoom.view) return;
      var lv = window.LinkRoom.view();
      if (lv && lv.oppSpecies && window.EvolutionData.MONSTERS[lv.oppSpecies]) {
        target.lastLinkFoe = { mon: lv.oppSpecies, name: lv.oppName || '', at: Date.now() };
      }
    } catch (eL) {}
  }

  /* v222 + v306 DM20 Connect (two figures): full Ver.20th Connect menu:
     - バトル (BATTLE): 20th (シングル / タッグ) or そのた (OTHER) -> link battle room
     - コピー (COPY): おくる (SEND) / もらう (RECEIVE) -> Copymon transfer with 2-slot overwrite UI */
  function openDm20Connect() {
    if (!state || state.dead) return;
    if (dm20Asleep()) return;
    if (dm20Col()) dm20Col().ensureDevice(state);
    dm20BattleKind = 'link';
    dm20ConnStep = 'top';
    dm20ConnSel = 0;
    dm20ConnMode = 'single';
    dm20ConnOpts = [];
    dm20ConnPartnerOpts = [];
    dm20ConnFighter = 0;
    dm20ConnPartner = null;
    dm20LinkSession = null;
    dm20CopyWait.pending = null;
    view = 'dm20Connect';
  }
  function dm20ConnectCopyOpts() {
    var E = window.Engine, C = dm20Col(), out = [];
    if (!C || !state) return out;
    if (dm20DualOn()) {
      for (var i = 0; i < 2; i++) {
        var p = E.dm20Pet(state, i);
        if (p && !p.dead && !p.sleeping && C.makeCopymonFromSlot(p)) {
          out.push({ idx: i, mon: p.mon, label: i === 0 ? 'LEFT' : 'RIGHT' });
        }
      }
    } else if (!state.sleeping && C.makeCopymonFromSlot(state)) {
      out.push({ idx: 0, mon: state.mon, label: 'PET' });
    }
    return out;
  }
  function dm20ConnectLen() {
    if (dm20ConnStep === 'battlePick' || dm20ConnStep === 'copyPick') return Math.max(1, dm20ConnOpts.length);
    if (dm20ConnStep === 'battlePartner') return Math.max(1, dm20ConnPartnerOpts.length);
    return 2;
  }
  function dm20ConnectA() {
    dm20ConnSel = (dm20ConnSel + 1) % dm20ConnectLen();
  }
  function dm20ConnectBack() {
    var E = window.Engine;
    if (dm20ConnStep === 'copyOverwrite') {
      dm20CopyWait.pending = null;
      return false;
    }
    if (dm20ConnStep === 'copyPick') { dm20ConnStep = 'copyDir'; dm20ConnSel = 0; return true; }
    if (dm20ConnStep === 'copyDir') { dm20ConnStep = 'top'; dm20ConnSel = 1; return true; }
    if (dm20ConnStep === 'battlePartner') {
      dm20ConnStep = 'battlePick'; dm20ConnSel = 0;
      if (dm20DualOn()) E.dm20ApplyView(state);
      return true;
    }
    if (dm20ConnStep === 'battlePick') {
      dm20ConnStep = (dm20ConnMode === 'other') ? 'battleDev' : 'battleMode';
      dm20ConnSel = (dm20ConnMode === 'tag' || dm20ConnMode === 'other') ? 1 : 0;
      if (dm20DualOn()) E.dm20ApplyView(state);
      return true;
    }
    if (dm20ConnStep === 'battleMode') { dm20ConnStep = 'battleDev'; dm20ConnSel = 0; return true; }
    if (dm20ConnStep === 'battleDev') { dm20ConnStep = 'top'; dm20ConnSel = 0; return true; }
    return false;
  }
  function dm20ConnectStartBattle(fighterIdx, partner) {
    var E = window.Engine;
    var fIdx = (typeof fighterIdx === 'number') ? fighterIdx : 0;
    if (dm20DualOn()) E.dm20Focus(state, fIdx);
    var connMode = (dm20ConnMode === 'tag' || dm20ConnMode === 'other') ? dm20ConnMode : 'single';
    var chosenPartner = (connMode === 'tag') ? (partner || dm20ConnPartner || null) : null;
    dm20LinkSession = { mode: connMode, fighterIdx: fIdx, partner: chosenPartner };
    dm20BattleKind = 'link';
    view = 'play';
    startLinkWait();
  }
  function cancelCopyWait() {
    if (window.LinkRoom && typeof window.LinkRoom.closeCopy === 'function') window.LinkRoom.closeCopy();
    dm20CopyWait.on = false;
    dm20CopyWait.msg = 'WAIT...';
    dm20CopyWait.pending = null;
    view = 'play';
    sel = -1;
  }
  function startDm20CopyWait(mode, petIdx) {
    var E = window.Engine, C = dm20Col();
    if (!state || !C) { view = 'play'; return; }
    C.ensureDevice(state);
    var payload = null;
    if (mode === 'send') {
      var pet = dm20DualOn() ? E.dm20Pet(state, petIdx) : state;
      var cm = C.makeCopymonFromSlot(pet);
      if (!cm) { toast('COPY：需成長期以上'); view = 'play'; playPose('refuse', 1500); return; }
      var mInfo = (window.EvolutionData && window.EvolutionData.MONSTERS && window.EvolutionData.MONSTERS[cm.mon]) || {};
      payload = {
        mon: cm.mon,
        name: mInfo.nameZh || cm.mon,
        strength: cm.strength || 0,
        tamerName: state.tamerName || 'DM20'
      };
    }
    if (!window.LinkRoom || typeof window.LinkRoom.openCopy !== 'function') {
      view = 'play';
      playPose('refuse', 1500);
      return;
    }
    dm20CopyWait = { on: true, mode: mode, msg: 'WAIT...', pending: null };
    view = 'linkCopyWait';
    var okOpen = window.LinkRoom.openCopy({
      mode: mode,
      code: lobbyCode(),
      payload: payload,
      onStatus: function (txt) {
        dm20CopyWait.msg = txt || 'WAIT...';
      },
      onError: function () {
        dm20CopyWait.msg = 'ERR';
      },
      onDone: function (res) {
        dm20CopyWait.on = false;
        if (mode === 'send') {
          view = 'play';
          sel = -1;
          playPose('happy', 2000, 'heal');
          toast('COPY 送出完成！');
          return;
        }
        var got = res && res.payload;
        var rec = got && C.makeCopymonFromLink(got);
        if (!rec) {
          view = 'play';
          sel = -1;
          playPose('refuse', 1500);
          toast('COPY 接收失敗');
          return;
        }
        if (typeof got.strength === 'number') rec.strength = Math.max(0, Math.min(4, got.strength | 0));
        C.ensureDevice(state);
        var full = !!(state.copymon[0] && state.copymon[1]);
        if (!full) {
          var saved = C.addCopymon(state, rec);
          persist();
          view = 'play';
          sel = -1;
          playPose('happy', 2000, 'heal');
          var rName = (got && got.name) || rec.mon;
          toast('收到 COPYMON ' + ((saved && typeof saved.slot === 'number') ? (saved.slot + 1) : 1) + '：' + rName);
        } else {
          // Both Copymon slots full -> let user choose slot 1 or 2 to overwrite.
          dm20CopyWait.pending = rec;
          dm20ConnStep = 'copyOverwrite';
          dm20ConnSel = 0;
          view = 'dm20Connect';
          toast('COPYMON 已滿：選 1 / 2 覆蓋（A 切換 / B 確認）');
        }
      }
    });
    if (!okOpen) {
      dm20CopyWait.on = false;
      dm20CopyWait.msg = 'ERR';
    }
  }
  function dm20ConnectConfirm() {
    var E = window.Engine, C = dm20Col();
    if (!state) { view = 'play'; return; }
    if (dm20ConnStep === 'top') {
      if (dm20ConnSel === 0) { dm20ConnStep = 'battleDev'; dm20ConnSel = 0; }
      else { dm20ConnStep = 'copyDir'; dm20ConnSel = 0; }
      return;
    }
    if (dm20ConnStep === 'battleDev') {
      if (dm20ConnSel === 0) {
        dm20ConnStep = 'battleMode'; dm20ConnSel = 0;
      } else {
        dm20ConnMode = 'other';
        dm20ConnOpts = dm20ColoFighterOpts();
        if (dm20ConnOpts.length > 1) { dm20ConnStep = 'battlePick'; dm20ConnSel = 0; }
        else dm20ConnectStartBattle(dm20ConnOpts[0] ? dm20ConnOpts[0].idx : 0);
      }
      return;
    }
    if (dm20ConnStep === 'battleMode') {
      dm20ConnMode = (dm20ConnSel === 1) ? 'tag' : 'single';
      dm20ConnOpts = dm20ColoFighterOpts();
      if (dm20ConnMode === 'tag') {
        var tagFighters = [];
        for (var ti = 0; ti < dm20ConnOpts.length; ti++) {
          if (dm20ColoPartnerList(dm20ConnOpts[ti].idx).length) tagFighters.push(dm20ConnOpts[ti]);
        }
        if (!tagFighters.length) {
          toast('TAG：需要第二隻或複製獸');
          playPose('refuse', 1500);
          if (dm20DualOn()) E.dm20ApplyView(state);
          view = 'play';
          return;
        }
        dm20ConnOpts = tagFighters;
        dm20ConnStep = 'battlePick';
        dm20ConnSel = 0;
        return;
      }
      if (dm20ConnOpts.length > 1) { dm20ConnStep = 'battlePick'; dm20ConnSel = 0; }
      else dm20ConnectStartBattle(dm20ConnOpts[0] ? dm20ConnOpts[0].idx : 0);
      return;
    }
    if (dm20ConnStep === 'battlePick') {
      var fp = dm20ConnOpts[dm20ConnSel] || dm20ConnOpts[0];
      if (!fp) return;
      dm20ConnFighter = fp.idx;
      if (dm20ConnMode === 'tag') {
        dm20ConnPartnerOpts = dm20ColoPartnerList(fp.idx);
        if (!dm20ConnPartnerOpts.length) {
          toast('TAG：需要第二隻或複製獸');
          playPose('refuse', 1500);
          if (dm20DualOn()) E.dm20ApplyView(state);
          view = 'play';
          return;
        }
        dm20ConnStep = 'battlePartner';
        dm20ConnSel = 0;
        return;
      }
      dm20ConnectStartBattle(fp.idx);
      return;
    }
    if (dm20ConnStep === 'battlePartner') {
      var poConn = dm20ConnPartnerOpts[dm20ConnSel] || dm20ConnPartnerOpts[0] || null;
      dm20ConnPartner = poConn;
      dm20ConnectStartBattle(dm20ConnFighter, poConn);
      return;
    }
    if (dm20ConnStep === 'copyDir') {
      if (dm20ConnSel === 0) {
        dm20ConnOpts = dm20ConnectCopyOpts();
        if (!dm20ConnOpts.length) {
          toast('COPY：需成長期以上');
          playPose('refuse', 1500);
          view = 'play';
          return;
        }
        if (dm20ConnOpts.length > 1) { dm20ConnStep = 'copyPick'; dm20ConnSel = 0; }
        else startDm20CopyWait('send', dm20ConnOpts[0].idx);
      } else {
        startDm20CopyWait('receive', null);
      }
      return;
    }
    if (dm20ConnStep === 'copyPick') {
      var cp = dm20ConnOpts[dm20ConnSel] || dm20ConnOpts[0];
      if (cp) startDm20CopyWait('send', cp.idx);
      return;
    }
    if (dm20ConnStep === 'copyOverwrite') {
      if (C && dm20CopyWait.pending) {
        C.addCopymon(state, dm20CopyWait.pending, dm20ConnSel);
        persist();
        toast('COPYMON ' + (dm20ConnSel + 1) + ' 已覆蓋');
        dm20CopyWait.pending = null;
        view = 'play';
        sel = -1;
        playPose('happy', 2000, 'heal');
      } else {
        view = 'play';
      }
      return;
    }
  }
  function drawDm20Connect() {
    lcdBg();
    var K = kanaApi(), I = items();
    if (dm20ConnStep === 'top') {
      if (K) drawKanaMenu(['バトル', 'コピー'], dm20ConnSel);
      else menuList(I, ['BATTLE', 'COPY'], dm20ConnSel);
      return;
    }
    if (dm20ConnStep === 'battleDev') {
      if (K) drawKanaMenu(['20th', 'そのた'], dm20ConnSel);
      else menuList(I, ['20TH', 'OTHER'], dm20ConnSel);
      return;
    }
    if (dm20ConnStep === 'battleMode') {
      if (K) drawKanaMenu(['シングル', 'タッグ'], dm20ConnSel);
      else menuList(I, ['SINGLE', 'TAG'], dm20ConnSel);
      return;
    }
    if (dm20ConnStep === 'copyDir') {
      if (K) drawKanaMenu(['おくる', 'もらう'], dm20ConnSel);
      else menuList(I, ['SEND', 'RECV'], dm20ConnSel);
      return;
    }
    if (dm20ConnStep === 'battlePick' || dm20ConnStep === 'battlePartner' || dm20ConnStep === 'copyPick') {
      var src = (dm20ConnStep === 'battlePartner') ? dm20ConnPartnerOpts : dm20ConnOpts;
      var o = src[dm20ConnSel] || src[0];
      dm20ColoLeftArrow();
      dm20ColoPicture(o && o.mon, 0);
      return;
    }
    if (dm20ConnStep === 'copyOverwrite') {
      var cm = state && state.copymon && state.copymon[dm20ConnSel];
      I.drawNumber(ctx, dm20ConnSel + 1, fx(0), fy(0), ITEM, 0);
      if (cm && cm.mon) blitMon(cm.mon, fx(8), fy(0), MON, 'idle0', false);
      dm20ColoLeftArrow();
      return;
    }
  }
  function drawDm20CopyWait() {
    lcdBg();
    var K = kanaApi(), I = items();
    if (dm20CopyWait.msg === 'ERR') {
      if (K) K.drawKana(ctx, 'エラー', fx(8), fy(4), ITEM);
      else if (I && I.drawText) I.drawText(ctx, 'ERROR', fx(4), fy(5), ITEM);
      return;
    }
    var blink = (animTick() % 2) === 0;
    if (K) {
      K.drawKana(ctx, 'コピー', fx(8), fy(0), ITEM);
      if (blink) K.drawKana(ctx, '→', fx(0), fy(8), ITEM);
      K.drawKana(ctx, dm20CopyWait.mode === 'send' ? 'おくる' : 'もらう', fx(7), fy(8), ITEM);
    } else if (I && I.drawText) {
      I.drawText(ctx, dm20CopyWait.mode === 'send' ? 'SEND' : 'RECV', fx(4), fy(5), ITEM);
    }
  }

  /* v222 DM20 Phase 2A, Album (book): a light list of the species this save
     has raised (state.album, oldest first, current form included). A / B
     step through it, C exits. Phase 2C adds the full 4-tab Album + unlocks. */
  function dm20AlbumList() {
    var out = [];
    var src = (state && state.album) || [];
    var M = (window.EvolutionData && window.EvolutionData.MONSTERS) || {};
    for (var i = 0; i < src.length; i++) {
      if (src[i] && M[src[i]] && M[src[i]].stage !== 'egg' && out.indexOf(src[i]) < 0) out.push(src[i]);
    }
    if (state && state.mon && M[state.mon] && M[state.mon].stage !== 'egg' && out.indexOf(state.mon) < 0) out.push(state.mon);
    return out;
  }
  /* v224 DM20 Phase 2C, Album: 4 tabs DIGI (species raised) / COPY (2
     Copymon) / REC (S and T record, rounds) / NAME (Tamer Name). A cycles
     the tabs, B enters; inside, A / B browse; C backs out. */
  function openDm20Album() {
    if (!state) return;
    if (dm20Col()) dm20Col().ensureDevice(state);
    dm20AlbumTab = 0;
    dm20AlbumIn = false;
    dm20CopySrc = null;
    var list = dm20AlbumList();
    var cur = list.indexOf(state.mon);
    dm20AlbumSel = cur >= 0 ? cur : 0;
    view = 'dm20Album';
  }
  function dm20AlbumStep(d) {
    var n = dm20AlbumList().length;
    if (!n) { dm20AlbumSel = 0; return; }
    dm20AlbumSel = ((dm20AlbumSel + d) % n + n) % n;
  }
  function dm20RecPages() {
    var C = dm20Col();
    if (!C || !state) return [];
    var r = C.recordSummary(state);
    // v228 (NHOKO): せんせき shows wins / battles for Single and for Tag (device totals).
    return [
      { label: 'S', kana: 'シングル', wins: Math.min(999, r.S.wins || 0), battles: Math.min(999, r.S.battles || 0) },
      { label: 'T', kana: 'タッグ', wins: Math.min(999, r.T.wins || 0), battles: Math.min(999, r.T.battles || 0) }
    ];
  }
  function dm20CopySources() {
    var E = window.Engine, out = [];
    if (dm20DualOn()) {
      for (var i = 0; i < 2; i++) {
        var p = E.dm20Pet(state, i);
        if (p && !p.dead && dm20Col().makeCopymonFromSlot(p)) out.push({ type: 'pet', idx: i, label: i === 0 ? 'LEFT' : 'RIGHT' });
      }
    } else if (state && dm20Col().makeCopymonFromSlot(state)) out.push({ type: 'pet', idx: 0, label: 'PET' });
    if (state && state.lastLinkFoe && dm20Col().makeCopymonFromLink(state.lastLinkFoe)) out.push({ type: 'link', label: 'LINK' });
    return out;
  }
  function dm20AlbumA() {
    if (!dm20AlbumIn) { dm20AlbumTab = (dm20AlbumTab + 1) % 4; return; }
    if (dm20AlbumTab === 0) dm20AlbumStep(1);
    else if (dm20AlbumTab === 1) {
      if (dm20CopySrc) dm20CopySrcSel = (dm20CopySrcSel + 1) % Math.max(1, dm20CopySrc.length);
      else dm20CopySel = 1 - dm20CopySel;
    } else if (dm20AlbumTab === 2) dm20RecPage = (dm20RecPage + 1) % Math.max(1, dm20RecPages().length);
  }
  function dm20AlbumB() {
    if (!dm20AlbumIn) {
      dm20AlbumIn = true;
      dm20CopySrc = null; dm20CopySel = 0; dm20RecPage = 0;
      return;
    }
    if (dm20AlbumTab === 0) { dm20AlbumStep(-1); return; }
    if (dm20AlbumTab === 1) {
      if (!dm20CopySrc) {
        var src = dm20CopySources();
        if (!src.length) { playPose('refuse', 900); return; }
        dm20CopySrc = src; dm20CopySrcSel = 0;
        return;
      }
      var o = dm20CopySrc[dm20CopySrcSel];
      var res = o && (o.type === 'link' ? window.Engine.dm20CopyLink(state, dm20CopySel) : window.Engine.dm20CopyPet(state, o.idx, dm20CopySel));
      dm20CopySrc = null;
      if (res && res.ok) { persist(); toast('COPYMON ' + (dm20CopySel + 1) + (res.overwrote ? ' 已覆蓋' : ' 已儲存')); }
      return;
    }
    if (dm20AlbumTab === 2) { dm20RecPage = (dm20RecPage + 1) % Math.max(1, dm20RecPages().length); return; }
    if (dm20AlbumTab === 3) {
      var cur = state.tamerName || 'DM20';
      var v = (typeof window.prompt === 'function') ? window.prompt('Tamer Name（1–4 個英數字）', cur) : null;
      if (v != null) { state.tamerName = dm20Col().normalizeTamerName(v); persist(); }
    }
  }
  function dm20AlbumBack() {
    if (dm20CopySrc) { dm20CopySrc = null; return true; }
    if (dm20AlbumIn) { dm20AlbumIn = false; return true; }
    return false;
  }
  function drawDm20Album() {
    lcdBg();
    if (!state) return;
    var I = items(), C = dm20Col();
    var K = kanaApi();
    if (!dm20AlbumIn) {
      var tabs = C ? C.ALBUM_TABS : ['DIGI', 'COPY', 'REC', 'NAME'];
      // v228: Japanese Ver.20th album tabs デジモン / ストック / せんせき / なまえ (NHOKO).
      if (K) K.drawKana(ctx, dm20JpWord(tabs[dm20AlbumTab]), fx(1), fy(4), ITEM);
      else I.drawText(ctx, tabs[dm20AlbumTab], fx(2), fy(5), ITEM);
      I.drawNumber(ctx, dm20AlbumTab + 1, fx(27), fy(4), ITEM, 0);
      return;
    }
    if (dm20AlbumTab === 0) {
      var list = dm20AlbumList();
      if (!list.length) { if (K) K.drawKana(ctx, 'なし', fx(10), fy(4), ITEM); else I.drawText(ctx, 'NONE', fx(4), fy(5), ITEM); return; }
      if (dm20AlbumSel >= list.length) dm20AlbumSel = 0;
      blitMonBottomAligned(list[dm20AlbumSel], fx(8), fy(0), MON, 'idle0', false);
      // Index (1-based) top-left, species count bottom-left.
      I.drawNumber(ctx, dm20AlbumSel + 1, fx(0), fy(0), ITEM, 0);
      I.drawNumber(ctx, list.length, fx(0), fy(9), ITEM, 0);
      return;
    }
    if (dm20AlbumTab === 1) {
      if (dm20CopySrc) {
        var srcWords = dm20CopySrc.map(function (o) { return o.label; });
        if (K) drawKanaList(srcWords, dm20CopySrcSel); else menuList(I, srcWords, dm20CopySrcSel);
        return;
      }
      var cm = state.copymon && state.copymon[dm20CopySel];
      I.drawNumber(ctx, dm20CopySel + 1, fx(0), fy(0), ITEM, 0);
      if (cm && cm.mon) blitMonBottomAligned(cm.mon, fx(12), fy(0), MON, 'idle0', false);
      else if (K) K.drawKana(ctx, 'なし', fx(12), fy(4), ITEM);
      else I.drawText(ctx, 'NONE', fx(8), fy(5), ITEM);
      return;
    }
    if (dm20AlbumTab === 2) {
      var pages = dm20RecPages();
      var pg = pages[dm20RecPage % Math.max(1, pages.length)];
      if (!pg) return;
      // v228: NHOKO せんせき = wins / battles, Single and Tag on their own page.
      if (K) K.drawKana(ctx, pg.kana, fx(1), fy(0), ITEM);
      drawRightNumber(I, pg.wins, 13, 9);
      drawSlashDots(15, 9);
      drawRightNumber(I, pg.battles, 30, 9);
      return;
    }
    I.drawText(ctx, (C ? C.normalizeTamerName(state.tamerName) : (state.tamerName || 'DM20')), fx(4), fy(5), ITEM);
  }

  function fillJogress() {
    var box = $('jogress-box');
    if (!box || !state || !window.Engine.jogressPartners) { if (box) box.classList.add('hidden'); return; }
    var partners = window.Engine.jogressPartners(state) || [];
    if (!partners.length) { box.classList.add('hidden'); box.innerHTML = ''; return; }
    box.classList.remove('hidden');
    box.innerHTML = partners.map(function (p) {
      var pm = window.EvolutionData.MONSTERS[p.partner] || {};
      return '<p>' + (pm.nameZh || '') + '</p>' +
        '<button class="btn" data-jogress="' + p.partner + '">標籤對戰（對 CPU）</button> ' +
        '<button class="btn primary" data-jogress-evolve="' + p.partner + '">合體</button>';
    }).join('');
  }

  function cpuBattle(isTag, chargeTier) {
    if (!window.Engine.canBattle(state)) { playPose('refuse', 2000); view = 'play'; return; }
    if (chargeTier == null && currentDevice().family === 'dm20') {
      if (dm20Ui()) dm20Ui().beginCharge(dm20Host(), isTag);
      return;
    }
    var foe = (chargeTier != null && charge.foe) ? charge.foe : window.Battle.pickCpuFoe(state.mon);
    var selfSnap = window.Battle.snapshot(state);
    // 1997: pressing Battle makes this device the initiator. A CPU stand-in
    // has no hearts, protein, or care mistakes, so its boost is 0 and the
    // difference is the player's boost alone.
    selfSnap.initiator = true;
    if (window.Engine.nextCpuInitiator) window.Engine.nextCpuInitiator(state);
    if (currentDevice().family === 'dm20' && window.Battle.resolveDm20 && dm20Ui()) {
      dm20Ui().fightCpu(dm20Host(), foe, isTag);
      return;
    }
    // 1997: charge is not used. Boost is the firmware hearts formula.
    var boost = 0;
    if (!isTag && chargeTier != null && window.Battle.chargeBoost) boost += window.Battle.chargeBoost(chargeTier);
    if (isTag && charge.shots && window.Battle.chargeBoost) boost += window.Battle.chargeBoost(4);
    if (charge.shotBonus) boost += charge.shotBonus;
    if (boost) selfSnap.enhancement = (selfSnap.enhancement || 0) + boost;
    var seed = Date.now() >>> 0;
    var foeExtra = { enhancement: 0 };
    var fight = window.Battle.start1997CpuBattle(state.mon, foe, selfSnap, foeExtra, seed);
    hideAllOverlays();
    cpuBattleCloseAt = 0;
    battleFx = {
      t: 0, at: Date.now(), foe: fight.foe, result: fight.result, hits: fight.hits,
      seed: fight.seed, active: true, shots: charge.shots || null, recorded: false
    };
    view = 'battle';
    if (isTag && fight.result === 'win') window.Engine.addTagWin(state);
    persist();
  }

  // True while a fight is on screen, and while the win/loss face that follows
  // it is still playing. The call light and the injury skull stay off until
  // that face is done; the injury itself was already recorded.
  function battleHoldAlerts() {
    if (view === 'link') return true;
    if (view === 'battle' && (battleFx.active || (typeof isDmgz === 'function' && isDmgz()))) return true;
    return !!(poseFx.name && poseFx.extra === 'battle' && performance.now() < poseFx.until);
  }

  /* v187 (Eric t242): back on the main screen after a fight. The 60 s idle
     count (ROM 0x0866, M(2D) cleared by every key) restarts from the end of
     the fight, not from the key that started it: a link wait plus a 27.5 s
     fight used to be over 60 s, so the frame right after the result cleared
     the icon at once. The 1997 cursor stays on BATTLE (the mode is the
     cursor; nothing in the ROM leaves mode 5 when a fight ends). C on the
     result is still a cancel and goes home with no icon (ROM: C = home). */
  function battleOverToPlay() {
    lastKeyAt = Date.now();
    if (is1997Brick()) {
      var bi = selectable().indexOf('BATTLE');
      if (bi >= 0) sel = bi;
    } else if (typeof currentDevice === 'function' && currentDevice() && currentDevice().family === 'dm20') {
      // Real Ver.20th hardware keeps the COLOSSEUM trophy icon lit after returning home.
      var ci = selectable().indexOf('COLOSSEUM');
      if (ci >= 0 && sel !== selectable().indexOf('CONNECT')) sel = ci;
    }
  }

  function finishBattleFx() {
    if (is1997Brick() && battleFx.active && !battleFx.recorded) {
      var r = normalizeBattleResult(battleFx.result);
      if (r === 'win' || r === 'loss') {
        window.Engine.recordBattle(state, r);
        battleFx.recorded = true;
        persist();
      }
    }
    view = 'play';
    battleFx.active = false;
    battleOverToPlay();
    if (typeof dm20ColoAfterFight === 'function' && dm20ColoAfterFight()) return;
    var famEnd = (typeof currentDevice === 'function' && currentDevice()) ? currentDevice().family : '';
    // Real Ver.20th hardware already played the full celebration/hurt result screen
    // inside drawDm20Battle and returns straight to the idle screen without an extra pose.
    if (!is1997Brick() && famEnd !== 'dm20' && battleFx.result !== 'draw') {
      playPose(battleFx.result === 'win' ? 'happy' : 'angry', 2000, 'battle');
    }
  }

  function confirmSel() {
    if (view === 'charge') {
      if (dm20Ui()) dm20Ui().chargeB(dm20Host());
      return;
    }
    if (view === 'train') { trainInput('B'); return; }
    if (view === 'clock') { view = 'play'; return; }
    if (view === 'status') {
      statusPage = statusPage + 1;
      if (statusPage >= statusPages().length) {
        statusPage = 0;
        // v223 DM20 Phase 2B: with both pets on screen, the left pet's pages
        // come first, then the right pet's.
        if (dm20Both()) {
          statusPet = statusPet ? 0 : 1;
          window.Engine.dm20Focus(state, statusPet);
        }
      }
      return;
    }
    if (view === 'food') { doFeed(); return; }
    if (view === 'lightMenu') { confirmLight(); return; }
    if (view === 'album') { confirmAlbum(); return; }
    if (view === 'albumView' || view === 'albumRecord') { view = 'album'; return; }
    if (view === 'connect') { confirmConnect(); return; }
    if (view === 'dm20Album') { dm20AlbumB(); return; }
    if (view === 'dm20Colo') { dm20ColoConfirm(); return; }
    if (view === 'dm20Connect') { dm20ConnectConfirm(); return; }
    if (view === 'dm20EggPick') { dm20EggPickB(); return; }
    if (view === 'battleMenu') {
      if (is1997Brick()) {
        startLinkWait();
        return;
      }
      var itemsB = battleMenuItems();
      var pick = itemsB[battleSel];
      if (pick === '1P' || pick === 'SINGLE') cpuBattle(false);
      else if (pick === 'TAG') cpuBattle(true);
      else { startLinkWait(); }
      return;
    }
    if (view === 'evo' || view === 'battle' || view === 'link' || view === 'dying') return;
    if (typeof grave97Home === 'function' && grave97Home()) {
      if (flushAnim.on) return;
      if (sel < 0) { view = 'clock'; return; }
      var gid = selectable()[sel];
      if (GRAVE97_OFF[gid] || gid === 'COLOSSEUM' || gid === 'CONNECT') return;
      if (gid === 'STATUS') openStatus();
      else if (gid === 'LIGHT') doLights();
      else if (gid === 'FLUSH') startGraveFlush97();
      else if (gid === 'ALBUM' && currentDevice().family === 'dm20') openDm20Album();
      return;
    }
    if (view === 'grave') return;
    if (!state || view !== 'play') return;
    // v305: DM20 right-slot grave behaves like a DM20 grave:
    // B with no icon -> clock; STATUS (dead pet, 0g) & ALBUM allowed; other icons disabled.
    if (typeof dm20RightGraveShown === 'function' && dm20RightGraveShown()) {
      if (sel < 0) { view = 'clock'; return; }
      var rgId = selectable()[sel];
      if (rgId === 'STATUS') openStatus();
      else if (rgId === 'ALBUM') openDm20Album();
      return;
    }
    if (sel < 0 && dm20EggSlotShown()) { openSecondEggPicker(); return; }
    if (sel < 0) { view = 'clock'; return; }
    var id = selectable()[sel];
    // v223: on the empty right-hand view only flush / album / connect act.
    if (dm20EggSlotShown() && id !== 'FLUSH' && id !== 'ALBUM' && id !== 'CONNECT') { playPose('refuse', 900); return; }
    if (id === 'STATUS') openStatus();
    else if (id === 'FEED') openFood();
    else if (id === 'TRAIN') startTrain();
    else if (id === 'BATTLE') openBattleMenu();
    else if (id === 'COLOSSEUM' && currentDevice().family === 'dm20') openDm20Colosseum();
    else if (id === 'CONNECT' && currentDevice().family === 'dm20') openDm20Connect();
    else if (id === 'ALBUM' && currentDevice().family === 'dm20') openDm20Album();
    else if (id === 'FLUSH') doFlush();
    else if (id === 'LIGHT') doLights();
    else if (id === 'MEDIC') doHeal();
    else if (id === 'ALBUM') { albumSel = 0; view = 'album'; }
    else if (id === 'CONNECT') { connectSel = 0; view = 'connect'; }
  }

  function maybeNewEggCombo() {
    if (typeof isDmgz === 'function' && isDmgz()) return false;
    // v223 DM20 Phase 2B: A+B on "? EGG" / the right-hand grave picks the 2nd egg.
    if (keyA && keyB && dm20EggSlotShown()) {
      openSecondEggPicker();
      chordAt = Date.now();
      return true;
    }
    if (view !== 'grave' && !(state && state.dead)) return false;
    // 1997 ROM (0x0CEF): only A+C on the grave. DMC / DM20 use A+B only (A+C stays mute).
    if ((keyA && keyC && is1997Brick()) || (keyA && keyB && !is1997Brick())) {
      hideAllOverlays();
      fillEggGrid();
      showOverlay('overlay-egg', true);
      chordAt = Date.now();
      return true;
    }
    return false;
  }

  // Official (1997 Ver.1 and DM20, same CLOCK SETTING): on the clock,
  // press A and C together to enter SET. (A+C on the main screen is mute
  // on the original; we do not enter SET from play.)
  function toggleSound() {
    soundOn = !soundOn;
    if (state) state.soundMuted = !soundOn;
    try { localStorage.setItem('digivice-sound', soundOn ? '1' : '0'); } catch (e) {}
    updateSoundBtn();
    toast(soundOn ? '音效：開' : '音效：關');
    if (soundOn) beep();
  }

  // Official 1997 & DM20: A+C on the main screen toggles the key beep.
  // On the clock, A+C is SET instead (maybeClockSetCombo).
  function maybeMuteCombo() {
    if (!state) return false;
    if (view === 'link' || view === 'linkWait') return false;
    var fam = currentDevice() && currentDevice().family;
    if (fam !== 'dm1997' && fam !== 'dm20') return false;
    if (view === 'clock' || isClockSetView()) return false;
    if (view === 'dying') return false;
    if (is1997Brick() && (view === 'grave' || state.dead)) return false;
    if (!(keyA && keyC)) return false;
    toggleSound();
    chordAt = Date.now();
    return true;
  }

  function maybeClockSetCombo() {
    if (view !== 'clock') return false;
    if (!state || !engine() || !engine().beginClockSet) return false;
    if (isClockSetView()) return false;
    if (keyA && keyC) {
      engine().beginClockSet(state);
      chordAt = Date.now();
      persist();
      return true;
    }
    return false;
  }

  // Clock-SET hold. See js/clock-hold.js. One tap = exactly +1;
  // auto-repeat only after the family\'s hold delay, and never on a ghost click.
  var clockHoldCtl = null;
  function getClockHold() {
    if (clockHoldCtl) return clockHoldCtl;
    var CH = (typeof window !== 'undefined' && window.ClockHold) || (typeof globalThis !== 'undefined' && globalThis.ClockHold);
    if (!CH) {
      clockHoldCtl = {
        onPointerDown: function (part) { clockSetAdjust(part); },
        onPointerUp: function () {},
        onKeyDown: function (part) { clockSetAdjust(part); },
        onKeyUp: function () {},
        shouldIgnoreClick: function () { return false; },
        stop: function () {}
      };
      return clockHoldCtl;
    }
    clockHoldCtl = CH.create({
      adjust: function (part) { clockSetAdjust(part); },
      family: function () {
        var d = currentDevice();
        return (d && d.family) || 'dm1997';
      }
    });
    return clockHoldCtl;
  }
  function clockSetAdjust(part) {
    if (!state || !engine() || !engine().adjustClockSet) return;
    engine().adjustClockSet(state, part, 1);
    persist();
  }

  // ---- v176 (Eric 2026-12-05): skip keys on the 1997 bricks (Ver.1-5) ----
  // C ends any happy + sun / angry + cross / skull animation at once and goes
  // to the main screen. Every result is already applied by then (or is applied
  // here exactly once), so nothing is counted twice and nothing is left busy.
  function goMain97() {
    view = 'play';
    sel = -1;
  }

  // B or C while the meal animation plays. The food is already applied in
  // doFeed (Engine.feedMeat / feedProtein before the animation starts), so
  // skipping changes nothing but the screen. B goes back to the food menu
  // (unless the pet is asleep or the meal does not return there); C goes home.
  function skipEatAnim97(toFoodMenu) {
    var fam = (typeof currentDevice === 'function' && currentDevice()) ? currentDevice().family : '';
    if (!(is1997Brick() || fam === 'dm20') || !state || !eatAnim || !eatAnim.on || eatAnim.refused) return false;
    if (view !== 'play') return false;
    var wantFood = toFoodMenu === true && !!eatAnim.returnToFood && !state.sleeping;
    eatAnim.on = false;
    eatAnim.t = 0;
    eatAnim.returnToFood = false;
    if (eatAnim.pets) { eatAnim.pets = null; eatAnim.petIdx = 0; }
    feedReturnPending = false;
    if (wantFood) {
      view = 'food';
      var fi = selectable().indexOf('FEED');
      if (fi >= 0) sel = fi;
    } else {
      goMain97();
    }
    return true;
  }

  // C on a link-battle result screen (the fight is over, the verdict is shown).
  function skipLinkResult97() {
    var fam = (typeof currentDevice === 'function' && currentDevice()) ? currentDevice().family : '';
    if (!(is1997Brick() || fam === 'dm20') || view !== 'link' || linkBattleDone) return false;
    var v = (window.LinkRoom && window.LinkRoom.view) ? window.LinkRoom.view() : null;
    if (!v || !(v.outcomeReady || linkEnded) || (v.ms || 0) < 23500) return false;
    // finishLinkToPlay records the battle once (linkBattleDone) and closes the room.
    finishLinkToPlay(linkEnded ? !!linkResultWon : !!v.won);
    sel = -1;
    return true;
  }

  // C during an emotion animation (poses, Ver.1/DM20 tag "after", Ver.2-5 finish
  // scene, solo/Colosseum battle result). Returns true when it ended one.
  function endEmotionByC97() {
    var fam = (typeof currentDevice === 'function' && currentDevice()) ? currentDevice().family : '';
    if (!(is1997Brick() || fam === 'dm20') || !state) return false;
    var now = performance.now();
    // happy / angry / heal_more poses: flush and heal cheers, the training end, ...
    if (poseFx.name && now < poseFx.until &&
        (poseFx.name === 'happy' || poseFx.name === 'angry' || poseFx.name === 'heal_more')) {
      poseFx = { name: null, until: 0, extra: null, soloMon: null };
      goMain97();
      return true;
    }
    if (view === 'train' && train) {
      // Ver.1: the reaction after a round. Apply the session if 3 hits / 3 blocks
      // already decided it; otherwise it is a cancel (counted once, no strength
      // or weight change), exactly like C before the command.
      if (train.mode === 'highlow' && !train.done && train.phase === 'after') {
        decideVer1Train();
        if (!train.decided && window.Engine && window.Engine.cancelTraining) window.Engine.cancelTraining(state);
        train.done = true;
        persist();
        goMain97();
        return true;
      }
      // DM20 tag training: C during round reaction ("after") cancels cleanly.
      if (train.mode === 'tag' && !train.done && train.phase === 'after') {
        if (window.Engine && window.Engine.cancelTraining) window.Engine.cancelTraining(state);
        train.done = true;
        persist();
        goMain97();
        return true;
      }
      // DM20 wall / tag finish scene: result already applied; C skips cleanly.
      if ((train.mode === 'wall' || train.mode === 'tag') && train.done) {
        if (typeof nextTrainGen === 'function') nextTrainGen();
        goMain97();
        return true;
      }
      // Ver.2-5: the finish scene (shot, burst, broken target, miss). The result
      // was applied the moment the meter was stopped (beginVer25Shot).
      if (V25_MODES[train.mode] && train.done && train.phase && train.phase !== 'end') {
        train.phase = 'end';
        goMain97();
        return true;
      }
    }
    // Solo 1997 / DM20 Colosseum battle: only the result screen (after shots finish).
    if (view === 'battle' && battleFx && battleFx.active) {
      if (fam === 'dm20' && battleFx.log) {
        var dmUiSkip = (typeof dm20Ui === 'function') ? dm20Ui() : null;
        var dmStepsTotal = (dmUiSkip && dmUiSkip.battleStepsMs) ? dmUiSkip.battleStepsMs(battleFx) : battleFx.log.length * 3600;
        var bMs = (typeof battleFx.ms === 'number') ? battleFx.ms
          : (battleFx.at ? Math.max(0, Date.now() - battleFx.at) : (battleFx.t || 0) * 500);
        if (bMs >= dmStepsTotal) {
          finishBattleFx();
          poseFx = { name: null, until: 0, extra: null };
          sel = -1;
          return true;
        }
      } else {
        var res = normalizeBattleResult(battleFx.result);
        if ((res === 'win' || res === 'loss') && battle97Phase(battle97Clock(), res === 'win', res === 'loss') === 'result') {
          cpuBattleCloseAt = 0;
          finishBattleFx(); // records the result once (battleFx.recorded), view = 'play'
          sel = -1;
          return true;
        }
      }
    }
    return false;
  }

  var CHOT_AT_MS = 50;

  function pressA() {
    if (Date.now() - chordAt < CHOT_AT_MS) return;
    lastKeyAt = Date.now();
    beep();
    if (!anyOverlay() && view === 'link') { if (window.LinkRoom) window.LinkRoom.press('A'); return; }
    if (!anyOverlay() && (view === 'linkWait' || view === 'linkCopyWait')) return;
    if (anyOverlay()) return;
    if (skipReactionMood()) return;
    if (maybeNewEggCombo()) return;
    if (maybeClockSetCombo()) return;
    if (typeof maybeMuteCombo === 'function' && maybeMuteCombo()) return;
    if (v1ActionBusy()) return;
    if (v1EggLocked()) { sel = -1; return; }
    if (isClockSetView()) {
      // Ghost click after pointerdown (iOS 15): already counted, do nothing.
      // A real click with no pointer (shouldn't happen on the pads) is +1
      // and does NOT start a hold — there is no pointerup to stop it.
      if (getClockHold().shouldIgnoreClick()) return;
      clockSetAdjust('h');
      return;
    }
    if (typeof isDmgz === 'function' && isDmgz() && window.DmgzUI) {
      if (window.DmgzUI.pressA(penHost())) return;
    }
    if (isDigivice() && window.Dv1999UI) {
      if (window.Dv1999UI.pressA(penHost())) return;
    }
    if (isPen20() && window.Pen20UI) {
      if (window.Pen20UI.pressA(penHost())) return;
    }
    if (isPendulum() && window.PendulumUI) {
      if (window.PendulumUI.pressA(penHost())) return;
    }
    if (view === 'charge') { if (dm20Ui()) dm20Ui().chargeA(dm20Host()); return; }
    if (view === 'train') { trainInput('A'); return; }
    cycleSel();
  }
  
  function pressB() {
    if (Date.now() - chordAt < CHOT_AT_MS) return;
    lastKeyAt = Date.now();
    beep();
    if (!anyOverlay() && view === 'link') { if (window.LinkRoom) window.LinkRoom.press('B'); return; }
    if (!anyOverlay() && (view === 'linkWait' || view === 'linkCopyWait')) return;
    if (anyOverlay()) return;
    // Eric t284u: B during a heal reaction only ends the animation (no heal).
    if (skipHealReactionByB()) return;
    if (skipReactionMood()) return;
    if (maybeNewEggCombo()) return;
    if (skipEatAnim97(true)) return;
    if (v1ActionBusy()) return;
    if (v1EggLocked()) { sel = -1; view = 'clock'; return; }
    if (isClockSetView()) {
      if (getClockHold().shouldIgnoreClick()) return;
      clockSetAdjust('m');
      return;
    }
    if (typeof isDmgz === 'function' && isDmgz() && window.DmgzUI) {
      if (window.DmgzUI.pressB(penHost())) return;
    }
    if (isDigivice() && window.Dv1999UI) {
      if (window.Dv1999UI.pressB(penHost())) return;
    }
    if (isPen20() && window.Pen20UI) {
      if (window.Pen20UI.pressB(penHost())) return;
    }
    if (isPendulum() && window.PendulumUI) {
      if (window.PendulumUI.pressB(penHost())) return;
    }
    confirmSel();
  }
  function pressC() {
    if (Date.now() - chordAt < CHOT_AT_MS) return;
    lastKeyAt = Date.now();
    beep();
    if (!anyOverlay() && view === 'link') {
      if (skipLinkResult97()) return;
      if (window.LinkRoom) window.LinkRoom.press('C');
      return;
    }
    if (!anyOverlay() && view === 'linkWait') { cancelLinkWait(); return; }
    if (!anyOverlay() && view === 'linkCopyWait') { cancelCopyWait(); return; }
    if (anyOverlay()) { hideAllOverlays(); return; }
    if (maybeNewEggCombo()) return;
    if (maybeClockSetCombo()) return;
    if (typeof maybeMuteCombo === 'function' && maybeMuteCombo()) return;
    if (skipEatAnim97(false)) return;
    if (endEmotionByC97()) return;
    if (v1ActionBusy()) return;
    if (v1EggLocked()) {
      sel = -1;
      // DM20: C still switches to the other (live) pet's screen with horizontal scroll.
      if (dm20DualOn() && window.Engine.dm20CycleView) {
        var prevEggV = state.activeView;
        if (window.Engine.dm20CycleView(state)) {
          if (typeof startDm20Scroll === 'function') startDm20Scroll(prevEggV, state.activeView);
          persist();
        }
      }
      return;
    }
    if (isClockSetView()) {
      engine().confirmClockSet(state);
      persist();
      // v90 + DM20 A/B/C parity: C locks the time in and leaves the running
      // clock up; B (or C) then returns to the main screen.
      var famClock = (typeof currentDevice === 'function' && currentDevice()) ? currentDevice().family : '';
      view = (is1997Brick() || famClock === 'dm20') ? 'clock' : 'play';
      sel = -1;
      return;
    }
    if (typeof isDmgz === 'function' && isDmgz() && window.DmgzUI) {
      if (window.DmgzUI.pressC(penHost())) return;
    }
    if (isDigivice() && window.Dv1999UI) {
      if (window.Dv1999UI.pressC(penHost())) return;
    }
    if (isPen20() && window.Pen20UI) {
      if (window.Pen20UI.pressC(penHost())) return;
    }
    if (isPendulum() && window.PendulumUI) {
      if (window.PendulumUI.pressC(penHost())) return;
    }
    if (view === 'charge') { if (dm20Ui()) dm20Ui().chargeC(dm20Host()); if (typeof dm20ColoCancel === 'function') dm20ColoCancel(); return; }
    if (view === 'train') {
      if (window.Engine && window.Engine.cancelTraining) {
        if (ver1CancelLocked()) return;
        if (!train.decided && !train.done) window.Engine.cancelTraining(state);
      }
      if (train && train.done) nextTrainGen();
      persist();
      view = 'play';
      return;
    }
    if (view === 'dm20Album' && dm20AlbumBack()) return;
    if (view === 'dm20Colo' && dm20ColoBack()) return;
    if (view === 'dm20Connect' && dm20ConnectBack()) return;
    if (isMenuView()) {
      goHome();
      return;
    }
    // v223 DM20 Phase 2B + v304 horizontal scroll: C on the idle screen (no icon)
    // switches left -> both -> right -> left (or left <-> ? EGG before 2nd pet hatches).
    if (view === 'play' && sel < 0) {
      var prevPlayV = state ? state.activeView : '';
      if (dm20DualOn() && window.Engine.dm20CycleView(state)) {
        if (typeof startDm20Scroll === 'function') startDm20Scroll(prevPlayV, state.activeView);
        persist();
        return;
      }
    }
    if (view === 'play') sel = -1;
  }

  // v89: one layout pass for the whole page. Cause of the cold-start bug:
  // on iOS standalone, opened already in landscape, the head script read
  // the viewport while it was still portrait (innerHeight 667), so
  // --app-h stayed 667px; iOS sends no resize when the viewport settles,
  // and sizeLcd only ran on resize / 350 ms after orientationchange. The
  // shell was sized for a 667 px tall screen (too big, cut off) until a
  // rotation fired those events. Now the viewport vars, the integer LCD
  // fit and the rotate hint are recomputed together, from every signal,
  // plus a settle schedule after launch and a cheap per-frame size check.
  var LAYOUT_SETTLE_MS = [0, 50, 100, 200, 350, 500, 750, 1000, 1500, 2500];
  var layoutKeyApplied = '';
  var layoutRaf = 0, layoutTimer = 0, layoutWatchAt = 0;
  function viewportKey() {
    var vv = window.visualViewport;
    return [window.innerWidth, window.innerHeight, window.devicePixelRatio || 1,
      vv ? Math.round(vv.width) : 0, vv ? Math.round(vv.height) : 0].join('x');
  }
  function lcdLayoutKey() {
    var win = $('lcd-window');
    if (!win) return '';
    var r = win.getBoundingClientRect();
    return [r.left, r.top, r.width, r.height].map(function (v) { return Math.round(v * 100); }).join(',');
  }
  function relayout() {
    layoutRaf = 0;
    if (typeof window.__vpetFitViewport === 'function') window.__vpetFitViewport();
    sizeLcd();
    updateRotateHint();
    layoutKeyApplied = viewportKey() + '|' + lcdLayoutKey();
  }
  // Coalesce bursts of events into one pass on the next frame, plus one
  // trailing pass because iOS often reports the final size a little later.
  function scheduleRelayout(trailMs) {
    if (!layoutRaf) layoutRaf = (window.requestAnimationFrame || setTimeout)(relayout);
    if (layoutTimer) clearTimeout(layoutTimer);
    layoutTimer = setTimeout(function () { layoutTimer = 0; relayout(); }, trailMs || 150);
  }
  function settleLayout() {
    LAYOUT_SETTLE_MS.forEach(function (ms) { setTimeout(relayout, ms); });
  }
  // Every 250 ms (every frame in the first 3 s): if the viewport or the
  // LCD window moved without any event, lay out again.
  var layoutBootAt = Date.now();
  function layoutWatch() {
    var now = Date.now();
    if (now - layoutBootAt > 3000 && now - layoutWatchAt < 250) return;
    layoutWatchAt = now;
    if (!layoutKeyApplied) return;
    if (viewportKey() + '|' + lcdLayoutKey() !== layoutKeyApplied) relayout();
  }
  function relayoutAndSettle() { relayout(); settleLayout(); }
  function relayoutIfVisible() { if (document.visibilityState === 'visible') relayoutAndSettle(); }
  function bindLayout() {
    window.addEventListener('resize', function () { scheduleRelayout(150); });
    window.addEventListener('orientationchange', function () {
      scheduleRelayout(300);
      setTimeout(relayout, 600);
    });
    if (window.visualViewport) window.visualViewport.addEventListener('resize', function () { scheduleRelayout(150); });
    window.addEventListener('pageshow', relayoutAndSettle);
    window.addEventListener('load', relayoutAndSettle);
    document.addEventListener('visibilitychange', relayoutIfVisible);
    if (typeof ResizeObserver === 'function') {
      try {
        var ro = new ResizeObserver(function () { scheduleRelayout(100); });
        ['lcd-window', 'device', 'stage'].forEach(function (id) { if ($(id)) ro.observe($(id)); });
      } catch (e) {}
    }
    relayout();
    settleLayout();
  }

  var lastFrameAt = 0;
  // v36: schedule the next frame first and contain any draw error, so one
  // bad frame can never stop the loop or spam a throw 60 times a second.
  var frameErrors = 0;
  function loop() {
    requestAnimationFrame(loop);
    safeFrameStep();
  }
  function safeFrameStep() {
    try {
      frameStep();
    } catch (err) {
      frameErrors++;
      if (frameErrors === 1 && typeof console !== 'undefined' && console.error) {
        console.error('[vpet] frame error (logged once):', err);
      }
    }
    try { checkBoot(); } catch (eB) {}
    try { layoutWatch(); } catch (e) {}
  }

  // v200 (Eric t276u): a live poop may only appear while the pet is idle on
  // the home screen. Eating, a flush, a reaction pose (happy / angry / refuse
  // / sick heal), training, battle, or any menu / other screen defers it.
  // Sleep already pauses the engine interval; an injured pet still walking
  // on the home screen is idle. A fresh load lands on play with no animation,
  // so offline catch-up still credits piles as before.
  function isPoopIdle() {
    if (!state || state.dead) return false;
    if (view !== 'play') return false;
    if (eatAnim.on || flushAnim.on || feedReturnPending) return false;
    if (poseFx.name && performance.now() < poseFx.until) return false;
    return true;
  }

  function simTickNow() {
    var opts = { deferPoop: !isPoopIdle() };
    if (window.Devices && window.Devices.tick) return window.Devices.tick(state, Date.now(), opts);
    return window.Engine.tick(state, Date.now(), opts);
  }

  function startDyingFx(monId, slotOnly) {
    dyingT = 0;
    dyingMon = monId || (state && state.mon) || null;
    dyingSlotOnly = !!slotOnly;
    view = 'dying';
    if (soundEnabled() && window.DeviceAudio && window.DeviceAudio.deathTone) {
      window.DeviceAudio.deathTone(true);
    }
  }

  // Catch up simulation + clock right now (resume, pageshow, watchdog).
  function catchUpNow() {
    if (!state || shotMode) return;
    try {
      var r = simTickNow();
      if (state && state.injured && state.sleeping) {
        state.sleeping = false;
      }
      if (r && r.died && view !== 'dying' && view !== 'grave') startDyingFx(state.mon, false);
      else if (r && typeof r.petDied === 'number' && view !== 'dying') startDyingFx(r.petDiedMon || (state.slots && state.slots[1] && state.slots[1].mon), true);
      notePoop();
      draw();
    } catch (e) {}
  }

  // v36: the 1997 call icon lights with a sign sound (Bandai Ver.1 manual,
  // 呼び出しアイコン). Beep once on each new call, never while muted.
  var callWasLit = false;
  function callSoundStep() {
    var lit = !!(state && !state.dead && isCalling());
    var fam = currentDevice() && currentDevice().family;
    if (lit && !callWasLit && fam === 'dm1997' && soundEnabled() && window.DeviceAudio && window.DeviceAudio.callAlarm) {
      window.DeviceAudio.callAlarm(true);
    }
    callWasLit = lit;
  }

  function frameStep() {
    lastFrameAt = Date.now();
    if (state && state.sleeping && eatAnim.on) {
      eatAnim.on = false;
      eatAnim.returnToFood = false;
      feedReturnPending = false;
    }
    if (shotMode) {
      draw();
      return;
    }
    frame++;
    callSoundStep();
    var now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    if (poseFx.name && now >= poseFx.until) {
      poseFx.name = null;
      poseFx.until = 0;
      poseFx.extra = null;
      poseFx.soloMon = null;
    }
    if (!lastAnimAt) lastAnimAt = now;
    if (now - lastAnimAt >= ANIM_MS) {
      lastAnimAt += ANIM_MS;
      if (now - lastAnimAt >= ANIM_MS * 4) lastAnimAt = now;
      walkUpdate();
      if (eatAnim.on) {
        eatAnim.t++;
        var maxT = 6;
        if (dm20Jp()) {
          if (eatAnim.pets && eatAnim.pets.length >= 2) {
            // v333+v339 (yZW9JuqgDrk): dual meat/protein = 11 beats (t=0..1 idle0 drop, t=2..9 4 bites, t=10 idle0 = 5.5s).
            maxT = 11;
          } else {
            // v333 (NACV-iQXcns 00:42-00:51, hu5ibonk64E 02:36.50-02:44.25, yokfVCqYmFM 02:52.50):
            // single meat & protein are both 5 beats (2.5 s, 2 bites: drop t=0 -> 2 bites t=1..4).
            maxT = 5;
          }
        } else if (is1997Brick()) {
          // v330 (Ver.1 ap9wKbcLuOs / Ver.2 l1qiXQWgyPs / Ver.3 Qluw_WRVEU4):
          // 8 beats (t=0..7, 4.0 s total): drop -> 3 bites -> final hold beat (bone stays / pill clear).
          maxT = 8;
        }
        if (eatAnim.t >= maxT) {
          var wantFoodMenu = !!eatAnim.returnToFood;
          eatAnim.on = false;
          eatAnim.returnToFood = false;
          if (state && state.sleeping) {
            view = 'play';
          } else if (wantFoodMenu) {
            view = 'food';
            var fi = selectable().indexOf('FEED');
            if (fi >= 0) sel = fi;
          } else {
            playPose('happy', 2000);
          }
        }
      }
      if (view === 'evo') {
        evoFx.t++;
        if (evoFx.t > (evoIsHatch() ? HATCH_END_T : 8)) view = 'play';
      }
      if (view === 'link' && window.LinkRoom) window.LinkRoom.animTick();
      if (view === 'battle' && !is1997Brick() && !(typeof isDmgz === 'function' && isDmgz())) {
        battleFx.t++;
        var battleEnd = 8;
        if (currentDevice().family === 'dm20' && battleFx.log) {
          var dmU = dm20Ui();
          var dmSteps = (dmU && dmU.battleStepsMs) ? dmU.battleStepsMs(battleFx) : battleFx.log.length * 3600;
          var dmEnd = (dmU && dmU.battleEndMs) ? dmU.battleEndMs(battleFx) : 4000;
          if (battleFx.at) {
            if (Date.now() - battleFx.at >= dmSteps + dmEnd) finishBattleFx();
          } else {
            battleEnd = Math.ceil((dmSteps + dmEnd) / 500);
            if (battleFx.t > battleEnd) finishBattleFx();
          }
        } else {
          if (battleFx.t > battleEnd) finishBattleFx();
        }
      }
      if (view === 'dying') {
        dyingT++;
        if (dyingT > 6) {
          if (dyingSlotOnly && state && !state.dead && dm20DualOn()) {
            dyingMon = null;
            dyingSlotOnly = false;
            state.activeView = 'right';
            view = 'play';
            sel = -1;
            persist();
          } else {
            dyingMon = null;
            dyingSlotOnly = false;
            view = 'grave';
          }
        }
      }
    }
    if (flushAnim.on) {
      var v1fl = is1997Brick();
      var fms = v1fl ? FLUSH97_MS : FLUSH_MS;
      if (!flushLastAt) flushLastAt = now;
      if (now - flushLastAt >= fms) {
        flushLastAt += fms;
        if (now - flushLastAt >= fms * 8) flushLastAt = now;
        flushAnim.off += 1;
        if (flushAnim.off > (v1fl ? FLUSH97_STEPS : 24)) {
          flushAnim.on = false;
          // v96 (1997): centred cheer with the blinking sun, 4 times (v180; v177 had 3).
          if (state && !state.dead) {
            if (v1fl) {
              // v176: no happy + sun after flushing while asleep.
              // v179: an empty flush cleaned nothing, so no cheer either.
              if (!flushAnim.asleep && !state.sleeping && !flushAnim.empty) playPose('happy', FLUSH97_HAPPY_MS, 'flush');
            } else if (typeof dm20Jp === 'function' && dm20Jp()) {
              // v324: DM20 flush celebration matches Ver.20th hardware (8 beats / 4000ms with sun97).
              // Empty flush, sleeping pets, and injured pets do not cheer (in dual mode, cheer
              // only for awake healthy slots).
              if (!flushAnim.empty) {
                if (typeof dm20Both === 'function' && dm20Both() && window.Engine && window.Engine.dm20Pet) {
                  var fp0 = window.Engine.dm20Pet(state, 0);
                  var fp1 = window.Engine.dm20Pet(state, 1);
                  var p0Can = !!(fp0 && !fp0.dead && !fp0.sleeping && !fp0.injured);
                  var p1Can = !!(fp1 && !fp1.dead && !fp1.sleeping && !fp1.injured);
                  if (p0Can && p1Can) {
                    playPose('happy', FLUSH97_HAPPY_MS, 'flush');
                  } else if (p0Can || p1Can) {
                    // v326: only one pet is awake & healthy -> degrade cleanly to solo cheer
                    // (do not play the 3-stage dual-pet celebration frame).
                    playPose('happy', FLUSH97_HAPPY_MS, 'flush', p0Can ? fp0.mon : fp1.mon);
                  }
                } else if (!flushAnim.asleep && !state.sleeping && !state.injured) {
                  playPose('happy', FLUSH97_HAPPY_MS, 'flush');
                }
              }
            } else if (!flushAnim.asleep && !state.sleeping && !flushAnim.empty) {
              playPose('happy', 2000);
            }
          }
        }
      }
    }
    if (state && (view === 'play' || view === 'train' || view === 'charge' || view === 'clock' || view === 'status' || view === 'food' || view === 'battleMenu' || view === 'linkWait' || view === 'linkCopyWait' || view === 'lightMenu' || view === 'album' || view === 'albumView' || view === 'albumRecord' || view === 'connect' || view === 'dm20Album' || view === 'dm20Colo' || view === 'dm20Connect' || view === 'healMenu' || view === 'soundMenu')) {
      var prevMon = state.mon;
      var r = simTickNow();
      if (state && state.injured && state.sleeping) {
        state.sleeping = false;
      }
      notePoop();
      if (r.evolved && view !== 'link') {
        if (view === 'linkWait' && window.LinkRoom) window.LinkRoom.close(false);
        evoFx = { t: 0, from: prevMon, to: state.mon };
        view = 'evo';
      }
      if (r.died && view !== 'link') {
        if (view === 'linkWait' && window.LinkRoom) window.LinkRoom.close(false);
        startDyingFx(state.mon, false);
      } else if (typeof r.petDied === 'number' && view !== 'link') {
        if (view === 'linkWait' && window.LinkRoom) window.LinkRoom.close(false);
        startDyingFx(r.petDiedMon || (state.slots && state.slots[1] && state.slots[1].mon), true);
      }
      if (Date.now() - lastSave > 2500) persist();
    }
    if (typeof isDmgz === 'function' && isDmgz() && window.DmgzUI) {
      window.DmgzUI.tickMinigame(penHost());
    } else {
      if (isDigivice() && window.Dv1999UI && window.Dv1999UI.afterTick) {
        window.Dv1999UI.afterTick(penHost());
      }
      if (isPen20() && window.Pen20UI) {
        window.Pen20UI.tickMinigame(penHost());
      }
      if (dm20Ui()) dm20Ui().tickMinigame(dm20Host());
      if (isPendulum() && window.PendulumUI) {
        window.PendulumUI.tickMinigame(penHost());
      } else if (view === 'train' && !train.done && train.mode !== 'wall') {
        train.t = (train.t || 0) + 1;
        var mode = train.mode || 'meter';
        var nowTr = Date.now();
        if (mode === 'highlow') ver1TrainTick(nowTr);
        if (V25_MODES[mode]) {
          ver25TrainTick(nowTr);
        } else {
          train.lastMs = nowTr;
        }
      } else if (view === 'train' && train.done && V25_MODES[train.mode]) {
        // v100: the Ver.2-5 shot / burst / broken-bag scene after the stop.
        ver25TrainTick(Date.now());
      }
    }
    /* evo / dying, and DM20 battles, advance on the 2 Hz clock above.
       The 1997 battle follows the real-LCD millisecond trace. */
    // Official idle timeout: 60s returns menus 2–8 to home (disassembly 0x0866)
    if (!anyOverlay() && sel >= 0 && view === 'play' && Date.now() - lastKeyAt > 60000) sel = -1;
    // v90 (Eric: follow the original): the same idle count also closes any
    // open 1997 menu. Disassembly 0x0866 returns every mode 2-8 to home, the
    // sub-screens included (status pages, food, lights, the training
    // stand-off waiting for A/B), with no icon lit.
    if (!anyOverlay() && Date.now() - lastKeyAt > 60000) v1IdleHome();

    draw();
    if (view === 'battle' && is1997Brick() && battleFx.active) {
      var ms97 = battle97Clock();
      if (ms97 >= BATTLE97_MS) {
        if (!cpuBattleCloseAt) cpuBattleCloseAt = Date.now() + 500;
        if (Date.now() >= cpuBattleCloseAt) {
          cpuBattleCloseAt = 0;
          finishBattleFx();
        }
      }
    }
  }

  /* ---- save / steps / pvp (extra functions) ---- */

  function stepsStatusHtml() {
    if (!window.Steps) return '';
    if (!state) return '<p class="steps-muted">開始育成後會顯示這隻數碼寶貝的步數。</p>';
    window.Steps.ensure(state);
    var sum = window.Steps.todaySummary(state);
    var sync = window.Steps.formatSyncTime(sum.lastHealthSyncAt);
    var dateBit = sum.lastHealthSyncDate ? '，日期 ' + sum.lastHealthSyncDate : '';
    return (
      '<p>今天入帳 <b>' + sum.credited + '</b>　累計 <b>' + sum.lifetime + '</b></p>' +
      '<p>健康 <b>' + sum.health + '</b>　走路計步 <b>' + sum.motion + '</b>（暫計）</p>' +
      '<p class="steps-muted">上次同步：' + sync + dateBit + '</p>' +
      '<p class="steps-muted">走路計步是暫計：與「健康」同步後，當天入帳取兩者較高值，只補差額，不會重複計算。每 500 步 +1 訓練（每天最多 8）並 +1 體力（每天最多 2，上限 4）；每 1000 步體重 −1 g（每天最多 3 g，不會低於基礎體重）。幼年期與蛋只累計步數。</p>'
    );
  }

  function fillStepsPanels() {
    var html = stepsStatusHtml();
    var b = $('steps-settings');
    if (b) b.innerHTML = html;
    document.querySelectorAll('.js-motion-steps').forEach(function (btn) {
      btn.textContent = motionOn ? '走路計步已開啟' : '開啟走路計步';
    });
  }

  function ingestUrl() {
    if (!window.Steps) return;
    var parsed = window.Steps.parseParams(location.search, location.hash);
    if (!parsed.present) return;
    window.Steps.stripWindowHistory();
    if (!parsed.ok) {
      toast('步數連結無效（' + (parsed.reason === 'too-large' ? '超過每天 100000 步上限' : parsed.reason === 'negative' ? '步數是負的' : parsed.reason === 'bad-date' ? '日期格式不對' : '步數不是有效數字') + '）');
      return;
    }
    var target = state;
    var fromLocal = false;
    if (!target) {
      target = window.SaveIO.loadLocal();
      if (target && !stateAllowed(target)) target = null;  // v99: hidden save stays untouched
      fromLocal = !!target;
    }
    if (!target) {
      window.Steps.recordHealthReading(parsed, Date.now());
      healthAppliedThisSession = true;
      toast('已記下今天的健康步數 ' + parsed.steps + '，開始育成後會生效', 2400);
      return;
    }
    window.Steps.ensure(target);
    var r = window.Steps.applyHealth(target, parsed, Date.now());
    window.Steps.syncLedger(target);
    if (state) persist();
    else if (fromLocal) {
      try { window.SaveIO.saveLocal(target); } catch (e) {}
    }
    healthAppliedThisSession = true;
    fillStepsPanels();
    if (r.ok && r.delta > 0) {
      var extra = '';
      if (r.effects && r.effects.effort) extra += '，訓練 +' + r.effects.effort;
      if (r.effects && r.effects.strength) extra += '，體力 +' + r.effects.strength;
      if (r.effects && r.effects.weightLoss) extra += '，體重 −' + r.effects.weightLoss + 'g';
      toast('同步步數 +' + r.delta + '（今天共 ' + r.credited + '）' + extra, 2400);
    } else if (r.ok) {
      toast('步數已是最新（今天 ' + r.credited + '）', 2000);
    }
  }

  function isIOSDevice() {
    var ua = navigator.userAgent || '';
    return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }

  // Session-only: after the cold-launch prompt is shown or skipped, never
  // reopen it on resume / visibility / pageshow / returning from Shortcuts.
  var stepsPromptDismissed = false;

  function maybeShowStepsPrompt() {
    if (!window.Steps || !window.Steps.shouldShowLaunchPrompt) return;
    if (anyOverlay()) return;
    if (isClockSetView()) return;
    var parsed = window.Steps.parseParams(location.search || '', location.hash || '');
    if (!window.Steps.shouldShowLaunchPrompt({
      coldLaunch: true,
      shotMode: shotMode,
      healthApplied: healthAppliedThisSession,
      alreadyDismissed: stepsPromptDismissed,
      fromShortcut: !!(parsed && parsed.present),
      isIOS: isIOSDevice(),
      family: currentDevice() && currentDevice().family,
      deviceSteps: currentDevice() ? currentDevice().steps !== false : true
    })) return;
    stepsPromptDismissed = true;
    showOverlay('overlay-steps-prompt', true);
  }

  function runShortcut() {
    if (!window.Steps) return;
    var url = window.Steps.shortcutRunURL();
    if (!isIOSDevice()) {
      toast('請在 iPhone 的「捷徑」App 執行「數碼寶貝步數」');
      showOverlay('overlay-steps-help', true);
      return;
    }
    window.location.href = url;
  }

  function onDeviceMotion(e) {
    if (!motionOn || !state || !window.Steps) return;
    if (document.visibilityState && document.visibilityState !== 'visible') return;
    var a = e.accelerationIncludingGravity || e.acceleration;
    if (!a || a.x == null) return;
    if (!pedometer) pedometer = window.Steps.createPedometer();
    if (pedometer.feed(a.x, a.y, a.z, Date.now())) {
      var r = window.Steps.addMotion(state, 1);
      if (r.ok && r.delta > 0) persist();
    }
  }

  function requestMotion() {
    if (motionOn) {
      toast('走路計步已開啟。畫面開著時會計算搖晃與走路。');
      return;
    }
    function start() {
      if (motionOn) return;
      if (!pedometer && window.Steps) pedometer = window.Steps.createPedometer();
      window.addEventListener('devicemotion', onDeviceMotion, true);
      motionOn = true;
      fillStepsPanels();
      toast('走路計步已開啟。畫面開著、螢幕亮著時會計算搖晃與走路。', 2800);
    }
    if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
      DeviceMotionEvent.requestPermission().then(function (perm) {
        if (perm === 'granted') start();
        else toast('需要允許「動作與方向」才能計步。請再按一次，並在跳出的視窗選擇「允許」。', 2800);
      }).catch(function () { toast('無法開啟走路計步'); });
    } else if (typeof DeviceMotionEvent !== 'undefined') {
      start();
    } else {
      toast('這個裝置沒有動作感應器');
    }
  }

  function drawQr(elId, text) {
    var box = $(elId);
    if (!box) return;
    box.innerHTML = '';
    if (!window.QRCode || !text) return;
    QRCode.toCanvas(text, { width: 192, margin: 1, errorCorrectionLevel: 'M' }, function (err, c) {
      if (err) { box.textContent = '無法產生 QR'; return; }
      c.style.width = '192px'; c.style.height = '192px';
      box.appendChild(c);
    });
  }

  function openExport() {
    if (!state) { toast('目前沒有存檔'); return; }
    var code = window.SaveIO.encode(state);
    $('export-code').value = code;
    drawQr('qrbox', code);
    showOverlay('overlay-export', true);
  }

  function doImportText(code) {
    try {
      var obj = window.SaveIO.decode(code);
      if (!stateAllowed(obj.state)) { toast('這個存檔的版本目前暫停使用，沒有匯入'); return; }
      if (state && window.SaveIO.hasLocal()) {
        if (!window.confirm('匯入會覆蓋目前的育成進度，確定嗎？')) return;
      }
      loadGame(obj.state);
      hideAllOverlays();
      toast('存檔已匯入');
    } catch (e) { toast(e.message || '匯入失敗'); }
  }

  function startScan() {
    var video = $('scan');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      toast('此瀏覽器無法使用相機，請改為貼上存檔碼');
      return;
    }
    video.classList.remove('hidden');
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }).then(function (stream) {
      scanStream = stream;
      video.srcObject = stream;
      video.setAttribute('playsinline', 'true');
      video.play();
      var tmp = document.createElement('canvas');
      var tctx = tmp.getContext('2d');
      function tickScan() {
        if (!scanStream) return;
        if (video.readyState >= 2) {
          tmp.width = video.videoWidth;
          tmp.height = video.videoHeight;
          tctx.drawImage(video, 0, 0);
          try {
            var img = tctx.getImageData(0, 0, tmp.width, tmp.height);
            var r = window.jsQR(img.data, img.width, img.height, { inversionAttempts: 'attemptBoth' });
            if (r && r.data) {
              stopScan();
              $('import-code').value = r.data;
              if (/^DM20B\./.test(r.data.trim())) {
                hideAllOverlays();
                toast('連線對戰已改成線上名單');
              } else {
                doImportText(r.data);
              }
              return;
            }
          } catch (e) {}
        }
        scanTimer = requestAnimationFrame(tickScan);
      }
      tickScan();
    }).catch(function () {
      toast('無法開啟相機（需 HTTPS，或改為貼上存檔碼）');
    });
  }

  function stopScan() {
    if (scanTimer) { cancelAnimationFrame(scanTimer); scanTimer = null; }
    if (scanStream) {
      scanStream.getTracks().forEach(function (t) { t.stop(); });
      scanStream = null;
    }
    var v = $('scan');
    if (v) { v.srcObject = null; v.classList.add('hidden'); }
  }

  function lobbyCode() {
    var key = 'digivice.inviteCode';
    var cur = '';
    try { cur = localStorage.getItem(key) || ''; } catch (e) {}
    if (!/^[A-HJ-NP-Z2-9]{6}$/.test(cur)) {
      var abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      cur = '';
      for (var i = 0; i < 6; i++) cur += abc.charAt(Math.floor(Math.random() * abc.length));
      try { localStorage.setItem(key, cur); } catch (e2) {}
    }
    return cur;
  }
  function buildLinkUnitCard(monId, counters, is20, strengthFallback) {
    var ED = window.EvolutionData && window.EvolutionData.MONSTERS;
    var m = (ED && monId && ED[monId]) || {};
    var stats = window.LinkStats && window.LinkStats.current(monId, counters);
    var stage = (stats && stats.stage) || m.stage || '';
    var stageHp = { rookie: 16, champion: 30, ultimate: 48, mega: 72, super: 96 };
    var stageAtk = { rookie: 5, champion: 8, ultimate: 11, mega: 14, super: 15 };
    var stageEv = { rookie: 1, champion: 2, ultimate: 3, mega: 5, super: 6 };
    var fallbackHp = is20 ? (stageHp[stage] || (counters && counters.dpMax) || 10) : 1;
    var fallbackAtk = is20 ? (stageAtk[stage] || Math.max(1, (counters && counters.strength) || strengthFallback || 1)) : 1;
    var fallbackEv = is20 ? (stageEv[stage] || 1) : 0;
    var rawAttr = (stats && stats.attr) || m.attr || 'Va';
    var attrMap = { Va: 'vaccine', Vi: 'virus', Da: 'data', Fr: 'free' };
    var attr = attrMap[rawAttr] || rawAttr;
    return {
      mon: monId || '',
      name: m.nameZh || m.nameEn || monId || '',
      hp: stats && stats.hp ? stats.hp : fallbackHp,
      atk: stats && stats.atk ? stats.atk : fallbackAtk,
      ev: stats && typeof stats.ev === 'number' ? stats.ev : fallbackEv,
      attr: attr,
      stage: stage,
      strength: (counters && typeof counters.strength === 'number') ? (counters.strength | 0) : (strengthFallback | 0),
      train: (counters && (counters.stageTrainOk || counters.train)) || 0,
      wins: (counters && (counters.stageWins || counters.wins)) || 0
    };
  }
  function linkCard(opts) {
    var is20 = !!(currentDevice() && currentDevice().family === 'dm20');
    var card = buildLinkUnitCard(state && state.mon, state, is20, (state && state.strength) || 0);
    var mode = (opts && opts.mode) || (dm20LinkSession && dm20LinkSession.mode) || 'single';
    var partner = (opts && opts.partner) || (dm20LinkSession && dm20LinkSession.partner) || null;
    if (is20 && mode === 'tag' && partner && partner.mon) {
      var pCounters = null;
      if (partner.type === 'pet' && typeof partner.idx === 'number' && dm20DualOn() && window.Engine && window.Engine.dm20Pet) {
        pCounters = window.Engine.dm20Pet(state, partner.idx);
      } else {
        var str = Math.max(0, Math.min(4, partner.strength | 0));
        pCounters = { strength: str, stageTrainOk: str * 2, stageWins: str, stageLosses: 0, calls: 0, sleepDist: 0 };
      }
      card.partner = buildLinkUnitCard(partner.mon, pCounters, true, partner.strength | 0);
    }
    return card;
  }
  function beginLinkFight(v) {
    if (linkFightStarted) return;
    linkFightStarted = true;
    linkBattleDone = false;
    linkEndPending = false;
    linkEnded = false;
    linkEndPose = null;
    linkResultWon = null;
    cpuBattleCloseAt = 0;
    linkCountdownShown = null;
    clearLinkEndTimer();
    view = 'link';
    sel = -1;
  }

  var linkWaitMsg = 'WAIT...';

  function fillEggGrid(keepDevice) {
    var row = $('egg-row');
    if (!row || !items()) return;
    if (!keepDevice) {
      var curFam = (state && typeof currentDevice === 'function' && currentDevice()) ? currentDevice().family : '';
      eggPickerDevice = (curFam === 'dm20') ? 'dm20' : ((curFam === 'dmc-godzilla') ? 'dmc-godzilla' : 'dm1997');
    }
    var devBar = $('egg-device-bar');
    if (devBar) {
      devBar.style.display = secondEggMode ? 'none' : '';
      if (!devBar._bound) {
        devBar._bound = true;
        devBar.querySelectorAll('[data-egg-device]').forEach(function (b) {
          b.addEventListener('click', function () {
            var dev = b.getAttribute('data-egg-device');
            if (dev !== 'dm1997' && dev !== 'dm20' && dev !== 'dmc-godzilla') return;
            eggPickerDevice = dev;
            fillEggGrid(true);
          });
        });
      }
      devBar.querySelectorAll('[data-egg-device]').forEach(function (b) {
        var on = b.getAttribute('data-egg-device') === eggPickerDevice;
        b.classList.toggle('primary', on);
      });
    }
    var desc = $('egg-picker-desc');
    if (desc) {
      if (secondEggMode) desc.textContent = '點一顆蛋作為第二隻數碼蛋。';
      else if (eggPickerDevice === 'dmc-godzilla') desc.textContent = 'Digital Monster COLOR ゴジラ 70th Edition：獨立彩機（34 隻角色、G 細胞活性值、兩段訓練與怪獸襲來）。';
      else if (eggPickerDevice === 'dm20') desc.textContent = 'DM20 20週年機型：可選 Ver.1–5 或 20週年特殊蛋（10 圖示、可雙隻育成）。';
      else desc.textContent = '1997 初代機型：經典 Ver.1–5（8 圖示、單隻育成）。';
    }
    row.innerHTML = '';
    var allowedEggs = items().EGG_PICKER.filter(function (egg) { return eggAllowed(egg.dataEgg); });
    if (secondEggMode) {
      allowedEggs = allowedEggs.filter(function (egg) { return !/^dmgz_/.test(String(egg.dataEgg)); });
    } else if (eggPickerDevice === 'dm1997') {
      allowedEggs = allowedEggs.filter(function (egg) { return /^[1-5]$/.test(String(egg.dataEgg)); });
    } else if (eggPickerDevice === 'dm20') {
      allowedEggs = allowedEggs.filter(function (egg) { return !/^dmgz_/.test(String(egg.dataEgg)); });
    } else if (eggPickerDevice === 'dmc-godzilla') {
      allowedEggs = allowedEggs.filter(function (egg) { return /^dmgz_/.test(String(egg.dataEgg)); });
    }
    allowedEggs.forEach(function (egg) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'egg-card';
      btn.setAttribute('data-egg', egg.dataEgg);
      var c = document.createElement('canvas');
      c.width = 32; c.height = 32;
      var n = document.createElement('div');
      n.className = 'n';
      n.textContent = egg.label;
      btn.appendChild(c);
      btn.appendChild(n);
      row.appendChild(btn);
      var sp = window.SpriteAtlas && window.SpriteAtlas.SPRITES[egg.id];
      if (sp) {
        var src = window.SpriteAtlas.renderToImageData(sp, 'idle0', 1);
        var cx = c.getContext('2d');
        cx.imageSmoothingEnabled = false;
        // Pendulum and 20th eggs are LCD ink on pale paper. The card is
        // dark, so paint the same paper behind them or the shell vanishes.
        if (/^pen_/.test(String(egg.dataEgg))) {
          cx.fillStyle = '#c4d6c4';
          cx.fillRect(0, 0, 32, 32);
        }
        var US = window.UserSprites;
        var userEgg = (US && US.canvasFor) ? US.canvasFor('dm1997', egg.id, 'idle0', 32, 32, false) : null;
        if (userEgg && userEgg.getContext) cx.drawImage(userEgg, 0, 0, 32, 32);
        else cx.drawImage(src, 0, 0, 32, 32);
        if (isDigitamaEggSprite(egg.id)) snapDm20EggDots(c);
      } else if (/^dv1999/.test(String(egg.dataEgg))) {
        // Start-unit icon for the 神聖計畫 picker cell: a small oval
        // communicator, no partner roster (no spoilers).
        var cx = c.getContext('2d');
        cx.imageSmoothingEnabled = false;
        cx.fillStyle = /v2$/.test(egg.dataEgg) ? '#e88ab0' : '#d08a28';
        cx.beginPath();
        cx.ellipse(16, 17, 11, 13, 0, 0, Math.PI * 2);
        cx.fill();
        cx.fillStyle = '#1a1c16';
        cx.beginPath();
        cx.arc(16, 16, 5, 0, Math.PI * 2);
        cx.fill();
        cx.fillStyle = /v2$/.test(egg.dataEgg) ? '#f4c4d6' : '#f0d090';
        cx.beginPath();
        cx.arc(16, 16, 3, 0, Math.PI * 2);
        cx.fill();
      } else if (/^dmgz_/.test(String(egg.dataEgg))) {
        var cxG = c.getContext('2d');
        cxG.imageSmoothingEnabled = false;
        var isClassicG = /classic/.test(String(egg.dataEgg));
        cxG.fillStyle = isClassicG ? '#e4e2d8' : '#22242c';
        cxG.fillRect(0, 0, 32, 32);
        cxG.strokeStyle = isClassicG ? '#4a6890' : '#d82830';
        cxG.lineWidth = 2;
        cxG.strokeRect(1, 1, 30, 30);
        if (window.DmgzSprites) {
          if (!window.DmgzSprites.isLoaded()) window.DmgzSprites.load();
          var gzEgg = window.DmgzSprites.canvasFor('dmgz_egg', 'idle0', 26, 26, false);
          if (gzEgg) cxG.drawImage(gzEgg, 3, 3);
        }
      }
    });
    row.querySelectorAll('[data-egg]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var v = btn.getAttribute('data-egg');
        if (!eggAllowed(v)) return;
        if (secondEggMode && state && window.Engine.dm20HatchSecond) {
          var isVer = /^[1-5]$/.test(v);
          var r2 = window.Engine.dm20HatchSecond(state, isVer ? parseInt(v, 10) : 1, isVer ? null : v);
          hideAllOverlays();
          if (r2 && r2.ok) { view = 'play'; sel = -1; persist(); }
          else toast('現在不能孵第二顆蛋');
          return;
        }
        confirmOverwrite('將覆蓋目前的育成進度，確定嗎？', function () {
          var fam = (eggPickerDevice === 'dm20') ? 'dm20' : null;
          if (/^[1-5]$/.test(v)) newEgg(parseInt(v, 10), null, false, fam);
          else newEgg(1, v, false, fam);
        });
      });
    });
  }

  function updateSoundBtn() {
    var b = $('btn-sound');
    if (b) b.textContent = soundOn ? '音效：開' : '音效：關';
  }

  function agumonState(extra) {
    var s = window.Engine.defaultState(1);
    s.mon = 'agumon';
    s.hunger = 3;
    s.strength = 2;
    s.train = 8;
    s.battles = 10;
    s.wins = 7;
    s.losses = 3;
    s.weight = 20;
    s.gameTime = 3 * 86400 + 12 * 3600;
    s.stageEnteredGame = 2 * 86400;
    s.poop = 0;
    s.lights = true;
    s.sleeping = false;
    s.injured = false;
    s.dead = false;
    s.dp = 3;
    s.dpMax = 4;
    s.speed = 1;
    // 10:34:05 — (clockOffset + gameTime) % 86400. Mid-morning, 5 filled second-triangles.
    s.clockOffset = 10 * 3600 + 34 * 60 + 5 - 12 * 3600 + 86400;
    if (extra) for (var k in extra) s[k] = extra[k];
    return s;
  }

  function applyShot(name) {
    shotMode = true;
    hideAllOverlays();
    var rh = document.querySelector('.rotate-hint');
    if (rh) rh.style.display = 'none';
    state = agumonState();
    view = 'play';
    sel = -1;
    try {
      var ep = new URLSearchParams(location.search).get('egg');
      if (ep && DM20_EGGS[ep]) { state.eggKind = ep; state.version = 'special'; }
      else if (ep && /^[1-5]$/.test(ep)) { state.eggKind = 'ver' + ep; state.version = parseInt(ep, 10); }
      else if ((ep && /^dv1999/.test(String(ep))) || (name && String(name).indexOf('digivice') === 0)) {
        if (window.DigiviceEngine) {
          var eggDv = 'dv1999_v1';
          if (ep && /^dv1999/.test(ep)) eggDv = ep;
          else if (name && /digivice-v2/.test(String(name))) eggDv = 'dv1999_v2';
          state = window.DigiviceEngine.defaultState(eggDv);
          // Shot setup: pick first partner (Agumon line), SET done, Child form,
          // mid-area so map/battle shots have something to show.
          if (eggDv === 'dv1999_v2' && window.DigiviceEngine.joinSpecial) {
            // Ver.2 is Hikari's pink unit; Tailmon so the partner shell matches.
            state.party = [];
            state.recruited = {};
            window.DigiviceEngine.joinSpecial(state, 'tailmon');
            state.active = 0;
            state.phase = 'setClock';
          } else {
            window.DigiviceEngine.pickPartner(state, 0);
          }
          state.clock = { h12: 10, min: 34, pm: false, field: 'h' };
          window.DigiviceEngine.confirmClock(state);
          state.gameTime = window.DigiviceData ? window.DigiviceData.CHILD_EVOLVE_SEC + 1 : 301;
          window.DigiviceEngine.tick(state, Date.now());
          var pDv = window.DigiviceEngine.active(state);
          if (pDv && pDv.stage === 'II') {
            // Force the "shortly" Child evo for the screenshot.
            state.childEvolveAt = 0;
            window.DigiviceEngine.tick(state, Date.now() + 50);
          }
          state.clockOffset = 10 * 3600 + 34 * 60 - (state.gameTime || 0);
        }
      }
      else if ((ep && /^pen_20th/.test(String(ep))) || (name && String(name).indexOf('pen-20th') === 0)) {
        if (window.Pen20Engine) {
          var egg20 = 'pen_20th_sk';
          if (ep && /^pen_20th/.test(ep)) egg20 = ep;
          else if (name && /pen-20th-sb/.test(String(name))) egg20 = 'pen_20th_sb';
          state = window.Pen20Engine.defaultState(egg20);
          state.clockInitialized = true;
          state.clockSet = { on: false, h24: 10, min: 34 };
          state.gameTime = 70;
          state.clockOffset = 10 * 3600 + 34 * 60 + 5 - 70;
          state.lastReal = Date.now();
          window.Pen20Engine.tick(state, Date.now());
          var p0 = state.pets && state.pets[0];
          if (p0 && (p0.mon === 'egg' || p0.level === 'egg')) {
            var baby = (window.Pen20Data && window.Pen20Data.baby1ForEgg(p0.eggId)) || 'bubb';
            window.Pen20Engine.applyMon(p0, baby, state.gameTime);
            p0.hunger = 4; p0.strength = 3; p0.calling = false;
            if (window.Pen20Engine.albumAdd) window.Pen20Engine.albumAdd(state, baby);
          } else if (p0) {
            p0.hunger = 4; p0.strength = 3; p0.calling = false;
          }
          state.lights = true;
        }
      }
      else if ((ep && /^pen_/.test(String(ep))) || (name && String(name).indexOf('pen-') === 0)) {
        if (window.PendulumEngine) {
          var eggKind = 'pen_1_0';
          if (ep && /^pen_/.test(ep)) eggKind = ep;
          else if (name) {
            var mm = String(name).match(/^pen-(zero|[0-9]+-[0-9]+)/);
            if (mm) eggKind = mm[1] === 'zero' ? 'pen_zero' : 'pen_' + mm[1].replace(/-/g, '_');
          }
          state = window.PendulumEngine.defaultState(eggKind);
          state.clockInitialized = true;
          state.clockSet = { on: false, h24: 10, min: 34 };
          state.gameTime = 0;
          state.clockOffset = 10 * 3600 + 34 * 60 + 5;
          var V = window.PendulumData && window.PendulumData.versionForEgg(eggKind);
          state.mon = (V && V.idleMon) || 'tentomon';
          var pm = window.PendulumData && window.PendulumData.monster(state.mon, state.version);
          state.weight = (pm && pm.minWeight) || 15;
          state.hunger = 4;
          state.strength = 3;
          state.dpQ = 12;
          state.dpMaxQ = 16;
          state.ageDays = 3;
          state.battles = 12;
          state.wins = 8;
          state.losses = 4;
          state.effort = 16;
          state.lights = true;
          state.sleeping = false;
          state.tired = false;
        }
      }
    } catch (eEgg) {}
    applyShell();
    walk.x = 8; walk.dir = -1;
    if (isDigivice() && window.DigiviceEngine && window.Dv1999UI) {
      window.Dv1999UI.resetUi();
      var shot = String(name || '');
      if (shot === 'map' || shot === 'digivice-map' || /map/.test(shot)) {
        window.Dv1999UI.setScreen('map');
        view = 'play';
      } else if (shot === 'battle' || shot === 'digivice-battle' || /battle/.test(shot)) {
        var E = window.DigiviceEngine;
        var Da = window.DigiviceData;
        var p = E.active(state);
        if (p && p.stage === 'II') {
          state.childEvolveAt = 0;
          E.tick(state, Date.now() + 20);
        }
        state.encounter = { id: 'gizamon', isBoss: false, optional: false };
        var btl = E.startBattle(state, { encounter: state.encounter });
        if (btl) {
          btl.phase = 'options';
          window.Dv1999UI.setScreen('battle');
        }
        view = 'play';
      } else {
        window.Dv1999UI.setScreen('main');
        view = 'play';
      }
    } else if (name === 'idle' || name === 'idle1280') {
      view = 'play';
    } else if (name === 'menuicon') {
      sel = 0;
    } else if (name === 'status' || name === 'status-age') {
      view = 'status'; statusPage = 0;
    } else if (name === 'status-hunger') {
      view = 'status'; statusPage = 1;
    } else if (name === 'status-strength') {
      view = 'status'; statusPage = 2;
    } else if (name === 'status-effort') {
      view = 'status';
      var ef = statusPages().indexOf('effort');
      statusPage = ef >= 0 ? ef : 3;
    } else if (name === 'status-dp') {
      view = 'status';
      var dp = statusPages().indexOf('dp');
      statusPage = dp >= 0 ? dp : 3;
    } else if (name === 'status-win') {
      view = 'status';
      var wp = statusPages().indexOf('win');
      statusPage = wp >= 0 ? wp : statusPages().length - 1;
    } else if (name === 'light') {
      // Always show the DM20 On/Off menu for this shot (Humulos labels).
      state.eggKind = 'zuba';
      state.version = 'special';
      applyShell();
      lightSel = 0;
      view = 'lightMenu';
    } else if (name === 'album') {
      albumSel = 0; view = 'album';
    } else if (name === 'eat') {
      view = 'play';
      eatAnim = { on: true, t: 2, kind: 'meat', refused: false };
    } else if (name === 'protein') {
      view = 'play';
      eatAnim = { on: true, t: 3, kind: 'protein', refused: false };
    } else if (name === 'poop' || /^poop[1-4]$/.test(name)) {
      var pn = name === 'poop' ? 2 : parseInt(name.charAt(4), 10);
      state.poop = pn;
      // Shift the monster left of the piles, as the real device does.
      walk.x = Math.max(0, FW - 16 - Math.ceil(pn / 2) * 8);
      walk.dir = 1;
    } else if (name === 'flush') {
      state.poop = 0;
      flushAnim = { on: true, t: 8, n: 2, off: 8 };
    } else if (name === 'sleep' || name === 'night' || name === 'night-1997') {
      state.eggKind = 'ver1';
      state.version = 1;
      applyShell();
      state.sleeping = true;
      state.lights = false;
      state.poop = 2;
      view = 'play';
    } else if (name === 'night-dm20') {
      state.eggKind = 'zuba';
      state.version = 'special';
      applyShell();
      state.sleeping = true;
      state.lights = false;
      state.poop = 2;
      view = 'play';
    } else if (name === 'night-press') {
      // 1997 lights off, then B with no icon: the clock paints on paper.
      state.eggKind = 'ver1';
      state.version = 1;
      applyShell();
      state.sleeping = true;
      state.lights = false;
      view = 'clock';
    } else if (name === 'clockset') {
      view = 'clock';
      if (engine() && engine().beginClockSet) engine().beginClockSet(state);
    } else if (name === 'sick') {
      state.injured = true;
    } else if (name === 'train') {
      startTrain();
      train.t = 2;
      train.done = false;
      view = 'train';
    } else if (name === 'battle' || name === 'battle-hit') {
      battleFx = { t: 4, foe: 'gabumon', result: 'win', active: true };
      view = 'battle';
    } else if (name === 'grave') {
      state.dead = true;
      view = 'grave';
    } else if (name === 'menu') {
      showOverlay('overlay-extra', true);
    } else if (name === 'clock') {
      view = 'clock';
    } else if (name === 'food') {
      view = 'food'; foodSel = 0;
    } else if (name === 'pen-idle' || name === 'pen-shell' ||
               /^pen-(zero|[0-9]+-[0-9]+)(-idle|-shell)?$/.test(name)) {
      view = 'play';
    } else if (name === 'pen-status') {
      view = 'status';
      if (window.PendulumUI) window.PendulumUI.setStatusPage(0);
    } else if (name === 'pen-clock') {
      view = 'clock';
    } else if (name === 'pen-clockset') {
      view = 'clock';
      if (engine() && engine().beginClockSet) engine().beginClockSet(state);
    } else if (name === 'pen-train' || name === 'pen-train-count') {
      view = 'train';
      if (window.PendulumUI) window.PendulumUI.setTrainForShot('count', { shakes: 5, startedAt: 0 });
    } else if (name === 'pen-night' || name === 'night-pen') {
      state.tired = true;
      state.sleeping = true;
      state.lights = false;
      view = 'play';
    } else if (name === 'pen-night-awake' || name === 'night-pen-baby') {
      // Baby I, lamp off, awake: solid black (no Z).
      if (window.PendulumEngine && (!state || state.family !== 'pendulum')) {
        // defaultState already applied if egg=pen_*
      }
      state.tired = false;
      state.sleeping = false;
      state.lights = false;
      if (!state.mon || state.mon === 'pen_egg') state.mon = 'babumon';
      view = 'play';
    } else if (name === 'night-dm20-babydmon') {
      state = window.Engine.defaultState('special', 'dra_blue');
      state.mon = 'babydmon';
      state.clockInitialized = true;
      state.sleeping = true;
      state.lights = false;
      state.napUntil = 10800;
      applyShell();
      view = 'play';
    } else if (name === 'night-1997-baby') {
      state = agumonState();
      state.eggKind = 'ver1';
      state.version = 1;
      state.mon = 'botamon';
      state.sleeping = false;
      state.lights = false;
      applyShell();
      view = 'play';
    } else if (name === 'pen-food') {
      view = 'food';
    } else if (name === 'pen-connect') {
      view = 'connect';
    } else if (name === 'pen-grave') {
      state.dead = true;
      view = 'grave';
    } else if (name === 'pen-buttons' || name === 'buttons-pressed') {
      view = 'play';
      if (window.DeviceButtons) {
        ['btn-a', 'btn-b', 'btn-c'].forEach(function (id) {
          window.DeviceButtons.setPressed($(id), true);
        });
      }
    } else if (name === 'pen-20th-sk-shell' || name === 'pen-20th-sb-shell' ||
               name === 'pen-20th-sk-idle' || name === 'pen-20th-sb-idle') {
      view = 'play';
      sel = -1;
    } else if (name === 'pen-20th-fridge' || name === 'pen-20th-sk-fridge' || name === 'pen-20th-lights-fridge') {
      if (state && state.pets && state.pets[0] && window.Pen20Engine) {
        var fp = state.pets[0];
        fp.frozen = true;
        fp.tired = false;
        fp.sleeping = false;
        fp.calling = false;
      }
      view = 'play';
      sel = -1;
    } else if (name === 'pen-20th-sleep' || name === 'pen-20th-sk-sleep' || name === 'pen-20th-lights-sleep') {
      if (state && state.pets && state.pets[0]) {
        var sp = state.pets[0];
        sp.sleeping = true;
        sp.putToBed = true;
        sp.tired = false;
        sp.frozen = false;
        sp.calling = false;
      }
      view = 'play';
      sel = -1;
    } else if (name === 'pen-20th-light') {
      if (window.Pen20UI && window.Pen20UI.setSubSel) window.Pen20UI.setSubSel(0);
      view = 'lightMenu';
    }
  }

  function debugMode() {
    try { return new URLSearchParams(location.search).get('debug') === '1'; }
    catch (e) { return false; }
  }

  function applyDebugUi() {
    var box = $('speed-debug');
    if (box) {
      if (debugMode()) box.removeAttribute('hidden');
      else box.setAttribute('hidden', '');
    }
  }

  function bind() {
    registerGlyphs97();
    applyDebugUi();
    canvas = $('screen');
    canvas.width = LCD_W;
    canvas.height = LCD_H;
    ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    sizeLcd(); // the full layout pass is bound below (bindLayout)

    try { soundOn = localStorage.getItem('digivice-sound') !== '0'; } catch (e) {}
    updateSoundBtn();

    function tryChord() {
      // Mute, clock SET, and the grave's new-egg chord only count while
      // both keys are still down. A tap on A, then a tap on B or C, is
      // select then confirm/cancel — not the sound toggle.
      var r = maybeNewEggCombo() || maybeClockSetCombo() || maybeMuteCombo();
      if (!r && typeof isDmgz === 'function' && isDmgz() && window.DmgzUI && window.DmgzUI.maybeChord(penHost(), keyA, keyC)) {
        chordAt = Date.now();
        r = true;
      }
      if (!r && typeof isDmgz === 'function' && isDmgz() && window.DmgzUI && window.DmgzUI.maybeAB && window.DmgzUI.maybeAB(penHost(), keyA, keyB)) {
        chordAt = Date.now();
        r = true;
      }
      if (!r && isPen20() && window.Pen20UI && window.Pen20UI.maybeChord(penHost(), keyA, keyC)) {
        r = true;
      }
      if (!r && isPen20() && window.Pen20UI && window.Pen20UI.maybeAB && window.Pen20UI.maybeAB(penHost(), keyA, keyB)) {
        r = true;
      }
      if (!r && isPendulum() && window.PendulumUI && window.PendulumUI.maybeChord(penHost(), keyA, keyC)) {
        r = true;
      }
      if (r) { keyA = keyB = keyC = false; }
      return r;
    }
    function downA(e) {
      keyA = true;
      if (tryChord()) return;
      if (isClockSetView()) {
        getClockHold().onPointerDown('h');
      }
    }
    function upA() { keyA = false; getClockHold().onPointerUp(); }
    function downB(e) {
      keyB = true;
      if (tryChord()) return;
      if (isClockSetView()) {
        getClockHold().onPointerDown('m');
      }
    }
    function upB() { keyB = false; getClockHold().onPointerUp(); }
    function downC(e) { keyC = true; tryChord(); }
    function upC() { keyC = false; }
    function resetTap(e) {
      if (e) e.preventDefault();
      beep();
      if (view === 'grave' || view === 'dying' || (state && state.dead)) {
        if (typeof isDmgz === 'function' && isDmgz()) {
          hideAllOverlays();
          fillEggGrid();
          showOverlay('overlay-egg', true);
          return;
        }
        keyA = true; keyC = true; maybeNewEggCombo(); keyA = keyC = false;
        return;
      }
      // The pinhole resets a living pet too. Confirm so a stray tap
      // does not wipe the raise.
      if (!window.confirm('重置會清掉這隻數碼寶貝，重新選蛋。確定嗎？')) return;
      hideAllOverlays();
      fillEggGrid();
      showOverlay('overlay-egg', true);
    }

    // Physical-feel buttons: pointer events (iOS 15 :active is not enough).
    // Visual class is instant. Beep on pointerdown; click must not double-beep.
    // NEVER vibrate.
    function bindPad(el, onDown, onUp) {
      if (!el) return;
      if (window.DeviceButtons && window.DeviceButtons.attach) {
        window.DeviceButtons.attach(el, {
          unlock: unlockAudio,
          shouldBeep: soundEnabled,
          beep: function () {
            suppressClickBeep = true;
            if (window.DeviceAudio) window.DeviceAudio.beep(true);
          },
          onDown: onDown,
          onUp: function (ev) {
            if (onUp) onUp(ev);
            setTimeout(function () { suppressClickBeep = false; }, 400);
          }
        });
      } else {
        el.addEventListener('pointerdown', function (ev) { unlockAudio(); onDown && onDown(ev); });
        el.addEventListener('pointerup', onUp);
        ['pointercancel', 'pointerleave'].forEach(function (evn) {
          el.addEventListener(evn, onUp);
        });
      }
    }
    $('btn-a').addEventListener('click', pressA);
    $('btn-b').addEventListener('click', pressB);
    $('btn-c').addEventListener('click', pressC);
    bindPad($('btn-a'), downA, upA);
    bindPad($('btn-b'), downB, upB);
    bindPad($('btn-c'), downC, upC);
    bindPad($('btn-reset'), function (ev) {}, function (ev) {});
    $('btn-reset').addEventListener('click', resetTap);
    function keyPressVisual(id, on) {
      if (window.DeviceButtons) window.DeviceButtons.setPressed($(id), on);
    }
    document.addEventListener('keydown', function (e) {
      if (e.repeat) return;
      var k = e.key;
      unlockAudio();
      if (k === 'a' || k === 'A' || k === 'ArrowLeft') {
        keyA = true; keyPressVisual('btn-a', true);
        if (isClockSetView()) { getClockHold().onKeyDown('h'); }
        else pressA();
        e.preventDefault();
      } else if (k === 'b' || k === 'B' || k === 'Enter' || k === 'ArrowRight') {
        keyB = true; keyPressVisual('btn-b', true);
        if (isClockSetView()) { getClockHold().onKeyDown('m'); }
        else pressB();
        e.preventDefault();
      } else if (k === 'c' || k === 'C' || k === 'Escape') { keyC = true; keyPressVisual('btn-c', true); pressC(); e.preventDefault(); }
    });
    document.addEventListener('keyup', function (e) {
      var k = e.key;
      if (k === 'a' || k === 'A' || k === 'ArrowLeft') { keyA = false; keyPressVisual('btn-a', false); getClockHold().onKeyUp(); }
      else if (k === 'b' || k === 'B' || k === 'Enter' || k === 'ArrowRight') { keyB = false; keyPressVisual('btn-b', false); getClockHold().onKeyUp(); }
      else if (k === 'c' || k === 'C' || k === 'Escape') { keyC = false; keyPressVisual('btn-c', false); }
    });
    // COUNT-screen swipe fallback for shake (used when DeviceMotion is denied).
    if (canvas) {
      canvas.style.touchAction = 'manipulation';
      canvas.addEventListener('pointerdown', function (ev) {
        if (isDigivice() && window.Dv1999UI) window.Dv1999UI.onCanvasPointerDown(penHost(), ev);
        if (isPen20() && window.Pen20UI) window.Pen20UI.onCanvasPointerDown(penHost(), ev);
        if (isPendulum() && window.PendulumUI) window.PendulumUI.onCanvasPointerDown(penHost(), ev);
      });
      canvas.addEventListener('pointermove', function (ev) {
        if (isDigivice() && window.Dv1999UI) window.Dv1999UI.onCanvasPointerMove(penHost(), ev);
        if (isPen20() && window.Pen20UI) window.Pen20UI.onCanvasPointerMove(penHost(), ev);
        if (isPendulum() && window.PendulumUI) window.PendulumUI.onCanvasPointerMove(penHost(), ev);
      });
      canvas.addEventListener('pointerup', function (ev) {
        if (isDigivice() && window.Dv1999UI) window.Dv1999UI.onCanvasPointerUp(ev);
        if (isPen20() && window.Pen20UI) window.Pen20UI.onCanvasPointerUp(ev);
        if (isPendulum() && window.PendulumUI) window.PendulumUI.onCanvasPointerUp(ev);
      });
      canvas.addEventListener('pointercancel', function (ev) {
        if (isDigivice() && window.Dv1999UI) window.Dv1999UI.onCanvasPointerUp(ev);
        if (isPen20() && window.Pen20UI) window.Pen20UI.onCanvasPointerUp(ev);
        if (isPendulum() && window.PendulumUI) window.PendulumUI.onCanvasPointerUp(ev);
      });
    }

    document.querySelectorAll('.face-icon').forEach(function (el) {
      el.addEventListener('click', function () {
        lastKeyAt = Date.now();
        beep();
        var id = el.getAttribute('data-icon');
        if (id === 'CALL') return;
        if (anyOverlay()) return;
        if (view === 'grave' || view === 'dying' || view === 'evo' || view === 'battle' || view === 'link' || view === 'linkWait') return;
        var idx = selectable().indexOf(id);
        if (idx < 0) return;
        if (typeof isDmgz === 'function' && isDmgz() && window.DmgzUI) {
          if (!state || state.dead || state.stage === 'egg') return;
          if (sel === idx && view === 'play') window.DmgzUI.pressB(penHost());
          else { view = 'play'; sel = idx; }
          return;
        }
        if (sel === idx && view === 'play') confirmSel();
        else {
          // jump to that icon (selected); second tap / B confirms
          view = 'play';
          sel = idx;
        }
      });
    });

    $('extra-btn').addEventListener('click', function () {
      if ($('overlay-extra').classList.contains('show')) hideAllOverlays();
      else { hideAllOverlays(); fillStepsPanels(); showOverlay('overlay-extra', true); }
    });
    document.querySelectorAll('[data-close]').forEach(function (b) {
      b.addEventListener('click', function () {
        stepsPromptDismissed = true;
        hideAllOverlays();
      });
    });
    // Tapping the dimmed backdrop also dismisses the steps prompt / help
    // (the device C button is covered by the overlay, so this is an exit).
    ['overlay-steps-prompt', 'overlay-steps-help'].forEach(function (id) {
      var el = $(id);
      if (!el) return;
      el.addEventListener('click', function (e) {
        if (e.target === el) {
          stepsPromptDismissed = true;
          hideAllOverlays();
        }
      });
    });
    $('btn-settings').addEventListener('click', function () {
      hideAllOverlays();
      if (state && $('speed')) $('speed').value = String(state.speed || 1);
      updateSoundBtn();
      showOverlay('overlay-settings', true);
    });
    $('btn-help').addEventListener('click', function () {
      hideAllOverlays();
      showOverlay('overlay-help', true);
    });
    $('btn-export').addEventListener('click', function () { hideAllOverlays(); openExport(); });
    $('btn-import').addEventListener('click', function () { hideAllOverlays(); showOverlay('overlay-import', true); });
    $('btn-newgame').addEventListener('click', function () {
      hideAllOverlays();
      fillEggGrid();
      showOverlay('overlay-egg', true);
    });
    $('btn-install').addEventListener('click', function () { hideAllOverlays(); showOverlay('overlay-install', true); });
    $('btn-pvp').addEventListener('click', function () {
      hideAllOverlays();
      startLinkWait();
    });
    $('btn-sound').addEventListener('click', function () {
      toggleSound();
    });
    if ($('speed')) {
      $('speed').addEventListener('change', function () {
        if (!state) return;
        state.speed = parseInt($('speed').value, 10) || 1;
        state.speedMigrated = true;
        persist();
        toast('時間速度 ×' + state.speed);
      });
    }
    $('copy-export').addEventListener('click', function () {
      var t = $('export-code').value;
      if (navigator.clipboard) navigator.clipboard.writeText(t).then(function () { toast('已複製存檔碼'); });
      else { $('export-code').select(); document.execCommand('copy'); toast('已複製存檔碼'); }
    });
    $('do-import').addEventListener('click', function () { doImportText($('import-code').value); });
    $('start-scan').addEventListener('click', startScan);
    $('stop-scan').addEventListener('click', stopScan);

    document.querySelectorAll('.js-sync-steps').forEach(function (btn) {
      btn.addEventListener('click', function () { runShortcut(); });
    });
    document.querySelectorAll('.js-motion-steps').forEach(function (btn) {
      btn.addEventListener('click', function () { requestMotion(); });
    });
    var shakeBtn = $('btn-shake-fallback');
    if (shakeBtn) {
      shakeBtn.addEventListener('click', function () {
        if (window.PendulumShake) window.PendulumShake.simulate(1);
        if (isDigivice() && window.Dv1999UI) window.Dv1999UI.noteShakeOnState(penHost(), 1);
        if (isPen20() && window.Pen20UI) window.Pen20UI.noteShakeOnState(penHost(), 1);
        if (isPendulum() && window.PendulumUI) window.PendulumUI.noteShakeOnState(penHost(), 1);
        toast('模擬搖動 +1');
      });
    }
    document.querySelectorAll('.js-steps-help').forEach(function (btn) {
      btn.addEventListener('click', function () {
        hideAllOverlays();
        showOverlay('overlay-steps-help', true);
      });
    });

    var jog = $('jogress-box');
    if (jog) {
      jog.addEventListener('click', function (e) {
        var ev = e.target.getAttribute && e.target.getAttribute('data-jogress-evolve');
        var tg = e.target.getAttribute && e.target.getAttribute('data-jogress');
        if (ev && window.Engine.tryJogress) {
          var fromId = state.mon;
          var r = window.Engine.tryJogress(state, ev);
          persist();
          hideAllOverlays();
          if (r && r.ok) {
            evoFx = { t: 0, from: fromId, to: state.mon };
            view = 'evo';
          }
        } else if (tg) {
          hideAllOverlays();
          cpuBattle(true);
        }
      });
    }

    applyShellLayout();
    applyShell();
    bindLayout();
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () { relayout(); });
    }
    var shellArt = $('shell-art');
    if (shellArt) shellArt.addEventListener('load', function () { relayout(); });

    ingestUrl();
    // pageshow fires on iOS for the initial load, bfcache restore, coming
    // back from shortcuts://, and some resumes. Only ingest ?steps= here —
    // never reopen the launch prompt (that is cold-launch only, below).
    window.addEventListener('pageshow', function () { catchUpNow(); ingestUrl(); });
    window.addEventListener('hashchange', function () { ingestUrl(); });
    // 2. visibilitychange 與 pagehide 同步處理 linkWait 與 link 狀態復原
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') {
        catchUpNow();
        ingestUrl();
      } else {
        persist();
        handleLinkBackgrounded();
      }
    });
    // v31: iOS 15 standalone may freeze rAF/timers in the background or
    // kill the page. Save on hide, catch up immediately on resume, and keep
    // a 1 s watchdog in case rAF stalls after a resume.
    window.addEventListener('pagehide', function () {
      persist();
      handleLinkBackgrounded();
    });
    window.addEventListener('focus', function () { catchUpNow(); });
    setInterval(function () {
      if (document.visibilityState === 'hidden') return;
      if (Date.now() - lastFrameAt > 1500) safeFrameStep();
    }, 1000);

    // v35: user sprite overrides (assets/user-sprites/manifest.json).
    if (window.UserSprites && window.UserSprites.load) {
      window.UserSprites.onChange(function () { cache = {}; fillEggGrid(); });
      try { window.UserSprites.load(); } catch (e) {}
    }
    if (window.DmgzSprites && window.DmgzSprites.onChange) {
      window.DmgzSprites.onChange(function () { lastScreen97Key = ''; fillEggGrid(true); });
    }
    if ('serviceWorker' in navigator && !shotMode) {
      // v186 (Eric t239u, mixed old/new images): a new sw.js no longer takes
      // over a running page. It waits; the page lets it in only while the app
      // is hidden (or still behind the boot cover) and then reloads, so one
      // page always runs one build's HTML, JS, shells and pictures.
      var swPending = null, swReloading = false, swReg = null;
      var updateVerUi = function () {
        var elV = $('app-version');
        if (elV && ASSET_V) elV.textContent = '版本：v' + ASSET_V + (swPending ? '（新版已就緒）' : '');
        var btnU = $('btn-sw-update');
        if (btnU) btnU.textContent = swPending ? '立即更新到最新版' : '檢查更新';
      };
      updateVerUi();
      var swSwap = function (force) {
        if (!swPending || !navigator.serviceWorker.controller) return;
        if (force || document.visibilityState === 'hidden' || document.documentElement.classList.contains('booting')) {
          try { swPending.postMessage({ type: 'SKIP_WAITING' }); } catch (eM) {}
        }
      };
      navigator.serviceWorker.addEventListener('controllerchange', function () {
        if (swReloading) return;
        swReloading = true;
        persist();
        location.reload();
      });
      document.addEventListener('visibilitychange', function () { swSwap(false); });
      var btnSwUpd = $('btn-sw-update');
      if (btnSwUpd) {
        btnSwUpd.addEventListener('click', function () {
          if (swPending) { swSwap(true); return; }
          if (swReg && swReg.update) {
            toast('正在檢查更新…');
            swReg.update().then(function () {
              if (swReg.waiting) { swPending = swReg.waiting; updateVerUi(); swSwap(true); }
              else if (!swReg.installing) toast('目前已是最新版 v' + ASSET_V);
            }).catch(function () { toast('無法檢查更新'); });
          }
        });
      }
      navigator.serviceWorker.register('./sw.js').then(function (reg) {
        swReg = reg;
        var track = function (w, fromBootWaiting) {
          if (!w) return;
          var ready = function () {
            if (w.state === 'installed') {
              swPending = w;
              updateVerUi();
              // If a new SW was ALREADY waiting from a prior visit and the page just booted,
              // activate it right away instead of missing the ~30ms booting-class window.
              swSwap(!!(fromBootWaiting && Date.now() - bootAt < 2500));
            }
          };
          w.addEventListener('statechange', ready);
          ready();
        };
        track(reg.waiting, true);
        reg.addEventListener('updatefound', function () { track(reg.installing, false); });
      }).catch(function () {});
      try {
        if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
      } catch (eP) {}
    }
    window.VpetDebug = {
      clockSeconds: function () {
        return (window.Devices && window.Devices.clockSeconds) ? window.Devices.clockSeconds(state) : null;
      },
      family: function () { return state && state.family; },
      gameTime: function () { return state ? (state.gameTime || 0) : 0; },
      dead: function () { return !!(state && state.dead); },
      /* v33 test hook (LCD text audit): show one screen with the given
         sub-state and draw it once. No effect on the save. */
      renderView: function (v, o) {
        o = o || {};
        if (!state) return null;
        if (o.state) for (var k in o.state) state[k] = o.state[k];
        view = v;
        if ('sel' in o) sel = o.sel;
        if ('statusPage' in o) statusPage = o.statusPage;
        if ('foodSel' in o) foodSel = o.foodSel;
        if ('battleSel' in o) battleSel = o.battleSel;
        if ('lightSel' in o) lightSel = o.lightSel;
        if ('albumSel' in o) albumSel = o.albumSel;
        if ('connectSel' in o) connectSel = o.connectSel;
        if (o.train) { for (var t in o.train) train[t] = o.train[t]; }
        if (o.charge) { for (var c in o.charge) charge[c] = o.charge[c]; }
        if (o.evoFx) { for (var e in o.evoFx) evoFx[e] = o.evoFx[e]; }
        if (o.battleFx) { for (var b in o.battleFx) battleFx[b] = o.battleFx[b]; }
        if (o.pose) playPose(o.pose.name, o.pose.ms || 600000, o.pose.extra);
        if (o.eatAnim) eatAnim = o.eatAnim;
        if (o.flushAnim) flushAnim = o.flushAnim;
        if ('walkX' in o) walk.x = o.walkX;
        if ('animAt' in o) shotAnimAt = o.animAt;
        draw();
        return view;
      },
      statusPageCount: function () { return statusPages().length; },
      /* v88 test hooks: leave the frozen screenshot mode so timers run, and
         read the training state. No effect on a normal page. */
      liveMode: function () { shotMode = false; },
      trainState: function () { return JSON.parse(JSON.stringify(train || {})); },
      viewName: function () { return view; },
      /* v90 test hook (button audit): the UI state behind the LCD. */
      uiState: function () {
        return { view: view, sel: sel, eat: !!eatAnim.on, flush: !!flushAnim.on,
          pose: (poseFx.name && performance.now() < poseFx.until) ? poseFx.name : null,
          foodSel: foodSel, lightSel: lightSel, statusPage: statusPage,
          setMode: isClockSetView(), sound: soundOn };
      },
      walkX: function () { return walk.x; },
      trainGen: function () { return trainGen; },
      v25Timing: function () { var L = v25Layout(train.mode || 'meter'); return { hold: V25.shotHold, shot: L.shotMs, layout: L }; },
      nextTrainGen: nextTrainGen,
      scheduleTrainResultPose: scheduleTrainResultPose,
      attackItem: attackItem,
      isBabyBubble97: isBabyBubble97,
      ver1TrainScene: ver1TrainScene
    };

    var params = new URLSearchParams(location.search);
    var shot = params.get('shot') || params.get('debug');
    // v99: a link that would open a hidden line (?egg=pen_…, ?shot=pen-…,
    // digivice…) is ignored; the app starts normally (save or picker).
    if (shot && shot !== '1' && shotSelectsHidden(shot, params.get('egg'))) shot = null;
    if (shot && shot !== '1') {
      applyShot(shot);
    } else if (window.SaveIO.hasLocal()) {
      var saved = window.SaveIO.loadLocal();
      if (saved && !stateAllowed(saved)) {
        // v99: hidden line. Keep the save (main slot untouched, plus a parked
        // copy) and open the picker with only the enabled lines.
        parkHiddenSave(saved);
        showPickerOnly('這個存檔的版本目前暫停使用，存檔已保留；請先選一般版或 20 週年版');
      } else {
        try { loadGame(saved); } catch (e) { fillEggGrid(); showOverlay('overlay-egg', true); }
      }
    } else {
      fillEggGrid();
      var cancel = $('egg-cancel');
      if (cancel) cancel.style.display = 'none';
      showOverlay('overlay-egg', true);
    }

    maybeShowStepsPrompt();

    requestAnimationFrame(loop);
  }

  document.addEventListener('DOMContentLoaded', bind);

  window.DigiviceUI = {
    applyShot: applyShot,
    SELECTABLE: SELECTABLE,
    getFoodSel: function () { return foodSel; },
    setFoodSel: function (n) { foodSel = n ? 1 : 0; },
    is1997PlayDark: is1997PlayDark
  };
})();

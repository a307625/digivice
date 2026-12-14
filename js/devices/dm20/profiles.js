/**
 * Digital Monster Ver.20th (DM20 brick) — egg → shell map and profile.
 * Phase 1 split (v218): moved verbatim from js/devices/registry.js.
 * registry.js still registers these profiles in the same order and passes
 * its LAYOUT_1997 (DM20 keeps the v25 1997 layout), so profileFor and the
 * picker are unchanged. The boot-shell in index.html keeps an inline copy
 * of DM20_EGGS (it runs before any script); tests/sw-assets-sync.test.js
 * checks the two stay equal.
 * Classic script (iOS 15 Safari), ES5. Loaded before registry.js.
 */
(function (root) {
  'use strict';

  var DM20_EGGS = {
    zuba: 'dm20-zuba', meicoo: 'dm20-zuba',
    corona: 'dm20-omega',
    luna: 'dm20-alpha', doru: 'dm20-alpha',
    hack: 'dm20-brown', dra_blue: 'dm20-brown', dra_green: 'dm20-brown',
    anime_agumon: 'dm20-brown', anime_gabumon: 'dm20-brown'
  };

  /* v222 Phase 2A: the DM20 10-icon face (Bandai 841850 manual, Humulos,
     NamuWiki). Top row L->R: Status, Feed, Train, Colosseum, Flush. Bottom
     row L->R: Lights, Medical, Album, Connect, Call (alert only). The shell
     art's printed 8-icon bands were painted out (v222) and the app draws
     these 10 glyphs (icons/shell/dm20-icons/<id>.png), 5 per row on an even
     94 px pitch across the 470 px glass (shell px 150-620 of 1334; rows
     centred at y 305 / 649 of 926). LCD, buttons and aspect stay LAYOUT_1997. */
  var DM20_ICON_CX = [197, 291, 385, 479, 573];
  var DM20_SLOT_W = 72, DM20_SLOT_H = 60, DM20_ART_W = 1334, DM20_ART_H = 926;
  function dm20Row(cy) {
    return DM20_ICON_CX.map(function (cx) {
      return {
        left: Math.round((cx - DM20_SLOT_W / 2) / DM20_ART_W * 100000) / 1000,
        top: Math.round((cy - DM20_SLOT_H / 2) / DM20_ART_H * 100000) / 1000,
        width: Math.round(DM20_SLOT_W / DM20_ART_W * 100000) / 1000,
        height: Math.round(DM20_SLOT_H / DM20_ART_H * 100000) / 1000
      };
    });
  }
  var DM20_NAMES_TOP = ['STATUS', 'FEED', 'TRAIN', 'COLOSSEUM', 'FLUSH'];
  var DM20_NAMES_BOT = ['LIGHT', 'MEDIC', 'ALBUM', 'CONNECT', 'CALL'];
  var DM20_SELECTABLE = ['STATUS', 'FEED', 'TRAIN', 'COLOSSEUM', 'FLUSH', 'LIGHT', 'MEDIC', 'ALBUM', 'CONNECT'];
  var layoutCache = null;
  function dm20Layout(LAYOUT_1997) {
    if (layoutCache && layoutCache.base === LAYOUT_1997) return layoutCache.layout;
    var L = {
      aspectW: LAYOUT_1997.aspectW,
      aspectH: LAYOUT_1997.aspectH,
      lcd: LAYOUT_1997.lcd,
      /* v228 (Eric t334u item 4): the larger pre-v187 screen. 6f91833 (v187)
         shrank the 1997 glass to the 31.784 x 45.788 % square (dots 31.034 x
         22.354 %); DM20 keeps the earlier v185 size: dots in the LAYOUT_1997
         LCD box above, one picture over the v185 open panel (shell px
         140-632 x 244-712 of 1334 x 926). */
      glass: { left: 10.495, top: 26.35, width: 36.882, height: 50.54 },
      buttons: LAYOUT_1997.buttons,
      icons_top: dm20Row(305),
      icons_bot: dm20Row(649),
      names_top: DM20_NAMES_TOP,
      names_bot: DM20_NAMES_BOT,
      glyphDir: 'dm20-icons',
      glyphFull: true,
      chamber: null
    };
    layoutCache = { base: LAYOUT_1997, layout: L };
    return L;
  }

  function dm20Profile(shell, eggKind, LAYOUT_1997) {
    var LAYOUT_DM20 = dm20Layout(LAYOUT_1997);
    return {
      id: 'dm20-' + (eggKind || 'zuba'),
      family: 'dm20',
      line: 'dm20',
      shell: shell,
      orient: 'landscape',
      version: 20,
      layout: LAYOUT_DM20,
      iconsTop: LAYOUT_DM20.names_top,
      iconsBot: LAYOUT_DM20.names_bot,
      selectable: DM20_SELECTABLE.slice(),
      statusPages: ['name', 'age', 'hunger', 'strength', 'effort', 'dp', 'win', 'winTag'],
      buttonStyle: 'dm20-gold',
      lightsOff: 'visible-z',
      clockSet: '1997',
      hatchMinutes: 1,
      engine: 'Engine',
      steps: true,
      eggKind: eggKind
    };
  }

  var api = {
    DM20_EGGS: DM20_EGGS,
    DM20_NAMES_TOP: DM20_NAMES_TOP,
    DM20_NAMES_BOT: DM20_NAMES_BOT,
    DM20_SELECTABLE: DM20_SELECTABLE,
    dm20Layout: dm20Layout,
    dm20Profile: dm20Profile
  };
  root.Dm20Profiles = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

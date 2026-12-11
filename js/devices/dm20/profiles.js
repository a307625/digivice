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

  function dm20Profile(shell, eggKind, LAYOUT_1997) {
    return {
      id: 'dm20-' + (eggKind || 'zuba'),
      family: 'dm20',
      line: 'dm20',
      shell: shell,
      orient: 'landscape',
      version: 20,
      layout: LAYOUT_1997,
      iconsTop: LAYOUT_1997.names_top,
      iconsBot: LAYOUT_1997.names_bot,
      selectable: ['STATUS', 'FEED', 'TRAIN', 'BATTLE', 'FLUSH', 'LIGHT', 'MEDIC'],
      statusPages: ['name', 'age', 'hunger', 'strength', 'effort', 'dp', 'win'],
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
    dm20Profile: dm20Profile
  };
  root.Dm20Profiles = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

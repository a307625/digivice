/**
 * Digital Monster COLOR Godzilla 70th Edition — device profiles & independent layout.
 * Strictly isolated: defines its own LAYOUT_DMGZ without referencing or modifying
 * js/devices/dm1997/profiles.js or js/devices/dm20/profiles.js.
 * Registers both official shell editions with window.Devices.
 * Strictly ES5 classic script.
 */
(function (root) {
  'use strict';

  function dataMod() {
    if (root.DmgzData) return root.DmgzData;
    if (typeof module !== 'undefined' && module.exports && typeof require === 'function') {
      try { return require('./data.js'); } catch (e) { return null; }
    }
    return null;
  }

  // Independent COLOR brick layout (96x96 square color glass, 32x16 dot band, 8 icons).
  var LAYOUT_DMGZ = {
    aspectW: 1334,
    aspectH: 926,
    lcd: { left: 11.919, top: 40.227, width: 31.034, height: 22.354 },
    glass: { left: 11.544, top: 28.510, width: 31.784, height: 45.788 },
    colorGlass: true,
    glyphFull: true,
    glyphDir: 'dm1997-icons',
    buttons: {
      a: { cx: 81.459, cy: 26.422, w: 11.379, h: 16.393 },
      b: { cx: 81.459, cy: 50.53,  w: 11.379, h: 16.393 },
      c: { cx: 81.459, cy: 72.71,  w: 11.379, h: 16.393 },
      reset: { cx: 75.435, cy: 61.62, w: 4.819, h: 6.943 }
    },
    icons_top: [
      { left: 12.590, top: 30.704, width: 5.855, height: 6.296 },
      { left: 20.454, top: 30.704, width: 6.019, height: 6.296 },
      { left: 29.224, top: 30.526, width: 4.370, height: 6.652 },
      { left: 37.129, top: 30.407, width: 4.453, height: 6.890 }
    ],
    icons_bot: [
      { left: 13.126, top: 65.570, width: 4.783, height: 6.771 },
      { left: 20.907, top: 65.452, width: 5.112, height: 7.009 },
      { left: 29.018, top: 65.511, width: 4.783, height: 6.890 },
      { left: 36.510, top: 66.402, width: 5.690, height: 5.108 }
    ],
    names_top: ['STATUS', 'FEED', 'TRAIN', 'BATTLE'],
    names_bot: ['FLUSH', 'LIGHT', 'MEDIC', 'CALL'],
    chamber: null
  };

  var SELECTABLE = ['STATUS', 'FEED', 'TRAIN', 'BATTLE', 'FLUSH', 'LIGHT', 'MEDIC'];
  var STATUS_PAGES = ['name', 'age', 'gcells', 'hunger', 'strength', 'dp', 'win', 'quest'];

  function makeProfile(variant) {
    var D = dataMod();
    var meta = (D && D.SHELLS && D.SHELLS[variant]) || {
      id: 'dmc-gz-' + variant,
      shell: 'dmc-gz-' + variant,
      eggKind: 'dmgz_egg_' + variant,
      label: variant === 'classic'
        ? 'WARGREYMON: "G" EROSION MODE CLASSIC COLOR'
        : 'WARGREYMON: "G" EROSION MODE COLOR'
    };
    return {
      id: meta.id,
      family: 'dmc-godzilla',
      line: 'dmc-godzilla',
      shell: meta.shell,
      variant: variant,
      label: meta.label,
      orient: 'landscape',
      version: 'gz70',
      eggKind: meta.eggKind,
      eggs: [meta.eggKind],
      layout: LAYOUT_DMGZ,
      iconsTop: LAYOUT_DMGZ.names_top,
      iconsBot: LAYOUT_DMGZ.names_bot,
      selectable: SELECTABLE.slice(),
      statusPages: STATUS_PAGES.slice(),
      buttonStyle: 'dmc-gz-' + variant,
      lightsOff: 'blank',
      clockSet: 'dmc-godzilla',
      hatchMinutes: 8 / 60,
      engine: 'DmgzEngine',
      steps: false
    };
  }

  function register() {
    if (!root.Devices || typeof root.Devices.register !== 'function') return;
    root.Devices.register(makeProfile('black'));
    root.Devices.register(makeProfile('classic'));
  }
  register();

  var api = {
    LAYOUT: LAYOUT_DMGZ,
    SELECTABLE: SELECTABLE,
    STATUS_PAGES: STATUS_PAGES,
    makeProfile: makeProfile,
    register: register
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.DmgzProfiles = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

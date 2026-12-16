/**
 * Digital Monster 1997 Ver.1–5 (一般版磚機) — shell layouts and profile.
 * Phase 1 split (v219): moved verbatim from js/devices/registry.js.
 * registry.js still registers the five 1997 profiles first and in the same
 * order, and re-exports LAYOUT_1997 (also used by DM20) and dm1997Profile,
 * so profileFor, the picker and the boot shell are unchanged.
 * Classic script (iOS 15 Safari), ES5. Loaded before registry.js.
 */
(function (root) {
  'use strict';

  // Exact v25 1997 / DM20 LCD and pad percentages. Do not change:
  // existing shells were measured against these numbers.
  var LAYOUT_1997 = {
    aspectW: 1494,
    aspectH: 1037,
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
    names_bot: ['FLUSH', 'LIGHT', 'MEDIC', 'CALL'],
    chamber: null
  };

  /* v187 (Eric t242): the Digital Monster COLOR screen. Measured on Eric's
     two photos (purple Ver.3, white Ver.2) against the inner frame, which
     has the same proportions as our shell's (photo 1.341 / 1.31, ours
     1.345): the glass is square, shows exactly the 96x96 picture (32x32
     dots) and sits at shell px 154-578 x 264-688 of 1334x926 (424 px; 63%
     of the frame's inner width, 85% of its height, vertically centred).
     The dot area is picture rows 24-71, so the LCD window is the middle
     half of the glass (less the 5 px rim). Icons sit on the 24 px grid of
     the picture (centres x 12/36/60/84, y 10.5 and 85.5) at 1.1x the
     printed ink. DM20 keeps LAYOUT_1997. */
  var LAYOUT_1997C = {
    aspectW: LAYOUT_1997.aspectW,
    aspectH: LAYOUT_1997.aspectH,
    lcd: { left: 11.919, top: 40.227, width: 31.034, height: 22.354 },
    glass: { left: 11.544, top: 28.510, width: 31.784, height: 45.788 },
    glyphFull: true,
    buttons: LAYOUT_1997.buttons,
    /* v199 (Eric t275u): sit slightly toward each band's centre (y 11.2 /
       84.8 of the 96 px picture, was 10.5 / 85.5) so the rows are no longer
       hugging the outer edges, but still a little high on top and a little
       low on the bottom — not fully centred. */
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
    names_top: LAYOUT_1997.names_top,
    names_bot: LAYOUT_1997.names_bot,
    chamber: null
  };

  function dm1997Profile(ver) {
    ver = ver >= 1 && ver <= 5 ? ver : 1;
    return {
      id: 'dm1997-v' + ver,
      family: 'dm1997',
      line: 'dm1997',
      shell: 'dm1997-v' + ver,
      orient: 'landscape',
      version: ver,
      layout: LAYOUT_1997C,
      iconsTop: LAYOUT_1997C.names_top,
      iconsBot: LAYOUT_1997C.names_bot,
      selectable: ['STATUS', 'FEED', 'TRAIN', 'BATTLE', 'FLUSH', 'LIGHT', 'MEDIC'],
      statusPages: ['age', 'hunger', 'strength', 'dp', 'win'],
      buttonStyle: 'brick-1997',
      lightsOff: 'blank',
      clockSet: '1997',
      // v36: Eric's decision, Ver.1 hatches 5 min after SET (Bandai manual).
      // Ver.2-5 keep the 1-minute engine hatch until each is audited.
      hatchMinutes: ver === 1 ? 5 : 1,
      engine: 'Engine',
      steps: true
    };
  }

  var api = {
    LAYOUT_1997: LAYOUT_1997,
    LAYOUT_1997C: LAYOUT_1997C,
    dm1997Profile: dm1997Profile
  };
  root.Dm1997Profiles = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

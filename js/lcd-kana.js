/**
 * v301: Japanese LCD kana font & real-hardware word bitmaps for 1997 (Ver.1-5)
 * and DM20 (Ver.20th).
 *
 * 7 rows per glyph, 1 glyph pixel = 1 LCD dot (the same dot size as every
 * sprite and letter). Core menu & status kana are rebuilt dot-for-dot from
 * real Bandai Ver.20th hardware photos/videos:
 *   - エサ / プロテイン (real DM20 food menu photo)
 *   - シングル / タッグ (real DM20 Colosseum menu video)
 *   - つづき / さいしょ (real DM20 Colosseum mode video)
 *   - おなか / きんりょく / どりょく / たいりょく / しょうりつ / 才 (status-jp.js)
 * Kept in its own file so js/items.js (the HUD art) is untouched.
 * Classic script, ES5.
 */
(function (root) {
  'use strict';

  var RAW_KANA = {
    /* Food menu (real hardware photo: エサ / プロテイン) */
    "エ": [
      "00000",
      "11111",
      "00100",
      "00100",
      "00100",
      "11111",
      "00000"
    ],
    "サ": [
      "01001",
      "11111",
      "01001",
      "00001",
      "00001",
      "01110",
      "00000"
    ],
    "プ": [
      "000010",
      "000101",
      "111010",
      "001000",
      "001000",
      "010000",
      "100000"
    ],
    "ロ": [
      "0000",
      "0000",
      "1111",
      "1001",
      "1001",
      "1001",
      "1111"
    ],
    "テ": [
      "000",
      "111",
      "000",
      "111",
      "010",
      "010",
      "100"
    ],
    "イ": [
      "0000",
      "0001",
      "0010",
      "0110",
      "1010",
      "0010",
      "0010"
    ],
    "ン": [
      "0000",
      "1100",
      "0000",
      "0001",
      "0001",
      "0001",
      "1110"
    ],

    /* Colosseum kind (real hardware video: シングル / タッグ) */
    "シ": [
      "0000",
      "1100",
      "0000",
      "1101",
      "0001",
      "0001",
      "1110"
    ],
    "グ": [
      "00000000",
      "01111010",
      "01001001",
      "10001000",
      "00001000",
      "00010000",
      "01100000"
    ],
    "ク": [
      "00000",
      "01111",
      "01001",
      "10001",
      "00001",
      "00010",
      "01100"
    ],
    "ル": [
      "000000",
      "010100",
      "010100",
      "010100",
      "010100",
      "010101",
      "100110"
    ],
    "タ": [
      "00000",
      "01111",
      "01001",
      "01111",
      "10001",
      "00010",
      "01100"
    ],
    "ッ": [
      "00000",
      "00000",
      "00000",
      "10100",
      "10101",
      "00001",
      "01110"
    ],

    /* Colosseum mode (real hardware video: つづき / さいしょ) */
    "つ": [
      "00000",
      "00000",
      "11110",
      "00001",
      "00001",
      "00010",
      "01100"
    ],
    "づ": [
      "000101",
      "000000",
      "111100",
      "000010",
      "000010",
      "000100",
      "011000"
    ],
    "き": [
      "00100",
      "11110",
      "00100",
      "11111",
      "00100",
      "10000",
      "01110"
    ],
    "さ": [
      "00100",
      "11111",
      "00100",
      "00100",
      "10000",
      "01110",
      "00000"
    ],
    "い": [
      "000000",
      "100010",
      "100001",
      "100001",
      "100001",
      "010010",
      "000000"
    ],
    "し": [
      "10000",
      "10000",
      "10000",
      "10001",
      "10001",
      "01110",
      "00000"
    ],
    "ょ": [
      "0000",
      "0010",
      "0011",
      "0110",
      "1011",
      "0110",
      "0000"
    ],

    /* Status & lights kana synced to real hardware status-jp.js */
    "お": [
      "001001",
      "111110",
      "001000",
      "011110",
      "101001",
      "101001",
      "010010"
    ],
    "な": [
      "010000",
      "111010",
      "010001",
      "100010",
      "100111",
      "001010",
      "001110"
    ],
    "か": [
      "010010",
      "010001",
      "111101",
      "010100",
      "010100",
      "100100",
      "100100"
    ],
    "ん": [
      "100000",
      "100000",
      "100000",
      "100000",
      "101000",
      "110101",
      "100110"
    ],
    "り": [
      "10001",
      "10001",
      "10001",
      "01001",
      "00001",
      "00010",
      "00100"
    ],
    "く": [
      "0001",
      "0010",
      "0100",
      "1000",
      "0100",
      "0010",
      "0001"
    ],
    "た": [
      "01000",
      "11110",
      "01000",
      "10111",
      "10000",
      "10000",
      "10111"
    ],
    "う": [
      "01110",
      "00000",
      "01110",
      "10001",
      "00001",
      "00010",
      "01100"
    ],
    "ど": [
      "000101",
      "100000",
      "100110",
      "011000",
      "100000",
      "100000",
      "011110"
    ],
    "才": [
      "000010",
      "111111",
      "000010",
      "001111",
      "010010",
      "100010",
      "000110"
    ],

    /* 1997 lights (おふ) & DM20 lights (おこす / ねかす) */
    "ふ": [
      "01100",
      "00000",
      "00100",
      "00010",
      "10010",
      "10101",
      "00001"
    ],
    "こ": [
      "00000",
      "11110",
      "00001",
      "00000",
      "10000",
      "10000",
      "01111"
    ],
    "す": [
      "00010",
      "11111",
      "00010",
      "00110",
      "01010",
      "00110",
      "01000"
    ],
    "ね": [
      "010000",
      "010000",
      "111110",
      "010001",
      "110101",
      "010101",
      "010011"
    ],

    /* DM20 Album / Copy / Link kana (Bandai dot-matrix aesthetic) */
    "デ": [
      "000000",
      "111010",
      "000001",
      "111000",
      "010000",
      "010000",
      "100000"
    ],
    "ジ": [
      "000000",
      "110010",
      "000001",
      "110100",
      "000100",
      "000100",
      "111000"
    ],
    "モ": [
      "00000",
      "11110",
      "00100",
      "11111",
      "00100",
      "00100",
      "00111"
    ],
    "ス": [
      "00000",
      "11111",
      "00001",
      "00010",
      "00110",
      "01001",
      "10001"
    ],
    "ト": [
      "0000",
      "1000",
      "1000",
      "1100",
      "1010",
      "1000",
      "1000"
    ],
    "コ": [
      "0000",
      "1111",
      "0001",
      "0001",
      "0001",
      "0001",
      "1111"
    ],
    "ピ": [
      "000010",
      "100101",
      "100010",
      "111000",
      "100000",
      "100000",
      "011100"
    ],
    "ー": [
      "0000",
      "0000",
      "0000",
      "1111",
      "0000",
      "0000",
      "0000"
    ],
    "ラ": [
      "00000",
      "01110",
      "00000",
      "11111",
      "00001",
      "00010",
      "01100"
    ],
    "マ": [
      "00000",
      "11111",
      "00001",
      "00010",
      "01100",
      "00100",
      "00010"
    ],
    "せ": [
      "01010",
      "01010",
      "11111",
      "01010",
      "01010",
      "01000",
      "00111"
    ],
    "ま": [
      "00100",
      "11111",
      "00100",
      "11111",
      "01100",
      "10100",
      "01111"
    ],
    "え": [
      "00100",
      "00010",
      "11111",
      "00010",
      "00100",
      "01010",
      "10011"
    ],
    "は": [
      "10010",
      "11111",
      "10010",
      "10010",
      "10110",
      "10101",
      "10110"
    ],
    "じ": [
      "10101",
      "10000",
      "10000",
      "10001",
      "10001",
      "01110",
      "00000"
    ],
    "め": [
      "00100",
      "01010",
      "11110",
      "10101",
      "10101",
      "11001",
      "01100"
    ],
    "ひ": [
      "00000",
      "11010",
      "01011",
      "10001",
      "10001",
      "10001",
      "01110"
    ],
    "だ": [
      "010101",
      "111000",
      "010000",
      "100110",
      "100000",
      "100000",
      "100110"
    ],
    "み": [
      "11100",
      "00100",
      "01010",
      "11111",
      "10010",
      "00010",
      "00010"
    ],
    "ぎ": [
      "001010",
      "111001",
      "001000",
      "111110",
      "001000",
      "100000",
      "011100"
    ],
    "ら": [
      "01100",
      "00010",
      "01000",
      "10110",
      "11001",
      "00001",
      "01110"
    ],
    "→": [
      "001000",
      "001100",
      "111110",
      "111111",
      "111110",
      "001100",
      "001000"
    ]
  };

  /* Exact dot-for-dot full-word bitmaps captured from real Bandai Ver.20th
     hardware photos/videos (preserves Bandai's authentic non-uniform kerning
     such as 0-dot gap between プ/ロ and テ/イ, 2-dot gap in エサ, and exact
     column alignment of シングル/タッグ and つづき/さいしょ). */
  var WORD_BITMAPS = {
    /* Real DM20 food menu photo (cols 8..19 when drawn from x=7: dx=1) */
    "エサ": {
      dx: 1,
      rows: [
        "000000001001",
        "111110011111",
        "001000001001",
        "001000000001",
        "001000000001",
        "111110001110",
        "000000000000"
      ]
    },
    /* Real DM20 food menu photo (cols 8..30 when drawn from x=7: dx=1) */
    "プロテイン": {
      dx: 1,
      rows: [
        "00001000000000000000000",
        "00010100000111000100001",
        "11101011110000001000001",
        "00100010010111011001101",
        "00100010010010101000001",
        "01000010010010001000010",
        "10000011110100001001100"
      ]
    },
    /* Real DM20 Colosseum menu video (cols 7..30 when drawn from x=7: dx=0) */
    "シングル": {
      dx: 0,
      rows: [
        "000000000000000000000000",
        "110001100001111010010100",
        "000000000001001001010100",
        "110100001010001000010100",
        "000100001000001000010100",
        "000100001000010000010101",
        "111001110001100000100110"
      ]
    },
    /* Real DM20 Colosseum menu video (cols 7..26 when drawn from x=7: dx=0) */
    "タッグ": {
      dx: 0,
      rows: [
        "00000000000000000000",
        "01111000000001111010",
        "01001000000001001001",
        "01111010100010001000",
        "10001010101000001000",
        "00010000001000010000",
        "01100001110001100000"
      ]
    },
    /* Real DM20 Colosseum mode video (cols 9..26 when drawn from x=7: dx=2) */
    "つづき": {
      dx: 2,
      rows: [
        "000000000101000100",
        "000000000000011110",
        "111100111100000100",
        "000010000010011111",
        "000010000010000100",
        "000100000100010000",
        "011000011000001110"
      ]
    },
    /* Real DM20 Colosseum mode video (cols 9..31 when drawn from x=7: dx=2) */
    "さいしょ": {
      dx: 2,
      rows: [
        "00100000000001000000000",
        "11111010001001000000010",
        "00100010000101000000011",
        "00100010000101000100110",
        "10000010000101000101011",
        "01110001001000111000110",
        "00000000000000000000000"
      ]
    }
  };

  var INK = '#1a1c16ff';
  var GLYPHS = {};
  Object.keys(RAW_KANA).forEach(function (ch) {
    var rows = RAW_KANA[ch];
    GLYPHS[ch] = { w: rows[0].length, h: rows.length, rows: rows };
  });

  function has(ch) { return !!GLYPHS[ch]; }

  function digitW() { return 4; }

  /* Width in LCD dots (digits use the 4-wide device digits). */
  function kanaDots(text, tracking) {
    if (typeof tracking !== 'number') tracking = 1;
    var w = 0, n = 0;
    text = String(text || '');
    for (var i = 0; i < text.length; i++) {
      var ch = text.charAt(i);
      if (GLYPHS[ch]) { w += GLYPHS[ch].w + tracking; n++; }
      else if (/[0-9]/.test(ch)) { w += digitW() + tracking; n++; }
    }
    return n ? w - tracking : 0;
  }

  function drawGlyph(ctx, g, x, y, scale) {
    ctx.fillStyle = INK;
    for (var r = 0; r < g.h; r++) {
      var row = g.rows[r];
      for (var c = 0; c < g.w; c++) {
        if (row.charAt(c) === '1') ctx.fillRect(x + c * scale, y + r * scale, scale, scale);
      }
    }
  }

  /* Draw a kana word. Digits go through VpetItems.drawNumber. */
  function drawKana(ctx, text, x, y, scale, tracking) {
    scale = scale || 1;
    if (typeof tracking !== 'number') tracking = 1;
    var dx = x;
    text = String(text || '');
    var wb = tracking === 1 ? WORD_BITMAPS[text] : null;
    if (wb) {
      var shift = (wb.dx || 0) * scale;
      var ox = x + shift;
      var wDots = wb.rows[0].length;
      drawGlyph(ctx, { w: wDots, h: wb.rows.length, rows: wb.rows }, ox, y, scale);
      dx = ox + wDots * scale;
      var A0 = root.VpetLcdAudit;
      if (A0 && A0.on && typeof A0.rec === 'function') {
        A0.rec({ kind: 'kana', text: text, x: ox, y: y, w: wDots * scale, h: wb.rows.length * scale, scale: scale });
      }
      return dx - x;
    }
    var I = root.VpetItems;
    for (var i = 0; i < text.length; i++) {
      var ch = text.charAt(i);
      if (GLYPHS[ch]) {
        drawGlyph(ctx, GLYPHS[ch], dx, y, scale);
        dx += (GLYPHS[ch].w + tracking) * scale;
      } else if (/[0-9]/.test(ch) && I && I.drawNumber) {
        I.drawNumber(ctx, Number(ch), dx, y, scale, 0);
        dx += (digitW() + tracking) * scale;
      }
    }
    var A = root.VpetLcdAudit;
    if (dx > x && A && A.on && typeof A.rec === 'function') {
      A.rec({ kind: 'kana', text: text, x: x, y: y, w: dx - x - Math.max(0, tracking) * scale, h: 7 * scale, scale: scale });
    }
    return dx - x;
  }

  var api = { RAW_KANA: RAW_KANA, WORD_BITMAPS: WORD_BITMAPS, GLYPHS: GLYPHS, has: has, kanaDots: kanaDots, drawKana: drawKana };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.LcdKana = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

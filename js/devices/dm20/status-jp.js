/**
 * v230 (Eric t340u): the Japanese Digital Monster Ver.20th status pages,
 * rebuilt dot for dot from Eric's video of a real DM20 paging through the
 * first pet's status. Page order on the device:
 *   name     : small pet icon cols 4-11 rows 10-15, black box cols 16-31
 *              rows 8-15 with the name scrolling through it in light dots
 *   age      : pet icon cols 0-7 rows 0-5, age digits ending col 23 rows 0-6,
 *              才 cols 25-30; scale icon cols 0-6 rows 8-15, weight digits
 *              ending col 23 rows 8-14, g cols 25-30
 *   hunger   : おなか rows 1-7, four hearts cols 0/8/16/24 rows 9-15
 *   strength : きんりょく rows 1-7, four hearts
 *   effort   : どりょく rows 0-7 (dakuten on row 0), four hearts
 *   dp       : たいりょく rows 1-7, meter: ticks on row 9 (cols 0/15/30),
 *              frame cols 0-30 rows 10-15 with cut corners
 *   win      : しょうりつ rows 0-6, S cols 0-5 rows 9-15, % digits ending
 *              col 22 rows 8-14, % sign cols 25-31 rows 9-15
 *   winTag   : the same page with T (cols 0-6) for Tag battles
 * Each art row is a 32-column LCD row ('#' = dot) unless it has its own x.
 * Kept out of js/lcd-kana.js so the 1997 kana stay byte-for-byte the same.
 * Classic script, ES5.
 */
(function (root) {
  'use strict';

  var PAGES = ['name', 'age', 'hunger', 'strength', 'effort', 'dp', 'win', 'winTag'];

  var LABELS = {
    hunger: { x: 0, y: 1, rows: [
      '...#..#...#.......#..#..........',
      '.#####.#.###.#....#...#.........',
      '...#......#...#..####.#.........',
      '..####...#...#....#.#...........',
      '.#.#..#..#..###...#.#...........',
      '.#.#..#....#.#...#..#...........',
      '..#..#.....###...#..#...........'
    ] },
    strength: { x: 0, y: 1, rows: [
      '...#....#......#...#..........#.',
      '..####..#......#...#...#.....#..',
      '....#...#......#...#...###..#...',
      '..#####.#.......#..#...#...#....',
      '.....#..#.#........#..###...#...',
      '.#..##..##.#.#....#..#.#.#...#..',
      '.##.....#..##....#....##.#....#.'
    ] },
    effort: { x: 0, y: 0, rows: [
      '...#.#..........................',
      '#......#...#..........#.........',
      '#..##..#...#...#.....#..........',
      '.##....#...#...###..#...........',
      '.#......#..#...#...#............',
      '#..........#..###...#...........',
      '#.........#..#.#.#...#..........',
      '.####....#....##.#....#.........'
    ] },
    dp: { x: 0, y: 1, rows: [
      '.#..........#...#..........#....',
      '####..#..#..#...#...#.....#.....',
      '.#....#...#.#...#...###..#......',
      '#.###.#...#..#..#...#...#.......',
      '#.....#.........#..###...#......',
      '#.....#........#..#.#.#...#.....',
      '#.###..##.....#....##.#....#....'
    ] },
    win: { x: 0, y: 0, rows: [
      '.#............###..#...#........',
      '.#.......#.........#...#...###..',
      '.#.......###..###..#...#.##...#.',
      '.#.......#...#...#..#..#......#.',
      '.#......###......#.....#......#.',
      '.#...#.#.#.#....#.....#......#..',
      '..###...##.#..##.....#.....##...'
    ] }
  };
  LABELS.winTag = LABELS.win;

  var SAI = { x: 25, y: 0, rows: ['....#.', '######', '....#.', '..####', '.#..#.', '#...#.', '...##.'] };
  var GRAM = { x: 25, y: 8, rows: ['..###.', '.#..#.', '..###.', '....##', '.####.', '#...#.', '.###..'] };
  var LETTER_S = { x: 0, y: 9, rows: ['.####.', '#....#', '#.....', '.####.', '.....#', '#....#', '.####.'] };
  var LETTER_T = { x: 0, y: 9, rows: ['#######', '...#...', '...#...', '...#...', '...#...', '...#...', '...#...'] };

  var HEART_ROW = 8;      /* heart art has an empty top row: dots on rows 9-15 */
  var NAME_BOX = { col: 16, row: 8, w: 16, h: 8 };
  var NAME_TEXT = { col: 31, row: 9 }; /* v312: enters cleanly from the right edge of NAME_BOX */
  var NAME_STEP_MS = 125;   /* 8 Hz: one column per step */
  var NAME_PAUSE_MS = 500;  /* brief empty-box gap before re-entering from the right */
  var METER_BARS = 14;

  /* v231 (Eric t341u): colours sampled from his close-up photos of the real
     DM20 (hearts.png, age-weight.png). The silhouettes are the same dots as the
     video; the eyes / mouth / window dots that were holes in the 1-bit video
     are coloured. Palette keys are single characters. */
  var COL = {
    '#': '#1a1c16',
    'A': '#3a3d42',
    'B': '#e6e708',
    'C': '#212029',
    'D': '#000000',
    'E': '#ce1400',
    'F': '#d6515a',
    'G': '#ce0810',
    'H': '#8c0c10',
    'I': '#ffffff',
    'J': '#520400',
    'K': '#6bcae6',
    'L': '#52b2ce',
    'M': '#ade7f7',
    'N': '#8471b5',
    'O': '#7b7942',
    'P': '#6351ad',
    'Q': '#fffff7',
    'R': '#b5b284',
    'S': '#e6dfad',
    'T': '#313131',
    'U': '#524d31',
    'V': '#a59608',
    'W': '#8c8208',
    'X': '#ad0000',
    'Y': '#efeba5',
    'Z': '#d6ca29',
    'a': '#fff34a',
    'b': '#f79a3a',
    'c': '#e6f3ff',
    'd': '#ff0c08',
    'e': '#e63d63',
    'f': '#f7083a',
    'g': '#bd0831',
    'h': '#efa2b5',
    'i': '#d60c3a',
    'j': '#639ede',
    'k': '#528ec5',
    'l': '#eff3f7',
    'm': '#9cbede',
    'n': '#84b2de',
    'o': '#b5cee6'
  };
  var PET_BY_VER = {
    '1': ['..A..A..', '.AAAAAA.', '.ABCCBD.', '.ACDDDD.', 'ACDEEDDD', 'ADDDDDDD', '........'],
    '2': ['.F.G.G..', '.HFHGH..', 'FGIGIGH.', 'FGGGGHH.', 'JHHHHHJ.', '.JJJJJ..', '........'],
    '3': ['..KKKL..', '.KMMMML.', '.KDIIDL.', '.KIIIML.', '.KMIIML.', '.KLIMLL.', '.K.KL.L.'],
    '4': ['........', '.NOOPO..', 'NQRPQSO.', 'OTNTRO..', 'ONPPQQU.', 'UQRQSU..', '.UUUUUU.'],
    '5': ['........', '........', '.VVWW...', 'VXYXZW..', 'VYaaaW..', 'VabaaZW.', '.VVVVVVW']
  };
  var ART = {
    pet: PET_BY_VER['1'],
    percent: ['........', '..#....#', '.#.#..#.', '.#.#.#..', '..#.#.#.', '...#.#.#', '..#..#.#', '.#....#.'],
    scale: ['D.....D.', 'DDDDDDD.', '...D....', '.DDDDD..', '.DcccD..', '.DcccD..', '.DcdcD..', 'DDDDDDD.'],
    heartFull: ['........', '.ef.gg..', 'ehegiig.', 'eheffig.', 'iefffig.', '.iiiig..', '..ggg...', '...g....'],
    heartEmpty: ['........', '.jj.kk..', 'jlmknnk.', 'jlooonk.', 'jmooonk.', '.jnonk..', '..knk...', '...k....']
  };
  /* The pet icon keeps the video silhouette (dots on the 1-bit page); the
     colour page fills its eye and mouth holes too. */

  function artDots(a) {
    var out = [];
    for (var r = 0; r < a.rows.length; r++) {
      var row = a.rows[r];
      for (var c = 0; c < row.length; c++) if (row.charAt(c) === '#') out.push([a.x + c, a.y + r]);
    }
    return out;
  }


  /* Coloured dots of an 'item' (pet / scale) or one 'hearts' op:
     [[col, row, '#rrggbb'], ...]; null for anything else. */
  function artColour(rows, col, row) {
    var out = [];
    for (var r = 0; r < rows.length; r++) {
      for (var c = 0; c < rows[r].length; c++) {
        var ch = rows[r].charAt(c);
        if (ch !== '.') out.push([col + c, row + r, COL[ch]]);
      }
    }
    return out;
  }
  function colourDots(op, ver) {
    var out = [], j, petArt;
    // v233 (Eric markup 3): the % sign in one solid text black.
    if (op.k === 'item' && op.name === 'percent') return artColour(ART.percent, op.col, op.row);
    if (op.k === 'item' && op.name === 'pet') {
      petArt = (ver && PET_BY_VER[String(ver)]) || ART.pet;
      return artColour(petArt, op.col, op.row);
    }
    if (op.k === 'item' && ART[op.name]) return artColour(ART[op.name], op.col, op.row);
    if (op.k === 'hearts') {
      for (j = 0; j < 4; j++) {
        out = out.concat(artColour(j < op.filled ? ART.heartFull : ART.heartEmpty, op.col + 8 * j, op.row));
      }
      return out;
    }
    return null;
  }
  // Official DMC energy bar colours (v1/562 low, v1/563 mid, v1/564 full).
  function dpFillColor(bars) {
    if (bars <= 4) return '#d64121';
    if (bars <= 9) return '#e6c820';
    return '#21d75a';
  }


  /* v233 (Eric markup 3): digit dots, every lit pixel one solid text black
     (the digit sprites carry lighter #32362a / #505644 pixels). */
  var DIGITS = {
    0: ['0110', '1001', '1001', '1001', '1001', '1001', '0110'],
    1: ['0010', '0110', '0010', '0010', '0010', '0010', '0010'],
    2: ['0110', '1001', '0001', '0010', '0100', '1000', '1111'],
    3: ['0110', '1001', '0001', '0110', '0001', '1001', '0110'],
    4: ['0010', '0110', '1010', '1010', '1010', '1111', '0010'],
    5: ['1111', '1000', '1000', '1110', '0001', '0001', '1110'],
    6: ['0110', '1001', '1000', '1110', '1001', '1001', '0110'],
    7: ['1111', '1001', '0001', '0010', '0010', '0010', '0010'],
    8: ['0110', '1001', '1001', '0110', '1001', '1001', '0110'],
    9: ['0110', '1001', '1001', '0111', '0001', '1001', '0110']
  };
  function numberDots(n, endCol, row) {
    var s = String(Math.max(0, n | 0)), x = endCol - (s.length * 5 - 1) + 1, out = [];
    for (var i = 0; i < s.length; i++) {
      var g = DIGITS[s.charAt(i)];
      for (var r = 0; r < 7; r++) for (var c = 0; c < 4; c++) {
        if (g[r].charAt(c) === '1') out.push([x + i * 5 + c, row + r, '#1a1c16']);
      }
    }
    return out;
  }

  /* たいりょく meter: ticks, cut-corner frame, bars on cols 2,4,..,28 rows 11-14. */
  function meterDots(bars) {
    var out = [[0, 9], [15, 9], [30, 9]];
    var c, r;
    for (c = 1; c <= 29; c++) { out.push([c, 10]); out.push([c, 15]); }
    for (r = 11; r <= 14; r++) { out.push([0, r]); out.push([30, r]); }
    bars = Math.max(0, Math.min(METER_BARS, bars | 0));
    for (var i = 0; i < bars; i++) for (r = 12; r <= 13; r++) out.push([2 + 2 * i, r]);
    return out;
  }

  /* Columns the name has moved left from the right edge of NAME_BOX at time t
     (ms since the page opened); -1 = brief empty-box pause before looping. */
  function nameOffset(textW, t) {
    var w = Math.max(0, textW | 0);
    if (!w) return -1;
    var travel = (NAME_BOX.w - 1) + w;
    var run = travel * NAME_STEP_MS;
    var cyc = run + NAME_PAUSE_MS;
    var p = Math.max(0, t || 0) % cyc;
    if (p >= run) return -1;
    return Math.floor(p / NAME_STEP_MS);
  }

  function clampN(n, hi) { n = Math.floor(Number(n) || 0); return Math.max(0, Math.min(hi, n)); }

  /* Draw list for one page. d = { name, age, weight, hunger, strength,
     effort, bars, pct, tagPct, nameOffset }. */
  function ops(page, d) {
    d = d || {};
    var o = [];
    if (page === 'name') {
      o.push({ k: 'item', name: 'pet', col: 4, row: 9 });
      o.push({ k: 'box', col: NAME_BOX.col, row: NAME_BOX.row, w: NAME_BOX.w, h: NAME_BOX.h });
      if (d.nameOffset !== -1) {
        o.push({ k: 'invText', text: String(d.name || ''), col: NAME_TEXT.col - (d.nameOffset | 0), row: NAME_TEXT.row,
          clipCol: NAME_BOX.col, clipW: NAME_BOX.w });
      }
    } else if (page === 'age') {
      o.push({ k: 'item', name: 'pet', col: 0, row: 0 });
      o.push({ k: 'number', n: clampN(d.age, 999), endCol: 23, row: 0 });
      o.push({ k: 'dots', pts: artDots(SAI) });
      o.push({ k: 'item', name: 'scale', col: 0, row: 8 });
      o.push({ k: 'number', n: clampN(d.weight, 999), endCol: 23, row: 8 });
      o.push({ k: 'dots', pts: artDots(GRAM) });
    } else if (page === 'hunger' || page === 'strength' || page === 'effort') {
      o.push({ k: 'dots', pts: artDots(LABELS[page]) });
      o.push({ k: 'hearts', filled: clampN(d[page], 4), col: 0, row: HEART_ROW });
    } else if (page === 'dp') {
      o.push({ k: 'dots', pts: artDots(LABELS.dp) });
      o.push({ k: 'dots', pts: meterDots(d.bars) });
    } else if (page === 'win' || page === 'winTag') {
      o.push({ k: 'dots', pts: artDots(LABELS.win) });
      // DM20: S = Single, T = Tag. 1997 only has one win-rate page, no letter.
      if (!d.hideWinLetter) o.push({ k: 'dots', pts: artDots(page === 'win' ? LETTER_S : LETTER_T) });
      o.push({ k: 'number', n: clampN(page === 'win' ? d.pct : d.tagPct, 100), endCol: 22, row: 8 });
      o.push({ k: 'item', name: 'percent', col: 24, row: 8 });
    }
    return o;
  }

  function resolveKana(kana) {
    if (kana && kana.GLYPHS) return kana;
    if (root && root.LcdKana && root.LcdKana.GLYPHS) return root.LcdKana;
    return null;
  }

  /* Resolve one character for the inverted name box (kana 7-row + Latin 6-row + digit 7-row).
     7-row glyphs use dy=-1 so their baseline aligns with 6-row Latin letters on LCD row 14
     and stays cleanly inside NAME_BOX (rows 8-15). */
  function invGlyph(ch, items, kana) {
    var K = resolveKana(kana);
    if (K && K.GLYPHS && K.GLYPHS[ch]) {
      var kg = K.GLYPHS[ch];
      return { w: kg.w, rows: kg.rows, dy: -1 };
    }
    var u = String(ch || '').toUpperCase();
    var it = items && (items['letter_' + u] || items['digit_' + u]);
    if (it) return { w: it.w, rows: it.frames.idle0, dy: (it.h > 6 ? -1 : 0) };
    return null;
  }

  /* 32 x 16 dot grid of a page (tests and the reference sheets). items =
     VpetItems.ITEMS; any non-zero palette index is a lit dot. */
  function grid(page, d, items, kana) {
    var g = [], r, c;
    for (r = 0; r < 16; r++) { g.push([]); for (c = 0; c < 32; c++) g[r].push(0); }
    function set(x, y, v) { if (x >= 0 && x < 32 && y >= 0 && y < 16) g[y][x] = v; }
    function blit(name, x, y, v, clip) {
      var it = items[name]; if (!it) return 0;
      var rows = it.frames.idle0;
      for (var yy = 0; yy < rows.length; yy++) for (var xx = 0; xx < rows[yy].length; xx++) {
        if (rows[yy].charAt(xx) === '0') continue;
        if (clip && (x + xx < clip[0] || x + xx >= clip[0] + clip[1])) continue;
        set(x + xx, y + yy, v);
      }
      return it.w;
    }
    function number(n, endCol, row) {
      var s = String(n), x = endCol - (s.length * 5 - 1) + 1;
      for (var i = 0; i < s.length; i++) blit('digit_' + s.charAt(i), x + i * 5, row, 1);
    }
    var list = ops(page, d);
    for (var i = 0; i < list.length; i++) {
      var op = list[i], j;
      if (op.k === 'dots') for (j = 0; j < op.pts.length; j++) set(op.pts[j][0], op.pts[j][1], 1);
      else if (op.k === 'item' && op.name === 'pet') {
        // v233: the drawn pet icon is ART.pet (7 rows, 2-row base).
        blit(op.name, op.col, op.row, 1);
        for (j = 0; j < ART.pet[6].length; j++) if (ART.pet[6].charAt(j) !== '.') set(op.col + j, op.row + 6, 1);
      }
      else if (op.k === 'item') blit(op.name, op.col, op.row, 1);
      else if (op.k === 'number') number(op.n, op.endCol, op.row);
      else if (op.k === 'hearts') for (j = 0; j < 4; j++) blit(j < op.filled ? 'heart' : 'heart_empty', op.col + 8 * j, op.row, 1);
      else if (op.k === 'box') for (r = 0; r < op.h; r++) for (c = 0; c < op.w; c++) set(op.col + c, op.row + r, 1);
      else if (op.k === 'invText') {
        var K = resolveKana(kana);
        var x = op.col, t = String(op.text || '');
        for (j = 0; j < t.length; j++) {
          var ch = t.charAt(j);
          if (ch === ' ') { x += 4; continue; }
          var gl = invGlyph(ch, items, K);
          if (!gl) continue;
          for (var yy = 0; yy < gl.rows.length; yy++) {
            for (var xx = 0; xx < gl.rows[yy].length; xx++) {
              if (gl.rows[yy].charAt(xx) === '0') continue;
              var cx = x + xx;
              if (cx < op.clipCol || cx >= op.clipCol + op.clipW) continue;
              set(cx, op.row + (gl.dy || 0) + yy, 0);
            }
          }
          x += gl.w + 1;
        }
      }
    }
    return g;
  }

  /* Width of a name in LCD kana / letter dots (1 dot tracking). */
  function textW(text, items, kana) {
    var K = resolveKana(kana);
    var t = String(text || ''), w = 0, n = 0;
    for (var i = 0; i < t.length; i++) {
      var ch = t.charAt(i);
      if (ch === ' ') { w += 4; continue; }
      var gl = invGlyph(ch, items, K);
      if (gl) { w += gl.w + 1; n++; }
    }
    return n ? w - 1 : 0;
  }

  var api = {
    PAGES: PAGES, LABELS: LABELS, SAI: SAI, GRAM: GRAM, LETTER_S: LETTER_S, LETTER_T: LETTER_T,
    NAME_BOX: NAME_BOX, NAME_TEXT: NAME_TEXT, NAME_STEP_MS: NAME_STEP_MS, NAME_PAUSE_MS: NAME_PAUSE_MS,
    METER_BARS: METER_BARS, artDots: artDots, meterDots: meterDots, nameOffset: nameOffset,
    invGlyph: invGlyph,
    ART: ART, PET_BY_VER: PET_BY_VER, COL: COL, colourDots: colourDots, dpFillColor: dpFillColor, numberDots: numberDots, DIGITS: DIGITS, ops: ops, grid: grid, textW: textW
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Dm20StatusJp = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

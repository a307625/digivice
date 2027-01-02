/**
 * Digital Monster COLOR Godzilla 70th Edition — standalone COLOR LCD UI & controller.
 * Authentic Japanese 32x16 dot-matrix LCD presentation (zero fillText / monospace / dark web panels).
 * Completely independent from 1997 / DM20 UI logic and shared ITEMS.
 * Renders transparent over #screen97 (4-tier G-Cell 96x96 COLOR backgrounds) using DmgzSprites.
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
  function K() {
    if (root.LcdKana) return root.LcdKana;
    if (typeof module !== 'undefined' && module.exports && typeof require === 'function') {
      try { return require('../../lcd-kana.js'); } catch (e) { return null; }
    }
    return null;
  }

  var SELECTABLE = ['STATUS', 'FEED', 'TRAIN', 'BATTLE', 'FLUSH', 'LIGHT', 'MEDIC'];
  var STATUS_PAGES = ['age', 'hunger', 'strength', 'gcells', 'dp', 'win'];
  var SETTINGS_ITEMS = ['ハイケイ', 'アカルサ', 'オンリョウ', 'デンゲン'];
  var SETTINGS_HOLD_MS = 2000;
  // Raised 1x1 bumps on row 9 above the top border (row 10): left corner, directly above the
  // 5th bar (col 10) and the 10th bar (col 20), and the right corner. Measured on the real
  // Lv3 close-up (iB6qfXZjFYc ~05:44) and the manual p.11 full-blue illustration.
  var GCELL_METER_TICKS = [0, 10, 20, 30];
  var GCELL_COLORS = {
    blue: '#2488f8',
    yellow: '#e8c418',
    red: '#e62424'
  };

  var INK = '#1a1c16';
  var LIGHT_INK = '#f8fafc';

  // ---- Dot-matrix bitmaps (1 char = 1 LCD dot, strictly local to dmc-godzilla) ----
  var ARROW_RIGHT = [
    '001000',
    '001100',
    '111110',
    '111111',
    '111110',
    '001100',
    '001000'
  ];

  var ARROW_RIGHT_SM = [
    '00100',
    '00110',
    '11111',
    '00110',
    '00100'
  ];

  // Compact 5-row katakana bitmaps so Settings page 1 displays all 3 rows simultaneously (G3.png)
  var SETTINGS_ROW_ARTS = {
    'ハイケイ': [
      '01010000010001000000010',
      '01010000100011111000100',
      '10001001100000100001100',
      '10001010100000100010100',
      '10001000100001000000100'
    ],
    'アカルサ': [
      '11111000100001010001010',
      '00001011111001010011111',
      '00110000101001010001010',
      '00100001001001011000010',
      '01000010010010010000100'
    ],
    'オンリョウ': [
      '001001000010010000000100',
      '111100101010010111101111',
      '011000001010010000101001',
      '101000010000010111100001',
      '011001100000100111100110'
    ]
  };

  // Real-hardware オンリョウ 3-level speaker icon (2=大, 1=中, 0=オフ with diagonal slash per G3.png)
  var SOUND_ICONS = {
    2: [
      '000100010',
      '001101001',
      '111100101',
      '111100101',
      '111100101',
      '001101001',
      '000100010'
    ],
    1: [
      '000100000',
      '001100000',
      '111101000',
      '111100100',
      '111101000',
      '001100000',
      '000100000'
    ],
    0: [
      '100010000',
      '010110000',
      '011110000',
      '011110000',
      '011111000',
      '000110100',
      '000010010'
    ]
  };

  // Exact real-hardware Japanese menu & status word bitmaps (32x16 dot grid)
  var WORD_ARTS = {
    'パラメーター': [
      '000010011100100000111000',
      '010101000000100000101000',
      '010110011101100110111011',
      '010100000100110000101000',
      '100010000100100000001000',
      '100010011001000000010000'
    ],
    'アルバム': [
      '111110101000000010001000',
      '000010101000010101001000',
      '001100101000010100010000',
      '001000101010010010010000',
      '001001001010100010100010',
      '010001001100100010111110'
    ],
    'Gサイボウ_MENU': [
      '011000101000000010100100',
      '100001111000100010001111',
      '100000101001001111001001',
      '101100001011000010000001',
      '100100001001001010100010',
      '100100110001001010100100',
      '011000000001000010000000'
    ],
    'ステージ': [
      '000000000000000101',
      '111101110000011000',
      '000100000000000000',
      '001001110111011010',
      '011000100000000010',
      '100100100000000010',
      '100101000000011100'
    ],
    'コールド': [
      '00000000000000000000',
      '11110000001010010101',
      '00010000001010010000',
      '00010111001010011000',
      '00010000001010010100',
      '00010000001010110000',
      '11110000010011010000'
    ],
    'はいけい': [
      '1001000000010010000000',
      '1111101001010111010010',
      '1001001000110010010001',
      '1001001000110010010001',
      '1011001000110010010001',
      '1010100101011010001010',
      '1011000000000100000000'
    ],
    'ロゴ': [
      '000000000000',
      '000001111010',
      '111100001001',
      '100100001000',
      '100100001000',
      '100100001000',
      '111101111000'
    ]
  };

  var STATUS_LABELS = {
    hunger: { x: 0, y: 1, rows: [
      '00010010001000000010010000000000',
      '01111101011101000010001000000000',
      '00010000001000100111101000000000',
      '00111100010001000010100000000000',
      '01010010010011100010100000000000',
      '01010010000101000100100000000000',
      '00100100000111000100100000000000'
    ] },
    strength: { x: 0, y: 1, rows: [
      '00010000100000010001000000000010',
      '00111100100000010001000100000100',
      '00001000100000010001000111001000',
      '00111110100000001001000100010000',
      '00000100101000000001001110001000',
      '01001100110101000010010101000100',
      '01100000100110000100001101000010'
    ] },
    dp: { x: 0, y: 1, rows: [
      '00100000000001000100000000001000',
      '01111001001001000100010000010000',
      '00100001000101000100011100100000',
      '01011101000100100100010001000000',
      '01000001000000000100111000100000',
      '01000001000000001001010100010000',
      '01011100110000010000110100001000'
    ] },
    gcells: { x: 0, y: 0, rows: [
      '00000000000000000000000101000000',
      '00111000100100000110001000001000',
      '01000101111110001000001000111110',
      '01000000100100011000111110100010',
      '01001100000100101000001000000010',
      '01000100000100001000101010000010',
      '00111000011000001000101010001100'
    ] },
    win: { x: 0, y: 0, rows: [
      '01000000000000111001000100000000',
      '01000000010000000001000100011100',
      '01000000011100111001000101100010',
      '01000000010001000100100100000010',
      '01000000111000000100000100000010',
      '01000101010100001000001000000100',
      '00111000110100110000010000011000'
    ] }
  };

  var SAI_ART = ['000010', '111111', '000010', '001111', '010010', '100010', '000110'];
  var GRAM_ART = ['001110', '010010', '001110', '000011', '011110', '100010', '011100'];
  var PERCENT_ART = ['00000000', '00100001', '01010010', '01010100', '00101010', '00010101', '00100101', '01000010'];

  // Stacked AM / PM indicators (6x8, pure black dots, matches real clock screen)
  var AM_ART = [
    '011100',
    '100010',
    '111110',
    '100010',
    '000000',
    '100010',
    '110110',
    '101010'
  ];
  var PM_ART = [
    '111100',
    '100010',
    '111100',
    '100000',
    '000000',
    '100010',
    '110110',
    '101010'
  ];

  // Crisp pure-black 4x7 digits, 3x5 small digits, and 6-row Latin / punctuation
  var DIGITS = {
    '0': ['0110', '1001', '1001', '1001', '1001', '1001', '0110'],
    '1': ['0010', '0110', '0010', '0010', '0010', '0010', '0010'],
    '2': ['0110', '1001', '0001', '0010', '0100', '1000', '1111'],
    '3': ['0110', '1001', '0001', '0110', '0001', '1001', '0110'],
    '4': ['0010', '0110', '1010', '1010', '1010', '1111', '0010'],
    '5': ['1111', '1000', '1000', '1110', '0001', '0001', '1110'],
    '6': ['0110', '1001', '1000', '1110', '1001', '1001', '0110'],
    '7': ['1111', '1001', '0001', '0010', '0010', '0010', '0010'],
    '8': ['0110', '1001', '1001', '0110', '1001', '1001', '0110'],
    '9': ['0110', '1001', '1001', '0111', '0001', '1001', '0110']
  };

  var SDIGITS = {
    '0': ['111', '101', '101', '101', '111'],
    '1': ['010', '110', '010', '010', '111'],
    '2': ['111', '001', '111', '100', '111'],
    '3': ['111', '001', '111', '001', '111'],
    '4': ['101', '101', '111', '001', '001'],
    '5': ['111', '100', '111', '001', '111'],
    '6': ['111', '100', '111', '101', '111'],
    '7': ['111', '001', '001', '001', '001'],
    '8': ['111', '101', '111', '101', '111'],
    '9': ['111', '101', '111', '001', '111'],
    '/': ['01', '01', '01', '10', '10'],
    '#': ['101', '111', '101', '111', '101']
  };

  var LATIN = {
    'A': ['0110', '1001', '1001', '1111', '1001', '1001'],
    'B': ['1110', '1001', '1110', '1001', '1001', '1110'],
    'C': ['0110', '1001', '1000', '1000', '1001', '0110'],
    'D': ['1110', '1001', '1001', '1001', '1001', '1110'],
    'E': ['1111', '1000', '1110', '1000', '1000', '1111'],
    'F': ['1111', '1000', '1110', '1000', '1000', '1000'],
    'G': ['0110', '1001', '1000', '1011', '1001', '0110'],
    'H': ['1001', '1001', '1111', '1001', '1001', '1001'],
    'I': ['111', '010', '010', '010', '010', '111'],
    'J': ['1111', '0001', '0001', '0001', '1001', '0110'],
    'K': ['1001', '1010', '1100', '1010', '1001', '1001'],
    'L': ['1000', '1000', '1000', '1000', '1000', '1111'],
    'M': ['10001', '11011', '10101', '10101', '10001', '10001'],
    'N': ['10001', '11001', '10101', '10011', '10001', '10001'],
    'O': ['0110', '1001', '1001', '1001', '1001', '0110'],
    'P': ['1110', '1001', '1001', '1110', '1000', '1000'],
    'Q': ['01100', '10010', '10010', '10110', '10010', '01101'],
    'R': ['1110', '1001', '1001', '1110', '1010', '1001'],
    'S': ['0111', '1000', '0110', '0001', '1001', '0110'],
    'T': ['11111', '00100', '00100', '00100', '00100', '00100'],
    'U': ['1001', '1001', '1001', '1001', '1001', '0110'],
    'V': ['10001', '10001', '10001', '10001', '01010', '00100'],
    'W': ['10001', '10001', '10101', '10101', '11011', '10001'],
    'X': ['10001', '01010', '00100', '01010', '10001', '10001'],
    'Y': ['10001', '01010', '00100', '00100', '00100', '00100'],
    'Z': ['11111', '00010', '00100', '01000', '10000', '11111'],
    ':': ['0', '1', '0', '0', '1', '0'],
    '/': ['001', '001', '010', '010', '100', '100'],
    '.': ['0', '0', '0', '0', '0', '1'],
    '!': ['1', '1', '1', '1', '0', '1'],
    '-': ['000', '000', '111', '000', '000', '000'],
    '?': ['0110', '1001', '0010', '0100', '0000', '0100']
  };

  // Extra 7-row Japanese glyphs specific to Godzilla 70th monster names & UI
  // (keeps js/lcd-kana.js completely untouched)
  var EXTRA_GLYPHS = {
    'け': ['10010', '10111', '10010', '10010', '10010', '11010', '00100'],
    'ち': ['01000', '11111', '01000', '01110', '10001', '00001', '01110'],
    'び': ['0000101', '1101000', '0101100', '1000100', '1000100', '1000100', '0111000'],
    '（': ['001', '010', '100', '100', '100', '010', '001'],
    '）': ['100', '010', '001', '001', '001', '010', '100'],
    '侵': ['010111', '110001', '010111', '011001', '010110', '010101', '011001'],
    '食': ['001100', '010010', '111111', '010010', '011110', '010100', '011011'],
    '式': ['000101', '111111', '000100', '111100', '010100', '010011', '111001'],
    '機': ['010101', '111111', '010101', '111111', '010101', '010110', '011001'],
    '龍': ['010100', '111111', '010100', '111110', '101100', '111101', '101011'],
    '改': ['110010', '010111', '110010', '100101', '100010', '111101', '000000']
  };

  // Official DMC banners (96x48 = 32x16 at 3x; /workspace/dmc-ref/v1/125..128.png, matching Bandai manual p.15 & G5.png)
  var WARNING_125_PAL = [null, '#ffd700', '#000000', '#ff2000'];
  var WARNING_125 = [
    '11222112221122211222112221122211',
    '12221122211222112221122211222112',
    '22211222112221122211222112221122',
    '11111111111111111111111111111111',
    '31313113311333113113131311311331',
    '31313133331333313313131331313333',
    '31313131131311313313131331313113',
    '33333131131311313313131331313111',
    '33333133331333113133131313313133',
    '13131131131311313133131313313113',
    '13131131131311313133131313313113',
    '13131131131311313113131311311331',
    '11111111111111111111111111111111',
    '22112221122211222112221122211222',
    '21122211222112221122211222112221',
    '11222112221122211222112221122211'
  ];
  var WARNING_126_PAL = [null, '#000000', '#ffd700', '#6b1408'];
  var WARNING_126 = [
    '11221112211122111221112211122111',
    '12211122111221112211122111221112',
    '22111221112211122111221112211122',
    '22222222222222222222222222222222',
    '32323223322333223223232322322332',
    '32323233332333323323232332323333',
    '32323232232322323323232332323223',
    '33333232232322323323232332323222',
    '33333233332333223233232323323233',
    '23232232232322323233232323323223',
    '23232232232322323233232323323223',
    '23232232232322323223232322322332',
    '22222222222222222222222222222222',
    '22111221112211122111221112211122',
    '21112211122111221112211122111221',
    '11122111221112211122111221112211'
  ];
  var CLEAR_127_PAL = [null, '#000000', '#00bee6'];
  var CLEAR_128_PAL = [null, '#000000', '#007d94'];
  var CLEAR_127 = [
    '12221222122212221222122212221222',
    '22122212221222122212221222122212',
    '11111111111111111111111111111111',
    '11111111111111111111111111111111',
    '11122111211111222211122111222111',
    '11222211211111222211222211222211',
    '11211211211111211111211211211211',
    '11211111211111222111211211211211',
    '11211111211111211111222211222111',
    '11211211211111211111211211222211',
    '11222211222211222211211211211211',
    '11122111222211222211211211211211',
    '11111111111111111111111111111111',
    '11111111111111111111111111111111',
    '22122212221222122212221222122212',
    '12221222122212221222122212221222'
  ];

  // Official DMC brightness boxes (18x24 = 6x8 at 3x; /workspace/dmc-ref/v1/518.png hollow, 519.png solid)
  var BRIGHT_518_519_PAL = [null, '#000000'];
  var BRIGHT_518 = [
    '000000',
    '111110',
    '100010',
    '100010',
    '100010',
    '111110',
    '000000',
    '000000'
  ];
  var BRIGHT_519 = [
    '000000',
    '111110',
    '111110',
    '111110',
    '111110',
    '111110',
    '000000',
    '000000'
  ];

  // Official DMC backup/swap folder (48x48 = 16x16 at 3x; /workspace/dmc-ref/v1/556.png, Bandai manual p.22)
  var FOLDER_556_PAL = [null, '#000000', '#bdb273', '#d6cea5', '#efdb94', '#adaaad', '#8c8a84'];
  var FOLDER_556 = [
    '0000000000000000',
    '0000000000000000',
    '0111100000000000',
    '0122211111111100',
    '0133333334444210',
    '0156565656565610',
    '0135656565656510',
    '0134444444464210',
    '0134444444466210',
    '0134444444466210',
    '0144444444444210',
    '0144444444444210',
    '0111111111111110',
    '0000000000000000',
    '0000000000000000',
    '0000000000000000'
  ];
  var SWAP_FOLDER_MS = 1000;

  // Godzilla-exclusive Green Monster Meat (8x8, isolated from shared ITEMS.meat!)
  var GREEN_MEAT_PAL = [
    null,
    '#5c6864', // 1: bone outline
    '#e4ece8', // 2: pale bone fill
    '#1c7858', // 3: emerald meat edge
    '#2ea878', // 4: vivid kaiju green flesh
    '#8ef0b8', // 5: mint highlight / marbling
    '#165e46', // 6: shaded sea-green
    '#228e64', // 7: mid green
    '#0d3c2e'  // 8: deep green shadow
  ];
  var GREEN_MEAT_FRAMES = {
    full: [
      '11000000',
      '12333000',
      '03445300',
      '06744530',
      '08674460',
      '00867580',
      '00088821',
      '00000011'
    ],
    half: [
      '11000000',
      '12330000',
      '03453000',
      '06743000',
      '08673100',
      '00861210',
      '00000121',
      '00000011'
    ],
    small: [
      '11000000',
      '12100000',
      '01210000',
      '03421000',
      '08672100',
      '00861210',
      '00000121',
      '00000011'
    ],
    bone: [
      '11000000',
      '12100000',
      '01210000',
      '00121000',
      '00012100',
      '00001210',
      '00000121',
      '00000011'
    ]
  };

  // Status color icons (Botamon pet icon, weight scale, official DMC hearts)
  var STATUS_ICON_PAL = {
    'A': '#3a3d42', 'B': '#e6e708', 'C': '#212029', 'D': '#1a1c16',
    'E': '#ce1400', 'c': '#e6f3ff', 'd': '#ff0c08',
    'e': '#e63d63', 'f': '#f7083a', 'g': '#bd0831', 'h': '#efa2b5', 'i': '#d60c3a',
    'j': '#639ede', 'k': '#528ec5', 'l': '#eff3f7', 'm': '#9cbede', 'n': '#84b2de', 'o': '#b5cee6'
  };
  var PET_ICON = [
    '..A..A..',
    '.AAAAAA.',
    '.ABCCBD.',
    '.ACDDDD.',
    'ACDEEDDD',
    'ADDDDDDD',
    '........'
  ];
  var SCALE_ICON = [
    'D.....D.',
    'DDDDDDD.',
    '...D....',
    '.DDDDD..',
    '.DcccD..',
    '.DcccD..',
    '.DcdcD..',
    'DDDDDDD.'
  ];
  var HEART_FULL = [
    '........',
    '.ef.gg..',
    'ehegiig.',
    'eheffig.',
    'iefffig.',
    '.iiiig..',
    '..ggg...',
    '...g....'
  ];
  var HEART_EMPTY = [
    '........',
    '.jj.kk..',
    'jlmknnk.',
    'jlooonk.',
    'jmooonk.',
    '.jnonk..',
    '..knk...',
    '...k....'
  ];

  // Official Digital Monster COLOR sprites (extracted verbatim from official DMC sheet / js/ui.js read-only)
  var FRIDGE_CLOSED_PAL = [null,"#000000","#bdd2d6","#94aeb5","#e6f3f7","#ffffff","#a5aaad","#adb6b5","#6b797b","#d6e7ef"];
  var FRIDGE_CLOSED = ["0001111111111000","0012222222223100","0014544444562100","0015444444472100","0015444444472100","0015444444462100","0015444444462100","0015444444462100","0015444444462100","0012222222223100","0018888888888100","0015999999993100","0015666666662100","0015444444442100","0013333333333100","0001111111111000"];
  var FRIDGE_OPEN_PAL = [null,"#000000","#94aeb5","#6b797b","#7b8284","#bdd2d6","#e6f3f7","#a5aaad","#bdebef","#84dbef","#5ab2c5","#ffffff","#d6e7ef"];
  var FRIDGE_OPEN = ["0011111111111110","0123412255555521","0163714444444451","0163717777777451","0163717788777451","0153717889877451","0153718a89987451","015371aaa8997451","015371aaa8997421","0123417aaa972421","0011133333333331","00001bcccccccc21","00001b7777777751","00001b6666666651","0000122222222221","0000011111111110"];
  // Official DMC poop 2Hz frames (dmc-color-533 / dmc-color-578) & upright jagged flush wave (dmc-color-534, 8x16)
  var POOP_DMC_PAL = [null, '#6b5931', '#211408', '#312010', '#ded7ce'];
  var POOP_DMC_A = [
    '00000001',
    '01000010',
    '10000001',
    '01020000',
    '00023000',
    '00224300',
    '02233430',
    '02333330'
  ];
  var POOP_DMC_B = [
    '10000000',
    '01000010',
    '10000001',
    '00020010',
    '00022000',
    '00334200',
    '03433220',
    '03333320'
  ];
  var WAVE_DMC_PAL = [null, '#295dd6', '#3a8af7', '#def7ff'];
  var WAVE_DMC = [
    '00123200',
    '01232000',
    '12320000',
    '01232000',
    '00123200',
    '01232000',
    '12320000',
    '01232000',
    '00123200',
    '01232000',
    '12320000',
    '01232000',
    '00123200',
    '01232000',
    '12320000',
    '01232000'
  ];
  var FLUSH_MS = 1200; // Official wave sweep: x=32 to x=-8 (40 dots x 30ms = 1200ms, DyiMr7WvLzc 04:24.50-04:25.75)
  var HIT_BURST_A_PAL = [null,"#000000","#ffd700","#101042","#3a358c","#9c96e6","#e6ebad","#191863","#8c8e84"];
  var HIT_BURST_A = ["11121111111211121111112112111122","11122111112211222112122122212222","11122212122212222222222222222222","22222222222222222222222222222221","12222222222222333342222222222221","11222222222223555334222222222211","11122222222223667664222222222221","11222222222223334334222222222222","12222222222224738374222222222221","22222222222222737342222222222211","22222222222222424242222222222211","11122222222222222222222222222221","11222222222222222222222222222221","11222222212222222222212222212222","12222112211222122122111222111222","12211111211121111121111121111122"];
  var HIT_BURST_B_PAL = [null,"#ffd700","#000000","#9c9eb5","#c5c2de","#7b7dc5","#f7f7ff","#cecaef","#525573","#9492c5","#b5b6d6"];
  var HIT_BURST_B = ["11121111111211121111112112111122","11122111112211222112122122212222","11122212122212222222222222222222","22222222222222222222222222222221","12222222222222344552222222222221","11222222222223666775222222222211","11122222222224887885222222222221","11222222222224774775222222222222","12222222222229a787a5222222222221","22222222222222a7a792222222222211","22222222222222727272222222222211","11122222222222222222222222222221","11222222222222222222222222222221","11222222212222222222212222212222","12222112211222122122111222111222","12211111211121111121111121111122"];
  var LINK_BATTLE_BANNER_PAL = [null,"#000000","#c52410","#00e73a"];
  var LINK_BATTLE_BANNER = ["11222211222221222122222122221221","11122111122211121112221112211211","11111111112111111111211112111111","11111111111111111111111111111111","11333111331133313331131111333311","11333313333133313331131111333311","11311313113113111311131111311111","11333313113113111311131111333111","11333313333113111311131111333111","11311313113113111311131111311111","11333313113113111311133331333311","11333113113113111311133331333311","11111111111111111111111111111111","11112111111211111121111111111111","11122121112221111222111122111211","11222222122222112222211222212221"];
  // Training Phase 1 Frame 1 small orange-red spark (iB6qfXZjFYc 02:29.750 / frame 404_0)
  var HIT_SPARK_SM = [
    '00100',
    '01210',
    '12321',
    '01210',
    '00100'
  ];

  // Training / battle / emotion pixel effects (matched directly to real hardware)
  var HIT_STAR_PAL = [null, '#d82018', '#ff7018', '#ffe838', '#ffffff'];
  var HIT_STAR = [
    '000010000',
    '000121000',
    '000131000',
    '011232110',
    '123343321',
    '011232110',
    '000131000',
    '000121000',
    '000010000'
  ];
  var RED_BANG = [
    '1111',
    '1111',
    '1111',
    '1111',
    '0110',
    '0110',
    '0000',
    '0110',
    '0110'
  ];
  var CHARGE_UNIT = [
    '001100',
    '011110',
    '111111'
  ];
  // Official DMC sprite 540 (24x24 = 8x8 at 3x; 4-color sun for happy & 4-corner win)
  var SUN_540_PAL = [null, '#ff6900', '#ff9a52', '#f7c6a5', '#ce5500'];
  var SUN_540 = [
    '00001000',
    '01000010',
    '00021000',
    '10231101',
    '00111400',
    '00044000',
    '01000001',
    '00010100'
  ];
  // Official DMC sprite 543 (24x24 = 8x8 at 3x; 7-entry dark indigo skull for 4-corner battle defeat
  // & beat 0 of home injured skull, copied verbatim from js/items.js ITEMS.skull)
  var SKULL_543_PAL = [null, '#101042', '#3a358c', '#9c96e6', '#e6ebad', '#191863', '#8c8e84'];
  var SKULL_543 = [
    '00000000',
    '00111120',
    '01333112',
    '01445442',
    '01112112',
    '02516152',
    '00515120',
    '00202020'
  ];
  // Official DMC sprite 544 (24x24 = 8x8 at 3x; 9-entry light skull for 2nd beat of home injured skull)
  var SKULL_544_PAL = [
    null,
    '#9c9eb5', '#c5c2de', '#7b7dc5', '#f7f7ff',
    '#cecaef', '#525573', '#9492c5', '#b5b6d6'
  ];
  var SKULL_544 = [
    '00000000',
    '00122330',
    '01444553',
    '02665663',
    '02552553',
    '07856583',
    '00858570',
    '00505050'
  ];
  var POSE_HAPPY_MS = 3000;         // Everyday single-sun happy: 6 beats x 500ms (iB6qfXZjFYc 02:44-02:46.25)
  var POSE_REFUSE_MS = 4000;        // Refuse head-shake: 8 beats x 500ms (DyiMr7WvLzc 05:00.75-05:04.75)
  var UNFREEZE_CLOSED_MS = 350;     // Unfreeze stage 1: closed fridge hold (~250-500ms, DMC sqEwkyWSXZ8)
  var UNFREEZE_OPEN_MS = 750;       // Unfreeze stage 2: open fridge FRIDGE_OPEN (~750ms)
  var UNFREEZE_IDLE_MS = 1600;      // Unfreeze stage 3: monster appears idle before happy sun (~1500-1750ms)
  var UNFREEZE_TOTAL_MS = UNFREEZE_CLOSED_MS + UNFREEZE_OPEN_MS + UNFREEZE_IDLE_MS; // 2700ms -> 3000ms happy sun
  var TRAIN_P1_MISS_SHOT_MS = 600;  // Wrong-lane missed projectile before hit burst
  var TRAIN_P1_BURST_MS = 750;      // Full-screen hit burst on Phase 1 fail (yy2CyRgX2zk 06:18, DyiMr7WvLzc 02:24.5)
  var TRAIN_P1_GLOOM_MS = 4000;     // 8x500ms idle0/angry + DMC 541/542 fail reaction (yy2CyRgX2zk 06:18-06:24, DM1997)
  var TRAIN_P1_FAIL_MS = TRAIN_P1_MISS_SHOT_MS + TRAIN_P1_BURST_MS + TRAIN_P1_GLOOM_MS; // 5350ms on wrong-lane press
  var TRAIN_P2_INTRO_MS = 1500;     // M.O.G.E.R.A. solo intro (~1400-1500ms, 3 beats at 2Hz)
  var TRAIN_P2_READY_MS = 650;      // Red '!' cue before mash window
  var TRAIN_P2_MASH_MS = 4000;      // 4-second mash window (Bandai manual p.13)
  var TRAIN_P2_FULL_HOLD_MS = 250;  // Brief full 4-bar hold (no red '!') before Cut 1
  var TRAIN_P2_CUT1_MS = 900;       // Cut 1: monster on right firing leftward (~800-1000ms)
  var TRAIN_P2_CUT2_MS = 800;       // Cut 2: M.O.G.E.R.A. on left as shot(s) fly in (~750-900ms)
  var TRAIN_P2_BURST_MS = 750;      // Full-screen 2-frame inverse hit burst: 125ms x 6 (02:42.0-02:42.625)
  var TRAIN_P2_RESULT_MS = 1150;    // Collapsed M.O.G.E.R.A. wreckage (~1000-1250ms, 02:42.75-02:43.75)
  // Official DMC sprites 541 & 542 (24x24 = 8x8 at 3x; 2-frame heal/gloom/failure icon, #081c5a)
  var GLOOM_541_542_PAL = [null, '#081c5a'];
  var GLOOM_541 = [
    '00000000',
    '00000000',
    '00000000',
    '00000000',
    '00000000',
    '00011000',
    '00011000',
    '00100000'
  ];
  var GLOOM_542 = [
    '00001100',
    '00001111',
    '00011111',
    '00011110',
    '00000110',
    '00100000',
    '01110000',
    '00100000'
  ];
  // Official DMC 8x8 sleep Z sprites copied verbatim from js/ui.js (dmc-color-535..538, read-only reuse)
  var SLEEP_Z_A = [
    '00000000',
    '00000000',
    '00001111',
    '00000010',
    '00000100',
    '01101111',
    '00100000',
    '10000000'
  ];
  var SLEEP_Z_B = [
    '00000000',
    '00000000',
    '01111100',
    '00001000',
    '00010000',
    '00100000',
    '01000000',
    '11111000'
  ];
  var SLEEP_Z_LIT_COLOR = '#081c5aff';  // Official dmc-color-535 / 536
  var SLEEP_Z_DARK_COLOR = '#3155adff'; // Official dmc-color-537 / 538
  var SNOW_ICON = [
    '10101',
    '01110',
    '11011',
    '01110',
    '10101'
  ];

  var STORAGE_BRIGHT_KEY = 'digivice-dmgz-brightness';
  var STORAGE_SOUND_KEY = 'digivice-dmgz-sound';

  function loadBrightness() {
    try {
      if (typeof localStorage === 'undefined' || !localStorage || typeof localStorage.getItem !== 'function') return 5;
      var raw = localStorage.getItem(STORAGE_BRIGHT_KEY);
      if (raw == null || raw === '') return 5;
      var str = String(raw).trim();
      if (!/^[1-5]$/.test(str)) return 5;
      return parseInt(str, 10);
    } catch (e) {
      return 5;
    }
  }

  function saveBrightness(lv) {
    if (typeof lv !== 'number' || lv < 1 || lv > 5 || Math.floor(lv) !== lv) return;
    try {
      if (typeof localStorage !== 'undefined' && localStorage && typeof localStorage.setItem === 'function') {
        localStorage.setItem(STORAGE_BRIGHT_KEY, String(lv));
      }
    } catch (e) {}
  }

  function loadSound() {
    var def = { soundLv: 2, lastNonZeroSoundLv: 2 };
    try {
      if (typeof localStorage === 'undefined' || !localStorage || typeof localStorage.getItem !== 'function') return def;
      var raw = localStorage.getItem(STORAGE_SOUND_KEY);
      if (!raw) return def;
      var obj = JSON.parse(raw);
      if (!obj || typeof obj !== 'object') return def;
      var lv = obj.soundLv;
      var lastNz = obj.lastNonZeroSoundLv;
      var validLv = (lv === 0 || lv === 1 || lv === 2) ? lv : 2;
      var validNz = (lastNz === 1 || lastNz === 2) ? lastNz : (validLv > 0 ? validLv : 2);
      return { soundLv: validLv, lastNonZeroSoundLv: validNz };
    } catch (e) {
      return def;
    }
  }

  function saveSound(lv, lastNz) {
    var validLv = (lv === 0 || lv === 1 || lv === 2) ? lv : 2;
    var validNz = (lastNz === 1 || lastNz === 2) ? lastNz : (validLv > 0 ? validLv : 2);
    try {
      if (typeof localStorage !== 'undefined' && localStorage && typeof localStorage.setItem === 'function') {
        localStorage.setItem(STORAGE_SOUND_KEY, JSON.stringify({
          soundLv: validLv,
          lastNonZeroSoundLv: validNz
        }));
      }
    } catch (e) {}
  }

  // Local UI state (never mutates 1997/DM20 variables)
  var statusSub = 'menu'; // 'menu' | 'params' | 'album'
  var statusPage = 0;     // in 'menu': 0=パラメーター, 1=アルバム; in 'params': 0..5
  var albumIdx = 0;       // 0..33
  var albumCutin = false; // true while B toggled 32x16 Cut-in inside アルバム
  var settingsSub = 'menu'; // 'menu' | 'bg' | 'bright' | 'sound'
  var settingsSel = 0;      // 0=ハイケイ, 1=アカルサ, 2=オンリョウ, 3=デンゲン
  var brightnessLv = loadBrightness(); // 1..5
  var initSound = loadSound();
  var soundLv = initSound.soundLv;                  // 2=大 (default), 1=小, 0=オフ
  var lastNonZeroSoundLv = initSound.lastNonZeroSoundLv; // remembered non-zero volume for A+C unmute restore
  var soundHostSynced = false;
  var poweredOff = false;   // true after デンゲン B (LCD black until any key)
  syncBrightnessDom();
  var bgBeforeEdit = null;
  var brightBeforeEdit = null;
  var soundBeforeEdit = null;
  var foodSel = 0;        // 0 = エサ, 1 = プロテイン
  var lightSel = 0;       // main: 0 = デンキ, 1 = コールド; cold menu: 0 = コールド, 1 = イレカエ
  var lightSub = 'menu';
  var battleSub = 'mode'; // 'mode' (クエスト/ツウシン) | 'quest' (ステージ 1..9, F)
  var battleModeSel = 0;  // 0 = クエスト, 1 = ツウシン
  var questSel = 0;       // 0..9 (ステージ 1..9, F)
  var clockSet = { on: false, h: 0, m: 0 };
  var hatchLiftCache = {};

  // Long-press C state for real-hardware Settings menu (strictly isolated to dmc-godzilla)
  var lastHost = null;
  var lastView = 'play';
  var darkBgCache = {};
  var lastActiveAt = 0;
  var cHoldTimer = null;
  var ignoreNextCClickUntil = 0;
  var longPressBound = false;

  var walk = { x: 8, dir: -1, lastTick: -1, pose: null };
  var HATCH_END_T = 12; // 13 beats x 500ms = 6500ms, matching DM1997 (HATCH_END_T)
  var hatchFx = { active: false, evoRef: null, from: '', to: '', t: 0, lastSharedT: -1 };
  var eatFx = { on: false, kind: 'meat', t: 0, startedAt: 0, lastBeepBeat: -1 };
  var flushFx = { on: false, startedAt: 0, hadPoop: false, asleep: false, poopCount: 0, poopPhase: 0, monX: 8, monFlip: false, monFrame: 'idle0', trig: 32 };
  var unfreezeFx = { on: false, startedAt: 0 };
  var swapFx = { on: false, startedAt: 0, restored: false };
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
    failWeaponX: 0,
    timedOut: false,
    mash: 0,
    p2Won: false,
    gDelta: 0
  };

  // Quest, Link & Random Encounter battle state
  // phase: 'idle' | 'warn' | 'cutin_foe' | 'intro_foe' | 'cutin_self' | 'intro_self' | 'battle_banner' | 'clash' | 'round_end' | 'area_clear' | 'link_wait' | 'link_ok' | 'link_retry'
  var battle = {
    on: false,
    isEncounter: false,
    areaIdx: 0,
    roundIdx: 0,
    phase: 'idle',
    phaseAt: 0,
    foe: null,        // { mon, attr, power }
    result: null,     // return of E().resolveBattle / E().resolveLinkBattle
    clashIdx: 0,
    unlockMsg: null
  };

  var lastEncounterPlayed = 0;
  var callWasLit = null;    // null until first observed state (no spurious chime on save load)
  var callStateRef = null;  // tracks state reference to resync cleanly on save switch/reload
  var lastPoopCount = null; // null until first observed state (no spurious wake on save load)
  var poopStateRef = null;  // tracks state reference to resync cleanly on save switch/reload

  function nowMs() {
    return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  }

  // Local WebAudio square-wave beep for Godzilla low-volume (soundLv === 1) without modifying js/audio.js
  function playLocalBeep(freq, dur, gainVal) {
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return false;
    try {
      var ac = new AC();
      var osc = ac.createOscillator();
      var g = ac.createGain();
      var sec = Math.max(0.02, (dur || 55) / 1000);
      var t = ac.currentTime + 0.005;
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq || 1200, t);
      g.gain.setValueAtTime(gainVal, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + sec);
      osc.connect(g);
      g.connect(ac.destination);
      osc.start(t);
      osc.stop(t + sec + 0.01);
      return true;
    } catch (e) {
      return false;
    }
  }

  // Play brief 8-bit Godzilla theme alert motif when Random Encounter triggers
  function playGodzillaMotif(host) {
    if (soundLv <= 0) return;
    if (!host || (host.isSoundOn && !host.isSoundOn())) return;
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return;
    try {
      var ac = new AC();
      var notes = [293.66, 277.18, 261.63, 0, 293.66, 277.18, 261.63];
      var t = ac.currentTime + 0.02;
      var peakGain = soundLv === 1 ? 0.025 : 0.06;
      for (var i = 0; i < notes.length; i++) {
        var f = notes[i];
        var dur = (i === 2 || i === 6) ? 0.22 : 0.11;
        if (f > 0) {
          var osc = ac.createOscillator();
          var g = ac.createGain();
          osc.type = 'square';
          osc.frequency.setValueAtTime(f, t);
          g.gain.setValueAtTime(peakGain, t);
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
    if (soundLv <= 0) return;
    if (host && host.isSoundOn && !host.isSoundOn()) return;
    if (soundLv === 1 && playLocalBeep(freq, dur, 0.025)) return;
    if (root.AudioFx && typeof root.AudioFx.beep === 'function') {
      try { root.AudioFx.beep(freq || 1200, dur || 55); return; } catch (e) {}
    }
    if (root.DeviceAudio && typeof root.DeviceAudio.beep === 'function') {
      try { root.DeviceAudio.beep(true); return; } catch (e) {}
    }
  }

  // Call alarm chime on false -> true transition of Eng.isCallLit (read-only DeviceAudio.callAlarm)
  function playCallAlarm(host) {
    if (soundLv <= 0) return;
    if (host && host.isSoundOn && !host.isSoundOn()) return;
    if (root.DeviceAudio && typeof root.DeviceAudio.callAlarm === 'function') {
      try { root.DeviceAudio.callAlarm(true); return; } catch (e) {}
    }
    beep(host, 1760, 90);
  }

  // Humulos DMGZ/DMC Manual: screen automatically turns back on when the Monster calls, poops, or evolves.
  function wakeLcdForEvent(host) {
    if (!poweredOff) return;
    poweredOff = false;
    settingsSub = 'menu';
    settingsSel = 0;
    if (host && host.view === 'settings' && host.setView) {
      host.setView(host.state && host.state.dead ? 'grave' : 'play');
    }
  }

  function callAlarmStep(host) {
    if (!host || !host.state) return;
    var s = host.state;
    var lit = isCallLit(s);
    if (callWasLit === null || callStateRef !== s) {
      callStateRef = s;
      callWasLit = lit;
      return;
    }
    if (lit && !callWasLit) {
      wakeLcdForEvent(host);
      playCallAlarm(host);
    }
    callWasLit = lit;
  }

  function poopWakeStep(host) {
    if (!host || !host.state) return;
    var s = host.state;
    var cnt = Math.max(0, Math.floor(Number(s.poop) || 0));
    if (lastPoopCount === null || poopStateRef !== s) {
      poopStateRef = s;
      lastPoopCount = cnt;
      return;
    }
    if (cnt > lastPoopCount && !s.dead && !(s.dmgz && s.dmgz.coldMode)) {
      wakeLcdForEvent(host);
    }
    lastPoopCount = cnt;
  }

  function todOf(state) {
    var Eng = E();
    var sec = Eng ? Eng.clockSeconds(state) : 43200;
    var h = Math.floor(sec / 3600);
    if (h >= 6 && h < 16) return 'day';
    if (h >= 16 && h < 19) return 'dusk';
    return 'night';
  }

  function isLightsOffHome(state) {
    if (!state || state.lights || state.dead || state.stage === 'egg') return false;
    if (state.dmgz && state.dmgz.coldMode) return false;
    if (unfreezeFx.on || swapFx.on) return false;
    if (lastView && lastView !== 'play') return false;
    return true;
  }

  // Composite 96x96 lights-off glass matching real Digital Monster COLOR (n4eL02YS1-w 0:06):
  // top/bottom icon strips (rows 0..23, 72..95) preserve the background artwork behind the icons,
  // while the middle playfield band (rows 24..71) is full-width solid #000000 (no left/right sky bleed).
  function darkBandCanvas(cacheKey, baseImg) {
    if (typeof document === 'undefined') return null;
    var tag = cacheKey + (baseImg ? ':img' : ':none');
    if (darkBgCache[tag]) return darkBgCache[tag];
    var cv = document.createElement('canvas');
    cv.width = 96;
    cv.height = 96;
    cv.naturalWidth = 96;
    cv.naturalHeight = 96;
    var g = cv.getContext('2d');
    if (g) {
      g.imageSmoothingEnabled = false;
      if (baseImg && (baseImg.naturalWidth || baseImg.width) > 0) {
        g.drawImage(baseImg, 0, 0, 96, 96);
      } else {
        g.fillStyle = '#141c28';
        g.fillRect(0, 0, 96, 96);
      }
      g.fillStyle = '#000000';
      g.fillRect(0, 24, 96, 48);
    }
    darkBgCache[tag] = cv;
    return cv;
  }

  // Exposed to js/ui.js updateScreen97() for #screen97 96x96 COLOR glass rendering
  function backdropFor(state) {
    var Da = D(), Sp = S();
    if (!state || !Da || !Sp) return null;
    var gz = state.dmgz || {};
    var bgKey = gz.activeBg || 'gcell';
    if (/^dm1997_v([1-5])$/.test(bgKey)) {
      bgKey = 'dmgz_bg_ver' + RegExp.$1;
    }
    if (bgKey === 'gcell') {
      var tier = Da.gCellsTier(gz.gCells || 0);
      bgKey = Da.GCELL.TIERS[tier - 1].bg;
    } else if (bgKey === 'gcell_bg2') {
      var tier2 = Da.gCellsTier(gz.gCells || 0);
      bgKey = Da.GCELL.TIERS[tier2 - 1].bg2 || ('dmgz_bg2_lv' + tier2);
    }
    var tod = todOf(state);
    var fn = Sp.bgFileName(bgKey, tod);
    var key = fn.replace(/\.png$/i, '');
    var baseImg = Sp.bgImage(bgKey, tod);
    if (isLightsOffHome(state)) {
      return {
        key: key + (baseImg ? '_dark' : '_dark_pending'),
        bgKey: bgKey,
        tod: tod,
        img: darkBandCanvas(key, baseImg)
      };
    }
    return {
      key: key,
      bgKey: bgKey,
      tod: tod,
      img: baseImg
    };
  }

  function dotScale(host) {
    return host.DOT || 4;
  }

  function clearGlass(host) {
    host.ctx.clearRect(0, 0, host.LCD_W, host.LCD_H);
  }

  // Crisp 1-bit pixel bitmap drawer on 32x16 dot grid
  function drawBits(host, rows, col, row, color, clipCol, clipW) {
    if (!rows || !rows.length) return;
    var ctx = host.ctx;
    var d = dotScale(host);
    var hasClip = typeof clipCol === 'number' && typeof clipW === 'number';
    ctx.fillStyle = color || INK;
    for (var r = 0; r < rows.length; r++) {
      var line = rows[r];
      var ry = row + r;
      if (ry < 0 || ry >= 16) continue;
      for (var c = 0; c < line.length; c++) {
        var ch = line.charAt(c);
        if (ch !== '1' && ch !== '#') continue;
        var cx = col + c;
        if (cx < 0 || cx >= 32) continue;
        if (hasClip && (cx < clipCol || cx >= clipCol + clipW)) continue;
        ctx.fillRect(host.fx(cx), host.fy(ry), d, d);
      }
    }
  }

  // Multi-color pixel sprite drawer (numeric array pal or char-map pal)
  function drawPalSprite(host, rows, pal, col, row) {
    if (!rows || !rows.length) return;
    var ctx = host.ctx;
    var d = dotScale(host);
    var isArr = Array.isArray(pal);
    for (var r = 0; r < rows.length; r++) {
      var line = rows[r];
      var ry = row + r;
      if (ry < 0 || ry >= 16) continue;
      for (var c = 0; c < line.length; c++) {
        var ch = line.charAt(c);
        if (ch === '0' || ch === '.') continue;
        var clr = isArr ? pal[parseInt(ch, 36)] : pal[ch];
        if (!clr) continue;
        var cx = col + c;
        if (cx < 0 || cx >= 32) continue;
        ctx.fillStyle = clr;
        ctx.fillRect(host.fx(cx), host.fy(ry), d, d);
      }
    }
  }

  function lookupGlyph(ch) {
    if (EXTRA_GLYPHS[ch]) return { rows: EXTRA_GLYPHS[ch], w: EXTRA_GLYPHS[ch][0].length, h: EXTRA_GLYPHS[ch].length, dy: 0 };
    var Lk = K();
    if (Lk && Lk.GLYPHS && Lk.GLYPHS[ch]) {
      var kg = Lk.GLYPHS[ch];
      return { rows: kg.rows, w: kg.w, h: kg.h, dy: 0 };
    }
    if (DIGITS[ch]) return { rows: DIGITS[ch], w: 4, h: 7, dy: 0 };
    var up = String(ch || '').toUpperCase();
    if (LATIN[up]) return { rows: LATIN[up], w: LATIN[up][0].length, h: 6, dy: 1 };
    return null;
  }

  function dotTextWidth(str, tracking) {
    var s = String(str || '');
    if (WORD_ARTS[s]) return WORD_ARTS[s][0].length;
    var Lk = K();
    if (Lk && Lk.WORD_BITMAPS && Lk.WORD_BITMAPS[s]) {
      return (Lk.WORD_BITMAPS[s].dx || 0) + Lk.WORD_BITMAPS[s].rows[0].length;
    }
    var tr = typeof tracking === 'number' ? tracking : 1;
    var w = 0, n = 0;
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i);
      if (ch === ' ') { w += 3; continue; }
      var gl = lookupGlyph(ch);
      if (gl) { w += gl.w + tr; n++; }
    }
    return n ? w - tr : 0;
  }

  // Draw crisp dot-matrix text (Japanese kana/kanji + Latin + digits) with optional column clip
  function drawDotText(host, str, col, row, color, clipCol, clipW, tracking) {
    var s = String(str || '');
    var clr = color || INK;
    var tr = typeof tracking === 'number' ? tracking : 1;
    if (WORD_ARTS[s] && tr === 1) {
      drawBits(host, WORD_ARTS[s], col, row, clr, clipCol, clipW);
      return WORD_ARTS[s][0].length;
    }
    var Lk = K();
    if (Lk && Lk.WORD_BITMAPS && Lk.WORD_BITMAPS[s] && tr === 1) {
      var wb = Lk.WORD_BITMAPS[s];
      drawBits(host, wb.rows, col + (wb.dx || 0), row, clr, clipCol, clipW);
      return (wb.dx || 0) + wb.rows[0].length;
    }
    var x = col;
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i);
      if (ch === ' ') { x += 3; continue; }
      var gl = lookupGlyph(ch);
      if (!gl) continue;
      drawBits(host, gl.rows, x, row + gl.dy, clr, clipCol, clipW);
      x += gl.w + tr;
    }
    return x - col;
  }

  function drawNumberRight(host, n, endCol, row, color) {
    var s = String(Math.max(0, Math.floor(Number(n) || 0)));
    var startCol = endCol - (s.length * 5 - 1) + 1;
    for (var i = 0; i < s.length; i++) {
      var g = DIGITS[s.charAt(i)];
      if (g) drawBits(host, g, startCol + i * 5, row, color || INK);
    }
  }

  function drawSmallText(host, str, col, row, color) {
    var s = String(str || '');
    var x = col;
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i);
      var g = SDIGITS[ch];
      if (g) {
        drawBits(host, g, x, row, color || INK);
        x += g[0].length + 1;
      } else if (ch === ' ') {
        x += 2;
      }
    }
  }

  function drawHeartsRow(host, filled) {
    var n = Math.max(0, Math.min(4, Math.floor(Number(filled) || 0)));
    for (var i = 0; i < 4; i++) {
      drawPalSprite(host, i < n ? HEART_FULL : HEART_EMPTY, STATUS_ICON_PAL, i * 8, 8);
    }
  }

  function drawGreenMeat(host, stage, col, row) {
    var rows = GREEN_MEAT_FRAMES[stage];
    if (!rows) return;
    drawPalSprite(host, rows, GREEN_MEAT_PAL, col, row);
  }

  function drawPoopPiles(host, count, phase, shiftDots) {
    var n = Math.min(8, count || 0);
    var rows = phase ? POOP_DMC_B : POOP_DMC_A;
    var sh = shiftDots || 0;
    for (var pi = 0; pi < n; pi++) {
      var pc = 24 - Math.floor(pi / 2) * 8 - sh;
      var pr = (pi % 2 === 0) ? 8 : 0;
      if (pc + 8 <= 0 || pc >= 32) continue;
      drawPalSprite(host, rows, POOP_DMC_PAL, pc, pr);
    }
  }

  function drawMon(host, monId, col, row, frame, flip) {
    var Sp = S();
    if (!Sp) return false;
    return Sp.blit(host.ctx, monId, frame || 'idle0', host.fx(col), host.fy(row), dotScale(host), !!flip);
  }

  function drawCutin(host, monId, flip, col) {
    var Sp = S();
    if (!Sp) return false;
    return Sp.blitCutin(host.ctx, monId, host.fx(col || 0), host.fy(0), dotScale(host), !!flip);
  }

  // nhoko https://nhoko.xxxxxxxx.jp/w/c-un.gif (ウンチ／ヘドロ), 8x8 colour sludge.
  // White in the GIF is the transparent background. Not in dmc-godzilla.pack.
  var SHOT_UN = [
    '........',
    '.1......',
    '..1...1.',
    '.1..2..1',
    '...22.1.',
    '..3422..',
    '.242222.',
    '.222222.'
  ];
  var SHOT_UN_PAL = POOP_DMC_PAL;

  function drawShot(host, shotName, col, row, flip) {
    if (shotName === 'un') {
      if (!flip) {
        drawPalSprite(host, SHOT_UN, SHOT_UN_PAL, col, row);
        return true;
      }
      var flipped = [];
      for (var ur = 0; ur < SHOT_UN.length; ur++) {
        flipped.push(SHOT_UN[ur].split('').reverse().join(''));
      }
      drawPalSprite(host, flipped, SHOT_UN_PAL, col, row);
      return true;
    }
    var Sp = S();
    if (!Sp) return false;
    return Sp.blitShot(host.ctx, shotName, host.fx(col), host.fy(row), dotScale(host), !!flip);
  }

  function drawSun(host, col, row) {
    drawPalSprite(host, SUN_540, SUN_540_PAL, col, row);
  }

  function drawSleepZ(host, darkMode, beat) {
    var b = beat ? 1 : 0;
    var key = darkMode
      ? (b ? 'sleepZ97_dark_a' : 'sleepZ97_dark_b')
      : (b ? 'sleepZ97_a' : 'sleepZ97_b');
    var col = darkMode ? 20 : 24;
    var row = darkMode ? (4 + b) : 0;
    var I = (host.items && typeof host.items === 'function') ? host.items() : (root.VpetItems || null);
    if (I && I.ITEMS && I.ITEMS[key] && typeof host.blitItem === 'function') {
      host.blitItem(key, host.fx(col), host.fy(row), host.ITEM);
      return;
    }
    drawBits(host, b ? SLEEP_Z_A : SLEEP_Z_B, col, row, darkMode ? SLEEP_Z_DARK_COLOR : SLEEP_Z_LIT_COLOR);
  }

  function drawLoseSkull(host, col, row) {
    drawPalSprite(host, SKULL_544, SKULL_544_PAL, col, row);
  }

  function drawDefeatSkull(host, col, row) {
    drawPalSprite(host, SKULL_543, SKULL_543_PAL, col, row);
  }

  function drawGloom(host, col, row, beat) {
    drawPalSprite(host, (beat % 2 === 1) ? GLOOM_542 : GLOOM_541, GLOOM_541_542_PAL, col, row);
  }

  function drawFourCornerSuns(host) {
    drawSun(host, 0, 0);
    drawSun(host, 0, 8);
    drawSun(host, 24, 0);
    drawSun(host, 24, 8);
  }

  // Real hardware (Bandai p.15, uWH2Bx1oDgk 1785.75s, XVxYI_acd4U 36.03s-40.55s, MJmjo2MbNQ8 1802.57s):
  // 4-corner battle defeat skulls are official dark indigo DMC 543 (while home injured skull alternates 543/544).
  function drawFourCornerSkulls(host) {
    drawDefeatSkull(host, 0, 0);
    drawDefeatSkull(host, 0, 8);
    drawDefeatSkull(host, 24, 0);
    drawDefeatSkull(host, 24, 8);
  }

  function setPose(name, ms, badge) {
    var t = nowMs();
    poseFx = { name: name, until: t + (ms || POSE_HAPPY_MS), startedAt: t, badge: badge || null };
  }

  function settlePose(host) {
    if (poseFx.name && nowMs() >= poseFx.until) {
      var ended = poseFx.name;
      poseFx.name = null;
      poseFx.badge = null;
      if (ended === 'refuse' && host && host.setSel) host.setSel(-1);
    }
  }

  function settleUnfreeze(host) {
    if (!unfreezeFx.on) return;
    if ((nowMs() - unfreezeFx.startedAt) >= UNFREEZE_TOTAL_MS) {
      unfreezeFx.on = false;
      var s = host && host.state;
      if (s && !s.dead && !s.sleeping && s.lights && s.stage !== 'egg') {
        setPose('happy', POSE_HAPPY_MS, 'sun');
      }
    }
  }

  function settleSwap(host) {
    if (!swapFx.on) return;
    if ((nowMs() - swapFx.startedAt) >= SWAP_FOLDER_MS) {
      var wasRestored = !!swapFx.restored;
      swapFx.on = false;
      swapFx.restored = false;
      var s = host && host.state;
      if (wasRestored && s && !s.dead && s.stage !== 'egg') {
        setPose('happy', POSE_HAPPY_MS, 'sun');
      }
    }
  }

  // Full-screen TFT backlight dimming scoped strictly to Godzilla (#device[data-model="dmc-godzilla"])
  // so top/bottom icon rows (#screen97 + .face-icon) and middle playfield (#lcd-window) dim together.
  function syncBrightnessDom() {
    if (typeof document === 'undefined' || !document.head || !document.createElement || !document.head.appendChild) return;
    var el = document.getElementById ? document.getElementById('dmgz-brightness-style') : null;
    if (brightnessLv >= 5) {
      if (el) el.textContent = '';
      return;
    }
    if (!el) {
      el = document.createElement('style');
      el.id = 'dmgz-brightness-style';
      document.head.appendChild(el);
    }
    var bVal = (1 - (5 - brightnessLv) * 0.14).toFixed(2);
    el.textContent =
      '#device[data-model="dmc-godzilla"] #screen97,' +
      '#device[data-model="dmc-godzilla"] #lcd-window,' +
      '#device[data-model="dmc-godzilla"] .face-icon{' +
      'filter:brightness(' + bVal + ');' +
      '}';
  }

  function reconcileSoundWithHost(host, force) {
    if (!force && soundHostSynced) return;
    if (!host || typeof host.isSoundOn !== 'function') return;
    soundHostSynced = true;
    var hostOn = !!host.isSoundOn();
    if (!hostOn) {
      if (soundLv > 0) lastNonZeroSoundLv = soundLv;
      soundLv = 0;
    } else if (soundLv === 0) {
      soundLv = (lastNonZeroSoundLv === 1 || lastNonZeroSoundLv === 2) ? lastNonZeroSoundLv : 2;
    }
  }

  function settleFlush(host) {
    if (!flushFx.on) return;
    if ((nowMs() - flushFx.startedAt) >= FLUSH_MS) {
      var had = !!flushFx.hadPoop;
      var asleep = !!flushFx.asleep;
      flushFx.on = false;
      if (host && host.setSel) host.setSel(-1);
      if (had && !asleep) setPose('happy', POSE_HAPPY_MS, 'sun');
    }
  }

  function poseActive() {
    return !!(poseFx.name && nowMs() < poseFx.until);
  }

  function updateWalk(host, state) {
    var tk = host.animTick();
    if (tk === walk.lastTick) return;
    walk.lastTick = tk;
    var EngW = E();
    var asleepW = (EngW && EngW.isAsleep) ? EngW.isAsleep(state) : !!(state && state.sleeping);
    if (!state || state.dead || asleepW || state.injured ||
        (state.dmgz && state.dmgz.coldMode) || eatFx.on || flushFx.on || unfreezeFx.on || swapFx.on || poseActive() || (state.dmgz && state.dmgz.encounter)) {
      walk.pose = null;
      return;
    }
    if (state.stage === 'egg') {
      walk.x = 8;
      walk.dir = -1;
      walk.pose = null;
      return;
    }
    // Mirror DM1997 walkUpdate: 1 dot per 500ms tick, random 1s mouth-open (eat1) pause on even ticks (p=0.16),
    // and random mid-screen turnaround before stepping (p=0.14).
    var callingW = (EngW && EngW.isCallLit) ? EngW.isCallLit(state) : false;
    if (!callingW) {
      if (walk.pose === 'eat1') { walk.pose = null; return; }
      if ((tk % 2) === 0 && Math.random() < 0.16) { walk.pose = 'eat1'; return; }
    }
    walk.pose = null;
    var pCols = Math.ceil((state.poop || 0) / 2);
    var maxX = Math.max(0, 32 - 16 - pCols * 8);
    if (walk.x > 0 && walk.x < maxX && Math.random() < 0.14) {
      walk.dir = -walk.dir;
    }
    walk.x += walk.dir;
    if (walk.x <= 0) { walk.x = 0; walk.dir = 1; }
    if (walk.x >= maxX) { walk.x = maxX; walk.dir = -1; }
  }

  // ---- Home / Play Screen ----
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

    // Dead / Grave screen (Bandai manual 2756901.pdf + Humulos DMGZ/DMC Manual:
    // Traited Egg / G-Cell Fragment appears behind the grave; grave always drawn in foreground;
    // survival-record age coordinates on grave are unverified for Godzilla and intentionally omitted)
    if (s.dead) {
      var beatD = host.animTick() % 2;
      var hasLeftover = !!(s.dmgz && (s.dmgz.pendingFragment || s.dmgz.pendingTraited));
      if (hasLeftover) {
        var leftoverId = s.dmgz.pendingFragment ? 'dmgz_frag' : 'dmgz_egg';
        drawMon(host, leftoverId, 14, 0, beatD ? 'idle1' : 'idle0', false);
        host.blitItem('grave', host.fx(4), host.fy(0), host.ITEM);
      } else {
        host.blitItem('grave', host.fx(8), host.fy(0), host.ITEM);
      }
      return;
    }

    // Backup/swap folder cutscene (Bandai manual p.22; official DMC 556 centered at (8, 0) for 1000ms)
    settleSwap(host);
    if (swapFx.on) {
      drawPalSprite(host, FOLDER_556, FOLDER_556_PAL, 8, 0);
      return;
    }

    // Egg / G-Cell Fragment hatching
    if (s.stage === 'egg') {
      var eggId = s.dmgz.fromFragment ? 'dmgz_frag' : 'dmgz_egg';
      drawMon(host, eggId, 8, 0, (host.animTick() % 2) ? 'idle1' : 'idle0', false);
      return;
    }

    // Flush animation (official DMC upright jagged wave 534 over COLOR background, 1200ms,
    // sweeping frozen monster + snapshot poop piles leftward off screen; pre-poop wiggle & flush SFX
    // unverified on real-device video and conservatively omitted)
    settleFlush(host);
    if (flushFx.on) {
      var fEl = Math.max(0, nowMs() - flushFx.startedAt);
      var fStep = Math.min(40, Math.floor((fEl / FLUSH_MS) * 40));
      var waveX = 32 - fStep;
      var fShift = Math.max(0, flushFx.trig - waveX);
      var drawMonX = flushFx.monX - fShift;
      if (drawMonX + 16 > 0 && drawMonX < 32) {
        drawMon(host, s.mon, drawMonX, 0, flushFx.monFrame || 'idle0', !!flushFx.monFlip);
      }
      if (flushFx.poopCount > 0) {
        drawPoopPiles(host, flushFx.poopCount, flushFx.poopPhase, fShift);
      }
      if (waveX < 32 && waveX > -8) {
        drawPalSprite(host, WAVE_DMC, WAVE_DMC_PAL, waveX, 0);
      }
      return;
    }

    // Feeding animation directly over COLOR background (Green Monster Meat / Protein pill)
    if (eatFx.on) {
      var eBeat = Math.floor((nowMs() - eatFx.startedAt) / host.ANIM_MS);
      // Real device audio (iB6qfXZjFYc 02:03-02:20): 3 short chew beeps on open-mouth bite beats 1, 3, 5
      if ((eBeat === 1 || eBeat === 3 || eBeat === 5) && eatFx.lastBeepBeat !== eBeat) {
        eatFx.lastBeepBeat = eBeat;
        beep(host, 1280, 40);
      }
      var frE = (eBeat === 0 || eBeat >= 7) ? 'idle0' : ((eBeat % 2 === 1) ? 'eat1' : 'eat0');
      drawMon(host, s.mon, 10, 0, frE, false);
      var foodY = eBeat === 0 ? 0 : 8;
      if (eatFx.kind === 'protein') {
        // Real device (iB6qfXZjFYc 02:15.50-02:22.50, DyiMr7WvLzc 04:56.25-04:59.50) & official DMC V1 sprites:
        // beats 0-1 pill, beats 2-3 half_pill, beats 4-6 empty (no small_pill)
        var pillKey = null;
        if (eBeat <= 1) pillKey = 'pill';
        else if (eBeat <= 3) pillKey = 'half_pill';
        if (pillKey) host.blitItem(pillKey, host.fx(0), host.fy(foodY), host.ITEM);
      } else {
        // Real device screenshots (step_360_shot_3/5/6, step_82, step_291_shot_9): late eating shows the pale bone on the left.
        // Eric (v348): follow the real device and draw the bone. Beats 4 small, beats 5-6 bone; beat 7 returns to the menu.
        var meatStage = eBeat <= 1 ? 'full' : (eBeat <= 3 ? 'half' : (eBeat === 4 ? 'small' : (eBeat <= 6 ? 'bone' : null)));
        if (meatStage) drawGreenMeat(host, meatStage, 0, foodY);
      }
      // 7 beats (0..6, 3.5 s); beat 7 returns straight to the food menu, no extra idle beat
      if (eBeat >= 7) {
        eatFx.on = false;
        eatFx.lastBeepBeat = -1;
        host.setView('food');
        host.setSel(SELECTABLE.indexOf('FEED'));
      }
      return;
    }

    // Cold Mode (Bandai p.21, nhoko digicolor.html, sqEwkyWSXZ8): prioritized above !s.lights
    // so freezing a sleeping/lights-off monster still shows the official 16x16 refrigerator over COLOR bg.
    if (s.dmgz.coldMode) {
      drawPalSprite(host, FRIDGE_CLOSED, FRIDGE_CLOSED_PAL, 8, 0);
      return;
    }

    var EngP = E();
    var sleepingNow = (EngP && EngP.isAsleep) ? EngP.isAsleep(s) : !!s.sleeping;

    // Unfreeze cutscene (DMC sqEwkyWSXZ8 00:36.25-00:43.25):
    // FRIDGE_CLOSED (350ms) -> FRIDGE_OPEN aligned at x=6 (750ms) -> monster idle (1600ms) -> 3000ms happy sun
    settleUnfreeze(host);
    if (unfreezeFx.on) {
      var uEl = Math.max(0, nowMs() - unfreezeFx.startedAt);
      if (uEl < UNFREEZE_CLOSED_MS) {
        drawPalSprite(host, FRIDGE_CLOSED, FRIDGE_CLOSED_PAL, 8, 0);
      } else if (uEl < UNFREEZE_CLOSED_MS + UNFREEZE_OPEN_MS) {
        // FRIDGE_OPEN cabinet sits at cols 4..15 (vs FRIDGE_CLOSED cols 2..13); x=6 keeps cabinet locked at screen cols 10..21
        drawPalSprite(host, FRIDGE_OPEN, FRIDGE_OPEN_PAL, 6, 0);
      } else {
        var uBeat = Math.floor((uEl - UNFREEZE_CLOSED_MS - UNFREEZE_OPEN_MS) / (host.ANIM_MS || 500)) % 2;
        var uFr = sleepingNow ? (uBeat ? 'sleep1' : 'sleep0') : (uBeat ? 'idle1' : 'idle0');
        drawMon(host, s.mon, 8, 0, uFr, false);
      }
      return;
    }

    // Lights off: completely dark playfield, whether awake or asleep; official DMC 537/538 Z/z while asleep.
    if (!s.lights) {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, host.LCD_W, host.LCD_H);
      if (sleepingNow) {
        drawSleepZ(host, true, host.animTick() % 2);
      }
      return;
    }

    // Standard Play + Poses + Encounters
    settlePose(host);
    updateWalk(host, s);
    var pActive = poseActive();
    var beat = host.animTick() % 2;
    var pColsD = Math.ceil((s.poop || 0) / 2);
    var maxXD = Math.max(0, 32 - 16 - pColsD * 8);
    var monCol = Math.min(walk.x, maxXD);
    var flip = walk.dir > 0;
    var fr = (walk.pose === 'eat1') ? 'eat1' : (beat ? 'idle1' : 'idle0');

    if (pActive) {
      monCol = 8;
      var pb = Math.floor(Math.max(0, nowMs() - poseFx.startedAt) / (host.ANIM_MS || 500));
      flip = poseFx.name === 'refuse' ? ((pb % 2) === 1) : false;
      if (poseFx.name === 'happy') fr = (pb % 2 === 1) ? 'happy' : 'idle0';
      else if (poseFx.name === 'angry') fr = (pb % 2 === 1) ? 'angry' : 'idle0';
      else fr = poseFx.name;
    } else if (s.dmgz.encounter) {
      // Real hardware (Bandai manual p.24, MJmjo2MbNQ8 28:41.5-28:49.5):
      // monster stands on right (col 16, facing left) alternating idle0 <-> angry every 500ms
      monCol = 16;
      flip = false;
      fr = beat ? 'angry' : 'idle0';
    } else if (sleepingNow) {
      monCol = 8;
      flip = false;
      fr = beat ? 'sleep1' : 'sleep0';
    } else if (s.injured) {
      // Godzilla 70th has no separate sickness state: injured idle alternates sick/hurt + top-right skull
      monCol = 8;
      flip = false;
      fr = beat ? 'hurt' : 'sick';
    }

    drawMon(host, s.mon, monCol, 0, fr, flip);

    // Emotion pixel badges (sun / heal / gloom; refuse intentionally shows no icon)
    if (pActive && poseFx.badge === 'sun') {
      var sb = Math.floor(Math.max(0, nowMs() - poseFx.startedAt) / (host.ANIM_MS || 500));
      if (sb % 2 === 1) drawSun(host, 24, 0);
    } else if (pActive && poseFx.badge === 'heal') {
      var hb = Math.floor(Math.max(0, nowMs() - poseFx.startedAt) / (host.ANIM_MS || 500));
      if (hb < 8) drawGloom(host, 24, 0, hb);
    } else if (pActive && poseFx.badge === 'gloom') {
      var gb = Math.floor(Math.max(0, nowMs() - poseFx.startedAt) / (host.ANIM_MS || 500));
      drawGloom(host, 24, 0, gb);
    }

    // Sleep Z when lights are still on (2Hz official DMC 535/536 beside monster at (24, 0), no overlap)
    if (sleepingNow && !pActive) {
      drawSleepZ(host, false, beat);
    }

    // Poop piles (up to 8, stacked right-to-left; 2Hz official DMC 533 / 578 without mirroring)
    var poop = Math.min(8, s.poop || 0);
    if (!pActive && poop > 0) {
      drawPoopPiles(host, poop, beat, 0);
    }

    // Injured skull at top-right (24, 0): 2 Hz alternation between official DMC 543 (ITEMS.skull) and 544 (SKULL_544)
    if (s.injured && !pActive) {
      if (beat) drawLoseSkull(host, 24, 0);
      else host.blitItem('skull', host.fx(24), host.fy(0), host.ITEM);
    }

    // Random Encounter alert (Bandai manual p.24): clean COLOR background, red '!' only on angry frames at (10, 1)
    if (s.dmgz.encounter && !pActive && beat) {
      drawBits(host, RED_BANG, 10, 1, '#e82020');
    }
  }

  // ---- Clock Screen (real hardware: COLOR background, no white wash, Japanese 0:00-11:59 AM/PM + small SS, SET) ----
  function drawClock(host) {
    var s = host.state, Eng = E();
    clearGlass(host);
    var sec = Eng ? Eng.clockSeconds(s) : 0;
    var h24 = clockSet.on ? clockSet.h : Math.floor(sec / 3600);
    var m = clockSet.on ? clockSet.m : Math.floor((sec % 3600) / 60);
    var sc = clockSet.on ? 0 : Math.floor(sec % 60);
    var isPm = h24 >= 12;
    var h12 = h24 % 12; // Japanese 12h clock: 0:00-11:59 (midnight = AM 0:00, noon = PM 0:00)

    var blink = (host.animTick() % 2) === 0;
    var blinkOn = !clockSet.on || blink;
    var pad2 = function (n) { return (n < 10 ? '0' : '') + n; };

    if (blinkOn) drawNumberRight(host, h12, 10, 1, INK);
    if (clockSet.on || blink) drawBits(host, LATIN[':'], 11, 2, INK);
    if (blinkOn) {
      var ms = pad2(m);
      drawBits(host, DIGITS[ms.charAt(0)], 13, 1, INK);
      drawBits(host, DIGITS[ms.charAt(1)], 18, 1, INK);
    }
    drawSmallText(host, pad2(sc), 24, 3, INK);

    // Stacked AM / PM bottom-left (blinks in unison with H:MM during SET, matching drawClock1997)
    if (blinkOn) drawBits(host, isPm ? PM_ART : AM_ART, 2, 8, INK);

    // Crisp dot-matrix SET bottom-right during clock setting
    if (clockSet.on) {
      drawDotText(host, 'SET', 16, 8, INK, null, null, 1);
    }
  }

  // ---- Meter Helper (cut-corner black border + ticks + colored vertical bars) ----
  function drawBorderedMeter(host, ticks, barColors, barCount) {
    var ctx = host.ctx;
    var d = dotScale(host);
    var i, c, r;
    ctx.fillStyle = INK;
    for (i = 0; i < ticks.length; i++) {
      ctx.fillRect(host.fx(ticks[i]), host.fy(9), d, d);
    }
    for (c = 1; c <= 29; c++) {
      ctx.fillRect(host.fx(c), host.fy(10), d, d);
      ctx.fillRect(host.fx(c), host.fy(15), d, d);
    }
    for (r = 11; r <= 14; r++) {
      ctx.fillRect(host.fx(0), host.fy(r), d, d);
      ctx.fillRect(host.fx(30), host.fy(r), d, d);
    }
    var n = Math.max(0, Math.min(14, barCount | 0));
    for (i = 0; i < n; i++) {
      ctx.fillStyle = typeof barColors === 'function' ? barColors(i) : (barColors || '#21d75a');
      ctx.fillRect(host.fx(2 + i * 2), host.fy(12), d, 2 * d);
    }
  }

  // Real-hardware rolling 14-bar G-Cell meter (Bandai manual p.11 + nhoko + Humulos):
  //   Page 1 (  0..123): floor(pts / 8) Blue bars, capped at 14 (8 pts per bar).
  //   Page 2 (124..243): 4 Blue + floor((pts - 112) / 12) Yellow (12 pts per bar, 1..10).
  //   Page 3 (244..363): 4 Yellow + floor((pts - 232) / 12) Red (1..10).
  //   Page 4 (364..472): 4 Red + floor((pts - 352) / 12) Red (1..10; 14 Red at 472).
  // Boundary rule (manual p.11 満タン -> メーターの続き): at 112 / 232 / 352 the meter shows the
  // previous level FULL (14 Blue / 4 Blue + 10 Yellow / 4 Yellow + 10 Red). It stays full until
  // the first cell of the next level is earned (+12 pts), then the continuation appears starting
  // at 4 + 1. Only the drawing rolls over late; the returned tier keeps the level thresholds used by
  // data.gCellsTier (backgrounds / evolution), which are unchanged.
  function gCellMeterSlots(pts) {
    var n = Math.max(0, Math.min(472, Math.round(Number(pts) || 0)));
    var bars = [];
    var tier = n < 112 ? 1 : (n < 232 ? 2 : (n < 352 ? 3 : 4));
    var page, i, extra, lead, tail;
    if (n < 124) {
      page = 1;
      extra = Math.min(14, Math.floor(n / 8));
      for (i = 0; i < extra; i++) bars.push(GCELL_COLORS.blue);
    } else {
      if (n < 244) {
        page = 2; lead = GCELL_COLORS.blue; tail = GCELL_COLORS.yellow; extra = Math.floor((n - 112) / 12);
      } else if (n < 364) {
        page = 3; lead = GCELL_COLORS.yellow; tail = GCELL_COLORS.red; extra = Math.floor((n - 232) / 12);
      } else {
        page = 4; lead = GCELL_COLORS.red; tail = GCELL_COLORS.red; extra = Math.floor((n - 352) / 12);
      }
      extra = Math.max(1, Math.min(10, extra));
      for (i = 0; i < 4; i++) bars.push(lead);
      for (i = 0; i < extra; i++) bars.push(tail);
    }
    return { tier: tier, page: page, count: bars.length, bars: bars };
  }

  function gCellMeterBars(pts) {
    return gCellMeterSlots(pts).count;
  }

  function gCellBarColor(idx, pts) {
    if (typeof pts === 'number') {
      var slots = gCellMeterSlots(pts);
      return slots.bars[idx] || GCELL_COLORS.red;
    }
    if (idx < 4) return GCELL_COLORS.blue;
    if (idx < 7) return GCELL_COLORS.yellow;
    return GCELL_COLORS.red;
  }

  // ---- Status Menu, Parameters (6 real-hardware pages), and Album ----
  function raisedAlbumList(state) {
    var Da = D();
    var list = Da ? Da.MONSTER_LIST : [];
    var alb = state && state.dmgz && state.dmgz.album;
    var out = [];
    for (var i = 0; i < list.length; i++) {
      if (alb && alb[list[i].id]) out.push(list[i]);
    }
    return out;
  }

  function drawStatus(host) {
    var s = host.state, Eng = E(), Da = D();

    // 1) Status Sub-Menu: パラメーター / アルバム
    if (statusSub === 'menu') {
      // Real device (Bandai manual p.10 + video): menu text sits directly on the COLOR background, no white wash
      clearGlass(host);
      var selIdx = statusPage % 2;
      drawBits(host, ARROW_RIGHT, 0, selIdx === 0 ? 1 : 9, INK);
      drawDotText(host, 'パラメーター', 8, 1, INK);
      drawDotText(host, 'アルバム', 8, 9, INK);
      return;
    }

    // 2) Album View (Bandai manual pp.10-11: raised monsters only, centered 16x16 sprite + right arrow,
    //    no index/total numbers, no unraised '?'; A=next raised, B=toggle 32x16 Cut-in, C=back to menu)
    if (statusSub === 'album') {
      var raised = raisedAlbumList(s);
      var mon = raised.length ? raised[albumIdx % raised.length] : null;
      if (albumCutin && mon) {
        clearGlass(host);
        drawCutin(host, mon.id, false);
        return;
      }
      clearGlass(host); // album sprite view: COLOR background shows through (manual p.11)
      if (mon) {
        drawMon(host, mon.id, 8, 0, (host.animTick() % 2) ? 'idle1' : 'idle0', false);
        drawBits(host, ARROW_RIGHT, 25, 5, INK);
      }
      return;
    }

    // 3) Parameters Pages (exact 6-page order: age -> hunger -> strength -> gcells -> dp -> win)
    // Real device (Bandai manual p.10): labels/values drawn directly on the COLOR background, no white wash
    clearGlass(host);
    var page = STATUS_PAGES[statusPage % STATUS_PAGES.length];

    if (page === 'age') {
      drawPalSprite(host, PET_ICON, STATUS_ICON_PAL, 0, 0);
      drawNumberRight(host, s.age || 0, 23, 0, INK);
      drawBits(host, SAI_ART, 25, 0, INK);
      drawPalSprite(host, SCALE_ICON, STATUS_ICON_PAL, 0, 8);
      drawNumberRight(host, s.weight || 0, 23, 8, INK);
      drawBits(host, GRAM_ART, 25, 8, INK);
    } else if (page === 'hunger') {
      drawBits(host, STATUS_LABELS.hunger.rows, STATUS_LABELS.hunger.x, STATUS_LABELS.hunger.y, INK);
      drawHeartsRow(host, s.hunger || 0);
    } else if (page === 'strength') {
      drawBits(host, STATUS_LABELS.strength.rows, STATUS_LABELS.strength.x, STATUS_LABELS.strength.y, INK);
      drawHeartsRow(host, s.strength || 0);
    } else if (page === 'gcells') {
      drawBits(host, STATUS_LABELS.gcells.rows, STATUS_LABELS.gcells.x, STATUS_LABELS.gcells.y, INK);
      var gSlots = gCellMeterSlots(s.dmgz ? s.dmgz.gCells : 0);
      drawBorderedMeter(host, GCELL_METER_TICKS, function (i) { return gSlots.bars[i]; }, gSlots.count);
    } else if (page === 'dp') {
      drawBits(host, STATUS_LABELS.dp.rows, STATUS_LABELS.dp.x, STATUS_LABELS.dp.y, INK);
      var dpMax = s.dpMax || 0;
      var dpBars = dpMax > 0 ? Math.round(((s.dp || 0) / dpMax) * 14) : 0;
      var dpColor = dpBars <= 4 ? '#d64121' : (dpBars <= 9 ? '#e6c820' : '#21d75a');
      drawBorderedMeter(host, [0, 15, 30], dpColor, dpBars);
    } else if (page === 'win') {
      drawBits(host, STATUS_LABELS.win.rows, STATUS_LABELS.win.x, STATUS_LABELS.win.y, INK);
      var wr = Eng ? Eng.winRatio(s) : 0;
      drawNumberRight(host, wr, 22, 8, INK);
      drawBits(host, PERCENT_ART, 24, 8, INK);
    }
  }

  // ---- Long-press C Settings Menu (real hardware: ハイケイ / アカルサ / オンリョウ) ----
  function cancelCHold() {
    if (cHoldTimer) {
      clearTimeout(cHoldTimer);
      cHoldTimer = null;
    }
  }

  function canOpenSettingsFromPlay(host) {
    if (!host || !host.state || host.state.family !== 'dmc-godzilla') return false;
    if ((nowMs() - lastActiveAt) > 250) return false;
    if (typeof document !== 'undefined' && document.getElementById) {
      var dev = document.getElementById('device');
      if (dev && dev.getAttribute && dev.getAttribute('data-model') !== 'dmc-godzilla') return false;
    }
    var s = host.state;
    if ((host.view || 'play') !== 'play') return false;
    if (host.getSel && host.getSel() >= 0) return false;
    if (s.dead || s.stage === 'egg' || eatFx.on || flushFx.on || unfreezeFx.on || swapFx.on) return false;
    if (s.dmgz && s.dmgz.encounter) return false;
    return true;
  }

  function openSettings(host) {
    if (!host || !host.state || host.state.family !== 'dmc-godzilla') return false;
    settingsSub = 'menu';
    settingsSel = 0;
    if (host.setSel) host.setSel(-1);
    lastView = 'settings';
    if (host.setView) host.setView('settings');
    beep(host, 1400, 45);
    return true;
  }

  function startCHold(suppressClick) {
    cancelCHold();
    if (!canOpenSettingsFromPlay(lastHost)) return;
    cHoldTimer = setTimeout(function () {
      cHoldTimer = null;
      if (!canOpenSettingsFromPlay(lastHost)) return;
      if (suppressClick) ignoreNextCClickUntil = nowMs() + 500;
      openSettings(lastHost);
    }, SETTINGS_HOLD_MS);
  }

  function bindLongPressC() {
    if (longPressBound || typeof document === 'undefined') return;
    longPressBound = true;
    var btnC = document.getElementById ? document.getElementById('btn-c') : null;
    if (btnC && btnC.addEventListener) {
      btnC.addEventListener('pointerdown', function () { startCHold(true); });
      btnC.addEventListener('pointerup', cancelCHold);
      btnC.addEventListener('pointercancel', cancelCHold);
      btnC.addEventListener('pointerleave', cancelCHold);
    }
    if (document.addEventListener) {
      document.addEventListener('keydown', function (e) {
        if (!e || e.repeat) return;
        var k = e.key;
        if (k === 'c' || k === 'C' || k === 'Escape') startCHold(false);
        else cancelCHold();
      });
      document.addEventListener('keyup', function (e) {
        var k = e && e.key;
        if (k === 'c' || k === 'C' || k === 'Escape') cancelCHold();
      });
    }
  }

  function drawSettings(host) {
    var ctx = host.ctx;
    var d = dotScale(host);

    // ハイケイ sub-screen: shows the COLOR background directly + right black arrow, zero text (G3.png)
    if (settingsSub === 'bg') {
      clearGlass(host);
      drawBits(host, ARROW_RIGHT, 25, 5, INK);
      return;
    }

    clearGlass(host);

    if (settingsSub === 'menu') {
      // Page 1 (sel 0..2): 3 rows simultaneously at integer dot coordinates (ハイケイ / アカルサ / オンリョウ)
      if (settingsSel < 3) {
        var ys = [0, 6, 11];
        for (var i = 0; i < 3; i++) {
          if (i === settingsSel) drawBits(host, ARROW_RIGHT_SM, 0, ys[i], INK);
          drawBits(host, SETTINGS_ROW_ARTS[SETTINGS_ITEMS[i]], 6, ys[i], INK);
        }
      } else {
        // Page 2 (sel 3): デンゲン
        drawBits(host, ARROW_RIGHT, 0, 1, INK);
        drawDotText(host, 'デンゲン', 7, 1, INK);
      }
      return;
    }

    if (settingsSub === 'bright') {
      drawDotText(host, 'アカルサ', 1, 1, INK);
      for (var b = 0; b < 5; b++) {
        drawPalSprite(host, (b < brightnessLv) ? BRIGHT_519 : BRIGHT_518, BRIGHT_518_519_PAL, 1 + b * 6, 9);
      }
      return;
    }

    // settingsSub === 'sound': オンリョウ header + 3-level speaker icon (2=大, 1=中, 0=オフ), no text
    drawDotText(host, 'オンリョウ', 1, 1, INK);
    var icon = SOUND_ICONS[soundLv] || SOUND_ICONS[2];
    drawBits(host, icon, 12, 9, INK);
  }

  // ---- Food Menu (real hardware: エサ / プロテイン) ----
  function drawFoodMenu(host) {
    // Real device (step_360_shot_1/4, step_83): エサ/プロテイン sits directly on the COLOR background, no white wash
    clearGlass(host);
    drawBits(host, ARROW_RIGHT, 0, foodSel === 0 ? 1 : 9, INK);
    drawDotText(host, 'エサ', 7, 1, INK);
    drawDotText(host, 'プロテイン', 7, 9, INK);
  }

  // ---- Lights / Cold Mode Menu (Bandai p.19-20, nhoko): デンキ / コールド -> コールド / イレカエ ----
  function drawLightMenu(host) {
    clearGlass(host);
    var labels = lightSub === 'cold' ? ['コールド', 'イレカエ'] : ['デンキ', 'コールド'];
    for (var i = 0; i < 2; i++) {
      var y = i === 0 ? 1 : 9;
      if (i === lightSel) drawBits(host, ARROW_RIGHT, 0, y, INK);
      if (labels[i] === 'コールド') {
        // Use the individual kana: the older コールド word bitmap is incomplete.
        var x = 7;
        for (var c = 0; c < labels[i].length; c++) {
          var ch = labels[i].charAt(c);
          var gl = lookupGlyph(ch);
          drawDotText(host, ch, x, y, INK);
          if (gl) x += gl.w + 1;
        }
      } else {
        drawDotText(host, labels[i], 7, y, INK);
      }
    }
  }

  // ---- Quest Menu (real hardware Japanese: ステージ 1..9 / ステージ F) ----
  function stageTagFor(area) {
    if (!area || !area.id) return '1';
    return String(area.id).replace(/^area/i, '').toUpperCase();
  }

  function drawQuestMenu(host) {
    var Da = D(), s = host.state;
    clearGlass(host);
    if (battleSub === 'mode') {
      var mLabels = ['クエスト', 'ツウシン'];
      for (var mi = 0; mi < 2; mi++) {
        var my = mi === 0 ? 1 : 9;
        if (mi === battleModeSel) drawBits(host, ARROW_RIGHT, 0, my, INK);
        drawDotText(host, mLabels[mi], 7, my, INK);
      }
      return;
    }
    var Eng = E();
    var areas = (Eng && Eng.unlockedQuestAreas) ? Eng.unlockedQuestAreas(s) : (Da ? Da.QUEST_AREAS : []);
    if (questSel >= areas.length) questSel = Math.max(0, areas.length - 1);
    var area = areas[questSel];
    if (!area) return;
    // Real device (iB6qfXZjFYc 03:55-03:59, Bandai p.14): single-page stage picker
    // top centered ステージ, bottom centered stage number (1..9, F) with right arrow ->
    var titleW = dotTextWidth('ステージ');
    drawDotText(host, 'ステージ', Math.floor((32 - titleW) / 2), 1, INK);
    var tag = stageTagFor(area);
    var tagArt = DIGITS[tag] || LATIN[tag];
    if (tagArt) {
      var tagW = tagArt[0].length;
      var tagY = DIGITS[tag] ? 9 : 10;
      drawBits(host, tagArt, Math.floor((32 - tagW) / 2), tagY, INK);
    }
    drawBits(host, ARROW_RIGHT, 22, 9, INK);
  }

  // ---- Two-Phase Training (directly over COLOR background, zero dark panels!) ----
  function startTraining(host) {
    var Eng = E();
    if (Eng && Eng.asleepInDark && Eng.asleepInDark(host.state)) {
      host.setView('play');
      return;
    }
    if (!Eng || !Eng.canTrain(host.state)) {
      setPose('refuse', POSE_REFUSE_MS);
      host.setView('play');
      return;
    }
    if (Eng.disturbSleep(host.state) && host.persist) host.persist();
    var waves = [];
    for (var i = 0; i < 5; i++) waves.push(Math.random() < 0.5 ? 0 : 1);
    train = {
      on: true,
      phase: 'p1_intro',
      phaseAt: nowMs(),
      wave: 0,
      waves: waves,
      shotHeight: 0,
      failWeaponX: 0,
      timedOut: false,
      mash: 0,
      p2Won: false,
      gDelta: 0
    };
    host.setView('train');
  }

  function p2FireDuration(won) {
    // Both 4-bar win (iB6qfXZjFYc 02:40-02:42) and <4-bar partial (wcaiWFnHg4M 06:25-06:26) play the 750ms hit burst
    return (won ? TRAIN_P2_FULL_HOLD_MS : 0) + TRAIN_P2_CUT1_MS + TRAIN_P2_CUT2_MS + TRAIN_P2_BURST_MS;
  }

  function tickTraining(host) {
    if (!train.on) return;
    var el = nowMs() - train.phaseAt;
    var Eng = E();

    if (train.phase === 'p1_intro' && el >= 700) {
      train.phase = 'p1_wave';
      train.phaseAt = nowMs();
    } else if (train.phase === 'p1_wave' && el >= 1800) {
      var rFail = Eng.applyTrainPhase1Fail(host.state);
      train.gDelta = rFail.gDelta || -2;
      train.timedOut = true;
      train.phase = 'p1_fail';
      train.phaseAt = nowMs();
      host.persist();
    } else if (train.phase === 'p1_hit' && el >= P1_SHOT_MS + 1000) {
      train.wave++;
      if (train.wave >= 5) {
        train.phase = 'p2_intro';
        train.phaseAt = nowMs();
      } else {
        train.phase = 'p1_wave';
        train.phaseAt = nowMs();
      }
    } else if (train.phase === 'p1_fail' && el >= (train.timedOut ? (TRAIN_P1_BURST_MS + TRAIN_P1_GLOOM_MS) : TRAIN_P1_FAIL_MS)) {
      // Single unified burst + 8-beat fail reaction inside p1_fail; return directly to play keeping TRAIN icon lit
      // (confirmed in yy2CyRgX2zk 06:21-06:25, DyiMr7WvLzc 02:55, MJmjo2MbNQ8 16:07, H5FWQTiehJY 08:30, wcaiWFnHg4M 05:20)
      train.on = false;
      host.setView('play');
      if (host.setSel) host.setSel(SELECTABLE.indexOf('TRAIN'));
    } else if (train.phase === 'p2_intro' && el >= TRAIN_P2_INTRO_MS) {
      train.phase = 'p2_ready';
      train.phaseAt = nowMs();
    } else if (train.phase === 'p2_ready' && el >= TRAIN_P2_READY_MS) {
      train.phase = 'p2_mash';
      train.phaseAt = nowMs();
      train.mash = 0;
    } else if (train.phase === 'p2_mash' && el >= TRAIN_P2_MASH_MS) {
      var segs = Math.min(4, Math.floor(train.mash / 3));
      train.p2Won = segs >= 4;
      var r2 = Eng.applyTrainPhase2(host.state, train.p2Won);
      train.gDelta = r2.gDelta || (train.p2Won ? 4 : 2);
      train.phase = 'p2_fire';
      train.phaseAt = nowMs();
      host.persist();
    } else if (train.phase === 'p2_fire' && el >= p2FireDuration(train.p2Won)) {
      train.phase = 'p2_result';
      train.phaseAt = nowMs();
    } else if (train.phase === 'p2_result' && el >= TRAIN_P2_RESULT_MS) {
      train.on = false;
      host.setView('play');
      if (host.setSel) host.setSel(SELECTABLE.indexOf('TRAIN'));
      if (train.p2Won) setPose('happy', POSE_HAPPY_MS, 'sun');
      // Real device (wcaiWFnHg4M 06:27-06:31): <4-bar partial plays 8-beat idle0/angry + 541/542 reaction
      else setPose('angry', 4000, 'heal');
    }
  }

  function handleTrainPress(host, btn) {
    if (!train.on) return false;
    var Eng = E();
    if (btn === 'C') {
      if (train.phase !== 'p2_fire' && train.phase !== 'p2_result' && train.phase !== 'p1_fail') {
        train.on = false;
        // Humulos & nhoko: entering Training advances encounter opponent index even when canceled
        if (Eng && Eng.advanceEncounterIndex) Eng.advanceEncounterIndex(host.state);
        host.setView('play');
        // Real device (wcaiWFnHg4M 05:20): C cancel returns to home with TRAIN icon still lit
        if (host.setSel) host.setSel(SELECTABLE.indexOf('TRAIN'));
        if (host.persist) host.persist();
        return true;
      }
      return true;
    }
    if (train.phase === 'p1_wave' && (btn === 'A' || btn === 'B')) {
      var chosen = (btn === 'A') ? 0 : 1; // A = High, B = Low
      train.shotHeight = chosen;
      train.timedOut = false;
      var target = train.waves[train.wave];
      if (chosen === target) {
        beep(host, 1500, 45);
        train.phase = 'p1_hit';
        train.phaseAt = nowMs();
      } else {
        beep(host, 360, 120);
        var rFail = Eng.applyTrainPhase1Fail(host.state);
        train.gDelta = rFail.gDelta || -2;
        train.failWeaponX = Math.min(10, Math.floor((Math.max(0, nowMs() - train.phaseAt) / 1800) * 10));
        train.timedOut = false;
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

  var P1_SHOT_MS = 280; // Phase 1 projectile flight before the hit explosion (v350 timing)

  function drawTraining(host) {
    var s = host.state, Eng = E();
    var m = Eng ? Eng.currentMon(s) : null;
    var shot = (m && m.shot) || 'atomic';
    var el = nowMs() - train.phaseAt;
    var beat = host.animTick() % 2;
    clearGlass(host);

    if (train.phase === 'p1_intro') {
      // Real hardware (MJmjo2MbNQ8 15:37-15:40, yy2CyRgX2zk 06:16): monster enters to right half x=16
      var introX = Math.max(16, 30 - Math.floor((el / 600) * 14));
      drawMon(host, s.mon, introX, 0, beat ? 'idle1' : 'idle0', false);
      return;
    }
    if (train.phase === 'p1_wave') {
      // Real hardware (Bandai manual p.13, MJmjo2MbNQ8, yy2CyRgX2zk, wcaiWFnHg4M):
      // Anti-G weapon advances x=0..10 over 1800ms (high y=1, low y=8); monster stands clipped at x=22 (idle0/idle1 at 2 Hz)
      var target = train.waves[train.wave];
      var wx = Math.min(10, Math.floor((Math.max(0, el) / 1800) * 10));
      var wy = target === 0 ? 1 : 8;
      var wId = target === 0 ? 'dmgz_antig_high' : 'dmgz_antig_low';
      drawMon(host, wId, wx, wy, beat ? 'idle1' : 'idle0', false);
      drawMon(host, s.mon, 22, 0, beat ? 'idle1' : 'idle0', false);
      return;
    }
    if (train.phase === 'p1_hit') {
      var sy = train.shotHeight === 0 ? 0 : 7;
      drawMon(host, s.mon, 22, 0, 'attack', false);
      // v355: v351 dropped the Phase 1 projectile. Restore the v350 flight (0-280ms),
      // then the 2-frame local explosion at the target (500ms each).
      if (el < P1_SHOT_MS) {
        var sx = Math.max(4, 15 - Math.floor((el / 280) * 11));
        drawShot(host, shot, sx, sy, false);
      } else if (el < P1_SHOT_MS + 500) {
        // iB6qfXZjFYc 02:29.750-02:30.750: 2-frame local fire explosion at target (500ms each)
        drawPalSprite(host, HIT_SPARK_SM, HIT_STAR_PAL, 6, sy + 2);
      } else {
        drawPalSprite(host, HIT_STAR, HIT_STAR_PAL, 4, sy);
      }
      return;
    }
    if (train.phase === 'p1_fail') {
      // Real hardware (yy2CyRgX2zk 06:16-06:25, DyiMr7WvLzc 02:24.5-02:29.3, manual p.13):
      // - Wrong lane press (timedOut === false): 600ms missed shot -> 750ms full-screen hit burst -> 4000ms (8 beats) idle0/angry + 541/542 at (24,0)
      // - Timeout (timedOut === true): skip missed shot -> 750ms full-screen hit burst -> 4000ms (8 beats) idle0/angry + 541/542 at (24,0)
      var missMs = train.timedOut ? 0 : TRAIN_P1_MISS_SHOT_MS;
      if (!train.timedOut && el < missMs) {
        var tgtY = (train.waves[train.wave] || 0) === 0 ? 1 : 8;
        var tgtX = (typeof train.failWeaponX === 'number') ? train.failWeaponX : 0;
        var missY = train.shotHeight === 0 ? 0 : 7;
        var tgtId = (train.waves[train.wave] || 0) === 0 ? 'dmgz_antig_high' : 'dmgz_antig_low';
        drawMon(host, tgtId, tgtX, tgtY, 'idle0', false);
        drawMon(host, s.mon, 22, 0, 'attack', false);
        drawShot(host, shot, Math.max(0, 15 - Math.floor((el / 550) * 15)), missY, false);
      } else if (el < missMs + TRAIN_P1_BURST_MS) {
        drawFullHitBurst(host, Math.floor(Math.max(0, el - missMs) / 125));
      } else {
        var gElapsed = Math.max(0, el - missMs - TRAIN_P1_BURST_MS);
        var gBeat = Math.floor(gElapsed / (host.ANIM_MS || 500));
        drawMon(host, s.mon, 8, 0, (gBeat % 2 === 1) ? 'angry' : 'idle0', false);
        if (gBeat < 8) drawGloom(host, 24, 0, gBeat);
      }
      return;
    }
    if (train.phase === 'p2_intro') {
      // Real hardware: M.O.G.E.R.A. appears alone on left facing right (sprite already faces right)
      drawMon(host, 'dmgz_mogera', 2, 0, beat ? 'idle1' : 'idle0', false);
      return;
    }
    if (train.phase === 'p2_ready') {
      // Real hardware: red pixel '!' at far left (x=2), monster on right (x=18)
      drawBits(host, RED_BANG, 2, 1, '#e82020');
      drawMon(host, s.mon, 18, 0, 'attack', false);
      return;
    }
    if (train.phase === 'p2_mash') {
      // Real hardware (iB6qfXZjFYc 02:36-02:38.5, MJmjo2MbNQ8 15:51.5-15:55.5, DyiMr7WvLzc 02:43.5-02:45.5):
      // red '!' shows at 0..3 segments and disappears immediately when the 4th segment fills;
      // 1..4 black stepped-trapezoid units stack at x=10 (y=13,9,5,1), monster on right (x=18)
      var segs = Math.min(4, Math.floor(train.mash / 3));
      var rowsY = [13, 9, 5, 1];
      if (segs < 4) drawBits(host, RED_BANG, 2, 1, '#e82020');
      for (var sg = 0; sg < segs; sg++) {
        drawBits(host, CHARGE_UNIT, 10, rowsY[sg], INK);
      }
      drawMon(host, s.mon, 18, 0, (train.mash % 2) ? 'attack' : 'idle1', false);
      return;
    }
    if (train.phase === 'p2_fire') {
      // Real hardware two-cut fire sequence (iB6qfXZjFYc 02:37.5-02:42.625, 03:46.0-03:49.0):
      // 1) Brief 4-bar full hold on win (only the 4-bar gauge and monster; red '!' is already gone)
      // 2) Cut 1 (~900ms): monster alone on right firing double shot (win) or single shot (partial) leftward
      // 3) Cut 2 (~800ms): M.O.G.E.R.A. alone on left facing right as shot(s) fly in from right edge
      // 4) Win impact (750ms = 125ms x 6): full-screen 2-frame inverse hit burst
      var holdMs = train.p2Won ? TRAIN_P2_FULL_HOLD_MS : 0;
      var cut1End = holdMs + TRAIN_P2_CUT1_MS;
      var cut2End = cut1End + TRAIN_P2_CUT2_MS;
      if (train.p2Won && el < holdMs) {
        var fRows = [13, 9, 5, 1];
        for (var fg = 0; fg < 4; fg++) {
          drawBits(host, CHARGE_UNIT, 10, fRows[fg], INK);
        }
        drawMon(host, s.mon, 18, 0, 'attack', false);
        return;
      }
      if (el < cut1End) {
        var t1 = Math.min(1, Math.max(0, el - holdMs) / TRAIN_P2_CUT1_MS);
        var sx1 = Math.round(12 - t1 * 20);
        drawMon(host, s.mon, 16, 0, 'attack', false);
        if (train.p2Won) {
          drawShot(host, shot, sx1, 0, false);
          drawShot(host, shot, sx1, 8, false);
        } else {
          drawShot(host, shot, sx1, 4, false);
        }
      } else if (el < cut2End) {
        var t2 = Math.min(1, Math.max(0, el - cut1End) / TRAIN_P2_CUT2_MS);
        var sx2 = Math.max(6, Math.round(28 - t2 * 22));
        drawMon(host, 'dmgz_mogera', 2, 0, 'idle0', false);
        if (train.p2Won) {
          drawShot(host, shot, sx2, 0, false);
          drawShot(host, shot, sx2, 8, false);
        } else {
          drawShot(host, shot, sx2, 4, false);
        }
      } else {
        // Real hardware: both 4-bar win (iB6qfXZjFYc 02:42.0-02:42.625) and <4-bar partial (wcaiWFnHg4M 06:25-06:26)
        // play the 750ms full-screen 2-frame inverse hit burst (125ms x 6)
        drawFullHitBurst(host, Math.floor((el - cut2End) / 125));
      }
      return;
    }
    if (train.phase === 'p2_result') {
      if (train.p2Won) {
        // Official dmgz_mogera_hurt.png from dmc-godzilla.pack (Spriters Resource 628317)
        drawMon(host, 'dmgz_mogera', 2, 0, 'hurt', false);
      } else {
        // Real hardware (wcaiWFnHg4M 06:26): undamaged M.O.G.E.R.A. stands intact, followed by 8-beat 541/542 reaction
        drawMon(host, 'dmgz_mogera', 2, 0, beat ? 'idle1' : 'idle0', false);
      }
    }
  }

  // ---- Quest Mode & Random Encounter Battle (directly over COLOR bg + WARNING / CLEAR banners) ----
  function startQuestArea(host, areaIdx) {
    var Da = D(), Eng = E();
    if (Eng && Eng.asleepInDark && Eng.asleepInDark(host.state)) {
      host.setView('play');
      return;
    }
    if (!Eng || !Eng.canBattle(host.state)) {
      setPose('refuse', POSE_REFUSE_MS);
      host.setView('play');
      return;
    }
    var uAreas = (Eng && Eng.unlockedQuestAreas) ? Eng.unlockedQuestAreas(host.state) : Da.QUEST_AREAS;
    var area = uAreas[areaIdx] || uAreas[0] || Da.QUEST_AREAS[0];
    var realIdx = Da.QUEST_AREAS.indexOf(area);
    if (realIdx >= 0) areaIdx = realIdx;
    battle = {
      on: true,
      isLink: false,
      isEncounter: false,
      areaIdx: areaIdx,
      roundIdx: 0,
      phase: 'cutin_foe',
      phaseAt: nowMs(),
      foe: area.rounds[0],
      result: null,
      clashIdx: 0,
      unlockMsg: null
    };
    host.setView('battle');
  }


  // Intro & attack presentation, JP Godzilla 70th (iB6qfXZjFYc) and standard DMC link (XVxYI_acd4U).
  // Quest intro: (boss WARNING) -> foe cut-in (slide left) -> foe stand -> self cut-in (slide right) -> self stand -> BATTLE -> clash.
  // Quest attack: shooter alone, then target alone, then full-screen burst on a hit or crouch dodge on a miss.
  // Link: each device shows only its own monster.
  var BATTLE_WARN_MS = 2800;    // Boss WARNING banner ~2.5-3.0s (iB6qfXZjFYc 05:08.25-05:11.25)
  var BATTLE_CUTIN_MS = 950;    // 32x16 cut-in slide-in + hold
  var BATTLE_CUTIN_SLIDE_MS = 350;
  var BATTLE_INTRO_MS = 1300;     // Standing monster showcase ~1.2-1.5s
  var BATTLE_BANNER_MS = 1000;    // Full-screen BATTLE banner ~1.0s
  var BATTLE_ROUND_END_MS = 3000; // Win/lose celebration: 6 beats x 500ms (iB6qfXZjFYc 04:35-04:37.75, XVxYI_acd4U)
  var BATTLE_CLEAR_MS = 3000;     // Stage CLEAR banner: 6 beats x 500ms (uWH2Bx1oDgk 1674.28s-1677.30s, MJmjo2MbNQ8 1444.64s+)

  var ATK_SHOOT_MS = 650;       // Shooter cut ~0.5-0.75s (iB6qfXZjFYc)
  var ATK_TARGET_MS = 700;      // Target cut ~0.5-0.75s (shoot+target = 1.35s)
  var ATK_BURST_MS = 1000;      // 125ms x 8
  var ATK_MISS_FLY_MS = 650;    // Miss projectile stops before target & disappears
  var ATK_DODGE_MS = 850;       // Dodge pose ~0.75-1.0s (iB6qfXZjFYc 04:06-04:09)

  function isBossBattle(b) {
    if (!b) return false;
    if (b.isEncounter) return true;
    var Da = D();
    var area = (Da && b.areaIdx >= 0) ? Da.QUEST_AREAS[b.areaIdx] : null;
    return !!(area && b.roundIdx === area.rounds.length - 1);
  }

  function clashRound(b) {
    if (!b || !b.result || !b.result.rounds || !b.result.rounds.length) return null;
    return b.result.rounds[Math.min(b.clashIdx, b.result.rounds.length - 1)];
  }

  function isMissRound(b, rd) {
    if (b && b.showMiss) return true;
    if (rd && typeof rd.hit === 'boolean' && !rd.bothHit) return !rd.hit;
    return false;
  }

  function isPlayerShooter(b, rd) {
    if (b && b.showMiss) return b.showMiss !== 'foe';
    if (rd && rd.attacker) return rd.attacker === 'player';
    return rd ? !!rd.playerHit : true;
  }

  function clashDuration(b) {
    var rd = clashRound(b);
    if (isMissRound(b, rd)) return ATK_SHOOT_MS + ATK_MISS_FLY_MS + ATK_DODGE_MS;
    if (rd && rd.bothHit) return ATK_SHOOT_MS + ATK_BURST_MS + ATK_TARGET_MS + ATK_BURST_MS;
    if (b && b.isLink && rd && rd.doubleShot) {
      // Bandai p.18 Turn 4:
      // - Win: own double-shot + burst -> incoming shot -> player dodge (idle1 facing away)
      // - Loss: own shot (misses on foe side) -> incoming double-shot -> hit burst
      return rd.playerHit
        ? (ATK_SHOOT_MS + ATK_BURST_MS + ATK_MISS_FLY_MS + ATK_DODGE_MS)
        : (ATK_SHOOT_MS + ATK_TARGET_MS + ATK_BURST_MS);
    }
    return ATK_SHOOT_MS + ATK_TARGET_MS + ATK_BURST_MS;
  }

  function drawAttackShots(host, shot, x, dbl, flip) {
    if (dbl) {
      drawShot(host, shot, x, 0, flip);
      drawShot(host, shot, x, 8, flip);
    } else {
      drawShot(host, shot, x, 4, flip);
    }
  }

  function drawClash(host, el, selfMon, foeMon) {
    var s = host.state;
    var rd = clashRound(battle);
    var selfShot = (selfMon && selfMon.shot) || 'atomic';
    var foeShot = (foeMon && foeMon.shot) || 'blast';
    var pHit = rd ? rd.playerHit : true;
    var bothHit = !!(rd && rd.bothHit);
    var dbl = !!(rd && rd.doubleShot);
    var foeId = foeMon ? foeMon.id : null;

    function burstAt(start) {
      drawFullHitBurst(host, Math.floor((el - start) / 125));
    }

    // Miss / dodge cut: scheduled by engine rounds (hit === false) or explicit battle.showMiss.
    // Shot stops before target and disappears; target holds crouched dodge pose (no burst, no MISS text).
    if (isMissRound(battle, rd)) {
      var missSelfShoots = isPlayerShooter(battle, rd);
      if (el < ATK_SHOOT_MS) {
        var mf = Math.min(1, el / ATK_SHOOT_MS);
        if (missSelfShoots) {
          drawMon(host, s.mon, 16, 0, 'attack', false);
          drawAttackShots(host, selfShot, Math.round(12 - mf * 20), false, false);
        } else if (foeId) {
          drawMon(host, foeId, 0, 0, 'attack', true);
          drawAttackShots(host, foeShot, Math.round(8 + mf * 24), false, true);
        }
        return;
      }
      var mel = el - ATK_SHOOT_MS;
      if (mel < ATK_MISS_FLY_MS) {
        var mt = mel / ATK_MISS_FLY_MS;
        if (missSelfShoots) {
          if (foeId) drawMon(host, foeId, 0, 0, 'idle1', true);
          drawAttackShots(host, selfShot, Math.round(28 - mt * 8), false, false);
        } else {
          drawMon(host, s.mon, 16, 0, 'idle1', false);
          drawAttackShots(host, foeShot, Math.round(-4 + mt * 8), false, true);
        }
      } else if (missSelfShoots) {
        // Real hardware (Bandai manual p.15/18, iB6qfXZjFYc 04:08.75): dodger uses idle1 facing AWAY from shooter
        if (foeId) drawMon(host, foeId, 0, 0, 'idle1', false);
      } else {
        drawMon(host, s.mon, 16, 0, 'idle1', true);
      }
      return;
    }

    if (battle.isLink && bothHit) {
      // Rounds 1-3: own monster fires, burst, then incoming shot, burst.
      if (el < ATK_SHOOT_MS) {
        var lf = Math.min(1, el / ATK_SHOOT_MS);
        drawMon(host, s.mon, 16, 0, 'attack', false);
        drawAttackShots(host, selfShot, Math.round(12 - lf * 20), false, false);
        return;
      }
      if (el < ATK_SHOOT_MS + ATK_BURST_MS) {
        burstAt(ATK_SHOOT_MS);
        return;
      }
      var lin = el - ATK_SHOOT_MS - ATK_BURST_MS;
      if (lin < ATK_TARGET_MS) {
        var ltf = Math.min(1, lin / ATK_TARGET_MS);
        drawMon(host, s.mon, 16, 0, 'idle1', false);
        drawAttackShots(host, foeShot, Math.round(-8 + ltf * 16), false, true);
        return;
      }
      burstAt(ATK_SHOOT_MS + ATK_BURST_MS + ATK_TARGET_MS);
      return;
    }

    if (battle.isLink && dbl) {
      if (pHit) {
        // Bandai p.18 Turn 4 win: own double-shot + burst, then opponent shot dodged by player (idle1 facing right)
        if (el < ATK_SHOOT_MS) {
          var df = Math.min(1, el / ATK_SHOOT_MS);
          drawMon(host, s.mon, 16, 0, 'attack', false);
          drawAttackShots(host, selfShot, Math.round(12 - df * 20), true, false);
          return;
        }
        if (el < ATK_SHOOT_MS + ATK_BURST_MS) {
          burstAt(ATK_SHOOT_MS);
          return;
        }
        var dMissEl = el - ATK_SHOOT_MS - ATK_BURST_MS;
        if (dMissEl < ATK_MISS_FLY_MS) {
          var dmt = dMissEl / ATK_MISS_FLY_MS;
          drawMon(host, s.mon, 16, 0, 'idle1', false);
          drawAttackShots(host, foeShot, Math.round(-4 + dmt * 8), false, true);
        } else {
          drawMon(host, s.mon, 16, 0, 'idle1', true);
        }
        return;
      }
      // Bandai p.18 Turn 4 loss: own shot (no burst), then opponent double-shot lands + burst
      if (el < ATK_SHOOT_MS) {
        var dlf = Math.min(1, el / ATK_SHOOT_MS);
        drawMon(host, s.mon, 16, 0, 'attack', false);
        drawAttackShots(host, selfShot, Math.round(12 - dlf * 20), false, false);
        return;
      }
      var dInEl = el - ATK_SHOOT_MS;
      if (dInEl < ATK_TARGET_MS) {
        var dtf = Math.min(1, dInEl / ATK_TARGET_MS);
        drawMon(host, s.mon, 16, 0, 'idle1', false);
        drawAttackShots(host, foeShot, Math.round(-8 + dtf * 16), true, true);
        return;
      }
      burstAt(ATK_SHOOT_MS + ATK_TARGET_MS);
      return;
    }

    // Quest / encounter: two cuts, single shot. Hit goes straight to the burst.
    var selfShoots = isPlayerShooter(battle, rd);
    if (el < ATK_SHOOT_MS) {
      var sf = Math.min(1, el / ATK_SHOOT_MS);
      if (selfShoots) {
        drawMon(host, s.mon, 16, 0, 'attack', false);
        drawAttackShots(host, selfShot, Math.round(12 - sf * 20), dbl, false);
      } else if (foeId) {
        drawMon(host, foeId, 0, 0, 'attack', true);
        drawAttackShots(host, foeShot, Math.round(8 + sf * 24), dbl, true);
      }
      return;
    }
    var tel = el - ATK_SHOOT_MS;
    if (tel < ATK_TARGET_MS) {
      var tf = Math.min(1, tel / ATK_TARGET_MS);
      if (selfShoots) {
        if (foeId) drawMon(host, foeId, 0, 0, 'idle1', true);
        drawAttackShots(host, selfShot, Math.round(28 - tf * 12), dbl, false);
      } else {
        drawMon(host, s.mon, 16, 0, 'idle1', false);
        drawAttackShots(host, foeShot, Math.round(-8 + tf * 16), dbl, true);
      }
      return;
    }
    burstAt(ATK_SHOOT_MS + ATK_TARGET_MS);
  }

  function drawFullHitBurst(host, frameIdx) {
    if ((frameIdx & 1) === 0) drawPalSprite(host, HIT_BURST_A, HIT_BURST_A_PAL, 0, 0);
    else drawPalSprite(host, HIT_BURST_B, HIT_BURST_B_PAL, 0, 0);
  }

  // Standard DMC Ver.1 opponents available in standalone Link Battle (all verified in DmgzData.MONSTERS)
  var LINK_OPPONENTS = [
    { mon: 'dmgz_agumon', vsStandardDmc: true },
    { mon: 'dmgz_greymon', vsStandardDmc: true },
    { mon: 'dmgz_raremon', vsStandardDmc: true },
    { mon: 'dmgz_metalgreymon_va', vsStandardDmc: true },
    { mon: 'dmgz_wargreymon', vsStandardDmc: true }
  ];

  function startLinkBattle(host, opts) {
    var s = host.state, Da = D(), Eng = E();
    if (Eng && Eng.asleepInDark && Eng.asleepInDark(s)) {
      host.setView('play');
      return false;
    }
    if (!Eng || !Eng.canBattle(s)) {
      setPose('refuse', POSE_REFUSE_MS);
      host.setView('play');
      return false;
    }
    opts = opts || {};
    var pickIdx = ((s.dmgz && s.dmgz.linkBattles) || 0) % LINK_OPPONENTS.length;
    var pick = opts.foe ? { mon: opts.foe, vsStandardDmc: !!opts.vsStandardDmc } : LINK_OPPONENTS[pickIdx];
    var foeMon = (Da && Da.monster(pick.mon)) || (Da && Da.monster('dmgz_agumon'));
    battle = {
      on: true,
      isLink: true,
      isEncounter: false,
      vsStandardDmc: !!pick.vsStandardDmc,
      areaIdx: -1,
      roundIdx: 0,
      phase: 'link_wait',
      phaseAt: nowMs(),
      foe: { mon: foeMon ? foeMon.id : 'dmgz_agumon', attr: foeMon ? foeMon.attr : 'Vaccine', power: foeMon ? foeMon.power : 30 },
      result: null,
      clashIdx: 0,
      unlockMsg: null
    };
    host.setView('battle');
    return true;
  }

  function startEncounterBattle(host) {
    var s = host.state, Da = D(), Eng = E();
    if (!s.dmgz || !s.dmgz.encounter || !Eng.canBattle(s)) return false;
    var foeMon = Da.monster(s.dmgz.encounter.foe) || Da.monster('dmgz_godzilla_1954');
    // Real hardware (Bandai manual p.24, MJmjo2MbNQ8 1770.61s-1776.12s):
    // Accepting a Random Encounter goes straight to foe cut-in -> foe stand -> self cut-in -> self stand -> BATTLE (no WARNING)
    battle = {
      on: true,
      isLink: false,
      isEncounter: true,
      areaIdx: -1,
      roundIdx: 0,
      phase: 'cutin_foe',
      phaseAt: nowMs(),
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

    if (battle.phase === 'link_ok' && el >= 800) {
      battle.result = Eng.resolveLinkBattle(host.state, battle.foe, {
        vsStandardDmc: !!battle.vsStandardDmc
      });
      if (!battle.result || !battle.result.ok) {
        battle.phase = 'link_retry';
        battle.phaseAt = nowMs();
        return;
      }
      battle.clashIdx = 0;
      battle.phase = 'clash';
      battle.phaseAt = nowMs();
      host.persist();
      return;
    } else if (battle.phase === 'link_retry' && el >= 1100) {
      battle.on = false;
      host.setView('play');
      host.setSel(-1);
      return;
    } else if (battle.phase === 'warn' && el >= BATTLE_WARN_MS) {
      battle.phase = 'cutin_foe';
      battle.phaseAt = nowMs();
    } else if (battle.phase === 'cutin_foe' && el >= BATTLE_CUTIN_MS) {
      battle.phase = 'intro_foe';
      battle.phaseAt = nowMs();
    } else if (battle.phase === 'intro_foe' && el >= BATTLE_INTRO_MS) {
      battle.phase = 'cutin_self';
      battle.phaseAt = nowMs();
    } else if (battle.phase === 'cutin_self' && el >= BATTLE_CUTIN_MS) {
      battle.phase = 'intro_self';
      battle.phaseAt = nowMs();
    } else if (battle.phase === 'intro_self' && el >= BATTLE_INTRO_MS) {
      battle.phase = 'battle_banner';
      battle.phaseAt = nowMs();
    } else if (battle.phase === 'battle_banner' && el >= BATTLE_BANNER_MS) {
      if (host.state && host.state.dead) {
        battle.on = false;
        lastView = 'dying';
        if (host.setSel) host.setSel(-1);
        host.setView('dying');
        host.persist();
        return;
      }
      if (!battle.isEncounter && !battle.isLink && host.state && host.state.injured) {
        battle.on = false;
        lastView = 'play';
        if (host.setSel) host.setSel(-1);
        host.setView('play');
        host.persist();
        return;
      }
      battle.result = Eng.resolveBattle(host.state, battle.foe, {
        isEncounter: battle.isEncounter,
        chargeCost: battle.isEncounter ? true : (battle.roundIdx === 0)
      });
      battle.clashIdx = 0;
      battle.phase = 'clash';
      battle.phaseAt = nowMs();
      host.persist();
    } else if (battle.phase === 'clash' && el >= clashDuration(battle)) {
      battle.clashIdx++;
      if (!battle.result || battle.clashIdx >= battle.result.rounds.length) {
        battle.phase = 'round_end';
        battle.phaseAt = nowMs();
      } else {
        battle.phaseAt = nowMs();
      }
    } else if (battle.phase === 'round_end' && el >= BATTLE_ROUND_END_MS) {
      var won = !!(battle.result && battle.result.won);
      var bs = host.state;
      // Death during battle (e.g. 15th injury in form): enter dying flow immediately; never continue Quest or clear Area.
      if (bs && bs.dead) {
        battle.on = false;
        lastView = 'dying';
        if (host.setSel) host.setSel(-1);
        host.setView('dying');
        host.persist();
        return;
      }
      // Injury during a Quest round: end Quest immediately (injured monsters cannot battle; never grant Area Clear).
      if (!battle.isEncounter && !battle.isLink && bs && bs.injured) {
        battle.on = false;
        lastView = 'play';
        if (host.setSel) host.setSel(-1);
        host.setView('play');
        host.persist();
        return;
      }
      if (!battle.isEncounter && !battle.isLink && won) {
        var area = Da.QUEST_AREAS[battle.areaIdx];
        if (area && battle.roundIdx + 1 < area.rounds.length) {
          battle.roundIdx++;
          battle.foe = area.rounds[battle.roundIdx];
          battle.result = null;
          // Show yellow/black WARNING banner before Stage Boss (final round of the area)
          battle.phase = (battle.roundIdx === area.rounds.length - 1) ? 'warn' : 'cutin_foe';
          battle.phaseAt = nowMs();
          return;
        }
        if (area) {
          var cr = Eng.completeQuestArea(host.state, area.id);
          battle.unlockMsg = cr.unlocked || null;
          battle.phase = 'area_clear';
          battle.phaseAt = nowMs();
          host.persist();
          return;
        }
      }
      // Real device (XVxYI_acd4U 00:36.5-00:40.5): after 3000ms round_end return directly to play
      // with no duplicate post-battle setPose (if injured, drawPlay enters injured idle naturally).
      battle.on = false;
      lastView = 'play';
      host.setView('play');
    } else if (battle.phase === 'area_clear' && el >= BATTLE_CLEAR_MS) {
      // Real device (uWH2Bx1oDgk 1674.28s-1677.30s, MJmjo2MbNQ8 1444.64s+, iB6qfXZjFYc 05:39-05:44):
      // ~3.0s (6 beats) CLEAR banner, then straight to home screen keeping BATTLE icon lit
      battle.on = false;
      lastView = 'play';
      host.setView('play');
    }
  }

  function handleBattlePress(host, btn) {
    if (!battle.on) return false;
    if (battle.phase === 'link_wait') {
      if (btn === 'C') {
        battle.on = false;
        battleSub = 'mode';
        lastView = 'battleMenu';
        host.setView('battleMenu');
        return true;
      }
      if (btn === 'A' || btn === 'B') {
        var Eng = E();
        battle.phase = (Eng && Eng.canBattle(host.state)) ? 'link_ok' : 'link_retry';
        battle.phaseAt = nowMs();
        beep(host, battle.phase === 'link_ok' ? 1400 : 600, 50);
        return true;
      }
      return true;
    }
    // Bandai manual p.14/16: in Quest mode, pressing C at/before the Battle Start screen of any round
    // (warn / cutin_foe / intro_foe / cutin_self / intro_self / battle_banner — round 0 cancels before DP cost)
    // or on the post-battle win/loss screen (round_end) cancels Quest and returns to the home screen,
    // EXCEPT on the Stage Boss victory screen (where C cannot cancel).
    if (!battle.isLink && !battle.isEncounter && btn === 'C') {
      var ph = battle.phase;
      var canCancelPre = (ph === 'warn' || ph === 'cutin_foe' || ph === 'intro_foe' ||
                          ph === 'cutin_self' || ph === 'intro_self' || ph === 'battle_banner');
      var canCancelEnd = false;
      if (ph === 'round_end') {
        var Da = D();
        var area = (Da && Da.QUEST_AREAS) ? Da.QUEST_AREAS[battle.areaIdx] : null;
        var isBossRound = !!(area && battle.roundIdx >= area.rounds.length - 1);
        var won = !!(battle.result && battle.result.won);
        canCancelEnd = !(isBossRound && won);
      }
      if (canCancelPre || canCancelEnd) {
        battle.on = false;
        var targetView = (host.state && host.state.dead) ? 'dying' : 'play';
        lastView = targetView;
        if (host.setSel) host.setSel(-1);
        host.setView(targetView);
        return true;
      }
    }
    return true;
  }

  function drawWarningBanner(host) {
    var beat = host.animTick() % 2;
    drawPalSprite(host, beat ? WARNING_126 : WARNING_125, beat ? WARNING_126_PAL : WARNING_125_PAL, 0, 0);
  }

  function drawClearBanner(host) {
    var beat = host.animTick() % 2;
    drawPalSprite(host, CLEAR_127, beat ? CLEAR_128_PAL : CLEAR_127_PAL, 0, 0);
  }

  function drawBattle(host) {
    var s = host.state, Da = D(), Eng = E();
    var ctx = host.ctx, d = dotScale(host);
    var el = nowMs() - battle.phaseAt;
    var beat = host.animTick() % 2;
    var selfMon = Eng ? Eng.currentMon(s) : null;
    var foeMon = battle.foe ? Da.monster(battle.foe.mon) : null;
    clearGlass(host);

    if (battle.phase === 'link_wait') {
      drawPalSprite(host, LINK_BATTLE_BANNER, LINK_BATTLE_BANNER_PAL, 0, 0);
      return;
    }
    if (battle.phase === 'link_ok') {
      drawDotText(host, 'OK!', 10, 5, INK);
      return;
    }
    if (battle.phase === 'link_retry') {
      drawDotText(host, 'リトライ', 4, 5, INK);
      return;
    }
    if (battle.phase === 'warn') {
      drawWarningBanner(host);
      return;
    }
    if (battle.phase === 'cutin_foe') {
      // iB6qfXZjFYc 03:59.8-04:00.5 (blue normal) & 05:11.50-05:12.25 (red boss):
      // enemy 32x16 cut-in slides in from left (-32 -> 0).
      var foeSlide = Math.min(1, Math.max(0, el) / BATTLE_CUTIN_SLIDE_MS);
      var foeCutCol = Math.round(-32 * (1 - foeSlide));
      ctx.fillStyle = isBossBattle(battle) ? '#d82028' : '#2488e8';
      ctx.fillRect(host.fx(0), host.fy(0), 32 * d, 16 * d);
      if (foeMon) drawCutin(host, foeMon.id, true, foeCutCol);
      return;
    }
    if (battle.phase === 'intro_foe') {
      // Enemy standing showcase on left (~1.2-1.5s)
      if (foeMon) drawMon(host, foeMon.id, 0, 0, beat ? 'idle1' : 'idle0', true);
      return;
    }
    if (battle.phase === 'cutin_self') {
      // iB6qfXZjFYc 04:02.0-04:02.6: self 32x16 cut-in on red field, slides in from right (+32 -> 0).
      var selfSlide = Math.min(1, Math.max(0, el) / BATTLE_CUTIN_SLIDE_MS);
      var selfCutCol = Math.round(32 * (1 - selfSlide));
      ctx.fillStyle = '#d82028';
      ctx.fillRect(host.fx(0), host.fy(0), 32 * d, 16 * d);
      drawCutin(host, s.mon, false, selfCutCol);
      return;
    }
    if (battle.phase === 'intro_self') {
      // Player standing showcase on right (~1.2-1.5s)
      drawMon(host, s.mon, 16, 0, beat ? 'idle1' : 'idle0', false);
      return;
    }
    if (battle.phase === 'battle_banner') {
      // Full-screen green BATTLE banner with red/orange borders (~1.0s)
      drawPalSprite(host, LINK_BATTLE_BANNER, LINK_BATTLE_BANNER_PAL, 0, 0);
      return;
    }
    if (battle.phase === 'clash' && battle.result) {
      drawClash(host, el, selfMon, foeMon);
      return;
    }
    if (battle.phase === 'round_end' && battle.result) {
      // 6 beats x 500ms = 3000ms from battle.phaseAt:
      // Win: idle0 <-> happy + 4-corner official DMC 540 sun (iB6qfXZjFYc 04:35-04:37.75)
      // Lose: idle0 <-> hurt + 4-corner official DMC 544 light skull (XVxYI_acd4U 00:36.5-00:39.5)
      var endBeat = Math.floor(Math.max(0, el) / (host.ANIM_MS || 500));
      var showReact = (endBeat % 2) === 1;
      var won = battle.result.won;
      if (won) {
        drawMon(host, s.mon, 8, 0, showReact ? 'happy' : 'idle0', false);
        if (showReact) drawFourCornerSuns(host);
      } else {
        drawMon(host, s.mon, 8, 0, showReact ? 'hurt' : 'idle0', false);
        if (showReact) drawFourCornerSkulls(host);
      }
      return;
    }
    if (battle.phase === 'area_clear') {
      drawClearBanner(host);
    }
  }

  function isDmgzHatchId(id) {
    return id === 'dmgz_egg' || id === 'dmgz_frag';
  }

  function clearHatchFx() {
    hatchFx.active = false;
    hatchFx.evoRef = null;
    hatchFx.from = '';
    hatchFx.to = '';
    hatchFx.t = 0;
    hatchFx.lastSharedT = -1;
  }

  // Shared js/ui.js evoIsHatch() only recognizes ids starting with 'egg_', so it ends
  // dmgz_egg / dmgz_frag at evoFx.t > 8 (9 beats) instead of HATCH_END_T = 12 (13 beats).
  // Keep a device-local 0..12 hatch beat counter synced to host.evoFx.t, holding host.evoFx.t
  // at 7 after beats 8..11 so shared js/ui.js stays in 'evo' (buttons locked) and naturally
  // exits to 'play' on 8->9 right after beat 12 finishes (exact 13 x 500ms = 6500ms).
  function syncHatchFx(host, allowHold) {
    var v = host && (host.view || 'play');
    var ef = host && host.evoFx;
    if (v !== 'evo' || !ef || !isDmgzHatchId(ef.from)) {
      if (hatchFx.active) clearHatchFx();
      return null;
    }
    var sharedT = typeof ef.t === 'number' ? ef.t : 0;
    if (!hatchFx.active || hatchFx.evoRef !== ef || hatchFx.from !== ef.from || hatchFx.to !== ef.to || sharedT < hatchFx.lastSharedT) {
      hatchFx.active = true;
      hatchFx.evoRef = ef;
      hatchFx.from = ef.from;
      hatchFx.to = ef.to;
      hatchFx.t = sharedT;
      hatchFx.lastSharedT = sharedT;
    } else if (sharedT > 8) {
      hatchFx.t = sharedT;
      hatchFx.lastSharedT = sharedT;
    } else if (sharedT > hatchFx.lastSharedT) {
      hatchFx.t += (sharedT - hatchFx.lastSharedT);
      hatchFx.lastSharedT = sharedT;
    }
    if (allowHold && hatchFx.t >= 8 && hatchFx.t < HATCH_END_T && ef.t >= 8) {
      ef.t = 7;
      hatchFx.lastSharedT = 7;
    }
    return hatchFx.t;
  }

  function hatchPhase(t) {
    if (t < 2) return 'rock';
    if (t < 8) return 'shake';
    if (t < 11) return 'split';
    return 'baby';
  }

  function hatchShakeDots() {
    return (Math.floor(nowMs() / 90) % 2) ? 1 : -1;
  }

  // Read-only port of js/ui.js drawDm20HatchSplit / drawHatchSplit algorithm:
  // composites official dmgz_egg / dmgz_frag idle0 + newborn idle0 into bottom shell cup
  // + two flying top-shell pieces split on dot row 10 (no custom art or non-official colors).
  function hatchBabyLift(toId, toEnt, cut) {
    var key = String(toId || '') + ':' + cut;
    if (typeof hatchLiftCache[key] === 'number') return hatchLiftCache[key];
    var lift = 0;
    if (toEnt && toEnt.canvas && toEnt.canvas.getContext) {
      try {
        var c2 = toEnt.canvas.getContext('2d');
        if (c2 && c2.getImageData) {
          var w = toEnt.w || toEnt.canvas.width || 16;
          var h = toEnt.h || toEnt.canvas.height || 16;
          var bd = c2.getImageData(0, 0, w, h).data;
          var top = -1, bot = -1, y, x;
          for (y = 0; y < h; y++) {
            for (x = 0; x < w; x++) {
              if (bd[(y * w + x) * 4 + 3] >= 20) {
                if (top < 0) top = y;
                bot = y;
                break;
              }
            }
          }
          if (top >= cut) lift = Math.max(0, bot - cut);
        }
      } catch (e) {}
    }
    hatchLiftCache[key] = lift;
    return lift;
  }

  function drawHatchSplit(host, fromId, toId) {
    var ctx = host.ctx, Sp = S(), d = dotScale(host);
    if (!ctx || !Sp) return;
    var x = host.fx(8), y = host.fy(0);
    var fromEnt = Sp.lookup(fromId, 'idle0');
    var toEnt = Sp.lookup(toId, 'idle0');
    if (!fromEnt || !fromEnt.canvas) {
      drawMon(host, toId, 8, 0, 'idle0', false);
      return;
    }
    var w = fromEnt.w || fromEnt.canvas.width || 16;
    var h = fromEnt.h || fromEnt.canvas.height || 16;
    var cut = Math.round(h * 10 / 16); // shell splits on dot row 10
    var half = Math.round(w / 2);
    var lift = hatchBabyLift(toId, toEnt, cut);
    var dw = Math.round(w * d);
    var dh = Math.round(h * d);
    var cutDst = Math.round(cut * d);
    var halfDst = Math.round(half * d);
    var fly = Math.round(4 * d);

    ctx.save();
    if (ctx.beginPath && ctx.rect && ctx.clip) {
      ctx.beginPath();
      ctx.rect(host.fx(0), host.fy(0), Math.round(32 * d), Math.round(16 * d));
      ctx.clip();
    }
    ctx.imageSmoothingEnabled = false;
    drawMon(host, toId, 8, -lift, 'idle0', false);
    ctx.drawImage(fromEnt.canvas, 0, cut, w, h - cut, x, y + cutDst, dw, dh - cutDst);
    ctx.drawImage(fromEnt.canvas, 0, 0, half, cut, x - fly, y - fly, halfDst, cutDst);
    ctx.drawImage(fromEnt.canvas, half, 0, w - half, cut, x + halfDst + fly, y - fly, dw - halfDst, cutDst);
    ctx.restore();
  }

  function drawEvo(host) {
    var s = host.state, Sp = S();
    if (Sp && !Sp.isLoaded()) Sp.load();
    clearGlass(host);
    var ef = host.evoFx || { t: 0, from: s.mon, to: s.mon };
    var fromId = ef.from || s.mon;
    var toId = ef.to || s.mon;
    var isHatch = isDmgzHatchId(fromId);
    var idleFr = (host.animTick() % 2) ? 'idle1' : 'idle0';

    if (isHatch) {
      // DM1997-exact 13-beat (6500ms) hatch sequence using Godzilla's official egg/frag sprites:
      // t 0-1 (1000ms): rock (idle0/idle1 at x=8)
      // t 2-7 (3000ms): shake (idle0 at x=8 +/- 1 dot every 90ms)
      // t 8-10 (1500ms): split (official dmgz_egg / dmgz_frag split composite)
      // t 11-12 (1000ms): baby (newborn idle0/idle1 at x=8)
      var ht = syncHatchFx(host, false);
      var tH = (ht !== null) ? ht : (ef.t || 0);
      var ph = hatchPhase(tH);
      if (ph === 'rock') {
        drawMon(host, fromId, 8, 0, idleFr, false);
      } else if (ph === 'shake') {
        drawMon(host, fromId, 8 + hatchShakeDots(), 0, 'idle0', false);
      } else if (ph === 'split') {
        drawHatchSplit(host, fromId, toId);
      } else {
        drawMon(host, toId, 8, 0, idleFr, false);
      }
      return;
    }

    // DM1997-exact 9-beat (4500ms) evolution sequence:
    // t 0,2,4: old form idle0; t 1,3,5: new form idle0; t 6-8: new form idle0/idle1 (no sun/happy/attack)
    var t = ef.t || 0;
    if (t < 6) {
      drawMon(host, (t % 2) ? toId : fromId, 8, 0, 'idle0', false);
    } else {
      drawMon(host, toId, 8, 0, idleFr, false);
    }
  }

  function drawDying(host) {
    var s = host.state, Sp = S();
    if (Sp && !Sp.isLoaded()) Sp.load();
    clearGlass(host);
    var beat = host.animTick() % 2;
    if (!beat) drawMon(host, s.mon, 8, 0, 'hurt', false);
    host.blitItem('skull', host.fx(24), host.fy(0), host.ITEM);
  }

  // ---- Main Draw Dispatch ----
  function draw(host) {
    if (!host || !host.state) return;
    lastHost = host;
    lastView = host.view || 'play';
    lastActiveAt = nowMs();
    bindLongPressC();
    reconcileSoundWithHost(host, false);
    var wasOffInSettings = poweredOff && host.view === 'settings';
    callAlarmStep(host);
    poopWakeStep(host);
    if (host.view === 'evo' && poweredOff) {
      poweredOff = false;
      settingsSub = 'menu';
      settingsSel = 0;
    }
    if (poweredOff && host.ctx) {
      host.ctx.fillStyle = '#000000';
      host.ctx.fillRect(0, 0, host.LCD_W, host.LCD_H);
      return;
    }
    var v = (wasOffInSettings && !poweredOff) ? (host.state.dead ? 'grave' : 'play') : (host.view || 'play');
    if (v === 'evo') drawEvo(host);
    else if (v === 'dying') drawDying(host);
    else if (v === 'train' && train.on) drawTraining(host);
    else if (v === 'battle' && battle.on) drawBattle(host);
    else if (v === 'clock') drawClock(host);
    else if (v === 'status') drawStatus(host);
    else if (v === 'settings') drawSettings(host);
    else if (v === 'food') drawFoodMenu(host);
    else if (v === 'lightMenu') drawLightMenu(host);
    else if (v === 'battleMenu') drawQuestMenu(host);
    else drawPlay(host);
    syncBrightnessDom();
  }

  // ---- Input Handlers (A / B / C / Chords) ----
  function wakeFromPowerOff(host) {
    poweredOff = false;
    settingsSub = 'menu';
    settingsSel = 0;
    if (host.setSel) host.setSel(-1);
    if (host.setView) host.setView('play');
    beep(host, 1200, 45);
    return true;
  }

  function pressA(host) {
    var s = host.state, v = host.view || 'play', Eng = E();
    cancelCHold();
    if (!s) return true;
    if (poweredOff) return wakeFromPowerOff(host);
    if (v === 'evo' || v === 'dying') return true;
    if (v === 'train' && train.on) return handleTrainPress(host, 'A');
    if (v === 'battle' && battle.on) return handleBattlePress(host, 'A');
    if (eatFx.on || flushFx.on || unfreezeFx.on || swapFx.on) return true;

    if (v === 'clock') {
      if (clockSet.on) {
        clockSet.h = (clockSet.h + 1) % 24;
      }
      return true;
    }
    if (v === 'settings') {
      if (settingsSub === 'menu') {
        settingsSel = (settingsSel + 1) % SETTINGS_ITEMS.length;
      } else if (settingsSub === 'bg') {
        if (Eng) Eng.cycleActiveBg(s);
        host.persist();
      } else if (settingsSub === 'bright') {
        brightnessLv = (brightnessLv % 5) + 1;
        syncBrightnessDom();
      } else if (settingsSub === 'sound') {
        // 2 (大) -> 1 (小) -> 0 (オフ) -> 2 (大) — local preview only; do not write host mute or storage until B confirms
        soundLv = (soundLv + 2) % 3;
        if (soundLv > 0) playLocalBeep(1200, 45, soundLv === 1 ? 0.025 : 0.045);
      }
      return true;
    }
    if (v === 'status') {
      if (statusSub === 'menu') {
        statusPage = (statusPage + 1) % 2;
      } else if (statusSub === 'album') {
        var raisedA = raisedAlbumList(s);
        if (raisedA.length > 0) albumIdx = (albumIdx + 1) % raisedA.length;
        else albumIdx = 0;
        albumCutin = false;
      } else {
        statusPage = (statusPage + 1) % STATUS_PAGES.length;
      }
      return true;
    }
    if (v === 'food') { foodSel = (foodSel + 1) % 2; return true; }
    if (v === 'lightMenu') { lightSel = (lightSel + 1) % 2; return true; }
    if (v === 'battleMenu') {
      if (battleSub === 'mode') battleModeSel = (battleModeSel + 1) % 2;
      else {
        var uAreas = (Eng && Eng.unlockedQuestAreas) ? Eng.unlockedQuestAreas(s) : D().QUEST_AREAS;
        questSel = uAreas.length ? (questSel + 1) % uAreas.length : 0;
      }
      return true;
    }

    // Home screen: if Random Encounter is calling & no icon selected, A accepts Raid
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
    cancelCHold();
    if (!s) return true;
    if (poweredOff) return wakeFromPowerOff(host);
    if (v === 'evo' || v === 'dying') return true;
    if (v === 'train' && train.on) return handleTrainPress(host, 'B');
    if (v === 'battle' && battle.on) return handleBattlePress(host, 'B');
    if (eatFx.on || flushFx.on || unfreezeFx.on || swapFx.on) return true;

    if (v === 'clock') {
      if (clockSet.on) {
        clockSet.m = (clockSet.m + 1) % 60;
      } else {
        host.setView(s.dead ? 'grave' : 'play');
      }
      return true;
    }
    if (v === 'settings') {
      if (settingsSub === 'menu') {
        if (settingsSel === 0) {
          bgBeforeEdit = (s.dmgz && s.dmgz.activeBg) || 'gcell';
          settingsSub = 'bg';
        } else if (settingsSel === 1) {
          brightBeforeEdit = brightnessLv;
          settingsSub = 'bright';
        } else if (settingsSel === 2) {
          reconcileSoundWithHost(host, true);
          soundBeforeEdit = {
            soundLv: soundLv,
            lastNonZeroSoundLv: lastNonZeroSoundLv,
            soundOn: host.isSoundOn ? !!host.isSoundOn() : (soundLv > 0)
          };
          settingsSub = 'sound';
        } else {
          // デンゲン: save then blank LCD until any key or wake event (evo/call/poop) wakes it.
          // Humulos & nhoko: powering off resets the Random Encounter opponent list index to 0.
          if (s.dmgz) {
            s.dmgz.encIdx = 0;
            s.dmgz.encounter = null;
          }
          host.persist();
          poweredOff = true;
          callStateRef = s;
          callWasLit = isCallLit(s);
          poopStateRef = s;
          lastPoopCount = Math.max(0, Math.floor(Number(s.poop) || 0));
          settingsSub = 'menu';
          settingsSel = 0;
          if (host.setSel) host.setSel(-1);
          if (host.setView) host.setView(s.dead ? 'grave' : 'play');
        }
      } else if (settingsSub === 'bg') {
        bgBeforeEdit = null;
        host.persist();
        settingsSub = 'menu';
      } else if (settingsSub === 'bright') {
        // Bandai manual p.26: B confirms brightness, persists it, and returns to normal screen (play / grave, sel=-1)
        brightBeforeEdit = null;
        saveBrightness(brightnessLv);
        syncBrightnessDom();
        settingsSub = 'menu';
        settingsSel = 0;
        var nextBrightView = s.dead ? 'grave' : 'play';
        lastView = nextBrightView;
        if (host.setSel) host.setSel(-1);
        if (host.setView) host.setView(nextBrightView);
      } else if (settingsSub === 'sound') {
        // Bandai manual p.27: B confirms volume, persists it, and returns to normal screen (play / grave, sel=-1)
        soundBeforeEdit = null;
        if (soundLv > 0) lastNonZeroSoundLv = soundLv;
        saveSound(soundLv, lastNonZeroSoundLv);
        if (host.setSoundOn) host.setSoundOn(soundLv > 0);
        settingsSub = 'menu';
        settingsSel = 0;
        var nextSoundView = s.dead ? 'grave' : 'play';
        lastView = nextSoundView;
        if (host.setSel) host.setSel(-1);
        if (host.setView) host.setView(nextSoundView);
        host.persist();
      }
      return true;
    }
    if (v === 'status') {
      if (statusSub === 'menu') {
        if ((statusPage % 2) === 0) {
          statusSub = 'params';
          statusPage = 0;
        } else {
          statusSub = 'album';
          albumIdx = 0;
          albumCutin = false;
        }
      } else if (statusSub === 'album') {
        var raisedB = raisedAlbumList(s);
        albumCutin = raisedB.length > 0 ? !albumCutin : false;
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
        setPose('refuse', POSE_REFUSE_MS);
      } else {
        eatFx = { on: true, kind: kind, t: 0, startedAt: nowMs(), lastBeepBeat: -1 };
        host.persist();
      }
      return true;
    }
    if (v === 'lightMenu') {
      if (lightSub !== 'cold' && lightSel === 1) {
        lightSub = 'cold';
        lightSel = 0;
        return true;
      }
      if (lightSub === 'cold') {
        if (lightSel === 0) {
          var wasCold = !!(s.dmgz && s.dmgz.coldMode);
          Eng.setColdMode(s, !wasCold);
          if (wasCold && s.dmgz && !s.dmgz.coldMode) {
            unfreezeFx = { on: true, startedAt: nowMs() };
            poseFx = { name: null, until: 0, startedAt: 0, badge: null };
          } else if (s.dmgz && s.dmgz.coldMode) {
            unfreezeFx.on = false;
          }
        } else {
          var swapped = Eng.swapBackup(s);
          if (swapped && swapped.ok) {
            unfreezeFx.on = false;
            poseFx = { name: null, until: 0, startedAt: 0, badge: null };
            swapFx = { on: true, startedAt: nowMs(), restored: !!swapped.restored };
            lastEncounterPlayed = 0;
          }
        }
      } else {
        Eng.setLights(s, !s.lights);
      }
      lightSub = 'menu';
      lightSel = 0;
      lastView = 'play';
      host.setView('play');
      host.setSel(-1);
      host.persist();
      return true;
    }
    if (v === 'battleMenu') {
      if (battleSub === 'mode') {
        if (battleModeSel === 0) battleSub = 'quest';
        else startLinkBattle(host);
        return true;
      }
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
      lastView = 'clock';
      host.setView('clock');
      return true;
    }
    if (s.dead || s.stage === 'egg') return true;
    var icon = SELECTABLE[cur];
    // Bandai p.20: while frozen, only the electricity icon can be confirmed.
    if (s.dmgz && s.dmgz.coldMode && icon !== 'LIGHT') return true;
    if (icon === 'STATUS') {
      statusSub = 'menu';
      statusPage = 0;
      albumCutin = false;
      lastView = 'status';
      host.setView('status');
    } else if (icon === 'FEED') {
      if (Eng.asleepInDark && Eng.asleepInDark(s)) return true;
      if (Eng.disturbSleep(s)) host.persist();
      foodSel = 0; lastView = 'food'; host.setView('food');
    } else if (icon === 'TRAIN') {
      if (Eng.asleepInDark && Eng.asleepInDark(s)) return true;
      startTraining(host);
    } else if (icon === 'BATTLE') {
      if (Eng.asleepInDark && Eng.asleepInDark(s)) return true;
      if (!Eng.canBattle(s)) { setPose('refuse', POSE_REFUSE_MS); return true; }
      if (Eng.disturbSleep(s)) host.persist();
      battleSub = 'mode';
      battleModeSel = 0;
      lastView = 'battleMenu';
      host.setView('battleMenu');
    } else if (icon === 'FLUSH') {
      // Snapshot poop count, frozen poop frame, and monster position/pose BEFORE Eng.flush clears state.poop
      var snapBeat = host.animTick() % 2;
      var snapPoop = Math.min(8, s.poop || 0);
      var snapCentered = !!(s.sleeping || s.injured || (s.dmgz && s.dmgz.encounter) || poseActive());
      var snapMaxX = Math.max(0, 32 - 16 - Math.ceil(snapPoop / 2) * 8);
      var snapMonX = snapCentered ? 8 : Math.min(walk.x, snapMaxX);
      var snapFlip = snapCentered ? false : (walk.dir > 0);
      var snapFrame = s.sleeping ? 'sleep0' : (s.injured ? (snapBeat ? 'hurt' : 'sick') : (walk.pose === 'eat1' ? 'eat1' : (snapBeat ? 'idle1' : 'idle0')));
      var snapTrig = snapPoop > 0 ? 32 : Math.min(32, snapMonX + 16);
      var fr = Eng.flush(s);
      if (fr && fr.ok) {
        flushFx = {
          on: true,
          startedAt: nowMs(),
          hadPoop: fr.hadPoop,
          asleep: fr.asleep,
          poopCount: snapPoop,
          poopPhase: snapBeat,
          monX: snapMonX,
          monFlip: snapFlip,
          monFrame: snapFrame,
          trig: snapTrig
        };
        host.persist();
      }
    } else if (icon === 'LIGHT') {
      lightSub = 'menu';
      lightSel = 0;
      lastView = 'lightMenu';
      host.setView('lightMenu');
    } else if (icon === 'MEDIC') {
      var hr = Eng.heal(s);
      if (hr && hr.ok) {
        // Bandai manual p.23 & DMC 541/542: non-curing doses play 8x500ms (4000ms) heal crosses
        // at (24,0) with idle0/angry alternation (skull hidden); curing dose plays happy + sun.
        if (host.setSel) host.setSel(-1);
        setPose(hr.cured ? 'happy' : 'angry', hr.cured ? POSE_HAPPY_MS : 4000, hr.cured ? 'sun' : 'heal');
        host.persist();
      } else {
        setPose('refuse', POSE_REFUSE_MS);
      }
    }
    return true;
  }

  function pressC(host) {
    var s = host.state, v = host.view || 'play', Eng = E();
    if (ignoreNextCClickUntil && nowMs() <= ignoreNextCClickUntil) {
      ignoreNextCClickUntil = 0;
      return true;
    }
    ignoreNextCClickUntil = 0;
    if (!s) return true;
    if (poweredOff) return wakeFromPowerOff(host);
    if (v === 'evo' || v === 'dying') return true;
    if (v === 'train' && train.on) return handleTrainPress(host, 'C');
    if (v === 'battle' && battle.on) return handleBattlePress(host, 'C');
    if (eatFx.on || flushFx.on || unfreezeFx.on || swapFx.on) return true;

    if (v === 'clock' && clockSet.on) {
      var sec = clockSet.h * 3600 + clockSet.m * 60;
      s.clockOffset = (((sec - (s.gameTime || 0)) % 86400) + 86400) % 86400;
      s.clockAnchor = { value: sec, at: Date.now() };
      s.clockSyncOffset = s.clockOffset;
      clockSet.on = false;
      host.persist();
      return true;
    }
    if (v === 'settings') {
      if (settingsSub !== 'menu') {
        if (settingsSub === 'bg' && bgBeforeEdit !== null && s.dmgz) {
          s.dmgz.activeBg = bgBeforeEdit;
          bgBeforeEdit = null;
        } else if (settingsSub === 'bright' && brightBeforeEdit !== null) {
          brightnessLv = brightBeforeEdit;
          brightBeforeEdit = null;
          syncBrightnessDom();
        } else if (settingsSub === 'sound' && soundBeforeEdit !== null) {
          soundLv = soundBeforeEdit.soundLv;
          lastNonZeroSoundLv = soundBeforeEdit.lastNonZeroSoundLv;
          soundBeforeEdit = null;
        }
        settingsSub = 'menu';
        return true;
      }
      var exitView = s.dead ? 'grave' : 'play';
      lastView = exitView;
      host.setView(exitView);
      host.setSel(-1);
      return true;
    }
    if (v === 'lightMenu' && lightSub === 'cold') {
      lightSub = 'menu';
      lightSel = 1;
      return true;
    }
    if (v === 'battleMenu' && battleSub === 'quest') {
      battleSub = 'mode';
      return true;
    }
    if (v === 'status' && statusSub !== 'menu') {
      if (statusSub === 'album') albumCutin = false;
      statusPage = statusSub === 'album' ? 1 : 0;
      statusSub = 'menu';
      return true;
    }
    if (v === 'play' && s.dmgz && s.dmgz.encounter && host.getSel() < 0) {
      Eng.declineEncounter(s);
      host.persist();
      return true;
    }
    if (s.dead) {
      lastView = 'grave';
      host.setView('grave');
      host.setSel(-1);
      return true;
    }
    lastView = 'play';
    host.setView('play');
    host.setSel(-1);
    return true;
  }

  function maybeChord(host, keyA, keyC) {
    var s = host.state, v = host.view || 'play', Eng = E();
    if (keyA || keyC) cancelCHold();
    if (!s || !(keyA && keyC)) return false;
    if (v === 'evo' || v === 'dying') return false;
    if (v === 'clock' && !clockSet.on) {
      var sec = Eng ? Eng.clockSeconds(s) : 0;
      clockSet = { on: true, h: Math.floor(sec / 3600), m: Math.floor((sec % 3600) / 60) };
      return true;
    }
    if (v === 'play' && (!host.getSel || host.getSel() < 0) && host.setSoundOn && host.isSoundOn) {
      // Humulos DMGZ Manual: A+C on main screen with no icon selected toggles mute;
      // keep soundLv synchronized with host sound state (0 <-> remembered lastNonZeroSoundLv) and persist.
      reconcileSoundWithHost(host, false);
      var curOn = !!(host.isSoundOn() && soundLv > 0);
      var nextOn = !curOn;
      if (nextOn) {
        soundLv = (lastNonZeroSoundLv === 1 || lastNonZeroSoundLv === 2) ? lastNonZeroSoundLv : 2;
      } else {
        if (soundLv > 0) lastNonZeroSoundLv = soundLv;
        soundLv = 0;
      }
      saveSound(soundLv, lastNonZeroSoundLv);
      host.setSoundOn(nextOn);
      if (host.persist) host.persist();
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
    cancelCHold();
    ignoreNextCClickUntil = 0;
    statusSub = 'menu';
    statusPage = 0;
    albumIdx = 0;
    albumCutin = false;
    settingsSub = 'menu';
    settingsSel = 0;
    brightnessLv = loadBrightness();
    var restoredSound = loadSound();
    soundLv = restoredSound.soundLv;
    lastNonZeroSoundLv = restoredSound.lastNonZeroSoundLv;
    soundHostSynced = false;
    poweredOff = false;
    lastView = 'play';
    darkBgCache = {};
    bgBeforeEdit = null;
    brightBeforeEdit = null;
    soundBeforeEdit = null;
    foodSel = 0;
    lightSel = 0;
    lightSub = 'menu';
    battleSub = 'mode';
    battleModeSel = 0;
    questSel = 0;
    clockSet = { on: false, h: 0, m: 0 };
    hatchLiftCache = {};
    clearHatchFx();
    walk = { x: 8, dir: -1, lastTick: -1, pose: null };
    eatFx = { on: false, kind: 'meat', t: 0, startedAt: 0, lastBeepBeat: -1 };
    flushFx = { on: false, startedAt: 0, hadPoop: false, asleep: false, poopCount: 0, poopPhase: 0, monX: 8, monFlip: false, monFrame: 'idle0', trig: 32 };
    unfreezeFx = { on: false, startedAt: 0 };
    swapFx = { on: false, startedAt: 0, restored: false };
    poseFx = { name: null, until: 0, startedAt: 0, badge: null };
    syncBrightnessDom();
    train.on = false;
    train.phase = 'idle';
    train.failWeaponX = 0;
    train.timedOut = false;
    battle.on = false;
    battle.phase = 'idle';
    lastEncounterPlayed = 0;
    callWasLit = null;
    callStateRef = null;
    lastPoopCount = null;
    poopStateRef = null;
  }

  function tickMinigame(host) {
    if (!host || !host.state) return;
    lastHost = host;
    lastView = host.view || 'play';
    lastActiveAt = nowMs();
    bindLongPressC();
    reconcileSoundWithHost(host, false);
    callAlarmStep(host);
    poopWakeStep(host);
    if (host.view === 'evo' && poweredOff) {
      poweredOff = false;
      settingsSub = 'menu';
      settingsSel = 0;
    }
    settlePose(host);
    settleFlush(host);
    settleUnfreeze(host);
    settleSwap(host);
    if (host.view === 'evo' || host.view === 'dying') {
      syncHatchFx(host, true);
      walk.pose = null;
      train.on = false;
      battle.on = false;
      eatFx.on = false;
      flushFx.on = false;
      unfreezeFx.on = false;
      swapFx.on = false;
      if (host.getSel && host.getSel() >= 0 && host.setSel) host.setSel(-1);
      return;
    }
    if (hatchFx.active) clearHatchFx();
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
    SETTINGS_ITEMS: SETTINGS_ITEMS,
    SETTINGS_HOLD_MS: SETTINGS_HOLD_MS,
    STORAGE_BRIGHT_KEY: STORAGE_BRIGHT_KEY,
    STORAGE_SOUND_KEY: STORAGE_SOUND_KEY,
    SOUND_ICONS: SOUND_ICONS,
    GCELL_METER_TICKS: GCELL_METER_TICKS,
    GCELL_COLORS: GCELL_COLORS,
    GREEN_MEAT_PAL: GREEN_MEAT_PAL,
    GREEN_MEAT_FRAMES: GREEN_MEAT_FRAMES,
    EXTRA_GLYPHS: EXTRA_GLYPHS,
    WORD_ARTS: WORD_ARTS,
    WARNING_125: WARNING_125,
    WARNING_125_PAL: WARNING_125_PAL,
    WARNING_126: WARNING_126,
    WARNING_126_PAL: WARNING_126_PAL,
    CLEAR_127: CLEAR_127,
    CLEAR_127_PAL: CLEAR_127_PAL,
    CLEAR_128_PAL: CLEAR_128_PAL,
    BRIGHT_518: BRIGHT_518,
    BRIGHT_519: BRIGHT_519,
    BRIGHT_518_519_PAL: BRIGHT_518_519_PAL,
    FOLDER_556: FOLDER_556,
    FOLDER_556_PAL: FOLDER_556_PAL,
    SWAP_FOLDER_MS: SWAP_FOLDER_MS,
    SHOT_UN_PAL: SHOT_UN_PAL,
    SUN_540: SUN_540,
    SUN_540_PAL: SUN_540_PAL,
    SKULL_543: SKULL_543,
    SKULL_543_PAL: SKULL_543_PAL,
    SKULL_544: SKULL_544,
    SKULL_544_PAL: SKULL_544_PAL,
    GLOOM_541: GLOOM_541,
    GLOOM_542: GLOOM_542,
    GLOOM_541_542_PAL: GLOOM_541_542_PAL,
    POOP_DMC_PAL: POOP_DMC_PAL,
    POOP_DMC_A: POOP_DMC_A,
    POOP_DMC_B: POOP_DMC_B,
    WAVE_DMC_PAL: WAVE_DMC_PAL,
    WAVE_DMC: WAVE_DMC,
    SLEEP_Z_A: SLEEP_Z_A,
    SLEEP_Z_B: SLEEP_Z_B,
    SLEEP_Z_LIT_COLOR: SLEEP_Z_LIT_COLOR,
    SLEEP_Z_DARK_COLOR: SLEEP_Z_DARK_COLOR,
    HATCH_END_T: HATCH_END_T,
    FLUSH_MS: FLUSH_MS,
    POSE_HAPPY_MS: POSE_HAPPY_MS,
    POSE_REFUSE_MS: POSE_REFUSE_MS,
    UNFREEZE_CLOSED_MS: UNFREEZE_CLOSED_MS,
    UNFREEZE_OPEN_MS: UNFREEZE_OPEN_MS,
    UNFREEZE_IDLE_MS: UNFREEZE_IDLE_MS,
    UNFREEZE_TOTAL_MS: UNFREEZE_TOTAL_MS,
    TRAIN_P1_MISS_SHOT_MS: TRAIN_P1_MISS_SHOT_MS,
    TRAIN_P1_BURST_MS: TRAIN_P1_BURST_MS,
    TRAIN_P1_GLOOM_MS: TRAIN_P1_GLOOM_MS,
    TRAIN_P1_FAIL_MS: TRAIN_P1_FAIL_MS,
    TRAIN_P2_INTRO_MS: TRAIN_P2_INTRO_MS,
    TRAIN_P2_READY_MS: TRAIN_P2_READY_MS,
    TRAIN_P2_MASH_MS: TRAIN_P2_MASH_MS,
    TRAIN_P2_FULL_HOLD_MS: TRAIN_P2_FULL_HOLD_MS,
    TRAIN_P2_CUT1_MS: TRAIN_P2_CUT1_MS,
    TRAIN_P2_CUT2_MS: TRAIN_P2_CUT2_MS,
    TRAIN_P2_BURST_MS: TRAIN_P2_BURST_MS,
    TRAIN_P2_RESULT_MS: TRAIN_P2_RESULT_MS,
    LINK_OPPONENTS: LINK_OPPONENTS,
    BATTLE_WARN_MS: BATTLE_WARN_MS,
    BATTLE_CUTIN_MS: BATTLE_CUTIN_MS,
    BATTLE_INTRO_MS: BATTLE_INTRO_MS,
    BATTLE_BANNER_MS: BATTLE_BANNER_MS,
    BATTLE_ROUND_END_MS: BATTLE_ROUND_END_MS,
    BATTLE_CLEAR_MS: BATTLE_CLEAR_MS,
    ATK_SHOOT_MS: ATK_SHOOT_MS,
    ATK_TARGET_MS: ATK_TARGET_MS,
    ATK_BURST_MS: ATK_BURST_MS,
    ATK_MISS_FLY_MS: ATK_MISS_FLY_MS,
    ATK_DODGE_MS: ATK_DODGE_MS,
    gCellMeterSlots: gCellMeterSlots,
    gCellMeterBars: gCellMeterBars,
    gCellBarColor: gCellBarColor,
    dotTextWidth: dotTextWidth,
    backdropFor: backdropFor,
    raisedAlbumList: raisedAlbumList,
    openSettings: openSettings,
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
    startLinkBattle: startLinkBattle,
    startEncounterBattle: startEncounterBattle,
    _state: function () {
      return {
        statusSub: statusSub,
        statusPage: statusPage,
        albumIdx: albumIdx,
        albumCutin: albumCutin,
        settingsSub: settingsSub,
        settingsSel: settingsSel,
        brightnessLv: brightnessLv,
        soundLv: soundLv,
        poweredOff: poweredOff,
        foodSel: foodSel,
        lightSel: lightSel,
        lightSub: lightSub,
        questSel: questSel,
        clockSet: clockSet,
        walk: walk,
        hatchFx: hatchFx,
        train: train,
        battle: battle,
        poseFx: poseFx,
        eatFx: eatFx,
        flushFx: flushFx,
        unfreezeFx: unfreezeFx,
        swapFx: swapFx
      };
    }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.DmgzUI = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

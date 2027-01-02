/**
 * Digital Monster COLOR Godzilla 70th Edition (ゴジラ 70th Edition) — static data.
 * Strictly ES5 classic script (iOS 15 Safari), isolated under family 'dmc-godzilla'.
 * All species, egg, background and weapon keys use the dedicated dmgz_ prefix.
 *
 * Verified against Humulos DMGZ manual/guide/quest/list and nhoko gozimon/gc-evo-list.
 */
(function (root) {
  'use strict';

  var FAMILY = 'dmc-godzilla';

  var SHELLS = {
    black: {
      id: 'dmc-gz-black',
      shell: 'dmc-gz-black',
      eggKind: 'dmgz_egg_black',
      label: 'WARGREYMON: "G" EROSION MODE COLOR',
      shortLabel: 'G侵食 彩版'
    },
    classic: {
      id: 'dmc-gz-classic',
      shell: 'dmc-gz-classic',
      eggKind: 'dmgz_egg_classic',
      label: 'WARGREYMON: "G" EROSION MODE CLASSIC COLOR',
      shortLabel: 'G侵食 經典白'
    }
  };

  // Official evolution timers in hours (tick during sleep, pause in Cold Mode).
  var STAGE_HOURS = {
    egg: 8 / 3600,   // 8 seconds
    I: 10 / 60,      // 10 minutes
    II: 12,          // 12 hours
    III: 24,         // 24 hours
    IV: 36,          // 36 hours
    V: 48,           // 48 hours
    VI: 48,          // 48 hours (Mega -> Ultra, e.g. Godzilla 1994 -> Burning Godzilla)
    'VI+': null
  };

  // Poop intervals in seconds (8 piles = Injury, NOT a Care Mistake).
  var POOP_SEC = {
    egg: null,
    I: 180,          // 3 min
    II: 3600,        // 60 min
    III: 7200,       // 120 min
    IV: 7200,
    V: 7200,
    VI: 7200,
    'VI+': 7200
  };

  // Power bonuses: [fullStrengthBonus, traitedOrFragmentBonus]
  var POWER_BONUS = {
    III: [5, 5],
    IV: [8, 8],
    V: [15, 15],
    VI: [25, 25],
    'VI+': [25, 25]
  };

  // G-Cells 4-tier 44-cell / 472-point meter (persists across evolutions).
  var GCELL = {
    MIN: 0,
    MAX: 472,
    TIERS: [
      { tier: 1, key: 'blue',   name: 'WILDERNESS',  nameZh: '荒野',     color: '#3a9eff', min: 0,   max: 112, step: 8,  cells: 14, bg: 'dmgz_bg_lv1', bg2: 'dmgz_bg2_lv1' },
      { tier: 2, key: 'yellow', name: 'OCEAN',       nameZh: '海洋',     color: '#f4c828', min: 112, max: 232, step: 12, cells: 10, bg: 'dmgz_bg_lv2', bg2: 'dmgz_bg2_lv2' },
      { tier: 3, key: 'red1',   name: 'SEASIDE',     nameZh: '臨海都市', color: '#f24438', min: 232, max: 352, step: 12, cells: 10, bg: 'dmgz_bg_lv3', bg2: 'dmgz_bg2_lv3' },
      { tier: 4, key: 'red2',   name: 'INSIDE CITY', nameZh: '都市內部', color: '#ff2222', min: 352, max: 472, step: 12, cells: 10, bg: 'dmgz_bg_lv4', bg2: 'dmgz_bg2_lv4' }
    ],
    DELTA: {
      encounterWin: 12,
      battleWin: 6,
      train2Win: 4,
      train2Lose: 2,
      train1Fail: -2,
      protein: -4,
      battleLose: -4,
      encounterLose: -6,
      careMistake: -8
    }
  };

  var FRAGMENT_RATE = 0.15;   // 15% G-Cell Fragment (+ 15% Traited Egg) on 7 eligible Stage V+ species
  var TRAITED_RATE = 0.30;    // 30% Traited Egg on other Stage V+ species

  function clampGCells(pts) {
    var n = Math.round(Number(pts) || 0);
    if (n < GCELL.MIN) return GCELL.MIN;
    if (n > GCELL.MAX) return GCELL.MAX;
    return n;
  }

  function gCellsTier(pts) {
    var n = clampGCells(pts);
    if (n < 112) return 1;
    if (n < 232) return 2;
    if (n < 352) return 3;
    return 4;
  }

  function gCellsBreakdown(pts) {
    var n = clampGCells(pts);
    var blue = Math.min(14, Math.floor(n / 8));
    var yellow = n >= 112 ? Math.min(10, Math.floor((n - 112) / 12)) : 0;
    var red = n >= 232 ? Math.min(20, Math.floor((n - 232) / 12)) : 0;
    var tier = gCellsTier(n);
    var tierInfo = GCELL.TIERS[tier - 1];
    var tierCells = tier === 1 ? blue : (tier === 2 ? yellow : (tier === 3 ? Math.min(10, red) : Math.max(0, red - 10)));
    return {
      pts: n,
      tier: tier,
      tierInfo: tierInfo,
      blue: blue,
      yellow: yellow,
      red: red,
      tierCells: tierCells,
      tierMaxCells: tierInfo.cells,
      totalCells: blue + yellow + red
    };
  }

  // All 34 raisable monsters (IDs 00..33) with exact Humulos + nhoko stats.
  // attr: 'Free' | 'Vaccine' | 'Data' | 'Virus'
  // sleepHour: 24h hour (null for Baby I which naps briefly, 0 for midnight)
  var MONSTER_LIST = [
    { num: 0,  id: 'dmgz_botamon',             nameEn: 'Botamon',                        nameJp: 'ボタモン',                   nameZh: '黑球獸',               stage: 'I',   attr: 'Free',    power: 0,   minWt: 5,  sleepHour: null, energy: 0,  heal: 1, lossMin: 3,  encTime: -1, encOpp: -1, dropFragment: false, shot: 'awa' },
    { num: 1,  id: 'dmgz_koromon',             nameEn: 'Koromon',                        nameJp: 'コロモン',                   nameZh: '滾球獸',               stage: 'II',  attr: 'Free',    power: 0,   minWt: 10, sleepHour: 20,   energy: 0,  heal: 1, lossMin: 30, encTime: -1, encOpp: -1, dropFragment: false, shot: 'awa' },
    { num: 2,  id: 'dmgz_baby_godzilla',       nameEn: 'Baby Godzilla',                  nameJp: 'ベビーゴジラ',               nameZh: '哥吉拉寶寶',           stage: 'III', attr: 'Virus',   power: 30,  minWt: 20, sleepHour: 21,   energy: 20, heal: 1, lossMin: 38, encTime: 0,  encOpp: 0,  dropFragment: false, shot: 'awa' },
    { num: 3,  id: 'dmgz_agumon',              nameEn: 'Agumon',                         nameJp: 'アグモン',                   nameZh: '亞古獸',               stage: 'III', attr: 'Vaccine', power: 25,  minWt: 20, sleepHour: 20,   energy: 20, heal: 2, lossMin: 48, encTime: 1,  encOpp: 0,  dropFragment: false, shot: 'fire' },
    { num: 4,  id: 'dmgz_monodramon',          nameEn: 'Monodramon',                     nameJp: 'モノドラモン',               nameZh: '單角龍獸',             stage: 'III', attr: 'Data',    power: 22,  minWt: 40, sleepHour: 22,   energy: 20, heal: 2, lossMin: 48, encTime: 0,  encOpp: 0,  dropFragment: false, shot: 'claw' },
    { num: 5,  id: 'dmgz_little_godzilla',     nameEn: 'Little Godzilla',                nameJp: 'リトルゴジラ',               nameZh: '小哥吉拉',             stage: 'IV',  attr: 'Virus',   power: 52,  minWt: 40, sleepHour: 22,   energy: 30, heal: 1, lossMin: 48, encTime: 2,  encOpp: 1,  dropFragment: false, shot: 'atomic' },
    { num: 6,  id: 'dmgz_greymon',             nameEn: 'Greymon',                        nameJp: 'グレイモン',                 nameZh: '暴龍獸',               stage: 'IV',  attr: 'Vaccine', power: 50,  minWt: 30, sleepHour: 23,   energy: 30, heal: 1, lossMin: 59, encTime: 4,  encOpp: 2,  dropFragment: false, shot: 'flame' },
    { num: 7,  id: 'dmgz_biollante',           nameEn: 'Biollante',                      nameJp: 'ビオランテ',                 nameZh: '碧奧蘭蒂',             stage: 'IV',  attr: 'Data',    power: 40,  minWt: 40, sleepHour: 21,   energy: 30, heal: 1, lossMin: 48, encTime: 3,  encOpp: 1,  dropFragment: false, shot: 'awa' },
    { num: 8,  id: 'dmgz_godzillasaurus',      nameEn: 'Godzillasaurus',                 nameJp: 'ゴジラザウルス',             nameZh: '哥吉拉龍',             stage: 'IV',  attr: 'Virus',   power: 46,  minWt: 20, sleepHour: 22,   energy: 30, heal: 1, lossMin: 38, encTime: 4,  encOpp: 2,  dropFragment: false, shot: 'claw' },
    { num: 9,  id: 'dmgz_raremon',             nameEn: 'Raremon',                        nameJp: 'レアモン',                   nameZh: '爛泥獸',               stage: 'IV',  attr: 'Virus',   power: 40,  minWt: 20, sleepHour: 22,   energy: 30, heal: 3, lossMin: 28, encTime: 2,  encOpp: 1,  dropFragment: false, shot: 'un' },
    { num: 10, id: 'dmgz_gigan',               nameEn: 'Gigan',                          nameJp: 'ガイガン',                   nameZh: '蓋剛',                 stage: 'IV',  attr: 'Data',    power: 45,  minWt: 40, sleepHour: 22,   energy: 30, heal: 2, lossMin: 48, encTime: 4,  encOpp: 2,  dropFragment: false, shot: 'light' },
    { num: 11, id: 'dmgz_mothra',              nameEn: 'Mothra',                         nameJp: 'モスラ',                     nameZh: '摩斯拉',               stage: 'IV',  attr: 'Data',    power: 42,  minWt: 20, sleepHour: 21,   energy: 30, heal: 3, lossMin: 38, encTime: 2,  encOpp: 1,  dropFragment: false, shot: 'light' },
    { num: 12, id: 'dmgz_king_ghidorah',       nameEn: 'King Ghidorah (1991)',           nameJp: 'キングギドラ',               nameZh: '王者基多拉',           stage: 'IV',  attr: 'Data',    power: 48,  minWt: 60, sleepHour: 22,   energy: 30, heal: 2, lossMin: 59, encTime: 3,  encOpp: 1,  dropFragment: false, shot: 'thunder' },
    { num: 13, id: 'dmgz_rodan',               nameEn: 'Rodan',                          nameJp: 'ラドン',                     nameZh: '拉頓',                 stage: 'IV',  attr: 'Data',    power: 45,  minWt: 40, sleepHour: 22,   energy: 30, heal: 2, lossMin: 38, encTime: 4,  encOpp: 2,  dropFragment: false, shot: 'shock' },
    { num: 14, id: 'dmgz_godzilla_jr',         nameEn: 'Godzilla Jr.',                   nameJp: 'ゴジラジュニア',             nameZh: '哥吉拉二世',           stage: 'V',   attr: 'Virus',   power: 95,  minWt: 50, sleepHour: 23,   energy: 40, heal: 1, lossMin: 48, encTime: 4,  encOpp: 3,  dropFragment: true,  shot: 'atomic' },
    { num: 15, id: 'dmgz_metalgreymon_g',      nameEn: 'MetalGreymon: G-Erosion',        nameJp: 'メタルグレイモンG侵食モード', nameZh: '機械暴龍獸 G侵食',     stage: 'V',   attr: 'Vaccine', power: 110, minWt: 40, sleepHour: 22,   energy: 50, heal: 1, lossMin: 59, encTime: 7,  encOpp: 5,  dropFragment: true,  shot: 'missile2' },
    { num: 16, id: 'dmgz_metalgreymon_va',     nameEn: 'MetalGreymon (Va)',              nameJp: 'メタルグレイモン',           nameZh: '機械暴龍獸',           stage: 'V',   attr: 'Vaccine', power: 90,  minWt: 40, sleepHour: 22,   energy: 40, heal: 1, lossMin: 59, encTime: 6,  encOpp: 4,  dropFragment: false, shot: 'missile' },
    { num: 17, id: 'dmgz_space_godzilla',      nameEn: 'SpaceGodzilla',                  nameJp: 'スペースゴジラ',             nameZh: '太空哥吉拉',           stage: 'V',   attr: 'Data',    power: 78,  minWt: 40, sleepHour: 23,   energy: 40, heal: 1, lossMin: 48, encTime: 4,  encOpp: 3,  dropFragment: false, shot: 'thunder' },
    { num: 18, id: 'dmgz_godzilla_1954',       nameEn: 'Godzilla (1954)',                nameJp: 'ゴジラ（1954）',             nameZh: '初代哥吉拉(1954)',     stage: 'V',   attr: 'Virus',   power: 90,  minWt: 50, sleepHour: 23,   energy: 40, heal: 1, lossMin: 66, encTime: 5,  encOpp: 4,  dropFragment: true,  shot: 'atomic' },
    { num: 19, id: 'dmgz_skullgreymon_g',      nameEn: 'SkullGreymon: G-Erosion',        nameJp: 'スカルグレイモンG侵食モード', nameZh: '喪屍暴龍獸 G侵食',     stage: 'V',   attr: 'Virus',   power: 100, minWt: 40, sleepHour: 22,   energy: 40, heal: 3, lossMin: 59, encTime: 7,  encOpp: 5,  dropFragment: true,  shot: 'missile3' },
    { num: 20, id: 'dmgz_zilla',               nameEn: 'Zilla',                          nameJp: 'GODZILLA（1998）',           nameZh: '酷斯拉(1998)',         stage: 'V',   attr: 'Data',    power: 70,  minWt: 30, sleepHour: 22,   energy: 40, heal: 2, lossMin: 38, encTime: 4,  encOpp: 3,  dropFragment: false, shot: 'flame' },
    { num: 21, id: 'dmgz_kiryu',               nameEn: 'Kiryu',                          nameJp: '3式機龍',                    nameZh: '三式機龍',             stage: 'V',   attr: 'Virus',   power: 85,  minWt: 40, sleepHour: 23,   energy: 40, heal: 1, lossMin: 48, encTime: 7,  encOpp: 4,  dropFragment: false, shot: 'atomic' },
    { num: 22, id: 'dmgz_mecha_king_ghidorah', nameEn: 'Mecha-King Ghidorah',            nameJp: 'メカキングギドラ',           nameZh: '機械王者基多拉',       stage: 'V',   attr: 'Data',    power: 78,  minWt: 80, sleepHour: 23,   energy: 40, heal: 2, lossMin: 48, encTime: 5,  encOpp: 4,  dropFragment: false, shot: 'thunder' },
    { num: 23, id: 'dmgz_fire_rodan',          nameEn: 'Fire Rodan',                     nameJp: 'ファイヤーラドン',           nameZh: '火焰拉頓',             stage: 'V',   attr: 'Data',    power: 80,  minWt: 40, sleepHour: 22,   energy: 40, heal: 2, lossMin: 38, encTime: 3,  encOpp: 3,  dropFragment: false, shot: 'flame2' },
    { num: 24, id: 'dmgz_godzilla_1994',       nameEn: 'Godzilla (1994)',                nameJp: 'ゴジラ（1994）',             nameZh: '平成哥吉拉(1994)',     stage: 'VI',  attr: 'Virus',   power: 170, minWt: 50, sleepHour: 0,    energy: 50, heal: 1, lossMin: 59, encTime: 5,  encOpp: 6,  dropFragment: true,  shot: 'atomic' },
    { num: 25, id: 'dmgz_wargreymon_g',        nameEn: 'WarGreymon: G-Erosion',          nameJp: 'ウォーグレイモンG侵食モード', nameZh: '戰鬥暴龍獸 G侵食',     stage: 'VI',  attr: 'Vaccine', power: 190, minWt: 20, sleepHour: 23,   energy: 50, heal: 1, lossMin: 59, encTime: 7,  encOpp: 7,  dropFragment: true,  shot: 'gaia' },
    { num: 26, id: 'dmgz_wargreymon',          nameEn: 'WarGreymon',                     nameJp: 'ウォーグレイモン',           nameZh: '戰鬥暴龍獸',           stage: 'VI',  attr: 'Vaccine', power: 145, minWt: 20, sleepHour: 23,   energy: 50, heal: 1, lossMin: 59, encTime: 6,  encOpp: 5,  dropFragment: false, shot: 'gaia' },
    { num: 27, id: 'dmgz_destoroyah',          nameEn: 'Destoroyah',                     nameJp: 'デストロイア',               nameZh: '戴斯特洛伊亞',         stage: 'VI',  attr: 'Data',    power: 155, minWt: 60, sleepHour: 0,    energy: 50, heal: 2, lossMin: 48, encTime: 5,  encOpp: 5,  dropFragment: false, shot: 'blast' },
    { num: 28, id: 'dmgz_godzilla_1999',       nameEn: 'Godzilla (1999)',                nameJp: 'ゴジラ（1999）',             nameZh: '千禧哥吉拉(1999)',     stage: 'VI',  attr: 'Virus',   power: 170, minWt: 70, sleepHour: 23,   energy: 50, heal: 1, lossMin: 59, encTime: 6,  encOpp: 6,  dropFragment: true,  shot: 'flame2' },
    { num: 29, id: 'dmgz_mugendramon_mfs3',    nameEn: 'Mugendramon: MFS-3',             nameJp: 'ムゲンドラモン3式改モード',  nameZh: '無限龍獸 三式改',      stage: 'VI',  attr: 'Virus',   power: 185, minWt: 50, sleepHour: 23,   energy: 50, heal: 1, lossMin: 59, encTime: 6,  encOpp: 7,  dropFragment: false, shot: 'blast' },
    { num: 30, id: 'dmgz_mechagodzilla',       nameEn: 'Mechagodzilla (1993)',           nameJp: 'メカゴジラ',                 nameZh: '機械哥吉拉(1993)',     stage: 'VI',  attr: 'Data',    power: 160, minWt: 40, sleepHour: 23,   energy: 50, heal: 2, lossMin: 48, encTime: 7,  encOpp: 5,  dropFragment: false, shot: 'light' },
    { num: 31, id: 'dmgz_burning_godzilla',    nameEn: 'Burning Godzilla',               nameJp: 'バーニングゴジラ',           nameZh: '紅蓮哥吉拉',           stage: 'VI+', attr: 'Virus',   power: 220, minWt: 40, sleepHour: 0,    energy: 50, heal: 1, lossMin: 38, encTime: 5,  encOpp: 6,  dropFragment: false, shot: 'blast' },
    { num: 32, id: 'dmgz_chibi_godzilla',      nameEn: 'Chibi Godzilla',                 nameJp: 'ちびゴジラ',                 nameZh: 'Q版哥吉拉',            stage: 'IV',  attr: 'Virus',   power: 130, minWt: 20, sleepHour: 21,   energy: 50, heal: 2, lossMin: 59, encTime: 2,  encOpp: 5,  dropFragment: false, shot: 'flame' },
    { num: 33, id: 'dmgz_chibi_mechagodzilla', nameEn: 'Chibi Mechagodzilla',            nameJp: 'ちびメカゴジラ',             nameZh: 'Q版機械哥吉拉',        stage: 'IV',  attr: 'Virus',   power: 130, minWt: 20, sleepHour: 21,   energy: 50, heal: 2, lossMin: 59, encTime: 2,  encOpp: 5,  dropFragment: false, shot: 'light' }
  ];

  var MONSTERS = {};
  for (var mi = 0; mi < MONSTER_LIST.length; mi++) {
    MONSTERS[MONSTER_LIST[mi].id] = MONSTER_LIST[mi];
  }

  // Complete 34-character evolution matrix.
  // Condition keys:
  //   frag: true (requires fromFragment), false (requires !fromFragment), undefined (either)
  //   area7: true (requires Area 7 cleared), false (requires !area7), undefined (either)
  //   cm: [min, max] (null = unbounded)
  //   blue / yellow / red: [min, max] cell counts from gCellsBreakdown(gCells)
  //   battles: min battles (15 for Stage V / VI / VI+; triggers win-ratio roll: 80%+=100%, 60-79%=50%, 40-59%=25%, <40%=0%)
  //   split: array of equal-chance targets (for Chibi Godzilla / Chibi Mechagodzilla 50/50)
  var EVOLUTIONS = {
    dmgz_botamon: [
      { to: 'dmgz_koromon' }
    ],
    dmgz_koromon: [
      { to: 'dmgz_baby_godzilla', frag: true },
      { to: 'dmgz_baby_godzilla', cm: [0, 1], blue: [5, null] },
      { to: 'dmgz_baby_godzilla', area7: true, cm: [2, 4], blue: [10, null] },
      { to: 'dmgz_baby_godzilla', area7: false, cm: [2, null], blue: [10, null] },
      { to: 'dmgz_agumon', frag: false, cm: [0, 1], blue: [0, 4] },
      { to: 'dmgz_agumon', frag: false, area7: true, cm: [2, 4], blue: [5, 9] },
      { to: 'dmgz_agumon', frag: false, area7: false, cm: [2, null], blue: [0, 9] },
      { to: 'dmgz_monodramon', frag: false, area7: true, cm: [2, 4], blue: [0, 4] },
      { to: 'dmgz_monodramon', frag: false, area7: true, cm: [5, null] }
    ],
    dmgz_baby_godzilla: [
      { split: ['dmgz_chibi_godzilla', 'dmgz_chibi_mechagodzilla'], frag: true, cm: [5, null], blue: [14, null] },
      { to: 'dmgz_godzillasaurus', frag: true, cm: [0, 4] },
      { to: 'dmgz_godzillasaurus', frag: true, blue: [0, 13] },
      { to: 'dmgz_little_godzilla', frag: false, cm: [0, 1], blue: [14, null] },
      { to: 'dmgz_godzillasaurus', cm: [0, 1], blue: [0, 13] },
      { to: 'dmgz_godzillasaurus', cm: [2, 4], blue: [14, null] },
      { to: 'dmgz_biollante', frag: false, area7: true, cm: [2, 4], blue: [10, 13] },
      { to: 'dmgz_biollante', frag: false, area7: true, cm: [5, null], blue: [14, null] },
      { to: 'dmgz_biollante', frag: false, area7: false, cm: [2, 4], blue: [0, 13] },
      { to: 'dmgz_biollante', frag: false, area7: false, cm: [5, null] },
      { to: 'dmgz_mothra', frag: false, area7: true, cm: [2, 4], blue: [0, 9] },
      { to: 'dmgz_rodan', frag: false, area7: true, cm: [5, null], blue: [0, 13] }
    ],
    dmgz_agumon: [
      { to: 'dmgz_godzillasaurus', cm: [0, 1], blue: [14, null] },
      { to: 'dmgz_greymon', cm: [0, 1], blue: [0, 13] },
      { to: 'dmgz_greymon', cm: [2, 4], blue: [14, null] },
      { to: 'dmgz_raremon', area7: true, cm: [2, 4], blue: [10, 13] },
      { to: 'dmgz_raremon', area7: true, cm: [5, null], blue: [14, null] },
      { to: 'dmgz_raremon', area7: false, cm: [2, 4], blue: [0, 13] },
      { to: 'dmgz_raremon', area7: false, cm: [5, null] },
      { to: 'dmgz_gigan', area7: true, cm: [2, 4], blue: [0, 9] },
      { to: 'dmgz_rodan', frag: false, area7: true, cm: [5, null], blue: [0, 13] }
    ],
    dmgz_monodramon: [
      { to: 'dmgz_greymon', cm: [0, 1], blue: [14, null] },
      { to: 'dmgz_gigan', area7: true, cm: [0, 1], blue: [0, 13] },
      { to: 'dmgz_king_ghidorah', area7: true, cm: [2, 4], blue: [14, null] },
      { to: 'dmgz_rodan', frag: false, area7: true, cm: [2, 4], blue: [0, 13] },
      { to: 'dmgz_raremon', cm: [5, null], blue: [14, null] },
      { to: 'dmgz_mothra', area7: true, cm: [5, null], blue: [0, 13] }
    ],
    dmgz_little_godzilla: [
      { to: 'dmgz_godzilla_jr', cm: [0, 2], yellow: [10, null], battles: 15 },
      { to: 'dmgz_kiryu', area7: true, cm: [0, 2], yellow: [0, 9], battles: 15 },
      { to: 'dmgz_metalgreymon_g', area7: false, cm: [0, 2], yellow: [0, 9], battles: 15 },
      { to: 'dmgz_metalgreymon_g', cm: [3, 4], yellow: [10, null], battles: 15 },
      { to: 'dmgz_zilla', cm: [3, 4], yellow: [0, 9], battles: 15 }
    ],
    dmgz_greymon: [
      { to: 'dmgz_metalgreymon_g', cm: [0, 2], yellow: [10, null], battles: 15 },
      { to: 'dmgz_skullgreymon_g', cm: [3, 4], yellow: [10, null], battles: 15 },
      { to: 'dmgz_metalgreymon_va', cm: [0, 4], yellow: [0, 9], battles: 15 }
    ],
    dmgz_biollante: [
      { to: 'dmgz_space_godzilla', area7: true, cm: [0, 2], yellow: [10, null], battles: 15 },
      { to: 'dmgz_zilla', cm: [0, 2], yellow: [0, 9], battles: 15 },
      { to: 'dmgz_zilla', cm: [3, 4], battles: 15 }
    ],
    dmgz_godzillasaurus: [
      { to: 'dmgz_godzilla_jr', frag: true, cm: [0, 4], battles: 15 },
      { to: 'dmgz_godzilla_1954', frag: false, cm: [0, 2], yellow: [10, null], battles: 15 },
      { to: 'dmgz_godzilla_jr', cm: [3, 4], yellow: [10, null], battles: 15 },
      { to: 'dmgz_zilla', frag: false, cm: [0, 4], yellow: [0, 9], battles: 15 }
    ],
    dmgz_raremon: [
      { to: 'dmgz_skullgreymon_g', cm: [0, 2], yellow: [10, null], battles: 15 },
      { to: 'dmgz_mecha_king_ghidorah', area7: true, cm: [0, 2], yellow: [0, 9], battles: 15 }
    ],
    dmgz_gigan: [
      { to: 'dmgz_kiryu', area7: true, cm: [0, 2], yellow: [10, null], battles: 15 },
      { to: 'dmgz_metalgreymon_va', cm: [0, 2], yellow: [0, 9], battles: 15 },
      { to: 'dmgz_metalgreymon_va', cm: [3, 4], yellow: [10, null], battles: 15 }
    ],
    dmgz_mothra: [
      { to: 'dmgz_space_godzilla', area7: true, cm: [0, 2], yellow: [10, null], battles: 15 },
      { to: 'dmgz_fire_rodan', cm: [0, 2], yellow: [0, 9], battles: 15 },
      { to: 'dmgz_fire_rodan', cm: [3, 4], yellow: [10, null], battles: 15 }
    ],
    dmgz_king_ghidorah: [
      { to: 'dmgz_mecha_king_ghidorah', area7: true, cm: [0, 2], yellow: [10, null], battles: 15 },
      { to: 'dmgz_fire_rodan', cm: [0, 2], yellow: [0, 9], battles: 15 },
      { to: 'dmgz_fire_rodan', cm: [3, 4], yellow: [10, null], battles: 15 }
    ],
    dmgz_rodan: [
      { to: 'dmgz_fire_rodan', cm: [0, 2], yellow: [10, null], battles: 15 },
      { to: 'dmgz_metalgreymon_va', cm: [0, 2], yellow: [0, 9], battles: 15 },
      { to: 'dmgz_metalgreymon_va', cm: [3, 4], yellow: [10, null], battles: 15 }
    ],
    dmgz_godzilla_jr: [
      { to: 'dmgz_godzilla_1994', frag: true, cm: [0, 4], battles: 15 },
      { to: 'dmgz_godzilla_1994', cm: [0, 2], red: [10, null], battles: 15 },
      { to: 'dmgz_destoroyah', frag: false, cm: [0, 2], red: [0, 9], battles: 15 }
    ],
    dmgz_metalgreymon_g: [
      { to: 'dmgz_wargreymon_g', cm: [0, 2], red: [10, null], battles: 15 },
      { to: 'dmgz_godzilla_1999', cm: [0, 2], red: [0, 9], battles: 15 }
    ],
    dmgz_metalgreymon_va: [
      { to: 'dmgz_wargreymon_g', cm: [0, 1], red: [10, null], battles: 15 },
      { to: 'dmgz_wargreymon', cm: [0, 1], red: [0, 9], battles: 15 },
      { to: 'dmgz_wargreymon', cm: [2, 3], battles: 15 }
    ],
    dmgz_space_godzilla: [
      { to: 'dmgz_godzilla_1994', cm: [0, 1], red: [10, null], battles: 15 },
      { to: 'dmgz_destoroyah', cm: [0, 1], red: [0, 9], battles: 15 },
      { to: 'dmgz_destoroyah', cm: [2, 3], battles: 15 }
    ],
    dmgz_godzilla_1954: [
      { to: 'dmgz_godzilla_1999', cm: [0, 2], red: [10, null], battles: 15 },
      { to: 'dmgz_wargreymon_g', cm: [0, 2], red: [0, 9], battles: 15 }
    ],
    dmgz_skullgreymon_g: [
      { to: 'dmgz_mugendramon_mfs3', cm: [0, 2], red: [10, null], battles: 15 }
    ],
    dmgz_kiryu: [
      { to: 'dmgz_mugendramon_mfs3', cm: [0, 1], red: [10, null], battles: 15 },
      { to: 'dmgz_mechagodzilla', cm: [0, 1], red: [0, 9], battles: 15 },
      { to: 'dmgz_mechagodzilla', cm: [2, 3], battles: 15 }
    ],
    dmgz_mecha_king_ghidorah: [
      { to: 'dmgz_mechagodzilla', cm: [0, 2], battles: 15 }
    ],
    dmgz_godzilla_1994: [
      { to: 'dmgz_burning_godzilla', frag: true, cm: [0, 2], battles: 15 }
    ]
  };

  // Official 10 Quest Areas (Area 1-9 + Area F).
  var QUEST_AREAS = [
    {
      id: 'area1', label: 'AREA 1', unlock: 'bg_logo',
      rounds: [
        { mon: 'dmgz_agumon', attr: 'Vaccine', power: 10 },
        { mon: 'dmgz_baby_godzilla', attr: 'Virus', power: 14 },
        { mon: 'dmgz_greymon', attr: 'Vaccine', power: 17 }
      ]
    },
    {
      id: 'area2', label: 'AREA 2', unlock: null,
      rounds: [
        { mon: 'dmgz_monodramon', attr: 'Data', power: 14 },
        { mon: 'dmgz_raremon', attr: 'Virus', power: 18 },
        { mon: 'dmgz_biollante', attr: 'Data', power: 22 }
      ]
    },
    {
      id: 'area3', label: 'AREA 3', unlock: null,
      rounds: [
        { mon: 'dmgz_baby_godzilla', attr: 'Virus', power: 23 },
        { mon: 'dmgz_rodan', attr: 'Data', power: 32 },
        { mon: 'dmgz_mothra', attr: 'Data', power: 42 }
      ]
    },
    {
      id: 'area4', label: 'AREA 4', unlock: 'gcell_bg2',
      rounds: [
        { mon: 'dmgz_godzillasaurus', attr: 'Virus', power: 34 },
        { mon: 'dmgz_king_ghidorah', attr: 'Data', power: 40 },
        { mon: 'dmgz_fire_rodan', attr: 'Data', power: 54 },
        { mon: 'dmgz_mecha_king_ghidorah', attr: 'Data', power: 60 }
      ]
    },
    {
      id: 'area5', label: 'AREA 5', unlock: null,
      rounds: [
        { mon: 'dmgz_little_godzilla', attr: 'Virus', power: 40 },
        { mon: 'dmgz_mothra', attr: 'Data', power: 48 },
        { mon: 'dmgz_metalgreymon_va', attr: 'Vaccine', power: 72 },
        { mon: 'dmgz_space_godzilla', attr: 'Data', power: 88 }
      ]
    },
    {
      id: 'area6', label: 'AREA 6', unlock: null,
      rounds: [
        { mon: 'dmgz_agumon', attr: 'Vaccine', power: 38 },
        { mon: 'dmgz_greymon', attr: 'Vaccine', power: 54 },
        { mon: 'dmgz_skullgreymon_g', attr: 'Virus', power: 88 },
        { mon: 'dmgz_metalgreymon_g', attr: 'Vaccine', power: 110 }
      ]
    },
    {
      id: 'area7', label: 'AREA 7', unlock: 'area7_evo',
      rounds: [
        { mon: 'dmgz_king_ghidorah', attr: 'Data', power: 54 },
        { mon: 'dmgz_space_godzilla', attr: 'Data', power: 76 },
        { mon: 'dmgz_godzilla_jr', attr: 'Virus', power: 92 },
        { mon: 'dmgz_mechagodzilla', attr: 'Data', power: 116 },
        { mon: 'dmgz_destoroyah', attr: 'Data', power: 140 }
      ]
    },
    {
      id: 'area8', label: 'AREA 8', unlock: null,
      rounds: [
        { mon: 'dmgz_raremon', attr: 'Data', power: 58 },
        { mon: 'dmgz_zilla', attr: 'Virus', power: 88 },
        { mon: 'dmgz_metalgreymon_g', attr: 'Virus', power: 110 },
        { mon: 'dmgz_godzilla_1999', attr: 'Virus', power: 140 },
        { mon: 'dmgz_wargreymon_g', attr: 'Virus', power: 160 }
      ]
    },
    {
      id: 'area9', label: 'AREA 9', unlock: null,
      rounds: [
        { mon: 'dmgz_gigan', attr: 'Virus', power: 80 },
        { mon: 'dmgz_godzilla_1954', attr: 'Data', power: 110 },
        { mon: 'dmgz_skullgreymon_g', attr: 'Vaccine', power: 140 },
        { mon: 'dmgz_kiryu', attr: 'Virus', power: 160 },
        { mon: 'dmgz_mugendramon_mfs3', attr: 'Vaccine', power: 188 }
      ]
    },
    {
      id: 'areaF', label: 'AREA F', unlock: 'bg_70th',
      rounds: [
        { mon: 'dmgz_godzilla_1954', attr: 'Virus', power: 96 },
        { mon: 'dmgz_destoroyah', attr: 'Data', power: 124 },
        { mon: 'dmgz_godzilla_1994', attr: 'Virus', power: 148 },
        { mon: 'dmgz_wargreymon', attr: 'Vaccine', power: 174 },
        { mon: 'dmgz_burning_godzilla', attr: 'Virus', power: 220 }
      ]
    }
  ];

  // Random Encounter Time Groups 0..7 (minutes from midnight).
  function hm(h, m) { return h * 60 + m; }
  var ENCOUNTER_TIMES = [
    [hm(11, 19), hm(13, 12), hm(16, 4),  hm(18, 27)],
    [hm(10, 43), hm(14, 27), hm(16, 55), hm(19, 4)],
    [hm(11, 47), hm(13, 19), hm(15, 37), hm(17, 26), hm(19, 51)],
    [hm(9, 47),  hm(12, 10), hm(14, 44), hm(18, 3),  hm(20, 20)],
    [hm(11, 19), hm(14, 7),  hm(16, 29), hm(18, 9),  hm(20, 48)],
    [hm(10, 12), hm(13, 12), hm(15, 9),  hm(17, 6),  hm(19, 4),  hm(21, 12)],
    [hm(9, 47),  hm(12, 10), hm(13, 52), hm(16, 4),  hm(17, 46), hm(20, 20)],
    [hm(10, 43), hm(12, 33), hm(14, 27), hm(16, 55), hm(18, 27), hm(20, 48)]
  ];

  // Random Encounter Opponent Groups 0..7 (16 slots each; null = skip).
  var ENCOUNTER_OPPONENTS = [
    ['dmgz_baby_godzilla', 'dmgz_agumon', null, 'dmgz_little_godzilla', 'dmgz_mothra', null, 'dmgz_agumon', 'dmgz_monodramon', 'dmgz_baby_godzilla', null, 'dmgz_monodramon', 'dmgz_baby_godzilla', null, 'dmgz_raremon', 'dmgz_agumon', null],
    ['dmgz_biollante', null, 'dmgz_baby_godzilla', 'dmgz_greymon', null, 'dmgz_little_godzilla', 'dmgz_godzilla_jr', 'dmgz_raremon', null, 'dmgz_godzillasaurus', 'dmgz_agumon', 'dmgz_king_ghidorah', null, 'dmgz_skullgreymon_g', null, 'dmgz_gigan'],
    ['dmgz_rodan', 'dmgz_mothra', null, 'dmgz_monodramon', 'dmgz_zilla', null, 'dmgz_little_godzilla', 'dmgz_gigan', null, 'dmgz_space_godzilla', 'dmgz_agumon', null, 'dmgz_biollante', 'dmgz_baby_godzilla', null, 'dmgz_king_ghidorah'],
    ['dmgz_space_godzilla', null, 'dmgz_godzilla_1954', 'dmgz_kiryu', 'dmgz_mecha_king_ghidorah', null, 'dmgz_destoroyah', null, 'dmgz_mothra', 'dmgz_metalgreymon_g', null, 'dmgz_fire_rodan', 'dmgz_king_ghidorah', null, 'dmgz_metalgreymon_va', 'dmgz_zilla'],
    ['dmgz_metalgreymon_g', 'dmgz_gigan', null, 'dmgz_godzilla_jr', 'dmgz_fire_rodan', 'dmgz_metalgreymon_va', null, 'dmgz_little_godzilla', 'dmgz_kiryu', null, 'dmgz_godzilla_1954', 'dmgz_skullgreymon_g', null, 'dmgz_godzilla_1994', 'dmgz_mecha_king_ghidorah', null],
    [null, 'dmgz_biollante', 'dmgz_godzilla_1954', null, 'dmgz_mechagodzilla', 'dmgz_space_godzilla', 'dmgz_zilla', null, 'dmgz_skullgreymon_g', 'dmgz_mecha_king_ghidorah', 'dmgz_kiryu', null, 'dmgz_godzilla_jr', null, 'dmgz_godzilla_1994', 'dmgz_mothra'],
    ['dmgz_kiryu', null, 'dmgz_little_godzilla', 'dmgz_mechagodzilla', null, 'dmgz_godzilla_1994', 'dmgz_skullgreymon_g', null, 'dmgz_space_godzilla', 'dmgz_godzilla_jr', null, 'dmgz_mugendramon_mfs3', 'dmgz_fire_rodan', 'dmgz_zilla', null, 'dmgz_wargreymon_g'],
    ['dmgz_space_godzilla', 'dmgz_metalgreymon_g', null, 'dmgz_mugendramon_mfs3', 'dmgz_fire_rodan', null, 'dmgz_godzilla_1999', 'dmgz_mecha_king_ghidorah', 'dmgz_godzilla_jr', null, 'dmgz_space_godzilla', 'dmgz_king_ghidorah', 'dmgz_godzilla_1994', 'dmgz_wargreymon_g', null, 'dmgz_zilla']
  ];

  function monster(id) {
    return MONSTERS[id] || null;
  }

  function shellByEgg(eggKind) {
    var k = String(eggKind || '');
    if (k === SHELLS.classic.eggKind || k === SHELLS.classic.id) return SHELLS.classic;
    return SHELLS.black;
  }

  var api = {
    FAMILY: FAMILY,
    SHELLS: SHELLS,
    STAGE_HOURS: STAGE_HOURS,
    POOP_SEC: POOP_SEC,
    POWER_BONUS: POWER_BONUS,
    GCELL: GCELL,
    FRAGMENT_RATE: FRAGMENT_RATE,
    TRAITED_RATE: TRAITED_RATE,
    MONSTER_LIST: MONSTER_LIST,
    MONSTERS: MONSTERS,
    EVOLUTIONS: EVOLUTIONS,
    QUEST_AREAS: QUEST_AREAS,
    ENCOUNTER_TIMES: ENCOUNTER_TIMES,
    ENCOUNTER_OPPONENTS: ENCOUNTER_OPPONENTS,
    clampGCells: clampGCells,
    gCellsTier: gCellsTier,
    gCellsBreakdown: gCellsBreakdown,
    monster: monster,
    shellByEgg: shellByEgg
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.DmgzData = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

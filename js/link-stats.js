/**
 * Link-battle HP, attack and evade.
 * Supports both single move strings ('A'/'B'/'C') and mash-charge round payloads
 * ({ a, b, c, total, main }).
 */
(function (root) {
  'use strict';
  var BANDS = {
    aegisdramon: { hp:[63,72], atk:[12,14], ev:[3,5], attr:'vaccine', stage:'mega' },
    agumon: { hp:[9,23], atk:[4,6], ev:[0,1], attr:'vaccine', stage:'rookie' },
    airdramon: { hp:[18,30], atk:[6,7], ev:[3,4], attr:'vaccine', stage:'champion' },
    alphamon: { hp:[84,90], atk:[14,16], ev:[5,6], attr:'vaccine', stage:'mega' },
    andromon: { hp:[30,42], atk:[7,9], ev:[2,3], attr:'vaccine', stage:'ultimate' },
    angemon: { hp:[27,42], atk:[6,10], ev:[1,2], attr:'vaccine', stage:'champion' },
    apollomon: { hp:[66,84], atk:[12,16], ev:[5,6], attr:'vaccine', stage:'mega' },
    bakemon: { hp:[20,32], atk:[5,8], ev:[1,2], attr:'virus', stage:'champion' },
    banchomamemon: { hp:[63,78], atk:[14,16], ev:[5,7], attr:'data', stage:'mega' },
    bancholeomon: { hp:[72,90], atk:[14,16], ev:[5,7], attr:'vaccine', stage:'mega' },
    baohackmon: { hp:[27,42], atk:[8,10], ev:[2,3], attr:'data', stage:'champion' },
    betamon: { hp:[9,23], atk:[2,3], ev:[0,1], attr:'virus', stage:'rookie' },
    birdramon: { hp:[20,32], atk:[5,8], ev:[3,4], attr:'vaccine', stage:'champion' },
    bloomlordmon: { hp:[66,84], atk:[12,16], ev:[5,7], attr:'vaccine', stage:'mega' },
    blitzgreymon: { hp:[66,84], atk:[12,16], ev:[5,7], attr:'virus', stage:'mega' },
    breakdramon: { hp:[72,90], atk:[14,16], ev:[4,6], attr:'virus', stage:'mega' },
    centalmon: { hp:[20,32], atk:[5,8], ev:[1,2], attr:'data', stage:'champion' },
    chimairamon: { hp:[38,53], atk:[10,14], ev:[2,3], attr:'data', stage:'ultimate' },
    cockatrimon: { hp:[34,53], atk:[3,5], ev:[1,2], attr:'data', stage:'champion' },
    coelamon: { hp:[20,32], atk:[5,8], ev:[1,2], attr:'data', stage:'champion' },
    coredramon_blue: { hp:[27,42], atk:[6,10], ev:[2,3], attr:'vaccine', stage:'champion' },
    coredramon_green: { hp:[33,48], atk:[6,10], ev:[1,2], attr:'virus', stage:'champion' },
    coronamon: { hp:[9,23], atk:[5,7], ev:[0,1], attr:'vaccine', stage:'rookie' },
    crescemon: { hp:[45,63], atk:[10,14], ev:[3,4], attr:'data', stage:'ultimate' },
    cresgarurumon: { hp:[66,84], atk:[12,16], ev:[5,7], attr:'data', stage:'mega' },
    cyclomon: { hp:[27,42], atk:[8,10], ev:[1,2], attr:'virus', stage:'champion' },
    darkdramon: { hp:[66,84], atk:[12,16], ev:[5,7], attr:'virus', stage:'mega' },
    darktyranomon: { hp:[33,48], atk:[8,10], ev:[1,2], attr:'virus', stage:'champion' },
    deltamon: { hp:[27,42], atk:[6,10], ev:[1,2], attr:'virus', stage:'champion' },
    devidramon: { hp:[27,42], atk:[8,10], ev:[2,3], attr:'virus', stage:'champion' },
    devimon: { hp:[21,36], atk:[6,8], ev:[3,4], attr:'virus', stage:'champion' },
    dianamon: { hp:[66,84], atk:[12,16], ev:[5,6], attr:'data', stage:'mega' },
    digitamamon: { hp:[38,53], atk:[10,14], ev:[2,3], attr:'data', stage:'ultimate' },
    ebemon: { hp:[69,84], atk:[12,16], ev:[4,6], attr:'virus', stage:'mega' },
    dorugamon: { hp:[27,42], atk:[8,10], ev:[1,2], attr:'data', stage:'champion' },
    doruguremon: { hp:[45,63], atk:[12,14], ev:[2,3], attr:'data', stage:'ultimate' },
    dorumon: { hp:[12,26], atk:[5,7], ev:[1,2], attr:'data', stage:'rookie' },
    dracomon: { hp:[12,26], atk:[4,6], ev:[0,1], attr:'data', stage:'rookie' },
    drimogemon: { hp:[20,32], atk:[8,13], ev:[1,2], attr:'data', stage:'champion' },
    duramon: { hp:[45,63], atk:[12,14], ev:[2,3], attr:'vaccine', stage:'ultimate' },
    durandamon: { hp:[66,84], atk:[14,16], ev:[5,7], attr:'vaccine', stage:'mega' },
    elecmon: { hp:[5,12], atk:[4,6], ev:[0,1], attr:'data', stage:'rookie' },
    etemon: { hp:[30,42], atk:[10,14], ev:[2,3], attr:'virus', stage:'ultimate' },
    examon: { hp:[96,99], atk:[14,15], ev:[6,6], attr:'data', stage:'super' },
    extyranomon: { hp:[51,69], atk:[10,14], ev:[2,3], attr:'vaccine', stage:'ultimate' },
    firamon: { hp:[27,42], atk:[8,10], ev:[1,2], attr:'vaccine', stage:'champion' },
    flaremon: { hp:[45,63], atk:[11,14], ev:[3,4], attr:'vaccine', stage:'ultimate' },
    flymon: { hp:[24,39], atk:[6,10], ev:[2,3], attr:'virus', stage:'champion' },
    gabumon: { hp:[18,30], atk:[3,5], ev:[1,1], attr:'data', stage:'rookie' },
    gaioumon: { hp:[72,90], atk:[14,16], ev:[4,6], attr:'virus', stage:'mega' },
    gankoomon: { hp:[69,84], atk:[12,16], ev:[5,7], attr:'data', stage:'mega' },
    garurumon: { hp:[21,36], atk:[6,8], ev:[3,4], attr:'vaccine', stage:'champion' },
    garurumon_anime: { hp:[21,36], atk:[6,8], ev:[3,4], attr:'vaccine', stage:'champion' },
    gazimon: { hp:[9,23], atk:[4,6], ev:[0,1], attr:'virus', stage:'rookie' },
    giromon: { hp:[23,32], atk:[10,14], ev:[2,3], attr:'vaccine', stage:'ultimate' },
    gokumon: { hp:[69,84], atk:[12,16], ev:[4,6], attr:'virus', stage:'mega' },
    gizamon: { hp:[6,20], atk:[4,6], ev:[1,2], attr:'virus', stage:'rookie' },
    gracenovamon: { hp:[99,105], atk:[15,16], ev:[6,7], attr:'vaccine', stage:'super' },
    greymon: { hp:[27,42], atk:[6,10], ev:[1,2], attr:'vaccine', stage:'champion' },
    greymon_anime: { hp:[27,42], atk:[6,10], ev:[1,2], attr:'vaccine', stage:'champion' },
    groundramon: { hp:[51,69], atk:[10,14], ev:[2,3], attr:'virus', stage:'ultimate' },
    hackmon: { hp:[9,23], atk:[5,7], ev:[1,2], attr:'data', stage:'rookie' },
    hiandromon: { hp:[69,84], atk:[12,16], ev:[5,7], attr:'vaccine', stage:'mega' },
    jesmon: { hp:[84,90], atk:[14,16], ev:[5,6], attr:'data', stage:'mega' },
    kabuterimon: { hp:[27,42], atk:[6,10], ev:[1,2], attr:'vaccine', stage:'champion' },
    kingetemon: { hp:[66,84], atk:[12,16], ev:[5,7], attr:'virus', stage:'mega' },
    kunemon: { hp:[9,23], atk:[2,3], ev:[0,1], attr:'virus', stage:'rookie' },
    kuwagamon: { hp:[27,42], atk:[6,10], ev:[1,2], attr:'virus', stage:'champion' },
    lasttyranomon: { hp:[72,84], atk:[12,14], ev:[5,6], attr:'virus', stage:'super' },
    lekismon: { hp:[27,42], atk:[7,10], ev:[2,3], attr:'data', stage:'champion' },
    leomon: { hp:[20,32], atk:[8,13], ev:[1,2], attr:'vaccine', stage:'champion' },
    lunamon: { hp:[6,20], atk:[4,6], ev:[1,2], attr:'data', stage:'rookie' },
    mamemon: { hp:[23,32], atk:[10,14], ev:[2,3], attr:'data', stage:'ultimate' },
    megadramon: { hp:[45,63], atk:[10,14], ev:[2,3], attr:'virus', stage:'ultimate' },
    meicoomon: { hp:[27,42], atk:[7,10], ev:[1,2], attr:'free', stage:'champion' },
    meicrackmon: { hp:[45,63], atk:[12,14], ev:[2,3], attr:'vaccine', stage:'ultimate' },
    meramon: { hp:[14,21], atk:[8,13], ev:[1,2], attr:'data', stage:'champion' },
    metalgarurumon: { hp:[66,84], atk:[12,16], ev:[5,7], attr:'data', stage:'mega' },
    metalgreymon: { hp:[38,53], atk:[8,12], ev:[2,3], attr:'virus', stage:'ultimate' },
    metalgreymon_va: { hp:[54,72], atk:[8,12], ev:[2,3], attr:'vaccine', stage:'ultimate' },
    metalmamemon: { hp:[23,32], atk:[10,14], ev:[2,3], attr:'data', stage:'ultimate' },
    metaltyranomon: { hp:[33,54], atk:[8,12], ev:[4,5], attr:'vaccine', stage:'ultimate' },
    mojyamon: { hp:[27,42], atk:[5,8], ev:[1,2], attr:'vaccine', stage:'champion' },
    monochromon: { hp:[27,42], atk:[5,8], ev:[1,2], attr:'data', stage:'champion' },
    monzaemon: { hp:[38,53], atk:[8,12], ev:[2,3], attr:'vaccine', stage:'ultimate' },
    mugendramon: { hp:[66,84], atk:[12,14], ev:[4,6], attr:'virus', stage:'mega' },
    nanimon: { hp:[14,27], atk:[3,6], ev:[0,1], attr:'virus', stage:'champion' },
    nanomon: { hp:[45,57], atk:[10,14], ev:[3,4], attr:'virus', stage:'ultimate' },
    numemon: { hp:[14,27], atk:[3,6], ev:[0,1], attr:'virus', stage:'champion' },
    ogremon: { hp:[34,53], atk:[8,13], ev:[1,2], attr:'virus', stage:'champion' },
    omegamon: { hp:[96,99], atk:[14,14], ev:[6,6], attr:'vaccine', stage:'super' },
    omegamon_alters: { hp:[96,99], atk:[14,14], ev:[6,6], attr:'virus', stage:'super' },
    palmon: { hp:[5,12], atk:[2,3], ev:[0,1], attr:'data', stage:'rookie' },
    patamon: { hp:[6,15], atk:[4,4], ev:[2,3], attr:'vaccine', stage:'rookie' },
    piccolomon: { hp:[23,32], atk:[8,12], ev:[4,5], attr:'data', stage:'ultimate' },
    pinochimon: { hp:[69,81], atk:[10,14], ev:[4,6], attr:'virus', stage:'mega' },
    piyomon: { hp:[5,12], atk:[2,3], ev:[2,3], attr:'vaccine', stage:'rookie' },
    plotmon: { hp:[6,20], atk:[3,5], ev:[1,2], attr:'vaccine', stage:'rookie' },
    raidenmon: { hp:[66,84], atk:[12,16], ev:[4,6], attr:'virus', stage:'mega' },
    raremon: { hp:[18,33], atk:[4,7], ev:[0,1], attr:'virus', stage:'champion' },
    rasielmon: { hp:[69,87], atk:[12,16], ev:[6,7], attr:'vaccine', stage:'mega' },
    saviorhackmon: { hp:[45,63], atk:[12,14], ev:[3,4], attr:'data', stage:'ultimate' },
    seadramon: { hp:[27,42], atk:[5,8], ev:[1,2], attr:'data', stage:'champion' },
    shellmon: { hp:[27,42], atk:[5,8], ev:[1,2], attr:'data', stage:'champion' },
    shinmonzaemon: { hp:[69,84], atk:[12,16], ev:[4,6], attr:'vaccine', stage:'mega' },
    skullgreymon: { hp:[38,53], atk:[10,14], ev:[2,3], attr:'virus', stage:'ultimate' },
    skullmammon: { hp:[69,84], atk:[12,16], ev:[4,6], attr:'vaccine', stage:'mega' },
    slayerdramon: { hp:[72,90], atk:[14,16], ev:[6,7], attr:'vaccine', stage:'mega' },
    sukamon: { hp:[14,27], atk:[3,6], ev:[0,1], attr:'virus', stage:'champion' },
    titamon: { hp:[72,90], atk:[14,16], ev:[4,6], attr:'virus', stage:'mega' },
    tuskmon: { hp:[30,45], atk:[6,10], ev:[1,2], attr:'virus', stage:'champion' },
    tyranomon: { hp:[33,48], atk:[4,6], ev:[1,2], attr:'vaccine', stage:'champion' },
    unimon: { hp:[27,42], atk:[5,8], ev:[3,4], attr:'vaccine', stage:'champion' },
    vademon: { hp:[38,53], atk:[8,12], ev:[2,3], attr:'virus', stage:'ultimate' },
    vegimon: { hp:[20,32], atk:[3,5], ev:[1,2], attr:'virus', stage:'champion' },
    wargreymon: { hp:[66,84], atk:[12,16], ev:[5,7], attr:'vaccine', stage:'mega' },
    weregarurumon: { hp:[35,54], atk:[10,11], ev:[4,5], attr:'vaccine', stage:'ultimate' },
    whamon: { hp:[34,53], atk:[3,5], ev:[1,2], attr:'vaccine', stage:'champion' },
    wingdramon: { hp:[42,60], atk:[10,14], ev:[3,4], attr:'vaccine', stage:'ultimate' },
    yukidarumon: { hp:[20,32], atk:[3,5], ev:[1,2], attr:'vaccine', stage:'champion' },
    zubaeagermon: { hp:[27,42], atk:[8,10], ev:[1,2], attr:'vaccine', stage:'champion' },
    zubamon: { hp:[9,23], atk:[5,7], ev:[0,1], attr:'vaccine', stage:'rookie' },
  };
  var BEATS = { vaccine: 'virus', virus: 'data', data: 'vaccine' };
  var STAGE_RANK = { rookie: 1, champion: 2, ultimate: 3, mega: 4, super: 5 };

  /* v220: tiered link-battle HP. Soft floor keeps 80% of the raised value, 20% pulled to the stage average. */
  var STAGE_HP_MULT = { rookie: 2.35, champion: 1.65, ultimate: 1.45, mega: 1.00, super: 1.00 };
  var STAGE_AVG_HP = (function () {
    var sum = {};
    var cnt = {};
    var id, b, st;
    for (id in BANDS) {
      if (!Object.prototype.hasOwnProperty.call(BANDS, id)) continue;
      b = BANDS[id];
      st = b.stage;
      if (!st || !b.hp) continue;
      sum[st] = (sum[st] || 0) + (b.hp[0] + b.hp[1]) / 2;
      cnt[st] = (cnt[st] || 0) + 1;
    }
    var avg = {};
    for (st in sum) {
      if (Object.prototype.hasOwnProperty.call(sum, st)) avg[st] = sum[st] / cnt[st];
    }
    return avg;
  })();

  function calcBattleHp(rawHp, stage) {
    var v = rawHp | 0;
    if (v <= 0) return 0;
    if (stage && Object.prototype.hasOwnProperty.call(STAGE_HP_MULT, stage) &&
        Object.prototype.hasOwnProperty.call(STAGE_AVG_HP, stage)) {
      return Math.max(10, Math.round((v * 0.8 + STAGE_AVG_HP[stage] * 0.2) * STAGE_HP_MULT[stage]));
    }
    return Math.max(1, Math.round(v * 1.5));
  }

  function maxLevel(start, cap) {
    var d = (cap | 0) - (start | 0);
    if (d <= 0) return 0;
    return Math.ceil(d / 3);
  }

  function statAt(level, maxL, start, cap, grain) {
    if (cap < start) cap = start;
    if (maxL <= 0 || level >= maxL) return cap;
    if (level <= 0) return start;
    var steps = (cap - start) / grain;
    var idx = Math.round(level / maxL * steps);
    var v = start + idx * grain;
    if (v > cap) v = cap;
    if (v < start) v = start;
    return v;
  }

  function points(c) {
    c = c || {};
    var mistakes = (c.calls || 0) + (c.sleepDist || 0);
    var p = (c.stageTrainOk || 0) * 2 + (c.stageWins || 0) - (c.stageLosses || 0) - mistakes;
    return p < 0 ? 0 : p;
  }

  function current(monId, counters) {
    var b = BANDS[monId];
    if (!b) return null;
    var maxL = maxLevel(b.hp[0], b.hp[1]);
    var p = points(counters);
    var level = Math.min(maxL, Math.floor(p / 4));
    return {
      hp: statAt(level, maxL, b.hp[0], b.hp[1], 3),
      atk: statAt(level, maxL, b.atk[0], b.atk[1], 2),
      ev: statAt(level, maxL, b.ev[0], b.ev[1], 1),
      attr: b.attr,
      stage: b.stage,
      level: level,
      points: p,
      maxLevel: maxL,
      hpCap: b.hp[1],
      atkCap: b.atk[1],
      evCap: b.ev[1]
    };
  }

  function beats(attr, foe) {
    return !!attr && BEATS[attr] === foe;
  }

  /* 連打蓄力換算：每回合有效連打數上限 48 下，4下+1、16下+2、36下+3 */
  function mashCharge(total) {
    var t = Math.max(0, Math.min(48, total | 0));
    return Math.min(3, Math.floor(Math.sqrt(t) / 2));
  }

  /* 支援單一字串 ('A'/'B'/'C') 或連打物件 ({ a, b, c, total, main }) */
  function normalizeMove(move) {
    if (move && typeof move === 'object') {
      var a = Math.max(0, move.a | 0);
      var b = Math.max(0, move.b | 0);
      var c = Math.max(0, move.c | 0);
      var total = move.total != null ? Math.max(0, move.total | 0) : (a + b + c);
      var main = move.main;
      if (main !== 'A' && main !== 'B' && main !== 'C') {
        if (b > a && b >= c) main = 'B';
        else if (c > a && c > b) main = 'C';
        else main = 'A';
      }
      return { key: main, charge: mashCharge(total), total: total };
    }
    var k = (move === 'B' || move === 'C') ? move : 'A';
    return { key: k, charge: 0, total: 0 };
  }

  function isClockwise(prevKey, currKey) {
    return (prevKey === 'A' && currKey === 'B') ||
           (prevKey === 'B' && currKey === 'C') ||
           (prevKey === 'C' && currKey === 'A');
  }

  /* 順時針輪轉 (A->B->C) 且兩回合皆連打 >= 4 下時觸發聯招倍率，不連乘疊加 */
  function pairBonus(prev2Move, prevMove, currMove) {
    if (!prevMove || !currMove) return 0;
    var p1 = normalizeMove(prevMove);
    var c = normalizeMove(currMove);
    if (p1.total < 4 || c.total < 4) return 0;
    return isClockwise(p1.key, c.key) ? 1 : 0;
  }

  function hit(move, atk, foeEvade, attr, foeAttr, bonus) {
    var m = normalizeMove(move);
    var key = m.key;
    var hasPair = (bonus | 0) > 0;
    var baseAtk = (atk | 0) + m.charge;
    var ev = Math.max(0, foeEvade | 0);
    var dmg;

    if (key === 'C') {
      var raw = Math.max(1, baseAtk - Math.floor(ev * 0.7));
      var p = Math.max(1, baseAtk);
      dmg = Math.max(1, Math.round(raw * (0.75 + 0.25 * (p / (p + ev)))));
    } else {
      var mod = 0;
      if (key === 'B') {
        if (beats(attr, foeAttr)) mod = 1;
        else if (beats(foeAttr, attr)) mod = -1;
      }
      dmg = Math.max(1, baseAtk + mod - Math.floor(ev * 0.8));
    }

    if (hasPair) {
      var scaled = Math.round(dmg * 1.1);
      dmg = Math.max(dmg + 1, scaled);
    }
    return dmg;
  }

  function dodgeRoll(seed, round, attacker) {
    var x = (seed | 0) >>> 0;
    x ^= Math.imul(round | 0, 0x9e3779b1);
    x ^= attacker === 'b' ? 0x85ebca6b : 0x27d4eb2f;
    x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
    x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
    return (x ^ (x >>> 16)) >>> 0;
  }

  function strikePower(move, atk, attr, foeAttr, bonus) {
    var m = normalizeMove(move);
    if (m.key === 'C') return null;
    var mod = 0;
    if (m.key === 'B') {
      if (beats(attr, foeAttr)) mod = 1;
      else if (beats(foeAttr, attr)) mod = -1;
    }
    return Math.max(1, (atk | 0) + m.charge + (bonus | 0) + mod);
  }

  function dodged(move, atk, foeEvade, attr, foeAttr, seed, round, attacker, bonus) {
    var power = strikePower(move, atk, attr, foeAttr, bonus);
    if (power == null) return false;
    var ev = Math.max(0, foeEvade | 0);
    var span = power + ev;
    if (span <= 0) return false;
    var rate = Math.min(0.32, ev / span);
    var threshold = Math.floor(rate * 4294967296);
    return dodgeRoll(seed, round, attacker) < threshold;
  }

  function swing(move, atk, foeEvade, attr, foeAttr, seed, round, attacker, bonus) {
    if (dodged(move, atk, foeEvade, attr, foeAttr, seed, round, attacker, bonus)) return 0;
    return hit(move, atk, foeEvade, attr, foeAttr, bonus);
  }

  function cmp(x, y) {
    if (x > y) return 'a';
    if (x < y) return 'b';
    return '';
  }

  function tieScore(x) {
    var hp = (x.hp | 0);
    var atk = (x.atk | 0);
    var ev = (x.ev | 0);
    var dmg = (x.dmg | 0);
    var mashTotal = (x.mashTotal | 0);
    /* v221: damage dealt counts as a share of the foe's max HP, so a low-HP monster gets no raw-damage edge. */
    var foeMaxHp = +x.foeMaxHp;
    var dmgTerm = (foeMaxHp > 0) ? (dmg / foeMaxHp) * 40 : dmg * 1.5;
    return (hp * 10) + (atk * 4) + (ev * 3) + dmgTerm + (mashTotal * 0.25);
  }

  function tiebreak(a, b, seed) {
    var hpCmp = cmp(a.hp, b.hp);
    if (hpCmp) return hpCmp;

    var scoreCmp = cmp(tieScore(a), tieScore(b));
    if (scoreCmp) return scoreCmp;

    var advA = beats(a.attr, b.attr);
    var advB = beats(b.attr, a.attr);
    if (advA && !advB) return 'a';
    if (advB && !advA) return 'b';

    var st = cmp(STAGE_RANK[a.stage] || 0, STAGE_RANK[b.stage] || 0);
    if (st) return st;
    var tr = cmp(a.train || 0, b.train || 0);
    if (tr) return tr;
    var w = cmp(a.wins || 0, b.wins || 0);
    if (w) return w;
    return ((seed || 0) % 2 === 0) ? 'a' : 'b';
  }

  /* 1. 殘血連打加成：HP < 50% 時同時增加「額外傷害」與「額外閃避率」 */
  function desperateMashBonus(hp, maxHp, mashTotal) {
    var cur = Math.max(0, hp | 0);
    var max = Math.max(1, maxHp | 0);
    var mash = Math.max(0, mashTotal | 0);
    var threshold = 0.5; // 4回合制改為 50% 觸發，避免直接被秒跳過殘血期
    if (cur <= 0 || (cur / max) >= threshold) {
      return { active: false, bonusDmg: 0, bonusDodge: 0 };
    }
    var urgency = (threshold - (cur / max)) / threshold; // 0 ~ 1
    var steps = Math.min(4, Math.floor(mash / 4));
    return {
      active: true,
      bonusDmg: 1 + steps + Math.round(urgency * 2),
      bonusDodge: Math.min(0.24, 0.06 + steps * 0.025 + urgency * 0.05)
    };
  }

  /* 2. 連擊達標才觸發剋制 / 強化：連擊越多，剋制倍率、連擊倍率與破防越高 */
  function comboThresholdBoost(mashTotal, attr, foeAttr, threshold) {
    var limit = threshold || 12;
    var mash = Math.max(0, mashTotal | 0);
    if (mash < limit) {
      return {
        unlocked: false,
        attrScale: 1,
        comboScale: 1,
        evBreak: 0
      };
    }

    // 超過門檻的連擊數（例如達標 12 下後，打到 24 下時 over = 12）
    var over = mash - limit;

    // 連擊越多，基礎連擊倍率越高：每多 1 下 +0.015，最高 +0.30（1.30x）
    var comboBonus = Math.min(0.30, over * 0.015);
    var comboScale = Number((1 + comboBonus).toFixed(4));

    // 若有屬性剋制，額外再隨連擊上升：基礎 1.15x，每多 1 下再 +0.02，最高額外 +0.35（最高 1.50x）
    var hasAdv = !!attr && beats(attr, foeAttr);
    var advBonus = hasAdv ? (0.15 + Math.min(0.35, over * 0.02)) : 0;
    var attrScale = Number((1 + advBonus).toFixed(4));

    // 破防（降低對手閃避）也隨連擊數上升：基礎 1，每 4 下額外 +1，最高減 5 點閃避
    var evBreak = Math.min(5, 1 + Math.floor(over / 4));

    return {
      unlocked: true,
      attrScale: attrScale,
      comboScale: comboScale,
      evBreak: evBreak
    };
  }

  /* 3. 有條件拉高暴擊率（最高封頂 30% = 0.3） */
  function conditionalCritRate(mashTotal, isDesperate, threshold) {
    var limit = threshold || 12;
    var mash = Math.max(0, mashTotal | 0);
    var rate = 0;
    if (mash >= limit) rate += 0.15;
    if (isDesperate) rate += 0.15;
    return Math.min(0.3, Number(rate.toFixed(4)));
  }

  function critRoll(seed, round, attacker) {
    var x = (seed | 0) >>> 0;
    x ^= Math.imul(round | 0, 0x517cc1b7);
    x ^= attacker === 'b' ? 0x9e3779b9 : 0x85ebca6b;
    x = Math.imul(x ^ (x >>> 15), 0x2c1b3c6d);
    x = Math.imul(x ^ (x >>> 12), 0x297a2d39);
    return ((x ^ (x >>> 15)) >>> 0) / 4294967296;
  }

  /* 整合單次攻擊：回傳最終傷害與是否暴擊 */
  function swingWithMechanics(move, ctx, seed, round, attacker, bonus) {
    var m = normalizeMove(move);
    var atkDesp = desperateMashBonus(ctx.atkHp, ctx.atkMaxHp, m.total);
    var defDesp = desperateMashBonus(ctx.defHp, ctx.defMaxHp, ctx.defMash || 0);
    var combo = comboThresholdBoost(m.total, ctx.attr, ctx.foeAttr, 16);

    var effEv = Math.max(0, (ctx.foeEv | 0) - combo.evBreak);
    var power = strikePower(move, ctx.atk, ctx.attr, ctx.foeAttr, bonus);
    if (power != null) {
      var span = power + effEv;
      if (span > 0) {
        var baseDodge = Math.min(0.32, effEv / span);
        var totalDodge = Math.min(0.85, baseDodge + (defDesp.active ? defDesp.bonusDodge : 0));
        if (dodgeRoll(seed, round, attacker) < Math.floor(totalDodge * 4294967296)) {
          return { dmg: 0, dodged: true, crit: false };
        }
      }
    } else if (defDesp.active) {
      /* C key stays 100% undodgeable unless the defender is desperate; then it eats half the desperate dodge. */
      if (dodgeRoll(seed, round, attacker) < Math.floor((defDesp.bonusDodge * 0.5) * 4294967296)) {
        return { dmg: 0, dodged: true, crit: false };
      }
    }

    var baseDmg = hit(move, ctx.atk, effEv, ctx.attr, ctx.foeAttr, bonus);
    var scaledDmg = Math.round(baseDmg * combo.attrScale * combo.comboScale);
    if (combo.unlocked && beats(ctx.attr, ctx.foeAttr)) {
      scaledDmg = Math.max(baseDmg + 1, scaledDmg);
    }
    if (atkDesp.active) {
      scaledDmg += atkDesp.bonusDmg;
    }

    var critRate = conditionalCritRate(m.total, atkDesp.active, 16);
    var isCrit = critRate > 0 && critRoll(seed, round, attacker) < critRate;
    var finalDmg = Math.max(1, isCrit ? Math.round(scaledDmg * 1.4) : scaledDmg);

    return { dmg: finalDmg, dodged: false, crit: isCrit };
  }

  var api = {
    BANDS: BANDS,
    STAGE_HP_MULT: STAGE_HP_MULT,
    STAGE_AVG_HP: STAGE_AVG_HP,
    calcBattleHp: calcBattleHp,
    maxLevel: maxLevel,
    statAt: statAt,
    points: points,
    current: current,
    mashCharge: mashCharge,
    normalizeMove: normalizeMove,
    pairBonus: pairBonus,
    hit: hit,
    dodged: dodged,
    swing: swing,
    beats: beats,
    tiebreak: tiebreak,
    tieScore: tieScore,
    desperateMashBonus: desperateMashBonus, 
    comboThresholdBoost: comboThresholdBoost, 
    conditionalCritRate: conditionalCritRate, 
    swingWithMechanics: swingWithMechanics,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.LinkStats = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
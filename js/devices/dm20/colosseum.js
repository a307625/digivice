/**
 * Digital Monster Ver.20th (DM20 brick) — Phase 2C (v224).
 * Colosseum (Single / Tag, 100 rounds each, Start / Continue), device-wide
 * S / T battle record (capped at 999), 4-tab Album (DIGI / COPY / REC / NAME),
 * Tamer Name, Copymon stock (max 2) and Jogress (5 Tag battles together).
 * Pure helpers: no DOM, no load-time dependencies (EvolutionData and
 * Dm20Battle are looked up lazily). Classic script (iOS 15 Safari), ES5.
 */
(function (root) {
  'use strict';

  var ROUNDS = 100;
  var CAP = 999;
  var ALBUM_TABS = ['DIGI', 'COPY', 'REC', 'NAME'];
  var DEFAULT_TAMER = 'DM20';
  var STAGE_RANK = { egg: 0, baby1: 1, baby2: 2, rookie: 3, champion: 4, ultimate: 5, mega: 6, super: 7 };
  /* Round tiers: Rookie 1-15, Champion 16-45, Ultimate 46-75, Mega 76-95,
     Super Ultimate bosses 96-100. */
  var TIERS = [
    { stage: 'rookie', from: 1, to: 15 },
    { stage: 'champion', from: 16, to: 45 },
    { stage: 'ultimate', from: 46, to: 75 },
    { stage: 'mega', from: 76, to: 95 },
    { stage: 'super', from: 96, to: 100 }
  ];
  /* Official Ver.20th Single Colosseum 100-round fixed opponent table
     (Humulos Digimon Original / DM20 Colosseum Battles, Rounds 1–100). */
  var SINGLE_ROSTER = [
    'kunemon', 'palmon', 'betamon', 'patamon', 'plotmon',
    'elecmon', 'piyomon', 'gizamon', 'gabumon', 'gazimon',
    'agumon', 'numemon', 'vegimon', 'sukamon', 'nanimon',
    'raremon', 'birdramon', 'shellmon', 'flymon', 'airdramon',
    'coelamon', 'coronamon', 'lunamon', 'seadramon', 'whamon',
    'drimogemon', 'mojyamon', 'deltamon', 'yukidarumon', 'bakemon',
    'meramon', 'kuwagamon', 'tuskmon', 'unimon', 'devidramon',
    'devimon', 'monochromon', 'darktyranomon', 'hackmon', 'dracomon',
    'ogremon', 'leomon', 'dorumon', 'zubamon', 'kabuterimon',
    'angemon', 'giromon', 'nanomon', 'tyranomon', 'garurumon',
    'centalmon', 'cockatrimon', 'cyclomon', 'mamemon', 'metalmamemon',
    'piccolomon', 'meicoomon', 'vademon', 'etemon', 'baohackmon',
    'monzaemon', 'digitamamon', 'extyranomon', 'megadramon', 'metaltyranomon',
    'wingdramon', 'groundramon', 'pinochimon', 'doruguremon', 'skullmammon',
    'kingetemon', 'magnamon', 'saviorhackmon', 'banchomamemon', 'meicrackmon',
    'wargreymon', 'metalgarurumon', 'mugendramon', 'aegisdramon', 'slayerdramon',
    'breakdramon', 'duramon', 'dukemon', 'sleipmon', 'duftmon',
    'blitzgreymon', 'cresgarurumon', 'lordknightmon', 'ulforcevdramon', 'alphamon',
    'murmukusmon', 'deathmon', 'leviamon', 'barbamon', 'lilithmon',
    'beelzebumon', 'belialvamdemon', 'belphemon_rm', 'demon', 'lucemon_fm'
  ];
  /* Boss order for Tag rounds 96–100. */
  var SUPER_ORDER = ['lasttyranomon', 'examon', 'gracenovamon', 'omegamon_alters', 'omegamon'];

  function evoData() {
    if (root.EvolutionData) return root.EvolutionData;
    if (typeof module !== 'undefined' && module.exports && typeof require === 'function') {
      try { return require('../../evolution-data.js'); } catch (e) { return null; }
    }
    return null;
  }
  function battleMod() {
    if (root.Dm20Battle) return root.Dm20Battle;
    if (typeof module !== 'undefined' && module.exports && typeof require === 'function') {
      try { return require('./battle.js'); } catch (e) { return null; }
    }
    return null;
  }
  function monsters() { var d = evoData(); return (d && d.MONSTERS) || {}; }
  function stageOf(id) { var m = monsters()[id]; return m ? m.stage : null; }
  function rankOf(id) { return STAGE_RANK[stageOf(id)] || 0; }
  function listed(id) {
    var B = battleMod();
    var m = monsters()[id];
    if (B && B.dm20Listed && m) return B.dm20Listed(m);
    return { power: 0, attr: 'free' };
  }
  function cap(n) { n = n || 0; return n > CAP ? CAP : n; }

  /* ---- Colosseum round tables ------------------------------------- */
  var tables = null;
  function speciesOfStage(stage) {
    var M = monsters(), out = [], k;
    if (stage === 'super') {
      for (var i = 0; i < SUPER_ORDER.length; i++) if (M[SUPER_ORDER[i]]) out.push(SUPER_ORDER[i]);
      for (k in M) if (M[k].stage === 'super' && !M[k].enemyOnly && out.indexOf(k) < 0) out.push(k);
      return out;
    }
    var order = [];
    for (k in M) if (M[k].stage === stage && M[k].canBattle !== false && !M[k].enemyOnly) order.push(k);
    var idx = {};
    for (var j = 0; j < order.length; j++) idx[order[j]] = j;
    order.sort(function (a, b) {
      var d = listed(a).power - listed(b).power;
      return d !== 0 ? d : idx[a] - idx[b];
    });
    return order;
  }
  function singleCpuPresses(round) {
    if (round >= 72) return 10;
    if (round >= 47) return 8;
    if (round >= 12) return 5;
    return 3;
  }
  function buildSingleTable() {
    var out = [], i, foe, round;
    for (i = 0; i < SINGLE_ROSTER.length; i++) {
      round = i + 1;
      foe = SINGLE_ROSTER[i];
      out.push({
        round: round,
        kind: 'single',
        tier: stageOf(foe) || 'mega',
        foe: foe,
        partner: null,
        foeExtra: {
          strength: 0,
          presses: singleCpuPresses(round),
          hunger: 4,
          weight: 30
        }
      });
    }
    return out;
  }
  function buildTable(kind) {
    if (kind === 'single') return buildSingleTable();
    var out = [];
    for (var t = 0; t < TIERS.length; t++) {
      var tier = TIERS[t];
      var pool = speciesOfStage(tier.stage);
      var n = tier.to - tier.from + 1;
      for (var i = 0; i < n; i++) {
        var pos = n > 1 ? i / (n - 1) : 1;
        var pi = Math.floor(i * pool.length / n);
        if (kind === 'tag' && tier.stage !== 'super') pi = (pi + Math.floor(pool.length / 3)) % pool.length;
        var foe = pool[pi];
        var partner = pool[(pi + 1) % pool.length];
        var lvl = (tier.from + i - 1) / (ROUNDS - 1); // 0..1 across all 100 rounds
        out.push({
          round: tier.from + i,
          kind: kind,
          tier: tier.stage,
          foe: foe,
          partner: kind === 'tag' ? partner : null,
          foeExtra: {
            strength: Math.min(4, Math.round(pos * 4)),
            presses: Math.min(11, 4 + Math.round(lvl * 7)),
            hunger: 4,
            weight: 30
          }
        });
      }
    }
    return out;
  }
  function roundTables() {
    if (!tables) tables = { single: buildTable('single'), tag: buildTable('tag') };
    return tables;
  }
  function kindKey(kind) { return kind === 'tag' ? 'tag' : 'single'; }
  function roundInfo(kind, round) {
    var t = roundTables()[kindKey(kind)];
    var r = Math.max(1, Math.min(ROUNDS, round | 0));
    return t[r - 1];
  }

  /* ---- Device-level save fields ------------------------------------ */
  function normalizeTamerName(name) {
    var s = String(name == null ? '' : name).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
    return s || DEFAULT_TAMER;
  }
  function ensureDevice(state) {
    if (!state) return state;
    var c = state.colosseum;
    if (!c || typeof c !== 'object') c = state.colosseum = {};
    if (!(c.singleRound >= 1 && c.singleRound <= ROUNDS)) c.singleRound = 1;
    if (!(c.tagRound >= 1 && c.tagRound <= ROUNDS)) c.tagRound = 1;
    if (!(c.singleBest >= 0)) c.singleBest = 0;
    if (!(c.tagBest >= 0)) c.tagBest = 0;
    if (!(c.singleClears >= 0)) c.singleClears = 0;
    if (!(c.tagClears >= 0)) c.tagClears = 0;
    var r = state.record;
    if (!r || typeof r !== 'object') r = state.record = {};
    var keys = ['singleBattles', 'singleWins', 'tagBattles', 'tagWins'];
    for (var i = 0; i < keys.length; i++) r[keys[i]] = cap(Math.max(0, r[keys[i]] | 0));
    if (!state.copymon || typeof state.copymon.length !== 'number') state.copymon = [null, null];
    while (state.copymon.length < 2) state.copymon.push(null);
    if (state.copymon.length > 2) state.copymon.length = 2;
    state.tamerName = normalizeTamerName(state.tamerName);
    if (!state.album || typeof state.album.length !== 'number') state.album = [];
    if (!state.jogressPairs || typeof state.jogressPairs !== 'object') state.jogressPairs = {};
    return state;
  }
  var DEVICE_KEYS = ['colosseum', 'record', 'copymon', 'tamerName', 'jogressPairs', 'lastLinkFoe'];
  /* A new DM20 game on the same device keeps the Album, Colosseum, record,
     Copymon stock and Tamer Name (they belong to the device, not the pet). */
  function carryDevice(prev, next) {
    if (!prev || !next) return next;
    var i;
    for (i = 0; i < DEVICE_KEYS.length; i++) {
      var k = DEVICE_KEYS[i];
      if (prev[k] != null) next[k] = JSON.parse(JSON.stringify(prev[k]));
    }
    var album = [];
    var a = (prev.album || []).concat(next.album || []);
    for (i = 0; i < a.length; i++) if (a[i] && album.indexOf(a[i]) < 0) album.push(a[i]);
    next.album = album;
    return ensureDevice(next);
  }
  function albumRegister(state, id) {
    ensureDevice(state);
    if (id && monsters()[id] && state.album.indexOf(id) < 0) state.album.push(id);
    return state.album;
  }
  /* Album DIGIMON tab list: every species raised (not eggs), oldest first. */
  function albumList(state) {
    var M = monsters(), out = [], src = (state && state.album) || [];
    for (var i = 0; i < src.length; i++) {
      if (src[i] && M[src[i]] && M[src[i]].stage !== 'egg' && out.indexOf(src[i]) < 0) out.push(src[i]);
    }
    return out;
  }

  /* ---- Colosseum Start / Continue / result -------------------------- */
  function savedRound(state, kind) {
    ensureDevice(state);
    return kindKey(kind) === 'tag' ? state.colosseum.tagRound : state.colosseum.singleRound;
  }
  function startRound(state, kind, mode) {
    ensureDevice(state);
    var k = kindKey(kind);
    var r;
    if (mode === 'continue') r = savedRound(state, k);
    else {
      r = 1;
      if (k === 'tag') state.colosseum.tagRound = 1; else state.colosseum.singleRound = 1;
    }
    return roundInfo(k, r);
  }
  function applyResult(state, kind, round, won) {
    ensureDevice(state);
    var k = kindKey(kind);
    var c = state.colosseum, rec = state.record;
    round = Math.max(1, Math.min(ROUNDS, round | 0));
    if (k === 'tag') {
      rec.tagBattles = cap(rec.tagBattles + 1);
      if (won) rec.tagWins = cap(rec.tagWins + 1);
    } else {
      rec.singleBattles = cap(rec.singleBattles + 1);
      if (won) rec.singleWins = cap(rec.singleWins + 1);
    }
    var next = round, cleared = false;
    if (won) {
      if (k === 'tag') c.tagBest = Math.max(c.tagBest, round); else c.singleBest = Math.max(c.singleBest, round);
      next = round + 1;
      if (round >= ROUNDS) {
        next = 1; cleared = true;
        if (k === 'tag') c.tagClears = cap(c.tagClears + 1); else c.singleClears = cap(c.singleClears + 1);
      }
    }
    if (k === 'tag') c.tagRound = next; else c.singleRound = next;
    return { kind: k, round: round, won: !!won, nextRound: next, cleared: cleared, record: rec };
  }
  function winPct(battles, wins) { return battles > 0 ? Math.floor(wins * 100 / battles) : 0; }
  function recordSummary(state) {
    ensureDevice(state);
    var r = state.record, c = state.colosseum;
    return {
      S: { battles: r.singleBattles, wins: r.singleWins, pct: winPct(r.singleBattles, r.singleWins), round: c.singleRound, best: c.singleBest, clears: c.singleClears },
      T: { battles: r.tagBattles, wins: r.tagWins, pct: winPct(r.tagBattles, r.tagWins), round: c.tagRound, best: c.tagBest, clears: c.tagClears }
    };
  }

  /* ---- Copymon (max 2) --------------------------------------------- */
  function copymonOf(id, extra, from) {
    var M = monsters()[id];
    if (!M || (STAGE_RANK[M.stage] || 0) < STAGE_RANK.rookie) return null;
    var L = listed(id);
    extra = extra || {};
    return {
      mon: id, stage: M.stage, power: L.power, attr: L.attr,
      strength: Math.max(0, Math.min(4, extra.strength | 0)),
      from: from || 'pet'
    };
  }
  function makeCopymonFromSlot(slot) {
    if (!slot || slot.dead || !slot.mon) return null;
    return copymonOf(slot.mon, { strength: slot.strength }, 'pet');
  }
  function makeCopymonFromLink(foe) {
    if (!foe) return null;
    var id = typeof foe === 'string' ? foe : foe.mon;
    return copymonOf(id, { strength: typeof foe === 'object' ? foe.strength : 0 }, 'link');
  }
  function addCopymon(state, monObj, slotIdx) {
    ensureDevice(state);
    if (!monObj || !monObj.mon) return { ok: false, reason: 'invalid' };
    var cm = {};
    for (var k in monObj) if (Object.prototype.hasOwnProperty.call(monObj, k)) cm[k] = monObj[k];
    if (slotIdx === 0 || slotIdx === 1) {
      var over = !!state.copymon[slotIdx];
      state.copymon[slotIdx] = cm;
      return { ok: true, slot: slotIdx, overwrote: over };
    }
    for (var i = 0; i < 2; i++) {
      if (!state.copymon[i]) { state.copymon[i] = cm; return { ok: true, slot: i, overwrote: false }; }
    }
    return { ok: false, needsOverwrite: true };
  }

  /* ---- Jogress ------------------------------------------------------ */
  function jogressPairs() { var d = evoData(); return (d && d.JOGRESS) || []; }
  function idOf(m) { return m == null ? null : (typeof m === 'string' ? m : m.mon); }
  function pairKey(a, b) { var x = [idOf(a), idOf(b)].sort(); return x[0] + '+' + x[1]; }
  function findJogressResult(monA, monB) {
    var a = idOf(monA), b = idOf(monB), M = monsters();
    if (!a || !b) return null;
    var P = jogressPairs();
    for (var i = 0; i < P.length; i++) {
      var j = P[i];
      if ((j.a === a && j.b === b) || (j.a === b && j.b === a)) {
        if (!M[j.a] || !M[j.b] || !M[j.to]) return null;
        return { a: j.a, b: j.b, to: j.to, need: j.tagWins || 5, nameZh: j.nameZh, nameEn: j.nameEn };
      }
    }
    return null;
  }
  /* One Tag battle fought together (win or loss). Returns ready when the
     pair has fought 5 Tag battles together. */
  function recordTagBattleForJogress(state, monA, monB) {
    ensureDevice(state);
    var res = findJogressResult(monA, monB);
    if (!res) return { counted: false };
    var key = pairKey(monA, monB);
    state.jogressPairs[key] = (state.jogressPairs[key] | 0) + 1;
    var n = state.jogressPairs[key];
    return { counted: true, key: key, count: n, need: res.need, ready: n >= res.need, to: res.to, a: res.a, b: res.b, nameZh: res.nameZh };
  }
  function jogressCount(state, monA, monB) {
    ensureDevice(state);
    return state.jogressPairs[pairKey(monA, monB)] | 0;
  }
  /* Apply a ready Jogress. info: { mode: 'pair' | 'copymon', liveIdx, copyIdx, to, key }.
     host: { evolve(idx, to, reason), clearSlot(idx) }.
       pair: slots[0] becomes the Jogress Digimon, slots[1] is emptied.
       copymon: the live pet evolves; the used Copymon is removed from stock
       (NHOKO Ver.20th: 「合体後はストックから消えます」). */
  function applyJogress(state, info, host) {
    if (!info || !info.to || !host) return { ok: false };
    ensureDevice(state);
    var reason = '合體進化（組隊戰 5 場）';
    if (info.mode === 'pair') {
      host.evolve(0, info.to, reason);
      host.clearSlot(1);
    } else {
      host.evolve(info.liveIdx === 1 ? 1 : 0, info.to, reason);
      if (info.copyIdx === 0 || info.copyIdx === 1) {
        state.copymon[info.copyIdx] = null;
      }
    }
    albumRegister(state, info.to);
    if (info.key) delete state.jogressPairs[info.key];
    return { ok: true, to: info.to, mode: info.mode };
  }

  var api = {
    ROUNDS: ROUNDS,
    CAP: CAP,
    TIERS: TIERS,
    SINGLE_ROSTER: SINGLE_ROSTER,
    ALBUM_TABS: ALBUM_TABS,
    DEFAULT_TAMER: DEFAULT_TAMER,
    DEVICE_KEYS: DEVICE_KEYS,
    STAGE_RANK: STAGE_RANK,
    roundTables: roundTables,
    roundInfo: roundInfo,
    normalizeTamerName: normalizeTamerName,
    ensureDevice: ensureDevice,
    carryDevice: carryDevice,
    albumRegister: albumRegister,
    albumList: albumList,
    savedRound: savedRound,
    startRound: startRound,
    applyResult: applyResult,
    winPct: winPct,
    recordSummary: recordSummary,
    copymonOf: copymonOf,
    makeCopymonFromSlot: makeCopymonFromSlot,
    makeCopymonFromLink: makeCopymonFromLink,
    addCopymon: addCopymon,
    jogressPairs: jogressPairs,
    pairKey: pairKey,
    findJogressResult: findJogressResult,
    recordTagBattleForJogress: recordTagBattleForJogress,
    jogressCount: jogressCount,
    applyJogress: applyJogress,
    rankOf: rankOf
  };
  root.Dm20Colosseum = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

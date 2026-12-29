/**
 * Two-player link room queue on Firebase Realtime Database.
 * - FIFO room matchmaking (1st player opens Room 1 -> 2nd joins -> 3rd opens Room 2...)
 * - Local button-mash accumulation per round with anti-macro throttling,
 *   uploaded once per round lock as { a, b, c, total, main }.
 * - Authoritative host outcome sync so winner/loser corner icons always match.
 */
(function (root) {
  'use strict';

  var LINK_ROUNDS = 4;
  var BATTLE97_MS = 27500;
  var KEY_GRACE_MS = 3000;
  var STALE_MS = 18000;
  var GONE_MS = 12000;
  var PULSE_MS = 2500;
  var MASH_MIN_INTERVAL_MS = 50; // 防連點器：每秒最多採計約 20 下
  var MASH_ROUND_CAP = 80;       // 單回合（4秒）有效連打上限
  var BATTLE_HP_SCALE = 1.5;
  var HP_BAR_SEGMENTS = 10;

  var code = '';
  var mode = 'single';
  var hooks = {};
  var roomsTree = null;
  var roomsES = null;
  var roomES = null;
  var room = null;
  var roomId = '';
  var side = '';
  var local = null;
  var pulseTimer = null;
  var queueTimer = null;
  var waitTimer = null;
  var opened = false;
  var finished = false;
  var pairing = false;
  var fightStarted = false;
  var seenPulse = { val: null, at: 0 };
  var enteredAt = 0;
  var liveSent = 0;
  var outcomeSent = false;
  var outcomeInFlight = false;

  function configured() {
    var c = root.LINK_FIREBASE || {};
    return !!(c.databaseURL && String(c.databaseURL).indexOf('https://') === 0);
  }
  function base() {
    return String(root.LINK_FIREBASE.databaseURL).replace(/\/+$/, '');
  }
  function url(path) {
    return base() + '/' + path + '.json';
  }
  function put(path, value) {
    return fetch(url(path), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(value)
    }).catch(function () { return null; });
  }
  function patch(path, value) {
    return fetch(url(path), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(value)
    }).catch(function () { return null; });
  }
  function del(path) {
    return fetch(url(path), { method: 'DELETE' }).catch(function () { return null; });
  }
  function get(path) {
    return fetch(url(path)).then(function (r) { return r.json(); }).catch(function () { return null; });
  }
  function setPath(tree, path, data) {
    if (!path || path === '/') return data;
    if (tree == null || typeof tree !== 'object') tree = {};
    var parts = path.split('/').filter(function (p) { return p; });
    var cur = tree;
    for (var i = 0; i < parts.length - 1; i++) {
      if (cur[parts[i]] == null || typeof cur[parts[i]] !== 'object') cur[parts[i]] = {};
      cur = cur[parts[i]];
    }
    if (data === null) delete cur[parts[parts.length - 1]];
    else cur[parts[parts.length - 1]] = data;
    return tree;
  }
  function mergePath(tree, path, data) {
    if (!path || path === '/') {
      if (data && typeof data === 'object') {
        tree = tree && typeof tree === 'object' ? tree : {};
        Object.keys(data).forEach(function (k) {
          if (data[k] === null) delete tree[k];
          else tree[k] = data[k];
        });
        return tree;
      }
      return data;
    }
    if (tree == null || typeof tree !== 'object') tree = {};
    var parts = path.split('/').filter(function (p) { return p; });
    var cur = tree;
    for (var i = 0; i < parts.length - 1; i++) {
      if (cur[parts[i]] == null || typeof cur[parts[i]] !== 'object') cur[parts[i]] = {};
      cur = cur[parts[i]];
    }
    var last = parts[parts.length - 1];
    if (data && typeof data === 'object') {
      var dest = (cur[last] && typeof cur[last] === 'object') ? cur[last] : {};
      Object.keys(data).forEach(function (k) {
        if (data[k] === null) delete dest[k];
        else dest[k] = data[k];
      });
      cur[last] = dest;
    } else if (data === null) delete cur[last];
    else cur[last] = data;
    return tree;
  }
  function listen(path, onData) {
    var es = new EventSource(url(path));
    var tree = null;
    function apply(ev, merge) {
      var msg;
      try { msg = JSON.parse(ev.data); } catch (e) { return; }
      if (!merge && (!msg.path || msg.path === '/')) tree = msg.data;
      else if (merge) tree = mergePath(tree, msg.path, msg.data);
      else tree = setPath(tree, msg.path, msg.data);
      onData(tree);
    }
    es.addEventListener('put', function (ev) { apply(ev, false); });
    es.addEventListener('patch', function (ev) { apply(ev, true); });
    es.onerror = function () {
      if (hooks.onStatus && opened && !fightStarted) hooks.onStatus('連不到對戰資料庫');
    };
    return es;
  }

  function normalizeMode(m) {
    if (m === 'tag' || m === 'other' || m === 'single') return m;
    return 'single';
  }

  function roomMatchMode(r) {
    if (r && (r.mode === 'single' || r.mode === 'tag' || r.mode === 'other')) return r.mode;
    return 'other';
  }

  function roomFightMode(r) {
    if (r && (r.mode === 'single' || r.mode === 'tag' || r.mode === 'other')) return r.mode;
    return 'single';
  }

  function sanitizePartner(p) {
    if (!p || typeof p !== 'object' || !p.mon) return null;
    return {
      mon: p.mon || '',
      name: p.name || p.mon || '',
      hp: p.hp | 0,
      atk: p.atk | 0,
      ev: p.ev | 0,
      attr: p.attr || '',
      stage: p.stage || '',
      strength: p.strength | 0,
      train: p.train | 0,
      wins: p.wins | 0
    };
  }

  function myCard() {
    var c = (hooks.card ? hooks.card() : null) || {};
    var out = {
      code: code,
      mon: c.mon || '',
      name: c.name || c.mon || code,
      hp: c.hp | 0,
      atk: c.atk | 0,
      ev: c.ev | 0,
      attr: c.attr || '',
      stage: c.stage || '',
      strength: c.strength | 0,
      train: c.train | 0,
      wins: c.wins | 0
    };
    if (mode === 'tag') {
      var partner = sanitizePartner(c.partner);
      if (partner) out.partner = partner;
    }
    return out;
  }

  function claimEmpty(path, value) {
    return fetch(url(path), { headers: { 'X-Firebase-ETag': 'true' } }).then(function (r) {
      var etag = r.headers.get('ETag') || r.headers.get('Etag');
      return r.json().then(function (data) { return { etag: etag, data: data }; });
    }).then(function (got) {
      if (got.data !== null || !got.etag) return false;
      return fetch(url(path), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'if-match': got.etag },
        body: JSON.stringify(value)
      }).then(function (r) { return !!r.ok; });
    }).catch(function () { return false; });
  }

  function sortedActiveRooms(tree) {
    var now = Date.now();
    var list = [];
    Object.keys(tree || {}).forEach(function (id) {
      var r = tree[id];
      if (!r || !r.a || !r.a.code) return;
      var lastA = (r.pulse && r.pulse.a) || r.createdAt || 0;
      var lastB = (r.pulse && r.pulse.b) || r.createdAt || 0;
      if (r.status === 'waiting') {
        if (now - lastA > STALE_MS) {
          del('rooms/' + id);
          return;
        }
      } else if (now - Math.max(lastA, lastB) > BATTLE97_MS + STALE_MS) {
        del('rooms/' + id);
        return;
      }
      r.id = id;
      list.push(r);
    });
    list.sort(function (x, y) {
      var dt = (x.createdAt || 0) - (y.createdAt || 0);
      if (dt !== 0) return dt;
      return String(x.a.code).localeCompare(String(y.a.code));
    });
    return list;
  }

  function matchmake(tree) {
    if (!tree || !opened || fightStarted || pairing) return;
    var active = sortedActiveRooms(tree);
    var waiting = active.filter(function (r) {
      return r.status === 'waiting' && (!r.b || !r.b.code) && r.a && r.a.code !== code && roomMatchMode(r) === mode;
    });

    if (roomId && side === 'a') {
      var mine = tree[roomId];
      if (!mine || !mine.a) {
        close(false);
        if (opened) open({ code: code, mode: mode, card: hooks.card, onList: hooks.onList, onStatus: hooks.onStatus, onFight: hooks.onFight, onResult: hooks.onResult });
        return;
      }
      if (mine.b && mine.b.code) return;
      var older = null;
      for (var k = 0; k < waiting.length; k++) {
        if (waiting[k].id !== roomId && (waiting[k].createdAt || 0) < (mine.createdAt || 0)) {
          older = waiting[k];
          break;
        }
      }
      if (older) {
        var oldId = roomId;
        var prevRoom = room;
        pairing = true;
        if (roomES) { roomES.close(); roomES = null; }
        roomId = '';
        side = '';
        room = null;
        joinWaitingRoom(older.id, function (joined) {
          pairing = false;
          if (!opened) return;
          if (joined) {
            del('rooms/' + oldId);
          } else {
            room = prevRoom;
            enterRoom(oldId, 'a');
            sync();
          }
        });
      }
      return;
    }

    if (roomId && side === 'b') {
      var cur = tree[roomId];
      if (!cur || !cur.a || !cur.b || cur.b.code !== code) {
        close(false);
      }
      return;
    }

    if (waiting.length > 0) {
      pairing = true;
      joinWaitingRoom(waiting[0].id, function () { pairing = false; });
    } else if (!roomId && (!enteredAt || Date.now() - enteredAt > 1500)) {
      enteredAt = Date.now();
      pairing = true;
      createWaitingRoom().then(function () { pairing = false; });
    }
  }

  function joinWaitingRoom(targetId, done) {
    if (!targetId || !opened) { if (done) done(false); return; }
    var payload = myCard();
    claimEmpty('rooms/' + targetId + '/b', payload).then(function (ok) {
      if (!ok || !opened) {
        if (done) done(false);
        return;
      }
      outcomeSent = false;
      outcomeInFlight = false;
      patch('rooms/' + targetId, { status: 'fighting', liveAt: Date.now(), mode: mode });
      enterRoom(targetId, 'b');
      sync();
      if (done) done(true);
    }).catch(function () {
      if (done) done(false);
    });
  }

  function createWaitingRoom() {
    var now = Date.now();
    var id = 'r_' + now + '_' + Math.floor(Math.random() * 10000);
    var body = {
      id: id,
      mode: mode,
      status: 'waiting',
      createdAt: now,
      seed: Math.floor(Math.random() * 0x7fffffff),
      a: myCard(),
      b: null,
      rounds: {},
      left: { a: false, b: false },
      outcome: null,
      liveAt: 0,
      pulse: { a: now }
    };
    return put('rooms/' + id, body).then(function (res) {
      if (!res || !opened) return false;
      enterRoom(id, 'a');
      return true;
    });
  }

  function otherSide() { return side === 'a' ? 'b' : 'a'; }

  function mashCountAt(which, n) {
    if (!local) return 0;
    if (local.frozen && local.frozen[n] && local.frozen[n][which]) {
      var fm = local.frozen[n][which];
      if (typeof fm === 'object') {
        return fm.total != null ? (fm.total | 0) : ((fm.a | 0) + (fm.b | 0) + (fm.c | 0));
      }
    }
    if (which === side && local.mash && local.mash[n]) {
      return local.mash[n].total | 0;
    }
    var row = roundRow(n);
    var rm = row && row[which];
    if (rm && typeof rm === 'object') {
      return rm.total != null ? (rm.total | 0) : ((rm.a | 0) + (rm.b | 0) + (rm.c | 0));
    }
    return 0;
  }

  function sumMash(which) {
    var sum = 0;
    for (var n = 0; n < LINK_ROUNDS; n++) {
      sum += mashCountAt(which, n);
    }
    return sum;
  }

  function pack(which) {
    var c = room[which] || {};
    var fm = roomFightMode(room);
    var p = (fm === 'tag' && c.partner && c.partner.mon) ? c.partner : null;
    var teamAtk = (c.atk | 0) + (p ? (p.atk | 0) : 0);
    var teamEv = p ? Math.round(((c.ev | 0) + (p.ev | 0)) / 2) : (c.ev | 0);
    return {
      hp: which === 'a' ? local.hpA : local.hpB,
      atk: teamAtk,
      ev: teamEv,
      dmg: which === 'a' ? local.dmgA : local.dmgB,
      mashTotal: fm === 'other' ? 0 : sumMash(which),
      foeMaxHp: which === 'a' ? local.maxHpB : local.maxHpA,
      attr: c.attr,
      stage: c.stage,
      train: c.train,
      wins: c.wins
    };
  }

  function battleLocked() {
    return !!(local && local.frozen && local.frozen[LINK_ROUNDS - 1]);
  }

  function decideWinner() {
    if (local.hpA !== local.hpB) {
      return local.hpA > local.hpB ? 'a' : 'b';
    }
    var noDamageAtAll = ((local.dmgA | 0) === 0 && (local.dmgB | 0) === 0);
    var allDodgedA = Array.isArray(local.hitsB) && local.hitsB.every(function (h) { return !h; });
    var allDodgedB = Array.isArray(local.hitsA) && local.hitsA.every(function (h) { return !h; });
    if (noDamageAtAll && allDodgedA && allDodgedB) {
      return '';
    }
    if (root.LinkStats && typeof root.LinkStats.tiebreak === 'function') {
      var tb = root.LinkStats.tiebreak(pack('a'), pack('b'), room.seed | 0);
      if (tb === 'a' || tb === 'b') return tb;
      if (tb === 'win') return 'a';
      if (tb === 'loss') return 'b';
    }
    return ((room.seed | 0) & 1) === 0 ? 'a' : 'b';
  }

  function applyAuthoritativeOutcome(outcome) {
    if (!local || !outcome || (outcome.winner !== 'a' && outcome.winner !== 'b')) return false;
    local.winner = outcome.winner;
    local.result = (outcome.winner === side) ? 'win' : 'loss';
    local.lockedOutcome = true;
    if (Array.isArray(outcome.hitsA)) local.hitsA = outcome.hitsA.slice();
    if (Array.isArray(outcome.hitsB)) local.hitsB = outcome.hitsB.slice();

    // 我方是否被命中，應看對手打中我方的紀錄（A 看 hitsB，B 看 hitsA）
    var incomingHits = (side === 'a') ? outcome.hitsB : outcome.hitsA;
    if (Array.isArray(incomingHits)) {
      local.hits = incomingHits.slice();
    } else if (!Array.isArray(local.hits)) {
      local.hits = [false, false, false, false];
    }

    // 若最終判定為輸家（loss），確保第 4 回合（index 3）為命中狀態（不可閃避），贏家閃避
    local.hits[LINK_ROUNDS - 1] = local.result === 'loss';
    return true;
  }

  var PRE_ANIM_MS = 1000;   // 第 4 回合輸入鎖定時間，提前第四回動畫開始前一秒鎖定送出資料
  var ROUND4_ANIM_MS = 19500;   // 第 4 回合飛彈動畫開始時間
  var ROUND4_LOCK_MS = ROUND4_ANIM_MS - PRE_ANIM_MS;   // 第 4 回合輸入鎖定時間，提前第四回動畫開始前一秒鎖定送出資料
  var ROUND4_GRACE_MS = 3500;   // 房客封包最長寬限期
  var EARLY_SEND_MS = 300; // 前三輪提早送出封包的節流間隔（ms）
  var round4AnimStartedAt = 0;
  var round4DelayMs = 0;       // 房主延遲送出 outcome 的等待時長


  function bothRound4MovesReady() {
    var r3 = roundRow(LINK_ROUNDS - 1);
    return !!(r3 && validMove(r3.a) && validMove(r3.b));
  }

  function commitBattleOutcome() {
    if (!roomId || !side || !room || !local || outcomeSent || outcomeInFlight) return;
    if (room.outcome && applyAuthoritativeOutcome(room.outcome)) {
      outcomeSent = true;
      return;
    }
    if (side !== 'a') return;
    if (!battleLocked()) return;

    var ms = movieMs();
    if (ms < ROUND4_LOCK_MS) return;

    var ready = bothRound4MovesReady();
    var timedOut = (ms >= ROUND4_LOCK_MS + ROUND4_GRACE_MS) || opponentTimedOut();
    if (!ready && !timedOut) return;

    if (local.keys && local.keys[3]) {
      if (!room.rounds) room.rounds = {};
      if (!room.rounds[3]) room.rounds[3] = {};
      if (!validMove(room.rounds[3].a)) room.rounds[3].a = local.keys[3];
    }

    replayFight(ms);
    var w = decideWinner();
    local.winner = w;
    if (!w) return;

    var hitsACopy = local.hitsA ? local.hitsA.slice() : [false, false, false, false];
    var hitsBCopy = local.hitsB ? local.hitsB.slice() : [false, false, false, false];
    // 輸家第 4 回合必定命中；贏家第 4 回合回合必定閃避
    if (w === 'a') {
      hitsACopy[LINK_ROUNDS - 1] = false;
      hitsBCopy[LINK_ROUNDS - 1] = true;
    } else if (w === 'b') {
      hitsACopy[LINK_ROUNDS - 1] = true;
      hitsBCopy[LINK_ROUNDS - 1] = false;
    }

    outcomeInFlight = true;
    var payload = {
      winner: w,
      hitsA: hitsACopy,
      hitsB: hitsBCopy,
      decidedBy: 'a'
    };
    put('rooms/' + roomId + '/outcome', payload).then(function (res) {
      outcomeInFlight = false;
      if (!local || !roomId) return;
      if (res && res.ok) {
        outcomeSent = true;
        room.outcome = payload;
        applyAuthoritativeOutcome(payload);
        sync();
      }
    }).catch(function () {
      outcomeInFlight = false;
    });
  }

  function finishLocal(forcedWinner) {
    if (finished || !local) return;
    if (room && room.outcome && applyAuthoritativeOutcome(room.outcome)) {
      finished = true;
      outcomeSent = true;
      return;
    }
    var w = forcedWinner || local.winner || decideWinner();
    local.winner = w;
    local.result = (w === side) ? 'win' : 'loss';
    finished = true;
    if (roomId && side === 'a' && !outcomeSent && !outcomeInFlight && (!room || !room.outcome)) {
      outcomeSent = true;
      var hitsACopy = local.hitsA ? local.hitsA.slice() : [false, false, false, false];
      var hitsBCopy = local.hitsB ? local.hitsB.slice() : [false, false, false, false];
      // 輸家第 4 回合必定命中；贏家第 4 回合保留實際命中/閃避紀錄
      if (w === 'a') {
        hitsACopy[LINK_ROUNDS - 1] = false;
        hitsBCopy[LINK_ROUNDS - 1] = true;
      } else if (w === 'b') {
        hitsACopy[LINK_ROUNDS - 1] = true;
        hitsBCopy[LINK_ROUNDS - 1] = false;
      }

      var payload = {
        winner: w,
        hitsA: hitsACopy,
        hitsB: hitsBCopy,
        decidedBy: 'a'
      };
      if (room) room.outcome = payload;
      applyAuthoritativeOutcome(payload);
      put('rooms/' + roomId + '/outcome', payload);
    }
  }
  
  function notifyResultIfReady() {
    if (!local || !finished || local.notified || !local.result) return;
    if (effectiveMovieMs() < BATTLE97_MS) return;
    local.notified = true;
    if (hooks.onResult) hooks.onResult(local.result === 'win');
  }

  function roundRow(n) {
    var rounds = room && room.rounds;
    if (!rounds) return null;
    return rounds[String(n)] || rounds[n] || null;
  }
  function roundStart(n) {
    return n <= 0 ? 0 : 7500 + (n - 1) * 4000;
  }
  function lockMs(n) {
    // 第 0~2 回合維持原節奏；第 3 回合（第 4 回合）提前在 18000ms 鎖定輸入，預留 1000ms 給第 4 回合動畫開場
    if (n === 3) return ROUND4_LOCK_MS;
    return 7500 + n * 4000;
  }
  function activeRound(ms) {
    if (ms < 0) return -1;
    for (var n = 0; n < LINK_ROUNDS; n++) {
      if (ms >= roundStart(n) && ms < lockMs(n)) return n;
    }
    return -1;
  }
  function movieMs() {
    if (!room || !room.liveAt) return 0;
    return Date.now() - room.liveAt;
  }

  function effectiveMovieMs() {
    var raw = movieMs();
    if (local && typeof local.forcedEndMs === 'number' && local.forcedEndMs > raw) {
      return local.forcedEndMs;
    }
    var hasOutcome = !!(room && room.outcome && (room.outcome.winner === 'a' || room.outcome.winner === 'b'));
    if (!hasOutcome && raw >= ROUND4_ANIM_MS) {
      return ROUND4_ANIM_MS - 1;
    }
    return Math.max(0, raw - round4DelayMs);
  }

  /* 連打統計桶與封包轉換 */
  function freshMashBucket() {
    return {
      a: 0,
      b: 0,
      c: 0,
      total: 0,
      lastKey: 'A',
      lastAt: 0,
      sent: false,
      dirty: false,
      lastSentAt: 0
    };
  }
  function sendRoundPayload(n, bucket) {
    if (!roomId || !side || !bucket) return null;
    var payload = buildRoundPayload(bucket);
    if (!local.keys) local.keys = [null, null, null, null];
    local.keys[n] = payload;
    bucket.dirty = false;
    bucket.lastSentAt = Date.now();
    put('rooms/' + roomId + '/rounds/' + n + '/' + side, payload);
    return payload;
  }

  function buildRoundPayload(bucket) {
    var b = bucket || freshMashBucket();
    var counts = { A: b.a | 0, B: b.b | 0, C: b.c | 0 };
    var total = Math.min(MASH_ROUND_CAP, Math.max(0, b.total | 0));
    var main = b.lastKey || 'A';
    if (total <= 0) {
      main = 'A';
    } else {
      var maxCount = Math.max(counts.A, counts.B, counts.C);
      if (counts[main] !== maxCount) {
        if (counts.A === maxCount) main = 'A';
        else if (counts.B === maxCount) main = 'B';
        else main = 'C';
      }
    }
    return {
      a: counts.A,
      b: counts.B,
      c: counts.C,
      total: total,
      main: main
    };
  }

  function validMove(v) {
    if (v === 'A' || v === 'B' || v === 'C') return true;
    return !!(v && typeof v === 'object' && (v.main === 'A' || v.main === 'B' || v.main === 'C'));
  }

  function moveOrDefault(v) {
    if (validMove(v)) return v;
    return { a: 0, b: 0, c: 0, total: 0, main: 'A' };
  }

  function scaleHp(rawHp, stage) {
    if (root.LinkStats && typeof root.LinkStats.calcBattleHp === 'function') {
      return root.LinkStats.calcBattleHp(rawHp, stage);
    }
    var v = rawHp | 0;
    if (v <= 0) return 0;
    return Math.max(1, Math.round(v * BATTLE_HP_SCALE));
  }

  function hpSegments(hp, maxHp) {
    var cur = Math.max(0, hp | 0);
    var max = Math.max(1, maxHp | 0);
    if (cur <= 0) return 0;
    return Math.min(HP_BAR_SEGMENTS, Math.max(1, Math.ceil((cur / max) * HP_BAR_SEGMENTS)));
  }

  function teamMaxHp(card, isTag) {
    var mainHp = scaleHp(card && card.hp, card && card.stage);
    if (isTag && card && card.partner && card.partner.mon) {
      return mainHp + scaleHp(card.partner.hp, card.partner.stage);
    }
    return mainHp;
  }

  function activeTeamUnit(card, isTag, dmgCount) {
    if (!isTag || !card || !card.partner || !card.partner.mon) {
      return {
        slot: 0,
        atk: (card && card.atk) | 0,
        ev: (card && card.ev) | 0,
        attr: (card && card.attr) || ''
      };
    }
    var usePartner = (dmgCount % 2) === 1;
    var active = usePartner ? card.partner : card;
    var bench = usePartner ? card : card.partner;
    // Tag team combines active unit with deterministic partner assist (host & guest identical).
    return {
      slot: usePartner ? 1 : 0,
      atk: Math.max(1, Math.round((active.atk | 0) + (bench.atk | 0) * 0.35)),
      ev: Math.max(0, Math.round(((active.ev | 0) + (bench.ev | 0)) / 2)),
      attr: active.attr || ''
    };
  }

  function replayFight(elapsed) {
    if (!local || !room || !room.a || !room.b) return;
    var fm = roomFightMode(room);
    var isTag = fm === 'tag';
    var isOther = fm === 'other';
    local.hpA = room.a.hp | 0;
    local.hpB = room.b.hp | 0;
    local.dmgA = 0;
    local.dmgB = 0;
    local.hitsA = [false, false, false, false];
    local.hitsB = [false, false, false, false];
    local.activeSlotA = [0, 0, 0, 0];
    local.activeSlotB = [0, 0, 0, 0];
    local.frozen = [null, null, null, null];
    local.pendingFinalRound = false;
    local.maxHpA = teamMaxHp(room.a, isTag);
    local.maxHpB = teamMaxHp(room.b, isTag);
    local.hpA = local.maxHpA;
    local.hpB = local.maxHpB;
    local.hpHistA = [local.maxHpA, local.maxHpA, local.maxHpA, local.maxHpA];
    local.hpHistB = [local.maxHpB, local.maxHpB, local.maxHpB, local.maxHpB];
    var dmgCountA = 0;
    var dmgCountB = 0;

    for (var n = 0; n < LINK_ROUNDS; n++) {
      if (elapsed < lockMs(n)) break;
      var row = roundRow(n);
      var other = otherSide();
      var bucket = local.mash[n];

      if (bucket && !bucket.sent) {
        bucket.sent = true;
        if (bucket.dirty || !bucket.lastSentAt) {
          sendRoundPayload(n, bucket);
        } else if (!local.keys[n]) {
          local.keys[n] = buildRoundPayload(bucket);
        }
      }

      var mine = (local.keys && local.keys[n]) || buildRoundPayload(bucket);
      var theirs = row && row[other];
      var grace = (n === LINK_ROUNDS - 1) ? ROUND4_GRACE_MS : KEY_GRACE_MS;

      if (!validMove(theirs)) {
        if (elapsed < lockMs(n) + grace) {
          if (n === LINK_ROUNDS - 1) local.pendingFinalRound = true;
        }
        theirs = moveOrDefault(null);
      }

      mine = moveOrDefault(mine);
      theirs = moveOrDefault(theirs);
      var ka = side === 'a' ? mine : theirs;
      var kb = side === 'b' ? mine : theirs;
      local.frozen[n] = { a: ka, b: kb };

      var effKa = isOther ? { a: 0, b: 0, c: 0, total: 0, main: 'B' } : ka;
      var effKb = isOther ? { a: 0, b: 0, c: 0, total: 0, main: 'B' } : kb;

      var prevFrozen = (n > 0 && local.frozen) ? local.frozen[n - 1] : null;
      var prev2Frozen = (n > 1 && local.frozen) ? local.frozen[n - 2] : null;
      var bonusA = (!isOther && root.LinkStats && typeof root.LinkStats.pairBonus === 'function')
        ? root.LinkStats.pairBonus(prev2Frozen && prev2Frozen.a, prevFrozen && prevFrozen.a, ka)
        : 0;
      var bonusB = (!isOther && root.LinkStats && typeof root.LinkStats.pairBonus === 'function')
        ? root.LinkStats.pairBonus(prev2Frozen && prev2Frozen.b, prevFrozen && prevFrozen.b, kb)
        : 0;

      var unitA = activeTeamUnit(room.a, isTag, dmgCountA);
      var unitB = activeTeamUnit(room.b, isTag, dmgCountB);
      local.activeSlotA[n] = unitA.slot;
      local.activeSlotB[n] = unitB.slot;

      var seed = room.seed | 0;

      /* Post-KO lock: once either side hit 0 HP in an earlier round, later rounds deal no damage.
         The round was already frozen above, so both sides keep identical round records. */
      if (local.hpA <= 0 || local.hpB <= 0) {
        local.hpHistA[n] = local.hpA;
        local.hpHistB[n] = local.hpB;
        local.hitsA[n] = false;
        local.hitsB[n] = false;
        continue;
      }

      var resA = (root.LinkStats && typeof root.LinkStats.swingWithMechanics === 'function')
        ? root.LinkStats.swingWithMechanics(effKa, {
            atk: unitA.atk,
            foeEv: unitB.ev,
            attr: unitA.attr,
            foeAttr: unitB.attr,
            atkHp: local.hpA,
            atkMaxHp: local.maxHpA,
            defHp: local.hpB,
            defMaxHp: local.maxHpB,
            defMash: isOther ? 0 : (effKb && effKb.total ? effKb.total : 0)
          }, seed, n, 'a', bonusA)
        : { dmg: (root.LinkStats && typeof root.LinkStats.swing === 'function')
            ? root.LinkStats.swing(effKa, unitA.atk, unitB.ev, unitA.attr, unitB.attr, seed, n, 'a', bonusA) : 1 };

      var resB = (root.LinkStats && typeof root.LinkStats.swingWithMechanics === 'function')
        ? root.LinkStats.swingWithMechanics(effKb, {
            atk: unitB.atk,
            foeEv: unitA.ev,
            attr: unitB.attr,
            foeAttr: unitA.attr,
            atkHp: local.hpB,
            atkMaxHp: local.maxHpB,
            defHp: local.hpA,
            defMaxHp: local.maxHpA,
            defMash: isOther ? 0 : (effKa && effKa.total ? effKa.total : 0)
          }, seed, n, 'b', bonusB)
        : { dmg: (root.LinkStats && typeof root.LinkStats.swing === 'function')
            ? root.LinkStats.swing(effKb, unitB.atk, unitA.ev, unitB.attr, unitA.attr, seed, n, 'b', bonusB) : 1 };

      var da = resA.dmg;
      var db = resB.dmg;
      local.hpB = Math.max(0, local.hpB - da);
      local.hpA = Math.max(0, local.hpA - db);
      local.hpHistA[n] = local.hpA;
      local.hpHistB[n] = local.hpB;
      local.dmgA += da;
      local.dmgB += db;
      local.hitsA[n] = da > 0;
      local.hitsB[n] = db > 0;
      if (db > 0) dmgCountA += 1;
      if (da > 0) dmgCountB += 1;
    }

    if (!local.lockedOutcome && !room.outcome) {
      local.hits = (side === 'a') ? local.hitsA.slice() : local.hitsB.slice();
    }
  }

  function sync() {
    if (!local || !room || !room.liveAt) return;
    if (room.outcome) {
      applyAuthoritativeOutcome(room.outcome);
    }

    var rawMs = movieMs();
    var hasOutcome = !!(room.outcome && (room.outcome.winner === 'a' || room.outcome.winner === 'b'));
    var elapsed = effectiveMovieMs();
    replayFight(elapsed);
    commitBattleOutcome();

    if (!finished) {
      if (opponentTimedOut() && elapsed < BATTLE97_MS - 1500) {
        opponentGone();
      } else if (hasOutcome && elapsed >= BATTLE97_MS) {
        finishLocal(local.winner || '');
      } else if (!hasOutcome && rawMs < ROUND4_ANIM_MS && elapsed >= BATTLE97_MS) {
        finishLocal(local.winner || '');
      }
    }
    notifyResultIfReady();
  }

  function notePulse() {
    if (!room || !side) return;
    var other = otherSide();
    var pulse = room.pulse && room.pulse[other];
    if (pulse != null && pulse !== seenPulse.val) {
      seenPulse.val = pulse;
      seenPulse.at = Date.now();
    }
  }

  function opponentTimedOut() {
    if (!room || !side || !local || !room.liveAt) return false;
    if (Date.now() - room.liveAt < 6000) return false;
    var other = otherSide();
    if (room.left && room.left[other] === true) return true;
    notePulse();
    if (seenPulse.at && (Date.now() - seenPulse.at > Math.max(GONE_MS, 25000))) return true;
    return false;
  }

  function opponentGone() {
    if (!room || !local || finished) return;
    var currentMs = movieMs();
    if (currentMs < 23500) {
      local.forcedEndMs = 23500;
    }
    if (pulseTimer) {
      clearInterval(pulseTimer);
      pulseTimer = null;
    }
    finishLocal(side);
    if (room.outcome && roomES) {
      roomES.close();
      roomES = null;
    }
    notifyResultIfReady();
  }

  function onRoom(data) {
    if (!data || !data.a || !data.b) return;
    if (data.a.code !== code && data.b.code !== code) return;
    room = data;
    if (!local) {
      side = data.a.code === code ? 'a' : 'b';
      var existing = data.pulse && data.pulse[otherSide()];
      var maxHpA = scaleHp(data.a.hp, data.a.stage);
      var maxHpB = scaleHp(data.b.hp, data.b.stage);
      local = {
        mash: [freshMashBucket(), freshMashBucket(), freshMashBucket(), freshMashBucket()],
        keys: [null, null, null, null],
        frozen: [null, null, null, null],
        hits: [false, false, false, false],
        hitsA: [false, false, false, false],
        hitsB: [false, false, false, false],
        result: '',
        winner: '',
        notified: false,
        round4Result: '',
        pendingFinalRound: false,
        maxHpA: maxHpA,
        maxHpB: maxHpB,
        hpA: maxHpA,
        hpB: maxHpB,
        dmgA: 0,
        dmgB: 0
      };
      seenPulse.val = existing == null ? null : existing;
      seenPulse.at = existing == null ? 0 : Date.now();
    }
    notePulse();
    if (data.outcome && local) {
      applyAuthoritativeOutcome(data.outcome);
      if (!finished) finished = true;
    }

    if (!data.liveAt && side === 'a' && data.b && data.b.code) {
      if (!liveSent || Date.now() - liveSent > 1500) {
        liveSent = Date.now();
        patch('rooms/' + roomId, { status: 'fighting', liveAt: Date.now() });
      }
    }
    if (data.liveAt && !fightStarted) {
      fightStarted = true;
      if (waitTimer) { clearInterval(waitTimer); waitTimer = null; }
      if (hooks.onFight) hooks.onFight();
    }
    sync();
  }

  function enterRoom(id, assignedSide) {
    if (!id || (roomId === id && roomES)) return;
    roomId = id;
    side = assignedSide || '';
    enteredAt = Date.now();
    liveSent = 0;
    outcomeSent = false;

    if (pulseTimer) clearInterval(pulseTimer);
    pulseTimer = setInterval(function () {
      if (!roomId || !side || finished) return;
      var body = {};
      body[side] = Date.now();
      patch('rooms/' + roomId + '/pulse', body);
    }, PULSE_MS);

    if (roomES) roomES.close();
    roomES = listen('rooms/' + id, onRoom);

    if (waitTimer) clearInterval(waitTimer);
    waitTimer = setInterval(function () {
      if (!opened || fightStarted || finished) {
        clearInterval(waitTimer);
        waitTimer = null;
        return;
      }
      if (Date.now() - enteredAt > 45000 && side === 'a') {
        enteredAt = Date.now();
        patch('rooms/' + roomId, { createdAt: enteredAt, 'pulse/a': enteredAt });
      }
    }, 2000);

    if (hooks.onStatus) {
      hooks.onStatus(side === 'a' ? '已建立房間，等待第 2 位玩家加入...' : '已進入房間，準備開戰！');
    }
  }

  function open(opts) {
    close(false);
    if (!configured()) {
      if (opts && opts.onStatus) opts.onStatus('對戰資料庫還沒設好');
      return;
    }
    code = String((opts && opts.code) || '');
    mode = normalizeMode(opts && opts.mode);
    hooks = opts || {};
    opened = true;
    finished = false;
    fightStarted = false;
    pairing = false;
    roomsTree = null;
    room = null;
    roomId = '';
    local = null;
    side = '';
    seenPulse.val = null;
    seenPulse.at = 0;
    enteredAt = 0;
    liveSent = 0;
    outcomeSent = false;
    if (local) local.forcedEndMs = null;
    round4AnimStartedAt = 0;
    round4DelayMs = 0;
    if (local) local.forcedEndMs = null;

    if (hooks.onStatus) hooks.onStatus('正在搜尋等待中的房間...');

    roomsES = listen('rooms', function (data) {
      roomsTree = data || {};
      matchmake(roomsTree);
    });

    get('rooms').then(function (data) {
      if (!opened) return;
      roomsTree = data || {};
      matchmake(roomsTree);
    });

    queueTimer = setInterval(function () {
      if (!opened || fightStarted) return;
      if (roomId && side === 'a') {
        patch('rooms/' + roomId + '/pulse', { a: Date.now() });
      }
      get('rooms').then(function (data) {
        if (!opened || fightStarted) return;
        roomsTree = data || {};
        matchmake(roomsTree);
      });
    }, 3000);
  }

  function close(markLeft) {
    var leftSent = false;
    if (markLeft && local && room && room.liveAt && !finished && roomId && side) {
      var body = {};
      body[side] = true;
      patch('rooms/' + roomId + '/left', body);
      finishLocal(otherSide());
      leftSent = true;
    }
    if (pulseTimer) { clearInterval(pulseTimer); pulseTimer = null; }
    if (queueTimer) { clearInterval(queueTimer); queueTimer = null; }
    if (waitTimer) { clearInterval(waitTimer); waitTimer = null; }
    if (!leftSent && roomId && side === 'a' && !fightStarted) {
      del('rooms/' + roomId);
    }
    if (roomsES) { roomsES.close(); roomsES = null; }
    if (roomES) { roomES.close(); roomES = null; }
    round4AnimStartedAt = 0;
    round4DelayMs = 0;
    if (local) local.forcedEndMs = null;
    opened = false;
    roomId = '';
    room = null;
    local = null;
    side = '';
    finished = false;
    fightStarted = false;
    pairing = false;
    outcomeSent = false;
    outcomeInFlight = false;
  }

  /* 全程連打累積：不發網路請求，僅在前端統計次數與最後按鍵 */
  // 修正重點：每幀呼叫 animTick() 同步畫面，view() 補齊 myMash / oppMash / round / phase
  function press(key) {
    if (!local || finished || !room || !room.liveAt) return;
    if (key !== 'A' && key !== 'B' && key !== 'C') return;
    var now = Date.now();
    var ms = now - room.liveAt;
    var n = activeRound(ms);
    if (n < 0 || !local.frozen || local.frozen[n]) return;
    var bucket = local.mash[n];
    if (!bucket || bucket.sent) return;

    bucket.lastKey = key;
    if (now - bucket.lastAt < MASH_MIN_INTERVAL_MS || bucket.total >= MASH_ROUND_CAP) return;
    bucket.lastAt = now;
    bucket.total += 1;
    if (key === 'A') bucket.a += 1;
    else if (key === 'B') bucket.b += 1;
    else bucket.c += 1;
    bucket.dirty = true;

    // 前三輪（n < 3）提早送出封包，但不鎖定按鍵，玩家仍可繼續連打到該輪結束
    if (n < LINK_ROUNDS - 1) {
      if (!bucket.lastSentAt || (now - bucket.lastSentAt >= EARLY_SEND_MS)) {
        sendRoundPayload(n, bucket);
      }
    }
  }

  function animTick() {
    sync();
  }

  function view() {
    if (!room || !local || !side) return null;
    var oppSide = otherSide();
    var me = room[side] || {};
    var opp = room[oppSide] || {};
    var rawMs = movieMs();
    var now = Date.now();
    var hasOutcome = !!(room.outcome && (room.outcome.winner === 'a' || room.outcome.winner === 'b'));
    var ms = rawMs;
    var myMaxHp = (side === 'a' ? local.maxHpA : local.maxHpB) || scaleHp(me.hp, me.stage);
    var oppMaxHp = (side === 'a' ? local.maxHpB : local.maxHpA) || scaleHp(opp.hp, opp.stage);
    var myHp = Math.max(0, (side === 'a' ? local.hpA : local.hpB) | 0);
    var oppHp = Math.max(0, (side === 'a' ? local.hpB : local.hpA) | 0);

    if (!hasOutcome) {
      if (ms >= ROUND4_ANIM_MS) {
        ms = ROUND4_ANIM_MS - 1;
      }
    } else {
      if (!round4AnimStartedAt) {
        round4AnimStartedAt = now;
        round4DelayMs = Math.max(0, rawMs - ROUND4_ANIM_MS);
      }
      ms = Math.min(BATTLE97_MS + 1800, ROUND4_ANIM_MS + (now - round4AnimStartedAt));
      if (local) local.forcedEndMs = ms;
    }

    var r = 0;
    for (var i = 0; i < LINK_ROUNDS; i++) {
      if (ms >= roundStart(i)) r = i;
    }

    var phase = 'intro';
    if (ms >= 7500 && ms < ROUND4_LOCK_MS) phase = 'round';
    else if (ms >= ROUND4_LOCK_MS && ms < 23500) phase = 'final';
    else if (ms >= 23500) phase = 'end';

    var oppRow = roundRow(r);
    var oppMove = oppRow && oppRow[oppSide];
    var oppMash = (oppMove && typeof oppMove === 'object') ? (oppMove.total | 0) : 0;

    // 勝負完全綁定權威 outcome，不做本地預判猜測
    var won = false;
    if (hasOutcome) {
      won = (room.outcome.winner === side);
    } else if (local.result === 'win') {
      won = true;
    }

    var hitsOut = local.hits ? local.hits.slice() : [false, false, false, false];
    if (hasOutcome) {
      // 最後一回合（index 3）：贏家必定閃避 (false)，輸家必定命中 (true)
      hitsOut[LINK_ROUNDS - 1] = !won;
    }

    var myHpHist = (side === 'a' ? local.hpHistA : local.hpHistB) || [myMaxHp, myMaxHp, myMaxHp, myMaxHp];
    var prevRoundHp = r > 0 ? myHpHist[r - 1] : myMaxHp;
    var postRoundHp = myHpHist[r] != null ? myHpHist[r] : myHp;

    var MAX_HP_SEGMENTS = 10;
    var DROP_CHOICES = [1, 2, 3];

    // 針對本場對戰鎖定隨機參數，避免每幀重繪時亂跳
    if (!local.hpBarPlan) {
      var capChoices = [6, 7];
      local.hpBarPlan = {
        first3Cap: capChoices[Math.floor(Math.random() * capChoices.length)],
        roundCaps: [
          DROP_CHOICES[Math.floor(Math.random() * DROP_CHOICES.length)],
          DROP_CHOICES[Math.floor(Math.random() * DROP_CHOICES.length)],
          DROP_CHOICES[Math.floor(Math.random() * DROP_CHOICES.length)]
        ]
      };
    }

    var first3Cap = local.hpBarPlan.first3Cap;
    var roundCaps = local.hpBarPlan.roundCaps;

    var prevSegs = Math.max(0, Math.min(MAX_HP_SEGMENTS, hpSegments(prevRoundHp, myMaxHp)));
    var rawPostSegs = Math.max(0, Math.min(MAX_HP_SEGMENTS, hpSegments(postRoundHp, myMaxHp)));
    var postSegs = prevSegs;

    // 計算第 0 到 r-1 回合實際扣掉的總格數（只計前三回合 r = 0, 1, 2）
    var droppedBeforeR = 0;
    var walkPrevSegs = MAX_HP_SEGMENTS;
    for (var k = 0; k < Math.min(r, LINK_ROUNDS - 1); k++) {
      var kPrevHp = k > 0 ? myHpHist[k - 1] : myMaxHp;
      var kPostHp = myHpHist[k] != null ? myHpHist[k] : kPrevHp;
      var kPrev = Math.max(0, Math.min(MAX_HP_SEGMENTS, hpSegments(kPrevHp, myMaxHp)));
      var kRawPost = Math.max(0, Math.min(MAX_HP_SEGMENTS, hpSegments(kPostHp, myMaxHp)));
      var kRawDrop = Math.max(0, kPrev - kRawPost);
      var kRemCap = Math.max(0, first3Cap - droppedBeforeR);
      var kActualDrop = Math.min(kRawDrop, roundCaps[k], kRemCap, walkPrevSegs);
      droppedBeforeR += kActualDrop;
      walkPrevSegs = Math.max(0, walkPrevSegs - kActualDrop);
      if (k === r - 1) {
        prevSegs = walkPrevSegs;
      }
    }

    // 1. 前三回合（r < LINK_ROUNDS - 1）：套用「單回合隨機上限 1/2/3」與「前三回總量上限 6/7」
    if (r < LINK_ROUNDS - 1) {
      var rawDrop = Math.max(0, prevSegs - rawPostSegs);
      var remainingFirst3Cap = Math.max(0, first3Cap - droppedBeforeR);
      var actualDrop = Math.min(rawDrop, roundCaps[r], remainingFirst3Cap, prevSegs);
      postSegs = Math.max(0, prevSegs - actualDrop);
    }

    // 2. 最後一回合（r === 3）：贏家必定閃避不扣血，輸家必定被擊中並把血條扣完（歸 0）
    if (hasOutcome && r === LINK_ROUNDS - 1) {
      if (won) {
        postRoundHp = prevRoundHp;
        postSegs = prevSegs;
      } else {
        postRoundHp = 0;
        postSegs = 0;
      }
    }

    var vMode = roomFightMode(room);
    var myPartnerObj = (vMode === 'tag' && me.partner && me.partner.mon) ? me.partner : null;
    var oppPartnerObj = (vMode === 'tag' && opp.partner && opp.partner.mon) ? opp.partner : null;
    return {
      code: code,
      side: side,
      mode: vMode,
      status: room.status || 'waiting',
      ms: ms,
      round: r,
      phase: phase,
      outcomeReady: hasOutcome,
      myMash: vMode === 'other' ? 0 : ((local.mash[r] && local.mash[r].total) || 0),
      myHp: myHp,
      myMaxHp: myMaxHp,
      myHpSegments: hpSegments(myHp, myMaxHp),
      oppHp: oppHp,
      oppMaxHp: oppMaxHp,
      oppHpSegments: hpSegments(oppHp, oppMaxHp),
      oppMash: vMode === 'other' ? 0 : oppMash,
      myName: me.name || '',
      oppName: opp.name || '',
      mySpecies: me.mon || '',
      oppSpecies: opp.mon || '',
      myPartner: myPartnerObj ? myPartnerObj.mon : null,
      myPartnerName: myPartnerObj ? (myPartnerObj.name || '') : '',
      oppPartner: oppPartnerObj ? oppPartnerObj.mon : null,
      oppPartnerName: oppPartnerObj ? (oppPartnerObj.name || '') : '',
      myActiveSlots: (side === 'a' ? local.activeSlotA : local.activeSlotB) || [0, 0, 0, 0],
      oppActiveSlots: (side === 'a' ? local.activeSlotB : local.activeSlotA) || [0, 0, 0, 0],
      myStage: me.stage || '',
      oppStage: opp.stage || '',
      myAttr: me.attr || 'Va',
      oppAttr: opp.attr || 'Va',
      won: won,
      hits: hitsOut,
      myPrevHp: prevRoundHp,
      myPostHp: postRoundHp,
      myPrevHpSegments: prevSegs,
      myPostHpSegments: postSegs,
      done: !!finished
    };
  }

  /* ---- v306: DM20 Copymon SEND / RECEIVE transfer ------------------
     Uses BroadcastChannel('digivice-dm20-copy') for instant same-browser
     tab pairing AND Firebase RTDB /copyRooms for cross-device online copy. */
  var copyOpened = false;
  var copyMode = '';
  var copyCode = '';
  var copyHooks = {};
  var copyChannel = null;
  var copyTimer = null;
  var copyES = null;
  var copyRoomId = '';
  var copyOfferId = '';
  var copyClaiming = false;
  var COPY_STALE_MS = 30000;

  function closeCopy() {
    var oldId = copyRoomId;
    var wasSend = copyMode === 'send';
    copyOpened = false;
    copyMode = '';
    copyCode = '';
    copyHooks = {};
    copyRoomId = '';
    copyOfferId = '';
    copyClaiming = false;
    if (copyTimer) { clearInterval(copyTimer); copyTimer = null; }
    if (copyES) { try { copyES.close(); } catch (e) {} copyES = null; }
    if (copyChannel) { try { copyChannel.close(); } catch (e) {} copyChannel = null; }
    if (wasSend && oldId && configured()) del('copyRooms/' + oldId);
  }

  function finishCopy(res) {
    if (!copyOpened) return;
    var cb = copyHooks && copyHooks.onDone;
    closeCopy();
    if (cb) cb(res);
  }

  function openCopy(opts) {
    closeCopy();
    opts = opts || {};
    var mode = opts.mode === 'send' ? 'send' : 'receive';
    var hasBC = (typeof BroadcastChannel !== 'undefined');
    var hasFB = configured();
    if (!hasBC && !hasFB) {
      if (opts.onError) opts.onError('無法建立連線通道');
      return false;
    }
    copyOpened = true;
    copyMode = mode;
    copyCode = String(opts.code || ('c_' + Math.floor(Math.random() * 100000)));
    copyHooks = opts;
    copyOfferId = 'cp_' + Date.now() + '_' + Math.floor(Math.random() * 10000);
    copyClaiming = false;

    if (opts.onStatus) {
      opts.onStatus(mode === 'send' ? '等待接收端連線...' : '等待發送端傳送...');
    }

    if (hasBC) {
      try {
        copyChannel = new BroadcastChannel('digivice-dm20-copy');
        copyChannel.onmessage = function (ev) {
          if (!copyOpened) return;
          var msg = ev && ev.data;
          if (!msg || typeof msg !== 'object') return;
          if (copyMode === 'send') {
            if (msg.type === 'copy_hello' && msg.code !== copyCode) {
              copyChannel.postMessage({ type: 'copy_offer', id: copyOfferId, code: copyCode, payload: opts.payload });
            } else if (msg.type === 'copy_ack' && msg.id === copyOfferId) {
              finishCopy({ via: 'local', mode: 'send' });
            }
          } else {
            if (msg.type === 'copy_offer' && msg.code !== copyCode && msg.payload && msg.payload.mon) {
              copyChannel.postMessage({ type: 'copy_ack', id: msg.id, to: msg.code, from: copyCode });
              finishCopy({ via: 'local', mode: 'receive', payload: msg.payload });
            }
          }
        };
        if (mode === 'send') {
          copyChannel.postMessage({ type: 'copy_offer', id: copyOfferId, code: copyCode, payload: opts.payload });
        } else {
          copyChannel.postMessage({ type: 'copy_hello', code: copyCode });
        }
      } catch (eBC) {
        copyChannel = null;
      }
    }

    if (hasFB) {
      if (mode === 'send') {
        var cid = copyOfferId;
        var body = {
          id: cid,
          status: 'waiting',
          createdAt: Date.now(),
          from: copyCode,
          payload: opts.payload || null,
          ackBy: null
        };
        copyRoomId = cid;
        put('copyRooms/' + cid, body).then(function (res) {
          if (!copyOpened || !res) return;
          copyES = listen('copyRooms/' + cid, function (data) {
            if (!copyOpened || !data) return;
            if (data.ackBy || data.status === 'done') {
              del('copyRooms/' + cid);
              copyRoomId = '';
              finishCopy({ via: 'firebase', mode: 'send' });
            }
          });
        });
      } else {
        var scanCopyRooms = function (tree) {
          if (!copyOpened || copyClaiming || !tree) return;
          var now = Date.now();
          var keys = Object.keys(tree);
          for (var i = 0; i < keys.length; i++) {
            var id = keys[i];
            var r = tree[id];
            if (!r || !r.payload || !r.payload.mon) continue;
            if (now - (r.createdAt || 0) > COPY_STALE_MS) {
              del('copyRooms/' + id);
              continue;
            }
            if (r.status !== 'waiting' || r.ackBy || r.from === copyCode) continue;
            copyClaiming = true;
            (function (targetId, payload) {
              claimEmpty('copyRooms/' + targetId + '/ackBy', copyCode).then(function (ok) {
                copyClaiming = false;
                if (!ok || !copyOpened) return;
                patch('copyRooms/' + targetId, { status: 'done' });
                finishCopy({ via: 'firebase', mode: 'receive', payload: payload });
              }).catch(function () { copyClaiming = false; });
            })(id, r.payload);
            return;
          }
        };
        copyES = listen('copyRooms', scanCopyRooms);
        get('copyRooms').then(scanCopyRooms);
      }
    }

    copyTimer = setInterval(function () {
      if (!copyOpened) return;
      if (copyChannel) {
        try {
          if (copyMode === 'send') copyChannel.postMessage({ type: 'copy_offer', id: copyOfferId, code: copyCode, payload: opts.payload });
          else copyChannel.postMessage({ type: 'copy_hello', code: copyCode });
        } catch (e) {}
      }
      if (hasFB) {
        if (copyMode === 'send' && copyRoomId) {
          patch('copyRooms/' + copyRoomId, { createdAt: Date.now() });
        } else if (copyMode === 'receive') {
          get('copyRooms').then(function (data) {
            if (!copyOpened || !data || copyClaiming) return;
            var now = Date.now();
            Object.keys(data).some(function (id) {
              var r = data[id];
              if (!r || !r.payload || !r.payload.mon) return false;
              if (now - (r.createdAt || 0) > COPY_STALE_MS) { del('copyRooms/' + id); return false; }
              if (r.status !== 'waiting' || r.ackBy || r.from === copyCode) return false;
              copyClaiming = true;
              claimEmpty('copyRooms/' + id + '/ackBy', copyCode).then(function (ok) {
                copyClaiming = false;
                if (!ok || !copyOpened) return;
                patch('copyRooms/' + id, { status: 'done' });
                finishCopy({ via: 'firebase', mode: 'receive', payload: r.payload });
              }).catch(function () { copyClaiming = false; });
              return true;
            });
          });
        }
      }
    }, 1500);
    return true;
  }

  root.LinkRoom = {
    configured: configured,
    open: open,
    close: close,
    press: press,
    animTick: animTick,
    view: view,
    openCopy: openCopy,
    closeCopy: closeCopy
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
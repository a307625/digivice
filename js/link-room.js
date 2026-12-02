/**
 * Two-player link lobby on Firebase Realtime Database.
 * Nearest pair is matched first. No distance cap. A phone that has not
 * shared a location never writes a lobby row. The room only carries keys.
 * A fight starts only after the other phone is in the room. Each exchange
 * locks the last A/B/C mash each round. Round four keys lock when exchange
 * four is about to start; then both phones settle and that outgoing plays one
 * or two shots.
 */
(function (root) {
  'use strict';
  /* Four mash rounds (training is five). Mashing starts as soon as the fight
     clocks in. Round n is the last A/B/C before exchange n animates; you may
     mash the next round during the previous exchange. Locks default to A when
     idle; the LCD clock never waits on the network. */
  var LINK_ROUNDS = 4;
  var BATTLE97_MS = 26500;
  /* After a round lock the LCD keeps moving. Wait briefly for the other phone
     to write its mash before defaulting to A so sun/corner marks match tiebreak. */
  var KEY_GRACE_MS = 3000;
  var STALE_MS = 20000;
  var GONE_MS = 12000;
  var PULSE_MS = 3000;

  var code = '';
  var loc = null;
  var hooks = {};
  var lobby = null;
  var lobbyES = null;
  var assignES = null;
  var roomES = null;
  var room = null;
  var roomId = '';
  var side = '';
  var local = null;
  var pulseTimer = null;
  var lobbyTimer = null;
  var opened = false;
  var finished = false;
  var pairing = false;
  var fightStarted = false;
  var seenPulse = { val: null, at: 0 };
  var openedAt = 0;
  var enteredAt = 0;
  var waitTimer = null;
  var liveSent = 0;
  var winnerSent = false;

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
    var i;
    for (i = 0; i < parts.length - 1; i++) {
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
    var i;
    for (i = 0; i < parts.length - 1; i++) {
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
      if (hooks.onStatus && opened && !roomId) hooks.onStatus('連不到對戰資料庫');
    };
    return es;
  }
  function cardNow() {
    var c = hooks.card ? hooks.card() : null;
    return c || {};
  }
  function myRow() {
    var c = cardNow();
    return {
      code: code,
      mon: c.mon || '',
      name: c.name || '',
      lat: loc.lat,
      lng: loc.lng,
      at: Date.now(),
      hp: c.hp | 0,
      atk: c.atk | 0,
      ev: c.ev | 0,
      attr: c.attr || '',
      stage: c.stage || '',
      train: c.train | 0,
      wins: c.wins | 0
    };
  }
  function freshRows() {
    var now = Date.now();
    var rows = [];
    var seen = false;
    Object.keys(lobby || {}).forEach(function (k) {
      var p = lobby[k];
      if (!p || p.lat == null || p.lng == null) return;
      if (now - (p.at || 0) > STALE_MS) return;
      if (!p.mon || !p.hp) return;
      p.code = p.code || k;
      if (p.code === code) seen = true;
      rows.push(p);
    });
    if (!seen && loc && !roomId) rows.push(myRow());
    return rows;
  }
  function publishList() {
    if (!hooks.onList || roomId) return;
    var rows = freshRows().filter(function (p) { return p.code !== code; }).map(function (p) {
      return {
        code: p.code,
        name: p.name || p.mon || p.code,
        mon: p.mon,
        meters: Math.round(root.LinkStats.meters(loc.lat, loc.lng, p.lat, p.lng))
      };
    });
    rows.sort(function (a, b) { return a.meters - b.meters; });
    hooks.onList(rows);
  }
  function claimEmpty(path, value) {
    return fetch(url(path), { headers: { 'X-Firebase-ETag': 'true' } }).then(function (r) {
      var etag = r.headers.get('ETag') || r.headers.get('Etag');
      return r.json().then(function (data) { return { etag: etag, data: data }; });
    }).then(function (got) {
      if (got.data != null) return false;
      if (!got.etag) return false;
      return fetch(url(path), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'if-match': got.etag },
        body: JSON.stringify(value)
      }).then(function (r) { return !!r.ok; });
    }).catch(function () { return false; });
  }
  function roomCard(row) {
    return {
      code: row.code, mon: row.mon, name: row.name || '',
      hp: row.hp | 0, atk: row.atk | 0, ev: row.ev | 0,
      attr: row.attr || '', stage: row.stage || '',
      train: row.train | 0, wins: row.wins | 0
    };
  }
  function createPair(other) {
    var id = 'r' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
    var mine = myRow();
    var first = mine.code < other.code ? mine : other;
    var second = mine.code < other.code ? other : mine;
    var body = {
      seed: Math.floor(Math.random() * 0x7fffffff),
      a: roomCard(first),
      b: roomCard(second),
      rounds: {},
      left: { a: false, b: false },
      winner: '',
      at: Date.now(),
      pulse: {}
    };
    return claimEmpty('assign/' + first.code, id).then(function (okA) {
      if (!okA) return;
      return claimEmpty('assign/' + second.code, id).then(function (okB) {
        if (!okB) { del('assign/' + first.code); return; }
        return put('rooms/' + id, body).then(function () {
          del('lobby/' + first.code);
          del('lobby/' + second.code);
          enterRoom(id);
        });
      });
    });
  }
  function tryPair() {
    if (pairing || roomId || finished || !opened) return;
    var rows = freshRows();
    if (rows.length < 2) return;
    var pairs = [];
    var i, j;
    for (i = 0; i < rows.length; i++) {
      for (j = i + 1; j < rows.length; j++) {
        pairs.push({
          i: rows[i], j: rows[j],
          d: root.LinkStats.meters(rows[i].lat, rows[i].lng, rows[j].lat, rows[j].lng)
        });
      }
    }
    pairs.sort(function (a, b) { return a.d - b.d; });
    var used = {};
    var mine = null;
    for (i = 0; i < pairs.length; i++) {
      var p = pairs[i];
      if (used[p.i.code] || used[p.j.code]) continue;
      used[p.i.code] = 1;
      used[p.j.code] = 1;
      if (p.i.code === code || p.j.code === code) { mine = p; break; }
    }
    if (!mine) return;
    var other = mine.i.code === code ? mine.j : mine.i;
    if (!(code < other.code)) return;
    pairing = true;
    createPair(other).then(function () { pairing = false; }, function () { pairing = false; });
  }
  function otherSide() { return side === 'a' ? 'b' : 'a'; }
  function pack(which) {
    var c = room[which];
    return {
      hp: which === 'a' ? local.hpA : local.hpB,
      atk: c.atk, ev: c.ev,
      dmg: which === 'a' ? local.dmgA : local.dmgB,
      attr: c.attr, stage: c.stage, train: c.train, wins: c.wins
    };
  }
  function battleLocked() {
    return !!(local && local.frozen && local.frozen[LINK_ROUNDS - 1]);
  }
  /* 統一勝負判定：優先比剩餘 HP，平手再用 tiebreak，並確保回傳 'a' 或 'b' */
  function decideWinner() {
    if (local.hpA !== local.hpB) {
      return local.hpA > local.hpB ? 'a' : 'b';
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
    if (side === 'a' && Array.isArray(outcome.hitsA)) local.hits = outcome.hitsA;
    if (side === 'b' && Array.isArray(outcome.hitsB)) local.hits = outcome.hitsB;
    return true;
  }

  function commitBattleOutcome() {
    if (!local || !room) return '';
    // 若 Firebase 已有房主寫入的最終結果，直接採用，確保雙方畫面一致
    if (room.outcome && applyAuthoritativeOutcome(room.outcome)) {
      return local.winner;
    }
    if (!battleLocked()) return '';
    var w = decideWinner();
    local.winner = w;
    local.result = (w === side) ? 'win' : 'loss';
    local.hits = (side === 'a') ? local.hitsA.slice() : local.hitsB.slice();

    if (side === 'a' && roomId && !winnerSent) {
      winnerSent = true;
      var payload = {
        winner: w,
        hitsA: local.hitsA.slice(),
        hitsB: local.hitsB.slice()
      };
      room.outcome = payload;
      put('rooms/' + roomId + '/outcome', payload);
    }
    return w;
  }
  function finishLocal(winner) {
    if (finished || !local) return;
    if (room && room.outcome && applyAuthoritativeOutcome(room.outcome)) {
      finished = true;
      return;
    }
    commitBattleOutcome();
    finished = true;
    var w = winner || local.winner || decideWinner();
    local.winner = w;
    local.result = (w === side) ? 'win' : 'loss';
    if (roomId && !winnerSent && (!room || !room.outcome)) {
      winnerSent = true;
      var payload = {
        winner: w,
        hitsA: local.hitsA.slice(),
        hitsB: local.hitsB.slice()
      };
      if (room) room.outcome = payload;
      put('rooms/' + roomId + '/outcome', payload);
    }
  }
  function notifyResultIfReady() {
    if (!local || !finished || local.notified || !local.result) return;
    if (movieMs() < BATTLE97_MS) return;
    local.notified = true;
    if (hooks.onResult) hooks.onResult(local.result);
  }
  function roundRow(n) {
    var rounds = room && room.rounds;
    if (!rounds) return null;
    return rounds[String(n)] || rounds[n] || null;
  }
  function roundStart(n) {
    if (n <= 0) return 0;
    return 7500 + (n - 1) * 4000;
  }
  function lockMs(n) {
    return 7500 + n * 4000;
  }
  function activeRound(ms) {
    var n;
    if (ms < 0) return -1;
    for (n = 0; n < LINK_ROUNDS; n++) {
      if (ms >= roundStart(n) && ms < lockMs(n)) return n;
    }
    return -1;
  }
  function movieMs() {
    return Date.now() - room.liveAt;
  }
  function validKey(k) {
    return k === 'A' || k === 'B' || k === 'C';
  }
  function keyOrDefault(k) {
    return validKey(k) ? k : 'A';
  }
  /* Recompute HP from the room rows every sync so a late Firebase mash cannot
     leave the LCD on the opposite win/loss from tiebreak. */
  function replayFight(elapsed) {
    if (!local || !room) return;
    local.hpA = room.a.hp | 0;
    local.hpB = room.b.hp | 0;
    local.dmgA = 0;
    local.dmgB = 0;
    local.hitsA = [false, false, false, false];
    local.hitsB = [false, false, false, false];
    local.frozen = [null, null, null, null];
    var n;
    for (n = 0; n < LINK_ROUNDS; n++) {
      if (elapsed < lockMs(n)) break;
      var row = roundRow(n);
      var other = otherSide();
      var theirs = row && row[other];
      var mine = local.keys[n];
      if (!mine && elapsed >= lockMs(n)) {
        local.keys[n] = 'A';
        put('rooms/' + roomId + '/rounds/' + n + '/' + side, 'A');
        mine = 'A';
      }
      if (!validKey(theirs) && elapsed < lockMs(n) + KEY_GRACE_MS) break;
      mine = keyOrDefault(mine);
      theirs = keyOrDefault(theirs);
      var ka = side === 'a' ? mine : theirs;
      var kb = side === 'b' ? mine : theirs;
      local.frozen[n] = { a: ka, b: kb };
      var seed = room.seed | 0;
      var da = root.LinkStats.swing(ka, room.a.atk, room.b.ev, room.a.attr, room.b.attr, seed, n, 'a');
      var db = root.LinkStats.swing(kb, room.b.atk, room.a.ev, room.b.attr, room.a.attr, seed, n, 'b');
      local.hpB = Math.max(0, local.hpB - da);
      local.hpA = Math.max(0, local.hpA - db);
      local.dmgA += da;
      local.dmgB += db;
      // 修正：da 是 a 擊中 b 的傷害；db 是 b 擊中 a 的傷害
      local.hitsA[n] = da > 0;
      local.hitsB[n] = db > 0;
    }
    if (!room.outcome) {
      local.hits = (side === 'a') ? local.hitsA.slice() : local.hitsB.slice();
    }
  }
  function sync() {
    if (!local || !room || !room.liveAt) return;
    if (room.outcome) applyAuthoritativeOutcome(room.outcome);
    if (!finished) {
      var elapsed = Date.now() - room.liveAt;
      replayFight(elapsed);
      commitBattleOutcome();
      if (opponentGone() && movieMs() < BATTLE97_MS - 1500) finishLocal(side);
      else if (movieMs() >= BATTLE97_MS) finishLocal(local.winner || '');
    } else {
      commitBattleOutcome();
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
  function opponentGone() {
    if (!room || !side || !seenPulse.at) return false;
    var other = otherSide();
    if (room.left && room.left[other]) return true;
    return Date.now() - seenPulse.at > GONE_MS;
  }
  function livePair(data) {
    if (!data || !data.a || !data.b || data.winner) return false;
    if (!data.a.code || !data.b.code || data.a.code === data.b.code) return false;
    if (data.a.code !== code && data.b.code !== code) return false;
    if (!data.at || data.at < openedAt - 5000) return false;
    return true;
  }
  function considerAssign(id) {
    if (!opened || finished || fightStarted) return;
    get('rooms/' + id).then(function (data) {
      if (!opened || finished || fightStarted) return;
      if (livePair(data)) { enterRoom(id); return; }
      get('assign/' + code).then(function (cur) {
        if (cur === id && opened && !fightStarted) del('assign/' + code);
      });
    });
  }
  function onRoom(data) {
    if (!data || !data.a || !data.b) return;
    if (data.a.code !== code && data.b.code !== code) return;
    room = data;
    if (!local) {
      side = data.a.code === code ? 'a' : 'b';
      var existing = data.pulse && data.pulse[otherSide()];
      local = {
        keys: [null, null, null, null],
        frozen: [null, null, null, null],
        hits: [false, false, false, false],
        result: '',
        winner: '',
        notified: false,
        hpA: data.a.hp | 0,
        hpB: data.b.hp | 0,
        dmgA: 0,
        dmgB: 0
      };
      seenPulse.val = existing == null ? null : existing;
      seenPulse.at = existing == null ? 0 : Date.now();
      if (pulseTimer) clearInterval(pulseTimer);
      pulseTimer = setInterval(function () {
        if (!roomId || !side || finished) return;
        var body = {};
        body[side] = Date.now();
        patch('rooms/' + roomId + '/pulse', body);
      }, PULSE_MS);
    }
    notePulse();
    if (!data.liveAt && side === 'a' && seenPulse.at) {
      if (!liveSent || Date.now() - liveSent > 2000) {
        liveSent = Date.now();
        put('rooms/' + roomId + '/liveAt', Date.now());
      }
    }
    if (data.liveAt && !fightStarted) {
      fightStarted = true;
      if (waitTimer) { clearInterval(waitTimer); waitTimer = null; }
      if (hooks.onFight) hooks.onFight();
    }
    sync();
  }
  function leaveUnstarted() {
    var stale = roomId;
    if (waitTimer) { clearInterval(waitTimer); waitTimer = null; }
    if (roomES) { roomES.close(); roomES = null; }
    if (pulseTimer) { clearInterval(pulseTimer); pulseTimer = null; }
    roomId = '';
    room = null;
    local = null;
    side = '';
    fightStarted = false;
    seenPulse.val = null;
    seenPulse.at = 0;
    if (stale) del('rooms/' + stale);
    if (code) del('assign/' + code);
    if (hooks.onStatus) hooks.onStatus('對方沒有進來。繼續等下一個人。');
    put('lobby/' + code, myRow());
    if (!lobbyTimer) {
      lobbyTimer = setInterval(function () {
        if (!opened || roomId) return;
        put('lobby/' + code, myRow());
        tryPair();
      }, 5000);
    }
  }
  function enterRoom(id) {
    if (!id || (roomId === id && roomES)) return;
    roomId = id;
    enteredAt = Date.now();
    liveSent = 0;
    winnerSent = false;
    if (roomES) roomES.close();
    roomES = listen('rooms/' + id, onRoom);
    if (waitTimer) clearInterval(waitTimer);
    waitTimer = setInterval(function () {
      if (!opened || fightStarted || finished) {
        clearInterval(waitTimer);
        waitTimer = null;
        return;
      }
      if (Date.now() - enteredAt > 15000) leaveUnstarted();
    }, 1000);
    if (hooks.onStatus) hooks.onStatus('等人進來');
  }
  function open(opts) {
    close(false);
    if (!configured()) {
      if (opts.onStatus) opts.onStatus('對戰資料庫還沒設好');
      return;
    }
    if (!opts || !opts.loc || opts.loc.lat == null) {
      if (opts && opts.onStatus) opts.onStatus('沒有定位，不會進名單');
      return;
    }
    code = String(opts.code || '');
    loc = { lat: opts.loc.lat, lng: opts.loc.lng };
    hooks = opts;
    opened = true;
    openedAt = Date.now();
    finished = false;
    fightStarted = false;
    room = null;
    roomId = '';
    local = null;
    side = '';
    seenPulse.val = null;
    seenPulse.at = 0;
    liveSent = 0;
    winnerSent = false;
    put('lobby/' + code, myRow());
    if (hooks.onStatus) hooks.onStatus('已進名單。距離近的人先配對。');
    lobbyES = listen('lobby', function (data) {
      lobby = data || {};
      publishList();
      tryPair();
    });
    assignES = listen('assign/' + code, function (id) {
      if (typeof id === 'string' && id) considerAssign(id);
    });
    lobbyTimer = setInterval(function () {
      if (!opened || roomId) return;
      if (typeof hooks.loc === 'function') {
        var next = hooks.loc();
        if (next && next.lat != null) loc = { lat: next.lat, lng: next.lng };
      }
      put('lobby/' + code, myRow());
      tryPair();
    }, 5000);
  }
  function close(markLeft) {
    if (markLeft && local && room && room.liveAt && !finished) {
      var body = {};
      body[side] = true;
      patch('rooms/' + roomId + '/left', body);
      finishLocal(local.winner || '');
      return;
    }
    if (pulseTimer) { clearInterval(pulseTimer); pulseTimer = null; }
    if (lobbyTimer) { clearInterval(lobbyTimer); lobbyTimer = null; }
    if (waitTimer) { clearInterval(waitTimer); waitTimer = null; }
    if (code) {
      del('assign/' + code);
      del('lobby/' + code);
    }
    if (roomId && !fightStarted) del('rooms/' + roomId);
    if (lobbyES) { lobbyES.close(); lobbyES = null; }
    if (assignES) { assignES.close(); assignES = null; }
    if (roomES) { roomES.close(); roomES = null; }
    opened = false;
    roomId = '';
    room = null;
    local = null;
    side = '';
    finished = false;
    fightStarted = false;
    winnerSent = false;
  }
  function press(key) {
    if (!local || finished || !room || !room.liveAt) return;
    if (key !== 'A' && key !== 'B' && key !== 'C') return;
    var ms = Date.now() - room.liveAt;
    var n = activeRound(ms);
    if (n < 0 || local.frozen[n]) return;
    local.keys[n] = key;
    put('rooms/' + roomId + '/rounds/' + n + '/' + side, key);
  }
  function animTick() { sync(); }
  function view() {
    sync();
    if (!local || !room || !room.liveAt) return null;
    var foe = side === 'a' ? room.b : room.a;
    var hasOutcome = !!(room.outcome && (room.outcome.winner === 'a' || room.outcome.winner === 'b'));
    return {
      ms: movieMs(),
      foe: foe && foe.mon,
      result: (hasOutcome || battleLocked() || finished) ? local.result : '',
      hits: local.hits,
      finished: finished
    };
  }
  root.LinkRoom = {
    configured: configured,
    open: open,
    close: close,
    press: press,
    animTick: animTick,
    view: view
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);

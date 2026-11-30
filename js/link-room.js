/**
 * Two-player link lobby on Firebase Realtime Database.
 * Nearest pair is matched first. No distance cap. A phone that has not
 * shared a location never writes a lobby row. The room only carries keys;
 * both phones run the same five-round rules.
 */
(function (root) {
  'use strict';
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
      pulse: { a: Date.now(), b: Date.now() }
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
  function finishLocal(winner) {
    if (finished || !local) return;
    finished = true;
    var w = winner || (room && room.winner) || '';
    if (!w && room) {
      w = root.LinkStats.tiebreak(pack('a'), pack('b'), room.seed | 0);
      put('rooms/' + roomId + '/winner', w);
    }
    local.phase = 'result';
    local.result = w === side ? 'win' : 'loss';
    if (hooks.onResult) hooks.onResult(local.result);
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
  function maybeResolve() {
    if (!local || finished || !room) return;
    if (room.winner) { finishLocal(room.winner); return; }
    var n = local.round;
    var row = room.rounds && room.rounds[String(n)];
    if (!row && room.rounds) row = room.rounds[n];
    if (row && local.applied < n && row.a && row.b) {
      var seed = room.seed | 0;
      var da = root.LinkStats.swing(row.a, room.a.atk, room.b.ev, room.a.attr, room.b.attr, seed, n, 'a');
      var db = root.LinkStats.swing(row.b, room.b.atk, room.a.ev, room.b.attr, room.a.attr, seed, n, 'b');
      local.hpB = Math.max(0, local.hpB - da);
      local.hpA = Math.max(0, local.hpA - db);
      local.dmgA += da;
      local.dmgB += db;
      local.applied = n;
      local.lastOut = side === 'a' ? da : db;
      local.lastIn = side === 'a' ? db : da;
      local.phase = 'hit';
      local.t = 0;
    } else if (opponentGone() && !(row && row.a && row.b)) {
      finishLocal('');
    }
  }
  function onRoom(data) {
    if (!data || !data.a || !data.b) return;
    room = data;
    if (!local) {
      side = data.a.code === code ? 'a' : 'b';
      local = {
        phase: 'round', round: 0, t: 0, key: null, sent: false,
        hpA: data.a.hp | 0, hpB: data.b.hp | 0, dmgA: 0, dmgB: 0,
        applied: -1, lastIn: 0, lastOut: 0, result: ''
      };
      seenPulse.at = Date.now();
      seenPulse.val = data.pulse ? data.pulse[otherSide()] : null;
      if (!fightStarted && hooks.onFight) { fightStarted = true; hooks.onFight(); }
      if (pulseTimer) clearInterval(pulseTimer);
      pulseTimer = setInterval(function () {
        if (!roomId || !side || finished) return;
        var body = {};
        body[side] = Date.now();
        patch('rooms/' + roomId + '/pulse', body);
      }, PULSE_MS);
    }
    notePulse();
    maybeResolve();
  }
  function enterRoom(id) {
    if (!id || (roomId === id && roomES)) return;
    roomId = id;
    if (lobbyTimer) { clearInterval(lobbyTimer); lobbyTimer = null; }
    if (roomES) roomES.close();
    roomES = listen('rooms/' + id, onRoom);
    if (hooks.onStatus) hooks.onStatus('已接上，開始對打');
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
    finished = false;
    fightStarted = false;
    room = null;
    roomId = '';
    local = null;
    side = '';
    put('lobby/' + code, myRow());
    if (hooks.onStatus) hooks.onStatus('已進名單。距離近的人先配對。');
    lobbyES = listen('lobby', function (data) {
      lobby = data || {};
      publishList();
      tryPair();
    });
    assignES = listen('assign/' + code, function (id) {
      if (typeof id === 'string' && id) enterRoom(id);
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
    if (markLeft && local && room && !finished) {
      var body = {};
      body[side] = true;
      patch('rooms/' + roomId + '/left', body);
      finishLocal('');
      return;
    }
    if (pulseTimer) { clearInterval(pulseTimer); pulseTimer = null; }
    if (lobbyTimer) { clearInterval(lobbyTimer); lobbyTimer = null; }
    if (opened && code) del('lobby/' + code);
    if (lobbyES) { lobbyES.close(); lobbyES = null; }
    if (assignES) { assignES.close(); assignES = null; }
    if (roomES) { roomES.close(); roomES = null; }
    opened = false;
  }
  function press(key) {
    if (!local || finished || local.phase !== 'round' || local.key) return;
    if (key !== 'A' && key !== 'B' && key !== 'C') return;
    local.key = key;
  }
  function animTick() {
    if (!local || finished) return;
    if (local.phase === 'round') {
      local.t++;
      if (local.t >= 8 && !local.sent) {
        local.sent = true;
        put('rooms/' + roomId + '/rounds/' + local.round + '/' + side, local.key || 'A');
        local.phase = 'wait';
      }
    } else if (local.phase === 'hit') {
      local.t++;
      if (local.t >= 4) {
        if (local.round >= 4) finishLocal(room && room.winner);
        else {
          local.round++;
          local.t = 0;
          local.key = null;
          local.sent = false;
          local.phase = 'round';
        }
      }
    } else if (local.phase === 'wait') {
      maybeResolve();
    }
  }
  function view() {
    if (!local || !room) return null;
    var foe = side === 'a' ? room.b : room.a;
    return {
      phase: local.phase,
      t: local.t,
      round: local.round,
      foe: foe && foe.mon,
      hpSelf: side === 'a' ? local.hpA : local.hpB,
      hpFoe: side === 'a' ? local.hpB : local.hpA,
      lastIn: local.lastIn,
      lastOut: local.lastOut,
      result: local.result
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

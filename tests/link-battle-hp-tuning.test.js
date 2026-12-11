#!/usr/bin/env node
'use strict';
/**
 * v220/v221 link battle tuning: tiered battle HP, post-KO damage lock,
 * defMash from the current round, C-key vs desperate dodge.
 */
var fs = require('fs');
var path = require('path');
var vm = require('vm');
var root = path.join(__dirname, '..');

var passed = 0, failed = 0;
function ok(c, m) { if (c) passed++; else { failed++; console.log('  FAIL  ' + m); } }
function eq(a, b, m) { ok(a === b, m + ' (got ' + JSON.stringify(a) + ', expected ' + JSON.stringify(b) + ')'); }

var statsSrc = fs.readFileSync(path.join(root, 'js/link-stats.js'), 'utf8');
var roomSrc = fs.readFileSync(path.join(root, 'js/link-room.js'), 'utf8');
var S = require(path.join(root, 'js/link-stats.js'));

console.log('1) calcBattleHp');
eq(JSON.stringify(S.STAGE_HP_MULT), JSON.stringify({ rookie: 2.35, champion: 1.65, ultimate: 1.45, mega: 1, super: 1 }), 'stage multipliers');
var sum = {}, cnt = {};
Object.keys(S.BANDS).forEach(function (id) {
  var b = S.BANDS[id];
  sum[b.stage] = (sum[b.stage] || 0) + (b.hp[0] + b.hp[1]) / 2;
  cnt[b.stage] = (cnt[b.stage] || 0) + 1;
});
['rookie', 'champion', 'ultimate', 'mega', 'super'].forEach(function (st) {
  var avg = sum[st] / cnt[st];
  ok(Math.abs(S.STAGE_AVG_HP[st] - avg) < 1e-9, st + ' average HP from BANDS');
  var mons = Object.keys(S.BANDS).filter(function (id) { return S.BANDS[id].stage === st; });
  var lo = S.BANDS[mons[0]].hp[0], hi = S.BANDS[mons[0]].hp[1];
  mons.forEach(function (id) { lo = Math.min(lo, S.BANDS[id].hp[0]); hi = Math.max(hi, S.BANDS[id].hp[1]); });
  [lo, Math.round((lo + hi) / 2), hi].forEach(function (raw) {
    var want = Math.max(10, Math.round((raw * 0.8 + avg * 0.2) * S.STAGE_HP_MULT[st]));
    eq(S.calcBattleHp(raw, st), want, st + ' raw ' + raw + ' uses 80/20 soft floor x mult');
  });
  eq(S.calcBattleHp(0, st), 0, st + ' raw 0 -> 0');
  eq(S.calcBattleHp(-5, st), 0, st + ' negative -> 0');
  ok(S.calcBattleHp(1, st) >= 10, st + ' minimum battle HP is 10');
});
eq(S.calcBattleHp(20, 'baby'), 30, 'unknown stage falls back to 1.5x');
eq(S.calcBattleHp(20), 30, 'missing stage falls back to 1.5x');
eq(S.calcBattleHp(0, 'baby'), 0, 'fallback raw 0 -> 0');
ok(S.calcBattleHp(16, 'rookie') > S.calcBattleHp(9, 'rookie'), 'rookie keeps raised-value ordering');

console.log('2) C key vs desperate dodge');
function cRate(ctx, N) {
  var d = 0;
  for (var i = 0; i < N; i++) {
    var r = S.swingWithMechanics({ a: 0, b: 0, c: 20, total: 20, main: 'C' }, ctx, i, i % 4, i % 2 ? 'b' : 'a', 0);
    if (r.dodged) { d++; ok(r.dmg === 0, 'dodged C deals 0'); }
  }
  return d / N;
}
var N = 20000;
var notDesp = { atk: 10, foeEv: 6, attr: 'vaccine', foeAttr: 'data', atkHp: 50, atkMaxHp: 50, defHp: 40, defMaxHp: 50, defMash: 40 };
eq(cRate(notDesp, 3000), 0, 'C is undodgeable when defender is not desperate');
var desp = { atk: 10, foeEv: 6, attr: 'vaccine', foeAttr: 'data', atkHp: 50, atkMaxHp: 50, defHp: 10, defMaxHp: 50, defMash: 40 };
var dd = S.desperateMashBonus(10, 50, 40);
ok(dd.active, 'defender at 20% HP is desperate');
var cr = cRate(desp, N);
var wantC = dd.bonusDodge * 0.5;
ok(Math.abs(cr - wantC) < 0.012, 'desperate C dodge rate ~ half of desperate bonus (' + cr.toFixed(4) + ' vs ' + wantC.toFixed(4) + ')');
// A key into a desperate defender should dodge more often than C (full desperate bonus + base).
var aD = 0;
for (var i = 0; i < N; i++) {
  var ra = S.swingWithMechanics({ a: 20, b: 0, c: 0, total: 20, main: 'A' }, desp, i, i % 4, i % 2 ? 'b' : 'a', 0);
  if (ra.dodged) aD++;
}
ok(aD / N > cr, 'A into desperate defender dodges more than C');
eq(S.desperateMashBonus(10, 50, 40).bonusDmg, 1 + 4 + Math.round(((0.5 - 0.2) / 0.5) * 2), 'desperateMashBonus bonusDmg unchanged');

console.log('3) link-room.js replayFight');
// Load link-room.js in a sandbox and expose its internals for direct replay.
function loadRoom(statsOverride) {
  var ctx = {
    console: console, Math: Math, JSON: JSON, Promise: Promise, Date: Date,
    setInterval: function () { return 0; }, clearInterval: function () {},
    setTimeout: function () { return 0; }, clearTimeout: function () {},
    fetch: function () { return Promise.resolve(null); },
    LINK_FIREBASE: { databaseURL: 'https://example.invalid' }
  };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(statsOverride || statsSrc, ctx);
  var expose = '  root.__t = { set: function (r, s) { room = r; side = s; roomId = "r1"; code = s === "a" ? r.a.code : r.b.code; local = null; onRoom(r); if (local && r.rounds) { for (var i = 0; i < 4; i++) { var rr = r.rounds[String(i)]; if (rr && rr[s]) { local.keys[i] = rr[s]; local.mash[i].sent = true; local.mash[i].lastSentAt = 1; } } } }, replay: replayFight, local: function () { return local; }, scaleHp: scaleHp, decide: decideWinner };\n  root.LinkRoom = {';
  var src = roomSrc.replace('  root.LinkRoom = {', expose);
  if (src === roomSrc) throw new Error('expose hook failed');
  vm.runInContext(src, ctx);
  return ctx;
}

function mv(main, total) {
  var o = { a: 0, b: 0, c: 0, total: total, main: main };
  o[main.toLowerCase()] = total;
  return o;
}

function fight(a, b, rounds, seed, statsOverride) {
  var ctx = loadRoom(statsOverride);
  var r = {
    status: 'fighting', liveAt: 1, seed: seed == null ? 7 : seed,
    a: Object.assign({ code: 'AAA' }, a),
    b: Object.assign({ code: 'BBB' }, b),
    rounds: {}
  };
  rounds.forEach(function (x, n) { r.rounds[String(n)] = { a: x[0], b: x[1] }; });
  ctx.__t.set(r, 'a');
  ctx.__t.replay(19000);
  return ctx.__t.local();
}

var rookie = { mon: 'agumon', hp: 16, atk: 5, ev: 0, attr: 'vaccine', stage: 'rookie' };
var L0 = fight(rookie, rookie, [[mv('A', 20), mv('A', 20)]]);
eq(L0.maxHpA, S.calcBattleHp(16, 'rookie'), 'room uses tiered battle HP for rookie');
var mega = { mon: 'metalgreymon', hp: 70, atk: 13, ev: 5, attr: 'vaccine', stage: 'mega' };
var champ = { mon: 'greymon', hp: 27, atk: 6, ev: 1, attr: 'vaccine', stage: 'champion' };
var Lm = fight(mega, champ, [[mv('A', 20), mv('A', 20)]]);
eq(Lm.maxHpA, S.calcBattleHp(70, 'mega'), 'room uses tiered battle HP for mega');
eq(Lm.maxHpB, S.calcBattleHp(27, 'champion'), 'room uses tiered battle HP for champion');
var sup = { mon: 'omegamon', hp: 99, atk: 14, ev: 6, attr: 'vaccine', stage: 'super' };
eq(fight(sup, sup, [[mv('A', 20), mv('A', 20)]]).maxHpA, S.calcBattleHp(99, 'super'), 'room uses tiered battle HP for super');
// B side sees the same scaling
(function () {
  var ctx = loadRoom();
  var r = { status: 'fighting', liveAt: 1, seed: 1, a: Object.assign({ code: 'AAA' }, mega), b: Object.assign({ code: 'BBB' }, champ), rounds: {} };
  ctx.__t.set(r, 'b');
  ctx.__t.replay(19000);
  var lb = ctx.__t.local();
  eq(lb.maxHpA, S.calcBattleHp(70, 'mega'), 'B client: A max HP tiered');
  eq(lb.maxHpB, S.calcBattleHp(27, 'champion'), 'B client: B max HP tiered');
})();

// Post-KO lock
var strong = { mon: 'x', hp: 60, atk: 16, ev: 6, attr: 'vaccine', stage: 'mega' };
var weak = { mon: 'y', hp: 9, atk: 16, ev: 0, attr: 'virus', stage: 'rookie' };
var koCases = 0, postKoDamage = 0, deadCounterKill = 0, frozenOk = 0;
for (var sd = 0; sd < 80; sd++) {
  var L = fight(strong, weak, [[mv('A', 40), mv('C', 40)], [mv('A', 40), mv('C', 40)], [mv('C', 40), mv('C', 40)], [mv('C', 40), mv('C', 40)]], sd);
  var firstKo = -1;
  for (var n = 0; n < 4; n++) {
    if (firstKo < 0 && (L.hpHistA[n] <= 0 || L.hpHistB[n] <= 0)) firstKo = n;
  }
  if (firstKo >= 0 && firstKo < 3) {
    koCases++;
    if (L.frozen[3] && L.frozen[3].a && L.frozen[3].b) frozenOk++;
    for (n = firstKo + 1; n < 4; n++) {
      if (L.hpHistA[n] !== L.hpHistA[firstKo] || L.hpHistB[n] !== L.hpHistB[firstKo]) postKoDamage++;
      if (L.hitsA[n] || L.hitsB[n]) postKoDamage++;
    }
    if (L.hpHistA[firstKo] > 0 && L.hpA <= 0) deadCounterKill++;
    if (L.hpHistB[firstKo] > 0 && L.hpB <= 0) deadCounterKill++;
  }
}
ok(koCases > 0, 'found early-KO scenarios to check (' + koCases + ')');
eq(frozenOk, koCases, 'rounds after KO are still frozen (records stay consistent)');
eq(postKoDamage, 0, 'no HP change or hit recorded after a KO');
eq(deadCounterKill, 0, 'a dead side never drags the winner to 0 later');

// defMash: desperate defender's dodge depends on the CURRENT round mash, not the previous one.
var calls = [];
var spyStats = statsSrc.replace('  root.LinkStats = api;', '  var _swm = swingWithMechanics;\n  api.swingWithMechanics = function (mv, ctx, seed, round, attacker, bonus) { root.__calls = root.__calls || []; root.__calls.push({ round: round, attacker: attacker, defMash: ctx.defMash, defHp: ctx.defHp }); return _swm(mv, ctx, seed, round, attacker, bonus); };\n  root.LinkStats = api;');
ok(spyStats !== statsSrc, 'spy installed');
var tank = { mon: 't', hp: 90, atk: 1, ev: 0, attr: 'data', stage: 'super' };
var mashRounds = [[mv('A', 5), mv('A', 7)], [mv('A', 31), mv('A', 33)], [mv('A', 11), mv('A', 13)], [mv('A', 21), mv('A', 23)]];
(function () {
  var ctx = loadRoom(spyStats);
  var r = { status: 'fighting', liveAt: 1, seed: 3, a: Object.assign({ code: 'AAA' }, tank), b: Object.assign({ code: 'BBB' }, tank), rounds: {} };
  mashRounds.forEach(function (x, n) { r.rounds[String(n)] = { a: x[0], b: x[1] }; });
  ctx.__t.set(r, 'a');
  ctx.__t.replay(19000);
  // onRoom() replays once before the local keys are filled in; keep only the final explicit replay.
  calls = (ctx.__calls || []).slice(-8);
})();
ok(calls.length >= 8, 'captured swing calls (' + calls.length + ')');
calls.forEach(function (c) {
  var r = mashRounds[c.round];
  // attacker 'a' hits defender b -> defMash is b's mash this round; attacker 'b' -> a's mash this round
  var want = c.attacker === 'a' ? r[1].total : r[0].total;
  eq(c.defMash, want, 'round ' + c.round + ' attacker ' + c.attacker + ' defMash = defender current-round mash');
});

// v221: tieScore uses damage as a share of the foe's max HP
console.log('4) v221 tieScore (dmg / foeMaxHp) * 40');
function near(a, b, m) { ok(Math.abs(a - b) < 0.01, m + ' (got ' + a + ', expected ' + b + ')'); }
var elec = { hp: 0, atk: 6, ev: 1, dmg: 60, mashTotal: 84, foeMaxHp: 50, attr: 'data', stage: 'rookie' };
var agu = { hp: 0, atk: 6, ev: 1, dmg: 36, mashTotal: 63, foeMaxHp: 28, attr: 'vaccine', stage: 'rookie' };
near(S.tieScore(elec), 96.0, 'Elecmon tieScore');
near(S.tieScore(agu), 94.18, 'Agumon tieScore');
var margin = S.tieScore(elec) - S.tieScore(agu);
ok(margin > 1.8 && margin < 1.9, 'Elecmon wins the simultaneous KO by ~1.82-1.85 (' + margin.toFixed(3) + ')');
eq(S.tiebreak(elec, agu, 0), 'a', 'tiebreak: Elecmon (a) wins');
eq(S.tiebreak(agu, elec, 0), 'b', 'tiebreak: Elecmon (b) wins');
// Equal mash, equal share of foe max HP -> no raw-damage edge for either side
var lowHp = { hp: 0, atk: 5, ev: 0, dmg: 50, mashTotal: 60, foeMaxHp: 50 };
var highHp = { hp: 0, atk: 5, ev: 0, dmg: 28, mashTotal: 60, foeMaxHp: 28 };
near(S.tieScore(lowHp), S.tieScore(highHp), 'same % of foeMaxHp and same mash -> equal scores');
ok(S.tieScore({ hp: 0, atk: 5, ev: 0, dmg: 28, mashTotal: 60, foeMaxHp: 50 }) < S.tieScore({ hp: 0, atk: 5, ev: 0, dmg: 28, mashTotal: 60, foeMaxHp: 28 }), 'same raw damage is worth more against a smaller foe');
// Fallback when foeMaxHp is missing / invalid keeps the old raw-damage term
[undefined, 0, -3, NaN].forEach(function (f) {
  near(S.tieScore({ hp: 1, atk: 2, ev: 1, dmg: 10, mashTotal: 8, foeMaxHp: f }), 10 + 8 + 3 + 15 + 2, 'foeMaxHp ' + f + ' falls back to dmg * 1.5');
});
near(S.tieScore({ hp: 1, atk: 2, ev: 1, dmg: 10, mashTotal: 8 }), 38, 'foeMaxHp omitted falls back to dmg * 1.5');
// link-room pack() passes the opponent's max HP into the tiebreak
(function () {
  var spy = statsSrc.replace('  root.LinkStats = api;', '  var _tb = tiebreak;\n  api.tiebreak = function (a, b, seed) { root.__tb = { a: a, b: b }; return _tb(a, b, seed); };\n  root.LinkStats = api;');
  ok(spy !== statsSrc, 'tiebreak spy installed');
  var ctx = loadRoom(spy);
  var r = { status: 'fighting', liveAt: 1, seed: 3, a: Object.assign({ code: 'AAA' }, rookie), b: Object.assign({ code: 'BBB' }, rookie), rounds: {} };
  ctx.__t.set(r, 'a');
  var L = ctx.__t.local();
  L.hpA = 0; L.hpB = 0; L.dmgA = 5; L.dmgB = 5; L.maxHpA = 28; L.maxHpB = 50;
  ctx.__t.decide();
  ok(ctx.__tb, 'decideWinner reached tiebreak');
  eq(ctx.__tb.a.foeMaxHp, 50, 'pack(a).foeMaxHp = B max HP');
  eq(ctx.__tb.b.foeMaxHp, 28, 'pack(b).foeMaxHp = A max HP');
})();

// ES5 compatibility
[statsSrc, roomSrc].forEach(function (src, i) {
  ok(!/\b(let|const)\s/.test(src) && !/=>/.test(src), (i ? 'link-room' : 'link-stats') + ' stays ES5');
});

console.log(passed + ' passed, ' + failed + ' failed');
if (failed) process.exit(1);

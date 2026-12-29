#!/usr/bin/env node
'use strict';

/**
 * v321: Verifies DM20 Link Battle "20th タッグ (Tag 2v2)" and "そのた (OTHER)"
 * modes:
 * 1) LinkRoom matchmake() mode isolation (single/tag/other, legacy room compat)
 * 2) LinkRoom replayFight() Tag 2v2 combined HP / rotation / determinism and
 *    OTHER simplified 1997 rules (mash bonus ignored)
 * 3) DM20 Connect menu flow -> LinkRoom.open(mode, card.partner) ->
 *    Tag rendering (intro / swap / 3-stage win / dual loss) ->
 *    finishLinkToPlay() dual-pet stats & Jogress trigger at 5 battles
 * 4) DM20 OTHER -> mode 'other', 1997 drawLinkBattle() dispatch, DM20 banner wait
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
global.EvolutionData = require(path.join(ROOT, 'js/evolution-data.js'));
global.Evolution = require(path.join(ROOT, 'js/evolution.js'));
global.Devices = require(path.join(ROOT, 'js/devices/registry.js'));
global.Dm20Colosseum = require(path.join(ROOT, 'js/devices/dm20/colosseum.js'));
const LinkStats = require(path.join(ROOT, 'js/link-stats.js'));
global.LinkStats = LinkStats;
const Engine = require(path.join(ROOT, 'js/engine.js'));
const Dm20UI = require(path.join(ROOT, 'js/devices/dm20/ui.js'));

const roomSrc = fs.readFileSync(path.join(ROOT, 'js/link-room.js'), 'utf8');
const statsSrc = fs.readFileSync(path.join(ROOT, 'js/link-stats.js'), 'utf8');
const uiSrc = fs.readFileSync(path.join(ROOT, 'js/ui.js'), 'utf8');

let passed = 0;
let failed = 0;
function ok(cond, msg) {
  if (cond) passed++;
  else { failed++; console.error('  FAIL:', msg); }
}
function eq(a, b, msg) {
  const sa = JSON.stringify(a), sb = JSON.stringify(b);
  ok(sa === sb, msg + ' (got ' + sa + ', expected ' + sb + ')');
}

function loadLinkRoomSandbox(fetchImpl) {
  const puts = [];
  const patches = [];
  const joins = [];
  const ctx = {
    console, Math, JSON, Promise, Date, Object, Array, String, Number,
    setInterval: () => 0, clearInterval: () => {},
    setTimeout: () => 0, clearTimeout: () => {},
    EventSource: function () { return { addEventListener() {}, close() {} }; },
    fetch: fetchImpl || function (u, opts) {
      const m = (opts && opts.method) || 'GET';
      const body = opts && opts.body ? JSON.parse(opts.body) : null;
      if (m === 'PUT') {
        puts.push({ url: u, body });
        if (u.indexOf('/b.json') >= 0) joins.push({ url: u, body });
        return Promise.resolve({ ok: true, json: () => Promise.resolve(body) });
      }
      if (m === 'PATCH') {
        patches.push({ url: u, body });
        return Promise.resolve({ ok: true, json: () => Promise.resolve(body) });
      }
      if (opts && opts.headers && opts.headers['X-Firebase-ETag']) {
        return Promise.resolve({
          ok: true,
          headers: { get: () => 'etag-1' },
          json: () => Promise.resolve(null)
        });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve(null) });
    },
    LINK_FIREBASE: { databaseURL: 'https://example.invalid' }
  };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(statsSrc, ctx);
  const expose =
    '  root.__t = {\n' +
    '    matchmake: matchmake,\n' +
    '    myCard: myCard,\n' +
    '    getMode: function () { return mode; },\n' +
    '    set: function (r, s) { room = r; side = s; roomId = "r1"; code = s === "a" ? r.a.code : r.b.code; mode = roomFightMode(r); local = null; onRoom(r); if (local && r.rounds) { for (var i = 0; i < 4; i++) { var rr = r.rounds[String(i)]; if (rr && rr[s]) { local.keys[i] = rr[s]; local.mash[i].sent = true; local.mash[i].lastSentAt = 1; } } } },\n' +
    '    replay: replayFight,\n' +
    '    local: function () { return local; },\n' +
    '    decide: decideWinner,\n' +
    '    pack: pack\n' +
    '  };\n  root.LinkRoom = {';
  vm.runInContext(roomSrc.replace('  root.LinkRoom = {', expose), ctx);
  return { ctx, puts, patches, joins };
}

function mv(main, total) {
  const o = { a: 0, b: 0, c: 0, total, main };
  o[main.toLowerCase()] = total;
  return o;
}

// =========================================================================
// 1. LinkRoom matchmake() mode isolation & legacy compat
// =========================================================================
console.log('1) LinkRoom matchmake mode isolation (single / tag / other + 1997 legacy)');
{
  const now = Date.now();
  const waitingTree = {
    r_single: { id: 'r_single', mode: 'single', status: 'waiting', createdAt: now - 3000, a: { code: 'HOST_S' }, pulse: { a: now } },
    r_tag:    { id: 'r_tag',    mode: 'tag',    status: 'waiting', createdAt: now - 2000, a: { code: 'HOST_T' }, pulse: { a: now } },
    r_other:  { id: 'r_other',  mode: 'other',  status: 'waiting', createdAt: now - 1000, a: { code: 'HOST_O' }, pulse: { a: now } }
  };

  // Tag client only joins r_tag
  const tEnv = loadLinkRoomSandbox();
  tEnv.ctx.LinkRoom.open({ code: 'ME_T', mode: 'tag', card: () => ({ mon: 'agumon', hp: 16, atk: 5, ev: 1, attr: 'vaccine', stage: 'rookie', partner: { mon: 'gabumon', hp: 18, atk: 4, ev: 1, attr: 'data', stage: 'rookie' } }) });
  tEnv.ctx.__t.matchmake(waitingTree);
  const tagCard = tEnv.ctx.__t.myCard();
  ok(tagCard.partner && tagCard.partner.mon === 'gabumon', 'myCard() includes partner card in tag mode');

  // Single client only joins r_single (does not include partner even if supplied)
  const sEnv = loadLinkRoomSandbox();
  sEnv.ctx.LinkRoom.open({ code: 'ME_S', mode: 'single', card: () => ({ mon: 'agumon', hp: 16, atk: 5, ev: 1, attr: 'vaccine', stage: 'rookie', partner: { mon: 'gabumon', hp: 18, atk: 4, ev: 1 } }) });
  sEnv.ctx.__t.matchmake(waitingTree);
  ok(!sEnv.ctx.__t.myCard().partner, 'myCard() omits partner in single mode');

  // DM20 OTHER & 1997 brick both use mode 'other' -> pair with r_other or legacy mode-less room
  const oEnv = loadLinkRoomSandbox();
  oEnv.ctx.LinkRoom.open({ code: 'ME_O', mode: 'other', card: () => ({ mon: 'agumon', hp: 16, atk: 5, ev: 1, attr: 'vaccine', stage: 'rookie' }) });
  oEnv.ctx.__t.matchmake(waitingTree);

  const legacyTree = {
    r_legacy: { id: 'r_legacy', status: 'waiting', createdAt: now - 1000, a: { code: 'OLD97' }, pulse: { a: now } }
  };
  const oLegacyEnv = loadLinkRoomSandbox();
  oLegacyEnv.ctx.LinkRoom.open({ code: 'DM20_O', mode: 'other', card: () => ({ mon: 'agumon', hp: 16, atk: 5, ev: 1, attr: 'vaccine', stage: 'rookie' }) });
  oLegacyEnv.ctx.__t.matchmake(legacyTree);

  // Tag client must NOT join a legacy mode-less room or single room (should create its own tag waiting room instead)
  const tOnlyOther = loadLinkRoomSandbox();
  tOnlyOther.ctx.LinkRoom.open({ code: 'ME_T2', mode: 'tag', card: () => ({ mon: 'agumon', hp: 16, atk: 5, ev: 1 }) });
  tOnlyOther.ctx.__t.matchmake({ r_single: waitingTree.r_single, r_other: waitingTree.r_other, r_legacy: legacyTree.r_legacy });

  // Wait a microtask tick for claimEmpty promises
  Promise.resolve().then(() => {}).then(() => {});
  setTimeout(() => {
    ok(tEnv.joins.some((j) => j.url.includes('/rooms/r_tag/b.json')), 'tag client joins only r_tag');
    ok(!tEnv.joins.some((j) => j.url.includes('r_single') || j.url.includes('r_other')), 'tag client ignores single/other rooms');
    ok(sEnv.joins.some((j) => j.url.includes('/rooms/r_single/b.json')), 'single client joins only r_single');
    ok(oEnv.joins.some((j) => j.url.includes('/rooms/r_other/b.json')), 'other client joins only r_other');
    ok(oLegacyEnv.joins.some((j) => j.url.includes('/rooms/r_legacy/b.json')), 'DM20 other pairs with legacy mode-less 1997 room');
    ok(tOnlyOther.joins.length === 0, 'tag client never joins single/other/legacy rooms');
    ok(tOnlyOther.puts.some((p) => p.body && p.body.mode === 'tag' && p.body.status === 'waiting'), 'tag client creates waiting room tagged mode:"tag"');
    runSyncSuites();
  }, 20);
}

function runSyncSuites() {
  // =========================================================================
  // 2. replayFight(): Tag 2v2 combined HP / rotation / determinism & OTHER no-mash
  // =========================================================================
  console.log('2) LinkRoom replayFight: Tag 2v2 stats & OTHER simplified no-mash rules');
  {
    const cardA = {
      code: 'AAA', mon: 'wargreymon', name: '戰鬥暴龍獸', hp: 72, atk: 14, ev: 5, attr: 'vaccine', stage: 'mega',
      partner: { mon: 'metalgarurumon', name: '鋼鐵加魯魯獸', hp: 72, atk: 14, ev: 5, attr: 'data', stage: 'mega' }
    };
    const cardB = {
      code: 'BBB', mon: 'greymon', name: '暴龍獸', hp: 30, atk: 8, ev: 2, attr: 'vaccine', stage: 'champion',
      partner: { mon: 'garurumon', name: '加魯魯獸', hp: 27, atk: 7, ev: 3, attr: 'vaccine', stage: 'champion' }
    };
    const rounds = {
      '0': { a: mv('A', 12), b: mv('B', 12) },
      '1': { a: mv('B', 16), b: mv('C', 16) },
      '2': { a: mv('C', 10), b: mv('A', 10) },
      '3': { a: mv('A', 20), b: mv('B', 20) }
    };
    const tagRoom = { mode: 'tag', status: 'fighting', liveAt: Date.now() - 19000, seed: 42, a: cardA, b: cardB, rounds };

    const hostEnv = loadLinkRoomSandbox();
    hostEnv.ctx.__t.set(JSON.parse(JSON.stringify(tagRoom)), 'a');
    hostEnv.ctx.__t.replay(19000);
    const lHost = hostEnv.ctx.__t.local();
    const vHost = hostEnv.ctx.LinkRoom.view();

    const guestEnv = loadLinkRoomSandbox();
    guestEnv.ctx.__t.set(JSON.parse(JSON.stringify(tagRoom)), 'b');
    guestEnv.ctx.__t.replay(19000);
    const lGuest = guestEnv.ctx.__t.local();
    const vGuest = guestEnv.ctx.LinkRoom.view();

    const expMaxHpA = LinkStats.calcBattleHp(72, 'mega') + LinkStats.calcBattleHp(72, 'mega');
    const expMaxHpB = LinkStats.calcBattleHp(30, 'champion') + LinkStats.calcBattleHp(27, 'champion');
    eq(lHost.maxHpA, expMaxHpA, 'Tag mode combines main + partner battle HP for side A');
    eq(lHost.maxHpB, expMaxHpB, 'Tag mode combines main + partner battle HP for side B');
    eq([lHost.hpA, lHost.hpB, lHost.dmgA, lHost.dmgB, lHost.activeSlotA, lHost.activeSlotB],
       [lGuest.hpA, lGuest.hpB, lGuest.dmgA, lGuest.dmgB, lGuest.activeSlotA, lGuest.activeSlotB],
       'Tag mode replayFight is 100% deterministic between host and guest');
    eq(vHost.mode, 'tag', 'view() exposes mode:"tag"');
    eq([vHost.myPartner, vHost.oppPartner], ['metalgarurumon', 'garurumon'], 'host view() exposes myPartner and oppPartner');
    eq([vGuest.myPartner, vGuest.oppPartner], ['garurumon', 'metalgarurumon'], 'guest view() exposes swapped myPartner and oppPartner');
    ok(lHost.activeSlotB.some((s) => s === 1), 'Tag mode rotates active fighter to partner (slot 1) after taking damage');

    // OTHER mode: ignores mash bonuses completely
    const baseA = { code: 'AAA', mon: 'greymon', hp: 30, atk: 8, ev: 1, attr: 'vaccine', stage: 'champion' };
    const baseB = { code: 'BBB', mon: 'devimon', hp: 30, atk: 8, ev: 1, attr: 'virus', stage: 'champion' };
    const otherNoMash = {
      mode: 'other', status: 'fighting', liveAt: Date.now() - 19000, seed: 99, a: baseA, b: baseB,
      rounds: { '0': { a: mv('A', 0), b: mv('A', 0) }, '1': { a: mv('A', 0), b: mv('A', 0) }, '2': { a: mv('A', 0), b: mv('A', 0) }, '3': { a: mv('A', 0), b: mv('A', 0) } }
    };
    const otherMaxMash = {
      mode: 'other', status: 'fighting', liveAt: Date.now() - 19000, seed: 99, a: baseA, b: baseB,
      rounds: { '0': { a: mv('A', 48), b: mv('C', 0) }, '1': { a: mv('B', 48), b: mv('A', 0) }, '2': { a: mv('C', 48), b: mv('B', 0) }, '3': { a: mv('A', 48), b: mv('C', 0) } }
    };
    const e0 = loadLinkRoomSandbox(); e0.ctx.__t.set(otherNoMash, 'a'); e0.ctx.__t.replay(19000);
    const e1 = loadLinkRoomSandbox(); e1.ctx.__t.set(otherMaxMash, 'a'); e1.ctx.__t.replay(19000);
    eq([e0.ctx.__t.local().hpA, e0.ctx.__t.local().hpB, e0.ctx.__t.local().dmgA, e0.ctx.__t.local().dmgB],
       [e1.ctx.__t.local().hpA, e1.ctx.__t.local().hpB, e1.ctx.__t.local().dmgA, e1.ctx.__t.local().dmgB],
       'OTHER mode ignores mash counts and clockwise pair bonus (0 mash == 48 mash)');
    eq(e1.ctx.__t.pack('a').mashTotal, 0, 'OTHER mode tiebreak pack sets mashTotal = 0');
    eq(e1.ctx.LinkRoom.view().mode, 'other', 'OTHER view() exposes mode:"other"');
  }

  // =========================================================================
  // 3. DM20 Connect menu -> LinkRoom.open (Tag & OTHER) + Dual record & Jogress
  // =========================================================================
  console.log('3) DM20 Connect Tag/OTHER menu flow, LinkRoom.open, dual record & Jogress');
  {
    function grabFn(name) {
      const marker = '  function ' + name + '(';
      const start = uiSrc.indexOf(marker);
      if (start < 0) throw new Error('Missing function ' + name);
      let d = 0, b = uiSrc.indexOf('{', start);
      for (let i = b; i < uiSrc.length; i++) {
        if (uiSrc[i] === '{') d++;
        else if (uiSrc[i] === '}') { d--; if (d === 0) return uiSrc.slice(start, i + 1); }
      }
      throw new Error('Unclosed ' + name);
    }

    function makeJogressDualState() {
      const s = Engine.defaultState(1, 'zuba');
      s.mon = 'wargreymon';
      Engine.applySpeciesCare(s, { setWeight: true });
      s.dead = false; s.sleeping = false; s.injured = false; s.dp = 20; s.dpMax = 20;
      Engine.migrateState(s);
      s.secondEggUnlocked = true;
      Engine.dm20HatchSecond(s, null, 'dra_blue');
      Engine.dm20WithPet(s, 0, (p) => { p.mon = 'wargreymon'; Engine.applySpeciesCare(p, { setWeight: true }); p.dp = 20; p.dpMax = 20; p.dead = false; p.sleeping = false; p.injured = false; p.battles = 0; p.wins = 0; });
      Engine.dm20WithPet(s, 1, (p) => { p.mon = 'metalgarurumon'; Engine.applySpeciesCare(p, { setWeight: true }); p.dp = 20; p.dpMax = 20; p.dead = false; p.sleeping = false; p.injured = false; p.battles = 0; p.wins = 0; });
      s.activeView = 'both';
      Engine.dm20ApplyView(s);
      return s;
    }

    const st = makeJogressDualState();
    const openedCalls = [];
    let mockLinkView = null;
    let drawLinkBattleCalls = 0, drawDm20LinkCalls = 0;

    const bundle = ['openDm20Connect', 'dm20ConnectStartBattle', 'dm20ConnectConfirm', 'startLinkWait',
      'buildLinkUnitCard', 'linkCard', 'dm20NoteLinkFoe', 'finishLinkToPlay', 'dm20ColoAfterFight'].map(grabFn).join('\n') +
      '\nthis.api = { openDm20Connect, dm20ConnectConfirm, startLinkWait, linkCard, finishLinkToPlay };';

    const sb = {
      Math, JSON, Date, Object, Array, String, Number,
      state: st, view: 'play', sel: -1,
      dm20BattleKind: '', dm20ConnStep: 'top', dm20ConnSel: 0, dm20ConnMode: 'single',
      dm20ConnOpts: [], dm20ConnPartnerOpts: [], dm20ConnFighter: 0, dm20ConnPartner: null,
      dm20LinkSession: null, dm20CopyWait: { on: false, pending: null },
      dm20ColoRestore: false, dm20JogressPending: null, evoFx: { t: 0, from: '', to: '' },
      linkBattleDone: false, linkResultWon: true, linkWaitMsg: 'WAIT...',
      window: {
        Engine,
        EvolutionData: global.EvolutionData,
        LinkStats,
        Dm20Colosseum: global.Dm20Colosseum,
        LinkRoom: {
          configured: () => true,
          open: (opts) => { openedCalls.push(opts); },
          close: () => {},
          view: () => mockLinkView
        }
      },
      currentDevice: () => ({ family: 'dm20' }),
      is1997Brick: () => false,
      dm20DualOn: () => true,
      dm20Asleep: () => false,
      dm20Col: () => global.Dm20Colosseum,
      dm20ColoFighterOpts: () => [{ idx: 0, mon: 'wargreymon' }, { idx: 1, mon: 'metalgarurumon' }],
      dm20ColoPartnerList: (idx) => Engine.dm20TagOptions(st),
      disturb() {}, playPose() {}, persist() {}, toast() {},
      resetLinkState() {}, clearLinkEndTimer() {}, beginLinkFight() {}, endLinkFight() {},
      lobbyCode: () => 'ABC123',
      battleOverToPlay() {}
    };
    vm.createContext(sb);
    vm.runInContext(bundle, sb);

    // Walk menu: top(0=BATTLE) -> battleDev(0=20th) -> battleMode(1=TAG) -> battlePick(0=wargreymon) -> battlePartner(0=metalgarurumon)
    sb.api.openDm20Connect();
    sb.dm20ConnSel = 0; sb.api.dm20ConnectConfirm(); // top -> battleDev
    sb.dm20ConnSel = 0; sb.api.dm20ConnectConfirm(); // battleDev -> battleMode
    sb.dm20ConnSel = 1; sb.api.dm20ConnectConfirm(); // battleMode(tag) -> battlePick
    sb.dm20ConnSel = 0; sb.api.dm20ConnectConfirm(); // battlePick(0) -> battlePartner
    sb.dm20ConnSel = 0; sb.api.dm20ConnectConfirm(); // battlePartner(0: metalgarurumon) -> LinkRoom.open

    eq(openedCalls.length, 1, 'Tag menu flow calls LinkRoom.open once');
    eq(openedCalls[0].mode, 'tag', 'Tag menu flow passes mode:"tag" to LinkRoom.open');
    const cTag = openedCalls[0].card();
    eq(cTag.mon, 'wargreymon', 'Tag card main fighter is wargreymon');
    ok(cTag.partner && cTag.partner.mon === 'metalgarurumon' && cTag.partner.hp > 0 && cTag.partner.atk > 0,
      'Tag card includes metalgarurumon partner with valid LinkStats HP/ATK');

    // Also test Copymon partner card stats via LinkStats
    const copyCard = sb.api.linkCard({ mode: 'tag', partner: { type: 'copymon', idx: 0, mon: 'gabumon', strength: 4 } });
    ok(copyCard.partner && copyCard.partner.mon === 'gabumon' && copyCard.partner.hp >= 18 && copyCard.partner.atk >= 3,
      'Copymon partner computes realistic LinkStats HP/ATK');

    // Finish 5 Tag Link battles -> updates BOTH live pets' records and triggers Omegamon Jogress on battle 5!
    mockLinkView = { mode: 'tag', oppSpecies: 'agumon', oppName: '亞古獸', won: true };
    for (let b = 1; b <= 5; b++) {
      sb.linkBattleDone = false;
      sb.dm20LinkSession = { mode: 'tag', fighterIdx: 0, partner: { type: 'pet', idx: 1, mon: 'metalgarurumon' } };
      sb.api.finishLinkToPlay(true);
    }
    eq(st.record.tagBattles, 5, 'Tag Link updates device record.tagBattles');
    eq(st.record.tagWins, 5, 'Tag Link updates device record.tagWins');
    eq(st.view || sb.view, 'evo', '5th Tag Link battle triggers Jogress evolution screen');
    eq(sb.evoFx.to, 'omegamon', 'WarGreymon + MetalGarurumon 5th Tag Link triggers Omegamon Jogress');
    eq(st.mon, 'omegamon', 'slot 0 evolved to Omegamon');

    // Verify dual-pet battle/win counts on a fresh non-Jogress pair (1 battle)
    const stPair = makeJogressDualState();
    Engine.dm20WithPet(stPair, 1, (p) => { p.mon = 'greymon'; }); // non-Jogress pair
    Engine.dm20Focus(stPair, 0);
    Engine.dm20LinkFinish(stPair, 'tag', 'win', { type: 'pet', idx: 1, mon: 'greymon' });
    eq([Engine.dm20Pet(stPair, 0).battles, Engine.dm20Pet(stPair, 0).wins], [1, 1], 'Tag Link updates slot 0 battles/wins');
    eq([Engine.dm20Pet(stPair, 1).battles, Engine.dm20Pet(stPair, 1).wins], [1, 1], 'Tag Link updates slot 1 live partner battles/wins');

    // Walk menu: top(0=BATTLE) -> battleDev(1=そのた / OTHER) -> battlePick(0) -> LinkRoom.open({ mode: 'other' })
    const stOther = makeJogressDualState();
    sb.state = stOther; sb.view = 'play'; sb.linkBattleDone = false;
    openedCalls.length = 0;
    sb.api.openDm20Connect();
    sb.dm20ConnSel = 0; sb.api.dm20ConnectConfirm(); // top -> battleDev
    sb.dm20ConnSel = 1; sb.api.dm20ConnectConfirm(); // battleDev(other) -> battlePick
    sb.dm20ConnSel = 0; sb.api.dm20ConnectConfirm(); // battlePick(0) -> LinkRoom.open
    eq(openedCalls.length, 1, 'OTHER menu flow calls LinkRoom.open once');
    eq(openedCalls[0].mode, 'other', 'OTHER menu flow passes mode:"other" to LinkRoom.open');
    ok(!openedCalls[0].card().partner, 'OTHER card has no partner');
    mockLinkView = { mode: 'other', oppSpecies: 'betamon', oppName: '貝塔獸', won: true };
    sb.api.finishLinkToPlay(true);
    eq(stOther.lastLinkFoe && stOther.lastLinkFoe.mon, 'betamon', 'OTHER link records dm20NoteLinkFoe');
    eq([stOther.record.singleBattles, stOther.record.singleWins], [1, 1], 'OTHER link records singleBattles/singleWins');

    // 1997 brick defaults to mode:'other' in startLinkWait()
    sb.is1997Brick = () => true;
    sb.currentDevice = () => ({ family: 'dm1997' });
    sb.dm20DualOn = () => false;
    sb.dm20LinkSession = null;
    sb.view = 'play';
    openedCalls.length = 0;
    sb.api.startLinkWait();
    eq(openedCalls.length, 1, '1997 startLinkWait calls LinkRoom.open');
    eq(openedCalls[0].mode, 'other', '1997 brick defaults to mode:"other" so it pairs with DM20 OTHER');

    // Verify draw() routes DM20 OTHER to 1997 drawLinkBattle()
    ok(/var isOtherLink = !!\(\(linkV && linkV\.mode === 'other'\)/.test(uiSrc) &&
       /if \(is1997Brick\(\) \|\| isOtherLink\) \{\s*drawLinkBattle\(\);/.test(uiSrc),
      'draw() dispatches mode:"other" on DM20 to 1997 simplified drawLinkBattle()');
  }

  // =========================================================================
  // 4. DM20 Tag Link Battle rendering (intro / swap / 3-stage win / dual loss)
  // =========================================================================
  console.log('4) Dm20UI.renderLinkFrame Tag 2v2 rendering');
  {
    function runFrame(v) {
      const calls = [];
      const host = {
        ctx: { save() {}, restore() {}, beginPath() {}, rect() {}, clip() {}, fillStyle: '', fillRect() {} },
        DOT: 4, MON: 1, ITEM: 1, INK: '#000', PAPER: '#fff', EMO97_BEATS: 8,
        state: { mon: 'wargreymon' }, battleFx: { foe: 'greymon' },
        linkEnded: false, linkResultWon: false, linkBattleDone: false,
        EMO20_MS: 4000,
        fx: (c) => c * 4, fy: (r) => r * 4,
        lcdBg() {}, drawDots() {}, drawHitBurst() {}, drawBattle1997() {},
        endLinkFight() {}, finishLinkToPlay() {}, setLinkEndPose() {},
        battle97Phase(ms, w, l) {
          if (ms < 3000) return 'banner';
          if (ms < 5500) return 'intro';
          if (ms < 7500) return 'vs';
          if (ms >= 23500) return 'result';
          const u = (ms - 7500) % 4000;
          if (u < 1000) return 'shot';
          if (u < 2000) return 'incoming';
          if (u < 3000) return 'hit';
          return 'tail';
        },
        attackItem: () => 'shot', shotDot97: (c) => Math.round(c),
        monTopGapDots: () => 2,
        blitMon(id, x, y, s, fr, flip) { calls.push({ k: 'mon', id, c: x / 4, r: y / 4, fr, flip: !!flip }); },
        blitItem(n, x, y) { calls.push({ k: 'item', n, c: x / 4, r: y / 4 }); },
        blitSun97(c, r) { calls.push({ k: 'sun', c, r }); },
        items: () => ({ ITEMS: { skull97_v2: {} } })
      };
      global.LinkRoom = { animTick() {}, view: () => v };
      Dm20UI.drawLinkBattle(host);
      return calls;
    }

    const baseV = {
      mode: 'tag', mySpecies: 'wargreymon', myPartner: 'metalgarurumon',
      oppSpecies: 'greymon', oppPartner: 'garurumon',
      myActiveSlots: [0, 1, 1, 0], oppActiveSlots: [0, 0, 1, 1],
      hits: [true, false, true, false], outcomeReady: true, won: true,
      myPrevHpSegments: 10, myPostHpSegments: 8
    };

    // Tag intro (3200ms): both wargreymon & metalgarurumon on screen
    const cIntro = runFrame(Object.assign({}, baseV, { ms: 3200 }));
    eq(cIntro.filter((e) => e.k === 'mon').map((m) => m.id), ['wargreymon', 'metalgarurumon'], 'Tag Link intro draws both teammates');

    // Round 1 swap hop-in (7500 + 4000 + 250 = 11750ms): incoming partner metalgarurumon jumps in
    const cSwap = runFrame(Object.assign({}, baseV, { ms: 11750 }));
    eq(cSwap.filter((e) => e.k === 'mon')[0].id, 'metalgarurumon', 'Tag Link round 1 swap brings in partner metalgarurumon');

    // Round 1 attack after swap (12200ms): partner fires shot
    const cAtk = runFrame(Object.assign({}, baseV, { ms: 12200 }));
    eq(cAtk.filter((e) => e.k === 'mon')[0].id, 'metalgarurumon', 'Tag Link round 1 fires with rotated partner');
    ok(cAtk.some((e) => e.k === 'item' && e.n === 'shot'), 'Tag Link round 1 draws partner shot');

    // Tag 3-stage Win result (23500 + 2100 = 25600ms -> Stage 3 ON beat: dual celebration + 2 center suns)
    const cWin3On = runFrame(Object.assign({}, baseV, { ms: 25600 }));
    eq(cWin3On.filter((e) => e.k === 'mon').map((m) => [m.id, m.c, m.fr, m.flip]),
      [['wargreymon', -4, 'happy', true], ['metalgarurumon', 20, 'happy', false]],
      'Tag Link win Stage 3 ON beat draws both teammates facing center celebrating');
    eq(cWin3On.filter((e) => e.k === 'sun').map((s) => [s.c, s.r]), [[12, 0], [12, 8]], 'Tag Link win Stage 3 ON beat draws 2 stacked center suns');

    // Stage 3 OFF beat (23500 + 2500 = 26000ms -> idle0 + no suns, 2Hz blink)
    const cWin3Off = runFrame(Object.assign({}, baseV, { ms: 26000 }));
    eq(cWin3Off.filter((e) => e.k === 'mon').map((m) => [m.id, m.c, m.fr, m.flip]),
      [['wargreymon', -4, 'idle0', true], ['metalgarurumon', 20, 'idle0', false]],
      'Tag Link win Stage 3 OFF beat alternates to idle0 (2Hz)');
    eq(cWin3Off.filter((e) => e.k === 'sun').length, 0, 'Tag Link win Stage 3 OFF beat hides suns');

    // Tag Loss result (23500 + 100 = 23600ms -> dual hurt + 2 center skulls)
    const cLoss = runFrame(Object.assign({}, baseV, { ms: 23600, won: false }));
    eq(cLoss.filter((e) => e.k === 'mon').map((m) => [m.id, m.c, m.fr, m.flip]),
      [['wargreymon', -4, 'hurt', false], ['metalgarurumon', 20, 'hurt', false]],
      'Tag Link loss draws both teammates unflipped in hurt pose');
    eq(cLoss.filter((e) => e.k === 'item' && e.n === 'skull97_v2').map((s) => [s.c, s.r]),
      [[12, 0], [12, 8]], 'Tag Link loss draws 2 stacked center Ver.20th skulls');
  }

  console.log('\nDM20 Link Tag & OTHER test: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
}

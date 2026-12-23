/**
 * Digital Monster Ver.20th (DM20 brick) — battle maths.
 * Phase 1 split (v218): moved verbatim from js/battle.js, which keeps the
 * same Battle.* names (resolveDm20, dm20SinglePattern, chargeTier, ...)
 * and forwards here. resolveDm20 uses js/battle.js's EvolutionData and
 * mulberry RNG through create(host), so seeds give the same fights.
 * Classic script (iOS 15 Safari), ES5. Loaded before js/battle.js.
 */
(function (root) {
  'use strict';

  /* DM20 single battle "!" charge (v32). Humulos: the mash sets the attack
     order Weak < Strong < Double Weak < Double Strong < Critical; Wikimon:
     about 10 presses gives the Critical order. Tiers 0–4 by presses; only the
     10-press Critical cut is sourced, the lower cuts are PLACEHOLDER. Wikimon
     says 11 presses hits harder on the first shot, but not by how much, so
     11 stays in this same Critical tier. The
     DM20 HP damage table is unpublished, so the tier is applied as a small
     boost on the existing win model (PLACEHOLDER: +0/+0/+1/+1/+2 sixteenths),
     not as a fake damage simulation. */
  var CHARGE_CUTS = [3, 5, 8, 10];
  function chargeTier(presses) {
    var n = presses || 0, t = 0;
    for (var i = 0; i < CHARGE_CUTS.length; i++) if (n >= CHARGE_CUTS[i]) t = i + 1;
    return t;
  }
  function chargeBoost(tier) { return [0, 0, 1, 1, 2][Math.max(0, Math.min(4, tier || 0))]; }

  /* Humulos tag-battle strongest rows. First meter is counted from the
     bottom (4 stops). Other stops and press counts are unpublished.
     Wikimon's "11 presses hits harder on the first shot" has no amount,
     so 11 is not its own row. */
  var DM20_TAG_SHOTS = [
    { meter: 3, presses: 9, shots: [12, 8, 6, 8, 12] },
    { meter: 3, presses: 12, shots: [12, 6, 8, 8, 12] },
    { meter: 2, presses: 12, shots: [8, 12, 8, 8, 8] }
  ];
  function dm20TagShots(meterFromBottom, presses) {
    for (var i = 0; i < DM20_TAG_SHOTS.length; i++) {
      var row = DM20_TAG_SHOTS[i];
      if (row.meter === meterFromBottom && row.presses === presses) return row.shots.slice();
    }
    // v241: no invented rows. Other meter / press pairs are unpublished, so
    // they return null and resolveDm20 falls back to the mash order (as before).
    return null;
  }
  /* gameomocha tag chart (photo, 2017): Weak 3, Strong 4, Double Weak 6,
     Double Strong 8, Critical 12 pt. Humulos rows use only these values. */
  var DM20_TAG_RANK = { 3: 'weak', 4: 'strong', 6: 'doubleWeak', 8: 'doubleStrong', 12: 'critical' };
  function dm20TagRank(baseDmg) { return DM20_TAG_RANK[baseDmg] || null; }

  /* Full 5-shot Tag Battle damage pattern (30 HP scale: 3/4/6/8/12 pt).
     Uses the exact published Humulos rows for (3,9), (3,12), (2,12), and maps
     all other (meter 1..4, presses) pairs onto the same official 3/4/6/8/12
     Tag scale (never falling back to Single 1..4 damage). */
  function dm20TagPattern(meterFromBottom, presses) {
    var exact = dm20TagShots(meterFromBottom, presses);
    var shots;
    if (exact) {
      shots = exact;
    } else {
      var m = Math.max(1, Math.min(4, meterFromBottom || 1));
      var score = (presses || 0) + (m - 1);
      if (score >= 12) shots = [12, 8, 6, 8, 12];
      else if (score >= 10) shots = [8, 8, 6, 8, 12];
      else if (score >= 8) shots = [8, 6, 8, 6, 8];
      else if (score >= 5) shots = [6, 4, 6, 4, 6];
      else if (score >= 3) shots = [4, 3, 4, 3, 4];
      else shots = [3, 3, 3, 3, 4];
    }
    var ranks = [];
    for (var i = 0; i < shots.length; i++) ranks.push(dm20TagRank(shots[i]) || 'weak');
    return { order: 'tag', shots: shots, ranks: ranks, firstMiss: false };
  }
  /* Humulos: max Strength adds +1 damage per shot in a single battle, or
     +2 per shot in a tag battle when BOTH Digimon are at max Strength. */
  function dm20ShotBonus(strength, tag, partnerStrength) {
    if ((strength || 0) < 4) return 0;
    if (!tag) return 1;
    return (partnerStrength || 0) >= 4 ? 2 : 0;
  }
  function applyDm20ShotBonus(shots, bonus) {
    if (!shots || !bonus) return shots ? shots.slice() : null;
    var out = [];
    for (var i = 0; i < shots.length; i++) out.push(shots[i] + bonus);
    return out;
  }

  /* Humulos DM20 list: [base power, attribute]. Babies have no power.
     Includes unraisable Ver.20th Colosseum Enemy Digimon (Royal Knights & Demon Lords). */
  var DM20_POWER = {"agumon":[18,"vaccine"],"betamon":[10,"virus"],"greymon":[75,"vaccine"],"tyranomon":[70,"data"],"devimon":[65,"virus"],"meramon":[60,"data"],"airdramon":[55,"vaccine"],"seadramon":[50,"data"],"numemon":[40,"virus"],"metalgreymon":[126,"virus"],"mamemon":[118,"data"],"monzaemon":[107,"vaccine"],"blitzgreymon":[188,"virus"],"banchomamemon":[176,"data"],"gabumon":[18,"data"],"elecmon":[10,"data"],"kabuterimon":[75,"vaccine"],"garurumon":[70,"vaccine"],"angemon":[65,"vaccine"],"yukidarumon":[60,"vaccine"],"birdramon":[55,"vaccine"],"whamon":[50,"vaccine"],"vegimon":[40,"virus"],"skullgreymon":[126,"virus"],"metalmamemon":[118,"data"],"vademon":[107,"virus"],"skullmammon":[169,"vaccine"],"cresgarurumon":[188,"data"],"patamon":[18,"data"],"kunemon":[10,"virus"],"unimon":[75,"vaccine"],"centalmon":[70,"data"],"ogremon":[65,"virus"],"bakemon":[60,"virus"],"shellmon":[55,"data"],"drimogemon":[50,"data"],"sukamon":[40,"virus"],"andromon":[126,"vaccine"],"giromon":[118,"vaccine"],"etemon":[107,"virus"],"hiandromon":[176,"vaccine"],"kingetemon":[169,"virus"],"piyomon":[18,"vaccine"],"palmon":[10,"data"],"monochromon":[75,"data"],"cockatrimon":[70,"data"],"leomon":[65,"vaccine"],"kuwagamon":[60,"virus"],"coelamon":[55,"data"],"mojyamon":[50,"vaccine"],"nanimon":[40,"virus"],"megadramon":[126,"virus"],"piccolomon":[118,"data"],"digitamamon":[107,"data"],"aegisdramon":[188,"vaccine"],"titamon":[176,"virus"],"gazimon":[18,"virus"],"gizamon":[10,"virus"],"darktyranomon":[75,"virus"],"cyclomon":[70,"virus"],"devidramon":[65,"virus"],"tuskmon":[60,"virus"],"flymon":[55,"virus"],"deltamon":[50,"virus"],"raremon":[40,"virus"],"metaltyranomon":[126,"virus"],"nanomon":[118,"virus"],"extyranomon":[107,"vaccine"],"mugendramon":[188,"virus"],"pinochimon":[176,"virus"],"zubamon":[34,"vaccine"],"zubaeagermon":[90,"vaccine"],"duramon":[155,"vaccine"],"durandamon":[210,"vaccine"],"hackmon":[34,"data"],"baohackmon":[90,"data"],"saviorhuckmon":[155,"data"],"saviorhackmon":[155,"data"],"jesmon":[210,"data"],"dracomon":[34,"data"],"coredramon_blue":[80,"vaccine"],"wingdramon":[143,"vaccine"],"slayerdramon":[199,"vaccine"],"coredramon_green":[80,"virus"],"groundramon":[143,"virus"],"breakdramon":[199,"virus"],"coronamon":[27,"vaccine"],"firamon":[80,"vaccine"],"flaremon":[135,"vaccine"],"apollomon":[199,"vaccine"],"lunamon":[27,"data"],"lekismon":[80,"data"],"crescemon":[135,"data"],"dianamon":[199,"data"],"greymon_anime":[83,"vaccine"],"garurumon_anime":[77,"vaccine"],"metalgreymon_va":[135,"vaccine"],"wargreymon":[199,"vaccine"],"metalgarurumon":[199,"data"],"lasttyranomon":[199,"virus"],"examon":[232,"data"],"omegamon":[232,"vaccine"],"omegamon_alters":[232,"virus"],"gracenovamon":[232,"vaccine"],"dorumon":[27,"data"],"dorugamon":[90,"data"],"doruguremon":[143,"data"],"alphamon":[210,"vaccine"],"plotmon":[27,"vaccine"],"meicoomon":[80,"free"],"meicrackmon":[143,"vaccine"],"rasielmon":[210,"vaccine"],"magnamon":[176,"free"],"dukemon":[214,"virus"],"sleipmon":[210,"vaccine"],"duftmon":[208,"data"],"dynasmon":[218,"data"],"lordknightmon":[210,"virus"],"craniummon":[218,"vaccine"],"ulforcevdramon":[214,"vaccine"],"imperialdramon_pm":[238,"free"],"murmukusmon":[214,"virus"],"deathmon":[214,"virus"],"leviamon":[218,"virus"],"barbamon":[218,"virus"],"lilithmon":[220,"virus"],"beelzebumon":[222,"virus"],"belialvamdemon":[224,"virus"],"belphemon_rm":[226,"virus"],"demon":[230,"virus"],"lucemon_fm":[238,"virus"]};

  var DM20_STAGE_POWER = { rookie: 18, champion: 60, ultimate: 118, mega: 176, super: 199 };
  var DM20_BEATS = { vaccine: 'virus', virus: 'data', data: 'vaccine' };
  var DM20_SINGLE_HP = 10;
  /* gameomocha: tag HP was not measured; about 30. Single HP 10 is stated. */
  var DM20_TAG_HP = 30;

  function dm20Listed(mon) {
    var row = mon && DM20_POWER[mon.id];
    var stageP = DM20_STAGE_POWER[mon && mon.stage] || 18;
    if (!row) return { power: stageP, attr: 'free' };
    return { power: row[0] || stageP, attr: row[1] || 'free' };
  }

  /* Humulos: base power, +4 per Strength heart, +32 if your attribute beats
     theirs. NHOKO: 99g or empty Hunger removes the Strength bonus. */
  function dm20BattlePower(mon, extra) {
    extra = extra || {};
    var listed = dm20Listed(mon);
    var hearts = extra.strength || 0;
    if (hearts > 4) hearts = 4;
    var blocked = (extra.weight || 0) >= 99 || (extra.hunger || 0) <= 0;
    var p = listed.power + (blocked ? 0 : hearts * 4);
    if (extra.foeAttr && DM20_BEATS[listed.attr] === extra.foeAttr) p += 32;
    return p;
  }

  /* Hit chance from the power gap. Humulos describes the direction and that
     a large gap can still miss. The exact percentage is not published.
     ±400 power spans the 4–238 list, and the result stays between 15% and 85%. */
  function dm20HitChance(attPower, defPower) {
    var c = 0.5 + ((attPower || 0) - (defPower || 0)) / 400;
    if (c < 0.15) c = 0.15;
    if (c > 0.85) c = 0.85;
    return c;
  }

  /* Single attack 5-shot sequence from Bandai Ver.20th manual (up to 5 rounds,
     plus 6th tie-breaker round if tied), gameomocha 1/2/3/4 pt damage chart
     (max 5 pt with max Strength +1), Humulos 5-rank order (Weak < Strong <
     Double Weak < Double Strong < Critical), and Wikimon 10/11-press Critical.
     Each shot carries an explicit rank so UI draws exact single/double weak/strong
     projectiles instead of inferring from boosted damage. */
  function dm20SinglePattern(presses) {
    var n = presses || 0;
    if (n >= 11) {
      return {
        order: 'critical',
        shots: [4, 3, 2, 3, 4],
        ranks: ['critical', 'doubleStrong', 'strong', 'doubleStrong', 'critical'],
        firstMiss: false
      };
    }
    if (n >= 10) {
      return {
        order: 'critical',
        shots: [2, 3, 2, 3, 4],
        ranks: ['strong', 'doubleStrong', 'doubleWeak', 'doubleStrong', 'critical'],
        firstMiss: true
      };
    }
    if (n >= 8) {
      return {
        order: 'doubleStrong',
        shots: [3, 2, 3, 2, 3],
        ranks: ['doubleStrong', 'strong', 'doubleStrong', 'doubleWeak', 'doubleStrong'],
        firstMiss: false
      };
    }
    if (n >= 5) {
      return {
        order: 'doubleWeak',
        shots: [2, 2, 1, 2, 2],
        ranks: ['doubleWeak', 'strong', 'weak', 'doubleWeak', 'strong'],
        firstMiss: false
      };
    }
    if (n >= 3) {
      return {
        order: 'strong',
        shots: [2, 1, 2, 1, 2],
        ranks: ['strong', 'weak', 'strong', 'weak', 'strong'],
        firstMiss: false
      };
    }
    return {
      order: 'weak',
      shots: [1, 1, 1, 1, 2],
      ranks: ['weak', 'weak', 'weak', 'weak', 'strong'],
      firstMiss: false
    };
  }

  function dm20StrengthBlocked(extra) {
    extra = extra || {};
    return (extra.weight || 0) >= 99 || (extra.hunger || 0) <= 0;
  }

  function create(host) {
    var data = host.data;
    var mulberry = host.mulberry;

    /* Both sides start at equal HP (10 Single / 30 Tag). Shots alternate, player
       first, for up to 5 rounds; stops immediately on KO (0 HP). Per Bandai
       Ver.20th official manual: if both sides remain alive and tied after 5
       rounds, a 6th tie-breaker round is fought; if still tied after round 6,
       the battle ends in a draw. */
    function resolveDm20(selfId, foeId, seed, selfExtra, foeExtra) {
      var self = data.MONSTERS[selfId];
      var foe = data.MONSTERS[foeId];
      selfExtra = selfExtra || {};
      foeExtra = foeExtra || {};
      var rng = (typeof selfExtra.rng === 'function') ? selfExtra.rng : mulberry((seed || 0) >>> 0);
      var tag = !!selfExtra.tag;
      var partnerMon = (tag && selfExtra.partnerId && data.MONSTERS[selfExtra.partnerId]) ? data.MONSTERS[selfExtra.partnerId] : null;
      var foePartnerMon = (tag && foeExtra.partnerId && data.MONSTERS[foeExtra.partnerId]) ? data.MONSTERS[foeExtra.partnerId] : null;
      var foeHunger = foeExtra.hunger == null ? 4 : foeExtra.hunger;
      var foeWeight = foeExtra.weight == null ? 30 : foeExtra.weight;
      var partnerHunger = selfExtra.partnerHunger == null ? 4 : selfExtra.partnerHunger;
      var partnerWeight = selfExtra.partnerWeight == null ? 30 : selfExtra.partnerWeight;
      var selfListed = dm20Listed(self);
      var foeListed = dm20Listed(foe);
      var selfPow = dm20BattlePower(self, {
        strength: selfExtra.strength, weight: selfExtra.weight, hunger: selfExtra.hunger, foeAttr: foeListed.attr
      });
      var foePow = dm20BattlePower(foe, {
        strength: foeExtra.strength || 0, weight: foeWeight, hunger: foeHunger, foeAttr: selfListed.attr
      });
      var selfPat;
      if (tag) {
        if (selfExtra.shots && selfExtra.shots.length) {
          var sRanks = [];
          for (var sri = 0; sri < selfExtra.shots.length; sri++) sRanks.push(dm20TagRank(selfExtra.shots[sri]) || 'weak');
          selfPat = { order: 'tag', shots: selfExtra.shots.slice(), ranks: sRanks, firstMiss: false };
        } else {
          selfPat = dm20TagPattern(selfExtra.meter || 1, selfExtra.presses || 0);
        }
      } else {
        selfPat = dm20SinglePattern(selfExtra.presses || 0);
      }
      var foePresses = foeExtra.presses == null ? 8 : foeExtra.presses;
      var foePat = tag
        ? dm20TagPattern(foeExtra.meter || Math.min(4, 1 + Math.floor(foePresses / 3)), foePresses)
        : dm20SinglePattern(foePresses);
      var partnerBlocked = tag && dm20StrengthBlocked({ weight: partnerWeight, hunger: partnerHunger });
      var selfBonus = (dm20StrengthBlocked(selfExtra) || partnerBlocked) ? 0
        : dm20ShotBonus(selfExtra.strength || 0, tag, selfExtra.partnerStrength || 0);
      var foeBonus = dm20StrengthBlocked({ weight: foeWeight, hunger: foeHunger }) ? 0
        : dm20ShotBonus(foeExtra.strength || 0, tag, foeExtra.partnerStrength != null ? foeExtra.partnerStrength : (foeExtra.strength || 0));
      function boosted(shots, bonus) {
        var o = [], i;
        for (i = 0; i < shots.length; i++) o.push(shots[i] + (bonus || 0));
        return o;
      }
      function rankOf(pat, idx) {
        if (pat.ranks && idx < pat.ranks.length) return pat.ranks[idx];
        if (pat.order === 'tag') return dm20TagRank(pat.shots[idx]);
        return pat.order || null;
      }
      var selfShots = boosted(selfPat.shots, selfBonus);
      var foeShots = boosted(foePat.shots, foeBonus);
      var hpMax = tag ? DM20_TAG_HP : DM20_SINGLE_HP;
      var selfHp = hpMax, foeHp = hpMax;
      var selfDmgCount = 0, foeDmgCount = 0;
      var log = [];
      var turns = Math.max(selfShots.length, foeShots.length);
      function activePowers() {
        var useSelfPartner = tag && partnerMon && (selfDmgCount % 2) === 1;
        var useFoePartner = tag && foePartnerMon && (foeDmgCount % 2) === 1;
        var aSelf = useSelfPartner ? partnerMon : self;
        var aFoe = useFoePartner ? foePartnerMon : foe;
        var aSelfAttr = dm20Listed(aSelf).attr;
        var aFoeAttr = dm20Listed(aFoe).attr;
        var pSelf = dm20BattlePower(aSelf, {
          strength: useSelfPartner ? (selfExtra.partnerStrength || 0) : selfExtra.strength,
          weight: useSelfPartner ? partnerWeight : selfExtra.weight,
          hunger: useSelfPartner ? partnerHunger : selfExtra.hunger,
          foeAttr: aFoeAttr
        });
        var pFoe = dm20BattlePower(aFoe, {
          strength: foeExtra.strength || 0,
          weight: foeWeight,
          hunger: foeHunger,
          foeAttr: aSelfAttr
        });
        return { selfPow: pSelf, foePow: pFoe };
      }
      function fireSelf(shotIdx, allowFirstMiss) {
        var pw = activePowers();
        var chance = dm20HitChance(pw.selfPow, pw.foePow);
        if (allowFirstMiss && shotIdx === 0 && selfPat.firstMiss) chance = chance * 0.5;
        var hit = rng() < chance;
        var dmg = selfShots[shotIdx];
        if (hit) {
          foeHp = Math.max(0, foeHp - dmg);
          foeDmgCount++;
        }
        var entry = { side: 'self', dmg: dmg, hit: hit, selfHp: selfHp, foeHp: foeHp };
        var rk = rankOf(selfPat, shotIdx);
        if (rk) entry.rank = rk;
        log.push(entry);
      }
      function fireFoe(shotIdx) {
        var pw = activePowers();
        var hitF = rng() < dm20HitChance(pw.foePow, pw.selfPow);
        var dmgF = foeShots[shotIdx];
        if (hitF) {
          selfHp = Math.max(0, selfHp - dmgF);
          selfDmgCount++;
        }
        var entryF = { side: 'foe', dmg: dmgF, hit: hitF, selfHp: selfHp, foeHp: foeHp };
        var rkF = rankOf(foePat, shotIdx);
        if (rkF) entryF.rank = rkF;
        log.push(entryF);
      }
      var i;
      for (i = 0; i < turns; i++) {
        if (selfHp <= 0 || foeHp <= 0) break;
        if (i < selfShots.length) fireSelf(i, true);
        if (selfHp <= 0 || foeHp <= 0) break;
        if (i < foeShots.length) fireFoe(i);
      }
      // Official Ver.20th manual: if tied after the 5th round, fight a 6th tie-breaker round.
      if (selfHp > 0 && foeHp > 0 && selfHp === foeHp && selfShots.length > 0 && foeShots.length > 0) {
        fireSelf(selfShots.length - 1, false);
        if (selfHp > 0 && foeHp > 0) fireFoe(foeShots.length - 1);
      }
      var result;
      if (foeHp <= 0 && selfHp > 0) result = 'win';
      else if (selfHp <= 0 && foeHp > 0) result = 'loss';
      else if (selfHp > foeHp) result = 'win';
      else if (foeHp > selfHp) result = 'loss';
      else result = 'draw';
      return {
        result: result, log: log, selfHp: selfHp, foeHp: foeHp, hpMax: hpMax,
        selfPower: selfPow, foePower: foePow
      };
    }

    return { resolveDm20: resolveDm20 };
  }

  var api = {
    CHARGE_CUTS: CHARGE_CUTS,
    chargeTier: chargeTier,
    chargeBoost: chargeBoost,
    DM20_TAG_SHOTS: DM20_TAG_SHOTS,
    dm20TagShots: dm20TagShots,
    DM20_TAG_RANK: DM20_TAG_RANK,
    dm20TagRank: dm20TagRank,
    dm20TagPattern: dm20TagPattern,
    dm20ShotBonus: dm20ShotBonus,
    applyDm20ShotBonus: applyDm20ShotBonus,
    DM20_POWER: DM20_POWER,
    DM20_STAGE_POWER: DM20_STAGE_POWER,
    DM20_BEATS: DM20_BEATS,
    DM20_SINGLE_HP: DM20_SINGLE_HP,
    DM20_TAG_HP: DM20_TAG_HP,
    dm20Listed: dm20Listed,
    dm20BattlePower: dm20BattlePower,
    dm20HitChance: dm20HitChance,
    dm20SinglePattern: dm20SinglePattern,
    dm20StrengthBlocked: dm20StrengthBlocked,
    create: create
  };
  root.Dm20Battle = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

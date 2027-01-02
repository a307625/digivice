/**
 * Digital Monster COLOR Godzilla 70th Edition — isolated sprite & background loader.
 * Loads assets/user-sprites/dmc-godzilla.pack (via SpritePack) independently from
 * dm1997.pack / UserSprites / SpriteAtlas, plus the 4-tier G-Cell 96x96 COLOR backgrounds.
 * Strictly ES5 classic script.
 */
(function (root) {
  'use strict';

  var SPR_DIR = './assets/user-sprites/';
  var BG_DIR = './assets/user-sprites/backgrounds/';
  var REV_URL = SPR_DIR + 'dmc-godzilla-rev.json';
  var PACK_URL = SPR_DIR + 'dmc-godzilla.pack';
  var FILE_RE = /^dmc-godzilla\/([a-z0-9_]+)_([a-z0-9]+)\.png$/i;

  var store = {};      // store[speciesId][frame] = { w, h, canvas }
  var bgCache = {};    // bgCache[filename] = { img, loaded, failed }
  var listeners = [];
  var loadStarted = false;
  var loadedCount = 0;
  var loadDone = false;

  var FALLBACK = {
    eat: 'eat1', eat1: 'eat0', eat0: 'idle0',
    sleep: 'sleep0', sleep1: 'sleep0', sleep0: 'idle0',
    angry: 'attack', attack: 'idle1',
    happy: 'idle1', refuse: 'idle0',
    sick: 'hurt', lose: 'hurt', hurt: 'idle0',
    idle1: 'idle0'
  };

  function assetUrl(rel) {
    var v = root.__ASSET_V;
    return v ? rel + (rel.indexOf('?') >= 0 ? '&' : '?') + 'v=' + v : rel;
  }

  function notify() {
    for (var i = 0; i < listeners.length; i++) {
      try { listeners[i](); } catch (e) {}
    }
  }

  function onChange(fn) {
    if (typeof fn === 'function') listeners.push(fn);
  }

  function parseEntryName(name) {
    var s = String(name || '');
    // Special 2-part names: dmgz_antig_high, dmgz_antig_low, dmgz_shot_<weapon>
    var mShot = /^dmc-godzilla\/(dmgz_shot_[a-z0-9]+)\.png$/i.exec(s);
    if (mShot) return { id: mShot[1].toLowerCase(), frame: 'idle0' };
    var mAnti = /^dmc-godzilla\/(dmgz_antig_(?:high|low))\.png$/i.exec(s);
    if (mAnti) return { id: mAnti[1].toLowerCase(), frame: 'idle0' };
    var m = FILE_RE.exec(s);
    if (!m) return null;
    return { id: m[1].toLowerCase(), frame: m[2].toLowerCase() };
  }

  function storeImage(id, frame, im) {
    var w = im.naturalWidth || im.width || 16;
    var h = im.naturalHeight || im.height || 16;
    var cv = null;
    if (typeof document !== 'undefined') {
      cv = document.createElement('canvas');
      cv.width = w;
      cv.height = h;
      var c = cv.getContext('2d');
      c.imageSmoothingEnabled = false;
      c.drawImage(im, 0, 0);
    }
    store[id] = store[id] || {};
    store[id][frame] = { w: w, h: h, canvas: cv, img: im };
    loadedCount++;
  }

  function decodePngBytes(pngBuf) {
    return new Promise(function (resolve, reject) {
      if (typeof document === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') {
        reject(new Error('no DOM'));
        return;
      }
      var blob = new Blob([pngBuf], { type: 'image/png' });
      var url = URL.createObjectURL(blob);
      var im = new Image();
      im.onload = function () { URL.revokeObjectURL(url); resolve(im); };
      im.onerror = function () { URL.revokeObjectURL(url); reject(new Error('bad png')); };
      im.src = url;
    });
  }

  function loadPack() {
    if (loadStarted) return;
    if (typeof fetch !== 'function' || typeof document === 'undefined') return;
    loadStarted = true;
    var Pack = root.SpritePack;
    if (!Pack || typeof Pack.decodePack !== 'function') return;
    fetch(assetUrl(REV_URL)).then(function (r) {
      return r.ok ? r.json() : null;
    }, function () { return null; }).then(function (revDoc) {
      var url = revDoc && revDoc.pack ? (SPR_DIR + revDoc.pack + '?rev=' + revDoc.rev) : assetUrl(PACK_URL);
      return fetch(url).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.arrayBuffer();
      });
    }).then(function (ab) {
      var decoded = Pack.decodePack(ab);
      return Promise.all(decoded.entries.map(function (ent) {
        var parsed = parseEntryName(ent.name);
        if (!parsed) return null;
        return decodePngBytes(ent.png).then(function (im) {
          storeImage(parsed.id, parsed.frame, im);
        }, function () {});
      }));
    }).then(function () {
      loadDone = true;
      notify();
    }, function () {
      loadDone = true;
    });
  }

  function lookup(id, frame) {
    if (!loadStarted) loadPack();
    var sp = store[String(id || '').toLowerCase()];
    if (!sp) return null;
    var fr = String(frame || 'idle0').toLowerCase();
    var seen = {};
    while (fr && !seen[fr]) {
      if (sp[fr]) return sp[fr];
      seen[fr] = true;
      fr = FALLBACK[fr];
    }
    return sp.idle0 || null;
  }

  function blit(ctx, id, frame, x, y, scale, flip) {
    if (!ctx) return false;
    var ent = lookup(id, frame);
    if (!ent || !ent.canvas) return false;
    var sc = scale || 1;
    var dw = Math.round(ent.w * sc);
    var dh = Math.round(ent.h * sc);
    var dx = Math.round(x);
    var dy = Math.round(y);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (flip) {
      ctx.translate(dx + dw, dy);
      ctx.scale(-1, 1);
      ctx.drawImage(ent.canvas, 0, 0, dw, dh);
    } else {
      ctx.drawImage(ent.canvas, dx, dy, dw, dh);
    }
    ctx.restore();
    return true;
  }

  function blitCutin(ctx, id, x, y, scale, flip) {
    return blit(ctx, id, 'cutin', x, y, scale, flip);
  }

  function blitShot(ctx, shotName, x, y, scale, flip) {
    var key = String(shotName || 'atomic').indexOf('dmgz_shot_') === 0
      ? shotName
      : ('dmgz_shot_' + String(shotName || 'atomic'));
    return blit(ctx, key, 'idle0', x, y, scale, flip);
  }

  function canvasFor(id, frame, targetW, targetH, flip) {
    var ent = lookup(id, frame);
    if (!ent || !ent.canvas || typeof document === 'undefined') return null;
    var out = document.createElement('canvas');
    out.width = targetW || ent.w;
    out.height = targetH || ent.h;
    var c = out.getContext('2d');
    c.imageSmoothingEnabled = false;
    if (flip) {
      c.translate(out.width, 0);
      c.scale(-1, 1);
    }
    c.drawImage(ent.canvas, 0, 0, out.width, out.height);
    return out;
  }

  // Lazy-load 96x96 COLOR background PNGs:
  //   Dynamic TOD: dmgz_bg_lv{1..4}_{day,dusk,night}.png, dmgz_bg2_lv{1..4}_{day,dusk,night}.png
  //   Static: dmgz_bg_ocean_floor.png, dmgz_bg_logo.png, dmgz_bg_70th.png,
  //           dmgz_bg_wargreymon_gerosion.png, dmgz_bg_shobijin.png, dmgz_bg_ver{1..5}.png
  var STATIC_BGS = {
    dmgz_bg_ocean_floor: true,
    dmgz_bg_logo: true,
    dmgz_bg_70th: true,
    dmgz_bg_wargreymon_gerosion: true,
    dmgz_bg_shobijin: true,
    dmgz_bg_ver1: true,
    dmgz_bg_ver2: true,
    dmgz_bg_ver3: true,
    dmgz_bg_ver4: true,
    dmgz_bg_ver5: true
  };

  function bgFileName(bgKey, tod) {
    if (STATIC_BGS[bgKey]) return bgKey + '.png';
    var t = (tod === 'dusk' || tod === 'night') ? tod : 'day';
    return (bgKey || 'dmgz_bg_lv1') + '_' + t + '.png';
  }

  function bgImage(bgKey, tod) {
    var fn = bgFileName(bgKey, tod);
    if (typeof Image === 'undefined') return null;
    var rec = bgCache[fn];
    if (!rec) {
      rec = bgCache[fn] = { img: new Image(), loaded: false, failed: false, file: fn };
      rec.img.onload = function () { rec.loaded = true; notify(); };
      rec.img.onerror = function () { rec.failed = true; };
      rec.img.src = assetUrl(BG_DIR + fn);
    }
    return (rec.loaded && rec.img.naturalWidth > 0) ? rec.img : null;
  }

  function has(id) {
    return !!store[String(id || '').toLowerCase()];
  }

  var api = {
    parseEntryName: parseEntryName,
    bgFileName: bgFileName,
    load: loadPack,
    onChange: onChange,
    lookup: lookup,
    has: has,
    blit: blit,
    blitCutin: blitCutin,
    blitShot: blitShot,
    canvasFor: canvasFor,
    bgImage: bgImage,
    isLoaded: function () { return loadDone; },
    count: function () { return loadedCount; }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.DmgzSprites = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

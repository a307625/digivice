/**
 * Digivice user-sprite pack (DVSP). One binary bundles many PNGs.
 * Used by scripts/build-sprites-pack.js (encode) and js/user-sprites.js (decode).
 *
 * Layout (little-endian):
 *   "DVSP" (4)
 *   rev uint32
 *   count uint32
 *   repeat count times:
 *     pathLen uint16
 *     path UTF-8 bytes
 *     pngLen uint32
 *     png bytes
 */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = factory();
  } else {
    root.SpritePack = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var MAGIC = 'DVSP';

  function u32(n, b, o) {
    b[o] = n & 255; b[o + 1] = (n >>> 8) & 255; b[o + 2] = (n >>> 16) & 255; b[o + 3] = (n >>> 24) & 255;
  }
  function u16(n, b, o) {
    b[o] = n & 255; b[o + 1] = (n >>> 8) & 255;
  }
  function r32(b, o) {
    return b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24);
  }
  function r16(b, o) {
    return b[o] | (b[o + 1] << 8);
  }

  function encodePack(rev, entries) {
    rev = rev >>> 0;
    entries = entries || [];
    var parts = [];
    var i;
    var head = new Uint8Array(12);
    for (i = 0; i < 4; i++) head[i] = MAGIC.charCodeAt(i);
    u32(rev, head, 4);
    u32(entries.length, head, 8);
    parts.push(head);
    for (i = 0; i < entries.length; i++) {
      var name = String(entries[i].name || '');
      var png = entries[i].png;
      if (!png) throw new Error('missing png for ' + name);
      var enc = new TextEncoder().encode(name);
      if (enc.length > 65535) throw new Error('path too long: ' + name);
      var eh = new Uint8Array(6 + enc.length);
      u16(enc.length, eh, 0);
      eh.set(enc, 2);
      u32(png.byteLength || png.length, eh, 2 + enc.length);
      parts.push(eh);
      parts.push(png instanceof Uint8Array ? png : new Uint8Array(png));
    }
    var total = 0;
    for (i = 0; i < parts.length; i++) total += parts[i].length;
    var out = new Uint8Array(total);
    var at = 0;
    for (i = 0; i < parts.length; i++) {
      out.set(parts[i], at);
      at += parts[i].length;
    }
    return out;
  }

  function decodePack(buf) {
    var b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    if (b.length < 12) throw new Error('pack too short');
    if (String.fromCharCode(b[0], b[1], b[2], b[3]) !== MAGIC) throw new Error('bad pack magic');
    var rev = r32(b, 4);
    var count = r32(b, 8);
    var o = 12;
    var entries = [];
    var i;
    for (i = 0; i < count; i++) {
      if (o + 6 > b.length) throw new Error('truncated index');
      var plen = r16(b, o);
      o += 2;
      if (o + plen + 4 > b.length) throw new Error('truncated path');
      var name = new TextDecoder().decode(b.subarray(o, o + plen));
      o += plen;
      var pngLen = r32(b, o);
      o += 4;
      if (o + pngLen > b.length) throw new Error('truncated png: ' + name);
      entries.push({ name: name, png: b.subarray(o, o + pngLen) });
      o += pngLen;
    }
    if (o !== b.length) throw new Error('trailing bytes');
    return { rev: rev, entries: entries };
  }

  return { MAGIC: MAGIC, encodePack: encodePack, decodePack: decodePack };
});
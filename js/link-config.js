/**
 * Firebase Realtime Database for link battles.
 * Paste the database URL from the Firebase console (Realtime Database).
 * Rules can stay in test mode: this page only stores a lobby row and a room.
 * Leave databaseURL empty and the link screen says the database is not set.
 */
(function (root) {
  'use strict';
  var cfg = {
    databaseURL: ''
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = cfg;
  root.LINK_FIREBASE = cfg;
})(typeof globalThis !== 'undefined' ? globalThis : this);

/* فهلوة — أكواد رصيد الألعاب (v12): توقيع ECDSA. المفتاح السري مش موجود في الموقع. */
(function (g) {
  'use strict';

  // ===== عدّل هنا =====
  var PUBLIC_KEY = 'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAENagdq0RRmX8k9p7wwTPxTtXvZ5-U4ExaemCVFlrSXefp82ayr9Y_v-rBJzOQXwJsqfhcb8XW3BNu6YuWrX0mrw';   // انسخه من admin.html
  var PAY = {
    vodafone: '01014436071',
    instapay: '01014436071',
    iban: 'TR21 0001 0090 1005 5636 4050 01',
    ibanName: 'Hady ramadan Mohamed Mohamed',
    whatsapp: '905526487589'   // رقم واتساب اللي بيستقبل التحويلات (كود الدولة من غير + ولا مسافات)
  };
  var PACKS = [ {games:1, price:20}, {games:2, price:40}, {games:4, price:80}, {games:6, price:160} ];
  var FREE_GAMES = 1;    // ألعاب مجانية لكل حساب (مرة واحدة)
  // ====================

  var LS = 'fahlawa.credit.v1', LS_FREE = 'fahlawa.free.v2', user = 'guest';
  function read(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function write(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function data() { return read(LS) || { games: 0, used: [] }; }
  function freeLeft() {
    return Math.max(0, FREE_GAMES - ((read(LS_FREE) || {})[user] || 0));
  }
  function bytes(s) {
    var b = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(b, function (c) { return c.charCodeAt(0); });
  }

  async function activate(input) {
    var p = String(input || '').replace(/\s/g, '').split('.');
    if (p.length !== 4 || p[0] !== 'FHL1') return { ok: false, reason: 'format' };
    if (!PUBLIC_KEY) return { ok: false, reason: 'nokey' };
    try {
      var key = await crypto.subtle.importKey('spki', bytes(PUBLIC_KEY),
        { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
      var good = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, bytes(p[3]),
        new TextEncoder().encode(p.slice(0, 3).join('.')));
      if (!good) return { ok: false, reason: 'signature' };
    } catch (e) { return { ok: false, reason: 'signature' }; }
    var d = data();
    if (d.used.indexOf(p[2]) >= 0) return { ok: false, reason: 'used' };
    d.used.push(p[2]);
    d.games += parseInt(p[1], 10);
    if (!write(LS, d)) return { ok: false, reason: 'storage' };
    return { ok: true, games: parseInt(p[1], 10) };
  }

  // خصم لعبة واحدة: الرصيد المدفوع الأول وبعدين المجاني
  function consume() {
    var d = data();
    if (d.games > 0) { d.games--; write(LS, d); return; }
    var f = read(LS_FREE) || {};
    f[user] = (f[user] || 0) + 1;
    write(LS_FREE, f);
  }

  g.FHL = { PAY: PAY, PACKS: PACKS, activate: activate, consume: consume,
            freeLeft: freeLeft,
            setUser: function (u) { user = String(u || 'guest').trim().toLowerCase(); }, balance: function () { return data().games; } };
})(window);

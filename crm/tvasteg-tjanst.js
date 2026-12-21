/* Legohus CRM – lösenord och tvåstegsverifiering, tjänsten (2026-11-27).
   Modell: Uperformance CRM (server/auth.js). Samma flöde och samma regler:
     steg ett  lösenord → en kort "biljett" (fem minuter)
     steg två  kod från autentiseringsappen (TOTP, RFC 6238: HMAC-SHA1, 30 s, 6 siffror, ± ett tidssteg,
               samma tidssteg godtas aldrig två gånger) eller en reservkod (8 siffror, en gång var)
     första gången: ny hemlighet → QR-kod → bekräfta med en kod → tio reservkoder visas en gång
     fem felaktiga koder → kontot är låst i 30 sekunder

   ÄRLIGT OM SÄKERHETEN: det här är en prototyp utan server. Hemligheten, lösenordshashen och reservkodernas hashar
   ligger i den här webbläsarens localStorage ('ih-crm-inlogg-v1'). Den som kommer åt webbläsaren kan läsa hemligheten
   och räkna fram koderna själv, eller bara sätta 'ih-crm-inloggad' och hoppa över allt. Flödet är riktigt (koderna från
   en riktig app fungerar) men skyddar ingenting på riktigt.

   SKARPA VERSIONEN behöver en server, som Uperformance (server/auth.js + server/db.js, tabellen tvasteg):
     1. Servern skapar och lagrar hemligheten – krypterad i vila (AES-256-GCM med en nyckel utanför databasen;
        Uperformance lagrar den i klartext i SQLite och hashar bara koderna, så kryptera den när det byggs här).
     2. Lösenordet som scrypt/Argon2-hash, reservkoderna som HMAC med serverns nyckel, aldrig i webbläsaren.
     3. Servern verifierar koden (timingSafeEqual, ± ett steg, senast använda steget sparas) – klienten får aldrig hemligheten
        efter inställningen.
     4. Servern ger sessionen som en HttpOnly + Secure + SameSite=Strict-kaka först när båda stegen är godkända; "kom ihåg
        enheten" blir en egen signerad HttpOnly-kaka med hash i databasen som kan återkallas.
     5. Hastighetsbegränsning på servern per konto OCH per IP (Uperformance: 5 försök per biljett, 10 fel per timme och
        30 per dygn per konto, 20 per 15 min per IP), logg i revisionsloggen och mejl vid spärr.
     6. CRM:ets egna sidor (index.html, "Byt användare") måste fråga servern om sessionen i stället för att läsa localStorage.

   Gränssnittet: allt går via window.IHTvasteg.tjanst. Bara den här lokala varianten finns nu; en server-variant byts in
   genom att sätta IHTvasteg.tjanst = serverTjanst('/api/auth') (skiss längst ned) – inloggningssidan (logga-in.js) ändras inte.
   Alla metoder är asynkrona och svarar { ok: true, ... } eller { ok: false, fel, meddelande, kvar?, vantaSek? }. */
(function () {
  'use strict';

  var NYCKEL = 'ih-crm-inlogg-v1';
  var ENHET = 'ih-crm-enhet:';          // + roll → enhetens token ("kom ihåg den här enheten")
  var TOTP_STEG = 30;                   // sekunder
  var BILJETT_GILTIG = 5 * 60 * 1000;
  var FORSOK = 5;                       // felaktiga försök innan låset
  var LAS_MS = 30 * 1000;
  var RESERVKODER = 10;
  var ENHET_DAGAR = 30;
  var PBKDF2_VARV = 150000;
  var LOSEN_MIN = 10;                   // som Uperformance (LOSENORD_MIN)
  var TILLFALLIGT = 'legohus2026';      // det tillfälliga lösenordet för konton utan eget (prototyp; Uperformance: TILLFALLIGT_LOSENORD)
  var UTGIVARE = 'Legohus CRM';

  var subtle = window.crypto && window.crypto.subtle;
  var enc = new TextEncoder();
  var nu = function () { return Date.now(); };

  /* ---------- Hjälpare ---------- */
  function slump(n) { var b = new Uint8Array(n); crypto.getRandomValues(b); return b; }
  function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
  function franHex(h) { var u = new Uint8Array(h.length / 2); for (var i = 0; i < u.length; i++) u[i] = parseInt(h.substr(i * 2, 2), 16); return u; }
  function lika(a, b) { // jämförelse i konstant tid (så nära det går i JS)
    a = String(a); b = String(b); if (a.length !== b.length) return false;
    var d = 0; for (var i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return d === 0;
  }
  function slumpTal(max) { // utan modulo-snedhet
    var gr = Math.floor(0x100000000 / max) * max, x;
    do { x = crypto.getRandomValues(new Uint32Array(1))[0]; } while (x >= gr);
    return x % max;
  }

  var B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  function base32(bytes) {
    var bitar = 0, varde = 0, ut = '';
    for (var i = 0; i < bytes.length; i++) { varde = (varde << 8) | bytes[i]; bitar += 8; while (bitar >= 5) { ut += B32[(varde >>> (bitar - 5)) & 31]; bitar -= 5; } }
    if (bitar) ut += B32[(varde << (5 - bitar)) & 31];
    return ut;
  }
  function base32Av(text) {
    var bitar = 0, varde = 0, ut = [], s = String(text).toUpperCase().replace(/[^A-Z2-7]/g, '');
    for (var i = 0; i < s.length; i++) { varde = (varde << 5) | B32.indexOf(s[i]); bitar += 5; if (bitar >= 8) { ut.push((varde >>> (bitar - 8)) & 255); bitar -= 8; } }
    return new Uint8Array(ut);
  }

  /* ---------- TOTP (RFC 6238 / RFC 4226) med WebCrypto ---------- */
  async function totp(hemlighetB32, steg) {
    var nyckel = await subtle.importKey('raw', base32Av(hemlighetB32), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
    var rakn = new ArrayBuffer(8), v = new DataView(rakn);
    v.setUint32(0, Math.floor(steg / 0x100000000)); v.setUint32(4, steg >>> 0);
    var h = new Uint8Array(await subtle.sign('HMAC', nyckel, rakn));
    var o = h[h.length - 1] & 15;
    var tal = ((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
    return String(tal % 1000000).padStart(6, '0');
  }
  var nuSteg = function () { return Math.floor(nu() / 1000 / TOTP_STEG); };
  // Stämmer koden? ± ett tidssteg, aldrig ett steg som redan använts. Ger steget eller 0.
  async function totpSteg(t, kod) {
    var s0 = nuSteg(), kand = [s0, s0 - 1, s0 + 1], traff = 0;
    for (var i = 0; i < kand.length; i++) {
      if (kand[i] <= (t.senastSteg || 0)) continue;
      if (lika(await totp(t.hemlighet, kand[i]), kod) && !traff) traff = kand[i];
    }
    return traff;
  }

  /* ---------- Hashar ---------- */
  async function losenHash(losen, saltHex, varv) {
    var bas = await subtle.importKey('raw', enc.encode(String(losen)), 'PBKDF2', false, ['deriveBits']);
    return hex(await subtle.deriveBits({ name: 'PBKDF2', salt: franHex(saltHex), iterations: varv, hash: 'SHA-256' }, bas, 256));
  }
  async function sha256(text) { return hex(await subtle.digest('SHA-256', enc.encode(text))); }
  var reservHash = function (roll, salt, kod) { return sha256('reserv:' + roll + ':' + salt + ':' + kod); };
  var enhetHash = function (roll, token) { return sha256('enhet:' + roll + ':' + token); };

  /* ---------- Lagring (localStorage, per konto) ----------
     { version: 1, konton: { <roll>: {
         losen: { hash, salt, varv, satt } | null,
         tvasteg: { hemlighet, aktiv, skapad, aktiverad, senastSteg, salt, reserv: [hash…] } | null,
         enheter: [{ hash, utgar }],
         forsok: { fel, lastTill } } } } */
  function las() {
    var d = null; try { d = JSON.parse(localStorage.getItem(NYCKEL)); } catch (e) { d = null; }
    if (!d || d.version !== 1 || typeof d.konton !== 'object') d = { version: 1, konton: {} };
    return d;
  }
  function spara(d) { try { localStorage.setItem(NYCKEL, JSON.stringify(d)); return true; } catch (e) { return false; } }
  function konto(d, roll) {
    var k = d.konton[roll] || (d.konton[roll] = {});
    if (!k.forsok) k.forsok = { fel: 0, lastTill: 0 };
    if (!Array.isArray(k.enheter)) k.enheter = [];
    return k;
  }

  // Biljetter mellan stegen (bara i minnet, som Uperformances server: laddas sidan om börjar man om)
  var biljetter = {};
  function nyBiljett(roll, typ) {
    var b = hex(slump(24));
    biljetter[b] = { roll: roll, typ: typ, utgar: nu() + BILJETT_GILTIG };
    return b;
  }
  function hamtaBiljett(b, typer) {
    var x = biljetter[b];
    if (!x || x.utgar <= nu() || typer.indexOf(x.typ) < 0) { delete biljetter[b]; return null; }
    return x;
  }
  var fel = function (kod, meddelande, extra) { var r = { ok: false, fel: kod, meddelande: meddelande }; if (extra) for (var n in extra) r[n] = extra[n]; return r; };
  var utgangen = function () { return fel('biljett-utgangen', 'Det tog för lång tid. Logga in igen.'); };

  // Låset: fem fel → 30 s. Delas av lösenordet och koderna (ett konto, en räknare).
  function last(k) {
    var kvar = (k.forsok.lastTill || 0) - nu();
    return kvar > 0 ? Math.ceil(kvar / 1000) : 0;
  }
  function lasFel(k) {
    var s = last(k);
    return s ? fel('last', 'För många felaktiga försök. Vänta ' + s + ' sekunder och försök igen.', { vantaSek: s, lastTill: k.forsok.lastTill }) : null;
  }
  function raknaFel(d, k, meddelande) {
    k.forsok.fel = (k.forsok.fel || 0) + 1;
    if (k.forsok.fel >= FORSOK) {
      k.forsok.fel = 0; k.forsok.lastTill = nu() + LAS_MS; spara(d);
      return fel('last', 'Fem felaktiga försök. Kontot är låst i 30 sekunder.', { vantaSek: LAS_MS / 1000, lastTill: k.forsok.lastTill });
    }
    spara(d);
    return fel('fel-kod', meddelande, { kvar: FORSOK - k.forsok.fel });
  }
  function nollaFel(d, k) { k.forsok.fel = 0; k.forsok.lastTill = 0; spara(d); }

  /* ---------- Den lokala tjänsten (samma metoder som en server skulle ha) ---------- */
  var lokal = {
    namn: 'lokal',
    // Har kontot lösenord och tvåsteg? Används av vyn för att välja första steget.
    status: async function (roll) {
      var k = las().konton[roll] || {};
      var t = k.tvasteg;
      return { ok: true, harLosen: !!(k.losen && k.losen.hash), tvasteg: !!(t && t.aktiv), reservKvar: t && t.aktiv ? (t.reserv || []).length : 0, lastSek: k.forsok ? last(konto(las(), roll)) : 0, losenMin: LOSEN_MIN };
    },

    /* Första inloggningen (som Uperformance, BYT_LOSENORD): kontot loggade in med det tillfälliga lösenordet och fick en biljett
       av typen 'nytt' – nu väljer det ett eget. Biljetten gäller fem minuter. */
    valjLosen: async function (biljett, losen) {
      var b = hamtaBiljett(biljett, ['nytt']); if (!b) return utgangen();
      var roll = b.roll, d = las(), k = konto(d, roll);
      if (typeof losen !== 'string' || losen.length < LOSEN_MIN) return fel('kort', 'Lösenordet behöver minst ' + LOSEN_MIN + ' tecken.');
      if (losen.length > 200) return fel('langt', 'Lösenordet är för långt.');
      if (TILLFALLIGT && losen === TILLFALLIGT) return fel('svagt-losenord', 'Välj ett annat lösenord än det tillfälliga.');
      if (/^\d+$/.test(losen) || new Set(losen).size < 4) return fel('svagt-losenord', 'Lösenordet är för enkelt – blanda bokstäver, siffror eller ord.');
      delete biljetter[biljett];
      var salt = hex(slump(16));
      k.losen = { hash: await losenHash(losen, salt, PBKDF2_VARV), salt: salt, varv: PBKDF2_VARV, satt: new Date().toISOString() };
      if (!spara(d)) return fel('lagring', 'Kunde inte spara i webbläsaren (privat läge?).');
      return efterSteg1(roll, k);
    },

    // Steg ett
    loggaIn: async function (roll, losen, enhetToken) {
      var d = las(), k = konto(d, roll);
      var l = lasFel(k); if (l) return l;
      if (!k.losen || !k.losen.hash) {
        // Inget eget lösenord än: det tillfälliga gäller (som Uperformances TILLFALLIGT_LOSENORD) och kontot väljer ett eget direkt
        if (TILLFALLIGT && lika(String(losen || ''), TILLFALLIGT)) { nollaFel(d, k); return { ok: true, nasta: 'nytt', biljett: nyBiljett(roll, 'nytt'), minst: LOSEN_MIN }; }
        return raknaFel(d, k, 'E-postadressen eller lösenordet stämmer inte.');
      }
      var h = await losenHash(String(losen || ''), k.losen.salt, k.losen.varv || PBKDF2_VARV);
      if (!lika(h, k.losen.hash)) return raknaFel(d, k, 'E-postadressen eller lösenordet stämmer inte.');
      nollaFel(d, k);
      return efterSteg1(roll, k, enhetToken);
    },

    // Första inställningen: ny hemlighet och adressen som QR-koden bär
    starta: async function (biljett, namn) {
      var b = hamtaBiljett(biljett, ['ny-tvasteg']); if (!b) return utgangen();
      var d = las(), k = konto(d, b.roll);
      if (k.tvasteg && k.tvasteg.aktiv) return fel('redan-aktiv', 'Tvåstegsverifiering är redan på.');
      if (!(k.tvasteg && k.tvasteg.hemlighet)) {
        k.tvasteg = { hemlighet: base32(slump(20)), aktiv: false, skapad: new Date().toISOString(), senastSteg: 0, reserv: [] };
        spara(d);
      }
      b.utgar = nu() + 2 * BILJETT_GILTIG; // tid att skanna
      var etikett = encodeURIComponent(UTGIVARE + ':' + (namn || b.roll));
      return { ok: true, hemlighet: k.tvasteg.hemlighet, uri: 'otpauth://totp/' + etikett + '?secret=' + k.tvasteg.hemlighet + '&issuer=' + encodeURIComponent(UTGIVARE) + '&algorithm=SHA1&digits=6&period=30' };
    },

    // … bekräfta med en kod från appen → på, reservkoderna (visas en gång), inloggad
    bekrafta: async function (biljett, kodIn, komIhag) {
      var b = hamtaBiljett(biljett, ['ny-tvasteg']); if (!b) return utgangen();
      var d = las(), k = konto(d, b.roll), t = k.tvasteg;
      if (!t || !t.hemlighet) return fel('inte-paborjad', 'Börja om inställningen.');
      var l = lasFel(k); if (l) return l;
      var kod = String(kodIn || '').replace(/\s/g, '');
      if (!/^\d{6}$/.test(kod)) return fel('ogiltig', 'Koden från appen är sex siffror.');
      var steg = await totpSteg(t, kod);
      if (!steg) return raknaFel(d, k, 'Koden stämmer inte. Kontrollera att klockan i telefonen går rätt.');
      var salt = hex(slump(8)), koder = [];
      for (var i = 0; i < RESERVKODER; i++) koder.push(String(slumpTal(100000000)).padStart(8, '0'));
      t.salt = salt; t.reserv = await Promise.all(koder.map(function (c) { return reservHash(b.roll, salt, c); }));
      t.aktiv = true; t.aktiverad = new Date().toISOString(); t.senastSteg = steg;
      k.forsok = { fel: 0, lastTill: 0 };
      var enhet = komIhag ? await nyEnhet(b.roll, k) : null;
      if (!spara(d)) return fel('lagring', 'Kunde inte spara i webbläsaren (privat läge?).');
      delete biljetter[biljett];
      return { ok: true, reservkoder: koder, enhet: enhet, session: session(b.roll) };
    },

    /* Steg två – DEN ENDA VERIFIERINGEN. I skarpt läge blir den POST /api/auth/tvasteg { biljett, kod, komIhag } och
       servern gör exakt det här (se Uperformance server/auth.js, verifieraTvasteg). */
    verifiera: async function (biljett, kodIn, komIhag) {
      var b = hamtaBiljett(biljett, ['tvasteg']); if (!b) return utgangen();
      var d = las(), k = konto(d, b.roll), t = k.tvasteg;
      if (!t || !t.aktiv) { delete biljetter[biljett]; return utgangen(); }
      var l = lasFel(k); if (l) return l;
      var kod = String(kodIn || '').replace(/[\s-]/g, '');
      if (!/^(\d{6}|\d{8})$/.test(kod)) return fel('ogiltig', 'Koden är sex siffror (reservkoden åtta).');
      var hur;
      if (kod.length === 6) {
        var steg = await totpSteg(t, kod);
        if (steg) { t.senastSteg = steg; hur = 'app'; }
      } else {
        var h = await reservHash(b.roll, t.salt, kod), i = t.reserv.indexOf(h);
        if (i >= 0) { t.reserv.splice(i, 1); hur = 'reserv'; }
      }
      if (!hur) return raknaFel(d, k, kod.length === 8 ? 'Reservkoden stämmer inte eller är redan använd.' : 'Koden stämmer inte.');
      k.forsok = { fel: 0, lastTill: 0 };
      var enhet = komIhag ? await nyEnhet(b.roll, k) : null;
      spara(d);
      delete biljetter[biljett];
      return { ok: true, hur: hur, reservKvar: t.reserv.length, enhet: enhet, session: session(b.roll) };
    },

    // Glömt lösenordet i prototypen: nollställ kontot i den här webbläsaren (i skarpt läge gör administratören det)
    aterstall: async function (roll) {
      var d = las(); delete d.konton[roll]; spara(d);
      try { localStorage.removeItem(ENHET + roll); } catch (e) { /* */ }
      return { ok: true };
    },

    // Bara för prototypen: hur många sekunder koden i appen har kvar (för stapeln i vyn)
    sekunderKvar: function () { return TOTP_STEG - Math.floor(nu() / 1000) % TOTP_STEG; }
  };

  async function efterSteg1(roll, k, enhetToken) {
    var t = k.tvasteg;
    if (!t || !t.aktiv) return { ok: true, nasta: 'ny-tvasteg', biljett: nyBiljett(roll, 'ny-tvasteg') };
    // Ihågkommen enhet: hoppa över steg två
    if (enhetToken) {
      var h = await enhetHash(roll, enhetToken);
      k.enheter = k.enheter.filter(function (e) { return e.utgar > nu(); });
      if (k.enheter.some(function (e) { return lika(e.hash, h); })) return { ok: true, nasta: 'klar', ihagkommen: true, session: session(roll) };
    }
    return { ok: true, nasta: 'tvasteg', biljett: nyBiljett(roll, 'tvasteg'), reservKvar: (t.reserv || []).length };
  }
  async function nyEnhet(roll, k) {
    var token = hex(slump(24)), utgar = nu() + ENHET_DAGAR * 864e5;
    k.enheter = k.enheter.filter(function (e) { return e.utgar > nu(); }).slice(-4);
    k.enheter.push({ hash: await enhetHash(roll, token), utgar: utgar });
    return { token: token, utgar: utgar };
  }
  // Sessionen i prototypen är samma två nycklar som förut (CRM:ets sidor läser dem)
  function session(roll) {
    try { localStorage.setItem('ih-crm-inloggad', '1'); localStorage.setItem('ih-crm-jag', roll); } catch (e) { /* privat läge */ }
    return { roll: roll };
  }

  /* Skiss: samma gränssnitt mot en server (används inte än).
  function serverTjanst(bas) {
    var post = function (vag, data) { return fetch(bas + vag, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
      .then(function (r) { return r.json().then(function (j) { return r.ok ? Object.assign({ ok: true }, j) : Object.assign({ ok: false }, j); }); }); };
    return { namn: 'server',
      status: function (roll) { return post('/status', { roll: roll }); },
      valjLosen: function (biljett, losen) { return post('/losenord/nytt', { biljett: biljett, losen: losen }); },
      loggaIn: function (roll, losen) { return post('/logga-in', { roll: roll, losen: losen }); },   // enhetskakan skickas av webbläsaren
      starta: function (biljett) { return post('/tvasteg/starta', { biljett: biljett }); },
      bekrafta: function (biljett, kod, komIhag) { return post('/tvasteg/bekrafta', { biljett: biljett, kod: kod, komIhag: komIhag }); },
      verifiera: function (biljett, kod, komIhag) { return post('/tvasteg', { biljett: biljett, kod: kod, komIhag: komIhag }); },
      sekunderKvar: lokal.sekunderKvar };
  } */

  // Enhetens token (i skarpt läge en HttpOnly-kaka som JavaScript inte kan läsa)
  var enhet = {
    hamta: function (roll) {
      try { var e = JSON.parse(localStorage.getItem(ENHET + roll)); return e && e.utgar > nu() ? e.token : null; } catch (x) { return null; }
    },
    spara: function (roll, e) { try { if (e) localStorage.setItem(ENHET + roll, JSON.stringify(e)); } catch (x) { /* */ } }
  };

  window.IHTvasteg = { TILLFALLIGT: TILLFALLIGT, LOSEN_MIN: LOSEN_MIN, tjanst: lokal, enhet: enhet, totp: totp, base32: base32, PERIOD: TOTP_STEG, FORSOK: FORSOK, LAS_SEK: LAS_MS / 1000, ENHET_DAGAR: ENHET_DAGAR };
})();

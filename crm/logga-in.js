/* Legohus CRM – inloggningen (2026-11-27). Användaren: "Gör samma login som Uperformance CRM med mejladress … man ska klicka på
   fältet för att se de man skrivit in förut som sparades, annars skriver man in en mejl som är registrerad för CRM:et".
   Samma sida och samma flöde som Uperformance CRM i skarpt läge (crm/logga-in.js, startaSkarp): e-post + lösenord → första gången ett
   eget lösenord → tvåstegsverifiering ställs in (QR-kod, reservkoder) → därefter koden från appen → virveln in i CRM:et.
   Flödet i bakgrunden, avkodningen av kodrutorna och utgången är Uperformances egen kod (mint → virke). Kontrollen (lösenord, TOTP,
   reservkoder, låset, ihågkommen enhet) ligger i tvasteg-tjanst.js bakom window.IHTvasteg.tjanst – i den skarpa versionen gör en
   server samma sak (se anteckningen överst där). Prototyp: allt sparas i den här webbläsaren. */
(() => {
  'use strict';
  const lugn = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (s, r = document) => r.querySelector(s);
  const e = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const q = new URLSearchParams(location.search);
  // Vart man var på väg i CRM:et – bara interna vägar (#/…), aldrig en extern adress
  const nasta = /^#\/[\w/-]*$/.test(q.get('nasta') || '') ? q.get('nasta') : '';
  // Redan inloggad: direkt in i CRM:et (som Uperformance). Efter utloggning visas sidan.
  try { if (localStorage.getItem('ih-crm-inloggad') && !q.has('utloggad') && !q.has('inaktiv')) { location.replace('index.html' + nasta); return; } } catch (err) { /* privat läge */ }

  { const ar = $('[data-ar]'); if (ar) ar.textContent = new Date().getFullYear(); }
  const tim = new Date().getHours();
  const halsning = tim < 5 ? 'God natt' : tim < 10 ? 'God morgon' : tim < 17 ? 'Hej' : 'God kväll';
  document.querySelectorAll('[data-li-halsning]').forEach((el) => { el.textContent = halsning; });

  function toast(text) {
    const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status');
    t.innerHTML = `<svg class="ikon" aria-hidden="true"><use href="#i-bock"/></svg><span>${e(text)}</span>`;
    $('[data-toaster]').appendChild(t);
    setTimeout(() => { t.setAttribute('data-ut', ''); setTimeout(() => t.remove(), 320); }, 3200);
  }
  if (q.has('utloggad')) { toast('Du är utloggad'); history.replaceState(null, '', location.pathname); }

  /* Flödet i bakgrunden (2026-11-23, användaren: "fixa bort matrix-bakgrunden och fixa samma animering från hemsidan"): samma
     silkesband av ljus som bakom hemsidans hjälte (assets/up.js "Flödet") – ett trettiotal hårfina linjer som vrider sig och böljar
     i en mjuk U-form, här under den centrerade inloggningen. Ritas på en canvas bakom allt, följer musen svagt, står still när fliken
     är dold och ritas inte alls vid reducerad rörelse. */
  (() => {
    const bak = $('.li-bakgrund'); if (!bak || lugn || !window.requestAnimationFrame) return;
    const duk = document.createElement('canvas'); const g = duk.getContext && duk.getContext('2d'); if (!g) return;
    duk.className = 'li-flode'; duk.setAttribute('aria-hidden', 'true'); bak.appendChild(duk);
    const TRADAR = 34, PI = Math.PI;
    let b = 0, h = 0, k = 1, steg = 12, forra = 0, t = 0, in0 = 0, ton = null, igang = 0, mx = 0, my = 0, cx = 0, cy = 0, mork = false;
    const matt = () => {
      const r = bak.getBoundingClientRect(); if (!r.width) return;
      k = Math.min(1.5, window.devicePixelRatio || 1) * Math.min(1, 1500 / r.width);
      b = duk.width = Math.round(r.width * k); h = duk.height = Math.round(r.height * k);
      steg = Math.max(8, Math.round(b / 150));
      ton = g.createLinearGradient(0, 0, b, 0);
      // Legohus färgtema: virke och skog. Mörkt tema = ljus på varmt kol (additivt som Uperformance), ljust = djupt virke på ben
      mork = document.documentElement.getAttribute('data-tema') === 'mork';
      const stopp = mork ? ['#8f5424', '#f0b56e', '#fbead5', '#f6c68d', '#6f9a7e'] : ['#c98a45', '#8f5424', '#b8763a', '#f0b56e', '#3f6b50'];
      [0, .3, .55, .8, 1].forEach((q, i) => ton.addColorStop(q, stopp[i]));
    };
    const rita = (nu) => {
      igang = 0; if (document.hidden || document.querySelector('.upl[data-in]')) return; // virveln täcker – Flödet vilar
      const dt = Math.min(.05, (nu - (forra || nu)) / 1000); forra = nu; t += dt;
      if (!b) matt();
      in0 = Math.min(1, in0 + dt / 2.2); const fram = 1 - Math.pow(1 - in0, 3);
      cx += (mx - cx) * Math.min(1, dt * 1.2); cy += (my - cy) * Math.min(1, dt * 1.2);
      const smal = b < 760 * k; const sy = h * (smal ? .86 : .8); const U = h * (smal ? .16 : .3), W = (smal ? 44 : 80) * k;
      const mitt = (u) => { const kant = (u - .5) * 2; return sy - kant * kant * U + Math.sin(u * 2.3 * PI + t * .28 + cx * .5) * 26 * k + Math.sin(u * 5.1 * PI - t * .19) * 9 * k + cy * 14 * k; };
      g.clearRect(0, 0, b, h); g.globalCompositeOperation = mork ? 'lighter' : 'source-over'; g.strokeStyle = ton; g.lineCap = 'round'; g.lineJoin = 'round';
      const slut = b * fram * 1.1;
      for (let j = 0; j < TRADAR; j++) {
        const v = j / (TRADAR - 1) - .5; let djupSum = 0, n = 0;
        g.beginPath();
        for (let x = -steg; x <= Math.min(b + steg, slut); x += steg) {
          const u = x / b;
          const bredd = W * (.42 + .58 * (.5 + .5 * Math.sin(u * 2.9 * PI + t * .21 + 1.1)));
          const vrid = u * 2.6 * PI + t * .24 + Math.sin(u * 4.2 + t * .17) * .7 + cx * .35;
          const y = mitt(u) + v * 2 * bredd * Math.cos(vrid) + Math.sin(u * 9 + j * .4 + t * .5) * 1.4 * k;
          djupSum += v * Math.sin(vrid); n++;
          if (x <= -steg + .5) g.moveTo(x, y); else g.lineTo(x, y);
        }
        if (n < 2) continue;
        const djup = Math.max(0, Math.min(1, .5 + djupSum / n));
        g.globalAlpha = (.07 + .3 * djup) * (.45 + .55 * (1 - Math.abs(v) * .9)) * fram; g.lineWidth = (.6 + .9 * djup) * k; g.stroke();
      }
      g.beginPath();
      for (let x = -steg; x <= Math.min(b + steg, slut); x += steg * 2) { const y = mitt(x / b); if (x <= -steg + .5) g.moveTo(x, y); else g.lineTo(x, y); }
      g.globalAlpha = .05 * fram; g.lineWidth = W * 1.5; g.stroke();
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      igang = requestAnimationFrame(rita);
    };
    const starta = () => { if (!igang && !document.hidden) { forra = 0; igang = requestAnimationFrame(rita); } };
    document.addEventListener('visibilitychange', starta);
    addEventListener('resize', () => { b = 0; }, { passive: true });
    new MutationObserver(() => { b = 0; }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-tema'] });
    if (matchMedia('(hover: hover)').matches) addEventListener('pointermove', (e) => { mx = e.clientX / innerWidth * 2 - 1; my = e.clientY / Math.max(1, innerHeight) * 2 - 1; }, { passive: true });
    starta();
  })();

  /* Avkodningen av kodrutorna (tvåstegsverifieringen, båda lägena): slumpsiffror flimrar i rutorna och landar en i taget medan en
     skanningslinje sveper över – sedan står rutorna tomma och väntar på koden. skrivText låter en text "avkodas" på samma sätt. */
  function stoppaAvkodning(rutorEl) {
    if (!rutorEl || !rutorEl._avk) return;
    clearInterval(rutorEl._avk); rutorEl._avk = 0;
    rutorEl.querySelectorAll('i[data-skramlar]').forEach((r) => { r.removeAttribute('data-skramlar'); r.textContent = ''; });
  }
  function avkoda(rutorEl, efter) {
    if (!rutorEl || lugn) { if (efter) efter(); return; }
    stoppaAvkodning(rutorEl);
    const rutor = [...rutorEl.querySelectorAll('i')]; const t0 = performance.now();
    const kod = rutorEl.closest('.li-kod'); if (kod) { kod.removeAttribute('data-skannar'); void kod.offsetWidth; kod.setAttribute('data-skannar', ''); }
    rutorEl._avk = setInterval(() => {
      const gatt = performance.now() - t0; let kvar = false;
      rutor.forEach((r, i) => {
        if (gatt < 420 + i * 95) { r.setAttribute('data-skramlar', ''); r.textContent = String(Math.floor(Math.random() * 10)); kvar = true; }
        else if (r.hasAttribute('data-skramlar')) { r.removeAttribute('data-skramlar'); r.textContent = ''; }
      });
      if (!kvar) { clearInterval(rutorEl._avk); rutorEl._avk = 0; if (efter) efter(); }
    }, 45);
  }
  function skrivText(el, text) {
    if (!el) return; if (lugn) { el.textContent = text; return; }
    const TECKEN = 'ABCDEFGHJKLMNPRSTUVXYZ0123456789'; const t0 = performance.now(); clearInterval(el._skr);
    el._skr = setInterval(() => {
      const n = Math.floor((performance.now() - t0) / 28);
      el.textContent = [...text].map((c, i) => (i < n || c === ' ' ? c : TECKEN[Math.floor(Math.random() * TECKEN.length)])).join('');
      if (n >= text.length) { clearInterval(el._skr); el.textContent = text; }
    }, 28);
  }


  // Gemensam utgång (Uperformances ganIn): sidan tonar ut, virveln tar över och dras ihop i märket innan CRM:et öppnas
  let valt = false;
  function ganIn(k) {
    valt = true;
    setTimeout(() => { document.body.setAttribute('data-lamnar', ''); if (window.IHLaddning) IHLaddning.visa('Öppnar CRM:et'); }, lugn ? 0 : 380);
    const mal = 'index.html' + (nasta || k.start);
    setTimeout(() => { if (window.IHLaddning) IHLaddning.lamna(mal); else location.href = mal; }, lugn ? 120 : (window.IHLaddning ? 1700 : 950));
  }

  /* ---- Kontona -------------------------------------------------------------------------------------------------------------
     DE E-POSTADRESSER SOM FÅR LOGGA IN. Ändra här. roll = kontot i CRM:et (ih-crm-jag), start = sidan man börjar på. */
  const KONTON = [
    { epost: 'ahmed@legohusstockholm.se', roll: 'ah', namn: 'Ahmed', titel: 'Sälj', initialer: 'AH', start: '#/' },
    { epost: 'sahand@legohusstockholm.se', roll: 'sa', namn: 'Sahand', titel: 'Sälj', initialer: 'SA', start: '#/' },
    { epost: 'admin@legohusstockholm.se', roll: 'ad', namn: 'Admin', titel: 'Administratör', initialer: 'AD', start: '#/kontroll' }
  ];
  const kontoFor = (epost) => KONTON.find((k) => k.epost === String(epost || '').trim().toLowerCase()) || null;
  // Inaktiverade konton (adminpanelen sparar dem i webbläsaren)
  const arInaktiv = (roll) => { try { return !!(((JSON.parse(localStorage.getItem('ih-crm-admin')) || {}).konton || {})[roll] || {}).inaktiv; } catch (err) { return false; } };

  /* ---- Sparade adresser ------------------------------------------------------------------------------------------------------
     Adresserna som har loggat in på den här enheten (ih-crm-sparade-epost, senast först, högst fem). De visas inte från början –
     bara när man klickar i eller går till e-postfältet, som en lista i sidans mörka glas (som Uperformances förslag). Krysset glömmer
     en adress. */
  const SPARADE = 'ih-crm-sparade-epost';
  const sparade = () => { try { const l = JSON.parse(localStorage.getItem(SPARADE) || '[]'); return Array.isArray(l) ? l.filter((x) => kontoFor(x)) : []; } catch (err) { return []; } };
  const sparaAdress = (epost) => { try { localStorage.setItem(SPARADE, JSON.stringify([epost].concat(sparade().filter((x) => x !== epost)).slice(0, 5))); } catch (err) { /* privat läge */ } };
  const glomAdress = (epost) => { try { localStorage.setItem(SPARADE, JSON.stringify(sparade().filter((x) => x !== epost))); } catch (err) { /* */ } };

  const T = window.IHTvasteg; const tj = () => T.tjanst;
  const form = $('[data-li-form]'); if (!form || !T) return;
  const falt = { epost: $('[data-li-epost]'), losen: $('[data-li-losen]'), nytt: $('[data-li-nytt]'), upprepa: $('[data-li-upprepa]'), nykod: $('[data-li-nykod]'), kod: $('[data-li-kod]') };
  const felRuta = $('[data-li-fel]');
  const EPOST = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  let steg = 'epost'; let konto = null; let skickar = false; let biljett = null; let reserv = false; let reservkoder = null; let hemlighet = '';
  const minst = T.LOSEN_MIN || 10;
  { const t = $('[data-li-tillfalligt]'); if (t && T.TILLFALLIGT) t.textContent = T.TILLFALLIGT; }
  { const m = $('[data-li-minst]'); if (m) m.textContent = String(minst); }

  /* ---- Läget: snabbinloggning (prototypens standard, som Uperformances demo) eller lösenord + kod (?skarpt=1) ----
     Användaren: "gör så man loggar in auto som Uperformance, på prototyp" – "utan lösen, bara så man får se effekterna och
     animeringen". En registrerad adress loggar in direkt: knappen bockas av, sidan tonar ut, virveln tar över och CRM:et vecklas
     fram – samma kedja och samma tider som efter tvåstegsverifieringen. Lösenord och kod (och vägen till en riktig server) finns
     kvar bakom länken "Logga in med lösenord och kod". */
  let demo = !q.has('skarpt');
  const eyebrow = $('.li-eyebrow span'); const not = $('.li-integritet'); const notSkarp = not ? not.innerHTML : '';
  const metodLank = $('.li-metodlank');
  function satLage(d, flytta) {
    demo = d; form.dataset.metod = d ? 'demo' : 'losenord';
    falt.losen.required = !d; falt.losen.value = ''; falt.losen.disabled = d;
    $('[data-li-knapp]').setAttribute('aria-label', d ? 'Fortsätt' : 'Logga in');
    if (eyebrow) eyebrow.textContent = d ? 'Prototyp med exempeldata' : 'Prototyp · lösenord och kod';
    if (not) not.innerHTML = d ? 'Prototyp: skriv adressen till ett konto – eller välj ett i listan. Inget lösenord, allt sparas bara i den här webbläsaren.' : notSkarp;
    metodLank.innerHTML = d ? '<button type="button" data-li="skarpt">Logga in med lösenord och kod</button>'
      : '<button type="button" data-li="glomt">Glömt lösenordet?</button><button type="button" data-li="demo">Snabbinloggning utan lösenord</button>';
    try { const u = new URL(location.href); if (d) u.searchParams.delete('skarpt'); else u.searchParams.set('skarpt', '1'); history.replaceState(null, '', u.pathname + u.search + u.hash); } catch (err) { /* */ }
    visaFel(''); stangForslag();
    if (flytta) { tystFokus = true; (d ? falt.epost : (falt.epost.value ? falt.losen : falt.epost)).focus(); tystFokus = false; }
  }

  /* ---- Förslagen under e-postraden: bara vid klick eller fokus ---- */
  const epostSteg = $('[data-li-steg="epost"]');
  const forslag = document.createElement('div'); forslag.className = 'li-forslag'; forslag.setAttribute('role', 'listbox'); forslag.id = 'li-forslag'; forslag.setAttribute('aria-label', 'Sparade e-postadresser'); forslag.hidden = true;
  epostSteg.appendChild(forslag);
  falt.epost.setAttribute('role', 'combobox'); falt.epost.setAttribute('aria-controls', 'li-forslag'); falt.epost.setAttribute('aria-expanded', 'false'); falt.epost.setAttribute('aria-autocomplete', 'list');
  let vald = -1;
  const traffar = () => {
    const v = falt.epost.value.trim().toLowerCase(); const s = sparade();
    const lista = demo ? s.concat(KONTON.map((k) => k.epost).filter((x) => !s.includes(x))) : s;
    return lista.filter((x) => { const k = kontoFor(x); return !v || x.includes(v) || k.namn.toLowerCase().includes(v) || k.titel.toLowerCase().includes(v); });
  };
  const stangForslag = () => { forslag.hidden = true; vald = -1; falt.epost.setAttribute('aria-expanded', 'false'); falt.epost.removeAttribute('aria-activedescendant'); };
  function ritaForslag() {
    const t = traffar();
    if (!t.length || steg !== 'epost' || (t.length === 1 && t[0] === falt.epost.value.trim().toLowerCase())) { stangForslag(); return; }
    vald = Math.min(vald, t.length - 1);
    const sparat = sparade(); forslag.setAttribute('aria-label', demo ? 'Konton i prototypen' : 'Sparade e-postadresser');
    forslag.innerHTML = '<p class="li-forslag-rubrik" aria-hidden="true">' + (demo ? 'Konton i prototypen' : 'Sparade på den här enheten') + '</p>' + t.map((x, i) => { const k = kontoFor(x);
      const glom = !demo && sparat.includes(x) ? `<button type="button" class="li-forslag-glom" data-glom="${e(x)}" aria-label="Glöm ${e(x)} på den här enheten" tabindex="-1"><svg class="ikon" aria-hidden="true"><use href="#i-x"/></svg></button>` : (demo && sparat.includes(x) ? '<span class="li-forslag-senast">Senast</span>' : '');
      return `<div class="li-forslag-rad" role="option" id="li-forslag-${i}" data-epost="${e(x)}" aria-selected="${i === vald}">
        <span class="li-avatar li-avatar-${e(k.roll)}" aria-hidden="true">${e(k.initialer)}</span>
        <span class="li-forslag-text"><strong>${e(k.namn)} · ${e(k.titel)}</strong><small>${e(x)}</small></span>
        ${glom}</div>`; }).join('');
    forslag.hidden = false; falt.epost.setAttribute('aria-expanded', 'true');
    if (vald >= 0) falt.epost.setAttribute('aria-activedescendant', 'li-forslag-' + vald); else falt.epost.removeAttribute('aria-activedescendant');
  }
  // Vald adress: snabbinloggningen går direkt in (som Uperformances demo), annars till lösenordet
  const valjAdress = (x) => { falt.epost.value = x; stangForslag(); visaFel(''); if (demo) form.requestSubmit(); else falt.losen.focus(); };
  let tystFokus = false; // fokus som sidan själv flyttar (lägesbytet) öppnar inte listan
  falt.epost.addEventListener('focus', () => { if (tystFokus) { tystFokus = false; return; } ritaForslag(); });
  falt.epost.addEventListener('click', () => { if (forslag.hidden) ritaForslag(); });
  falt.epost.addEventListener('input', () => { vald = -1; ritaForslag(); visaFel(''); falt.epost.removeAttribute('aria-invalid'); });
  falt.epost.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== falt.epost && !forslag.contains(document.activeElement)) stangForslag(); }, 140));
  falt.epost.addEventListener('keydown', (ev) => {
    if (forslag.hidden) { if (ev.key === 'ArrowDown') { ev.preventDefault(); ritaForslag(); } return; }
    const rader = forslag.querySelectorAll('[data-epost]'); const n = rader.length;
    if (ev.key === 'ArrowDown') { ev.preventDefault(); vald = (vald + 1) % n; ritaForslag(); }
    else if (ev.key === 'ArrowUp') { ev.preventDefault(); vald = (vald - 1 + n) % n; ritaForslag(); }
    else if (ev.key === 'Escape') { ev.preventDefault(); stangForslag(); }
    else if (ev.key === 'Delete' && vald >= 0) { ev.preventDefault(); glomAdress(rader[vald].dataset.epost); vald = -1; ritaForslag(); toast('Adressen är glömd på den här enheten'); }
    else if (ev.key === 'Enter' && vald >= 0) { ev.preventDefault(); valjAdress(rader[vald].dataset.epost); }
  });
  forslag.addEventListener('pointerdown', (ev) => {
    const g = ev.target.closest('[data-glom]');
    if (g) { ev.preventDefault(); glomAdress(g.dataset.glom); ritaForslag(); toast('Adressen är glömd på den här enheten'); return; }
    const r = ev.target.closest('[data-epost]'); if (r) { ev.preventDefault(); valjAdress(r.dataset.epost); }
  });

  /* ---- Fel, låset och stegen (som Uperformances startaSkarp) ---- */
  function visaFel(text) { $('span', felRuta).textContent = text; felRuta.hidden = !text; }
  const lasKnappar = (pa) => { form.querySelectorAll('button').forEach((b) => { b.disabled = pa; }); };
  let lasTimer = 0;
  function las(svar) {
    clearInterval(lasTimer);
    const till = svar.lastTill || (Date.now() + (svar.vantaSek || 30) * 1000);
    form.setAttribute('data-last', '');
    const falten = [falt.losen, falt.kod, falt.nykod];
    const tick = () => {
      const s = Math.ceil((till - Date.now()) / 1000);
      if (s <= 0) {
        clearInterval(lasTimer); form.removeAttribute('data-last'); falten.forEach((f) => { f.disabled = false; }); lasKnappar(false); visaFel('');
        const f = steg === 'kod' ? falt.kod : steg === 'ny-tvasteg' ? falt.nykod : falt.losen; if (f) { f.value = ''; if (f === falt.kod) ritaKod(); f.focus(); }
        return;
      }
      falten.forEach((f) => { f.disabled = true; }); lasKnappar(true);
      form.querySelectorAll('[data-li="byt-epost"]').forEach((b) => { b.disabled = false; }); // Avbryt går alltid
      visaFel(`För många felaktiga försök. Kontot är låst – försök igen om ${s} s.`);
    };
    tick(); lasTimer = setInterval(tick, 1000);
  }
  function feltext(svar) {
    if (svar.fel === 'fel-kod' && Number.isFinite(svar.kvar) && svar.kvar < 5) return `${svar.meddelande} ${svar.kvar === 1 ? 'Ett försök kvar' : svar.kvar + ' försök kvar'} innan kontot låses en stund.`;
    return svar.meddelande || 'Något gick fel. Försök igen.';
  }
  function hanteraFel(svar, f) {
    if (svar.fel === 'last') { if (f === falt.kod) markeraFel(true); las(svar); return; }
    if (svar.fel === 'biljett-utgangen') { lamnaTill('epost'); visaFel(svar.meddelande || 'Det tog för lång tid. Logga in igen.'); return; }
    visaFel(feltext(svar));
    if (f) { f.setAttribute('aria-invalid', 'true'); f.focus(); f.select(); if (f === falt.kod) { markeraFel(true); ritaKod(); } }
  }
  const visaSteg = (nytt) => {
    steg = nytt; stangForslag();
    document.querySelectorAll('[data-li-steg]').forEach((s) => { s.hidden = s.dataset.liSteg !== nytt; });
    if (nytt === 'kod') { falt.kod.value = ''; markeraFel(false); falt.kod.focus(); ritaKod(); }
    else if (nytt === 'ny-tvasteg') { falt.nykod.value = ''; falt.nykod.focus(); }
    else if (nytt === 'reservkoder') { const k = $('[data-li-knapp-reserv]'); if (k) k.focus(); }
    else if (nytt === 'nytt') { falt.nytt.value = ''; falt.upprepa.value = ''; styrka(); falt.nytt.focus(); }
  };
  function lamnaTill(nytt) {
    biljett = null; reservkoder = null; satReserv(false, true); form.removeAttribute('data-tvasteg');
    clearInterval(lasTimer); form.removeAttribute('data-last'); [falt.losen, falt.kod, falt.nykod].forEach((f) => { f.disabled = false; }); lasKnappar(false);
    visaSteg(nytt);
    if (nytt === 'epost') { falt.losen.value = ''; falt.epost.focus({ preventScroll: true }); falt.epost.select(); }
  }

  /* ---- Lösenordets styrka (samma mätare som Uperformance) ---- */
  function styrka() {
    const v = falt.nytt.value; const text = $('[data-li-styrka-text]'); const stapel = $('[data-li-styrka-stapel]');
    const sorter = [/[a-zåäö]/, /[A-ZÅÄÖ]/, /\d/, /[^\w\s]|\s/].filter((r) => r.test(v)).length;
    const p = v.length < minst ? Math.min(.35, v.length / minst * .35) : Math.min(1, .45 + (v.length - minst) * .04 + sorter * .1);
    stapel.style.transform = `scaleX(${p.toFixed(3)})`;
    const niva = v.length < minst ? 'kort' : p < .7 ? 'ok' : 'stark';
    $('[data-li-styrka]').dataset.niva = v ? niva : '';
    text.textContent = !v ? `Minst ${minst} tecken` : niva === 'kort' ? `${minst - v.length} tecken till` : niva === 'ok' ? 'Godkänt – längre är starkare' : 'Starkt lösenord';
  }
  falt.nytt.addEventListener('input', styrka);

  /* ---- Kodrutorna (Uperformances ritaKod) ---- */
  const rutorEl = $('.li-rutor', form); const rutor = [...rutorEl.querySelectorAll('i')];
  function ritaKod() {
    if (rutorEl._avk) return;
    const v = falt.kod.value; const fokus = document.activeElement === falt.kod;
    const start = falt.kod.selectionStart ?? v.length; const slut = falt.kod.selectionEnd ?? v.length;
    const markerat = fokus && slut > start;
    rutor.forEach((r, i) => {
      const siffra = v[i] || '';
      if (r.textContent !== siffra) { r.textContent = siffra; if (siffra) { r.removeAttribute('data-fylld'); void r.offsetWidth; } }
      r.toggleAttribute('data-fylld', !!siffra);
      r.toggleAttribute('data-aktiv', fokus && !markerat && i === Math.min(start, rutor.length - 1));
      r.toggleAttribute('data-vald', markerat && i >= start && i < slut);
    });
  }
  const markeraFel = (pa) => { rutorEl.removeAttribute('data-fel'); if (pa) { void rutorEl.offsetWidth; rutorEl.setAttribute('data-fel', ''); } };
  ['focus', 'blur', 'keyup', 'click', 'select'].forEach((h) => falt.kod.addEventListener(h, ritaKod));
  document.addEventListener('selectionchange', () => { if (document.activeElement === falt.kod) ritaKod(); });
  function satReserv(pa, tyst) {
    reserv = pa; form.toggleAttribute('data-reserv', pa);
    falt.kod.value = ''; falt.kod.maxLength = pa ? 9 : 11; falt.kod.setAttribute('pattern', pa ? '[0-9]{8}' : '[0-9]{6}');
    falt.kod.placeholder = pa ? '8 siffror' : '000000'; falt.kod.setAttribute('autocomplete', pa ? 'off' : 'one-time-code');
    $('[data-li-kodetikett]').textContent = pa ? 'Reservkod, åtta siffror' : 'Koden från autentiseringsappen';
    const rk = form.querySelector('[data-li="reserv"]'); if (rk) rk.textContent = pa ? 'Använd koden från appen' : 'Använd en reservkod';
    $('[data-li-kodtext]').textContent = pa ? 'Skriv en av dina reservkoder (8 siffror). Varje kod gäller en gång.' : 'Öppna din autentiseringsapp och skriv den sexsiffriga koden för Legohus CRM.';
    if (tyst) return;
    markeraFel(false); visaFel(''); ritaKod(); falt.kod.focus();
  }
  function visaTvasteg(b) {
    biljett = b; form.setAttribute('data-tvasteg', '');
    satReserv(false, true); visaSteg('kod');
    avkoda(rutorEl, ritaKod);
  }

  /* ---- Snabbinloggningen: en registrerad adress går direkt in ---- */
  function loggaInDemo() {
    const varde = falt.epost.value.trim().toLowerCase();
    if (!varde) { visaFel('Skriv e-postadressen till ett konto – eller välj ett i listan.'); falt.epost.focus(); ritaForslag(); return; }
    if (!EPOST.test(varde)) { visaFel('Skriv en giltig e-postadress, t.ex. namn@legohusstockholm.se.'); falt.epost.setAttribute('aria-invalid', 'true'); falt.epost.focus(); return; }
    const k = kontoFor(varde);
    if (!k) { visaFel('Det finns inget konto i Legohus CRM med den e-postadressen.'); falt.epost.setAttribute('aria-invalid', 'true'); falt.epost.focus(); falt.epost.select(); return; }
    if (arInaktiv(k.roll)) { visaFel('Kontot är inaktiverat. Kontakta administratören.'); falt.epost.focus(); return; }
    konto = k; falt.epost.value = k.epost; falt.epost.removeAttribute('aria-invalid'); visaFel(''); stangForslag();
    // Lyckat-ögonblicket: raden låses och pilen blir en bock (som efter koden) – sedan samma utgång som den skarpa vägen
    form.setAttribute('data-demo-klar', ''); falt.epost.readOnly = true;
    toast(`Välkommen, ${k.namn}`);
    setTimeout(klar, lugn ? 0 : 650);
  }

  /* ---- Steg ett: e-post och lösenord ---- */
  async function loggaInLosen() {
    const varde = falt.epost.value.trim().toLowerCase();
    if (!EPOST.test(varde)) { visaFel('Skriv en giltig e-postadress, t.ex. namn@legohusstockholm.se.'); falt.epost.setAttribute('aria-invalid', 'true'); falt.epost.focus(); return; }
    const k = kontoFor(varde);
    if (!k) { visaFel('Det finns inget konto i Legohus CRM med den e-postadressen.'); falt.epost.setAttribute('aria-invalid', 'true'); falt.epost.focus(); falt.epost.select(); return; }
    if (arInaktiv(k.roll)) { visaFel('Kontot är inaktiverat. Kontakta administratören.'); falt.epost.focus(); return; }
    if (!falt.losen.value) { visaFel('Skriv ditt lösenord.'); falt.losen.focus(); return; }
    falt.epost.removeAttribute('aria-invalid');
    skickar = true; lasKnappar(true); visaFel('');
    const svar = await tj().loggaIn(k.roll, falt.losen.value, T.enhet.hamta(k.roll));
    skickar = false; if (!form.hasAttribute('data-last')) lasKnappar(false);
    if (!svar.ok) { hanteraFel(svar, falt.losen); return; }
    konto = k; falt.losen.value = '';
    efterSteg1(svar);
  }
  function efterSteg1(svar) {
    if (svar.nasta === 'nytt') { biljett = svar.biljett; visaSteg('nytt'); return; }
    if (svar.nasta === 'ny-tvasteg') { visaNyTvasteg(svar.biljett); return; }
    if (svar.nasta === 'tvasteg') { visaTvasteg(svar.biljett); return; }
    klar(); // ihågkommen enhet: inget steg två
  }
  async function sparaNytt() {
    const n = falt.nytt.value;
    if (n.length < minst) { visaFel(`Lösenordet behöver minst ${minst} tecken.`); falt.nytt.focus(); return; }
    if (n !== falt.upprepa.value) { visaFel('Lösenorden är inte likadana.'); falt.upprepa.focus(); falt.upprepa.select(); return; }
    skickar = true; lasKnappar(true); visaFel('');
    const svar = await tj().valjLosen(biljett, n);
    skickar = false; lasKnappar(false);
    if (!svar.ok) { hanteraFel(svar, falt.nytt); return; }
    falt.nytt.value = ''; falt.upprepa.value = '';
    toast('Ditt nya lösenord är sparat');
    efterSteg1(svar);
  }

  /* ---- Första gången: QR-koden och reservkoderna ---- */
  async function visaNyTvasteg(b) {
    biljett = b; visaSteg('ny-tvasteg'); visaFel('');
    const svar = await tj().starta(b, konto.epost);
    if (!svar.ok) { hanteraFel(svar); return; }
    $('[data-li-qr]').innerHTML = window.IHQR ? window.IHQR.svg(svar.uri, { titel: 'QR-kod för Legohus CRM i autentiseringsappen' }) : '';
    hemlighet = svar.hemlighet;
    $('[data-li-hemlighet]').textContent = String(svar.hemlighet || '').replace(/(.{4})/g, '$1 ').trim();
  }
  async function bekraftaNy() {
    const kod = falt.nykod.value.replace(/\s/g, '');
    if (!/^\d{6}$/.test(kod)) { visaFel('Koden från appen består av 6 siffror.'); falt.nykod.focus(); return; }
    skickar = true; lasKnappar(true); visaFel('');
    const svar = await tj().bekrafta(biljett, kod, $('[data-li-komihag-ny]').checked);
    skickar = false; if (!form.hasAttribute('data-last')) lasKnappar(false);
    if (!svar.ok) { hanteraFel(svar.fel === 'fel-kod' ? Object.assign({}, svar, { meddelande: 'Koden stämmer inte. Kontrollera att klockan i telefonen går rätt och försök igen.' }) : svar, falt.nykod); return; }
    T.enhet.spara(konto.roll, svar.enhet);
    biljett = null; reservkoder = svar.reservkoder;
    $('[data-li-reservkoder]').innerHTML = reservkoder.map((k) => `<li>${String(k).replace(/(\d{4})(\d{4})/, '$1 $2')}</li>`).join('');
    visaSteg('reservkoder');
  }
  const reservText = () => `Legohus CRM – reservkoder för ${konto.epost}\nSkapade ${new Date().toLocaleString('sv-SE')}\nVarje kod gäller en gång.\n\n` + (reservkoder || []).map((k) => k.slice(0, 4) + ' ' + k.slice(4)).join('\n') + '\n';
  function kopiera(text, knapp, besked) {
    const ok = () => { knapp.setAttribute('data-kopierad', ''); toast(besked); setTimeout(() => knapp.removeAttribute('data-kopierad'), 1600); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, () => visaFel('Kunde inte kopiera – markera texten och kopiera själv.'));
    else visaFel('Kunde inte kopiera – markera texten och kopiera själv.');
  }

  /* ---- Steg två: koden från appen eller en reservkod ---- */
  async function verifiera() {
    const kod = falt.kod.value.replace(/\s/g, '');
    const langd = reserv ? 8 : 6;
    if (kod.length !== langd || /\D/.test(kod)) { visaFel(reserv ? 'Reservkoden består av 8 siffror.' : 'Koden består av 6 siffror.'); falt.kod.setAttribute('aria-invalid', 'true'); markeraFel(true); falt.kod.focus(); return; }
    falt.kod.removeAttribute('aria-invalid');
    skickar = true; lasKnappar(true); visaFel('');
    const svar = await tj().verifiera(biljett, kod, $('[data-li-komihag]').checked);
    skickar = false; if (!form.hasAttribute('data-last')) lasKnappar(false);
    if (!svar.ok) { hanteraFel(svar, falt.kod); return; }
    T.enhet.spara(konto.roll, svar.enhet);
    $('[data-li-knapp-kod]').setAttribute('data-klar', '');
    rutorEl.setAttribute('data-klar', '');
    { const m = form.querySelector('[data-li-steg="kod"] .li-stegmarke'); if (m) { m.setAttribute('data-ok', ''); m.textContent = ''; skrivText(m, 'Åtkomst beviljad'); } }
    if (svar.hur === 'reserv') toast(`Reservkoden godkändes – ${svar.reservKvar} kvar`);
    setTimeout(klar, lugn ? 0 : 800); // slutanimationen (fyllda rutor, "Åtkomst beviljad") hinner synas
  }

  function klar() {
    if (valt) return;
    const knapp = form.querySelector(steg === 'nytt' ? '[data-li-knapp-nytt]' : steg === 'reservkoder' ? '[data-li-knapp-reserv]' : steg === 'epost' ? '[data-li-knapp]' : '[data-li-knapp-kod]');
    if (knapp) knapp.setAttribute('data-klar', '');
    sparaAdress(konto.epost);
    try { localStorage.setItem('ih-crm-inloggad', '1'); localStorage.setItem('ih-crm-jag', konto.roll); } catch (err) { /* privat läge */ }
    ganIn(konto);
  }

  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    if (skickar || valt || form.hasAttribute('data-last')) return;
    if (steg === 'epost') { if (demo) loggaInDemo(); else loggaInLosen(); } else if (steg === 'nytt') sparaNytt(); else if (steg === 'ny-tvasteg') bekraftaNy(); else if (steg === 'reservkoder') klar(); else verifiera();
  });
  // Sex siffror inskrivna (eller inklistrade, även "123 456") – logga in direkt
  falt.kod.addEventListener('input', () => {
    const langd = reserv ? 8 : 6;
    stoppaAvkodning(rutorEl);
    const ren = falt.kod.value.replace(/\D/g, '').slice(0, langd);
    if (ren !== falt.kod.value) falt.kod.value = ren;
    markeraFel(false); falt.kod.removeAttribute('aria-invalid'); visaFel('');
    ritaKod();
    if (ren.length === langd && !skickar && !valt) verifiera();
  });
  falt.nykod.addEventListener('input', () => { const ren = falt.nykod.value.replace(/\D/g, '').slice(0, 6); if (ren !== falt.nykod.value) falt.nykod.value = ren; visaFel(''); if (ren.length === 6 && !skickar) bekraftaNy(); });
  [falt.losen, falt.nytt, falt.upprepa].forEach((f) => f.addEventListener('input', () => { visaFel(''); f.removeAttribute('aria-invalid'); }));
  let glomtFraga = false;
  form.addEventListener('click', async (ev) => {
    const k = ev.target.closest('[data-li]'); if (!k || skickar) return;
    const vad = k.dataset.li;
    if (vad === 'byt-epost') { visaFel(''); lamnaTill('epost'); }
    if (vad === 'skarpt') satLage(false, true);
    if (vad === 'demo') satLage(true, true);
    if (vad === 'visa-losen') { const pa = falt.losen.type === 'password'; falt.losen.type = pa ? 'text' : 'password'; k.setAttribute('aria-pressed', String(pa)); k.setAttribute('aria-label', pa ? 'Dölj lösenordet' : 'Visa lösenordet'); falt.losen.focus(); }
    if (vad === 'reserv') satReserv(!reserv);
    if (vad === 'kopiera-nyckel') kopiera(hemlighet, k, 'Nyckeln är kopierad');
    if (vad === 'kopiera-reserv') kopiera(reservText(), k, 'Reservkoderna är kopierade');
    if (vad === 'ladda-reserv') {
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([reservText()], { type: 'text/plain;charset=utf-8' }));
      a.download = 'legohus-crm-reservkoder.txt'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      toast('Reservkoderna är nedladdade');
    }
    if (vad === 'glomt') {
      // Prototypen har ingen e-post: "Glömt lösenordet?" nollställer kontot i den här webbläsaren (andra klicket bekräftar)
      const kk = kontoFor(falt.epost.value);
      if (!kk) { visaFel('Skriv din e-postadress först.'); falt.epost.focus(); return; }
      if (!glomtFraga) { glomtFraga = true; k.textContent = 'Klicka igen för att nollställa kontot i den här webbläsaren'; setTimeout(() => { glomtFraga = false; k.textContent = 'Glömt lösenordet?'; }, 6000); return; }
      glomtFraga = false; k.textContent = 'Glömt lösenordet?';
      await tj().aterstall(kk.roll);
      visaFel(''); falt.losen.value = ''; falt.losen.focus();
      toast('Kontot är nollställt – logga in med det tillfälliga lösenordet');
    }
  });

  satLage(demo, false);
  // Utloggad för att kontot inaktiverades (adminpanel.js skickar hit med ?inaktiv=1)
  if (q.get('inaktiv') === '1') visaFel('Ditt konto har inaktiverats – kontakta administratören.');

  // Tillbaka med bakåtknappen: visa sidan igen i stället för den urtonade
  addEventListener('pageshow', (ev) => { if (ev.persisted) location.reload(); });
})();

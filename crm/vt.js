/* Legohus CRM – sidbytena mellan hemsidan, inloggningen och CRM:et (2026-11-27, användaren: "gör att det känns smooth att backa:
   från login till hemsidan, från CRM till login och från CRM till hemsidan").
   Webbläsarens egna övergångar mellan dokument (View Transitions, @view-transition i overgang.css och logga-in.css): märket heter
   lh-logga på alla tre sidorna och glider mellan dem, resten tonar. Riktningen avgörs här: framåt = hemsidan → inloggningen → CRM:et,
   bakåt = åt andra hållet (och bakåtknappen). Typen ('fram' eller 'bak') läggs på övergången, så att CSS:en väljer rörelse.
   Säkert: övergången hoppas över vid reducerad rörelse, när fliken är dold och om den inte har startat inom 1,2 s – inga avbrutna
   övergångar som kastar fel. Laddas synkront i <head> (pagereveal måste lyssnas på före första ritningen). */
(function () {
  'use strict';
  if (!('onpagereveal' in window)) {
    // Utan övergångar mellan dokument: en enkel toning in (overgang.css, html.vt-reserv)
    document.documentElement.classList.add('vt-reserv');
    return;
  }
  var NYCKEL = 'ih-vt-fran';
  var lugn = false; try { lugn = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { /* */ }
  // Hemsidan 0, inloggningen 1, CRM:et 2
  function niva(url) {
    try { var p = new URL(url, location.href).pathname; } catch (e) { return -1; }
    if (/\/crm\/logga-in(\.html)?$/.test(p)) return 1;
    if (/\/crm\/(index(\.html)?)?$/.test(p)) return 2;
    if (/\/crm\//.test(p)) return 2;
    return 0;
  }
  var tyst = function () { /* avbrutna övergångar ska inte synas som fel i konsolen */ };
  // Alla övergångens löften fångas innan den hoppas över – annars blir 'Transition was skipped' ett ohanterat fel
  var fanga = function (vt) { [vt.ready, vt.finished, vt.updateCallbackDone].forEach(function (l) { if (l && l.then) l.then(tyst, tyst); }); };

  // Virveln (virvel.js) bär sidbytet mellan inloggningen och CRM:et själv, i samma fas på båda sidorna (som Uperformance) –
  // då ingen övergång ovanpå, annars tonar CRM:et fram genom virveln.
  var virvel = function () { return !!document.querySelector('.upl') || document.documentElement.hasAttribute('data-laddar'); };
  addEventListener('pageswap', function (e) {
    if (!e.viewTransition) return;
    fanga(e.viewTransition);
    if (virvel()) { e.viewTransition.skipTransition(); return; }
    try { sessionStorage.setItem(NYCKEL, location.href); } catch (x) { /* privat läge */ }
  });

  addEventListener('pagereveal', function (e) {
    var vt = e.viewTransition; if (!vt) return;
    fanga(vt);
    if (lugn || document.visibilityState === 'hidden' || virvel()) { vt.skipTransition(); return; }
    var fran = null, bakat = false, akt = window.navigation && navigation.activation;
    if (akt && akt.from && akt.from.url) fran = akt.from.url;
    if (!fran) { try { fran = sessionStorage.getItem(NYCKEL); } catch (x) { fran = null; } }
    if (akt && akt.navigationType === 'traverse' && akt.from && akt.entry && akt.entry.index < akt.from.index) bakat = true;
    if (fran && niva(fran) > niva(location.href)) bakat = true;
    var typ = bakat ? 'bak' : 'fram';
    try { vt.types.add(typ); } catch (x) { /* äldre webbläsare: attributet nedan räcker */ }
    var html = document.documentElement;
    html.setAttribute('data-vt', typ);
    // Märket glider hit från förra sidan – rita inte fram det en gång till
    document.querySelectorAll('[data-lh-rita]').forEach(function (x) { x.removeAttribute('data-lh-rita'); });
    var klar = function () { html.removeAttribute('data-vt'); };
    vt.finished.then(klar, klar);
    // Har övergången inte kommit igång (tung sida) hoppar vi över den i stället för att låta webbläsaren avbryta den
    var startad = false; vt.ready.then(function () { startad = true; }, tyst);
    setTimeout(function () { if (!startad) { try { vt.skipTransition(); } catch (x) { /* */ } } }, 1200);
  });

  // Tillbaka med bakåtknappen (bfcache): inget fruset eller halvt urtonat läge
  addEventListener('pageshow', function (e) {
    if (!e.persisted) return;
    var html = document.documentElement;
    html.removeAttribute('data-vt'); html.removeAttribute('data-lamnar');
    if (document.body) document.body.removeAttribute('data-lamnar');
  });
})();

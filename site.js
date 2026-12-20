/* Left-side tabs (one panel at a time, driven by the URL hash) and the EN / 한국어 switch. */
(function () {
  'use strict';
  var root = document.documentElement, body = document.body;

  /* ---- language ---- */
  function storedLang() { try { return localStorage.getItem('lang'); } catch (e) { return null; } }
  function saveLang(l) { try { localStorage.setItem('lang', l); } catch (e) { /* private mode */ } }
  var lang = storedLang() || ((navigator.language || '').toLowerCase().indexOf('ko') === 0 ? 'ko' : 'en');
  window.SITE_LANG = lang;
  var langButtons = Array.prototype.slice.call(document.querySelectorAll('.lang button'));
  function applyLang(l) {
    lang = l;
    window.SITE_LANG = l;
    root.setAttribute('lang', l);
    root.setAttribute('data-lang', l);
    langButtons.forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-lang') === l ? 'true' : 'false'); });
    setTitle(current);
    if (window.KernelMap) window.KernelMap.setLang(l);
    if (window.F2fsMap) window.F2fsMap.setLang(l);
  }
  langButtons.forEach(function (b) {
    b.addEventListener('click', function () { saveLang(b.getAttribute('data-lang')); applyLang(b.getAttribute('data-lang')); });
  });

  /* ---- tabs ---- */
  var panels = Array.prototype.slice.call(document.querySelectorAll('.panel'));
  var links = Array.prototype.slice.call(document.querySelectorAll('.tabs a'));
  var ids = panels.map(function (p) { return p.id; });
  var current = 'home';
  body.classList.add('js-tabs');

  function setTitle(id) {
    var a = document.querySelector('.tabs a[data-tab="' + id + '"]');
    var name = a ? a.getAttribute('data-title-' + lang) : '';
    document.title = id === 'home' || !name ? 'Jaegeuk Kim' : name + ' · Jaegeuk Kim';
  }
  function show(id, focus) {
    var toNotes = id === 'notes';            /* the Notes tab moved into the Kernel map */
    if (toNotes) id = 'map';
    if (ids.indexOf(id) < 0) id = 'home';
    current = id;
    panels.forEach(function (p) { p.hidden = p.id !== id; });
    links.forEach(function (a) {
      if (a.getAttribute('data-tab') === id) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    body.setAttribute('data-tab', id);
    setTitle(id);
    if (focus) {
      var h = document.getElementById(id).querySelector('h1, h2');
      if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
      window.scrollTo(0, 0);
    }
    if (toNotes) {
      var row = document.querySelector('.map-notes');
      if (row) setTimeout(function () { row.scrollIntoView({ block: 'start' }); }, 0);
    }
  }
  window.addEventListener('hashchange', function () { show(location.hash.slice(1), true); });
  show(location.hash.slice(1), false);
  applyLang(lang);
})();

/* Left-side tabs: one panel at a time, driven by the URL hash. */
(function () {
  'use strict';
  var body = document.body;
  var panels = Array.prototype.slice.call(document.querySelectorAll('.panel'));
  var links = Array.prototype.slice.call(document.querySelectorAll('.tabs a'));
  var ids = panels.map(function (p) { return p.id; });
  body.classList.add('js-tabs');

  function show(id, focus) {
    if (ids.indexOf(id) < 0) id = 'home';
    panels.forEach(function (p) { p.hidden = p.id !== id; });
    links.forEach(function (a) {
      if (a.getAttribute('data-tab') === id) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    body.setAttribute('data-tab', id);
    document.title = id === 'home' ? 'Jaegeuk Kim' : document.querySelector('[data-tab="' + id + '"] span').textContent + ' · Jaegeuk Kim';
    if (focus) {
      var h = document.getElementById(id).querySelector('h1, h2');
      if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
      window.scrollTo(0, 0);
    }
  }
  window.addEventListener('hashchange', function () { show(location.hash.slice(1), true); });
  show(location.hash.slice(1), false);
})();

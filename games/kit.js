/* What the smaller games and the list share: language, sound button, gamepad and install. Needs pad.js and blocks/sound.js. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var lang; try { lang = localStorage.getItem('lang'); } catch (e) { /* storage off */ }
  if (lang !== 'ko' && lang !== 'en') lang = (navigator.language || '').toLowerCase().indexOf('ko') === 0 ? 'ko' : 'en';
  document.documentElement.lang = lang;
  var COMMON = {
    ko: { games: '게임', sound: '소리', install: '앱으로 설치', ios: 'Safari의 공유 버튼을 누르고 "홈 화면에 추가"를 고르세요.', mac: '메뉴 막대에서 파일 → "Dock에 추가"를 고르세요.', any: '주소창 오른쪽의 설치 아이콘이나 브라우저 메뉴의 "앱 설치"를 누르세요. Chrome이나 Edge에서 됩니다.' },
    en: { games: 'Games', sound: 'Sound', install: 'Install as an app', ios: 'Tap Share in Safari, then "Add to Home Screen".', mac: 'In the menu bar choose File → "Add to Dock".', any: 'Use the install icon in the address bar or "Install app" in the browser menu. Works in Chrome and Edge.' }
  };
  var K = window.Kit = { lang: lang, app: navigator.standalone === true || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches, calm: matchMedia('(prefers-reduced-motion: reduce)') };
  K.words = function (T) {
    var all = Object.assign({}, COMMON[lang], T[lang]);
    K.t = function (k) { return all[k]; };
    Array.prototype.forEach.call(document.querySelectorAll('[data-t]'), function (e) { e.textContent = K.t(e.getAttribute('data-t')); });
    Array.prototype.forEach.call(document.querySelectorAll('[data-l]'), function (e) { e.setAttribute('aria-label', K.t(e.getAttribute('data-l'))); });
    return K.t;
  };
  K.get = function (k) { try { return +localStorage.getItem(k) || 0; } catch (e) { return 0; } };
  K.put = function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage off */ } };
  K.click = function (id, f) { $(id).addEventListener('click', function () { this.blur(); Sound.wake(); f(); }); };
  K.sound = function () {
    function paint() { $('sound').innerHTML = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 19V5L7.5 9.5z"/>' + (Sound.on() ? '<path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>' : '<path d="M16 9.5l5 5M21 9.5l-5 5"/>') + '</svg>'; $('sound').setAttribute('aria-pressed', Sound.on()); }
    K.click('sound', function () { Sound.toggle(); paint(); }); paint();
    document.addEventListener('pointerdown', Sound.wake);
  };
  /* press(action) on every new press; returns what is held and how far the stick leans (-1 to 1). Pads nobody set up use the usual buttons. */
  var prev = {};
  K.pads = function (press) {
    var out = { left: false, right: false, x: 0 }, now = {};
    Pads.each(function (p, h) {
      now[p.index] = h; out.left = out.left || h.left; out.right = out.right || h.right;
      if (Math.abs(p.axes[0] || 0) > 0.15) out.x = p.axes[0];
      for (var k in h) if (h[k] && !(prev[p.index] && prev[p.index][k])) press(k);
    });
    prev = now; return out;
  };
  /* for board games: the same plus "up", and held directions repeat */
  var wasUp = false, rep = {};
  K.steer = function (press, now) {
    K.pads(press);
    var dirs = { up: false };
    Pads.each(function (p, h) { dirs.left = dirs.left || h.left; dirs.right = dirs.right || h.right; dirs.down = dirs.down || h.down; dirs.up = dirs.up || (p.axes[1] || 0) < -0.5 || (Pads.standard(p) && Pads.isDown(p, 12)); });
    if (dirs.up && !wasUp) press('up'); wasUp = dirs.up;
    ['left', 'right', 'up', 'down'].forEach(function (d) { if (!dirs[d]) rep[d] = now + 320; else if (now > rep[d]) { rep[d] = now + 90; press(d); } });
  };
  K.install = function (button, say) {
    var offer = null, b = $(button), s = $(say);
    b.hidden = K.app;
    window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); offer = e; s.textContent = ''; });
    window.addEventListener('appinstalled', function () { b.hidden = true; s.textContent = ''; });
    K.click(button, function () {
      if (offer) { offer.prompt(); offer = null; return; }
      var ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      s.textContent = s.textContent ? '' : K.t(ios ? 'ios' : /Macintosh/.test(ua) && /Safari/.test(ua) && !/Chrom|Edg|Firefox/.test(ua) ? 'mac' : 'any');
    });
  };
  /* time of day outside, as one of the harbour's six skies */
  K.sky = function () { var h = new Date().getHours(); return h < 5 ? 6 : h < 8 ? 1 : h < 14 ? 2 : h < 17 ? 3 : h < 19 ? 4 : h < 21 ? 5 : 6; };
  if ('serviceWorker' in navigator) navigator.serviceWorker.register(document.currentScript.src.replace(/kit\.js.*/, 'sw.js'), { updateViaCache: 'none' }).catch(function () {});
})();

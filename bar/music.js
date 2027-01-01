// Oh Bar music, started from the tabs: YouTube (your own playlist, or a long jazz bar mix) and,
// when YouTube will not play, the built-in lounge music of lounge.js. The player stays visible,
// as YouTube requires: in the page's header, or in the corner while the LED sign is on.
window.OHMUSIC = function (box, t, changed) {
  'use strict';
  var MIXES = ['TVGspGbxvlo', 'VTVC4weBFUA', 'zGcahwgQWiY'];
  var set = { vol: 60, src: 'yt', link: '' }, on = false, using = '';
  try {
    var old = JSON.parse(localStorage.getItem('ohbar-music')) || JSON.parse(localStorage.getItem('ohbar-led')) || {};
    ['vol', 'src', 'link'].forEach(function (k) { if (old[k] != null) set[k] = old[k]; });
  } catch (e) { /* storage off */ }
  function save() { try { localStorage.setItem('ohbar-music', JSON.stringify(set)); } catch (e) { /* storage off */ } }

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function button(cls, fn) { var b = el('button', cls); b.type = 'button'; b.onclick = fn; return b; }
  var screen = el('div', 'm-screen'), spot = el('div'), ui = el('div', 'm-ui'), msg = el('p', 'm-msg'), form = el('form');
  var vol = el('input'), volT = el('label'), link = el('input'), go = el('button');
  var srcYt = button('', function () { set.src = 'yt'; play(); }), srcBand = button('', function () { set.src = 'band'; play(); });
  screen.appendChild(spot); msg.setAttribute('role', 'status');
  vol.type = 'range'; vol.min = 5; vol.max = 100; vol.step = 5; vol.value = set.vol; volT.appendChild(el('span')); volT.appendChild(vol);
  link.type = 'text'; link.value = set.link; link.autocomplete = 'off'; link.spellcheck = false; link.setAttribute('autocapitalize', 'none'); go.type = 'submit';
  form.appendChild(link); form.appendChild(go);
  var srcs = el('div', 'm-src'); srcs.appendChild(srcYt); srcs.appendChild(srcBand);
  [srcs, volT, form, msg].forEach(function (x) { ui.appendChild(x); });
  box.appendChild(screen); box.appendChild(ui);

  /* -- built-in lounge music -- */
  var ctx = null, out = null, band = null, next = 0, off = 0;
  function ahead() {                          /* always keep a few bars written, so it never stops */
    if (!ctx || ctx.state !== 'running' || using !== 'band') return;
    if (next < ctx.currentTime) next = ctx.currentTime + 0.15;
    while (next < ctx.currentTime + 5) { band.bar(next); next += band.length; }
  }
  function level(v) { out.gain.cancelScheduledValues(ctx.currentTime); out.gain.setTargetAtTime(v, ctx.currentTime, 0.4); }
  function bandOn() {
    var A = window.AudioContext || window.webkitAudioContext;
    if (!A) return;
    if (!ctx) { ctx = new A(); out = ctx.createGain(); out.gain.value = 0; out.connect(ctx.destination); band = window.LOUNGE(ctx, out); setInterval(ahead, 700); ctx.onstatechange = ahead; }
    clearTimeout(off); ctx.resume().catch(function () {});
    level(Math.pow((+set.vol || 60) / 100, 2) * 1.6); ahead();
  }
  function bandOff() { if (ctx) { level(0); clearTimeout(off); off = setTimeout(function () { ctx.suspend(); }, 1500); } }

  /* -- YouTube -- */
  var yt = null, up = false, loading = false, now = '', mix = 0;
  function parse(s) {
    s = (s || '').trim();
    if (!/^(https?:\/\/)?((www|m|music)\.)?(youtube\.com|youtu\.be)\//i.test(s)) return null;
    var list = (/[?&]list=([\w-]+)/.exec(s) || [])[1], v = (/(?:[?&]v=|youtu\.be\/|\/(?:shorts|live|embed)\/)([\w-]{11})/.exec(s) || [])[1];
    return list || v ? { list: list, v: v } : null;
  }
  function load() {
    var mine = parse(set.link), key = mine ? set.link : 'mix' + mix;
    yt.setVolume(+set.vol || 60);
    if (now === key) { yt.playVideo(); return; }
    now = key;
    if (mine && mine.list) yt.loadPlaylist({ listType: 'playlist', list: mine.list });
    else yt.loadVideoById(mine ? mine.v : MIXES[mix]);
  }
  function giveUp() { if (!on || using !== 'yt') return; say('mNoYt'); using = 'band'; show(); bandOn(); }
  function fail() {
    now = '';
    if (parse(set.link)) { say('mBadList'); set.link = ''; save(); load(); return; }      /* private, or not allowed outside YouTube */
    if (++mix < MIXES.length) { load(); return; }
    mix = 0; giveUp();
  }
  function ytOn() {
    if (up) { load(); return; }
    if (loading) return;
    loading = true;
    var late = setTimeout(function () { if (!up) { loading = false; giveUp(); } }, 12000);
    function make() {
      yt = new YT.Player(spot, { width: '100%', height: '100%', playerVars: { playsinline: 1, rel: 0 }, events: {
        onReady: function () {
          clearTimeout(late); up = true; loading = false;
          if (!on || set.src !== 'yt') return;
          using = 'yt'; bandOff(); say(''); show(); load();
        },
        onStateChange: function (e) {
          if (e.data === 1 && (!on || using !== 'yt')) yt.pauseVideo();
          if (e.data !== 0) return;             /* never stop: a single video starts over, a list goes round */
          var l = yt.getPlaylist && yt.getPlaylist();
          if (l && l.length > 1) yt.playVideoAt((yt.getPlaylistIndex() + 1) % l.length); else { yt.seekTo(0, true); yt.playVideo(); }
        },
        onError: function () { var l = yt.getPlaylist && yt.getPlaylist(); if (l && l.length > 1 && yt.getPlaylistIndex() < l.length - 1) yt.nextVideo(); else fail(); }
      } });
    }
    if (window.YT && YT.Player) { make(); return; }
    window.onYouTubeIframeAPIReady = make;
    var s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = function () { clearTimeout(late); loading = false; s.remove(); giveUp(); };
    document.head.appendChild(s);
  }

  var said = '';
  function say(k) { said = k; msg.textContent = k ? t(k) : ''; }
  function show() {
    box.hidden = !on; screen.hidden = using !== 'yt';
    srcYt.setAttribute('aria-pressed', set.src === 'yt' ? 'true' : 'false'); srcBand.setAttribute('aria-pressed', set.src === 'band' ? 'true' : 'false');
    changed();
  }
  function play() {
    on = true; save(); say('');
    using = set.src === 'band' ? 'band' : 'yt'; show();
    if (using === 'yt') { bandOff(); ytOn(); } else { if (up) yt.pauseVideo(); bandOn(); }
  }
  function stop() { on = false; if (up) yt.pauseVideo(); bandOff(); show(); }
  vol.oninput = function () { set.vol = +vol.value; save(); if (using === 'yt') { if (up) yt.setVolume(set.vol); } else if (on) bandOn(); };
  form.onsubmit = function (e) {
    e.preventDefault();
    if (link.value.trim() && !parse(link.value)) { say('mNotLink'); return; }
    set.link = link.value.trim(); set.src = 'yt'; link.blur(); play();
  };
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible' && on && using === 'band') bandOn(); });
  function words() {
    srcYt.textContent = t('mYt'); srcBand.textContent = t('mBand'); volT.firstChild.textContent = t('mVol'); go.textContent = t('mGo');
    link.placeholder = t('mLink'); link.setAttribute('aria-label', t('mLink')); if (said) say(said);
  }
  box.hidden = true; words();
  return { play: play, stop: stop, words: words, on: function () { return on; }, video: function () { return on && using === 'yt'; } };
};

// Oh Bar music, started from the tabs: YouTube (your own playlist, or a long jazz bar mix) and,
// when YouTube will not play, the built-in lounge music of lounge.js. The player stays visible,
// as YouTube requires: in the page's header, or in the corner while the LED sign is on.
window.OHMUSIC = function (box, t, changed) {
  'use strict';
  var MIXES = ['TVGspGbxvlo', 'VTVC4weBFUA', 'zGcahwgQWiY'];
  var set = { vol: 60, src: 'yt', link: '', ids: null, fold: false }, on = false, using = '';
  try {
    var old = JSON.parse(localStorage.getItem('ohbar-music')) || JSON.parse(localStorage.getItem('ohbar-led')) || {};
    ['vol', 'src', 'link', 'ids', 'fold'].forEach(function (k) { if (old[k] != null) set[k] = old[k]; });
  } catch (e) { /* storage off */ }
  if (!Array.isArray(set.ids) || !set.ids.length) set.ids = null;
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
  /* what is on, and the next one */
  var nowRow = el('div', 'm-now'), nowText = el('span'), skip = button('', function () { if (up && using === 'yt') { var l = yt.getPlaylist && yt.getPlaylist(); if (l && l.length > 1) yt.playVideoAt((yt.getPlaylistIndex() + 1) % l.length); else { mix = (mix + 1) % MIXES.length; now = ''; load(); } } });
  var foldB = button('', function () { set.fold = !set.fold; save(); fold(); });
  nowRow.appendChild(nowText); nowRow.appendChild(skip); nowRow.appendChild(foldB);
  /* folded: one line, and the player at YouTube's smallest allowed size in the corner */
  function fold() { box.classList.toggle('m-folded', set.fold); foldB.textContent = t(set.fold ? 'mOpen' : 'mFold'); foldB.setAttribute('aria-expanded', set.fold ? 'false' : 'true'); }
  /* search results, and where the key goes */
  var found = el('div', 'm-found'), kinds = el('div', 'm-src'), rows = el('ul'), kind = 'video', asked = '';
  var kV = button('', function () { kind = 'video'; search(asked); }), kL = button('', function () { kind = 'playlist'; search(asked); }), shut = button('m-shut', function () { found.hidden = true; });
  kinds.appendChild(kV); kinds.appendChild(kL); kinds.appendChild(shut); found.appendChild(kinds); found.appendChild(rows); found.hidden = true;
  var keyBox = el('form', 'm-key'), keyText = el('p'), keyIn = el('input'), keyGo = el('button'), outside = el('a');
  keyIn.type = 'password'; keyIn.autocomplete = 'off'; keyIn.id = 'm-key'; keyGo.type = 'submit'; outside.target = '_blank'; outside.rel = 'noopener';
  var keyRow = el('div', 'm-row'); keyRow.appendChild(keyIn); keyRow.appendChild(keyGo);
  keyBox.appendChild(keyText); keyBox.appendChild(keyRow); keyBox.appendChild(outside); keyBox.hidden = true;
  var srcs = el('div', 'm-src'); srcs.appendChild(srcYt); srcs.appendChild(srcBand);
  [srcs, volT, form, msg, keyBox, found].forEach(function (x) { ui.appendChild(x); });
  box.appendChild(nowRow); box.appendChild(screen); box.appendChild(ui);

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
    var mine = parse(set.link), key = mine ? set.link : set.ids ? set.ids.join() : 'mix' + mix;
    yt.setVolume(+set.vol || 60);
    if (now === key) { yt.playVideo(); return; }
    now = key;
    if (mine && mine.list) yt.loadPlaylist({ listType: 'playlist', list: mine.list });
    else if (!mine && set.ids) yt.loadPlaylist(set.ids, 0);
    else yt.loadVideoById(mine ? mine.v : MIXES[mix]);
  }
  function giveUp() { if (!on || using !== 'yt') return; say('mNoYt'); using = 'band'; show(); bandOn(); }
  function fail() {
    now = '';
    if (parse(set.link) || set.ids) { say('mBadList'); set.link = ''; set.ids = null; save(); load(); return; }      /* private, or not allowed outside YouTube */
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
          if (e.data === 1) { var d = yt.getVideoData && yt.getVideoData(); title = d && d.title || ''; nowShow(); }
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

  var said = '', title = '';
  function nowShow() { nowText.textContent = using === 'yt' ? title || t('mYt') : t('mBand'); skip.hidden = using !== 'yt'; }
  function say(k) { said = k; msg.textContent = k ? t(k) : ''; }
  function show() {
    box.hidden = !on; screen.hidden = using !== 'yt'; nowShow();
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
    var v = link.value.trim();
    link.blur();
    if (v && !parse(v)) {
      if (/^https?:\/\//i.test(v)) { say('mNotLink'); return; }
      search(v); return;
    }
    set.link = v; set.ids = null; set.src = 'yt'; found.hidden = true; play();
  };

  /* -- YouTube search, with the same key as the karaoke page; it stays on this device -- */
  var KEY = 'karaoke-yt-key', API = 'https://www.googleapis.com/youtube/v3/', seq = 0;
  function getKey() { try { var k = localStorage.getItem(KEY) || ''; try { k = JSON.parse(k); } catch (e) { /* plain text */ } return typeof k === 'string' ? k : ''; } catch (e) { return ''; } }
  function plain(s) { var x = document.createElement('textarea'); x.innerHTML = s || ''; return x.value; }      /* titles arrive with &amp; and the like; never used as HTML */
  function clock(iso) {
    var m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso || ''); if (!m) return '';
    var h = (+m[1] || 0) * 24 + (+m[2] || 0), mi = +m[3] || 0, s = +m[4] || 0;
    if (!h && !mi && !s) return 'LIVE';
    return (h ? h + ':' + ('0' + mi).slice(-2) : mi) + ':' + ('0' + s).slice(-2);
  }
  function get(path) {
    return fetch(API + path + '&key=' + encodeURIComponent(getKey())).then(function (r) { return r.json(); }).then(function (j) {
      if (j.error) throw j.error;
      return j;
    });
  }
  function askKey() { keyBox.hidden = false; outside.href = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(asked); }
  function search(q) {
    asked = q; say(''); rows.textContent = '';
    kV.setAttribute('aria-pressed', kind === 'video' ? 'true' : 'false'); kL.setAttribute('aria-pressed', kind === 'playlist' ? 'true' : 'false');
    if (!getKey()) { found.hidden = true; askKey(); return; }
    keyBox.hidden = true; found.hidden = false;
    var me = ++seq; say('mBusy');
    get('search?part=snippet&maxResults=20&type=' + kind + (kind === 'video' ? '&videoEmbeddable=true&videoSyndicated=true' : '') + '&q=' + encodeURIComponent(q)).then(function (j) {
      var l = (j.items || []).filter(function (x) { return x.id && (x.id.videoId || x.id.playlistId); }).map(function (x) {
        var th = x.snippet.thumbnails || {};
        return { id: x.id.videoId || x.id.playlistId, title: plain(x.snippet.title), by: plain(x.snippet.channelTitle), pic: (th.medium || th.default || {}).url || '', time: '' };
      });
      if (me !== seq) return;
      say(l.length ? '' : 'mNone'); list(l);
      if (kind !== 'video' || !l.length) return;
      return get('videos?part=contentDetails&id=' + l.map(function (x) { return x.id; }).join(',')).then(function (v) {
        if (me !== seq) return;
        (v.items || []).forEach(function (x) { l.forEach(function (y) { if (y.id === x.id) y.time = clock(x.contentDetails.duration); }); });
        list(l);
      }, function () { /* lengths are a nicety */ });
    }).catch(function (e) {
      if (me !== seq) return;
      var r = e && e.errors && e.errors[0] && e.errors[0].reason || '', bad = e && (e.code === 400 || e.code === 403);
      say(/quota|rateLimit/i.test(r) ? 'mQuota' : bad ? 'mBadKey' : 'mNet');
      if (bad && !/quota|rateLimit/i.test(r)) askKey();
    });
  }
  function list(l) {
    rows.textContent = '';
    l.forEach(function (x, i) {
      var b = button('m-hit', function () {
        if (kind === 'playlist') { set.link = 'https://www.youtube.com/playlist?list=' + x.id; set.ids = null; }
        else { set.link = ''; set.ids = l.slice(i).concat(l.slice(0, i)).map(function (y) { return y.id; }); }      /* this one, then the rest of the list, round and round */
        set.src = 'yt'; now = ''; found.hidden = true; play();
        box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      });
      var img = el('img'), txt = el('span', 'm-txt');
      img.src = /^https:\/\/[a-z0-9.]+\.(ytimg|ggpht|googleusercontent)\.com\//.test(x.pic) ? x.pic : ''; img.alt = ''; img.loading = 'lazy';
      txt.appendChild(el('b', '', x.title)); txt.appendChild(el('small', '', x.by + (x.time ? ' · ' + x.time : '')));
      b.appendChild(img); b.appendChild(txt);
      var li = el('li'); li.appendChild(b); rows.appendChild(li);
    });
  }
  keyBox.onsubmit = function (e) {
    e.preventDefault();
    var k = keyIn.value.trim(); if (!k) return;
    try { localStorage.setItem(KEY, JSON.stringify(k)); } catch (x) { /* storage off */ }
    keyIn.value = ''; if (asked) search(asked); else keyBox.hidden = true;
  };
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible' && on && using === 'band') bandOn(); });
  function words() {
    srcYt.textContent = t('mYt'); srcBand.textContent = t('mBand'); volT.firstChild.textContent = t('mVol'); go.textContent = t('mGo');
    link.placeholder = t('mLink'); link.setAttribute('aria-label', t('mLink')); if (said) say(said);
    fold(); nowShow(); skip.textContent = t('mSkip'); kV.textContent = t('mSongs'); kL.textContent = t('mLists'); shut.textContent = t('close');
    keyText.textContent = t('mKey'); keyIn.placeholder = t('mKeyIn'); keyIn.setAttribute('aria-label', t('mKeyIn')); keyGo.textContent = t('save'); outside.textContent = t('mOutside');
  }
  box.hidden = true; words();
  return { play: play, stop: stop, words: words, on: function () { return on; }, video: function () { return on && using === 'yt'; } };
};

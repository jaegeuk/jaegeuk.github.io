// Song practice page: chord-progression player (count-in, click, chord strums,
// current/next chord display), chord cards, and a step checklist.
// Song data comes from window.SONG, set inline by the song page.
(function () {
  'use strict';
  var S = window.SONG;
  if (!S) return;
  var A = window.guitarAudio;
  var LOW_TO_HIGH = [40, 45, 50, 55, 59, 64];

  function h(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function load(k, f) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? f : v; } catch (e) { return f; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage off */ } }

  var opt = { voicing: 'power', section: S.defaultSection, bpm: 70, beats: 4, click: true, chord: true, loop: true };

  function voicing(sym) { return S.voicings[opt.voicing][sym]; }
  function bars() {
    var sec = S.sections.filter(function (x) { return x.id === opt.section; })[0];
    var out = [];
    (sec.parts || [sec.id]).forEach(function (pid) {
      var p = S.sections.filter(function (x) { return x.id === pid; })[0];
      for (var r = 0; r < (p.repeat || 1); r++) p.chords.forEach(function (c) { out.push({ c: c, part: p.name }); });
    });
    return out;
  }

  /* ---------- chord cards ---------- */
  function renderCards() {
    ['power', 'open'].forEach(function (v) {
      var box = document.getElementById('cards-' + v);
      if (!box || !window.guitarChordCard) return;
      box.innerHTML = '';
      S.order.forEach(function (sym) { box.appendChild(window.guitarChordCard(S.voicings[v][sym])); });
    });
  }

  /* ---------- player ---------- */
  var ui = {};
  var play = null; // { list, idx, beat, nextT, timer }

  function drawStrip(list) {
    ui.strip.innerHTML = '';
    var lastPart = null;
    list.forEach(function (b, i) {
      if (b.part !== lastPart) { ui.strip.appendChild(h('span', 'sp-part', b.part)); lastPart = b.part; }
      var c = h('span', 'sp-bar', b.c);
      c.dataset.i = i;
      ui.strip.appendChild(c);
    });
  }
  function show(i, list) {
    var b = list[i], n = list[(i + 1) % list.length];
    var v = voicing(b.c);
    ui.now.textContent = b.c;
    ui.nowSub.textContent = v.n + (opt.voicing === 'open' ? ' (카포 4)' : '') + ' · ' + b.part;
    ui.next.textContent = (i + 1 < list.length || opt.loop) ? '다음 ' + n.c : '끝';
    ui.dia.innerHTML = '';
    if (window.guitarChordSvg) ui.dia.appendChild(window.guitarChordSvg(v));
    ui.strip.querySelectorAll('.sp-bar').forEach(function (e) { e.classList.toggle('on', +e.dataset.i === i); });
  }
  function beatDots(beat, count) {
    ui.dots.querySelectorAll('span').forEach(function (s, k) {
      s.className = k === beat ? (count ? 'on count' : 'on' + (k === 0 ? ' accent' : '')) : '';
    });
  }
  function click(t, accent) {
    var c = A.ctx(), o = c.createOscillator(), g = c.createGain();
    o.frequency.value = accent ? 1600 : 1000;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(accent ? 0.45 : 0.28, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    o.connect(g); g.connect(A.out());
    o.start(t); o.stop(t + 0.06);
  }
  function strumAt(t, sym) {
    var v = voicing(sym), now = A.ctx().currentTime, k = 0;
    v.f.forEach(function (f, i) {
      if (f < 0) return;
      window.guitarPluck(LOW_TO_HIGH[i] + f + (v.capo || 0), Math.max(0, t - now) + k * 0.025, 0.38);
      k++;
    });
  }
  function at(t, fn) { setTimeout(fn, Math.max(0, (t - A.ctx().currentTime) * 1000)); }

  function schedule() {
    var c = A.ctx(), spb = 60 / opt.bpm;
    while (play && play.nextT < c.currentTime + 0.12) {
      var t = play.nextT;
      var play0 = play.list[0].c;
      if (play.count > 0) { // count-in
        var cb = opt.beats - play.count;
        click(t, cb === 0);
        (function (b) { at(t, function () { beatDots(b, true); ui.now.textContent = String(b + 1); ui.nowSub.textContent = '카운트'; ui.next.textContent = '첫 코드 ' + play0; }); })(cb);
        play.count--;
      } else {
        if (play.idx >= play.list.length) {
          if (!opt.loop) { var endT = t; at(endT, stop); play.nextT = Infinity; break; }
          play.idx = 0;
        }
        var b = play.beat, i = play.idx, sym = play.list[i].c;
        if (opt.click) click(t, b === 0);
        if (b === 0 && opt.chord) strumAt(t, sym);
        (function (b, i, list) { at(t, function () { if (b === 0) show(i, list); beatDots(b, false); }); })(b, i, play.list);
        play.beat++;
        if (play.beat >= opt.beats) { play.beat = 0; play.idx++; }
      }
      play.nextT += spb;
    }
  }
  function start() {
    if (!A || !A.ctx()) return;
    stop();
    var list = bars();
    drawStrip(list);
    show(0, list);
    ui.next.textContent = '첫 코드 ' + list[0].c;
    play = { list: list, idx: 0, beat: 0, count: opt.beats, nextT: A.ctx().currentTime + 0.1 };
    play.timer = setInterval(schedule, 25);
    schedule();
    ui.toggle.textContent = '■ 정지'; ui.toggle.setAttribute('aria-pressed', 'true');
  }
  function stop() {
    if (play) clearInterval(play.timer);
    play = null;
    if (ui.toggle) { ui.toggle.textContent = '▶ 시작'; ui.toggle.setAttribute('aria-pressed', 'false'); }
    if (ui.dots) beatDots(-1);
  }
  function restartIfPlaying() { if (play) start(); else { var l = bars(); drawStrip(l); show(0, l); } }

  function buildPlayer() {
    var root = document.getElementById('player');
    if (!root) return;

    var secs = h('div', 'roots'); secs.setAttribute('role', 'group'); secs.setAttribute('aria-label', '구간');
    S.sections.forEach(function (sec) {
      if (sec.hidden) return;
      var b = h('button', null, sec.name); b.type = 'button';
      b.setAttribute('aria-pressed', sec.id === opt.section ? 'true' : 'false');
      b.onclick = function () {
        opt.section = sec.id;
        secs.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        restartIfPlaying();
      };
      secs.appendChild(b);
    });
    root.appendChild(secs);

    var ctl = h('div', 'metro');
    ui.toggle = h('button', null, '▶ 시작'); ui.toggle.type = 'button'; ui.toggle.setAttribute('aria-pressed', 'false');
    ui.toggle.onclick = function () { play ? stop() : start(); };
    var bpmEl = h('span', 'bpm', String(opt.bpm));
    var range = h('input'); range.type = 'range'; range.min = 50; range.max = 135; range.value = opt.bpm; range.setAttribute('aria-label', 'BPM');
    function setBpm(v) { opt.bpm = Math.max(50, Math.min(135, v)); range.value = opt.bpm; bpmEl.textContent = opt.bpm; }
    range.oninput = function () { setBpm(+range.value); };
    ctl.appendChild(ui.toggle); ctl.appendChild(bpmEl); ctl.appendChild(h('span', 'h-muted', 'BPM')); ctl.appendChild(range);
    [70, 90, 110, S.bpm].forEach(function (v) {
      var b = h('button', null, v === S.bpm ? v + ' 원곡' : String(v)); b.type = 'button';
      b.onclick = function () { setBpm(v); };
      ctl.appendChild(b);
    });
    root.appendChild(ctl);

    var opts = h('div', 'controls sp-opts');
    function sel(label, choices, key, cb) {
      var l = h('label', null, label + ' ');
      var s = h('select');
      choices.forEach(function (c) { var o = h('option', null, c[1]); o.value = c[0]; if (String(opt[key]) === String(c[0])) o.selected = true; s.appendChild(o); });
      s.onchange = function () { opt[key] = typeof opt[key] === 'number' ? +s.value : (s.value === 'true' ? true : s.value === 'false' ? false : s.value); if (cb) cb(); };
      l.appendChild(s); opts.appendChild(l);
    }
    sel('코드', [['power', '파워 코드 (일렉)'], ['open', '오픈 코드 (카포 4)']], 'voicing', restartIfPlaying);
    sel('코드 길이', [[4, '1마디 (4박)'], [2, '반 마디 (2박)']], 'beats', restartIfPlaying);
    sel('클릭', [[true, '켜기'], [false, '끄기']], 'click');
    sel('코드 소리', [[true, '마디 첫 박에'], [false, '끄기 (내가 침)']], 'chord');
    sel('반복', [[true, '계속'], [false, '한 번']], 'loop');
    root.appendChild(opts);

    var stage = h('div', 'sp-stage');
    var left = h('div', 'sp-now-wrap');
    ui.now = h('div', 'sp-now', '–');
    ui.nowSub = h('div', 'sp-now-sub', '시작을 누르면 4박 카운트 후 시작');
    ui.next = h('div', 'sp-next', '');
    ui.dots = h('div', 'beats');
    for (var k = 0; k < 4; k++) ui.dots.appendChild(h('span'));
    left.appendChild(ui.now); left.appendChild(ui.nowSub); left.appendChild(ui.next); left.appendChild(ui.dots);
    ui.dia = h('div', 'sp-dia');
    stage.appendChild(left); stage.appendChild(ui.dia);
    root.appendChild(stage);

    ui.strip = h('div', 'sp-strip');
    root.appendChild(ui.strip);

    var l0 = bars(); drawStrip(l0); show(0, l0);
    ui.now.textContent = '–'; ui.nowSub.textContent = '시작을 누르면 4박 카운트 후 시작';
    ui.strip.querySelectorAll('.sp-bar').forEach(function (e) { e.classList.remove('on'); });

    // let practice steps set the player
    window.songPlayer = {
      set: function (o) {
        if (o.section) { opt.section = o.section; secs.querySelectorAll('button').forEach(function (x, j) { x.setAttribute('aria-pressed', S.sections.filter(function (s) { return !s.hidden; })[j].id === o.section ? 'true' : 'false'); }); }
        if (o.bpm) setBpm(o.bpm);
        start();
        document.getElementById('play').scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    };
  }

  /* ---------- practice steps ---------- */
  function buildSteps() {
    var box = document.getElementById('steps');
    if (!box) return;
    var key = 'song-' + S.id + '-v1';
    var st = load(key, {});
    var ol = h('ol', 'd-blocks');
    S.steps.forEach(function (s, i) {
      var li = h('li', 'd-block' + (st[i] ? ' checked' : ''));
      var top = h('div', 'd-top');
      var cb = h('input'); cb.type = 'checkbox'; cb.checked = !!st[i];
      cb.onchange = function () { if (cb.checked) st[i] = new Date().toISOString().slice(0, 10); else delete st[i]; save(key, st); li.classList.toggle('checked', cb.checked); };
      top.appendChild(cb);
      top.appendChild(h('span', 'd-time', (i + 1) + '단계'));
      top.appendChild(h('span', 'd-name', s.t));
      if (s.play) {
        var tools = h('span', 'd-tools');
        var b = h('button', 'd-bpm', '▶ ' + s.play.label); b.type = 'button';
        b.onclick = function () { if (window.songPlayer) window.songPlayer.set(s.play); };
        tools.appendChild(b); top.appendChild(tools);
      }
      li.appendChild(top);
      li.appendChild(h('p', 'd-how', s.d));
      li.appendChild(h('p', 'd-how sp-pass', '통과: ' + s.g));
      ol.appendChild(li);
    });
    box.appendChild(ol);
  }

  renderCards();
  buildPlayer();
  buildSteps();
})();

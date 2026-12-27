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

  var opt = { voicing: 'power', section: S.defaultSection, bpm: 70, beats: 4, band: true, guide: false, click: false, chord: false, loop: true };

  // which fretboard position the tab (and power-chord sounds) use; remembered per song
  var TABV_KEY = 'song-' + S.id + '-tabv';
  opt.tabv = load(TABV_KEY, 'power');
  if (!S.voicings[opt.tabv]) opt.tabv = 'power';
  function tv(sym) { return (S.voicings[opt.tabv] || S.voicings.power)[sym] || S.voicings.power[sym]; }
  function voicing(sym) { return opt.voicing === 'open' ? S.voicings.open[sym] : tv(sym); }
  var tabvListeners = [], tabvPickers = [];
  function setTabv(v) {
    opt.tabv = v; save(TABV_KEY, v);
    tabvPickers.forEach(function (p) { p.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.v === v ? 'true' : 'false'); }); });
    tabvListeners.forEach(function (f) { f(); });
  }
  function tabvPicker() {
    var box = h('div', 'roots tabv');
    box.appendChild(h('span', 'tabv-lab', '포지션'));
    (S.tabPositions || [['power', '기본']]).forEach(function (x) {
      var b = h('button', null, x[1]); b.type = 'button'; b.dataset.v = x[0];
      if (x[2]) b.title = x[2];
      b.setAttribute('aria-pressed', x[0] === opt.tabv ? 'true' : 'false');
      b.onclick = function () { setTabv(x[0]); };
      box.appendChild(b);
    });
    tabvPickers.push(box);
    return box;
  }
  function bars() {
    var sec = S.sections.filter(function (x) { return x.id === opt.section; })[0];
    var out = [];
    (sec.parts || [sec.id]).forEach(function (pid) {
      var p = S.sections.filter(function (x) { return x.id === pid; })[0];
      for (var r = 0; r < (p.repeat || 1); r++) p.chords.forEach(function (c) { out.push({ c: c, part: p.name, pid: p.id }); });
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
    if (ui.tab) renderTab(ui.tab, list, opt.beats);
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
    if (ui.tab) {
      ui.tab.querySelectorAll('.tb-bar').forEach(function (e) { e.classList.toggle('on', +e.dataset.i === i); });
      var on = ui.tab.querySelector('.tb-bar.on');
      if (on) { // scroll only inside the tab box, never the page
        var top = on.offsetTop - ui.tab.offsetTop;
        if (top < ui.tab.scrollTop || top + on.offsetHeight > ui.tab.scrollTop + ui.tab.clientHeight) ui.tab.scrollTop = Math.max(0, top - 30);
      }
    }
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

  /* ---------- synthesized band: drums + bass (no recording; generated from the chart) ---------- */
  var noiseBuf = null;
  function noise() {
    if (noiseBuf) return noiseBuf;
    var c = A.ctx(), n = c.sampleRate;
    noiseBuf = c.createBuffer(1, n, c.sampleRate);
    var d = noiseBuf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return noiseBuf;
  }
  function env(g, t, peak, dur) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }
  function kick(t, v) {
    var c = A.ctx(), o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    env(g, t, 0.9 * v, 0.28);
    o.connect(g); g.connect(A.out()); o.start(t); o.stop(t + 0.3);
  }
  function noiseHit(t, type, freq, q, peak, dur) {
    var c = A.ctx(), s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = noise(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    env(g, t, peak, dur);
    s.connect(f); f.connect(g); g.connect(A.out());
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }
  function snare(t, v) {
    noiseHit(t, 'bandpass', 1900, 0.8, 0.55 * v, 0.18);
    var c = A.ctx(), o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(160, t + 0.08);
    env(g, t, 0.25 * v, 0.1);
    o.connect(g); g.connect(A.out()); o.start(t); o.stop(t + 0.12);
  }
  function hat(t, v, open) { noiseHit(t, 'highpass', 7500, 0.7, 0.16 * v, open ? 0.22 : 0.05); }
  function crash(t) { noiseHit(t, 'highpass', 4500, 0.5, 0.22, 1.4); }
  function bass(t, sym, dur, v) {
    var r = voicing(sym).r;
    var midi = 28 + ((r - 4 + 12) % 12);           // E1..D#2
    var c = A.ctx(), o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
    o.type = 'sawtooth'; o.frequency.value = 440 * Math.pow(2, (midi - 69) / 12);
    f.type = 'lowpass'; f.frequency.value = 520; f.Q.value = 2;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.42 * v, t + 0.01);
    g.gain.setValueAtTime(0.42 * v, t + dur * 0.75);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.95);
    o.connect(f); f.connect(g); g.connect(A.out()); o.start(t); o.stop(t + dur);
  }
  // one beat of band at time t; gb = beat count since the start (4/4 grid), big = chorus energy
  function bandBeat(t, spb, gb, sym, big, quiet, crashNow) {
    var h8 = spb / 2, b4 = gb % 4;
    if (crashNow) crash(t);
    if (b4 === 0 || b4 === 2) kick(t, 1);
    if (big && b4 === 2) kick(t + h8, 0.8);
    if (b4 === 1 || b4 === 3) snare(t, big ? 1 : 0.8);
    hat(t, quiet ? 0.5 : 1, big && (b4 === 1 || b4 === 3));
    hat(t + h8, quiet ? 0.35 : 0.7, false);
    bass(t, sym, h8, quiet ? 0.75 : 1);
    bass(t + h8, sym, h8, quiet ? 0.6 : 0.9);
  }

  /* ---------- rhythm-guitar tab (our own practice arrangement of the chart) ---------- */
  // pattern: 8 eighth-note slots per bar. X = hit (open), M = palm-muted hit, - = let ring / rest
  function pattern(pid) { return (S.rhythm && S.rhythm[pid]) || 'XXXXXXXX'; }
  var STR = ['E', 'A', 'D', 'G', 'B', 'e'];
  function barEl(sym, pid, beats) {
    var v = tv(sym), pat = pattern(pid).slice(0, beats * 2);
    var used = []; v.f.forEach(function (f, i) { if (f >= 0) used.push(i); });
    var el = h('div', 'tb-bar');
    el.appendChild(h('div', 'tb-chord', v.n === sym ? sym : sym + '  ' + v.n));
    var pm = '', cnt = '';
    var lines = used.slice().reverse().map(function () { return ''; });
    var COUNT = ['1', '&', '2', '&', '3', '&', '4', '&'];
    for (var k = 0; k < pat.length; k++) {
      var ch = pat[k];
      pm += ch === 'M' ? (k === 0 || pat[k - 1] !== 'M' ? 'PM' : '--') + ' ' : '   ';
      cnt += COUNT[k] + '  ';
      used.slice().reverse().forEach(function (si, li) {
        var f = String(v.f[si]);
        lines[li] += (ch === 'X' || ch === 'M' ? f : '-').padEnd(2, '-') + '-';
      });
    }
    var txt = '  ' + pm.replace(/\s+$/, '') + '\n' + used.slice().reverse().map(function (si, li) { return STR[si] + '|' + lines[li] + '|'; }).join('\n') + '\n  ' + cnt.replace(/\s+$/, '');
    var pre = h('pre', 'tb-pre'); pre.textContent = txt;
    el.appendChild(pre);
    return el;
  }
  // one bar as a grid, big, so a cursor can sit on the eighth note being played
  function bigBar(sym, pid, nextSym, partName, barNo, barCount) {
    var v = tv(sym), pat = pattern(pid);
    var used = []; v.f.forEach(function (f, i) { if (f >= 0) used.push(i); });
    var wrap = h('div', 'bb');
    var head = h('div', 'bb-head');
    head.appendChild(h('span', 'bb-chord', sym));
    head.appendChild(h('span', 'bb-sub', v.n + ' · ' + partName + ' ' + barNo + '/' + barCount + '마디'));
    if (nextSym) head.appendChild(h('span', 'bb-next', '다음 ' + nextSym));
    wrap.appendChild(head);
    var g = h('div', 'bb-grid');
    function cell(txt, cls, k) { var c = h('div', 'bb-c' + (cls ? ' ' + cls : '') + (k != null ? ' k' + k : ''), txt); g.appendChild(c); }
    cell('', 'bb-lab');
    for (var k = 0; k < 8; k++) cell(pat[k] === 'M' ? 'PM' : '', 'bb-pm', k);
    used.slice().reverse().forEach(function (si) {
      cell(STR[si], 'bb-lab');
      for (var k = 0; k < 8; k++) {
        var ch = pat[k];
        cell(ch === 'X' || ch === 'M' ? String(v.f[si]) : '–', ch === 'X' ? 'bb-hit' : ch === 'M' ? 'bb-hit bb-mute' : 'bb-ring', k);
      }
    });
    cell('', 'bb-lab');
    ['1', '&', '2', '&', '3', '&', '4', '&'].forEach(function (x, k) { cell(x, 'bb-count', k); });
    wrap.appendChild(g);
    return wrap;
  }
  function renderTab(box, list, beats) {
    box.innerHTML = '';
    var last = null, row = null;
    list.forEach(function (b, i) {
      if (b.part !== last) { box.appendChild(h('div', 'tb-part', b.part + ' — ' + (S.rhythmNote && S.rhythmNote[b.pid] || ''))); row = h('div', 'tb-row'); box.appendChild(row); last = b.part; }
      var e = barEl(b.c, b.pid, beats); e.dataset.i = i; row.appendChild(e);
    });
  }
  // the guide guitar: plays the tab pattern with a short distorted-ish power chord
  var gtrCache = {};
  function gtrBuf(midi) {
    if (gtrCache[midi]) return gtrCache[midi];
    var c = A.ctx(), sr = c.sampleRate, f = 440 * Math.pow(2, (midi - 69) / 12);
    var N = Math.max(2, Math.round(sr / f)), len = Math.floor(sr * 1.2);
    var buf = c.createBuffer(1, len, sr), d = buf.getChannelData(0), ring = new Float32Array(N), idx = 0;
    for (var i = 0; i < N; i++) ring[i] = Math.random() * 2 - 1;
    for (var j = 0; j < len; j++) { var nx = idx + 1 === N ? 0 : idx + 1, v = ring[idx]; ring[idx] = 0.997 * 0.5 * (v + ring[nx]); d[j] = Math.tanh(v * 3) * 0.6; idx = nx; }
    return (gtrCache[midi] = buf);
  }
  var gtrLast = [];
  function gtrHit(t, sym, muted, ringFor) {
    var c = A.ctx(), v = tv(sym);
    gtrLast.forEach(function (g) { try { g.gain.setTargetAtTime(0.0001, t, 0.01); } catch (e) {} });
    gtrLast = [];
    var lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = muted ? 900 : 3200;
    lp.connect(A.out());
    v.f.forEach(function (f, i) {
      if (f < 0) return;
      var s = c.createBufferSource(), g = c.createGain();
      s.buffer = gtrBuf(LOW_TO_HIGH[i] + f);
      var peak = muted ? 0.16 : 0.2, dur = muted ? 0.11 : Math.max(0.15, ringFor);
      g.gain.setValueAtTime(peak, t);
      g.gain.setTargetAtTime(0.0001, t + dur, muted ? 0.02 : 0.05);
      s.connect(g); g.connect(lp); s.start(t); s.stop(t + dur + 0.4);
      gtrLast.push(g);
    });
  }
  function guideBeat(t, spb, b, sym, pid) {
    var pat = pattern(pid);
    [0, 1].forEach(function (half) {
      var k = b * 2 + half, ch = pat[k];
      if (ch !== 'X' && ch !== 'M') return;
      var ring = 1; while (k + ring < pat.length && pat[k + ring] === '-') ring++;
      gtrHit(t + half * spb / 2, sym, ch === 'M', ring * spb / 2 * 0.95);
    });
  }
  function at(t, fn) { setTimeout(fn, Math.max(0, (t - A.ctx().currentTime) * 1000)); }

  function schedule() {
    var c = A.ctx(), spb = 60 / opt.bpm;
    while (play && play.nextT < c.currentTime + 0.12) {
      var t = play.nextT;
      var play0 = play.list[0].c;
      if (play.count > 0) { // count-in
        var cb = 4 - play.count;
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
        if (opt.guide) guideBeat(t, spb, b, sym, play.list[i].pid);
        if (opt.band) {
          var part = play.list[i].part;
          var newPart = b === 0 && (i === 0 || play.list[i - 1].part !== part);
          bandBeat(t, spb, play.g, sym, /후렴|간주/.test(part), /1절/.test(part), newPart && /후렴|간주|인트로/.test(part));
        }
        play.g++;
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
    play = { list: list, idx: 0, beat: 0, g: 0, count: 4, nextT: A.ctx().currentTime + 0.1 };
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
    sel('반주', [[true, '드럼 + 베이스'], [false, '끄기']], 'band');
    sel('시범 기타', [[false, '끄기 (내가 침)'], [true, '타브대로 들려주기']], 'guide');
    sel('클릭', [[false, '끄기'], [true, '켜기']], 'click');
    sel('코드 소리', [[false, '끄기 (내가 침)'], [true, '마디 첫 박에']], 'chord');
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
    root.appendChild(tabvPicker());
    ui.tab = h('div', 'tb-live');
    tabvListeners.push(function () { if (!play) { var l = bars(); drawStrip(l); show(0, l); } else drawStrip(play.list); });
    root.appendChild(ui.tab);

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


  /* ---------- play along with the record (YouTube link or a local audio file) ---------- */
  function buildAlong() {
    var root = document.getElementById('along');
    if (!root) return;
    var KEY = 'song-' + S.id + '-along-v1';
    var st = load(KEY, {});
    st.marks = st.marks || {};
    st.bpm = st.bpm || S.bpm;
    st.bpmFor = st.bpmFor || {};
    var src = null;          // { kind, key, play, pause, time, seek, rate, playing }
    var loopAB = { a: null, b: null, on: false };
    var rate = 1;

    function fmt(t) { if (t == null || isNaN(t)) return '–'; var m = Math.floor(t / 60), x = t - m * 60; return m + ':' + (x < 10 ? '0' : '') + x.toFixed(1); }
    function ytId(u) {
      u = (u || '').trim();
      if (/^[\w-]{11}$/.test(u)) return u;
      var m = u.match(/(?:v=|youtu\.be\/|shorts\/|embed\/|live\/)([\w-]{11})/);
      return m ? m[1] : null;
    }

    /* source picker */
    var pick = h('div', 'al-pick');
    var urlIn = h('input', 'al-url'); urlIn.type = 'url'; urlIn.placeholder = 'YouTube 링크 붙여넣기 (공식 MV·오디오)';
    var DEF = S.video ? 'https://www.youtube.com/watch?v=' + S.video.id : '';
    // a saved link that was only an earlier default follows the new default
    if (st.yt && S.video && (S.video.oldIds || []).indexOf(ytId(st.yt)) >= 0) { delete st.yt; persist(); }
    urlIn.value = st.yt || DEF;
    var loadBtn = h('button', null, '불러오기'); loadBtn.type = 'button';
    var find = h('a', 'al-find', 'YouTube에서 찾기 ↗');
    find.href = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(S.search || S.id);
    find.target = '_blank'; find.rel = 'noopener';
    var fileLab = h('label', 'al-file', '또는 내 음원 파일 ');
    var fileIn = h('input'); fileIn.type = 'file'; fileIn.accept = 'audio/*,video/*';
    fileLab.appendChild(fileIn);
    var tapBtn = h('button', 'al-tapbtn', '다른 곳에서 틀고 같이 치기'); tapBtn.type = 'button';
    tapBtn.title = 'YouTube 앱·다른 탭·스피커 등 어디서 틀든, 구간 시작에 맞춰 눌러서 코드를 따라가게 합니다';
    var defBtn = null;
    if (DEF) {
      defBtn = h('button', null, '기본 영상'); defBtn.type = 'button';
      defBtn.title = S.video.credit + ' 영상으로 되돌리기';
      defBtn.onclick = function () { urlIn.value = DEF; leaveTap(); loadYt(DEF, false); };
    }
    pick.appendChild(urlIn); pick.appendChild(loadBtn); if (defBtn) pick.appendChild(defBtn); pick.appendChild(find); pick.appendChild(fileLab); pick.appendChild(tapBtn);
    root.appendChild(pick);
    var msg = h('p', 'al-msg h-muted', '링크나 파일을 불러오면 여기에서 재생됩니다. 링크는 이 브라우저에 기억됩니다.');
    root.appendChild(msg);

    var media = h('div', 'al-media');
    root.appendChild(media);

    /* view: show only the top part of the video (where many covers put their sheet), optionally zoomed */
    st.view = st.view || { part: 1, zoom: 1, x: 0.5 };
    var viewRow = h('div', 'metro al-view');
    viewRow.appendChild(h('span', 'h-muted', '영상 보기'));
    function vbtns(key, list) {
      var g = h('span', 'al-vg');
      list.forEach(function (x) {
        var b = h('button', null, x[1]); b.type = 'button';
        b.setAttribute('aria-pressed', st.view[key] === x[0] ? 'true' : 'false');
        b.onclick = function () {
          st.view[key] = x[0]; persist();
          g.querySelectorAll('button').forEach(function (y) { y.setAttribute('aria-pressed', y === b ? 'true' : 'false'); });
          applyView();
        };
        g.appendChild(b);
      });
      viewRow.appendChild(g);
    }
    vbtns('part', [[1, '전체'], [0.5, '위 1/2'], [0.34, '위 1/3'], [0.25, '위 1/4']]);
    vbtns('zoom', [[1, '1×'], [1.5, '1.5×'], [2, '2×']]);
    var panL = h('label', 'h-muted al-pan', '가로 ');
    var pan = h('input'); pan.type = 'range'; pan.min = 0; pan.max = 100; pan.value = Math.round(st.view.x * 100);
    pan.oninput = function () { st.view.x = +pan.value / 100; persist(); applyView(); };
    panL.appendChild(pan); viewRow.appendChild(panL);
    root.appendChild(viewRow);
    root.appendChild(h('p', 'al-help al-viewhelp', '영상 위쪽에 악보가 나오는 영상이면 "위 1/3"이나 "위 1/4"로 그 부분만 남기고, 작으면 1.5×·2×로 키운 뒤 "가로"로 위치를 맞추세요. 잘린 동안에는 위의 재생·속도·반복 버튼으로 조작합니다.'));
    function applyView() {
      var fr = media.querySelector('.al-yt');
      viewRow.hidden = !fr;
      root.querySelector('.al-viewhelp').hidden = !fr;
      panL.hidden = st.view.zoom <= 1;
      if (!fr) return;
      var child = fr.firstElementChild;
      if (!child) return;
      var W = media.clientWidth || fr.clientWidth;
      var ratio = 9 / 16;
      if (child.tagName === 'VIDEO' && child.videoWidth) ratio = child.videoHeight / child.videoWidth;
      var z = st.view.zoom, iw = W * z, ih = W * ratio * z;
      fr.style.aspectRatio = 'auto';
      fr.style.height = Math.round(ih * st.view.part) + 'px';
      child.style.inset = 'auto';
      child.style.position = 'absolute';
      child.style.width = Math.round(iw) + 'px';
      child.style.height = Math.round(ih) + 'px';
      child.style.left = Math.round(-(iw - W) * st.view.x) + 'px';
      child.style.top = '0px';
    }
    window.addEventListener('resize', applyView);
    new MutationObserver(function () { setTimeout(applyView, 0); }).observe(media, { childList: true, subtree: true });

    /* transport */
    var tr = h('div', 'metro al-tr');
    function btn(label, fn, title) { var b = h('button', null, label); b.type = 'button'; if (title) b.title = title; b.onclick = fn; tr.appendChild(b); return b; }
    var playBtn = btn('▶ 재생', function () { if (!src) return; src.playing() ? src.pause() : src.play(); });
    btn('−5초', function () { if (src) src.seek(Math.max(0, src.time() - 5)); }).classList.add('al-seek');
    btn('+5초', function () { if (src) src.seek(src.time() + 5); }).classList.add('al-seek');
    var timeEl = h('span', 'al-time', '0:00.0'); tr.appendChild(timeEl);
    var rateL = h('label', 'h-muted', '속도 ');
    var rateSel = h('select');
    [[0.5, '0.5×'], [0.75, '0.75×'], [0.9, '0.9×'], [1, '1× 원곡']].forEach(function (r) { var o = h('option', null, r[1]); o.value = r[0]; if (r[0] === 1) o.selected = true; rateSel.appendChild(o); });
    rateSel.onchange = function () { rate = +rateSel.value; if (src) src.rate(rate); };
    rateL.appendChild(rateSel); tr.appendChild(rateL);
    root.appendChild(tr);

    var ab = h('div', 'metro al-ab');
    function abBtn(label, fn) { var b = h('button', null, label); b.type = 'button'; b.onclick = fn; ab.appendChild(b); return b; }
    var aBtn = abBtn('A 지점', function () { if (src) { loopAB.a = src.time(); drawAB(); } });
    var bBtn = abBtn('B 지점', function () { if (src) { loopAB.b = src.time(); if (loopAB.a != null && loopAB.b > loopAB.a) loopAB.on = true; drawAB(); } });
    var onBtn = abBtn('구간 반복', function () { loopAB.on = !loopAB.on && loopAB.a != null && loopAB.b != null; drawAB(); });
    var abInfo = h('span', 'h-muted'); ab.appendChild(abInfo);
    function drawAB() {
      onBtn.setAttribute('aria-pressed', loopAB.on ? 'true' : 'false');
      onBtn.textContent = loopAB.on ? '■ 반복 중' : '구간 반복';
      abInfo.textContent = 'A ' + fmt(loopAB.a) + ' → B ' + fmt(loopAB.b);
    }
    drawAB();
    root.appendChild(ab);

    /* chord follow */
    var stage = h('div', 'sp-stage');
    var left = h('div', 'sp-now-wrap');
    var nowEl = h('div', 'sp-now', '–');
    var subEl = h('div', 'sp-now-sub', '구간 시작을 표시하면 코드가 노래를 따라갑니다');
    var nextEl = h('div', 'sp-next', '');
    var dots = h('div', 'beats');
    for (var k = 0; k < 4; k++) dots.appendChild(h('span'));
    left.appendChild(nowEl); left.appendChild(subEl); left.appendChild(nextEl); left.appendChild(dots);
    var dia = h('div', 'sp-dia');
    stage.appendChild(left); stage.appendChild(dia);
    root.appendChild(stage);

    var atWrap = h('div', 'at-wrap');
    var atHint = h('p', 'at-hint', '아래 "구간 시작 표시"에서 구간을 한 번 표시하면, 이 타브가 영상 시간에 맞춰 움직입니다. 주황 칸이 지금 칠 8분음표입니다.');
    var atBig = h('div', 'at-big');
    var atRow = h('div', 'tb-row at-row');
    atWrap.appendChild(tabvPicker());
    atWrap.appendChild(atHint); atWrap.appendChild(atBig); atWrap.appendChild(atRow);
    tabvListeners.push(function () { var k = atKey; atKey = null; atBarKey = null; lastBar = null; if (k === 'idle') atIdle(); });
    root.appendChild(atWrap);
    var atKey = null, atBarKey = null, atSlot = -1, atMark = null;
    function secList(sec) { var l = []; for (var r = 0; r < (sec.repeat || 1); r++) l = l.concat(sec.chords); return l; }
    function atSection(sec, mark) {
      atRow.innerHTML = '';
      secList(sec).forEach(function (sym, i) {
        var e = barEl(sym, sec.id, 4); e.dataset.i = i;
        e.title = mark ? '이 마디로 이동' : '';
        e.onclick = function () { if (atMark && src) src.seek(atMark.t + i * 4 * 60 / bpmNow() + 0.01); };
        atRow.appendChild(e);
      });
    }
    function atShowBar(sec, i) {
      var l = secList(sec);
      atBig.innerHTML = '';
      atBig.appendChild(bigBar(l[i], sec.id, l[(i + 1) % l.length], sec.name, i + 1, l.length));
      atRow.querySelectorAll('.tb-bar').forEach(function (e) { e.classList.toggle('on', +e.dataset.i === i); });
      var on = atRow.querySelector('.tb-bar.on');
      if (on) { var top = on.offsetTop - atRow.offsetTop; if (top < atRow.scrollTop || top + on.offsetHeight > atRow.scrollTop + atRow.clientHeight) atRow.scrollTop = Math.max(0, top - 10); }
      atSlot = -1;
    }
    function atCursor(slot) {
      if (slot === atSlot) return;
      atBig.querySelectorAll('.bb-c.cur').forEach(function (c) { c.classList.remove('cur'); });
      atBig.querySelectorAll('.bb-c.past').forEach(function (c) { c.classList.remove('past'); });
      if (slot >= 0) {
        atBig.querySelectorAll('.k' + slot).forEach(function (c) { c.classList.add('cur'); });
        for (var k = 0; k < slot; k++) atBig.querySelectorAll('.k' + k).forEach(function (c) { c.classList.add('past'); });
      }
      atSlot = slot;
    }
    function atIdle() {
      if (atKey === 'idle') return;
      var sec = S.sections[0];
      atSection(sec, null); atShowBar(sec, 0); atCursor(-1);
      atHint.hidden = false; atKey = 'idle'; atBarKey = null; atMark = null;
    }
    atIdle();

    root.appendChild(h('h3', null, '구간 시작 표시'));
    root.appendChild(h('p', 'al-help', '노래를 들으면서 각 구간의 첫 박(1박)에 해당 버튼을 누르세요. 한 번 표시하면 저장되고, 그다음부터는 코드 표시가 노래를 따라갑니다. 같은 구간이 두 번 나오면 두 번 다 누르면 됩니다. 버튼은 보통 조금 늦게 눌리므로 0.15초 당겨서 저장합니다. 코드가 노래보다 빠르거나 늦으면 ±로 0.1초씩 고치세요.'));
    var markBtns = h('div', 'roots al-markbtns');
    S.sections.forEach(function (sec) {
      if (sec.parts) return;
      var b = h('button', null, '+ ' + sec.name); b.type = 'button';
      b.onclick = function () {
        if (!src) return;
        if (src.key === 'tap') {            // tap mode: this press = this section's first beat, now
          st.marks.tap = [{ id: sec.id, t: 0 }];
          src.seek(0.15); src.play();       // people press a little late
          lastBar = null; drawMarks(); return;
        }
        var lag = src.playing() ? 0.15 : 0; // people press a little late
        var m = marks(); m.push({ id: sec.id, t: +Math.max(0, src.time() - lag).toFixed(2) });
        m.sort(function (x, y) { return x.t - y.t; });
        persist(); drawMarks();
      };
      markBtns.appendChild(b);
    });
    root.appendChild(markBtns);
    var markList = h('ol', 'al-marks');
    root.appendChild(markList);

    /* beat sync: tap tempo + "this is beat 1" */
    st.bpmFor = st.bpmFor || {};
    function bpmNow() { return (src && st.bpmFor[src.key]) || st.bpm; }
    root.appendChild(h('h3', null, '박자 맞추기'));
    root.appendChild(h('p', 'al-help', '타브의 주황 칸이 노래와 어긋날 때 씁니다. ① 템포: 노래를 틀어 놓고 "탭"을 박자마다 8번 이상 누르면 이 영상의 템포를 재서 맞춥니다. ② 위치: 주황 칸이 노래보다 앞서거나 늦으면, 마디가 시작하는 1박(드럼이 "쿵", 심벌이 터지는 곳)에서 "여기가 1박"을 누르세요. 키보드로는 T(탭), B(1박).'));
    var syncRow = h('div', 'metro al-sync');
    var tapB = h('button', 'al-tap', '탭 (T)'); tapB.type = 'button';
    var oneB = h('button', 'al-one', '여기가 1박 (B)'); oneB.type = 'button';
    var syncMsg = h('span', 'h-muted al-syncmsg', '');
    var bpmL = h('label', 'h-muted', '템포 ');
    var bpmIn = h('input'); bpmIn.type = 'number'; bpmIn.min = 60; bpmIn.max = 200; bpmIn.step = 0.1; bpmIn.value = st.bpm;
    bpmIn.onchange = function () { setBpm(+bpmIn.value || S.bpm, true); };
    bpmL.appendChild(bpmIn); bpmL.appendChild(document.createTextNode(' BPM'));
    syncRow.appendChild(tapB); syncRow.appendChild(oneB); syncRow.appendChild(bpmL); syncRow.appendChild(syncMsg);
    root.appendChild(syncRow);
    function setBpm(v, keepInput) {
      v = Math.round(v * 10) / 10;
      if (src) st.bpmFor[src.key] = v; else st.bpm = v;
      if (!keepInput) bpmIn.value = v;
      persist(); lastBar = null; atBarKey = null;
    }
    function curMark(t) { var m = marks(), c = null; for (var i = 0; i < m.length; i++) if (m[i].t <= t + 0.02) c = m[i]; return c; }
    var taps = [];
    function tap() {
      if (!src) { syncMsg.textContent = '먼저 노래를 불러오세요.'; return; }
      if (!src.playing()) { syncMsg.textContent = '노래를 재생하면서 누르세요.'; return; }
      var t = src.time();
      if (taps.length && (t - taps[taps.length - 1] > 2.5 || t <= taps[taps.length - 1])) taps = [];
      taps.push(t);
      if (taps.length > 24) taps.shift();
      tapB.classList.add('hit'); setTimeout(function () { tapB.classList.remove('hit'); }, 90);
      if (taps.length < 4) { syncMsg.textContent = '탭 ' + taps.length + '번… 계속'; return; }
      // least squares fit t_k = t0 + k*T
      var n = taps.length, sx = 0, sy = 0, sxx = 0, sxy = 0;
      for (var k = 0; k < n; k++) { sx += k; sy += taps[k]; sxx += k * k; sxy += k * taps[k]; }
      var T = (n * sxy - sx * sy) / (n * sxx - sx * sx), t0 = (sy - T * sx) / n;
      var bpm = 60 / T, note = '';
      if (bpm < 90) { bpm *= 2; T /= 2; note = ' (2박마다 누른 것으로 보고 두 배)'; }
      else if (bpm > 180) { bpm /= 2; T *= 2; note = ' (반 박마다 누른 것으로 보고 절반)'; }
      if (n < 8) { syncMsg.textContent = '≈ ' + bpm.toFixed(1) + ' BPM · 탭 ' + n + '번 (8번이면 적용)'; return; }
      setBpm(bpm);
      // also line the current mark up with the tapped beat grid
      var c = curMark(t);
      if (c) { var j = Math.round((c.t - t0) / T); c.t = +(t0 + j * T).toFixed(3); persist(); drawMarks(); }
      syncMsg.textContent = '✓ ' + bpm.toFixed(1) + ' BPM 적용' + note + (c ? ', 박 위치도 맞춤' : '') + ' · 탭 ' + n + '번';
    }
    function beatOne() {
      if (!src) { syncMsg.textContent = '먼저 노래를 불러오세요.'; return; }
      var now = src.time() - (src.playing() ? 0.08 : 0);
      var c = curMark(now);
      if (!c) { syncMsg.textContent = '먼저 아래에서 지금 구간의 시작을 표시하세요.'; return; }
      var T4 = 4 * 60 / bpmNow();
      var bar = Math.max(0, Math.round((now - c.t) / T4));
      c.t = +(now - bar * T4).toFixed(3);
      persist(); drawMarks(); lastBar = null; atBarKey = null;
      oneB.classList.add('hit'); setTimeout(function () { oneB.classList.remove('hit'); }, 120);
      syncMsg.textContent = '✓ ' + secById(c.id).name + ' ' + (bar + 1) + '번째 마디 1박으로 맞춤';
    }
    tapB.onclick = tap;
    oneB.onclick = beatOne;

    function marks() { if (!src) return []; return (st.marks[src.key] = st.marks[src.key] || []); }
    function persist() { save(KEY, st); }
    function secById(id) { return S.sections.filter(function (x) { return x.id === id; })[0]; }
    function drawMarks() {
      if (typeof bpmIn !== 'undefined' && bpmIn && document.activeElement !== bpmIn) bpmIn.value = bpmNow();
      markList.innerHTML = '';
      var m = marks();
      if (!m.length) { markList.appendChild(h('li', 'h-muted', src ? '아직 표시한 구간이 없습니다.' : '먼저 노래를 불러오세요.')); return; }
      m.forEach(function (mk, i) {
        var li = h('li');
        var go = h('button', 'al-go', secById(mk.id).name + ' · ' + fmt(mk.t)); go.type = 'button';
        go.title = '여기로 이동';
        go.onclick = function () { src.seek(mk.t); };
        li.appendChild(go);
        [['−', -0.1], ['+', 0.1]].forEach(function (d) {
          var b = h('button', 'al-nudge', d[0]); b.type = 'button';
          b.onclick = function () { mk.t = Math.max(0, +(mk.t + d[1]).toFixed(2)); persist(); drawMarks(); };
          li.appendChild(b);
        });
        var loop = h('button', 'al-nudge al-loop', '이 구간 반복'); loop.type = 'button';
        loop.onclick = function () {
          loopAB.a = mk.t; loopAB.b = m[i + 1] ? m[i + 1].t : null; loopAB.on = loopAB.b != null; drawAB(); src.seek(mk.t); src.play();
        };
        li.appendChild(loop);
        var del = h('button', 'al-nudge', '삭제'); del.type = 'button';
        del.onclick = function () { m.splice(i, 1); persist(); drawMarks(); };
        li.appendChild(del);
        markList.appendChild(li);
      });
    }

    var lastBar = null;
    function follow() {
      if (!src) return;
      var t = src.time();
      timeEl.textContent = fmt(t);
      playBtn.textContent = src.playing() ? '❚❚ 일시정지' : '▶ 재생';
      if (loopAB.on && loopAB.b != null && t >= loopAB.b) src.seek(loopAB.a || 0);
      var m = marks(), cur = null;
      for (var i = 0; i < m.length; i++) if (m[i].t <= t + 0.02) cur = m[i];
      if (!cur) { atIdle(); if (lastBar !== 'none') { nowEl.textContent = '–'; subEl.textContent = m.length ? '첫 표시 전' : '구간 시작을 표시하면 코드가 노래를 따라갑니다'; nextEl.textContent = ''; dia.innerHTML = ''; lastBar = 'none'; } return; }
      var sec = secById(cur.id);
      var list = [];
      for (var r = 0; r < (sec.repeat || 1); r++) list = list.concat(sec.chords);
      var beats = (t - cur.t) * bpmNow() / 60;
      var bar = Math.floor(beats / 4), beat = Math.floor(beats) % 4;
      var idx = bar % list.length;
      var nextSym = list[(idx + 1) % list.length];
      var keyNow = cur.t + ':' + bar;
      if (keyNow !== lastBar) {
        var v = voicing(list[idx]);
        nowEl.textContent = list[idx];
        subEl.textContent = v.n + (opt.voicing === 'open' ? ' (카포 4)' : '') + ' · ' + sec.name + ' ' + (idx + 1) + '/' + list.length + '마디';
        nextEl.textContent = '다음 ' + nextSym;
        dia.innerHTML = '';
        if (window.guitarChordSvg) dia.appendChild(window.guitarChordSvg(v));
        lastBar = keyNow;
      }
      dots.querySelectorAll('span').forEach(function (s, k) { s.className = k === beat ? 'on' + (k === 0 ? ' accent' : '') : ''; });
      var secKey = cur.id + '@' + cur.t;
      if (secKey !== atKey) { atSection(sec, cur); atKey = secKey; atMark = cur; atHint.hidden = true; atBarKey = null; }
      if (keyNow !== atBarKey) { atShowBar(sec, idx); atBarKey = keyNow; }
      atCursor(Math.floor(beats * 2) % 8);
    }
    setInterval(follow, 40);

    /* sources */
    function useAudioEl(el, key, label) {
      src = {
        key: key,
        play: function () { el.play(); },
        pause: function () { el.pause(); },
        time: function () { return el.currentTime || 0; },
        seek: function (t) { el.currentTime = t; },
        rate: function (r) { el.playbackRate = r; if ('preservesPitch' in el) el.preservesPitch = true; },
        playing: function () { return !el.paused; }
      };
      src.rate(rate);
      msg.textContent = label;
      lastBar = null; drawMarks();
    }
    fileIn.onchange = function () {
      var f = fileIn.files && fileIn.files[0];
      if (!f) return;
      media.innerHTML = '';
      var isVideo = f.type.indexOf('video') === 0;
      var el = h(isVideo ? 'video' : 'audio');
      el.src = URL.createObjectURL(f); el.controls = true; el.preload = 'auto'; el.className = 'al-el';
      if (isVideo) { var vf = h('div', 'al-yt'); vf.appendChild(el); media.appendChild(vf); el.addEventListener('loadedmetadata', applyView); }
      else media.appendChild(el);
      useAudioEl(el, 'file:' + f.name + ':' + f.size, '파일: ' + f.name + ' (구간 표시는 같은 파일이면 다음에도 유지됩니다)');
    };

    var ytReady = null;
    function ytApi() {
      if (ytReady) return ytReady;
      ytReady = new Promise(function (res, rej) {
        if (window.YT && window.YT.Player) return res(window.YT);
        var prev = window.onYouTubeIframeAPIReady;
        window.onYouTubeIframeAPIReady = function () { if (prev) prev(); res(window.YT); };
        var sc = document.createElement('script');
        sc.src = 'https://www.youtube.com/iframe_api';
        sc.onerror = function () { ytReady = null; rej(new Error('load')); };
        document.head.appendChild(sc);
      });
      return ytReady;
    }
    function loadYt(u, auto) {
      var id = ytId(u);
      if (!id) { if (!auto) msg.textContent = 'YouTube 링크를 알아볼 수 없습니다. 주소창의 링크를 그대로 붙여넣어 주세요.'; return; }
      st.yt = u; persist();
      msg.textContent = 'YouTube 불러오는 중…';
      clearTimeout(ytTimer);
      ytTimer = setTimeout(function () { blocked('timeout', id); }, 12000);
      ytApi().then(function (YT) {
        media.innerHTML = '';
        var holder = h('div', 'al-yt'); var inner = h('div'); holder.appendChild(inner); media.appendChild(holder);
        var p = new YT.Player(inner, {
          videoId: id,
          playerVars: { playsinline: 1, rel: 0, modestbranding: 1, origin: location.origin, widget_referrer: location.href },
          events: {
            onReady: function () {
              clearTimeout(ytTimer);
              src = {
                key: 'yt:' + id,
                play: function () { p.playVideo(); },
                pause: function () { p.pauseVideo(); },
                time: function () { return p.getCurrentTime ? p.getCurrentTime() || 0 : 0; },
                seek: function (t) { p.seekTo(t, true); },
                rate: function (r) { p.setPlaybackRate(r); },
                playing: function () { return p.getPlayerState && p.getPlayerState() === 1; }
              };
              src.rate(rate);
              msg.textContent = 'YouTube 영상을 불러왔습니다. 구간 표시는 이 영상에 저장됩니다.';
              lastBar = null; drawMarks();
            },
            onError: function (e) { clearTimeout(ytTimer); blocked(e.data, id); }
          }
        });
      }).catch(function () { clearTimeout(ytTimer); blocked('load', id); });
    }
    var ytTimer = null;
    function blocked(code, id) {
      var why =
        code === 101 || code === 150 ? '이 영상은 올린 쪽에서 다른 사이트 재생을 막아 두었습니다. 공식 뮤직비디오에서 자주 그렇습니다.' :
        code === 100 ? '영상을 찾을 수 없습니다. 비공개이거나 삭제된 영상입니다.' :
        code === 153 ? 'YouTube가 이 페이지 주소를 확인하지 못해 재생을 거부했습니다.' :
        code === 'timeout' || code === 'load' ? 'YouTube 플레이어가 뜨지 않았습니다. 이 브라우저에서 YouTube 삽입이 막혀 있을 수 있습니다 (회사·학교 관리 Chrome 정책, 광고 차단 확장 프로그램 등).' :
        '영상을 재생할 수 없습니다 (오류 ' + code + ').';
      msg.textContent = '';
      media.innerHTML = '';
      var box = h('div', 'al-blocked');
      box.appendChild(h('b', null, '여기서는 이 영상을 재생할 수 없습니다'));
      box.appendChild(h('p', null, why));
      box.appendChild(h('p', null, '대신 이렇게 할 수 있습니다:'));
      var ul = h('ul');
      var li1 = h('li');
      var open = h('a', null, 'YouTube에서 열기 ↗'); open.href = 'https://www.youtube.com/watch?v=' + id; open.target = '_blank'; open.rel = 'noopener';
      li1.appendChild(open); li1.appendChild(document.createTextNode(' 해서 거기서 틀고, '));
      var tb = h('button', null, '다른 곳에서 틀고 같이 치기'); tb.type = 'button'; tb.onclick = useTap;
      li1.appendChild(tb); li1.appendChild(document.createTextNode('로 코드를 따라가기'));
      ul.appendChild(li1);
      ul.appendChild(h('li', null, '"YouTube에서 찾기"에서 다른 영상(가사 영상, 라이브, "- Topic" 오디오 등)의 링크로 다시 시도'));
      ul.appendChild(h('li', null, '가지고 있는 음원 파일을 "내 음원 파일"로 불러오기 — 속도·구간 반복까지 다 됩니다'));
      box.appendChild(ul);
      media.appendChild(box);
      src = null; lastBar = null; drawMarks();
      nowEl.textContent = '–'; subEl.textContent = ''; nextEl.textContent = ''; dia.innerHTML = '';
    }

    /* tap mode: the song plays somewhere else; a section button press starts a clock */
    function useTap() {
      clearTimeout(ytTimer);
      media.innerHTML = '';
      var info = h('div', 'al-tapinfo');
      info.appendChild(h('b', null, '다른 곳에서 틀고 같이 치기'));
      info.appendChild(h('p', null, 'YouTube 앱, 다른 탭, 음악 앱, 스피커 등 어디서든 노래를 트세요. 아래 "구간 시작 표시"에서 지금 나오는 구간 버튼을 그 구간의 첫 박에 누르면 그때부터 코드가 따라갑니다. 어긋나면 다음 구간이 시작될 때 그 구간 버튼을 다시 누르면 다시 맞춰집니다. 저쪽 재생 속도를 바꿨다면 아래 "속도"도 같게 맞추세요.'));
      media.appendChild(info);
      var acc = 0, last = 0, running = false, r = rate;
      function now() { return performance.now() / 1000; }
      src = {
        key: 'tap',
        time: function () { return running ? acc + (now() - last) * r : acc; },
        play: function () { if (!running) { last = now(); running = true; } },
        pause: function () { if (running) { acc = src.time(); running = false; } },
        seek: function (t) { acc = t; last = now(); },
        rate: function (x) { acc = src.time(); last = now(); r = x; },
        playing: function () { return running; }
      };
      st.marks.tap = [];
      msg.textContent = '구간 버튼을 누르면 시작합니다. 재생 버튼은 코드 따라가기를 멈췄다 이어갑니다.';
      root.classList.add('tap-mode');
      lastBar = null; drawMarks();
      markBtns.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    tapBtn.onclick = useTap;
    function leaveTap() { root.classList.remove('tap-mode'); }
    fileIn.addEventListener('change', leaveTap);

    loadBtn.onclick = function () { leaveTap(); loadYt(urlIn.value, false); };
    urlIn.addEventListener('keydown', function (e) { if (e.key === 'Enter') loadYt(urlIn.value, false); });
    if (st.yt) loadYt(st.yt, true);
    else if (DEF) loadYt(DEF, true);
    if (S.video) {
      var cr = h('p', 'al-credit h-muted');
      cr.appendChild(document.createTextNode('기본 영상: ' + S.video.credit + ' '));
      var ca = h('a', null, S.video.label || '(출처 ↗)'); ca.href = S.video.href; ca.target = '_blank'; ca.rel = 'noopener';
      cr.appendChild(ca);
      root.insertBefore(cr, msg.nextSibling);
    }
    drawMarks();

    // keyboard: space = play/pause while not typing
    document.addEventListener('keydown', function (e) {
      if (!src || e.target.closest('input, select, textarea')) return;
      if (e.code === 'KeyT') { e.preventDefault(); tap(); return; }
      if (e.code === 'KeyB') { e.preventDefault(); beatOne(); return; }
      if (e.target.closest('button')) return;
      if (e.key === ' ') { e.preventDefault(); src.playing() ? src.pause() : src.play(); }
    });
  }

  function buildSheet() {
    var box = document.getElementById('tab-sheet');
    if (!box) return;
    if (!box.dataset.built) { box.dataset.built = '1'; box.parentNode.insertBefore(tabvPicker(), box); tabvListeners.push(buildSheet); }
    var sec = S.sections.filter(function (x) { return x.parts; })[0];
    var list = [];
    sec.parts.forEach(function (pid) {
      var p = S.sections.filter(function (x) { return x.id === pid; })[0];
      p.chords.forEach(function (c) { list.push({ c: c, part: p.name, pid: p.id }); });
    });
    renderTab(box, list, 4);
  }

  renderCards();
  buildSheet();
  buildPlayer();
  buildAlong();
  buildSteps();
})();

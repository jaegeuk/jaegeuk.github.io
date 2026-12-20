// Guitar study page: plucked-string synth, fretboard explorer, chord diagrams,
// metronome, and a roadmap checklist saved in localStorage.
(function () {
  'use strict';

  var NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  var DEG = ['1', 'b2', '2', 'b3', '3', '4', 'b5', '5', 'b6', '6', 'b7', '7'];
  // Strings top to bottom as drawn (high e first, like TAB). MIDI numbers.
  var OPEN = [64, 59, 55, 50, 45, 40];
  var STRING_NAMES = ['e', 'B', 'G', 'D', 'A', 'E'];
  var SVGNS = 'http://www.w3.org/2000/svg';

  function el(tag, attrs, parent) {
    var n = document.createElementNS(SVGNS, tag);
    for (var k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }

  /* ---------- sound: Karplus–Strong plucked string ---------- */
  var ctx = null, master = null, bufCache = {};
  function audio() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.6;
      var comp = ctx.createDynamicsCompressor();
      master.connect(comp);
      comp.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function pluckBuffer(midi) {
    if (bufCache[midi]) return bufCache[midi];
    var sr = ctx.sampleRate;
    var f = 440 * Math.pow(2, (midi - 69) / 12);
    var N = Math.max(2, Math.round(sr / f));
    var len = Math.floor(sr * 2.2);
    var buf = ctx.createBuffer(1, len, sr);
    var d = buf.getChannelData(0);
    var ring = new Float32Array(N);
    var prev = 0;
    for (var i = 0; i < N; i++) { // slightly low-passed noise = softer pick
      var r = Math.random() * 2 - 1;
      prev = prev * 0.5 + r * 0.5;
      ring[i] = prev;
    }
    var idx = 0, decay = midi > 60 ? 0.994 : 0.997;
    for (var j = 0; j < len; j++) {
      var nxt = idx + 1 === N ? 0 : idx + 1;
      var v = ring[idx];
      ring[idx] = decay * 0.5 * (v + ring[nxt]);
      d[j] = v;
      idx = nxt;
    }
    // fade the tail so it never clicks
    var fade = Math.floor(sr * 0.05);
    for (var t = 0; t < fade; t++) d[len - 1 - t] *= t / fade;
    bufCache[midi] = buf;
    return buf;
  }
  function pluck(midi, delay, gain) {
    var c = audio();
    if (!c) return;
    var s = c.createBufferSource();
    s.buffer = pluckBuffer(midi);
    var g = c.createGain();
    g.gain.value = gain == null ? 0.5 : gain;
    s.connect(g);
    g.connect(master);
    s.start(c.currentTime + (delay || 0));
  }

  window.guitarPluck = pluck;
  window.guitarAudio = { ctx: audio, out: function () { audio(); return master; } };

  /* ---------- tuning reference ---------- */
  (function () {
    var box = document.getElementById('ref-strings');
    if (!box) return;
    var list = [[6, 'E', 40], [5, 'A', 45], [4, 'D', 50], [3, 'G', 55], [2, 'B', 59], [1, 'e', 64]];
    list.forEach(function (s) {
      var b = document.createElement('button');
      b.type = 'button';
      b.innerHTML = s[1] + '<small>' + s[0] + '번 줄</small>';
      b.addEventListener('click', function () { pluck(s[2], 0, 0.7); });
      box.appendChild(b);
    });
  })();

  /* ---------- fretboard explorer ---------- */
  var TYPES = [
    { group: '스케일', id: 'minpent', name: '마이너 펜타토닉', iv: [0, 3, 5, 7, 10],
      desc: '록·블루스 솔로의 출발점. 다섯 음뿐이라 틀린 음이 거의 없습니다. A 마이너 펜타토닉 5프렛 박스부터.' },
    { group: '스케일', id: 'blues', name: '블루스 스케일', iv: [0, 3, 5, 6, 7, 10],
      desc: '마이너 펜타토닉 + b5(블루 노트). b5는 머무르지 말고 지나가는 음으로 쓰면 블루스 냄새가 납니다.' },
    { group: '스케일', id: 'majpent', name: '메이저 펜타토닉', iv: [0, 2, 4, 7, 9],
      desc: '밝은 컨트리·팝 느낌. 모양은 마이너 펜타토닉과 똑같고 근음 위치만 다릅니다 (상대조).' },
    { group: '스케일', id: 'major', name: '메이저 스케일', iv: [0, 2, 4, 5, 7, 9, 11],
      desc: '도레미파솔라시. 2-2-1-2-2-2-1 프렛 간격. 모든 이론의 기준입니다.' },
    { group: '스케일', id: 'minor', name: '내추럴 마이너', iv: [0, 2, 3, 5, 7, 8, 10],
      desc: '어두운 마이너 키의 기본 스케일. 마이너 펜타토닉에 2와 b6을 더한 것.' },
    { group: '스케일', id: 'dorian', name: '도리안', iv: [0, 2, 3, 5, 7, 9, 10],
      desc: '마이너인데 6도가 밝은 스케일. 산타나, 펑크, 재즈에서 자주 쓰입니다.' },
    { group: '코드', id: 'maj', name: '메이저 코드', iv: [0, 4, 7], desc: '1·3·5. 밝고 안정적인 소리.' },
    { group: '코드', id: 'min', name: '마이너 코드', iv: [0, 3, 7], desc: '1·b3·5. 3도 하나만 반음 내려가면 어두워집니다.' },
    { group: '코드', id: 'dom7', name: '도미넌트 7', iv: [0, 4, 7, 10], desc: '1·3·5·b7. 블루스의 모든 코드가 이것입니다.' },
    { group: '코드', id: 'power', name: '파워 코드 (5)', iv: [0, 7], desc: '1·5. 3도가 없어서 장·단조가 없고 디스토션에 강합니다.' }
  ];
  var FRETS = 12;
  var X0 = 46, OPENW = 40, FW = 50, Y0 = 26, SG = 30;
  function fx(f) { return f === 0 ? X0 + OPENW / 2 : X0 + OPENW + (f - 0.5) * FW; }
  function sy(s) { return Y0 + s * SG; }

  var state = { root: 9, type: 'minpent', label: 'interval' }; // A minor pentatonic
  var svg = document.getElementById('fb');
  var dotLayer = null;

  function drawBoard() {
    var W = X0 + OPENW + FRETS * FW + 10, H = Y0 + 5 * SG + 40;
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    var left = X0 + OPENW, right = X0 + OPENW + FRETS * FW;
    el('rect', { 'class': 'fb-wood', x: left, y: Y0 - 12, width: right - left, height: 5 * SG + 24, rx: 3 }, svg);
    [3, 5, 7, 9].forEach(function (f) {
      el('circle', { 'class': 'fb-inlay', cx: fx(f), cy: Y0 + 2.5 * SG, r: 6 }, svg);
    });
    el('circle', { 'class': 'fb-inlay', cx: fx(12), cy: Y0 + 1.5 * SG, r: 6 }, svg);
    el('circle', { 'class': 'fb-inlay', cx: fx(12), cy: Y0 + 3.5 * SG, r: 6 }, svg);
    for (var f = 1; f <= FRETS; f++) {
      var x = left + f * FW;
      el('line', { 'class': 'fb-fret', x1: x, y1: Y0 - 12, x2: x, y2: Y0 + 5 * SG + 12 }, svg);
      var t = el('text', { 'class': 'svg-muted', x: fx(f), y: Y0 + 5 * SG + 32, 'text-anchor': 'middle', 'font-size': 11 }, svg);
      t.textContent = f;
    }
    el('line', { 'class': 'fb-nut', x1: left, y1: Y0 - 12, x2: left, y2: Y0 + 5 * SG + 12 }, svg);
    for (var s = 0; s < 6; s++) {
      el('line', { 'class': 'fb-string', x1: X0 + 4, y1: sy(s), x2: right, y2: sy(s), 'stroke-width': 0.8 + s * 0.35 }, svg);
      var lt = el('text', { 'class': 'svg-muted', x: 14, y: sy(s) + 4, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 600 }, svg);
      lt.textContent = STRING_NAMES[s];
      for (var c = 0; c <= FRETS; c++) {
        var cx0 = c === 0 ? X0 : X0 + OPENW + (c - 1) * FW;
        var cell = el('rect', { 'class': 'fb-cell', x: cx0, y: sy(s) - SG / 2, width: c === 0 ? OPENW : FW, height: SG }, svg);
        cell.dataset.midi = OPEN[s] + c;
      }
    }
    dotLayer = el('g', {}, svg);
    svg.addEventListener('click', function (e) {
      var t = e.target.closest('[data-midi]');
      if (!t) return;
      pluck(+t.dataset.midi, 0, 0.6);
      var dot = t.classList.contains('fb-dot') ? t : null;
      if (dot) { dot.classList.add('hit'); setTimeout(function () { dot.classList.remove('hit'); }, 250); }
    });
  }

  function currentType() {
    for (var i = 0; i < TYPES.length; i++) if (TYPES[i].id === state.type) return TYPES[i];
    return TYPES[0];
  }

  function drawDots() {
    while (dotLayer.firstChild) dotLayer.removeChild(dotLayer.firstChild);
    var ty = currentType();
    for (var s = 0; s < 6; s++) {
      for (var f = 0; f <= FRETS; f++) {
        var midi = OPEN[s] + f;
        var rel = ((midi - state.root) % 12 + 12) % 12;
        if (ty.iv.indexOf(rel) < 0) continue;
        var cls = 'fb-dot' + (rel === 0 ? ' root' : '') + (rel === 6 && ty.id === 'blues' ? ' blue' : '');
        var g = el('g', { 'class': cls }, dotLayer);
        g.dataset.midi = midi;
        el('circle', { cx: fx(f), cy: sy(s), r: 12 }, g);
        var t = el('text', { x: fx(f), y: sy(s) }, g);
        t.textContent = state.label === 'note' ? NOTES[midi % 12] : DEG[rel];
      }
    }
    var name = NOTES[state.root] + ' ' + ty.name;
    svg.setAttribute('aria-label', '기타 지판: ' + name);
    document.getElementById('fb-desc').innerHTML = '<strong>' + name + '</strong> — ' + ty.desc;
    document.getElementById('fb-formula').textContent =
      '구성음: ' + ty.iv.map(function (i) { return DEG[i] + '(' + NOTES[(state.root + i) % 12] + ')'; }).join('  ');
  }

  function playCurrent() {
    var ty = currentType();
    var base = 45 + ((state.root - 9 + 12) % 12); // root between A2 and G#3
    if (ty.group === '코드') {
      ty.iv.concat([12]).forEach(function (i, k) { pluck(base + i, k * 0.035, 0.45); });
      ty.iv.concat([12]).forEach(function (i, k) { pluck(base + i, 0.9 + k * 0.28, 0.5); });
    } else {
      var seq = ty.iv.concat([12]);
      var down = seq.slice(0, -1).reverse();
      seq.concat(down).forEach(function (i, k) { pluck(base + i, k * 0.26, 0.55); });
    }
  }

  (function initExplorer() {
    if (!svg) return;
    var rootsBox = document.querySelector('#explorer .roots');
    NOTES.forEach(function (n, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = n;
      b.setAttribute('aria-pressed', i === state.root ? 'true' : 'false');
      b.addEventListener('click', function () {
        state.root = i;
        rootsBox.querySelectorAll('button').forEach(function (x, j) { x.setAttribute('aria-pressed', j === i ? 'true' : 'false'); });
        drawDots();
      });
      rootsBox.appendChild(b);
    });
    var sel = document.getElementById('fb-type');
    var groups = {};
    TYPES.forEach(function (t) {
      if (!groups[t.group]) { groups[t.group] = document.createElement('optgroup'); groups[t.group].label = t.group; sel.appendChild(groups[t.group]); }
      var o = document.createElement('option');
      o.value = t.id; o.textContent = t.name;
      if (t.id === state.type) o.selected = true;
      groups[t.group].appendChild(o);
    });
    sel.addEventListener('change', function () { state.type = sel.value; drawDots(); });
    var lab = document.getElementById('fb-label');
    lab.addEventListener('change', function () { state.label = lab.value; drawDots(); });
    document.getElementById('fb-play').addEventListener('click', playCurrent);
    drawBoard();
    drawDots();
  })();

  /* ---------- chord diagrams ---------- */
  // frets listed low E → high e; -1 = muted. base = first fret shown.
  var OPEN_CHORDS = [
    { n: 'Em', f: [0, 2, 2, 0, 0, 0], r: 4 },
    { n: 'E', f: [0, 2, 2, 1, 0, 0], r: 4 },
    { n: 'Am', f: [-1, 0, 2, 2, 1, 0], r: 9 },
    { n: 'A', f: [-1, 0, 2, 2, 2, 0], r: 9 },
    { n: 'Dm', f: [-1, -1, 0, 2, 3, 1], r: 2 },
    { n: 'D', f: [-1, -1, 0, 2, 3, 2], r: 2 },
    { n: 'G', f: [3, 2, 0, 0, 0, 3], r: 7 },
    { n: 'C', f: [-1, 3, 2, 0, 1, 0], r: 0 },
    { n: 'E7', f: [0, 2, 0, 1, 0, 0], r: 4 },
    { n: 'A7', f: [-1, 0, 2, 0, 2, 0], r: 9 }
  ];
  var MOVE_CHORDS = [
    { n: 'E5', f: [0, 2, 2, -1, -1, -1], r: 4, s: '6번 줄 근음' },
    { n: 'A5', f: [-1, 0, 2, 2, -1, -1], r: 9, s: '5번 줄 근음' },
    { n: 'G5', f: [3, 5, 5, -1, -1, -1], r: 7, s: '모양 그대로 이동' },
    { n: 'C5', f: [-1, 3, 5, 5, -1, -1], r: 0, s: '모양 그대로 이동' },
    { n: 'F', f: [1, 3, 3, 2, 1, 1], r: 5, s: 'E 모양 바레' },
    { n: 'Bm', f: [-1, 2, 4, 4, 3, 2], r: 11, s: 'Am 모양 바레' }
  ];
  var LOW_TO_HIGH = [40, 45, 50, 55, 59, 64];

  function chordSvg(ch) {
    var frets = ch.f.filter(function (x) { return x > 0; });
    var maxF = Math.max.apply(null, frets.concat([3]));
    var base = maxF > 4 ? Math.min.apply(null, frets) : 1;
    var rows = 4, gx = 16, gy = 18, ox = 18, oy = 22;
    var s = el('svg', { viewBox: '0 0 ' + (ox * 2 + gx * 5) + ' ' + (oy + gy * rows + 8) });
    for (var i = 0; i < 6; i++) el('line', { 'class': 'cd-line', x1: ox + i * gx, y1: oy, x2: ox + i * gx, y2: oy + gy * rows }, s);
    for (var j = 0; j <= rows; j++) el('line', { 'class': j === 0 && base === 1 ? 'cd-nut' : 'cd-line', x1: ox, y1: oy + j * gy, x2: ox + 5 * gx, y2: oy + j * gy }, s);
    if (base > 1) { var bt = el('text', { 'class': 'cd-mark', x: 7, y: oy + gy * 0.65, 'font-size': 10 }, s); bt.textContent = base; }
    // barre: same lowest fret on the outer strings
    if (ch.n === 'F' || ch.n === 'Bm') {
      var bf = Math.min.apply(null, frets), first = ch.f.indexOf(bf);
      el('rect', { 'class': 'cd-dot', x: ox + first * gx - 5, y: oy + (bf - base + 0.5) * gy - 5, width: (5 - first) * gx + 10, height: 10, rx: 5 }, s);
    }
    ch.f.forEach(function (f, i) {
      var x = ox + i * gx;
      if (f < 0) { var t = el('text', { 'class': 'cd-mark', x: x, y: oy - 7 }, s); t.textContent = '×'; return; }
      var isRoot = (LOW_TO_HIGH[i] + f + (ch.capo || 0)) % 12 === ch.r;
      if (f === 0) {
        el('circle', { cx: x, cy: oy - 10, r: 4, fill: 'none', stroke: isRoot ? 'var(--c-kernel)' : 'var(--muted)', 'stroke-width': 1.4 }, s);
        return;
      }
      el('circle', { 'class': isRoot ? 'cd-root' : 'cd-dot', cx: x, cy: oy + (f - base + 0.5) * gy, r: 6 }, s);
    });
    return s;
  }
  function strum(ch) {
    var k = 0;
    ch.f.forEach(function (f, i) {
      if (f < 0) return;
      pluck(LOW_TO_HIGH[i] + f + (ch.capo || 0), k * 0.03, 0.42);
      k++;
    });
  }
  function chordCard(ch) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'chord';
    b.setAttribute('aria-label', ch.n + ' 코드 들어보기');
    var title = document.createElement('b'); title.textContent = ch.n; b.appendChild(title);
    var sm = document.createElement('small'); sm.textContent = ch.s || ''; b.appendChild(sm);
    b.appendChild(chordSvg(ch));
    b.addEventListener('click', function () { strum(ch); });
    return b;
  }
  window.guitarChordCard = chordCard;
  window.guitarChordSvg = chordSvg;
  window.guitarStrum = strum;
  function renderChords(id, list) {
    var box = document.getElementById(id);
    if (!box) return;
    list.forEach(function (ch) { box.appendChild(chordCard(ch)); });
  }
  renderChords('chords-open', OPEN_CHORDS);
  renderChords('chords-move', MOVE_CHORDS);

  /* ---------- metronome ---------- */
  (function () {
    var toggle = document.getElementById('m-toggle');
    if (!toggle) return;
    var range = document.getElementById('m-range'), bpmEl = document.getElementById('m-bpm');
    var beatsSel = document.getElementById('m-beats'), subSel = document.getElementById('m-sub');
    var dotsBox = document.getElementById('m-beat-dots');
    var bpm = 80, running = false, timer = null, nextT = 0, tick = 0, taps = [];

    function setBpm(v) {
      bpm = Math.max(40, Math.min(220, Math.round(v)));
      range.value = bpm; bpmEl.textContent = bpm;
    }
    function drawBeatDots() {
      dotsBox.innerHTML = '';
      for (var i = 0; i < +beatsSel.value; i++) dotsBox.appendChild(document.createElement('span'));
    }
    function click(t, level) {
      var c = ctx, o = c.createOscillator(), g = c.createGain();
      o.frequency.value = level === 2 ? 1760 : level === 1 ? 1100 : 800;
      var peak = level === 0 ? 0.18 : 0.5;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
      o.connect(g); g.connect(master);
      o.start(t); o.stop(t + 0.06);
    }
    function flash(beat, t) {
      var ms = Math.max(0, (t - ctx.currentTime) * 1000);
      setTimeout(function () {
        var spans = dotsBox.children;
        for (var i = 0; i < spans.length; i++) spans[i].className = '';
        if (spans[beat]) spans[beat].className = 'on' + (beat === 0 ? ' accent' : '');
      }, ms);
    }
    function schedule() {
      var sub = +subSel.value, beats = +beatsSel.value;
      while (nextT < ctx.currentTime + 0.12) {
        var inBeat = tick % sub, beat = Math.floor(tick / sub) % beats;
        var level = inBeat !== 0 ? 0 : beat === 0 ? 2 : 1;
        click(nextT, level);
        if (inBeat === 0) flash(beat, nextT);
        nextT += 60 / bpm / sub;
        tick++;
      }
    }
    function start() {
      if (!audio()) return;
      running = true; tick = 0; nextT = ctx.currentTime + 0.06;
      toggle.textContent = '■ 정지'; toggle.setAttribute('aria-pressed', 'true');
      timer = setInterval(schedule, 25); schedule();
    }
    function stop() {
      running = false; clearInterval(timer);
      toggle.textContent = '▶ 시작'; toggle.setAttribute('aria-pressed', 'false');
      for (var i = 0; i < dotsBox.children.length; i++) dotsBox.children[i].className = '';
    }
    toggle.addEventListener('click', function () { running ? stop() : start(); });
    range.addEventListener('input', function () { setBpm(+range.value); });
    document.querySelectorAll('.metro [data-d]').forEach(function (b) {
      b.addEventListener('click', function () { setBpm(bpm + +b.dataset.d); });
    });
    document.getElementById('m-tap').addEventListener('click', function () {
      var now = performance.now();
      if (taps.length && now - taps[taps.length - 1] > 2000) taps = [];
      taps.push(now);
      if (taps.length > 5) taps.shift();
      if (taps.length >= 2) setBpm(60000 / ((taps[taps.length - 1] - taps[0]) / (taps.length - 1)));
    });
    beatsSel.addEventListener('change', function () { drawBeatDots(); tick = 0; });
    subSel.addEventListener('change', function () { tick = 0; });
    drawBeatDots();
    // used by the daily lesson's tempo buttons
    window.guitarMetronome = {
      play: function (v) { setBpm(v); if (!running) start(); },
      stop: function () { if (running) stop(); },
      isRunning: function () { return running; },
      bpm: function () { return bpm; }
    };
  })();

  /* ---------- roadmap checklist ---------- */
  (function () {
    var box = document.getElementById('roadmap-list');
    if (!box) return;
    var KEY = 'guitar-roadmap-v1';
    var STAGES = window.GUITAR_ROADMAP || [];
    var saved = {};
    try { saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { saved = {}; }
    function persist() { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch (e) { /* storage off */ } }

    STAGES.forEach(function (st) {
      var wrap = document.createElement('div'); wrap.className = 'stage';
      var h = document.createElement('h4');
      h.innerHTML = st.t + ' <span class="note">' + st.w + '</span>';
      wrap.appendChild(h);
      var bar = document.createElement('div'); bar.className = 'progress';
      var fill = document.createElement('div'); bar.appendChild(fill); wrap.appendChild(bar);
      var ul = document.createElement('ul'); ul.className = 'checks';
      function update() {
        var done = st.items.filter(function (it) { return saved[it[0]]; }).length;
        fill.style.width = (100 * done / st.items.length) + '%';
      }
      st.items.forEach(function (it) {
        var li = document.createElement('li'), lab = document.createElement('label');
        var cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = !!saved[it[0]];
        var sp = document.createElement('span'); sp.textContent = it[1];
        cb.addEventListener('change', function () {
          if (cb.checked) saved[it[0]] = 1; else delete saved[it[0]];
          persist(); update();
        });
        lab.appendChild(cb); lab.appendChild(sp); li.appendChild(lab); ul.appendChild(li);
      });
      wrap.appendChild(ul); box.appendChild(wrap); update();
    });
  })();
})();

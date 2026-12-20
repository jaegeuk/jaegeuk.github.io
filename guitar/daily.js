// Daily lesson (#daily): today's 30 minutes from plan.js, with block timers,
// tempo buttons wired to the metronome, and completion saved in localStorage.
(function () {
  'use strict';
  var PLAN = window.GUITAR_PLAN;
  var box = document.getElementById('daily-lesson');
  if (!PLAN || !box) return;
  var DAYS = PLAN.days;
  var KEY = 'guitar-plan-v1';
  var LOG = 'guitar-practice-log-v1';

  function load(k, f) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? f : v; } catch (e) { return f; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage off */ } }
  function ymd(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function h(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  var st = load(KEY, {});
  st.done = st.done || {};
  st.blocks = st.blocks || {};
  function current() { for (var i = 0; i < DAYS.length; i++) if (!st.done[DAYS[i].n]) return DAYS[i].n; return DAYS.length; }
  var view = current();

  /* one timer at a time */
  var timer = null; // { n, i, end, id, btn }
  function stopTimer() {
    if (!timer) return;
    clearInterval(timer.id);
    if (timer.btn) timer.btn.textContent = '⏱ ' + timer.min + '분';
    if (timer.btn) timer.btn.setAttribute('aria-pressed', 'false');
    timer = null;
  }
  function chime() {
    var p = window.guitarPluck;
    if (!p) return;
    p(76, 0, 0.5); p(79, 0.18, 0.5); p(84, 0.36, 0.55);
  }
  function startTimer(n, i, min, btn) {
    stopTimer();
    if (window.guitarPluck) window.guitarPluck(60, 0, 0.0001); // unlock audio now, so the end chime can play
    timer = { n: n, i: i, min: min, end: Date.now() + min * 60000, btn: btn };
    btn.setAttribute('aria-pressed', 'true');
    function tick() {
      var left = Math.max(0, Math.round((timer.end - Date.now()) / 1000));
      btn.textContent = '■ ' + Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
      if (left === 0) {
        var t = timer; stopTimer(); chime();
        if (window.guitarMetronome) window.guitarMetronome.stop();
        setBlock(t.n, t.i, true);
        render();
      }
    }
    timer.id = setInterval(tick, 250);
    tick();
  }
  function setBlock(n, i, on) {
    var arr = st.blocks[n] || [];
    var k = arr.indexOf(i);
    if (on && k < 0) arr.push(i);
    if (!on && k >= 0) arr.splice(k, 1);
    st.blocks[n] = arr;
    save(KEY, st);
  }

  function render() {
    var d = DAYS[view - 1];
    var cur = current();
    box.innerHTML = '';

    var head = h('div', 'd-head');
    var prev = h('button', 'd-nav', '‹'); prev.type = 'button'; prev.setAttribute('aria-label', '이전 날');
    var next = h('button', 'd-nav', '›'); next.type = 'button'; next.setAttribute('aria-label', '다음 날');
    prev.disabled = view <= 1; next.disabled = view >= DAYS.length;
    prev.onclick = function () { stopTimer(); view--; render(); };
    next.onclick = function () { stopTimer(); view++; render(); };
    var mid = h('div', 'd-mid');
    var kick = h('div', 'd-kicker', 'Day ' + d.n + ' / ' + DAYS.length + ' · ' + d.week + '주차 ' + d.dow + '일 · ' + d.wt);
    var title = h('div', 'd-title', d.t);
    mid.appendChild(kick); mid.appendChild(title);
    if (st.done[d.n]) mid.appendChild(h('div', 'd-badge done', '✓ ' + st.done[d.n] + ' 완료'));
    else if (d.n === cur) mid.appendChild(h('div', 'd-badge', '오늘 할 레슨'));
    else if (d.n > cur) mid.appendChild(h('div', 'd-badge later', '미리 보기'));
    head.appendChild(prev); head.appendChild(mid); head.appendChild(next);
    box.appendChild(head);

    var goal = h('p', 'd-goal');
    goal.appendChild(h('strong', null, '통과 기준 '));
    goal.appendChild(document.createTextNode(d.g));
    box.appendChild(goal);

    var checked = st.blocks[d.n] || [];
    var ol = h('ol', 'd-blocks');
    var elapsed = 0;
    d.b.forEach(function (b, i) {
      var li = h('li', 'd-block' + (checked.indexOf(i) >= 0 ? ' checked' : ''));
      var top = h('div', 'd-top');
      var cb = h('input'); cb.type = 'checkbox'; cb.checked = checked.indexOf(i) >= 0;
      cb.setAttribute('aria-label', b[1] + ' 완료');
      cb.onchange = function () { setBlock(d.n, i, cb.checked); render(); };
      var time = h('span', 'd-time', elapsed + '–' + (elapsed + b[0]) + '분');
      elapsed += b[0];
      var name = h('span', 'd-name', b[1]);
      top.appendChild(cb); top.appendChild(time); top.appendChild(name);
      var tools = h('span', 'd-tools');
      if (b[3]) {
        var mb = h('button', 'd-bpm', '♩ ' + b[3]); mb.type = 'button';
        mb.title = '메트로놈 ' + b[3] + ' BPM 켜기/끄기';
        mb.onclick = function () {
          var m = window.guitarMetronome; if (!m) return;
          if (m.isRunning() && m.bpm() === b[3]) m.stop(); else m.play(b[3]);
        };
        tools.appendChild(mb);
      }
      var tb = h('button', 'd-timer', '⏱ ' + b[0] + '분'); tb.type = 'button';
      tb.setAttribute('aria-pressed', 'false');
      tb.onclick = function () {
        if (timer && timer.n === d.n && timer.i === i) { stopTimer(); return; }
        startTimer(d.n, i, b[0], tb);
      };
      if (timer && timer.n === d.n && timer.i === i) { timer.btn = tb; tb.setAttribute('aria-pressed', 'true'); }
      tools.appendChild(tb);
      top.appendChild(tools);
      li.appendChild(top);
      li.appendChild(h('p', 'd-how', b[2]));
      if (b[4]) { var pre = h('pre'); pre.appendChild(h('code', null, b[4])); li.appendChild(pre); }
      ol.appendChild(li);
    });
    box.appendChild(ol);

    var act = h('div', 'd-actions');
    var done = !!st.done[d.n];
    var cbtn = h('button', 'd-complete', done ? '완료 취소' : 'Day ' + d.n + ' 완료'); cbtn.type = 'button';
    cbtn.onclick = function () {
      stopTimer();
      if (window.guitarMetronome) window.guitarMetronome.stop();
      if (done) { delete st.done[d.n]; save(KEY, st); render(); return; }
      var today = ymd(new Date());
      st.done[d.n] = today; save(KEY, st);
      var log = load(LOG, {}); log[today] = 1; save(LOG, log);
      view = current();
      render(); renderAll();
      box.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    act.appendChild(cbtn);
    if (view !== cur) {
      var tbtn = h('button', null, '오늘 레슨으로'); tbtn.type = 'button';
      tbtn.onclick = function () { stopTimer(); view = current(); render(); };
      act.appendChild(tbtn);
    }
    var n = Object.keys(st.done).length;
    act.appendChild(h('span', 'd-count', n + ' / ' + DAYS.length + '일 완료'));
    box.appendChild(act);
  }

  /* full schedule */
  var all = document.getElementById('daily-all');
  function renderAll() {
    if (!all) return;
    all.innerHTML = '';
    PLAN.weeks.forEach(function (wt, wi) {
      var w = h('div', 'd-week');
      w.appendChild(h('div', 'd-week-title', (wi + 1) + '주차 · ' + wt));
      var ul = h('ul');
      DAYS.filter(function (d) { return d.week === wi + 1; }).forEach(function (d) {
        var li = h('li', st.done[d.n] ? 'done' : '');
        var a = h('a', null, (st.done[d.n] ? '✓ ' : '') + 'Day ' + d.n + ' · ' + d.t);
        a.href = '#daily';
        a.onclick = function (e) { e.preventDefault(); stopTimer(); view = d.n; render(); box.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
        li.appendChild(a); ul.appendChild(li);
      });
      w.appendChild(ul); all.appendChild(w);
    });
  }

  render();
  renderAll();
})();

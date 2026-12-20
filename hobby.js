// Hobbies panel on the home page: tabs, practice log, roadmap progress.
(function () {
  'use strict';

  /* tabs — add a hobby by adding a tab button + a .h-panel with matching ids */
  var tabs = document.querySelectorAll('.h-tabs [role="tab"]');
  tabs.forEach(function (tab) {
    tab.addEventListener('click', function () {
      tabs.forEach(function (t) {
        var on = t === tab;
        t.setAttribute('aria-selected', on ? 'true' : 'false');
        var p = document.getElementById(t.getAttribute('aria-controls'));
        if (p) p.hidden = !on;
      });
    });
  });

  function load(key, fallback) {
    try { var v = JSON.parse(localStorage.getItem(key)); return v == null ? fallback : v; } catch (e) { return fallback; }
  }
  function save(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) { /* storage off */ } }
  function ymd(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  /* practice log */
  var LOG = 'guitar-practice-log-v1';
  var doneBtn = document.getElementById('g-done');
  var week = document.getElementById('g-week');
  var streakEl = document.getElementById('g-streak');
  var DAYS = ['일', '월', '화', '수', '목', '금', '토'];

  function renderLog() {
    var log = load(LOG, {});
    var today = new Date();
    var todayKey = ymd(today);
    doneBtn.setAttribute('aria-pressed', log[todayKey] ? 'true' : 'false');
    doneBtn.textContent = log[todayKey] ? '✓ 오늘 연습함' : '오늘 연습 완료';

    week.innerHTML = '';
    for (var i = 6; i >= 0; i--) {
      var d = new Date(today); d.setDate(today.getDate() - i);
      var s = document.createElement('span');
      s.textContent = DAYS[d.getDay()];
      s.title = ymd(d);
      if (log[ymd(d)]) s.className = 'on';
      if (i === 0) s.className += ' today';
      week.appendChild(s);
    }

    // streak: consecutive days ending today (or yesterday, if today isn't logged yet)
    var n = 0, d2 = new Date(today);
    if (!log[todayKey]) d2.setDate(d2.getDate() - 1);
    while (log[ymd(d2)]) { n++; d2.setDate(d2.getDate() - 1); }
    var total = Object.keys(log).length;
    streakEl.textContent = (n ? n + '일 연속' : '연속 기록 없음') + ' · 총 ' + total + '일';
  }
  if (doneBtn) {
    doneBtn.addEventListener('click', function () {
      var log = load(LOG, {}), k = ymd(new Date());
      if (log[k]) delete log[k]; else log[k] = 1;
      save(LOG, log);
      renderLog();
    });
    renderLog();
  }

  /* roadmap progress + next item (checked on guitar/#roadmap) */
  var stages = window.GUITAR_ROADMAP || [];
  var prog = document.getElementById('g-progress');
  var next = document.getElementById('g-next');
  if (prog && stages.length) {
    var checked = load('guitar-roadmap-v1', {});
    var nextItem = null, nextStage = null;
    stages.forEach(function (st) {
      var done = st.items.filter(function (it) { return checked[it[0]]; }).length;
      var row = document.createElement('div'); row.className = 'row';
      var a = document.createElement('span'); a.textContent = st.t;
      var b = document.createElement('span'); b.textContent = done + '/' + st.items.length;
      var bar = document.createElement('div'); bar.className = 'bar';
      var fill = document.createElement('div'); fill.style.width = (100 * done / st.items.length) + '%';
      bar.appendChild(fill); row.appendChild(a); row.appendChild(b); row.appendChild(bar);
      prog.appendChild(row);
      if (!nextItem) {
        st.items.some(function (it) { if (!checked[it[0]]) { nextItem = it; nextStage = st; return true; } return false; });
      }
    });
    next.innerHTML = '';
    var link = document.createElement('a');
    link.href = 'guitar/#roadmap';
    if (nextItem) {
      link.textContent = nextItem[1];
      var sm = document.createElement('small'); sm.textContent = nextStage.t;
      next.appendChild(link); next.appendChild(sm);
    } else {
      link.textContent = '로드맵 완주! 다음 목표 정하기';
      next.appendChild(link);
    }
  }
})();

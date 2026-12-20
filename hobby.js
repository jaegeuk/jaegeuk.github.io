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

  /* today's lesson from the 84-day plan (guitar/plan.js) */
  var PLAN = window.GUITAR_PLAN;
  var todayBox = document.getElementById('g-today');
  var planState = load('guitar-plan-v1', {});
  var planDone = planState.done || {};
  if (PLAN && todayBox) {
    var cur = null;
    for (var i = 0; i < PLAN.days.length; i++) if (!planDone[PLAN.days[i].n]) { cur = PLAN.days[i]; break; }
    todayBox.innerHTML = '';
    if (!cur) {
      var fin = document.createElement('p');
      fin.innerHTML = '84일 플랜 완주! <a href="guitar/#daily">다시 보기</a>';
      todayBox.appendChild(fin);
    } else {
      var k = document.createElement('div'); k.className = 'h-kicker';
      k.textContent = 'Day ' + cur.n + ' / ' + PLAN.days.length + ' · ' + cur.week + '주차 · ' + cur.wt;
      var t = document.createElement('a'); t.className = 'h-title'; t.href = 'guitar/#daily'; t.textContent = cur.t;
      var g = document.createElement('p'); g.className = 'h-goal'; g.textContent = '통과 기준: ' + cur.g;
      var ol = document.createElement('ol'); ol.className = 'h-routine';
      var at = 0;
      cur.b.forEach(function (b) {
        var li = document.createElement('li');
        var sp = document.createElement('span'); sp.textContent = b[0] + '분';
        li.appendChild(sp);
        li.appendChild(document.createTextNode(' ' + b[1] + (b[3] ? ' · ♩' + b[3] : '')));
        ol.appendChild(li);
        at += b[0];
      });
      var go = document.createElement('a'); go.className = 'h-go'; go.href = 'guitar/#daily'; go.textContent = '레슨 시작 (타이머·메트로놈) →';
      [k, t, g, ol, go].forEach(function (e) { todayBox.appendChild(e); });
    }
  }

  /* song practice progress */
  var songEl = document.getElementById('g-song');
  if (songEl) {
    var sg = load('song-naneun-nabi-v1', {});
    var nDone = Object.keys(sg).length;
    songEl.textContent = '7단계 중 ' + nDone + '단계 완료';
  }

  /* progress: 84-day plan + roadmap stages (checked on guitar/#roadmap) */
  var stages = window.GUITAR_ROADMAP || [];
  var prog = document.getElementById('g-progress');
  function bar(label, done, total) {
    var row = document.createElement('div'); row.className = 'row';
    var a = document.createElement('span'); a.textContent = label;
    var b = document.createElement('span'); b.textContent = done + '/' + total;
    var bg = document.createElement('div'); bg.className = 'bar';
    var fill = document.createElement('div'); fill.style.width = (100 * done / total) + '%';
    bg.appendChild(fill); row.appendChild(a); row.appendChild(b); row.appendChild(bg);
    prog.appendChild(row);
  }
  if (prog) {
    if (PLAN) bar('84일 플랜', Object.keys(planDone).length, PLAN.days.length);
    var checked = load('guitar-roadmap-v1', {});
    stages.forEach(function (st) {
      bar(st.t, st.items.filter(function (it) { return checked[it[0]]; }).length, st.items.length);
    });
  }
})();

/* Automatic backup and sync: places and trips go to one file in the user's own Google Drive, through their Apps Script (calendar.gs).
   Every item carries the time it last changed; the newer one wins, on every device. Nothing here needs the pages to report what they changed:
   a scan compares the saved items with the last known state. */
(function () {
  'use strict';
  var STATE = 'places-sync', URLKEY = 'places-calendar-url', PLACES = 'places-v1', TRIPS = 'places-trips-v1';
  var page = null, timer = 0, busy = false, again = false, last = 0, status = { ok: null, text: '' };
  function get(k) { return JSON.parse(localStorage.getItem(k)); }
  function url() { try { return localStorage.getItem(URLKEY) || ''; } catch (e) { return ''; } }

  // one spelling for one content: key order, empty fields and the order of stops do not count as changes
  function canon(v) {
    if (Array.isArray(v)) {
      var l = v.map(canon);
      if (v.length && v.every(function (x) { return x && typeof x === 'object' && x.id; })) l.sort();
      return '[' + l.join() + ']';
    }
    if (v && typeof v === 'object') return '{' + Object.keys(v).sort().filter(function (k) { var x = v[k]; return x !== '' && x != null && x !== 0 && x !== false && !(Array.isArray(x) && !x.length); }).map(function (k) { return k + ':' + canon(v[k]); }).join() + '}';
    return JSON.stringify(v);
  }
  function hash(v) { var s = canon(v), h = 5381, g = 52711; for (var i = 0; i < s.length; i++) { h = (h * 33 ^ s.charCodeAt(i)) >>> 0; g = (g * 31 + s.charCodeAt(i)) >>> 0; } return h.toString(36) + g.toString(36); }

  // -> { items: { key: value }, state: { key: { u: time, h: hash, '' when deleted } } }
  function scan() {
    var p = get(PLACES), t = get(TRIPS), st = get(STATE) || {}, items = {}, now = Date.now();
    if (p && p.items) Object.keys(p.items).forEach(function (id) { items['p:' + id] = p.items[id]; });
    if (Array.isArray(t)) t.forEach(function (x) { if (x && x.id) items['t:' + x.id] = x; });
    Object.keys(items).forEach(function (k) { var h = hash(items[k]); if (!st[k] || st[k].h !== h) st[k] = { u: now, h: h }; });
    Object.keys(st).forEach(function (k) {
      if (items[k] || !st[k].h) return;
      // a whole list that is missing was lost, not deleted item by item: forget it here and let Drive bring it back
      if (k[0] === 'p' ? !(p && p.items) : !Array.isArray(t)) delete st[k]; else st[k] = { u: now, h: '' };
    });
    localStorage.setItem(STATE, JSON.stringify(st));
    return { items: items, state: st };
  }
  function apply(list) {                                   // newer versions from Drive -> this browser
    var s = scan(), st = s.state, p = get(PLACES) || {}, t = get(TRIPS), n = 0;
    p.items = p.items || {}; p.gone = p.gone || {}; t = Array.isArray(t) ? t : [];
    list.forEach(function (e) {
      var m = /^([pt]):(.+)$/.exec(e && e.k), id = m && m[2]; if (!m || !(e.u > (st[e.k] ? st[e.k].u : 0))) return;
      var v = e.v && typeof e.v === 'object' && e.v.id === id ? e.v : null, h = v ? hash(v) : '';
      if (!st[e.k] ? h : st[e.k].h !== h) n++;
      st[e.k] = { u: e.u, h: h };
      if (m[1] === 'p') { if (v) { p.items[id] = v; delete p.gone[id]; } else delete p.items[id]; }
      else { var i = t.findIndex(function (x) { return x.id === id; }); if (v) { if (i < 0) t.push(v); else t[i] = v; } else if (i >= 0) t.splice(i, 1); }
    });
    localStorage.setItem(PLACES, JSON.stringify(p)); localStorage.setItem(TRIPS, JSON.stringify(t)); localStorage.setItem(STATE, JSON.stringify(st));
    return n;
  }

  function tell(ok, text) { status = { ok: ok, text: text }; if (page && page.status) page.status(status); }
  function clock() { var d = new Date(); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
  function why(d) {
    var e = d && d.error;
    if (e === 'busy') return '다른 기기가 저장하는 중이에요. 잠시 뒤 다시 해 볼게요.';
    if (e === 'file') return 'Drive의 백업 파일을 읽을 수 없어 멈췄어요. 이 기기의 내용은 그대로예요.';
    if (e === 'permission') return 'Drive 권한이 없어요. Apps Script에서 함수 setup을 고르고 실행을 눌러 허용해 주세요.';
    if (e && d.v) return 'Drive에 저장하지 못했어요. 잠시 뒤 다시 해 볼게요.';
    return '연결된 주소가 아직 예전 코드예요. Apps Script의 배포 관리에서 연필 → 새 버전으로 배포해 주세요. "새 배포"를 하셨다면 연결을 끊고 새 주소를 넣어 주세요.';
  }
  function now() {
    clearTimeout(timer); timer = 0;
    var to = url();
    if (!to) { tell(null, ''); return Promise.resolve(); }
    if (busy) { again = true; return Promise.resolve(); }
    var s; try { s = scan(); } catch (e) { tell(false, '이 브라우저의 저장 공간을 읽을 수 없어요.'); return Promise.resolve(); }
    busy = true; last = Date.now();
    var body = JSON.stringify({ sync: Object.keys(s.state).map(function (k) { return { k: k, u: s.state[k].u, v: s.items[k] || null }; }) });
    return fetch(to, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: body, keepalive: body.length < 20000 })
      .then(function (r) { return r.json(); }).then(function (d) {
        if (to !== url()) return;
        if (!d || !Array.isArray(d.sync)) { tell(false, why(d)); return; }
        if (d.sync.length && page && page.busy()) { later(5000); return; }        // someone is typing: take it in afterwards
        var n = d.sync.length ? apply(d.sync) : 0;
        tell(true, clock() + '에 Drive에 저장했어요.');
        if (n && page) page.reload();
      }).catch(function () { tell(false, 'Drive에 연결하지 못했어요. 인터넷이 되면 다시 저장할게요.'); })
      .then(function () { busy = false; if (again) { again = false; later(1500); } });
  }
  function later(ms) { clearTimeout(timer); timer = setTimeout(now, ms); }

  window.Sync = {
    // page: { reload(), busy(), status(s) }
    start: function (p) {
      page = p; if (url()) later(800);
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () { /* only a wish */ });
      document.addEventListener('visibilitychange', function () {
        if (document.hidden) { if (timer) now(); } else if (Date.now() - last > 60000) later(300);
      });
      window.addEventListener('online', function () { later(500); });
    },
    changed: function () { try { scan(); } catch (e) { /* storage off */ } if (url()) later(3000); },
    now: now, status: function () { return status; }
  };
})();

/* The search box on the first screen: ask in plain words. Real shops around the spot are collected from OpenStreetMap first,
   Gemini (through the user's own script) picks among them and the saved places; anything else it names must be found on the map to be shown.
   Without Gemini the words are matched by rules (wish.js) and by name. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var K = window.PlacesKit, el = K.el, btn = K.btn, link = K.link, log = saved0(), last = [], job = 0, host = null, layer = null;
  function saved0() { try { var l = JSON.parse(localStorage.getItem('places-asklog')); return Array.isArray(l) ? l.slice(-200) : []; } catch (e) { return []; } }
  function store(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function url() { return store('places-calendar-url'); }
  function str(v, n) { return String(v == null ? '' : v).slice(0, n); }
  function dist(a, b) { return L.latLng(a).distanceTo(b); }

  // shops and sights around p, best documented and nearest first
  function around(p, want, m) {
    var a = '(around:' + m + ',' + p[0].toFixed(5) + ',' + p[1].toFixed(5) + ');';
    var q = (want ? want.q : ['["amenity"~"^(restaurant|cafe|fast_food|bar|pub|ice_cream|food_court)$"]', '["shop"~"^(bakery|pastry|mall|department_store|books)$"]', '["tourism"~"^(attraction|museum|gallery|viewpoint|zoo|aquarium|theme_park)$"]', '["leisure"~"^(park|garden|water_park)$"]']);
    return K.osm(q.map(function (f) { return 'nwr["name"]' + f + a; }).join(''), 400).then(function (l) {
      var seen = {};
      return l.map(function (e) {
        var t = e.tags || {}, c = e.center || e; if (c.lat == null) return null;
        var type = t.amenity || t.shop || t.tourism || t.leisure || t.natural || t.historic || '';
        var x = { name: t['name:ko'] || t.name, local: t.name, lat: c.lat, lng: c.lon, type: type, kind: want ? want.kind : K.guess(type), cuisine: str(t.cuisine, 40).replace(/_/g, ' '), hours: str(t.opening_hours, 80),
          tel: str(t.phone || t['contact:phone'], 40).split(';')[0], web: K.http(str(t.website || t['contact:website'], 300)), addr: [[t['addr:housenumber'], t['addr:street']].filter(Boolean).join(' '), t['addr:city']].filter(Boolean).join(', ') };
        x.km = dist(p, [x.lat, x.lng]) / 1000;
        x.score = (t.wikidata ? 1 : 0) + (x.web ? 0.6 : 0) + (x.hours ? 0.4 : 0) + (x.cuisine ? 0.3 : 0) - x.km * 0.8;
        return x;
      }).filter(function (x) { var k = x && x.name + Math.round(x.lat * 500) + Math.round(x.lng * 500); return x && !seen[k] && (seen[k] = true); }).sort(function (a, b) { return b.score - a.score; });
    });
  }
  function nearby(p, want) {
    return [1500, 5000, 15000].reduce(function (q, m) { return q.then(function (l) { return l.length >= 8 ? l : around(p, want, m).then(function (n) { return n.length ? n : l; }); }); }, Promise.resolve([]));
  }

  function context(p, town, near) {
    var own = host.mine().slice(0, 150).map(function (x) { return { id: x.id, name: x.name, kind: x.kind, star: x.star || 0, memo: str(x.memo, 80), addr: str(x.addr, 60), km: p && x.lat != null ? +(dist(p, [x.lat, x.lng]) / 1000).toFixed(1) : null }; });
    var list = near.slice(0, 90).map(function (x, i) { return { n: i, name: x.name, type: x.type, cuisine: x.cuisine || undefined, hours: x.hours || undefined, km: +x.km.toFixed(1) }; });
    return { town: town, nearby: list, saved: own };
  }
  function gemini(text, p, town, near, want) {
    var x = context(p, town, near), own = x.saved, list = x.nearby;
    var c = window.AbortController ? new AbortController() : null, timer = setTimeout(function () { if (c) c.abort(); }, 90000);
    var d = new Date(), body = { text: text, log: log.slice(-3), wants: window.Wish.labels, find: { town: town, now: d.toLocaleString('ko-KR', { weekday: 'long', hour: 'numeric', minute: '2-digit', month: 'long', day: 'numeric' }), nearby: list, saved: own } };
    return fetch(url(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, signal: c ? c.signal : undefined, body: JSON.stringify(body) }).then(function (r) { return r.json(); })
      .then(function (a) { clearTimeout(timer); if (!a || a.error) throw { ai: (a && a.error) || 'busy' }; if (!Array.isArray(a.places)) throw { ai: 'old' }; return a; }, function () { clearTimeout(timer); throw { ai: 'busy' }; });
  }
  // the newer way first; a script that does not know it yet gets the older request
  function read(text, p, town, near, want) {
    if (!window.Brain.on()) return gemini(text, p, town, near, want);
    return window.Brain.find(text, context(p, town, near), log).then(function (a) { a.places = Array.isArray(a.places) ? a.places : []; return a; }, function (e) {
      if (!e || e.ai !== 'old') throw e;
      if (window.Wish.isTrip(text)) return { action: 'rule' };
      return gemini(text, p, town, near, want);
    });
  }
  // what Gemini named -> places that exist
  function check(a, near, p) {
    var out = [], where = str(a.where, 80).trim(), spot = where ? K.lookup(where).then(function (r) { return r.length ? K.okPos(r[0].lat, r[0].lon) : null; }).catch(function () { return null; }) : Promise.resolve(p);
    return spot.then(function (c) {
      return a.places.slice(0, 8).reduce(function (q, x) {
        return q.then(function () {
          if (!x) return;
          var n = near[x.n], why = str(x.why, 100);
          if (typeof x.n === 'number' && n) { out.push(Object.assign({}, n, { why: why })); return; }
          var name = str(x.local || x.name, 100).trim(); if (!name || (where && !c)) return;
          return K.search(name, c, true).then(function (l) {
            var hit = l.filter(function (y) { return !c || y.far < 6e4; })[0];
            if (hit) out.push({ name: str(x.name, 100) || hit.name, lat: hit.lat, lng: hit.lng, addr: hit.addr, type: hit.type, kind: hit.kind, why: why, km: p ? dist(p, [hit.lat, hit.lng]) / 1000 : null });
          }).catch(function () { /* not shown */ });
        });
      }, Promise.resolve());
    }).then(function () { return out; });
  }
  function simple(text, p, want) {
    var words = text.replace(/(근처|주변|가까운|맛있는|좋은|추천|찾아|알려|보여|어디|있어|있나|해줘|해 줘|줘|좀|여기|내|의|에서|에|\?|!)/g, ' ').replace(/\s+/g, ' ').trim();
    var kinds = p && want ? nearby(p, want).catch(function () { return null; }) : Promise.resolve([]);
    return kinds.then(function (l) {
      if (l === null) throw 'net';
      if (l.length) return l.slice(0, 6);
      return words.length < 2 ? [] : K.search(words, p, true).then(function (r) { return r.slice(0, 6).map(function (x) { x.km = x.far != null ? x.far / 1000 : null; return x; }); });
    });
  }

  // a plan or a way belongs to the trip page; what was just suggested goes along
  function hand(text, ai) {
    return host.here().catch(function () { return null; }).then(function (p) {
        try { sessionStorage.setItem('places-plan', JSON.stringify({ text: text, ai: ai || null, here: p, log: log.slice(-3), picks: last.map(function (x) { return { name: x.name, kind: x.kind, lat: x.lat, lng: x.lng, addr: x.addr, tel: x.tel, web: x.web, memo: x.why || '' }; }) })); } catch (e) { return; }
        location.href = 'trip.html#plan';
      });
  }
  function ask(text) {
    text = text.trim(); if (!text) return;
    if (!window.Brain.on() && window.Wish.isTrip(text)) return hand(text);     // with Gemini on, it decides
    var my = ++job, box = $('answer'), smart = store('places-ai') === '1' && url(), order = window.Wish.read(text, 1)[0] || {}, want = order.want && order.want.q.length ? order.want : null, p = null;
    box.textContent = ''; box.scrollTop = 0; document.querySelector('.p-side').scrollTop = 0; layer.clearLayers(); $('ask-go').disabled = true;
    var you = el('p', 't-say t-me', text), it = el('p', 't-say t-it', '찾는 중…'), ul = el('ul', 'p-list'), wrap = el('div', 'a-talk');
    wrap.appendChild(you); wrap.appendChild(it); box.appendChild(wrap); box.appendChild(ul);
    function live() { return my === job; }
    return host.here().catch(function () { return null; }).then(function (h) {
      p = h; if (!smart) return null;
      return Promise.all([p ? nearby(p, want).catch(function () { return []; }) : [], p ? K.nameAt(p).catch(function () { return ''; }) : '']).then(function (r) {
        if (!live()) return null;
        it.textContent = '생각하는 중…';
        return read(text, p, r[1], r[0], want).then(function (a) {
          if (a.action && a.action !== 'find' && live()) { it.textContent = '여행 화면으로 옮겨서 넣을게요…'; hand(text, a.action === 'rule' ? null : { action: a.action, place: a.place, date: a.date, days: a.days, route: a.route }); return new Promise(function () { /* leaving the page */ }); }
          if (live()) it.textContent = str(a.reply, 600) || '찾아봤어요.';
          var mine = host.mine(), saved = (Array.isArray(a.saved) ? a.saved : []).map(function (id) { return mine.filter(function (x) { return x.id === id; })[0]; }).filter(Boolean).slice(0, 8);
          return check(a, r[0], p).then(function (l) { return { saved: saved, list: l, say: it.textContent, by: a.model }; });
        });
      });
    }).then(function (r) { return r; }, function (e) { return { fail: e && e.ai === 'old' ? '스크립트가 예전 코드라 간단히 찾았어요. 최신 코드로 바꾸면 AI가 답해요.' : window.Brain.why(e && e.ai) + ' 간단히 찾았어요.' }; }).then(function (r) {
      if (!live()) return;
      if (r && !r.fail) return r;
      var q = text.replace(/\s/g, '').toLowerCase(), saved = host.mine().filter(function (x) { return x.name.length > 1 && q.indexOf(x.name.replace(/\s/g, '').toLowerCase()) >= 0; });
      return simple(text, p, want).then(function (l) { return { saved: saved, list: l, say: (r ? r.fail + '\n' : '') + (l.length || saved.length ? (want ? want.label + ' ' : '') + (p ? '가까운 곳부터 보여드려요.' : '이런 곳이 있어요. 위치를 켜면 가까운 곳부터 보여요.') : '못 찾았어요. "근처 카페"나 가게 이름으로 써 보세요.') }; });
    }).then(function (r) {
      if (!live() || !r) return;
      it.textContent = r.say + (r.by && !r.list.length && !r.saved.length ? '' : '');
      if (r.by) it.appendChild(el('span', 't-by', window.Brain.modelName(r.by)));
      if (!url() || store('places-ai') !== '1') { var tip = el('span', 't-by', 'AI를 연결하면 말하듯이 물어볼 수 있어요. '), a = el('a', '', '연결하기'); a.href = 'trip.html#settings'; tip.appendChild(a); it.appendChild(tip); }
      var names = r.list.concat(r.saved).slice(0, 8).map(function (x, n) { return (n + 1) + '. ' + x.name; }).join(', ');
      log.push({ me: str(text, 500), it: str(r.say, 600) + (names ? '\n보여준 곳: ' + names : ''), at: Date.now() }); try { localStorage.setItem('places-asklog', JSON.stringify(log.slice(-200))); } catch (e) { /* this visit only */ }
      last = r.list.concat(r.saved.filter(function (x) { return x.lat != null; })).slice(0, 8);
      if (last.length > 1) wrap.appendChild(btn('p-btn a-plan', '이대로 일정에 넣기', function () { hand('추천해준 곳으로 일정 넣어줘', { action: 'plan' }); }));
      r.saved.forEach(function (x) { ul.appendChild(savedCard(x)); });
      r.list.forEach(function (x, i) { ul.appendChild(card(x, i + 1)); });
      var pts = r.list.concat(r.saved).filter(function (x) { return x.lat != null; }).map(function (x) { return [x.lat, x.lng]; });
      if (pts.length) host.view(pts);
      if (r.list.length || r.saved.length) box.appendChild(btn('p-btn a-clear', '결과 지우기', clear));
    }).catch(function () { if (live()) it.textContent = '지금은 찾을 수 없어요. 잠시 뒤 다시 해 보세요.'; }).then(function () { if (live()) $('ask-go').disabled = false; });
  }
  function clear() { job++; last = []; $('answer').textContent = ''; layer.clearLayers(); $('ask-go').disabled = false; }
  function savedCard(x) {
    var li = el('li'); li.appendChild(btn('p-name', K.kind(x.kind)[2] + ' ' + x.name, function () { host.select(x.id); }));
    li.appendChild(el('p', 'p-meta', ['가본 곳', x.star ? '★'.repeat(x.star) : '', x.memo].filter(Boolean).join(' · '))); return li;
  }
  function card(x, n) {
    var li = el('li'), at = [x.lat, x.lng], map = 'https://www.google.com/maps/search/' + encodeURIComponent(x.local || x.name) + '/@' + x.lat.toFixed(6) + ',' + x.lng.toFixed(6) + ',18z';
    li.appendChild(btn('p-name', n + '. ' + x.name, function () { host.go(at); }));
    li.appendChild(el('p', 'p-meta', [K.typeName(x.type), x.cuisine, x.km != null ? K.far(x.km * 1000) : '', x.addr].filter(Boolean).join(' · ')));
    if (x.why) li.appendChild(el('p', 'p-memo', x.why));
    var l = el('div', 'p-links');
    l.appendChild(link('별점·리뷰 (구글 맵)', map));
    if (x.tel) { var a = el('a', '', '전화'); a.href = 'tel:' + x.tel.replace(/[^\d+]/g, ''); l.appendChild(a); }
    if (x.kind === 'food') l.appendChild(btn('', '예약 방법', function () { window.Booking.open({ name: x.name, kind: x.kind, lat: x.lat, lng: x.lng, tel: x.tel, web: x.web, map: map }); }));
    l.appendChild(btn('', '+ 가본 곳', function () { host.add({ name: x.name, kind: x.kind, lat: x.lat, lng: x.lng, addr: x.addr || '' }); }));
    li.appendChild(l);
    L.marker(at, { icon: L.divIcon({ className: '', html: '<div class="t-num a-num">' + n + '</div>', iconSize: [30, 30] }), title: x.name, alt: x.name, zIndexOffset: 500 }).addTo(layer).on('click', function () { li.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); });
    return li;
  }
  window.Ask = {
    // host: { map, here() -> Promise, mine(), select(id), go(at), view(points), add(place) }
    start: function (h) {
      host = h; layer = L.layerGroup().addTo(h.map);
      $('ask').addEventListener('submit', function (e) { e.preventDefault(); var t = $('q').value; $('q').value = ''; $('q').blur(); h.typed(); ask(t); });
      ['근처 맛집', '오늘 일정 짜줘', '조용한 카페', '아이랑 갈 만한 곳', '별점 높았던 곳 어디였지?'].forEach(function (t) { $('ask-ex').appendChild(btn('', t, function () { ask(t); })); });
    }
  };
})();

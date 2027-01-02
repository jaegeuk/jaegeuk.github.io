/* One day of a trip drawn on the map: round badges by kind, labels with time, name and address that never cover each other,
   the way along real streets with walking or driving minutes. Streets come from the FOSSGIS OSRM servers (at most one request a second);
   until they answer, or when they do not, the way is a dashed straight line. */
(function () {
  'use strict';
  var K = window.PlacesKit, el = K.el, map = null, layer = null, cache = {}, queue = Promise.resolve(), queue2 = Promise.resolve(), job = 0, now = null;
  var COLOR = { food: '#d9482b', cafe: '#8a5a33', see: '#2f8157', 'do': '#7a4bb3', stay: '#1f5fa8', move: '#5d6470' };
  var WALK = 1800;                                         // metres; further than this counts as a ride
  function esc(t) { var d = document.createElement('div'); d.textContent = t; return d.innerHTML.replace(/"/g, '&quot;'); }

  /* ---- streets ---- */
  function fetchWay(mode, pts) {
    var k = mode + pts.map(function (p) { return p[1].toFixed(5) + ',' + p[0].toFixed(5); }).join(';');
    if (cache[k]) return cache[k];
    var run = queue.then(function () {
      var t = Date.now();
      return fetch('https://routing.openstreetmap.de/routed-' + mode + '/route/v1/driving/' + k.slice(mode.length) + '?overview=false&steps=true&geometries=geojson').then(function (r) { if (!r.ok) throw r; return r.json(); }).then(function (d) {
        return { t: t, legs: d.routes[0].legs.map(function (l) {
          var line = []; l.steps.forEach(function (s) { s.geometry.coordinates.forEach(function (c) { line.push([c[1], c[0]]); }); });
          return { m: l.distance, s: l.duration, line: line };
        }) };
      });
    });
    queue = run.catch(function () { /* the next one may work */ }).then(function () { return new Promise(function (ok) { setTimeout(ok, 1100); }); });
    cache[k] = run; run.catch(function () { delete cache[k]; });
    return run;
  }
  // air: which legs are flown; the rest is asked in pieces between the flights
  function legs(pts, air, tell) {
    if (!air || !air.some(Boolean)) return roads(pts, tell);
    var all = pts.slice(1).map(function (p, i) { return air[i] ? { mode: 'air', gone: air[i] === 'none', line: [] } : null; }), from = 0;
    for (var i = 0; i < pts.length; i++) if (i === pts.length - 1 || air[i]) { piece(from, pts.slice(from, i + 1)); from = i + 1; }
    function piece(at0, part) { roads(part, function (l) { l.forEach(function (x, k) { all[at0 + k] = x; }); tell(all.slice()); }); }
  }
  function roads(pts, tell) {                               // tell(list) twice at most: on foot first, then with the rides
    if (pts.length < 2) return;
    fetchWay('foot', pts).then(function (f) {
      var out = f.legs.map(function (l) { return { mode: 'walk', m: l.m, s: l.s, line: l.line }; });
      if (!out.some(function (l) { return l.m > WALK; })) { tell(out); return; }
      tell(out.map(function (l) { return l.m > WALK ? null : l; }));
      return fetchWay('car', pts).then(function (c) { tell(out.map(function (l, i) { return l.m > WALK ? { mode: 'car', m: c.legs[i].m, s: c.legs[i].s, line: c.legs[i].line } : l; })); });
    }).catch(function () { /* straight lines stay */ });
  }
  function mins(s) { var m = Math.max(1, Math.round(s / 60)); return m < 60 ? m + '분' : Math.floor(m / 60) + '시간' + (m % 60 ? ' ' + m % 60 + '분' : ''); }
  function legText(l) { return l.mode === 'air' ? '✈️ 비행기로 이동' : (l.mode === 'walk' ? '🚶 걸어서 ' : '🚗 차로 ') + mins(l.s) + ' · ' + K.far(l.m); }

  /* ---- drawing ---- */
  function icon(html, w, h, ax, ay, cls) { return L.divIcon({ className: cls || '', html: html, iconSize: [w, h], iconAnchor: [ax, ay] }); }
  function measure(html) { var d = document.getElementById('m-measure') || document.body.appendChild(Object.assign(el('div', 'm-measure'), { id: 'm-measure' })); d.innerHTML = html; var b = d.firstChild.getBoundingClientRect(); return [Math.ceil(b.width), Math.ceil(b.height)]; }
  function forms(s) {                                      // from everything to almost nothing
    var t = s.time ? '<b>' + esc(s.time) + '</b>' : '', n = '<strong>' + esc(s.name) + '</strong>', a = s.where ? '<span>' + esc(s.where) + '</span>' : '', b = s.book === 'done' ? '<i class="ok">예약함</i>' : s.book === 'need' ? '<i>예약 필요</i>' : '';
    var top = t || b ? '<div>' + t + b + '</div>' : '', wrap = function (x, c) { return '<div class="m-label ' + c + '" style="--k:' + COLOR[s.kind] + '">' + x + '</div>'; };
    var l = []; if (a) l.push(wrap(top + n + a, 'm-full')); l.push(wrap(top + n, '')); if (t) l.push(wrap('<div>' + t + '</div>', 'm-time')); return l;
  }
  function hitAny(b, all) { return all.some(function (o) { return b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]; }); }

  function paint() {
    if (!now) return;
    layer.clearLayers();
    var size = map.getSize(), px = function (p) { return map.latLngToContainerPoint(p); }, taken = [[0, 0, 60, 100], [size.x - 108, 0, size.x, 60], [size.x - 124, size.y - 82, size.x, size.y]];
    // the way
    now.pts.slice(1).forEach(function (p, i) {
      if (now.legs[i] && now.legs[i].gone) return;         // what lies between is not known: no line across it
      var l = now.legs[i], line = l && l.line.length > 1 ? [now.pts[i]].concat(l.line, [p]) : [now.pts[i], p], o = { lineCap: 'round', lineJoin: 'round', interactive: false };
      L.polyline(line, Object.assign({ color: '#fff', weight: 9, opacity: 0.95 }, o)).addTo(layer);
      L.polyline(line, Object.assign({ color: l && l.mode === 'air' ? '#7d8794' : l && l.mode === 'car' ? '#3b6fd1' : '#ef6a4a', weight: l && l.mode === 'air' ? 3 : 5, dashArray: l && l.mode !== 'air' ? (l.mode === 'walk' ? '1 9' : null) : '7 9' }, o)).addTo(layer);
      now.mid[i] = arrows(line, px);
    });
    // badges
    var spots = now.stops.map(function (s) { var c = px([s.lat, s.lng]); s.c = c; s.at = null; s.on = c.x >= 0 && c.y >= 0 && c.x <= size.x && c.y <= size.y; s.in = c.x > -20 && c.y > -20 && c.x < size.x + 20 && c.y < size.y + 20; if (s.in) taken.push([c.x - 18, c.y - 18, c.x + 18, c.y + 18]); return s; });
    // the stop that comes after the ones in sight: one box at the edge of the map, on the side where it lies
    var nx = after(spots), box = nx && edge(nx, size, taken); if (box) taken.push(box.b);
    // labels, only for what is in sight now: a time for each first, then the name, then the address, wherever there is room
    var pool = spots.filter(function (s) { return s.on; }), room = size.x * size.y / Math.max(1, pool.length);
    pool.forEach(function (s) { s.f = forms(s).map(function (h) { return { h: h, wh: measure(h) }; }); });
    function fit(s, f) {
      var others = taken.concat(pool.filter(function (o) { return o !== s && o.at; }).map(function (o) { return o.at.b; })), w = f.wh[0], h = f.wh[1], x = s.c.x, y = s.c.y;
      var tries = [[x + 21, y - h / 2], [x - 21 - w, y - h / 2], [x - w / 2, y + 21], [x - w / 2, y - 21 - h], [x + 14, y + 14], [x + 14, y - 14 - h], [x - 14 - w, y + 14], [x - 14 - w, y - 14 - h]];
      for (var i = 0; i < tries.length; i++) {
        var b = [tries[i][0], tries[i][1], tries[i][0] + w, tries[i][1] + h];
        if (b[0] < 4 || b[1] < 4 || b[2] > size.x - 4 || b[3] > size.y - 4 || hitAny(b, others)) continue;
        s.at = { b: b, h: f.h }; return true;
      }
      return false;
    }
    [3, 2, 1].forEach(function (level) {                   // level 1 is the longest form
      if (level === 1 && room < 22000 && !now.stops[0].open) return;             // addresses only when the map is not crowded
      pool.forEach(function (s) { var f = s.f[level - 1 - (s.where ? 0 : 1)] || (level === 3 && s.f[s.f.length - 1]); if (f) fit(s, f); });
    });
    spots.forEach(function (s) {
      var g = K.kind(s.kind)[2]; if (s.icon) g = s.icon; else if (s.kind === 'stay') g = '🏨'; else if (s.kind === 'move') g = '🚆';
      var html = '<div class="m-dot" style="--k:' + COLOR[s.kind] + '">' + g + (s.n ? '<em>' + s.n + '</em>' : '') + '</div>';
      L.marker([s.lat, s.lng], { icon: icon(html, 36, 36, 18, 18), title: s.name, alt: s.name, zIndexOffset: 300 }).addTo(layer).on('click', function () { pop(s); });
      if (s.at) L.marker([s.lat, s.lng], { icon: icon(s.at.h, s.at.b[2] - s.at.b[0], s.at.b[3] - s.at.b[1], s.c.x - s.at.b[0], s.c.y - s.at.b[1]), keyboard: false, zIndexOffset: 200 }).addTo(layer).on('click', function () { pop(s); });
    });
    if (box) L.marker(map.containerPointToLatLng([box.b[0], box.b[1]]), { icon: icon(box.h, box.b[2] - box.b[0], box.b[3] - box.b[1], 0, 0), title: '다음 일정 ' + nx.name, alt: '다음 일정 ' + nx.name, zIndexOffset: 400 }).addTo(layer).on('click', function () { map.setView([nx.lat, nx.lng], map.getZoom()); });
    // minutes on the way, only where nothing is in their place
    var busy = taken.concat(pool.filter(function (s) { return s.at; }).map(function (s) { return s.at.b; }));
    now.legs.forEach(function (l, i) {
      var m = now.mid[i]; if (!l || !m) return;
      var h = '<div class="m-min">' + (l.mode === 'air' ? '✈️' : (l.mode === 'walk' ? '🚶 ' : '🚗 ') + mins(l.s)) + '</div>', wh = measure(h), b = [m.x - wh[0] / 2, m.y - wh[1] / 2, m.x + wh[0] / 2, m.y + wh[1] / 2];
      if (b[0] < 2 || b[1] < 2 || b[2] > size.x - 2 || b[3] > size.y - 2 || hitAny(b, busy)) return;
      busy.push(b); L.marker(map.containerPointToLatLng(m), { icon: icon(h, wh[0], wh[1], wh[0] / 2, wh[1] / 2), interactive: false, keyboard: false, zIndexOffset: 100 }).addTo(layer);
    });
  }
  function after(spots) {                                  // between two stops, with none in sight, it stays the one after the last seen
    var on = spots.filter(function (s) { return s.on && s.n; }); if (on.length) now.last = Math.max.apply(null, on.map(function (s) { return s.n; }));
    return now.last && spots.filter(function (s) { return s.n === now.last + 1 && !s.on; })[0] || null;
  }
  function edge(s, size, taken) {
    var from = now.stops.filter(function (o) { return o.n === now.last; })[0], p = from && from.on ? from.c : L.point(size.x / 2, size.y / 2), dx = s.c.x - p.x, dy = s.c.y - p.y, leg = null;
    now.pts.slice(1).forEach(function (q, i) { var a = now.pts[i]; if (from && q[0] === s.lat && q[1] === s.lng && a[0] === from.lat && a[1] === from.lng) leg = now.legs[i]; });
    var h = '<div class="m-label m-next" style="--k:' + COLOR[s.kind] + '"><div><svg viewBox="0 0 16 16" aria-hidden="true" style="transform:rotate(' + (Math.atan2(dy, dx) * 180 / Math.PI).toFixed(0) + 'deg)"><path d="M2 8h10M8 3.5L12.5 8 8 12.5"/></svg><em>다음</em>' + (s.time ? '<b>' + esc(s.time) + '</b>' : '') + '</div><strong>' + esc(s.name) + '</strong>' + (leg ? '<span>' + (leg.mode === 'air' ? '✈️ 비행기로' : (leg.mode === 'walk' ? '🚶 ' : '🚗 ') + mins(leg.s)) + '</span>' : '') + '</div>';
    var wh = measure(h), w = wh[0], t = wh[1], maxX = size.x - w - 6, maxY = size.y - t - 6; if (maxX < 6 || maxY < 6) return null;
    // where the straight way there leaves the map
    var k = Math.min(dx > 0 ? (size.x - p.x) / dx : dx < 0 ? -p.x / dx : Infinity, dy > 0 ? (size.y - p.y) / dy : dy < 0 ? -p.y / dy : Infinity), X = p.x + dx * k - w / 2, Y = p.y + dy * k - t / 2, best = null;
    for (var x = 6; x <= maxX + 11; x += 12) for (var y = 6; y <= maxY + 11; y += 12) {
      var a = Math.min(x, maxX), c = Math.min(y, maxY), b = [a, c, a + w, c + t], d = Math.hypot(a - X, c - Y); if ((!best || d < best.d) && !hitAny(b, taken)) best = { b: b, d: d, h: h };
    }
    return best;
  }
  // small chevrons that show the direction; returns the middle of the line on screen
  function arrows(line, px) {
    var p = line.map(px), len = 0, seg = [], out = null, i;
    for (i = 1; i < p.length; i++) { var d = p[i].distanceTo(p[i - 1]); seg.push(d); len += d; }
    function along(t) { var w = len * t; for (var j = 0; j < seg.length; j++) { if (w <= seg[j] && seg[j]) { var r = w / seg[j]; return { x: p[j].x + (p[j + 1].x - p[j].x) * r, y: p[j].y + (p[j + 1].y - p[j].y) * r }; } w -= seg[j]; } return p[p.length - 1]; }
    if (len < 70 || len > 20000) return len >= 40 && len < 20000 ? L.point(along(0.5)) : null;
    [0.27, 0.77].forEach(function (t) {
      var a = along(t), z = along(Math.min(1, t + 8 / len)), deg = Math.atan2(z.y - a.y, z.x - a.x) * 180 / Math.PI;
      L.marker(map.containerPointToLatLng([a.x, a.y]), { icon: icon('<svg class="m-arrow" viewBox="0 0 16 16" style="transform:rotate(' + deg.toFixed(0) + 'deg)"><path d="M4 2l8 6-8 6 2-6z"/></svg>', 16, 16, 8, 8), interactive: false, keyboard: false, zIndexOffset: 50 }).addTo(layer);
    });
    out = along(0.5); return L.point(out.x, out.y);
  }
  function pop(s) {
    if (s.open) return s.open();                           // a whole trip, in the list of trips
    var b = el('div'), l = el('div', 'p-links');
    b.appendChild(el('strong', 'p-pop-name', s.name));
    b.appendChild(el('p', 'p-meta', [s.time, s.book === 'done' ? '예약함' : s.book === 'need' ? '예약 필요' : ''].filter(Boolean).join(' · ')));
    if (s.where) b.appendChild(el('p', 'p-meta', s.where));
    if (s.map) l.appendChild(K.link('구글 맵', s.map));
    if (s.show) l.appendChild(K.btn('', '일정에서 보기', function () { map.closePopup(); s.show(); }));
    b.appendChild(l);
    L.popup({ className: 'p-pop', maxWidth: 260, minWidth: 180, offset: [0, -12] }).setLatLng([s.lat, s.lng]).setContent(b).openOn(map);
  }

  window.TripMap = {
    // seconds and metres by car, or null
    ride: function (a, b) { return fetchWay('car', [a, b]).then(function (r) { return r.legs[0]; }).catch(function () { return null; }); },
    mins: mins,
    legText: legText,
    start: function (m) {
      map = m; layer = L.layerGroup().addTo(map);
      map.on('zoomend moveend resize', paint);
      map.attributionControl.addAttribution('경로 <a href="https://routing.openstreetmap.de/about.html">FOSSGIS OSRM</a> · <a href="https://www.openstreetmap.org/fixthemap">지도 고치기</a>');
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(paint);
    },
    clear: function () { job++; now = null; if (layer) layer.clearLayers(); },
    // stops: { name, (icon, open: a tap does this instead of a small card) time, where, kind, lat, lng, n, book, map, show }; pts: the way in order; told(legs) when streets are known
    draw: function (stops, pts, told, air) {
      var my = ++job; now = { stops: stops, pts: pts, legs: (air || []).map(function (x) { return x ? { mode: 'air', gone: x === 'none', line: [] } : null; }), mid: [] }; paint();
      legs(pts, air, function (l) { if (my !== job) return; now.legs = l; paint(); told(l); });
    },
    // an address for a spot that has none
    address: function (p) {
      var run = queue2.then(function () { return fetch('https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&accept-language=' + window.PlacesKit.tongue(p) + '&lat=' + p[0].toFixed(5) + '&lon=' + p[1].toFixed(5)); }).then(function (r) { if (!r.ok) throw r; return r.json(); }).then(function (d) {
        var a = d.address || {}, st = (/^(us|ca|gb|ie|au|nz|fr|sg)$/.test(a.country_code) ? [a.house_number, a.road] : [a.road, a.house_number]).filter(Boolean).join(' ');
        return [st, a.neighbourhood || a.quarter || a.suburb, a.city || a.town || a.village].filter(function (x, i, l) { return x && l.indexOf(x) === i; }).join(', ');
      });
      queue2 = run.catch(function () { /* go on */ }).then(function () { return new Promise(function (ok) { setTimeout(ok, 1100); }); });
      return run;
    }
  };
})();

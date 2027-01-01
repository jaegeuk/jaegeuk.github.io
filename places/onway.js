/* A place to eat on the way: real restaurants along the real road, and clock times worked out here, never by the AI.
   All times are minutes after midnight, all durations minutes. */
(function () {
  'use strict';
  var K = window.PlacesKit, EARLY = 20, SLACK = 5;
  function clock(m) { m = Math.round(m); return ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + m % 60).slice(-2); }
  function down5(m) { return Math.floor(m / 5) * 5; }
  function stay(x) { return x.type === 'fast_food' ? 35 : x.type === 'cafe' ? 30 : 50; }

  /* opening_hours of OpenStreetMap, the common forms: true, false, or null when it cannot be read for sure */
  var DAY = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
  function open(text, date, from, to) {
    text = (text || '').trim(); if (!text) return null; if (text === '24/7') return true;
    if (!date || /[A-Z][a-z]{2} \d|week|sunrise|sunset|easter|"/.test(text)) return null;
    var w = date.getDay(), state = null, bad = false;
    text.split(';').forEach(function (rule) {
      rule = rule.trim(); if (!rule || /^PH/.test(rule)) return;
      var m = /^((?:(?:Mo|Tu|We|Th|Fr|Sa|Su|PH)(?:\s*-\s*(?:Mo|Tu|We|Th|Fr|Sa|Su))?\s*,?\s*)*)\s*(.*)$/.exec(rule), days = m[1].trim(), rest = m[2].trim(), hit = !days;
      days.split(',').forEach(function (d) {
        var r = d.trim().split(/\s*-\s*/), a = DAY.indexOf(r[0]), b = r[1] ? DAY.indexOf(r[1]) : a; if (a < 0) return;
        if (a <= b ? w >= a && w <= b : w >= a || w <= b) hit = true;
      });
      if (!hit) return;
      if (/^(off|closed)$/i.test(rest)) { state = []; return; }
      var spans = rest.split(',').map(function (s) { var t = /^\s*(\d{1,2}):(\d\d)\s*-\s*(\d{1,2}):(\d\d)\s*$/.exec(s); if (!t) { bad = true; return null; } var a = t[1] * 60 + +t[2], b = t[3] * 60 + +t[4]; return [a, b <= a ? b + 1440 : b]; });
      state = spans;
    });
    if (bad) return null;
    return state ? state.some(function (s) { return s && from >= s[0] && to <= s[1]; }) : false;
  }

  // how far along the road (0 to 1) each point of the line is
  function along(line) {
    var n = [0], i; for (i = 1; i < line.length; i++) n.push(n[i - 1] + L.latLng(line[i - 1]).distanceTo(line[i]));
    var all = n[n.length - 1] || 1; return n.map(function (x) { return x / all; });
  }
  function pointAt(line, f, t) { for (var i = 0; i < f.length; i++) if (f[i] >= t) return line[i]; return line[line.length - 1]; }

  // when one would sit down to eat at a spot t of the way (0..1)
  // plan: { drive, by: must be there at, leave: cannot leave earlier/other than, meal }
  function eatAt(p, t, s) { return p.by != null ? p.by - SLACK - (1 - t) * p.drive - s : p.leave + t * p.drive; }
  // the part of the way where eating falls at the hour asked for, or at a usual meal time
  function best(p) {
    var MEALS = [[450, 540, 45], [675, 780, 0], [1050, 1170, 0]], top = null, t;
    for (t = 0.05; t <= 1.0001; t += 0.05) {
      var e = eatAt(p, t, 50), miss = p.meal != null ? Math.abs(e - p.meal) : Math.min.apply(null, MEALS.map(function (m) { return m[2] + (e < m[0] ? m[0] - e : e > m[1] ? e - m[1] : 0); }));      // breakfast only when no other meal is near
      miss += Math.abs(t - 0.5) * 4;                       // otherwise somewhere in the middle
      if (!top || miss < top.miss) top = { t: t, miss: miss };
    }
    return top.t;
  }

  // -> the real places near that part of the road, best first
  function find(line, p, filters, date, skip) {
    var f = along(line), mid = best(p), spots = [], seen = {}, km = Math.max(1, p.metres / 1000), half = Math.min(0.25, 25 / km);      // at most 25 km up and down the road
    [0, -0.5, 0.5, -1, 1].forEach(function (k) { var t = Math.max(0.03, Math.min(1, mid + k * half)), at = pointAt(line, f, t); if (!spots.some(function (s) { return L.latLng(s).distanceTo(at) < 1500; })) spots.push(at); });
    var q = '[out:json][timeout:25];' + spots.map(function (s) { return '(' + filters.map(function (x) { return 'nwr["name"]' + x + '(around:2000,' + s[0].toFixed(5) + ',' + s[1].toFixed(5) + ');'; }).join('') + ');out center 120;'; }).join('');
    return K.osmRaw(q).then(function (els) {
      var step = Math.max(1, Math.floor(line.length / 1500));
      return els.map(function (e) {
        var t = e.tags || {}, c = e.center || e, k = e.type + e.id; if (!t.name || c.lat == null || seen[k]) return null; seen[k] = 1;
        var off = 1e9, where = 0, here = L.latLng(c.lat, c.lon); for (var i = 0; i < line.length; i += step) { var d = here.distanceTo(line[i]); if (d < off) { off = d; where = f[i]; } }
        var x = { name: t['name:ko'] || t.name, local: t.name, lat: c.lat, lng: c.lon, type: t.amenity || '', cuisine: (t.cuisine || '').replace(/_/g, ' ').replace(/;/g, ', '), hours: (t.opening_hours || '').slice(0, 120), off: off, t: where,
          tel: (t.phone || t['contact:phone'] || '').split(';')[0], web: K.http(t.website || t['contact:website'] || ''), addr: [[t['addr:housenumber'], t['addr:street']].filter(Boolean).join(' '), t['addr:city']].filter(Boolean).join(', ') };
        x.eat = eatAt(p, x.t, stay(x)); x.open = open(x.hours, date, x.eat, x.eat + stay(x));
        x.score = (x.open ? 2 : 0) + (t.wikidata ? 1 : 0) + (x.web ? 0.7 : 0) + (x.cuisine ? 0.4 : 0) + (x.type === 'restaurant' ? 0.6 : 0) - off / 1000 * 0.8 - Math.abs(x.t - mid) * 3;
        return x;
      }).filter(function (x) { return x && x.off < 5000 && x.open !== false && !skip[x.name] && !skip[x.local]; }).sort(function (a, b) { return b.score - a.score; });
    });
  }
  // exact times once the two real drives are known
  function times(p, x, s1, s2) {
    var s = stay(x), eat, leave, there;
    if (p.by != null && !p.fixed) { eat = down5(p.by - SLACK - s2 / 60 - s); leave = down5(eat - s1 / 60 - SLACK); there = eat + s + s2 / 60; }
    else { leave = p.leave; eat = Math.ceil((leave + s1 / 60) / 5) * 5; there = eat + s + s2 / 60; }
    return { leave: leave, eat: eat, stay: s, there: there, late: p.by != null ? Math.max(0, Math.ceil(there - p.by)) : 0, extra: Math.max(0, Math.round((s1 + s2) / 60 - p.drive)) };
  }
  // the stretch of road around t as Google's encoded polyline
  function stretch(line, t, metres) {
    var f = along(line), half = 25000 / Math.max(1, metres), l = line.filter(function (p, i) { return f[i] >= t - half && f[i] <= t + half; }), step = Math.ceil(l.length / 300), out = '', a = 0, b = 0;
    if (l.length < 2) return '';
    function num(v) { v = v < 0 ? ~(v << 1) : v << 1; var s = ''; while (v >= 32) { s += String.fromCharCode((32 | (v & 31)) + 63); v >>= 5; } return s + String.fromCharCode(v + 63); }
    l.filter(function (p, i) { return i % step === 0 || i === l.length - 1; }).forEach(function (p) { var y = Math.round(p[0] * 1e5), x = Math.round(p[1] * 1e5); out += num(y - a) + num(x - b); a = y; b = x; });
    return out;
  }
  window.OnWay = { stretch: stretch, eatAt: eatAt, spot: function (line, t) { return pointAt(line, along(line), t); }, find: find, times: times, clock: clock, open: open, best: best, EARLY: EARLY };
})();

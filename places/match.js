/* Which place on the map is this booking? A hit counts only when it can be proved against what the booking says:
   house number, street, postcode, town, and every telling word of the name ("SpringHill Suites ... Chula Vista Eastlake" is not the one in Easton). */
(function () {
  'use strict';
  var K = window.PlacesKit;
  var STATES = { alabama: 'AL', alaska: 'AK', arizona: 'AZ', arkansas: 'AR', california: 'CA', colorado: 'CO', connecticut: 'CT', delaware: 'DE', florida: 'FL', georgia: 'GA', hawaii: 'HI', idaho: 'ID', illinois: 'IL', indiana: 'IN', iowa: 'IA', kansas: 'KS', kentucky: 'KY', louisiana: 'LA', maine: 'ME', maryland: 'MD', massachusetts: 'MA', michigan: 'MI', minnesota: 'MN', mississippi: 'MS', missouri: 'MO', montana: 'MT', nebraska: 'NE', nevada: 'NV', 'new hampshire': 'NH', 'new jersey': 'NJ', 'new mexico': 'NM', 'new york': 'NY', 'north carolina': 'NC', 'north dakota': 'ND', ohio: 'OH', oklahoma: 'OK', oregon: 'OR', pennsylvania: 'PA', 'rhode island': 'RI', 'south carolina': 'SC', 'south dakota': 'SD', tennessee: 'TN', texas: 'TX', utah: 'UT', vermont: 'VT', virginia: 'VA', washington: 'WA', 'west virginia': 'WV', wisconsin: 'WI', wyoming: 'WY' };
  var SHORT = { street: 'st', avenue: 'ave', road: 'rd', boulevard: 'blvd', drive: 'dr', lane: 'ln', place: 'pl', court: 'ct', parkway: 'pkwy', highway: 'hwy', square: 'sq', terrace: 'ter', circle: 'cir', north: 'n', south: 's', east: 'e', west: 'w', strasse: 'str', saint: 'st' };
  // words that say nothing about which one it is; the parent companies are left out of names as often as not
  var DULL = {}; 'the a an of at by and in on to for hotel hotels inn inns suite suites resort resorts spa motel hostel lodge restaurant cafe coffee bar grill kitchen stay airport downtown center centre an autograph collection tapestry tribute portfolio marriott hilton hyatt ihg wyndham bonvoy accor de la le el du des und 호텔 리조트 식당 레스토랑 카페 숙소 펜션 예약 점 본점'.split(' ').forEach(function (w) { DULL[w] = 1; });
  function flat(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').toLowerCase().replace(/ß/g, 'ss').replace(/['’`.]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); }
  var PHONE = /(?:\+\d{1,3}[\s.-]?\(?\d{1,4}\)?|\(\d{2,4}\)|\b\d{2,4})[\s.-]?\d{3,4}[\s.-]\d{3,4}\b/;
  /* the address as the booking itself has it -> { addr, tel }. The lines under the place's own name come first,
     then a line that says it is the address, then any full US address. */
  function inText(text, name) {
    var l = String(text || '').replace(/<br\s*\/?>|<\/(?:p|div|li|tr|h\d)>/gi, '\n').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").split(/\r?\n/).map(function (s) { return s.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
    function tel(i) { for (var k = i; k < Math.min(l.length, i + 4); k++) { var m = PHONE.exec(l[k]); if (m && !/\bfax\b/i.test(l[k])) return m[0]; } return ''; }
    function us(s) { return K.usAddress(usForm(s)); }
    // the words kept are the booking's own; us() only tells where they start and end
    function own(s) { var m = /\b\d{1,6}[A-Za-z]?(?:-\d+)?\s+[^\d\s].*$/.exec(s); return (m && us(s) ? m[0] : s).replace(PHONE, '').replace(/^(?:hotel |property )?(?:address|location|주소)\s*[:：]\s*/i, '').replace(/[\s,·|]+$/, '').slice(0, 200); }
    var i, s;
    for (i = 0; i < l.length; i++) if (covers(name, l[i]) >= 0.7) {
      if (us(l[i])) return { addr: own(l[i]), tel: tel(i) };
      var hit = null;                                        // down to the postcode when there is one
      for (var n = 1; n <= 5; n++) { s = l.slice(i + 1, i + 1 + n).join(', '); var u = us(s); if (u && (!hit || (/\d{5}$/.test(u) && !hit.z))) hit = { s: s, n: n, z: /\d{5}$/.test(u) }; if (hit && hit.z) break; }
      if (hit) return { addr: own(hit.s), tel: tel(i + hit.n) };
      s = l[i + 1] || ''; if (/\d/.test(s) && /\p{L}{3}/u.test(s) && s.length > 9 && !/[:@]|https?|check|night|guest|confirm|예약|체크|박\b/i.test(s) && s.replace(PHONE, '').trim().length > 9) return { addr: own(/\d{3}|,/.test(s) && l[i + 2] && /^[^:@]{3,60}$/.test(l[i + 2]) && !PHONE.test(l[i + 2]) && /\b\d{4,6}\b|\d{3}-\d{4}/.test(l[i + 2]) ? s + ', ' + l[i + 2] : s), tel: tel(i + 1) };
    }
    for (i = 0; i < l.length; i++) { s = /^(?:hotel |property |restaurant )?(?:address|location|주소)\s*[:：]\s*(.*)$/i.exec(l[i]); if (s) { s = s[1] || l[i + 1] || ''; if (/\d/.test(s)) return { addr: own(s), tel: tel(i) }; } }
    for (i = 0; i < l.length; i++) { if (us(l[i])) return { addr: own(l[i]), tel: tel(i) }; s = l[i] + ', ' + (l[i + 1] || ''); if (/^\d/.test(l[i]) && us(s)) return { addr: own(s), tel: tel(i) }; }
    return { addr: '', tel: '' };
  }
  function words(s) { return flat(s).split(' ').filter(Boolean).map(function (w) { return SHORT[w] || w; }); }
  function telling(name) { var out = []; flat(name).split(' ').forEach(function (w) { if (w && !DULL[w] && out.indexOf(w) < 0) out.push(w); }); return out; }
  // how much of the name is found in a text, 0 to 1
  function covers(name, text) {
    var t = telling(name), have = flat(text), glued = have.replace(/ /g, ''); if (!t.length) return 0;
    return t.filter(function (w) { return (' ' + have + ' ').indexOf(' ' + w + ' ') >= 0 || (w.length > 4 || /[^a-z0-9]/.test(w) && w.length > 1) && glued.indexOf(w) >= 0; }).length / t.length;
  }
  function usForm(a) {                                     // "…, Chula Vista, California, USA, 91914" -> "…, Chula Vista, CA 91914"
    var s = a.replace(/\s*\n\s*/g, ', ').replace(/\s+/g, ' ');
    // the state may stand with or without a comma, before or after the postcode, in full or in short
    Object.keys(STATES).sort(function (x, y) { return y.length - x.length; }).some(function (n) { var r = new RegExp('(?:,\\s*|\\s)' + n + '(?=,?\\s*(?:(?:USA|US|United States(?: of America)?)?\\s*,?\\s*\\d{5}\\b|USA\\b|US\\b|United States|$))', 'i'); if (r.test(s)) { s = s.replace(r, ', ' + STATES[n]); return true; } r = new RegExp('(\\d{5})\\s*,?\\s*' + n + '\\b', 'i'); if (r.test(s)) { s = s.replace(r, STATES[n] + ' $1'); return true; } return false; });
    s = s.replace(/\b(\d{5}),?\s+([A-Z]{2})\b(?=\s*(?:,|USA|US\b|United States|$))/, function (m, z, st) { return Object.keys(STATES).some(function (k) { return STATES[k] === st; }) ? st + ' ' + z : m; });
    return s.replace(/\b([A-Z]{2}),?\s*(?:USA|United States(?: of America)?|US),?\s*(\d{5})\b/, '$1 $2').replace(/,?\s*\b(?:Suite|Ste|Unit|Apt|Floor|Fl|#)\.?\s*#?[\w-]+(?=,)/i, '');
  }
  function zips(a) { return (a.match(/\b\d{5}(?:-\d{4})?\b|\b\d{3}-\d{4}\b|\b[A-Z]{1,2}\d[A-Z\d]?\s?\d[A-Z]{2}\b|\b\d{4}\s?[A-Z]{2}\b|\b\d{4}\b/g) || []).map(function (z) { return z.replace(/\s/g, ''); }); }

  /* x: { lat, lon, names: [..], text, number, road, zip, towns: [..] }; q: { name, addr, near }
     -> 'ok' | 'area' (right street or postcode, not the very building) | '' */
  function proof(x, q) {
    var a = words(q.addr), aa = ' ' + a.join(' ') + ' ', has = function (s) { var w = words(s).join(' '); return !!w && aa.indexOf(' ' + w + ' ') >= 0; };
    var all = zips(q.addr), number = !!x.number && a.indexOf(flat(x.number)) >= 0, road = !!x.road && has(x.road), z = (x.zip || '').replace(/\s/g, ''), zip = !!z && all.some(function (y) { return y.slice(0, 5) === z.slice(0, 5) && (y.length < 7 || y === z || /^\d{5}-/.test(y)); });
    var usz = (/\b[A-Z]{2},?\s+(\d{5})\b/.exec(q.addr) || [])[1], clash = !!usz && /^\d{5}/.test(z) && z.slice(0, 5) !== usz, town = (x.towns || []).some(has);
    var far = q.near ? L.latLng(q.near).distanceTo([x.lat, x.lon]) : null, whole = x.names.join(' ') + ' ' + x.text, name = covers(q.name, whole), own = x.names.length && telling(q.name).some(function (w) { return flat(x.names.join(' ')).replace(/ /g, '').indexOf(w) >= 0; });
    if (number && road && (zip || town) && !(clash && !town)) return 'ok';
    if (own && name >= 0.7 && !clash) {
      if (road || zip || town) return 'ok';
      // nothing but a name to go by: it has to say where it is itself, or be where the trip is
      var place = telling(q.name).filter(function (w) { return (x.towns || []).some(function (t) { return words(t).indexOf(w) >= 0; }); }).length > 0;
      if (!q.addr && (place || (far != null && far < 60000))) return name > 0.99 ? 'ok' : 'area';
      if (q.addr && far != null && far < 30000 && name >= 0.99) return 'ok';
    }
    if (road && (zip || town) && !clash) return 'area';
    return '';
  }
  function fromNomi(r) {
    var d = r.address || {}, n = r.namedetails || {};
    return { lat: +r.lat, lon: +r.lon, names: Object.keys(n).map(function (k) { return n[k]; }).concat(r.name || []).filter(Boolean), text: r.display_name || '', number: d.house_number, road: d.road || d.pedestrian, zip: d.postcode, towns: [d.city, d.town, d.village, d.municipality, d.suburb, d.borough, d.city_district, d.neighbourhood, d.quarter].filter(Boolean) };
  }
  function wait(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
  function good(x) { return !!x && !!K.okPos(x.lat, x.lon); }

  /* q: { name, addr, near: [lat, lng] | null, city } -> { p, level: 'ok' | 'area', text } or null; rejects only when no service answered */
  function find(q) {
    var addr = usForm(String(q.addr || '')).trim(), name = String(q.name || '').trim(), o = { name: name, addr: addr || (q.city || ''), near: q.near || null }, area = null, asked = 0, failed = 0, last = 0;
    if (!addr) o = { name: name, addr: '', near: q.near || null };
    var us = addr && K.usAddress(addr), lang = /[가-힣]/.test(addr || name) ? 'ko' : /[\u3040-\u30ff]/.test(addr || name) ? 'ja' : 'en';
    function keep(x, level) { var r = { p: K.okPos(x.lat, x.lon), level: level, text: x.text }; if (level === 'ok') return r; if (!area) area = r; return null; }
    function judge(l) { for (var i = 0, r; i < l.length; i++) if (good(l[i])) { var v = proof(l[i], o); if (v && (r = keep(l[i], v))) return r; } return null; }
    var parts = addr.split(/\s*,\s*/).filter(Boolean), first = parts.findIndex(function (s) { return /\d/.test(s); }), tries = [];
    function add(t) { t = t && t.trim(); if (t && t.length > 3 && tries.indexOf(t) < 0) tries.push(t); }
    if (addr) { if (first > 0) add(parts.slice(first).join(', ')); add(addr); var z = zips(addr).pop(), tail = parts.slice(-3).filter(function (s) { return !/^\d+\s/.test(s); }).slice(0, 2).join(', '); if (first >= 0 && z && parts[first].indexOf(z) < 0) add(parts[first] + ', ' + z); add(name + ', ' + tail); }
    else { add(name + (q.city ? ', ' + q.city : '')); add(name); add(telling(name).join(' ')); }
    tries = tries.slice(0, 5);
    function step(f) { return f().catch(function () { failed++; return null; }); }
    function nomi(t) { asked++; return wait(Math.max(0, last + 1100 - Date.now())).then(function () { last = Date.now(); return K.nomi(t, lang); }).then(function (l) { return judge(l.map(fromNomi)); }); }
    var run = us ? step(function () { asked++; return K.census(us).then(function (l) { return l.length ? { p: K.okPos(l[0].lat, l[0].lon), level: 'ok', text: l[0].found || us } : null; }); }) : Promise.resolve(null);
    run = tries.reduce(function (p, t) { return p.then(function (r) { return r || step(function () { return nomi(t); }); }); }, run);
    return run.then(function (r) {
      return r || step(function () { asked++; return K.search(name, o.near, false).then(function (l) { return judge(l.map(function (x) { return { lat: x.lat, lon: x.lng, names: [x.name], text: x.addr, towns: x.addr.split(/,\s*/).slice(1), road: x.addr.split(/,\s*/)[0].replace(/^\d+\s+|\s+\d+$/g, ''), number: (/(?:^|\s)(\d+)(?:\s|,|$)/.exec(x.addr.split(',')[0]) || [])[1] }; })); }); });
    }).then(function (r) {
      // Google Maps knows the newest hotels. Its answer is checked the same way, and the pin itself comes from the address on the free map.
      if (r || !q.google) return r;
      return step(function () {
        asked++; return q.google(name, addr, o.near).then(function (l) {
          var x = l.filter(function (x) { var y = { lat: x.lat, lon: x.lng, names: [x.name], text: x.addr, towns: x.addr.split(/,\s*/).slice(1), zip: (/\b[A-Z]{2}\s+(\d{5})\b/.exec(x.addr) || [])[1], number: (/^(\d+)\s/.exec(x.addr) || [])[1], road: (/^\d+\s+([^,]+)/.exec(x.addr) || [])[1] }; return proof(y, o) === 'ok'; })[0]; if (!x) return null;
          var g = [x.lat, x.lng], close = function (l) { var h = l.filter(function (y) { return K.okPos(y.lat, y.lon) && L.latLng(g).distanceTo([+y.lat, +y.lon]) < 800; })[0]; return h ? { p: K.okPos(h.lat, h.lon), level: 'ok', text: h.found || h.display_name } : null; };
          return K.lookup(x.addr).then(close);
        });
      });
    }).then(function (r) { if (!r && !area && failed && failed === asked) throw new Error('down'); return r || area; });
  }
  window.Match = { inText: inText, find: find, proof: proof, covers: covers, telling: telling, usForm: usForm };
})();

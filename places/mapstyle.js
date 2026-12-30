/* 내 맛집 지도's own map look, drawn from OpenFreeMap vector tiles (OpenMapTiles schema):
   soft paper colors by day, deep navy by night, and round emoji badges for shops. */
(function () {
  'use strict';
  var DAY = {
    land: '#f7f2e8', town: '#f3ecdf', water: '#a8d5e2', waterLine: '#8fc5d6', park: '#cfe6b8', wood: '#bddaa6', grass: '#dcebc6', sand: '#f5e6c0', campus: '#f1e7d6', hospital: '#f8e3df',
    house: '#ebe1d1', houseLine: '#ddd0bb', road: '#ffffff', casing: '#e3d8c6', main: '#ffeec2', mainCase: '#ecd197', fast: '#ffd79a', fastCase: '#eab56c', path: '#d8c7ad', rail: '#c9bfb1', border: '#c0a98f',
    text: '#4c4238', soft: '#81766a', halo: '#fffdf8', waterText: '#3f8299', parkText: '#5a8246', badge: '#ffffff', ring: 'rgba(90,70,50,0.22)'
  };
  var NIGHT = {
    land: '#1f2537', town: '#232a3e', water: '#15304a', waterLine: '#1d4263', park: '#22413c', wood: '#1f3a37', grass: '#263f3d', sand: '#3a3a40', campus: '#2a3046', hospital: '#38304a',
    house: '#2b334a', houseLine: '#374160', road: '#3b4562', casing: '#1b2030', main: '#56597a', mainCase: '#1b2030', fast: '#8a6f5c', fastCase: '#1b2030', path: '#46506e', rail: '#4a5370', border: '#77809f',
    text: '#e9e6dc', soft: '#a9b0c6', halo: '#1a2031', waterText: '#7fb8d8', parkText: '#94c79a', badge: '#323b57', ring: 'rgba(255,255,255,0.2)'
  };
  // first match wins; the bigger the zoom number, the later it shows up
  var ICONS = [
    ['☕', 15, ['cafe']], ['🥐', 15, ['bakery']], ['🍦', 15, ['ice_cream']], ['🍺', 15, ['bar', 'pub', 'beer', 'biergarten']], ['🍔', 15, ['fast_food']], ['🍝', 15, ['restaurant', 'food_court']],
    ['🏛️', 14, ['museum']], ['🎨', 15, ['gallery', 'art_gallery']], ['🏰', 14, ['castle']], ['🦁', 14, ['zoo']], ['🐠', 14, ['aquarium']], ['🎡', 14, ['theme_park']], ['📸', 14, ['attraction', 'viewpoint', 'monument']],
    ['🎭', 15, ['theatre']], ['🎬', 15, ['cinema']], ['🏟️', 15, ['stadium']], ['🚋', 16.5, ['tram_stop']], ['🚉', 13, ['railway']], ['🛏️', 15.5, ['lodging', 'hotel', 'hostel', 'motel']],
    ['🛒', 15.5, ['supermarket', 'grocery', 'convenience']], ['👗', 16.5, ['clothing_store', 'clothes']], ['📚', 16, ['library', 'books']], ['🛍️', 16, ['shop', 'mall', 'department_store', 'gift']],
    ['🏥', 15, ['hospital']], ['💊', 16.5, ['pharmacy']], ['🎓', 15.5, ['college', 'university', 'school']], ['⛽', 16.5, ['fuel']], ['🏦', 17, ['bank']], ['✉️', 17, ['post']]
  ];
  var NAME = ['coalesce', ['get', 'name:ko'], ['get', 'name']];
  var FONT = ['sans-serif'];
  function by(prop, list) { return ['in', ['get', prop], ['literal', list]]; }
  function grow(a) { return ['interpolate', ['exponential', 1.5], ['zoom']].concat(a); }
  function fade(a) { return ['interpolate', ['linear'], ['zoom']].concat(a); }

  function build(night) {
    var c = night ? NIGHT : DAY, layers = [];
    function add(id, type, src, o) {
      var l = { id: id, type: type, source: 'omt', 'source-layer': src, paint: o.paint || {}, layout: o.layout || {} };
      if (o.filter) l.filter = o.filter;
      if (o.min != null) l.minzoom = o.min;
      if (o.max != null) l.maxzoom = o.max;
      layers.push(l);
    }
    layers.push({ id: 'land', type: 'background', paint: { 'background-color': c.land } });
    add('town', 'fill', 'landuse', { filter: by('class', ['residential', 'suburb', 'neighbourhood']), paint: { 'fill-color': c.town } });
    add('campus', 'fill', 'landuse', { filter: by('class', ['school', 'university', 'college', 'kindergarten', 'library']), paint: { 'fill-color': c.campus } });
    add('hospital', 'fill', 'landuse', { filter: by('class', ['hospital']), paint: { 'fill-color': c.hospital } });
    add('grass', 'fill', 'landcover', { filter: by('class', ['grass', 'farmland', 'wetland']), paint: { 'fill-color': c.grass } });
    add('wood', 'fill', 'landcover', { filter: by('class', ['wood', 'forest']), paint: { 'fill-color': c.wood } });
    add('sand', 'fill', 'landcover', { filter: by('class', ['sand']), paint: { 'fill-color': c.sand } });
    add('park', 'fill', 'park', { filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': c.park, 'fill-opacity': fade([8, 0.4, 13, 0.75]) } });
    add('green', 'fill', 'landuse', { filter: by('class', ['park', 'garden', 'cemetery', 'pitch', 'playground', 'stadium', 'zoo', 'theme_park']), paint: { 'fill-color': c.park } });
    add('parkcover', 'fill', 'landcover', { filter: by('subclass', ['park', 'garden', 'golf_course', 'recreation_ground', 'village_green']), paint: { 'fill-color': c.park } });
    add('river', 'line', 'waterway', { layout: { 'line-cap': 'round' }, paint: { 'line-color': c.water, 'line-width': grow([8, 0.6, 14, 2.5, 20, 14]) } });
    add('water', 'fill', 'water', { paint: { 'fill-color': c.water } });
    add('shore', 'line', 'water', { min: 11, paint: { 'line-color': c.waterLine, 'line-width': 1, 'line-opacity': 0.6 } });
    add('runway', 'line', 'aeroway', { min: 10, filter: ['==', ['geometry-type'], 'LineString'], paint: { 'line-color': c.road, 'line-width': grow([10, 1, 14, 8, 18, 40]) } });
    add('house', 'fill', 'building', { min: 13.5, paint: { 'fill-color': c.house, 'fill-outline-color': c.houseLine, 'fill-opacity': fade([13.5, 0, 15, 1]) } });

    var FAST = ['motorway'], MAIN = ['trunk', 'primary'], MID = ['secondary', 'tertiary'], SMALL = ['minor', 'service'];
    add('path', 'line', 'transportation', { min: 14, filter: by('class', ['path', 'track']), layout: { 'line-cap': 'round' }, paint: { 'line-color': c.path, 'line-width': grow([14, 0.8, 18, 2.5]), 'line-dasharray': [1, 2] } });
    add('rail', 'line', 'transportation', { min: 11, filter: by('class', ['rail', 'transit']), paint: { 'line-color': c.rail, 'line-width': grow([11, 0.5, 15, 1.2, 19, 4]) } });
    var sizes = { small: [12.5, 0.4, 14, 1.8, 16, 6, 19, 26], mid: [9, 0.5, 12, 1.8, 14, 4, 16, 10, 19, 38], main: [7, 0.6, 11, 2, 14, 5.5, 16, 13, 19, 46], fast: [5, 0.6, 10, 2.4, 14, 6.5, 16, 15, 19, 50] };
    function wider(a) { return a.map(function (v, i) { return i % 2 ? v + (a[i - 1] < 13 ? 1 : 2) : v; }); }
    var roads = [['small', SMALL, c.road, c.casing, 12.5], ['mid', MID, c.road, c.casing, 9], ['main', MAIN, c.main, c.mainCase, 7], ['fast', FAST, c.fast, c.fastCase, 5]];
    // all outlines first, so crossings stay clean
    roads.forEach(function (r) { add(r[0] + '-case', 'line', 'transportation', { min: r[4], filter: by('class', r[1]), layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': r[3], 'line-width': grow(wider(sizes[r[0]])) } }); });
    roads.forEach(function (r) { add(r[0], 'line', 'transportation', { min: r[4], filter: by('class', r[1]), layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': r[2], 'line-width': grow(sizes[r[0]]), 'line-opacity': ['case', ['==', ['get', 'brunnel'], 'tunnel'], 0.5, 1] } }); });
    add('border', 'line', 'boundary', { filter: ['all', ['<=', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], 1]], paint: { 'line-color': c.border, 'line-width': ['match', ['get', 'admin_level'], 2, 1.4, 0.8], 'line-dasharray': [3, 2], 'line-opacity': 0.8 } });

    function text(color, halo) { return { 'text-color': color, 'text-halo-color': c.halo, 'text-halo-width': halo || 1.6, 'text-halo-blur': 0.3 }; }
    add('street-name', 'symbol', 'transportation_name', { min: 14, filter: by('class', FAST.concat(MAIN, MID, SMALL)), layout: { 'symbol-placement': 'line', 'symbol-spacing': 350, 'text-field': NAME, 'text-font': FONT, 'text-size': fade([14, 10.5, 18, 14]) }, paint: text(c.soft) });
    add('water-name', 'symbol', 'water_name', { layout: { 'text-field': NAME, 'text-font': FONT, 'text-size': fade([3, 11, 14, 15]), 'text-letter-spacing': 0.08, 'text-max-width': 7 }, paint: text(c.waterText, 1) });
    add('park-name', 'symbol', 'poi', { min: 14, filter: ['all', by('class', ['park', 'garden', 'golf']), ['has', 'name']], layout: { 'text-field': NAME, 'text-font': FONT, 'text-size': 11.5, 'text-max-width': 7 }, paint: text(c.parkText) });

    var pick = ['match', ['get', 'class']], pickSub = ['match', ['get', 'subclass']];
    ICONS.forEach(function (i) { pick.push(i[2], i[0]); pickSub.push(i[2], i[0]); });
    pick.push(''); pickSub.push(pick);                      // subclass first: a bakery's class is only "shop"
    var zooms = {};
    ICONS.forEach(function (i) { (zooms[i[1]] = zooms[i[1]] || []).push(i[0]); });
    var id = ['concat', night ? 'n:' : 'd:', pickSub];
    Object.keys(zooms).map(Number).sort(function (a, b) { return b - a; }).forEach(function (z) {
      add('poi-' + z, 'symbol', 'poi', {
        min: z, filter: ['all', ['has', 'name'], ['in', pickSub, ['literal', zooms[z]]]],
        layout: {
          'icon-image': id, 'icon-size': fade([13, 0.75, 17, 1]), 'icon-padding': 3, 'symbol-sort-key': ['coalesce', ['get', 'rank'], 99],
          'text-field': NAME, 'text-font': FONT, 'text-size': fade([14, 10.5, 18, 13]), 'text-anchor': 'top', 'text-offset': [0, 1.15], 'text-max-width': 8, 'text-optional': true
        }, paint: text(c.text)
      });
    });
    add('area-name', 'symbol', 'place', { min: 11, max: 16, filter: by('class', ['suburb', 'quarter', 'neighbourhood', 'hamlet']), layout: { 'text-field': NAME, 'text-font': FONT, 'text-size': fade([11, 11, 15, 15]), 'text-letter-spacing': 0.06, 'text-max-width': 7 }, paint: text(c.soft) });
    add('town-name', 'symbol', 'place', { min: 6, max: 15, filter: by('class', ['town', 'village']), layout: { 'text-field': NAME, 'text-font': FONT, 'text-size': fade([7, 11, 14, 17]), 'symbol-sort-key': ['coalesce', ['get', 'rank'], 99] }, paint: text(c.text) });
    add('state-name', 'symbol', 'place', { min: 4, max: 8, filter: by('class', ['state', 'province']), layout: { 'text-field': NAME, 'text-font': FONT, 'text-size': 11, 'text-letter-spacing': 0.1 }, paint: text(c.soft) });
    add('city-name', 'symbol', 'place', { min: 3, max: 14, filter: by('class', ['city']), layout: { 'text-field': NAME, 'text-font': FONT, 'text-size': fade([4, 12, 12, 22]), 'symbol-sort-key': ['coalesce', ['get', 'rank'], 99] }, paint: text(c.text, 2) });
    add('country-name', 'symbol', 'place', { max: 7, filter: by('class', ['country']), layout: { 'text-field': NAME, 'text-font': FONT, 'text-size': fade([1, 11, 6, 18]), 'text-letter-spacing': 0.06, 'text-max-width': 7, 'symbol-sort-key': ['coalesce', ['get', 'rank'], 99] }, paint: text(c.text, 2) });
    // no "glyphs": MapLibre then draws every label with the device's own font, Korean included
    return { version: 8, sources: { omt: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' } }, layers: layers };
  }

  // the round badges are drawn when the map first asks for them
  function badges(g) {
    g.on('styleimagemissing', function (e) {
      var m = /^([nd]):(.+)$/.exec(e.id), s = 52, v = document.createElement('canvas'), x = v.getContext('2d');
      if (!m || g.hasImage(e.id)) return;
      var c = m[1] === 'n' ? NIGHT : DAY;
      v.width = v.height = s;
      x.beginPath(); x.arc(s / 2, s / 2, s / 2 - 3, 0, 7); x.fillStyle = c.badge; x.fill(); x.lineWidth = 3; x.strokeStyle = c.ring; x.stroke();
      x.font = '27px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillStyle = c.text;
      var b = x.measureText(m[2]);
      x.fillText(m[2], s / 2 + (b.actualBoundingBoxLeft - b.actualBoundingBoxRight) / 2, s / 2 + (b.actualBoundingBoxAscent - b.actualBoundingBoxDescent) / 2);
      g.addImage(e.id, x.getImageData(0, 0, s, s), { pixelRatio: 2 });
    });
  }
  window.PlacesStyle = { build: build, badges: badges };
})();

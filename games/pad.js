/* Gamepad input shared by the games: reads every connected pad, and runs the
   "press the button you want" setup the first time a pad is seen.
   Button choices are kept per pad model in localStorage ("game-pads"). */
(function () {
  'use strict';
  var KEY = 'game-pads', HAT = 9;                 /* axis 9 is the d-pad on pads the browser has no layout for */
  var ON = 0.35, OFF = 0.25;                      /* stick must pass ON to start and fall under OFF to stop */
  var ACTIONS = ['left', 'right', 'drop', 'rotate', 'pause'];
  var saved = load(), skipped = {}, stick = {}, setup = null;

  function load() {
    try { var v = JSON.parse(localStorage.getItem(KEY)); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; }
  }
  function store() { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch (e) { /* storage off: lasts until reload */ } }
  function list() {
    var l = [];
    try { l = navigator.getGamepads ? Array.prototype.slice.call(navigator.getGamepads()) : []; } catch (e) { /* blocked by policy */ }
    return l.filter(function (p) { return p && p.connected !== false; });
  }
  function down(p, i) { var b = p.buttons[i]; return !!b && (b.pressed || b.value > 0.5); }
  function standard(p) { return p.mapping === 'standard'; }

  /* A hat reports one number per direction, clockwise from up = -1; at rest it is above 1 (or 0 until first touched). */
  function hat(p, v) { var a = p.axes[HAT]; return a !== undefined && Math.abs(a) > 0.01 && Math.abs(a - v) < 0.3; }

  function held(p, b) {
    if (!b) return false;
    if (b.t === 'b') return down(p, b.i);
    if (b.t === 'h') return hat(p, b.v);
    var a = p.axes[b.i];
    return a !== undefined && Math.abs(a) <= 1.05 && (a - b.m) * b.s > 0;
  }
  function lean(key, v) {
    var was = stick[key], is = v > (was ? OFF : ON);
    stick[key] = is;
    return is;
  }

  var FALLBACK = { rotate: { t: 'b', i: 0 }, drop: { t: 'b', i: 1 }, pause: { t: 'b', i: 9 } };
  function mapOf(p) { return saved[p.id] || FALLBACK; }

  function readOne(p) {
    var m = mapOf(p), x = p.axes[0] || 0, y = p.axes[1] || 0, k = p.index + ':', std = standard(p);
    var r = {
      left: lean(k + 'l', -x), right: lean(k + 'r', x),
      /* pushing down only counts when it is clearly down, so a sloppy sideways push does not drop the piece */
      drop: lean(k + 'd', Math.abs(y) > Math.abs(x) * 1.5 ? y - 0.2 : 0)
    };
    r.left = r.left || held(p, m.left) || (std ? down(p, 14) : hat(p, 0.714));
    r.right = r.right || held(p, m.right) || (std ? down(p, 15) : hat(p, -0.428));
    r.drop = r.drop || held(p, m.drop) || (std ? down(p, 13) : hat(p, 0.143));
    r.rotate = held(p, m.rotate);
    r.pause = held(p, m.pause);
    return r;
  }

  /* What is held right now, on any pad that is ready to play. */
  function read() {
    var out = {};
    ACTIONS.forEach(function (a) { out[a] = false; });
    list().forEach(function (p) {
      var r = readOne(p);
      ACTIONS.forEach(function (a) { out[a] = out[a] || r[a]; });
    });
    return out;
  }

  /* The first connected pad that nobody has chosen buttons for yet. */
  function unknown() {
    return list().filter(function (p) { return !saved[p.id] && !skipped[p.id]; })[0] || null;
  }

  /* ---- setup: one step per action, each waits for everything to be let go first ---- */
  function begin(p) {
    setup = {
      index: p.index, id: p.id, std: standard(p), map: {}, at: 0, armed: false, rest: [], error: '', test: null,
      steps: standard(p) ? ['rotate', 'drop', 'pause'] : ['rotate', 'drop', 'pause', 'left', 'right']
    };
    return setup;
  }
  function pad() {
    return setup && list().filter(function (p) { return p.index === setup.index && p.id === setup.id; })[0] || null;
  }
  function anyDown(p) { for (var i = 0; i < p.buttons.length; i++) if (down(p, i)) return true; return false; }
  function same(a, b) { return a.t === b.t && a.i === b.i && a.v === b.v && a.s === b.s; }

  function pressed(p, step) {
    var i, d;
    for (i = 0; i < p.buttons.length; i++) if (down(p, i)) return { t: 'b', i: i };
    if (setup.std) return null;
    var hats = { left: 0.714, right: -0.428 };
    if (p.axes[HAT] !== undefined) {
      if (hats[step] !== undefined && hat(p, hats[step])) return { t: 'h', i: HAT, v: hats[step] };
    }
    for (i = 0; i < p.axes.length; i++) {
      if (i === HAT) continue;
      if ((step !== 'left' && step !== 'right') && i < 2) continue;     /* the stick itself is for moving */
      d = p.axes[i] - setup.rest[i];
      if (Math.abs(d) > 0.6) return { t: 'a', i: i, s: d > 0 ? 1 : -1, m: setup.rest[i] + (d > 0 ? 0.4 : -0.4) };
    }
    return null;
  }

  /* Call once per frame while the setup screen is open. Returns 'gone', 'changed', 'start' or ''. */
  function step() {
    var p = pad();
    if (!p) return 'gone';
    if (setup.at >= setup.steps.length) {
      var h = {}, m = setup.map;
      ['rotate', 'drop', 'pause', 'left', 'right'].forEach(function (a) { h[a] = held(p, m[a]); });
      var live = readOne(p);
      h.left = h.left || live.left; h.right = h.right || live.right;
      setup.test = h;
      if (!setup.armed) { if (!anyDown(p)) setup.armed = true; return ''; }
      return h.rotate ? 'start' : '';
    }
    if (!setup.armed) {
      if (anyDown(p)) return '';
      setup.armed = true;
      setup.rest = Array.prototype.slice.call(p.axes);
      return '';
    }
    var name = setup.steps[setup.at], b = pressed(p, name);
    if (!b) return '';
    setup.armed = false;
    if (setup.std && b.i >= 13 && b.i <= 15) { setup.error = 'direction'; return 'changed'; }
    for (var k in setup.map) if (same(setup.map[k], b)) { setup.error = 'used'; return 'changed'; }
    setup.error = '';
    setup.map[name] = b;
    setup.at++;
    if (setup.at >= setup.steps.length) keep();
    return 'changed';
  }
  function skipStep() {
    if (!setup || setup.at >= setup.steps.length) return;
    setup.error = ''; setup.armed = false; setup.at++;
    if (setup.at >= setup.steps.length) keep();
  }
  function keep() { saved[setup.id] = setup.map; store(); }
  function end() {
    if (setup && !saved[setup.id]) skipped[setup.id] = true;   /* closed early: default buttons, asked again next visit */
    setup = null;
  }

  /* ---- names people can find on their own pad ---- */
  var XBOX = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'L3', 'R3'];
  var PS = ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options', 'L3', 'R3'];
  var NIN = ['B', 'A', 'Y', 'X', 'L', 'R', 'ZL', 'ZR', '−', '+', 'L3', 'R3'];
  function names(id) {
    if (/057e|nintendo|joy-con|pro controller/i.test(id)) return NIN;
    if (/054c|dualsense|dualshock|playstation|^wireless controller/i.test(id)) return PS;
    return XBOX;
  }
  function label(id, std, b, words) {
    if (!b) return '';
    if (b.t === 'b') return std ? (names(id)[b.i] || (b.i === 12 ? '↑' : words.button + ' ' + (b.i + 1))) : words.button + ' ' + (b.i + 1);
    if (b.t === 'h') return b.v > 0 ? '←' : '→';
    return words.axis + ' ' + (b.i + 1) + (b.s > 0 ? '+' : '−');
  }
  function title(id) { return id.replace(/\s*\((standard gamepad|vendor:|.*vendor).*$/i, '').replace(/^[0-9a-f]{4}-[0-9a-f]{4}-/i, '').trim() || id; }

  function rumble(ms, strong) {
    list().forEach(function (p) {
      var v = p.vibrationActuator;
      if (v && v.playEffect) try { v.playEffect('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: strong * 0.6 }).catch(function () {}); } catch (e) { /* no motor */ }
    });
  }

  window.Pads = {
    rumble: rumble,
    supported: !!navigator.getGamepads,
    list: list, read: read, unknown: unknown, mapOf: mapOf, standard: standard,
    isDown: down, label: label, names: names, title: title,
    begin: begin, step: step, skipStep: skipStep, end: end, pad: pad,
    setup: function () { return setup; }
  };
})();

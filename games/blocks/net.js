/* Rooms: every player on their own phone or computer. One device hosts, the others connect to it
   directly over WebRTC (PeerJS, as in bar/ and karaoke/), or through relay.js when that fails.
   Nothing is stored on a server.
   Used by every game; Room.setup says which one. Two kinds:
   - everybody on their own board (blocks, bricks): this file carries small pictures of the boards,
     the rows sent to rivals, who is out, and who won. The host decides the last three.
   - turn: one shared board for two (omok, chess): it carries the list of moves, again every few
     seconds, so a phone that slept or changed networks catches up. The host's game calls finish(). */
(function () {
  'use strict';
  var PREFIX = 'jaegeuk-blocks-', GAME = 'blocks', TURN = false, SIZE = 0, TOP = 24, LIB = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js';
  var SRI = 'sha384-x0YgkOr/3UOZP2CRDxGW9e0Q+2Qjyr3uJrm4xU32Y7ZCNAo7Cc7bjhrZMi/dwczu';
  var MAX = 6, TICK = 150, SILENT = 15000, GRACE = 8000;
  var R = { state: 'off', why: '', step: '', host: false, code: '', me: -1, players: [], playing: false, max: MAX };   /* state: off, wait, ready, lost */
  var on = {}, peer = null, link = null, links = [], round = 0, loop = 0, timer = 0, gid = '', tries = 0, lock = null, heard = 0, pinged = 0, beatAt = 0, hiddenAt = 0, until = 0, relay = null, asking = null, absent = false, board = null, seed = 0, log = [], logAt = 0;

  function num(v, lo, hi) { return typeof v === 'number' && v % 1 === 0 && v >= lo && v <= hi ? v : null; }
  function grid(v) { return typeof v === 'string' && v.length === SIZE && /^[0-9]*$/.test(v) ? v : ''; }
  function list(v) { return Array.isArray(v) && v.length < 2000 && v.every(function (m) { return num(m, 0, 1e6) !== null; }) ? v : null; }
  function change() { if (on.change) on.change(); }
  function set(s, why) { R.state = s; R.why = why || ''; change(); }
  function lib(ok, fail) {
    if (window.Peer) { ok(); return; }
    var s = document.createElement('script');
    s.src = LIB; s.integrity = SRI; s.crossOrigin = 'anonymous';
    s.onload = ok; s.onerror = function () { s.remove(); fail(); };
    document.head.appendChild(s);
  }
  function awake() {                     /* keep the screen on while in a room */
    if (R.state === 'off' || lock || !navigator.wakeLock || document.hidden) return;
    navigator.wakeLock.request('screen').then(function (l) { if (R.state === 'off') { l.release(); return; } lock = l; l.addEventListener('release', function () { lock = null; }); }, function () {});
  }
  function player(no) { return R.players.filter(function (p) { return p.no === no; })[0]; }
  function add(no, id) { var p = { no: no, id: id, wins: 0, alive: false, grid: '', score: 0, top: TOP, owed: 0, seen: Date.now(), link: null, gone: 0 }; R.players.push(p); R.players.sort(function (a, b) { return a.no - b.no; }); return p; }

  /* ---- host ---- */
  function tell(p, m) { if (p.link && p.link.open) p.link.send(m); }
  function all(m) { R.players.forEach(function (p) { tell(p, m); }); }
  function room() {
    var l = R.players.map(function (p) { return [p.no, p.wins]; });
    R.players.forEach(function (p) { tell(p, { t: 'room', you: p.no, r: round, playing: R.playing, seed: seed, l: l }); });
    change();
  }
  function drop(p) { p.alive = false; R.players = R.players.filter(function (q) { return q !== p; }); if (p.link) p.link.close(); room(); judge(); }
  function judge() {
    if (!R.playing) return;
    var left = R.players.filter(function (p) { return p.alive; });
    if (left.length > 1) return;
    over(left[0] || R.last);
  }
  function over(w) {
    R.playing = false; if (w) w.wins++;
    if (!TURN) all({ t: 'all', r: round, l: R.players.map(pack) });
    all({ t: 'end', r: round, win: w ? w.no : -1 }); room();
    if (on.end) on.end(w ? w.no : -1);
  }
  function out(p) { if (p.alive) { p.alive = false; R.last = p; judge(); } }
  /* rows go to the rival who is doing best: the lowest pile, counting what is already on its way */
  function pass(from, n) {
    var to = R.players.filter(function (p) { return p.alive && p !== from; }).sort(function (a, b) { return (b.top - b.owed) - (a.top - a.owed); })[0];
    if (!to) return;
    to.owed += n;
    if (to.no === R.me) on.take(n); else tell(to, { t: 'take', r: round, n: n });
  }
  function pack(p) { return [p.no, p.grid, p.score, p.alive ? 1 : 0]; }
  function welcome(c) {
    if (links.length > 20) { c.close(); return; }
    links.push(c);
    c.on('close', function () { links = links.filter(function (x) { return x !== c; }); var p = R.players.filter(function (p) { return p.link === c; })[0]; if (p) { p.link = null; p.gone = Date.now(); change(); } });
    c.on('data', function (m) {
      if (!m || typeof m !== 'object') return;
      var p = R.players.filter(function (p) { return p.link === c; })[0];
      if (m.t === 'hi' && !p) {
        var id = typeof m.id === 'string' ? m.id.slice(0, 20) : ''; if (!id) return;
        p = R.players.filter(function (q) { return q.id === id && q.no !== R.me; })[0];
        if (!p) {
          var no = 0; while (player(no)) no++;
          if (no >= MAX) { c.send({ t: 'full' }); setTimeout(function () { c.close(); }, 500); return; }
          p = add(no, id);
        } else if (p.link) { var old = p.link; p.link = null; old.close(); }
        p.link = c; p.gone = 0; p.seen = Date.now(); room(); return;
      }
      if (!p) return;
      p.seen = Date.now();
      if (m.t === 'bye') { drop(p); return; }
      if (m.r !== round || !R.playing || !p.alive) return;
      if (m.t === 'log') { if (TURN && list(m.l) && on.log) on.log(m.l); return; }
      if (m.t === 's') { p.grid = grid(m.g) || p.grid; p.score = num(m.p, 0, 1e9) || 0; p.top = num(m.top, 0, TOP) || 0; p.owed = num(m.owed, 0, 999) || 0; if (m.o) out(p); }
      else if (m.t === 'x' && num(m.n, 1, 6)) pass(p, m.n);
    });
  }
  function open() {
    clearTimeout(timer);
    timer = setTimeout(function () {     /* the introduction server does not answer: try afresh, then say so */
      if (!R.host || R.state !== 'wait') return;
      if (relay && relay.ok()) { set('ready'); return; }      /* guests can still come through the relay */
      var q = peer; peer = null; if (q) q.destroy();
      if (++tries > 2) { stop(); set('lost', 'signal'); } else open();
    }, 9000);
    lib(function () {
      if (!R.host || R.state === 'off' || R.state === 'lost' || peer) return;
      var p = peer = new Peer(PREFIX + R.code);
      p.on('open', function () { if (p === peer) { clearTimeout(timer); tries = 0; if (R.state !== 'ready') set('ready'); } });
      p.on('connection', function (c) { if (p === peer) welcome(c); });
      p.on('disconnected', function () { if (p === peer) setTimeout(function () { back(p); }, 300); });
      p.on('error', function (e) {
        if (p !== peer) return;
        if (e.type === 'unavailable-id' && R.state === 'wait') { peer = null; p.destroy(); R.code = code(); listenRelay(); open(); }
        else if (p.destroyed && R.state === 'ready') { peer = null; setTimeout(function () { if (R.host && !peer) open(); }, 2000); }      /* same code again; players in the room stay connected */
      });
    }, function () { setTimeout(function () { if (!R.host || R.state !== 'wait') return; if (relay && relay.ok()) set('ready'); else { stop(); set('lost', 'signal'); } }, 3000); });
  }
  function listenRelay() { if (relay) relay.close(); relay = window.Relay ? Relay.host(R.code, function (c) { if (R.host) welcome(c); }, function () {}) : null; }
  function back(p) { if (p === peer && !p.destroyed && p.disconnected) { p.reconnect(); setTimeout(function () { back(p); }, 4000); } }
  function code() { var a = new Uint32Array(1); crypto.getRandomValues(a); return String(10000 + a[0] % 90000); }

  /* ---- guest ---- */
  /* Two steps: ask the introduction server for the room (step 'find'), then connect to the host itself ('reach'). */
  function dial() {
    clearTimeout(timer);
    if (link && link.open) return;
    step('find'); absent = false;
    timer = setTimeout(function () { var q = peer; peer = null; if (q) q.destroy(); around('signal'); }, 7000);
    lib(function () {
      if (R.host || R.state === 'off' || R.state === 'lost') return;
      if (peer && !peer.destroyed) { if (peer.open) call(peer); else if (peer.disconnected) peer.reconnect(); return; }
      var p = peer = new Peer();
      p.on('open', function () { if (p === peer) call(p); });
      p.on('disconnected', function () { if (p === peer) setTimeout(function () { back(p); }, 1000); });
      p.on('error', function (e) { if (p === peer && !(link && link.open)) { if (e.type === 'peer-unavailable') absent = true; if (asking) return; link = null; if (e.type !== 'peer-unavailable') { peer = null; p.destroy(); } around(e.type === 'peer-unavailable' ? 'noroom' : 'signal'); } });
    }, function () { retry('signal'); });
  }
  function call(p) {
    if (link && link.open) return;
    clearTimeout(timer); step('reach');
    var c = link = p.connect(PREFIX + R.code, { reliable: true });
    timer = setTimeout(function () { if (c === link && !c.open) around('route', c); }, 4500);
    c.on('open', function () { if (c !== link) { c.close(); return; } clearTimeout(timer); if (asking) { asking.stop(); asking = null; } c.send({ t: 'hi', id: gid }); });
    c.on('data', function (m) { if (c === link) listen(m); });
    c.on('close', function () { if (c === link) retry('closed'); });
  }
  /* No direct way yet: ask through the relay too, and take whichever answers first. */
  function around(why, direct) {
    clearTimeout(timer);
    if (!window.Relay || R.state === 'off' || R.state === 'lost') { retry(why); return; }
    if (asking) asking.stop();
    if (why !== 'noroom') step('relay');
    asking = Relay.join(R.code, gid, why === 'noroom' ? 5000 : 12000, function (c) {
      asking = null;
      if (R.state === 'off' || R.state === 'lost' || (link && link.open)) { if (c) c.close(); return; }
      if (direct) { if (link === direct) link = null; direct.close(); }
      if (!c) { retry(absent ? 'noroom' : why); return; }      /* neither way knows the room */
      link = c; c.on('data', function (m) { if (c === link) listen(m); }); c.on('close', function () { if (c === link) retry('closed'); }); c.send({ t: 'hi', id: gid });
      timer = setTimeout(function () { if (c === link && R.state !== 'ready') { link = null; c.close(); retry(why); } }, 6000);
    });
  }
  function step(v) { if (R.step !== v) { R.step = v; change(); } }
  function retry(why) {
    clearTimeout(timer); link = null; if (asking) { asking.stop(); asking = null; }
    if (R.state === 'off' || R.state === 'lost') return;
    var now = Date.now();
    if (R.state === 'ready') until = now + Math.max(60000, SILENT);          /* was in the room: give the host a minute to come back */
    if (now > until || (why === 'noroom' && R.me < 0 && ++tries > 0)) { stop(); set('lost', why); return; }
    R.state = 'wait'; change(); timer = setTimeout(dial, why === 'route' ? 200 : 2000);
  }
  function listen(m) {
    if (!m || typeof m !== 'object') return;
    heard = Date.now();
    if (m.t === 'full') { stop(); set('lost', 'full'); return; }
    if (m.t === 'closed') { stop(); set('lost', 'closed'); return; }
    if (m.t === 'room' && Array.isArray(m.l)) {
      clearTimeout(timer); tries = 0; R.me = num(m.you, 0, MAX - 1); R.playing = !!m.playing;
      var was = R.players; R.players = [];
      m.l.slice(0, MAX).forEach(function (q) {
        var no = Array.isArray(q) ? num(q[0], 0, MAX - 1) : null; if (no === null || player(no)) return;
        var old = was.filter(function (p) { return p.no === no; })[0], p = add(no, ''); if (old) { p.grid = old.grid; p.score = old.score; p.alive = old.alive; }
        p.wins = num(q[1], 0, 9999) || 0;
      });
      set('ready');
      if (TURN && m.playing && m.r !== round && num(m.seed, 1, 2147483646)) begin(m.r, m.seed);      /* came back to a game that is on */
    } else if (m.t === 'start' && num(m.seed, 1, 2147483646)) { begin(m.r, m.seed); }
    else if (m.r !== round) return;
    else if (m.t === 'log') { if (TURN && R.playing && list(m.l) && on.log) on.log(m.l); }
    else if (m.t === 'all' && Array.isArray(m.l)) {
      m.l.slice(0, MAX).forEach(function (q) { var p = Array.isArray(q) && player(q[0]); if (p) { p.grid = grid(q[1]); p.score = num(q[2], 0, 1e9) || 0; p.alive = !!q[3]; } });
      if (on.boards) on.boards();
    } else if (m.t === 'take' && num(m.n, 1, 6)) { if (on.take) on.take(m.n); }
    else if (m.t === 'end') { R.playing = false; if (on.end) on.end(num(m.win, 0, MAX - 1)); }
  }

  /* ---- both ---- */
  function begin(r, sd) {
    round = R.round = r; seed = sd; log = []; R.playing = true;
    R.players.forEach(function (p) { p.alive = true; p.grid = ''; p.score = 0; p.top = TOP; p.owed = 0; p.seen = Date.now(); });
    on.start(seed, round);
  }
  function tellLog() { var m = { t: 'log', r: round, l: log }; logAt = Date.now(); if (R.host) all(m); else if (link && link.open) link.send(m); }
  function beat() {
    var now = Date.now();
    if (now - beatAt > 3000) { heard = now; R.players.forEach(function (p) { p.seen = now; if (p.gone) p.gone = now; }); }      /* this device slept: nobody else went silent */
    beatAt = now;
    if (TURN && R.playing && now - logAt > 3000) tellLog();
    var b = board && board(), s = b && { t: 's', r: round, g: b.snap(), p: b.score, top: b.top(), owed: b.owed(), o: b.isOver() ? 1 : 0 };
    if (!R.host) {
      if (link && link.open) { if (R.playing && s) link.send(s); else if (now - pinged > 3000) { pinged = now; link.send({ t: 'ping' }); } }
      if (R.state === 'ready' && heard && now - heard > 15000) { heard = now; if (link) { var l = link; link = null; l.close(); } retry('closed'); }
      return;
    }
    R.players.slice().forEach(function (p) {
      if (p.no === R.me) return;
      if ((p.gone && now - p.gone > GRACE) || now - p.seen > SILENT) drop(p);
    });
    if (R.playing && s) {
      var me = player(R.me); me.grid = s.g; me.score = s.p; me.top = s.top; me.owed = s.owed;
      all({ t: 'all', r: round, l: R.players.map(pack) }); if (on.boards) on.boards();
      if (s.o) out(me);
    } else if (now - heard > 3000) { heard = now; all({ t: 'ping' }); }
  }
  function stop() {
    clearInterval(loop); clearTimeout(timer); loop = 0;
    var p = peer, l = link, rl = relay; peer = link = relay = null; links = []; if (asking) { asking.stop(); asking = null; }
    if (rl) setTimeout(rl.close, 300); if (l && l.relayed) setTimeout(function () { l.close(); }, 300);
    R.players = []; R.me = -1; R.playing = false; R.host = false; R.state = 'off';
    if (lock) { lock.release(); lock = null; }
    if (p) setTimeout(function () { if (l && !l.relayed) l.close(); p.destroy(); }, 300);      /* let the goodbye leave first */
  }
  function enter(events, get) { leave(); on = events; board = get; round = R.round = 0; log = []; tries = 0; heard = beatAt = Date.now(); until = heard + 50000; R.step = 'find'; loop = setInterval(beat, TICK); R.state = 'wait'; R.why = ''; awake(); }
  function leave() {
    if (R.state === 'off' || R.state === 'lost') return;
    if (R.host) all({ t: 'closed' }); else if (link && link.open) link.send({ t: 'bye' });
    stop();
  }
  R.create = function (events, get) { enter(events, get); R.host = true; R.code = code(); R.me = 0; add(0, 'host'); change(); listenRelay(); open(); };
  R.join = function (c, events, get) {
    enter(events, get); R.code = c;
    try { gid = sessionStorage.getItem('blocks-id') || ''; } catch (e) { /* storage off */ }
    if (!gid) { gid = code() + code(); try { sessionStorage.setItem('blocks-id', gid); } catch (e) { /* storage off */ } }
    change(); dial();
  };
  /* o: game, max, size (digits in a board picture), top (best value of a board's "top"), turn */
  R.setup = function (o) { GAME = o.game; PREFIX = 'jaegeuk-' + GAME + '-'; if (window.Relay) Relay.game = GAME; MAX = R.max = o.max || 6; SIZE = o.size || 0; TOP = o.top || 24; TURN = !!o.turn; if (TURN) { SILENT = 120000; GRACE = 120000; } };
  R.log = function (l) { log = l; if (R.playing) tellLog(); };
  R.finish = function (no) { if (R.host && R.playing) over(player(no)); };
  /* is somebody we wait for out of reach right now? */
  R.quiet = function () { return R.state === 'wait' || (R.host && R.players.some(function (p) { return p.no !== R.me && (!p.link || Date.now() - p.seen > 12000); })); };
  R.leave = leave;
  R.forget = function () { if (R.state === 'lost') R.state = 'off'; };
  R.start = function () {
    if (!R.host || R.playing || R.players.length < 2) return;
    var sd = 1 + Math.floor(Math.random() * 2147483000);
    all({ t: 'start', r: round + 1, seed: sd }); begin(round + 1, sd); room();
  };
  R.send = function (n) { if (!R.playing) return; if (R.host) pass(player(R.me), n); else if (link && link.open) link.send({ t: 'x', r: round, n: n }); };
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { hiddenAt = Date.now(); return; }
    awake();
    if (R.state === 'off' || R.state === 'lost') return;
    if (R.host && relay && Date.now() - hiddenAt > 2000) relay.wake();
    if (R.host) {                        /* after a sleep the socket can be dead without saying so: sign in again */
      if (!peer) open(); else if (!peer.disconnected && Date.now() - hiddenAt > 2000) peer.disconnect(); else back(peer);
    } else { until = Math.max(until, Date.now() + 30000); if (!(link && link.open)) { link = null; dial(); } }
  });
  window.addEventListener('pagehide', function (e) { if (!e.persisted) leave(); });
  R.relayed = function () { return R.host ? R.players.some(function (p) { return p.link && p.link.relayed; }) : !!(link && link.relayed); };
  window.Room = R;
})();

// Oh Bar orders: guest phones send orders straight to the bartender's device over
// WebRTC (PeerJS, as in karaoke/ and tv/). Nothing is stored on a server; the
// bartender's page has to be open to receive. The QR code carries the bar's code,
// so only people who scanned it can order.
(function () {
  'use strict';
  var PREFIX = 'jaegeuk-ohbar-', LIB = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js';
  var SRI = 'sha384-x0YgkOr/3UOZP2CRDxGW9e0Q+2Qjyr3uJrm4xU32Y7ZCNAo7Cc7bjhrZMi/dwczu';
  var known = {};
  window.OHBAR.drinks.forEach(function (d) { known[d.id] = 1; });

  function load(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage off */ } }
  function random(n) {
    var a = new Uint8Array(n), s = '';
    crypto.getRandomValues(a);
    for (var i = 0; i < n; i++) s += 'abcdefghjkmnpqrstuvwxyz23456789'.charAt(a[i] % 31);
    return s;
  }
  function lib(ok, fail) {
    if (window.Peer) { ok(); return; }
    var s = document.createElement('script');
    s.src = LIB; s.integrity = SRI; s.crossOrigin = 'anonymous';
    s.onload = ok; s.onerror = function () { s.remove(); fail(); };
    document.head.appendChild(s);
  }

  /* ---- bartender side ---- */
  var host = {
    on: load('ohbar-host-on', false), active: false, why: '', state: 'off',   /* off | wait | ready | busy */
    orders: load('ohbar-orders', []), change: function () {}, fresh: function () {}
  };
  var hp = null, conns = [], timer = 0, lock = null;
  host.code = function () {
    var c = load('ohbar-code', null);
    if (!c) { c = random(8); save('ohbar-code', c); }
    return c;
  };
  host.adopt = function (c) { save('ohbar-code', c); };
  function hstate(s) { host.state = s; host.change(); }
  function mine(gid) {
    return { t: 'state', orders: host.orders.filter(function (o) { return o.gid === gid; }).map(function (o) { return { id: o.id, status: o.status }; }) };
  }
  function tell(gid) {
    conns.forEach(function (c) { if (c.gid === gid && c.open) c.send(mine(gid)); });
  }
  /* other tabs of this browser may have changed the list */
  function fresh() { host.orders = load('ohbar-orders', host.orders); }
  function keep() { save('ohbar-orders', host.orders); host.change(); }
  function text(v, n) { return typeof v === 'string' ? v.trim().slice(0, n) : ''; }
  function receive(c, m) {
    if (!m || typeof m !== 'object') return;
    fresh();
    var gid = text(m.gid, 20);
    if (!gid) return;
    c.gid = gid;
    if (m.t === 'order' && Array.isArray(m.items)) {
      var id = text(m.id, 20), items = [];
      m.items.slice(0, 40).forEach(function (i) {
        if (Array.isArray(i) && known.hasOwnProperty(i[0]) && i[1] >= 1 && i[1] <= 20 && i[1] % 1 === 0) items.push([i[0], i[1]]);
      });
      if (!id || !items.length) return;
      var old = host.orders.filter(function (o) { return o.id === id; })[0];
      if (old) {                             /* sent again after a bad connection */
        if (old.gid === gid && old.status === 'new') { old.items = items; old.name = text(m.name, 30); old.note = text(m.note, 120); keep(); }
      } else if (host.orders.length < 300) {
        host.orders.push({ id: id, gid: gid, name: text(m.name, 30), note: text(m.note, 120), items: items, at: Date.now(), status: 'new' });
        keep(); host.fresh();
      }
    }
    c.send(mine(gid));
  }
  function again(ms) { clearTimeout(timer); timer = setTimeout(function () { open(); }, ms); }
  function open(wake) {
    clearTimeout(timer);
    if (!host.on || !host.active) return;
    if (hp && !hp.destroyed) {
      /* after the phone slept the socket can be dead without saying so: sign in again */
      if (wake && !hp.disconnected) { var q = hp; hstate('wait'); q.disconnect(); }
      else if (hp.disconnected) hp.reconnect();
      return;
    }
    hstate('wait');
    lib(function () {
      if (!host.on || (hp && !hp.destroyed)) return;
      var p = hp = new Peer(PREFIX + host.code());
      p.on('open', function () { if (p === hp) { host.why = ''; hstate('ready'); } });
      p.on('connection', function (c) {
        if (conns.length > 60) { c.close(); return; }
        conns.push(c);
        c.on('data', function (m) { receive(c, m); });
        c.on('close', function () { conns = conns.filter(function (x) { return x !== c; }); });
      });
      p.on('disconnected', function () { if (p === hp && host.on) { hstate('wait'); again(2000); } });
      p.on('error', function (e) {
        if (p !== hp) return;
        host.why = e.type;
        if (e.type === 'unavailable-id') { p.destroy(); hp = null; hstate('busy'); again(5000); }
        else if (p.destroyed || p.disconnected) { if (p.destroyed) hp = null; hstate('wait'); again(4000); }
      });
    }, function () { host.why = 'library'; hstate('wait'); again(5000); });
  }
  function awake() {
    if (!host.on || !host.active || lock || !navigator.wakeLock || document.visibilityState !== 'visible') return;
    navigator.wakeLock.request('screen').then(function (l) { lock = l; l.addEventListener('release', function () { lock = null; }); }, function () {});
  }
  host.start = function () { host.on = host.active = true; save('ohbar-host-on', true); awake(); open(); };
  host.stop = function () {
    host.on = false; save('ohbar-host-on', false); clearTimeout(timer);
    if (hp) { var p = hp; hp = null; conns = []; p.destroy(); }
    if (lock) lock.release();
    hstate('off');
  };
  host.set = function (id, status) {
    fresh();
    host.orders.forEach(function (o) { if (o.id === id) { o.status = status; tell(o.gid); } });
    keep();
  };
  /* what is left to make, one entry per drink: [{ id, n, who: [order] }] */
  host.queue = function () {
    var q = [], by = {};
    host.orders.forEach(function (o) {
      if (o.status !== 'new' && o.status !== 'making') return;
      o.items.forEach(function (i) {
        if (o.made && o.made[i[0]]) return;
        if (!by[i[0]]) q.push(by[i[0]] = { id: i[0], n: 0, who: [] });
        by[i[0]].n += i[1]; by[i[0]].who.push({ o: o, n: i[1] });
      });
    });
    return q;
  };
  /* one drink is ready for these orders; an order is done when all its drinks are */
  host.made = function (drink, ids) {
    fresh();
    host.orders.forEach(function (o) {
      if (ids.indexOf(o.id) < 0 || (o.status !== 'new' && o.status !== 'making')) return;
      (o.made = o.made || {})[drink] = 1;
      o.status = o.items.every(function (i) { return o.made[i[0]]; }) ? 'done' : 'making';
      tell(o.gid);
    });
    keep();
  };
  host.clear = function () {
    fresh();
    host.orders = host.orders.filter(function (o) { return o.status === 'new' || o.status === 'making'; });
    keep();
  };
  host.waiting = function () { return host.orders.filter(function (o) { return o.status === 'new'; }).length; };

  /* ---- guest side ---- */
  var me = { state: 'wait', why: '', change: function () {},    /* wait | ready | closed | blocked */
    orders: load('ohbar-my-orders', []).filter(function (o) { return Date.now() - o.at < 12 * 3600e3; }) };
  var gp = null, link = null, to = '', gt = 0, gid = load('ohbar-gid', null), pending = null;
  if (!gid) { gid = random(12); save('ohbar-gid', gid); }
  function gstate(s) { if (me.state !== s) { me.state = s; me.change(); } }
  function retry(ms) { clearTimeout(gt); gt = setTimeout(dial, ms); }
  function finish(ok) { var p = pending; if (p) { pending = null; clearTimeout(p.timer); p.cb(ok); } }
  function heard(m) {
    if (!m || m.t !== 'state' || !Array.isArray(m.orders)) return;
    m.orders.forEach(function (s) {
      if (last && s.id === last.id) { me.orders.push({ id: last.id, items: last.items, at: Date.now(), status: s.status }); last = null; finish(true); }
      me.orders.forEach(function (o) { if (o.id === s.id) o.status = s.status; });
    });
    save('ohbar-my-orders', me.orders);
    me.why = ''; me.state = 'ready'; me.change();
  }
  var last = null;                            /* the order not confirmed yet */
  function post() { if (last && pending && link && link.open) link.send({ t: 'order', gid: gid, id: last.id, items: last.items, name: last.name, note: last.note }); }
  /* the bar's own browser: hand the order over without any network */
  function local() { return !to || (to === load('ohbar-code', null) && load('ohbar-host-on', false)); }
  function sync() { if (local()) { fresh(); heard(mine(gid)); } }
  function dial() {
    clearTimeout(gt);
    if (local()) { sync(); return; }
    if (link && link.open) return;
    lib(function () {
      if (!gp || gp.destroyed) {
        gp = new Peer();
        gp.on('open', call);
        gp.on('disconnected', function () { if (gp && !gp.destroyed) setTimeout(function () { if (gp && gp.disconnected && !gp.destroyed) gp.reconnect(); }, 2000); });
        gp.on('error', function (e) {
          if (link && link.open) return;
          me.why = e.type; me.state = e.type === 'peer-unavailable' ? 'closed' : 'wait'; me.change();
          retry(e.type === 'peer-unavailable' ? 8000 : 4000);
        });
      } else if (gp.disconnected) { gp.reconnect(); } else if (gp.open) call();
    }, function () { me.why = 'library'; gstate('blocked'); retry(8000); });
  }
  function call() {
    if (link && link.open) return;
    if (link) link.close();
    var c = link = gp.connect(PREFIX + to, { reliable: true });
    clearTimeout(gt);
    gt = setTimeout(function () {             /* found the bar but could not get through */
      if (c !== link || c.open) return;
      link = null; c.close(); me.why = 'route'; gstate('blocked'); dial();
    }, 15000);
    c.on('open', function () { if (c !== link) return; clearTimeout(gt); c.send({ t: 'hello', gid: gid }); post(); });
    c.on('data', heard);
    c.on('close', function () { if (c === link) { link = null; gstate('closed'); retry(3000); } });
  }
  me.join = function (code) { to = code; dial(); };
  me.send = function (items, name, note, cb) {
    last = { id: last ? last.id : random(12), items: items, name: name, note: note };
    if (local()) {
      pending = { cb: cb };
      receive({ send: heard }, { t: 'order', gid: gid, id: last.id, items: items, name: name, note: note });
      return;
    }
    pending = { cb: cb, timer: setTimeout(function () { finish(false); }, 30000) };
    var sent = last;
    if (link && link.open) {
      post();
      setTimeout(function () {                /* no answer: the link is dead, make a new one */
        if (last !== sent || !pending || !link) return;
        var c = link; link = null; c.close(); dial();
      }, 5000);
    } else { if (link) { link.close(); link = null; } dial(); }
  };

  var hidden = 0;
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState !== 'visible') { hidden = Date.now(); return; }
    if (host.active) { fresh(); host.change(); }
    if (host.on && host.active) { awake(); open(Date.now() - hidden > 5000); }
    if (to) dial();
  });
  window.addEventListener('storage', function (e) {
    if (e.key !== 'ohbar-orders') return;
    var n = host.waiting();
    fresh();
    if (host.active) {
      if (host.waiting() > n) host.fresh();
      conns.forEach(function (c) { if (c.gid) tell(c.gid); });
    }
    host.change();
    if (to) sync();
  });
  window.OHORDER = { host: host, guest: me, resume: function () { if (host.on) { host.active = true; awake(); open(); } } };
})();

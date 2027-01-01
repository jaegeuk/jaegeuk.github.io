// Oh Bar orders. Two ways at once, whichever arrives first counts:
//  1. relay.js: an encrypted mailbox on public brokers. Works on any network, and an
//     order waits there while the bartender's page is closed or the phone sleeps.
//  2. straight to the bartender's device over WebRTC (PeerJS, as in karaoke/ and tv/).
// The QR code carries the bar's code, so only people who scanned it can order.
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

  /* ---- recommendations: each phone leaves one stored note with the drinks it recommends, and
     everyone with the bar's code reads all of them. The bar keeps copies and puts back any that
     a broker has forgotten ---- */
  var gid = load('ohbar-gid', null);
  if (!gid) { gid = random(12); save('ohbar-gid', gid); }
  var recs = { change: function () {} }, notes = {}, noteKey = '', seenNotes = {}, box = null;
  function useNotes(code, b) { box = b; if (noteKey !== 'ohbar-recs-' + code) { noteKey = 'ohbar-recs-' + code; notes = load(noteKey, {}); recs.change(); } }
  function note(name, m) {
    var id = name.slice(2);
    if (!/^[a-z0-9]{6,20}$/.test(id) || !Array.isArray(m.ids) || typeof m.at !== 'number') return;
    seenNotes[id] = 1;
    if (notes[id] ? notes[id].at >= m.at : Object.keys(notes).length > 300) return;
    notes[id] = { at: m.at, name: text(m.name, 30), ids: m.ids.filter(function (d, i) { return known.hasOwnProperty(d) && m.ids.indexOf(d) === i; }) };
    save(noteKey, notes); recs.change();
  }
  function putBack(all) {
    Object.keys(notes).forEach(function (id) { if (box && (id === gid || (all && !seenNotes[id]))) box.put('r/' + id, notes[id], true); });
  }
  function myName() { try { return (localStorage.getItem('ohbar-name') || '').trim().slice(0, 30); } catch (e) { return ''; } }
  recs.on = function () { return !!noteKey; };
  recs.mine = function (d) { return !!notes[gid] && notes[gid].ids.indexOf(d) >= 0; };
  recs.names = function (d) { return Object.keys(notes).filter(function (id) { return id !== gid && notes[id].ids.indexOf(d) >= 0; }).sort(function (a, b) { return notes[b].at - notes[a].at; }).map(function (id) { return notes[id].name; }); };
  recs.toggle = function (d) {
    var ids = notes[gid] ? notes[gid].ids : [];
    notes[gid] = { at: Math.max(Date.now(), notes[gid] ? notes[gid].at + 1 : 0), name: myName(), ids: recs.mine(d) ? ids.filter(function (x) { return x !== d; }) : ids.concat(d) };
    save(noteKey, notes); putBack(); recs.change();
  };
  /* the name was typed in after recommending */
  recs.rename = function () { if (notes[gid] && notes[gid].ids.length && notes[gid].name !== myName()) { notes[gid].name = myName(); notes[gid].at = Math.max(Date.now(), notes[gid].at + 1); save(noteKey, notes); putBack(); recs.change(); } };

  /* ---- bartender side ---- */
  var host = {
    on: load('ohbar-host-on', false), active: false, why: '', state: 'off',   /* off | wait | ready | busy */
    orders: load('ohbar-orders', []), change: function () {}, fresh: function () {}, cancelled: function () {}
  };
  var hp = null, conns = [], timer = 0, lock = null;
  host.code = function () {
    var c = load('ohbar-code', null);
    if (!c) { c = random(8); save('ohbar-code', c); }
    return c;
  };
  /* One device is the bar. Whoever claimed it last keeps it; the others hear of it through a
     stored message, hand over their open orders and become ordinary ordering devices. */
  host.moved = load('ohbar-moved', false);
  var dev = load('ohbar-dev', null), own = load('ohbar-own', 0), claiming = load('ohbar-claiming', 0), yielding = false;
  if (!dev) { dev = random(12); save('ohbar-dev', dev); }
  function claim() {
    own = Date.now(); claiming = own; host.moved = false;
    save('ohbar-own', own); save('ohbar-claiming', own); save('ohbar-moved', false);
    if (mail && mail.ok()) mail.put('b', { dev: dev, at: own }, true);
  }
  function owner(m) {
    if (m.dev === dev || typeof m.at !== 'number' || yielding) return;
    if (m.at > own && Date.now() - claiming > 30000) { handOver(); return; }
    /* once per claim, so two devices can never outbid each other for ever */
    if (m.at >= own) { own = m.at + 1; claiming = 0; save('ohbar-own', own); save('ohbar-claiming', 0); }      /* just claimed here; that clock runs ahead */
    mail.put('b', { dev: dev, at: own }, true);
  }
  function handOver() {
    yielding = true; fresh();
    var open = host.orders.filter(function (o) { return o.status === 'new' || o.status === 'making'; });
    var sent = open.map(function (o) {
      var left = o.items.filter(function (i) { return !(o.made && o.made[i[0]]); });
      return mail.put('o/' + o.id, { t: 'order', gid: o.gid, id: o.id, name: o.name, note: o.note, items: left, at: o.at }, true);
    });
    host.orders = host.orders.filter(function (o) { return open.indexOf(o) < 0; });
    taken = taken.filter(function (id) { return !open.some(function (o) { return o.id === id; }); });
    save('ohbar-orders', host.orders); save('ohbar-taken', taken); save('ohbar-moved', true); save('ohbar-host-on', false);
    Promise.all(sent).then(function () { setTimeout(function () { location.reload(); }, 1200); });
  }
  host.adopt = function (c) { save('ohbar-code', c); host.on = true; save('ohbar-host-on', true); claim(); };
  var said = '', peerState = 'off', mail = null, taken = load('ohbar-taken', []), gone = load('ohbar-gone', []);   /* gone: no longer listed here, but the guest may still ask how it ended */
  function hstate(s) { if (s) peerState = s; var was = host.state; host.state = !host.on ? 'off' : mail && mail.ok() ? 'ready' : peerState; if (was !== host.state || said !== host.why) { said = host.why; host.change(); } }
  function listen() {
    if (mail || !window.OHBOX || !window.crypto || !crypto.subtle) return;
    mail = window.OHBOX(host.code(), ['o/+', 'h', 'b', 'r/+'], {
      up: function () { setTimeout(function () { putBack(true); }, 5000); if (own && !yielding) setTimeout(function () { if (mail && !yielding) mail.put('b', { dev: dev, at: own }, true); }, 800); }, stored: function () {}, change: function () { hstate(); },
      got: function (name, m) {
        if (name.indexOf('r/') === 0) { note(name, m); return; }
        if (name === 'b') { owner(m); return; }
        if (yielding) return;
        if (name === 'h') { receive({ send: function () {} }, { t: 'hello', gid: m.gid }); tell(text(m.gid, 20), true); return; }
        if ((m.t !== 'order' && m.t !== 'cancel') || name !== 'o/' + m.id) return;
        mail.drop(name);
        if (!(Date.now() - m.at < 12 * 3600e3)) return;
        receive({ send: function () {} }, m);
        tell(text(m.gid, 20), true);
      }
    });
    useNotes(host.code(), mail);
  }
  function mine(gid) {
    return { t: 'state', v: Date.now(), orders: host.orders.filter(function (o) { return o.gid === gid; }).map(function (o) { return { id: o.id, status: o.status }; }).concat(gone.filter(function (o) { return o.gid === gid; }).map(function (o) { return { id: o.id, status: o.status }; })) };
  }
  var due = {};
  function post_(gid) {                       /* several brokers bring the same message: answer once */
    if (!mail || !gid || due[gid]) return;
    due[gid] = setTimeout(function () { delete due[gid]; if (mail) mail.put('s/' + gid, mine(gid), true); }, 120);
  }
  function tell(gid, mailOnly) {
    post_(gid);
    if (mailOnly) return;
    conns.forEach(function (c) { if (c.gid === gid && c.open) c.send(mine(gid)); });
  }
  /* other tabs of this browser may have changed the list */
  function fresh() { host.orders = load('ohbar-orders', host.orders); }
  function keep() { save('ohbar-orders', host.orders); host.change(); }
  function text(v, n) { return typeof v === 'string' ? v.trim().slice(0, n) : ''; }
  function bury(l) { gone = gone.concat(l.map(function (o) { return { id: o.id, gid: o.gid, status: o.status }; })).slice(-100); save('ohbar-gone', gone); }
  /* a guest may take an order back until the bartender starts on it */
  function cancel(gid, id) {
    if (!id) return;
    var o = host.orders.filter(function (x) { return x.id === id; })[0];
    if (o) {
      if (o.gid !== gid || o.status !== 'new') return;
      o.status = 'cancelled'; o.byGuest = true;
      keep(); host.cancelled(o);
    } else if (taken.indexOf(id) < 0) {
      taken.push(id); save('ohbar-taken', taken);
      bury([{ id: id, gid: gid, status: 'cancelled' }]);
    }
  }
  function receive(c, m) {
    if (!m || typeof m !== 'object') return;
    fresh();
    var gid = text(m.gid, 20);
    if (!gid) return;
    c.gid = gid;
    if (m.t === 'cancel') cancel(gid, text(m.id, 20));
    if (m.t === 'order' && Array.isArray(m.items)) {
      var id = text(m.id, 20), items = [];
      m.items.slice(0, 40).forEach(function (i) {
        if (Array.isArray(i) && known.hasOwnProperty(i[0]) && i[1] >= 1 && i[1] <= 20 && i[1] % 1 === 0) items.push([i[0], i[1]]);
      });
      if (!id || !items.length) return;
      var old = host.orders.filter(function (o) { return o.id === id; })[0];
      if (!old && taken.indexOf(id) >= 0) { c.send(mine(gid)); return; }      /* already made and cleared */
      if (old) {                             /* sent again after a bad connection */
        if (old.gid === gid && old.status === 'new') { old.items = items; old.name = text(m.name, 30); old.note = text(m.note, 120); keep(); }
      } else if (host.orders.length < 300) {
        host.orders.push({ id: id, gid: gid, name: text(m.name, 30), note: text(m.note, 120), items: items, at: Date.now(), status: 'new' });
        taken.push(id); taken = taken.slice(-400); save('ohbar-taken', taken);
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
  host.start = function () { host.on = host.active = true; save('ohbar-host-on', true); claim(); awake(); listen(); open(); };
  host.stop = function () {
    host.on = false; save('ohbar-host-on', false); clearTimeout(timer);
    if (hp) { var p = hp; hp = null; conns = []; p.destroy(); }
    if (mail) { mail.close(); mail = null; }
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
    bury(host.orders.filter(function (o) { return o.status === 'done' || o.status === 'cancelled'; }));
    host.orders = host.orders.filter(function (o) { return o.status === 'new' || o.status === 'making'; });
    keep();
  };
  host.waiting = function () { return host.orders.filter(function (o) { return o.status === 'new'; }).length; };

  /* ---- guest side ---- */
  var me = { state: 'wait', why: '', change: function () {}, done: function () {},    /* wait | ready | closed | blocked */
    orders: load('ohbar-my-orders', []).filter(function (o) { return Date.now() - o.at < 12 * 3600e3; }) };
  var gp = null, link = null, to = '', gt = 0, pending = null;
  /* ready: the bar answered lately. closed: no answer, but the mailbox takes orders. blocked: no way out */
  var post = null, asked = 0, answered = 0, began = Date.now(), version = 0, peerWhy = '';
  function gstate() {
    var now = Date.now(), up = post && post.ok(), s;
    if (now - answered < 75000 || (link && link.open && link.answered)) s = 'ready';
    else if (up) s = now - asked > 9000 ? 'closed' : 'wait';
    else s = now - began > 16000 ? 'blocked' : 'wait';
    var w = s === 'blocked' ? 'relay' + (peerWhy ? ', ' + peerWhy : '') : '';
    if (me.state !== s || me.why !== w) { me.state = s; me.why = w; me.change(); }
  }
  function hello() { if (post && post.ok()) { if (now_() - answered > 75000 || !asked) asked = now_(); post.put('h', { gid: gid }, false); } }
  function now_() { return Date.now(); }
  function letter(o) { return o.cancel ? { t: 'cancel', gid: gid, id: o.id, at: now_() } : { t: 'order', gid: gid, id: o.id, items: o.items, name: o.name, note: o.note, at: o.at }; }
  function resend() {
    if (!post) return;
    if (last && pending) post.put('o/' + last.id, letter(last), true);
    me.orders.forEach(function (o) { if (o.status === 'sent' || o.cancel) post.put('o/' + o.id, letter(o), true); });
  }
  function mailbox() {
    if (post || !window.OHBOX || !window.crypto || !crypto.subtle) return;
    post = window.OHBOX(to, ['s/' + gid, 'r/+'], {
      up: function () { setTimeout(putBack, 2500); hello(); resend(); gstate(); },
      change: function () { gstate(); },
      stored: function (name) {               /* a broker has it: safe to leave, even if the bar is asleep */
        if (!last || !pending || name !== 'o/' + last.id) return;
        var mineNow = last;
        setTimeout(function () { if (last === mineNow) { file('sent'); finish(true); } }, 5000);
      },
      got: function (name, m, old) { if (name.indexOf('r/') === 0) note(name, m); else heard(m, old); }
    });
    useNotes(to, post);
    setInterval(function () { if (document.visibilityState === 'visible') { gstate(); } }, 2000);
    setInterval(function () { if (document.visibilityState === 'visible') hello(); }, 30000);
  }
  function file(status) {
    me.orders.push({ id: last.id, items: last.items, name: last.name, note: last.note, at: last.at, status: status });
    last = null; save('ohbar-my-orders', me.orders); me.change();
  }
  function retry(ms) { clearTimeout(gt); gt = setTimeout(dial, ms); }
  function finish(ok) { var p = pending; if (p) { pending = null; clearTimeout(p.timer); p.cb(ok); } }
  function heard(m, old) {
    if (!m || m.t !== 'state' || !Array.isArray(m.orders)) return;
    if (!old) answered = Date.now();
    if (m.v < version) { gstate(); return; }
    version = m.v || version;
    var ready = [];
    m.orders.forEach(function (s) {
      if (last && s.id === last.id) { file(s.status); finish(true); }
      me.orders.forEach(function (o) {
        if (o.id !== s.id) return;
        if (s.status === 'done' && o.status !== 'done') ready.push(o);
        o.status = s.status;
        if (o.cancel && s.status !== 'new') { o.cancel = false; o.late = s.status !== 'cancelled'; }
      });
    });
    save('ohbar-my-orders', me.orders);
    gstate(); me.change();
    if (ready.length) me.done(ready);
  }
  var last = null;                            /* the order not confirmed yet */
  function direct() {
    if (!link || !link.open) return;
    if (last && pending) link.send(letter(last));
    me.orders.forEach(function (o) { if (o.status === 'sent' || o.cancel) link.send(letter(o)); });
  }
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
          peerWhy = e.type; gstate();
          retry(e.type === 'peer-unavailable' ? 8000 : 4000);
        });
      } else if (gp.disconnected) { gp.reconnect(); } else if (gp.open) call();
    }, function () { peerWhy = 'library'; gstate(); retry(8000); });
  }
  function call() {
    if (link && link.open) return;
    if (link) link.close();
    var c = link = gp.connect(PREFIX + to, { reliable: true });
    clearTimeout(gt);
    gt = setTimeout(function () {             /* found the bar but could not get through */
      if (c !== link || c.open) return;
      link = null; c.close(); peerWhy = 'route'; gstate(); retry(20000);
    }, 15000);
    c.on('open', function () { if (c !== link) return; clearTimeout(gt); c.send({ t: 'hello', gid: gid }); direct(); });
    c.on('data', function (m) { c.answered = true; heard(m); });
    c.on('close', function () { if (c === link) { link = null; answered = 0; hello(); gstate(); retry(3000); } });
  }
  me.cancel = function (id) {
    var o = me.orders.filter(function (x) { return x.id === id; })[0];
    if (!o || (o.status !== 'sent' && o.status !== 'new')) return;
    o.cancel = true; save('ohbar-my-orders', me.orders);
    if (local()) receive({ send: heard }, letter(o));
    else {
      if (post) post.put('o/' + id, letter(o), true);      /* takes the place of an order still waiting there */
      direct();
    }
    me.change();
  };
  /* only this phone's list; the bar keeps its own. No id: everything finished */
  me.forget = function (id) {
    me.orders = me.orders.filter(function (o) { return id ? o.id !== id : o.status !== 'done' && o.status !== 'cancelled'; });
    save('ohbar-my-orders', me.orders); me.change();
  };
  me.join = function (code) { to = code; if (!local()) mailbox(); dial(); };
  me.send = function (items, name, note, cb) {
    last = { id: last ? last.id : random(12), items: items, name: name, note: note, at: Date.now() };
    if (local()) {
      pending = { cb: cb };
      receive({ send: heard }, letter(last));
      return;
    }
    pending = { cb: cb, timer: setTimeout(function () { finish(false); }, 30000) };
    var sent = last;
    if (post) post.put('o/' + last.id, letter(last), true);
    if (link && link.open) {
      direct();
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
    if (host.on && host.active) { awake(); if (mail && Date.now() - hidden > 5000) mail.wake(); open(Date.now() - hidden > 5000); }
    if (post && Date.now() - hidden > 5000) { asked = Date.now(); answered = 0; post.wake(); }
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
  window.OHORDER = { recs: recs, host: host, guest: me, resume: function () { if (host.on) { host.active = true; awake(); listen(); open(); } } };
})();

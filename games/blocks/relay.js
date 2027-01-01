/* The way round when two devices cannot reach each other directly: small messages through a free
   public MQTT broker over a secure WebSocket. Only boards, scores and row counts go through it,
   under the room's code; brokers pass messages on and keep nothing. Just enough of MQTT 3.1.1. */
(function () {
  'use strict';
  var URLS = ['wss://broker.hivemq.com:8884/mqtt', 'wss://broker.emqx.io:8084/mqtt', 'wss://mqtt.eclipseprojects.io:443/mqtt'];
  var enc = new TextEncoder(), dec = new TextDecoder();
  function str(s) { var b = enc.encode(s); return [b.length >> 8, b.length & 255].concat(Array.from(b)); }
  function packet(type, body) { var n = body.length, h = [type]; do { var d = n % 128; n = Math.floor(n / 128); h.push(n ? d | 128 : d); } while (n); return new Uint8Array(h.concat(body)); }

  /* Listens on one topic. on: up(), text(string), down() */
  function line(url, topic, on) {
    var ws, buf = new Uint8Array(0), up = false, ended = false, beat = 0;
    function end() { if (ended) return; ended = true; up = false; clearInterval(beat); try { ws.close(); } catch (e) { /* never opened */ } if (on.down) on.down(); }
    try { ws = new WebSocket(url, 'mqtt'); } catch (e) { setTimeout(end, 0); return { ok: function () { return false; }, send: function () {}, close: end }; }
    ws.binaryType = 'arraybuffer';
    ws.onopen = function () { ws.send(packet(0x10, str('MQTT').concat([4, 2, 0, 40], str('jkb' + Math.random().toString(36).slice(2, 14))))); };
    ws.onclose = ws.onerror = end;
    ws.onmessage = function (e) {
      var a = new Uint8Array(e.data), b = new Uint8Array(buf.length + a.length); b.set(buf); b.set(a, buf.length); buf = b;
      for (;;) {
        var n = 0, m = 1, i = 1, d; do { if (i >= buf.length) return; d = buf[i++]; n += (d & 127) * m; m *= 128; } while (d & 128 && i < 5);
        if (n > 20000) { end(); return; } if (buf.length < i + n) return;
        var type = buf[0] >> 4, body = buf.slice(i, i + n); buf = buf.slice(i + n);
        if (type === 2) { if (body[1]) { end(); return; } ws.send(packet(0x82, [0, 1].concat(str(topic), [0]))); }
        else if (type === 9) { up = true; beat = setInterval(function () { if (ws.readyState === 1) ws.send(new Uint8Array([0xc0, 0])); }, 20000); on.up(); }
        else if (type === 3) on.text(dec.decode(body.slice(2 + (body[0] << 8 | body[1]))));
      }
    };
    return { ok: function () { return up && ws.readyState === 1; }, send: function (to, text) { if (up && ws.readyState === 1) ws.send(packet(0x30, str(to).concat(Array.from(enc.encode(text))))); }, close: end };
  }
  function read(text) { try { var v = JSON.parse(text); return v && typeof v === 'object' ? v : null; } catch (e) { return null; } }
  /* looks like a PeerJS connection, so net.js can use either */
  function pipe(put, gone) {
    var on = {}, last = 0, c = {
      open: true, relayed: true,
      on: function (k, f) { on[k] = f; },
      fire: function (k, v) { if (on[k]) on[k](v); },
      send: function (m) { if (!c.open) return; var now = Date.now(); if ((m.t === 's' || m.t === 'all') && !m.o) { if (now - last < 280) return; last = now; } put(m); },      /* board pictures at half the pace: these servers are shared */
      close: function () { if (!c.open) return; put({ t: 'shut' }); c.open = false; if (gone) gone(); setTimeout(function () { c.fire('close'); }, 0); }
    };
    return c;
  }
  function base(code) { return 'jaegeuk-' + window.Relay.game + '/' + code; }

  /* the host listens on every server; welcome(connection) for each guest that comes this way */
  function host(code, welcome, ready) {
    var lines = [], conns = {}, over = false;
    function open(i) {
      if (over) return;
      var l = lines[i] = line(URLS[i], base(code) + '/h', {
        up: ready,
        down: function () { Object.keys(conns).forEach(function (k) { if (conns[k].at === l) { var c = conns[k].c; delete conns[k]; c.open = false; c.fire('close'); } }); setTimeout(function () { if (lines[i] === l) open(i); }, 4000); },
        text: function (x) {
          var v = read(x), id = v && typeof v.f === 'string' && /^\d{6,20}$/.test(v.f) ? v.f : '', m = v && v.m; if (!id || !m || typeof m !== 'object') return;
          if (m.t === 'open') {
            if (conns[id] && conns[id].at !== l) return; if (!conns[id] && Object.keys(conns).length > 20) return;
            if (conns[id]) { conns[id].c.open = false; conns[id].c.fire('close'); }
            var to = base(code) + '/g/' + id, c = pipe(function (q) { l.send(to, JSON.stringify(q)); }, function () { if (conns[id] && conns[id].c === c) delete conns[id]; });
            conns[id] = { c: c, at: l }; welcome(c); l.send(to, '{"t":"opened"}');
          } else if (conns[id] && conns[id].at === l) { if (m.t === 'shut') { var k = conns[id].c; delete conns[id]; k.open = false; k.fire('close'); } else conns[id].c.fire('data', m); }
        }
      });
    }
    URLS.forEach(function (u, i) { open(i); });
    return { ok: function () { return lines.some(function (l) { return l && l.ok(); }); }, wake: function () { lines.forEach(function (l) { l.close(); }); lines.forEach(function (l, i) { open(i); }); }, close: function () { over = true; lines.forEach(function (l) { l.close(); }); } };
  }
  /* a guest asks on every server and stays with the first that answers; done(connection) or done(null) */
  function join(code, id, wait, done) {
    var lines = [], got = null, over = false, timer = setTimeout(function () { finish(null); }, wait);
    function finish(c) { if (over) return; over = true; clearTimeout(timer); lines.forEach(function (l) { if (!c || l !== c.at) l.close(); }); done(c); }
    URLS.forEach(function (u) {
      var l = line(u, base(code) + '/g/' + id, {
        up: function () { l.send(base(code) + '/h', JSON.stringify({ f: id, m: { t: 'open' } })); },
        down: function () { if (got && got.at === l) { got.open = false; got.fire('close'); } },
        text: function (x) {
          var m = read(x); if (!m) return;
          if (m.t === 'opened') { if (over || got) return; got = pipe(function (q) { l.send(base(code) + '/h', JSON.stringify({ f: id, m: q })); }, function () { setTimeout(l.close, 200); }); got.at = l; finish(got); }
          else if (got && got.at === l) { if (m.t === 'shut') { got.open = false; got.fire('close'); l.close(); } else got.fire('data', m); }
        }
      });
      lines.push(l);
    });
    return { stop: function () { if (!over) { over = true; clearTimeout(timer); lines.forEach(function (l) { l.close(); }); } } };
  }
  window.Relay = { game: 'blocks', host: host, join: join };
})();

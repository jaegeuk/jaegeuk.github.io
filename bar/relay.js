// Oh Bar mailbox: orders travel through free public MQTT brokers over secure WebSockets,
// so the two phones never have to reach each other. An order is left as a retained message
// and waits there until the bartender's page picks it up and removes it. Everything is
// encrypted with a key made from the bar's code; the topic is a hash of it, so a broker
// sees neither names nor drinks. Just enough of MQTT 3.1.1.
(function () {
  'use strict';
  var URLS = window.OHBAR_RELAYS || ['wss://broker.hivemq.com:8884/mqtt', 'wss://broker.emqx.io:8084/mqtt', 'wss://mqtt.eclipseprojects.io:443/mqtt'];
  var enc = new TextEncoder(), dec = new TextDecoder();
  function str(s) { var b = Array.from(enc.encode(s)); return [b.length >> 8, b.length & 255].concat(b); }
  function packet(head, body) {
    var n = body.length, h = [head];
    do { var d = n % 128; n = Math.floor(n / 128); h.push(n ? d | 128 : d); } while (n);
    return new Uint8Array(h.concat(body));
  }

  /* one broker. on: up(), got(topic, bytes, wasStored), ack(id), down() */
  function line(url, topics, on) {
    var ws, buf = new Uint8Array(0), up = false, over = false, beat = 0, seen = Date.now();
    var slow = setTimeout(end, 12000);
    function end() {
      if (over) return;
      over = true; up = false; clearInterval(beat); clearTimeout(slow);
      try { ws.close(); } catch (e) { /* never opened */ }
      on.down();
    }
    try { ws = new WebSocket(url, 'mqtt'); } catch (e) { setTimeout(end, 0); return { ok: function () { return false; }, put: function () {}, close: end }; }
    ws.binaryType = 'arraybuffer';
    ws.onopen = function () { ws.send(packet(0x10, str('MQTT').concat([4, 2, 0, 40], str('ohb' + Math.random().toString(36).slice(2, 14))))); };
    ws.onclose = ws.onerror = end;
    ws.onmessage = function (e) {
      seen = Date.now();
      var a = new Uint8Array(e.data), b = new Uint8Array(buf.length + a.length);
      b.set(buf); b.set(a, buf.length); buf = b;
      for (;;) {
        var n = 0, m = 1, i = 1, d;
        do { if (i >= buf.length) return; d = buf[i++]; n += (d & 127) * m; m *= 128; } while (d & 128 && i < 5);
        if (n > 20000) { end(); return; }
        if (buf.length < i + n) return;
        var head = buf[0], body = buf.slice(i, i + n);
        buf = buf.slice(i + n);
        var type = head >> 4;
        if (type === 2) {
          if (body[1]) { end(); return; }
          ws.send(packet(0x82, topics.reduce(function (l, t) { return l.concat(str(t), [0]); }, [0, 1])));
        } else if (type === 9) {
          up = true; clearTimeout(slow);
          beat = setInterval(function () {
            if (Date.now() - seen > 45000) { end(); return; }      /* silent: dead without saying so */
            if (ws.readyState === 1) ws.send(new Uint8Array([0xc0, 0]));
          }, 15000);
          on.up();
        } else if (type === 4) on.ack(body[0] << 8 | body[1]);
        else if (type === 3) {
          var l = body[0] << 8 | body[1], at = 2 + l + (head & 6 ? 2 : 0);
          on.got(dec.decode(body.slice(2, 2 + l)), body.slice(at), !!(head & 1));
        }
      }
    };
    return {
      ok: function () { return up && ws.readyState === 1; },
      put: function (topic, bytes, keep, id) {
        if (!up || ws.readyState !== 1) return;
        ws.send(packet(0x30 | (keep ? 1 : 0) | (id ? 2 : 0), str(topic).concat(id ? [id >> 8, id & 255] : [], Array.from(bytes))));
      },
      close: end
    };
  }

  /* box(code, names, on): listens to the names ('o/+', 's/<guest>'), on every broker at once.
     on: up(), got(name, object, wasStored), stored(name), change() */
  function box(code, names, on) {
    var lines = [], over = false, key = null, root = '', ids = {}, next = 1;
    function hash(s) { return crypto.subtle.digest('SHA-256', enc.encode(s)); }
    var ready = Promise.all([hash('ohbar-topic:' + code), hash('ohbar-key:' + code)]).then(function (h) {
      root = 'ohbar/' + Array.from(new Uint8Array(h[0])).slice(0, 12).map(function (b) { return ('0' + b.toString(16)).slice(-2); }).join('') + '/';
      return crypto.subtle.importKey('raw', h[1], 'AES-GCM', false, ['encrypt', 'decrypt']);
    }).then(function (k) { key = k; if (!over) URLS.forEach(function (u, i) { open(i, 0); }); });
    function open(i, fails) {
      if (over) return;
      var l = lines[i] = line(URLS[i], names.map(function (n) { return root + n; }), {
        up: function () { fails = 0; if (!over) { on.change(); on.up(); } },
        ack: function (id) { if (ids[id]) { on.stored(ids[id]); delete ids[id]; } },
        down: function () {
          if (over || lines[i] !== l) return;
          on.change();
          setTimeout(function () { if (lines[i] === l) open(i, fails + 1); }, Math.min(2000 * Math.pow(2, fails), 30000));
        },
        got: function (topic, bytes, old) {
          if (over || topic.indexOf(root) !== 0 || bytes.length < 29) return;
          crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, key, bytes.slice(12)).then(function (p) {
            var v = JSON.parse(dec.decode(p));
            if (!over && v && typeof v === 'object') on.got(topic.slice(root.length), v, old);
          }).catch(function () { /* not ours */ });
        }
      });
    }
    return {
      ok: function () { return lines.some(function (l) { return l && l.ok(); }); },
      put: function (name, v, keep) {
        return ready.then(function () {
          var iv = crypto.getRandomValues(new Uint8Array(12));
          return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, enc.encode(JSON.stringify(v))).then(function (c) {
            var all = new Uint8Array(12 + c.byteLength), id = 0;
            all.set(iv); all.set(new Uint8Array(c), 12);
            if (keep) { id = next = next % 60000 + 1; ids[id] = name; }
            lines.forEach(function (l) { l.put(root + name, all, keep, id); });
          });
        });
      },
      drop: function (name) { lines.forEach(function (l) { l.put(root + name, [], true, 0); }); },
      wake: function () { if (key) lines.slice().forEach(function (l, i) { lines[i] = null; l.close(); open(i, 0); }); },
      close: function () { over = true; lines.forEach(function (l) { if (l) l.close(); }); }
    };
  }
  window.OHBOX = box;
})();

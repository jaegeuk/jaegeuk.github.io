/* Chess rules and the computer player. Runs in the page (rules) and as a worker (thinking).
   Board: 64 numbers, a8 first. 1 pawn, 2 knight, 3 bishop, 4 rook, 5 queen, 6 king; white positive, black negative. */
(function (root) {
  'use strict';
  var N = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]], DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]], LINE = [[1, 0], [-1, 0], [0, 1], [0, -1]], ALL = DIAG.concat(LINE);
  var WORTH = [0, 100, 320, 330, 500, 920, 0];

  function fresh() {
    var back = [4, 2, 3, 5, 6, 3, 2, 4], b = [], i;
    for (i = 0; i < 64; i++) b.push(i < 8 ? -back[i] : i < 16 ? -1 : i >= 56 ? back[i - 56] : i >= 48 ? 1 : 0);
    return { b: b, t: 1, c: 15, e: -1, h: 0 };          /* t: side to move; c: castling rights KQkq = 1 2 4 8; e: en passant square; h: half moves since a capture or pawn move */
  }
  function hit(b, sq, by) {              /* is sq attacked by side by */
    var x = sq & 7, y = sq >> 3, i, k, X, Y, p;
    for (i = -1; i < 2; i += 2) { X = x + i; Y = y + by; if (X >= 0 && X < 8 && Y >= 0 && Y < 8 && b[Y * 8 + X] === by) return true; }
    for (i = 0; i < 8; i++) { X = x + N[i][0]; Y = y + N[i][1]; if (X >= 0 && X < 8 && Y >= 0 && Y < 8 && b[Y * 8 + X] === 2 * by) return true; }
    for (i = 0; i < 8; i++) for (k = 1; k < 8; k++) {
      X = x + ALL[i][0] * k; Y = y + ALL[i][1] * k; if (X < 0 || X > 7 || Y < 0 || Y > 7) break;
      p = b[Y * 8 + X] * by; if (!p) continue;
      if (p === 5 || (p === 6 && k === 1) || p === (i < 4 ? 3 : 4)) return true; break;
    }
    return false;
  }
  function inCheck(s, side) { return hit(s.b, s.b.indexOf(6 * side), -side); }
  /* a move: from | to << 6 | piece to become << 12 | flag << 15 (1 en passant, 2 castling, 3 two-step) */
  function pseudo(s, only) {
    var b = s.b, t = s.t, l = [], f, x, y, p, i, k, X, Y, q, to;
    function pawn(from, to, flag) { var last = to < 8 || to > 55; if (last) for (var r = 5; r > 1; r--) l.push(from | to << 6 | r << 12); else l.push(from | to << 6 | (flag || 0) << 15); }
    for (f = 0; f < 64; f++) {
      p = b[f] * t; if (p <= 0) continue; x = f & 7; y = f >> 3;
      if (p === 1) {
        to = f - 8 * t;
        if (!b[to] && (!only || to < 8 || to > 55)) { pawn(f, to); if (!only && y === (t > 0 ? 6 : 1) && !b[to - 8 * t]) l.push(f | (to - 8 * t) << 6 | 3 << 15); }
        for (i = -1; i < 2; i += 2) { if (x + i < 0 || x + i > 7) continue; q = to + i; if (b[q] * t < 0) pawn(f, q); else if (q === s.e) l.push(f | q << 6 | 1 << 15); }
      } else if (p === 2 || p === 6) {
        var jump = p === 2 ? N : ALL;
        for (i = 0; i < 8; i++) { X = x + jump[i][0]; Y = y + jump[i][1]; if (X < 0 || X > 7 || Y < 0 || Y > 7) continue; q = b[Y * 8 + X] * t; if (q < 0 || (!q && !only)) l.push(f | (Y * 8 + X) << 6); }
        if (p === 6 && !only && s.c & (t > 0 ? 3 : 12) && !hit(b, f, -t)) {
          if (s.c & (t > 0 ? 1 : 4) && !b[f + 1] && !b[f + 2] && !hit(b, f + 1, -t)) l.push(f | (f + 2) << 6 | 2 << 15);
          if (s.c & (t > 0 ? 2 : 8) && !b[f - 1] && !b[f - 2] && !b[f - 3] && !hit(b, f - 1, -t)) l.push(f | (f - 2) << 6 | 2 << 15);
        }
      } else {
        var d = p === 3 ? DIAG : p === 4 ? LINE : ALL;
        for (i = 0; i < d.length; i++) for (k = 1; k < 8; k++) { X = x + d[i][0] * k; Y = y + d[i][1] * k; if (X < 0 || X > 7 || Y < 0 || Y > 7) break; q = b[Y * 8 + X] * t; if (q > 0) break; if (q < 0 || !only) l.push(f | (Y * 8 + X) << 6); if (q) break; }
      }
    }
    return l;
  }
  var KEEP = []; for (var z = 0; z < 64; z++) KEEP.push(15); KEEP[0] = 7; KEEP[4] = 3; KEEP[7] = 11; KEEP[56] = 13; KEEP[60] = 12; KEEP[63] = 14;
  function make(s, m) {
    var b = s.b, f = m & 63, to = m >> 6 & 63, r = m >> 12 & 7, flag = m >> 15, p = b[f], u = { m: m, p: p, x: b[to], c: s.c, e: s.e, h: s.h };
    b[to] = r ? r * s.t : p; b[f] = 0; s.h = b[to] === p && !u.x && p * s.t !== 1 ? s.h + 1 : 0; s.e = -1;
    if (flag === 1) b[to + 8 * s.t] = 0; else if (flag === 3) s.e = to + 8 * s.t; else if (flag === 2) { if (to > f) { b[to - 1] = b[to + 1]; b[to + 1] = 0; } else { b[to + 1] = b[to - 2]; b[to - 2] = 0; } }
    s.c &= KEEP[f] & KEEP[to]; s.t = -s.t; return u;
  }
  function undo(s, u) {
    var b = s.b, m = u.m, f = m & 63, to = m >> 6 & 63, flag = m >> 15; s.t = -s.t; b[f] = u.p; b[to] = u.x; s.c = u.c; s.e = u.e; s.h = u.h;
    if (flag === 1) b[to + 8 * s.t] = -s.t; else if (flag === 2) { if (to > f) { b[to + 1] = b[to - 1]; b[to - 1] = 0; } else { b[to - 2] = b[to + 1]; b[to + 1] = 0; } }
  }
  function legal(s) { return pseudo(s).filter(function (m) { var u = make(s, m), ok = !inCheck(s, -s.t); undo(s, u); return ok; }); }
  function key(s) { return s.b.join('') + s.t + s.c + s.e; }
  function bare(s) { var l = s.b.filter(function (p) { return p && Math.abs(p) !== 6; }).map(Math.abs); return !l.length || (l.length === 1 && (l[0] === 2 || l[0] === 3)); }      /* nobody can give mate */

  /* ---- judging a position, in hundredths of a pawn, for the side to move ---- */
  var PLACE = [null, [], [], [], [], [], [], []];
  for (var q = 0; q < 64; q++) {
    var x = q & 7, y = q >> 3, mid = 3.5 - Math.max(Math.abs(x - 3.5), Math.abs(y - 3.5)), up = 6 - y, cen = x > 1 && x < 6;
    PLACE[1].push(y === 0 || y === 7 ? 0 : [0, 2, 8, 18, 36, 70][up] + (cen && up > 1 ? (x === 3 || x === 4 ? 16 : 6) : 0) - (up === 0 && (x === 3 || x === 4) ? 20 : 0));
    PLACE[2].push(-28 + mid * 17); PLACE[3].push(-12 + mid * 9 - (y === 7 ? 8 : 0)); PLACE[4].push((y === 1 ? 18 : 0) + (y === 7 && (x === 3 || x === 4) ? 8 : 0) - (x === 0 || x === 7 ? 3 : 0)); PLACE[5].push(-8 + mid * 4);
    PLACE[6].push(y === 7 ? (x === 6 || x === 2 || x === 1 ? 28 : x === 4 || x === 3 || x === 5 ? -4 : 14) : -22 - 14 * (6 - Math.max(y, 3)));
    PLACE[7].push(-36 + mid * 22);       /* the king once few pieces are left */
  }
  function judge(s) {
    var b = s.b, v = 0, heavy = 0, i, p, a, kings = [], bish = [0, 0];
    for (i = 0; i < 64; i++) {
      p = b[i]; if (!p) continue; a = p < 0 ? -p : p; if (a === 6) { kings.push(i); continue; } if (a > 1) heavy += WORTH[a]; if (a === 3) bish[p > 0 ? 0 : 1]++;
      v += p > 0 ? WORTH[a] + PLACE[a][i] : -WORTH[a] - PLACE[a][i ^ 56];
    }
    var table = PLACE[heavy < 2700 ? 7 : 6]; kings.forEach(function (k) { v += b[k] > 0 ? table[k] : -table[k ^ 56]; });
    v += (bish[0] > 1 ? 30 : 0) - (bish[1] > 1 ? 30 : 0);
    return v * s.t;
  }

  /* ---- searching ---- */
  var nodes, stopAt, killers, past;
  function order(s, l, first, ply) {
    var b = s.b;
    return l.map(function (m) { var x = Math.abs(b[m >> 6 & 63]), v = m === first ? 1e6 : x ? 1e4 + WORTH[x] * 10 - WORTH[Math.abs(b[m & 63])] : (m >> 12 & 7) === 5 ? 9e3 : killers[ply] === m ? 8e3 : 0; return [v, m]; }).sort(function (p, q) { return q[0] - p[0]; });
  }
  function quiet(s, al, be, deep) {
    var v = judge(s); if (v >= be) return v; if (v > al) al = v; if (!deep) return al;
    var l = order(s, pseudo(s, true), 0, 99);
    for (var i = 0; i < l.length; i++) { var u = make(s, l[i][1]); if (inCheck(s, -s.t)) { undo(s, u); continue; } v = -quiet(s, -be, -al, deep - 1); undo(s, u); if (v >= be) return v; if (v > al) al = v; }
    return al;
  }
  function search(s, depth, al, be, ply) {
    if (!(++nodes & 1023) && Date.now() > stopAt) throw 'time';
    if (s.h >= 100 || bare(s)) return 0; if (ply && past[key(s)]) return 0;
    var chk = inCheck(s, s.t); if (chk && ply < 12) depth++;
    if (depth <= 0) return quiet(s, al, be, 6);
    var l = order(s, pseudo(s), 0, ply), any = false;
    for (var i = 0; i < l.length; i++) {
      var m = l[i][1], u = make(s, m); if (inCheck(s, -s.t)) { undo(s, u); continue; }
      any = true; var v; try { v = -search(s, depth - 1, -be, -al, ply + 1); } finally { undo(s, u); }
      if (v >= be) { if (!u.x) killers[ply] = m; return v; } if (v > al) al = v;
    }
    return any ? al : chk ? -1e5 + ply : 0;
  }
  /* level: easy, mid, hard. seen: keys of positions already played, so it does not shuffle into a draw */
  function think(s, level, seen) {
    var l = legal(s), best = null, scores = []; if (!l.length) return 0;
    past = {}; (seen || []).forEach(function (k) { past[k] = 1; }); killers = []; nodes = 0;
    var most = level === 'easy' ? 1 : level === 'mid' ? 3 : 20; stopAt = Date.now() + (level === 'hard' ? 1800 : 900);
    var list = l.slice(); best = list[0];
    for (var d = 1; d <= most; d++) {
      var al = -1e6, now = null, sc = [];
      try {
        var o = order(s, list, best, 0);
        for (var i = 0; i < o.length; i++) { var m = o[i][1], u = make(s, m), v; try { v = -search(s, d - 1, -1e6, level === 'hard' ? -al : 1e6, 1); } finally { undo(s, u); } sc.push([v, m]); if (v > al) { al = v; now = m; } }
      } catch (e) { if (e !== 'time') throw e; if (now) best = now; break; }
      best = now; scores = sc; if (al > 9e4) break;
    }
    if (level !== 'hard' && scores.length) {            /* not always the very best move */
      var slack = level === 'easy' ? 90 : 18, top = scores.reduce(function (a, c) { return Math.max(a, c[0]); }, -1e9), ok = scores.filter(function (c) { return c[0] >= top - slack; });
      if (top < 9e4) best = ok[Math.floor(Math.random() * ok.length)][1];
    }
    return best;
  }
  function perft(s, d) { var l = legal(s); if (d < 2) return l.length; return l.reduce(function (n, m) { var u = make(s, m); n += perft(s, d - 1); undo(s, u); return n; }, 0); }
  root.Chess = { fresh: fresh, legal: legal, make: make, undo: undo, inCheck: inCheck, key: key, bare: bare, think: think, perft: perft };
  if (typeof document === 'undefined' && typeof root.postMessage === 'function') root.onmessage = function (e) { root.postMessage({ n: e.data.n, m: think(e.data.s, e.data.level, e.data.seen) }); };
  if (typeof module !== 'undefined') module.exports = root.Chess;
})(typeof self !== 'undefined' ? self : globalThis);

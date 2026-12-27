/* 집 노래방 — score show, shared by the phone page and the projector screen.
 *
 * KFX.pick(score)  → { style, event } decided once on the phone, so both screens show the same
 * KFX.reveal(o)    → plays the reveal in the score overlay:
 *   o = { box, num, msg, bars, ev, score (final), base, text, event, style, empty, ctx() }
 *
 * Reveal styles: drum (drumroll + flicker), slot (digit reels), meter (count-up with a rising tone),
 * stamp ("채점 중…" then the number slams down). Afterwards: effects by score (fireworks, confetti,
 * applause, a sad trombone) and, now and then, a 보너스 or a 벌칙 card.
 */
window.KFX = (function () {
  'use strict';

  var BONUS = [
    { t: '고음 장인 보너스', d: 5 }, { t: '럭키 세븐!', d: 7 }, { t: '오늘의 행운 곡', d: 3 },
    { t: '분위기 메이커', d: 4 }, { t: '감성 폭발', d: 3 }, { t: '박수 갈채', d: 2 },
    { t: '노래방 사장님 서비스', d: 10, rare: true }
  ];
  var PENALTY = [
    { t: '다음 곡은 옆 사람이 골라 줍니다' }, { t: '애교 3초 발사!' }, { t: '다음 곡 첫 소절은 춤추면서' },
    { t: '마이크 잡고 감사 인사 한마디' }, { t: '다 같이 박수 10번 받기' }, { t: '다음 곡 랩 파트는 혼자서' },
    { t: '음료수 한 잔 쏘기' }, { t: '앙코르! 후렴 한 번 더' }, { t: '다음 곡은 눈 감고 부르기' },
    { t: '삑사리 감점', d: -3 }, { t: '마이크가 너무 멀어요', d: -2 }
  ];
  var STYLES = ['drum', 'slot', 'meter', 'stamp'];

  function pick(score) {
    var out = { style: STYLES[Math.floor(Math.random() * STYLES.length)], event: null };
    var r = Math.random();
    if (r < 0.18) {
      var pool = BONUS.filter(function (b) { return !b.rare || Math.random() < 0.25; });
      var b = pool[Math.floor(Math.random() * pool.length)];
      out.event = { kind: 'bonus', icon: '🎁', title: '보너스!', text: b.t + ' +' + b.d, d: b.d };
    } else if (r < 0.35) {
      var pool2 = PENALTY.filter(function (p) { return !(p.d && score >= 98); });
      var p = pool2[Math.floor(Math.random() * pool2.length)];
      out.event = { kind: 'penalty', icon: '🎲', title: '벌칙!', text: p.t + (p.d ? ' ' + p.d : ''), d: p.d || 0 };
    }
    return out;
  }

  /* ---------------------------------------------------------------- sounds */
  var getCtx = function () { return null; };
  function noiseBuf(c, sec, shape) {
    var len = Math.ceil(c.sampleRate * sec), b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * shape(i / len, i);
    return b;
  }
  function play(c, buf, type, freq, gain, when) {
    var s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    f.type = type; f.frequency.value = freq; g.gain.value = gain;
    s.buffer = buf; s.connect(f); f.connect(g); g.connect(c.destination); s.start(when || 0);
    return s;
  }
  function tone(c, midi, t, dur, type, vol) {
    var o = c.createOscillator(), g = c.createGain(), lp = c.createBiquadFilter();
    o.type = type || 'sawtooth'; o.frequency.value = 440 * Math.pow(2, (midi - 69) / 12);
    lp.type = 'lowpass'; lp.frequency.value = 2600;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol || 0.12, t + 0.02);
    g.gain.setValueAtTime(vol || 0.12, t + dur * 0.7); g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(lp); lp.connect(g); g.connect(c.destination); o.start(t); o.stop(t + dur + 0.05);
    return o;
  }
  var S = {
    drum: function (ms) {
      var c = getCtx(); if (!c) return function () {};
      var hit = Math.floor(c.sampleRate / 22), len = ms / 1000 + 0.1;
      var s = play(c, noiseBuf(c, len, function (p, i) { return Math.exp(-((i % hit) / hit) * 9) * (0.35 + 0.65 * p) * 0.5; }), 'bandpass', 900, 0.9);
      return function () { try { s.stop(); } catch (e) {} };
    },
    crash: function () { var c = getCtx(); if (c) play(c, noiseBuf(c, 1.2, function (p) { return Math.exp(-p * 3.4) * 0.4; }), 'highpass', 4000, 1); },
    tick: function () { var c = getCtx(); if (c) tone(c, 96, c.currentTime, 0.03, 'square', 0.05); },
    thud: function () {
      var c = getCtx(); if (!c) return;
      var o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
      o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.25);
      g.gain.setValueAtTime(0.6, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + 0.32);
    },
    rise: function (sec) {
      var c = getCtx(); if (!c) return;
      var o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
      o.type = 'triangle'; o.frequency.setValueAtTime(200, t); o.frequency.exponentialRampToValueAtTime(900, t + sec);
      g.gain.setValueAtTime(0.0, t); g.gain.linearRampToValueAtTime(0.08, t + 0.1); g.gain.setValueAtTime(0.08, t + sec - 0.05); g.gain.linearRampToValueAtTime(0, t + sec);
      o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + sec + 0.05);
    },
    fanfare: function (big) {
      var c = getCtx(); if (!c) return; var t = c.currentTime + 0.05;
      var n = big ? [[60, 0, .14], [64, .14, .14], [67, .28, .14], [72, .42, .8], [67, .42, .8], [76, .42, .8]]
                  : [[67, 0, .15], [72, .15, .6], [76, .15, .6]];
      n.forEach(function (x) { tone(c, x[0], t + x[1], x[2]); });
    },
    applause: function (sec) {
      var c = getCtx(); if (!c) return;
      var len = sec || 2.5;
      play(c, noiseBuf(c, len, function (p, i) {
        var clap = (Math.sin(i * 0.013) + Math.sin(i * 0.0071) + Math.sin(i * 0.0029)) > 1.2 ? 1 : 0.25;
        return clap * Math.min(1, p * 8) * Math.min(1, (1 - p) * 3) * 0.35;
      }), 'bandpass', 1800, 1);
    },
    sad: function () {   // 띠로리~
      var c = getCtx(); if (!c) return; var t = c.currentTime + 0.05;
      [[67, 0, .35], [66, .35, .35], [65, .7, .35], [64, 1.05, .9]].forEach(function (x) { tone(c, x[0], t + x[1], x[2], 'triangle', 0.14); });
    },
    coin: function () { var c = getCtx(); if (!c) return; var t = c.currentTime; tone(c, 83, t, 0.08, 'square', 0.08); tone(c, 88, t + 0.08, 0.35, 'square', 0.08); },
    boing: function () {
      var c = getCtx(); if (!c) return;
      var o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
      o.type = 'sine'; o.frequency.setValueAtTime(320, t); o.frequency.exponentialRampToValueAtTime(90, t + 0.5);
      g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
      o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + 0.62);
    }
  };

  /* ---------------------------------------------------------------- visuals */
  function confetti(box, n) {
    var colors = ['#f5c542', '#7fb0ea', '#e0533d', '#4fc797', '#c9c3ff', '#ff8ad8'];
    for (var i = 0; i < (n || 70); i++) {
      var p = document.createElement('i');
      p.className = 'confetti';
      p.style.left = Math.random() * 100 + '%';
      p.style.background = colors[i % colors.length];
      p.style.animationDuration = (2 + Math.random() * 2.5) + 's';
      p.style.animationDelay = Math.random() * 0.6 + 's';
      box.appendChild(p);
      setTimeout(function (el) { el.remove(); }, 5500, p);
    }
  }
  function balloons(box) {
    var col = ['#e0533d', '#f5c542', '#7fb0ea', '#4fc797', '#ff8ad8'];
    for (var i = 0; i < 9; i++) {
      var b = document.createElement('i');
      b.className = 'balloon';
      b.style.left = (5 + Math.random() * 90) + '%';
      b.style.background = col[i % col.length];
      b.style.animationDuration = (3.5 + Math.random() * 2) + 's';
      b.style.animationDelay = Math.random() * 0.8 + 's';
      box.appendChild(b);
      setTimeout(function (el) { el.remove(); }, 7000, b);
    }
  }
  function fireworks(box, sec) {
    var cv = document.createElement('canvas');
    cv.className = 'fx-canvas';
    box.appendChild(cv);
    var W = cv.width = box.clientWidth || 800, H = cv.height = box.clientHeight || 450;
    var g = cv.getContext('2d'), parts = [], t0 = performance.now(), last = 0;
    var cols = ['#f5c542', '#ff6b6b', '#7fb0ea', '#4fc797', '#ff8ad8', '#ffffff'];
    function burst() {
      var x = W * (0.15 + Math.random() * 0.7), y = H * (0.15 + Math.random() * 0.4), c = cols[Math.floor(Math.random() * cols.length)];
      for (var i = 0; i < 60; i++) {
        var a = Math.random() * Math.PI * 2, v = 1.5 + Math.random() * 3.5;
        parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, c: c });
      }
      S.thud();
    }
    (function frame(now) {
      var el = now - t0;
      if (el < sec * 1000 && now - last > 420) { last = now; burst(); }
      g.globalCompositeOperation = 'destination-out';
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'lighter';
      parts = parts.filter(function (p) { return p.life > 0; });
      parts.forEach(function (p) {
        p.x += p.vx; p.y += p.vy; p.vy += 0.05; p.vx *= 0.985; p.vy *= 0.985; p.life -= 0.012;
        g.globalAlpha = Math.max(0, p.life); g.fillStyle = p.c;
        g.fillRect(p.x, p.y, 3, 3);
      });
      g.globalAlpha = 1;
      if (el < sec * 1000 + 2500) requestAnimationFrame(frame); else cv.remove();
    })(t0);
  }
  function cls(el, name, ms) { el.classList.remove(name); void el.offsetWidth; el.classList.add(name); if (ms) setTimeout(function () { el.classList.remove(name); }, ms); }

  /* ---------------------------------------------------------------- reveal */
  function reveal(o) {
    getCtx = o.ctx || getCtx;
    var box = o.box, num = o.num, base = o.empty ? o.score : (o.base != null ? o.base : o.score), fin = o.score;
    box.classList.remove('done', 'perfect');
    num.className = '';
    o.msg.textContent = '';
    o.ev.hidden = true;
    o.ev.className = 'score-event';
    var style = o.empty ? 'drum' : (o.style || 'drum');
    var dur = o.empty ? 600 : 2600;

    var after = function () {
      box.classList.add('done');
      num.textContent = base;
      o.msg.textContent = o.text || '';
      o.bars.querySelectorAll('i').forEach(function (i) { i.style.width = i.getAttribute('data-w') + '%'; });
      if (o.empty) { S.boing(); return finish(); }
      tierFx(base);
      if (!o.event) return finish();
      setTimeout(function () {
        var e = o.event;
        o.ev.innerHTML = '<b>' + e.icon + ' ' + e.title + '</b><span></span>';
        o.ev.querySelector('span').textContent = e.text;
        o.ev.className = 'score-event ' + e.kind;
        o.ev.hidden = false;
        if (e.kind === 'bonus') S.coin(); else S.boing();
        cls(box.querySelector('.score-card') || box, e.kind === 'bonus' ? 'jump' : 'shake', 700);
        if (fin !== base) {
          var t0 = performance.now(), from = base;
          (function step(now) {
            var p = Math.min(1, (now - t0) / 800);
            num.textContent = Math.round(from + (fin - from) * p);
            if (p < 1) { S.tick(); setTimeout(function () { requestAnimationFrame(step); }, 60); return; }
            cls(num, 'pop');
            if (fin >= 95 && base < 95) { fireworks(box, 2.5); S.applause(2); }
            finish();
          })(t0);
        } else finish();
      }, 1500);
    };
    function finish() {
      if (fin === 100 && !o.empty) { box.classList.add('perfect'); o.msg.textContent = 'PERFECT! 100점!'; fireworks(box, 4); }
      if (o.onDone) o.onDone();
    }
    function tierFx(s) {
      if (s >= 95) { fireworks(box, 3.5); S.fanfare(true); setTimeout(function () { S.applause(3); }, 600); confetti(box, 90); }
      else if (s >= 85) { S.fanfare(true); confetti(box, 70); }
      else if (s >= 70) { S.fanfare(false); balloons(box); setTimeout(function () { S.applause(1.8); }, 400); }
      else { S.sad(); cls(num, 'wobble', 1600); }
    }

    var str = String(base);
    if (style === 'slot') {
      // reels stop one by one, left to right
      var t0 = performance.now(), stops = str.split('').map(function (_, i) { return 900 + i * 700; });
      var endAt = stops[stops.length - 1];
      (function step(now) {
        var el = now - t0, s = '';
        for (var i = 0; i < str.length; i++) s += el >= stops[i] ? str[i] : Math.floor(Math.random() * 10);
        num.textContent = s;
        S.tick();
        if (el < endAt) { setTimeout(function () { requestAnimationFrame(step); }, 70); return; }
        S.crash(); cls(num, 'pop'); after();
      })(t0);
    } else if (style === 'meter') {
      S.rise(dur / 1000);
      var t1 = performance.now();
      (function step(now) {
        var p = Math.min(1, (now - t1) / dur), e = 1 - Math.pow(1 - p, 3);
        num.textContent = Math.round(base * e);
        if (p < 1) { requestAnimationFrame(step); return; }
        S.crash(); cls(num, 'pop'); after();
      })(t1);
    } else if (style === 'stamp') {
      var dots = 0;
      num.textContent = '';
      num.classList.add('thinking');
      var iv = setInterval(function () { dots = (dots + 1) % 4; num.textContent = '채점 중' + '...'.slice(0, dots); }, 300);
      setTimeout(function () {
        clearInterval(iv);
        num.classList.remove('thinking');
        num.textContent = base;
        cls(num, 'stamp');
        S.thud(); setTimeout(S.crash, 120);
        cls(box.querySelector('.score-card') || box, 'shake', 500);
        setTimeout(after, 500);
      }, 1900);
    } else {
      var stop = S.drum(dur), t2 = performance.now();
      (function step(now) {
        var p = Math.min(1, (now - t2) / dur);
        num.textContent = p < 1 ? Math.floor(Math.random() * 100) : base;
        if (p < 1) { setTimeout(function () { requestAnimationFrame(step); }, 45); return; }
        stop(); S.crash(); cls(num, 'pop'); after();
      })(t2);
    }
  }

  return { pick: pick, reveal: reveal, sounds: S, confetti: confetti, fireworks: fireworks };
})();

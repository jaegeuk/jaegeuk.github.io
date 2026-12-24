/* 집 노래방 — projector screen.
 * The projector's browser shows the backing-track video and the score; the phone is the mic
 * (it listens and scores) and the remote. They talk over WebRTC (PeerJS), as the TV 연결 page does.
 *
 * phone → board: play{id,title} pause resume stop idle queue{list} live{m,lvl} score{...} next{title,sec} cancel
 * board → phone: hello state{s,code,dur,id}
 */
(function () {
  'use strict';
  var PREFIX = 'jk-karaoke-';
  var $ = function (id) { return document.getElementById(id); };
  var qs = new URLSearchParams(location.search);
  var peerOpts = (function () {
    var o = { debug: 1, config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }] } };
    var h = qs.get('peerhost');
    if (h) { var p = h.split(':'); o.host = p[0]; o.port = +(p[1] || 9000); o.path = '/'; o.secure = location.protocol === 'https:'; }
    return o;
  })();
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  function rand4() { return String(Math.floor(Math.random() * 10000)).padStart(4, '0'); }
  var stTimer = 0;
  function status(t, sticky) {
    var el = $('b-status'); el.textContent = t || ''; el.classList.remove('fade');
    clearTimeout(stTimer); if (!sticky) stTimer = setTimeout(function () { el.classList.add('fade'); }, 4000);
  }
  function show(which) { ['b-start', 'b-pair', 'b-main'].forEach(function (id) { $(id).hidden = id !== which; }); }

  var ac = null;
  function audioCtx() {
    if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }

  /* ---- start (one OK press) ---- */
  var startBtn = $('b-start-btn');
  startBtn.focus();
  startBtn.addEventListener('click', function () {
    audioCtx();
    var de = document.documentElement;
    if (de.requestFullscreen) de.requestFullscreen().catch(function () {});
    if ('wakeLock' in navigator) navigator.wakeLock.request('screen').catch(function () {});
    openPeer(store('karaoke-board-code') || rand4(), 0);
  }, { once: true });
  document.addEventListener('keydown', function (e) {
    if (!$('b-start').hidden && (e.key === 'Enter' || e.keyCode === 13) && document.activeElement !== startBtn) startBtn.click();
  });

  /* ---- pairing ---- */
  var peer = null, conn = null, code = null;
  function send(o) { if (conn && conn.open) conn.send(o); }
  function openPeer(c, tries) {
    if (typeof Peer === 'undefined') { status('연결 라이브러리를 불러오지 못했습니다. 새로고침하세요.', true); return; }
    status('준비 중…', true);
    peer = new Peer(PREFIX + c, peerOpts);
    peer.on('open', function () {
      code = c; store('karaoke-board-code', c);
      $('b-code').textContent = c;
      var url = new URL('./?link=' + c, location.href).href;
      if (window.TVQR && TVQR.renderSvg) { try { TVQR.renderSvg($('b-qr'), url, { ecc: 'M', margin: 2 }); } catch (e) { $('b-qr').hidden = true; } }
      if (!conn) show('b-pair');
      status('폰을 기다리는 중', true);
    });
    peer.on('error', function (e) {
      if (e.type === 'unavailable-id') {
        peer.destroy();
        if (tries < 2) setTimeout(function () { openPeer(c, tries + 1); }, 2500); else openPeer(rand4(), 0);
        return;
      }
      if (e.type === 'peer-unavailable') return;
      status('연결 오류: ' + e.type + ' — 다시 시도합니다', true);
      if (/network|server-error|socket/.test(e.type)) setTimeout(function () { if (peer.destroyed) openPeer(c, 0); else if (peer.disconnected) peer.reconnect(); }, 3000);
    });
    peer.on('disconnected', function () { setTimeout(function () { if (!peer.destroyed && peer.disconnected) peer.reconnect(); }, 2000); });
    peer.on('connection', function (cn) {
      cn.on('open', function () {
        if (conn && conn !== cn) conn.close();
        conn = cn;
        cn.on('data', onMsg);
        cn.on('close', function () {
          if (conn !== cn) return;
          conn = null;
          status('폰 연결이 끊겼습니다. 폰에서 다시 연결하면 이어집니다.', true);
          if (!player || !playing()) { show('b-pair'); }
        });
        send({ type: 'hello' });
        show('b-main');
        status('폰 연결됨');
      });
    });
  }

  /* ---- video ---- */
  var player = null, ready = false, pendingId = null, curId = null;
  function playing() { try { var s = player.getPlayerState(); return s === 1 || s === 3; } catch (e) { return false; } }
  function loadYT() {
    if (loadYT.p) return loadYT.p;
    loadYT.p = new Promise(function (res) {
      if (window.YT && YT.Player) return res();
      window.onYouTubeIframeAPIReady = res;
      var s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; document.head.appendChild(s);
    });
    return loadYT.p;
  }
  function msg(html) { var m = $('b-msg'); m.innerHTML = html ? '<div>' + html + '</div>' : ''; m.hidden = !html; }
  function playVideo(id, title) {
    curId = id;
    $('score').hidden = true; $('b-next').hidden = true; $('b-idle').hidden = true; $('b-video').hidden = false;
    msg(''); trace = [];
    status(title || '');
    loadYT().then(function () {
      if (player && ready) { player.loadVideoById(id); return; }
      pendingId = id;
      if (player) return;
      player = new YT.Player('b-yt', {
        width: '100%', height: '100%', videoId: id,
        playerVars: { autoplay: 1, controls: 0, rel: 0, playsinline: 1, modestbranding: 1, fs: 0 },
        events: {
          onReady: function () { ready = true; if (pendingId && pendingId !== id) player.loadVideoById(pendingId); else player.playVideo(); },
          onStateChange: function (e) {
            var s = { '-1': 'unstarted', 0: 'ended', 1: 'playing', 2: 'paused', 3: 'buffering', 5: 'cued' }[e.data];
            var dur = 0; try { dur = player.getDuration(); } catch (x) {}
            send({ type: 'state', s: s, dur: dur, id: curId });
            if (e.data === 0) { $('b-live').hidden = true; }
          },
          onError: function (e) {
            send({ type: 'state', s: 'error', code: e.data, id: curId });
            if (e.data === 101 || e.data === 150) {
              msg('<b>이 곡은 여기서 재생이 막혀 있어요</b><br>폰에서 <b>📺</b>를 누르면 프로젝터 YouTube 앱에서 나옵니다.<br>다 부르고 이 화면(브라우저)으로 돌아오면 점수가 보여요.');
            } else {
              msg('<b>영상을 재생할 수 없습니다</b><br>폰에서 다른 곡을 골라 주세요.');
            }
          }
        }
      });
    });
  }
  function idle() {
    $('b-video').hidden = true; $('b-idle').hidden = false; $('b-live').hidden = true; msg('');
    try { player && player.stopVideo(); } catch (e) {}
  }

  /* ---- live pitch from the phone ---- */
  var trace = [], cv = $('b-live'), g = cv.getContext('2d');
  var NOTE_KO = ['도', '도#', '레', '레#', '미', '파', '파#', '솔', '솔#', '라', '라#', '시'];
  function noteName(m) { var n = Math.round(m); return NOTE_KO[(n % 12 + 12) % 12] + (Math.floor(n / 12) - 1); }
  function drawLive(lvl) {
    var W = cv.width, H = cv.height;
    g.clearRect(0, 0, W, H); g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(0, 0, W, H);
    var ms = trace.filter(function (m) { return m != null; });
    var mid = ms.length ? ms.reduce(function (a, b) { return a + b; }, 0) / ms.length : 60, lo = mid - 9, hi = mid + 9;
    var step = W / 60;
    for (var i = 0; i < trace.length; i++) {
      var m = trace[i]; if (m == null) continue;
      var y = H - (m - lo) / (hi - lo) * H;
      g.fillStyle = Math.abs(m - Math.round(m)) < 0.2 ? '#f5c542' : '#7fb0ea';
      g.fillRect(W - (trace.length - i) * step, y - 4, step, 8);
    }
    var last = trace[trace.length - 1];
    g.fillStyle = '#fff'; g.font = 'bold 40px system-ui, sans-serif';
    g.fillText(last != null ? noteName(last) : '🎤', 14, 46);
    g.fillStyle = '#1f9d6b'; g.fillRect(12, H - 14, (W - 24) * Math.max(0, Math.min(1, lvl || 0)), 6);
  }

  /* ---- score ---- */
  var LABELS = [['acc', '음정'], ['stab', '안정감'], ['part', '참여'], ['vol', '성량'], ['range', '음역']];
  function showScore(r) {
    $('b-live').hidden = true; $('b-next').hidden = true; msg('');
    var box = $('score');
    box.classList.remove('done'); box.hidden = false;
    $('score-title').textContent = r.title || '';
    $('score-msg').textContent = '';
    $('score-next').textContent = '';
    var bars = $('score-bars'); bars.innerHTML = '';
    if (!r.empty && r.bars) LABELS.forEach(function (l) {
      var v = r.bars[l[0]] || 0;
      bars.insertAdjacentHTML('beforeend', '<b>' + l[1] + '</b><span class="bar"><i data-w="' + v + '"></i></span><span>' + v + '</span>');
    });
    var num = $('score-num'), t0 = performance.now(), dur = r.score ? 2600 : 600;
    var stop = drumroll(dur);
    (function step(now) {
      var p = Math.min(1, (now - t0) / dur);
      num.textContent = p < 1 ? Math.floor(Math.random() * 100) : r.score;
      if (p < 1) { setTimeout(function () { requestAnimationFrame(step); }, 45); return; }
      stop();
      box.classList.add('done');
      $('score-msg').textContent = r.msg || '';
      bars.querySelectorAll('i').forEach(function (i) { i.style.width = i.getAttribute('data-w') + '%'; });
      if (r.score >= 70) fanfare(r.score >= 90);
      if (r.score >= 90) confetti(box);
    })(t0);
  }

  var nextTimer = 0;
  function onMsg(m) {
    if (!m || typeof m !== 'object') return;
    switch (m.type) {
      case 'play': audioCtx(); playVideo(m.id, m.title); break;
      case 'pause': try { player.pauseVideo(); } catch (e) {} break;
      case 'resume': try { player.playVideo(); } catch (e) {} break;
      case 'stop': case 'idle': $('score').hidden = true; idle(); break;
      case 'queue':
        var ol = $('b-queue'); ol.innerHTML = '';
        (m.list || []).slice(0, 6).forEach(function (t) { var li = document.createElement('li'); li.textContent = t; ol.appendChild(li); });
        break;
      case 'live':
        $('b-live').hidden = false;
        trace.push(m.m == null ? null : m.m);
        if (trace.length > 60) trace.shift();
        drawLive(m.lvl);
        break;
      case 'score': showScore(m); break;
      case 'next':
        clearInterval(nextTimer);
        var left = m.sec || 10;
        var put = function () { $('score-next').textContent = '다음 곡 · ' + m.title + ' · ' + left + '초 후 시작'; };
        put();
        nextTimer = setInterval(function () { left--; if (left <= 0) clearInterval(nextTimer); else put(); }, 1000);
        break;
      case 'cancel': clearInterval(nextTimer); $('score-next').textContent = ''; break;
      case 'blocked':
        $('score').hidden = true; $('b-video').hidden = true; $('b-idle').hidden = true;
        msg('<b>📺 프로젝터 YouTube 앱에서 부르는 중</b><br>' + (m.title || '') + '<br>다 부르고 이 화면으로 돌아오면 점수가 보여요.');
        break;
    }
  }

  function drumroll(ms) {
    var c = audioCtx();
    var len = Math.ceil(c.sampleRate * (ms / 1000 + 0.1));
    var b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
    var hit = Math.floor(c.sampleRate / 22);
    for (var i = 0; i < len; i++) {
      var ph = (i % hit) / hit;
      var env = Math.exp(-ph * 9) * (0.35 + 0.65 * i / len);
      d[i] = (Math.random() * 2 - 1) * env * 0.5;
    }
    var src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 0.7;
    g.gain.value = 0.9;
    src.buffer = b; src.connect(f); f.connect(g); g.connect(c.destination);
    src.start();
    return function () { try { src.stop(); } catch (e) {} crash(); };
  }
  function crash() {
    var c = audioCtx(), len = c.sampleRate * 1.2;
    var b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (c.sampleRate * 0.35)) * 0.4;
    var src = c.createBufferSource(), f = c.createBiquadFilter();
    f.type = 'highpass'; f.frequency.value = 4000;
    src.buffer = b; src.connect(f); f.connect(c.destination); src.start();
  }
  function fanfare(big) {
    var c = audioCtx(), t = c.currentTime + 0.05;
    var notes = big ? [[60, 0, .14], [64, .14, .14], [67, .28, .14], [72, .42, .7], [67, .42, .7], [76, .42, .7]]
                    : [[67, 0, .15], [72, .15, .6], [76, .15, .6]];
    notes.forEach(function (n) {
      var o = c.createOscillator(), g = c.createGain();
      o.type = 'sawtooth';
      o.frequency.value = 440 * Math.pow(2, (n[0] - 69) / 12);
      var lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
      g.gain.setValueAtTime(0, t + n[1]);
      g.gain.linearRampToValueAtTime(0.12, t + n[1] + 0.02);
      g.gain.setValueAtTime(0.12, t + n[1] + n[2] * 0.7);
      g.gain.linearRampToValueAtTime(0, t + n[1] + n[2]);
      o.connect(lp); lp.connect(g); g.connect(c.destination);
      o.start(t + n[1]); o.stop(t + n[1] + n[2] + 0.05);
    });
  }
  function confetti(box) {
    var colors = ['#f5c542', '#7fb0ea', '#e0533d', '#4fc797', '#c9c3ff'];
    for (var i = 0; i < 70; i++) {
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


})();

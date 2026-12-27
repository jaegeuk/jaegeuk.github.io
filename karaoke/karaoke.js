/* 집 노래방: YouTube karaoke backing tracks + a scorer that listens through the device mic.
 *
 * The YouTube video has no melody data, so the score is about the voice itself:
 *   음정   pitch lands on a semitone (after removing the singer's own tuning offset)
 *   안정감 held notes do not wobble
 *   참여   share of the song that was sung
 *   성량   voice stands out over the backing track
 *   음역   span from low notes to high notes
 * A frame counts as voice when it is pitched and louder than the recent backing-track level.
 */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var HOP = 25;                 // ms between analysis frames
  var NOTE_KO = ['도', '도#', '레', '레#', '미', '파', '파#', '솔', '솔#', '라', '라#', '시'];

  function load(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function clamp(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function status(t, err) { var s = $('status'); s.textContent = t || ''; s.classList.toggle('err', !!err); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* ================================================================ audio in */
  var ac = null, analyser = null, buf = null, micStream = null, sr = 48000;
  var live = { db: -100, midi: null, voiced: false, floor: -60 };
  var dbRing = [];              // recent frame levels, for the backing-track floor

  function audioCtx() {
    if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }

  function micOn() {
    if (micStream) return Promise.resolve();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      status('이 브라우저는 마이크를 쓸 수 없습니다. Chrome이나 Safari로 열어 주세요.', true);
      return Promise.reject();
    }
    audioCtx();
    return navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
    }).then(function (s) {
      micStream = s;
      sr = ac.sampleRate;
      var src = ac.createMediaStreamSource(s);
      analyser = ac.createAnalyser();
      analyser.fftSize = 4096;
      analyser.smoothingTimeConstant = 0;
      src.connect(analyser);
      buf = new Float32Array(analyser.fftSize);
      startAnalysis(src);
      $('mic-row').hidden = false;
      var b = $('mic-btn');
      b.textContent = '🎤 켜짐';
      b.setAttribute('aria-pressed', 'true');
      keepAwake();
      status(player && current ? '' : '노래를 예약하세요.');
    }).catch(function (e) {
      status('마이크를 켜지 못했습니다. 브라우저 주소창의 권한 설정에서 마이크를 허용해 주세요.', true);
      throw e;
    });
  }
  $('mic-btn').addEventListener('click', function () { micOn().catch(function () {}); });

  /* Pitch: McLeod normalised square difference on a 2x-downsampled window. */
  var ds = new Float32Array(1024);
  function detectPitch(x) {
    var n = ds.length, i, j;
    var off = x.length - n * 2;
    for (i = 0; i < n; i++) ds[i] = 0.5 * (x[off + 2 * i] + x[off + 2 * i + 1]);
    var rate = sr / 2;
    var minLag = Math.floor(rate / 1100), maxLag = Math.min(n - 1, Math.ceil(rate / 75));
    var nsdf = detectPitch.nsdf || (detectPitch.nsdf = new Float32Array(1024));
    for (var lag = minLag; lag <= maxLag; lag++) {
      var r = 0, m = 0;
      for (j = 0; j < n - lag; j++) { var a = ds[j], b = ds[j + lag]; r += a * b; m += a * a + b * b; }
      nsdf[lag] = m > 0 ? 2 * r / m : 0;
    }
    // key maxima between positive-going zero crossings
    var peaks = [], best = 0, k = minLag;
    while (k < maxLag && nsdf[k] > 0) k++;
    for (; k < maxLag; k++) {
      if (nsdf[k] > 0 && nsdf[k] > nsdf[k - 1] && nsdf[k] >= nsdf[k + 1]) {
        peaks.push(k);
        if (nsdf[k] > best) best = nsdf[k];
      }
    }
    if (!peaks.length || best < 0.5) return null;
    for (i = 0; i < peaks.length; i++) {
      var p = peaks[i];
      if (nsdf[p] >= 0.9 * best) {
        var y0 = nsdf[p - 1], y1 = nsdf[p], y2 = nsdf[p + 1];
        var d = (y0 - 2 * y1 + y2) !== 0 ? 0.5 * (y0 - y2) / (y0 - 2 * y1 + y2) : 0;
        return { f: rate / (p + d), clarity: y1 };
      }
    }
    return null;
  }

  function percentile(arr, q) {
    if (!arr.length) return -60;
    var s = arr.slice().sort(function (a, b) { return a - b; });
    return s[Math.min(s.length - 1, Math.floor(q * s.length))];
  }

  var tickN = 0;
  function tick() {
    analyser.getFloatTimeDomainData(buf);
    var sum = 0, i;
    for (i = buf.length - 2048; i < buf.length; i++) sum += buf[i] * buf[i];
    var db = 10 * Math.log10(sum / 2048 + 1e-12);
    frame(db, db > -65 ? detectPitch(buf) : null);
  }
  function frame(db, pr) {
    live.db = db;
    dbRing.push(db);
    if (dbRing.length > 480) dbRing.shift();          // ~12 s
    if (++tickN % 8 === 0) live.floor = percentile(dbRing, 0.2);
    var voiced = !!(pr && pr.clarity > 0.8 && pr.f > 75 && pr.f < 1100 && db > live.floor + 5);
    live.voiced = voiced;
    live.midi = voiced ? 69 + 12 * Math.log2(pr.f / 440) : null;
    if (scoring) scoreFrame(db, live.midi);
    if (listenMode) listenFrame(db);
    trace.push(live.midi);
    if (trace.length > 240) trace.shift();            // 6 s of pitch for the live view
  }

  /* Analysis runs on the audio thread when possible: page timers slow to once a second while the
     phone shows another app (the YouTube app), but the audio thread keeps its pace. */
  var WORKLET = [
    "class KAnalyze extends AudioWorkletProcessor {",
    " constructor(){super();this.N=4096;this.b=new Float32Array(this.N);this.w=0;this.n=0;this.hop=Math.round(sampleRate*0.025);",
    "  this.ds=new Float32Array(1024);this.ns=new Float32Array(1024);}",
    " pitch(){const N=this.N,b=this.b,ds=this.ds,n=1024;let st=(this.w-2048+N)%N;",
    "  for(let i=0;i<n;i++){ds[i]=0.5*(b[(st+2*i)%N]+b[(st+2*i+1)%N]);}",
    "  const rate=sampleRate/2,minL=Math.floor(rate/1100),maxL=Math.min(n-1,Math.ceil(rate/75)),ns=this.ns;",
    "  for(let l=minL;l<=maxL;l++){let r=0,m=0;for(let j=0;j<n-l;j++){const a=ds[j],c=ds[j+l];r+=a*c;m+=a*a+c*c;}ns[l]=m>0?2*r/m:0;}",
    "  let k=minL,best=0;const pk=[];while(k<maxL&&ns[k]>0)k++;",
    "  for(;k<maxL;k++){if(ns[k]>0&&ns[k]>ns[k-1]&&ns[k]>=ns[k+1]){pk.push(k);if(ns[k]>best)best=ns[k];}}",
    "  if(!pk.length||best<0.5)return null;",
    "  for(const p of pk){if(ns[p]>=0.9*best){const y0=ns[p-1],y1=ns[p],y2=ns[p+1],den=y0-2*y1+y2,d=den?0.5*(y0-y2)/den:0;return [rate/(p+d),y1];}}",
    "  return null;}",
    " process(inputs){const ch=inputs[0]&&inputs[0][0];if(!ch)return true;",
    "  for(let i=0;i<ch.length;i++){this.b[this.w]=ch[i];this.w=(this.w+1)%this.N;}",
    "  this.n+=ch.length;if(this.n>=this.hop){this.n-=this.hop;let s=0;",
    "   for(let i=0;i<2048;i++){const v=this.b[(this.w-1-i+this.N)%this.N];s+=v*v;}",
    "   const db=10*Math.log10(s/2048+1e-12);const p=db>-65?this.pitch():null;",
    "   this.port.postMessage(p?[db,p[0],p[1]]:[db]);}",
    "  return true;}}",
    "registerProcessor('k-analyze',KAnalyze);"
  ].join('\n');
  function startAnalysis(src) {
    var fallback = function () { setInterval(tick, HOP); };
    if (!ac.audioWorklet || typeof AudioWorkletNode === 'undefined') return fallback();
    var url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }));
    ac.audioWorklet.addModule(url).then(function () {
      var node = new AudioWorkletNode(ac, 'k-analyze', { numberOfInputs: 1, numberOfOutputs: 1 });
      var mute = ac.createGain();
      mute.gain.value = 0;
      src.connect(node);
      node.connect(mute);
      mute.connect(ac.destination);                     // keeps the node running; adds no sound
      node.port.onmessage = function (e) {
        var d = e.data;
        frame(d[0], d.length > 1 ? { f: d[1], clarity: d[2] } : null);
      };
    }).catch(fallback);
  }

  /* ================================================================ scoring */
  var scoring = false;
  var S = null;
  function resetScore() {
    S = { frames: 0, voiced: 0, above: [], segs: [], seg: null };
  }
  resetScore();

  function closeSeg() {
    var g = S.seg;
    S.seg = null;
    if (!g || g.m.length < 8) return;                 // shorter than 200 ms: a passing note
    var m = g.m.slice().sort(function (a, b) { return a - b; });
    var med = m[m.length >> 1];
    var dev = g.m.map(function (x) { return Math.abs(x - med) * 100; }).sort(function (a, b) { return a - b; });
    S.segs.push({ med: med, mad: dev[dev.length >> 1] * 1.48, n: g.m.length });
  }

  function scoreFrame(db, midi) {
    S.frames++;
    if (midi == null) { if (S.seg && ++S.seg.gap > 3) closeSeg(); return; }
    S.voiced++;
    S.above.push(db - live.floor);
    var g = S.seg;
    if (g && Math.abs(midi - g.ref) < 0.75) {
      g.m.push(midi);
      g.gap = 0;
      g.ref = g.ref * 0.8 + midi * 0.2;
    } else {
      closeSeg();
      S.seg = { m: [midi], ref: midi, gap: 0 };
    }
  }

  function finalScore() {
    closeSeg();
    var songSec = S.frames * HOP / 1000, singSec = S.voiced * HOP / 1000;
    var segs = S.segs, total = 0;
    segs.forEach(function (s) { total += s.n; });
    var r = { songSec: songSec, singSec: singSec };
    if (singSec < 4 || !segs.length) { r.score = singSec < 1 ? 0 : 40; r.empty = true; return r; }

    // 참여: about 40% of a song is sung notes once breaths and interludes are taken out
    r.part = clamp(singSec / Math.max(20, songSec * 0.4));

    // 음정: remove the singer's overall tuning offset (circular mean), then see how close notes sit to a semitone
    var cx = 0, cy = 0;
    segs.forEach(function (s) { var a = 2 * Math.PI * s.med; cx += Math.cos(a) * s.n; cy += Math.sin(a) * s.n; });
    var offset = Math.atan2(cy, cx) / (2 * Math.PI);
    var close = 0;
    segs.forEach(function (s) {
      var d = s.med - offset;
      d = Math.abs(d - Math.round(d)) * 100;          // cents from the nearest semitone
      if (d < 20) close += s.n;
    });
    r.acc = clamp((close / total - 0.4) / 0.45);      // 0.4 = singing at random pitches

    // 안정감: typical wobble inside held notes (vibrato ~20 cents is fine)
    var mad = 0;
    segs.forEach(function (s) { mad += Math.min(100, s.mad) * s.n; });
    mad /= total;
    r.stab = clamp(1 - (mad - 12) / 45);

    // 성량: how far the voice rises over the backing track
    var above = S.above.slice().sort(function (a, b) { return a - b; });
    r.vol = clamp((above[above.length >> 1] - 5) / 12);

    // 음역: 10th–90th percentile of note pitches
    var meds = segs.map(function (s) { return s.med; }).sort(function (a, b) { return a - b; });
    r.range = clamp((meds[Math.floor(meds.length * 0.9)] - meds[Math.floor(meds.length * 0.1)] - 4) / 8);

    var w = 0.25 * r.part + 0.3 * r.acc + 0.2 * r.stab + 0.15 * r.vol + 0.1 * r.range;
    r.score = Math.max(0, Math.min(100, Math.round(55 + 45 * w)));
    return r;
  }

  /* ================================================================ live view */
  var trace = [];
  var cv = $('live'), cx2 = cv.getContext('2d');
  function noteName(m) { var n = Math.round(m); return NOTE_KO[(n % 12 + 12) % 12] + (Math.floor(n / 12) - 1); }
  function draw() {
    requestAnimationFrame(draw);
    if (analyser) {
      var lvl = clamp((live.db + 60) / 55);
      $('mic-level').style.width = (lvl * 100).toFixed(0) + '%';

    }
    if (listenMode) {
      var sec = Math.floor((performance.now() - listenT0) / 1000);
      $('listen-time').textContent = Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
    }
    cv.hidden = true;                                  // live pitch is not shown
    if (cv.hidden) return;
    var W = cv.width, H = cv.height;
    cx2.clearRect(0, 0, W, H);
    cx2.fillStyle = 'rgba(0,0,0,0.45)';
    cx2.fillRect(0, 0, W, H);
    // pitch window follows the recent notes
    var ms = trace.filter(function (m) { return m != null; });
    var mid = ms.length ? ms.reduce(function (a, b) { return a + b; }, 0) / ms.length : 60;
    var lo = mid - 9, hi = mid + 9;
    cx2.strokeStyle = 'rgba(255,255,255,0.08)';
    cx2.lineWidth = 1;
    for (var n = Math.ceil(lo); n <= hi; n++) {
      var yy = H - (n - lo) / (hi - lo) * H;
      cx2.beginPath(); cx2.moveTo(0, yy); cx2.lineTo(W, yy); cx2.stroke();
    }
    var step = W / 240;
    for (var i = 0; i < trace.length; i++) {
      var m = trace[i];
      if (m == null) continue;
      var y = H - (m - lo) / (hi - lo) * H;
      var dev = Math.abs(m - Math.round(m));
      cx2.fillStyle = dev < 0.2 ? '#f5c542' : '#7fb0ea';
      cx2.fillRect(W - (trace.length - i) * step, y - 3, Math.max(2, step), 6);
    }
    cx2.fillStyle = '#fff';
    cx2.font = 'bold 40px system-ui, sans-serif';
    cx2.fillText(live.midi != null ? noteName(live.midi) : '🎤', 14, 46);
    var lvl2 = clamp((live.db + 60) / 55);
    cx2.fillStyle = scoring ? '#1f9d6b' : '#777';
    cx2.fillRect(12, H - 14, (W - 24) * lvl2, 6);
  }
  requestAnimationFrame(draw);

  /* ================================================================ YouTube */
  var player = null, playerReady = false, current = null, pendingId = null;
  var queue = load('karaoke-queue-v1', []);
  // every scored song, newest first (migrates the first version's short list)
  var log = load('karaoke-log-v1', null);
  if (!log) { log = load('karaoke-history-v1', []); save('karaoke-log-v1', log); }

  // 반주 목록: every backing track ever queued, shared, played or scored, kept for searching later
  var lib = load('karaoke-library-v1', null);
  if (!lib) {
    lib = {};
    log.slice().reverse().forEach(function (h) { if (h.id) lib[h.id] = lib[h.id] || { id: h.id, title: h.title, added: h.at, last: h.at }; });
    save('karaoke-library-v1', lib);
  }
  function libTouch(song) {
    if (!song || !song.id) return;
    var e = lib[song.id];
    var now = Date.now();
    if (!e) e = lib[song.id] = { id: song.id, title: song.title || '', added: now, last: now };
    else { e.last = now; e.removed = false; }
    if (song.title && (!e.title || song.titled || e.title === song.id)) e.title = song.title;
    if (song.sec) e.sec = song.sec;
    save('karaoke-library-v1', lib);
    if (typeof renderHistory === 'function') renderHistory();
    if (typeof syncSong === 'function') syncSong(song.id);
  }

  function ytId(s) {
    s = (s || '').trim();
    if (/^[\w-]{11}$/.test(s)) return s;
    var m = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/|v\/)|youtu\.be\/|music\.youtube\.com\/watch\?(?:.*&)?v=)([\w-]{11})/.exec(s);
    return m ? m[1] : null;
  }

  function loadYT() {
    if (loadYT.p) return loadYT.p;
    loadYT.p = new Promise(function (res) {
      if (window.YT && YT.Player) return res();
      window.onYouTubeIframeAPIReady = res;
      var s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.onerror = function () { status('YouTube를 불러오지 못했습니다. 인터넷 연결을 확인하세요.', true); };
      document.head.appendChild(s);
    });
    return loadYT.p;
  }

  function play(song) {
    if (song && song.id && playable[song.id] === false && !song.altTried) {
      song.altTried = true;
      findAlt(song).then(function (alt) {
        if (alt) { play(alt); altNote(song, alt); } else play(song);
      });
      return;
    }
    current = song;
    libTouch(song);
    resetScore();
    scoring = false;
    $('score').hidden = true;
    $('stage-empty').hidden = true;
    $('blocked').hidden = true;
    stopListen();
    $('finish-btn').disabled = false;
    updateSkip();
    cancelAutoNext();
    if (linkOpen()) {                                    // the projector plays it; the phone listens
      if (player && player.pauseVideo) try { player.pauseVideo(); } catch (e) {}
      $('linked').hidden = false;
      $('linked-title').textContent = shortTitle(song.title || '');
      $('linked-text').textContent = '프로젝터에서 반주가 나옵니다. 부르세요!';
      boardPaused = false;
      linkSend({ type: 'play', id: song.id, title: shortTitle(song.title || '') });
      if (!micStream) micOn().catch(function () {});
      status('');
      return;
    }
    $('linked').hidden = true;
    if (!micStream) status('🎤 마이크를 켜야 점수가 나옵니다.');
    else status('');
    loadYT().then(function () {
      if (player && playerReady) { player.loadVideoById(song.id); return; }
      pendingId = song.id;
      if (player) return;
      player = new YT.Player('yt', {
        width: '100%', height: '100%', videoId: song.id,
        playerVars: { autoplay: 1, playsinline: 1, rel: 0, modestbranding: 1, fs: 0, cc_load_policy: 0, iv_load_policy: 3, cc_lang_pref: 'none' },
        events: {
          onReady: function () {
            playerReady = true;
            if (pendingId && pendingId !== song.id) player.loadVideoById(pendingId);
            else player.playVideo();
          },
          onStateChange: onState,
          onError: function (e) { showBlocked(e.data); }
        }
      });
    });
  }

  /* karaoke videos carry their own lyrics: keep YouTube captions off even if the account turns them on */
  function noCaptions(p) {
    try { p.unloadModule('captions'); } catch (e) {}
    try { p.unloadModule('cc'); } catch (e) {}
    try { p.setOption('captions', 'track', {}); } catch (e) {}
  }
  function onState(e) {
    var s = e.data;
    if (s === 1 || s === 3) noCaptions(player);
    if (s === 1) {                                     // playing
      if (current && !current.titled && player.getVideoData) {
        var t = player.getVideoData().title;
        if (t) { current.title = t; current.titled = true; libTouch(current); }
      }
      scoring = !!analyser;
      if (!analyser) status('🎤 마이크를 켜면 지금부터 채점합니다.');
    } else if (s === 2 || s === 3) {                   // paused / buffering
      scoring = false;
    } else if (s === 0) {                              // ended
      scoring = false;
      showScore();
    }
  }

  function nextSong() {
    if (!queue.length) return false;
    var s = queue.shift();
    save('karaoke-queue-v1', queue);
    renderQueue();
    play(s);
    return true;
  }
  function updateSkip() { $('skip-btn').disabled = !queue.length; $('score-next').hidden = !queue.length; }

  /* ================================================================ queue UI */
  function renderQueue() {
    if (typeof linkSendQueue === 'function') linkSendQueue();
    var ol = $('queue');
    ol.innerHTML = '';
    queue.forEach(function (s, i) {
      var li = document.createElement('li');
      li.innerHTML = '<span class="t"></span><button type="button" data-a="cast" title="YouTube 앱으로 틀고(캐스트) 채점">📺</button><button type="button" data-a="now">지금</button><button type="button" data-a="del" aria-label="삭제">✕</button>';
      li.querySelector('.t').innerHTML = s.title ? titleHtml(s.title) : esc(s.id);
      li.querySelector('[data-a=now]').onclick = function () { queue.splice(i, 1); save('karaoke-queue-v1', queue); renderQueue(); play(s); };
      li.querySelector('[data-a=cast]').onclick = function () { queue.splice(i, 1); save('karaoke-queue-v1', queue); renderQueue(); castSing(s); };
      li.querySelector('[data-a=del]').onclick = function () { queue.splice(i, 1); save('karaoke-queue-v1', queue); renderQueue(); };
      ol.appendChild(li);
    });
    $('queue-empty').hidden = queue.length > 0;
    $('queue-count').textContent = queue.length ? queue.length : '';
    updateSkip();
  }

  function fetchTitle(song) {
    fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + song.id))
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (j && j.title) { song.title = j.title; song.titled = true; save('karaoke-queue-v1', queue); renderQueue(); libTouch(song); }
      }).catch(function () {});
  }

  function addSong(text) {
    var id = ytId(text);
    if (!id) { status('YouTube 링크를 알아보지 못했습니다. 영상의 공유 → 링크 복사로 받은 주소를 넣어 주세요.', true); return; }
    var song = { id: id, title: '' };
    if (!micStream) micOn().catch(function () {});
    if (!current || current.done) { fetchTitle(song); play(song); return; }
    queue.push(song);
    save('karaoke-queue-v1', queue);
    renderQueue();
    libTouch(song);
    fetchTitle(song);
    status('예약했습니다. 지금 곡이 끝나면 이어서 나옵니다.');
  }

  $('add-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var v = $('add-url').value;
    if (!v.trim()) return;
    $('add-url').value = '';
    addSong(v);
  });
  $('paste-btn').addEventListener('click', function () {
    if (!navigator.clipboard || !navigator.clipboard.readText) { $('find-q').focus(); status('입력칸을 길게 눌러 붙여넣어 주세요.'); return; }
    navigator.clipboard.readText().then(function (t) {
      if (ytId(t)) addSong(t); else { $('find-q').value = t; status('클립보드에 YouTube 링크가 없습니다. 제목이면 찾기를 누르세요.'); }
    }).catch(function () { $('find-q').focus(); status('입력칸을 길게 눌러 붙여넣어 주세요.'); });
  });
  /* ---- search: in the page with a YouTube API key, keeping only videos that play here ---- */
  var ytKey = load('karaoke-yt-key', '');
  var playable = load('karaoke-playable-v1', {});     // videoId → true (plays here) / false (blocked)

  function keyUi() {
    $('key-state').textContent = ytKey ? 'YouTube 키 있음' : 'YouTube 키 없음';
    $('key-state').classList.toggle('on', !!ytKey);
    $('find-hint').textContent = cat && cat.items.length ? '노래 목록 ' + cat.items.length.toLocaleString() + '곡에서 찾습니다. 입력하면 바로 나와요 (초성도 됨).' :
      ytKey ? '노래방 영상을 모두 보여 주고, 이 페이지에서 재생되는 영상은 ✓로 표시합니다. ⚙에서 노래 목록을 만들어 두면 더 빨라요.' :
      '지금은 찾기를 누르면 YouTube가 열립니다. 아래 검색 설정에 YouTube 키를 넣으면 이 페이지 안에서 찾아 보여 줍니다.';
    if (ytKey && !$('key-input').value) $('key-input').value = ytKey;
  }
  $('key-form').addEventListener('submit', function (e) {
    e.preventDefault();
    ytKey = $('key-input').value.trim();
    save('karaoke-yt-key', ytKey);
    keyUi();
    status(ytKey ? 'YouTube 키를 저장했습니다. 이제 찾기가 이 페이지 안에서 됩니다.' : 'YouTube 키를 지웠습니다.');
    if (ytKey) $('key-box').open = false;
  });

  function isoDur(d) {
    var m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(d || '');
    if (!m) return '';
    var h = +m[1] || 0, mi = +m[2] || 0, se = +m[3] || 0;
    return (h ? h + ':' + String(mi).padStart(2, '0') : mi) + ':' + String(se).padStart(2, '0');
  }
  function isoSec(d) {
    var m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(d || '');
    return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0;
  }
  function unesc(t) { var x = document.createElement('textarea'); x.innerHTML = t; return x.value; }

  // karaoke backing-track videos only (any channel): 노래방, karaoke, MR, inst, 반주, 금영, TJ
  var KARAOKE = /노래방|karaoke|가라오케|\bMR\b|inst|반주|금영|TJ|태진|Ziller/i;
  var searchSeq = 0;
  $('find-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var raw = $('find-q').value.trim();
    if (!raw) return;
    if (ytId(raw)) { $('find-q').value = ''; addSong(raw); return; }   // a pasted link: book it
    if (cat.items.length) { catSearch(raw); return; }
    apiSearch(raw);
  });
  var liveT = 0;
  $('find-q').addEventListener('input', function () {
    if (!cat.items.length) return;
    clearTimeout(liveT);
    var v = this.value.trim();
    liveT = setTimeout(function () { if (v && !ytId(v)) catSearch(v); else if (!v) { $('results').innerHTML = ''; keyUi(); } }, 150);
  });
  function apiSearch(raw) {
    var q = /노래방|karaoke|MR|inst/i.test(raw) ? raw : raw + ' 노래방';
    if (!ytKey) { window.open('https://www.youtube.com/results?search_query=' + encodeURIComponent(q), '_blank'); return; }
    var seq = ++searchSeq;
    var ol = $('results');
    ol.innerHTML = '';
    $('find-hint').textContent = '찾는 중…';
    var base = 'https://www.googleapis.com/youtube/v3/';
    fetch(base + 'search?part=snippet&type=video&maxResults=50&relevanceLanguage=ko&q=' +
          encodeURIComponent(q) + '&key=' + encodeURIComponent(ytKey))
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (j.error) throw j.error;
        var items = (j.items || []).filter(function (it) { return it.id && it.id.videoId; });
        if (!items.length) { $('find-hint').textContent = '찾은 영상이 없습니다. 다른 제목으로 찾아보세요.'; return null; }
        var ids = items.map(function (it) { return it.id.videoId; });
        return fetch(base + 'videos?part=contentDetails,status&id=' + ids.join(',') + '&key=' + encodeURIComponent(ytKey))
          .then(function (r) { return r.json(); })
          .then(function (v) {
            var info = {};
            (v.items || []).forEach(function (x) { info[x.id] = x; });
            return items.map(function (it) {
              var x = info[it.id.videoId];
              return { id: it.id.videoId, title: unesc(it.snippet.title), ch: unesc(it.snippet.channelTitle),
                       thumb: (it.snippet.thumbnails.medium || it.snippet.thumbnails.default || {}).url,
                       dur: x ? isoDur(x.contentDetails.duration) : '', sec: x ? isoSec(x.contentDetails.duration) : 0,
                       prio: coPrioOf(unesc(it.snippet.channelTitle) + ' ' + unesc(it.snippet.title)),
                       embeddable: !x || x.status.embeddable !== false };
            }).filter(function (r) { return KARAOKE.test(r.ch + ' ' + r.title); })
              .filter(function (r) {                        // one row per song per channel
                var k = r.ch + '|' + (altKey(r.title) || norm(r.title));
                if (this[k]) return false;
                this[k] = true;
                return true;
              }, {});
          });
      })
      .then(function (rows) {
        if (!rows || seq !== searchSeq) return;
        if (!rows.length) { $('find-hint').textContent = '노래방 영상을 찾지 못했습니다. 제목이나 가수 이름을 바꿔 보세요.'; return; }
        rows.forEach(function (r, i) { ol.appendChild(resultRow(r, i)); });
        sortResults();
        probeAll(rows, seq);
      })
      .catch(function (err) {
        var reason = err && err.errors && err.errors[0] && err.errors[0].reason;
        var msg = reason === 'quotaExceeded' ? '오늘 검색 한도를 다 썼습니다. 내일 다시 되거나, 그동안은 YouTube 앱에서 찾아 공유해 주세요.' :
                  reason === 'keyInvalid' || (err && err.code === 400) ? 'YouTube 키가 맞지 않습니다. 검색 설정에서 키를 확인하세요.' :
                  err && err.code === 403 ? 'YouTube 키가 이 사이트에서 막혀 있습니다. 키의 웹사이트 제한과 YouTube Data API 사용 설정을 확인하세요.' :
                  '검색하지 못했습니다. 인터넷 연결을 확인하세요.';
        $('find-hint').textContent = msg;
      });
  }

  /* ============================================ 노래 목록: 금영·TJ channel catalogs on the phone */
  var CAT_CH = [
    { key: 'KY', name: '금영', q: 'KY Karaoke 금영노래방', match: /KY\s*Karaoke|금영/i, plays: true },
    { key: 'TJ', name: 'TJ', q: 'TJ Karaoke TJ노래방', match: /TJ\s*Karaoke|TJ\s*노래방|태진|Ziller/i, plays: false }
  ];
  var catExtra = load('karaoke-cat-extra', []);       // other karaoke channels the user added
  function channels() {
    return CAT_CH.concat(catExtra.map(function (x) { return { key: x.key, name: x.name, extra: x }; }));
  }
  var cat = { items: [], meta: load('karaoke-cat-meta', {}), busy: false };
  function idb() {
    if (idb.p) return idb.p;
    idb.p = new Promise(function (res, rej) {
      var r = indexedDB.open('karaoke', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('cat'); };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
    return idb.p;
  }
  function idbGet(k) { return idb().then(function (db) { return new Promise(function (res) { var q = db.transaction('cat').objectStore('cat').get(k); q.onsuccess = function () { res(q.result); }; q.onerror = function () { res(null); }; }); }); }
  function idbPut(k, v) { return idb().then(function (db) { return new Promise(function (res, rej) { var t = db.transaction('cat', 'readwrite'); t.objectStore('cat').put(v, k); t.oncomplete = res; t.onerror = function () { rej(t.error); }; }); }); }
  function idbDel(k) { return idb().then(function (db) { return new Promise(function (res) { var t = db.transaction('cat', 'readwrite'); t.objectStore('cat').delete(k); t.oncomplete = res; t.onerror = res; }); }); }

  function buildIndex(lists) {
    var out = [];
    splitCache = {};
    ['KY', 'TJ'].forEach(function (k) {
      (lists[k] || []).forEach(function (it) { var a = splitTitle(it[1]).artist; if (a) knownArtists[artistKey(a)] = true; });
    });
    splitCache = {};
    channels().forEach(function (c) {
      (lists[c.key] || []).forEach(function (it) {
        var st = shortTitle(it[1]);
        out.push({ id: it[0], title: it[1], st: st, n: norm(st), ini: initials(st), ch: c.key, chName: c.name, def: c.plays });
      });
    });
    cat.items = out;
  }
  function catLoad() {
    if (!window.indexedDB) return Promise.resolve();
    var chs = channels();
    return Promise.all(chs.map(function (c) { return idbGet('list-' + c.key); })).then(function (vals) {
      var lists = {};
      chs.forEach(function (c, i) { lists[c.key] = (vals[i] && vals[i].items) || []; });
      buildIndex(lists);
      catUi();
      if (typeof renderHistory === 'function') { renderHistory(); renderQueue(); }
      keyUi();
    }).catch(function () {});
  }

  function coPrio(ch) { return ch === 'KY' ? 0 : ch === 'TJ' ? 1 : 2; }
  function coPrioOf(text) { return /금영|KY\s*(Karaoke|ENTER|노래방)|KYKaraoke/i.test(text) ? 0 : /TJ\s*(노래방|Karaoke)|TJKaraoke|태진|Ziller/i.test(text) ? 1 : 2; }
  function catSearch(raw) {
    var seq = ++searchSeq;
    var n = norm(raw), cho = /^[ㄱ-ㅎ]+$/.test(n);
    var hits = [];
    for (var i = 0; i < cat.items.length && hits.length < 400; i++) {
      var it = cat.items[i];
      var pos = cho ? it.ini.indexOf(n) : it.n.indexOf(n);
      if (pos >= 0) hits.push({ it: it, pos: pos });
    }
    // plays right here first, then 금영, TJ, other channels; then titles that start with the words, then shorter ones
    var playRank = function (it) { var k = playable[it.id] !== undefined ? playable[it.id] : it.def; return k === true ? 0 : k === false ? 2 : 1; };
    hits.sort(function (a, b) {
      return playRank(a.it) - playRank(b.it) ||
             coPrio(a.it.ch) - coPrio(b.it.ch) ||
             (a.pos === 0 ? 0 : 1) - (b.pos === 0 ? 0 : 1) ||
             a.it.st.length - b.it.st.length;
    });
    // one row per song per karaoke source (re-uploads, key versions…)
    var seenSong = {};
    hits = hits.filter(function (h) {
      var k = h.it.ch + '|' + (altKey(h.it.title) || h.it.n);
      if (seenSong[k]) return false;
      seenSong[k] = true;
      return true;
    });
    var ol = $('results');
    ol.innerHTML = '';
    if (seq !== searchSeq) return;
    hits.slice(0, 60).forEach(function (h, k) {
      var it = h.it;
      ol.appendChild(resultRow({ id: it.id, title: it.title, ch: it.chName, prio: coPrio(it.ch),
        thumb: 'https://i.ytimg.com/vi/' + it.id + '/mqdefault.jpg', dur: '', sec: 0, embeddable: true,
        def: it.def }, k));
    });
    sortResults();
    var unknown = hits.slice(0, 60).filter(function (h) { return h.it.def === undefined && playable[h.it.id] === undefined; })
      .map(function (h) { return { id: h.it.id }; });
    if (unknown.length) probeAll(unknown.slice(0, 12), seq, true);
    var hint = $('find-hint');
    hint.textContent = hits.length ? '노래 목록에서 ' + (hits.length >= 400 ? '400개 이상' : hits.length + '개') + ' · ' : '노래 목록에 없습니다. ';
    if (ytKey) {
      var more = document.createElement('a');
      more.href = '#'; more.textContent = 'YouTube에서 더 찾기';
      more.onclick = function (e) { e.preventDefault(); apiSearch(raw); };
      hint.appendChild(more);
    }
  }

  function api(path) {
    return fetch('https://www.googleapis.com/youtube/v3/' + path + '&key=' + encodeURIComponent(ytKey))
      .then(function (r) { return r.json(); })
      .then(function (j) { if (j.error) throw j.error; return j; });
  }
  function findChannel(c) {
    if (c.extra) return Promise.resolve(c.extra);
    if (cat.meta[c.key] && cat.meta[c.key].uploads) return Promise.resolve(cat.meta[c.key]);
    return api('search?part=snippet&type=channel&maxResults=10&q=' + encodeURIComponent(c.q)).then(function (j) {
      var hit = (j.items || []).filter(function (x) { return c.match.test(x.snippet.channelTitle || x.snippet.title); })[0];
      if (!hit) throw { message: c.name + ' 채널을 찾지 못했습니다' };
      var id = hit.snippet.channelId || hit.id.channelId;
      return api('channels?part=contentDetails,snippet&id=' + id).then(function (k) {
        var ch = k.items && k.items[0];
        if (!ch) throw { message: c.name + ' 채널 정보를 읽지 못했습니다' };
        cat.meta[c.key] = { id: id, title: ch.snippet.title, uploads: ch.contentDetails.relatedPlaylists.uploads };
        save('karaoke-cat-meta', cat.meta);
        return cat.meta[c.key];
      });
    });
  }
  /* Read a channel's uploads, newest first: 50 per request, 1 quota unit each (a search costs 100).
     With an existing list, stop at the first known video; an unfinished first build resumes. */
  function fetchChannel(c, onProgress) {
    return Promise.all([findChannel(c), idbGet('list-' + c.key)]).then(function (r) {
      var m = r[0], old = (r[1] && r[1].items) || [], known = {};
      old.forEach(function (it) { known[it[0]] = true; });
      var resume = r[1] && r[1].resume, fresh = [], total = 0;
      var start = resume && resume.token ? resume.token : null;
      var saveAll = function (doneToken) {
        var items = resume ? old.concat(fresh) : fresh.concat(old);
        return idbPut('list-' + c.key, { items: items, updated: Date.now(), resume: doneToken ? { token: doneToken } : null })
          .then(function () { return items.length; });
      };
      var lastToken = start;
      var wrapped = function (token) {
        return api('playlistItems?part=snippet&maxResults=50&playlistId=' + m.uploads +
                   '&fields=nextPageToken,pageInfo/totalResults,items(snippet(title,resourceId/videoId))' + (token ? '&pageToken=' + token : ''))
          .then(function (j) {
            total = (j.pageInfo && j.pageInfo.totalResults) || total;
            var stop = false;
            (j.items || []).forEach(function (x) {
              var id = x.snippet.resourceId && x.snippet.resourceId.videoId, t = x.snippet.title;
              if (!id || !t || /^(Private|Deleted) video$/.test(t)) return;
              if (known[id]) { if (!resume) stop = true; return; }
              if (/ - /.test(t)) { fresh.push([id, t]); known[id] = true; }
            });
            onProgress(c, old.length + fresh.length, total);
            lastToken = j.nextPageToken || null;
            if (fresh.length % 2000 < 50 && fresh.length >= 2000 && lastToken) saveAll(lastToken).catch(function () {});  // keep progress
            if (stop || !j.nextPageToken) return saveAll(null);
            return wrapped(j.nextPageToken);
          });
      };
      return wrapped(start).catch(function (err) {
        // out of quota or offline: keep what we have and resume from here next time
        return saveAll(lastToken).then(function () { throw err; });
      });
    });
  }

  function catUi(msg) {
    var parts = [];
    channels().forEach(function (c) {
      var n = cat.items.filter(function (it) { return it.ch === c.key; }).length;
      if (n) parts.push(c.name + ' ' + n.toLocaleString() + '곡');
    });
    var upd = load('karaoke-cat-updated', 0);
    $('cat-state').textContent = msg || (parts.length ? parts.join(' · ') + (upd ? ' · ' + day(upd) + ' 업데이트' : '') : '아직 없음');
    $('cat-btn').textContent = cat.items.length ? '목록 업데이트' : '노래 목록 만들기';
    $('cat-btn').disabled = cat.busy;
    $('cat-clear').hidden = !cat.items.length || cat.busy;
    if (typeof extraUi === 'function' && $('ch-list')) extraUi();
  }
  $('cat-btn').addEventListener('click', function () {
    if (!ytKey) { catUi('먼저 아래 검색 설정에 YouTube 키를 넣어 주세요.'); $('key-box').open = true; return; }
    if (cat.busy) return;
    cat.busy = true;
    var prog = {};
    var bar = $('cat-progress');
    bar.hidden = false;
    var show = function (c, got, total) {
      prog[c.key] = [got, total];
      var t = channels().map(function (x) { var p = prog[x.key]; return p ? x.name + ' ' + p[0].toLocaleString() + (p[1] ? ' / ' + p[1].toLocaleString() : '') : ''; }).filter(Boolean).join(' · ');
      catUi('받는 중… ' + t);
      var g = 0, tt = 0;
      Object.keys(prog).forEach(function (k) { g += prog[k][0]; tt += prog[k][1] || prog[k][0]; });
      bar.querySelector('i').style.width = (tt ? Math.min(100, g / tt * 100) : 0).toFixed(1) + '%';
    };
    var errs = [];
    // first take in what other devices already saved to Drive, so nothing is fetched twice
    (syncUrl ? catDownload().catch(function () { return 0; }) : Promise.resolve(0)).then(function () {
      return channels().reduce(function (p, c) {
      return p.then(function () { return fetchChannel(c, show).catch(function (e) { errs.push(c.name + ': ' + ((e && e.errors && e.errors[0] && e.errors[0].reason === 'quotaExceeded') ? '오늘 한도를 다 써서 멈췄습니다(내일 이어서 받기)' : (e && e.message) || '실패')); }); });
      }, Promise.resolve());
    }).then(function () {
      save('karaoke-cat-updated', Date.now());
      cat.busy = false;
      bar.hidden = true;
      return catLoad();
    }).then(function () {
      catUi(errs.length ? errs.join(' / ') : null);
      if (!errs.length) status('노래 목록을 저장했습니다. 이제 🔍 찾기에서 바로 검색됩니다.');
      if (syncUrl) catUpload().catch(function () {});    // keep the Drive copy current
    });
  });

  /* ---- 노래 목록 on Google Drive (through the Drive auto-save web app) ----
     Saved as one JSON file next to the 노래방 기록 sheet. Updating first merges the Drive copy,
     so a song already fetched (on this or another device) is never fetched again. */
  function catExport() {
    var chs = channels();
    return Promise.all(chs.map(function (c) { return idbGet('list-' + c.key); })).then(function (vals) {
      var lists = {};
      chs.forEach(function (c, i) { if (vals[i]) lists[c.key] = { items: vals[i].items || [], resume: vals[i].resume || null, updated: vals[i].updated || 0 }; });
      return { v: 1, saved: Date.now(), meta: cat.meta, extra: catExtra, lists: lists };
    });
  }
  function catUpload() {
    if (!syncUrl) return Promise.reject();
    return catExport().then(function (d) {
      if (!Object.keys(d.lists).length) return;
      $('cat-drive').textContent = 'Drive에 올리는 중…';
      return fetch(syncUrl, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ catalog: d }) })
        .then(function () { save('karaoke-cat-drive', Date.now()); catDriveUi(); });
    }).catch(function (e) { catDriveUi('Drive에 올리지 못했습니다. 인터넷 연결을 확인하세요.'); throw e; });
  }
  function catDownload() {
    if (!syncUrl) return Promise.reject();
    $('cat-drive').textContent = 'Drive에서 받는 중…';
    return fetch(syncUrl + (syncUrl.indexOf('?') < 0 ? '?' : '&') + 'catalog=1').then(function (r) { return r.json(); }).then(function (d) {
      if (!d || !d.lists) { catDriveUi('Drive에 저장된 노래 목록이 없습니다.'); return 0; }
      // channels saved by another device
      Object.keys(d.meta || {}).forEach(function (k) { if (!cat.meta[k]) cat.meta[k] = d.meta[k]; });
      save('karaoke-cat-meta', cat.meta);
      (d.extra || []).forEach(function (x) { if (!catExtra.some(function (y) { return y.key === x.key; })) catExtra.push(x); });
      save('karaoke-cat-extra', catExtra);
      var added = 0;
      return Promise.all(Object.keys(d.lists).map(function (k) {
        return idbGet('list-' + k).then(function (loc) {
          var mine = (loc && loc.items) || [], seen = {}, out = mine.slice();
          mine.forEach(function (it) { seen[it[0]] = true; });
          (d.lists[k].items || []).forEach(function (it) { if (!seen[it[0]]) { seen[it[0]] = true; out.push(it); added++; } });
          // finished on either side means finished
          var resume = loc ? (loc.resume && d.lists[k].resume ? loc.resume : null) : d.lists[k].resume;
          return idbPut('list-' + k, { items: out, updated: Math.max((loc && loc.updated) || 0, d.lists[k].updated || 0), resume: resume });
        });
      })).then(function () { save('karaoke-cat-drive', Date.now()); return catLoad(); }).then(function () { catDriveUi(); return added; });
    }).catch(function (e) { catDriveUi('Drive에서 받지 못했습니다. 설치 코드를 새 버전으로 다시 배포했는지 확인하세요.'); throw e; });
  }
  function catDriveUi(msg) {
    var t = load('karaoke-cat-drive', 0);
    $('cat-drive').textContent = msg || (!syncUrl ? 'Drive 자동 저장을 연결하면 노래 목록도 Drive에 저장됩니다.' :
      t ? 'Drive와 맞춤: ' + day(t) + ' ' + hm(t) : 'Drive에 아직 올리지 않았습니다.');
    $('cat-pull').hidden = !syncUrl;
    $('cat-push').hidden = !syncUrl || !cat.items.length;
  }
  $('cat-pull').addEventListener('click', function () {
    catDownload().then(function (n) { if (n != null) catDriveUi('Drive에서 ' + n.toLocaleString() + '곡을 더 받았습니다.'); }).catch(function () {});
  });
  $('cat-push').addEventListener('click', function () { catUpload().catch(function () {}); });
  $('cat-clear').addEventListener('click', function () {
    if (!confirm('저장한 노래 목록을 지울까요? (내 노래와 점수 기록은 그대로입니다)')) return;
    Promise.all(channels().map(function (c) { return idbDel('list-' + c.key); })).then(function () { cat.items = []; catUi(); keyUi(); });
  });
  /* ---- other karaoke channels: find, add by link, remove ---- */
  function extraUi() {
    var ol = $('ch-list');
    ol.innerHTML = '';
    catExtra.forEach(function (x, i) {
      var n = cat.items.filter(function (it) { return it.ch === x.key; }).length;
      var li = document.createElement('li');
      li.innerHTML = '<span class="t"></span><span class="n"></span><button type="button">빼기</button>';
      li.querySelector('.t').textContent = x.name;
      li.querySelector('.n').textContent = n ? n.toLocaleString() + '곡' : '목록 업데이트 필요';
      li.querySelector('button').onclick = function () {
        catExtra.splice(i, 1); save('karaoke-cat-extra', catExtra);
        idbDel('list-' + x.key).then(catLoad).then(extraUi);
      };
      ol.appendChild(li);
    });
    $('ch-empty').hidden = catExtra.length > 0;
  }
  function addChannel(ch) {
    var key = 'X:' + ch.id;
    if (ch.id === (cat.meta.KY || {}).id || ch.id === (cat.meta.TJ || {}).id) { catUi('금영·TJ는 이미 들어 있습니다.'); return false; }
    if (catExtra.some(function (x) { return x.key === key; })) { catUi(ch.name + '은(는) 이미 추가했습니다.'); return false; }
    catExtra.push({ key: key, name: ch.name, id: ch.id, uploads: ch.uploads });
    save('karaoke-cat-extra', catExtra);
    extraUi();
    catUi(ch.name + ' 추가됨 · 목록 업데이트를 누르면 곡을 받습니다.');
    return true;
  }
  function channelInfo(ids) {
    return api('channels?part=snippet,statistics,contentDetails&maxResults=50&id=' + ids.join(',')).then(function (j) {
      return (j.items || []).map(function (c) {
        return { id: c.id, name: c.snippet.title, subs: +(c.statistics.subscriberCount || 0), videos: +(c.statistics.videoCount || 0),
                 uploads: c.contentDetails.relatedPlaylists.uploads, thumb: (c.snippet.thumbnails.default || {}).url };
      });
    });
  }
  function fmtCount(n) { return n >= 10000 ? (n / 10000).toFixed(n >= 100000 ? 0 : 1) + '만' : n.toLocaleString(); }
  $('ch-find').addEventListener('click', function () {
    if (!ytKey) { catUi('먼저 아래 검색 설정에 YouTube 키를 넣어 주세요.'); return; }
    var box = $('ch-found');
    box.innerHTML = '<li class="k-hint">노래방 채널을 찾는 중…</li>';
    var qs = ['노래방 반주 채널', 'kpop karaoke', '노래방 MR'];
    Promise.all(qs.map(function (q) { return api('search?part=snippet&type=channel&maxResults=25&regionCode=KR&q=' + encodeURIComponent(q)).catch(function () { return { items: [] }; }); }))
      .then(function (rs) {
        var ids = {};
        rs.forEach(function (j) { (j.items || []).forEach(function (x) { ids[x.snippet.channelId || x.id.channelId] = true; }); });
        delete ids[(cat.meta.KY || {}).id]; delete ids[(cat.meta.TJ || {}).id];
        catExtra.forEach(function (x) { delete ids[x.id]; });
        var list = Object.keys(ids).filter(Boolean).slice(0, 50);
        if (!list.length) throw { message: '찾지 못했습니다' };
        return channelInfo(list);
      })
      .then(function (chs) {
        chs = chs.filter(function (c) { return c.videos >= 50 && KARAOKE.test(c.name); })
                 .sort(function (a, b) { return b.subs - a.subs; }).slice(0, 15);
        box.innerHTML = '';
        if (!chs.length) { box.innerHTML = '<li class="k-hint">더 찾을 노래방 채널이 없습니다.</li>'; return; }
        chs.forEach(function (c) {
          var li = document.createElement('li');
          li.innerHTML = '<img alt=""><span class="t"></span><span class="n"></span><button type="button">추가</button>';
          li.querySelector('img').src = c.thumb || '';
          li.querySelector('.t').textContent = c.name;
          li.querySelector('.n').textContent = '구독 ' + fmtCount(c.subs) + ' · 영상 ' + fmtCount(c.videos);
          li.querySelector('button').onclick = function () { if (addChannel(c)) { this.textContent = '✓'; this.disabled = true; } };
          box.appendChild(li);
        });
      })
      .catch(function (e) {
        var r = e && e.errors && e.errors[0] && e.errors[0].reason;
        box.innerHTML = '<li class="k-hint">' + (r === 'quotaExceeded' ? '오늘 검색 한도를 다 썼습니다. 내일 다시 해 보세요.' : '채널을 찾지 못했습니다.') + '</li>';
      });
  });
  $('ch-add-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var v = $('ch-add').value.trim();
    if (!v) return;
    if (!ytKey) { catUi('먼저 아래 검색 설정에 YouTube 키를 넣어 주세요.'); return; }
    var m, p;
    if ((m = /youtube\.com\/channel\/(UC[\w-]{22})/.exec(v)) || (m = /^(UC[\w-]{22})$/.exec(v))) p = Promise.resolve([m[1]]);
    else if ((m = /youtube\.com\/@([^\/?#\s]+)/.exec(v)) || (m = /^@([^\s]+)$/.exec(v)))
      p = api('channels?part=id&forHandle=' + encodeURIComponent('@' + decodeURIComponent(m[1]))).then(function (j) { return (j.items || []).map(function (x) { return x.id; }); });
    else if (ytId(v)) p = api('videos?part=snippet&id=' + ytId(v)).then(function (j) { return (j.items || []).map(function (x) { return x.snippet.channelId; }); });
    else p = api('search?part=snippet&type=channel&maxResults=1&q=' + encodeURIComponent(v)).then(function (j) { return (j.items || []).map(function (x) { return x.snippet.channelId || x.id.channelId; }); });
    p.then(function (ids) {
      if (!ids.length) throw 0;
      return channelInfo(ids.slice(0, 1));
    }).then(function (chs) {
      if (!chs.length) throw 0;
      if (addChannel(chs[0])) $('ch-add').value = '';
    }).catch(function () { catUi('채널을 찾지 못했습니다. 채널 주소(@이름)나 그 채널의 영상 링크를 넣어 보세요.'); });
  });
  catLoad().then(extraUi).then(function () { catDriveUi(); });

  /* badge: plays right here (top of the list) / only in the YouTube app (bottom) */
  function setBadge(li, ok) {
    li.classList.toggle('ok', ok === true);
    li.classList.toggle('app', ok === false);
    li.setAttribute('data-rank', ok === true ? 0 : ok === false ? 2 : 1);
    li.querySelector('.st').textContent = ok === true ? '✓ 바로 재생' : ok === false ? 'YouTube 앱에서만' : '';
  }
  function sortResults() {
    var ol = $('results');
    var items = Array.prototype.slice.call(ol.children);
    // songs that play right here first; within that, 금영, then TJ, then other channels
    items.sort(function (a, b) {
      return (+a.getAttribute('data-rank') - +b.getAttribute('data-rank')) ||
             (+a.getAttribute('data-prio') - +b.getAttribute('data-prio')) ||
             (+a.getAttribute('data-i') - +b.getAttribute('data-i'));
    });
    items.forEach(function (li) { ol.appendChild(li); });
  }
  function resultRow(r, i) {
    var li = document.createElement('li');
    li.setAttribute('data-id', r.id);
    li.setAttribute('data-i', i || 0);
    li.setAttribute('data-prio', r.prio != null ? r.prio : 2);
    li.innerHTML = '<img alt="" loading="lazy"><span class="m"><b></b><small></small></span><span class="st"></span><button type="button" class="cast" title="YouTube 앱으로 틀고(캐스트) 채점">📺</button><button type="button" class="pick">예약</button>';
    li.querySelector('img').src = r.thumb || '';
    var parts = splitTitle(r.title);
    li.querySelector('b').textContent = parts.song;
    li.querySelector('b').title = r.title;
    li.querySelector('small').textContent = [parts.artist, r.ch, r.dur].filter(Boolean).join(' · ');
    var here = !r.embeddable ? false : playable[r.id] !== undefined ? playable[r.id] : r.def;
    setBadge(li, here);
    var pick = function () {
      var song = { id: r.id, title: r.title, titled: true, sec: r.sec };
      if (!micStream) micOn().catch(function () {});
      if (!current || current.done) play(song);
      else { queue.push(song); save('karaoke-queue-v1', queue); renderQueue(); libTouch(song); status('예약했습니다: ' + shortTitle(r.title)); }
      li.querySelector('.pick').textContent = '✓';
      li.querySelector('.pick').disabled = true;
    };
    li.addEventListener('click', pick);
    li.querySelector('.cast').addEventListener('click', function (e) {
      e.stopPropagation();
      castSing({ id: r.id, title: r.title, titled: true, sec: r.sec });
    });
    return li;
  }

  /* Load each result muted in a hidden player: blocked videos fail at once with error 101/150. */
  function probeAll(rows, seq, quiet) {
    var todo = rows.filter(function (r) { return playable[r.id] === undefined; });
    var shown = rows.length;
    var done = function () {
      if (seq !== searchSeq || quiet) return;
      var ok = document.querySelectorAll('#results li.ok').length;
      $('find-hint').textContent = shown + '개 · 바로 재생 ' + ok + '개 (위쪽) · 누르면 예약';
    };
    if (!todo.length) { done(); return; }
    if (!quiet) $('find-hint').textContent = shown + '개 · 여기서 재생되는지 확인하는 중…';
    loadYT().then(function () {
      var lanes = 3, idx = 0, running = 0;
      var next = function () {
        if (seq !== searchSeq) return;
        if (idx >= todo.length) { if (!running) done(); return; }
        var r = todo[idx++];
        running++;
        probe(r.id, function (ok) {
          running--;
          if (ok !== null) { playable[r.id] = ok; save('karaoke-playable-v1', playable); }
          var li = document.querySelector('#results li[data-id="' + r.id + '"]');
          if (li) {
            setBadge(li, ok);
            sortResults();
          }
          next();
        });
      };
      for (var k = 0; k < lanes; k++) next();
    });
  }
  function probe(id, cb) {
    var box = document.createElement('div');
    box.className = 'probe';
    var inner = document.createElement('div');
    box.appendChild(inner);
    document.body.appendChild(box);
    var finished = false, p = null;
    var end = function (ok) {
      if (finished) return;
      finished = true;
      clearTimeout(t);
      try { p && p.destroy(); } catch (e) {}
      box.remove();
      cb(ok);
    };
    var t = setTimeout(function () { end(null); }, 7000);   // no answer: show it, unchecked
    p = new YT.Player(inner, {
      width: 200, height: 113, videoId: id,
      playerVars: { autoplay: 1, mute: 1, controls: 0, playsinline: 1 },
      events: {
        onReady: function () { try { p.mute(); p.playVideo(); } catch (e) {} },
        onStateChange: function (e) { if (e.data === 1 || e.data === 3) end(true); },
        onError: function (e) { end(e.data === 101 || e.data === 150 || e.data === 100 || e.data === 2 ? false : null); }
      }
    });
  }
  keyUi();

  $('finish-btn').addEventListener('click', function () {
    if (listenMode) { endListen(0); return; }
    if (!current || current.done) return;
    if (linkOpen()) linkSend({ type: 'pause' });
    if (player && player.pauseVideo) player.pauseVideo();
    scoring = false;
    showScore();
  });
  $('skip-btn').addEventListener('click', function () { nextSong(); });

  /* ============================================ listen-only (video plays elsewhere) */
  var listenMode = false, listenT0 = 0, listenLv = [], quiet = 0, listenCast = false, listenSec = 0;

  /* A blocked video (TJ) → the same song from a channel that plays here (금영 first), so the
     projector never has to leave the browser. Looks in the saved 노래 목록, then asks YouTube. */
  function altKey(t) { var p = splitTitle(t); return p.song ? norm(p.song) + '|' + artistKey(p.artist) : ''; }
  function playsHere(id, def) { return playable[id] === true || (playable[id] === undefined && def !== false); }
  function findAlt(song) {
    var k = altKey(song.title || '');
    if (!k) return Promise.resolve(null);
    var best = null;
    for (var i = 0; i < cat.items.length; i++) {
      var it = cat.items[i];
      if (it.id === song.id || !playsHere(it.id, it.def) || altKey(it.title) !== k) continue;
      if (!best || coPrio(it.ch) < coPrio(best.ch)) best = it;
      if (best && best.ch === 'KY') break;
    }
    if (best) return Promise.resolve({ id: best.id, title: best.title, titled: true });
    if (!ytKey) return Promise.resolve(null);
    var p = splitTitle(song.title || '');
    return api('search?part=snippet&type=video&maxResults=15&q=' + encodeURIComponent(p.song + ' ' + p.artist + ' 노래방')).then(function (j) {
      var c = (j.items || []).filter(function (x) {
        var t = unesc(x.snippet.title), id = x.id && x.id.videoId;
        return id && id !== song.id && altKey(t) === k && playsHere(id, coPrioOf(unesc(x.snippet.channelTitle) + ' ' + t) === 1 ? false : undefined);
      }).sort(function (a, b) { return coPrioOf(a.snippet.channelTitle + ' ' + a.snippet.title) - coPrioOf(b.snippet.channelTitle + ' ' + b.snippet.title); })[0];
      return c ? { id: c.id.videoId, title: unesc(c.snippet.title), titled: true } : null;
    }).catch(function () { return null; });
  }
  function altNote(from, to) {
    var ch = coPrioOf(to.title) === 0 ? '금영' : '다른 채널';
    status('TJ 영상은 여기서 막혀 있어서, 같은 곡의 ' + ch + ' 버전으로 틀었어요.');
  }
  function showBlocked(code) {
    scoring = false;
    if (current && current.id && (code === 101 || code === 150)) {
      playable[current.id] = false; save('karaoke-playable-v1', playable);
      if (!current.altTried) {                           // first time: look for the same song that plays here
        var was = current;
        was.altTried = true;
        findAlt(was).then(function (alt) {
          if (current !== was) return;
          if (alt) { play(alt); altNote(was, alt); } else showBlocked(code);
        });
        return;
      }
    }
    var blocked = code === 101 || code === 150 || code === 100 || code === 2 || code === 5;
    $('blocked').hidden = false;
    $('blocked').querySelector('b').textContent = code === 100 ? '이 영상을 찾을 수 없습니다' :
      blocked ? '이 영상은 여기서 재생할 수 없게 막혀 있습니다' : '영상을 재생할 수 없습니다';
    if (current && current.id) $('blocked-open').href = 'https://www.youtube.com/watch?v=' + current.id;
    $('blocked-open').hidden = !(current && current.id);
    $('blocked-cast').hidden = !(current && current.id);
    $('linked').hidden = true;
    status('');
  }

  function startListen(song, opts) {
    opts = opts || {};
    return micOn().then(function () {
      if (player && player.pauseVideo) try { player.pauseVideo(); } catch (e) {}
      current = song || { id: null, title: '' };
      if (!current.title) current.title = '다른 곳에서 부른 곡';
      current.done = false;
      current.listened = true;
      libTouch(current);
      resetScore();
      $('score').hidden = true;
      $('blocked').hidden = true;
      $('stage-empty').hidden = true;
      $('listen').hidden = false;
      $('finish-btn').disabled = true;
      listenMode = true;
      scoring = true;
      listenT0 = performance.now();
      listenLv = [];
      quiet = 0;
      listenCast = !!opts.cast;
      listenSec = (song && song.sec) || (song && song.id && lib[song.id] && lib[song.id].sec) || 0;
      $('listen-text').textContent = listenCast ? '프로젝터에서 반주가 나오면 부르세요. 끝나면 알림으로 점수를 알려 드립니다.' :
        '듣는 중… 노래가 끝나고 조용해지면 점수가 나옵니다';
      status(listenCast ? '' : '반주를 틀고 부르세요. 끝나면 자동으로 점수가 나옵니다.');
    }).catch(function () {});
  }
  function stopListen() { listenMode = false; $('listen').hidden = true; }

  /* The song is over when the room goes clearly quieter than the music was, for 4 seconds. */
  function listenFrame(db) {
    var el = (performance.now() - listenT0) / 1000;
    listenLv.push(db);
    if (listenLv.length > 1200) listenLv.shift();      // last 30 s
    if (listenSec && el > listenSec + 20) { endListen(quiet); return; }   // the video must be over by now
    if (el < Math.max(30, listenSec * 0.8)) return;
    var ref = percentile(listenLv, 0.5);
    quiet = db < ref - 15 ? quiet + 1 : 0;
    if (quiet * HOP >= (listenSec ? 3000 : 4000)) endListen(quiet);
  }
  function endListen(trailing) {
    if (!listenMode) return;
    stopListen();
    scoring = false;
    S.frames = Math.max(0, S.frames - (trailing || 0));  // do not count the silence after the song
    status('');
    if (document.hidden) { notifyScore(); pendingShow = true; return; }
    showScore();
  }
  var pendingShow = false;
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && pendingShow) { pendingShow = false; showScore(lastResult); }
  });
  /* score as a phone notification while the YouTube app is in front */
  var lastResult = null;
  function notifyScore() {
    lastResult = decorate(finalScore());
    var msg = lastResult.empty ? '노래 소리를 거의 듣지 못했어요' : lastResult.score + '점 · ' + message(lastResult);
    var next = queue[0];
    var body = shortTitle(current.title || '') + (next ? '\n다음 곡: ' + shortTitle(next.title || next.id) : '');
    if (!('Notification' in window) || Notification.permission !== 'granted' || !navigator.serviceWorker) return;
    navigator.serviceWorker.ready.then(function (reg) {
      reg.showNotification('🎤 ' + msg, { body: body, tag: 'karaoke-score', renotify: true, icon: 'icon-192.png', vibrate: [120, 60, 120, 60, 300] });
    }).catch(function () {});
  }

  /* Sing with the video playing in the YouTube app: if the app is casting to the projector, it plays there. */
  function castSing(song) {
    if (!song || !song.id) return;
    cancelAutoNext();
    $('linked').hidden = true;
    if (linkOpen()) linkSend({ type: 'blocked', title: shortTitle(song.title || '') });
    if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(function () {});
    var url = 'https://www.youtube.com/watch?v=' + song.id;
    var open = function () {
      if (/Android/i.test(navigator.userAgent)) {
        location.href = 'intent://www.youtube.com/watch?v=' + song.id + '#Intent;scheme=https;package=com.google.android.youtube;S.browser_fallback_url=' + encodeURIComponent(url) + ';end';
      } else {
        window.open(url, '_blank', 'noopener');
      }
    };
    if (micStream) { startListen(song, { cast: true }); open(); }
    else startListen(song, { cast: true }).then(open);
    castMode = true;
  }
  var castMode = false;

  $('listen-btn').addEventListener('click', function () {
    var song = current && !current.done && $('blocked').hidden === false ? current : null;
    startListen(song);
  });
  $('blocked-listen').addEventListener('click', function () { startListen(current); });
  $('blocked-cast').addEventListener('click', function () { if (current && current.id) castSing(current); });
  $('listen-stop').addEventListener('click', function () { endListen(0); });

  /* ============================================ projector link (karaoke/tv.html) */
  var LINK_PREFIX = 'jk-karaoke-';
  var PEERHOST = new URLSearchParams(location.search).get('peerhost');   // self-hosted signalling, for testing
  var link = { peer: null, conn: null, code: null, lastLive: 0 };
  function linkOpen() { return !!(link.conn && link.conn.open); }
  function linkSend(o) { if (linkOpen()) link.conn.send(o); }
  function linkLive() {
    var now = performance.now();
    if (now - link.lastLive < 100) return;
    link.lastLive = now;
    linkSend({ type: 'live', m: live.midi == null ? null : Math.round(live.midi * 100) / 100, lvl: clamp((live.db + 60) / 55) });
  }
  function linkSendQueue() { linkSend({ type: 'queue', list: queue.map(function (q) { return shortTitle(q.title || q.id); }) }); }
  function linkUi(msg, err) {
    var on = linkOpen();
    $('link-btn').textContent = on ? '📽 ' + link.code : '📽 연결';
    document.body.classList.toggle('linked', on);
    $('link-btn').classList.toggle('on', on);
    $('link-off').hidden = !on;
    var m = $('link-msg');
    m.textContent = msg != null ? msg : on ? '연결됐습니다. 곡을 고르면 프로젝터에서 반주가 나오고, 끝나면 큰 화면에 점수가 나옵니다.' : '';
    m.classList.toggle('err', !!err);
  }
  function loadPeer() {
    if (window.Peer) return Promise.resolve();
    if (loadPeer.p) return loadPeer.p;
    loadPeer.p = new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js';
      s.onload = res; s.onerror = function () { loadPeer.p = null; rej(); };
      document.head.appendChild(s);
    });
    return loadPeer.p;
  }
  function peerOpts() {
    var o = { debug: 1, config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }] } };
    var h = PEERHOST;
    if (h) { var p = h.split(':'); o.host = p[0]; o.port = +(p[1] || 9000); o.path = '/'; o.secure = location.protocol === 'https:'; }
    return o;
  }
  function linkConnect(code, quiet) {
    link.code = code;
    if (!quiet) linkUi('프로젝터 ' + code + '에 연결하는 중…');
    loadPeer().then(function () {
      var go = function () {
        var c = link.peer.connect(LINK_PREFIX + code, { reliable: true });
        var timer = setTimeout(function () { if (!c.open && !quiet) linkUi('프로젝터 ' + code + '를 찾지 못했습니다. 프로젝터 화면의 코드를 확인하세요.', true); }, 10000);
        c.on('open', function () {
          clearTimeout(timer);
          if (link.conn && link.conn !== c) link.conn.close();
          link.conn = c;
          save('karaoke-link-code', code);
          linkUi();
          linkSendQueue();
          if (!micStream) status('🎤 마이크를 켜 두세요. 곡을 고르면 프로젝터에서 반주가 나옵니다.');
        });
        c.on('data', onBoard);
        c.on('close', function () {
          if (link.conn !== c) return;
          link.conn = null;
          linkUi('프로젝터 연결이 끊겼습니다. 다시 연결하는 중…', true);
          setTimeout(function () { if (!linkOpen() && link.code) linkConnect(link.code, true); }, 3000);
        });
      };
      if (link.peer && !link.peer.destroyed) { if (link.peer.open) go(); else link.peer.once('open', go); return; }
      link.peer = new Peer(peerOpts());
      link.peer.on('open', go);
      link.peer.on('error', function (e) {
        if (e.type === 'peer-unavailable') { if (!quiet) linkUi('프로젝터 ' + link.code + '를 찾지 못했습니다. 프로젝터에서 tv.html이 켜져 있는지, 코드가 맞는지 확인하세요.', true); }
        else if (!quiet) linkUi('연결 오류: ' + e.type, true);
      });
      link.peer.on('disconnected', function () { setTimeout(function () { if (link.peer && !link.peer.destroyed && link.peer.disconnected) link.peer.reconnect(); }, 2000); });
    }).catch(function () { if (!quiet) linkUi('연결 라이브러리를 불러오지 못했습니다. 인터넷 연결을 확인하세요.', true); });
  }
  function onBoard(m) {
    if (!m || typeof m !== 'object' || m.type !== 'state') return;
    if (!current || m.id !== current.id || listenMode) return;
    if (m.s === 'playing') {
      scoring = !!analyser;
      if (m.dur && !current.sec) { current.sec = Math.round(m.dur); libTouch(current); }
      if (!analyser) status('🎤 마이크를 켜면 지금부터 채점합니다.');
      boardPaused = false;
    } else if (m.s === 'paused' || m.s === 'buffering') {
      scoring = false;
      if (m.s === 'paused') boardPaused = true;
    } else if (m.s === 'ended') {
      scoring = false;
      showScore();
    } else if (m.s === 'error') {
      scoring = false;
      showBlocked(m.code);
    }
  }
  /* after the score, the next booked song starts by itself (like a karaoke machine) */
  var autoNext = 0;
  function scheduleAutoNext() {
    cancelAutoNext();
    if (!queue.length) return;
    var sec = 12;
    linkSend({ type: 'next', title: shortTitle(queue[0].title || queue[0].id), sec: sec });
    autoNext = setTimeout(function () { autoNext = 0; if (linkOpen() && !$('score').hidden) nextSong(); }, sec * 1000);
    status('다음 곡이 ' + sec + '초 후 시작됩니다. 멈추려면 닫기를 누르세요.');
  }
  function cancelAutoNext() {
    if (!autoNext) return;
    clearTimeout(autoNext);
    autoNext = 0;
    linkSend({ type: 'cancel' });
    status('');
  }
  $('link-btn').addEventListener('click', function () {
    openTab('set');
    linkUi();
    if (!linkOpen()) $('link-code').focus();
  });
  $('link-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var c = $('link-code').value.replace(/\D/g, '');
    if (c.length !== 4) { linkUi('코드 4자리를 입력하세요.', true); return; }
    micOn().catch(function () {});
    linkConnect(c);
  });
  $('link-off').addEventListener('click', function () {
    var code = link.code;
    link.code = null;
    save('karaoke-link-code', '');
    if (link.conn) { var c = link.conn; link.conn = null; c.close(); }
    linkUi('프로젝터 ' + code + ' 연결을 끊었습니다.');
  });
  var boardPaused = false;
  $('linked-pause').addEventListener('click', function () {
    if (linkOpen()) { linkSend({ type: boardPaused ? 'resume' : 'pause' }); return; }
    if (player && player.getPlayerState) { if (player.getPlayerState() === 1) player.pauseVideo(); else player.playVideo(); }
  });
  $('linked-stop').addEventListener('click', function () {
    if (listenMode) stopListen();
    if (linkOpen()) linkSend({ type: 'stop' });
    else if (player && player.stopVideo) try { player.stopVideo(); } catch (e) {}
    scoring = false;
    $('linked').hidden = true;
    $('blocked').hidden = true;
    if (current) current.done = true;
  });
  (function () {
    var q = new URLSearchParams(location.search);
    var c = q.get('link');
    if (c && /^\d{4}$/.test(c)) {
      history.replaceState(null, '', location.pathname);
      $('link-box').hidden = false;
      $('link-code').value = c;
      linkConnect(c);
      return;
    }
    var saved = load('karaoke-link-code', '');
    if (saved) linkConnect(saved, true);                 // reconnect quietly to the last projector
  })();

  /* ================================================================ score screen */
  var LABELS = [['acc', '음정'], ['stab', '안정감'], ['part', '참여'], ['vol', '성량'], ['range', '음역']];
  function message(r) {
    if (r.empty) return '노래 소리를 거의 듣지 못했어요. 폰을 부르는 사람 쪽에 두세요.';
    var s = r.score;
    if (s >= 98) return '완벽해요! 앵콜! 앵콜!';
    if (s >= 93) return '가수 데뷔해도 되겠어요';
    if (s >= 88) return '노래 실력이 대단해요';
    if (s >= 82) return '잘 불렀어요!';
    if (s >= 75) return '분위기 최고!';
    if (s >= 68) return '조금만 더 연습하면 고득점!';
    return '다음 곡은 더 잘할 수 있어요';
  }

  /* the show: reveal style and an occasional 보너스 / 벌칙, decided once so the projector shows the same */
  function decorate(r) {
    if (r.decorated) return r;
    r.decorated = true;
    r.base = r.score;
    if (r.empty || !window.KFX) { r.style = 'drum'; return r; }
    var pk = KFX.pick(r.score);
    r.style = pk.style;
    r.event = pk.event;
    if (r.event && r.event.d) r.score = Math.max(0, Math.min(100, r.score + r.event.d));
    return r;
  }
  function showScore(pre) {
    if (!current) return;
    var r = decorate(pre || finalScore());
    lastResult = null;
    var song = current;
    current.done = true;
    $('linked').hidden = true;
    if (linkOpen()) {
      linkSend({ type: 'score', score: r.score, base: r.base, style: r.style, event: r.event || null,
                 msg: message(r), title: shortTitle(song.title || ''), empty: !!r.empty,
                 bars: r.empty ? null : { acc: pct(r.acc), stab: pct(r.stab), part: pct(r.part), vol: pct(r.vol), range: pct(r.range) } });
      scheduleAutoNext();
    }
    if (r.score > 0) {
      var rec = { title: song.title || song.id || '제목 없음', id: song.id || null, score: r.score, at: Date.now() };
      if (!r.empty) rec.r = { acc: pct(r.acc), stab: pct(r.stab), part: pct(r.part), vol: pct(r.vol), range: pct(r.range) };
      if (r.event) rec.ev = { kind: r.event.kind, text: r.event.text, d: r.event.d || 0 };
      if (!rec.id && lib['t:' + rec.title]) { delete lib['t:' + rec.title]; save('karaoke-library-v1', lib); }
      log.unshift(rec);
      if (log.length > 2000) log.length = 2000;
      save('karaoke-log-v1', log);
      renderHistory();
      syncScore(rec);
    }

    var box = $('score');
    box.classList.remove('done');
    box.hidden = false;
    $('score-title').textContent = shortTitle(song.title || '');
    $('score-msg').textContent = '';
    var bars = $('score-bars');
    bars.innerHTML = '';
    if (!r.empty) {
      LABELS.forEach(function (l) {
        var v = Math.round((r[l[0]] || 0) * 100);
        bars.insertAdjacentHTML('beforeend', '<b>' + l[1] + '</b><span class="bar"><i data-w="' + v + '"></i></span><span>' + v + '</span>');
      });
    }
    updateSkip();
    (queue.length ? $('score-next') : $('score-again')).focus();

    if (window.KFX) {
      KFX.reveal({ box: box, num: $('score-num'), msg: $('score-msg'), bars: bars, ev: $('score-event'),
                   score: r.score, base: r.base, text: message(r), event: r.event, style: r.style, empty: !!r.empty, ctx: audioCtx });
    } else {
      box.classList.add('done');
      $('score-num').textContent = r.score;
      $('score-msg').textContent = message(r);
    }
  }

  $('score-next').addEventListener('click', function () {
    if (castMode && queue.length && queue[0].id) {
      var s2 = queue.shift(); save('karaoke-queue-v1', queue); renderQueue();
      $('score').hidden = true;
      castSing(s2);
      return;
    }
    nextSong();
  });
  $('score-again').addEventListener('click', function () {
    var s = current;
    if (!s) return;
    cancelAutoNext();
    if (linkOpen() && s.id && playable[s.id] !== false && !s.listened) { s.done = false; play(s); return; }
    $('score').hidden = true;
    s.done = false;
    resetScore();
    if (!s.id || $('blocked').hidden === false || s.listened) { startListen(s); return; }
    if (player && player.seekTo) { player.seekTo(0, true); player.playVideo(); }
  });
  $('score-close').addEventListener('click', function () { $('score').hidden = true; cancelAutoNext(); });

  /* Shorter titles for lists: drop karaoke-channel tags such as [TJ노래방] or / TJ Karaoke. */
  /* Titles shown the same way everywhere: 노래 (big) and 가수 (small); "가수 - 노래" as one line.
     - drop channel tags and karaoke words: [TJ노래방], (KY.46542), / TJ Karaoke, MR, 반주, Inst, 가사 …
     - TJ and 금영 (KY) videos are titled "노래 - 가수"
     - other channels: whichever side is a singer known from the TJ/금영 lists is the 가수;
       otherwise the usual "가수 - 노래" order */
  var NOISE = '(?:MR|M\\.R|반주|노래방|노래 방|Inst\\.?|Instrumental|Karaoke|가라오케|가사\\s*포함|가사|Lyrics?|with lyrics|코러스|멜로디|Melody|Backing track|Off ?vocal|Sing ?along|원키|여자키|남자키|키\\s*[+-]?\\d+|Key\\s*[+-]?\\d+|고음질|HQ|4K|1080p)';
  var reNoiseBox = new RegExp('[\\[(【「<]\\s*[^\\])】」>]*' + NOISE + '[^\\])】」>]*[\\])】」>]', 'gi');
  var reNoiseWord = new RegExp('(^|\\s)' + NOISE + '(?=\\s|$)', 'gi');
  var knownArtists = {};                                // norm(singer) → true, from TJ/금영 titles
  function artistKey(a) { return norm(String(a).replace(/\([^)]*\)/g, '')); }
  function cleanTitle0(raw) {
    return String(raw || '')
      .replace(/[\[(【]\s*(TJ|KY|금영|태진)[^\])】]*[\])】]/gi, '')
      .replace(/\s*[\/|｜]\s*(TJ|KY|금영)\s*(Karaoke|노래방)?.*$/i, '')
      .replace(/\s+[|｜]\s+.*$/, '')
      .replace(reNoiseBox, ' ')
      .replace(reNoiseWord, ' ')
      .replace(/\s+[-–—]\s*$/, '')
      .replace(/\s+/g, ' ')
      .trim();
  }
  var splitCache = {};
  function splitTitle(t) {
    var raw = String(t || '');
    if (splitCache[raw]) return splitCache[raw];
    var x = cleanTitle0(raw) || raw.trim();
    var m = /\s[-–—]\s/.exec(x) ? x.split(/\s[-–—]\s/) : null;
    var r;
    if (!m || m.length < 2) r = { artist: '', song: x };
    else if (/TJ|KY|금영|태진/i.test(raw)) {
      var artist = m.pop().trim();
      r = { artist: artist, song: m.join(' - ').trim() };
    } else {
      var a = m[0].trim(), b = m.slice(1).join(' - ').trim();
      r = knownArtists[artistKey(b)] && !knownArtists[artistKey(a)] ? { artist: b, song: a } : { artist: a, song: b };
    }
    r.song = r.song.replace(/^["'“‘]|["'”’]$/g, '').trim() || x;
    // one name per singer: 아이유(IU) / 아이유 (IU) → 아이유 (a leading part like (여자)아이들 stays)
    if (r.artist) r.artist = r.artist.replace(/(\S)\s*\([^)]*\)\s*$/, '$1').trim();
    splitCache[raw] = r;
    return r;
  }
  function shortTitle(t) {
    var p = splitTitle(t);
    return p.artist ? p.artist + ' - ' + p.song : p.song;
  }
  /* "노래" with "가수" under it, for list rows */
  function titleHtml(t) {
    var p = splitTitle(t);
    return '<b class="song">' + esc(p.song) + '</b>' + (p.artist ? '<small class="artist">' + esc(p.artist) + '</small>' : '');
  }
  function pct(x) { return Math.round((x || 0) * 100); }
  function day(t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); }
  function hm(t) { var d = new Date(t); return d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0'); }
  var recView = 'recent';

  function songBook() {
    var by = {};
    Object.keys(lib).forEach(function (k) {
      var e = lib[k];
      if (e.removed || k.indexOf('t:') === 0) return;
      by[k] = { id: k, title: e.title || k, n: 0, best: 0, last: e.last || e.added || 0, sum: 0, fav: !!e.fav };
    });
    log.forEach(function (h) {
      var k = h.id || ('t:' + h.title);
      if (lib[k] && lib[k].removed) return;
      var b = by[k] || (by[k] = { id: h.id, title: h.title, n: 0, best: 0, last: 0, sum: 0 });
      b.n++; b.sum += h.score;
      if (h.score > b.best) b.best = h.score;
      if (h.at > b.last) b.last = h.at;
    });
    return Object.keys(by).map(function (k) { by[k].key = k; return by[k]; });
  }
  /* take songs out of 반주 목록 (score records stay); a song comes back if it is used again */
  function removeSongs(keys) {
    keys.forEach(function (k) {
      var e = lib[k] || (lib[k] = { id: k.indexOf('t:') === 0 ? null : k, title: '' });
      e.removed = true;
      e.fav = false;
      if (e.id) syncSong(e.id, true);
    });
    save('karaoke-library-v1', lib);
  }
  function removeScores(ats) {
    var set = {};
    ats.forEach(function (a) { set[a] = true; });
    log = log.filter(function (h) { return !set[h.at]; });
    save('karaoke-log-v1', log);
    syncRemoveScores(ats);
  }

  /* search: ignores spaces and case, and matches Korean initials (ㄴㄴㄴㅂ → 나는나비) */
  var CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
  function norm(t) { return String(t || '').toLowerCase().replace(/[\s\-_.,·:;!?'"()\[\]\/|~]+/g, ''); }
  function initials(t) {
    return norm(t).replace(/[가-힣]/g, function (ch) { return CHO[Math.floor((ch.charCodeAt(0) - 0xac00) / 588)]; });
  }
  function matches(b, q) {
    if (!q) return true;
    var n = norm(q);
    if (norm(b.title).indexOf(n) >= 0 || norm(shortTitle(b.title)).indexOf(n) >= 0) return true;
    return /^[ㄱ-ㅎ]+$/.test(n) && initials(shortTitle(b.title)).indexOf(n) >= 0;
  }

  /* learn singer names from the user's own TJ/금영 titles too (before the 노래 목록 exists) */
  var learnedN = -1;
  function learnArtists() {
    var titles = [];
    Object.keys(lib).forEach(function (k) { if (lib[k].title) titles.push(lib[k].title); });
    log.forEach(function (h) { titles.push(h.title); });
    queue.forEach(function (q) { if (q.title) titles.push(q.title); });
    if (titles.length === learnedN) return;
    learnedN = titles.length;
    var before = Object.keys(knownArtists).length;
    titles.forEach(function (t) {
      if (!/TJ|KY|금영|태진/i.test(t)) return;
      var a = splitTitle(t).artist;
      if (a) knownArtists[artistKey(a)] = true;
    });
    if (Object.keys(knownArtists).length !== before) splitCache = {};
  }
  function renderHistory() {
    learnArtists();
    var recent = $('history'), book = $('songbook');
    recent.innerHTML = '';
    book.innerHTML = '';
    recent.hidden = recView !== 'recent';
    book.hidden = recView !== 'songs';
    var libN = Object.keys(lib).length;
    $('rec-find').hidden = recView !== 'songs';
    $('history-empty').hidden = recView === 'songs' ? libN > 0 || log.length > 0 : log.length > 0;
    $('rec-tools').hidden = !log.length && !libN;
    $('rec-none').hidden = true;
    if (!log.length && recView === 'recent') { $('rec-summary').textContent = ''; return; }

    var songs = songBook();
    if (log.length) {
      var best = log.reduce(function (m, h) { return h.score > m.score ? h : m; }, log[0]);
      var avg = Math.round(log.reduce(function (a, h) { return a + h.score; }, 0) / log.length);
      $('rec-summary').textContent = recView === 'songs' ? '반주 ' + songs.length + '곡 저장됨' :
        '총 ' + log.length + '번 · 평균 ' + avg + '점 · 최고 ' + best.score + '점 (' + shortTitle(best.title) + ')';
    } else {
      $('rec-summary').textContent = '반주 ' + songs.length + '곡 저장됨';
    }

    if (recView === 'recent') {
      log.slice(0, selectMode ? 300 : 30).forEach(function (h) {
        var li = document.createElement('li');
        if (h === best) li.className = 'best';
        selectable(li, 'L' + h.at);
        var parts = h.ev ? (h.ev.kind === 'bonus' ? '🎁 ' : '🎲 ') + h.ev.text : h.r ? '음정 ' + h.r.acc + ' · 안정 ' + h.r.stab : '';
        li.innerHTML = '<span class="s">' + h.score + '</span><span class="t">' + titleHtml(h.title) + '</span>' +
          '<span class="p">' + parts + '</span><span class="d">' + day(h.at) + ' ' + hm(h.at) + '</span>';
        if (selectMode) li.insertBefore(checkbox('L' + h.at), li.firstChild);
        recent.appendChild(li);
      });
      return;
    }
    var q = $('rec-search').value.trim();
    var sort = $('rec-sort').value;
    songs = songs.filter(function (b) { return matches(b, q); });
    songs.sort(function (a, b) {
      if (a.fav !== b.fav) return a.fav ? -1 : 1;
      if (sort === 'count') return b.n - a.n || b.last - a.last;
      if (sort === 'score') return b.best - a.best || b.last - a.last;
      if (sort === 'name') return shortTitle(a.title).localeCompare(shortTitle(b.title), 'ko');
      return b.last - a.last;
    });
    $('rec-none').hidden = songs.length > 0 || !q;
    songs.forEach(function (b) {
      var li = document.createElement('li');
      li.innerHTML = '<span class="s">' + (b.n ? b.best : '—') + '</span><span class="t"></span><span class="n">' +
        (b.n ? b.n + '회 · ' : '안 부름 · ') + day(b.last) + '</span>';
      li.querySelector('.t').innerHTML = titleHtml(b.title);
      selectable(li, 'S' + b.key);
      if (selectMode) { li.insertBefore(checkbox('S' + b.key), li.firstChild); book.appendChild(li); return; }
      li.querySelector('.t').title = b.title + (b.n ? '\n최고 ' + b.best + '점 · 평균 ' + Math.round(b.sum / b.n) + '점' : '');
      var acts = document.createElement('span');
      acts.className = 'acts';
      li.appendChild(acts);
      var mk = function (label, title, fn) { var x = document.createElement('button'); x.type = 'button'; x.textContent = label; x.title = title; x.onclick = fn; acts.appendChild(x); return x; };
      // one action: sing it (book it if a song is on); blocked videos go through the YouTube app
      if (b.id) {
        var song = { id: b.id, title: b.title, titled: true };
        var go = mk('▶ 부르기', '부르기 (곡이 나오는 중이면 예약)', function () {
          if (!micStream) micOn().catch(function () {});
          if (!current || current.done) play(song);
          else { queue.push(song); save('karaoke-queue-v1', queue); renderQueue(); status('예약했습니다: ' + shortTitle(b.title)); }
        });
        go.className = 'go';
        var star = mk(b.fav ? '★' : '☆', '즐겨찾기', function () { lib[b.id].fav = !lib[b.id].fav; save('karaoke-library-v1', lib); renderHistory(); syncSong(b.id); });
        star.className = b.fav ? 'fav on' : 'fav';
      } else {
        mk('🎤 듣기 채점', '다른 곳에서 틀고 채점', function () { startListen({ id: null, title: b.title }); window.scrollTo(0, 0); });
      }
      book.appendChild(li);
    });
  }

  /* ---- select several rows and delete them ---- */
  var selectMode = false, selected = {};
  function checkbox(key) {
    var c = document.createElement('input');
    c.type = 'checkbox';
    c.className = 'sel';
    c.checked = !!selected[key];
    c.setAttribute('aria-label', '선택');
    c.addEventListener('click', function (e) { e.stopPropagation(); toggleSel(key, c.checked); });
    return c;
  }
  function selectable(li, key) {
    if (!selectMode) return;
    li.classList.add('selrow');
    li.setAttribute('data-key', key);
    if (selected[key]) li.classList.add('on');
    li.addEventListener('click', function (e) {
      if (e.target.tagName === 'INPUT') return;
      toggleSel(key, !selected[key]);
      var c = li.querySelector('input.sel'); if (c) c.checked = !!selected[key];
    });
  }
  function toggleSel(key, on) {
    if (on) selected[key] = true; else delete selected[key];
    document.querySelectorAll('.k-history li.selrow').forEach(function (li) {
      var c = li.querySelector('input.sel'); li.classList.toggle('on', !!(c && c.checked));
    });
    selUi();
  }
  function visibleKeys() {
    return Array.prototype.map.call(document.querySelectorAll((recView === 'recent' ? '#history' : '#songbook') + ' li.selrow'), function (li) {
      return li.getAttribute('data-key');
    });
  }
  function selUi() {
    var n = Object.keys(selected).length;
    $('sel-toggle').hidden = selectMode;
    $('sel-tools').hidden = !selectMode;
    $('sel-del').textContent = '선택 삭제' + (n ? ' (' + n + ')' : '');
    $('sel-del').disabled = !n;
    var keys = visibleKeys();
    $('sel-all').textContent = keys.length && keys.every(function (k) { return selected[k]; }) ? '전체 해제' : '전체 선택';
  }
  function setSelect(on) { selectMode = on; selected = {}; renderHistory(); selUi(); }
  $('sel-toggle').addEventListener('click', function () { setSelect(true); });
  $('sel-cancel').addEventListener('click', function () { setSelect(false); });
  $('sel-all').addEventListener('click', function () {
    var keys = visibleKeys(), all = keys.every(function (k) { return selected[k]; });
    keys.forEach(function (k) { if (all) delete selected[k]; else selected[k] = true; });
    renderHistory(); selUi();
  });
  $('sel-del').addEventListener('click', function () {
    var keys = Object.keys(selected);
    if (!keys.length) return;
    var songs = keys.filter(function (k) { return k[0] === 'S'; }).map(function (k) { return k.slice(1); });
    var scores = keys.filter(function (k) { return k[0] === 'L'; }).map(function (k) { return +k.slice(1); });
    var what = scores.length ? '점수 기록 ' + scores.length + '개' : '반주 ' + songs.length + '곡';
    var note = scores.length ? '' : '\n(점수 기록은 남습니다.)';
    var obj = what + (scores.length ? '를' : '을');
    if (!confirm(obj + ' 지울까요?' + note)) return;
    if (songs.length) removeSongs(songs);
    if (scores.length) removeScores(scores);
    status(obj + ' 지웠습니다.');
    setSelect(false);
  });

  function setRecView(v) {
    recView = v;
    selectMode = false; selected = {};
    $('rec-recent').setAttribute('aria-selected', v === 'recent');
    $('rec-songs').setAttribute('aria-selected', v === 'songs');
    renderHistory();
    selUi();
  }
  $('rec-recent').addEventListener('click', function () { setRecView('recent'); });
  $('rec-search').addEventListener('input', renderHistory);
  $('rec-sort').addEventListener('change', renderHistory);
  $('rec-songs').addEventListener('click', function () { setRecView('songs'); });

  function csvFile() {
    var q = function (v) { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var ymd = function (d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    var rows = [['날짜', '시간', '곡', '점수', '음정', '안정감', '참여', '성량', '음역', '링크']];
    log.forEach(function (h) {
      var r = h.r || {};
      rows.push([ymd(new Date(h.at)), hm(h.at), shortTitle(h.title), h.score, r.acc, r.stab, r.part, r.vol, r.range, h.id ? 'https://youtu.be/' + h.id : '']);
    });
    var csv = '\ufeff' + rows.map(function (r) { return r.map(q).join(','); }).join('\n');
    var name = '노래방-기록-' + ymd(new Date()).replace(/-/g, '') + '.csv';
    return new File([csv], name, { type: 'text/csv' });
  }
  function libFile() {
    var q = function (v) { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var rows = [['곡', '즐겨찾기', '부른 횟수', '최고 점수', '마지막', '링크', '원래 제목']];
    songBook().filter(function (b) { return b.id; }).sort(function (a, b) { return b.last - a.last; }).forEach(function (b) {
      var d = new Date(b.last);
      rows.push([shortTitle(b.title), b.fav ? '★' : '', b.n, b.n ? b.best : '', d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(), 'https://youtu.be/' + b.id, b.title]);
    });
    var csv = '\ufeff' + rows.map(function (r) { return r.map(q).join(','); }).join('\n');
    return new File([csv], '노래방-반주목록.csv', { type: 'text/csv' });
  }
  function download(f) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(f);
    a.download = f.name;
    document.body.appendChild(a); a.click(); a.remove();
  }
  $('export-btn').addEventListener('click', function () { download(csvFile()); setTimeout(function () { download(libFile()); }, 400); });

  /* Google Drive: the phone's share sheet has "Drive" (save to Drive) when the Drive app is installed. */
  $('drive-btn').addEventListener('click', function () {
    var files = [csvFile(), libFile()];
    if (navigator.canShare && navigator.canShare({ files: files })) {
      $('drive-hint').hidden = false;
      navigator.share({ files: files, title: '노래방 기록' }).catch(function (e) {
        if (e && e.name !== 'AbortError') { files.forEach(download); status('공유를 열지 못해 파일로 내려받았습니다. Drive 앱에서 올려 주세요.', true); }
      });
    } else {
      files.forEach(download);
      status('이 브라우저는 바로 공유가 안 돼서 파일로 내려받았습니다. drive.google.com에 올려 주세요.');
    }
  });

  /* ---- Drive auto-save: posts to the user's own Apps Script web app (drive-sync.gs) ---- */
  var syncUrl = load('karaoke-sync-url', '');
  var pending = load('karaoke-sync-pending', { scores: [], songs: {} });
  pending.remove = pending.remove || [];
  var flushing = false;

  function songRow(id, removed) {
    if (removed) return { id: id, removed: true };
    var b = songBook().filter(function (x) { return x.id === id; })[0];
    if (!b) return null;
    return { id: id, title: b.title, short: shortTitle(b.title), fav: b.fav, n: b.n, best: b.best, last: b.last };
  }
  function syncScore(rec) {
    if (!syncUrl) return;
    pending.scores.push(Object.assign({}, rec, { title: shortTitle(rec.title) }));
    if (rec.id) pending.songs[rec.id] = true;
    save('karaoke-sync-pending', pending);
    flush();
  }
  function syncSong(id, removed) {
    if (!syncUrl || !id) return;
    pending.songs[id] = removed ? 'removed' : true;
    save('karaoke-sync-pending', pending);
    clearTimeout(syncSong.t);
    syncSong.t = setTimeout(flush, 1500);              // batch quick changes
  }
  function syncRemoveScores(ats) {
    if (!syncUrl) return;
    pending.scores = pending.scores.filter(function (x) { return ats.indexOf(x.at) < 0; });
    pending.remove = pending.remove.concat(ats);
    save('karaoke-sync-pending', pending);
    flush();
  }
  function flush() {
    if (!syncUrl || flushing) return;
    var ids = Object.keys(pending.songs);
    if (!pending.scores.length && !ids.length && !pending.remove.length) return;
    var sendScores = pending.scores.slice(), sendRemove = pending.remove.slice();
    var songs = ids.map(function (id) { return songRow(id, pending.songs[id] === 'removed'); }).filter(Boolean);
    flushing = true;
    fetch(syncUrl, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                     body: JSON.stringify({ scores: sendScores, songs: songs, removeScores: sendRemove }) })
      .then(function () {
        pending.scores = pending.scores.slice(sendScores.length);
        pending.remove = pending.remove.slice(sendRemove.length);
        ids.forEach(function (id) { delete pending.songs[id]; });
        save('karaoke-sync-pending', pending);
        save('karaoke-sync-last', Date.now());
        syncUi();
      })
      .catch(function () { syncUi('지금은 보내지 못했습니다. 인터넷이 연결되면 다시 보냅니다.'); })
      .then(function () { flushing = false; });
  }
  function syncUi(msg) {
    var st = $('sync-state');
    st.textContent = syncUrl ? '켜짐' : '꺼짐';
    st.classList.toggle('on', !!syncUrl);
    var last = load('karaoke-sync-last', 0);
    var waiting = pending.scores.length + Object.keys(pending.songs).length + pending.remove.length;
    var box = $('sync-msg');
    box.textContent = msg || (syncUrl ? (last ? '마지막 저장 ' + day(last) + ' ' + hm(last) : '연결됨') + (waiting ? ' · 보낼 것 ' + waiting + '개' : '') : '');
    var sheet = load('karaoke-sync-sheet', '');
    if (syncUrl && sheet && !msg) {
      var a = document.createElement('a'); a.href = sheet; a.target = '_blank'; a.rel = 'noopener'; a.textContent = '노래방 기록 시트 열기';
      box.appendChild(document.createTextNode(' · ')); box.appendChild(a);
    }
    if (syncUrl && !$('sync-url').value) $('sync-url').value = syncUrl;
  }
  $('sync-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var u = $('sync-url').value.trim();
    if (u && !/^https:\/\/script\.google(usercontent)?\.com\/.+/.test(u)) { syncUi('script.google.com 으로 시작하는 웹 앱 URL을 넣어 주세요.'); return; }
    syncUrl = u;
    save('karaoke-sync-url', u);
    save('karaoke-sync-sheet', '');
    if (!u) { syncUi(); return; }
    // send everything once; the script skips scores it already has
    pending = { remove: [], scores: log.map(function (h) { return Object.assign({}, h, { title: shortTitle(h.title) }); }), songs: {} };
    songBook().forEach(function (b) { if (b.id) pending.songs[b.id] = true; });
    save('karaoke-sync-pending', pending);
    syncUi('연결하는 중…');
    fetch(u).then(function (r) { return r.json(); }).then(function (j) {
      if (j && j.url) save('karaoke-sync-sheet', j.url);
      syncUi();
    }).catch(function () {}).then(flush);
  });
  window.addEventListener('online', flush);
  syncUi();
  flush();

  /* ---- shared from the YouTube app (Web Share Target) ---- */
  function cleanTitle(t) {
    t = (t || '').trim();
    var m = /^Watch "(.+)" on YouTube$/i.exec(t) || /^YouTube에서 ['‘"“](.+)['’"”] 보기$/.exec(t) || /^["“'‘](.+)["”'’]$/.exec(t);
    if (m) t = m[1];
    if (/^https?:\/\//.test(t)) t = '';
    return t;
  }
  function handleShare() {
    var q = new URLSearchParams(location.search);
    if (!q.has('url') && !q.has('text') && !q.has('title')) return;
    var all = [q.get('url'), q.get('text'), q.get('title')].join(' ');
    var id = ytId((/https?:\/\/\S+/.exec(all) || [''])[0]) || ytId(all);
    var title = cleanTitle(q.get('title')) || cleanTitle((q.get('text') || '').replace(/https?:\/\/\S+/g, ''));
    history.replaceState(null, '', location.pathname);
    var song = { id: id, title: title };
    $('shared').hidden = false;
    $('shared-title').textContent = title || (id ? 'YouTube 영상 ' + id : '공유받은 곡');
    $('shared-here').hidden = !id;
    if (id && !title) {
      fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id))
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) { if (j && j.title) { song.title = j.title; $('shared-title').textContent = j.title; if (current === song) current.title = j.title; song.titled = true; libTouch(song); } })
        .catch(function () {});
    }
    var go = function () { $('shared').hidden = true; startListen(song); };
    $('shared-go').onclick = go;
    $('shared-here').onclick = function () { $('shared').hidden = true; song.titled = !!song.title; play(song); };
    // Start on its own when the mic is already allowed and audio may run without a tap.
    if (navigator.permissions && navigator.permissions.query) {
      navigator.permissions.query({ name: 'microphone' }).then(function (p) {
        if (p.state !== 'granted') return;
        audioCtx();
        setTimeout(function () { if (ac && ac.state === 'running') go(); }, 300);
      }).catch(function () {});
    }
  }

  /* ---- install as an app (puts 집 노래방 in the share menu) ---- */
  var installEvt = null;
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    installEvt = e;
    $('install-row').hidden = false;
  });
  $('install-btn').addEventListener('click', function () {
    if (!installEvt) return;
    installEvt.prompt();
    installEvt.userChoice.then(function () { installEvt = null; $('install-row').hidden = true; });
  });
  window.addEventListener('appinstalled', function () { $('install-row').hidden = true; });

  /* ---- sounds (through the same output as the video, so they reach the speakers) ---- */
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

  /* ================================================================ big screen */
  function setBig(on) {
    document.body.classList.toggle('big', on);
    var de = document.documentElement;
    if (on && de.requestFullscreen && !document.fullscreenElement) de.requestFullscreen().catch(function () {});
    if (!on && document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(function () {});
  }
  $('big-btn').addEventListener('click', function () { setBig(true); });
  $('stage-exit').addEventListener('click', function () { setBig(false); });
  document.addEventListener('fullscreenchange', function () { if (!document.fullscreenElement) document.body.classList.remove('big'); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setBig(false); });

  var wake = null;
  function keepAwake() {
    if (!('wakeLock' in navigator)) return;
    navigator.wakeLock.request('screen').then(function (l) { wake = l; }).catch(function () {});
  }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible' && wake) keepAwake(); });

  renderQueue();
  renderHistory();
  handleShare();

  /* ================================================================ tabs */
  function openTab(name) {
    var tab = name === 'songs' || name === 'recent' ? 'rec' : name;
    document.querySelectorAll('.k-tab').forEach(function (t) { t.hidden = t.getAttribute('data-tab') !== tab; });
    document.querySelectorAll('.k-nav button').forEach(function (b) {
      if (b.getAttribute('data-go') === name) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    if (tab === 'rec') { $('rec-title').textContent = name === 'songs' ? '⭐ 내 노래' : '🏆 점수 기록'; setRecView(name); }
    if (name === 'find' && !$('results').children.length) setTimeout(function () { $('find-q').focus(); }, 50);
    save('karaoke-tab', name);
  }
  document.querySelectorAll('.k-nav button').forEach(function (b) {
    b.addEventListener('click', function () { openTab(b.getAttribute('data-go')); window.scrollTo(0, 0); });
  });
  openTab(load('karaoke-tab', 'find'));

  /* ================================================================ now playing */
  function fmtTime(sec) { sec = Math.max(0, Math.floor(sec)); return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); }
  function updateNow() {
    var active = !!(current && !current.done);
    var lab = '지금 부르는 곡', title, sub;
    if (listenMode) {
      lab = listenCast ? '📺 YouTube 앱에서 재생 중' : '🎤 듣는 중';
      title = shortTitle(current.title || '');
      sub = fmtTime((performance.now() - listenT0) / 1000) + ' · 끝나면 자동으로 점수';
    } else if (active && !$('blocked').hidden) {
      lab = '⛔ 여기서 재생이 막힌 곡';
      title = shortTitle(current.title || current.id || '');
      sub = '아래 📺를 누르면 프로젝터 YouTube 앱에서 부를 수 있어요';
    } else if (active) {
      lab = linkOpen() ? '📽 프로젝터에서 재생 중' : '▶ 재생 중';
      title = shortTitle(current.title || current.id || '');
      sub = !micStream ? '🎤 위쪽 마이크를 켜야 채점돼요' : scoring ? '🎤 채점 중' : (linkOpen() && boardPaused) || (!linkOpen() && player && player.getPlayerState && player.getPlayerState() === 2) ? '일시정지' : '준비 중…';
    } else if (queue.length) {
      title = '다음 곡 · ' + shortTitle(queue[0].title || queue[0].id);
      sub = '⏭를 누르면 시작합니다';
    } else {
      title = '예약한 곡이 없어요';
      sub = '🔍 찾기에서 노래를 고르세요';
    }
    $('now-label').textContent = lab;
    $('now-title').textContent = title;
    $('now-sub').textContent = sub;
    $('finish-btn').disabled = !(active || listenMode);
    $('linked-pause').hidden = !active || listenMode;
    $('linked-pause').textContent = (linkOpen() ? boardPaused : player && player.getPlayerState && player.getPlayerState() === 2) ? '▶' : '⏸';
    $('linked-stop').hidden = !(active || listenMode);
    $('skip-btn').disabled = !queue.length;
    $('now').classList.toggle('on', active || listenMode);
    // the phone's video area only shows when it has something to show
    var stageNeeded = !$('score').hidden || !$('blocked').hidden || !$('listen').hidden || document.body.classList.contains('big') ||
      (active && !linkOpen() && !!player);
    $('stage').hidden = !stageNeeded;
    $('stage').classList.toggle('show-score', !$('score').hidden);
  }
  setInterval(updateNow, 400);
  updateNow();

  /* test hook: lets a page script read the scorer (not used by the page itself) */
  window.__karaoke = { finalScore: finalScore, live: live, state: function () { return S; }, current: function () { return current && current.id; } };
})();

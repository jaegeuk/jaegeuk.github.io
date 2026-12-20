/* TV Cast (/tv/) — WebRTC sender & LG webOS Smart TV receiver.
 * Strictly ES5-safe syntax for older LG webOS browsers (no let/const, arrow
 * functions, optional chaining, nullish coalescing, or template literals).
 * DOM updates use textContent / createElement only (no innerHTML).
 */
(function () {
  'use strict';

  /* ==================== CONSTANTS ==================== */
  var PEER_PREFIX = 'jk-tvcast-';
  /* Pinned peerjs@1.5.5 with verified SHA-384 SRI (update both URL and hash on upgrades). */
  var PEERJS_URLS = [
    'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js',
    'https://unpkg.com/peerjs@1.5.5/dist/peerjs.min.js'
  ];
  var PEERJS_SRI = 'sha384-x0YgkOr/3UOZP2CRDxGW9e0Q+2Qjyr3uJrm4xU32Y7ZCNAo7Cc7bjhrZMi/dwczu';
  var PEERJS_TIMEOUT_MS = 6000;

  var ICE_SERVERS = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' }
  ];

  var MAX_TRANSFER_BYTES = 250 * 1024 * 1024; /* 250 MiB */
  var READ_SLICE_BYTES = 1024 * 1024;         /* 1 MiB */
  var DEFAULT_CHUNK_BYTES = 16384;            /* 16 KiB (safe across older WebRTC) */
  var FAST_CHUNK_BYTES = 65536;               /* 64 KiB when SCTP allows */
  var BUFFER_HIGH_WATER = 2 * 1024 * 1024;
  var BUFFER_LOW_WATER = 512 * 1024;

  var QUALITY_PRESETS = {
    '1080': { w: 1920, h: 1080, bitrate: 6000000, fps: 30 },
    '720':  { w: 1280, h: 720,  bitrate: 3500000, fps: 30 },
    '480':  { w: 854,  h: 480,  bitrate: 1500000, fps: 30 }
  };

  var ALLOWED_RATES = [0.5, 0.75, 1, 1.25, 1.5, 2];
  var OSD_HIDE_MS = 4000;
  var STATS_INTERVAL_MS = 1500;
  var MAX_RECENT_LINKS = 10;
  var MAX_URL_LEN = 2048;

  /* TODO(security): 4-digit room codes on the public PeerJS broker favor quick
   * home-LAN pairing over strong authentication. The TV never auto-navigates to
   * received web links; the user must press OK on the remote to open them.
   */
  var STORAGE_KEYS = {
    lang: 'lang',
    tvRoom: 'tvcast_room',
    lastRoom: 'tvcast_last_room',
    phoneLinks: 'tvcast_recent_links',
    tvLinks: 'tvcast_tv_links'
  };

  /* ==================== I18N ==================== */
  var STRINGS = {
    en: {
      pageTitle: 'TV Cast · Jaegeuk Kim',
      pageTitleTv: 'TV Cast (TV) · Jaegeuk Kim',
      qrLabel: 'QR code to join room {code}',
      tvLoading: 'Preparing connection…',
      tvReady: 'Ready — scan QR or enter code',
      tvConnected: 'Connected to your device',
      tvReconnecting: 'Reconnecting to signaling…',
      tvError: 'Connection unavailable',
      tvCodeTaken: 'Previous room code was busy. Switched to {code}.',
      phoneLoading: 'Loading signaling…',
      phoneIdle: 'Not connected',
      phoneConnecting: 'Connecting to room {code}…',
      phoneConnected: 'Connected to TV ({code})',
      phoneError: 'Connection failed',
      phoneEnterCode: 'Enter the 4-digit room code shown on your TV.',
      phoneRoomNotFound: 'Room {code} was not found. Check that /tv/ is open on the TV.',
      phoneConnectTimeout: 'Could not reach room {code}. Check the code and Wi-Fi, then try again.',
      phoneDisconnected: 'Disconnected from TV.',
      peerLoadFail: 'Could not load PeerJS signaling library (jsDelivr and unpkg). Check your network or browser compatibility.',
      noWebRtc: 'This browser does not support WebRTC. Please update or use a newer browser.',
      soundEnable: 'Enable sound',
      soundReady: 'Sound ready',
      soundReadyToast: 'Sound enabled for this session.',
      unmuteTitle: 'Press [OK] to unmute',
      unmuteSub: 'Autoplay started muted on this TV browser.',
      unmutePlayTitle: 'Press [OK] to play with sound',
      unmutePlaySub: 'This TV browser paused autoplay until you confirm.',
      mutePhoneOff: 'Mute phone (TV audio only)',
      mutePhoneOn: 'Phone muted · TV audio only',
      nativeMuteWarn: 'The video player itself is muted, which also mutes the TV. Unmute the player and use "Mute phone" above.',
      castMirror: 'Start mirroring to TV',
      castTransfer: 'Send original MP4 to TV',
      needConnect: 'Connect to your TV first using the 4-digit room code.',
      needFile: 'Choose a video file first.',
      fileNotMp4: 'Original transfer supports MP4 (.mp4 / .m4v) files. Switch to Live mirror for this file.',
      fileTooBig: 'This file is over 250 MB ({size}). Switch to Live mirror instead.',
      fileChangedStopped: 'Previous cast stopped for the new file. Tap Start to cast again.',
      canvasFallback: 'Using Canvas compatibility mode (iOS Safari / no video.captureStream). Keep this tab open.',
      captureFailed: 'Could not capture this video for mirroring. Try Original MP4 transfer if it is under 250 MB.',
      transferWaiting: 'Waiting for TV to accept…',
      transferDone: 'Transfer complete — playback is synced with the TV.',
      transferCancelled: 'File transfer cancelled.',
      transferFailed: 'File transfer failed. Please try again.',
      transferProgress: '{pct}% · {done} / {total} · {speed}/s',
      screenNoAudio: 'No audio track was captured. To share sound, stop and pick a Chrome Tab with "Also share tab audio" checked.',
      screenCancelled: 'Screen sharing was cancelled.',
      screenFailed: 'Could not start screen sharing.',
      urlInvalid: 'Enter a valid http:// or https:// YouTube or video URL.',
      urlHlsHint: 'This browser may not play .m3u8 locally, so use the controls below to drive the TV (LG webOS plays HLS natively).',
      urlMixedHint: 'Playback failed. An http:// video URL may be blocked on an https:// page (mixed content).',
      urlPlayErr: 'Could not play this video URL in this browser.',
      ytLoadFail: 'Could not load the YouTube player. Check your connection.',
      ytEmbedErr: 'This YouTube video cannot be embedded here (code {code}). Open it directly in the browser instead.',
      linkInvalid: 'Enter a valid http:// or https:// web address.',
      linkSent: 'Sent to TV. Press OK on the TV remote to open it.',
      linkSavedOffline: 'Saved to recent links. Connect to your TV to send it.',
      pasteFailed: 'Clipboard access was blocked. Paste directly into the box.',
      resend: 'Send',
      remove: 'Remove',
      activeFileMirror: 'Mirroring: {name} ({q}p)',
      activeFileTransfer: 'Synced MP4: {name}',
      activeFileSending: 'Sending MP4: {name}',
      activeScreen: 'Sharing screen / tab ({q}p)',
      activeYoutube: 'Synced YouTube: {name}',
      activeUrl: 'Synced video: {name}',
      kindMirror: 'Live mirror',
      kindScreen: 'Screen / Tab',
      kindMp4: 'Original MP4',
      kindYoutube: 'YouTube',
      kindUrl: 'Video URL',
      play: 'Play',
      pause: 'Pause',
      mute: 'Mute',
      unmute: 'Unmute',
      toastPlay: 'Play',
      toastPause: 'Pause',
      toastSynced: 'Synced with TV',
      toastScreenNoSeek: 'Control playback in the shared PC tab',
      tvStopped: 'Playback closed on TV.',
      mediaErrGeneric: 'The TV browser could not decode or load this video.',
      mediaErrMixed: 'This http:// video URL may be blocked on an https:// page. Try an https:// link or open it directly.',
      netLan: 'LAN P2P',
      netDirect: 'Direct P2P',
      netRelay: 'Relay',
      screenTitle: 'Shared screen / tab'
    },
    ko: {
      pageTitle: 'TV 연결 · Jaegeuk Kim',
      pageTitleTv: 'TV 연결 (TV) · Jaegeuk Kim',
      qrLabel: '방 {code} 연결용 QR 코드',
      tvLoading: '연결 준비 중…',
      tvReady: '연결 대기 중 — QR 스캔 또는 코드 입력',
      tvConnected: '기기와 연결됨',
      tvReconnecting: '시그널링 서버에 다시 연결 중…',
      tvError: '연결할 수 없음',
      tvCodeTaken: '이전 방 코드가 사용 중이어서 {code}로 변경했습니다.',
      phoneLoading: '연결 모듈 불러오는 중…',
      phoneIdle: '연결 안 됨',
      phoneConnecting: '{code}번 방에 연결 중…',
      phoneConnected: 'TV 연결됨 ({code})',
      phoneError: '연결 실패',
      phoneEnterCode: 'TV 화면에 표시된 4자리 방 코드를 입력하세요.',
      phoneRoomNotFound: '{code}번 방을 찾을 수 없습니다. TV에서 /tv/가 열려 있는지 확인하세요.',
      phoneConnectTimeout: '{code}번 방에 응답이 없습니다. 방 코드와 Wi-Fi를 확인한 뒤 다시 시도하세요.',
      phoneDisconnected: 'TV와 연결이 끊어졌습니다.',
      peerLoadFail: 'PeerJS 시그널링 라이브러리를 불러오지 못했습니다(jsDelivr·unpkg). 네트워크나 브라우저 호환성을 확인하세요.',
      noWebRtc: '이 브라우저는 WebRTC를 지원하지 않습니다. 최신 브라우저를 이용해 주세요.',
      soundEnable: '소리 미리 허용',
      soundReady: '소리 허용됨',
      soundReadyToast: '소리가 허용되었습니다. 영상이 바로 소리 나게 재생됩니다.',
      unmuteTitle: '[확인] 눌러 소리 켜기',
      unmuteSub: 'TV 브라우저 자동재생 정책으로 음소거 상태로 시작했습니다.',
      unmutePlayTitle: '[확인] 눌러 재생 및 소리 켜기',
      unmutePlaySub: 'TV 브라우저가 자동재생을 멈췄습니다. 확인 버튼을 눌러 주세요.',
      mutePhoneOff: '폰 소리 끄기 (TV에서만 소리)',
      mutePhoneOn: '폰 소리 꺼짐 · TV에서만 소리',
      nativeMuteWarn: '플레이어 자체 음소거가 켜져 있어 TV 소리도 꺼집니다. 플레이어 음소거를 풀고 위 "폰 소리 끄기" 버튼을 쓰세요.',
      castMirror: 'TV로 미러링 시작',
      castTransfer: 'TV로 원본 MP4 전송',
      needConnect: '먼저 4자리 방 코드로 TV에 연결해 주세요.',
      needFile: '먼저 동영상 파일을 선택해 주세요.',
      fileNotMp4: '원본 전송은 MP4(.mp4 / .m4v) 파일만 지원합니다. 이 파일은 실시간 미러링을 이용해 주세요.',
      fileTooBig: '파일이 250MB를 넘습니다({size}). 실시간 미러링을 이용해 주세요.',
      fileChangedStopped: '새 파일을 선택해 이전 전송을 멈췄습니다. 다시 시작 버튼을 눌러 주세요.',
      canvasFallback: 'Canvas 호환 모드로 미러링 중입니다(iOS Safari 등). 이 화면을 켜 둔 채 재생하세요.',
      captureFailed: '이 동영상을 미러링할 수 없습니다. 250MB 이하 MP4라면 원본 전송을 시도해 보세요.',
      transferWaiting: 'TV 응답 대기 중…',
      transferDone: '전송 완료 — TV와 재생·일시정지·탐색이 동기화됩니다.',
      transferCancelled: '파일 전송이 취소되었습니다.',
      transferFailed: '파일 전송에 실패했습니다. 다시 시도해 주세요.',
      transferProgress: '{pct}% · {done} / {total} · {speed}/s',
      screenNoAudio: '오디오 트랙이 포함되지 않았습니다. 소리를 보내려면 중지 후 Chrome 탭을 고르고 "탭 오디오도 공유"를 체크하세요.',
      screenCancelled: '화면 공유가 취소되었습니다.',
      screenFailed: '화면 공유를 시작할 수 없습니다.',
      urlInvalid: '올바른 http:// 또는 https:// 유튜브·영상 URL을 입력하세요.',
      urlHlsHint: '이 브라우저는 .m3u8을 직접 재생하지 못할 수 있습니다. 아래 버튼으로 TV 재생을 제어하세요(LG webOS는 HLS를 기본 지원합니다).',
      urlMixedHint: '재생에 실패했습니다. https:// 페이지에서는 http:// 영상 주소가 차단될 수 있습니다.',
      urlPlayErr: '이 브라우저에서 해당 영상 URL을 재생할 수 없습니다.',
      ytLoadFail: '유튜브 플레이어를 불러오지 못했습니다. 네트워크를 확인하세요.',
      ytEmbedErr: '이 유튜브 영상은 외부 삽입 재생이 제한되어 있습니다(코드 {code}). 브라우저에서 직접 열어 주세요.',
      linkInvalid: '올바른 http:// 또는 https:// 웹 주소를 입력하세요.',
      linkSent: 'TV로 보냈습니다. TV 리모컨에서 확인 버튼을 누르면 바로 열립니다.',
      linkSavedOffline: '최근 링크에 저장했습니다. TV에 연결한 뒤 보내세요.',
      pasteFailed: '클립보드 읽기가 차단되었습니다. 입력창에 직접 붙여넣어 주세요.',
      resend: '보내기',
      remove: '삭제',
      activeFileMirror: '미러링 중: {name} ({q}p)',
      activeFileTransfer: '원본 MP4 동기화: {name}',
      activeFileSending: 'MP4 전송 중: {name}',
      activeScreen: '화면·탭 공유 중 ({q}p)',
      activeYoutube: '유튜브 동기화: {name}',
      activeUrl: '영상 URL 동기화: {name}',
      kindMirror: '실시간 미러링',
      kindScreen: '화면·탭',
      kindMp4: '원본 MP4',
      kindYoutube: '유튜브',
      kindUrl: '영상 URL',
      play: '재생',
      pause: '일시정지',
      mute: '음소거',
      unmute: '소리 켜기',
      toastPlay: '재생',
      toastPause: '일시정지',
      toastSynced: 'TV와 동기화했습니다',
      toastScreenNoSeek: '공유 중인 PC 탭에서 재생을 제어하세요',
      tvStopped: 'TV에서 재생 화면을 닫았습니다.',
      mediaErrGeneric: 'TV 브라우저에서 이 영상을 불러오거나 재생할 수 없습니다.',
      mediaErrMixed: 'https:// 페이지에서 http:// 영상 주소가 차단되었을 수 있습니다. https:// 주소를 쓰거나 직접 열어 보세요.',
      netLan: 'LAN P2P',
      netDirect: 'Direct P2P',
      netRelay: 'Relay',
      screenTitle: '공유 중인 화면 · 탭'
    }
  };

  /* ==================== PURE HELPERS (ES5, testable) ==================== */
  function isFiniteNum(n) {
    return typeof n === 'number' && isFinite(n);
  }

  function trimStr(s) {
    return String(s).replace(/^\s+|\s+$/g, '');
  }

  function sanitizeText(s, maxLen) {
    if (typeof s !== 'string') return '';
    var cleaned = s.replace(/[\x00-\x1f\x7f]/g, ' ');
    cleaned = trimStr(cleaned);
    if (cleaned.length > maxLen) cleaned = cleaned.slice(0, maxLen);
    return cleaned;
  }

  function parseQuery(search) {
    var out = {};
    if (!search) return out;
    var q = String(search);
    if (q.charAt(0) === '?') q = q.slice(1);
    if (!q) return out;
    var parts = q.split('&');
    for (var i = 0; i < parts.length; i++) {
      if (!parts[i]) continue;
      var eq = parts[i].indexOf('=');
      var k = eq >= 0 ? parts[i].slice(0, eq) : parts[i];
      var v = eq >= 0 ? parts[i].slice(eq + 1) : '';
      try {
        k = decodeURIComponent(k.replace(/\+/g, ' '));
        v = decodeURIComponent(v.replace(/\+/g, ' '));
      } catch (e) {
        continue;
      }
      if (k && !Object.prototype.hasOwnProperty.call(out, k)) {
        out[k] = v;
      }
    }
    return out;
  }

  function isValidRoomCode(code) {
    return typeof code === 'string' && /^\d{4}$/.test(code);
  }

  function isSmartTvUa(ua) {
    return /Web0S|webOS|NetCast|SMART-TV|SmartTV|LG Browser|LGE;|Tizen|BRAVIA|AFTT|AFTM|AFTB|AFTK|CrKey|AppleTV|Roku|Viera|HbbTV|Hisense|VIDAA|PlayStation|Xbox/i.test(ua || '');
  }

  function isMobileUa(ua, platform, maxTouchPoints) {
    if (/Android|iPhone|iPad|iPod|Mobile|BlackBerry|IEMobile|Opera Mini/i.test(ua || '')) {
      return true;
    }
    if (platform === 'MacIntel' && typeof maxTouchPoints === 'number' && maxTouchPoints > 1) {
      return true;
    }
    return false;
  }

  function isMp4File(name, mime) {
    var m = String(mime || '').toLowerCase();
    if (m === 'video/mp4' || m === 'video/x-m4v') return true;
    return /\.(mp4|m4v)$/i.test(String(name || ''));
  }

  function sanitizeHttpUrl(raw, allowBareHost) {
    if (typeof raw !== 'string') return null;
    var s = trimStr(raw);
    if (!s || s.length > MAX_URL_LEN) return null;
    if (/[\x00-\x1f\x7f\s]/.test(s)) return null;

    if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(s)) {
      if (!allowBareHost || s.indexOf('//') === 0) return null;
      if (!/^[^\s/?#]+\.[^\s/?#]+/.test(s)) return null;
      s = 'https://' + s;
    }
    if (!/^https?:\/\//i.test(s)) return null;

    var parsed = null;
    if (typeof URL === 'function') {
      try {
        parsed = new URL(s);
      } catch (e) {
        return null;
      }
    } else if (typeof document !== 'undefined') {
      var a = document.createElement('a');
      a.href = s;
      parsed = a;
    } else {
      return null;
    }

    var proto = String(parsed.protocol || '').toLowerCase();
    if (proto !== 'https:' && proto !== 'http:') return null;
    var host = String(parsed.hostname || '').toLowerCase();
    if (!host) return null;

    return {
      href: parsed.href,
      protocol: proto,
      host: host,
      pathname: parsed.pathname || '/',
      search: parsed.search || ''
    };
  }

  function parseTimeParam(val) {
    if (!val) return 0;
    var s = trimStr(val).toLowerCase();
    if (/^\d+$/.test(s)) {
      return Math.min(86400, parseInt(s, 10));
    }
    var m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(s);
    if (!m || (!m[1] && !m[2] && !m[3])) return 0;
    var sec = (m[1] ? parseInt(m[1], 10) * 3600 : 0) +
      (m[2] ? parseInt(m[2], 10) * 60 : 0) +
      (m[3] ? parseInt(m[3], 10) : 0);
    return Math.min(86400, sec);
  }

  function parseYouTubeUrl(urlInfo) {
    if (!urlInfo || !urlInfo.host) return null;
    var host = urlInfo.host.toLowerCase();
    var path = urlInfo.pathname || '';
    var q = parseQuery(urlInfo.search || '');
    var id = '';

    if (host === 'youtu.be' || host === 'www.youtu.be') {
      var seg = path.replace(/^\/+/, '').split('/')[0];
      id = seg || '';
    } else if (
      host === 'youtube.com' ||
      host === 'www.youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'music.youtube.com' ||
      host === 'youtube-nocookie.com' ||
      host === 'www.youtube-nocookie.com'
    ) {
      if (q.v) {
        id = q.v;
      } else {
        var m = /^\/(?:embed|shorts|live|v)\/([^/?#]+)/.exec(path);
        if (m) id = m[1];
      }
    } else {
      return null;
    }

    if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return null;
    var start = parseTimeParam(q.t || q.start || '');
    return { id: id, start: start };
  }

  function isHlsUrl(urlInfo) {
    return !!(urlInfo && /\.m3u8$/i.test(urlInfo.pathname || ''));
  }

  function computeScaledSize(srcW, srcH, maxW, maxH) {
    var w = srcW > 0 ? srcW : maxW;
    var h = srcH > 0 ? srcH : maxH;
    var scale = Math.min(1, maxW / w, maxH / h);
    if (h > w) {
      /* Portrait video: fit short edge to maxH and long edge to maxW. */
      scale = Math.min(1, maxH / w, maxW / h);
    }
    var outW = Math.max(2, Math.round(w * scale));
    var outH = Math.max(2, Math.round(h * scale));
    if (outW % 2 !== 0) outW -= 1;
    if (outH % 2 !== 0) outH -= 1;
    return { w: Math.max(2, outW), h: Math.max(2, outH), scaleDown: Math.max(1, 1 / scale) };
  }

  /* Reorder m=video payload types so H.264 (preferring Constrained Baseline +
   * packetization-mode=1) and its RTX payloads come first, keeping other codecs
   * as fallback so negotiation still succeeds when H.264 is unavailable.
   */
  function preferH264Sdp(sdp) {
    if (typeof sdp !== 'string' || !sdp) return sdp;
    var eol = sdp.indexOf('\r\n') >= 0 ? '\r\n' : '\n';
    var lines = sdp.split(/\r\n|\n/);
    var mIdx = -1;
    var endIdx = lines.length;
    var i;
    for (i = 0; i < lines.length; i++) {
      if (lines[i].indexOf('m=video ') === 0 && mIdx < 0) {
        mIdx = i;
      } else if (mIdx >= 0 && lines[i].indexOf('m=') === 0) {
        endIdx = i;
        break;
      }
    }
    if (mIdx < 0) return sdp;

    var h264Pts = [];
    var rtxPts = {};
    var fmtp = {};
    var rtxByApt = {};
    for (i = mIdx + 1; i < endIdx; i++) {
      var line = lines[i];
      var rm = /^a=rtpmap:(\d+)\s+([^/\s]+)\//i.exec(line);
      if (rm) {
        var codec = rm[2].toUpperCase();
        if (codec === 'H264') h264Pts.push(rm[1]);
        else if (codec === 'RTX') rtxPts[rm[1]] = true;
        continue;
      }
      var fm = /^a=fmtp:(\d+)\s+(.*)$/i.exec(line);
      if (fm) {
        fmtp[fm[1]] = fm[2];
      }
    }
    if (!h264Pts.length) return sdp;

    for (var pt in rtxPts) {
      if (Object.prototype.hasOwnProperty.call(rtxPts, pt) && fmtp[pt]) {
        var am = /(?:^|;|\s)apt=(\d+)/i.exec(fmtp[pt]);
        if (am) {
          if (!rtxByApt[am[1]]) rtxByApt[am[1]] = [];
          rtxByApt[am[1]].push(pt);
        }
      }
    }

    function scoreH264(p) {
      var f = (fmtp[p] || '').toLowerCase();
      var score = 0;
      if (f.indexOf('profile-level-id=42e0') >= 0) score += 40;
      else if (f.indexOf('profile-level-id=4200') >= 0) score += 30;
      else if (f.indexOf('profile-level-id=4d00') >= 0) score += 20;
      else if (f.indexOf('profile-level-id=6400') >= 0) score += 10;
      if (f.indexOf('packetization-mode=1') >= 0) score += 5;
      return score;
    }

    h264Pts.sort(function (a, b) {
      return scoreH264(b) - scoreH264(a);
    });

    var mParts = lines[mIdx].split(' ');
    if (mParts.length <= 3) return sdp;
    var header = mParts.slice(0, 3);
    var origPts = mParts.slice(3);
    var inOrig = {};
    for (i = 0; i < origPts.length; i++) inOrig[origPts[i]] = true;

    var ordered = [];
    var seen = {};
    function pushPt(p) {
      if (inOrig[p] && !seen[p]) {
        seen[p] = true;
        ordered.push(p);
      }
    }

    for (i = 0; i < h264Pts.length; i++) {
      var hp = h264Pts[i];
      pushPt(hp);
      var rtxList = rtxByApt[hp];
      if (rtxList) {
        for (var j = 0; j < rtxList.length; j++) pushPt(rtxList[j]);
      }
    }
    for (i = 0; i < origPts.length; i++) pushPt(origPts[i]);

    lines[mIdx] = header.concat(ordered).join(' ');
    return lines.join(eol);
  }

  function isPrivateIp(addr) {
    if (typeof addr !== 'string' || !addr) return false;
    var a = addr.toLowerCase();
    if (/\.local$/.test(a)) return true;
    if (a === '::1' || a.indexOf('fe80:') === 0 || a.indexOf('fc') === 0 || a.indexOf('fd') === 0) {
      if (a.indexOf(':') >= 0) return true;
    }
    var m = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(a);
    if (!m) return false;
    var o1 = parseInt(m[1], 10);
    var o2 = parseInt(m[2], 10);
    if (o1 === 10 || o1 === 127) return true;
    if (o1 === 192 && o2 === 168) return true;
    if (o1 === 169 && o2 === 254) return true;
    if (o1 === 172 && o2 >= 16 && o2 <= 31) return true;
    return false;
  }

  function classifyCandidatePair(localCand, remoteCand) {
    var lt = localCand ? String(localCand.candidateType || '') : '';
    var rt = remoteCand ? String(remoteCand.candidateType || '') : '';
    if (lt === 'relay' || rt === 'relay') {
      return { kind: 'relay', isLan: false };
    }
    var la = localCand ? (localCand.address || localCand.ip || '') : '';
    var ra = remoteCand ? (remoteCand.address || remoteCand.ip || '') : '';
    if ((lt === 'host' && rt === 'host') ||
        (isPrivateIp(la) && isPrivateIp(ra)) ||
        (lt === 'host' && isPrivateIp(ra)) ||
        (rt === 'host' && isPrivateIp(la))) {
      return { kind: 'lan', isLan: true };
    }
    if (lt || rt) {
      return { kind: 'direct', isLan: false };
    }
    return null;
  }

  function formatBytes(bytes) {
    if (!isFiniteNum(bytes) || bytes < 0) return '0 B';
    if (bytes < 1024) return Math.round(bytes) + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    if (bytes < 1024 * 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    return (bytes / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
  }

  function formatBitrate(bps) {
    if (!isFiniteNum(bps) || bps <= 0) return '';
    if (bps >= 1000000) return (bps / 1000000).toFixed(1) + ' Mbps';
    return Math.round(bps / 1000) + ' kbps';
  }

  function formatTime(sec) {
    if (!isFiniteNum(sec) || sec < 0) return '0:00';
    var s = Math.floor(sec);
    var h = Math.floor(s / 3600);
    var m = Math.floor((s % 3600) / 60);
    var r = s % 60;
    var rs = r < 10 ? '0' + r : String(r);
    if (h > 0) {
      var ms = m < 10 ? '0' + m : String(m);
      return h + ':' + ms + ':' + rs;
    }
    return m + ':' + rs;
  }

  function normalizeRate(r) {
    var num = parseFloat(r);
    if (!isFiniteNum(num)) return 1;
    for (var i = 0; i < ALLOWED_RATES.length; i++) {
      if (Math.abs(ALLOWED_RATES[i] - num) < 0.01) return ALLOWED_RATES[i];
    }
    if (num >= 0.25 && num <= 2) return num;
    return 1;
  }

  /* Allow Node unit tests of pure helpers without a browser DOM. */
  if (typeof module !== 'undefined' && module.exports && (typeof window === 'undefined' || !window.document)) {
    module.exports = {
      parseQuery: parseQuery,
      isValidRoomCode: isValidRoomCode,
      isSmartTvUa: isSmartTvUa,
      isMobileUa: isMobileUa,
      isMp4File: isMp4File,
      sanitizeHttpUrl: sanitizeHttpUrl,
      parseYouTubeUrl: parseYouTubeUrl,
      isHlsUrl: isHlsUrl,
      computeScaledSize: computeScaledSize,
      preferH264Sdp: preferH264Sdp,
      isPrivateIp: isPrivateIp,
      classifyCandidatePair: classifyCandidatePair,
      formatBytes: formatBytes,
      formatBitrate: formatBitrate,
      formatTime: formatTime,
      normalizeRate: normalizeRate
    };
    return;
  }

  /* ==================== BROWSER UTILITIES ==================== */
  var doc = document;
  var root = doc.documentElement;
  var body = doc.body;

  function byId(id) { return doc.getElementById(id); }

  function toArray(list) {
    return Array.prototype.slice.call(list || []);
  }

  function clearNode(node) {
    if (!node) return;
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function handlePromise(p, onOk, onErr) {
    if (p && typeof p.then === 'function') {
      p.then(
        function (v) { if (onOk) onOk(v); },
        function (e) { if (onErr) onErr(e); }
      );
      return true;
    }
    return false;
  }

  function storageGet(key) {
    try { return window.localStorage.getItem(key); } catch (e) { return null; }
  }

  function storageSet(key, val) {
    try { window.localStorage.setItem(key, val); } catch (e) { /* private mode */ }
  }

  function storageRemove(key) {
    try { window.localStorage.removeItem(key); } catch (e) { /* private mode */ }
  }

  function generateRoomCode() {
    var cryptoObj = window.crypto || window.msCrypto;
    if (cryptoObj && typeof cryptoObj.getRandomValues === 'function' && typeof Uint32Array === 'function') {
      var buf = new Uint32Array(1);
      var limit = Math.floor(0x100000000 / 9000) * 9000;
      var tries = 0;
      do {
        cryptoObj.getRandomValues(buf);
        tries++;
      } while (buf[0] >= limit && tries < 8);
      return String(1000 + (buf[0] % 9000));
    }
    return String(1000 + Math.floor(Math.random() * 9000));
  }

  function generateId() {
    var cryptoObj = window.crypto || window.msCrypto;
    if (cryptoObj && typeof cryptoObj.getRandomValues === 'function' && typeof Uint32Array === 'function') {
      var buf = new Uint32Array(2);
      cryptoObj.getRandomValues(buf);
      return buf[0].toString(36) + '-' + buf[1].toString(36);
    }
    return Date.now().toString(36) + '-' + Math.floor(Math.random() * 1e9).toString(36);
  }

  function hasWebRtc() {
    return !!(window.RTCPeerConnection || window.webkitRTCPeerConnection || window.mozRTCPeerConnection);
  }

  function getBaseTvUrl() {
    var origin = window.location.origin;
    if (!origin) {
      origin = window.location.protocol + '//' + window.location.host;
    }
    var path = window.location.pathname || '/tv/';
    path = path.replace(/index\.html$/i, '');
    if (path.charAt(path.length - 1) !== '/') path += '/';
    return origin + path;
  }

  function getShortTvUrl() {
    var path = (window.location.pathname || '/tv/').replace(/index\.html$/i, '');
    if (path.charAt(path.length - 1) !== '/') path += '/';
    return window.location.host + path;
  }

  function safeFocus(node) {
    if (!node || typeof node.focus !== 'function') return;
    try { node.focus({ preventScroll: true }); } catch (e) {
      try { node.focus(); } catch (e2) { /* ignore */ }
    }
  }

  /* ==================== DOM REFERENCES ==================== */
  var el = {
    modeBtnTv: byId('mode-btn-tv'),
    modeBtnPhone: byId('mode-btn-phone'),
    globalBanner: byId('global-banner'),
    globalBannerText: byId('global-banner-text'),
    globalRetryBtn: byId('global-retry-btn'),
    globalDismissBtn: byId('global-dismiss-btn'),

    viewTv: byId('view-tv'),
    tvQr: byId('tv-qr'),
    tvPairUrl: byId('tv-pair-url'),
    tvShortUrlEn: byId('tv-short-url-en'),
    tvShortUrlKo: byId('tv-short-url-ko'),
    tvStatusBadge: byId('tv-status-badge'),
    tvStatusText: byId('tv-status-text'),
    tvRoomCode: byId('tv-room-code'),
    tvConnectedStrip: byId('tv-connected-strip'),
    tvLobbyNet: byId('tv-lobby-net'),
    tvDisconnectBtn: byId('tv-disconnect-btn'),
    tvUnlockAudioBtn: byId('tv-unlock-audio-btn'),
    tvUnlockAudioLabel: byId('tv-unlock-audio-label'),
    tvNewCodeBtn: byId('tv-new-code-btn'),
    tvFullscreenBtn: byId('tv-fullscreen-btn'),
    tvTransferCard: byId('tv-transfer-card'),
    tvTransferName: byId('tv-transfer-name'),
    tvTransferBar: byId('tv-transfer-bar'),
    tvTransferFill: byId('tv-transfer-fill'),
    tvTransferMeta: byId('tv-transfer-meta'),
    tvTransferCancelBtn: byId('tv-transfer-cancel-btn'),
    tvRecentSection: byId('tv-recent-section'),
    tvRecentClearBtn: byId('tv-recent-clear-btn'),
    tvRecentList: byId('tv-recent-list'),

    tvStage: byId('tv-stage'),
    tvVideo: byId('tv-video'),
    tvYtWrap: byId('tv-yt-wrap'),
    tvOsd: byId('tv-osd'),
    tvOsdToast: byId('tv-osd-toast'),
    tvOsdKind: byId('tv-osd-kind'),
    tvOsdTitle: byId('tv-osd-title'),
    tvStatRes: byId('tv-stat-res'),
    tvStatFps: byId('tv-stat-fps'),
    tvStatBitrate: byId('tv-stat-bitrate'),
    tvStatNet: byId('tv-stat-net'),
    tvOsdProgressWrap: byId('tv-osd-progress-wrap'),
    tvOsdProgressFill: byId('tv-osd-progress-fill'),
    tvOsdTime: byId('tv-osd-time'),
    tvCtlRew: byId('tv-ctl-rew'),
    tvCtlPlay: byId('tv-ctl-play'),
    tvCtlPlayLabel: byId('tv-ctl-play-label'),
    tvCtlFf: byId('tv-ctl-ff'),
    tvCtlMute: byId('tv-ctl-mute'),
    tvCtlMuteLabel: byId('tv-ctl-mute-label'),
    tvCtlFs: byId('tv-ctl-fs'),
    tvCtlClose: byId('tv-ctl-close'),
    tvUnmuteOverlay: byId('tv-unmute-overlay'),
    tvUnmuteBtn: byId('tv-unmute-btn'),
    tvUnmuteLabel: byId('tv-unmute-label'),
    tvUnmuteSub: byId('tv-unmute-sub'),
    tvMediaError: byId('tv-media-error'),
    tvMediaErrorText: byId('tv-media-error-text'),
    tvMediaErrorOpen: byId('tv-media-error-open'),
    tvMediaErrorClose: byId('tv-media-error-close'),

    tvLinkOverlay: byId('tv-link-overlay'),
    tvLinkHost: byId('tv-link-host'),
    tvLinkTitle: byId('tv-link-title'),
    tvLinkUrl: byId('tv-link-url'),
    tvLinkOpen: byId('tv-link-open'),
    tvLinkNewtab: byId('tv-link-newtab'),
    tvLinkDismiss: byId('tv-link-dismiss'),

    viewPhone: byId('view-phone'),
    phoneStatusBadge: byId('phone-status-badge'),
    phoneStatusText: byId('phone-status-text'),
    phoneNetTag: byId('phone-net-tag'),
    phonePairForm: byId('phone-pair-form'),
    phoneRoomInput: byId('phone-room-input'),
    phoneConnectBtn: byId('phone-connect-btn'),
    phoneDisconnectBtn: byId('phone-disconnect-btn'),
    phonePairHint: byId('phone-pair-hint'),
    phoneActiveBar: byId('phone-active-bar'),
    phoneActiveText: byId('phone-active-text'),
    phoneStopAllBtn: byId('phone-stop-all-btn'),

    fileDrop: byId('file-drop'),
    fileInput: byId('file-input'),
    fileMeta: byId('file-meta'),
    fileMetaName: byId('file-meta-name'),
    fileMetaInfo: byId('file-meta-info'),
    filePreviewWrap: byId('file-preview-wrap'),
    senderFileVideo: byId('sender-file-video'),
    fileModeMirror: byId('file-mode-mirror'),
    fileModeTransfer: byId('file-mode-transfer'),
    fileMirrorOpts: byId('file-mirror-opts'),
    fileTransferOpts: byId('file-transfer-opts'),
    fileQualityGroup: byId('file-quality-group'),
    fileCaptureNote: byId('file-capture-note'),
    fileTransferWarn: byId('file-transfer-warn'),
    fileTransferProgress: byId('file-transfer-progress'),
    fileTransferBar: byId('file-transfer-bar'),
    fileTransferFill: byId('file-transfer-fill'),
    fileTransferMeta: byId('file-transfer-meta'),
    fileTransferCancelBtn: byId('file-transfer-cancel-btn'),
    phoneMuteBtn: byId('phone-mute-btn'),
    phoneMuteLabel: byId('phone-mute-label'),
    phoneMuteHint: byId('phone-mute-hint'),
    fileCastBtn: byId('file-cast-btn'),
    fileCastLabel: byId('file-cast-label'),
    fileSyncBtn: byId('file-sync-btn'),
    fileStopBtn: byId('file-stop-btn'),

    screenSupported: byId('screen-supported'),
    screenUnsupported: byId('screen-unsupported'),
    screenQualityGroup: byId('screen-quality-group'),
    screenAudioChk: byId('screen-audio-chk'),
    screenAudioWarn: byId('screen-audio-warn'),
    screenStartBtn: byId('screen-start-btn'),
    screenStopBtn: byId('screen-stop-btn'),
    screenPreviewWrap: byId('screen-preview-wrap'),
    senderScreenVideo: byId('sender-screen-video'),

    urlForm: byId('url-form'),
    urlInput: byId('url-input'),
    urlOpenBtn: byId('url-open-btn'),
    urlStopBtn: byId('url-stop-btn'),
    urlNote: byId('url-note'),
    urlPlayerWrap: byId('url-player-wrap'),
    senderUrlVideo: byId('sender-url-video'),
    senderYtWrap: byId('sender-yt-wrap'),
    urlCtlRew: byId('url-ctl-rew'),
    urlCtlPlay: byId('url-ctl-play'),
    urlCtlFf: byId('url-ctl-ff'),
    urlRateSelect: byId('url-rate-select'),
    urlMuteBtn: byId('url-mute-btn'),
    urlSyncBtn: byId('url-sync-btn'),

    linkForm: byId('link-form'),
    linkUrlInput: byId('link-url-input'),
    linkPasteBtn: byId('link-paste-btn'),
    linkTitleInput: byId('link-title-input'),
    linkSendBtn: byId('link-send-btn'),
    linkFeedback: byId('link-feedback'),
    linkRecentWrap: byId('link-recent-wrap'),
    linkRecentClearBtn: byId('link-recent-clear-btn'),
    linkRecentList: byId('link-recent-list'),

    phoneToast: byId('phone-toast')
  };

  /* ==================== STATE ==================== */
  var query = parseQuery(window.location.search);
  var lang = storageGet(STORAGE_KEYS.lang) ||
    ((navigator.language || '').toLowerCase().indexOf('ko') === 0 ? 'ko' : 'en');
  if (lang !== 'ko') lang = 'en';

  var mode = 'phone'; /* 'tv' | 'phone' */
  var peerJsLoading = false;
  var peerJsCallbacks = [];
  var peer = null;
  var ctrlConn = null;
  var peerReconnectTimer = null;
  var peerReconnectAttempts = 0;

  /* Status state (stored as key+vars so language toggle re-renders). */
  var tvStatus = { state: 'loading', key: 'tvLoading', vars: null };
  var phoneStatus = { state: 'idle', key: 'phoneIdle', vars: null };
  var bannerRetryFn = null;
  var bannerState = null;

  /* TV state */
  var tvRoomCode = '';
  var tvIdRetryCount = 0;
  var tvAudioUnlocked = false;
  var tvUnlockCtx = null;
  var tvIncomingCall = null;
  var tvStageKind = ''; /* '' | 'file-mirror' | 'screen' | 'file-transfer' | 'url' | 'youtube' */
  var tvStageTitle = '';
  var tvStageUrl = '';
  var tvBlobUrl = '';
  var tvUnmuteMode = ''; /* '' | 'unmute' | 'play' */
  var tvMirrorPaused = false;
  var tvMirrorTime = 0;
  var tvMirrorDuration = 0;
  var tvOsdTimer = null;
  var tvOsdToastTimer = null;
  var tvIncomingTransfer = null;
  var tvIncomingFileConn = null;
  var tvYtPlayer = null;
  var tvYtReady = false;
  var tvYtPending = null;
  var tvYtLastTime = 0;
  var tvYtPollTimer = null;
  var tvSuppressSyncUntil = 0;

  /* Sender state */
  var phoneTargetRoom = '';
  var phoneAutoConnectRoom = '';
  var phoneConnectTimer = null;
  var activePane = 'file';
  var activeCast = ''; /* '' | 'file-mirror' | 'file-sending' | 'file-transfer' | 'screen' | 'url' | 'youtube' */
  var activeCastLabelVars = null;
  var castToken = 0;
  var outgoingCall = null;
  var outgoingStream = null;
  var screenStream = null;

  /* File sender state */
  var selectedFile = null;
  var selectedFileUrl = '';
  var fileDeliveryMode = 'mirror'; /* 'mirror' | 'transfer' */
  var fileQuality = '720';
  var screenQuality = '1080';
  var phoneMuted = false;
  var fileAudioCtx = null;
  var fileAudioSource = null;
  var fileLocalGain = null;
  var fileAudioDest = null; /* Recreated on EVERY cast to prevent audio loss on file reselect. */
  var canvasFallback = null; /* { canvas, ctx, rafId, lastDraw, stream, stop } */
  var outgoingTransfer = null;
  var senderSuppressSyncUntil = 0;

  /* URL sender state */
  var senderUrlKind = ''; /* '' | 'url' | 'youtube' */
  var senderUrlHref = '';
  var senderUrlMuted = false;
  var senderYtPlayer = null;
  var senderYtReady = false;
  var senderYtPending = null;
  var senderYtLastTime = 0;
  var senderYtPollTimer = null;

  /* YouTube IFrame API loader state */
  var ytApiLoading = false;
  var ytApiCallbacks = [];

  /* Stats & Wake Lock */
  var statsTimer = null;
  var prevStats = null;
  var wakeLockSentinel = null;
  var wakeLockWanted = false;
  var phoneToastTimer = null;

  /* ==================== I18N HELPERS ==================== */
  function t(key, vars) {
    var dict = STRINGS[lang] || STRINGS.en;
    var s = dict[key] || STRINGS.en[key] || key;
    if (vars) {
      for (var k in vars) {
        if (Object.prototype.hasOwnProperty.call(vars, k)) {
          s = s.split('{' + k + '}').join(String(vars[k]));
        }
      }
    }
    return s;
  }

  function applyLang(nextLang) {
    lang = nextLang === 'ko' ? 'ko' : 'en';
    root.setAttribute('lang', lang);
    root.setAttribute('data-lang', lang);
    var btns = toArray(doc.querySelectorAll('.tv-lang button'));
    for (var i = 0; i < btns.length; i++) {
      btns[i].setAttribute('aria-pressed', btns[i].getAttribute('data-lang') === lang ? 'true' : 'false');
    }
    var phNodes = toArray(doc.querySelectorAll('[data-ph-en]'));
    for (i = 0; i < phNodes.length; i++) {
      phNodes[i].setAttribute('placeholder', phNodes[i].getAttribute(lang === 'ko' ? 'data-ph-ko' : 'data-ph-en') || '');
    }
    doc.title = t(mode === 'tv' ? 'pageTitleTv' : 'pageTitle');
    renderTvStatus();
    renderPhoneStatus();
    renderBanner();
    renderTvUnlockBtn();
    renderPhoneMuteBtn();
    renderFileCastUi();
    renderActiveBar();
    renderTvOsdLabels();
    renderTvUnmuteText();
    renderPhoneRecentLinks();
    renderTvRecentLinks();
    if (mode === 'tv' && tvRoomCode) {
      var svg = el.tvQr.querySelector('svg');
      if (svg) svg.setAttribute('aria-label', t('qrLabel', { code: tvRoomCode }));
    }
  }

  /* ==================== UI FEEDBACK ==================== */
  function showBanner(key, vars, isError, retryFn) {
    bannerState = { key: key, vars: vars || null, isError: !!isError };
    bannerRetryFn = retryFn || null;
    renderBanner();
  }

  function hideBanner() {
    bannerState = null;
    bannerRetryFn = null;
    el.globalBanner.hidden = true;
  }

  function renderBanner() {
    if (!bannerState) {
      el.globalBanner.hidden = true;
      return;
    }
    el.globalBannerText.textContent = t(bannerState.key, bannerState.vars);
    el.globalBanner.className = 'tv-banner' + (bannerState.isError ? ' is-error' : '');
    el.globalRetryBtn.hidden = !bannerRetryFn;
    el.globalBanner.hidden = false;
  }

  function showPhoneToast(msg) {
    if (!msg) return;
    el.phoneToast.textContent = msg;
    el.phoneToast.hidden = false;
    if (phoneToastTimer) clearTimeout(phoneToastTimer);
    phoneToastTimer = setTimeout(function () {
      el.phoneToast.hidden = true;
    }, 2800);
  }

  function showTvToast(msg) {
    if (!msg) return;
    el.tvOsdToast.textContent = msg;
    el.tvOsdToast.hidden = false;
    if (tvOsdToastTimer) clearTimeout(tvOsdToastTimer);
    tvOsdToastTimer = setTimeout(function () {
      el.tvOsdToast.hidden = true;
    }, 1100);
  }

  function setNotice(node, text, tone) {
    if (!node) return;
    if (!text) {
      node.hidden = true;
      node.textContent = '';
      return;
    }
    node.textContent = text;
    node.className = 'notice-line' + (tone ? ' is-' + tone : '');
    node.hidden = false;
  }

  function setTvStatus(state, key, vars) {
    tvStatus = { state: state, key: key, vars: vars || null };
    renderTvStatus();
  }

  function renderTvStatus() {
    el.tvStatusBadge.setAttribute('data-state', tvStatus.state);
    el.tvStatusText.textContent = t(tvStatus.key, tvStatus.vars);
  }

  function setPhoneStatus(state, key, vars) {
    phoneStatus = { state: state, key: key, vars: vars || null };
    renderPhoneStatus();
  }

  function renderPhoneStatus() {
    el.phoneStatusBadge.setAttribute('data-state', phoneStatus.state);
    el.phoneStatusText.textContent = t(phoneStatus.key, phoneStatus.vars);
  }

  function setPhoneHint(msg) {
    if (!msg) {
      el.phonePairHint.hidden = true;
      el.phonePairHint.textContent = '';
    } else {
      el.phonePairHint.textContent = msg;
      el.phonePairHint.hidden = false;
    }
  }

  function isConnected() {
    return !!(ctrlConn && ctrlConn.open);
  }

  function sendCtrl(msg) {
    if (!isConnected()) return false;
    try {
      ctrlConn.send(msg);
      return true;
    } catch (e) {
      return false;
    }
  }

  /* ==================== WAKE LOCK ==================== */
  function updateWakeLock(want) {
    wakeLockWanted = !!want;
    if (!wakeLockWanted) {
      if (wakeLockSentinel) {
        var s = wakeLockSentinel;
        wakeLockSentinel = null;
        try { handlePromise(s.release()); } catch (e) { /* ignore */ }
      }
      return;
    }
    if (wakeLockSentinel || doc.visibilityState !== 'visible') return;
    if (navigator.wakeLock && typeof navigator.wakeLock.request === 'function') {
      try {
        handlePromise(
          navigator.wakeLock.request('screen'),
          function (sentinel) {
            if (!wakeLockWanted) {
              try { handlePromise(sentinel.release()); } catch (e) { /* ignore */ }
              return;
            }
            wakeLockSentinel = sentinel;
            sentinel.addEventListener('release', function () {
              if (wakeLockSentinel === sentinel) wakeLockSentinel = null;
            });
          },
          function () { /* permission/battery saver; ignore */ }
        );
      } catch (e) { /* ignore */ }
    }
  }

  /* ==================== FULLSCREEN ==================== */
  function isFullscreen() {
    return !!(doc.fullscreenElement || doc.webkitFullscreenElement || doc.mozFullScreenElement);
  }

  function toggleFullscreen(target) {
    var node = target || doc.documentElement;
    try {
      if (isFullscreen()) {
        if (doc.exitFullscreen) handlePromise(doc.exitFullscreen());
        else if (doc.webkitExitFullscreen) doc.webkitExitFullscreen();
        else if (doc.mozCancelFullScreen) doc.mozCancelFullScreen();
      } else {
        if (node.requestFullscreen) handlePromise(node.requestFullscreen());
        else if (node.webkitRequestFullscreen) node.webkitRequestFullscreen();
        else if (node.mozRequestFullScreen) node.mozRequestFullScreen();
      }
    } catch (e) { /* ignore */ }
  }

  function exitFullscreenIfActive() {
    if (!isFullscreen()) return false;
    try {
      if (doc.exitFullscreen) handlePromise(doc.exitFullscreen());
      else if (doc.webkitExitFullscreen) doc.webkitExitFullscreen();
      else if (doc.mozCancelFullScreen) doc.mozCancelFullScreen();
      return true;
    } catch (e) {
      return false;
    }
  }

  /* ==================== PEERJS ASYNC LOADER ==================== */
  function onWindowLoaded(fn) {
    if (doc.readyState === 'complete') {
      setTimeout(fn, 0);
    } else {
      window.addEventListener('load', function () {
        setTimeout(fn, 0);
      });
    }
  }

  function loadPeerJs(cb) {
    if (typeof window.Peer === 'function') {
      cb(null);
      return;
    }
    peerJsCallbacks.push(cb);
    if (peerJsLoading) return;
    peerJsLoading = true;

    function finish(err) {
      peerJsLoading = false;
      var list = peerJsCallbacks.slice();
      peerJsCallbacks = [];
      for (var i = 0; i < list.length; i++) {
        list[i](err);
      }
    }

    function tryIndex(idx) {
      if (typeof window.Peer === 'function') {
        finish(null);
        return;
      }
      if (idx >= PEERJS_URLS.length) {
        finish(new Error('peerjs-load-failed'));
        return;
      }
      var settled = false;
      var script = doc.createElement('script');
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.integrity = PEERJS_SRI;
      script.src = PEERJS_URLS[idx];

      function cleanup() {
        script.onload = null;
        script.onerror = null;
        if (script.parentNode) script.parentNode.removeChild(script);
      }

      var timer = setTimeout(function () {
        if (settled) return;
        settled = true;
        cleanup();
        tryIndex(idx + 1);
      }, PEERJS_TIMEOUT_MS);

      script.onload = function () {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (typeof window.Peer === 'function') {
          finish(null);
        } else {
          cleanup();
          tryIndex(idx + 1);
        }
      };

      script.onerror = function () {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        cleanup();
        tryIndex(idx + 1);
      };

      (doc.head || doc.documentElement).appendChild(script);
    }

    tryIndex(0);
  }

  /* ==================== YOUTUBE IFRAME API LOADER ==================== */
  /* TODO(security): YouTube's iframe_api script is served dynamically without a
   * fixed version, so a static SRI hash cannot be applied; CSP restricts
   * script-src to https://www.youtube.com and https://s.ytimg.com.
   */
  function loadYouTubeApi(cb) {
    if (window.YT && typeof window.YT.Player === 'function') {
      cb(null);
      return;
    }
    ytApiCallbacks.push(cb);
    if (ytApiLoading) return;
    ytApiLoading = true;

    var settled = false;
    function finish(err) {
      if (settled) return;
      settled = true;
      ytApiLoading = false;
      var list = ytApiCallbacks.slice();
      ytApiCallbacks = [];
      for (var i = 0; i < list.length; i++) list[i](err);
    }

    var timer = setTimeout(function () {
      finish(new Error('yt-timeout'));
    }, 10000);

    var prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = function () {
      clearTimeout(timer);
      if (typeof prevReady === 'function') {
        try { prevReady(); } catch (e) { /* ignore */ }
      }
      finish(null);
    };

    var s = doc.createElement('script');
    s.async = true;
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = function () {
      clearTimeout(timer);
      if (s.parentNode) s.parentNode.removeChild(s);
      finish(new Error('yt-error'));
    };
    (doc.head || doc.documentElement).appendChild(s);
  }

  /* ==================== RECENT LINKS STORAGE ==================== */
  function readRecentLinks(key) {
    var raw = storageGet(key);
    if (!raw) return [];
    var arr;
    try { arr = JSON.parse(raw); } catch (e) { return []; }
    if (!arr || typeof arr.length !== 'number') return [];
    var out = [];
    for (var i = 0; i < arr.length && out.length < MAX_RECENT_LINKS; i++) {
      var item = arr[i];
      if (!item || typeof item !== 'object') continue;
      var info = sanitizeHttpUrl(item.url, false);
      if (!info) continue;
      out.push({
        url: info.href,
        host: info.host,
        title: sanitizeText(item.title || '', 80)
      });
    }
    return out;
  }

  function addRecentLink(key, urlInfo, title) {
    var list = readRecentLinks(key);
    var next = [{ url: urlInfo.href, host: urlInfo.host, title: sanitizeText(title || '', 80) }];
    for (var i = 0; i < list.length && next.length < MAX_RECENT_LINKS; i++) {
      if (list[i].url !== urlInfo.href) next.push(list[i]);
    }
    storageSet(key, JSON.stringify(next));
    return next;
  }

  function removeRecentLink(key, url) {
    var list = readRecentLinks(key);
    var next = [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].url !== url) next.push(list[i]);
    }
    storageSet(key, JSON.stringify(next));
    return next;
  }

  function renderPhoneRecentLinks() {
    var list = readRecentLinks(STORAGE_KEYS.phoneLinks);
    clearNode(el.linkRecentList);
    el.linkRecentWrap.hidden = list.length === 0;
    for (var i = 0; i < list.length; i++) {
      (function (item) {
        var li = doc.createElement('li');
        var info = doc.createElement('div');
        info.className = 'recent-info';
        var strong = doc.createElement('strong');
        strong.textContent = item.title || item.host;
        var sub = doc.createElement('span');
        sub.textContent = item.url;
        info.appendChild(strong);
        info.appendChild(sub);

        var actions = doc.createElement('div');
        actions.className = 'recent-actions';
        var sendBtn = doc.createElement('button');
        sendBtn.type = 'button';
        sendBtn.className = 'btn btn-sm btn-ghost';
        sendBtn.textContent = t('resend');
        sendBtn.addEventListener('click', function () {
          dispatchWebLink(item.url, item.title);
        });

        var delBtn = doc.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn btn-sm btn-ghost';
        delBtn.setAttribute('aria-label', t('remove'));
        delBtn.textContent = '×';
        delBtn.addEventListener('click', function () {
          removeRecentLink(STORAGE_KEYS.phoneLinks, item.url);
          renderPhoneRecentLinks();
        });

        actions.appendChild(sendBtn);
        actions.appendChild(delBtn);
        li.appendChild(info);
        li.appendChild(actions);
        el.linkRecentList.appendChild(li);
      })(list[i]);
    }
  }

  function renderTvRecentLinks() {
    var list = readRecentLinks(STORAGE_KEYS.tvLinks);
    clearNode(el.tvRecentList);
    el.tvRecentSection.hidden = list.length === 0;
    for (var i = 0; i < list.length; i++) {
      var item = list[i];
      var li = doc.createElement('li');
      var a = doc.createElement('a');
      a.className = 'tv-recent-item';
      a.setAttribute('href', item.url);
      a.setAttribute('rel', 'noopener noreferrer');
      var strong = doc.createElement('strong');
      strong.textContent = item.title || item.host;
      var sub = doc.createElement('span');
      sub.textContent = item.url;
      a.appendChild(strong);
      a.appendChild(sub);
      li.appendChild(a);
      el.tvRecentList.appendChild(li);
    }
  }

  /* ==================== PEER TEARDOWN & RECONNECT ==================== */
  function clearReconnectTimer() {
    if (peerReconnectTimer) {
      clearTimeout(peerReconnectTimer);
      peerReconnectTimer = null;
    }
  }

  function destroyPeer() {
    clearReconnectTimer();
    if (phoneConnectTimer) {
      clearTimeout(phoneConnectTimer);
      phoneConnectTimer = null;
    }
    if (ctrlConn) {
      try { ctrlConn.close(); } catch (e) { /* ignore */ }
      ctrlConn = null;
    }
    if (peer) {
      var old = peer;
      peer = null;
      try { old.destroy(); } catch (e) { /* ignore */ }
    }
  }

  function schedulePeerReconnect(targetPeer) {
    clearReconnectTimer();
    if (!targetPeer || targetPeer !== peer || targetPeer.destroyed) return;
    var delay = Math.min(15000, 1500 * Math.pow(2, Math.min(peerReconnectAttempts, 4)));
    peerReconnectAttempts++;
    peerReconnectTimer = setTimeout(function () {
      if (targetPeer !== peer || targetPeer.destroyed || !targetPeer.disconnected) return;
      try { targetPeer.reconnect(); } catch (e) { /* ignore */ }
    }, delay);
  }

  /* ==================== STATS & LAN P2P ==================== */
  function setChip(node, text, isLan) {
    if (!node) return;
    if (!text) {
      node.hidden = true;
      node.textContent = '';
      node.className = 'stat-chip';
      return;
    }
    node.textContent = text;
    node.className = 'stat-chip' + (isLan ? ' is-lan' : '');
    node.hidden = false;
  }

  function extractNetInfo(report) {
    var byIdMap = {};
    var selectedId = '';
    var fallbackPair = null;
    report.forEach(function (stat) {
      byIdMap[stat.id] = stat;
      if (stat.type === 'transport' && stat.selectedCandidatePairId) {
        selectedId = stat.selectedCandidatePairId;
      } else if (stat.type === 'candidate-pair') {
        if (stat.selected === true || (stat.nominated && stat.state === 'succeeded')) {
          fallbackPair = stat;
        } else if (!fallbackPair && stat.state === 'succeeded') {
          fallbackPair = stat;
        }
      }
    });
    var pair = (selectedId && byIdMap[selectedId]) ? byIdMap[selectedId] : fallbackPair;
    if (!pair) return null;
    var localCand = byIdMap[pair.localCandidateId];
    var remoteCand = byIdMap[pair.remoteCandidateId];
    var info = classifyCandidatePair(localCand, remoteCand);
    if (!info) return null;
    var labelKey = info.kind === 'lan' ? 'netLan' : (info.kind === 'relay' ? 'netRelay' : 'netDirect');
    var label = t(labelKey);
    if (isFiniteNum(pair.currentRoundTripTime) && pair.currentRoundTripTime >= 0) {
      var ms = Math.round(pair.currentRoundTripTime * 1000);
      if (ms < 5000) label += ' · ' + ms + 'ms';
    }
    return { text: label, isLan: info.isLan };
  }

  function startStatsLoop() {
    stopStatsLoop();
    prevStats = null;
    pollStats();
    statsTimer = setInterval(pollStats, STATS_INTERVAL_MS);
  }

  function stopStatsLoop() {
    if (statsTimer) {
      clearInterval(statsTimer);
      statsTimer = null;
    }
    prevStats = null;
    setChip(el.tvStatRes, '', false);
    setChip(el.tvStatFps, '', false);
    setChip(el.tvStatBitrate, '', false);
    setChip(el.tvStatNet, '', false);
    setChip(el.tvLobbyNet, '', false);
    setChip(el.phoneNetTag, '', false);
  }

  function pollStats() {
    if (mode === 'phone') {
      var pPc = (outgoingCall && outgoingCall.peerConnection) || (ctrlConn && ctrlConn.peerConnection);
      if (!pPc || typeof pPc.getStats !== 'function') return;
      try {
        handlePromise(pPc.getStats(), function (report) {
          if (mode !== 'phone' || !report || typeof report.forEach !== 'function') return;
          var net = extractNetInfo(report);
          setChip(el.phoneNetTag, net ? net.text : '', net ? net.isLan : false);
        });
      } catch (e) { /* ignore */ }
      return;
    }

    /* TV mode */
    if (tvStageKind) {
      updateTvProgressUi();
      if (tvStageKind !== 'youtube' && el.tvVideo.videoWidth > 0 && el.tvVideo.videoHeight > 0) {
        setChip(el.tvStatRes, el.tvVideo.videoWidth + '×' + el.tvVideo.videoHeight, false);
      }
    }

    var isRtcMedia = (tvStageKind === 'file-mirror' || tvStageKind === 'screen') && tvIncomingCall;
    var pc = (isRtcMedia && tvIncomingCall.peerConnection) || (ctrlConn && ctrlConn.peerConnection);
    if (!pc || typeof pc.getStats !== 'function') {
      if (!isRtcMedia) {
        setChip(el.tvStatFps, '', false);
        setChip(el.tvStatBitrate, '', false);
      }
      return;
    }

    try {
      handlePromise(pc.getStats(), function (report) {
        if (mode !== 'tv' || !report || typeof report.forEach !== 'function') return;
        var net = extractNetInfo(report);
        setChip(el.tvLobbyNet, net ? net.text : '', net ? net.isLan : false);
        setChip(el.tvStatNet, net ? net.text : '', net ? net.isLan : false);

        if (!isRtcMedia) {
          setChip(el.tvStatFps, '', false);
          setChip(el.tvStatBitrate, '', false);
          prevStats = null;
          return;
        }

        var totalBytes = 0;
        var hasBytes = false;
        var frames = null;
        var fps = null;
        var fw = 0;
        var fh = 0;
        report.forEach(function (st) {
          if (st.type !== 'inbound-rtp' || st.isRemote) return;
          var kind = st.kind || st.mediaType;
          if (kind === 'video' || kind === 'audio') {
            if (isFiniteNum(st.bytesReceived)) {
              totalBytes += st.bytesReceived;
              hasBytes = true;
            }
          }
          if (kind === 'video') {
            if (isFiniteNum(st.framesPerSecond)) fps = st.framesPerSecond;
            if (isFiniteNum(st.framesDecoded)) frames = st.framesDecoded;
            else if (isFiniteNum(st.framesReceived)) frames = st.framesReceived;
            if (st.frameWidth > 0 && st.frameHeight > 0) {
              fw = st.frameWidth;
              fh = st.frameHeight;
            }
          }
        });

        var now = Date.now();
        if (fw > 0 && fh > 0 && !(el.tvVideo.videoWidth > 0)) {
          setChip(el.tvStatRes, fw + '×' + fh, false);
        }
        if (prevStats && now > prevStats.ts) {
          var dt = (now - prevStats.ts) / 1000;
          if (hasBytes && totalBytes >= prevStats.bytes) {
            var bps = ((totalBytes - prevStats.bytes) * 8) / dt;
            setChip(el.tvStatBitrate, formatBitrate(bps), false);
          }
          if (fps === null && frames !== null && prevStats.frames !== null && frames >= prevStats.frames) {
            fps = (frames - prevStats.frames) / dt;
          }
        }
        if (fps !== null && isFiniteNum(fps) && fps >= 0) {
          setChip(el.tvStatFps, Math.round(fps) + ' fps', false);
        }
        prevStats = { ts: now, bytes: totalBytes, frames: frames };
      });
    } catch (e) { /* ignore */ }
  }

  /* ==================== TV RECEIVER MODE ==================== */
  function renderTvRoomAndQr() {
    el.tvRoomCode.textContent = tvRoomCode;
    var pairUrl = getBaseTvUrl() + '?room=' + tvRoomCode;
    var shortUrl = getShortTvUrl();
    el.tvPairUrl.textContent = pairUrl;
    el.tvShortUrlEn.textContent = shortUrl;
    el.tvShortUrlKo.textContent = shortUrl;
    if (window.TVQR && typeof window.TVQR.renderSvg === 'function') {
      try {
        window.TVQR.renderSvg(el.tvQr, pairUrl, {
          ecc: 'M',
          margin: 4,
          label: t('qrLabel', { code: tvRoomCode })
        });
      } catch (e) {
        el.tvQr.textContent = pairUrl;
      }
    }
  }

  function renderTvUnlockBtn() {
    el.tvUnlockAudioBtn.setAttribute('aria-pressed', tvAudioUnlocked ? 'true' : 'false');
    el.tvUnlockAudioBtn.className = 'btn btn-primary btn-lg' + (tvAudioUnlocked ? ' is-done' : '');
    el.tvUnlockAudioLabel.textContent = (tvAudioUnlocked ? '✓ ' : '') + t(tvAudioUnlocked ? 'soundReady' : 'soundEnable');
  }

  function unlockTvAudio() {
    var AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) {
      try {
        if (!tvUnlockCtx) tvUnlockCtx = new AudioCtx();
        if (tvUnlockCtx.state === 'suspended') {
          handlePromise(tvUnlockCtx.resume());
        }
        var buf = tvUnlockCtx.createBuffer(1, 1, 22050);
        var src = tvUnlockCtx.createBufferSource();
        src.buffer = buf;
        src.connect(tvUnlockCtx.destination);
        src.start(0);
      } catch (e) { /* ignore */ }
    }
    try {
      el.tvVideo.muted = false;
      el.tvVideo.volume = 1;
    } catch (e) { /* ignore */ }
    tvAudioUnlocked = true;
    renderTvUnlockBtn();
    showPhoneToast(t('soundReadyToast'));
  }

  function initTvMode(initialRoom) {
    var saved = storageGet(STORAGE_KEYS.tvRoom);
    if (isValidRoomCode(initialRoom)) {
      tvRoomCode = initialRoom;
    } else if (isValidRoomCode(saved)) {
      tvRoomCode = saved;
    } else {
      tvRoomCode = generateRoomCode();
    }
    storageSet(STORAGE_KEYS.tvRoom, tvRoomCode);
    tvIdRetryCount = 0;

    el.tvConnectedStrip.hidden = true;
    el.tvTransferCard.hidden = true;
    renderTvRoomAndQr();
    renderTvUnlockBtn();
    renderTvRecentLinks();
    setTvStatus('loading', 'tvLoading');

    setTimeout(function () {
      if (mode === 'tv' && el.tvStage.hidden && el.tvLinkOverlay.hidden) {
        safeFocus(el.tvUnlockAudioBtn);
      }
    }, 100);

    if (!hasWebRtc()) {
      setTvStatus('error', 'tvError');
      showBanner('noWebRtc', null, true, null);
      return;
    }

    onWindowLoaded(function () {
      if (mode === 'tv') startTvPeer();
    });
  }

  function startTvPeer() {
    if (mode !== 'tv') return;
    destroyPeer();
    setTvStatus('loading', 'tvLoading');

    loadPeerJs(function (err) {
      if (mode !== 'tv') return;
      if (err) {
        setTvStatus('error', 'tvError');
        showBanner('peerLoadFail', null, true, function () {
          hideBanner();
          startTvPeer();
        });
        return;
      }
      if (bannerState && bannerState.key === 'peerLoadFail') hideBanner();
      var p;
      try {
        p = new window.Peer(PEER_PREFIX + tvRoomCode, {
          config: { iceServers: ICE_SERVERS },
          debug: 0
        });
      } catch (e) {
        setTvStatus('error', 'tvError');
        showBanner('peerLoadFail', null, true, startTvPeer);
        return;
      }
      peer = p;

      p.on('open', function () {
        if (p !== peer || mode !== 'tv') return;
        peerReconnectAttempts = 0;
        tvIdRetryCount = 0;
        if (isConnected()) {
          setTvStatus('connected', 'tvConnected');
        } else {
          setTvStatus('ready', 'tvReady');
        }
      });

      p.on('connection', function (conn) {
        if (p !== peer || mode !== 'tv') return;
        var meta = conn.metadata || {};
        if (meta.kind === 'file') {
          handleTvFileConnection(conn, meta);
          return;
        }
        handleTvControlConnection(conn);
      });

      p.on('call', function (call) {
        if (p !== peer || mode !== 'tv') return;
        handleTvIncomingCall(call);
      });

      p.on('disconnected', function () {
        if (p !== peer || mode !== 'tv') return;
        if (!isConnected()) setTvStatus('loading', 'tvReconnecting');
        schedulePeerReconnect(p);
      });

      p.on('error', function (e) {
        if (p !== peer || mode !== 'tv') return;
        var errType = e && e.type ? e.type : '';
        if (errType === 'unavailable-id') {
          if (tvIdRetryCount === 0) {
            tvIdRetryCount++;
            setTimeout(function () {
              if (mode === 'tv' && p === peer) startTvPeer();
            }, 1500);
          } else {
            tvIdRetryCount = 0;
            tvRoomCode = generateRoomCode();
            storageSet(STORAGE_KEYS.tvRoom, tvRoomCode);
            renderTvRoomAndQr();
            showBanner('tvCodeTaken', { code: tvRoomCode }, false, null);
            startTvPeer();
          }
          return;
        }
        if (errType === 'network' || errType === 'server-error' || errType === 'socket-error' || errType === 'socket-closed') {
          if (!isConnected()) setTvStatus('loading', 'tvReconnecting');
          schedulePeerReconnect(p);
          return;
        }
        if (!isConnected()) {
          setTvStatus('error', 'tvError');
        }
      });
    });
  }

  function handleTvControlConnection(conn) {
    if (ctrlConn && ctrlConn !== conn) {
      try { ctrlConn.close(); } catch (e) { /* ignore */ }
    }
    ctrlConn = conn;

    conn.on('open', function () {
      if (ctrlConn !== conn || mode !== 'tv') return;
      setTvStatus('connected', 'tvConnected');
      el.tvConnectedStrip.hidden = false;
      startStatsLoop();
      sendCtrl({ type: 'hello', role: 'tv', audioUnlocked: tvAudioUnlocked });
    });

    conn.on('data', function (msg) {
      if (ctrlConn !== conn || mode !== 'tv') return;
      onTvControlMessage(msg);
    });

    function onClosed() {
      if (ctrlConn !== conn) return;
      ctrlConn = null;
      el.tvConnectedStrip.hidden = true;
      abortTvIncomingTransfer(false);
      if (tvStageKind === 'file-mirror' || tvStageKind === 'screen') {
        closeTvStage(false);
      }
      stopStatsLoop();
      if (mode === 'tv') {
        setTvStatus(peer && !peer.disconnected ? 'ready' : 'loading',
          peer && !peer.disconnected ? 'tvReady' : 'tvReconnecting');
      }
    }

    conn.on('close', onClosed);
    conn.on('error', onClosed);
  }

  function handleTvIncomingCall(call) {
    if (ctrlConn && call.peer !== ctrlConn.peer) {
      try { call.close(); } catch (e) { /* ignore */ }
      return;
    }
    if (tvIncomingCall && tvIncomingCall !== call) {
      try { tvIncomingCall.close(); } catch (e) { /* ignore */ }
    }
    tvIncomingCall = call;
    var meta = call.metadata || {};
    var kind = meta.kind === 'screen' ? 'screen' : 'file-mirror';
    var title = sanitizeText(meta.title || '', 140) || (kind === 'screen' ? t('screenTitle') : '');

    try {
      call.answer(undefined, { sdpTransform: preferH264Sdp });
    } catch (e) {
      try { call.answer(); } catch (e2) { /* ignore */ }
    }

    call.on('stream', function (remoteStream) {
      if (tvIncomingCall !== call || mode !== 'tv') return;
      openTvStage(kind, title, '');
      el.tvYtWrap.hidden = true;
      el.tvVideo.hidden = false;
      revokeTvBlob();
      try {
        el.tvVideo.removeAttribute('src');
        el.tvVideo.srcObject = remoteStream;
      } catch (e) { /* ignore */ }
      prevStats = null;
      attemptTvVideoPlay();
    });

    call.on('close', function () {
      if (tvIncomingCall !== call) return;
      tvIncomingCall = null;
      if (tvStageKind === 'file-mirror' || tvStageKind === 'screen') {
        closeTvStage(false);
      }
    });

    call.on('error', function () {
      if (tvIncomingCall !== call) return;
      tvIncomingCall = null;
      if (tvStageKind === 'file-mirror' || tvStageKind === 'screen') {
        closeTvStage(false);
      }
    });
  }

  function onTvControlMessage(msg) {
    if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return;
    switch (msg.type) {
      case 'cast-meta':
        if (msg.kind === 'file-mirror' || msg.kind === 'screen') {
          if (typeof msg.title === 'string') {
            tvStageTitle = sanitizeText(msg.title, 140);
            el.tvOsdTitle.textContent = tvStageTitle;
          }
          if (typeof msg.paused === 'boolean') tvMirrorPaused = msg.paused;
          if (isFiniteNum(msg.time) && msg.time >= 0) tvMirrorTime = msg.time;
          if (isFiniteNum(msg.duration) && msg.duration >= 0) tvMirrorDuration = msg.duration;
          renderTvOsdLabels();
          updateTvProgressUi();
        }
        break;

      case 'stop-cast':
        abortTvIncomingTransfer(false);
        closeTvStage(false);
        break;

      case 'file-start':
        onTvFileStart(msg);
        break;

      case 'file-cancel':
        abortTvIncomingTransfer(false);
        break;

      case 'file-end':
        /* Completion is triggered once received === size; nothing extra required. */
        break;

      case 'open-url':
        onTvOpenUrl(msg);
        break;

      case 'sync':
        onTvSync(msg);
        break;

      case 'web-link':
        onTvWebLink(msg);
        break;
    }
  }

  /* ---- TV incoming MP4 transfer ---- */
  function onTvFileStart(msg) {
    var id = sanitizeText(msg.id, 64);
    var name = sanitizeText(msg.name, 140) || 'video.mp4';
    var size = msg.size;
    if (!id || !isFiniteNum(size) || size <= 0 || size > MAX_TRANSFER_BYTES || Math.floor(size) !== size) {
      sendCtrl({ type: 'file-error', id: id, reason: 'size' });
      return;
    }
    if (msg.mime !== 'video/mp4' && !isMp4File(name, msg.mime)) {
      sendCtrl({ type: 'file-error', id: id, reason: 'type' });
      return;
    }
    abortTvIncomingTransfer(false);
    closeTvStage(false);

    tvIncomingTransfer = {
      id: id,
      name: name,
      size: size,
      received: 0,
      chunks: [],
      startedAt: Date.now(),
      lastUi: 0
    };
    el.tvTransferName.textContent = name;
    updateProgressUi(el.tvTransferBar, el.tvTransferFill, el.tvTransferMeta, 0, size, tvIncomingTransfer.startedAt);
    el.tvTransferCard.hidden = false;
    updateWakeLock(true);
    sendCtrl({ type: 'file-accept', id: id });
  }

  function handleTvFileConnection(conn, meta) {
    if (!tvIncomingTransfer || meta.transferId !== tvIncomingTransfer.id) {
      try { conn.close(); } catch (e) { /* ignore */ }
      return;
    }
    if (ctrlConn && conn.peer !== ctrlConn.peer) {
      try { conn.close(); } catch (e) { /* ignore */ }
      return;
    }
    tvIncomingFileConn = conn;
    var expectedId = tvIncomingTransfer.id;

    conn.on('data', function (chunk) {
      if (!tvIncomingTransfer || tvIncomingTransfer.id !== expectedId) return;
      var byteLen = 0;
      var part = chunk;
      if (chunk instanceof ArrayBuffer) {
        byteLen = chunk.byteLength;
      } else if (typeof ArrayBuffer !== 'undefined' && ArrayBuffer.isView && ArrayBuffer.isView(chunk)) {
        byteLen = chunk.byteLength;
      } else if (typeof Blob !== 'undefined' && chunk instanceof Blob) {
        byteLen = chunk.size;
      } else {
        return;
      }

      if (tvIncomingTransfer.received + byteLen > tvIncomingTransfer.size) {
        sendCtrl({ type: 'file-error', id: expectedId, reason: 'overflow' });
        abortTvIncomingTransfer(false);
        return;
      }

      tvIncomingTransfer.chunks.push(part);
      tvIncomingTransfer.received += byteLen;

      var now = Date.now();
      if (now - tvIncomingTransfer.lastUi >= 120 || tvIncomingTransfer.received === tvIncomingTransfer.size) {
        tvIncomingTransfer.lastUi = now;
        updateProgressUi(
          el.tvTransferBar, el.tvTransferFill, el.tvTransferMeta,
          tvIncomingTransfer.received, tvIncomingTransfer.size, tvIncomingTransfer.startedAt
        );
      }

      if (tvIncomingTransfer.received === tvIncomingTransfer.size) {
        finishTvIncomingTransfer();
      }
    });

    conn.on('close', function () {
      if (tvIncomingFileConn === conn) tvIncomingFileConn = null;
      if (tvIncomingTransfer && tvIncomingTransfer.id === expectedId &&
          tvIncomingTransfer.received < tvIncomingTransfer.size) {
        abortTvIncomingTransfer(false);
      }
    });
  }

  function finishTvIncomingTransfer() {
    var tr = tvIncomingTransfer;
    if (!tr) return;
    tvIncomingTransfer = null;
    var blob;
    try {
      blob = new Blob(tr.chunks, { type: 'video/mp4' });
    } catch (e) {
      tr.chunks = [];
      el.tvTransferCard.hidden = true;
      sendCtrl({ type: 'file-error', id: tr.id, reason: 'memory' });
      return;
    }
    tr.chunks = [];
    if (tvIncomingFileConn) {
      try { tvIncomingFileConn.close(); } catch (e) { /* ignore */ }
      tvIncomingFileConn = null;
    }
    el.tvTransferCard.hidden = true;

    openTvStage('file-transfer', tr.name, '');
    revokeTvBlob();
    tvBlobUrl = URL.createObjectURL(blob);
    el.tvYtWrap.hidden = true;
    el.tvVideo.hidden = false;
    el.tvVideo.srcObject = null;
    el.tvVideo.src = tvBlobUrl;
    el.tvVideo.load();
    tvSuppressSyncUntil = Date.now() + 900;
    attemptTvVideoPlay();
    sendCtrl({ type: 'file-ready', id: tr.id });
  }

  function abortTvIncomingTransfer(notifySender) {
    if (tvIncomingTransfer) {
      var id = tvIncomingTransfer.id;
      tvIncomingTransfer.chunks = [];
      tvIncomingTransfer = null;
      if (notifySender) sendCtrl({ type: 'file-cancel', id: id });
    }
    if (tvIncomingFileConn) {
      try { tvIncomingFileConn.close(); } catch (e) { /* ignore */ }
      tvIncomingFileConn = null;
    }
    el.tvTransferCard.hidden = true;
    if (!tvStageKind) updateWakeLock(false);
  }

  function revokeTvBlob() {
    if (tvBlobUrl) {
      try { URL.revokeObjectURL(tvBlobUrl); } catch (e) { /* ignore */ }
      tvBlobUrl = '';
    }
  }

  /* ---- TV URL / YouTube playback ---- */
  function onTvOpenUrl(msg) {
    if (msg.kind === 'youtube') {
      var vid = typeof msg.videoId === 'string' ? msg.videoId : '';
      if (!/^[A-Za-z0-9_-]{11}$/.test(vid)) return;
      var start = isFiniteNum(msg.start) && msg.start >= 0 ? Math.min(86400, Math.floor(msg.start)) : 0;
      var watchUrl = 'https://www.youtube.com/watch?v=' + vid;
      openTvStage('youtube', 'YouTube · ' + vid, watchUrl);
      el.tvVideo.hidden = true;
      el.tvYtWrap.hidden = false;
      startTvYouTube(vid, start);
      return;
    }

    var info = sanitizeHttpUrl(msg.url, false);
    if (!info) return;
    openTvStage('url', info.host + info.pathname, info.href);
    el.tvYtWrap.hidden = true;
    el.tvVideo.hidden = false;
    revokeTvBlob();
    el.tvVideo.srcObject = null;
    el.tvVideo.src = info.href;
    el.tvVideo.load();
    tvSuppressSyncUntil = Date.now() + 900;
    attemptTvVideoPlay();
  }

  function destroyTvYouTube() {
    if (tvYtPollTimer) {
      clearInterval(tvYtPollTimer);
      tvYtPollTimer = null;
    }
    tvYtReady = false;
    tvYtPending = null;
    if (tvYtPlayer) {
      try { tvYtPlayer.destroy(); } catch (e) { /* ignore */ }
      tvYtPlayer = null;
    }
    clearNode(el.tvYtWrap);
    var holder = doc.createElement('div');
    holder.id = 'tv-yt-player';
    el.tvYtWrap.appendChild(holder);
  }

  function startTvYouTube(videoId, startSec) {
    tvYtPending = { id: videoId, start: startSec };
    loadYouTubeApi(function (err) {
      if (mode !== 'tv' || tvStageKind !== 'youtube') return;
      if (tvYtPending) {
        videoId = tvYtPending.id;
        startSec = tvYtPending.start;
      }
      if (err) {
        showTvMediaError(t('ytLoadFail'), tvStageUrl);
        return;
      }
      if (tvYtPlayer && tvYtReady) {
        tvSuppressSyncUntil = Date.now() + 1200;
        tvYtPlayer.loadVideoById({ videoId: videoId, startSeconds: startSec });
        if (!tvAudioUnlocked) {
          tvYtPlayer.mute();
          showTvUnmuteOverlay('unmute');
        }
        return;
      }
      destroyTvYouTube();
      tvYtPlayer = new window.YT.Player('tv-yt-player', {
        videoId: videoId,
        playerVars: {
          autoplay: 1,
          playsinline: 1,
          rel: 0,
          start: startSec,
          enablejsapi: 1,
          origin: window.location.origin || undefined
        },
        events: {
          onReady: function (ev) {
            if (mode !== 'tv' || tvStageKind !== 'youtube') return;
            tvYtReady = true;
            var p = ev.target;
            if (!tvAudioUnlocked) {
              try { p.mute(); } catch (e) { /* ignore */ }
              showTvUnmuteOverlay('unmute');
            } else {
              try { p.unMute(); p.setVolume(100); } catch (e) { /* ignore */ }
            }
            try { p.playVideo(); } catch (e) { /* ignore */ }
            renderTvOsdLabels();
            startTvYtPoll();
          },
          onStateChange: function (ev) {
            if (mode !== 'tv' || tvStageKind !== 'youtube') return;
            var st = ev.data;
            renderTvOsdLabels();
            if (st === 1) {
              showTvOsd();
              try {
                if (tvYtPlayer.isMuted && tvYtPlayer.isMuted() && !tvAudioUnlocked) {
                  showTvUnmuteOverlay('unmute');
                }
              } catch (e) { /* ignore */ }
            } else if (st === 2) {
              showTvOsd(true);
            }
            if (Date.now() < tvSuppressSyncUntil) return;
            var cur = getYtTime(tvYtPlayer);
            var rate = getYtRate(tvYtPlayer);
            if (st === 1) sendCtrl({ type: 'sync', scope: 'youtube', action: 'play', time: cur, rate: rate });
            else if (st === 2) sendCtrl({ type: 'sync', scope: 'youtube', action: 'pause', time: cur, rate: rate });
          },
          onPlaybackRateChange: function (ev) {
            if (mode !== 'tv' || tvStageKind !== 'youtube') return;
            if (Date.now() < tvSuppressSyncUntil) return;
            sendCtrl({ type: 'sync', scope: 'youtube', action: 'rate', rate: normalizeRate(ev.data), time: getYtTime(tvYtPlayer) });
          },
          onError: function (ev) {
            if (mode !== 'tv' || tvStageKind !== 'youtube') return;
            showTvMediaError(t('ytEmbedErr', { code: ev && ev.data ? ev.data : '?' }), tvStageUrl);
          }
        }
      });
    });
  }

  function startTvYtPoll() {
    if (tvYtPollTimer) clearInterval(tvYtPollTimer);
    tvYtLastTime = getYtTime(tvYtPlayer);
    tvYtPollTimer = setInterval(function () {
      if (!tvYtPlayer || !tvYtReady || tvStageKind !== 'youtube') return;
      var cur = getYtTime(tvYtPlayer);
      var diff = Math.abs(cur - tvYtLastTime);
      tvYtLastTime = cur;
      updateTvProgressUi();
      if (diff > 2.8 && Date.now() >= tvSuppressSyncUntil) {
        sendCtrl({ type: 'sync', scope: 'youtube', action: 'seek', time: cur, rate: getYtRate(tvYtPlayer) });
      }
    }, 1000);
  }

  function getYtTime(player) {
    try {
      var v = player && player.getCurrentTime ? player.getCurrentTime() : 0;
      return isFiniteNum(v) ? v : 0;
    } catch (e) { return 0; }
  }

  function getYtDuration(player) {
    try {
      var v = player && player.getDuration ? player.getDuration() : 0;
      return isFiniteNum(v) ? v : 0;
    } catch (e) { return 0; }
  }

  function getYtRate(player) {
    try {
      var v = player && player.getPlaybackRate ? player.getPlaybackRate() : 1;
      return normalizeRate(v);
    } catch (e) { return 1; }
  }

  function onTvSync(msg) {
    if (!tvStageKind || msg.scope !== tvStageKind) return;
    var action = msg.action;
    var time = isFiniteNum(msg.time) && msg.time >= 0 ? msg.time : null;
    var rate = msg.rate !== undefined ? normalizeRate(msg.rate) : null;

    if (tvStageKind === 'youtube') {
      if (!tvYtPlayer || !tvYtReady) return;
      tvSuppressSyncUntil = Date.now() + 1200;
      try {
        if (rate !== null && Math.abs(getYtRate(tvYtPlayer) - rate) > 0.01) {
          tvYtPlayer.setPlaybackRate(rate);
        }
        if (time !== null && (action === 'seek' || action === 'sync' || Math.abs(getYtTime(tvYtPlayer) - time) > 1.5)) {
          tvYtPlayer.seekTo(time, true);
          tvYtLastTime = time;
        }
        if (action === 'play') tvYtPlayer.playVideo();
        else if (action === 'pause') tvYtPlayer.pauseVideo();
        else if (action === 'sync') {
          if (msg.paused) tvYtPlayer.pauseVideo();
          else tvYtPlayer.playVideo();
        } else if (action === 'toggle') {
          if (tvYtPlayer.getPlayerState() === 1) tvYtPlayer.pauseVideo();
          else tvYtPlayer.playVideo();
        } else if (action === 'seek-delta' && isFiniteNum(msg.delta)) {
          var nt = Math.max(0, getYtTime(tvYtPlayer) + msg.delta);
          tvYtPlayer.seekTo(nt, true);
          tvYtLastTime = nt;
        }
      } catch (e) { /* ignore */ }
      return;
    }

    if (tvStageKind === 'file-transfer' || tvStageKind === 'url') {
      var v = el.tvVideo;
      tvSuppressSyncUntil = Date.now() + 900;
      try {
        if (rate !== null && Math.abs(v.playbackRate - rate) > 0.01) {
          v.playbackRate = rate;
        }
        if (time !== null && (action === 'seek' || action === 'sync' || Math.abs(v.currentTime - time) > 0.8)) {
          v.currentTime = time;
        }
        if (action === 'play') {
          attemptTvVideoPlay();
        } else if (action === 'pause') {
          v.pause();
        } else if (action === 'sync') {
          if (msg.paused) v.pause();
          else attemptTvVideoPlay();
        } else if (action === 'toggle') {
          if (v.paused) attemptTvVideoPlay();
          else v.pause();
        } else if (action === 'seek-delta' && isFiniteNum(msg.delta)) {
          var target = Math.max(0, v.currentTime + msg.delta);
          if (isFiniteNum(v.duration) && v.duration > 0) target = Math.min(v.duration, target);
          v.currentTime = target;
        }
      } catch (e) { /* ignore */ }
      renderTvOsdLabels();
      updateTvProgressUi();
    }
  }

  /* ---- TV Stage, Autoplay Unmute Overlay, OSD ---- */
  function openTvStage(kind, title, url) {
    if (tvStageKind === 'youtube' && kind !== 'youtube') {
      destroyTvYouTube();
    }
    if ((kind !== 'file-mirror' && kind !== 'screen') && tvIncomingCall) {
      try { tvIncomingCall.close(); } catch (e) { /* ignore */ }
      tvIncomingCall = null;
    }
    tvStageKind = kind;
    tvStageTitle = title || '';
    tvStageUrl = url || '';
    tvMirrorPaused = false;
    tvMirrorTime = 0;
    tvMirrorDuration = 0;
    hideTvUnmuteOverlay();
    el.tvMediaError.hidden = true;
    el.tvStage.hidden = false;
    setChip(el.tvStatRes, '', false);
    setChip(el.tvStatFps, '', false);
    setChip(el.tvStatBitrate, '', false);
    renderTvOsdLabels();
    updateTvProgressUi();
    showTvOsd();
    updateWakeLock(true);
    if (!statsTimer) startStatsLoop();
  }

  function closeTvStage(notifySender) {
    if (notifySender && tvStageKind) {
      sendCtrl({ type: 'remote-cmd', action: 'stop' });
    }
    tvStageKind = '';
    tvStageTitle = '';
    tvStageUrl = '';
    if (tvOsdTimer) {
      clearTimeout(tvOsdTimer);
      tvOsdTimer = null;
    }
    hideTvUnmuteOverlay();
    el.tvMediaError.hidden = true;
    el.tvStage.hidden = true;
    el.tvStage.className = 'tv-stage';
    destroyTvYouTube();
    try {
      el.tvVideo.pause();
      el.tvVideo.srcObject = null;
      el.tvVideo.removeAttribute('src');
      el.tvVideo.load();
    } catch (e) { /* ignore */ }
    revokeTvBlob();
    if (tvIncomingCall) {
      var c = tvIncomingCall;
      tvIncomingCall = null;
      try { c.close(); } catch (e) { /* ignore */ }
    }
    setChip(el.tvStatRes, '', false);
    setChip(el.tvStatFps, '', false);
    setChip(el.tvStatBitrate, '', false);
    updateWakeLock(false);
    if (mode === 'tv' && el.tvLinkOverlay.hidden) {
      safeFocus(el.tvUnlockAudioBtn);
    }
  }

  function attemptTvVideoPlay() {
    var v = el.tvVideo;
    v.muted = false;
    v.volume = 1;
    var p;
    try {
      p = v.play();
    } catch (e) {
      fallbackMutedPlay();
      return;
    }
    var isPromise = handlePromise(
      p,
      function () {
        if (!v.muted) {
          tvAudioUnlocked = true;
          renderTvUnlockBtn();
          hideTvUnmuteOverlay();
        }
        renderTvOsdLabels();
      },
      function (err) {
        if (!tvStageKind) return;
        if (err && err.name === 'AbortError') return;
        fallbackMutedPlay();
      }
    );
    if (!isPromise) {
      renderTvOsdLabels();
    }
  }

  function fallbackMutedPlay() {
    var v = el.tvVideo;
    v.muted = true;
    var p;
    try {
      p = v.play();
    } catch (e) {
      showTvUnmuteOverlay('play');
      return;
    }
    var isPromise = handlePromise(
      p,
      function () {
        showTvUnmuteOverlay('unmute');
        renderTvOsdLabels();
      },
      function (err) {
        if (!tvStageKind) return;
        if (err && err.name === 'AbortError') return;
        showTvUnmuteOverlay('play');
        renderTvOsdLabels();
      }
    );
    if (!isPromise) {
      showTvUnmuteOverlay('unmute');
    }
  }

  function showTvUnmuteOverlay(kind) {
    tvUnmuteMode = kind === 'play' ? 'play' : 'unmute';
    renderTvUnmuteText();
    el.tvUnmuteOverlay.hidden = false;
    showTvOsd(true);
    safeFocus(el.tvUnmuteBtn);
    setTimeout(function () {
      if (!el.tvUnmuteOverlay.hidden) safeFocus(el.tvUnmuteBtn);
    }, 80);
  }

  function hideTvUnmuteOverlay() {
    tvUnmuteMode = '';
    el.tvUnmuteOverlay.hidden = true;
  }

  function renderTvUnmuteText() {
    if (!tvUnmuteMode) return;
    el.tvUnmuteLabel.textContent = t(tvUnmuteMode === 'play' ? 'unmutePlayTitle' : 'unmuteTitle');
    el.tvUnmuteSub.textContent = t(tvUnmuteMode === 'play' ? 'unmutePlaySub' : 'unmuteSub');
  }

  function confirmTvUnmute() {
    unlockTvAudio();
    if (tvStageKind === 'youtube' && tvYtPlayer && tvYtReady) {
      try {
        tvYtPlayer.unMute();
        tvYtPlayer.setVolume(100);
        tvYtPlayer.playVideo();
      } catch (e) { /* ignore */ }
    } else {
      el.tvVideo.muted = false;
      el.tvVideo.volume = 1;
      try { handlePromise(el.tvVideo.play()); } catch (e) { /* ignore */ }
    }
    hideTvUnmuteOverlay();
    renderTvOsdLabels();
    showTvOsd();
  }

  function showTvMediaError(text, openUrl) {
    hideTvUnmuteOverlay();
    el.tvMediaErrorText.textContent = text;
    var safe = sanitizeHttpUrl(openUrl || '', false);
    if (safe) {
      el.tvMediaErrorOpen.setAttribute('href', safe.href);
      el.tvMediaErrorOpen.hidden = false;
    } else {
      el.tvMediaErrorOpen.hidden = true;
    }
    el.tvMediaError.hidden = false;
    safeFocus(safe ? el.tvMediaErrorOpen : el.tvMediaErrorClose);
  }

  function isTvPaused() {
    if (tvStageKind === 'file-mirror') return tvMirrorPaused;
    if (tvStageKind === 'youtube') {
      try { return !(tvYtPlayer && tvYtReady && tvYtPlayer.getPlayerState() === 1); } catch (e) { return false; }
    }
    return el.tvVideo.paused;
  }

  function isTvMuted() {
    if (tvStageKind === 'youtube') {
      try { return !!(tvYtPlayer && tvYtReady && tvYtPlayer.isMuted()); } catch (e) { return false; }
    }
    return !!el.tvVideo.muted;
  }

  function renderTvOsdLabels() {
    var kindMap = {
      'file-mirror': 'kindMirror',
      'screen': 'kindScreen',
      'file-transfer': 'kindMp4',
      'youtube': 'kindYoutube',
      'url': 'kindUrl'
    };
    el.tvOsdKind.textContent = kindMap[tvStageKind] ? t(kindMap[tvStageKind]) : '';
    el.tvOsdTitle.textContent = tvStageTitle;
    el.tvCtlPlayLabel.textContent = t(isTvPaused() ? 'play' : 'pause');
    el.tvCtlMuteLabel.textContent = t(isTvMuted() ? 'unmute' : 'mute');
    var showSeek = tvStageKind !== 'screen';
    el.tvCtlRew.hidden = !showSeek;
    el.tvCtlFf.hidden = !showSeek;
    el.tvCtlPlay.hidden = !showSeek;
  }

  function updateTvProgressUi() {
    var cur = 0;
    var dur = 0;
    if (tvStageKind === 'file-mirror') {
      cur = tvMirrorTime;
      dur = tvMirrorDuration;
    } else if (tvStageKind === 'file-transfer' || tvStageKind === 'url') {
      cur = el.tvVideo.currentTime || 0;
      dur = el.tvVideo.duration || 0;
    } else if (tvStageKind === 'youtube') {
      cur = getYtTime(tvYtPlayer);
      dur = getYtDuration(tvYtPlayer);
    }
    if (isFiniteNum(dur) && dur > 0) {
      var pct = Math.max(0, Math.min(100, (cur / dur) * 100));
      el.tvOsdProgressFill.style.width = pct.toFixed(2) + '%';
      el.tvOsdTime.textContent = formatTime(cur) + ' / ' + formatTime(dur);
      el.tvOsdProgressWrap.hidden = false;
    } else {
      el.tvOsdProgressWrap.hidden = true;
    }
  }

  function showTvOsd(keepOpen) {
    if (!tvStageKind) return;
    el.tvStage.className = 'tv-stage';
    if (tvOsdTimer) {
      clearTimeout(tvOsdTimer);
      tvOsdTimer = null;
    }
    if (keepOpen || !el.tvUnmuteOverlay.hidden || !el.tvMediaError.hidden) return;
    if (tvStageKind !== 'screen' && isTvPaused()) return;
    tvOsdTimer = setTimeout(function () {
      if (!tvStageKind || !el.tvUnmuteOverlay.hidden || !el.tvMediaError.hidden) return;
      if (tvStageKind !== 'screen' && isTvPaused()) return;
      el.tvStage.className = 'tv-stage osd-hidden';
    }, OSD_HIDE_MS);
  }

  function tvMediaAction(action, delta) {
    if (!tvStageKind) return;
    showTvOsd();
    if (tvStageKind === 'screen') {
      if (action === 'stop') closeTvStage(true);
      else showTvToast(t('toastScreenNoSeek'));
      return;
    }

    if (action === 'stop') {
      closeTvStage(true);
      return;
    }

    if (tvStageKind === 'file-mirror') {
      if (action === 'toggle') action = tvMirrorPaused ? 'play' : 'pause';
      if (action === 'play') {
        tvMirrorPaused = false;
        sendCtrl({ type: 'remote-cmd', action: 'play' });
        showTvToast('▶ ' + t('toastPlay'));
      } else if (action === 'pause') {
        tvMirrorPaused = true;
        sendCtrl({ type: 'remote-cmd', action: 'pause' });
        showTvToast('⏸ ' + t('toastPause'));
      } else if (action === 'seek-delta') {
        sendCtrl({ type: 'remote-cmd', action: 'seek-delta', delta: delta });
        showTvToast((delta < 0 ? '⏪ ' : '⏩ +') + delta + 's');
      }
      renderTvOsdLabels();
      return;
    }

    if (tvStageKind === 'youtube') {
      if (!tvYtPlayer || !tvYtReady) return;
      try {
        if (action === 'toggle') action = tvYtPlayer.getPlayerState() === 1 ? 'pause' : 'play';
        if (action === 'play') {
          tvYtPlayer.playVideo();
          sendCtrl({ type: 'sync', scope: 'youtube', action: 'play', time: getYtTime(tvYtPlayer), rate: getYtRate(tvYtPlayer) });
          showTvToast('▶ ' + t('toastPlay'));
        } else if (action === 'pause') {
          tvYtPlayer.pauseVideo();
          sendCtrl({ type: 'sync', scope: 'youtube', action: 'pause', time: getYtTime(tvYtPlayer), rate: getYtRate(tvYtPlayer) });
          showTvToast('⏸ ' + t('toastPause'));
        } else if (action === 'seek-delta') {
          var nt = Math.max(0, getYtTime(tvYtPlayer) + delta);
          tvSuppressSyncUntil = Date.now() + 900;
          tvYtPlayer.seekTo(nt, true);
          tvYtLastTime = nt;
          sendCtrl({ type: 'sync', scope: 'youtube', action: 'seek', time: nt, rate: getYtRate(tvYtPlayer) });
          showTvToast((delta < 0 ? '⏪ ' : '⏩ +') + delta + 's');
        }
      } catch (e) { /* ignore */ }
      renderTvOsdLabels();
      return;
    }

    /* 'file-transfer' or 'url' */
    var v = el.tvVideo;
    if (action === 'toggle') action = v.paused ? 'play' : 'pause';
    if (action === 'play') {
      attemptTvVideoPlay();
      sendCtrl({ type: 'sync', scope: tvStageKind, action: 'play', time: v.currentTime, rate: v.playbackRate });
      showTvToast('▶ ' + t('toastPlay'));
    } else if (action === 'pause') {
      v.pause();
      sendCtrl({ type: 'sync', scope: tvStageKind, action: 'pause', time: v.currentTime, rate: v.playbackRate });
      showTvToast('⏸ ' + t('toastPause'));
    } else if (action === 'seek-delta') {
      var target = Math.max(0, (v.currentTime || 0) + delta);
      if (isFiniteNum(v.duration) && v.duration > 0) target = Math.min(v.duration, target);
      v.currentTime = target;
      sendCtrl({ type: 'sync', scope: tvStageKind, action: 'seek', time: target, rate: v.playbackRate });
      showTvToast((delta < 0 ? '⏪ ' : '⏩ +') + delta + 's');
      updateTvProgressUi();
    }
    renderTvOsdLabels();
  }

  function toggleTvMute() {
    if (tvStageKind === 'youtube' && tvYtPlayer && tvYtReady) {
      try {
        if (tvYtPlayer.isMuted()) {
          tvYtPlayer.unMute();
          tvYtPlayer.setVolume(100);
          tvAudioUnlocked = true;
          hideTvUnmuteOverlay();
        } else {
          tvYtPlayer.mute();
        }
      } catch (e) { /* ignore */ }
    } else {
      el.tvVideo.muted = !el.tvVideo.muted;
      if (!el.tvVideo.muted) {
        el.tvVideo.volume = 1;
        tvAudioUnlocked = true;
        hideTvUnmuteOverlay();
      }
    }
    renderTvUnlockBtn();
    renderTvOsdLabels();
    showTvOsd();
  }

  /* ---- TV Incoming Web Link Overlay ---- */
  function onTvWebLink(msg) {
    var info = sanitizeHttpUrl(msg.url, false);
    if (!info) return;
    var title = sanitizeText(msg.title || '', 80);
    addRecentLink(STORAGE_KEYS.tvLinks, info, title);
    renderTvRecentLinks();

    el.tvLinkHost.textContent = info.host;
    if (title) {
      el.tvLinkTitle.textContent = title;
      el.tvLinkTitle.hidden = false;
    } else {
      el.tvLinkTitle.textContent = '';
      el.tvLinkTitle.hidden = true;
    }
    el.tvLinkUrl.textContent = info.href;
    el.tvLinkOpen.setAttribute('href', info.href);
    el.tvLinkNewtab.setAttribute('href', info.href);
    el.tvLinkOverlay.hidden = false;
    safeFocus(el.tvLinkOpen);
    setTimeout(function () {
      if (!el.tvLinkOverlay.hidden) safeFocus(el.tvLinkOpen);
    }, 80);
  }

  function dismissTvLinkOverlay() {
    el.tvLinkOverlay.hidden = true;
    if (!el.tvUnmuteOverlay.hidden) safeFocus(el.tvUnmuteBtn);
    else if (tvStageKind) safeFocus(el.tvCtlPlay);
    else safeFocus(el.tvUnlockAudioBtn);
  }

  /* ---- LG Magic Remote & D-pad handler ---- */
  function moveFocusInList(nodes, step) {
    var visible = [];
    for (var i = 0; i < nodes.length; i++) {
      if (nodes[i] && !nodes[i].hidden && !nodes[i].disabled) visible.push(nodes[i]);
    }
    if (!visible.length) return false;
    var idx = visible.indexOf(doc.activeElement);
    if (idx < 0) {
      safeFocus(visible[0]);
      return true;
    }
    var next = (idx + step + visible.length) % visible.length;
    safeFocus(visible[next]);
    return true;
  }

  function onTvKeyDown(e) {
    if (mode !== 'tv') return;
    var code = e.keyCode || e.which || 0;
    var key = e.key || '';
    var isBack = code === 461 || code === 10009 || code === 27 || key === 'GoBack' || key === 'BrowserBack';
    var isEnter = code === 13 || key === 'Enter';
    var isSpace = code === 32 || key === ' ';
    var isPlay = code === 415 || key === 'MediaPlay';
    var isPause = code === 19 || key === 'MediaPause';
    var isPlayPause = code === 179 || key === 'MediaPlayPause';
    var isStop = code === 413 || key === 'MediaStop';
    var isRew = code === 412 || key === 'MediaRewind';
    var isFf = code === 417 || key === 'MediaFastForward';

    /* Incoming web link dialog takes top priority. */
    if (!el.tvLinkOverlay.hidden) {
      var linkBtns = [el.tvLinkOpen, el.tvLinkNewtab, el.tvLinkDismiss];
      if (isBack) {
        e.preventDefault();
        dismissTvLinkOverlay();
      } else if (code === 37 || code === 38) {
        e.preventDefault();
        moveFocusInList(linkBtns, -1);
      } else if (code === 39 || code === 40) {
        e.preventDefault();
        moveFocusInList(linkBtns, 1);
      } else if (isEnter && linkBtns.indexOf(doc.activeElement) < 0) {
        e.preventDefault();
        el.tvLinkOpen.click();
      }
      return;
    }

    if (!tvStageKind) return;

    /* Media error overlay. */
    if (!el.tvMediaError.hidden) {
      if (isBack) {
        e.preventDefault();
        closeTvStage(true);
      } else if (code === 37 || code === 39) {
        e.preventDefault();
        moveFocusInList([el.tvMediaErrorOpen, el.tvMediaErrorClose], code === 37 ? -1 : 1);
      }
      return;
    }

    /* Autoplay unmute overlay. */
    if (!el.tvUnmuteOverlay.hidden) {
      if (isEnter || isSpace) {
        e.preventDefault();
        confirmTvUnmute();
        return;
      }
      if (isBack) {
        e.preventDefault();
        if (!exitFullscreenIfActive()) closeTvStage(true);
        return;
      }
    }

    /* Magic Remote media keys. */
    if (isPlay) { e.preventDefault(); tvMediaAction('play'); return; }
    if (isPause) { e.preventDefault(); tvMediaAction('pause'); return; }
    if (isPlayPause) { e.preventDefault(); tvMediaAction('toggle'); return; }
    if (isStop) { e.preventDefault(); tvMediaAction('stop'); return; }
    if (isRew) { e.preventDefault(); tvMediaAction('seek-delta', -10); return; }
    if (isFf) { e.preventDefault(); tvMediaAction('seek-delta', 10); return; }
    if (isBack) {
      e.preventDefault();
      if (!exitFullscreenIfActive()) closeTvStage(true);
      return;
    }

    var osdWasHidden = el.tvStage.className.indexOf('osd-hidden') >= 0;
    var osdBtns = [el.tvCtlRew, el.tvCtlPlay, el.tvCtlFf, el.tvCtlMute, el.tvCtlFs, el.tvCtlClose];
    var focusedInOsd = osdBtns.indexOf(doc.activeElement) >= 0;

    if (code === 37 || code === 39) {
      e.preventDefault();
      if (!osdWasHidden && focusedInOsd) {
        moveFocusInList(osdBtns, code === 37 ? -1 : 1);
        showTvOsd();
      } else {
        tvMediaAction('seek-delta', code === 37 ? -10 : 10);
      }
      return;
    }
    if (code === 38 || code === 40) {
      e.preventDefault();
      showTvOsd();
      if (!focusedInOsd) {
        safeFocus(el.tvCtlPlay.hidden ? el.tvCtlMute : el.tvCtlPlay);
      }
      return;
    }
    if (isSpace && !focusedInOsd) {
      e.preventDefault();
      tvMediaAction('toggle');
      return;
    }
    showTvOsd();
  }

  /* ==================== PHONE / PC SENDER MODE ==================== */
  function initPhoneMode(autoRoom) {
    var saved = storageGet(STORAGE_KEYS.lastRoom);
    if (isValidRoomCode(autoRoom)) {
      el.phoneRoomInput.value = autoRoom;
      phoneAutoConnectRoom = autoRoom;
    } else if (isValidRoomCode(saved)) {
      el.phoneRoomInput.value = saved;
      phoneAutoConnectRoom = '';
    } else {
      phoneAutoConnectRoom = '';
    }

    updateScreenSupportUi();
    el.linkPasteBtn.hidden = !(navigator.clipboard && typeof navigator.clipboard.readText === 'function');
    renderPhoneRecentLinks();
    renderPhoneMuteBtn();
    renderFileCastUi();
    renderPhoneConnButtons();
    renderActiveBar();
    setPhoneHint('');

    if (!hasWebRtc()) {
      setPhoneStatus('error', 'phoneError');
      showBanner('noWebRtc', null, true, null);
      return;
    }

    setPhoneStatus('loading', phoneAutoConnectRoom ? 'phoneConnecting' : 'phoneLoading',
      phoneAutoConnectRoom ? { code: phoneAutoConnectRoom } : null);

    onWindowLoaded(function () {
      if (mode !== 'phone') return;
      loadPeerJs(function (err) {
        if (mode !== 'phone') return;
        if (err) {
          setPhoneStatus('error', 'phoneError');
          showBanner('peerLoadFail', null, true, function () {
            hideBanner();
            if (phoneAutoConnectRoom) connectToRoom(phoneAutoConnectRoom);
            else initPhoneMode('');
          });
          return;
        }
        hideBanner();
        if (phoneAutoConnectRoom) {
          var code = phoneAutoConnectRoom;
          phoneAutoConnectRoom = '';
          connectToRoom(code);
        } else if (!isConnected()) {
          setPhoneStatus('idle', 'phoneIdle');
        }
      });
    });
  }

  function updateScreenSupportUi() {
    var mobile = isMobileUa(navigator.userAgent, navigator.platform, navigator.maxTouchPoints);
    var hasApi = !!(navigator.mediaDevices && typeof navigator.mediaDevices.getDisplayMedia === 'function');
    var supported = !mobile && hasApi;
    el.screenSupported.hidden = !supported;
    el.screenUnsupported.hidden = supported;
  }

  function renderPhoneConnButtons() {
    var connected = isConnected();
    el.phoneConnectBtn.hidden = connected;
    el.phoneDisconnectBtn.hidden = !connected;
    el.phoneRoomInput.disabled = connected;
    renderFileCastUi();
  }

  function connectToRoom(rawCode) {
    var code = String(rawCode || '').replace(/\D/g, '').slice(0, 4);
    el.phoneRoomInput.value = code;
    if (!isValidRoomCode(code)) {
      setPhoneHint(t('phoneEnterCode'));
      safeFocus(el.phoneRoomInput);
      return;
    }
    if (!hasWebRtc()) {
      showBanner('noWebRtc', null, true, null);
      return;
    }

    phoneTargetRoom = code;
    storageSet(STORAGE_KEYS.lastRoom, code);
    setPhoneHint('');
    setPhoneStatus('loading', 'phoneConnecting', { code: code });
    el.phoneConnectBtn.disabled = true;

    loadPeerJs(function (err) {
      if (mode !== 'phone') return;
      if (err) {
        el.phoneConnectBtn.disabled = false;
        setPhoneStatus('error', 'phoneError');
        showBanner('peerLoadFail', null, true, function () {
          hideBanner();
          connectToRoom(code);
        });
        return;
      }
      hideBanner();
      ensureSenderPeer(function (p) {
        if (!p || mode !== 'phone') {
          el.phoneConnectBtn.disabled = false;
          return;
        }
        openSenderControlConnection(p, code);
      });
    });
  }

  function ensureSenderPeer(cb) {
    if (peer && !peer.destroyed && peer.open) {
      cb(peer);
      return;
    }
    destroyPeer();
    var p;
    try {
      p = new window.Peer(undefined, {
        config: { iceServers: ICE_SERVERS },
        debug: 0
      });
    } catch (e) {
      setPhoneStatus('error', 'phoneError');
      cb(null);
      return;
    }
    peer = p;
    var called = false;

    p.on('open', function () {
      if (p !== peer || mode !== 'phone') return;
      peerReconnectAttempts = 0;
      if (!called) {
        called = true;
        cb(p);
      }
    });

    p.on('disconnected', function () {
      if (p !== peer || mode !== 'phone') return;
      schedulePeerReconnect(p);
    });

    p.on('error', function (e) {
      if (p !== peer || mode !== 'phone') return;
      var errType = e && e.type ? e.type : '';
      if (errType === 'peer-unavailable') {
        if (phoneConnectTimer) { clearTimeout(phoneConnectTimer); phoneConnectTimer = null; }
        el.phoneConnectBtn.disabled = false;
        setPhoneStatus('error', 'phoneError');
        setPhoneHint(t('phoneRoomNotFound', { code: phoneTargetRoom }));
        return;
      }
      if (!called) {
        called = true;
        setPhoneStatus('error', 'phoneError');
        cb(null);
      }
    });
  }

  function openSenderControlConnection(p, code) {
    if (ctrlConn) {
      try { ctrlConn.close(); } catch (e) { /* ignore */ }
      ctrlConn = null;
    }
    if (phoneConnectTimer) clearTimeout(phoneConnectTimer);

    var conn = p.connect(PEER_PREFIX + code, {
      reliable: true,
      serialization: 'json',
      metadata: { kind: 'control' }
    });
    ctrlConn = conn;

    phoneConnectTimer = setTimeout(function () {
      if (ctrlConn !== conn || conn.open) return;
      try { conn.close(); } catch (e) { /* ignore */ }
      ctrlConn = null;
      el.phoneConnectBtn.disabled = false;
      setPhoneStatus('error', 'phoneError');
      setPhoneHint(t('phoneConnectTimeout', { code: code }));
      renderPhoneConnButtons();
    }, 12000);

    conn.on('open', function () {
      if (ctrlConn !== conn || mode !== 'phone') return;
      if (phoneConnectTimer) { clearTimeout(phoneConnectTimer); phoneConnectTimer = null; }
      el.phoneConnectBtn.disabled = false;
      setPhoneHint('');
      setPhoneStatus('connected', 'phoneConnected', { code: code });
      renderPhoneConnButtons();
      startStatsLoop();
    });

    conn.on('data', function (msg) {
      if (ctrlConn !== conn || mode !== 'phone') return;
      onSenderControlMessage(msg);
    });

    function onClosed() {
      if (ctrlConn !== conn) return;
      var wasOpen = phoneStatus.state === 'connected';
      ctrlConn = null;
      if (phoneConnectTimer) { clearTimeout(phoneConnectTimer); phoneConnectTimer = null; }
      el.phoneConnectBtn.disabled = false;
      stopSenderCast(false);
      stopStatsLoop();
      renderPhoneConnButtons();
      if (wasOpen && mode === 'phone') {
        setPhoneStatus('idle', 'phoneIdle');
        setPhoneHint(t('phoneDisconnected'));
      }
    }

    conn.on('close', onClosed);
    conn.on('error', onClosed);
  }

  function disconnectPhone() {
    stopSenderCast(true);
    if (ctrlConn) {
      var c = ctrlConn;
      ctrlConn = null;
      try { c.close(); } catch (e) { /* ignore */ }
    }
    stopStatsLoop();
    el.phoneConnectBtn.disabled = false;
    setPhoneStatus('idle', 'phoneIdle');
    setPhoneHint('');
    renderPhoneConnButtons();
  }

  function onSenderControlMessage(msg) {
    if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return;
    switch (msg.type) {
      case 'remote-cmd':
        onSenderRemoteCmd(msg);
        break;
      case 'file-accept':
        onSenderFileAccept(msg);
        break;
      case 'file-ready':
        onSenderFileReady(msg);
        break;
      case 'file-cancel':
        if (outgoingTransfer && (!msg.id || msg.id === outgoingTransfer.id)) {
          cancelOutgoingTransfer(false);
          setNotice(el.fileTransferWarn, t('transferCancelled'), 'warn');
        }
        break;
      case 'file-error':
        if (outgoingTransfer && (!msg.id || msg.id === outgoingTransfer.id)) {
          cancelOutgoingTransfer(false);
          setNotice(el.fileTransferWarn, t('transferFailed'), 'error');
        }
        break;
      case 'sync':
        onSenderSync(msg);
        break;
    }
  }

  function onSenderRemoteCmd(msg) {
    var action = msg.action;
    if (action === 'stop') {
      if (activeCast) {
        stopSenderCast(false);
        showPhoneToast(t('tvStopped'));
      }
      return;
    }
    if (activeCast === 'file-mirror') {
      var v = el.senderFileVideo;
      if (action === 'play') {
        try { handlePromise(v.play()); } catch (e) { /* ignore */ }
      } else if (action === 'pause') {
        v.pause();
      } else if (action === 'toggle') {
        if (v.paused) { try { handlePromise(v.play()); } catch (e) { /* ignore */ } }
        else v.pause();
      } else if (action === 'seek-delta' && isFiniteNum(msg.delta)) {
        var target = Math.max(0, (v.currentTime || 0) + msg.delta);
        if (isFiniteNum(v.duration) && v.duration > 0) target = Math.min(v.duration, target);
        v.currentTime = target;
      }
      sendFileMirrorMeta();
    }
  }

  function onSenderSync(msg) {
    var action = msg.action;
    var time = isFiniteNum(msg.time) && msg.time >= 0 ? msg.time : null;
    var rate = msg.rate !== undefined ? normalizeRate(msg.rate) : null;

    if (msg.scope === 'file-transfer' && activeCast === 'file-transfer') {
      applySyncToVideo(el.senderFileVideo, action, time, rate);
    } else if (msg.scope === 'url' && activeCast === 'url') {
      applySyncToVideo(el.senderUrlVideo, action, time, rate);
      if (rate !== null) el.urlRateSelect.value = String(rate);
    } else if (msg.scope === 'youtube' && activeCast === 'youtube' && senderYtPlayer && senderYtReady) {
      senderSuppressSyncUntil = Date.now() + 1200;
      try {
        if (rate !== null && Math.abs(getYtRate(senderYtPlayer) - rate) > 0.01) {
          senderYtPlayer.setPlaybackRate(rate);
          el.urlRateSelect.value = String(rate);
        }
        if (time !== null && (action === 'seek' || Math.abs(getYtTime(senderYtPlayer) - time) > 1.5)) {
          senderYtPlayer.seekTo(time, true);
          senderYtLastTime = time;
        }
        if (action === 'play') senderYtPlayer.playVideo();
        else if (action === 'pause') senderYtPlayer.pauseVideo();
      } catch (e) { /* ignore */ }
    }
  }

  function applySyncToVideo(video, action, time, rate) {
    senderSuppressSyncUntil = Date.now() + 900;
    try {
      if (rate !== null && Math.abs(video.playbackRate - rate) > 0.01) {
        video.playbackRate = rate;
      }
      if (time !== null && (action === 'seek' || Math.abs(video.currentTime - time) > 0.8)) {
        video.currentTime = time;
      }
      if (action === 'play') handlePromise(video.play());
      else if (action === 'pause') video.pause();
    } catch (e) { /* ignore */ }
  }

  /* ---- Sender tabs ---- */
  function selectPane(name) {
    activePane = name;
    var tabs = toArray(doc.querySelectorAll('.sender-tabs [role="tab"]'));
    for (var i = 0; i < tabs.length; i++) {
      var paneName = tabs[i].getAttribute('data-pane');
      var sel = paneName === name;
      tabs[i].setAttribute('aria-selected', sel ? 'true' : 'false');
      var pane = byId('pane-' + paneName);
      if (pane) pane.hidden = !sel;
    }
  }

  function setActiveCast(kind, vars) {
    activeCast = kind;
    activeCastLabelVars = vars || null;
    renderActiveBar();
    renderFileCastUi();
    el.screenStartBtn.hidden = activeCast === 'screen';
    el.screenStopBtn.hidden = activeCast !== 'screen';
    el.urlStopBtn.hidden = !(activeCast === 'url' || activeCast === 'youtube');
    updateWakeLock(!!activeCast);
  }

  function renderActiveBar() {
    if (!activeCast) {
      el.phoneActiveBar.hidden = true;
      return;
    }
    var keyMap = {
      'file-mirror': 'activeFileMirror',
      'file-sending': 'activeFileSending',
      'file-transfer': 'activeFileTransfer',
      'screen': 'activeScreen',
      'youtube': 'activeYoutube',
      'url': 'activeUrl'
    };
    el.phoneActiveText.textContent = t(keyMap[activeCast] || 'activeFileMirror', activeCastLabelVars);
    el.phoneActiveBar.hidden = false;
  }

  function stopSenderCast(notifyTv) {
    castToken++;
    if (notifyTv && isConnected()) {
      sendCtrl({ type: 'stop-cast' });
    }
    cancelOutgoingTransfer(false);
    stopCanvasFallback();
    disconnectCastAudioDest();

    if (outgoingCall) {
      var c = outgoingCall;
      outgoingCall = null;
      try { c.close(); } catch (e) { /* ignore */ }
    }
    if (outgoingStream) {
      var tracks = outgoingStream.getTracks();
      for (var i = 0; i < tracks.length; i++) {
        try { tracks[i].stop(); } catch (e) { /* ignore */ }
      }
      outgoingStream = null;
    }
    if (screenStream) {
      var sTracks = screenStream.getTracks();
      for (var j = 0; j < sTracks.length; j++) {
        try { sTracks[j].stop(); } catch (e) { /* ignore */ }
      }
      screenStream = null;
    }
    el.senderScreenVideo.srcObject = null;
    el.screenPreviewWrap.hidden = true;
    setNotice(el.screenAudioWarn, '');
    setNotice(el.fileCaptureNote, '');
    setNotice(el.phoneMuteHint, '');

    if (activeCast === 'url' || activeCast === 'youtube') {
      try { el.senderUrlVideo.pause(); } catch (e) { /* ignore */ }
      if (senderYtPlayer && senderYtReady) {
        try { senderYtPlayer.pauseVideo(); } catch (e) { /* ignore */ }
      }
    }
    setActiveCast('', null);
  }

  /* ==================== TAB 1: VIDEO FILE ==================== */
  /* Web Audio graph:
   *   senderFileVideo -> MediaElementAudioSourceNode (created ONCE per element)
   *     +-> fileLocalGain (0 when phoneMuted, 1 otherwise) -> audioCtx.destination
   *     +-> fileAudioDest (brand-new MediaStreamAudioDestinationNode on EVERY cast!)
   */
  function ensureFileAudioGraph() {
    var AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    try {
      if (!fileAudioCtx) {
        fileAudioCtx = new AudioCtx();
      }
      if (!fileAudioSource) {
        fileAudioSource = fileAudioCtx.createMediaElementSource(el.senderFileVideo);
        fileLocalGain = fileAudioCtx.createGain();
        fileAudioSource.connect(fileLocalGain);
        fileLocalGain.connect(fileAudioCtx.destination);
      }
      if (fileAudioCtx.state === 'suspended') {
        handlePromise(fileAudioCtx.resume());
      }
      applyLocalGain();
      return true;
    } catch (e) {
      return false;
    }
  }

  function applyLocalGain() {
    if (!fileLocalGain || !fileAudioCtx) return;
    var val = phoneMuted ? 0 : 1;
    try {
      fileLocalGain.gain.setValueAtTime(val, fileAudioCtx.currentTime);
    } catch (e) { /* ignore */ }
    fileLocalGain.gain.value = val;
  }

  function disconnectCastAudioDest() {
    if (!fileAudioDest) return;
    var old = fileAudioDest;
    fileAudioDest = null;
    if (fileAudioSource) {
      try { fileAudioSource.disconnect(old); } catch (e) { /* ignore */ }
    }
    try {
      var tracks = old.stream.getAudioTracks();
      for (var i = 0; i < tracks.length; i++) tracks[i].stop();
    } catch (e) { /* ignore */ }
  }

  function createFreshCastAudioTracks() {
    disconnectCastAudioDest();
    if (!ensureFileAudioGraph()) return [];
    if (typeof fileAudioCtx.createMediaStreamDestination !== 'function') return [];
    try {
      fileAudioDest = fileAudioCtx.createMediaStreamDestination();
      fileAudioSource.connect(fileAudioDest);
      return fileAudioDest.stream.getAudioTracks();
    } catch (e) {
      fileAudioDest = null;
      return [];
    }
  }

  function renderPhoneMuteBtn() {
    el.phoneMuteBtn.setAttribute('aria-pressed', phoneMuted ? 'true' : 'false');
    el.phoneMuteLabel.textContent = t(phoneMuted ? 'mutePhoneOn' : 'mutePhoneOff');
  }

  function togglePhoneMute() {
    phoneMuted = !phoneMuted;
    if (selectedFile || fileAudioSource) {
      if (ensureFileAudioGraph()) {
        if (phoneMuted && el.senderFileVideo.muted) {
          el.senderFileVideo.muted = false;
        }
      } else if (activeCast !== 'file-mirror') {
        el.senderFileVideo.muted = phoneMuted;
      }
    }
    renderPhoneMuteBtn();
    checkNativeMuteWarning();
  }

  function checkNativeMuteWarning() {
    if (activeCast === 'file-mirror' && (el.senderFileVideo.muted || el.senderFileVideo.volume === 0)) {
      setNotice(el.phoneMuteHint, t('nativeMuteWarn'), 'warn');
    } else {
      setNotice(el.phoneMuteHint, '');
    }
  }

  function onFileSelected(file) {
    if (!file) return;
    var wasCastingFile = activeCast === 'file-mirror' || activeCast === 'file-transfer' || activeCast === 'file-sending';
    if (wasCastingFile) {
      stopSenderCast(true);
      showPhoneToast(t('fileChangedStopped'));
    }
    if (selectedFileUrl) {
      try { URL.revokeObjectURL(selectedFileUrl); } catch (e) { /* ignore */ }
      selectedFileUrl = '';
    }
    selectedFile = file;
    selectedFileUrl = URL.createObjectURL(file);
    el.senderFileVideo.src = selectedFileUrl;
    el.senderFileVideo.load();
    el.filePreviewWrap.hidden = false;
    el.fileMetaName.textContent = file.name;
    el.fileMetaInfo.textContent = formatBytes(file.size);
    el.fileMeta.hidden = false;
    el.fileTransferProgress.hidden = true;
    setNotice(el.fileCaptureNote, '');
    setNotice(el.fileTransferWarn, '');
    renderFileCastUi();
  }

  function validateTransferFile() {
    if (!selectedFile) return '';
    if (!isMp4File(selectedFile.name, selectedFile.type)) return t('fileNotMp4');
    if (selectedFile.size > MAX_TRANSFER_BYTES) return t('fileTooBig', { size: formatBytes(selectedFile.size) });
    return '';
  }

  function renderFileCastUi() {
    var isMirror = fileDeliveryMode === 'mirror';
    el.fileModeMirror.setAttribute('aria-pressed', isMirror ? 'true' : 'false');
    el.fileModeTransfer.setAttribute('aria-pressed', isMirror ? 'false' : 'true');
    el.fileMirrorOpts.hidden = !isMirror;
    el.fileTransferOpts.hidden = isMirror;
    el.fileCastLabel.textContent = t(isMirror ? 'castMirror' : 'castTransfer');

    var transferErr = !isMirror ? validateTransferFile() : '';
    if (!isMirror && transferErr) {
      setNotice(el.fileTransferWarn, transferErr, 'warn');
    } else if (!isMirror && activeCast === 'file-transfer') {
      setNotice(el.fileTransferWarn, t('transferDone'), 'ok');
    } else if (isMirror || (el.fileTransferWarn.className.indexOf('is-error') < 0 && activeCast !== 'file-sending')) {
      setNotice(el.fileTransferWarn, '');
    }

    var isFileActive = activeCast === 'file-mirror' || activeCast === 'file-transfer' || activeCast === 'file-sending';
    el.fileCastBtn.hidden = isFileActive;
    el.fileCastBtn.disabled = !selectedFile || (!isMirror && !!transferErr);
    el.fileStopBtn.hidden = !isFileActive;
    el.fileSyncBtn.hidden = activeCast !== 'file-transfer';
  }

  function stopCanvasFallback() {
    if (!canvasFallback) return;
    var cf = canvasFallback;
    canvasFallback = null;
    if (cf.rafId) cancelAnimationFrame(cf.rafId);
    if (cf.onSeek) el.senderFileVideo.removeEventListener('seeked', cf.onSeek);
    if (cf.onMeta) el.senderFileVideo.removeEventListener('loadedmetadata', cf.onMeta);
  }

  function resizeCanvasFallback() {
    if (!canvasFallback) return;
    var preset = QUALITY_PRESETS[fileQuality] || QUALITY_PRESETS['720'];
    var v = el.senderFileVideo;
    var dims = computeScaledSize(v.videoWidth, v.videoHeight, preset.w, preset.h);
    if (canvasFallback.canvas.width !== dims.w || canvasFallback.canvas.height !== dims.h) {
      canvasFallback.canvas.width = dims.w;
      canvasFallback.canvas.height = dims.h;
    }
  }

  function createCanvasVideoStream(video) {
    stopCanvasFallback();
    var canvas = doc.createElement('canvas');
    if (typeof canvas.captureStream !== 'function') return null;
    var ctx = canvas.getContext('2d');
    if (!ctx) return null;

    var preset = QUALITY_PRESETS[fileQuality] || QUALITY_PRESETS['720'];
    var dims = computeScaledSize(video.videoWidth, video.videoHeight, preset.w, preset.h);
    canvas.width = dims.w;
    canvas.height = dims.h;

    var cf = { canvas: canvas, ctx: ctx, rafId: 0, lastDraw: 0, onSeek: null, onMeta: null };
    canvasFallback = cf;

    function drawOnce() {
      if (canvasFallback !== cf || video.readyState < 2) return;
      try {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      } catch (e) { /* ignore */ }
    }

    function tick(now) {
      if (canvasFallback !== cf) return;
      if (!video.paused && !video.ended && video.readyState >= 2) {
        if (!cf.lastDraw || now - cf.lastDraw >= 32) {
          cf.lastDraw = now;
          drawOnce();
        }
      }
      cf.rafId = requestAnimationFrame(tick);
    }

    cf.onSeek = drawOnce;
    cf.onMeta = function () { resizeCanvasFallback(); drawOnce(); };
    video.addEventListener('seeked', cf.onSeek);
    video.addEventListener('loadedmetadata', cf.onMeta);
    drawOnce();
    cf.rafId = requestAnimationFrame(tick);

    try {
      return canvas.captureStream(preset.fps);
    } catch (e) {
      stopCanvasFallback();
      return null;
    }
  }

  function applyVideoSenderQuality(call, qualityKey, srcW, srcH) {
    if (!call || !call.peerConnection) return;
    var preset = QUALITY_PRESETS[qualityKey] || QUALITY_PRESETS['720'];
    var pc = call.peerConnection;
    if (typeof pc.getSenders !== 'function') return;
    var senders = pc.getSenders();
    for (var i = 0; i < senders.length; i++) {
      var sender = senders[i];
      if (!sender.track || sender.track.kind !== 'video') continue;
      if (typeof sender.getParameters !== 'function' || typeof sender.setParameters !== 'function') continue;
      try {
        var params = sender.getParameters();
        if (!params.encodings || !params.encodings.length) {
          params.encodings = [{}];
        }
        var dims = computeScaledSize(srcW || preset.w, srcH || preset.h, preset.w, preset.h);
        params.encodings[0].maxBitrate = preset.bitrate;
        params.encodings[0].maxFramerate = preset.fps;
        params.encodings[0].scaleResolutionDownBy = canvasFallback ? 1 : dims.scaleDown;
        handlePromise(sender.setParameters(params));
      } catch (e) { /* ignore */ }
    }
  }

  function scheduleQualityApply(call, getQuality, getDims) {
    function run() {
      if (outgoingCall !== call) return;
      var d = getDims();
      applyVideoSenderQuality(call, getQuality(), d.w, d.h);
      if (activeCast === 'file-mirror') sendFileMirrorMeta();
    }
    setTimeout(run, 400);
    setTimeout(run, 1800);
    if (call.peerConnection && call.peerConnection.addEventListener) {
      call.peerConnection.addEventListener('iceconnectionstatechange', function () {
        if (outgoingCall !== call || !call.peerConnection) return;
        var st = call.peerConnection.iceConnectionState;
        if (st === 'connected' || st === 'completed') run();
      });
    }
  }

  function sendFileMirrorMeta() {
    if (activeCast !== 'file-mirror' || !selectedFile) return;
    var v = el.senderFileVideo;
    sendCtrl({
      type: 'cast-meta',
      kind: 'file-mirror',
      title: selectedFile.name,
      paused: !!v.paused,
      time: isFiniteNum(v.currentTime) ? v.currentTime : 0,
      duration: isFiniteNum(v.duration) ? v.duration : 0
    });
  }

  function startFileMirror() {
    if (!selectedFile) { showPhoneToast(t('needFile')); return; }
    if (!isConnected()) { showPhoneToast(t('needConnect')); safeFocus(el.phoneRoomInput); return; }

    stopSenderCast(false);
    var myToken = castToken;
    var v = el.senderFileVideo;
    var preset = QUALITY_PRESETS[fileQuality] || QUALITY_PRESETS['720'];

    /* Keep <video> unmuted so MediaElementAudioSourceNode feeds audio to the TV;
     * local phone silence is controlled independently by fileLocalGain.
     */
    v.muted = false;
    if (v.volume === 0) v.volume = 1;
    ensureFileAudioGraph();

    function beginCapture() {
      if (myToken !== castToken || !isConnected()) return;
      var capFn = v.captureStream || v.mozCaptureStream;
      var captured = null;
      if (typeof capFn === 'function') {
        try { captured = capFn.call(v, preset.fps); } catch (e) { captured = null; }
      }

      if (captured && captured.getVideoTracks().length > 0) {
        finishCapture(captured, false);
        return;
      }

      if (captured && typeof captured.addEventListener === 'function') {
        var done = false;
        var waitTimer = setTimeout(function () {
          if (done) return;
          done = true;
          useCanvas(captured);
        }, 500);
        captured.addEventListener('addtrack', function (ev) {
          if (done || !ev.track || ev.track.kind !== 'video') return;
          done = true;
          clearTimeout(waitTimer);
          finishCapture(captured, false);
        });
        return;
      }

      useCanvas(null);
    }

    function useCanvas(origCaptured) {
      if (myToken !== castToken || !isConnected()) return;
      var cStream = createCanvasVideoStream(v);
      if (!cStream || !cStream.getVideoTracks().length) {
        setNotice(el.fileCaptureNote, t('captureFailed'), 'error');
        return;
      }
      finishCapture(cStream, true, origCaptured);
    }

    function finishCapture(videoSourceStream, usedCanvas, fallbackAudioStream) {
      if (myToken !== castToken || !isConnected()) {
        stopCanvasFallback();
        return;
      }
      var out = new MediaStream();
      var vTrack = videoSourceStream.getVideoTracks()[0];
      if (!vTrack) {
        setNotice(el.fileCaptureNote, t('captureFailed'), 'error');
        return;
      }
      try { if ('contentHint' in vTrack) vTrack.contentHint = 'motion'; } catch (e) { /* ignore */ }
      out.addTrack(vTrack);

      /* Always build a brand-new MediaStreamAudioDestinationNode per cast. */
      var aTracks = createFreshCastAudioTracks();
      if (!aTracks.length) {
        var src = fallbackAudioStream || videoSourceStream;
        if (src && src.getAudioTracks) aTracks = src.getAudioTracks();
      }
      for (var i = 0; i < aTracks.length; i++) {
        out.addTrack(aTracks[i]);
      }

      outgoingStream = out;
      var call = peer.call(PEER_PREFIX + phoneTargetRoom, out, {
        sdpTransform: preferH264Sdp,
        metadata: { kind: 'file-mirror', title: selectedFile.name }
      });
      outgoingCall = call;

      call.on('close', function () {
        if (outgoingCall === call && activeCast === 'file-mirror') {
          stopSenderCast(false);
        }
      });

      setActiveCast('file-mirror', { name: selectedFile.name, q: fileQuality });
      if (usedCanvas) setNotice(el.fileCaptureNote, t('canvasFallback'), '');
      else setNotice(el.fileCaptureNote, '');
      checkNativeMuteWarning();
      sendFileMirrorMeta();
      scheduleQualityApply(call, function () { return fileQuality; }, function () {
        return { w: v.videoWidth, h: v.videoHeight };
      });
    }

    var playP = null;
    try { playP = v.play(); } catch (e) { /* ignore */ }
    if (!handlePromise(playP, beginCapture, beginCapture)) {
      beginCapture();
    }
  }

  /* ---- Tab 1 option: MP4 DataChannel chunk transfer ---- */
  function updateProgressUi(barEl, fillEl, metaEl, done, total, startedAt) {
    var pct = total > 0 ? Math.min(100, Math.floor((done / total) * 100)) : 0;
    fillEl.style.width = pct + '%';
    barEl.setAttribute('aria-valuenow', String(pct));
    var elapsed = Math.max(0.2, (Date.now() - startedAt) / 1000);
    var speed = done / elapsed;
    metaEl.textContent = t('transferProgress', {
      pct: pct,
      done: formatBytes(done),
      total: formatBytes(total),
      speed: formatBytes(speed)
    });
  }

  function startFileTransfer() {
    if (!selectedFile) { showPhoneToast(t('needFile')); return; }
    var err = validateTransferFile();
    if (err) { setNotice(el.fileTransferWarn, err, 'warn'); return; }
    if (!isConnected()) { showPhoneToast(t('needConnect')); safeFocus(el.phoneRoomInput); return; }

    stopSenderCast(false);
    try { el.senderFileVideo.pause(); } catch (e) { /* ignore */ }

    var id = generateId();
    outgoingTransfer = {
      id: id,
      file: selectedFile,
      conn: null,
      cancelled: false,
      startedAt: Date.now(),
      lastUi: 0,
      waitTimer: null
    };
    setNotice(el.fileTransferWarn, '');
    el.fileTransferFill.style.width = '0%';
    el.fileTransferBar.setAttribute('aria-valuenow', '0');
    el.fileTransferMeta.textContent = t('transferWaiting');
    el.fileTransferProgress.hidden = false;
    setActiveCast('file-sending', { name: selectedFile.name });

    sendCtrl({
      type: 'file-start',
      id: id,
      name: selectedFile.name,
      size: selectedFile.size,
      mime: 'video/mp4'
    });
  }

  function onSenderFileAccept(msg) {
    var tr = outgoingTransfer;
    if (!tr || tr.cancelled || msg.id !== tr.id || !peer) return;

    var fConn = peer.connect(PEER_PREFIX + phoneTargetRoom, {
      reliable: true,
      serialization: 'raw',
      metadata: { kind: 'file', transferId: tr.id }
    });
    tr.conn = fConn;

    fConn.on('open', function () {
      if (outgoingTransfer !== tr || tr.cancelled) return;
      tr.startedAt = Date.now();
      pumpFileTransfer(tr);
    });

    fConn.on('error', function () {
      if (outgoingTransfer !== tr || tr.cancelled) return;
      cancelOutgoingTransfer(true);
      setNotice(el.fileTransferWarn, t('transferFailed'), 'error');
    });
  }

  function pumpFileTransfer(tr) {
    var fConn = tr.conn;
    var dc = fConn.dataChannel;
    var chunkSize = DEFAULT_CHUNK_BYTES;
    try {
      var sctp = fConn.peerConnection && fConn.peerConnection.sctp;
      if (sctp && isFiniteNum(sctp.maxMessageSize) && sctp.maxMessageSize >= FAST_CHUNK_BYTES) {
        chunkSize = FAST_CHUNK_BYTES;
      }
    } catch (e) { /* ignore */ }

    if (dc) {
      try { dc.bufferedAmountLowThreshold = BUFFER_LOW_WATER; } catch (e) { /* ignore */ }
    }

    var file = tr.file;
    var fileOffset = 0;
    var sentBytes = 0;
    var sliceBuf = null;
    var slicePos = 0;
    var reader = new FileReader();

    function waitForDrain() {
      var resumed = false;
      function resume() {
        if (resumed) return;
        resumed = true;
        if (tr.waitTimer) { clearTimeout(tr.waitTimer); tr.waitTimer = null; }
        if (dc && dc.removeEventListener) dc.removeEventListener('bufferedamountlow', resume);
        if (outgoingTransfer === tr && !tr.cancelled) sendLoop();
      }
      if (dc && dc.addEventListener) dc.addEventListener('bufferedamountlow', resume);
      tr.waitTimer = setTimeout(resume, 120);
    }

    function readNextSlice() {
      if (outgoingTransfer !== tr || tr.cancelled) return;
      if (fileOffset >= file.size) {
        updateProgressUi(el.fileTransferBar, el.fileTransferFill, el.fileTransferMeta, file.size, file.size, tr.startedAt);
        sendCtrl({ type: 'file-end', id: tr.id });
        return;
      }
      var end = Math.min(file.size, fileOffset + READ_SLICE_BYTES);
      reader.onload = function () {
        if (outgoingTransfer !== tr || tr.cancelled) return;
        sliceBuf = reader.result;
        slicePos = 0;
        fileOffset = end;
        sendLoop();
      };
      reader.onerror = function () {
        if (outgoingTransfer !== tr || tr.cancelled) return;
        cancelOutgoingTransfer(true);
        setNotice(el.fileTransferWarn, t('transferFailed'), 'error');
      };
      reader.readAsArrayBuffer(file.slice(fileOffset, end));
    }

    function sendLoop() {
      if (outgoingTransfer !== tr || tr.cancelled || !fConn.open) return;
      while (sliceBuf && slicePos < sliceBuf.byteLength) {
        var buffered = dc ? dc.bufferedAmount : 0;
        if (buffered >= BUFFER_HIGH_WATER || (fConn.bufferSize && fConn.bufferSize > 0)) {
          waitForDrain();
          return;
        }
        var nextPos = Math.min(sliceBuf.byteLength, slicePos + chunkSize);
        var chunk = sliceBuf.slice(slicePos, nextPos);
        try {
          fConn.send(chunk);
        } catch (e) {
          cancelOutgoingTransfer(true);
          setNotice(el.fileTransferWarn, t('transferFailed'), 'error');
          return;
        }
        slicePos = nextPos;
        sentBytes += chunk.byteLength;
        var now = Date.now();
        if (now - tr.lastUi >= 120) {
          tr.lastUi = now;
          updateProgressUi(el.fileTransferBar, el.fileTransferFill, el.fileTransferMeta, sentBytes, file.size, tr.startedAt);
        }
      }
      sliceBuf = null;
      readNextSlice();
    }

    readNextSlice();
  }

  function onSenderFileReady(msg) {
    var tr = outgoingTransfer;
    if (!tr || msg.id !== tr.id) return;
    if (tr.waitTimer) clearTimeout(tr.waitTimer);
    if (tr.conn) {
      try { tr.conn.close(); } catch (e) { /* ignore */ }
    }
    outgoingTransfer = null;
    el.fileTransferProgress.hidden = true;
    setActiveCast('file-transfer', { name: tr.file.name });
    setNotice(el.fileTransferWarn, t('transferDone'), 'ok');

    var v = el.senderFileVideo;
    senderSuppressSyncUntil = Date.now() + 900;
    try { handlePromise(v.play()); } catch (e) { /* ignore */ }
    sendCtrl({
      type: 'sync',
      scope: 'file-transfer',
      action: 'sync',
      time: v.currentTime || 0,
      paused: false,
      rate: v.playbackRate || 1
    });
  }

  function cancelOutgoingTransfer(notifyTv) {
    if (!outgoingTransfer) return;
    var tr = outgoingTransfer;
    outgoingTransfer = null;
    tr.cancelled = true;
    if (tr.waitTimer) clearTimeout(tr.waitTimer);
    if (tr.conn) {
      try { tr.conn.close(); } catch (e) { /* ignore */ }
    }
    el.fileTransferProgress.hidden = true;
    if (notifyTv) sendCtrl({ type: 'file-cancel', id: tr.id });
    if (activeCast === 'file-sending') setActiveCast('', null);
  }

  /* ==================== TAB 2: SCREEN / TAB MIRRORING ==================== */
  function startScreenMirror() {
    if (!isConnected()) { showPhoneToast(t('needConnect')); safeFocus(el.phoneRoomInput); return; }
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== 'function') {
      updateScreenSupportUi();
      return;
    }

    var preset = QUALITY_PRESETS[screenQuality] || QUALITY_PRESETS['1080'];
    var wantAudio = !!el.screenAudioChk.checked;
    setNotice(el.screenAudioWarn, '');

    function onStream(stream) {
      if (!isConnected() || mode !== 'phone') {
        var ts = stream.getTracks();
        for (var i = 0; i < ts.length; i++) ts[i].stop();
        return;
      }
      stopSenderCast(false);
      screenStream = stream;
      var vTracks = stream.getVideoTracks();
      var vTrack = vTracks[0];
      if (vTrack) {
        try { if ('contentHint' in vTrack) vTrack.contentHint = 'motion'; } catch (e) { /* ignore */ }
        vTrack.onended = function () {
          if (screenStream === stream) stopSenderCast(true);
        };
      }
      if (wantAudio && stream.getAudioTracks().length === 0) {
        setNotice(el.screenAudioWarn, t('screenNoAudio'), 'warn');
      }
      el.senderScreenVideo.srcObject = stream;
      el.screenPreviewWrap.hidden = false;

      var title = (vTrack && vTrack.label) ? sanitizeText(vTrack.label, 120) : t('screenTitle');
      var call = peer.call(PEER_PREFIX + phoneTargetRoom, stream, {
        sdpTransform: preferH264Sdp,
        metadata: { kind: 'screen', title: title }
      });
      outgoingCall = call;
      call.on('close', function () {
        if (outgoingCall === call && activeCast === 'screen') stopSenderCast(false);
      });

      setActiveCast('screen', { q: screenQuality });
      scheduleQualityApply(call, function () { return screenQuality; }, function () {
        var settings = vTrack && vTrack.getSettings ? vTrack.getSettings() : {};
        return { w: settings.width || preset.w, h: settings.height || preset.h };
      });
    }

    function onError(err, retried) {
      var name = err && err.name ? err.name : '';
      if (name === 'NotAllowedError' || name === 'AbortError') {
        showPhoneToast(t('screenCancelled'));
        return;
      }
      if (!retried) {
        try {
          handlePromise(
            navigator.mediaDevices.getDisplayMedia({ video: true, audio: wantAudio }),
            onStream,
            function (e2) { onError(e2, true); }
          );
          return;
        } catch (e3) { /* fall through */ }
      }
      setNotice(el.screenAudioWarn, t('screenFailed'), 'error');
    }

    try {
      handlePromise(
        navigator.mediaDevices.getDisplayMedia({
          video: {
            width: { ideal: preset.w },
            height: { ideal: preset.h },
            frameRate: { ideal: preset.fps, max: preset.fps }
          },
          audio: wantAudio ? {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false
          } : false
        }),
        onStream,
        function (err) { onError(err, false); }
      );
    } catch (e) {
      onError(e, false);
    }
  }

  /* ==================== TAB 3: YOUTUBE / VIDEO URL ==================== */
  function destroySenderYouTube() {
    if (senderYtPollTimer) {
      clearInterval(senderYtPollTimer);
      senderYtPollTimer = null;
    }
    senderYtReady = false;
    senderYtPending = null;
    if (senderYtPlayer) {
      try { senderYtPlayer.destroy(); } catch (e) { /* ignore */ }
      senderYtPlayer = null;
    }
    clearNode(el.senderYtWrap);
    var holder = doc.createElement('div');
    holder.id = 'sender-yt-player';
    el.senderYtWrap.appendChild(holder);
  }

  function openSyncedUrl() {
    var info = sanitizeHttpUrl(el.urlInput.value, true);
    if (!info) {
      setNotice(el.urlNote, t('urlInvalid'), 'error');
      return;
    }
    if (!isConnected()) {
      showPhoneToast(t('needConnect'));
      safeFocus(el.phoneRoomInput);
      return;
    }

    stopSenderCast(false);
    setNotice(el.urlNote, '');
    el.urlRateSelect.value = '1';
    el.urlPlayerWrap.hidden = false;
    senderUrlHref = info.href;

    var yt = parseYouTubeUrl(info);
    if (yt) {
      senderUrlKind = 'youtube';
      el.senderUrlVideo.hidden = true;
      try { el.senderUrlVideo.pause(); el.senderUrlVideo.removeAttribute('src'); } catch (e) { /* ignore */ }
      el.senderYtWrap.hidden = false;
      setActiveCast('youtube', { name: yt.id });
      sendCtrl({ type: 'open-url', kind: 'youtube', videoId: yt.id, start: yt.start });
      startSenderYouTube(yt.id, yt.start);
      return;
    }

    senderUrlKind = 'url';
    destroySenderYouTube();
    el.senderYtWrap.hidden = true;
    el.senderUrlVideo.hidden = false;
    el.senderUrlVideo.muted = senderUrlMuted;
    el.senderUrlVideo.src = info.href;
    el.senderUrlVideo.load();
    if (isHlsUrl(info) && !el.senderUrlVideo.canPlayType('application/vnd.apple.mpegurl')) {
      setNotice(el.urlNote, t('urlHlsHint'), '');
    }
    setActiveCast('url', { name: info.host });
    sendCtrl({ type: 'open-url', kind: 'url', url: info.href });
    senderSuppressSyncUntil = Date.now() + 900;
    try { handlePromise(el.senderUrlVideo.play()); } catch (e) { /* ignore */ }
  }

  function startSenderYouTube(videoId, startSec) {
    senderYtPending = { id: videoId, start: startSec };
    loadYouTubeApi(function (err) {
      if (mode !== 'phone' || senderUrlKind !== 'youtube') return;
      if (senderYtPending) {
        videoId = senderYtPending.id;
        startSec = senderYtPending.start;
      }
      if (err) {
        setNotice(el.urlNote, t('ytLoadFail'), 'error');
        return;
      }
      if (senderYtPlayer && senderYtReady) {
        senderSuppressSyncUntil = Date.now() + 1200;
        senderYtPlayer.loadVideoById({ videoId: videoId, startSeconds: startSec });
        return;
      }
      destroySenderYouTube();
      senderYtPlayer = new window.YT.Player('sender-yt-player', {
        videoId: videoId,
        playerVars: {
          autoplay: 1,
          playsinline: 1,
          rel: 0,
          start: startSec,
          enablejsapi: 1,
          origin: window.location.origin || undefined
        },
        events: {
          onReady: function (ev) {
            if (mode !== 'phone' || senderUrlKind !== 'youtube') return;
            senderYtReady = true;
            if (senderUrlMuted) {
              try { ev.target.mute(); } catch (e) { /* ignore */ }
            }
            if (senderYtPollTimer) clearInterval(senderYtPollTimer);
            senderYtLastTime = getYtTime(senderYtPlayer);
            senderYtPollTimer = setInterval(function () {
              if (!senderYtPlayer || !senderYtReady || activeCast !== 'youtube') return;
              var cur = getYtTime(senderYtPlayer);
              var diff = Math.abs(cur - senderYtLastTime);
              senderYtLastTime = cur;
              if (diff > 2.8 && Date.now() >= senderSuppressSyncUntil) {
                sendCtrl({ type: 'sync', scope: 'youtube', action: 'seek', time: cur, rate: getYtRate(senderYtPlayer) });
              }
            }, 1000);
          },
          onStateChange: function (ev) {
            if (activeCast !== 'youtube' || Date.now() < senderSuppressSyncUntil) return;
            var cur = getYtTime(senderYtPlayer);
            var rate = getYtRate(senderYtPlayer);
            if (ev.data === 1) sendCtrl({ type: 'sync', scope: 'youtube', action: 'play', time: cur, rate: rate });
            else if (ev.data === 2) sendCtrl({ type: 'sync', scope: 'youtube', action: 'pause', time: cur, rate: rate });
          },
          onPlaybackRateChange: function (ev) {
            var r = normalizeRate(ev.data);
            el.urlRateSelect.value = String(r);
            if (activeCast !== 'youtube' || Date.now() < senderSuppressSyncUntil) return;
            sendCtrl({ type: 'sync', scope: 'youtube', action: 'rate', rate: r, time: getYtTime(senderYtPlayer) });
          },
          onError: function (ev) {
            setNotice(el.urlNote, t('ytEmbedErr', { code: ev && ev.data ? ev.data : '?' }), 'warn');
          }
        }
      });
    });
  }

  function senderUrlControl(action, delta) {
    if (senderUrlKind === 'youtube') {
      if (senderYtPlayer && senderYtReady) {
        try {
          if (action === 'toggle') {
            if (senderYtPlayer.getPlayerState() === 1) {
              senderYtPlayer.pauseVideo();
              sendCtrl({ type: 'sync', scope: 'youtube', action: 'pause', time: getYtTime(senderYtPlayer), rate: getYtRate(senderYtPlayer) });
            } else {
              senderYtPlayer.playVideo();
              sendCtrl({ type: 'sync', scope: 'youtube', action: 'play', time: getYtTime(senderYtPlayer), rate: getYtRate(senderYtPlayer) });
            }
          } else if (action === 'seek-delta') {
            var nt = Math.max(0, getYtTime(senderYtPlayer) + delta);
            senderSuppressSyncUntil = Date.now() + 900;
            senderYtPlayer.seekTo(nt, true);
            senderYtLastTime = nt;
            sendCtrl({ type: 'sync', scope: 'youtube', action: 'seek', time: nt, rate: getYtRate(senderYtPlayer) });
          } else if (action === 'sync') {
            sendCtrl({
              type: 'sync',
              scope: 'youtube',
              action: 'sync',
              time: getYtTime(senderYtPlayer),
              paused: senderYtPlayer.getPlayerState() !== 1,
              rate: getYtRate(senderYtPlayer)
            });
            showPhoneToast(t('toastSynced'));
          }
        } catch (e) { /* ignore */ }
      } else {
        sendCtrl({ type: 'sync', scope: 'youtube', action: action, delta: delta });
      }
      return;
    }

    if (senderUrlKind === 'url') {
      var v = el.senderUrlVideo;
      var localReady = v.readyState >= 1 && !v.error;
      if (!localReady) {
        /* e.g. .m3u8 on desktop Chrome: drive TV directly. */
        sendCtrl({ type: 'sync', scope: 'url', action: action, delta: delta });
        return;
      }
      if (action === 'toggle') {
        if (v.paused) {
          try { handlePromise(v.play()); } catch (e) { /* ignore */ }
          sendCtrl({ type: 'sync', scope: 'url', action: 'play', time: v.currentTime, rate: v.playbackRate });
        } else {
          v.pause();
          sendCtrl({ type: 'sync', scope: 'url', action: 'pause', time: v.currentTime, rate: v.playbackRate });
        }
      } else if (action === 'seek-delta') {
        var target = Math.max(0, (v.currentTime || 0) + delta);
        if (isFiniteNum(v.duration) && v.duration > 0) target = Math.min(v.duration, target);
        v.currentTime = target;
        sendCtrl({ type: 'sync', scope: 'url', action: 'seek', time: target, rate: v.playbackRate });
      } else if (action === 'sync') {
        sendCtrl({
          type: 'sync',
          scope: 'url',
          action: 'sync',
          time: v.currentTime || 0,
          paused: !!v.paused,
          rate: v.playbackRate || 1
        });
        showPhoneToast(t('toastSynced'));
      }
    }
  }

  /* ==================== TAB 4: SEND WEB LINK ==================== */
  function dispatchWebLink(rawUrl, rawTitle) {
    var info = sanitizeHttpUrl(rawUrl, true);
    if (!info) {
      setNotice(el.linkFeedback, t('linkInvalid'), 'error');
      return false;
    }
    var title = sanitizeText(rawTitle || '', 80);
    addRecentLink(STORAGE_KEYS.phoneLinks, info, title);
    renderPhoneRecentLinks();

    if (!isConnected()) {
      setNotice(el.linkFeedback, t('linkSavedOffline'), 'warn');
      return false;
    }
    sendCtrl({ type: 'web-link', url: info.href, title: title });
    setNotice(el.linkFeedback, t('linkSent'), 'ok');
    return true;
  }

  /* ==================== MODE SWITCHING ==================== */
  function setMode(nextMode, updateUrl, roomParam) {
    var target = nextMode === 'tv' ? 'tv' : 'phone';
    /* Clean up any previous mode state. */
    stopSenderCast(false);
    abortTvIncomingTransfer(false);
    closeTvStage(false);
    el.tvLinkOverlay.hidden = true;
    destroySenderYouTube();
    stopStatsLoop();
    destroyPeer();
    hideBanner();

    mode = target;
    body.className = 'tv-page ' + (mode === 'tv' ? 'mode-tv' : 'mode-phone');
    el.modeBtnTv.setAttribute('aria-pressed', mode === 'tv' ? 'true' : 'false');
    el.modeBtnPhone.setAttribute('aria-pressed', mode === 'phone' ? 'true' : 'false');
    el.viewTv.hidden = mode !== 'tv';
    el.viewPhone.hidden = mode !== 'phone';
    doc.title = t(mode === 'tv' ? 'pageTitleTv' : 'pageTitle');

    if (updateUrl && window.history && typeof window.history.replaceState === 'function') {
      try {
        window.history.replaceState(null, '', window.location.pathname + '?mode=' + mode);
      } catch (e) { /* ignore */ }
    }

    if (mode === 'tv') initTvMode(roomParam || '');
    else initPhoneMode(roomParam || '');
  }

  function detectInitialMode() {
    var m = (query.mode || '').toLowerCase();
    if (m === 'tv') return 'tv';
    if (m === 'phone' || m === 'sender' || m === 'pc') return 'phone';
    if (isValidRoomCode(query.room)) return 'phone';
    if (window.webOSSystem || window.PalmSystem || isSmartTvUa(navigator.userAgent)) return 'tv';
    return 'phone';
  }

  /* ==================== EVENT WIRING ==================== */
  function bindQualityGroup(groupEl, onSelect) {
    var btns = toArray(groupEl.querySelectorAll('[data-quality]'));
    for (var i = 0; i < btns.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          var q = btn.getAttribute('data-quality');
          if (!QUALITY_PRESETS[q]) return;
          for (var j = 0; j < btns.length; j++) {
            btns[j].setAttribute('aria-pressed', btns[j] === btn ? 'true' : 'false');
          }
          onSelect(q);
        });
      })(btns[i]);
    }
  }

  function bindEvents() {
    /* Language toggle */
    var langBtns = toArray(doc.querySelectorAll('.tv-lang button'));
    for (var i = 0; i < langBtns.length; i++) {
      (function (b) {
        b.addEventListener('click', function () {
          var l = b.getAttribute('data-lang');
          storageSet(STORAGE_KEYS.lang, l);
          applyLang(l);
        });
      })(langBtns[i]);
    }

    /* Mode toggle */
    el.modeBtnTv.addEventListener('click', function () {
      if (mode !== 'tv') setMode('tv', true, '');
    });
    el.modeBtnPhone.addEventListener('click', function () {
      if (mode !== 'phone') setMode('phone', true, '');
    });

    /* Banner */
    el.globalRetryBtn.addEventListener('click', function () {
      if (bannerRetryFn) bannerRetryFn();
    });
    el.globalDismissBtn.addEventListener('click', hideBanner);

    /* TV lobby buttons */
    el.tvUnlockAudioBtn.addEventListener('click', unlockTvAudio);
    el.tvNewCodeBtn.addEventListener('click', function () {
      var prev = tvRoomCode;
      var next = generateRoomCode();
      if (next === prev) next = generateRoomCode();
      tvRoomCode = next;
      tvIdRetryCount = 0;
      storageSet(STORAGE_KEYS.tvRoom, tvRoomCode);
      el.tvConnectedStrip.hidden = true;
      renderTvRoomAndQr();
      startTvPeer();
    });
    el.tvFullscreenBtn.addEventListener('click', function () {
      toggleFullscreen(doc.documentElement);
    });
    el.tvDisconnectBtn.addEventListener('click', function () {
      if (ctrlConn) {
        try { ctrlConn.close(); } catch (e) { /* ignore */ }
      }
    });
    el.tvTransferCancelBtn.addEventListener('click', function () {
      abortTvIncomingTransfer(true);
    });
    el.tvRecentClearBtn.addEventListener('click', function () {
      storageRemove(STORAGE_KEYS.tvLinks);
      renderTvRecentLinks();
    });

    /* TV stage & OSD */
    el.tvUnmuteBtn.addEventListener('click', confirmTvUnmute);
    el.tvMediaErrorClose.addEventListener('click', function () { closeTvStage(true); });
    el.tvCtlRew.addEventListener('click', function () { tvMediaAction('seek-delta', -10); });
    el.tvCtlPlay.addEventListener('click', function () { tvMediaAction('toggle'); });
    el.tvCtlFf.addEventListener('click', function () { tvMediaAction('seek-delta', 10); });
    el.tvCtlMute.addEventListener('click', toggleTvMute);
    el.tvCtlFs.addEventListener('click', function () { toggleFullscreen(el.tvStage); showTvOsd(); });
    el.tvCtlClose.addEventListener('click', function () { closeTvStage(true); });
    el.tvStage.addEventListener('mousemove', function () { showTvOsd(); });
    el.tvStage.addEventListener('touchstart', function () { showTvOsd(); });
    el.tvLinkDismiss.addEventListener('click', dismissTvLinkOverlay);

    /* TV <video> events for bidirectional sync & OSD */
    el.tvVideo.addEventListener('play', function () {
      renderTvOsdLabels();
      showTvOsd();
      if ((tvStageKind === 'file-transfer' || tvStageKind === 'url') && Date.now() >= tvSuppressSyncUntil) {
        sendCtrl({ type: 'sync', scope: tvStageKind, action: 'play', time: el.tvVideo.currentTime, rate: el.tvVideo.playbackRate });
      }
    });
    el.tvVideo.addEventListener('pause', function () {
      renderTvOsdLabels();
      if (tvStageKind) showTvOsd(true);
      if ((tvStageKind === 'file-transfer' || tvStageKind === 'url') && Date.now() >= tvSuppressSyncUntil) {
        sendCtrl({ type: 'sync', scope: tvStageKind, action: 'pause', time: el.tvVideo.currentTime, rate: el.tvVideo.playbackRate });
      }
    });
    el.tvVideo.addEventListener('seeked', function () {
      updateTvProgressUi();
      if ((tvStageKind === 'file-transfer' || tvStageKind === 'url') && Date.now() >= tvSuppressSyncUntil) {
        sendCtrl({ type: 'sync', scope: tvStageKind, action: 'seek', time: el.tvVideo.currentTime, rate: el.tvVideo.playbackRate });
      }
    });
    el.tvVideo.addEventListener('ratechange', function () {
      if ((tvStageKind === 'file-transfer' || tvStageKind === 'url') && Date.now() >= tvSuppressSyncUntil) {
        sendCtrl({ type: 'sync', scope: tvStageKind, action: 'rate', rate: normalizeRate(el.tvVideo.playbackRate), time: el.tvVideo.currentTime });
      }
    });
    el.tvVideo.addEventListener('timeupdate', updateTvProgressUi);
    el.tvVideo.addEventListener('loadedmetadata', function () {
      if (el.tvVideo.videoWidth > 0 && el.tvVideo.videoHeight > 0) {
        setChip(el.tvStatRes, el.tvVideo.videoWidth + '×' + el.tvVideo.videoHeight, false);
      }
      updateTvProgressUi();
    });
    el.tvVideo.addEventListener('error', function () {
      if (tvStageKind !== 'url' && tvStageKind !== 'file-transfer') return;
      var mixed = tvStageKind === 'url' && window.location.protocol === 'https:' && tvStageUrl.indexOf('http://') === 0;
      showTvMediaError(t(mixed ? 'mediaErrMixed' : 'mediaErrGeneric'), tvStageKind === 'url' ? tvStageUrl : '');
    });

    /* Phone pairing */
    el.phoneRoomInput.addEventListener('input', function () {
      var digits = el.phoneRoomInput.value.replace(/\D/g, '').slice(0, 4);
      if (el.phoneRoomInput.value !== digits) el.phoneRoomInput.value = digits;
    });
    el.phonePairForm.addEventListener('submit', function (e) {
      e.preventDefault();
      connectToRoom(el.phoneRoomInput.value);
    });
    el.phoneDisconnectBtn.addEventListener('click', disconnectPhone);
    el.phoneStopAllBtn.addEventListener('click', function () { stopSenderCast(true); });

    /* Sender tabs & mobile shortcuts */
    var tabs = toArray(doc.querySelectorAll('.sender-tabs [role="tab"]'));
    for (i = 0; i < tabs.length; i++) {
      (function (tab) {
        tab.addEventListener('click', function () { selectPane(tab.getAttribute('data-pane')); });
      })(tabs[i]);
    }
    var shortcuts = toArray(doc.querySelectorAll('[data-goto-pane]'));
    for (i = 0; i < shortcuts.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () { selectPane(btn.getAttribute('data-goto-pane')); });
      })(shortcuts[i]);
    }

    /* Tab 1: File picker & drag-and-drop */
    el.fileInput.addEventListener('change', function () {
      var f = el.fileInput.files && el.fileInput.files[0];
      if (f) onFileSelected(f);
      /* Reset value so choosing the exact same file again still fires change. */
      el.fileInput.value = '';
    });
    el.fileDrop.addEventListener('dragover', function (e) {
      e.preventDefault();
      el.fileDrop.className = 'file-drop is-drag';
    });
    el.fileDrop.addEventListener('dragleave', function () {
      el.fileDrop.className = 'file-drop';
    });
    el.fileDrop.addEventListener('drop', function (e) {
      e.preventDefault();
      el.fileDrop.className = 'file-drop';
      var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) onFileSelected(f);
    });

    el.fileModeMirror.addEventListener('click', function () {
      fileDeliveryMode = 'mirror';
      renderFileCastUi();
    });
    el.fileModeTransfer.addEventListener('click', function () {
      fileDeliveryMode = 'transfer';
      renderFileCastUi();
    });

    bindQualityGroup(el.fileQualityGroup, function (q) {
      fileQuality = q;
      if (activeCast === 'file-mirror') {
        resizeCanvasFallback();
        applyVideoSenderQuality(outgoingCall, fileQuality, el.senderFileVideo.videoWidth, el.senderFileVideo.videoHeight);
        activeCastLabelVars = { name: selectedFile ? selectedFile.name : '', q: fileQuality };
        renderActiveBar();
      }
    });

    el.phoneMuteBtn.addEventListener('click', togglePhoneMute);
    el.fileCastBtn.addEventListener('click', function () {
      if (fileDeliveryMode === 'mirror') startFileMirror();
      else startFileTransfer();
    });
    el.fileStopBtn.addEventListener('click', function () { stopSenderCast(true); });
    el.fileTransferCancelBtn.addEventListener('click', function () {
      cancelOutgoingTransfer(true);
      setNotice(el.fileTransferWarn, t('transferCancelled'), 'warn');
    });
    el.fileSyncBtn.addEventListener('click', function () {
      if (activeCast !== 'file-transfer') return;
      var v = el.senderFileVideo;
      sendCtrl({
        type: 'sync',
        scope: 'file-transfer',
        action: 'sync',
        time: v.currentTime || 0,
        paused: !!v.paused,
        rate: v.playbackRate || 1
      });
      showPhoneToast(t('toastSynced'));
    });

    var lastMirrorMetaAt = 0;
    el.senderFileVideo.addEventListener('loadedmetadata', function () {
      if (!selectedFile) return;
      var parts = [formatBytes(selectedFile.size)];
      if (el.senderFileVideo.videoWidth > 0 && el.senderFileVideo.videoHeight > 0) {
        parts.push(el.senderFileVideo.videoWidth + '×' + el.senderFileVideo.videoHeight);
      }
      if (isFiniteNum(el.senderFileVideo.duration) && el.senderFileVideo.duration > 0) {
        parts.push(formatTime(el.senderFileVideo.duration));
      }
      el.fileMetaInfo.textContent = parts.join(' · ');
    });
    el.senderFileVideo.addEventListener('play', function () {
      if (phoneMuted && !fileAudioSource) {
        ensureFileAudioGraph();
      } else if (fileAudioCtx && fileAudioCtx.state === 'suspended') {
        handlePromise(fileAudioCtx.resume());
      }
      if (activeCast === 'file-mirror') sendFileMirrorMeta();
      else if (activeCast === 'file-transfer' && Date.now() >= senderSuppressSyncUntil) {
        sendCtrl({ type: 'sync', scope: 'file-transfer', action: 'play', time: el.senderFileVideo.currentTime, rate: el.senderFileVideo.playbackRate });
      }
    });
    el.senderFileVideo.addEventListener('pause', function () {
      if (activeCast === 'file-mirror') sendFileMirrorMeta();
      else if (activeCast === 'file-transfer' && Date.now() >= senderSuppressSyncUntil) {
        sendCtrl({ type: 'sync', scope: 'file-transfer', action: 'pause', time: el.senderFileVideo.currentTime, rate: el.senderFileVideo.playbackRate });
      }
    });
    el.senderFileVideo.addEventListener('seeked', function () {
      if (activeCast === 'file-mirror') sendFileMirrorMeta();
      else if (activeCast === 'file-transfer' && Date.now() >= senderSuppressSyncUntil) {
        sendCtrl({ type: 'sync', scope: 'file-transfer', action: 'seek', time: el.senderFileVideo.currentTime, rate: el.senderFileVideo.playbackRate });
      }
    });
    el.senderFileVideo.addEventListener('ratechange', function () {
      if (activeCast === 'file-transfer' && Date.now() >= senderSuppressSyncUntil) {
        sendCtrl({ type: 'sync', scope: 'file-transfer', action: 'rate', rate: normalizeRate(el.senderFileVideo.playbackRate), time: el.senderFileVideo.currentTime });
      }
    });
    el.senderFileVideo.addEventListener('timeupdate', function () {
      if (activeCast !== 'file-mirror') return;
      var now = Date.now();
      if (now - lastMirrorMetaAt >= 1000) {
        lastMirrorMetaAt = now;
        sendFileMirrorMeta();
      }
    });
    el.senderFileVideo.addEventListener('volumechange', checkNativeMuteWarning);

    /* Tab 2: Screen / Tab */
    bindQualityGroup(el.screenQualityGroup, function (q) {
      screenQuality = q;
      if (activeCast === 'screen' && screenStream) {
        var vt = screenStream.getVideoTracks()[0];
        var st = vt && vt.getSettings ? vt.getSettings() : {};
        applyVideoSenderQuality(outgoingCall, screenQuality, st.width, st.height);
        activeCastLabelVars = { q: screenQuality };
        renderActiveBar();
      }
    });
    el.screenStartBtn.addEventListener('click', startScreenMirror);
    el.screenStopBtn.addEventListener('click', function () { stopSenderCast(true); });

    /* Tab 3: YouTube / URL */
    el.urlForm.addEventListener('submit', function (e) {
      e.preventDefault();
      openSyncedUrl();
    });
    el.urlStopBtn.addEventListener('click', function () { stopSenderCast(true); });
    el.urlCtlRew.addEventListener('click', function () { senderUrlControl('seek-delta', -10); });
    el.urlCtlPlay.addEventListener('click', function () { senderUrlControl('toggle'); });
    el.urlCtlFf.addEventListener('click', function () { senderUrlControl('seek-delta', 10); });
    el.urlSyncBtn.addEventListener('click', function () { senderUrlControl('sync'); });
    el.urlRateSelect.addEventListener('change', function () {
      var r = normalizeRate(el.urlRateSelect.value);
      if (senderUrlKind === 'youtube') {
        if (senderYtPlayer && senderYtReady) {
          try { senderYtPlayer.setPlaybackRate(r); } catch (e) { /* ignore */ }
        }
        sendCtrl({ type: 'sync', scope: 'youtube', action: 'rate', rate: r });
      } else if (senderUrlKind === 'url') {
        try { el.senderUrlVideo.playbackRate = r; } catch (e) { /* ignore */ }
        sendCtrl({ type: 'sync', scope: 'url', action: 'rate', rate: r });
      }
    });
    el.urlMuteBtn.addEventListener('click', function () {
      senderUrlMuted = !senderUrlMuted;
      el.urlMuteBtn.setAttribute('aria-pressed', senderUrlMuted ? 'true' : 'false');
      el.senderUrlVideo.muted = senderUrlMuted;
      if (senderYtPlayer && senderYtReady) {
        try {
          if (senderUrlMuted) senderYtPlayer.mute();
          else senderYtPlayer.unMute();
        } catch (e) { /* ignore */ }
      }
    });
    el.senderUrlVideo.addEventListener('play', function () {
      if (activeCast === 'url' && Date.now() >= senderSuppressSyncUntil) {
        sendCtrl({ type: 'sync', scope: 'url', action: 'play', time: el.senderUrlVideo.currentTime, rate: el.senderUrlVideo.playbackRate });
      }
    });
    el.senderUrlVideo.addEventListener('pause', function () {
      if (activeCast === 'url' && Date.now() >= senderSuppressSyncUntil) {
        sendCtrl({ type: 'sync', scope: 'url', action: 'pause', time: el.senderUrlVideo.currentTime, rate: el.senderUrlVideo.playbackRate });
      }
    });
    el.senderUrlVideo.addEventListener('seeked', function () {
      if (activeCast === 'url' && Date.now() >= senderSuppressSyncUntil) {
        sendCtrl({ type: 'sync', scope: 'url', action: 'seek', time: el.senderUrlVideo.currentTime, rate: el.senderUrlVideo.playbackRate });
      }
    });
    el.senderUrlVideo.addEventListener('ratechange', function () {
      var r = normalizeRate(el.senderUrlVideo.playbackRate);
      el.urlRateSelect.value = String(r);
      if (activeCast === 'url' && Date.now() >= senderSuppressSyncUntil) {
        sendCtrl({ type: 'sync', scope: 'url', action: 'rate', rate: r, time: el.senderUrlVideo.currentTime });
      }
    });
    el.senderUrlVideo.addEventListener('error', function () {
      if (senderUrlKind !== 'url') return;
      var info = sanitizeHttpUrl(senderUrlHref, false);
      if (info && isHlsUrl(info) && !el.senderUrlVideo.canPlayType('application/vnd.apple.mpegurl')) {
        setNotice(el.urlNote, t('urlHlsHint'), '');
        return;
      }
      var mixed = window.location.protocol === 'https:' && senderUrlHref.indexOf('http://') === 0;
      setNotice(el.urlNote, t(mixed ? 'urlMixedHint' : 'urlPlayErr'), 'warn');
    });

    /* Tab 4: Web link */
    el.linkForm.addEventListener('submit', function (e) {
      e.preventDefault();
      if (dispatchWebLink(el.linkUrlInput.value, el.linkTitleInput.value)) {
        el.linkUrlInput.value = '';
        el.linkTitleInput.value = '';
      }
    });
    el.linkPasteBtn.addEventListener('click', function () {
      if (!navigator.clipboard || !navigator.clipboard.readText) return;
      handlePromise(
        navigator.clipboard.readText(),
        function (text) {
          if (typeof text === 'string' && trimStr(text)) {
            el.linkUrlInput.value = trimStr(text);
            safeFocus(el.linkUrlInput);
          }
        },
        function () {
          setNotice(el.linkFeedback, t('pasteFailed'), 'warn');
        }
      );
    });
    el.linkRecentClearBtn.addEventListener('click', function () {
      storageRemove(STORAGE_KEYS.phoneLinks);
      renderPhoneRecentLinks();
    });

    /* Global listeners */
    doc.addEventListener('keydown', onTvKeyDown);
    doc.addEventListener('visibilitychange', function () {
      if (doc.visibilityState === 'visible' && wakeLockWanted) {
        updateWakeLock(true);
      }
    });
    window.addEventListener('beforeunload', function () {
      if (mode === 'tv' && peer && !peer.destroyed) {
        try { peer.destroy(); } catch (e) { /* ignore */ }
      }
    });
  }

  /* ==================== BOOT ==================== */
  bindEvents();
  applyLang(lang);
  selectPane('file');
  setMode(detectInitialMode(), false, query.room || '');
})();

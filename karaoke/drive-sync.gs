/**
 * 집 노래방 → Google Drive 자동 저장 (Google Apps Script)
 *
 * 설치 (컴퓨터에서 5분):
 *  1. https://script.google.com/create 를 열고, 이 파일 내용을 통째로 붙여 넣고 저장합니다.
 *  2. 오른쪽 위 [배포] → [새 배포] → 유형 [웹 앱]
 *       실행 사용자: 나 / 액세스 권한이 있는 사용자: 모든 사용자
 *  3. [배포]를 누르고 Google 계정 권한을 허용한 뒤, 나온 "웹 앱 URL"을 복사합니다.
 *  4. 폰의 집 노래방 페이지 → 기록 → [Drive 자동 저장]에 그 URL을 붙여 넣습니다.
 *
 * 이미 배포했다면: 코드를 새로 붙여 넣고 [배포] → [배포 관리] → 연필(수정) → 버전 [새 버전] → [배포].
 * (노래 목록을 Drive 파일로 저장하느라 Drive 권한을 한 번 더 물어볼 수 있습니다.)
 *
 * 처음 기록이 들어오면 내 Drive에 "노래방 기록" 스프레드시트가 생기고,
 * 점수 탭(부를 때마다 한 줄)과 반주목록 탭(곡마다 한 줄, 링크 포함)이 채워집니다.
 * 노래 목록(금영·TJ 등 채널 곡 목록)은 같은 폴더의 "노래방 노래목록.json" 파일에 저장됩니다.
 * URL을 아는 사람은 이 시트에 줄을 추가할 수 있으니 URL은 공유하지 마세요.
 */

var FILE_NAME = '노래방 기록';
var SCORE_HEAD = ['날짜', '시간', '곡', '점수', '음정', '안정감', '참여', '성량', '음역', '링크', 'id'];
var SONG_HEAD = ['곡', '즐겨찾기', '부른 횟수', '최고 점수', '마지막', '링크', '원래 제목', 'videoId'];

function book_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('sheetId');
  if (id) { try { return SpreadsheetApp.openById(id); } catch (e) { /* deleted: make a new one */ } }
  var ss = SpreadsheetApp.create(FILE_NAME);
  var first = ss.getSheets()[0];
  first.setName('점수');
  first.appendRow(SCORE_HEAD);
  first.setFrozenRows(1);
  var songs = ss.insertSheet('반주목록');
  songs.appendRow(SONG_HEAD);
  songs.setFrozenRows(1);
  props.setProperty('sheetId', ss.getId());
  return ss;
}

function scoreRow_(s) {
  var d = new Date(s.at);
  var tz = Session.getScriptTimeZone();
  var r = s.r || {};
  return [Utilities.formatDate(d, tz, 'yyyy-MM-dd'), Utilities.formatDate(d, tz, 'HH:mm'), s.title, s.score,
          r.acc, r.stab, r.part, r.vol, r.range, s.id ? 'https://youtu.be/' + s.id : '', String(s.at)];
}

function addScores_(ss, list) {
  var sh = ss.getSheetByName('점수');
  var last = sh.getLastRow();
  var seen = {};
  if (last > 1) sh.getRange(2, 11, last - 1, 1).getValues().forEach(function (v) { seen[String(v[0])] = true; });
  var rows = list.filter(function (s) { return !seen[String(s.at)]; })
                 .sort(function (a, b) { return a.at - b.at; })
                 .map(scoreRow_);
  if (rows.length) sh.getRange(last + 1, 1, rows.length, SCORE_HEAD.length).setValues(rows);
  return rows.length;
}

function upsertSongs_(ss, list) {
  var sh = ss.getSheetByName('반주목록');
  var last = sh.getLastRow();
  var at = {};
  if (last > 1) sh.getRange(2, 8, last - 1, 1).getValues().forEach(function (v, i) { at[String(v[0])] = i + 2; });
  var tz = Session.getScriptTimeZone();
  list.forEach(function (g) {
    if (!g.id) return;
    var row = [g.short || g.title, g.fav ? '★' : '', g.n || 0, g.n ? g.best : '',
               Utilities.formatDate(new Date(g.last || Date.now()), tz, 'yyyy-MM-dd'),
               'https://youtu.be/' + g.id, g.title, g.id];
    if (at[g.id]) {
      if (g.removed) { sh.getRange(at[g.id], 1, 1, SONG_HEAD.length).clearContent(); return; }
      sh.getRange(at[g.id], 1, 1, SONG_HEAD.length).setValues([row]);
    } else if (!g.removed) {
      sh.appendRow(row);
      at[g.id] = sh.getLastRow();
    }
  });
}

function removeScores_(ss, ats) {
  var sh = ss.getSheetByName('점수');
  var last = sh.getLastRow();
  if (last < 2) return;
  var gone = {};
  ats.forEach(function (a) { gone[String(a)] = true; });
  var ids = sh.getRange(2, 11, last - 1, 1).getValues();
  for (var i = ids.length - 1; i >= 0; i--) if (gone[String(ids[i][0])]) sh.deleteRow(i + 2);
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var body = JSON.parse(e.postData.contents);
    var ss = book_();
    var added = 0;
    if (body.scores) added = addScores_(ss, body.scores);
    if (body.songs) upsertSongs_(ss, body.songs);
    if (body.removeScores && body.removeScores.length) removeScores_(ss, body.removeScores);
    if (body.catalog) saveCatalog_(ss, JSON.stringify(body.catalog));
    return ContentService.createTextOutput(JSON.stringify({ ok: true, added: added, url: ss.getUrl() }))
      .setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}

/* 노래 목록 (금영·TJ and other karaoke channels): one JSON file next to the sheet */
var CATALOG_NAME = '노래방 노래목록.json';
function catalogFile_(ss) {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('catalogId');
  if (id) { try { return DriveApp.getFileById(id); } catch (e) { /* deleted */ } }
  return null;
}
function saveCatalog_(ss, text) {
  var f = catalogFile_(ss);
  if (f) { f.setContent(text); return; }
  var folder = DriveApp.getFileById(ss.getId()).getParents();
  f = folder.hasNext() ? folder.next().createFile(CATALOG_NAME, text, 'application/json') : DriveApp.createFile(CATALOG_NAME, text, 'application/json');
  PropertiesService.getScriptProperties().setProperty('catalogId', f.getId());
}

function doGet(e) {
  var ss = book_();
  if (e && e.parameter && e.parameter.catalog) {
    var f = catalogFile_(ss);
    return ContentService.createTextOutput(f ? f.getBlob().getDataAsString('UTF-8') : '{}').setMimeType(ContentService.MimeType.JSON);
  }
  return ContentService.createTextOutput(JSON.stringify({ ok: true, name: ss.getName(), url: ss.getUrl() }))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * 내 맛집 지도 → 구글 캘린더에서 비행기·호텔·렌트카 가져오기 (Google Apps Script)
 *
 * 설치 (컴퓨터에서 5분, 예약이 들어 있는 구글 계정으로):
 *  1. https://script.google.com/create 를 열고, 이 파일 내용을 통째로 붙여 넣고 저장합니다.
 *     (선택) 왼쪽 [서비스 +] → Google Calendar API → [추가]. 비행기 시각이 출발지·도착지 현지 시각으로 나옵니다.
 *  2. 오른쪽 위 [배포] → [새 배포] → 유형 [웹 앱]
 *       실행 사용자: 나 / 액세스 권한이 있는 사용자: 모든 사용자
 *  3. [배포]를 누르고 캘린더 권한을 허용한 뒤, 나온 "웹 앱 URL"을 복사합니다.
 *  4. 폰의 여행 페이지 → 비행기 · 호텔 · 렌트카 → [캘린더에서 가져오기]에 붙여 넣습니다.
 *
 * 캘린더를 읽기만 하고, 제목이나 장소가 여행 예약처럼 보이는 일정만 보냅니다 (지난 7일 ~ 앞으로 1년).
 * 어떤 캘린더를 쓸지는 여행 페이지에서 고릅니다.
 * URL을 아는 사람은 그 여행 일정을 볼 수 있으니 URL은 공유하지 마세요.
 * 끊으려면 [배포] → [배포 관리]에서 보관처리하면 됩니다.
 */
var TRAVEL = /flight|항공|비행기|\bstay at\b|hotel|hostel|resort|airbnb|\binn\b|check-?in|숙박|숙소|호텔|리조트|펜션|체크인|rental car|car rental|rent-?a-?car|\b(hertz|avis|enterprise|sixt|alamo|budget|turo)\b|렌트|렌터카/i;

function doGet() {
  var now = Date.now(), day = 864e5, main = CalendarApp.getDefaultCalendar(), tz = main.getTimeZone(), out = [], cals = [];
  CalendarApp.getAllCalendars().forEach(function (c) {
    if (/#holiday@|#contacts@|#weather@/.test(c.getId())) return;
    cals.push({ id: c.getId(), name: c.getName(), main: c.getId() === main.getId() });
    c.getEvents(new Date(now - 7 * day), new Date(now + 365 * day)).forEach(function (e) {
      if (!TRAVEL.test(e.getTitle())) return;
      var all = e.isAllDayEvent(), f = all ? "yyyy-MM-dd" : "yyyy-MM-dd'T'HH:mm";
      // all-day dates are midnight in the script's own time zone; the end date is the day after the last one
      var z = all ? Session.getScriptTimeZone() : tz;
      out.push({
        cal: c.getId(), id: e.getId() + '/' + e.getStartTime().getTime(), title: e.getTitle(), where: e.getLocation(), note: e.getDescription().slice(0, 1500), allDay: all,
        start: Utilities.formatDate(all ? e.getAllDayStartDate() : e.getStartTime(), z, f),
        end: Utilities.formatDate(all ? e.getAllDayEndDate() : e.getEndTime(), z, f)
      });
      if (!all) local_(c.getId(), e, out[out.length - 1], f);
    });
  });
  return ContentService.createTextOutput(JSON.stringify({ tz: tz, calendars: cals, events: out })).setMimeType(ContentService.MimeType.JSON);
}

// with the optional Calendar API service: show each end of a flight in that airport's own time zone
function local_(calId, e, row, f) {
  if (typeof Calendar === 'undefined') return;
  try {
    var x = Calendar.Events.get(calId, e.getId().replace(/@google\.com$/, ''));
    if (!x.start.timeZone || !x.end.timeZone) return;
    row.start = Utilities.formatDate(e.getStartTime(), x.start.timeZone, f);
    row.end = Utilities.formatDate(e.getEndTime(), x.end.timeZone, f);
    row.local = x.start.timeZone !== x.end.timeZone;       // two zones: these really are the airports' times
  } catch (err) { /* keep the calendar's own time zone */ }
}

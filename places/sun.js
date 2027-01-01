/* iPhones need the page to reach under their bars (the insets then keep things clear). On Android that puts the bottom of an installed app
   behind the navigation bar, so there the page stays between the bars. */
(function () { var m = document.querySelector('meta[name="viewport"]'); if (m && !/Android/i.test(navigator.userAgent)) m.content += ', viewport-fit=cover'; })();
/* Day or night by the real sun: sets data-sun on <html> and fires "sunchange" at sunrise and sunset.
   Loaded in <head> so the page never flashes the wrong colors. */
(function () {
  'use strict';
  var root = document.documentElement, y = new Date().getFullYear();
  // Until the page knows where we are, the time zone gives the longitude (standard time, so daylight saving does not shift it)
  // and 37 degrees, about right for both Seoul and California, stands in for the latitude.
  var west = Math.max(new Date(y, 0, 1).getTimezoneOffset(), new Date(y, 6, 1).getTimezoneOffset());
  var pos = [37, -west / 4];

  function height(ms, lat, lng) {                          // the sun's angle above the horizon, in degrees
    var r = Math.PI / 180, d = ms / 864e5 - 10957.5;       // days since noon on 1 Jan 2000, UTC
    var g = (357.529 + 0.98560028 * d) * r, l = (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * r, e = 23.439 * r;
    var ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)), dec = Math.asin(Math.sin(e) * Math.sin(l));
    var h = (280.46062 + 360.98564737 * d + lng) * r - ra;
    return Math.asin(Math.sin(lat * r) * Math.sin(dec) + Math.cos(lat * r) * Math.cos(dec) * Math.cos(h)) / r;
  }
  var sun = window.Sun = {
    night: false, height: height,
    at: function (p) { pos = p; check(); }                 // a real location, once there is one (not saved)
  };
  function check() {
    var n = height(Date.now(), pos[0], pos[1]) < -0.833;   // the moment the top edge of the sun is gone
    if (root.getAttribute('data-sun') && n === sun.night) return;
    sun.night = n; root.setAttribute('data-sun', n ? 'night' : 'day');
    window.dispatchEvent(new Event('sunchange'));
  }
  check(); setInterval(check, 60000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) check(); });
})();

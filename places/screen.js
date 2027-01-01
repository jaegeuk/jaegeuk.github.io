/* iPhones need the page to reach under their bars (the insets then keep things clear). On Android that puts the bottom of an installed app
   behind the navigation bar, so there the page stays between the bars. Chrome on an Android tablet often says it is a Linux computer: a touch
   screen gives it away. */
(function () {
  var u = navigator.userAgent; window.isDroid = /Android/i.test(u) || (/Linux/i.test(u) && navigator.maxTouchPoints > 0);
  var m = document.querySelector('meta[name="viewport"]'); if (m && !window.isDroid) m.content += ', viewport-fit=cover';
})();

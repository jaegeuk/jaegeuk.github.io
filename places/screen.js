/* iPhones need the page to reach under their bars (the insets then keep things clear). On Android that puts the bottom of an installed app
   behind the navigation bar, so there the page stays between the bars. */
(function () { var m = document.querySelector('meta[name="viewport"]'); if (m && !/Android/i.test(navigator.userAgent)) m.content += ', viewport-fit=cover'; })();

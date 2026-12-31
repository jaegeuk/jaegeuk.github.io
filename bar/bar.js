// Oh Bar: guest menu (#menu), bartender recipes (#bartender, #<drink id>) and a
// QR code for guests (#qr). The QR opens ?guest, which shows the menu only.
(function () {
  'use strict';
  var D = window.OHBAR, view = document.getElementById('view');
  var lang;
  try { lang = localStorage.getItem('lang'); } catch (e) { /* storage off */ }
  if (lang !== 'ko' && lang !== 'en') lang = (navigator.language || '').toLowerCase().indexOf('ko') === 0 ? 'ko' : 'en';
  var guest = /[?&]guest\b/.test(location.search);
  document.body.classList.toggle('guest', guest);
  var glasses = {}, done = {};   /* per drink, for this visit only */

  var T = {
    ko: { menu: '손님 메뉴', bartender: '바텐더', qr: '손님 QR', tagQ: '손님에게 이 화면을 보여 주거나 인쇄해서 바에 두세요.', scan: '카메라로 찍으면 메뉴가 열려요', print: '인쇄하기', tagM: '집에서 즐기는 한 잔. 골라서 말씀해 주세요.', tagB: '재료를 준비하고, 끝낸 단계는 눌러서 표시하세요.',
      soon: '준비 중이에요.', alcohol: '알코올', nonalcoholic: '무알콜', caffeine: '카페인', dairy: '유제품', prep: '재료', glass: '잔', less: '한 잔 줄이기', more: '한 잔 늘리기',
      steps: '만드는 순서 (한 잔씩)', reset: '처음부터', card: '레시피 카드 사진', lang: 'EN' },
    en: { menu: 'Menu', bartender: 'Bartender', qr: 'Guest QR', tagQ: 'Show this screen to guests, or print it for the bar.', scan: 'Scan with your camera to see the menu', print: 'Print', tagM: 'Drinks at home. Pick one and tell your host.', tagB: 'Gather the ingredients, then tap each step as you finish it.',
      soon: 'Coming soon.', alcohol: 'Alcohol', nonalcoholic: 'Alcohol-free', caffeine: 'Caffeine', dairy: 'Dairy', prep: 'Ingredients', glass: 'glass', less: 'One glass fewer', more: 'One glass more',
      steps: 'Steps (one glass at a time)', reset: 'Start over', card: 'Photo of the recipe card', lang: '한국어' }
  };
  function t(k) { return T[lang][k]; }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    for (var i = 3; i < arguments.length; i++) if (arguments[i]) e.appendChild(arguments[i]);
    return e;
  }
  function amount(n, unit) {
    if (unit === 'top') return lang === 'ko' ? '적당량' : 'to top';
    if (unit === 'ml' || unit === 'g') return n + ' ' + unit;
    if (lang === 'ko') return n + ({ scoop: '스쿱', shot: '샷', cube: '개', dash: '대시', tsp: '작은술', piece: '조각', leaf: '장', count: '개' }[unit] || ' ' + unit);
    if (unit === 'count') return String(n);
    if (unit === 'leaf') return n + (n > 1 ? ' leaves' : ' leaf');
    return n + ' ' + unit + (n > 1 && unit !== 'tsp' ? (unit === 'dash' ? 'es' : 's') : '');
  }
  function picture(d) {
    if (!d.img) return el('div', 'b-pic b-nopic', d[lang].charAt(0));
    var i = el('img', 'b-pic');
    i.src = 'img/' + d.img; i.alt = ''; i.width = 600; i.height = 800;
    return i;
  }
  function names(d, tag) {
    return el('div', 'b-names', null, el(tag, '', d[lang]), el('p', 'b-alt', d[lang === 'ko' ? 'en' : 'ko']));
  }
  /* categories that have drinks first, empty ones last */
  function cats() {
    var full = [], empty = [];
    D.cats.forEach(function (c) {
      var ds = D.drinks.filter(function (d) { return d.cat === c.id; });
      (ds.length ? full : empty).push({ c: c, ds: ds });
    });
    return full.concat(empty);
  }

  function menu() {
    cats().forEach(function (g) {
      var s = el('section', 'b-cat', null, el('h2', '', g.c[lang]));
      if (!g.ds.length) s.appendChild(el('p', 'b-soon', t('soon')));
      var grid = el('div', 'b-grid');
      g.ds.forEach(function (d) {
        var a = el('article', 'b-drink', null, picture(d), names(d, 'h3'), el('p', 'b-desc', d.desc[lang]));
        if (d.has && d.has.length) a.appendChild(el('p', 'b-has', d.has.map(t).join(' · ')));
        grid.appendChild(a);
      });
      if (g.ds.length) s.appendChild(grid);
      view.appendChild(s);
    });
  }

  function recipe(d) {
    var n = glasses[d.id] || 1, marks = done[d.id] || (done[d.id] = {});
    var a = el('article', 'b-recipe'); a.id = d.id;

    var count = el('output', '', '');
    var less = el('button', '', '−'), more = el('button', '', '+');
    less.type = more.type = 'button';
    less.setAttribute('aria-label', t('less')); more.setAttribute('aria-label', t('more'));
    var list = el('ul', 'b-ing');
    function fill() {
      glasses[d.id] = n;
      count.textContent = lang === 'ko' ? n + t('glass') : n + ' ' + t('glass') + (n > 1 ? 'es' : '');
      less.disabled = n <= 1; more.disabled = n >= 12;
      list.textContent = '';
      d.steps.forEach(function (s) {
        (s.items || []).forEach(function (i) {
          list.appendChild(el('li', '', null, el('span', '', i[lang === 'ko' ? 1 : 0]), el('b', '', amount(i[2] * n, i[3]))));
        });
      });
    }
    less.onclick = function () { n--; fill(); };
    more.onclick = function () { n++; fill(); };
    fill();

    var ol = el('ol', 'b-steps');
    d.steps.forEach(function (s, k) {
      var b = el('button', '', null, el('span', 'b-num', k + 1), el('span', 'b-do', s[lang]));
      if (s.items) {
        b.lastChild.appendChild(el('span', 'b-amt', s.items.map(function (i) {
          return i[lang === 'ko' ? 1 : 0] + ' ' + amount(i[2], i[3]);
        }).join(', ')));
      }
      b.type = 'button';
      b.setAttribute('aria-pressed', marks[k] ? 'true' : 'false');
      b.onclick = function () {
        marks[k] = !marks[k];
        b.setAttribute('aria-pressed', marks[k] ? 'true' : 'false');
      };
      ol.appendChild(el('li', '', null, b));
    });
    var reset = el('button', 'b-reset', t('reset'));
    reset.type = 'button';
    reset.onclick = function () {
      Object.keys(marks).forEach(function (k) { delete marks[k]; });
      ol.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', 'false'); });
    };

    a.appendChild(el('div', 'b-head', null, picture(d), names(d, 'h2')));
    a.appendChild(el('div', 'b-row', null, el('h3', '', t('prep')), el('div', 'b-count', null, less, count, more)));
    a.appendChild(list);
    a.appendChild(el('div', 'b-row', null, el('h3', '', t('steps')), reset));
    a.appendChild(ol);
    if (d.card) {
      var img = el('img');
      img.src = 'img/' + d.card; img.loading = 'lazy'; img.width = 1400; img.height = 900;
      img.alt = d.en + ' recipe card';
      a.appendChild(el('details', 'b-card', null, el('summary', '', t('card')), img));
    }
    return a;
  }

  function bartender() {
    var nav = el('nav', 'b-jump');
    nav.setAttribute('aria-label', t('bartender'));
    view.appendChild(nav);
    cats().forEach(function (g) {
      g.ds.forEach(function (d) {
        var l = el('a', '', d[lang]); l.href = '#' + d.id; nav.appendChild(l);
        view.appendChild(recipe(d));
      });
    });
  }

  function qr() {
    var url = location.origin + location.pathname.replace(/index\.html$/, '') + '?guest';
    var code = el('div', 'b-code');
    window.TVQR.renderSvg(code, url, { ecc: 'M', margin: 4 });
    var svg = code.querySelector('svg');
    if (svg) svg.setAttribute('aria-label', t('scan'));
    var link = el('a', '', url.replace(/^https?:\/\//, '')); link.href = url;
    var print = el('button', 'b-print', t('print'));
    print.type = 'button';
    print.onclick = function () { window.print(); };
    view.appendChild(el('div', 'b-qr', null, el('p', 'b-qrname', 'Oh Bar'), code,
      el('p', 'b-scan', T.ko.scan), el('p', 'b-scan2', T.en.scan), link));
    view.appendChild(print);
  }

  function draw(scroll) {
    var id = location.hash.slice(1);
    if (guest) id = 'menu';
    var isDrink = D.drinks.some(function (d) { return d.id === id; });
    var mode = isDrink || id === 'bartender' ? 'bartender' : id === 'qr' ? 'qr' : 'menu';
    document.documentElement.lang = lang;
    document.getElementById('tagline').textContent = t({ menu: 'tagM', bartender: 'tagB', qr: 'tagQ' }[mode]);
    var lb = document.getElementById('lang'); lb.textContent = t('lang'); lb.lang = lang === 'ko' ? 'en' : 'ko';
    document.querySelectorAll('#mode button').forEach(function (b) {
      b.textContent = t(b.dataset.mode);
      b.setAttribute('aria-pressed', b.dataset.mode === mode ? 'true' : 'false');
    });
    if (view.dataset.now !== mode + lang) {
      view.dataset.now = mode + lang;
      view.textContent = '';
      ({ menu: menu, bartender: bartender, qr: qr })[mode]();
    }
    if (scroll && isDrink) document.getElementById(id).scrollIntoView();
  }
  document.querySelectorAll('#mode button').forEach(function (b) {
    b.onclick = function () { location.hash = b.dataset.mode; };
  });
  document.getElementById('lang').onclick = function () {
    lang = lang === 'ko' ? 'en' : 'ko';
    try { localStorage.setItem('lang', lang); } catch (e) { /* storage off */ }
    draw(false);
  };
  window.addEventListener('hashchange', function () { draw(true); });
  draw(true);
})();

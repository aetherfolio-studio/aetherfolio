// A different decoration for every page, plus swipe rows on phones.
(function () {
  var main = document.querySelector('main');
  if (!main) return;
  var path = location.pathname.replace(/\.html$/, '').replace(/\/$/, '') || '/index';

  var ART = {
    gear: '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="30" stroke-width="10" stroke-dasharray="9 6.7"/><circle cx="50" cy="50" r="24"/><circle cx="50" cy="50" r="9"/></svg>',
    code: '<svg viewBox="0 0 100 60"><path d="M30 10 10 30l20 20M70 10l20 20-20 20M58 6 42 54"/></svg>',
    leaf: '<svg viewBox="0 0 60 100"><path d="M30 4C58 30 56 68 30 92 4 68 2 30 30 4ZM30 18v80M30 40l14-12M30 58 16 46M30 72l13-11"/></svg>',
    page: '<svg viewBox="0 0 70 90"><path d="M6 4h42l16 16v66H6zM48 4v16h16M16 34h38M16 46h38M16 58h38M16 70h24"/></svg>',
    mail: '<svg viewBox="0 0 100 70"><rect x="4" y="4" width="92" height="62" rx="6"/><path d="m4 10 46 34 46-34M4 62l34-28M96 62 62 34"/></svg>',
    plane: '<svg viewBox="0 0 100 80"><path d="M4 36 96 4 70 76 46 52zM46 52 96 4M46 52l-4 24 14-14"/></svg>',
    cube: '<svg viewBox="0 0 100 100"><path d="M50 4 92 27v46L50 96 8 73V27zM8 27l42 23 42-23M50 50v46"/></svg>',
    links: '<svg viewBox="0 0 160 100"><path d="M10 80 48 30l40 26 30-42 32 34"/><g class="fill"><circle cx="10" cy="80" r="4"/><circle cx="48" cy="30" r="5"/><circle cx="88" cy="56" r="3"/><circle cx="118" cy="14" r="5"/><circle cx="150" cy="48" r="4"/></g></svg>',
    shield: '<svg viewBox="0 0 80 96"><path d="M40 4 74 16v30c0 24-16 38-34 46C22 84 6 70 6 46V16zM24 47l12 12 22-24"/></svg>',
    planet: '<svg viewBox="0 0 120 100"><circle cx="60" cy="50" r="26"/><ellipse cx="60" cy="50" rx="56" ry="14" transform="rotate(-18 60 50)"/></svg>',
    ask: '<svg viewBox="0 0 60 90"><path d="M10 26C10 0 52 0 52 26c0 18-22 18-22 38"/><circle cx="30" cy="80" r="3"/></svg>',
    win: '<svg viewBox="0 0 170 118"><rect x="2" y="2" width="166" height="114" rx="14"/><path d="M2 28h166M16 15h1M28 15h1M40 15h1M16 50h80M16 68h130M16 86h70"/></svg>'
  };
  // [colour, sky extra, list of shapes]
  var PAGES = {
    '/index': ['#ffd9a0', 'shoot', []],
    '/work': ['#ffd9a0', 'moon', ['win', 'win', 'win', 'win']],
    '/services': ['#89ceff', '', ['gear', 'code', 'gear', 'code']],
    '/services/nextjs-development': ['#89ceff', '', ['code', 'code', 'win', 'code']],
    '/services/webgl-development': ['#5dd9d0', '', ['cube', 'cube', 'planet', 'cube']],
    '/about': ['#ffb4a1', 'moon hills', ['leaf', 'leaf', 'leaf', 'leaf']],
    '/journal': ['#5dd9d0', '', ['page', 'page', 'plane', 'page']],
    '/contact': ['#ffb4a1', '', ['mail', 'plane', 'mail', 'plane']],
    '/tos': ['#c9d3e0', '', ['shield', 'page', 'shield', 'page']],
    '/404': ['#ffd9a0', 'moon', ['planet', 'ask', 'ask', 'planet']]
  };
  var cfg = PAGES[path] || (path.indexOf('/journal/') === 0 ? ['#ffb4a1', '', ['links', 'links', 'links', 'links']] : PAGES['/404']);

  var seed = path.length * 97 + 13;
  function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
  var h = '';
  for (var i = 0; i < 30; i++) {
    h += '<i class="' + (i % 6 ? 'd-dot' : 'd-spark') + '" style="left:' + (rnd() * 100).toFixed(1) + '%;top:' + (rnd() * 88).toFixed(1) + '%;animation-delay:-' + (rnd() * 5).toFixed(1) + 's"></i>';
  }
  if (cfg[1].indexOf('moon') > -1) h += '<span class="d-moon"></span>';
  if (cfg[1].indexOf('hills') > -1) h += '<svg class="d-hills" viewBox="0 0 1440 160" preserveAspectRatio="none"><path d="M0 120 Q180 40 390 100 T780 90 T1130 70 T1440 100 V160 H0Z"/><path d="M0 140 Q240 90 480 132 T960 122 T1440 132 V160 H0Z"/></svg>';
  if (cfg[1] === 'shoot') h += '<s class="d-shoot" style="left:18%;top:14%"></s><s class="d-shoot" style="left:62%;top:8%;animation-delay:-3s"></s><s class="d-shoot" style="left:80%;top:40%;animation-delay:-5.5s"></s>';
  cfg[2].forEach(function (name, n) {
    h += '<span class="d-art d-p' + (n + 1) + ' d-' + name + '">' + ART[name] + '</span>';
  });

  var box = document.createElement('div');
  box.className = 'decor';
  box.setAttribute('aria-hidden', 'true');
  box.style.setProperty('--accent', cfg[0]);
  box.innerHTML = h;
  main.insertBefore(box, main.firstChild);

  // phones: turn long stacks of cards into side-swipe rows
  if (matchMedia('(max-width:639px)').matches) {
    [].forEach.call(document.querySelectorAll('main .grid, body>section .grid'), function (g) {
      var kids = g.children;
      if (kids.length < 3 || g.closest('form,footer')) return;
      var cards = [].every.call(kids, function (k) { return /rounded-(xl|2xl|3xl)/.test(k.className) && k.offsetHeight > 120; });
      if (!cards) return;
      g.classList.add('swipe');
      // no blur inside swipe rows, so the next card is never an empty box
      [].forEach.call(g.querySelectorAll('.blur-wait'), function (el) { el.classList.remove('blur-wait'); });
    });
  }
})();

// Night-sky decorations behind the top of each inner page: golden moon, stars, orbit rings, paper hills.
(function () {
  var main = document.querySelector('main');
  var path = location.pathname.replace(/\.html$/, '').replace(/\/$/, '') || '/index';
  if (!main || path === '/index') return;
  var page = path.split('/')[1] || '';
  var accent = { work: '#ffd9a0', services: '#89ceff', about: '#ffb4a1', journal: '#5dd9d0', contact: '#ffb4a1' }[page] || '#ffd9a0';
  var seed = 7;
  function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
  var h = '';
  for (var i = 0; i < 46; i++) {
    var x = rnd() * 100, y = rnd() * 90;
    var star = i % 6 === 0;
    h += '<i class="' + (star ? 'd-spark' : 'd-dot') + '" style="left:' + x.toFixed(1) + '%;top:' + y.toFixed(1) + '%;animation-delay:-' + (rnd() * 5).toFixed(1) + 's"></i>';
  }
  h += '<span class="d-moon"></span>';
  h += '<svg class="d-orbit" viewBox="0 0 200 200"><circle cx="100" cy="100" r="96"/><circle cx="100" cy="100" r="68" stroke-dasharray="2 6"/><circle cx="100" cy="100" r="40"/><circle class="d-planet" cx="196" cy="100" r="3"/><circle class="d-planet" cx="100" cy="32" r="2"/></svg>';
  h += '<svg class="d-hills" viewBox="0 0 1440 160" preserveAspectRatio="none"><path d="M0 120 Q180 40 390 100 T780 90 T1130 70 T1440 100 V160 H0Z"/><path d="M0 140 Q240 90 480 132 T960 122 T1440 132 V160 H0Z"/></svg>';
  if (page === 'work') {
    // empty "project windows" floating at the sides, waiting for new work
    ['d-w1', 'd-w2', 'd-w3', 'd-w4'].forEach(function (c) {
      h += '<span class="d-win ' + c + '"><b></b><em></em><em></em><em></em></span>';
    });
  }
  var box = document.createElement('div');
  box.className = 'decor';
  box.setAttribute('aria-hidden', 'true');
  box.style.setProperty('--accent', accent);
  box.innerHTML = h;
  main.insertBefore(box, main.firstChild);
})();

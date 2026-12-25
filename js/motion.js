// Extra motion: scroll bar, card lift + spotlight, magnetic buttons, soft page fade.
(function () {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var bar = document.createElement('div');
  bar.className = 'scroll-bar';
  document.body.appendChild(bar);
  var ticking = false;
  function progress() {
    var max = document.documentElement.scrollHeight - innerHeight;
    bar.style.transform = 'scaleX(' + (max > 0 ? Math.min(scrollY / max, 1) : 0) + ')';
    ticking = false;
  }
  addEventListener('scroll', function () {
    if (!ticking) { ticking = true; requestAnimationFrame(progress); }
  }, { passive: true });
  progress();

  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;

  // cards: any rounded, bordered box of a useful size
  [].forEach.call(document.querySelectorAll('[class*="rounded-2xl"][class*="border"], [class*="rounded-3xl"][class*="border"], [class*="rounded-xl"][class*="border"]'), function (card) {
    if (card.closest('header') || card.offsetWidth < 180 || card.querySelector('form')) return;
    card.classList.add('fx-card');
    card.addEventListener('pointermove', function (e) {
      var r = card.getBoundingClientRect();
      card.style.setProperty('--mx', (e.clientX - r.left) + 'px');
      card.style.setProperty('--my', (e.clientY - r.top) + 'px');
    });
  });

  // pill buttons lean a little toward the mouse
  [].forEach.call(document.querySelectorAll('main a[class*="rounded-full"], body > section a[class*="rounded-full"], form button[type="submit"]'), function (btn) {
    btn.classList.add('fx-btn');
    btn.addEventListener('pointermove', function (e) {
      var r = btn.getBoundingClientRect();
      btn.style.translate = ((e.clientX - r.left - r.width / 2) * 0.12) + 'px ' + ((e.clientY - r.top - r.height / 2) * 0.2) + 'px';
    });
    btn.addEventListener('pointerleave', function () { btn.style.translate = ''; });
  });
})();

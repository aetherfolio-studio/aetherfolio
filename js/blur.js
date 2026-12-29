// Text fades in from a soft blur as it scrolls into view.
(function () {
  if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var els = [].slice.call(document.querySelectorAll('main h1, main h2, main h3, main p, main li, body > section h1, body > section h2, body > section h3, body > section p, body > section li, footer h2, footer p'))
    // never hide text that lives inside a fold-open box (FAQ) or a form
    .filter(function (el) {
      if (el.matches('main h1, main h1 + p')) return false; // these fade in with CSS, without waiting for scripts
      if (el.closest('details, form, [class*="faq"], [class*="accordion"]')) return false;
      for (var p = el; p && p !== document.body; p = p.parentElement) if (p.offsetHeight === 0) return false;
      return true;
    });
  var io = new IntersectionObserver(function (entries) {
    var i = 0;
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      var el = e.target;
      io.unobserve(el);
      if (el.dataset.seen) return;
      el.style.animationDelay = Math.min(i++ * 60, 240) + 'ms';
      el.classList.add('blur-in');
      el.classList.remove('blur-wait');
      el.addEventListener('animationend', function () { el.classList.remove('blur-in'); }, { once: true });
    });
  }, { threshold: 0.05 });
  // arriving by a page slide: what is already on screen needs no second entrance
  if (document.documentElement.dataset.turn) els = els.filter(function (el) { return el.getBoundingClientRect().top >= innerHeight; });
  els.forEach(function (el) { el.classList.add('blur-wait'); io.observe(el); });
  document.documentElement.classList.remove('blur-pre');
})();

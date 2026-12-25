// Text fades in from a soft blur as it scrolls into view.
(function () {
  if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var els = [].slice.call(document.querySelectorAll('main h1, main h2, main h3, main p, main li, body > section h1, body > section h2, body > section h3, body > section p, body > section li, footer h2, footer p'))
    // never hide text that lives inside a fold-open box (FAQ) or a form
    .filter(function (el) {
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
      el.style.animationDelay = Math.min(i++ * 130, 650) + 'ms';
      el.classList.add('blur-in');
      el.classList.remove('blur-wait');
      el.addEventListener('animationend', function () { el.classList.remove('blur-in'); }, { once: true });
    });
  }, { threshold: 0.05 });
  els.forEach(function (el) { el.classList.add('blur-wait'); io.observe(el); });
  document.documentElement.classList.remove('blur-pre');
})();

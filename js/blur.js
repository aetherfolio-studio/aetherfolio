// Text fades in from a soft blur as it scrolls into view.
(function () {
  if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var els = [].slice.call(document.querySelectorAll('main h1, main h2, main h3, main p, main li, body > section h1, body > section h2, body > section h3, body > section p, body > section li, footer h2, footer p'));
  var io = new IntersectionObserver(function (entries) {
    var i = 0;
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      var el = e.target;
      io.unobserve(el);
      el.style.animationDelay = Math.min(i++ * 70, 350) + 'ms';
      el.classList.add('blur-in');
      el.classList.remove('blur-wait');
      el.addEventListener('animationend', function () { el.classList.remove('blur-in'); }, { once: true });
    });
  }, { threshold: 0.05 });
  els.forEach(function (el) { el.classList.add('blur-wait'); io.observe(el); });
})();

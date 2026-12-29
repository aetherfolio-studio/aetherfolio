// Phone only: bottom tab bar and "Read more" on long service cards.
(function () {
  if (!matchMedia('(max-width:767px)').matches) return;
  var here = location.pathname.replace(/\.html$/, '').replace(/\/index$/, '/') || '/';
  // each icon: a body that fills when active, and a detail line on top
  var tabs = [
    ['/', 'Home', 'M4 11.4a2 2 0 0 1 .7-1.5l6-5.1a2 2 0 0 1 2.6 0l6 5.1a2 2 0 0 1 .7 1.5v7.1a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z', 'M9.7 20.3v-4.6a2.3 2.3 0 0 1 4.6 0v4.6'],
    ['/work', 'Work', 'M11 3.1a2 2 0 0 1 2 0l6 3.4a2 2 0 0 1 1 1.7v7.6a2 2 0 0 1-1 1.7l-6 3.4a2 2 0 0 1-2 0l-6-3.4a2 2 0 0 1-1-1.7V8.2a2 2 0 0 1 1-1.7z', 'M4.6 7.7 12 12l7.4-4.3M12 12v8.6'],
    ['/services', 'Services', 'M3.6 5.6a2 2 0 0 1 2-2h5.9a2 2 0 0 1 1.4.6l7 7a2 2 0 0 1 0 2.8l-5.9 5.9a2 2 0 0 1-2.8 0l-7-7a2 2 0 0 1-.6-1.4z', 'M8.3 8.3h.01M11 14.6l3.6-3.6'],
    ['/about', 'About', 'M4.2 3.6 9 6.8h6l4.8-3.2.8 8.6-8.6 8.4-8.6-8.4z', 'M3.7 12.2 9 13.8l3 6 3-6 5.3-1.6M9 10.4h.01M15 10.4h.01'],
    ['/contact', 'Contact', 'M5.8 4h12.4A2.8 2.8 0 0 1 21 6.8v7.4a2.8 2.8 0 0 1-2.8 2.8h-5.7l-4.3 3.4a.6.6 0 0 1-1-.5V17H5.8A2.8 2.8 0 0 1 3 14.200V6.800A2.800 2.800 0 0 1 5.800 4z', 'M8 10.500h.01M12 10.500h.01M16 10.500h.01']
  ];
  var bar = document.createElement('nav');
  bar.className = 'tabbar';
  bar.setAttribute('aria-label', 'Quick links');
  bar.innerHTML = '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><linearGradient id="tabWarm" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#ffd9a0"/><stop offset="1" stop-color="#ff9f8a"/></linearGradient></svg>' + tabs.map(function (t) {
    var on = t[0] === '/' ? here === '/' : here.indexOf(t[0]) === 0;
    return '<a href="' + t[0] + '"' + (on ? ' aria-current="page"' : '') + '><svg viewBox="0 0 24 24" aria-hidden="true"><path class="b" d="' + t[2] + '"/><path class="l" d="' + t[3] + '"/></svg><span>' + t[1] + '</span></a>';
  }).join('');
  document.body.appendChild(bar);
  document.body.classList.add('has-tabbar');
  // the bar steps aside while someone types, so it never covers the form
  document.addEventListener('focusin', function (e) { if (e.target.matches('input:not([type=radio]),textarea')) bar.classList.add('away'); });
  document.addEventListener('focusout', function () { bar.classList.remove('away'); });

  [].forEach.call(document.querySelectorAll('#manifesto > div > div:not(.editorial-divider)'), function (card) {
    if (card.querySelectorAll('p').length < 3) return;
    card.classList.add('svc', 'short');
    var more = document.createElement('button');
    more.type = 'button';
    more.className = 'more';
    more.textContent = 'Read more +';
    more.setAttribute('aria-expanded', 'false');
    more.onclick = function () {
      var short = card.classList.toggle('short');
      more.textContent = short ? 'Read more +' : 'Show less -';
      more.setAttribute('aria-expanded', String(!short));
    };
    card.appendChild(more);
  });
})();

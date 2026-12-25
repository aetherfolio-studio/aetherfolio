// Phone only: bottom tab bar and "Read more" on long service cards.
(function () {
  if (!matchMedia('(max-width:767px)').matches) return;
  var here = location.pathname.replace(/\.html$/, '').replace(/\/index$/, '/') || '/';
  var tabs = [
    ['/', 'Home', 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10'],
    ['/work', 'Work', 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z'],
    ['/services', 'Services', 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5'],
    ['/about', 'About', 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c1-5 15-5 16 0'],
    ['/contact', 'Contact', 'M3 6h18v12H3zM3 7l9 7 9-7']
  ];
  var bar = document.createElement('nav');
  bar.className = 'tabbar';
  bar.setAttribute('aria-label', 'Quick links');
  bar.innerHTML = tabs.map(function (t) {
    var on = t[0] === '/' ? here === '/' : here.indexOf(t[0]) === 0;
    return '<a href="' + t[0] + '"' + (on ? ' aria-current="page"' : '') + '><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + t[2] + '"/></svg>' + t[1] + '</a>';
  }).join('');
  document.body.appendChild(bar);
  document.body.classList.add('has-tabbar');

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

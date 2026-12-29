// Work page. To add a project: copy one { ... } block, change it, put its pictures in /assets/projects/.
// The first picture is the card cover. "link" is optional.
var PROJECTS = [
  {
    study: '/work/tuckwold', name: 'Tuckwold', tag: '3D product configurator · Demo',
    link: ['Try the 3D sofa', 'https://tuckwold.vercel.app'],
    short: 'A sofa builder with 648 possible designs and a live price.',
    text: [
      'A 3D sofa builder for a furniture brand we invented. Choose the size, arms, fabric, colour and legs, and watch the sofa and its price respond.',
      'Turn it, look inside, check its measurements, or place it in your own room with a phone. Then send the shop your exact design.'
    ],
    note: 'Tuckwold is a demo shop we made up. The sofas and prices are not real.',
    pictures: [
      ['tuckwold', 'Choose each part and see it change in 3D'],
      ['tuckwold-inside', 'Look inside: the sofa comes apart so you can see each piece.'],
      ['tuckwold-measure', 'Measure: check that it will fit your room.'],
      ['tuckwold-evening', 'Evening: see the sofa by lamplight.']
    ]
  },
  {
    study: '/work/gollop', name: 'Gollop', tag: '3D scroll website · Demo',
    link: ['Dive in', 'https://gollop.vercel.app'],
    short: 'A soft drink launch told as one long dive.',
    text: [
      'A 3D website for a drink we invented. Scrolling carries a can from warm air into deep water, until it settles on ice at 3 degrees.',
      'A simple version, with a slider that frosts the can, is one tap away. We created the brand, the cans and the site.'
    ],
    note: 'Gollop is a demo brand we made up. You cannot buy the drinks.',
    pictures: [
      ['gollop', 'A can of Gollop splashes into the sea'],
      ['gollop-dive', 'Underwater, with real 3D letters and fruit.'],
      ['gollop-pick', 'Pick a flavour and the water changes colour.'],
      ['gollop-simple', 'The Simple version: slide to 3 degrees and watch the can frost over.']
    ]
  },
  {
    name: 'SignNod', tag: 'App · Sign language',
    link: ['Try the real app', '/signnod/'],
    short: 'An assistant you sign to.',
    text: [
      'An assistant you sign to. It reads American Sign Language, waits for your yes, then answers in words and in sign.',
      "We designed and built the app around Sign-Speak's IRIS 5 sign-recognition model."
    ],
    note: "Pictures are from the real app. The signers are made by computer. Deaf signers haven't tested it yet.",
    pictures: [
      ['signnod-weather', 'Answering a weather question in words and sign'],
      ['signnod-sign', 'You sign: raise a hand to start. No need to speak or press a button.'],
      ['signnod-confirm', 'You say yes: you see your words first, so you can fix a mistake.'],
      ['signnod-timer', 'It does the job: here it sets a timer. The screen flashes when time is up.']
    ]
  },
  {
    study: '/work/aurelle', name: 'Aurelle', tag: 'Website concept · Homes',
    link: ['Explore Aurelle', '/demo/aurelle/'],
    short: 'A property site as calm as the homes on it.',
    text: [
      'A concept for an agency with a small number of remarkable homes: quiet pages, generous photography and a simple way to arrange a viewing.',
      'It includes eight homes, useful filters and a shortlist that needs no account.'
    ],
    pictures: [['aurelle-home', 'The Aurelle home page']]
  },
  {
    name: 'Seven Days', tag: 'Game',
    short: 'One week to help a village.',
    text: ['A game about a small spirit with one week to help a village.'],
    link: ['Play on itch.io', 'https://aetherfolio-studio.itch.io/seven-days'],
    pictures: [
      ['seven-days', 'The small spirit in the village'],
      ['seven-days-rain', 'Bring rain to a dry field and mend homes.'],
      ['seven-days-night', 'Watch neighbours start to help each other.']
    ]
  },
  {
    name: 'The Red Files', tag: 'Game · Earlier work',
    short: 'A short puzzle horror game.',
    text: ['A short puzzle horror game.'],
    link: ['Play on itch.io', 'https://aetherfolio-studio.itch.io/the-red-files'],
    pictures: [['red-files', 'A dark corridor with red floor lights']]
  }
];

(function () {
  var grid = document.getElementById('projects');
  if (!grid) return;
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }
  function pic(p, lazy) {
    var img = el('img');
    img.src = '/assets/projects/' + p[0] + '.webp?v=1';
    img.alt = p[1];
    if (lazy) img.loading = 'lazy';
    return img;
  }

  var box = el('dialog', 'wk-box');
  document.body.appendChild(box);
  box.addEventListener('click', function (e) { if (e.target === box) box.close(); });

  function open(pr) {
    box.textContent = '';
    box.setAttribute('aria-label', pr.name);
    var inner = el('div', 'wk-inner');
    var close = el('button', 'wk-close', '✕');
    close.type = 'button';
    close.setAttribute('aria-label', 'Close');
    close.onclick = function () { box.close(); };

    var big = el('figure', 'wk-big');
    var img = pic(pr.pictures[0]), cap = el('figcaption', '', pr.pictures[0][1]);
    big.append(img, cap);
    inner.append(close, big);

    if (pr.pictures.length > 1) {
      var row = el('div', 'wk-thumbs');
      pr.pictures.forEach(function (p, i) {
        var t = el('button', i ? '' : 'on');
        t.type = 'button';
        t.setAttribute('aria-label', p[1]);
        t.appendChild(pic(p, true));
        t.onclick = function () {
          img.src = t.firstChild.src; img.alt = cap.textContent = p[1];
          [].forEach.call(row.children, function (c) { c.className = c === t ? 'on' : ''; });
        };
        row.appendChild(t);
      });
      inner.appendChild(row);
    }

    inner.append(el('span', 'wk-tag', pr.tag), el('h2', '', pr.name));
    pr.text.forEach(function (t) { inner.appendChild(el('p', '', t)); });
    if (pr.note) inner.appendChild(el('p', 'wk-note', pr.note));
    if (pr.study) {
      var st = el('a', 'wk-btn bg-paper-white', 'Read the case study');
      st.href = pr.study;
      inner.appendChild(st);
    }
    if (pr.link) {
      var a = el('a', pr.study ? 'wk-also' : 'wk-btn bg-paper-white', pr.link[0]);
      a.href = pr.link[1]; a.target = '_blank'; a.rel = 'noopener noreferrer';
      inner.appendChild(a);
    }
    box.appendChild(inner);
    box.showModal();
    box.scrollTop = 0;
  }

  PROJECTS.forEach(function (pr, i) {
    var card = el('article', 'wk-card');
    var cover = el('div', 'wk-cover');
    cover.append(pic(pr.pictures[0], i > 0), el('span', 'wk-max', '⤢'));
    var body = el('div', 'wk-body');
    var btn = el('button', 'wk-open', 'Open ' + pr.name);
    btn.type = 'button';
    btn.onclick = function () { open(pr); };
    body.append(el('span', 'wk-tag', pr.tag), el('h2', '', pr.name), el('p', '', pr.short));
    card.append(cover, body, btn);
    grid.appendChild(card);
  });
})();

// Home page sofa: pick a colour, drag to turn. It is our Tuckwold 3D sofa, live (js/sofa3d.js), loaded as the scene gets near.
// Where 3D cannot run, it falls back to pictures: 33 angles per colour, loaded only when someone starts to use it.
(function () {
  var box = document.getElementById('roomPics'), name = document.getElementById('roomName'), tip = document.getElementById('roomTip');
  if (!box) return;
  var N = 33, MID = 16, tall = matchMedia('(max-width: 767px) and (max-aspect-ratio: 7/10)'), small = tall.matches, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var colour = 'marigold', sets = {}, at = MID, goal = MID, vel = 0, drag = null, raf = 0, shown = '', fade = null;
  var still = box.querySelector('img'), cv = document.createElement('canvas'), g = cv.getContext('2d');
  cv.setAttribute('aria-hidden', 'true'); box.appendChild(cv);

  // ---- live 3D
  var mode = 'wait', sofa = null, sec = document.getElementById('build'), view = document.createElement('canvas'), tipText = tip && tip.lastChild, hinted = false;
  view.setAttribute('aria-hidden', 'true'); view.id = 'sofaView';
  function pictures() { mode = 'pics'; view.remove(); if (tipText) tipText.nodeValue = 'Drag to turn'; }
  function live() {
    var im = box.querySelector('img');
    box.appendChild(view);
    import('/js/sofa3d.js?v=1').then(function (m) {
      return m.start(box, view, {
        square: function () { return tall.matches; },
        place: function () { return getComputedStyle(view).objectPosition.split(' ').map(function (v) { return parseFloat(v) / 100; }); },
        color: function () { return colour; },
        onTurn: function (a) { var d = Math.round(-a * 180 / Math.PI); box.setAttribute('aria-valuenow', d); box.setAttribute('aria-valuetext', d ? Math.abs(d) + ' degrees to the ' + (d > 0 ? 'right' : 'left') : 'Facing you'); }
      });
    }).then(function (s) {
      sofa = s; mode = 'live'; view.className = 'on';
      if (tipText) tipText.nodeValue = 'Drag to turn';
      view.addEventListener('webglcontextlost', function () { sofa = null; pictures(); });
      hint();
    }).catch(function (e) { console.warn('3D sofa not available, using pictures', e); pictures(); });
  }
  function hint() { if (sofa && !hinted && !calm && sec.classList.contains('done')) { hinted = true; setTimeout(function () { if (sofa && !touched) sofa.sway(); }, 900); } }
  var touched = false;
  var gl = null; try { gl = document.createElement('canvas').getContext('webgl2'); } catch (e) {}
  if (gl) {
    var end = gl.getExtension('WEBGL_lose_context'); if (end) end.loseContext();
    if (tipText) tipText.nodeValue = 'Loading 3D';
    var near3d = new IntersectionObserver(function (e) { if (e[0].isIntersecting) { near3d.disconnect(); if (document.readyState === 'complete') live(); else addEventListener('load', live); } }, { rootMargin: '30% 0px' });
    // not before the first scroll, so opening the page stays light
    var begin = function () { removeEventListener('scroll', begin); near3d.observe(sec); };
    if (scrollY > 20) begin(); else addEventListener('scroll', begin, { passive: true });
    new MutationObserver(function () { if (sec.classList.contains('done')) hint(); else if (sofa && touched) { touched = false; sofa.home(); } }).observe(sec, { attributes: true, attributeFilter: ['class'] });
  } else pictures();

  function stillSrc(c) { return '/assets/home/sofa-' + c + (small ? '-s' : '') + '-v2.webp'; }
  function set(c) {
    if (sets[c]) return sets[c];
    var s = sets[c] = [], order = [MID], step, i;
    for (step = 8; step >= 1; step /= 2) for (i = 0; i < N; i += step) if (order.indexOf(i) < 0) order.push(i);
    var next = 0;
    (function more() { // six at a time, widest steps first, so turning works at once and gets smoother
      if (next >= order.length) return;
      var k = order[next++], im = new Image();
      im.onload = function () { s[k] = im; kick(); more(); };
      im.onerror = more;
      im.src = '/assets/home/turn/' + c + (small ? '-s' : '') + '-' + k + '.webp';
      if (next < 6) more();
    })();
    return s;
  }
  function near(s, k) { for (var d = 0; d < N; d++) { if (s[k - d]) return s[k - d]; if (s[k + d]) return s[k + d]; } }
  function draw() {
    var im = near(sets[colour] || [], Math.round(at));
    if (!im) return;
    if (im.src === shown && !fade) return;
    var w = small ? 720 : 1400, h = small ? 720 : 752;
    if (cv.width !== w) { cv.width = w; cv.height = h; }
    g.globalAlpha = 1; g.drawImage(im, 0, 0, w, h);
    shown = im.src;
    if (fade) { var a = 1 - (performance.now() - fade.t) / 450; if (a > 0) { g.globalAlpha = a; g.drawImage(fade.im, 0, 0, w, h); } else fade = null; }
    cv.className = 'on';
  }
  function kick() { if (!raf) raf = requestAnimationFrame(tick); }
  function tick() {
    raf = 0;
    if (!drag && Math.abs(vel) > .01) { goal += vel; vel *= .92; }
    goal = Math.max(0, Math.min(N - 1, goal));
    at += (goal - at) * (calm ? 1 : .28);
    if (Math.abs(goal - at) < .02) at = goal;
    if (started) draw();
    if (at !== goal || fade || (!drag && Math.abs(vel) > .01)) kick();
  }
  var started = false;
  function start() { if (started) return; started = true; set(colour); if (tip) tip.classList.add('gone'); }
  function say() { var d = Math.round((goal - MID) * 2.6); box.setAttribute('aria-valuenow', d); box.setAttribute('aria-valuetext', d ? Math.abs(d) + ' degrees to the ' + (d > 0 ? 'right' : 'left') : 'Facing you'); }

  box.addEventListener('pointerdown', function (e) { if (mode !== 'pics') { if (mode === 'live') { touched = true; if (tip) tip.classList.add('gone'); } return; } if (e.button) return; drag = { x: e.clientX, y: e.clientY, from: goal, ok: e.pointerType === 'mouse' }; vel = 0; if (drag.ok) { box.setPointerCapture(e.pointerId); start(); } });
  box.addEventListener('pointermove', function (e) {
    if (!drag) return;
    var dx = e.clientX - drag.x;
    if (!drag.ok) { if (Math.abs(dx) < 6) return; drag.ok = true; start(); }
    var was = goal;
    goal = Math.max(0, Math.min(N - 1, drag.from + dx / box.clientWidth * (small ? 38 : 48)));
    vel = calm ? 0 : Math.max(-1, Math.min(1, goal - was)) * .6;
    kick();
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (n) { box.addEventListener(n, function () { if (!drag) return; drag = null; kick(); say(); }); });
  box.addEventListener('dragstart', function (e) { e.preventDefault(); });
  box.addEventListener('keydown', function (e) {
    var k = { ArrowLeft: -2, ArrowRight: 2, Home: -N, End: N }[e.key];
    if (!k) return;
    e.preventDefault();
    if (mode === 'live') { touched = true; if (e.key === 'Home') sofa.home(); else if (e.key !== 'End') sofa.turn(k > 0 ? .3 : -.3); return; }
    if (mode !== 'pics') return;
    start(); vel = 0; goal = Math.max(0, Math.min(N - 1, goal + k)); say(); kick();
  });

  [].forEach.call(document.querySelectorAll('.tint input'), function (d) {
    d.parentNode.addEventListener('pointerenter', function () { if (!started && mode !== 'live') new Image().src = stillSrc(d.value); });
    d.addEventListener('change', function () {
      var c = d.value, label = d.getAttribute('aria-label');
      name.textContent = label + ' velvet';
      if (mode === 'live') { colour = c; touched = true; sofa.color(c); return; }
      if (started) { // already turning: keep the angle, fade to the new colour as soon as it is here
        var old = near(sets[colour], Math.round(at)), s = set(c), wait = setInterval(function () {
          if (!d.checked) return clearInterval(wait);
          if (!near(s, Math.round(at)) || (s.filter(Boolean).length < 5 && Math.abs(at - MID) > 1)) return;
          clearInterval(wait); colour = c; if (old && !calm) fade = { im: old, t: performance.now() }; kick();
        }, 40);
        return;
      }
      colour = c;
      var im = new Image();
      im.alt = label + ' velvet sofa in a lamp-lit blue room'; im.src = stillSrc(c); im.className = 'in';
      im.decode().then(function () {
        if (colour !== c || started) return;
        im.style.cssText = 'position:absolute;inset:0'; box.insertBefore(im, cv);
        setTimeout(function () { while (box.firstElementChild !== im && im.parentNode) box.firstElementChild.remove(); }, 650);
      }, function () {});
    });
  });
})();

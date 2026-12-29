// Home page: scrolling builds the sofa in four stages, then hands over to room.js so it can be turned.
(function () {
  var sec = document.getElementById('build');
  var calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (sec) {
    // the later pictures wait for the first scroll
    var go = function () { sec.classList.add('go'); removeEventListener('scroll', go); [].forEach.call(sec.querySelectorAll('img[loading]'), function (i) { i.loading = 'eager'; }); };
    if (calm || scrollY > 20) go(); else addEventListener('scroll', go, { passive: true });
    var ly = sec.querySelectorAll('.ly'), cap = sec.querySelectorAll('.cap'), seam = sec.querySelector('.seam'), frame = sec.querySelector('.frame'), marks = sec.querySelectorAll('.marks i');
    if (calm) sec.className = 'done calm go';
    else {
      var dusk = document.createElement('b'); dusk.className = 'dusk'; frame.insertBefore(dusk, seam);
      var FROM = [0, .07, .31, .56], LONG = [0, .17, .17, .30], last = 0;
      var v = -1, goal = 0, open = 1, raf = 0, live = false, on = -1;
      var clamp = function (x) { return Math.max(0, Math.min(1, x)); }, ease = function (t) { return t * t * (3 - 2 * t); };
      var measure = function () {
        var r = sec.getBoundingClientRect(), h = innerHeight;
        if (r.bottom < 0 || r.top > h) v = -1; // out of sight: no need to play it
        open = clamp(1 - r.top / h);
        goal = clamp(-r.top / (r.height - h));
        if (!raf && live) raf = requestAnimationFrame(draw);
      };
      var draw = function (now) {
        raf = 0;
        // follows the scroll, but never faster than this, so a quick flick still plays the change
        var dt = Math.min(.05, last ? (now - last) / 1000 : .016), top = (v > .54 && v < .87 ? .2 : .42) * dt, d = (goal - v) * (1 - Math.exp(-10 * dt));
        last = now;
        v = v < 0 ? goal : v + Math.max(-top, Math.min(top, d));
        if (Math.abs(goal - v) < .0004) v = goal;
        // two wipes, then a slow sunset, with a rest between them so each stage can be read
        var s = 0, seamAt = -1;
        for (var i = 1; i < 4; i++) {
          var t = ease(clamp((v - FROM[i]) / LONG[i]));
          if (i === 3) { ly[i].style.opacity = t; dusk.style.opacity = Math.sin(t * Math.PI); }
          else ly[i].style.clipPath = 'inset(0 ' + (100 - t * 100) + '% 0 0)';
          ly[i].style.visibility = t ? 'visible' : 'hidden';
          if (t > .5) s = i;
          if (i < 3 && t > 0 && t < 1) seamAt = t;
        }
        seam.style.opacity = seamAt < 0 ? 0 : 1;
        if (seamAt >= 0) seam.style.transform = 'translateX(' + seamAt * frame.clientWidth + 'px)';
        frame.style.setProperty('--open', ease(open).toFixed(3));
        if (v > .88) s = 4;
        if (s !== on) {
          on = s;
          [].forEach.call(cap, function (c, k) { c.classList.toggle('on', k === s); });
          [].forEach.call(marks, function (m, k) { m.classList.toggle('on', k <= s); });
          sec.classList.toggle('done', s === 4);
        }
        if (v !== goal) raf = requestAnimationFrame(draw); else last = 0;
      };
      new IntersectionObserver(function (e) {
        live = e[0].isIntersecting;
        if (live && sec.classList.contains('go')) { [].forEach.call(sec.querySelectorAll('img[loading]'), function (i) { i.loading = 'eager'; }); measure(); }
      }, { rootMargin: '60% 0px' }).observe(sec);
      addEventListener('scroll', measure, { passive: true });
      addEventListener('resize', measure);
      measure();
    }
  }
  // Project cards lean towards the mouse, with a soft light that follows it.
  if (!calm && matchMedia('(hover: hover) and (pointer: fine)').matches) [].forEach.call(document.querySelectorAll('.home-wk .wk-card'), function (c) {
    c.addEventListener('pointermove', function (e) {
      var r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      c.style.setProperty('--ry', ((x - .5) * 13).toFixed(2) + 'deg'); c.style.setProperty('--rx', ((.5 - y) * 10).toFixed(2) + 'deg');
      c.style.setProperty('--mx', x * 100 + '%'); c.style.setProperty('--my', y * 100 + '%');
    });
    c.addEventListener('pointerleave', function () { c.style.setProperty('--rx', '0deg'); c.style.setProperty('--ry', '0deg'); });
  });
})();

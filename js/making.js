// "The making of a sofa": four matching views of one room, wiped from one to the next.
// v runs from 0 to 3. Each layer after the first is uncovered from the left as v passes it.
(function () {
  var stage = document.getElementById('stage'), range = document.getElementById('stageRange'), text = document.getElementById('stageText');
  if (!stage || !range) return;
  var layers = stage.querySelectorAll('.ly'), seam = stage.querySelector('.seam'), ticks = document.querySelectorAll('.ticks button');
  var calm = matchMedia('(prefers-reduced-motion: reduce)').matches, v = .5, goal = .5, raf = 0, drag = null, touched = false, said = -1;
  var STAGES = [
    ['Structure', 'We model the product to its real measurements, in separate parts, so each one can be swapped.'],
    ['Form', 'We shape every cushion, seam and fold in plain clay. If it looks right here, it will look right in any fabric.'],
    ['Material', 'Velvet, oak and painted plaster each catch the light in their own way. This is where a model becomes a product.'],
    ['Light', 'Evening falls and the lamp comes on. The right atmosphere lets a buyer imagine the sofa at home.']
  ];
  function paint() {
    for (var i = 1; i < layers.length; i++) {
      var t = Math.max(0, Math.min(1, v - i + 1));
      layers[i].style.clipPath = 'inset(0 ' + (100 - t * 100) + '% 0 0)';
      layers[i].style.visibility = t ? 'visible' : 'hidden';
    }
    var f = v - Math.floor(v);
    seam.style.left = f * 100 + '%';
    seam.style.opacity = f > .004 && f < .996 ? 1 : 0;
    var k = Math.round(v + .001);
    if (k !== said) {
      said = k;
      text.innerHTML = '<b>' + STAGES[k][0] + '.</b> ' + STAGES[k][1];
      range.setAttribute('aria-valuetext', STAGES[k][0]);
      [].forEach.call(ticks, function (b, i) { b.setAttribute('aria-pressed', i === k); });
    }
  }
  function tick() {
    raf = 0;
    v += (goal - v) * (calm ? 1 : drag ? .4 : .09);
    if (Math.abs(goal - v) < .002) v = goal;
    range.value = Math.round(v * 100);
    paint();
    if (v !== goal) raf = requestAnimationFrame(tick);
  }
  function go(x) { goal = Math.max(0, Math.min(3, x)); if (!raf) raf = requestAnimationFrame(tick); }
  range.addEventListener('input', function () { touched = true; v = goal = range.value / 100; paint(); });
  [].forEach.call(ticks, function (b) { b.addEventListener('click', function () { touched = true; go(b.dataset.v / 100); }); });
  stage.addEventListener('pointerdown', function (e) { if (e.button) return; touched = true; drag = { x: e.clientX, from: goal }; if (e.pointerType === 'mouse') stage.setPointerCapture(e.pointerId); });
  stage.addEventListener('pointermove', function (e) { if (drag) go(drag.from + (e.clientX - drag.x) / stage.clientWidth * 1.6); });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (n) { stage.addEventListener(n, function () { drag = null; }); });
  paint();
  // The first time it is seen, it plays once from structure to light, then rests half way. Touching it stops that.
  if (calm || !('IntersectionObserver' in window)) return;
  v = goal = 0; paint();
  var io = new IntersectionObserver(function (en) {
    if (!en[0].isIntersecting) return;
    io.disconnect();
    Promise.all([].map.call(stage.querySelectorAll('img'), function (i) { i.loading = 'eager'; return i.decode().catch(function () {}); })).then(function () {
      var t0 = 0;
      requestAnimationFrame(function run(now) {
        if (touched) return;
        t0 = t0 || now;
        var p = Math.min(1, (now - t0) / 5200), e = p < .5 ? 2 * p * p : 1 - Math.pow(2 - 2 * p, 2) / 2;
        v = goal = 2.5 * e; range.value = Math.round(v * 100); paint();
        if (p < 1) requestAnimationFrame(run);
      });
    });
  }, { threshold: .45 });
  io.observe(stage);
})();

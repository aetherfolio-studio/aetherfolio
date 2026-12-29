// Instant signs: the person teaches a sign once or twice, and it's matched on this device in milliseconds.
// Only hand positions are kept, never video.
const JOINTS = 21;

// One look at the hands, in a form that doesn't depend on how close the person is.
export function pose(result, width, height) {
  const wide = width / height;
  return result.landmarks.map((p, i) => {
    const size = Math.hypot((p[0].x - p[9].x) * wide, p[0].y - p[9].y, (p[0].z - p[9].z) * wide) || 1;
    const w = result.worldLandmarks[i];
    const palm = Math.hypot(w[0].x - w[9].x, w[0].y - w[9].y, w[0].z - w[9].z) || 1;
    const shape = [];
    for (let k = 1; k < JOINTS; k++) shape.push((w[k].x - w[0].x) / palm, (w[k].y - w[0].y) / palm, (w[k].z - w[0].z) / palm);
    return { x: p[0].x * wide, y: p[0].y, size, shape };
  }).sort((a, b) => a.x - b.x);
}

// Turns a list of { t, hands } into evenly spaced steps with places measured from the middle of the sign.
export function tidy(looks) {
  const seen = looks.filter((l) => l.hands.length);
  if (seen.length < 3) return null;
  const all = seen.flatMap((l) => l.hands);
  const mid = (f) => all.map(f).sort((a, b) => a - b)[all.length >> 1];
  const cx = mid((h) => h.x), cy = mid((h) => h.y), size = mid((h) => h.size);
  const from = seen[0].t, to = seen.at(-1).t;
  const steps = Math.max(6, Math.min(40, Math.round((to - from) / 90)));
  return Array.from({ length: steps }, (_, i) => {
    const t = from + (to - from) * i / (steps - 1);
    const near = seen.reduce((best, l) => (Math.abs(l.t - t) < Math.abs(best.t - t) ? l : best));
    return near.hands.map((h) => ({ x: round((h.x - cx) / size), y: round((h.y - cy) / size), shape: h.shape.map(round) }));
  });
}
const round = (n) => Math.round(n * 100) / 100;

function handGap(a, b) {
  let shape = 0;
  for (let k = 0; k < a.shape.length; k += 3) shape += Math.hypot(a.shape[k] - b.shape[k], a.shape[k + 1] - b.shape[k + 1], (a.shape[k + 2] - b.shape[k + 2]) * 0.5);
  return shape / (JOINTS - 1) + Math.min(Math.hypot(a.x - b.x, a.y - b.y), 4) * 0.18;
}
function stepGap(a, b) {
  if (a.length === b.length) return a.length === 1 ? handGap(a[0], b[0]) : (handGap(a[0], b[0]) + handGap(a[1], b[1])) / 2;
  const [one, two] = a.length < b.length ? [a, b] : [b, a];
  return Math.min(...two.map((h) => handGap(one[0], h))) + 0.25; // a hand is missing
}

// How different two signs are. Speed doesn't matter, and the first and last moments,
// when hands come up and go down, count for little.
export function gap(a, b) {
  const n = a.length, m = b.length, freeA = Math.floor(n / 4), freeB = Math.floor(m / 4);
  const cost = Array.from({ length: n }, () => new Float64Array(m).fill(Infinity));
  const long = Array.from({ length: n }, () => new Float64Array(m));
  let best = Infinity;
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    const here = stepGap(a[i], b[j]);
    let c = (i <= freeA && j === 0) || (j <= freeB && i === 0) ? 0 : Infinity, l = 0;
    for (const [p, q] of [[i - 1, j - 1], [i - 1, j], [i, j - 1]]) {
      if (p >= 0 && q >= 0 && cost[p][q] / Math.max(long[p][q], 1) < c / Math.max(l, 1)) { c = cost[p][q]; l = long[p][q]; }
    }
    cost[i][j] = c + here;
    long[i][j] = l + 1;
    if ((i === n - 1 && j >= m - 1 - freeB) || (j === m - 1 && i >= n - 1 - freeA)) best = Math.min(best, cost[i][j] / long[i][j]);
  }
  return best;
}

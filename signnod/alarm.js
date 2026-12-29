// Notices a timer or an alarm: a sound with clear notes that keeps repeating.
// It only looks at loudness per note, on this device. Nothing is recorded or sent.
const LOW = 350, NOTES = 46;       // note bands, a semitone each, 350 Hz to about 5 kHz
const TICK = 50;                   // milliseconds between looks
const KEEP = 360;                  // looks to remember: 18 seconds
const SAME = 0.8;                  // how alike two rounds must be, from -1 to 1

export function alarmWatch(rate, fftSize) {
  const hz = rate / fftSize;
  const bands = Array.from({ length: NOTES }, (_, i) => {
    const from = LOW * 2 ** (i / 12), to = LOW * 2 ** ((i + 1) / 12);
    return [Math.round(from / hz), Math.max(Math.round(to / hz), Math.round(from / hz) + 1)];
  });
  const floor = new Float64Array(NOTES).fill(1);
  let past = [], hits = 0, best = 0, turn = 0, last = new Float64Array(NOTES);

  return {
    clear() { past = []; hits = 0; best = 0; },
    get best() { return best; },
    // db: the analyser's loudness per frequency. Returns true once something is ringing.
    look(db) {
      const now = new Float64Array(NOTES);
      for (let i = 0; i < NOTES; i++) {
        let p = 0;
        for (let k = bands[i][0]; k < bands[i][1]; k++) p = Math.max(p, 10 ** (Math.max(db[k], -120) / 20));
        floor[i] = Math.min(floor[i] * 1.002, Math.max(p, 1e-5)); // the room's own hum
        const loud = p > floor[i] * 3 && p > 0.0004 ? Math.sqrt(p) : 0;
        now[i] = (loud + last[i]) / 2; // blur a little, so quick beeps line up
        last[i] = loud;
      }
      past.push(now);
      if (past.length > KEEP) past.shift();
      if (++turn % 4) return hits >= 3; // compare 5 times a second
      best = rounds(past);
      hits = best > SAME ? hits + 1 : 0;
      return hits >= 3;
    },
  };
}

function rounds(past) {
  const loud = past.map((bands) => bands.reduce((sum, b) => sum + b * b, 0));
  let best = 0, broke = false;
  for (let lag = 5; lag <= 140; lag++) { // repeats every 0.25 to 7 seconds
    const span = Math.max(Math.round(lag * 1.3), 60);
    if (past.length < span + lag) break;
    const same = alike(past, lag, span);
    // A long steady sound is always like itself. A real round differs in between, then comes back.
    if (same < 0.5) broke = true;
    else if (broke && same > best && everyRound(loud, lag)) best = same;
  }
  return best;
}

// One ding, or two, is not an alarm. The last rounds must all have sound in them.
function everyRound(loud, lag) {
  const n = lag <= 90 ? 3 : 2, end = loud.length;
  if (end < n * lag) return false;
  const sums = Array.from({ length: n }, (_, r) => loud.slice(end - (r + 1) * lag, end - r * lag).reduce((a, b) => a + b, 0));
  return Math.min(...sums) > Math.max(...sums) * 0.3;
}

// How well the last stretch of sound matches the one before it, from -1 to 1.
function alike(past, lag, span) {
  const end = past.length, mean = new Float64Array(NOTES);
  for (let t = end - span; t < end; t++) for (let i = 0; i < NOTES; i++) mean[i] += past[t][i] / span;
  let ab = 0, aa = 0, bb = 0, total = 0, peaks = 0;
  for (let t = end - span; t < end; t++) {
    const a = past[t], b = past[t - lag];
    let sum = 0, top = 0;
    for (let i = 0; i < NOTES; i++) {
      const x = a[i] - mean[i], y = b[i] - mean[i];
      ab += x * y; aa += x * x; bb += y * y;
      const e = a[i] ** 4; sum += e; top = Math.max(top, e);
    }
    total += sum; peaks += top;
  }
  if (!total || peaks / total < 0.3) return 0; // a knock or a tap has no clear note
  return ab / Math.sqrt(aa * bb || 1);
}
export const ALARM_TICK = TICK;

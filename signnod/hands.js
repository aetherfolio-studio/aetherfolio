// Spots a raised hand, a thumbs up, and whether anyone is still signing.
// It also gives the hands' positions, for instant signs. It runs on this device. The page's security rule stops it from sending anything out.
import { pose } from '/signnod/signs.js';

let eyes = null;

export function wakeEyes() {
  eyes ??= import('/signnod/hands/vision_bundle.mjs').then(async ({ FilesetResolver, GestureRecognizer }) => {
    const files = await FilesetResolver.forVisionTasks('/signnod/hands');
    return GestureRecognizer.createFromOptions(files, {
      baseOptions: { modelAssetPath: '/signnod/hands/gesture_recognizer.task', delegate: 'CPU' },
      runningMode: 'VIDEO',
      numHands: 2,
    });
  });
  eyes.catch(() => { eyes = null; }); // try again next time
  return eyes;
}

// Spots a wave: one open hand whose fingertips swing back and forth at least three times.
// In studies, many Deaf people waved at an assistant to get its attention.
let trail = [];
export function waves(points, t, wide) {
  const p = points.length === 1 ? points[0] : null;
  const far = (a, b) => Math.hypot((p[a].x - p[b].x) * wide, p[a].y - p[b].y);
  const palm = p && far(0, 9);
  if (!p || palm < 0.05 || p[0].y > 0.95 || [[8, 6], [12, 10], [16, 14]].some(([tip, joint]) => far(tip, 0) < far(joint, 0) * 1.05)) {
    if (trail.length && t - trail.at(-1).t > 250) trail = [];
    return false;
  }
  trail = [...trail.filter((q) => t - q.t < 1500), { t, x: p[12].x * wide, y: p[12].y, wx: p[0].x * wide, wy: p[0].y, palm }];
  const size = trail.reduce((n, q) => n + q.palm, 0) / trail.length;
  const spread = (k) => Math.max(...trail.map((q) => q[k])) - Math.min(...trail.map((q) => q[k]));
  if (spread('wy') > size * 1.3 || spread('wx') > size * 2.5) return false; // the arm is going somewhere, so it isn't a wave
  const turns = (k) => {
    let count = 0, way = 0, edge = trail[0][k];
    for (const q of trail) {
      const move = q[k] - edge;
      if (way && Math.sign(move) === way) edge = q[k];
      else if (Math.abs(move) > size * 0.45) { if (way) count++; way = Math.sign(move); edge = q[k]; }
    }
    return count;
  };
  if (Math.max(turns('x'), turns('y')) < 3) return false;
  trail = [];
  return true;
}

let last = 0;
export function lookAt(recognizer, video) {
  last = Math.max(last + 1, performance.now()); // time may never go backwards
  const r = recognizer.recognizeForVideo(video, last);
  const seen = { raised: false, thumb: false, down: false, signing: false, points: r.landmarks, hands: pose(r, video.videoWidth, video.videoHeight) };
  for (const [i, points] of r.landmarks.entries()) {
    const p = points.map(({ x, y }) => ({ x: x * video.videoWidth / video.videoHeight, y }));
    const far = (a, b) => Math.hypot(p[a].x - p[b].x, p[a].y - p[b].y);
    const palm = far(0, 9);
    if (p[0].y < 0.92) seen.signing = true; // hands resting at the bottom don't count
    if (palm < 0.05) continue; // too small to be sure
    const FINGERS = [[8, 6], [12, 10], [16, 14], [20, 18]]; // tip and middle joint
    const straight = FINGERS.filter(([tip, joint]) => far(tip, 0) > far(joint, 0) * 1.15).length;
    const up = p[0].y - p[12].y;
    // Either side of the hand may face the camera.
    if (straight === 4 && up > palm * 1.1 && p[12].y < 0.6) seen.raised = true;
    const top = Math.min(...p.filter((_, k) => k !== 4 && k !== 3).map((q) => q.y));
    const ready = r.gestures[i]?.[0]?.categoryName === 'Thumb_Up';
    if (r.gestures[i]?.[0]?.categoryName === 'Thumb_Down') seen.down = true;
    if (straight === 0 && (ready || top - p[4].y > palm * 0.3)) seen.thumb = true;
  }
  return seen;
}

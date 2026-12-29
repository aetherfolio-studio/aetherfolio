// Learns from corrections. When someone fixes a wrong reading, their hand movements and their words are kept
// on this device. Next time they sign it that way, their own words come up first.
import { tidy, gap } from '/signnod/signs.js';

const MOST = 30;
const NEAR = 0.42;   // in tests, the same signing was mostly under 0.31 and different ones never under 0.61
const plain = (t) => t.toLowerCase().replace(/[^\p{L}\d ]/gu, '').replace(/\s+/g, ' ').trim();
let fixes = [];
try { fixes = JSON.parse(localStorage.getItem('signnod-' + 'fixes')) || []; } catch {}
const keep = () => { try { localStorage.setItem('signnod-' + 'fixes', JSON.stringify(fixes)); } catch {} };

export const allFixes = () => fixes;
export function forget(fix) { fixes = fixes.filter((f) => f !== fix); keep(); }

// path: the hands while signing. was: what was read. now: what they meant.
export function learn(path, was, now) {
  const sign = path && tidy(path);
  if (!was || !now || plain(was) === plain(now)) return;
  fixes = [...fixes.filter((f) => !(plain(f.now) === plain(now) && plain(f.was) === plain(was))), { was, now, sign }].slice(-MOST);
  keep();
}

// Their words for this signing, if they fixed one like it before.
export function recall(path, read) {
  const sign = path && tidy(path);
  let best = null;
  for (const f of fixes) {
    const off = sign && f.sign ? gap(f.sign, sign) : 9;
    // The same wrong words again count too, unless the hands clearly did something else.
    if (off < NEAR || (plain(f.was) === plain(read) && (off === 9 || off < 0.55))) if (!best || off < best.off) best = { fix: f, off };
  }
  return best && plain(best.fix.now) !== plain(read) ? best.fix : null;
}

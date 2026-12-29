import { alarmWatch, ALARM_TICK } from '/signnod/alarm.js';
import { wakeEyes, lookAt, waves } from '/signnod/hands.js';
import { tidy, gap } from '/signnod/signs.js';
import { goLive, clipFeed, blank } from '/signnod/live.js';
import { think, search, needsHelp, early, findPlace, forecast, fact, clock, spoken, hourIn } from '/signnod/brain.js';
import { cutter } from '/signnod/cut.js';
import { learn, recall, allFixes, forget } from '/signnod/fixes.js';

// This copy runs on a small shared credit. A link with ?code=... uses its own credit instead.
const API = 'https://aetherfolio-signnod.vercel.app';
const METER = 'https://signnod-meter.pages.dev';
let code = new URLSearchParams(location.search).get('code') || '';
try { if (code) sessionStorage.setItem('signnod-code', code); else code = sessionStorage.getItem('signnod-code') || ''; } catch {}
code = code.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 40) || 'public';
const HEAD = { 'Content-Type': 'application/json', 'x-demo-code': code };
const $ = (id) => document.getElementById(id);
const root = document.body;
const motion = !matchMedia('(prefers-reduced-motion: reduce)').matches;

let state = 'home';
let turn = 0;         // goes up when the person moves on, so late results are dropped
let demo = false;     // true while the sample signer and sample assistant are used
let media = null;     // camera and microphone
let recorder = null;  // records the signing
let typed = false;
let sound = null;     // the voice for the words on screen, fetched early so it plays at once
let player = null;
let ears = null;      // hears how loud the room is
let timers = [];
let meterTimer;       // follows the room's sound, also while words are being found
const signed = new Map(); // text -> promise of its signing video

// ---------- Screen ----------

const SCREENS = {
  home: ['Sign it. SignNod does it.', 'Timers, weather, maps, lists and more. You sign, you check the words, and the answer comes back in sign.'],
  ready: ['Fit your face and hands in the ring.', 'Sign one question, like “What’s the weather tomorrow?”'],
  mysigns: ['Ask with one sign.', 'Teach SignNod a sign. After that it acts right away, with no waiting. It also learns when you fix its words. Only your hand positions are saved, and only on this device.'],
  samples: ['Pick a question.', 'A computer-made signer signs it, and Sign-Speak reads it. Then SignNod really does it. You don’t need a camera or a microphone.'],
  past: ['Past questions', 'Tap one to ask it again. They’re saved only on this device.'],
  teach: ['', 'Then lower your hands.'],
  counting: ['Get ready to sign.'],
  signing: ['Recording your signing'],
  reading: ['', '', '', 'Reading your signing.'],
  checking: ['', '', '', 'Not said yet. Is this right?'],
  asking: ['', '', '', 'Saying it out loud'],
  doing: ['', '', '', 'Finding out…'],
  listening: ['Your assistant’s turn', 'The ring grows when it hears a sound.', 'Listening', ''],
  hearing: ['Your assistant’s turn', 'It answered. Finding the words now.', 'Got it', ''],
  answer: ['', ''],
  timer: [''],
  alert: ['Something is ringing.', 'It could be a timer or an alarm.', 'Ringing'],
  silent: ['No answer heard.', 'Make sure your assistant is awake and its volume is up. Then ask again.', '', ''],
};

function show(next) {
  timers.forEach(clearInterval);
  timers = [];
  const [title = '', note = '', big = '', small = ''] = SCREENS[next];
  state = next;
  if (!feed) line?.look(next === 'counting' || next === 'signing');
  root.dataset.state = next;
  root.classList.remove('previewing', 'playing');
  $('ring').style.removeProperty('--loud');
  delete root.dataset.scene;
  root.dataset.sky = next === 'timer' ? 'dusk' : 'day';
  $('ring').style.removeProperty('--left');
  $('mine').hidden = next !== 'mysigns';
  $('pick').hidden = next !== 'samples';
  $('past').hidden = next !== 'past';
  $('swap').hidden = true;
  for (const id of ['follow', 'city-form', 'credit', 'go', 'figure', 'things', 'chat', 'more']) $(id).hidden = true;
  drawHands();
  if (next !== 'checking') quick = null;
  letGo();
  $('title').textContent = title;
  $('note').textContent = note;
  $('big').textContent = big;
  $('small').textContent = small;
  hint();
  notice();
  for (const b of document.querySelectorAll('[data-in]')) b.hidden = !b.dataset.in.split(' ').includes(next);
  if (!past.length) $('before').hidden = true;
  if (next !== 'home' && !root.querySelector(':focus')?.checkVisibility()) $('title').focus({ preventScroll: true });
}

let noticeTimer;
function notice(text = '') {
  clearTimeout(noticeTimer);
  $('notice').textContent = text;
  $('notice').hidden = !text;
  if (text) noticeTimer = setTimeout(notice, 9000);
}

const size = (el, text) => { el.dataset.size = text.length < 34 ? 'xl' : text.length < 70 ? 'l' : text.length < 150 ? 'm' : 's'; };

// Plays a clip. A signer on a plain background is cut out. Any other clip stays in the round window.
const newClip = cutter($('show'), $('cut'), (how) => { root.dataset.clip = how; });
function playIn(src, { loop = false, mirror = false, label } = {}) {
  const v = $('show');
  if (v.dataset.own) { URL.revokeObjectURL(v.dataset.own); delete v.dataset.own; }
  if (src instanceof Blob) src = v.dataset.own = URL.createObjectURL(src);
  root.dataset.clip = 'wait';
  newClip();
  v.src = src;
  v.loop = loop;
  v.classList.toggle('mirror', mirror);
  v.setAttribute('aria-label', label);
  root.classList.add('playing');
  if (motion || !loop) v.play().catch(() => {});
  else v.currentTime = 0.9;
}
function clearClip() { $('show').pause(); root.classList.remove('playing'); }

function home(message) {
  turn++;
  stopAll();
  closeLine();
  media?.getTracks().forEach((t) => t.stop());
  media = null;
  eyes = null;
  guard?.close().catch(() => {});
  guard = null;
  awake?.release().catch(() => {});
  awake = null;
  $('camera').srcObject = null;
  demo = false;
  asked = '';
  chat = [];
  $('draft').value = '';
  show('home');
  if (motion) timers.push(setTimeout(story, 3400));
  playIn('/signnod/sample.mp4', { loop: true, label: 'A computer-made signer asking: What’s the weather tomorrow?' });
  if (message) notice(message);
}

function stopAll() {
  endLive = null;
  line?.drop();
  if (recorder?.state === 'recording') { recorder.onstop = null; recorder.stop(); }
  recorder = null;
  player?.pause();
  player = null;
  window.speechSynthesis?.cancel();
  clearInterval(meterTimer);
  ears?.close().catch(() => {});
  ears = null;
}

// ---------- Talking to the server ----------

const toText = (blob) => new Promise((done, fail) => {
  const r = new FileReader();
  r.onload = () => done(r.result.slice(r.result.indexOf(',') + 1));
  r.onerror = fail;
  r.readAsDataURL(blob);
});

async function post(path, body) {
  const r = await fetch(API + path, { method: 'POST', headers: HEAD, body: JSON.stringify(body), signal: AbortSignal.timeout(90000) });
  leftSoon();
  if (r.ok) return r;
  const why = await r.json().catch(() => null);
  if (why?.empty) usedUp();
  throw Object.assign(new Error(why?.error || 'Something went wrong. Try again.'), { told: true });
}

// ---------- Demo credit ----------

let leftTimer;
const leftSoon = () => { clearTimeout(leftTimer); leftTimer = setTimeout(showLeft, 1500); };
async function showLeft() {
  try {
    const got = await (await fetch(`${METER}/left?code=${code}`, { cache: 'no-store' })).json();
    if (typeof got.left !== 'number') return;
    $('left').textContent = `Free credit left: $${(Math.max(0, got.left) / 1e6).toFixed(2)}`;
    $('left').hidden = false;
    if (got.left < 10000) usedUp();
  } catch {}
}
let told = false;
function usedUp() {
  if (told) return;
  told = true;
  if (!$('empty').open) $('empty').showModal();
}

// Starts a slow job, then asks again until it's done.
async function job(kind, input, most = 60000) {
  const until = Date.now() + most;
  let j = await (await post('/api/job', { kind, ...input })).json();
  let drops = 0;
  while (!j.done) {
    if (Date.now() > until) throw Object.assign(new Error('That took too long. Try again.'), { told: true });
    try { j = await (await post('/api/job', { kind, id: j.id })).json(); drops = 0; } catch (err) {
      if (err.told || ++drops > 3) throw err; // ride out a short internet drop
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
  return j;
}
const sendClip = async (kind, blob) => (await job(kind, { mime: blob.type, data: await toText(blob) })).text.trim();
// One try only, so nobody's credit is spent twice.
const understood = sendClip;
const say = (err) => (err?.told ? err.message : 'Could not connect. Check the internet, then try again.');

function toSign(text) {
  if (!signed.has(text)) {
    const video = job('sign', { text }).then((j) => { if (!j.video) throw new Error(); return j.video; });
    video.catch(() => signed.delete(text));
    signed.set(text, video);
    setTimeout(() => signed.delete(text), 600000); // the video link stops working after a while
  }
  return signed.get(text);
}

// ---------- 1. Sign ----------

async function open(then) {
  const me = ++turn;
  const hall = new AudioContext(); // made during the tap, so browsers let it run
  hall.resume();
  $('open').disabled = true;
  if (typeof then !== 'function') openLine(); // it takes some seconds, so begin while the browser asks about the camera
  const video = { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 }, facingMode: 'user' };
  const audio = { echoCancellation: false, noiseSuppression: false, autoGainControl: true }; // keep the assistant's voice
  const got = new MediaStream();
  try {
    for (const t of (await navigator.mediaDevices.getUserMedia({ video, audio })).getTracks()) got.addTrack(t);
  } catch {
    // One of them is missing or blocked. Ask for each alone, and carry on with what there is.
    for (const want of [{ video }, { audio }]) {
      try { for (const t of (await navigator.mediaDevices.getUserMedia(want)).getTracks()) got.addTrack(t); } catch {}
    }
  }
  $('open').disabled = false;
  if (turn !== me) { if (!feed) closeLine(); hall.close(); return got.getTracks().forEach((t) => t.stop()); }
  media = got;
  guard?.close().catch(() => {});
  guard = hall;
  if (mic()) guardRoom(guard, guard.createMediaStreamSource(new MediaStream([mic()])));
  navigator.wakeLock?.request('screen').then((w) => { if (media === got) awake = w; else w.release(); }).catch(() => {});
  clearClip();
  if (!camera()) {
    closeLine();
    if (typeof then !== 'function') return type();
    mySigns();
    return notice('Teaching a sign needs your camera. Allow it in your browser, then try again.');
  }
  $('camera').srcObject = new MediaStream([camera()]);
  if (typeof then === 'function') then(); else show('ready');
  if (typeof then !== 'function') {
    openLine();
    const eye = camera().clone();
    eye.enabled = state === 'counting' || state === 'signing';
    if (line) line.use(eye); else eye.stop();
  }
  watchHands(got);
}
const camera = () => media?.getVideoTracks().find((t) => t.readyState === 'live');
const mic = () => media?.getAudioTracks().find((t) => t.readyState === 'live');

function countDown() {
  turn++;
  stopAll();
  clearClip();
  demo = false;
  if (!camera()) return open();
  openLine();
  show('counting');
  lowering = null;
  let left = 3;
  $('big').textContent = left;
  timers.push(setInterval(() => {
    $('big').textContent = --left || '';
    if (!left) record();
  }, 800));
}

function pick(...types) { return types.find((t) => MediaRecorder.isTypeSupported(t)) || ''; }

// Starts the camera recorder.
function roll() {
  const parts = [];
  const rec = recorder = new MediaRecorder(new MediaStream([camera()]), { mimeType: pick('video/webm;codecs=vp8', 'video/webm', 'video/mp4'), videoBitsPerSecond: 1500000 });
  rec.ondataavailable = (e) => parts.push(e.data);
  rec.start();
  return { rec, parts, began: Date.now() };
}

// started: already rolling, because a raised hand woke it. It's dropped again if no signing follows.
function record(started) {
  const me = turn;
  show('signing');
  const { rec, parts, began } = started || roll();
  const byHand = !!started;
  const path = started?.path || [];
  let words2 = '';
  // Words appear while they sign.
  if (!feed && line?.start(began, (text) => { if (turn === me && state === 'signing') $('small').textContent = text; })) endLive = () => { words2 = line?.stop() || ''; restLine(); };
  rec.onstop = () => {
    if (turn !== me) return;
    const known = match(path);
    if (known) { line?.drop(); return instant(known); }
    read(new Blob(parts, { type: rec.mimeType }), words2);
  };
  lastPath = path;
  signing = { byHand, began, path, looks: 0, seen: 0, empty: 0, first: 0, last: 0 };
  // Count signing that happened while the raised hand was still coming down.
  for (const l of path) if (l.t >= began && l.hands.some((h) => h.y < 0.92)) { signing.seen++; signing.first ||= l.t; signing.last = l.t; }
  timers.push(setInterval(() => {
    const left = Math.ceil((15000 - (Date.now() - began)) / 1000);
    if (left <= 5) $('title').textContent = `Recording your signing. ${Math.max(left, 0)} seconds left`;
    if (left <= 0) stopSigning();
  }, 250));
}
let endLive = null;
let lastPath = null;  // what the hands did in the last recording
let reading = null;   // { path, was }: the reading on screen, so a correction can be learned from
function stopSigning() {
  if (recorder?.state !== 'recording') return;
  endLive?.();
  endLive = null;
  recorder.stop();
}

// ---------- Live reading ----------

// Two readings of the same signing. The live one takes about 2 seconds, so its words show first.
// The recorded clip is read too, and if it says something else, both are offered.
let line = null;     // the open live line, if there is one
let feed = null;     // plays sample clips into it
let idle;            // closes a line nobody uses, so others can have it
const getPass = async () => (await post('/api/live', {})).json();
function openLine(forClips) {
  return; // live reading is off here: its cost runs by the minute, so it can't be kept to a fixed credit
  if (!('RTCPeerConnection' in window)) return;
  if (line && !line.over && !!feed === !!forClips) return restLine();
  closeLine();
  if (forClips) feed = clipFeed();
  const track = feed ? feed.track : camera()?.clone() || blank();
  if (!feed) track.enabled = false;
  line = goLive(getPass, track);
  restLine();
}
function closeLine() { clearTimeout(idle); line?.close(); line = null; feed?.stop(); feed = null; }
function restLine() { clearTimeout(idle); idle = setTimeout(closeLine, 120000); }

// Plays a sample clip into the live line and gives the words back.
async function readSampleLive(clip) {
  openLine(true);
  const mine = line, f = feed;
  if (!mine || !(await mine.up)) return '';
  let on = false;
  await f.play(clip, () => { on = mine.start(); });
  return on ? mine.stop() : '';
}

// They signed before the line was open. Play their clip into it as soon as it is.
async function readLate(clip) {
  const mine = line, me = turn;
  if (!mine || feed || !(await mine.up) || turn !== me) return '';
  const f = clipFeed();
  try {
    await mine.show(f.track);
    let on = false;
    await f.play(clip, () => { on = mine.start(); });
    return on ? await mine.stop() : '';
  } finally { f.stop(); f.track.stop(); mine.show().catch(() => {}); }
}

const plain = (t) => t.toLowerCase().replace(/\bten\b/g, '10').replace(/[^\w ]|\b(a|an|the|please)\b/g, '').replace(/s\b/g, '').replace(/\s+/g, ' ').trim();
// While SignNod waits for a detail, a whole new request starts afresh instead of being added on.
const afresh = (text) => !!think(text) || /^(what|who|how|why|when|where|which|explain|tell me)\b/i.test(text);
const asWords = (text) => (asked ? `${asked.replace(/[\s.?!,]+$/, '')}, ${text.charAt(0).toLowerCase() + text.slice(1)}` : asQuestion(text) || text);

async function read(clip, live) {
  const me = turn;
  show('reading');
  playIn(clip, { loop: true, mirror: !demo, label: 'Your signing, played back' });
  if (demo) $('small').textContent = 'A sample signer, read by Sign-Speak.';
  const fast = (demo ? readSampleLive(clip) : live ? Promise.resolve(live) : readLate(clip)).catch(() => '');
  const slow = understood('read', clip);
  slow.catch(() => {});
  const want = demo ? `The sample signer was asked to sign: ${sampleNow.asks} ` : '';
  const path = demo ? null : lastPath;
  let fixed = null;
  const put = (text) => {
    clearClip();
    fixed = demo || asked ? null : recall(path, text);
    if (fixed) {
      check(fixed.now);
      offer(text, fixed.now);
      reading = { path, was: text, fixed };
      $('small').textContent = 'You fixed this one before, so these are your words. Thumbs up if they’re right.';
      return fixed.now;
    }
    if (!demo && asked && afresh(text)) asked = '';
    const now = asWords(text);
    check(now);
    if (!demo && !asked) reading = { path, was: text };
    if (now !== text && !asked) offer(text, now);
    return now;
  };
  try {
    const first = await Promise.race([fast.then((t) => t || slow), slow.catch(() => fast.then((t) => { if (!t) return slow; return t; }))]);
    if (turn !== me) return;
    if (!first) return retry('No signing was read. Keep your face and hands in the ring, then sign again.');
    const quickly = first === await Promise.race([fast, Promise.resolve()]);
    const now = put(first);
    const note = $('small').textContent;
    if (fixed) return;
    if (!quickly) { if (demo) $('small').textContent = want; return; }
    $('small').textContent = `${want || `${note} `}Checking it a second time…`;
    const second = await slow.catch(() => '');
    // Too late if they moved on or changed the words themselves.
    if (turn !== me || state !== 'checking' || $('draft').value !== now) return;
    const other = second && asWords(second);
    if (!other) { $('small').textContent = want || note; return; }
    if (plain(other) === plain(now)) { $('small').textContent = `${want || `${note} `}Read twice. Both match.`; return; }
    offer(other, now);
    $('small').textContent = `${want}Read twice, and the two don’t match. Pick the right one.`;
  } catch (err) {
    if (turn === me) retry(say(err));
  }
}
function retry(message) {
  clearClip();
  if (demo || !camera()) return home(message);
  show('ready');
  notice(message);
}

function type() { turn++; check(''); }

// ---------- 2. Check ----------

// The AI sometimes reads a question as a statement: “The store is open now.”
// Nobody tells an assistant that, so it's turned back: “Is the store open now?”
function asQuestion(text) {
  const m = text.trim().match(/^((?:the|my|this|that) (?:[\w’'-]+ ){1,3}?|there |it )(is|are|was|were|will|can) ([^.!?]+)[.!]?$/i);
  if (!m) return '';
  const [, who, verb, rest] = m;
  return `${verb.charAt(0).toUpperCase() + verb.slice(1).toLowerCase()} ${who.charAt(0).toLowerCase() + who.slice(1)}${rest}?`;
}
// Offers the other wording, in one tap.
function offer(other, now) {
  const b = $('swap');
  b.hidden = false;
  b.textContent = `Or say: ${other}`;
  b.onclick = () => { $('draft').value = other; changed(); offer(now, other); };
}

function check(text) {
  typed = !text;
  reading = null;
  show('checking');
  $('draft').value = text;
  $('again').textContent = typed && camera() ? 'Sign instead' : 'Sign it again';
  $('again').hidden = !camera();
  changed();
  if (typed) $('draft').focus();
}

const words = () => $('draft').value.trim().replace(/\s+/g, ' ');
const helper = () => (demo ? '' : document.querySelector('[name=wake]:checked').value); // none, a name, or '' for one they wake themselves
const wake = () => (helper() === 'none' ? '' : helper());
// Everything is SignNod's own job, except what only a speaker or phone can do, like turning on lights.
const ours = (text = words()) => !!text && (!!think(text) || helper() === 'none' || (!demo && !needsHelp(text)));
function question(said = words()) {
  const text = said;
  return wake() ? `${wake()}, ${/^I\b/.test(text) ? text : text.charAt(0).toLowerCase() + text.slice(1)}` : text;
}

let soundTimer;
function changed() {
  const text = words();
  root.classList.remove('previewing', 'playing');
  size($('draft'), $('draft').value);
  $('small').textContent = typed ? 'Nothing happens until you press Yes.'
    : ours(text) ? `Nothing is done yet. ${eyes && camera() ? 'Thumbs up to do it. Raise your hand to sign it again.' : 'Tap a word to change it.'}`
    : wake() && eyes && camera() ? 'Not said yet. Thumbs up to ask it. Raise your hand to sign it again.'
    : wake() || demo ? 'Not said yet. Tap a word to change it.' : 'Not said yet. Wake your assistant, then press Yes.';
  $('ask').disabled = $('see').disabled = !text;
  $('ask').textContent = ours(text) || !text ? 'Yes, do it' : 'Yes, ask it';
  $('see').textContent = 'Show me in sign';
  if (text && city && think(text)?.do === 'weather') early(city); // so the forecast is ready when they say yes
  clearTimeout(soundTimer);
  // Fetch the voice while they check. Nothing plays until they approve.
  if (text) soundTimer = setTimeout(() => { if (state === 'checking' && words() && !ours()) getSound(question()); }, 700);
}

function getSound(text) {
  if (sound?.text === text) return sound.blob;
  if (voices.has(text)) return voices.get(text);
  const blob = post('/api/speak', { text, voice: 'default-female' }).then((r) => r.blob());
  blob.catch(() => { if (sound?.blob === blob) sound = null; });
  sound = { text, blob };
  return blob;
}

async function preview() {
  if (quick) stopQuick();
  const me = turn;
  const text = words();
  $('see').disabled = true;
  $('see').textContent = 'Getting the signing…';
  try {
    const video = await toSign(text);
    if (turn !== me || state !== 'checking' || words() !== text) return;
    root.classList.add('previewing');
    $('title').textContent = text;
    size($('title'), text);
    $('note').textContent = 'This is how your words look in sign. Nothing is done yet.';
    playIn(video, { label: `Your words in sign: ${text}` });
  } catch (err) {
    if (turn === me && state === 'checking') notice(say(err));
  }
  if (turn === me && state === 'checking' && words() === text) { $('see').disabled = false; $('see').textContent = 'Show me in sign'; }
}

// ---------- 3. Ask out loud, then listen ----------

// Taught questions get their voice as soon as the camera is on, so an instant sign never waits for the internet.
const voices = new Map(); // text -> its sound
let fetching = false;
async function readyVoices() {
  if (fetching || !wake()) return;
  fetching = true;
  for (const { text } of mine.slice(-8)) {
    if (ours(text)) continue;
    const full = question(text);
    if (voices.has(full)) continue;
    try { voices.set(full, await (await post('/api/speak', { text: full, voice: 'default-female' })).blob()); } catch {} // it's fetched when needed instead
  }
  fetching = false;
}

async function ask(out) {
  const text = question();
  if (!words()) return;
  if (reading) {
    if (reading.fixed && words() === reading.was) forget(reading.fixed); // it wasn't that one after all
    else learn(reading.path, reading.was, words());
    reading = null;
  }
  let task = out === 'aloud' ? null : think(words());
  // “Set a timer for half that” only makes sense with the last answer, so the AI reads it.
  if (task && !demo && chat.length && task.text && asksBack(task.text) && /\b(that|it|this|same|half|double|twice|again|there|those|them)\b/i.test(words())) task = { do: 'smart' };
  if (task || (out !== 'aloud' && ours())) return doIt(task || (needsHelp(words()) ? cannot(words()) : { do: 'smart' }));
  asked = '';
  guessed = false;
  const me = ++turn;
  stopAll();
  clearClip();
  // Made during the tap, so browsers let it run.
  ears = new AudioContext();
  ears.resume();
  show('asking');
  $('big').textContent = text;
  size($('big'), text);
  try { await sayIt(text, me); } catch { if (turn === me) { show('checking'); changed(); notice('No sound came out. Check your volume, then try again.'); } return; }
  if (turn === me) listen(text, me);
}

async function sayIt(text, me) {
  let blob;
  try { blob = await getSound(text); } catch { return browserVoice(text); }
  if (turn !== me) return;
  const url = URL.createObjectURL(blob);
  await new Promise((done, fail) => {
    player = new Audio(url);
    player.onended = done;
    player.onerror = fail;
    player.play().catch(fail);
  }).finally(() => URL.revokeObjectURL(url));
}
function browserVoice(text) {
  return new Promise((done, fail) => {
    if (!window.speechSynthesis) return fail();
    const w = new SpeechSynthesisUtterance(text);
    w.lang = 'en-US';
    w.onend = done;
    w.onerror = fail;
    speechSynthesis.speak(w);
  });
}

// Records until the assistant has been quiet for a moment.
async function listen(text, me) {
  let stream, sample;
  if (demo) {
    show('listening');
    $('title').textContent = 'The sample assistant’s turn';
    $('heard-all').hidden = true;
    if (!sampleNow.answer) return answer('The sample assistant can’t help with that one. Try another question.', me);
    sample = await fetch(sampleNow.answer).then((r) => r.blob()).catch(() => null);
    if (turn !== me) return;
    if (!sample) return silent();
    player = new Audio(URL.createObjectURL(sample));
    const line = ears.createMediaElementSource(player);
    line.connect(ears.destination);
    watch(line, () => {});
    player.onended = () => { if (turn === me) understand(sample, text, me); };
    player.onerror = () => { if (turn === me) silent(); };
    return player.play().catch(() => { if (turn === me) silent(); });
  }
  if (!mic()) {
    silent();
    $('title').textContent = 'The microphone is off.';
    $('note').textContent = 'SignNod asked your question, but it can’t hear the answer. Allow the microphone in your browser, press End, then start again.';
    return;
  }
  show('listening');
  stream = new MediaStream([mic()]);
  const mimeType = pick('audio/webm;codecs=opus', 'audio/webm', 'audio/mp4');
  const said = [];    // what it has said so far, piece by piece
  let floor = 1;      // the quietest the room gets
  let busy = false;   // true while a piece is being turned into words
  let patience = 12000;
  const began = Date.now();

  // One piece of listening. The next one starts before the last one stops, so no words are lost.
  const piece = () => {
    const rec = recorder = new MediaRecorder(stream, { mimeType });
    const parts = [];
    rec.ondataavailable = (e) => parts.push(e.data);
    const clip = new Promise((done) => { rec.onstop = () => done(new Blob(parts, { type: rec.mimeType })); });
    rec.start();
    return { rec, clip, heard: false, loudFor: 0, lastLoud: 0, since: Date.now() };
  };
  let now = piece();

  const finish = () => {
    stopAll();
    const real = said.filter((t) => !stillLooking(t));
    if (!said.length) return silent();
    answer((real.length ? real : said).join(' '), me);
    if (!real.length) $('note').textContent = 'It only said this, then went quiet. You can ask it again.';
  };
  const cut = async (last) => {
    const done = now;
    busy = true;
    now = last ? null : piece();
    done.rec.stop();
    if (last) clearInterval(meterTimer);
    show('hearing');
    let text = '';
    try { text = await understood('hear', await done.clip); } catch (err) {
      if (turn !== me) return;
      finish();
      return notice(say(err));
    }
    if (turn !== me) return;
    busy = false;
    if (text) said.push(text);
    const wait = stillLooking(text);
    if (!now || !(wait || now.loudFor > 150)) return finish();
    patience = wait ? 20000 : 3000;
    now.since = Date.now();
    show('listening');
    $('title').textContent = wait ? 'It’s still looking.' : 'It’s still talking.';
    $('note').textContent = `It said: “${text || '…'}” Waiting for the rest.`;
  };
  $('heard-all').onclick = () => { if (!busy) cut(true); };

  watch(ears.createMediaStreamSource(stream), (level) => {
    if (turn !== me || !now) return;
    const t = Date.now();
    floor = Math.min(floor * 1.002, Math.max(level, 0.0008));
    if (level > Math.max(floor * 3, 0.006)) { now.loudFor += 50; now.lastLoud = t; }
    if (now.loudFor >= 500) now.heard = true;
    if (busy) return;
    if (t - began > 60000) return now.heard ? cut(true) : finish();
    if (now.heard && t - now.lastLoud > 2500) cut(false);
    else if (!now.heard && t - now.since > patience) finish();
  });
}

// True when all it said was something like “Oh, let me check.” The real answer is still to come.
const LOOKING = /^((oh|ok|okay|sure|sure thing|alright|all right|hmm|um|uh|yeah|yes|well|right|got it|of course)[\s,]+)*((let me|lemme|let's|i'll|i will|i can)( just| quickly)? (check|see|look|find|search|get|grab|pull|think|help)\b|(i'm |i am |still |just )*(checking|searching|looking (that|it|this|up|into|for)|working on|getting|finding)\b|(just |give me |please |wait )*(a|one) (moment|second|sec|minute)( please| while .*)?$|(hold|hang) on\b|here's what i found$|(just )?wait\b)/;
function stillLooking(text) {
  const lines = text.toLowerCase().replaceAll('’', "'").split(/[.!?…]+/).map((l) => l.trim()).filter(Boolean);
  return text.length < 120 && lines.some((l) => LOOKING.test(l)) && lines.every((l) => LOOKING.test(l) || /^(oh|ok|okay|sure|sure thing|alright|all right|hmm|um|uh|yeah|yes|well|right|got it|of course|please)$/.test(l));
}

// Moves the ring with the sound, so a Deaf person can see that something is being said.
function watch(source, onLevel) {
  const meter = ears.createAnalyser();
  meter.fftSize = 2048;
  source.connect(meter);
  const wave = new Float32Array(meter.fftSize);
  clearInterval(meterTimer);
  meterTimer = setInterval(() => {
    meter.getFloatTimeDomainData(wave);
    const level = Math.sqrt(wave.reduce((sum, v) => sum + v * v, 0) / wave.length);
    $('ring').style.setProperty('--loud', Math.min(level * 9, 1).toFixed(2));
    onLevel(level);
  }, 50);
}

function silent() {
  show('silent');
  $('reask').hidden = !words();
}

// ---------- SignNod does it itself ----------

const saved = (key, none) => { try { return JSON.parse(localStorage.getItem('signnod-' + key)) ?? none; } catch { return none; } };
const save = (key, value) => { try { localStorage.setItem('signnod-' + key, JSON.stringify(value)); } catch {} };
let timersNow = saved('timers', []); // [{ at, secs, name, kind }], soonest first
const shelf = saved('lists', { shopping: [], 'to-do': [] });
let city = saved('city', null);
let chat = [];        // this conversation, so “What about tomorrow?” makes sense. It's gone when they press End.
let own = null;       // SignNod's own answer on screen: { text, more, link, needCity, credit }

const joined = (list) => new Intl.ListFormat('en').format(list);
const dayOf = (at) => (new Date(at).toDateString() === new Date().toDateString() ? '' : ' tomorrow');
const cannot = (text) => (needsHelp(text) ? { do: 'say', text: 'I can’t do that one. Alexa, Google or Siri could. You can pick one under “Voice assistant” on the first page.' } : { ...search(text.replace(/[?.!]+$/, '')), text: 'I don’t know that one. Tap to search the web for it.' });
const yours = (t) => t.replace(/\bmy\b/g, 'your').replace(/\bme\b/g, 'you');
const called = (t) => `${t.name ? `${t.name} ` : ''}${t.kind}`;

let latest = null;    // the timer that was set last
function addTimer(t) {
  latest = t;
  timersNow = [...timersNow, t].sort((a, b) => a.at - b.at);
  save('timers', timersNow);
  tick();
  return ['Show my timers', `Cancel the ${timersNow.length > 1 ? 'timers' : t.kind}`];
}

// Each job gives back what to show and sign.
const JOBS = {
  // An open question goes to the AI. It answers, or puts the request in words that one of the jobs below knows.
  smart: async () => {
    const text = words(), lost = cannot(text);
    let got;
    try {
      got = await (await post('/api/think', { text, before: chat.slice(-2), today: new Date().toLocaleString('en-US', { dateStyle: 'full', timeStyle: 'short' }) })).json();
    } catch { return lost; }
    const task = got.do && think(got.do);
    if (task) return { ...await JOBS[task.do](task), task };
    if (got.search || got.do) return { link: search(got.search || got.do), text: 'That changes often, so I looked for a web page. Tap to open it.' };
    return { text: got.text, credit: 'ai' };
  },
  say: (j) => j,
  ask: (j) => j,
  open: (j) => ({ text: j.text, link: j }),
  timer: (j) => ({ text: j.kind === 'reminder' ? `Okay. I’ll remind you${j.name ? ` to ${yours(j.name)}` : ''} in ${spoken(j.secs)}.` : `Your${j.name ? ` ${j.name}` : ''} timer is set for ${spoken(j.secs)}.`, more: addTimer({ at: Date.now() + j.secs * 1000, secs: j.secs, name: j.name, kind: j.kind }), stay: true, sky: 'dusk' }),
  alarm: (j) => ({ text: j.kind === 'reminder' ? `Okay. I’ll remind you${j.name ? ` to ${yours(j.name)}` : ''} at ${clock(j.at)}${dayOf(j.at)}.` : `Your alarm is set for ${clock(j.at)}${dayOf(j.at)}.`, more: addTimer({ at: j.at, secs: (j.at - Date.now()) / 1000, name: j.name, kind: j.kind }), stay: true, sky: 'dusk' }),
  timers: () => (timersNow.length
    ? { text: timersNow.map((t) => (t.kind === 'timer' ? `Your ${called(t)} has ${spoken((t.at - Date.now()) / 1000)} left.` : t.kind === 'alarm' ? `Your alarm is at ${clock(t.at)}${dayOf(t.at)}.` : `Reminder at ${clock(t.at)}${dayOf(t.at)}: ${yours(t.name) || 'no name'}.`)).join(' '), more: ['Cancel the timers'] }
    : { text: 'You have no timers.' }),
  cancel: () => { const n = timersNow.length; timersNow = []; save('timers', []); tick(); return { text: n ? (n > 1 ? `Okay. All ${n} are cancelled.` : 'Okay. It’s cancelled.') : 'You have no timers.' }; },
  time: async (j) => {
    const look = (zone) => ({ figure: { big: clock(Date.now(), zone) }, sky: hourIn(zone) < 6 || hourIn(zone) >= 19 ? 'night' : 'day' });
    if (!j.place) return { text: `It’s ${clock(Date.now())}.`, ...look() };
    const p = await findPlace(j.place);
    if (p?.which) return { text: `Which city in ${p.which}?` };
    return p ? { text: `It’s ${clock(Date.now(), p.zone)} in ${p.name}.`, credit: 'weather', ...look(p.zone) } : { text: `I couldn’t find ${j.place}. Check the spelling.` };
  },
  weather: async (j) => {
    const at = j.place ? await findPlace(j.place) : city;
    if (at?.which) return { text: `Which city in ${at.which}?` };
    if (j.place && !at) return { text: `I couldn’t find ${j.place}. Type the city here.`, needCity: true };
    if (!at) return { text: 'Which city?', needCity: true };
    return { ...await forecast(j, at), credit: 'weather', more: j.place ? [] : ['Change my city'] };
  },
  fact: async (j) => {
    const f = await fact(j.about);
    return f ? { text: f.text, credit: 'wikipedia', link: { label: 'Read more', url: f.url } } : { link: search(words().replace(/[?.!]+$/, '')), text: 'I didn’t find that. Tap to search the web for it.' };
  },
  add: (j) => {
    const list = shelf[j.list], fresh = j.items.filter((i) => !list.some((x) => x.toLowerCase() === i.toLowerCase()));
    list.push(...fresh);
    save('lists', shelf);
    return { text: `${fresh.length ? `I added ${joined(fresh)}` : `${joined(j.items)} was already there`}. Your ${j.list} list has ${list.length === 1 ? '1 thing' : `${list.length} things`}.`.replace(/^./, (c) => c.toUpperCase()), more: [`Show my ${j.list} list`] };
  },
  remove: (j) => {
    const gone = shelf[j.list].filter((x) => j.items.some((i) => i.toLowerCase() === x.toLowerCase()));
    shelf[j.list] = shelf[j.list].filter((x) => !gone.includes(x));
    save('lists', shelf);
    return { text: gone.length ? `I took ${joined(gone)} off your ${j.list} list.` : `${joined(j.items)} isn’t on your ${j.list} list.`, more: [`Show my ${j.list} list`] };
  },
  clear: (j) => { shelf[j.list] = []; save('lists', shelf); return { text: `Your ${j.list} list is empty now.` }; },
  list: (j) => (shelf[j.list].length ? { text: `Your ${j.list} list: ${joined(shelf[j.list])}.`, things: shelf[j.list], heading: `Your ${j.list} list`, more: [`Clear my ${j.list} list`] } : { text: `Your ${j.list} list is empty.` }),
};

async function doIt(task) {
  asked = '';
  guessed = false;
  const me = ++turn;
  stopAll();
  clearClip();
  let done = JOBS[task.do](task);
  if (done instanceof Promise) {
    show('doing');
    $('big').textContent = words();
    size($('big'), words());
    try { done = await done; } catch { done = { text: 'I couldn’t reach that service. Check the internet, then ask again.' }; }
    if (turn !== me) return;
  }
  answer(done.text, me);
  own = done;
  yesNo = false;
  paint(done, done.task || task);
  if (!demo && asked && !done.needCity) $('note').textContent = 'I need one more thing.';
  if (done.stay) $('note').textContent = 'Keep this page open. It flashes when it’s time.';
  if (demo) $('next').textContent = 'Try another';
  $('go').hidden = !done.link;
  $('next').classList.toggle('line', !!done.link || !!asked);
  if (done.link) { $('go').textContent = done.link.label; $('go').href = done.link.url; }
  $('reask').hidden = true;
  $('city-form').hidden = !done.needCity;
  if (done.needCity) { $('note').textContent = 'You only need to type it once. It’s saved on this device.'; $('city').value = ''; $('city').focus(); $('reply').hidden = true; }
  if (done.needCity) $('more').hidden = true;
  credit(done.credit);
  followUps();
  hint();
  fitChat();
}

// Gives an answer its own sky, and its number or list the biggest place on the screen.
function paint(done, task) {
  if (done.sky) root.dataset.sky = done.sky;
  const f = done.figure || (['timer', 'alarm'].includes(task.do) && { big: face(latest), timer: latest });
  own.timer = f?.timer;
  if (f) {
    $('figure').hidden = false;
    $('figure').textContent = f.big;
    $('figure').dataset.size = f.big.length < 5 ? 'l' : f.big.length < 6 ? 'm' : 's';
    if (f.over) $('note').textContent = f.over;
    if (f.under) $('title').textContent = f.under;
    $('title').dataset.size = 'm';
    if (f.timer) drawTimer(f.timer);
  }
  if (done.things) {
    $('title').textContent = done.heading;
    size($('title'), done.heading);
    $('things').hidden = false;
    $('things').replaceChildren(...done.things.map((t) => { const li = document.createElement('li'); li.textContent = t; return li; }));
  }
}

function credit(from) {
  if (from === 'ai') { $('credit').hidden = false; $('credit').textContent = 'Answered by AI. It can be wrong.'; return; }
  const at = { weather: ['Weather and places from ', 'Open-Meteo', 'https://open-meteo.com/'], wikipedia: ['Shortened from ', 'Wikipedia', $('go').href] }[from];
  $('credit').hidden = !at;
  if (!at) return;
  const a = document.createElement('a');
  a.textContent = at[1];
  a.href = at[2];
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  $('credit').replaceChildren(at[0], a, from === 'wikipedia' ? ' (CC BY-SA 4.0)' : ' (CC BY 4.0)');
}

async function useCity(name) {
  const me = turn, was = words(), button = $('city-form').querySelector('button');
  button.disabled = true;
  let p = null, lost = false;
  try { p = await findPlace(name); } catch { lost = true; }
  button.disabled = false;
  if (turn !== me || state !== 'answer') return;
  if (!p || p.which) return notice(lost ? 'Could not connect. Check the internet, then try again.' : p ? `${p.which} is big. Type a city in it.` : `No city called “${name}” was found. Check the spelling.`);
  city = p;
  save('city', p);
  const job = think(was);
  if (job?.do === 'weather') job.place = '';
  doIt(job?.do === 'weather' ? job : { do: 'weather', day: 'today', place: '' });
}

// Counts down in the corner on every screen, and rings when the person isn't in the middle of signing.
const BUSY = ['loading', 'counting', 'signing', 'reading', 'asking', 'doing', 'listening', 'hearing', 'teach', 'alert'];
let ticking;
const two = (n) => String(n).padStart(2, '0');
function face(t) {
  const left = Math.ceil((t.at - Date.now()) / 1000);
  if (t.kind !== 'timer' && left > 3600) return clock(t.at);
  return left <= 0 ? 'Time’s up' : `${left >= 3600 ? `${Math.floor(left / 3600)}:${two(Math.floor(left % 3600 / 60))}` : Math.floor(left / 60)}:${two(left % 60)}`;
}
// The sun is a clock face: it empties as the time runs down.
function drawTimer(t) {
  $('ring').style.setProperty('--left', t.secs ? Math.min(Math.max((t.at - Date.now()) / 1000 / t.secs, 0), 1) : 1);
}
// One big timer. Opening it needs no signing, so it's instant and free.
function showTimer() {
  turn++;
  stopAll();
  clearClip();
  asked = '';
  show('timer');
  $('next').textContent = 'Sign the next one';
  $('next').hidden = !camera();
  $('next').classList.remove('line');
  tick();
}
function tick() {
  clearInterval(ticking);
  const look = () => {
    const next = timersNow[0], left = next && Math.ceil((next.at - Date.now()) / 1000);
    $('clock').hidden = !next;
    if (!next) { document.title = TITLE; return clearInterval(ticking); }
    const now = face(next);
    if (state === 'timer') {
      $('big').textContent = now;
      $('small').textContent = [called(next).replace(/^./, (c) => c.toUpperCase()), ...timersNow.slice(1, 3).map((t) => `then ${called(t)}, ${face(t)}`)].join(', ');
      drawTimer(next);
    } else if (state === 'answer' && own?.timer) {
      $('figure').textContent = face(own.timer);
      drawTimer(own.timer);
    }
    if ($('clock').textContent !== now) {
      $('clock').textContent = now;
      $('clock').setAttribute('aria-label', `Next ${called(next)}: ${now}`);
      document.title = `${now} SignNod`;
    }
    if (left > 0 || BUSY.includes(state)) return;
    timersNow = timersNow.slice(1);
    save('timers', timersNow);
    ring(next);
  };
  ticking = setInterval(look, 250);
  look();
}
const TITLE = document.title;

// ---------- 4. The answer, in words and in sign ----------

async function understand(clip, asked, me) {
  show('hearing');
  let text;
  try { text = await understood('hear', clip); } catch (err) {
    if (turn === me) { silent(); notice(say(err)); }
    return;
  }
  if (turn !== me) return;
  if (!text) return silent();
  answer(text, me);
  fitChat();
}

function answer(text, me) {
  own = null;
  asked = asksBack(text) ? words() : '';
  yesNo = !demo && !asked && asksYesNo(text);
  show('answer');
  followUps();
  $('title').textContent = text;
  size($('title'), text);
  $('big').textContent = 'Signing it…';
  $('note').textContent = asked ? 'It needs one more thing.' : `You asked: ${words()}`;
  $('reply').hidden = !asked || !camera();
  $('next').classList.toggle('line', !!asked);
  $('next').textContent = 'Sign the next one';
  $('next').hidden = !demo && !camera();
  $('more').hidden = demo || (camera() && !typed);
  $('more-text').value = '';
  $('more-text').placeholder = asked ? 'Type your reply' : 'Type the next one';
  if (!demo) talk(words(), text);
  signAnswer(text, me);
  if (!demo && !asked && words().split(' ').length > 2) remember(words(), text);
}

// Shows what was said before this answer, newest last, then adds this one.
function talk(asks, says) {
  chat = chat.filter((c) => c.asks !== asks); // asked again, or it only needed a city
  $('chat').hidden = !chat.length;
  $('chat').replaceChildren(...chat.slice(-2).map((c) => {
    const li = document.createElement('li'), q = document.createElement('b'), a = document.createElement('span');
    q.textContent = c.asks;
    a.textContent = c.says;
    li.append(q, a);
    return li;
  }));
  if (!asked) chat = [...chat, { asks, says }].slice(-6);
}
// The answer comes first: if the page is short of room, the oldest lines go.
function fitChat() {
  while ($('side').scrollHeight > $('side').clientHeight + 2 && $('chat').firstChild) $('chat').firstChild.remove();
  $('chat').hidden = !$('chat').firstChild;
}

// Signs whole sentences, up to what one video can hold.
function fit(text) {
  if (text.length <= 480) return text;
  const cut = text.slice(0, 480);
  return cut.slice(0, Math.max(cut.lastIndexOf('. ') + 1, cut.lastIndexOf('? ') + 1)) || cut.slice(0, cut.lastIndexOf(' '));
}
async function signAnswer(text, me) {
  $('play').disabled = true;
  const part = fit(text);
  try {
    const video = await toSign(part);
    if (turn !== me || state !== 'answer') return;
    playIn(video, { label: 'The answer in sign language' });
    if (part !== text) $('note').textContent = 'This answer is long, so only the first part is signed. All the words are here.';
  } catch {
    if (turn !== me || state !== 'answer') return;
    $('big').textContent = 'The signing didn’t load. Press Play signing to try again.';
  }
  $('play').disabled = false;
}

// ---------- Hands: no buttons needed ----------

let eyes = null;      // the hand spotter, once it's loaded
let lowering = null;  // set while the raised hand is still coming down
let signing = null;   // what the hands did during this recording
let held = { what: '', since: 0, used: '' }; // used: the gesture that just did something
let lookedAt = 0;     // when the hands were last looked at on this screen

async function watchHands(mine) {
  let spotter;
  try { spotter = await wakeEyes(); } catch { if (media === mine && state === 'ready') $('note').textContent = 'Press Start signing to begin.'; return; } // the buttons still work
  if (media !== mine) return;
  eyes = spotter;
  hint();
  readyVoices();
  const look = () => {
    if (media !== mine) return;
    const began = performance.now();
    const v = $('camera');
    if (!demo && !document.hidden && v.readyState > 1 && WATCHING.includes(state)) {
      if (v.paused) v.play().catch(() => {});
      try { const see = lookAt(spotter, v); drawHands(see.points); hands(see); } catch {}
    }
    setTimeout(look, Math.max(70, (performance.now() - began) * 1.5)); // leave room for everything else
  };
  look();
}
const WATCHING = ['ready', 'teach', 'counting', 'signing', 'checking', 'answer', 'silent', 'alert', 'timer'];

// What a raised hand and a thumbs up do on each screen.
function moves() {
  if (state === 'checking' && typed) return {};
  if (quick) return {};
  return {
    ready: { raised: handStart },
    checking: { raised: handStart, thumb: () => { if (words()) ask(); } },
    answer: { raised: handStart, ...(yesNo && { thumb: () => sayNow('Yes'), down: () => sayNow('No') }) },
    silent: { raised: handStart, thumb: () => { if (words()) ask(); } },
    timer: { raised: handStart },
    alert: { raised: seen, thumb: () => (wake() && !rang ? hush() : seen()) },
  }[state] || {};
}

function hands(see) {
  const t = Date.now();
  if (state === 'signing') return followSigning(see, t);
  if (state === 'teach') return followTeaching(see, t);
  if (quick && see.raised) return stopQuick();
  if (state === 'counting') {
    if (!lowering) return;
    const low = lowering;
    low.down = see.raised ? 0 : low.down + 1;
    // A quick sign may already have begun, and signs with open hands look like a raised hand.
    low.path = [...low.path.filter((l) => t - l.t < 2500), { t, hands: see.hands, lead: true }];
    // Start over for as long as the hand is up. The take we keep begins just as it comes down,
    // so the raised hand isn't read as a sign, and the first real sign isn't cut off.
    if (!low.take || (see.raised && t - low.take.began > 250)) {
      if (low.take) low.take.rec.stop();
      low.take = roll();
    }
    if (low.down >= 2 || t - low.since > 6000) { lowering = null; record({ ...low.take, path: low.path }); }
    return;
  }
  const can = moves();
  if (can.raised === handStart && waves(see.points, t, $('camera').videoWidth / $('camera').videoHeight)) {
    lastUse = t;
    held.used = 'raised';
    return handStart();
  }
  const what = see.thumb && can.thumb ? 'thumb' : see.down && can.down ? 'down' : see.raised && can.raised ? 'raised' : '';
  if (what !== held.what) {
    // A gesture that just did something must stop before it counts again. One that was already up
    // when this screen appeared does count, but it's held for longer, so nothing is asked by accident.
    held = { what, since: t, used: what && what === held.used ? what : '', early: !lookedAt };
    $('hold').style.strokeDashoffset = 101;
  }
  lookedAt = t;
  if (!what || held.used) return;
  const need = held.early ? 1800 : 900;
  $('hold').style.strokeDashoffset = 101 - Math.min((t - held.since) / need, 1) * 101;
  if (t - held.since < need) return;
  lastUse = t;
  held.used = what;
  can[what]();
}
function letGo() { lookedAt = 0; held = { what: 'moved on', since: 0, used: held.used }; $('hold').style.strokeDashoffset = 101; }

// Awake: a short moment to put the hand down, then record.
function handStart() {
  turn++;
  stopAll();
  clearClip();
  if (!camera()) return open();
  openLine();
  show('counting');
  $('title').textContent = 'Hand down, then sign your question.';
  // Wait for the hand to come down, so it isn't read as part of the question.
  lowering = { since: Date.now(), down: 0, take: null, path: [] };
}

// Stops the recording by itself once the hands have been down for a moment.
function followSigning(see, t) {
  if (!signing) return;
  const s = signing;
  s.looks++;
  s.path.push({ t, hands: see.hands });
  // Slow phones get fewer looks a second, so go by looks as well as by time.
  if (see.signing) { s.seen++; s.empty = 0; s.first ||= t; s.last = t; } else s.empty++;
  const signed = s.seen >= 3 || (s.seen === 2 && (mine.length || s.last - s.first > 500)); // a taught sign can be very short
  if (signed && s.empty >= 2 && t - s.last > 1300) return stopSigning();
  if (s.byHand && !signed && s.looks >= 6 && s.empty >= 3 && t - s.began > 5000) {
    turn++; // nobody signed, so nothing is sent
    stopAll();
    show('ready');
    notice('No signing seen. Raise your hand to try again.');
  }
}

// ---------- Instant signs: one sign the person taught, asked right away ----------

let mine = [];        // [{ text, takes }]
let teaching = null;  // the sign being taught now
let quick = null;     // set while an instant sign is about to be asked
let guessed = false;  // the last match was only a guess
let past = [];        // [{ asks, says }], newest first
try { past = JSON.parse(localStorage.getItem('signnod-' + 'past')) || []; } catch {}
let asked = '';       // the question the assistant wants more about
try { mine = JSON.parse(localStorage.getItem('signnod-' + 'signs')) || []; } catch {}
const keep = () => { try { localStorage.setItem('signnod-' + 'signs', JSON.stringify(mine)); return true; } catch { return false; } };
const SURE = 0.4;     // in tests, two different signs were never closer than this
const IDEAS = ['What’s the weather?', 'What time is it?', 'Set a timer for ten minutes', 'Turn on the lights'];

const closest = (sign) => mine.map((m) => ({ text: m.text, off: Math.min(...m.takes.map((t) => gap(t, sign))) })).sort((a, b) => a.off - b.off);
function match(path) {
  if (!mine.length) return null;
  // The sign may begin anywhere in the lead, the moments while the raised hand came down.
  const lead = path.filter((l) => l.lead).length;
  const best = new Map();
  for (let from = 0; from <= lead; from++) {
    const sign = tidy(path.slice(from));
    if (sign) for (const { text, off } of closest(sign)) best.set(text, Math.min(off, best.get(text) ?? 9));
  }
  if (!best.size) return null;
  const [first, second] = [...best].map(([text, off]) => ({ text, off })).sort((a, b) => a.off - b.off);
  const ahead = second ? second.off - first.off : 1;
  const wasWrong = guessed; // they signed again after a guess, so read it properly this time
  guessed = false;
  if (first.off < SURE && ahead > 0.08) return { text: first.text, sure: true };
  if (first.off < 0.5 && ahead > 0.25 && !wasWrong) return { text: first.text, sure: false };
  return null;
}

// Shows the words and asks by itself after a moment, unless the person stops it.
function instant({ text, sure }) {
  asked = '';
  clearClip();
  check(text);
  if (!sure) {
    guessed = true;
    $('small').textContent = 'Is this your sign? Thumbs up to ask it. If not, raise your hand and sign it again.';
    return;
  }
  if (!wake() && !ours()) return; // they still have to wake it themselves
  if (!ours()) getSound(question());
  $('small').textContent = `Your instant sign. ${ours() ? 'Doing it' : 'Asking'} now. Raise your hand to stop.`;
  const mineNow = quick = { began: Date.now() };
  $('hold').style.strokeDashoffset = 101;
  timers.push(setInterval(() => {
    if (quick !== mineNow) return;
    const part = Math.min((Date.now() - mineNow.began) / 1800, 1);
    $('hold').style.strokeDashoffset = 101 - part * 101;
    if (part === 1) ask();
  }, 60));
}
function stopQuick() { quick = null; held.used = 'raised'; letGo(); changed(); }

function mySigns() {
  turn++;
  stopAll();
  clearClip();
  teaching = null;
  show('mysigns');
  $('mine-title').textContent = mine.length ? 'Your signs' : 'No signs yet';
  $('mine-list').replaceChildren(...mine.map((m) => {
    const li = document.createElement('li'), b = document.createElement('button');
    li.append(m.text, b);
    b.textContent = 'Remove';
    b.setAttribute('aria-label', `Remove your sign for: ${m.text}`);
    b.onclick = () => { mine = mine.filter((x) => x !== m); keep(); mySigns(); };
    return li;
  }));
  $('fix-title').hidden = !allFixes().length;
  $('fix-list').replaceChildren(...[...allFixes()].reverse().map((f) => {
    const li = document.createElement('li'), box = document.createElement('div'), was = document.createElement('span'), b = document.createElement('button');
    was.textContent = `Was read as: ${f.was}`;
    box.append(f.now, was);
    b.textContent = 'Forget';
    b.setAttribute('aria-label', `Forget your words: ${f.now}`);
    b.onclick = () => { forget(f); mySigns(); };
    li.append(box, b);
    return li;
  }));
  $('ideas').replaceChildren(...IDEAS.filter((i) => !mine.some((m) => m.text === i)).map((i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = i;
    b.onclick = () => teach(i);
    return b;
  }));
}

function teach(text) {
  if (!camera()) return open(() => teach(text));
  turn++;
  stopAll();
  teaching = { text, takes: [], path: [], seen: 0, last: 0, ready: false };
  show('teach');
  $('title').textContent = eyes ? 'Lower your hands to begin.' : 'Getting the hand spotter ready…';
}
function followTeaching(see, t) {
  const s = teaching;
  if (!s) return;
  if (!s.ready) { // start each take with the hands down
    s.empty = see.signing ? 0 : (s.empty || 0) + 1;
    if (s.empty < 2) { if (s.takes.length === 0) $('title').textContent = 'Lower your hands to begin.'; return; }
    s.ready = true;
    $('title').textContent = s.takes.length ? `Good. Once more: “${s.text}”` : `Sign it now: “${s.text}”`;
    return;
  }
  if (see.signing) { s.path.push({ t, hands: see.hands }); s.last = t; s.quiet = 0; lastUse = t; return; }
  s.quiet = (s.quiet || 0) + 1;
  if (!s.path.length || s.quiet < 2 || t - s.last < 900) return;
  const sign = tidy(s.path);
  Object.assign(s, { path: [], ready: false, empty: 0, quiet: 0 });
  if (!sign) return notice('That was too quick to see. Sign it a little slower.');
  const others = closest(sign).filter((m) => m.text !== s.text);
  if (others[0]?.off < SURE + 0.05) return notice(`That looks like your sign for “${others[0].text}”. Try a different one.`);
  if (s.takes.length && gap(s.takes.at(-1), sign) > 0.55) {
    s.takes = [sign];
    return notice('Those two looked different. Sign it once more, the same way.');
  }
  s.takes.push(sign);
  if (s.takes.length < 2) return;
  mine = [...mine.filter((m) => m.text !== s.text), { text: s.text, takes: s.takes }];
  const saved = keep();
  readyVoices();
  $('teach-text').value = '';
  mySigns();
  notice(saved ? `Saved. Raise your hand, make that sign, and SignNod asks “${s.text}”` : 'Saved until you close this page.');
}

// True when the assistant asks for more, like “For what time?”
// “Would you like to hear more?” needs only a yes or a no.
let yesNo = false;
function asksYesNo(text) {
  const end = (text.match(/[^.!?]+[.!?]*/g) || []).at(-1)?.trim().toLowerCase() || '';
  return end.endsWith('?') && /^((ok|okay|sure|so|alright|sorry)[, ]+)?(do|does|did|would|should|shall|is|are|was|can|could|will|want|have|ready|did you mean)\b/.test(end);
}
// Things people tell an assistant all the time, said at once. No signing, no waiting.
// In a study's 1,411 recorded commands, “yes”, “no” and “go back” were the most common one and two word ones.
function sayNow(text) { reading = null; $('draft').value = text; ask('aloud'); }
function doNow(text) { reading = null; $('draft').value = text; ask(); }
function followUps() {
  $('follow').hidden = demo && !own;
  const aloud = `Ask ${wake().replace('Hey ', '') || 'your assistant'} instead`;
  if (own) return chips([...own.more || [], ...(demo ? [] : ['Change my words']), ...(helper() !== 'none' && !demo ? [aloud] : [])], (text) => (text === aloud ? sayNow(words()) : doNow(text)));
  chips([...(yesNo ? ['Yes', 'No'] : asked ? [] : ['Next', 'Go back', 'Stop']), 'Change my words'], sayNow);
}
function chips(list, act) {
  $('follow').replaceChildren(...list.map((text) => {
    const b = document.createElement('button');
    b.textContent = text;
    b.onclick = text === 'Change my words' ? () => { const was = words(); turn++; stopAll(); check(was); } : () => act(text);
    return b;
  }));
}

function asksBack(text) {
  const lines = text.match(/[^.!?]+[.!?]*/g) || [];
  const end = (lines.at(-1) || '').trim().toLowerCase();
  // Transcripts sometimes lose the question mark.
  if (/^((ok|okay|sure)[, ]+)?((for|at|on) (what|which)|what time|(for )?how long|which one)\b/.test(end) && end.split(' ').length <= 5) return true;
  return end.endsWith('?') && /^((ok|okay|sure|alright|got it)[, ]+)?((for|at|on|in|to|from) )?(what|which|when|where|who|how (long|much|many|often))\b/.test(end) && !/^what else|anything else/.test(end);
}

// ---------- Shows that it sees the hands ----------

const BONES = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [5, 9, 13, 17], [9, 10, 11, 12], [13, 14, 15, 16], [0, 17, 18, 19, 20]];
function drawHands(points = []) {
  const c = $('dots'), v = $('camera'), g = c.getContext('2d');
  if (c.width !== c.clientWidth) c.width = c.clientWidth;
  if (c.height !== c.clientHeight) c.height = c.clientHeight;
  g.clearRect(0, 0, c.width, c.height);
  if (!points.length || !v.videoWidth) return;
  const s = Math.max(c.width / v.videoWidth, c.height / v.videoHeight); // same crop as the camera picture
  const at = (p) => [(p.x - 0.5) * v.videoWidth * s + c.width / 2, (p.y - 0.5) * v.videoHeight * s + c.height / 2];
  g.lineCap = g.lineJoin = 'round';
  for (const hand of points) {
    for (const [width, color] of [[9, '#081642'], [4, '#ffd338']]) {
      g.lineWidth = width;
      g.strokeStyle = color;
      for (const bone of BONES) { g.beginPath(); bone.forEach((k) => g.lineTo(...at(hand[k]))); g.stroke(); }
    }
    g.fillStyle = '#fff';
    for (const k of [4, 8, 12, 16, 20]) { g.beginPath(); g.arc(...at(hand[k]), 6, 0, 7); g.fill(); }
  }
}

// ---------- The first page acts out the idea ----------

function story() {
  const scenes = [
    ['words', 'What’s the weather tomorrow?', 2300],
    ['answered', 'Rain tomorrow. Take an umbrella.', 2800],
  ];
  const step = (i) => {
    if (state !== 'home') return;
    if (i === scenes.length) {
      delete root.dataset.scene;
      root.dataset.sky = 'day';
      $('big').textContent = '';
      $('show').currentTime = 0;
      root.classList.add('playing');
      $('show').play().catch(() => {});
      return timers.push(setTimeout(story, 3400));
    }
    const [name, text, stay] = scenes[i];
    root.classList.remove('playing');
    root.dataset.scene = name;
    root.dataset.sky = name === 'answered' ? 'rain' : 'day';
    $('big').textContent = text;
    size($('big'), text);
    timers.push(setTimeout(() => step(i + 1), stay));
  };
  step(0);
}

function hint() {
  if (state === 'ready' && !eyes && camera()) $('note').textContent = 'Press Start signing. Raising your hand will work in a moment.';
  $('hint').textContent = !eyes || demo || !camera() ? '' : {
    ready: '',
    answer: yesNo ? 'Thumbs up for yes. Thumbs down for no.' : asked ? 'Raise your hand to sign your reply.' : 'Raise your hand and keep signing.',
    timer: 'Raise your hand to ask something else.',
    silent: 'Thumbs up to ask again. Raise your hand to sign something else.',
    alert: wake() && !rang ? 'Thumbs up to tell it to stop. Raise your hand if you’ve seen it.' : 'Raise your hand if you’ve seen it.',
  }[state] || '';
  if (state === 'ready' && eyes) {
    $('title').textContent = 'Wave or raise your hand to start.';
    $('note').textContent = 'Sign your question, then lower your hands.';
  }
  if (state === 'signing' && eyes) $('note').textContent = 'Lower your hands when you’re done.';
}

// ---------- Timers and alarms ----------

let guard = null;     // listens for ringing while nothing else is going on
let awake = null;     // keeps the screen on, so an alert can be seen
let ringer = null;    // the room's alarm watch
let before = null;    // the question that was on screen when it rang
let rang = null;      // SignNod's own timer that is ringing now
const FREE = ['ready', 'checking', 'answer', 'silent', 'timer'];

function guardRoom(audio, source) {
  const ear = audio.createAnalyser();
  ear.fftSize = 2048;
  ear.smoothingTimeConstant = 0;
  source.connect(ear);
  const alarm = alarmWatch(audio.sampleRate, ear.fftSize);
  const db = new Float32Array(ear.frequencyBinCount);
  let quiet = 0;
  ringer = { muted: false };
  const mine = ringer;
  const beat = setInterval(() => {
    if (audio.state === 'closed') return clearInterval(beat);
    const listening = FREE.includes(state) || state === 'alert' || (demo && state === 'listening');
    if (!listening) return alarm.clear();
    ear.getFloatFrequencyData(db);
    const on = alarm.look(db);
    quiet = on ? 0 : quiet + ALARM_TICK;
    if (quiet > 5000) mine.muted = false; // it stopped, so the next one counts
    if (state === 'alert') { if (!rang && quiet > 5000) $('title').textContent = `Something rang at ${mine.at}.`; }
    else if (on && !mine.muted) { mine.at = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); ring(); }
  }, ALARM_TICK);
}

function ring(timer) {
  rang = timer || null;
  before = state === 'checking' ? { text: words(), typed } : null;
  turn++;
  clearClip();
  show('alert');
  $('hush').hidden = !demo && !wake();
  if (rang) {
    $('hush').hidden = true;
    $('title').textContent = rang.kind === 'reminder' ? `Reminder: ${yours(rang.name) || 'it’s time'}.` : rang.kind === 'alarm' ? `It’s ${clock(rang.at)}.` : `Your ${rang.name || spoken(rang.secs).replace(/s\b/g, '')} timer is done.`;
    $('note').textContent = rang.kind === 'alarm' && rang.name ? `Your alarm: ${rang.name}.` : '';
    $('big').textContent = rang.kind === 'timer' ? 'Time’s up' : clock(Date.now());
    size($('title'), $('title').textContent);
  }
  lastUse = Date.now();
  const buzz = () => navigator.vibrate?.([400, 200, 400]);
  buzz();
  timers.push(setInterval(buzz, 3000));
}

// Back to where the person was. The same ringing doesn't flash again until it has stopped.
function seen() {
  const mineRang = rang;
  rang = null;
  if (demo || (mineRang && !media)) return home();
  if (ringer && !mineRang) ringer.muted = true;
  turn++;
  stopAll();
  if (before?.text) { const was = before; check(was.text); typed = was.typed; changed(); }
  else if (camera()) show('ready');
  else type();
}

async function hush() {
  if (demo) return home();
  const me = ++turn;
  show('asking');
  $('big').textContent = `${wake()}, stop.`;
  size($('big'), $('big').textContent);
  try { await sayIt(`${wake()}, stop.`, me); } catch { if (turn === me) { seen(); notice('No sound came out. Check your volume.'); } return; }
  if (turn !== me) return;
  seen();
  if (ringer) ringer.muted = false; // still ringing? Flash again.
}

// A made-up timer goes through the same alarm watch, so anyone can see the alert.
function tryRinger() {
  const me = ++turn;
  stopAll();
  clearClip();
  demo = true;
  const audio = ears = new AudioContext();
  audio.resume();
  show('listening');
  $('title').textContent = 'A sample timer is ringing.';
  $('note').textContent = 'You can’t hear it. In a few seconds, SignNod notices that it keeps repeating.';
  $('heard-all').hidden = true;
  const out = audio.createGain();
  out.gain.value = 0.25;
  out.connect(audio.destination);
  for (let round = 0; round < 12; round++) {
    [659.3, 830.6, 987.8].forEach((note, i) => {
      const o = audio.createOscillator(), g = audio.createGain(), at = audio.currentTime + 0.2 + round * 1.6 + i * 0.18;
      o.frequency.value = note;
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(0.8, at + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, at + 0.7);
      o.connect(g).connect(out);
      o.start(at);
      o.stop(at + 0.75);
    });
  }
  guardRoom(audio, out);
  watch(out, () => {});
  timers.push(setTimeout(() => { if (turn === me) home('The sample timer didn’t play. Try again.'); }, 20000));
}

// ---------- Past questions, saved on this device only ----------

function remember(asks, says) {
  past = [{ asks, says }, ...past.filter((p) => p.asks.toLowerCase() !== asks.toLowerCase())].slice(0, 10);
  try { localStorage.setItem('signnod-' + 'past', JSON.stringify(past)); } catch {}
}
function showPast() {
  turn++;
  stopAll();
  clearClip();
  show('past');
  $('past-list').replaceChildren(...past.map(({ asks, says }) => {
    const li = document.createElement('li'), b = document.createElement('button'), a = document.createElement('span');
    b.textContent = asks;
    a.textContent = says;
    b.append(a);
    b.onclick = () => { turn++; check(asks); };
    li.append(b);
    return li;
  }));
}

// ---------- The samples ----------

// The last one is too hard for SignNod alone, so it goes to a sample voice assistant.
const SAMPLES = [
  { asks: 'What’s the weather tomorrow?', clip: '/signnod/sample.mp4' },
  { asks: 'Set a timer for ten minutes.', clip: '/signnod/samples/6.mp4' },
  { asks: 'Add milk to my shopping list.', clip: '/signnod/samples/7.mp4' },
  { asks: 'How many cups are in a gallon?', clip: '/signnod/samples/5.mp4' },
  { asks: 'Find a restaurant near me.', clip: '/signnod/samples/4.mp4' },
  { asks: 'How long does it take to boil an egg?', clip: '/signnod/samples/3.mp4', answer: '/signnod/samples/3.mp3' },
];
let sampleNow = SAMPLES[0];

function showSamples() {
  turn++;
  clearClip();
  show('samples');
  openLine(true);
  $('pick').replaceChildren(...SAMPLES.map((s) => {
    const b = document.createElement('button'), v = document.createElement('video');
    v.muted = v.playsInline = true;
    v.preload = 'metadata';
    v.src = `${s.clip}#t=0.4`;
    v.setAttribute('aria-hidden', 'true');
    b.append(v, s.asks);
    b.onclick = () => { sampleNow = s; runSample(); };
    return b;
  }));
}

async function runSample() {
  const me = ++turn;
  try {
    const clip = await fetch(sampleNow.clip).then((r) => { if (!r.ok) throw new Error(); return r.blob(); });
    if (turn !== me) return;
    demo = true;
    read(new Blob([clip], { type: 'video/mp4' }));
  } catch { notice(say()); }
}

// ---------- Buttons ----------

$('open').onclick = open;
$('sample').onclick = showSamples;
$('back').onclick = () => home();
$('before').onclick = showPast;
$('clear').onclick = () => { past = []; try { localStorage.removeItem('signnod-' + 'past'); } catch {} turn++; if (camera()) show('ready'); else home(); };
$('start').onclick = $('again').onclick = () => countDown();
$('stop').onclick = stopSigning;
$('type').onclick = type;
$('ask').onclick = () => ask();
$('reask').onclick = () => ask(own ? '' : 'aloud');
$('see').onclick = preview;
$('ringer').onclick = tryRinger;
$('hush').onclick = hush;
$('clock').onclick = () => { if (!BUSY.includes(state)) showTimer(); };
$('drop').onclick = () => { timersNow = timersNow.slice(1); save('timers', timersNow); tick(); if (!timersNow.length) $('leave').onclick(); };
$('leave').onclick = () => { if (camera()) { turn++; show('ready'); } else home(); };
$('city-form').onsubmit = (e) => { e.preventDefault(); const c = $('city').value.trim(); if (c) useCity(c); else $('city').focus(); };
$('ok').onclick = seen;
$('play').onclick = () => {
  if (root.classList.contains('playing')) { $('show').currentTime = 0; $('show').play().catch(() => {}); }
  else { $('big').textContent = 'Signing it…'; signAnswer(own?.text || $('title').textContent, turn); }
};
$('next').onclick = () => {
  if (demo) return home();
  turn++;
  asked = '';
  stopAll();
  clearClip();
  if (camera()) countDown(); else type();
};
// Typed on the answer screen: it's their own words, so there's nothing to check first.
$('more').onsubmit = (e) => {
  e.preventDefault();
  const text = $('more-text').value.trim();
  if (!text) return $('more-text').focus();
  reading = null;
  typed = true;
  if (asked && afresh(text)) asked = '';
  $('draft').value = asked ? asWords(text) : text;
  ask();
};
$('reply').onclick = () => countDown();
$('mysigns').onclick = mySigns;
$('done').onclick = () => { if (camera()) { turn++; show('ready'); } else home(); };
$('quit').onclick = mySigns;
$('teach-form').onsubmit = (e) => { e.preventDefault(); const text = $('teach-text').value.trim().replace(/\s+/g, ' '); if (text) teach(text); else $('teach-text').focus(); };
$('end').onclick = () => home();
$('notice').onclick = () => notice();
$('draft').oninput = () => { quick = null; changed(); };
$('draft').onpointerdown = () => { if (quick) stopQuick(); };
$('draft').onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (words()) ask(); } };
$('inside').onclick = () => { if (state === 'checking') $('draft').focus(); };

// Nobody there? Turn the camera off after an hour. Raised hands and alarms count as use.
let lastUse = Date.now();
for (const t of ['pointerdown', 'keydown']) addEventListener(t, () => { lastUse = Date.now(); }, true);
setInterval(() => { if (media && Date.now() - lastUse > 3600000) home('SignNod turned the camera off because nobody was using it.'); }, 5000);
addEventListener('pagehide', () => closeLine());
// Only two people can be on live lines at once, so don't hold one from a hidden tab.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) closeLine();
  else if (state === 'samples') openLine(true);
  else if (!demo && camera()) openLine();
});
addEventListener('pagehide', () => media?.getTracks().forEach((t) => t.stop()));

$('left').onclick = () => $('empty').showModal();
showLeft();
home();
if (timersNow.length) tick();

// The hand spotter is a big download. Fetch it while the person looks at the first page, so a raised hand works soon after Start.
if (!navigator.connection?.saveData) setTimeout(() => {
  for (const file of ['vision_bundle.mjs', 'vision_wasm_internal.js', 'vision_wasm_internal.wasm', 'gesture_recognizer.task']) {
    fetch(`/signnod/hands/${file}`, { priority: 'low' }).then((r) => r.arrayBuffer()).catch(() => {});
  }
}, 600);

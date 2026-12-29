// Live sign reading: the camera goes straight to Sign-Speak, so the words come about 2 seconds after the signing ends.
// It's an extra. If anything here fails, the recorded clip is still read as before.
const CALLS = 'https://api.sign-speak.com/v1/realtime/calls';
const FPS = 30;

// While the picture is black, Chrome drops to its slowest speed and needs many seconds to climb back,
// so the first signs would arrive blurry at 3 pictures a second. This asks it to stay fast. Other browsers ignore it.
const SPEED = 'x-google-min-bitrate=700;x-google-start-bitrate=1500;x-google-max-bitrate=2500';
function quicker(sdp) {
  const lines = sdp.split('\r\n');
  const video = lines.findIndex((l) => l.startsWith('m=video'));
  if (video < 0) return sdp;
  const out = lines.slice(0, video);
  const rest = lines.slice(video);
  const has = new Set(rest.map((l) => l.match(/^a=fmtp:(\d+) /)?.[1]).filter(Boolean));
  for (const l of rest) {
    const codec = l.match(/^a=rtpmap:(\d+) (VP8|VP9|H264|AV1)\//i)?.[1];
    if (/^a=fmtp:\d+ /.test(l) && !/apt=/.test(l)) out.push(`${l};${SPEED}`);
    else out.push(l);
    if (codec && !has.has(codec)) out.push(`a=fmtp:${codec} ${SPEED}`);
  }
  return out.join('\r\n');
}

// pass: gets the one-time pass from our server. track: the camera, or a clip.
export function goLive(pass, track) {
  const pc = { now: null };
  let events, sender, address, secret, open = false, over = false, item = null, signing = false;
  const send = (type, more) => { if (events?.readyState !== 'open') return false; events.send(JSON.stringify({ type, event_id: crypto.randomUUID(), ...more })); return true; };
  const finish = (text) => { const i = item; item = null; if (i) { clearTimeout(i.timer); i.done(text); } };
  const close = () => {
    if (over) return;
    over = true;
    open = signing = false;
    finish('');
    if (address) fetch(address, { method: 'DELETE', headers: { Authorization: `Bearer ${secret}` }, keepalive: true }).catch(() => {});
    pc.now?.close();
    track.stop();
  };
  const line = {
    get ready() { return open && !over; },
    get over() { return over; },
    // since: when the signing began. The live line keeps a little of the past.
    start(since = Date.now(), onWords) {
      if (!line.ready || signing || item) return false;
      signing = send('slr.start', { preroll_frames: Math.max(0, Math.min(60, Math.round((Date.now() - since) / 1000 * FPS))) });
      line.onWords = onWords;
      return signing;
    },
    // Gives the words, or '' if there are none in time.
    stop() {
      if (!signing) return Promise.resolve('');
      signing = false;
      return new Promise((done) => {
        item = { done, timer: setTimeout(() => finish(''), 9000) };
        if (!send('slr.stop')) finish('');
      });
    },
    // The picture is black until someone is about to sign, so nothing else is ever sent.
    look(on) { track.enabled = on; },
    // The line opens before the camera is allowed. This puts the camera on it.
    use(other) { if (over) return other.stop(); const old = track; track = other; sender?.replaceTrack(track).catch(() => {}); old.stop(); },
    // Shows another picture on the line, or the camera again.
    show: (other) => sender?.replaceTrack(other || track),
    // Nobody needs the words any more.
    drop() { if (signing) line.stop(); line.onWords = null; },
    close,
  };
  line.up = (async () => {
    const ticket = await pass();
    if (over) return false;
    secret = ticket.secret;
    const p = pc.now = new RTCPeerConnection({ iceServers: ticket.iceServers });
    events = p.createDataChannel('sign-speak-events');
    p.onconnectionstatechange = () => { if (['failed', 'closed'].includes(p.connectionState)) close(); };
    const admitted = new Promise((yes) => {
      events.onclose = () => { close(); yes(); };
      events.onmessage = (e) => {
        const d = JSON.parse(e.data);
        if (d.type === 'session.admitted') { open = true; yes(); }
        else if (d.type === 'slr.transcript.delta') { if (signing) line.onWords?.(d.text); }
        else if (d.type === 'slr.transcript.done') finish((d.text || '').trim());
        else if (d.type === 'session.ended' || (d.type === 'error' && (d.fatal || d.error?.fatal))) { close(); yes(); }
        else if (d.type === 'error') finish('');
      };
    });
    p.addTransceiver('audio'); // Sign-Speak wants an audio line first. No sound is sent on it.
    sender = p.addTrack(track, new MediaStream([track]));
    // Ways to reach this browser. Send the offer now, and pass these on as they're found.
    const found = [];
    const tell = () => {
      if (!address || over || !found.length) return;
      const byLine = new Map();
      let last = false;
      for (const c of found.splice(0)) {
        if (!c?.candidate) { last = true; continue; }
        if (!byLine.has(c.sdpMid)) byLine.set(c.sdpMid, []);
        byLine.get(c.sdpMid).push(`a=${c.candidate}`);
      }
      const text = [];
      for (const [mid, list] of byLine) text.push(`m=${p.getTransceivers().find((t) => t.mid === mid)?.receiver.track.kind ?? 'audio'} 9 UDP/TLS/RTP/SAVPF 0`, `a=mid:${mid}`, ...list);
      if (last) text.push('a=end-of-candidates');
      fetch(address, { method: 'PATCH', headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/trickle-ice-sdpfrag' }, body: `${text.join('\r\n')}\r\n` }).catch(() => {});
    };
    p.onicecandidate = ({ candidate }) => { found.push(candidate); tell(); };
    await p.setLocalDescription(await p.createOffer());
    const r = await fetch(CALLS, { method: 'POST', headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/sdp' }, body: p.localDescription.sdp, signal: AbortSignal.timeout(10000) });
    if (r.status !== 201) throw new Error();
    address = new URL(r.headers.get('Location'), CALLS);
    if (over) { fetch(address, { method: 'DELETE', headers: { Authorization: `Bearer ${secret}` } }).catch(() => {}); return false; }
    await p.setRemoteDescription({ type: 'answer', sdp: quicker(await r.text()) });
    tell();
    const late = setTimeout(close, 25000); // all lines busy: leave the queue
    await admitted;
    clearTimeout(late);
    return line.ready;
  })().catch(() => { close(); return false; });
  return line;
}

// A black picture, to open the line with before there's a camera.
export function blank() {
  const c = document.createElement('canvas');
  c.width = 640; c.height = 480;
  c.getContext('2d').fillRect(0, 0, 640, 480);
  return c.captureStream(FPS).getVideoTracks()[0];
}

// A picture feed that can play sample clips into the live line.
export function clipFeed() {
  const c = document.createElement('canvas');
  c.width = 640; c.height = 480;
  const g = c.getContext('2d');
  let v = null;
  const draw = setInterval(() => {
    g.fillStyle = '#d8dadd';
    g.fillRect(0, 0, 640, 480);
    if (!v || v.readyState < 2) return;
    const s = Math.min(640 / v.videoWidth, 480 / v.videoHeight), w = v.videoWidth * s, h = v.videoHeight * s;
    g.drawImage(v, (640 - w) / 2, (480 - h) / 2, w, h);
  }, 33);
  const track = c.captureStream(FPS).getVideoTracks()[0];
  return {
    track,
    // Plays one clip from start to end. started runs just before it moves.
    async play(blob, started) {
      const el = document.createElement('video');
      const src = URL.createObjectURL(blob);
      el.muted = el.playsInline = true;
      el.src = src;
      await new Promise((ok, no) => { el.onloadeddata = ok; el.onerror = no; });
      v = el;
      await new Promise((r) => setTimeout(r, 600)); // let the first picture arrive sharp
      started();
      await new Promise((ok, no) => { el.onended = ok; el.onerror = no; el.play().catch(no); setTimeout(ok, 16000); });
      URL.revokeObjectURL(src);
      await new Promise((r) => setTimeout(r, 200));
    },
    stop() { clearInterval(draw); v?.pause(); },
  };
}

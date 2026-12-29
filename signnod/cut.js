// Lifts the signer off the plain white background, so they can stand in the sky.
// If a clip has another background, or the device can't do it, the clip stays in the round window.
const VERT = 'attribute vec2 p;varying vec2 u;void main(){u=vec2(p.x+1.,1.-p.y)/2.;gl_Position=vec4(p,0.,1.);}';
const FRAG = `precision mediump float;varying vec2 u;uniform sampler2D t;uniform vec3 key;
void main(){vec3 c=texture2D(t,u).rgb;float a=smoothstep(.12,.32,distance(c,key));
gl_FragColor=vec4(clamp(c-(1.-a)*key,0.,a),a);}`;

function painter(canvas) {
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, antialias: false });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, code] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, code);
    gl.compileShader(s);
    gl.attachShader(program, s);
  }
  gl.bindAttribLocation(program, 0, 'p');
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  const key = gl.getUniformLocation(program, 'key');
  return (video, color) => {
    if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) { canvas.width = video.videoWidth; canvas.height = video.videoHeight; }
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform3fv(key, color);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, video);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}

// The background colour, if the top and sides of the picture are one plain, nearly white colour.
function plain(video) {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(video, 0, 0, 32, 32);
  const spots = [[0, 0], [15, 0], [31, 0], [0, 8], [31, 8]].map(([x, y]) => [...g.getImageData(x, y, 1, 1).data].slice(0, 3));
  const key = [0, 1, 2].map((i) => spots.reduce((sum, s) => sum + s[i], 0) / spots.length);
  return spots.every((s) => s.every((v, i) => v > 215 && Math.abs(v - key[i]) < 14)) ? key.map((v) => v / 255) : null;
}

// Follows one video. tell('cut' or 'round') is called once for every new clip.
export function cutter(video, canvas, tell) {
  let paint = null, key = null, fresh = false;
  try { paint = painter(canvas); } catch {}
  canvas.addEventListener('webglcontextlost', () => { paint = null; key = null; tell('round'); });
  const frame = () => {
    try {
      if (fresh && video.videoWidth) {
        fresh = false;
        key = paint && !video.classList.contains('mirror') && plain(video);
        if (key) paint(video, key);
        tell(key ? 'cut' : 'round');
      } else if (key && video.videoWidth) paint(video, key);
    } catch { key = null; tell('round'); }
  };
  const next = video.requestVideoFrameCallback ? (f) => video.requestVideoFrameCallback(f) : (f) => requestAnimationFrame(f);
  const loop = () => { frame(); next(loop); };
  next(loop);
  video.addEventListener('loadeddata', frame);
  return () => { fresh = true; key = null; };
}

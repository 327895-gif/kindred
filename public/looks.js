// hellosame looks (docs/DESIGN.md "Calls"): what your own camera looks like to the other person. Everything happens on this device.
// HSLooks.use(rawVideoTrack) -> a video track with the look on it. HSLooks.set({ light, strength, warmth, flicker, lens, slow }) changes it while it runs.
// CLUE: the nudity check must see the REAL camera, never the look (dots or big pixels could hide something from it). live.js keeps #hsRaw for that.
// CLUE: the picture is drawn by a clock in a worker, because a page in the background slows its own clocks down and the other person would see you freeze.
// CLUE: black stays black, so "camera off" is still off with any look on.
;(function () {
  'use strict'
  const LENSES = [['none', 'None'], ['camcorder', 'Camcorder'], ['dots', 'Dots'], ['lowres', 'Low-res'], ['thermal', 'Heat']], SLOW_MS = 60000, FPS = 24
  const FRESH = () => ({ light: null, from: '', strength: 0.6, warmth: 0, flicker: 0, lens: 'none', slow: 0 })
  let look = FRESH(), run = null
  const on = () => !!look.light || look.warmth !== 0 || look.flicker > 0 || look.lens !== 'none' || (look.slow > 0 && Date.now() - look.slow < SLOW_MS)

  const VERT = 'attribute vec2 p;varying vec2 v;void main(){v=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}'
  const FRAG = `precision mediump float;varying vec2 v;uniform sampler2D t;uniform vec2 r;uniform vec3 a,b;uniform float s,w,f,px,tm;uniform int l;
    float lum(vec3 c){return dot(c,vec3(.299,.587,.114));}
    float rnd(vec2 q){return fract(sin(dot(q,vec2(12.9898,78.233)))*43758.5453);}
    vec3 heat(float x){return clamp(vec3(x*2.2-.35,abs(x-.55)*-2.6+1.25*x+.35,sin(x*6.2)*.6*(1.-x)),0.,1.);}
    void main(){
      vec2 q=v;float cell=px;if(l==3)cell=max(cell,r.x/160.);
      if(cell>1.)q=(floor(v*r/cell)+.5)*cell/r;
      vec3 c=texture2D(t,q).rgb;
      if(l==1){float o=2.2/r.x;c=vec3(texture2D(t,q+vec2(o,0.)).r,c.g,texture2D(t,q-vec2(o,0.)).b);c=mix(vec3(lum(c)),c,.72);}
      float base=lum(c);
      vec3 li=mix(a,b,smoothstep(.1,.9,v.x));
      c=mix(c,c*li*1.7+li*base*base*.12,s);
      c*=vec3(1.+.28*w,1.+.04*w,1.-.3*w);
      c*=f;
      if(l==1){c*=.9+.1*sin(v.y*r.y*1.6);c+=(rnd(v*r+tm)-.5)*.09*smoothstep(0.,.06,base);c*=1.-.45*pow(distance(v,vec2(.5)),2.)*1.6;}
      if(l==2){float g=max(5.,r.x/120.);vec2 h=mod(v*r,g)/g-.5;vec3 m=texture2D(t,(floor(v*r/g)+.5)*g/r).rgb;float rad=sqrt(lum(m))*.72;c=mix(vec3(.03),mix(vec3(.96,.94,.9),c/max(lum(c),.12)*.8,.35),(1.-smoothstep(rad-.08,rad+.08,length(h)))*step(.004,lum(m)));}
      if(l==3){vec2 d=mod(floor(v*r/cell),2.);float th=(d.x*2.+d.y*3.-4.*d.x*d.y)/4.-.375;c=floor(c*5.+.5+th*.8)/5.;}
      if(l==4)c=heat(lum(c))*step(.012,base);
      gl_FragColor=vec4(clamp(c,0.,1.),1.);}`
  function program(gl) {
    const sh = (type, src) => { const x = gl.createShader(type); gl.shaderSource(x, src); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error('look: ' + gl.getShaderInfoLog(x)); return x }
    const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(p); gl.useProgram(p)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(p, 0, 'p'); gl.vertexAttribPointer(gl.getAttribLocation(p, 'p'), 2, gl.FLOAT, false, 0, 0)
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); for (const [k, x] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, x)
    return Object.fromEntries('r a b s w f px tm l'.split(' ').map(k => [k, gl.getUniformLocation(p, k)]))
  }
  function clock(fn) {
    try { const url = URL.createObjectURL(new Blob([`setInterval(()=>postMessage(0),${Math.round(1000 / FPS)})`], { type: 'text/javascript' })), w = new Worker(url); w.onmessage = fn; URL.revokeObjectURL(url); return () => w.terminate() }
    catch { const i = setInterval(fn, 1000 / FPS); return () => clearInterval(i) }
  }
  function draw() {
    const R = run; if (!R || R.video.readyState < 2 || !R.video.videoWidth) return
    const t0 = performance.now(); if (t0 < R.next) return // CLUE: a slow computer must skip pictures, not queue them up, or the whole page stops answering
    const k = Math.min(1, R.wide / R.video.videoWidth), w = Math.round(R.video.videoWidth * k), h = Math.round(R.video.videoHeight * k), { gl, u } = R
    if (R.canvas.width !== w || R.canvas.height !== h) { R.canvas.width = w; R.canvas.height = h }
    gl.viewport(0, 0, w, h) // every time: a camera that is exactly the starting size never goes through the line above
    const t = performance.now() / 1000, left = look.slow ? 1 - (Date.now() - look.slow) / SLOW_MS : 0, L = look.light
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, R.video)
    gl.uniform2f(u.r, w, h); gl.uniform3fv(u.a, L ? L[0] : [1, 1, 1]); gl.uniform3fv(u.b, L ? L[1] : [1, 1, 1]); gl.uniform1f(u.s, L ? look.strength : 0); gl.uniform1f(u.w, look.warmth)
    gl.uniform1f(u.f, 1 - look.flicker * (0.16 + 0.1 * Math.sin(t * 2.1) + 0.08 * Math.sin(t * 5.3 + 1))) // slow, like a candle: never fast enough to be a strobe
    gl.uniform1f(u.px, left > 0 ? Math.max(1, w / 14 * left * left) : 0); gl.uniform1f(u.tm, t % 10); gl.uniform1i(u.l, LENSES.findIndex(x => x[0] === look.lens)); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    // every few pictures, wait for the graphics to really finish, to learn how long one takes here. Too long: draw fewer and smaller ones
    if (R.n < 4 || R.n % 8 === 0) { gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, R.px); R.took = performance.now() - t0; if (R.n && R.took > 45 && R.wide > 320) R.wide = R.wide > 640 ? 640 : R.wide > 480 ? 480 : 320 }
    R.n++; R.next = performance.now() + Math.min(400, Math.max(0, R.took * 2.5 - 25))
  }
  function use(track) { // the same camera again gives the same picture back
    if (run && run.source === track) return run.track
    if (run) { run.source = track; run.video.srcObject = new MediaStream([track]); run.video.play().catch(() => {}); return run.track } // another camera, same call: nothing to renegotiate
    const canvas = document.createElement('canvas'), gl = canvas.getContext('webgl', { alpha: false }); if (!gl || !canvas.captureStream) return null
    canvas.width = 640; canvas.height = 360
    const video = document.createElement('video'); video.muted = true; video.playsInline = true; video.srcObject = new MediaStream([track]); video.play().catch(() => {})
    let u; try { u = program(gl) } catch (e) { console.error(e); return null }
    run = { source: track, canvas, gl, u, video, wide: 960, next: 0, took: 0, n: 0, px: new Uint8Array(4), track: canvas.captureStream(FPS).getVideoTracks()[0] }; run.stop = clock(draw); draw(); return run.track
  }
  function stop() { if (!run) return; const r = run; run = null; r.stop(); r.track.stop(); r.video.srcObject = null; r.gl.getExtension('WEBGL_lose_context')?.loseContext() }
  /** the light in a picture: the colour of its bright parts, left and right -> [[r,g,b],[r,g,b]] */
  function lightOf(src, w, h) {
    if (!w || !h) return null
    const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }); c.width = 32; c.height = 18; x.drawImage(src, 0, 0, 32, 18)
    const d = x.getImageData(0, 0, 32, 18).data, side = [[0, 0, 0, 0], [0, 0, 0, 0]]; let all = 0
    for (let i = 0; i < d.length; i += 4) { const n = i / 4 % 32 < 16 ? 0 : 1, y = (d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11) / 255, k = y * y + .02; all += y; for (let j = 0; j < 3; j++) side[n][j] += d[i + j] / 255 * k; side[n][3] += k }
    const bright = all / (32 * 18), level = .55 + .5 * Math.sqrt(bright)
    return side.map(s => { const v = [0, 1, 2].map(j => s[j] / s[3]), top = Math.max(...v, .01), m = v.map(q => q / top), g = (m[0] + m[1] + m[2]) / 3; return m.map(q => Math.min(1.1, Math.max(.12, g + (q - g) * 1.35)) * level) })
  }
  window.HSLooks = { LENSES, get: () => look, on, use, stop, lightOf, running: () => !!run, set: o => { look = { ...look, ...o } }, clear: () => { look = FRESH() }, canvas: () => run?.canvas, speed: () => run && { ms: Math.round(run.took), wide: run.wide } }
})()

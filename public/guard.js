// hellosame camera guard (v20, docs/SAFETY_DESIGN.md). Runs ONLY on this device: frames are never uploaded.
// It checks a video a few times a second with NSFWJS (MIT, self-hosted in /vendor/nsfw) and calls back when a frame looks explicit.
// CLUE: thresholds are starting points, not measured on real webcam footage yet (see docs/SAFETY_DESIGN.md "open questions").
;(function () {
  'use strict'
  let model = null, loading = null
  const load = () => loading || (loading = new Promise((res, rej) => {
    if (window.nsfwjs) return res()
    const s = document.createElement('script'); s.src = '/vendor/nsfw/nsfwjs.min.js'; s.onload = res; s.onerror = () => rej(new Error('guard model failed to load')); document.head.appendChild(s)
  }).then(() => window.nsfwjs.load('/vendor/nsfw/mobilenet_v2_mid/', { type: 'graph' })).then(m => (model = m)).catch(e => { loading = null; console.warn(e.message); return null }))

  // explicit = porn + hentai. 'Sexy' alone (swimwear, a vest) is NOT treated as explicit on the sender side.
  const score = preds => { const p = Object.fromEntries(preds.map(x => [x.className, x.probability])); return { explicit: (p.Porn || 0) + (p.Hentai || 0), sexy: p.Sexy || 0 } }
  const RULES = {
    in: s => s.explicit >= 0.6 || s.sexy >= 0.92,   // what you SEE: blur early (cheap, reversible, your choice to unblur)
    out: s => s.explicit >= 0.85,                    // your OWN camera: needs two frames in a row before pausing (fewer false alarms)
  }

  // watch(video, { dir: 'in' | 'out', onFlag(s), onClear(), onFirst(safe) }) -> stop()
  function watch(video, o) {
    let stopped = false, hits = 0, first = true, delay = 400
    const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true })
    async function tick() {
      if (stopped) return
      const m = model || await load()
      if (stopped) return
      if (!m) { o.onFirst && first && o.onFirst(true, 'unavailable'); first = false; return } // model missing: never block the call, but say nothing is checked
      if (video.readyState >= 2 && video.videoWidth) {
        const w = 224, h = Math.round(224 * video.videoHeight / video.videoWidth) || 224
        c.width = w; c.height = h; g.drawImage(video, 0, 0, w, h)
        const t0 = performance.now(), s = score(await m.classify(c)), took = performance.now() - t0
        delay = Math.min(2000, Math.max(400, took * 3)) // slower devices check less often so calls stay smooth
        const bad = RULES[o.dir](s)
        hits = bad ? hits + 1 : 0
        if (first) { first = false; o.onFirst && o.onFirst(!bad) }
        if (bad && (o.dir === 'in' || hits >= 2)) o.onFlag && o.onFlag(s)
        else if (!bad) o.onClear && o.onClear()
      }
      setTimeout(tick, delay)
    }
    tick()
    return () => { stopped = true }
  }
  // the reporter's own view, as evidence: a small JPEG of the other person's current frame
  function snapshot(video) {
    try { if (!video || !video.videoWidth) return ''; const c = document.createElement('canvas'), w = Math.min(480, video.videoWidth); c.width = w; c.height = Math.round(w * video.videoHeight / video.videoWidth); c.getContext('2d').drawImage(video, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.7) } catch { return '' }
  }
  // the first check compiles the model and can freeze a slow computer for seconds: do that before a call, never during one
  let warmed = null
  const warm = () => warmed || (warmed = load().then(m => { if (!m) { warmed = null; return } const c = document.createElement('canvas'); c.width = c.height = 224; c.getContext('2d').fillRect(0, 0, 224, 224); return m.classify(c) }).catch(() => { warmed = null }))
  window.HSGuard = { watch, snapshot, warm, preload: () => load(), RULES }
})()

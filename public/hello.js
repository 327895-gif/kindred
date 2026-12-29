// hello clips (docs/DESIGN.md "When few people are live"): three silent seconds of you, shown on Home and your page while you're away.
// The browser sends stills, never a video. The server checks every still and builds the loop itself (server/imagecheck.js hello()).
// Never shown as live: tiles say "Clip". CLUE: the box is a <dialog> on body, outside #view, so a page redraw can't stop a recording.
;(function () {
  'use strict'
  const N = 28, MS = 125, W = 640, H = 400 // the same numbers as HELLO in server/imagecheck.js
  let box = null, cam = null, frames = [], pics = [], run = 0, timer // run changes whenever a recording or playback should stop
  const $ = s => box?.querySelector(s), wait = ms => new Promise(r => setTimeout(r, ms))
  const camOff = () => { cam?.getTracks().forEach(t => t.stop()); cam = null }
  const say = t => { const e = $('.hc-say'); if (e) e.textContent = t || '' }
  const acts = h => { $('.hc-acts').innerHTML = h }
  function close() { run++; clearInterval(timer); camOff(); frames = []; pics = []; const b = box; box = null; if (b) { b.close(); b.remove() } }

  async function open() {
    if (box) return
    box = document.createElement('dialog'); box.className = 'hc'; box.setAttribute('aria-label', 'Record a hello')
    box.innerHTML = '<div class="hc-pic"><video autoplay playsinline muted></video><canvas width="640" height="400" hidden></canvas><b class="hc-count" aria-live="assertive"></b><i class="hc-bar"></i></div><p class="hc-say" role="status"></p><div class="hc-acts"></div>'
    document.body.append(box); box.addEventListener('cancel', e => { e.preventDefault(); if (!box.dataset.busy) close() }); box.showModal(); await camera()
  }
  async function camera() {
    const r = ++run; clearInterval(timer); $('canvas').hidden = true; $('video').hidden = false; $('.hc-bar').style.width = 0
    say('Opening your camera'); acts('<button class="button" data-hello="close">Cancel</button>')
    let s; try { s = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' }, audio: false }) }
    catch { if (r === run && box) { say('Your camera didn’t open. Allow it in your browser, then try again.'); acts('<button class="button primary" data-hello="again">Try again</button><button class="button" data-hello="close">Cancel</button>') } return }
    if (r !== run || !box) return s.getTracks().forEach(t => t.stop())
    cam = s; $('video').srcObject = s
    say('Three seconds, no sound. Wave, or hold something up.'); acts('<button class="button primary" data-hello="record">Record</button><button class="button" data-hello="close">Cancel</button>')
  }
  async function record() {
    const r = ++run, v = $('video'), c = document.createElement('canvas'), x = c.getContext('2d'), stop = () => r !== run || !box; c.width = W; c.height = H
    acts('<button class="button" data-hello="close">Cancel</button>')
    for (const n of [3, 2, 1]) { $('.hc-count').textContent = n; await wait(800); if (stop()) return }
    $('.hc-count').textContent = ''; say('Recording'); frames = []
    const t0 = performance.now()
    for (let i = 0; i < N; i++) {
      await wait(Math.max(0, t0 + i * MS - performance.now())); if (stop()) return
      const k = Math.max(W / v.videoWidth, H / v.videoHeight), w = v.videoWidth * k, h = v.videoHeight * k
      if (!v.videoWidth) return camera()
      x.drawImage(v, (W - w) / 2, (H - h) / 2, w, h); frames.push(c.toDataURL('image/jpeg', .85)); $('.hc-bar').style.width = (i + 1) / N * 100 + '%'
    }
    camOff(); const ps = await Promise.all(frames.map(async u => { const i = new Image(); i.src = u; await i.decode(); return i })); if (stop()) return
    pics = ps; $('video').hidden = true; const cv = $('canvas'), g = cv.getContext('2d'); cv.hidden = false; $('.hc-bar').style.width = 0
    let i = 0; const draw = () => g.drawImage(pics[i++ % pics.length], 0, 0); draw(); timer = setInterval(draw, MS)
    say('This is what people will see.'); acts('<button class="button primary" data-hello="use">Use this</button><button class="button" data-hello="again">Again</button><button class="button" data-hello="close">Cancel</button>')
  }
  async function use() {
    const b = box; b.dataset.busy = '1'; say('Sending it'); acts('')
    try { await K.api('POST', '/api/me/hello', { frames }); await K.refresh(false); close(); render(); toast('Thanks. It goes up as soon as it’s been checked, in about a minute.') }
    catch (e) { if (box !== b) return; delete b.dataset.busy; say(e.message || 'Something went wrong. Try again.'); acts('<button class="button primary" data-hello="again">Record again</button><button class="button" data-hello="close">Cancel</button>') }
  }
  async function remove() { try { await K.api('DELETE', '/api/me/hello'); await K.refresh(false); render(); toast('Taken down.') } catch (e) { toast(e.message) } }
  const DO = { open, close, record, use, remove, again: camera }
  document.addEventListener('click', e => { const b = e.target.closest('[data-hello]'); if (!b) return; e.preventDefault(); e.stopPropagation(); DO[b.dataset.hello]?.() }, true)
  if (K.ready) render()
})()

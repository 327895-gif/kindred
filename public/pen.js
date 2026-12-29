// hellosame pen: drawing with a finger, mouse or stylus on a 1000 x 625 page. Used by guestbooks (profile.js) and the call table (calls.js).
// HSPen({ id, pen: () => ({ c, w }), base(ctx), done(stroke) }) -> { paint(), busy() }. A stroke is { c, w, p: [x, y, x, y, ...] }, the shape server/places.js cleanStroke takes.
// CLUE: listeners sit on document and look the canvas up by id, so a page redraw in the middle of a line does not lose it.
;(function () {
  'use strict'
  const W = 1000, H = 625
  function line(x, s) { x.strokeStyle = s.c; x.lineWidth = s.w; x.lineCap = x.lineJoin = 'round'; x.beginPath(); x.moveTo(s.p[0], s.p[1]); if (s.p.length === 2) x.lineTo(s.p[0], s.p[1] + .01); for (let i = 2; i < s.p.length; i += 2) x.lineTo(s.p[i], s.p[i + 1]); x.stroke() }
  window.HSPen = function (o) {
    let cur = null; const cv = () => document.getElementById(o.id)
    const paint = () => { const x = cv()?.getContext('2d'); if (!x) return; x.clearRect(0, 0, W, H); o.base(x); if (cur) line(x, cur) }
    const spot = e => { const r = cv().getBoundingClientRect(), c = (v, m) => Math.min(m, Math.max(0, Math.round(v))); return [c((e.clientX - r.left) / r.width * W, W), c((e.clientY - r.top) / r.height * H, H)] }
    const end = () => { const s = cur; cur = null; if (s) o.done({ c: s.c, w: s.w, p: s.p }) }
    document.addEventListener('pointerdown', e => { if (e.target.id !== o.id || e.button || cur) return; e.preventDefault(); try { e.target.setPointerCapture(e.pointerId) } catch {} cur = { ...o.pen(), p: spot(e), pid: e.pointerId }; paint() })
    document.addEventListener('pointermove', e => {
      if (!cur || e.pointerId !== cur.pid) return; if (!cv()) return void (cur = null)
      for (const ev of e.getCoalescedEvents?.() || [e]) { const [a, b] = spot(ev), p = cur.p, n = p.length; if (Math.hypot(a - p[n - 2], b - p[n - 1]) < 4) continue; line(cv().getContext('2d'), { ...cur, p: [p[n - 2], p[n - 1], a, b] }); p.push(a, b); if (p.length >= 598) { const { c, w, pid } = cur; end(); cur = { c, w, pid, p: [a, b] } } }
    })
    for (const t of ['pointerup', 'pointercancel']) document.addEventListener(t, e => { if (cur && e.pointerId === cur.pid) { end(); paint() } })
    return { paint, busy: () => !!cur, drop: () => { cur = null } }
  }
  window.HSPen.line = line
})()

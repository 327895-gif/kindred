// hellosame profile tabs (server/profile.js, docs/DESIGN.md "Profile"): the guestbook and what someone has on right now. Loaded after places.js.
// The tabs themselves, and "Boards you follow", are in public/shell.js; Follow on a board is in public/shelves.js. Styles: .gb-* and .pn-* in public/shell.css.
// CLUE: the page redraws whenever anything on the site changes. The two forms are kept as they are (same elements), or a half-drawn picture would vanish.
;(function () {
  'use strict'
  const U = window.HSU, { me, img, personById } = U, $ = s => document.querySelector(s), W = 1000, H = 625
  const nameOf = id => id === me().id ? me().name : personById(id)?.name || 'Someone', first = id => nameOf(id).split(' ')[0]
  const face = (id, s) => `<img class="av" style="width:${s}px;height:${s}px" src="${img('avatar:' + id, nameOf(id))}" alt="">`
  const act = async fn => { try { await fn() } catch (e) { toast(e.message || 'Something went wrong.') } }
  const host = u => { try { return new URL(u).hostname.replace(/^www\./, '') } catch { return '' } }
  const ago = t => { const m = Math.floor((Date.now() - t) / 6e4); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.floor(m / 60) + ' hr ago' : m < 43200 ? Math.floor(m / 1440) + ' d ago' : new Date(t).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }) }
  const flag = (type, id) => `<button class="hs-textlink" data-pf="report" data-type="${type}" data-id="${esc(id)}">Report</button>`

  // ---------- what is loaded: one person's tab at a time ----------
  const got = {} // 'guestbook:theo' -> data
  const uid = () => route === 'profile' ? me().id : route === 'person-detail' ? params.id : ''
  const showing = () => uid() && ['guestbook', 'playing'].includes(params.tab) ? params.tab + ':' + uid() : ''
  let asked = '', timer
  async function load(key = showing()) {
    if (!key) return; const i = key.indexOf(':'), what = key.slice(0, i), id = key.slice(i + 1)
    try { const d = await K.api('GET', `/api/people/${encodeURIComponent(id)}/${what}`), same = JSON.stringify(got[key]) === JSON.stringify(d); got[key] = d; if (!same && showing() === key) K.redraw() }
    catch (e) { if (showing() === key && !got[key]) { got[key] = { error: e.message }; K.redraw() } }
  }
  const soon = () => { clearTimeout(timer); timer = setTimeout(() => load(), 250) }
  const waiting = d => d?.error ? `<p class="r3-note">${esc(d.error)}</p>` : '<p class="r3-note" aria-busy="true">Loading…</p>'

  // ---------- the guestbook ----------
  const COLORS = ['#1f1f1f', '#d0312d', '#e8902c', '#f2cf3b', '#2f7d4f', '#2d63c8', '#8b4fb3', '#f4f1ea']
  let pen = { c: COLORS[0], w: 8 }, strokes = [], stroke = null, book = ''
  const form = id => `<form id="gbForm" class="gb-form" data-keep="book:${esc(id)}"><textarea id="gbText" name="text" maxlength="500" rows="2" placeholder="Write to ${esc(first(id))}" aria-label="Write in ${esc(first(id))}’s guestbook"></textarea>
    <div id="gbDraw" hidden><canvas id="gbSheet" width="${W}" height="${H}" aria-label="Draw something for ${esc(first(id))}"></canvas><div class="pl-pens" role="group" aria-label="Pens">${COLORS.map(c => `<button type="button" class="pl-ink" data-pf="ink" data-c="${c}" style="--ink-c:${c}" aria-label="${c === '#f4f1ea' ? 'Rub out' : 'Colour ' + c}" aria-pressed="${c === pen.c}"></button>`).join('')}<input type="range" id="gbWidth" min="2" max="50" value="${pen.w}" aria-label="Pen size"><button type="button" class="button" data-pf="undo">Undo</button></div></div>
    <div class="gb-row"><button type="button" class="button" data-pf="draw" aria-expanded="false">Draw something</button><button class="button primary">Sign</button><small>Anyone who can see this page can read it.</small></div></form>`
  window.hsGuestbook = id => {
    const d = got['guestbook:' + id], mine = id === me().id; if (!d || d.error) return waiting(d)
    const line = l => `<article class="gb-line">${l.drawing ? `<img class="gb-art" src="${esc(l.drawing)}" alt="A drawing by ${esc(nameOf(l.by))}" loading="lazy">` : ''}${l.text ? `<p class="hs-desc">${esc(l.text)}</p>` : ''}
      <div class="pl-by"><button class="r3-by" data-person="${esc(l.by)}">${face(l.by, 28)}<span>${esc(nameOf(l.by))}</span></button><small>${esc(ago(l.t))}</small></div><div class="gb-tools">${mine || l.by === me().id ? `<button class="hs-textlink" data-pf="unsign" data-id="${esc(l.id)}">Take down</button>` : ''}${l.by === me().id ? '' : flag('guest-line', l.id)}</div></article>`
    const top = mine ? `<p class="gb-own"><small>${d.open ? 'People can write and draw here.' : 'Your guestbook is closed. What is here stays.'}</small> <button class="hs-textlink" data-pf="open" data-on="${d.open ? '' : '1'}">${d.open ? 'Close it' : 'Open it'}</button></p>` : d.can ? form(id) : `<p class="r3-note">${esc(d.why)}</p>`
    return `<section class="gb">${top}${d.lines.length ? `<div class="gb-lines">${d.lines.map(line).join('')}</div>` : `<p class="r3-note">${mine ? 'Nobody has written here yet.' : 'Nothing in here yet.'}</p>`}</section>`
  }

  // ---------- playing now ----------
  window.hsPlaying = id => {
    const d = got['playing:' + id], mine = id === me().id; if (!d || d.error) return waiting(d)
    const on = d.items.filter(i => i.on), old = d.items.filter(i => !i.on)
    const also = i => i.also.length ? `<div class="pn-also">${i.also.slice(0, 5).map(p => `<button data-person="${esc(p)}" title="${esc(nameOf(p))}" aria-label="${esc(nameOf(p))}">${face(p, 28)}</button>`).join('')}<small>${esc(i.also.slice(0, 2).map(p => p === me().id ? 'You' : first(p)).join(' and '))}${i.also.length > 2 ? ' and others' : ''} had this on too</small></div>` : ''
    const link = i => i.link ? `<a class="button" href="${esc(i.link)}" target="_blank" rel="noopener noreferrer">Open ${esc(host(i.link))}</a>` : ''
    const now = i => `<article class="pn-on"><h2>${esc(i.title)}</h2>${i.note ? `<p class="hs-desc">${esc(i.note)}</p>` : ''}${also(i)}<div class="gb-row">${link(i)}${mine ? `<button class="button" data-pf="off" data-id="${esc(i.id)}">Not any more</button>` : flag('playing', i.id)}<small>Put on ${esc(ago(i.t))}</small></div></article>`
    const past = i => `<li><div><b>${esc(i.title)}</b>${i.note ? `<i class="hs-desc">${esc(i.note)}</i>` : ''}${also(i)}</div>${link(i)}${mine ? `<button class="button" data-pf="on" data-id="${esc(i.id)}">On again</button><button class="hs-textlink" data-pf="forget" data-id="${esc(i.id)}">Remove</button>` : flag('playing', i.id)}</li>`
    return `<section class="pn">${mine ? `<form id="pnForm" class="pl-put" data-keep="playing"><input id="pnTitle" name="title" maxlength="100" required placeholder="What do you have on?" aria-label="What do you have on?" autocomplete="off"><input id="pnNote" name="note" maxlength="200" placeholder="Anything to say about it" aria-label="Anything to say about it" autocomplete="off"><input id="pnLink" name="link" type="url" maxlength="500" placeholder="Link, if there is one" aria-label="Link, if there is one" autocomplete="off"><button class="button primary">Put it on</button></form>` : ''}
      ${on.length ? `<div class="pn-now">${on.map(now).join('')}</div>` : `<p class="r3-note">${mine ? 'Nothing on. A game, a record, a show, whatever it is right now.' : 'Nothing on right now.'}</p>`}
      ${old.length ? `<h2 class="hm-h">Before</h2><ul class="pn-old">${old.map(past).join('')}</ul>` : ''}</section>`
  }
  window.hsOnNow = id => { const t = (state.playingNow || {})[id]; return t ? `<button class="pn-line" data-r3="tab" data-v="playing"><small>Playing now</small> <span>${esc(t)}</span></button>` : '' }

  // ---------- drawing in someone's book ----------
  function line(x, s) { x.strokeStyle = s.c; x.lineWidth = s.w; x.lineCap = x.lineJoin = 'round'; x.beginPath(); x.moveTo(s.p[0], s.p[1]); if (s.p.length === 2) x.lineTo(s.p[0], s.p[1] + .01); for (let i = 2; i < s.p.length; i += 2) x.lineTo(s.p[i], s.p[i + 1]); x.stroke() }
  function paint() { const x = $('#gbSheet')?.getContext('2d'); if (!x) return; x.fillStyle = '#f4f1ea'; x.fillRect(0, 0, W, H); for (const s of strokes) line(x, s); if (stroke) line(x, stroke) }
  const spot = e => { const r = $('#gbSheet').getBoundingClientRect(), c = (v, m) => Math.min(m, Math.max(0, Math.round(v))); return [c((e.clientX - r.left) / r.width * W, W), c((e.clientY - r.top) / r.height * H, H)] }
  const end = () => { if (stroke) strokes.push(stroke); stroke = null }
  document.addEventListener('pointerdown', e => { if (e.target.id !== 'gbSheet' || e.button || stroke) return; e.preventDefault(); try { e.target.setPointerCapture(e.pointerId) } catch {} stroke = { c: pen.c, w: pen.w, p: spot(e), pid: e.pointerId }; paint() })
  document.addEventListener('pointermove', e => {
    if (!stroke || e.pointerId !== stroke.pid) return; if (!$('#gbSheet')) return void (stroke = null)
    for (const ev of e.getCoalescedEvents?.() || [e]) { const [a, b] = spot(ev), p = stroke.p, n = p.length; if (Math.hypot(a - p[n - 2], b - p[n - 1]) < 4) continue; line($('#gbSheet').getContext('2d'), { ...stroke, p: [p[n - 2], p[n - 1], a, b] }); p.push(a, b); if (p.length >= 598) { const { c, w, pid } = stroke; end(); stroke = { c, w, pid, p: [a, b] } } }
  })
  for (const t of ['pointerup', 'pointercancel']) document.addEventListener(t, e => { if (stroke && e.pointerId === stroke.pid) end() })
  document.addEventListener('input', e => { if (e.target.id === 'gbWidth') pen.w = Number(e.target.value) })

  // ---------- clicks and forms ----------
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-pf]'); if (!b) return; const d = b.dataset, a = d.pf; e.preventDefault(); e.stopPropagation()
    if (a === 'report') { window.__report = { type: d.type, id: d.id }; go('report') }
    else if (a === 'draw') { const box = $('#gbDraw'); box.hidden = !box.hidden; b.setAttribute('aria-expanded', String(!box.hidden)); b.textContent = box.hidden ? 'Draw something' : 'No drawing'; if (box.hidden) strokes = []; paint() }
    else if (a === 'ink') { pen.c = d.c; document.querySelectorAll('#gbForm .pl-ink').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.c === pen.c))) }
    else if (a === 'undo') { strokes.pop(); paint() }
    else if (a === 'unsign') { if (confirm('Take this down? It can’t be brought back.')) act(async () => { await K.api('DELETE', '/api/guestbook/' + d.id); await load() }) }
    else if (a === 'open') act(async () => { await K.api('PATCH', '/api/me/settings', { guestbookOpen: !!d.on }); state.settings.guestbookOpen = !!d.on; await load() })
    else if (a === 'on' || a === 'off') act(async () => { await K.api('PATCH', '/api/me/playing/' + d.id, { on: a === 'on' }); await K.refresh(false); await load(); K.redraw() })
    else if (a === 'forget') act(async () => { await K.api('DELETE', '/api/me/playing/' + d.id); await load() })
  }, true)
  document.addEventListener('submit', e => {
    const f = e.target; if (f.id !== 'gbForm' && f.id !== 'pnForm') return
    e.preventDefault(); e.stopPropagation(); const v = Object.fromEntries(new FormData(f)), btn = f.querySelector('.primary'); if (btn.disabled) return; btn.disabled = true
    act(async () => {
      try {
        if (f.id === 'pnForm') { await K.api('POST', '/api/me/playing', v); f.reset(); await K.refresh(false); await load(); return K.redraw() }
        await K.api('POST', `/api/people/${encodeURIComponent(uid())}/guestbook`, { text: v.text, drawing: strokes.map(({ c, w, p }) => ({ c, w, p })) })
        strokes = []; f.reset(); $('#gbDraw').hidden = true; const t = f.querySelector('[data-pf=draw]'); t.textContent = 'Draw something'; t.setAttribute('aria-expanded', 'false'); await load()
      } finally { btn.disabled = false }
    })
  }, true)

  window.addEventListener('hs-ws', e => {
    const m = e.detail, key = showing(); if (!key) return
    if ((m.type === 'guestbook-changed' && key === 'guestbook:' + m.id) || (m.type === 'changed' && params.tab === 'playing') || m.type === 'open') soon()
  })
  const _render = window.render
  window.render = function () {
    const old = $('#view form[data-keep]'), a = document.activeElement, had = old?.contains(a) ? { a, s: a.selectionStart, e: a.selectionEnd } : null
    if (book && showing() !== book) { strokes = []; stroke = null; book = '' } // a drawing belongs to the person it was for
    _render.apply(this, arguments)
    const now = $('#view form[data-keep]'), key = showing()
    if (old && now && old !== now && old.dataset.keep === now.dataset.keep) { now.replaceWith(old); if (had) { had.a.focus(); try { had.a.setSelectionRange(had.s, had.e) } catch {} } } else if (now) paint()
    const tab = $('.r3-profile .detail-tabs .active'), bar = tab?.parentElement; if (bar && bar.scrollWidth > bar.clientWidth) bar.scrollLeft = tab.offsetLeft - bar.offsetLeft - (bar.clientWidth - tab.offsetWidth) / 2 // on a phone the tabs scroll sideways: keep yours in view
    if (key) { if (key.startsWith('guestbook')) book = key; if (asked !== key) load(key) }
    asked = key
  }
  if (K.ready) render()
})()

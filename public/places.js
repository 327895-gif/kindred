// hellosame rooms inside a community (server/places.js, docs/DESIGN.md "Communities"). Loaded after shell.js. Styles: .pl-* in public/shell.css.
//   1. The floor plan on a community's page: big rooms are the ones people have been in, small ones are quiet, unused ones are put away.
//   2. A room: something in the middle people do together (a board, a listening queue, a drawing), talk beside it, and who is inside.
// CLUE: render() rebuilds #view, which would restart the video and lose a half-drawn line. So while you are in a room, only the parts that changed are redrawn (paint).
// CLUE: YouTube is loaded only after someone presses Listen along. The server says how far in the song is, so everyone hears the same part.
;(function () {
  'use strict'
  const U = window.HSU, { me, img, personById } = U, $ = s => document.querySelector(s), YT = 'https://www.youtube-nocookie.com'
  const MIDDLE = { board: ['Board', 'Photos, links and words'], queue: ['Listening', 'Songs and videos, played for everyone at once'], drawing: ['Drawing', 'One page everybody draws on'] }
  const nameOf = id => id === me().id ? me().name : personById(id)?.name || 'Someone', first = id => nameOf(id).split(' ')[0]
  const av = (id, s) => `<img class="av" style="width:${s}px;height:${s}px" src="${img('avatar:' + id, nameOf(id))}" alt="">`
  const act = async fn => { try { await fn() } catch (e) { toast(e.message || 'Something went wrong.') } }
  const host = u => { try { return new URL(u).hostname.replace(/^www\./, '') } catch { return '' } }
  const here = {} // community -> { place: [people] }, from the server, only people who agreed to be shown (and you)
  const inPlace = (cid, id) => here[cid]?.[id] || []
  const placeOf = id => { for (const g of groups) { const p = (g.places || []).find(x => x.id === id); if (p) return { ...p, g } } return null }

  // ---------- 1. the floor plan ----------
  function room(c, p) {
    const who = inPlace(c.id, p.id), n = p.pics.length
    const art = p.drawing ? `<img class="pl-sheet" src="${esc(p.drawing)}" alt="">` : n ? `<span class="pl-pics" data-n="${n}">${p.pics.map(u => `<img src="${esc(u)}" alt="" loading="lazy">`).join('')}</span>`
      : p.lines.length ? `<span class="pl-lines">${p.lines.slice(0, p.size > 1 ? 4 : 2).map(t => `<i class="hs-desc">${esc(t)}</i>`).join('')}</span>` : p.said ? `<span class="pl-lines"><i class="hs-desc">${esc(p.said.text)}</i></span>` : '<span class="pl-lines"><small>Nothing in here yet</small></span>'
    return `<button class="pl-room" data-place="${esc(p.id)}" data-size="${p.size}"><span class="pl-name"><b>${esc(p.name)}</b><small>${MIDDLE[p.middle][0]}</small></span>${art}
      ${who.length ? `<span class="pl-who">${who.slice(0, 6).map(id => av(id, 28)).join('')}<small>${esc(who.length === 1 ? (who[0] === me().id ? 'You are' : first(who[0]) + ' is') : who.slice(0, 2).map(id => id === me().id ? 'You' : first(id)).join(' and ') + (who.length > 2 ? ' and others are' : ' are'))} in here</small></span>` : p.said && (n || p.drawing || p.lines.length) ? `<span class="pl-who">${av(p.said.by, 28)}<small class="hs-desc">${esc(p.said.text)}</small></span>` : ''}</button>`
  }
  window.hsPlan = c => {
    const all = c.places || []; if (!all.length) return ''
    const joined = state.joined.includes(c.id), order = p => (inPlace(c.id, p.id).some(id => id !== me().id) ? 10 : 0) + p.size + (p.main ? .5 : 0), open = all.filter(p => !p.away).sort((a, b) => order(b) - order(a)), away = all.filter(p => p.away)
    return `<section class="pl" aria-label="Rooms"><div class="pl-plan">${open.map(p => room(c, p)).join('')}</div>
      <div class="pl-foot">${joined ? `<button class="button" data-pl="new" data-id="${esc(c.id)}">Open a new room</button>` : '<small>Join to go in.</small>'}${away.length ? `<span class="pl-away"><small>Put away</small>${away.map(p => `<button class="r3-chip" data-place="${esc(p.id)}">${esc(p.name)}</button>`).join('')}</span>` : ''}</div></section>`
  }
  window.hsHere = cid => [...new Set(Object.values(here[cid] || {}).flat())]
  const newPage = () => { const c = groups.find(g => g.id === params.id); if (!c) return `<div class="page active"><p class="r3-note">This community isn’t here.</p></div>${footer()}`
    return `<div class="page active pl-new"><h1>New room in ${esc(c.name)}</h1><form id="plNew"><label for="plName">Name</label><input id="plName" name="name" maxlength="40" required autocomplete="off">
      <fieldset><legend>In the middle</legend>${Object.entries(MIDDLE).map(([k, [t, d]], i) => `<label class="pl-pick"><input type="radio" name="middle" value="${k}" ${i ? '' : 'checked'}><span><b>${t}</b><small>${d}</small></span></label>`).join('')}</fieldset>
      <label for="plFirst">Say the first thing</label><textarea id="plFirst" name="first" maxlength="500" rows="3" required></textarea><div class="pl-row"><button class="button primary">Open it</button><button type="button" class="button" data-community="${esc(c.id)}">Cancel</button></div></form></div>${footer()}` }

  // ---------- 2. inside a room ----------
  let cur = null, listening = false, pen = { c: '#1f1f1f', w: 6 }, stroke = null, sending = [], shownPlay = '', loadNo = 0
  const COLORS = ['#1f1f1f', '#d0312d', '#e8902c', '#f2cf3b', '#2f7d4f', '#2d63c8', '#8b4fb3', '#f4f1ea']
  const tx = m => window.HSLive?.send?.(m)
  const frame = p => `<div class="page active pl-page" id="plRoom" data-id="${esc(params.id)}"><header class="r3-bar"><button class="button" data-community="${esc(p.g.id)}">${esc(p.g.name)}</button><h1 id="plTitle">${esc(p.name)}</h1><div class="pl-acts" id="plActs"></div></header>
    <div class="pl-two"><main id="plMid" data-kind="${p.middle}">${p.middle === 'board' ? `<form id="plPut" class="pl-put"><input name="text" maxlength="600" placeholder="Paste a link or write something" aria-label="A link or words" autocomplete="off"><input name="title" maxlength="100" placeholder="What is it?" aria-label="What the link is" autocomplete="off" hidden><label class="button">Photo<input type="file" id="plPhoto" accept="image/png,image/jpeg,image/gif,image/webp"></label><button class="button primary">Put it up</button></form><div id="plItems"></div>`
      : p.middle === 'queue' ? `<div id="plPlayer"></div><form id="plPut" class="pl-put"><input name="text" type="url" required placeholder="Paste a YouTube link, or any other" aria-label="Link" autocomplete="off"><input name="title" maxlength="100" required placeholder="What is it?" aria-label="What it is" autocomplete="off"><button class="button primary">Add</button></form><div id="plItems"></div>`
      : `<canvas id="plSheet" width="1000" height="625" aria-label="A page everybody in this room draws on"></canvas><div class="pl-pens" role="group" aria-label="Pens">${COLORS.map(c => `<button class="pl-ink" data-pl="ink" data-c="${c}" style="--ink-c:${c}" aria-label="${c === '#f4f1ea' ? 'Rub out' : 'Colour ' + c}" title="${c === '#f4f1ea' ? 'Rub out' : ''}"></button>`).join('')}<input type="color" id="plInk" value="#1f1f1f" aria-label="Any colour"><input type="range" id="plWidth" min="2" max="50" value="6" aria-label="Pen size"><button class="button" data-pl="undo">Undo mine</button><button class="button" data-pl="save-sheet">Save picture</button></div>`}</main>
      <aside class="pl-side"><div id="plHere"></div><div class="chat-scroll" id="plTalk" aria-live="polite"></div><form class="chat-compose" id="plSay"><input name="text" maxlength="1000" placeholder="Say something" aria-label="Say something in this room" autocomplete="off"><button>Send</button></form></aside></div></div>${footer()}`
  function page() {
    const p = placeOf(params.id), inC = p && state.joined.includes(p.g.id)
    if (!p || !inC) return `<div class="page active"><div class="r3-empty"><h2>${p ? 'Join to go in' : 'This room isn’t here'}</h2>${p ? `<button class="button primary" data-join="${esc(p.g.id)}">Join ${esc(p.g.name)}</button>` : '<button class="button" data-go="communities">All communities</button>'}</div></div>${footer()}`
    return frame(p)
  }
  async function load() {
    const id = params.id, n = ++loadNo; if (route !== 'place') return
    try { const d = await K.api('GET', '/api/places/' + encodeURIComponent(id)); if (n !== loadNo || route !== 'place' || params.id !== id) return; cur = d; d.at = Date.now(); paint() }
    catch (e) { if (n === loadNo && route === 'place') toast(e.message) }
  }
  const gone = (what, id, by) => by === me().id || cur.manage ? `<button class="hs-textlink" data-pl="${what}" data-id="${esc(id)}">Take down</button>` : ''
  const flag = (type, id, by) => by === me().id ? '' : `<button class="hs-textlink" data-pl="report" data-type="${type}" data-id="${esc(id)}">Report</button>`
  const set = (el, html) => { if (el && el.__html !== html) { el.__html = html; el.innerHTML = html; return true } }
  function people() {
    const box = $('#plHere'); if (!box || !cur) return
    const ids = inPlace(cur.community, cur.id), others = ids.filter(i => i !== me().id), on = !!state.settings.showInRooms
    set(box, `<div class="cm-faces">${[me().id, ...others].map(id => `<button data-person="${esc(id)}">${av(id, 46)}<small>${id === me().id ? 'You' : esc(first(id))}</small></button>`).join('')}</div><p class="pl-seen"><small>${on ? 'People in this community can see which room you’re in.' : 'Nobody can see that you’re in here.'}</small> <button class="hs-textlink" data-pl="seen">${on ? 'Hide me' : 'Show me'}</button></p>`)
  }
  function paint() {
    if (!cur || !$('#plRoom')) return
    $('#plTitle').textContent = cur.name; people()
    set($('#plActs'), `${cur.manage || cur.mine ? '<button class="hs-textlink" data-pl="rename">Rename</button>' : ''}${cur.middle === 'drawing' && (cur.manage || cur.mine) ? '<button class="hs-textlink" data-pl="new-page">New page</button>' : ''}${!cur.main && (cur.manage || cur.mine) ? '<button class="hs-textlink" data-pl="remove">Remove room</button>' : ''}<button class="hs-textlink" data-pl="report" data-type="place" data-id="${esc(cur.id)}">Report</button>`)
    const talk = $('#plTalk'), low = talk.scrollHeight - talk.scrollTop - talk.clientHeight < 60
    if (set(talk, cur.talk.map(m => `<div class="chat-line">${av(m.by, 28)}<div><span class="pl-said"><strong class="cm-name">${esc(nameOf(m.by))}</strong><span class="pl-tools">${m.by === me().id || cur.manage ? `<button class="hs-textlink" data-pl="unsay" data-id="${m.id}">Delete</button>` : ''}${flag('place-line', m.id, m.by)}</span></span><div class="chat-bubble">${esc(m.text)}</div></div></div>`).join('') || '<p class="hs-desc">Nobody has said anything yet.</p>') && (low || !talk.__seen)) { talk.scrollTop = talk.scrollHeight; talk.__seen = true }
    if (cur.middle === 'drawing') return draw()
    if (cur.middle === 'queue') { player(); set($('#plItems'), cur.items.length ? `<ol class="pl-queue">${cur.items.map(i => `<li class="${i.id === cur.playing ? 'on' : ''}"><div><b>${esc(i.title)}</b><small>${i.id === cur.playing ? 'Playing now. ' : ''}From ${esc(first(i.by))}${i.yt ? '' : ', on ' + esc(host(i.link))}</small></div><span class="pl-tools">${gone('take', i.id, i.by)}${flag('place-item', i.id, i.by)}</span>${i.yt ? (i.id === cur.playing ? '' : `<button class="button" data-pl="play" data-id="${esc(i.id)}">Play for everyone</button>`) : `<a class="button" href="${esc(i.link)}" target="_blank" rel="noopener noreferrer">Open</a>`}</li>`).join('')}</ol>` : '<p class="r3-note">Nothing to listen to yet.</p>'); return }
    set($('#plItems'), cur.items.length ? `<div class="pl-board">${cur.items.slice().reverse().map(i => `<article>${i.media ? `<img src="${esc(i.media)}" alt="${esc(i.title)}" loading="lazy">` : i.link ? `<a class="pl-card" href="${esc(i.link)}" target="_blank" rel="noopener noreferrer"><b>${esc(i.title)}</b><small>${esc(host(i.link))}</small></a>` : `<p class="pl-card hs-desc">${esc(i.words)}</p>`}<div class="pl-by">${av(i.by, 24)}<small>${esc(nameOf(i.by))}</small><span class="pl-tools">${gone('take', i.id, i.by)}${flag('place-item', i.id, i.by)}</span></div></article>`).join('')}</div>` : '<p class="r3-note">Nothing has been put up here yet.</p>')
  }
  // ---- listening together ----
  const elapsed = () => Math.floor(cur.playingFor + (Date.now() - cur.at) / 1000)
  function player() {
    const box = $('#plPlayer'), i = cur.items.find(x => x.id === cur.playing && x.yt), key = i ? i.id + (listening ? '|on' : '') : ''; if (!box) return
    if (box.dataset.key === key && shownPlay === key) return; box.dataset.key = shownPlay = key
    if (!i) { box.innerHTML = '<div class="pl-screen"><p>Nothing is playing.</p></div>'; return }
    if (!listening) { box.innerHTML = `<div class="pl-screen"><p>${esc(i.title)}</p><button class="button primary" data-pl="listen">Listen along</button><small>Plays from YouTube, which will see that you’re watching.</small></div>`; return }
    box.innerHTML = `<iframe class="pl-screen" title="${esc(i.title)}" src="${YT}/embed/${esc(i.yt)}?autoplay=1&enablejsapi=1&rel=0&start=${elapsed()}&origin=${encodeURIComponent(location.origin)}" referrerpolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe><div class="pl-row"><button class="button" data-pl="next">Next for everyone</button><button class="button" data-pl="stop">Stop listening</button></div>`
    const f = box.querySelector('iframe'); f.addEventListener('load', () => { try { f.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), YT) } catch {} })
  }
  const next = after => { const l = cur.items.filter(i => i.yt), at = l.findIndex(i => i.id === after); return K.api('POST', `/api/places/${cur.id}/play`, { id: l[at + 1]?.id || '', after }) }
  window.addEventListener('message', e => {
    const f = $('#plPlayer iframe'); if (!f || e.origin !== YT || e.source !== f.contentWindow || !cur) return
    let m; try { m = typeof e.data === 'string' ? JSON.parse(e.data) : e.data } catch { return }
    const st = m?.event === 'onStateChange' ? m.info : m?.event === 'infoDelivery' ? m.info?.playerState : null
    if (st === 0 && f.dataset.done !== cur.playing) { f.dataset.done = cur.playing; act(() => next(cur.playing)) }
  })
  // ---- drawing together ----
  function line(x, s) { x.strokeStyle = s.c; x.lineWidth = s.w; x.lineCap = x.lineJoin = 'round'; x.beginPath(); x.moveTo(s.p[0], s.p[1]); if (s.p.length === 2) x.lineTo(s.p[0], s.p[1] + .01); for (let i = 2; i < s.p.length; i += 2) x.lineTo(s.p[i], s.p[i + 1]); x.stroke() }
  function draw() {
    const cv = $('#plSheet'); if (!cv || !cur) return; const x = cv.getContext('2d'); x.fillStyle = '#f4f1ea'; x.fillRect(0, 0, 1000, 625)
    for (const s of cur.strokes) line(x, s); const have = new Set(cur.strokes.map(s => s.id)); sending = sending.filter(s => !have.has(s.id)); for (const s of sending) line(x, s); if (stroke) line(x, stroke)
    document.querySelectorAll('.pl-ink').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.c === pen.c)))
  }
  function done() { // send the finished line; keep showing it until the server's copy arrives
    const s = stroke, id = cur?.id; stroke = null; if (!s || !id) return; sending.push(s)
    act(async () => { try { s.id = (await K.api('POST', `/api/places/${id}/things`, { stroke: { c: s.c, w: s.w, p: s.p } })).id } catch (e) { sending = sending.filter(o => o !== s); draw(); throw e } })
  }
  const spot = (cv, e) => { const r = cv.getBoundingClientRect(); return [Math.round((e.clientX - r.left) / r.width * 1000), Math.round((e.clientY - r.top) / r.height * 625)] }
  document.addEventListener('pointerdown', e => { if (e.target.id !== 'plSheet' || e.button || !cur || stroke) return; e.preventDefault(); try { e.target.setPointerCapture(e.pointerId) } catch {} stroke = { c: pen.c, w: pen.w, p: spot(e.target, e), pid: e.pointerId }; draw() })
  document.addEventListener('pointermove', e => {
    if (!stroke || e.pointerId !== stroke.pid) return; const cv = $('#plSheet'); if (!cv) return void (stroke = null)
    const x = cv.getContext('2d'); for (const ev of e.getCoalescedEvents?.() || [e]) { const [a, b] = spot(cv, ev), p = stroke.p, n = p.length; if (Math.hypot(a - p[n - 2], b - p[n - 1]) < 3) continue; line(x, { ...stroke, p: [p[n - 2], p[n - 1], a, b] }); p.push(a, b); if (p.length >= 598) { const { c, w, pid } = stroke; done(); stroke = { c, w, pid, p: [a, b] } } }
  })
  for (const t of ['pointerup', 'pointercancel']) document.addEventListener(t, e => { if (stroke && e.pointerId === stroke.pid) done() })

  // ---------- clicks and forms ----------
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-pl],[data-place]'); if (!b) return; const d = b.dataset; e.preventDefault(); e.stopPropagation()
    if (d.place) return go('place', { id: d.place })
    const a = d.pl, at = cur && '/api/places/' + cur.id
    if (a === 'new') go('create-place', { id: d.id })
    else if (a === 'report') { window.__report = { type: d.type, id: d.id }; go('report') }
    else if (!cur) return
    else if (a === 'seen') act(async () => { const on = !state.settings.showInRooms; await K.api('PATCH', '/api/me/settings', { showInRooms: on }); state.settings.showInRooms = on; people() })
    else if (a === 'take') act(() => K.api('DELETE', `${at}/things/${d.id}`))
    else if (a === 'unsay') act(() => K.api('DELETE', `${at}/talk/${d.id}`))
    else if (a === 'listen' || a === 'stop') { listening = a === 'listen'; player() }
    else if (a === 'play') { listening = true; act(() => K.api('POST', at + '/play', { id: d.id })) }
    else if (a === 'next') act(() => next(cur.playing))
    else if (a === 'ink') { pen.c = d.c; draw() }
    else if (a === 'undo') { const mine = cur.strokes.filter(s => s.by === me().id).pop(); if (mine) act(() => K.api('DELETE', `${at}/things/${mine.id}`)) }
    else if (a === 'save-sheet') { const l = document.createElement('a'); l.href = $('#plSheet').toDataURL('image/png'); l.download = cur.name.replace(/[^\p{L}\p{N}]+/gu, '-') + '.png'; l.click() }
    else if (a === 'rename') { const n = prompt('Name this room', cur.name); if (n && n.trim()) act(() => K.api('PATCH', at, { name: n })) }
    else if (a === 'new-page') { if (confirm('Clear this drawing for everyone? Save the picture first if you want to keep it.')) act(() => K.api('PATCH', at, { newPage: true })) }
    else if (a === 'remove') { if (confirm('Remove this room and everything in it?')) act(() => K.api('DELETE', at)) }
  }, true)
  document.addEventListener('input', e => {
    if (e.target.id === 'plInk') { pen.c = e.target.value; draw() } else if (e.target.id === 'plWidth') pen.w = Number(e.target.value)
    else if (e.target.name === 'text' && e.target.form?.id === 'plPut' && cur?.middle === 'board') e.target.form.elements.title.hidden = !/^https?:\/\/\S+$/i.test(e.target.value.trim())
  })
  document.addEventListener('change', e => { if (e.target.id !== 'plPhoto' || !e.target.files[0] || !cur) return; const f = e.target.files[0], id = cur.id; e.target.value = ''; act(async () => { await K.api('POST', `/api/places/${id}/things`, { media: await U.downscale(f, 1400, 1400) }) }) })
  document.addEventListener('submit', e => {
    const f = e.target; if (!['plNew', 'plPut', 'plSay'].includes(f.id)) return
    e.preventDefault(); e.stopPropagation(); const v = Object.fromEntries(new FormData(f)), btn = f.querySelector('button:not([type])'); if (btn.disabled) return; btn.disabled = true
    act(async () => {
      try {
        if (f.id === 'plNew') { const r = await K.api('POST', `/api/communities/${encodeURIComponent(params.id)}/places`, v); await K.refresh(false); return go('place', { id: r.id }) }
        const text = v.text.trim(); if (!text) return
        if (f.id === 'plSay') await K.api('POST', `/api/places/${cur.id}/talk`, { text })
        else await K.api('POST', `/api/places/${cur.id}/things`, /^https?:\/\/\S+$/i.test(text) ? { link: text, title: v.title } : { words: text })
        f.reset(); if (f.id === 'plPut' && cur.middle === 'board') f.elements.title.hidden = true
      } finally { btn.disabled = false }
    })
  }, true)

  // ---------- news from the server, and moving between pages ----------
  const enter = () => tx({ type: 'place', id: route === 'place' ? params.id : '' })
  window.addEventListener('hs-ws', e => {
    const m = e.detail
    if (m.type === 'open') { for (const k of Object.keys(here)) delete here[k]; if (route === 'place') { enter(); load() } }
    else if (m.type === 'here') { here[m.community] = m.places; if (route === 'place') people(); else if (route === 'community-detail' && params.id === m.community) K.redraw() }
    else if (m.type === 'place-changed' && route === 'place' && m.id === params.id) load()
    else if (m.type === 'place-gone' && route === 'place') { const c = cur?.community; toast('This room is closed.'); go(c ? 'community-detail' : 'communities', c ? { id: c, tab: 'posts' } : {}) }
  })
  const _home = window.homePage, _render = window.render; let was = ''
  window.homePage = () => route === 'place' ? page() : route === 'create-place' ? newPage() : _home()
  window.render = function () {
    const at = route === 'place' ? params.id : '', box = $('#plRoom')
    if (at && was === at && box?.dataset.id === at && placeOf(at) && state.joined.includes(placeOf(at).g.id)) return paint() // already inside: keep the video and the pen
    if (at !== was) { cur = null; listening = false; stroke = null; sending = []; shownPlay = ''; was = at; enter() }
    _render.apply(this, arguments)
    if (at && $('#plRoom')) { shownPlay = ''; cur ? paint() : load() }
  }
  if (K.ready) render()
})()

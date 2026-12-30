// hellosame moments: a video, and the faces of people who stopped at a second of it. Server: server/moments.js. Styles: .mo-* in public/shell.css.
// CLUE: the player does NOT live inside #view. The site redraws #view on every live update, and a redrawn iframe starts the video over.
//       It sits in #moPlayer, laid exactly over an empty box (#moBox) that the page draws. Closing the page takes it away.
// CLUE: nothing loads from YouTube until someone presses Play, and nothing of ours is ever drawn over the player (YouTube's rules).
;(function () {
  'use strict'
  const $ = s => document.querySelector(s), YT = 'https://www.youtube-nocookie.com', U = window.HSU, { me, img, personById } = U
  const nameOf = id => id === me().id ? 'You' : personById(id)?.name || id, face = (id, n) => `<img class="av" src="${img('avatar:' + id, nameOf(id))}" alt="" width="${n}" height="${n}">`
  const clock = s => { s = Math.floor(s); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}` }
  const act = async fn => { try { await fn() } catch (e) { toast(e.message || 'Something went wrong.') } }
  let v = null // the video on this page: { key: 'thing/id', yt, stops, on (player loaded), now, len, open (seconds of the opened stop), at (where your line goes) }

  const ytOf = link => { let u; try { u = new URL(link) } catch { return '' } const h = u.hostname.replace(/^(www|m|music)\./, ''), id = h === 'youtu.be' ? u.pathname.slice(1) : h === 'youtube.com' ? u.searchParams.get('v') || (/^\/(?:shorts|live|embed)\/([\w-]+)/.exec(u.pathname) || [])[1] : ''; return /^[\w-]{11}$/.test(id || '') ? id : '' }
  function here() { // what is playable on the page we are on
    const of = p => p && (p.kind === 'video' && p.mediaData ? { src: p.mediaData } : ytOf(p.link) ? { yt: ytOf(p.link) } : null)
    const t = route === 'thing' ? (state.things || {})[params.id] : null, x = route === 'thing' ? t && (t.postId ? of(basePosts.find(p => p.id === t.postId)) : ytOf(t.link) ? { yt: ytOf(t.link) } : null) : route === 'post-detail' ? of(basePosts.find(p => p.id === params.id)) : null
    return x && { ...x, key: (route === 'thing' ? 'thing/' : 'post/') + params.id }
  }
  const video = () => $('#moPlayer video') || $('.sh-big video,.dk-art video') // an uploaded video keeps its own place in the page
  const now = () => v.yt ? v.now : video()?.currentTime

  function lay() { // put the player exactly over its box
    const p = $('#moPlayer'), b = $('#moBox'); if (!p) return; if (!b) return void p.remove()
    const r = b.getBoundingClientRect(); Object.assign(p.style, { left: r.left + scrollX + 'px', top: r.top + scrollY + 'px', width: r.width + 'px', height: r.height + 'px' })
  }
  const say = (func, ...args) => { const f = $('#moPlayer iframe'); if (f) f.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args }), YT) }
  function play(at = 0) {
    if (!v.yt) { const el = video(); if (el) { el.currentTime = at; el.play()?.catch?.(() => {}) } return }
    if ($('#moPlayer')) { say('seekTo', at, true); say('playVideo'); return }
    const d = document.createElement('div'); d.id = 'moPlayer'; v.on = true; v.now = at
    d.innerHTML = `<iframe title="Video" src="${YT}/embed/${esc(v.yt)}?autoplay=1&enablejsapi=1&rel=0&start=${Math.floor(at)}&origin=${encodeURIComponent(location.origin)}" referrerpolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>`
    document.body.append(d); lay(); const f = d.firstChild; f.addEventListener('load', () => { try { f.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), YT) } catch {} }); paint()
  }
  addEventListener('message', e => {
    const f = $('#moPlayer iframe'); if (!f || !v || e.origin !== YT || e.source !== f.contentWindow) return
    let m; try { m = typeof e.data === 'string' ? JSON.parse(e.data) : e.data } catch { return }
    const i = m?.info; if (!i || typeof i !== 'object') return
    if (typeof i.duration === 'number' && i.duration > 0 && i.duration !== v.len) { v.len = i.duration; paint() }
    if (typeof i.currentTime === 'number') { v.now = i.currentTime; tick() }
  })
  function tick() { // cheap: runs several times a second
    const t = now(), c = $('#moAt'), line = $('#moHead'); if (typeof t !== 'number') return
    if (c && !writing()) c.textContent = clock(t); if (line && v.len) line.style.left = Math.min(100, t / v.len * 100) + '%'
    const on = v.stops.findLast(s => t >= s.at && t < s.at + 6)?.at; if (on !== v.lit) { v.lit = on; document.querySelectorAll('.mo-stop').forEach(x => x.classList.toggle('now', Number(x.dataset.at) === on)) }
  }
  // while you write, the second stays where it was when you began
  const writing = () => v && v.at !== null

  function paint() {
    const tl = $('#moLine'), list = $('#moStops'); if (!v || !tl) return
    const len = v.len || Math.max(60, ...v.stops.map(s => s.at * 1.15)), who = s => [...new Set(s.list.map(m => m.by))]
    tl.innerHTML = (v.yt && !v.on ? '' : '<i id="moHead"></i>') + v.stops.map(s => `<button class="mo-pin ${v.open === s.at ? 'on' : ''}" style="left:${Math.min(100, s.at / len * 100)}%" data-mo="open" data-at="${s.at}" aria-label="${clock(s.at)}: ${esc(who(s).map(nameOf).join(', '))}">${who(s).slice(0, 3).map(u => face(u, 26)).join('')}</button>`).join('')
    tl.hidden = !v.stops.length
    const typed = $('#moForm'); if (typed) { $('#moText').placeholder = v.yt && !v.on ? 'Press Play first' : 'What did you stop for?'; $('#moText').disabled = $('#moForm .primary').disabled = v.yt ? !v.on : false; $('#moAt').hidden = v.yt ? !v.on : false }
    list.innerHTML = v.stops.map(s => {
      const people = who(s), open = v.open === s.at, mine = people.includes(me().id), others = people.filter(u => u !== me().id)
      return `<li class="mo-stop ${open ? 'open' : ''}" data-at="${s.at}"><button class="mo-time" data-mo="open" data-at="${s.at}" aria-expanded="${open}"><b>${clock(s.at)}</b><span>${people.slice(0, 5).map(u => face(u, 28)).join('')}</span></button><div class="mo-lines">
        ${open ? s.list.map(m => `<div class="mo-one"><button class="mo-who" data-person="${esc(m.by)}">${esc(nameOf(m.by))}</button>${m.text ? `<p class="hs-desc">${esc(m.text)}</p>` : '<small>stopped here</small>'}${m.by === me().id ? `<button class="hs-textlink" data-mo="down" data-id="${esc(m.id)}">Take down</button>` : `<button class="hs-textlink" data-mo="write" data-id="${esc(m.by)}" data-at="${m.at}">Write to them</button><button class="hs-textlink" data-mo="report" data-id="${esc(m.id)}">Report</button>`}</div>`).join('') + `<div class="mo-acts"><button class="button small" data-mo="play" data-at="${s.at}">Play from here</button>${mine ? '' : `<button class="button small" data-mo="me" data-at="${s.at}">I stopped here too</button>`}</div>`
          : s.list.filter(m => m.text).slice(0, 2).map(m => `<p class="hs-desc">${esc(m.text)}</p>`).join('') || `<small>${esc(others.length ? others.slice(0, 2).map(nameOf).join(', ') : 'You')} stopped here</small>`}</div></li>` }).join('')
    tick()
  }
  function part() { // what the page draws; paint() fills it
    return `<section class="mo" id="moments"><div class="mo-line" id="moLine" hidden></div><form id="moForm" class="mo-form" data-keep="moment:${esc(v.key)}"><button type="button" class="mo-at" id="moAt" data-mo="retime" title="Use where the video is now" hidden>0:00</button><input id="moText" name="text" maxlength="200" placeholder="" aria-label="Say what you stopped for" autocomplete="off" disabled><button class="button primary" disabled>Stop here</button></form></section>`
  }
  const load = () => { const mine = v; return K.api('GET', '/api/moments/' + mine.key).then(r => { if (v === mine) { v.stops = r.stops; if (!r.stops.some(s => s.at === v.open)) v.open = null; paint() } }).catch(() => {}) }

  const _render = window.render
  window.render = function () {
    const h = here(); if (!h || h.key !== v?.key) { $('#moPlayer')?.remove(); v = h && { ...h, stops: [], on: false, now: null, len: 0, open: null, at: null } }
    const el = v && !v.yt && video(), was = el && { t: el.currentTime, on: !el.paused, el }
    _render.apply(this, arguments); if (!v) return
    let art = $('.sh-big,.dk-art'); if (!art) return
    if (v.yt && art.classList.contains('dk-art')) { const a = document.createElement('div'); art.before(a); art = a } // a post keeps its own words, under the video
    if (v.yt) { art.classList.add('mo-art'); art.innerHTML = '<div id="moBox"><button class="button primary" data-mo="play" data-at="0">Play</button><small>Plays from YouTube, which will see that you’re watching.</small></div>' }
    else if (was?.t || was?.on) { const n = video(); if (n && n !== was.el) { n.replaceWith(was.el); if (was.on) was.el.play()?.catch?.(() => {}) } } // the same video element, where it was
    if (!$('#moments')) { art.insertAdjacentHTML('afterend', part()); ($('.sh-door main .sh-acts') || $('.dk-under') || $('#moments')).insertAdjacentHTML('afterend', '<ol class="mo-stops" id="moStops" aria-label="Where people stopped"></ol>') } // the timeline stays by the video; the list comes after what the video is
    const f = $('#moForm'); if (kept?.dataset.keep === f.dataset.keep) f.replaceWith(kept)
    const el2 = !v.yt && video(); if (el2 && !el2.dataset.mo) { el2.dataset.mo = '1'; el2.addEventListener('timeupdate', () => v && tick()); el2.addEventListener('loadedmetadata', () => { if (v && isFinite(el2.duration)) { v.len = el2.duration; paint() } }) }
    paint(); lay(); if (focus) { focus(); focus = null } if (asked !== v.key) { asked = v.key; load() }
  }
  let kept = null, focus = null, asked = ''
  { // the form you are writing in survives a redraw, cursor and all. (profile.js does this for its own two forms before this file's render runs.)
    const mine = window.render
    window.render = function () {
      const f = $('#moForm'), a = document.activeElement; kept = f; if (f?.contains(a)) { const s = a.selectionStart, e = a.selectionEnd; focus = () => { a.focus({ preventScroll: true }); try { a.setSelectionRange(s, e) } catch {} } }
      mine.apply(this, arguments); kept = null; focus = null; if (!v) asked = ''
    }
  }
  addEventListener('resize', lay); if (window.ResizeObserver) new ResizeObserver(lay).observe($('#view')); document.addEventListener('load', lay, true)
  addEventListener('hs-ws', e => { if (v && (e.detail.type === 'changed' || e.detail.type === 'open')) load() })

  const post = (at, text = '') => K.api('POST', '/api/moments/' + v.key, { at: Math.floor(at), text })
  document.addEventListener('focusin', e => { if (e.target.id === 'moText' && v && v.at === null && typeof now() === 'number') { v.at = now(); $('#moAt').textContent = clock(v.at) } })
  document.addEventListener('focusout', e => { if (e.target.id === 'moText' && v && !e.target.value.trim()) setTimeout(() => { if (v && document.activeElement?.id !== 'moText' && !$('#moText')?.value.trim()) { v.at = null; tick() } }, 200) })
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-mo]'); if (!b || !v) return
    e.preventDefault(); e.stopPropagation(); const d = b.dataset, a = d.mo, at = Number(d.at)
    if (a === 'play') play(at)
    else if (a === 'open') { const same = v.open === at; v.open = same ? null : at; paint(); if (!same) { if (v.on || !v.yt) play(at); if (b.classList.contains('mo-pin')) $('.mo-stop.open')?.scrollIntoView?.({ block: 'nearest' }) } const n = document.querySelector(`${b.classList.contains('mo-pin') ? '.mo-pin' : '.mo-time'}[data-at="${at}"]`); n?.focus({ preventScroll: true }) }
    else if (a === 'retime') { if (typeof now() === 'number') { v.at = writing() ? now() : null; b.textContent = clock(now()) } }
    else if (a === 'me') act(async () => { const r = await post(at); v.stops = r.stops; paint() })
    else if (a === 'down') act(async () => { await K.api('DELETE', '/api/moments/' + d.id); await load() })
    else if (a === 'report') { window.__report = { type: 'moment', id: d.id }; go('report') }
    else if (a === 'write') { const what = (route === 'thing' ? window.hsThingName(params.id) : basePosts.find(p => p.id === params.id)?.title) || 'that video', line = `About ${clock(at)} in “${what}”: `; messageTarget = d.id; if (!state.messageContacts.includes(d.id)) state.messageContacts.unshift(d.id); go('messages'); const i = $('#view form input:not([type=hidden]),#view form textarea'); if (i && !i.value) { i.value = line; i.focus() } }
  }, true)
  document.addEventListener('submit', e => {
    if (e.target.id !== 'moForm') return
    e.preventDefault(); e.stopPropagation(); const i = $('#moText'), b = e.target.querySelector('.primary'), at = v.at ?? now(); if (b.disabled) return; if (typeof at !== 'number') return toast('Press Play first, so it knows where you are.')
    b.disabled = true; act(async () => { const mine = v; try { const r = await post(at, i.value.trim()); i.value = ''; i.blur(); if (v === mine) { v.at = null; v.stops = r.stops; v.open = r.stops.findLast(s => s.at <= Math.floor(at))?.at ?? null; paint() } } finally { b.disabled = false } })
  }, true)
  if (K.ready) render()
})()

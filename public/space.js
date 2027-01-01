// hellosame spaces, the blocks visitors use: a player, pictures to flick through, a vote, questions, giving something, a wall to draw on, what you share. Server: server/space.js.
// The page they sit on, and arranging it, is public/ownpage.js. Styles: .sp-* in public/shell.css. Loaded before ownpage.js.
// CLUE: the site redraws on every live update. What you typed is in `draft`, which picture or video you are on is in `at`, and a half-made drawing is in `strokes`, so nothing is lost.
// CLUE: the player is not in #view, for the same reason (see public/moments.js). It lies exactly over .sp-tv; nothing of ours may cover it (YouTube's rules), so these blocks never lean.
;(function () {
  'use strict'
  const U = window.HSU, { me, img, personById } = U, $ = s => document.querySelector(s), YT = 'https://www.youtube-nocookie.com'
  const nameOf = id => id === me().id ? 'You' : personById(id)?.name || 'Someone', first = p => String(p.name).split(' ')[0]
  const face = (id, n = 26) => `<button class="sp-face" data-person="${esc(id)}" title="${esc(nameOf(id))}" aria-label="${esc(nameOf(id))}"><img class="av" src="${img('avatar:' + id, nameOf(id))}" alt="" width="${n}" height="${n}"></button>`
  const act = async fn => { try { await fn() } catch (e) { toast(e.message || 'Something went wrong.') } }
  const thing = id => (state.things || {})[id], board = id => (state.shelves || []).find(s => s.id === id), post = t => t?.postId ? basePosts.find(p => p.id === t.postId) : null, title = id => window.hsThingName(id) || 'Untitled'
  const photo = t => t?.mediaUrl || (p => p && p.kind !== 'video' && p.mediaData)(post(t)) || ''
  const yt = t => { const l = post(t)?.link || t?.link; let u; try { u = new URL(l) } catch { return '' } const h = u.hostname.replace(/^(www|m|music)\./, ''), id = h === 'youtu.be' ? u.pathname.slice(1) : h === 'youtube.com' ? u.searchParams.get('v') || (/^\/(?:shorts|live|embed)\/([\w-]+)/.exec(u.pathname) || [])[1] : ''; return /^[\w-]{11}$/.test(id || '') ? id : '' }
  const boardsOf = uid => (state.shelves || []).filter(s => s.owner === uid && s.items.length), thingsOf = uid => [...new Set(boardsOf(uid).flatMap(s => s.items.map(i => i.id)))].filter(thing), videosOf = uid => thingsOf(uid).filter(id => yt(thing(id)))
  const small = t => photo(t) ? `<img src="${esc(photo(t))}" alt="" loading="lazy">` : `<span>${esc(title(t.id).slice(0, 50))}</span>`

  const KINDS = ['play', 'flick', 'ask', 'questions', 'swap', 'wall', 'same']
  const LABEL = { play: 'Videos to play', flick: 'Photos to flick through', ask: 'A vote', questions: 'Questions for you', swap: 'Things people give you', wall: 'A wall to draw on', same: 'What you two share' }
  const NOTE = { play: 'YouTube links from your boards.', flick: 'The pictures on one board, one at a time.', ask: 'Visitors pick an answer and see who else picked it.', questions: 'Others see a question once you answer it.', swap: 'Visitors give you something off their own boards.', wall: 'Everyone draws on the same wall.', same: 'Each visitor sees what they have in common with you.' }
  const SIZE = { play: [26, 19], flick: [20, 18], ask: [20, 13], questions: [22, 11], swap: [22, 12], wall: [26, 20], same: [18, 8] }
  const heading = (b, p) => b.text || { play: '', flick: board(b.ref)?.name || '', questions: `Ask ${first(p)} something`, swap: `Give ${first(p)} something`, wall: 'Draw on the wall', same: p.id === me().id ? 'What you two share' : `You and ${first(p)}` }[b.k] || ''

  // ---------- what visitors left: one space at a time ----------
  let data = null, asked = '', timer; const draft = {}, at = {}
  let drawing = '', strokes = [], pen = { c: '#d0312d', w: 10 }, giving = '', gift = '', marks = ''
  const uid = () => params.tab === 'space' ? route === 'profile' ? me().id : route === 'person-detail' ? params.id : '' : route === 'create-page' ? me().id : ''
  async function load(id = uid()) { if (!id || !(state.pagesAt || {})[id]) return; asked = id; try { const d = await K.api('GET', `/api/people/${encodeURIComponent(id)}/space`); if (asked !== id) return; data = d; repaint() } catch { /* no space yet, or it was just taken down */ } }
  const left = b => data?.owner === uid() ? data.blocks[b.id] : null, may = () => data?.can
  const no = () => data && !data.can && data.why && uid() !== me().id ? `<small>${esc(data.why)}</small>` : ''
  const tools = (x, owner) => x.by === me().id || owner === me().id ? `<button class="sp-link" data-sp="down" data-id="${esc(x.id)}">Take down</button>${x.by === me().id ? '' : `<button class="sp-link" data-sp="report" data-id="${esc(x.id)}">Report</button>`}` : `<button class="sp-link" data-sp="report" data-id="${esc(x.id)}">Report</button>`

  // ---------- the blocks ----------
  const DRAW = {
    play(b) {
      const list = (b.refs || []).filter(id => yt(thing(id))); if (!list.length) return ''
      const cur = list.includes(at[b.id]) ? at[b.id] : list[0]
      return `<div class="sp-tv" data-b="${esc(b.id)}" data-yt="${esc(yt(thing(cur)))}"><button class="sp-main" data-sp="tv" data-id="${esc(cur)}">Play</button><small>Plays from YouTube, which will see that you’re watching.</small></div>
        <div class="sp-row"><b class="sp-grow">${esc(title(cur))}</b><button data-thing="${esc(cur)}">Who stopped where</button></div>${list.length > 1 ? `<div class="sp-list">${list.map(id => `<button data-sp="tv" data-id="${esc(id)}" aria-pressed="${id === cur}">${esc(title(id))}</button>`).join('')}</div>` : ''}`
    },
    flick(b, p) {
      const s = board(b.ref), list = s && s.owner === p.id ? s.items.filter(i => photo(thing(i.id))) : []; if (!list.length) return ''
      const n = Math.min(at[b.id] || 0, list.length - 1), i = list[n]
      return `<button class="sp-photo" data-thing="${esc(i.id)}" data-from="${esc(s.id)}"><img src="${esc(photo(thing(i.id)))}" alt="${esc(i.title || 'A picture')}"></button>${i.title || i.note ? `<p class="sp-cap">${i.title ? `<b>${esc(i.title)}</b> ` : ''}${esc(i.note || '')}</p>` : ''}
        <div class="sp-row"><button data-sp="flick" data-by="-1" ${list.length > 1 ? '' : 'disabled'} aria-label="The one before">←</button><small>${n + 1} of ${list.length}</small><button data-sp="flick" data-by="1" data-n="${list.length}" ${list.length > 1 ? '' : 'disabled'} aria-label="The next one">→</button><i class="sp-grow"></i>${p.id === me().id ? '' : `<button data-sh="keep" data-id="${esc(i.id)}" data-from="${esc(s.id)}">Save</button>`}</div>`
    },
    ask(b, p) {
      const d = left(b), all = d ? Object.values(d.votes).flat().length : 0, show = d && (d.mine || p.id === me().id)
      return `<div class="sp-opts">${(b.options || []).map(a => { const who = d?.votes[a.id] || []; return `<div class="sp-opt"><button data-sp="vote" data-id="${esc(a.id)}" aria-pressed="${d?.mine === a.id}" ${may() ? '' : 'disabled'} style="--p:${show && all ? Math.round(who.length / all * 100) : 0}%"><span>${esc(a.text)}</span></button>${show && who.length ? `<div class="sp-faces">${who.slice(0, 6).map(x => face(x)).join('')}${who.length > 6 ? `<small>and ${who.length - 6} more</small>` : ''}</div>` : ''}</div>` }).join('')}</div>${no() || (show ? '' : '<small>Pick one to see who picked what.</small>')}`
    },
    questions(b, p) {
      const d = left(b), mine = p.id === me().id, list = d?.list || []
      const form = mine ? '' : may() ? `<form class="sp-row" data-sp-form="question"><input data-draft="q:${esc(b.id)}" maxlength="300" placeholder="Your question" aria-label="Your question for ${esc(first(p))}" autocomplete="off"><button class="sp-main">Ask</button></form>` : no()
      return form + (list.length ? list.map(x => `<article class="sp-qa"><div class="sp-row">${face(x.by)}<p class="sp-grow">${esc(x.text)}</p></div>${x.answer ? `<div class="sp-row">${face(p.id)}<p class="sp-grow">${esc(x.answer)}</p></div>` : mine ? `<form class="sp-row" data-sp-form="answer" data-id="${esc(x.id)}"><input data-draft="a:${esc(x.id)}" maxlength="600" placeholder="Your answer" aria-label="Your answer" autocomplete="off"><button class="sp-main">Answer</button></form>` : `<small>Only you and ${esc(first(p))} see this until it’s answered.</small>`}<div class="sp-tools">${tools(x, p.id)}</div></article>`).join('') : `<small>${mine ? 'Nobody has asked yet.' : 'No answers here yet.'}</small>`)
    },
    swap(b, p) {
      const d = left(b), mine = p.id === me().id, list = (d?.list || []).filter(x => thing(x.thing)), open = giving === b.id, own = open ? thingsOf(me().id) : []
      if (open) return own.length ? `<div class="sp-pick">${own.slice(0, 60).map(id => `<button data-sp="gift" data-id="${esc(id)}" aria-pressed="${gift === id}" aria-label="${esc(title(id))}">${small(thing(id))}</button>`).join('')}</div><form class="sp-row" data-sp-form="gift"><input data-draft="g:${esc(b.id)}" maxlength="140" placeholder="Why this one?" aria-label="Why this one?" autocomplete="off"><button class="sp-main" ${gift ? '' : 'disabled'}>Give</button><button type="button" data-sp="nogift">Cancel</button></form>`
        : '<p>You need something on a board of your own first.</p><div class="sp-row"><button class="sp-main" data-sh="add">Add to a board</button><button data-sp="nogift">Cancel</button></div>'
      return `${mine ? '' : may() ? `<div class="sp-row"><button class="sp-main" data-sp="give">Pick something of yours</button></div>` : no()}${list.length ? `<div class="sp-gifts">${list.map(x => `<article><button class="sp-thing" data-thing="${esc(x.thing)}">${small(thing(x.thing))}</button><div class="sp-row">${face(x.by)}<p class="sp-grow">${esc(x.text || title(x.thing))}</p></div><div class="sp-tools">${tools(x, p.id)}</div></article>`).join('')}</div>` : `<small>${mine ? 'Nobody has given you anything yet.' : 'Nothing here yet.'}</small>`}`
    },
    wall(b, p) {
      const d = left(b), mine = p.id === me().id, on = drawing === b.id, list = d?.list || [], who = [...new Set(list.map(x => x.by))]
      const inks = ['#111111', '#ffffff', '#d0312d', '#e8902c', '#f2cf3b', '#2f7d4f', '#2d63c8', '#8b4fb3']
      return `<div class="sp-sheet">${d?.src ? `<img src="${esc(d.src)}" alt="Drawings by ${esc(who.map(nameOf).join(', '))}">` : on ? '' : '<small>Nothing on it yet.</small>'}${on ? '<canvas id="spSheet" width="1000" height="625" aria-label="Draw here"></canvas>' : ''}</div>`
        + (on ? `<div class="sp-row">${inks.map(c => `<button class="sp-ink" data-sp="ink" data-c="${c}" style="--c:${c}" aria-label="Colour ${c}" aria-pressed="${pen.c === c}"></button>`).join('')}<input type="range" id="spNib" min="3" max="50" value="${pen.w}" aria-label="Pen size"></div><div class="sp-row"><button class="sp-main" data-sp="leave">Leave it there</button><button data-sp="unline">Undo</button><button data-sp="nodraw">Cancel</button></div>`
          : `<div class="sp-row">${mine ? '' : may() ? '<button class="sp-main" data-sp="draw">Draw</button>' : no()}<span class="sp-faces sp-grow">${who.slice(0, 8).map(x => face(x)).join('')}</span>${list.length ? `<button class="sp-link" data-sp="marks" aria-expanded="${marks === b.id}">${mine ? 'Who drew what' : 'Your drawings, or report one'}</button>` : ''}</div>${marks === b.id ? `<ul class="sp-marks">${list.map(x => `<li>${face(x.by)}<span class="sp-grow">${esc(nameOf(x.by))}, ${new Date(x.t).toLocaleDateString([], { day: 'numeric', month: 'short' })}</span>${tools(x, p.id)}</li>`).join('')}</ul>${mine ? '<button class="sp-link" data-sp="wipe">Wipe the whole wall</button>' : ''}` : ''}`)
    },
    same(b, p) {
      if (p.id === me().id) return '<small>Each visitor sees their own here: what is on both your boards, where you both are, and why you were shown to each other.</small>'
      const mine = new Set(thingsOf(me().id)), both = thingsOf(p.id).filter(id => mine.has(id)).slice(0, 8), rooms = groups.filter(g => state.joined.includes(g.id) && (p.communityIds || []).includes(g.id)).slice(0, 4), into = (p.interests || []).filter(x => (state.profile.interests || []).some(y => y.toLowerCase() === x.toLowerCase())).slice(0, 6)
      const why = (K.recs?.people?.[p.id]?.why || []).filter(w => /^You both/.test(w)).slice(0, 3)
      const out = (both.length ? `<div class="sp-pick">${both.map(id => `<button data-thing="${esc(id)}" aria-label="${esc(title(id))}">${small(thing(id))}</button>`).join('')}</div><small>On both your boards</small>` : '') + why.map(w => `<p>${esc(w)}</p>`).join('') + (into.length ? `<p>You’re both into ${esc(into.join(', '))}</p>` : '') + rooms.map(g => `<div class="sp-row"><span class="sp-grow">You’re both in ${esc(g.name)}</span><button data-community="${esc(g.id)}">Open</button></div>`).join('')
      return (out || `<p>Nothing that shows yet. Save something from ${esc(first(p))}’s boards and it will be here.</p>`) + `<div class="sp-row"><button class="sp-main" data-action="message-person" data-id="${esc(p.id)}">Message</button></div>`
    },
  }
  const inner = (b, p) => { const h = DRAW[b.k](b, p); return h && (heading(b, p) ? `<h3>${esc(heading(b, p))}</h3>` : '') + h }
  const html = (b, p) => { const h = inner(b, p); blocks[b.id] = b; return h ? `<div class="sp sp-${b.k}" data-block="${esc(b.id)}">${h}</div>` : '' }
  let blocks = {}

  // ---------- drawing again without losing anything ----------
  const person = () => { const id = uid(); return id === me().id ? { ...me() } : personById(id) }
  const hold = () => { const a = document.activeElement, k = a?.dataset?.draft, box = a?.closest?.('.sp'), f = k ? null : a?.dataset?.sp && box && { b: box.dataset.block, s: ['sp', 'id', 'by', 'c'].filter(x => a.dataset[x]).map(x => `[data-${x}="${CSS.escape(a.dataset[x])}"]`).join('') }, pos = k && [a.selectionStart, a.selectionEnd]; return () => { const n = k ? document.querySelector(`[data-draft="${CSS.escape(k)}"]`) : f && document.querySelector(`.sp[data-block="${CSS.escape(f.b)}"] ${f.s}`); if (n && n !== document.activeElement) { n.focus({ preventScroll: true }); if (pos) n.setSelectionRange(...pos) } } }
  const fill = () => { for (const i of document.querySelectorAll('.sp [data-draft]')) if (draft[i.dataset.draft] && i.value !== draft[i.dataset.draft]) i.value = draft[i.dataset.draft]; P.paint(); lay() }
  function repaint(only) { const p = person(), back = hold(); if (!p) return; for (const el of document.querySelectorAll('.op .sp')) { const b = blocks[el.dataset.block]; if (!b || (only && b.id !== only)) continue; const y = el.scrollTop, h = inner(b, p); if (el.dataset.was !== h) { el.innerHTML = h; el.dataset.was = h } el.scrollTop = y } fill(); back() }
  const P = window.HSPen({ id: 'spSheet', pen: () => pen, base: x => { for (const s of strokes) window.HSPen.line(x, s) }, done: s => strokes.push(s) })

  // ---------- the player ----------
  let tv = ''
  function lay() {
    const p = $('#spPlayer'); if (!p) return; const box = [...document.querySelectorAll('.op-front .sp-tv')].find(x => x.dataset.b === tv); if (!box) return void p.remove()
    const r = box.getBoundingClientRect(); Object.assign(p.style, { left: r.left + scrollX + 'px', top: r.top + scrollY + 'px', width: r.width + 'px', height: r.height + 'px' })
  }
  function start(b, id) {
    at[b] = id; tv = b; repaint(b); $('#spPlayer')?.remove(); const box = document.createElement('div'); box.id = 'spPlayer'
    box.innerHTML = `<iframe title="${esc(title(id))}" src="${YT}/embed/${esc(yt(thing(id)))}?autoplay=1&rel=0&origin=${encodeURIComponent(location.origin)}" referrerpolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>`; document.body.append(box); lay()
  }
  addEventListener('resize', lay); if (window.ResizeObserver) new ResizeObserver(lay).observe($('#view')); document.addEventListener('load', lay, true)
  let was = ''
  const _render = window.render
  window.render = function () {
    const id = uid(), back = hold(); if (id !== was) { was = id; strokes = []; drawing = giving = gift = marks = ''; blocks = {}; for (const k of [draft, at]) for (const x in k) delete k[x]; if (data?.owner !== id) data = null; $('#spPlayer')?.remove(); if (id) load(id) }
    _render.apply(this, arguments); fill(); back()
  }
  addEventListener('hs-ws', e => { const m = e.detail, id = uid(); if (id && ((m.type === 'space-changed' && m.id === id) || m.type === 'open' || m.type === 'changed')) { clearTimeout(timer); timer = setTimeout(() => load(), 200) } })

  // ---------- clicks and forms ----------
  const send = (b, body) => K.api('POST', `/api/people/${encodeURIComponent(uid())}/space/${b}`, body)
  document.addEventListener('input', e => { const k = e.target.dataset?.draft; if (k) draft[k] = e.target.value; if (e.target.id === 'spNib') pen.w = Number(e.target.value) })
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-sp]'), b = t?.closest('.sp')?.dataset.block; if (!b) return
    e.preventDefault(); e.stopPropagation(); const d = t.dataset, a = d.sp
    if (a === 'tv') start(b, d.id)
    else if (a === 'flick') { const n = blocks[b], c = board(n.ref).items.filter(i => photo(thing(i.id))).length; at[b] = ((at[b] || 0) + Number(d.by) + c) % c; repaint(b) }
    else if (a === 'vote') act(async () => { await send(b, { option: d.id }); await load() })
    else if (a === 'give') { giving = b; gift = ''; repaint(b) }
    else if (a === 'gift') { gift = d.id; repaint(b) }
    else if (a === 'nogift') { giving = gift = ''; repaint(b) }
    else if (a === 'draw') { drawing = b; strokes = []; repaint(b) }
    else if (a === 'nodraw') { drawing = ''; strokes = []; repaint(b) }
    else if (a === 'ink') { pen.c = d.c; repaint(b) }
    else if (a === 'unline') { strokes.pop(); P.paint() }
    else if (a === 'leave') act(async () => { if (!strokes.length) return toast('Draw something first.'); t.disabled = true; try { await send(b, { strokes: strokes.map(({ c, w, p }) => ({ c, w, p })) }); drawing = ''; strokes = []; await load() } finally { t.disabled = false } })
    else if (a === 'marks') { marks = marks === b ? '' : b; repaint(b) }
    else if (a === 'wipe') { if (confirm('Wipe everything off this wall? It can’t be brought back.')) act(async () => { await K.api('DELETE', `/api/me/space/${b}/marks`); marks = ''; await load() }) }
    else if (a === 'down') { if (confirm('Take this down? It can’t be brought back.')) act(async () => { await K.api('DELETE', '/api/space/' + d.id); await load() }) }
    else if (a === 'report') { window.__report = { type: 'space-bit', id: d.id }; go('report') }
  }, true)
  document.addEventListener('submit', e => {
    const f = e.target, kind = f.dataset?.spForm; if (!kind) return; e.preventDefault(); e.stopPropagation()
    const b = f.closest('.sp').dataset.block, i = f.querySelector('[data-draft]'), v = i.value.trim(), btn = f.querySelector('.sp-main'); if (btn.disabled) return; btn.disabled = true
    act(async () => { try {
      if (kind === 'question') await send(b, { text: v }); else if (kind === 'answer') await K.api('PATCH', '/api/space/' + f.dataset.id, { answer: v }); else { await send(b, { thing: gift, text: v }); giving = gift = '' }
      delete draft[i.dataset.draft]; i.value = ''; await load(); repaint(b)
    } finally { btn.disabled = false } })
  }, true)

  window.HSSpace = { KINDS, LABEL, NOTE, SIZE, html, videosOf, boardsOf: id => boardsOf(id).filter(s => s.items.some(i => photo(thing(i.id)))), title, count: id => { const d = data?.owner === me().id && data.blocks[id]; return d ? d.list ? d.list.length : Object.values(d.votes).flat().length : 0 } }
})()

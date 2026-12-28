// hellosame v22 page layer: "dusk". Loaded after hs3.js. Styles: public/dusk.css.
//   1. Home opens on ONE real thing somebody put up, with the people who are into it beside it. Nothing is asked of you.
//   2. A post page is the same shape, one layer deeper: the thing, the talk under it, its people alongside.
//   3. The trail: the things and people you came through, so you can always step back. In memory only, never sent anywhere.
//   4. Setup is a small card you can ignore, not a wall.
// CLUE: no scores are computed here; order comes from the server (K.recs). Clicks reuse data-post / data-person / data-live.
;(function () {
  'use strict'
  const U = window.HSU
  const { me, img, personById, recOf, whyLine, placeChips, ICON, L, plural } = U
  const $ = s => document.querySelector(s)
  const lc = s => String(s || '').toLowerCase().trim()
  const title = p => (window.hsRealTitle ? window.hsRealTitle(p) : p.title) || ''
  const nameOf = p => p.authorName || personById(p.author)?.name || (p.author === me().id ? me().name : p.author)
  const label = p => title(p) || String(p.body || '').slice(0, 48) || 'A post'
  const hue = p => K.hue(String(p.id))
  const postOf = id => basePosts.find(p => p.id === id)

  // ---------- the thing itself, large ----------
  function art(p, open) {
    const wrap = inner => open ? `<button class="dk-art" data-post="${esc(p.id)}" aria-label="Open ${esc(label(p))}">${inner}</button>` : `<div class="dk-art">${inner}</div>`
    if (p.mediaData && p.kind === 'video') return `<div class="dk-art"><video src="${esc(p.mediaData)}" controls playsinline preload="metadata"></video></div>`
    if (p.mediaData) return wrap(`<img src="${esc(p.mediaData)}" alt="${esc(title(p))}">`)
    return wrap(`<span class="dk-page" style="--h:${hue(p)}">${title(p) ? `<b>${esc(title(p))}</b>` : ''}<span>${esc(p.body)}</span></span>`)
  }
  const host = u => { try { return new URL(u).hostname.replace(/^www\./, '') } catch { return u } }
  const words = (p, h) => `${p.mediaData && title(p) ? `<${h} class="dk-title">${esc(title(p))}</${h}>` : ''}${p.mediaData && p.body ? `<p class="dk-body">${esc(p.body)}</p>` : ''}
    ${p.link ? `<a class="dk-link" href="${esc(p.link)}" target="_blank" rel="noopener noreferrer">${esc(host(p.link))} ↗</a>` : ''}`
  const by = p => `<button class="dk-by" data-person="${esc(p.author)}"><img src="${img('avatar:' + p.author, nameOf(p))}" alt=""><span><b>${esc(nameOf(p))}</b><small>put this up ${esc(p.time)}</small></span></button>`

  // ---------- who else is into it ----------
  const personRow = (q, why) => `<button class="hs-pp" data-person="${esc(q.id)}"><img src="${img('avatar:' + q.id, q.name)}" alt=""><span><b>${esc(q.name)}</b><small>${esc(why)}</small></span></button>`
  function into(p) {
    const topics = new Set((p.interests || []).map(lc))
    return people.filter(q => q.id !== me().id && q.id !== p.author && !(recOf('people', q.id) || {}).hidden && (q.interests || []).some(i => topics.has(lc(i))))
      .sort((a, b) => ((recOf('people', a.id) || {}).rank ?? 1e6) - ((recOf('people', b.id) || {}).rank ?? 1e6)).slice(0, 5)
      .map(q => personRow(q, (q.interests || []).filter(i => topics.has(lc(i))).slice(0, 2).join(' · ')))
  }
  async function byMeaning(p) { // better answers from the on-server meaning model, when it is ready
    const box = $('#dkInto'); if (!box || box.dataset.id !== p.id) return
    let r = window.hsNearCache && window.hsNearCache.get(p.id)
    if (!r) { try { r = await K.api('GET', '/api/meaning/near?kind=post&id=' + encodeURIComponent(p.id)) } catch { return } if (r.ready && window.hsNearCache) { window.hsNearCache.set(p.id, r); setTimeout(() => window.hsNearCache.delete(p.id), 15e3) } }
    const now = $('#dkInto'); if (!r.ready || !now || now.dataset.id !== p.id) return
    const rows = (r.people || []).map(x => [personById(x.id), x]).filter(([q]) => q && q.id !== p.author).slice(0, 5).map(([q, x]) => personRow(q, x.why || (q.interests || []).slice(0, 2).join(' · ')))
    if (rows.length) now.innerHTML = rows.join('')
  }

  // ---------- 1. Home ----------
  let stageId = null
  function wall() { // other people's things first, best match first; your own only when there is nothing else
    const s = p => (recOf('posts', p.id) || { s: -99 }).s
    const ok = basePosts.filter(p => window.hsPlaceOk(p.author)), others = ok.filter(p => !p.own).sort((a, b) => s(b) - s(a))
    return others.length ? others : ok
  }
  function stage(list) {
    if (!list.length) return `<section class="dk-stage dk-bare"><div class="dk-page dk-first"><b>Nothing is up here yet.</b><span>Put up a photo, a song, a page you love. The next person who walks in sees it first.</span><button class="button primary" data-go="create-post">Put something up</button></div></section>`
    let p = list.find(x => x.id === stageId); if (!p) { p = list[0]; stageId = p.id }
    const rows = into(p), topic = (p.interests || []).slice(0, 3)
    return `<section class="dk-stage" aria-label="Something somebody put up">
      <div class="dk-main">${art(p, true)}<div class="dk-under"><div>${words(p, 'h1')}${state.settings.showMatchReasons !== false ? whyLine(recOf('posts', p.id)) : ''}</div></div></div>
      <aside class="dk-rail">${by(p)}
        <h2>Also into this</h2><div id="dkInto" data-id="${esc(p.id)}">${rows.join('') || '<p class="dk-quiet">Nobody else yet. You might be the first.</p>'}</div>
        <div class="dk-do"><button class="button primary" data-post="${esc(p.id)}">Step in</button>${list.length > 1 ? '<button class="button" data-hs4="another">Something else</button>' : ''}</div>
        ${topic.length && !p.own && K.liveOn ? `<button class="hs-textlink" data-hs3="room-about" data-topic="${esc(topic.join(', '))}" data-name="${esc('Talking about ' + label(p).slice(0, 60))}">Open a room about this</button>` : ''}</aside></section>`
  }
  const setupCard = () => state.profile && state.profile.onboarded === false && me().ageBand !== 'unknown'
    ? `<div class="dk-setup"><p><b>Look around first.</b> When you feel like it, add a thing you like and a photo so people can find you.</p><div><button class="button" data-hs4="setup">Add a bit about me</button><button class="hs-textlink" data-hs4="setup-no">No thanks</button></div></div>` : ''
  window.homePage = function () {
    const S = L(), adult = me().ageBand === 'adult', live = (S.people || []).length, list = wall()
    const acts = !adult || !K.liveOn ? '' : S.live ? `<button class="button primary" data-live="dock">You're live${S.queue.length ? ` · ${plural(S.queue.length, 'request', 'requests')}` : ''}</button><button class="button" data-live="stop">Stop</button>`
      : '<button class="button primary" data-live="random">Talk to someone</button><button class="button" data-live="studio">Go live</button>'
    const occ = r => Number(String(r.occupancy || 0).match(/^\s*(\d+)/)?.[1] || 0), rs = r => (recOf('rooms', r.id) || { s: 0 }).s
    const size = homeRoomFilter === 'small' ? r => r.capacity >= 3 && r.capacity <= 6 : homeRoomFilter === 'large' ? r => r.capacity >= 7 : () => true
    const rooms = openRooms.filter(size).filter(r => window.hsPlaceOk(r.hostId)).sort((a, b) => rs(b) - rs(a) || occ(b) - occ(a))
    const where = window.hsPlaceLabel(), inWhere = where ? ` <small class="hs-in">in ${esc(where)}</small>` : ''
    const grid = adult && homeRoomFilter !== 'one' ? '' : window.liveGrid ? window.liveGrid() : ''
    const tile = grid.includes('data-live="random"') // the grid already offers Talk to someone: never show it twice
    const quiet = tile && !live
    const top = stage(list) // sets stageId before "rest" is drawn
    const wander = list.filter(p => p.id !== stageId).slice(0, 12)
    return `<section class="page active dk-home">${top}${setupCard()}
      ${!K.liveOn ? '' : `<section class="hs-section">${quiet ? '' : `<div class="hs-section-head hs-homebar"><h2>${S.live ? 'You are live' : !S.connected ? 'Connecting' : live && adult ? 'Here right now' : adult ? 'Quiet right now' : 'Meet people'}${inWhere}</h2><div class="hs-homebar-r">${tile ? '' : acts}</div></div>`}
        ${quiet && !openRooms.length ? '' : `<div class="dk-where">${placeChips().replace('<span class="hs-chipsep"></span>', '')}<button class="chip" data-action="open-filters">Filters${homeFilter !== 'for-you' || homeRoomFilter !== 'one' ? ' (on)' : ''}</button></div>`}
        ${grid}</section>
      <section class="hs-section"><div class="hs-section-head"><h2>Rooms with the door open${inWhere}</h2><button class="button" data-go="create-room">Start a room</button></div>
        ${rooms.length ? `<div class="hs-rgrid">${rooms.map(window.roomCard).join('')}</div>` : `<p class="dk-quiet">No rooms open${where ? ' in ' + esc(where) : ''}. Start one and you're the host straight away.</p>`}</section>`}
      ${wander.length ? `<section class="hs-section"><div class="hs-section-head"><h2>Keep wandering</h2><button class="hs-textlink" data-go="explore">Everything people have put up</button></div><div class="hs-masonry">${wander.map(window.hsPostCard).join('')}</div></section>` : ''}
    </section>${footer()}`
  }

  // ---------- 2. a post, one layer deeper ----------
  window.postPage = function () {
    const p = postOf(params.id)
    if (!p) return `<div class="page active"><div class="hs-empty"><strong>This isn't here any more</strong>It may have been deleted.</div></div>${footer()}`
    currentPost = p
    const liked = state.likes.includes(p.id), saved = state.saved.includes(p.id), n = p.likes + (liked ? 1 : 0)
    const comments = [...(seededComments[p.id] || []), ...(state.comments[p.id] || [])]
    const one = (c, i) => { const replies = [...(seededReplies[p.id]?.[i] || []), ...(state.replies[p.id]?.[i] || [])]
      return `<div class="comment-item"><div class="comment-author"><img src="${K.iniImg(c[0])}" alt=""><strong>${esc(c[0])}</strong></div><p>${esc(c[1])}</p><button class="comment-reply" data-reply-toggle="${i}">Reply</button>
        <div class="reply-list">${replies.map(r => `<div class="reply-item"><strong>${esc(r[0])}</strong><p>${esc(r[1])}</p></div>`).join('')}</div>
        <div class="reply-box" id="replyBox-${i}" hidden><form data-reply-form data-index="${i}" data-post="${esc(p.id)}"><input name="replyText" placeholder="Write a reply…" aria-label="Reply" required><button>Reply</button></form></div></div>` }
    return `<div class="page active dk-post"><div class="dk-stage"><main class="dk-main">${art(p, false)}
        <div class="dk-under"><div>${words(p, 'h1')}</div><div class="post-actions"><button class="${liked ? 'selected' : ''}" data-like="${esc(p.id)}" aria-label="Like" aria-pressed="${liked}">${ICON('heart')}${n || ''}</button><button class="${saved ? 'selected' : ''}" data-save="${esc(p.id)}">${ICON('bookmark')}${saved ? 'Saved' : 'Save'}</button><button data-share="${esc(p.id)}">${ICON('share')}Share</button></div></div>
        <h2 class="dk-talk">${comments.length ? 'What people said' : 'Say the first thing'}</h2>
        <form id="commentForm" class="chat-compose"><input id="commentInput" placeholder="What does it make you think of?" aria-label="Write a comment"><button>Comment</button></form><div id="commentList">${comments.map(one).join('')}</div></main>
      <aside class="dk-rail info-panel">${by(p)}<button class="hs-textlink dk-report" data-action="report-post" data-id="${esc(p.id)}">Report post</button></aside></div></div>${footer()}`
  }

  // ---------- 3. the trail ----------
  let trail = []
  function step() {
    if (route === 'home') { trail = []; return }
    const at = route === 'post-detail' ? postOf(params.id) && { k: 'post', id: params.id, t: label(postOf(params.id)) }
      : route === 'person-detail' ? personById(params.id) && { k: 'person', id: params.id, t: personById(params.id).name }
      : route === 'room-detail' ? openRooms.find(r => r.id === params.id) && { k: 'room', id: params.id, t: openRooms.find(r => r.id === params.id).name } : null
    if (!at) return
    const i = trail.findIndex(x => x.k === at.k && x.id === at.id)
    trail = i >= 0 ? trail.slice(0, i + 1) : [...trail, at].slice(-5)
    trail[trail.length - 1].t = at.t
    $('#view .breadcrumb')?.remove()
    $('#view').insertAdjacentHTML('afterbegin', `<nav class="dk-trail" aria-label="How you got here"><button data-go="home">Home</button>${trail.map((x, j) => j === trail.length - 1 ? `<span aria-current="page">${esc(x.t)}</span>` : `<button data-${x.k}="${esc(x.id)}">${esc(x.t)}</button>`).join('')}</nav>`)
  }

  // the filter drawer came with a preset interest list (and "Music" ticked). People are matched by meaning, never by a list.
  document.querySelector('input[name=filter-interest]')?.closest('.setting-block')?.remove()

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-hs4]'); if (!b) return
    const a = b.dataset.hs4
    if (a === 'another') { const l = wall(), i = l.findIndex(p => p.id === stageId); stageId = l[(i + 1) % l.length].id; render(); window.scrollTo(0, 0); $('[data-hs4="another"]')?.focus({ preventScroll: true }) }
    if (a === 'setup') window.hsOnboard()
    if (a === 'setup-no') K.api('POST', '/api/me/onboarded').then(() => K.refresh()).catch(() => toast('Could not save that. Try again.'))
  })

  const _render = window.render
  window.render = function () {
    _render.apply(this, arguments)
    try { step(); if (route === 'home') { const p = postOf(stageId); if (p) byMeaning(p) } } catch (e) { console.error('hs4', e) }
  }
  if (K.ready) render()
})()

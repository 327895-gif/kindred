// hellosame v22 page layer: "dusk". Loaded after hs3.js. Styles: public/dusk.css.
//   1. A post page: the thing, large, the talk under it, its people alongside. (Home is in public/hs.js.)
//   2. The trail: the things and people you came through, so you can always step back. In memory only, never sent anywhere.
//   3. Setup is a small card at the end of Home that you can ignore, not a wall.
// CLUE: no scores are computed here; order comes from the server (K.recs). Clicks reuse data-post / data-person / data-live.
;(function () {
  'use strict'
  const U = window.HSU
  const { me, img, personById, ICON } = U
  const $ = s => document.querySelector(s)
  const title = p => (window.hsRealTitle ? window.hsRealTitle(p) : p.title) || ''
  const nameOf = p => p.authorName || personById(p.author)?.name || (p.author === me().id ? me().name : p.author)
  const label = p => title(p) || String(p.body || '').slice(0, 48) || 'A post'
  const hue = p => K.hue(String(p.id))
  const postOf = id => basePosts.find(p => p.id === id)

  // ---------- the thing itself, large ----------
  function art(p) {
    const wrap = inner => `<div class="dk-art">${inner}</div>`
    if (p.mediaData && p.kind === 'video') return `<div class="dk-art"><video src="${esc(p.mediaData)}" controls playsinline preload="metadata"></video></div>`
    if (p.mediaData) return wrap(`<img src="${esc(p.mediaData)}" alt="${esc(title(p))}">`)
    return wrap(`<span class="dk-page" style="--h:${hue(p)}">${title(p) ? `<b>${esc(title(p))}</b>` : ''}<span>${esc(p.body)}</span></span>`)
  }
  const host = u => { try { return new URL(u).hostname.replace(/^www\./, '') } catch { return u } }
  const words = (p, h) => `${p.mediaData && title(p) ? `<${h} class="dk-title">${esc(title(p))}</${h}>` : ''}${p.mediaData && p.body ? `<p class="dk-body">${esc(p.body)}</p>` : ''}
    ${p.link ? `<a class="dk-link" href="${esc(p.link)}" target="_blank" rel="noopener noreferrer">${esc(host(p.link))} ↗</a>` : ''}`
  const by = p => `<button class="dk-by" data-person="${esc(p.author)}"><img src="${img('avatar:' + p.author, nameOf(p))}" alt=""><span><b>${esc(nameOf(p))}</b><small>put this up ${esc(p.time)}</small></span></button>`

  // ---------- 1. a post ----------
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
    return `<div class="page active dk-post"><div class="dk-stage"><main class="dk-main">${art(p)}
        <div class="dk-under"><div>${words(p, 'h1')}</div><div class="post-actions"><button class="${liked ? 'selected' : ''}" data-like="${esc(p.id)}" aria-label="Like" aria-pressed="${liked}">${ICON('heart')}${n || ''}</button>${saved ? `<button class="selected" data-save="${esc(p.id)}">${ICON('bookmark')}Saved</button>` : ''}<button data-r3="save" data-id="${esc(p.id)}" aria-haspopup="menu">${ICON('plus')}Save to a board</button><button data-share="${esc(p.id)}">${ICON('share')}Share</button></div></div>
        <h2 class="dk-talk">${comments.length ? 'What people said' : 'Say the first thing'}</h2>
        <form id="commentForm" class="chat-compose"><input id="commentInput" placeholder="What does it make you think of?" aria-label="Write a comment"><button>Comment</button></form><div id="commentList">${comments.map(one).join('')}</div></main>
      <aside class="dk-rail info-panel">${by(p)}<button class="hs-textlink dk-report" data-action="report-post" data-id="${esc(p.id)}">Report post</button></aside></div></div>${footer()}`
  }

  // ---------- 2. the trail ----------
  let trail = []
  function step() {
    if (route === 'home') { trail = []; return }
    const at = route === 'post-detail' ? postOf(params.id) && { k: 'post', id: params.id, t: label(postOf(params.id)) }
      : route === 'person-detail' ? personById(params.id) && { k: 'person', id: params.id, t: personById(params.id).name }
      : route === 'shelf' ? window.hsShelfName(params.id) && { k: 'shelf', id: params.id, t: window.hsShelfName(params.id) }
      : route === 'thing' ? window.hsThingName(params.id) && { k: 'thing', id: params.id, t: window.hsThingName(params.id) }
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

  const _render = window.render
  window.render = function () {
    _render.apply(this, arguments)
    try { step() } catch (e) { console.error('hs4', e) }
  }
  if (K.ready) render()
})()

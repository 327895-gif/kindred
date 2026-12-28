// hellosame shell (2026-12-28, docs/CONCEPT.md "Hierarchy"): the frame around every page. Loaded last. Styles: public/shell.css.
//   1. Five places across the top (thumb height on a phone). Your own things sit behind your face. No sidebar.
//   2. A person's page takes the colour THEY chose, everywhere. Nothing else changes the site's colour.
//   3. Communities are signs with faces under them, never a cover box and a member count.
// CLUE: the old sidebar element is reused as the menu behind your face, so every data-go and #sidebarCommunities keeps working.
;(function () {
  'use strict'
  const U = window.HSU, { me, img, personById } = U, root = document.documentElement, $ = s => document.querySelector(s)
  // ---------- 1. the frame ----------
  const side = $('#sidebar'), places = side.querySelector('.nav-group'), brand = $('.brand-zone'), face = $('#headerAvatar').closest('button')
  const nav = document.createElement('nav'); nav.className = 'places'; nav.setAttribute('aria-label', 'Places'); nav.append(...places.children); places.remove()
  nav.querySelectorAll('button').forEach(b => b.setAttribute('aria-label', b.textContent.trim())) // the words are hidden on narrow screens
  brand.after(nav); side.classList.add('you-menu'); side.setAttribute('aria-label', 'Your things')
  face.removeAttribute('data-go'); face.dataset.youMenu = ''; face.setAttribute('aria-label', 'Your things'); face.setAttribute('aria-expanded', 'false')
  const menu = on => { side.classList.toggle('open', on); face.setAttribute('aria-expanded', String(on)) }
  document.addEventListener('click', e => { if (e.target.closest('[data-you-menu]')) { e.stopPropagation(); menu(!side.classList.contains('open')) } else menu(false) }, true)
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && side.classList.contains('open')) { menu(false); face.focus() } })
  const find = $('.searchbar input'); if (find) { find.setAttribute('aria-label', find.placeholder); find.placeholder = 'Search' }
  // Go live is one press from anywhere, for adults, while live is on. Home has its own.
  const go1 = document.createElement('button'); go1.className = 'button go-live'; go1.textContent = 'Go live'
  function frame() {
    const can = K.liveOn && me()?.ageBand === 'adult' && !window.HSU.L().live && route !== 'home'
    if (can && !go1.isConnected) { go1.dataset.live = 'studio'; $('.header-actions').prepend(go1) } else if (!can) go1.remove()
    root.dataset.page = route
    document.querySelectorAll('.side-community[data-community]').forEach(b => b.style.setProperty('--h', hue(b.dataset.community))) // the same colour as its sign
    const p = route === 'person-detail' ? personById(params.id) : route === 'profile' ? me() : null, c = p && /^#[0-9a-f]{6}$/i.test(p.accent || '') ? p.accent : ''
    // no cover chosen: leave it out and let the name stand on their colour, instead of a made-up gradient
    const pg = p && document.querySelector('.hs-profile'); if (pg) pg.toggleAttribute('data-plain', !p.bannerUrl && !['color', 'gradient'].includes(p.bannerStyle?.type))
    root.toggleAttribute('data-tint', !!c); c ? root.style.setProperty('--tint', c) : root.style.removeProperty('--tint')
  }

  // ---------- 3. communities ----------
  const hue = id => { const h = K.hue(id) % 270; return h < 185 ? h : h + 90 } // any colour but blue
  const here = c => [...(state.joined.includes(c.id) ? [me()] : []), ...people.filter(p => p.id !== me().id && (p.communityIds || []).includes(c.id))]
  const list = n => n.length < 2 ? n.join('') : n.slice(0, -1).join(', ') + ' and ' + n.at(-1)
  function faces(c, max = 5) {
    const ps = here(c).slice(0, max); if (!ps.length) return ''
    const names = ps.slice(0, 3).map(p => p.id === me().id ? 'you' : p.name); if (names[0] === 'you') names.push(names.shift())
    return `<div class="cm-who">${ps.map(p => `<button data-person="${esc(p.id)}" title="${esc(p.name)}"><img src="${img('avatar:' + p.id, p.name)}" alt="${esc(p.name)}"></button>`).join('')}<span>${esc((here(c).length > 3 ? names.join(', ') + ' and others' : list(names)).replace(/^you/, 'You'))}</span></div>`
  }
  const joinBtn = c => state.joined.includes(c.id) ? '' : `<button class="button" data-join="${esc(c.id)}">${c.pending ? 'Asked to join' : 'Join'}</button>`
  // a sign shows what people really put inside: their newest photos, or their newest words. Nothing there yet = just the name. (Idea: Neocities, where every site is a picture of itself.)
  const inside = c => {
    const ps = basePosts.filter(p => p.community === c.id), pics = ps.filter(p => p.mediaData && p.kind !== 'video').slice(0, 3)
    if (pics.length) return `<span class="cm-in" data-n="${pics.length}">${pics.map(p => `<img src="${esc(p.mediaData)}" alt="" loading="lazy">`).join('')}</span>`
    const said = ps.map(p => p.title || p.body).filter(Boolean).slice(0, 2)
    return said.length ? `<span class="cm-said">${said.map(t => `<i>${esc(String(t).slice(0, 70))}</i>`).join('')}</span>` : ''
  }
  window.communityCard = c => `<article class="community-card cm-card" style="--h:${hue(c.id)}"><button class="cm-sign" data-community="${esc(c.id)}">${inside(c)}<h3>${esc(c.name)}</h3><p>${esc(c.description)}</p></button><div class="cm-foot">${faces(c)}${joinBtn(c)}</div></article>`
  const byName = n => { const m = people.filter(p => p.name === n); return n === me().name && !m.length ? me() : m.length === 1 ? m[0] : null } // two people with one name: show the initial, never the wrong face
  const line = m => { const p = byName(m[0]); return `<div class="chat-line"><img src="${p ? img('avatar:' + p.id, p.name) : K.iniImg(m[0])}" alt=""><div><strong class="cm-name">${esc(m[0])}</strong><div class="chat-bubble">${esc(m[1])}</div></div></div>` }
  window.communityPage = function () {
    const c = groups.find(x => x.id === params.id); if (!c) return `<div class="page active"><div class="hs-empty" style="margin-top:30px"><strong>This community isn’t here</strong>It may be private, or gone.<br><br><button class="button" data-go="communities">All communities</button></div></div>${footer()}`
    currentCommunity = c; const joined = state.joined.includes(c.id), tab = params.tab || 'posts', posts = basePosts.filter(x => x.community === c.id)
    const body = tab === 'chat' ? `<section class="chat-main cm-chat"><div class="chat-scroll" id="communityThread">${(state.communityMessages[c.id] || []).map(line).join('') || '<p class="hs-desc">Nobody has said anything yet.</p>'}</div>${joined ? '<form class="chat-compose" id="communityChatForm"><input id="communityChatInput" placeholder="Say something to everyone here" aria-label="Say something to everyone here"><button>Send</button></form>' : '<p class="notice">Join to talk here.</p>'}</section>`
      : tab === 'members' ? `<div class="cm-people">${here(c).map(p => `<button data-person="${esc(p.id)}"><img src="${img('avatar:' + p.id, p.name)}" alt=""><b>${esc(p.name)}</b>${p.about || p.bio ? `<span class="hs-desc">${esc(String(p.about || p.bio).slice(0, 90))}</span>` : ''}</button>`).join('') || '<p class="notice">Nobody you can see is here yet.</p>'}</div>`
      : tab === 'about' ? `<div class="cm-about"><p>${esc(c.description)}</p><p class="hs-fine">Started by ${esc(c.creatorName || 'a member')}. ${c.visibility === 'public' ? 'Anyone can join.' : 'You have to ask to join.'}</p></div>`
      : `<div class="post-grid cm-posts">${posts.map(window.hsPostCard).join('') || '<p class="hs-desc">Nothing has been put up here yet.</p>'}</div>`
    const t = (id, x) => `<button class="${tab === id ? 'active' : ''}" data-communitytab="${id}" data-id="${esc(c.id)}">${x}</button>`
    return `<div class="page active cm-page" style="--h:${hue(c.id)}"><header class="cm-top"><h1>${esc(c.name)}</h1><p>${esc(c.description)}</p>${faces(c, 8)}</header>
      <div class="cm-bar"><div class="detail-tabs">${t('posts', 'Put up here')}${t('chat', 'Talk')}${t('members', 'People')}${t('about', 'About')}</div><aside class="detail-side">${joinBtn(c)}${joined ? `<button class="hs-textlink" data-action="leave-community" data-id="${esc(c.id)}">Leave</button>` : ''}</aside></div>${body}</div>${footer()}`
  }
  // the other person's real face in messages, not a stand-in
  window.chatLine = (who, text, time) => `<div class="chat-line ${who === 'me' ? 'mine' : ''}">${who === 'me' ? '' : `<img src="${img('avatar:' + messageTarget, personById(messageTarget)?.name)}" alt="">`}<div><div class="chat-bubble">${esc(text)}</div><div class="chat-time">${esc(time || 'now')}</div></div></div>`

  const _render = window.render
  window.render = function () { _render.apply(this, arguments); try { frame() } catch (e) { console.error('shell', e) } }
  if (K.ready) render()
})()

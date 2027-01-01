// hellosame round three (docs/DESIGN.md): the frame and the four main pages. Loaded after shelves.js. Styles: public/shell.css.
//   1. Frame: menu with icons on the left (thumb height on a phone), search, + Post, your things behind your face.
//   2. Home: random video chat and people on camera. Only people, never pictures of things, no communities.
//   3. Explore: what people post and keep, in the order server/feed.js gives, with a menu on every card that really changes the page.
//   4. Profile: banner, name, words, then boards. A person's page wears the colour THEY chose; nothing else changes the site's colour.
//   5. Communities: name on top, their newest photos, who is in there. The rooms inside one are in public/places.js.
// CLUE: no scores are computed here; order and reasons come from the server (K.recs). New clicks use data-r3.
;(function () {
  'use strict'
  const U = window.HSU, { me, img, personById, ICON, recOf, L, placeText } = U, root = document.documentElement, $ = s => document.querySelector(s)
  const cut = (t, n) => { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n).replace(/\s+\S*$/, '') + '…' : t }
  const reason = r => state.settings.showMatchReasons === false ? '' : (r?.why || []).find(x => x !== 'New to hellosame') || ''
  const adult = () => me().ageBand === 'adult', canLive = () => K.liveOn && adult() // live and towns are for adults only
  const nameOf = id => id === me().id ? me().name : personById(id)?.name || ''
  const avatar = (id, s = 24) => `<img class="av" style="width:${s}px;height:${s}px" src="${img('avatar:' + id, nameOf(id))}" alt="">`
  const chips = (key, on, list) => `<div class="r3-chips" role="group">${list.filter(Boolean).map(([v, t]) => `<button class="r3-chip ${v === on ? 'on' : ''}" aria-pressed="${v === on}" data-r3="${key}" data-v="${v}">${t}</button>`).join('')}</div>`
  const empty = (t, p = '', act = '') => `<div class="r3-empty"><h2>${t}</h2>${p ? `<p>${p}</p>` : ''}${act}</div>`

  // ---------- 1. the frame ----------
  const side = $('#sidebar'), places = side.querySelector('.nav-group'), face = $('#headerAvatar').closest('button')
  const LINE = { home: '<path d="M3 11l9-8 9 8v10h-6v-6H9v6H3z"/>', explore: '<circle cx="11" cy="11" r="7"/><path d="M16.5 16.5L21 21"/>', communities: '<circle cx="8" cy="9" r="3.5"/><circle cx="17" cy="10" r="2.6"/><path d="M2 20c0-4 3-6 6-6s6 2 6 6M16 15c3 0 5 2 5 5"/>', messages: '<path d="M3 4h18v13H10l-5 4v-4H3z"/>', profile: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-5 4-7 8-7s8 2 8 7"/>' }
  const nav = document.createElement('nav'); nav.className = 'places'; nav.setAttribute('aria-label', 'Places')
  const profileLink = side.querySelector('[data-go="profile"]'), eventsLink = places.querySelector('[data-go="events"]'), yours = profileLink.parentElement
  nav.append(...places.children, profileLink); places.remove(); yours.append(eventsLink)
  nav.querySelectorAll('button').forEach(b => { const svg = b.querySelector('svg'); if (LINE[b.dataset.go]) svg.outerHTML = `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${LINE[b.dataset.go]}</svg>` })
  const out = side.querySelector('[data-go="settings"]').cloneNode(true); out.removeAttribute('data-go'); out.dataset.k = 'logout'; out.innerHTML = '<span>Log out</span>'; side.querySelector('[data-go="settings"]').after(out)
  $('.app-header').after(nav); side.classList.add('you-menu'); side.setAttribute('aria-label', 'Your things')
  face.removeAttribute('data-go'); face.dataset.youMenu = ''; face.setAttribute('aria-label', 'Your things'); face.setAttribute('aria-expanded', 'false')
  const post = $('.header-actions [data-go="create-post"]'); post.className = 'button r3-post'; post.innerHTML = '<span aria-hidden="true">+</span><b>Post</b>'
  const menu = on => { side.classList.toggle('open', on); face.setAttribute('aria-expanded', String(on)) }
  document.addEventListener('click', e => { if (e.target.closest('[data-you-menu]')) { e.stopPropagation(); menu(!side.classList.contains('open')) } else menu(false) }, true)
  document.addEventListener('keydown', e => { if (e.key !== 'Escape') return; pop(); if (side.classList.contains('open')) { menu(false); face.focus() } })
  const find = $('.searchbar input'); if (find) { find.setAttribute('aria-label', find.placeholder); find.placeholder = 'Search' }
  const DEFAULTS = ['#ff8a6b', '#efe2b0'] // given to everyone at sign-up, so not a choice anybody made
  function frame() {
    root.dataset.page = route
    const p = route === 'person-detail' ? personById(params.id) : route === 'profile' ? me() : null, c = p && !(window.hsOwn?.has(p.id) && !params.tab) && /^#[0-9a-f]{6}$/i.test(p.accent || '') && !DEFAULTS.includes(p.accent.toLowerCase()) ? p.accent : ''
    root.toggleAttribute('data-tint', !!c); c ? root.style.setProperty('--tint', c) : root.style.removeProperty('--tint')
  }

  // ---------- 2. Home ----------
  let homeTab = 'for-you', meet = 'foryou', shown = 24
  // a hello clip moves, unless the person looking asked their computer for less motion
  const clip = p => `<picture><source media="(prefers-reduced-motion: reduce)" srcset="${esc(p.helloStill)}"><img src="${esc(p.helloUrl)}" alt="" loading="lazy"></picture>`
  const pic = (p, badge = '', words = '') => `<span class="r3-pic">${p.helloUrl ? clip(p) : p.avatarUrl ? `<img src="${esc(p.avatarUrl)}" alt="" loading="lazy">` : `<span class="hm-said">${esc(cut(words || p.name, 120))}</span>`}${badge}</span>`
  function liveTile(p) {
    const says = String(p.headline || p.about || '').trim(), why = reason(recOf('people', p.userId)), asked = L().pendingOut === p.id
    return `<article class="r3-tile hm-live"><button class="hm-person" data-person="${esc(p.userId)}" aria-label="${esc(p.name)}, live">${pic(p, '<span class="hm-on">Live</span>', says)}</button>
      <div class="r3-under"><div><b>${esc(p.name)}</b>${says && p.avatarUrl ? `<i class="hs-desc">${esc(cut(says, 90))}</i>` : ''}${why ? `<small>${esc(why)}</small>` : ''}</div><button class="button" ${asked ? 'disabled' : `data-live="meet" data-id="${esc(p.id)}"`}>${asked ? 'Asked' : 'Join'}</button></div></article>`
  }
  function personTile(p) {
    const about = String(p.about || '').trim(), why = reason(recOf('people', p.id))
    return `<article class="r3-tile"><button class="hm-person" data-person="${esc(p.id)}" aria-label="${esc(p.name)}">${pic(p, p.helloUrl ? '<span class="hm-on quiet">Clip</span>' : '', about)}</button><div class="r3-under"><div><b>${esc(p.name)}</b>${(p.avatarUrl || p.helloUrl) && about ? `<i class="hs-desc">${esc(cut(about, 90))}</i>` : ''}${why ? `<small>${esc(why)}</small>` : ''}</div>${p.helloUrl && p.id !== me().id ? `<button class="button" data-action="message-person" data-id="${esc(p.id)}">Say hi</button>` : ''}</div></article>`
  }
  // your own tile: what other people see when you're not here
  function myTile() {
    const m = me(); if (!adult() || (L().live && canLive())) return ''
    if (m.helloChecking) return `<article class="r3-tile r3-mine"><div class="r3-pic hc-blank"><small>Being checked</small></div><div class="r3-under"><div><b>You</b><i class="hs-desc">Your clip goes up in about a minute. You don’t have to wait here.</i></div></div></article>`
    return m.helloUrl ? `<article class="r3-tile r3-mine"><button class="hm-person" data-go="profile" aria-label="Your hello clip">${pic(m, '<span class="hm-on quiet">You</span>')}</button><div class="r3-under"><div><b>You</b><i class="hs-desc">What people see while you’re away</i></div><button class="button" data-hello="open">Redo</button></div></article>`
      : `<article class="r3-tile r3-mine"><div class="r3-pic hc-blank"><button class="button" data-hello="open">Record a hello</button></div><div class="r3-under"><div><b>You</b><i class="hs-desc">Three silent seconds, so people see you while you’re away</i></div></div></article>`
  }
  function starter() {
    const cam = L().homeCam, opt = (v, t) => `<button class="r3-chip ${meet === v ? 'on' : ''}" aria-pressed="${meet === v}" data-r3="meet" data-v="${v}">${t}</button>`
    return `<section class="r3-start" aria-label="Random video chat"><div class="r3-two"><div class="r3-half">${cam ? '<video id="hmSelf" class="self" autoplay playsinline muted></video><span class="hm-on quiet">You</span><button class="button r3-camoff" data-live="home-cam">Turn off</button>' : '<button class="button" data-live="home-cam">Turn on my camera</button><small>Only you see it until you press Start</small>'}</div>
      <div class="r3-half"><button class="button primary r3-go" data-live="random" data-mode="${meet}">Start</button><small>Random video chat</small></div></div>
      <div class="r3-meet"><small>Meet</small>${opt('foryou', 'For you')}${opt('anyone', 'Anyone')}${opt('near', 'Near me')}</div></section>`
  }
  const _home = window.homePage
  window.homePage = function () {
    if (route !== 'home') return _home() // boards and forms that render() does not know (public/shelves.js)
    const mine = me(), on = canLive(), s = id => recOf('people', id)?.s ?? -99, gone = id => !!recOf('people', id)?.hidden, near = id => { const a = me(), b = personById(id) || {}; return !!a.city && a.country === b.country && U.norm(a.city) === U.norm(b.city) }
    const tab = on ? homeTab : 'for-you', keep = id => tab === 'following' ? state.following.includes(id) : tab === 'near' ? near(id) : true
    const live = on ? [...(L().people || [])].filter(p => p.userId !== mine.id && !gone(p.userId) && keep(p.userId)).sort((a, b) => s(b.userId) - s(a.userId)) : [], ids = new Set(live.map(p => p.userId))
    const rest = people.filter(p => p.id !== mine.id && !ids.has(p.id) && !gone(p.id) && keep(p.id) && (p.helloUrl || p.avatarUrl || String(p.about || '').trim())).sort((a, b) => !!b.helloUrl - !!a.helloUrl || !!b.avatarUrl - !!a.avatarUrl || s(b.id) - s(a.id)) // clips, then photos, then words
    const bar = on ? `<div class="r3-bar">${chips('home', tab, [['for-you', 'For you'], ['near', 'Near me'], ['groups', 'Groups'], ['following', 'Following']])}<button class="button" data-live="${L().live ? 'stop' : 'studio'}">${L().live ? 'Stop being live' : 'Go live'}</button></div>` : ''
    const page = h => `<div class="page active hm-home">${bar}${h}</div>${footer()}`
    if (tab === 'groups') return page(openRooms.length ? `<div class="r3-grid">${openRooms.map(roomCard).join('')}</div>` : empty('No group calls are open', 'Start one and it shows up here for everyone.', '<button class="button primary" data-go="create-room">Start a group call</button>'))
    if (tab === 'near' && !mine.city) return page(empty('Where are you?', 'Add your town and you’ll see people who show the same one. You choose whether yours is shown.', '<button class="button primary" data-hs="place-setup">Add my town</button>'))
    let first = ''
    if (on) first = starter()
    else if (!mine.avatarUrl) first = `<section class="r3-start r3-photo"><h2>${rest.length ? 'Add a photo of you' : 'Nobody is here yet'}</h2><p>With a photo and a line about you, you show up here for other people.</p><button class="button primary" data-r3="photo">Add my photo</button></section>`
    const quiet = on && !live.length ? `<p class="r3-note">${tab === 'near' ? 'Nobody near you is live right now.' : tab === 'following' ? 'Nobody you follow is live right now.' : 'Nobody else is live right now.'}</p>` : ''
    const own = tab === 'for-you' ? myTile() : '', more = rest.slice(0, Math.max(0, shown - live.length))
    // nobody live: the people who aren't live stand beside the random chat instead of an empty half (matches the column counts in shell.css). Your own tile takes the first place.
    const cols = innerWidth >= 1700 ? 5 : innerWidth > 1240 ? 4 : innerWidth > 1060 ? 3 : 2, beside = on && !live.length && cols > 2, by = beside ? more.splice(0, (cols - 2) * 2 - (own ? 1 : 0)) : []
    if (by.length || (beside && own)) return page(`<div class="r3-grid">${first}<section class="r3-beside"><h2 class="hm-h">${by.length ? 'Not live right now' : 'Nobody else is live right now'}</h2><div>${own}${by.map(personTile).join('')}</div></section></div>${more.length ? `<div class="r3-grid">${more.map(personTile).join('')}</div>` : ''}${rest.length > more.length + by.length ? '<div class="r3-more" data-more="home"></div>' : ''}`)
    return page(`<div class="r3-grid">${first}${live.map(liveTile).join('')}</div>${quiet}${more.length || own ? `${on ? '<h2 class="hm-h">Not live right now</h2>' : ''}<div class="r3-grid">${own}${more.map(personTile).join('')}</div>` : ''}${rest.length > more.length ? '<div class="r3-more" data-more="home"></div>' : ''}${!on && mine.avatarUrl && !rest.length ? empty('You’re the first one here', 'When other people add a photo or a line about themselves, you’ll see them here.') : ''}`)
  }

  // ---------- 3. Explore ----------
  let exTab = 'for-you', nearTab = 'all', order = [], seenNow = '', limit = 30, popAt = ''
  const thing = id => (state.things || {})[id], postOf = id => basePosts.find(p => p.id === id)
  const titleOf = p => window.hsRealTitle ? window.hsRealTitle(p) : p.title || ''
  const boardOf = tid => { const l = (state.shelves || []).filter(s => s.items.some(i => i.id === tid)); return l.find(s => s.owner !== me().id) || l[0] }
  const isGif = u => /\.gif($|\?)|^data:image\/gif/i.test(u || '')
  // one shape for a post and for something on a board
  function entry(id) {
    if (id.startsWith('t:')) { const t = thing(id.slice(2)), s = t && boardOf(t.id), i = s?.items.find(x => x.id === t.id); return t && s && !t.postId ? { id, owner: s.owner, title: i.title, text: t.words || (t.mediaUrl ? '' : i.note), src: t.mediaUrl, link: t.link, kind: t.mediaUrl ? (isGif(t.mediaUrl) ? 'gif' : 'photo') : t.kind === 'link' ? 'link' : 'words', open: `data-thing="${esc(t.id)}" data-from="${esc(s.id)}"` } : null }
    const p = postOf(id); return p ? { id, owner: p.author, title: titleOf(p), text: p.body, src: p.mediaData, link: p.link, kind: p.kind === 'video' ? 'video' : p.mediaData ? (isGif(p.mediaData) ? 'gif' : 'photo') : 'words', open: `data-post="${esc(p.id)}"` } : null
  }
  const onFollowed = id => { const tid = id.startsWith('t:') ? id.slice(2) : null; return (state.shelves || []).some(s => (state.followedBoards || []).includes(s.id) && s.items.some(i => tid ? i.id === tid : thing(i.id)?.postId === id)) }
  const saved = id => { const tid = id.startsWith('t:') ? id.slice(2) : null; return (state.shelves || []).some(s => s.owner === me().id && s.items.some(i => tid ? i.id === tid : thing(i.id)?.postId === id)) || (!tid && state.saved.includes(id)) }
  const feedWhy = id => (K.recs?.feed || []).find(x => x.id === id)?.why || ''
  function card(e) {
    const art = e.kind === 'video' ? `<button class="r3-pic" ${e.open} aria-label="${esc(e.title || 'Video')}"><video src="${esc(e.src)}" muted loop playsinline preload="metadata"></video><span class="hm-on quiet">Video</span></button>`
      : e.src ? `<button class="r3-pic" ${e.open} aria-label="${esc(e.title || 'Picture')}"><img src="${esc(e.src)}" alt="" loading="lazy">${e.kind === 'gif' ? '<span class="hm-on quiet">GIF</span>' : ''}</button>`
      : `<button class="r3-words" ${e.open}><i class="hs-desc">${esc(cut(e.text || e.title || e.link, 280))}</i></button>`
    return `<article class="r3-card post-card hs-post" data-item="${esc(e.id)}"><div class="r3-top"><b>${esc(e.title)}</b>${e.owner === me().id && e.id.startsWith('t:') ? '' : `<button class="r3-dots" data-r3="dots" data-id="${esc(e.id)}" aria-label="More about this" aria-haspopup="menu">···</button>`}</div>${art}
      <div class="r3-foot"><button class="r3-by" data-person="${esc(e.owner)}">${avatar(e.owner)}<span>${esc(nameOf(e.owner))}</span></button><button class="r3-save ${saved(e.id) ? 'on' : ''}" data-r3="save" data-id="${esc(e.id)}" aria-haspopup="menu">${saved(e.id) ? 'Saved' : 'Save'}</button></div></article>`
  }
  window.hsPostCard = p => { const e = entry(p.id); return e ? card(e) : '' } // the same card everywhere
  const TABS = () => [['for-you', 'For you'], canLive() ? ['near', 'Near me'] : null, ['following', 'Following'], ['photo', 'Photos'], ['video', 'Videos'], ['gif', 'GIFs'], ['words', 'Writing'], ['people', 'People']]
  // the order stays still while you look: new things join at the end, and only your own "more" or "less" moves what is below
  function settle() {
    const key = exTab, fresh = (K.recs?.feed || []).map(x => x.id), have = new Set(fresh)
    if (seenNow !== key) { order = fresh; seenNow = key } else { const old = new Set(order); order = [...fresh.filter(id => !old.has(id) && entry(id)?.owner === me().id), ...order.filter(id => have.has(id)), ...fresh.filter(id => !old.has(id) && entry(id)?.owner !== me().id)] }
  }
  window.explorePage = function () {
    // older buttons and tests still set exploreTab
    if (exploreTab === 'people') { exTab = 'people'; exploreTab = 'for-you' }
    settle()
    const wrap = h => `<div class="page active r3-explore">${chips('explore', exTab, TABS())}${h}</div>${footer()}`
    if (exTab === 'people' && window.hsPeopleTab) return wrap(window.hsPeopleTab())
    const all = order.map(entry).filter(Boolean), mine = me()
    if (exTab === 'near') {
      if (!mine.city) return wrap(empty('Where are you?', 'Add your town to see what people around you put up, and what’s on. You choose whether yours is shown.', '<button class="button primary" data-hs="place-setup">Add my town</button>'))
      const here = id => id === mine.id || (personById(id)?.country === mine.country && U.norm(personById(id)?.city) === U.norm(mine.city)), ev = events.filter(e => e.mode === 'in-person' && e.country === mine.country && U.norm(e.city) === U.norm(mine.city))
      const things = all.filter(e => here(e.owner)), folk = people.filter(p => p.id !== mine.id && here(p.id))
      const sub = `<div class="r3-bar"><h1>${esc(mine.city)}</h1><div class="detail-tabs">${[['all', 'Everything'], ['people', 'People'], ['photos', 'Photos'], ['on', 'What’s on']].map(([v, t]) => `<button class="${nearTab === v ? 'active' : ''}" data-r3="near" data-v="${v}">${t}</button>`).join('')}</div></div>`
      const evCards = ev.map(e => `<article class="r3-card"><div class="r3-top"><b>${esc(e.title)}</b></div><button class="r3-words" data-event="${esc(e.id)}"><b>${esc(e.date || '')}</b><i class="hs-desc">${esc(cut(e.description, 160))}</i></button><div class="r3-foot"><button class="r3-by" data-person="${esc(e.hostId)}">${avatar(e.hostId)}<span>${esc(e.host)}</span></button></div></article>`)
      const list = nearTab === 'people' ? '' : [...(nearTab === 'photos' ? [] : evCards), ...(nearTab === 'on' ? [] : things.filter(e => nearTab === 'all' || e.src).map(card))].join('')
      const ppl = nearTab === 'people' || (nearTab === 'all' && folk.length && !list) ? `<div class="r3-grid">${folk.map(personTile).join('')}</div>` : ''
      return wrap(sub + (list ? `<div class="r3-masonry">${list}</div>` : ppl && folk.length ? ppl : empty(nearTab === 'on' ? 'Nothing planned here yet' : 'Nothing from here yet', '', nearTab === 'on' ? '<button class="button primary" data-go="create-event">Plan something</button>' : '<button class="button primary" data-go="create-post">Post something</button>')))
    }
    const list = all.filter(e => exTab === 'for-you' ? true : exTab === 'following' ? state.following.includes(e.owner) || onFollowed(e.id) : exTab === 'words' ? e.kind === 'words' || e.kind === 'link' : e.kind === exTab)
    if (!list.length) return wrap(empty(exTab === 'following' ? 'Nothing from anyone you follow yet' : 'Nothing here yet', exTab === 'following' ? 'Follow a person or a board and what they put up shows here.' : '', '<button class="button primary" data-go="create-post">Post something</button>'))
    return wrap(`<div class="r3-masonry">${list.slice(0, limit).map(card).join('')}</div>${list.length > limit ? '<div class="r3-more" data-more="explore"></div>' : ''}`)
  }
  // columns filled left to right, so the first thing in the order is also the first thing you see
  function columns() {
    document.querySelectorAll('#view .r3-masonry').forEach(m => {
      const n = innerWidth < 760 ? 2 : Math.max(2, Math.min(6, Math.round(m.clientWidth / 235))) || 2, cards = [...m.querySelectorAll('.r3-card')].sort((a, b) => a.dataset.n - b.dataset.n); cards.forEach((c, i) => { c.dataset.n = i })
      const cols = Array.from({ length: n }, () => Object.assign(document.createElement('div'), { className: 'r3-col' })), h = cols.map(() => 0)
      m.replaceChildren(...cols); for (const c of cards) { const i = h.indexOf(Math.min(...h)); cols[i].append(c); h[i] = cols[i].offsetHeight || h[i] + 1 }
    })
  }
  let colTimer; const recolumn = () => { clearTimeout(colTimer); colTimer = setTimeout(columns, 120) }
  addEventListener('resize', recolumn); document.addEventListener('load', e => { if (e.target.matches?.('.r3-masonry img')) recolumn() }, true)

  // the two small menus on a card
  function pop(at, html) { const old = $('#r3Pop'); old?.remove(); if (!at) { popAt = ''; return } const d = document.createElement('div'); d.id = 'r3Pop'; d.className = 'r3-pop'; d.innerHTML = html; document.body.append(d); const r = at.getBoundingClientRect(); d.style.left = Math.max(8, Math.min(innerWidth - d.offsetWidth - 8, r.right - d.offsetWidth)) + 'px'; d.style.top = Math.max(8, r.bottom + d.offsetHeight + 8 > innerHeight ? r.top - d.offsetHeight - 6 : r.bottom + 6) + 'px'; d.querySelector('button,input')?.focus() }
  const dots = id => { const own = entry(id)?.owner === me().id; return `${own ? '' : [['more', 'More like this'], ['stranger', 'More, but stranger'], ['less', 'Less of this'], ['why', 'Why am I seeing this']].map(([v, t]) => `<button data-r3="${v}" data-id="${esc(id)}">${t}</button>`).join('')}${id.startsWith('t:') ? '' : `<button data-share="${esc(id)}">Copy link</button>`}${own ? '' : `<button data-r3="report" data-id="${esc(id)}">Report</button>`}` }
  const boards = id => { const mine = (state.shelves || []).filter(s => s.owner === me().id), tid = id.startsWith('t:') ? id.slice(2) : null, on = s => s.items.some(i => tid ? i.id === tid : thing(i.id)?.postId === id)
    return `<b class="r3-poph">Save to a board</b>${mine.map(s => `<button data-r3="put" data-id="${esc(id)}" data-board="${esc(s.id)}" ${on(s) ? 'disabled' : ''}>${esc(s.name)}${on(s) ? '<small>Saved</small>' : ''}</button>`).join('')}<form data-r3-new="${esc(id)}"><input name="n" maxlength="60" required placeholder="New board" aria-label="Name a new board"><button class="button primary">Save</button></form>` }
  const act = async fn => { try { await fn() } catch (e) { toast(e.message || 'Something went wrong.') } }
  const put = (id, to) => act(async () => { const s = id.startsWith('t:') ? boardOf(id.slice(2)) : null; await K.api('POST', '/api/keep', { ...(s ? { thingId: id.slice(2), from: s.id } : { postId: id }), ...to }); pop(); toast('Saved to your board.'); await K.refresh() })
  const tell = (id, kind) => act(async () => {
    const r = await K.api('POST', '/api/feed/act', { id, kind }); pop(); if (!r.feed) return
    K.recs.feed = r.feed; const next = r.feed.map(x => x.id)
    if (kind === 'less') order = [...next]
    else { const i = order.indexOf(id), above = order.slice(0, i + 1), a = new Set(above); order = [...above, ...next.filter(x => !a.has(x))] } // what you already passed stays; everything below changes
    toast(kind === 'less' ? 'OK, less of that.' : kind === 'more' ? 'More like it, further down.' : 'Stranger things, further down.'); render()
  })
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-r3]'); if (!b) { if (!e.target.closest('#r3Pop') || e.target.closest('[data-share]')) setTimeout(() => pop(), 0); return }
    e.preventDefault(); e.stopPropagation(); const d = b.dataset, a = d.r3
    if (a === 'photo') window.hsPhoto()
    else if (a === 'home') { homeTab = d.v; shown = 24; render() }
    else if (a === 'meet') { meet = d.v; if (d.v === 'near' && !me().city) toast('Add your town in Edit profile first, and choose to show it.'); render() }
    else if (a === 'explore') { exTab = d.v; limit = 30; scrollTo(0, 0); render() }
    else if (a === 'near') { nearTab = d.v; render() }
    else if (a === 'dots' || a === 'save') { const k = a + d.id; if (popAt === k) return pop(); pop(b, a === 'dots' ? dots(d.id) : boards(d.id)); popAt = k }
    else if (a === 'more' || a === 'stranger' || a === 'less') tell(d.id, a)
    else if (a === 'why') { const p = $('#r3Pop'); p.innerHTML = `<b class="r3-poph">Why you see this</b><p>${esc(feedWhy(d.id) || 'Nothing in particular. It is just something people here put up.')}</p><button data-go="settings-discovery">What hellosame knows about me</button>` }
    else if (a === 'put') put(d.id, { shelfId: d.board })
    else if (a === 'report') { pop(); window.__report = d.id.startsWith('t:') ? { type: 'shelf', id: boardOf(d.id.slice(2))?.id } : { type: 'post', id: d.id }; go('report') }
    else if (a === 'tab') { params.tab = d.v; render() }
  }, true)
  document.addEventListener('submit', e => { const id = e.target.dataset?.r3New; if (!id) return; e.preventDefault(); e.stopPropagation(); put(id, { newShelf: new FormData(e.target).get('n') }) }, true)

  // opened from Explore, and stayed a while: private notes for your own page, never shown to anyone (server/feed.js)
  let lookAt = '', lookTimer
  function watch() {
    const id = route === 'post-detail' ? params.id : route === 'thing' ? 't:' + params.id : ''; if (id === lookAt) return
    lookAt = id; clearTimeout(lookTimer); if (!id || entry(id)?.owner === me().id || !entry(id)) return
    const say = kind => K.api('POST', '/api/feed/act', { id, kind }).catch(() => {}); say('open'); lookTimer = setTimeout(() => { if (lookAt === id && !document.hidden) say('look') }, 12000)
  }
  // pages that keep going as you scroll
  const io = window.IntersectionObserver && new IntersectionObserver(es => { for (const x of es) if (x.isIntersecting) { const y = scrollY; if (x.target.dataset.more === 'home') shown += 24; else limit += 30; render(); scrollTo(0, y); return } }, { rootMargin: '900px' })

  // ---------- 4. profile: options you press, then boards ----------
  const cover = (s, max = 3) => { const items = s.items.map(i => ({ i, t: thing(i.id) })).filter(x => x.t), pics = items.map(x => x.t.mediaUrl || (x.t.postId && postOf(x.t.postId)?.kind !== 'video' && postOf(x.t.postId)?.mediaData)).filter(Boolean).slice(0, max)
    if (pics.length) return `<span class="r3-cover" data-n="${pics.length}">${pics.map(u => `<img src="${esc(u)}" alt="" loading="lazy">`).join('')}</span>`
    const w = items[0]; return `<span class="r3-cover words"><i class="hs-desc">${esc(cut(w ? w.t.words || w.i.title || w.i.note : 'Nothing on it yet', 110))}</i></span>` }
  window.hsBoardCover = cover
  const boardCard = s => `<article class="r3-board"><b>${esc(s.name)}</b><button data-shelf="${esc(s.id)}" aria-label="Open ${esc(s.name)}">${cover(s)}</button>${s.items.find(i => i.note) ? `<i class="hs-desc">${esc(cut(s.items.find(i => i.note).note, 80))}</i>` : ''}</article>`
  function profile(p, mine) {
    const uid = p.id, own = window.hsOwn?.has(uid), front = own && params.tab === 'space', tab = params.tab && params.tab !== 'space' ? params.tab : 'boards', space = mine ? 'My space' : `${String(p.name).split(' ')[0]}’s space`, bs = (state.shelves || []).filter(s => s.owner === uid && (mine || s.items.length)), posts = basePosts.filter(x => mine ? x.own : x.author === uid), live = mine ? null : (L().people || []).find(x => x.userId === uid)
    const theirs = mine ? (state.followedBoards || []).map(id => (state.shelves || []).find(s => s.id === id)).filter(Boolean) : []
    const comms = groups.filter(g => mine ? state.joined.includes(g.id) : (p.communityIds || []).includes(g.id)), met = mine && (K.liveOn || (state.met || []).length)
    const tabs = [['boards', 'Boards'], ['posts', 'Posts'], ['communities', 'Communities'], ['guestbook', 'Guestbook'], ['playing', 'Playing now'], mine ? ['saved', 'Saved'] : null, met ? ['met', 'People you’ve met'] : null].filter(Boolean)
    const has = p.bannerUrl || ['color', 'gradient'].includes(p.bannerStyle?.type)
    const f = state.following.includes(uid), acts = mine ? `${front ? '' : '<button class="button" data-go="edit-profile">Edit profile</button>'}${own && !front ? `<button class="button primary" data-r3="tab" data-v="space">${space}</button>` : `<button class="button primary" data-oe="open">${own ? 'Change my space' : 'Make my space'}</button>`}`
      : `${own && !front ? `<button class="button primary" data-r3="tab" data-v="space">${esc(space)}</button>` : ''}${live ? `<button class="button primary" ${L().pendingOut === live.id ? 'disabled' : `data-live="meet" data-id="${esc(live.id)}"`}>${L().pendingOut === live.id ? 'Asked' : 'Call'}</button>` : ''}<button class="button ${live ? '' : 'primary'}" data-action="message-person" data-id="${esc(uid)}">Message</button><button class="button" data-action="follow-person" data-id="${esc(uid)}">${f ? 'Following' : 'Follow'}</button>`
    // CLUE: their space (public/ownpage.js) is a second layer behind a button. It must NEVER replace the profile: the owner said so on 2027-01-01
    if (front) return `<div class="page active hs-profile op-front">${window.hsOwn.html(p)}<div class="op-strip"><span class="op-at">${avatar(uid, 28)}@${esc(String(p.handle || uid).replace('@', ''))}</span><div class="detail-tabs"><button data-r3="tab" data-v="boards">Back to profile</button></div>${mine ? '' : `<button class="hs-textlink" data-action="report-person" data-id="${esc(uid)}">Report</button><button class="hs-textlink" data-k="block" data-id="${esc(uid)}">Block</button>`}<div class="hs-pactions">${acts}</div></div></div>${footer()}`
    const about = String((mine ? p.bio : p.about) || '').trim(), why = mine ? '' : reason(recOf('people', uid)), town = placeText(p)
    const body = tab === 'posts' ? (posts.length ? `<div class="r3-masonry">${posts.map(window.hsPostCard).join('')}</div>` : empty(mine ? 'You haven’t posted yet' : 'No posts yet', '', mine ? '<button class="button primary" data-go="create-post">Post something</button>' : ''))
      : tab === 'communities' ? (comms.length ? `<div class="r3-three">${comms.map(communityCard).join('')}</div>` : empty(mine ? 'You’re not in any yet' : 'None you can see', '', mine ? '<button class="button" data-go="communities">Find one</button>' : ''))
      : tab === 'saved' && mine ? (() => { const l = basePosts.filter(x => state.saved.includes(x.id)); return l.length ? `<div class="r3-masonry">${l.map(window.hsPostCard).join('')}</div>` : empty('Nothing here', 'Save things to a board and they show under Boards.') })()
      : tab === 'met' && mine ? (window.hsMetList ? window.hsMetList() : '')
      : tab === 'guestbook' ? window.hsGuestbook?.(uid) || '' : tab === 'playing' ? window.hsPlaying?.(uid) || ''
      : (bs.length ? `<div class="r3-grid">${bs.map(boardCard).join('')}</div>` : empty(mine ? 'No boards yet' : 'No boards yet', mine ? 'Press Save on anything in Explore, or add your own photo, link or words.' : '')) + (mine && theirs.length ? `<h2 class="hm-h">Boards you follow</h2><div class="r3-grid">${theirs.map(s => boardCard(s).replace('</article>', `<button class="r3-by" data-person="${esc(s.owner)}">${avatar(s.owner)}<span>${esc(nameOf(s.owner))}</span></button></article>`)).join('')}</div>` : '')
    return `<div class="page active hs-profile r3-profile" ${has ? '' : 'data-plain'}>${has ? `<div class="r3-banner"><img src="${img('banner:' + uid)}" alt=""></div>` : ''}
      <header class="r3-who">${avatar(uid, 118)}<div><h1>${esc(p.name)}</h1><small>@${esc(String(p.handle || uid).replace('@', ''))}${town ? ` · ${esc(town)}` : ''}${live ? ' · Live now' : ''}</small></div><div class="hs-pactions">${acts}</div></header>
      ${about ? `<p class="hs-desc r3-about">${esc(about)}</p>` : mine ? '<p class="r3-note">Say a little about yourself in Edit profile.</p>' : ''}${mine && p.helloChecking ? '<p class="r3-note">Your new clip is being checked. It goes up in about a minute. <button class="hs-textlink" data-hello="remove">Cancel</button></p>' : ''}${p.helloUrl ? `<figure class="hc-mine"><span class="r3-pic">${clip(p)}</span><figcaption><small>Clip from ${new Date(p.helloAt).toLocaleDateString([], { day: 'numeric', month: 'long' })}</small>${mine && !p.helloChecking ? '<button class="hs-textlink" data-hello="open">Record again</button><button class="hs-textlink" data-hello="remove">Take it down</button>' : ''}</figcaption></figure>` : mine && adult() && !p.helloChecking ? '<p><button class="button" data-hello="open">Record a hello</button></p>' : ''}${(p.interests || []).length ? `<p class="r3-into">${p.interests.map(esc).join(', ')}</p>` : ''}${window.hsOnNow?.(uid) || ''}${why ? `<small class="r3-why">${esc(why)}</small>` : ''}
      <div class="r3-bar r3-tabs"><div class="detail-tabs">${tabs.map(([v, t]) => `<button class="${tab === v ? 'active' : ''}" data-r3="tab" data-v="${v}">${t}</button>`).join('')}</div>${mine && tab === 'boards' ? '<button class="button" data-sh="add">Add to a board</button>' : ''}</div>${body}
      ${mine ? '' : `<div class="r3-quiet"><button class="hs-textlink" data-action="request-person" data-id="${esc(uid)}" ${state.conversationRequests.includes(uid) ? 'disabled' : ''}>${state.conversationRequests.includes(uid) ? 'Request sent' : 'Request a conversation'}</button><button class="hs-textlink" data-action="report-person" data-id="${esc(uid)}">Report</button><button class="hs-textlink" data-k="block" data-id="${esc(uid)}">Block</button></div>`}</div>${footer()}`
  }
  window.profilePage = () => profile({ ...me() }, true)
  window.personPage = () => { const p = personById(params.id); if (p?.id === me().id || params.id === me().id) return profile({ ...me() }, true); if (!p) return `<div class="page active">${empty('This person isn’t here', 'The account may be gone.', '<button class="button" data-go="home">Home</button>')}</div>${footer()}`; currentPerson = p; return profile(p, false) }

  // ---------- 5. communities ----------
  const here = c => [...(state.joined.includes(c.id) ? [me()] : []), ...people.filter(p => p.id !== me().id && (p.communityIds || []).includes(c.id))]
  const liveIds = () => new Set(canLive() ? (L().people || []).map(p => p.userId) : [])
  const joinBtn = (c, kind = '') => state.joined.includes(c.id) ? '' : `<button class="button ${kind}" data-join="${esc(c.id)}">${c.pending ? 'Asked to join' : 'Join'}</button>`
  const faces = (c, n = 4) => `<span class="cm-who">${here(c).slice(0, n).map(p => `<button data-person="${esc(p.id)}" title="${esc(p.name)}" aria-label="${esc(p.name)}">${avatar(p.id, 28)}</button>`).join('')}</span>`
  const inside = c => { const ps = basePosts.filter(p => p.community === c.id), pics = ps.filter(p => p.mediaData && p.kind !== 'video').slice(0, 5)
    if (pics.length) return `<span class="cm-in" data-n="${pics.length}" data-k="${K.hue(c.id) % 3}">${pics.map(p => `<img src="${esc(p.mediaData)}" alt="" loading="lazy">`).join('')}</span>`
    const said = ps.map(p => titleOf(p) || p.body).filter(Boolean).slice(0, 3); return `<span class="cm-in cm-said">${said.map(t => `<i class="hs-desc">${esc(cut(t, 80))}</i>`).join('') || '<small>Nothing in here yet</small>'}</span>` }
  const cWhy = c => state.settings.showMatchReasons === false ? '' : K.recs?.communities?.[c.id]?.why || ''
  window.communityCard = c => `<article class="community-card cm-card"><h2>${esc(c.name)}</h2><button class="cm-sign" data-community="${esc(c.id)}" aria-label="Open ${esc(c.name)}">${inside(c)}</button><div class="r3-under"><div><i class="hs-desc">${esc(cut(c.description, 110))}</i>${cWhy(c) ? `<small>${esc(cWhy(c))}</small>` : ''}</div>${faces(c)}${joinBtn(c)}</div></article>`
  window.communitiesPage = () => {
    const s = c => K.recs?.communities?.[c.id]?.s || 0, list = (communityTab === 'joined' ? groups.filter(c => state.joined.includes(c.id)) : communityTab === 'new' ? groups.slice().reverse() : groups.slice().sort((a, b) => s(b) - s(a)))
    return `<div class="page active"><div class="r3-bar"><div class="r3-chips">${[['for-you', 'For you'], ['joined', 'Yours'], ['new', 'New']].map(([v, t]) => `<button class="r3-chip ${communityTab === v ? 'on' : ''}" data-communitytab="${v}">${t}</button>`).join('')}</div><input id="communitySearch" class="r3-find" placeholder="Find a community" aria-label="Find a community"><button class="button" data-go="create-community">New community</button></div>
      ${list.length ? `<div class="community-grid r3-three" id="communityGrid">${list.map(communityCard).join('')}</div>` : empty(communityTab === 'joined' ? 'You’re not in any yet' : 'No communities yet', '', '<button class="button primary" data-go="create-community">Start one</button>')}</div>${footer()}`
  }
  window.communityPage = function () {
    const c = groups.find(x => x.id === params.id); if (!c) return `<div class="page active">${empty('This community isn’t here', 'It may be private, or gone.', '<button class="button" data-go="communities">All communities</button>')}</div>${footer()}`
    currentCommunity = c; const joined = state.joined.includes(c.id), tab = params.tab || 'posts', posts = basePosts.filter(x => x.community === c.id), on = liveIds(), about = new Set(window.hsHere?.(c.id) || []), now = here(c).filter(p => on.has(p.id) || about.has(p.id))
    const row = l => `<div class="cm-faces">${l.map(p => `<button data-person="${esc(p.id)}">${avatar(p.id, 46)}<small>${esc(p.name.split(' ')[0])}</small></button>`).join('')}</div>`
    const body = tab === 'members' ? `<div class="r3-grid">${here(c).map(p => personTile(p.id === me().id ? { ...me(), about: me().bio } : p)).join('') || '<p class="r3-note">Nobody you can see is here yet.</p>'}</div>` : tab === 'about' ? `<div class="r3-text"><p>${esc(c.description)}</p><p>Started by ${esc(c.creatorName || 'a member')}. ${c.visibility === 'public' ? 'Anyone can join.' : 'You have to ask to join.'}</p></div>`
      : posts.length ? `<div class="r3-masonry post-grid cm-posts">${posts.map(window.hsPostCard).join('')}</div>` : empty('Nothing has been put up here yet', '', joined ? `<button class="button primary" data-go="create-post">Post something</button>` : '')
    const t = (id, x) => `<button class="${tab === id ? 'active' : ''}" data-communitytab="${id}" data-id="${esc(c.id)}">${x}</button>`
    return `<div class="page active cm-page"><header class="r3-bar cm-top"><h1>${esc(c.name)}</h1><i class="hs-desc">${esc(c.description)}</i><div class="detail-side">${joined ? `<button class="button" data-action="leave-community" data-id="${esc(c.id)}">Leave</button>` : joinBtn(c, 'primary')}</div></header>
      ${window.hsPlan?.(c) || ''}<div class="cm-two"><div><div class="detail-tabs">${t('posts', 'Put up here')}${t('members', 'People')}${t('about', 'About')}</div>${body}</div>
      <aside class="cm-side">${now.length ? `<h2>Around now</h2>${row(now.slice(0, 8))}` : ''}<h2>In here</h2>${here(c).length ? row(here(c).filter(p => !now.includes(p)).slice(0, 12)) : '<p class="r3-note">Nobody you can see is here yet.</p>'}</aside></div></div>${footer()}`
  }
  // the other person's real face in messages, not a stand-in
  window.chatLine = (who, text, time) => `<div class="chat-line ${who === 'me' ? 'mine' : ''}">${who === 'me' ? '' : `<img src="${img('avatar:' + messageTarget, personById(messageTarget)?.name)}" alt="">`}<div><div class="chat-bubble">${esc(text)}</div><div class="chat-time">${esc(time || 'now')}</div></div></div>`

  const _render = window.render; let last = ''
  window.render = function () {
    const cam = document.getElementById('hmSelf') // keep the same video element, so your picture doesn't blink when someone comes or goes
    if (route !== last) { if (route === 'explore' && !['post-detail', 'thing', 'person-detail'].includes(last)) { seenNow = ''; limit = 30 } if (route !== 'home' && L().homeCam) window.HSLive.homeCam(false); pop(); last = route }
    _render.apply(this, arguments)
    try {
      const next = document.getElementById('hmSelf'); if (cam && next && cam !== next) next.replaceWith(cam); if (next) window.HSLive.attachSelf()
      frame(); columns(); watch(); io?.disconnect(); document.querySelectorAll('#view .r3-more').forEach(x => io?.observe(x))
    } catch (e) { console.error('shell', e) }
  }
  if (K.ready) render()
})()

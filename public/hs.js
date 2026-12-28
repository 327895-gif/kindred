// hellosame page layer: Home, Explore, profile, person, rooms (create / detail), edit-profile appearance editor.
// Loaded LAST (after app.js, kindred.js, live.js).
// CLUE: app.js's page functions are global function declarations, so assigning window.homePage etc. replaces them for render().
//       Data comes only from the globals kindred.js fills from /api/bootstrap, and from live.js (window.HSLive) for who is live.
//       Clicks reuse the existing data-* attributes (data-like, data-save, data-person, data-live, data-action...) so kindred.js
//       and live.js keep handling them. New actions use data-hs and are handled at the bottom of this file.
(function () {
  'use strict'
  const L = () => (window.HSLive ? window.HSLive.state() : { connected: false, live: false, people: [], queue: [], pendingOut: null })
  const me = () => state.profile || {}
  const lcSet = arr => new Set((arr || []).map(x => String(x).toLowerCase()))
  const img = (key, fallbackName) => { if (!IMG[key]) K.ensureImg(key); return IMG[key] || K.iniImg(fallbackName || '?') }
  const personById = id => people.find(p => p.id === id)
  const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`
  const hueOf = s => K.hue(String(s))
  // "why this was recommended" line; respects Settings > Discovery > "Show why..."
  const whyLine = r => r && r.why && r.why.length && state.settings.showMatchReasons !== false ? `<p class="hs-why">${r.why.map(esc).join(' · ')}</p>` : ''
  const recOf = (kind, id) => (K.recs && K.recs[kind] && K.recs[kind][id]) || null
  const tags = (list, shared) => (list || []).map(t => `<span class="hs-tag ${shared && shared.has(String(t).toLowerCase()) ? 'shared' : ''}">${esc(t)}</span>`).join('')
  const ICON = n => `<svg class="ico"><use href="#i-${n}"/></svg>`

  // ======================= NEARBY (town/city + country) =======================
  // CLUE: location is typed by the user in Edit profile (no GPS, no IP lookup). The server only sends other people's
  //       city/country at the level they chose to share. Filters compare normalised text: "Leeds" == "leeds " == "Léeds".
  const COUNTRY_CODES = 'AF AX AL DZ AS AD AO AI AG AR AM AW AU AT AZ BS BH BD BB BY BE BZ BJ BM BT BO BA BW BR BN BG BF BI CV KH CM CA KY CF TD CL CN CO KM CG CD CK CR CI HR CU CW CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FO FJ FI FR GF PF GA GM GE DE GH GI GR GL GD GP GU GT GG GN GW GY HT HN HK HU IS IN ID IR IQ IE IM IL IT JM JP JE JO KZ KE KI XK KW KG LA LV LB LS LR LY LI LT LU MO MG MW MY MV ML MT MH MQ MR MU YT MX FM MD MC MN ME MS MA MZ MM NA NR NP NL NC NZ NI NE NG NU MK MP NO OM PK PW PS PA PG PY PE PH PL PT PR QA RE RO RU RW BL KN LC MF PM VC WS SM ST SA SN RS SC SL SG SX SK SI SB SO ZA KR SS ES LK SD SR SE CH SY TW TJ TZ TH TL TG TO TT TN TR TM TC TV UG UA AE GB US UY UZ VU VA VE VN VG VI WF EH YE ZM ZW'.split(' ')
  let regionNames = null; try { regionNames = new Intl.DisplayNames(['en'], { type: 'region' }) } catch {}
  const countryName = c => { try { return (regionNames && regionNames.of(c)) || c } catch { return c } }
  const COUNTRIES = COUNTRY_CODES.map(c => [c, countryName(c)]).sort((a, b) => a[1].localeCompare(b[1]))
  const flag = c => /^[A-Z]{2}$/.test(c || '') ? String.fromCodePoint(...[...c].map(ch => 127397 + ch.charCodeAt(0))) : ''
  const norm = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
  let place = 'anywhere' // anywhere | country | city   (session only)
  const myPlace = () => ({ city: me().city || '', country: me().country || '' })
  const placeOf = uid => { const p = uid === me().id ? myPlace() : (personById(uid) || {}); return { city: p.city || '', country: p.country || '' } }
  window.hsPlaceOk = uid => {
    if (place === 'anywhere') return true
    const m = myPlace(), o = placeOf(uid)
    if (!m.country || o.country !== m.country) return false
    return place === 'country' || (!!o.city && norm(o.city) === norm(m.city))
  }
  const placeLabel = () => place === 'city' ? myPlace().city : place === 'country' ? countryName(myPlace().country) : 'anywhere'
  window.hsPlaceLabel = () => place === 'anywhere' ? '' : placeLabel()
  const placeText = p => [p.city, p.country ? countryName(p.country) : ''].filter(Boolean).join(', ')
  const placeLine = p => { const t = placeText(p); return t ? `<span class="hs-place">${flag(p.country)} ${esc(t)}</span>` : '' }
  function placeChips() {
    if (!K.liveOn || me().ageBand !== 'adult') return '' // location is for adults only
    const m = myPlace()
    if (!m.country) return `<span class="hs-chipsep"></span><button class="chip" data-hs="place-setup">📍 Set your location to see who's nearby</button>`
    const c = (id, label) => `<button class="chip ${place === id ? 'active' : ''}" data-hs="place" data-p="${id}">${label}</button>`
    return `<span class="hs-chipsep"></span>${c('anywhere', '🌍 Anywhere')}${c('country', `${flag(m.country)} ${esc(countryName(m.country))}`)}${m.city ? c('city', `📍 ${esc(m.city)}`) : '<button class="chip" data-hs="place-setup">📍 Add your town</button>'}`
  }

  // ======================= LIVE CARD =======================
  const ACCEPT_NOTE = { shared: 'Taking requests from people with shared interests', following: 'Taking requests from people they follow' }
  function liveCard(p) {
    const L0 = L(), mine = lcSet(me().interests), prof = personById(p.userId) || {}
    const topics = [...new Set([...(p.topics || []), ...(p.interests || [])])].slice(0, 5)
    const requested = L0.pendingOut === p.id
    const meetBtn = requested ? '<button class="button primary" disabled>Requested…</button>' : `<button class="button primary" data-live="meet" data-id="${esc(p.id)}">Meet</button>`
    return `<article class="person-card hs-person" style="--pa:${esc(prof.accent || 'var(--accent)')}">
      <button class="hs-person-media" data-person="${esc(p.userId)}" aria-label="View ${esc(p.name)}'s profile"><img src="${img('banner:' + p.userId)}" alt=""><span class="availability"><i></i>Live now</span><span class="room-chip">1 : 1</span></button>
      <div class="hs-person-body">
        <img class="hs-person-av" src="${p.avatarUrl || img('avatar:' + p.userId, p.name)}" alt="">
        <h3>${esc(p.name)}<small>@${esc(p.userId)}</small></h3>
        ${placeLine(prof)}
        ${whyLine(recOf('people', p.userId))}
        ${p.headline ? `<p class="hs-headline">${esc(p.headline)}</p>` : ''}
        ${p.about ? `<p class="hs-about">${esc(p.about)}</p>` : ''}
        <div class="hs-tags">${tags(topics, mine)}</div>
        ${ACCEPT_NOTE[p.acceptFrom] ? `<div class="hs-person-note">${ACCEPT_NOTE[p.acceptFrom]}</div>` : ''}
        <div class="hs-person-actions"><button class="button" data-person="${esc(p.userId)}">View profile</button>${meetBtn}</div>
      </div></article>`
  }
  const roomOcc = r => typeof r.occupancy === 'string' ? Number((r.occupancy.match(/^\s*(\d+)/) || [])[1] || 0) : Number(r.occupancy || 0)
  const TYPE_LABEL = { one: 'One-to-one', small: 'Small group', large: 'Large room' }
  const PEOPLE_ICO = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3"/><path d="M3 20c0-4 3-6 6-6s6 2 6 6M16 5a3 3 0 0 1 0 6M18 14c2 1 3 3 3 6"/></svg>'
  const joinsText = n => !n ? '' : `${n} ${n === 1 ? 'person has' : 'people have'} joined`
  function roomCoverSrc(r) {
    if (r.coverKind === 'image' && r.coverUrl) return r.coverUrl
    if (r.coverKind === 'avatar') return img('avatar:' + r.hostId, r.host)
    return ''
  }
  // CLUE: YouTube-like: 16:9 cover (photo, upload, host's picture, or the room's colour + name), status + spots bar on the
  //       thumbnail, host avatar + name underneath. Join count only when the host allows it (r.joins is null otherwise).
  function themedRoomCard(r) {
    const occ = roomOcc(r), cap = Number(r.capacity) || 2, full = occ >= cap, pct = Math.min(100, Math.round(occ / cap * 100))
    const cover = roomCoverSrc(r)
    const status = r.locked ? '<span class="hs-rstatus">Locked</span>' : full ? '<span class="hs-rstatus full">Full</span>' : occ ? `<span class="hs-rstatus live"><i></i>Live · ${occ} inside</span>` : '<span class="hs-rstatus">Waiting for people</span>'
    return `<article class="hs-rcard" style="--t:${esc(r.theme || '#b8a0f2')}">
      <button class="hs-rthumb" data-room="${esc(r.id)}" aria-label="Open ${esc(r.name)}">
        ${cover ? `<img src="${esc(cover)}" alt="">` : `<div class="hs-rthumb-art"><span>${esc(r.name)}</span></div>`}
        ${status}<span class="hs-rtype">${TYPE_LABEL[r.type] || 'Room'}</span>
        <span class="hs-rcap"><span class="hs-rcap-text"><b>${occ}</b> / ${cap} spots${full ? '' : ` · ${cap - occ} open`}</span><span class="hs-rcap-bar"><i style="width:${pct}%"></i></span></span>
      </button>
      <div class="hs-rmeta"><button class="hs-rhost" data-person="${esc(r.hostId || '')}" aria-label="${esc(r.host || '')}"><img src="${img('avatar:' + r.hostId, r.host)}" alt=""></button>
        <div><h3 data-room="${esc(r.id)}">${esc(r.name)}</h3><p>${esc(r.host || '')}${r.hostId ? ` <span>@${esc(r.hostId)}</span>` : ''}</p>
        ${whyLine(recOf('rooms', r.id))}
        ${r.joins || (r.tags || []).length ? `<div class="hs-rsub">${r.joins ? `<span class="hs-joins" title="${esc(joinsText(r.joins))}">${PEOPLE_ICO}${r.joins} joined</span>` : ''}${(r.tags || []).slice(0, 3).map(t => `<span class="hs-rtag">#${esc(t)}</span>`).join('')}</div>` : ''}</div></div></article>`
  }
  window.roomCard = themedRoomCard
  // live.js calls this for the grid; it supplies ranking + empty states, we supply the card
  window.hsLiveCard = liveCard

  // ======================= EXPLORE =======================
  const host = u => { try { return new URL(u).hostname.replace(/^www\./, '') } catch { return u } }
  // the server fills an empty title with the start of the body: never show those words twice
  const realTitle = p => p.title && !String(p.body || '').startsWith(String(p.title).replace(/\u2026$/, '')) ? p.title : ''
  window.hsRealTitle = realTitle
  function masonryCard(p) {
    p = { ...p, title: realTitle(p) }
    const liked = state.likes.includes(p.id), saved = state.saved.includes(p.id)
    const who = p.authorName || personById(p.author)?.name || p.author
    let media = ''
    if (p.kind === 'video' && p.mediaData) media = `<button class="hs-post-media" data-post="${esc(p.id)}" aria-label="Open post"><video src="${esc(p.mediaData)}" muted playsinline preload="metadata"></video><span class="play-mark"><svg viewBox="0 0 24 24"><use href="#i-play"/></svg></span></button>`
    else if (p.mediaData) media = `<button class="hs-post-media" data-post="${esc(p.id)}" aria-label="Open post"><img src="${esc(p.mediaData)}" alt="${esc(p.title || '')}" loading="lazy"></button>`
    else media = `<button class="hs-post-text" data-post="${esc(p.id)}" style="--h:${hueOf(p.id)}">${p.title ? `<h3>${esc(p.title)}</h3>` : ''}<p>${esc(p.body)}</p></button>`
    const copy = p.mediaData && (p.title || p.body) ? `<p class="hs-post-copy">${p.title ? `<b>${esc(p.title)}</b> ` : ''}${p.body ? `<span class="hs-desc">${esc(p.body)}</span>` : ''}</p>` : ''
    const link = p.link ? `<a class="hs-link" href="${esc(p.link)}" target="_blank" rel="noopener noreferrer">${ICON('arrow')}<div style="min-width:0"><b>${esc(host(p.link))}</b><span>${esc(p.link)}</span></div></a>` : ''
    const kind = p.link && !p.mediaData ? 'Link' : p.kind === 'video' ? 'Video' : p.kind === 'photo' ? 'Photo' : 'Writing'
    const comm = p.community ? groups.find(g => g.id === p.community) : null
    return `<article class="post-card hs-post">${media}<div class="hs-post-body">${exploreTab === 'for-you' && route === 'explore' ? whyLine(recOf('posts', p.id)) : ''}
      <button class="hs-post-author" data-person="${esc(p.author)}"><img src="${img('avatar:' + p.author, who)}" alt=""><span><strong>${esc(who)}</strong><small>${esc(p.time)}${comm ? ' · in ' + esc(comm.name) : ''}</small></span></button>
      ${copy}${link}
      <div class="post-actions"><button class="${liked ? 'selected' : ''}" data-like="${esc(p.id)}" aria-label="Like"><svg class="ico"><use href="#i-heart"/></svg>${p.likes + (liked ? 1 : 0) || ''}</button><button data-post="${esc(p.id)}" aria-label="Comments"><svg class="ico"><use href="#i-comment"/></svg>${p.comments || ''}</button><button class="${saved ? 'selected' : ''}" data-save="${esc(p.id)}"><svg class="ico"><use href="#i-bookmark"/></svg>${saved ? 'Saved' : 'Save'}</button><button data-share="${esc(p.id)}"><svg class="ico"><use href="#i-share"/></svg>Share</button><span class="hs-post-kind">${kind}</span></div>
    </div></article>`
  }
  window.hsPostCard = masonryCard
  let draft = { title: '', body: '', link: '', media: null, mediaType: '' }
  const composer = () => `<form class="hs-composer ${draft.title || draft.body || draft.link || draft.media ? 'open' : ''}" data-hs="compose"><img src="${img('avatar:' + me().id, me().name)}" alt=""><div>
    <input name="title" placeholder="Title (optional)" maxlength="120" value="${esc(draft.title)}" autocomplete="off">
    <textarea name="body" placeholder="Share something you made, found, or keep thinking about…" maxlength="5000">${esc(draft.body)}</textarea>
    <div class="hs-compose-preview" id="hsComposePreview">${draft.media ? (draft.mediaType.startsWith('video') ? `<video src="${draft.media}" muted controls></video>` : `<img src="${draft.media}" alt="">`) + '<br><button type="button" class="button small" data-hs="compose-clear">Remove</button>' : ''}</div>
    <div class="hs-compose-bar"><label class="button small">${ICON('plus').replace('class="ico"', 'class="ico" style="width:16px;height:16px;vertical-align:-3px;margin-right:4px"')}Photo or video<input type="file" name="file" accept="image/png,image/jpeg,image/gif,image/webp,video/mp4,video/webm"></label>
    <input name="link" placeholder="Add a link (https://…)" value="${esc(draft.link)}" autocomplete="off"><button class="button primary">Post</button></div></div></form>`
  window.explorePage = function () {
    let posts = basePosts.slice()
    if (exploreTab === 'following') posts = posts.filter(p => state.following.includes(p.author) || p.own)
    posts = posts.filter(p => window.hsPlaceOk(p.author))
    if (exploreTab === 'new') posts.sort((a, b) => 0) // server already sends newest first
    if (exploreTab === 'for-you') {
      // CLUE: ranked by server/recs.js (interests by meaning, what you engage with, who you follow/talked to, freshness). Never filters anything out.
      const s = p => p.own ? 1e3 - basePosts.indexOf(p) : (recOf('posts', p.id) || { s: -99 }).s
      posts = posts.slice().sort((a, b) => s(b) - s(a))
    }
    const tab = (id, label) => `<button class="${exploreTab === id ? 'active' : ''}" data-exploretab="${id}">${label}</button>`
    if (exploreTab === 'people' && window.hsPeopleTab) return `<div class="page active">${pageHead('Explore', 'Things people are making, sharing, collecting and talking about.')}
      <div class="feed-toolbar"><div class="feed-tabs">${tab('for-you', 'For you')}${tab('people', 'People')}${tab('following', 'Following')}${tab('new', 'Recent')}</div><div class="hs-placebar">${placeChips().replace('<span class="hs-chipsep"></span>', '')}</div></div>${window.hsPeopleTab()}</div>${footer()}`
    return `<div class="page active">${pageHead('Explore', 'Things people are making, sharing, collecting and talking about.')}
      ${composer()}
      <div class="feed-toolbar"><div class="feed-tabs">${tab('for-you', 'For you')}${tab('people', 'People')}${tab('following', 'Following')}${tab('new', 'Recent')}</div><div class="hs-placebar">${placeChips().replace('<span class="hs-chipsep"></span>', '')}</div></div>
      ${posts.length ? `<div class="hs-masonry">${posts.map(masonryCard).join('')}</div>` : `<div class="hs-empty"><strong>${exploreTab === 'following' ? 'Nothing from people you follow yet' : place !== 'anywhere' ? 'Nothing from ' + esc(placeLabel()) + ' yet' : 'Nothing here yet'}</strong>${exploreTab === 'following' ? 'Follow people from their profile to see their posts here.' : 'Be the first to share something: writing, a photo, a video or a link.'}</div>`}
    </div>${footer()}`
  }
  window.savedPage = function () {
    const posts = basePosts.filter(p => state.saved.includes(p.id))
    return `<div class="page active">${pageHead('Saved', 'Posts you want to come back to.')}${posts.length ? `<div class="hs-masonry">${posts.map(masonryCard).join('')}</div>` : '<div class="empty-state"><h2>Nothing saved yet</h2><p>Save a post from Explore and it will appear here.</p><button class="button" data-go="explore">Browse Explore</button></div>'}</div>${footer()}`
  }

  // ======================= HOME =======================
  // CLUE: Home must be worth opening when nobody else is online (docs/HELLOSAME_AI_BRIEF.md, Stage 2). Top to bottom: replies and news from
  //       people I know, one community with an input right there, posts nobody answered, more communities through their real posts.
  // CLUE: an empty section is not there at all, and no member counts, likes or live numbers appear on this page.
  let feat = null, adding = {} // the community on show stays put while you are on Home; adding = what you typed, per community
  const cut = (t, n) => { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n).replace(/\s+\S*$/, '') + '…' : t }
  const wordsOf = p => [realTitle(p), p.body].filter(Boolean).join(realTitle(p) && /[.!?]$/.test(realTitle(p)) ? ' ' : '. ') || (p.link ? host(p.link) : p.kind === 'video' ? 'A video' : 'A photo')
  // a post on Home: its title, then its text in the description font (public/dusk.css .hs-desc)
  const postWords = (p, n) => { const t = realTitle(p); return t && p.body ? `<span class="hm-words hm-title">${esc(cut(t, n))}</span> <span class="hm-words hs-desc">${esc(cut(p.body, n))}</span>` : `<span class="hm-words${p.body ? ' hs-desc' : ''}">${esc(cut(wordsOf(p), n))}</span>` }
  const whoOf = p => p.authorName || personById(p.author)?.name || p.author
  const groupOf = id => groups.find(g => g.id === id)
  const thumb = p => p.mediaData && p.kind !== 'video' ? `<img class="hm-pic" src="${esc(p.mediaData)}" alt="" loading="lazy">` : ''
  const face = (id, name) => `<img class="hm-face" src="${img('avatar:' + id, name)}" alt="">`
  function newsRow(id, name, did, words, postId, small) {
    return `<button class="hm-news" data-post="${esc(postId)}">${face(id, name)}<span><span class="hm-did"><b>${esc(name)}</b> ${esc(did)}</span><span class="hm-words">${esc(cut(words, 160))}</span><small>${esc(small)}</small></span></button>`
  }
  function homeNews() {
    const H = state.home || { replies: [], news: [] }
    const replies = H.replies.map(r => { const p = basePosts.find(x => x.id === r.post), n = personById(r.by)?.name || r.by; return p && newsRow(r.by, n, r.on === 'post' ? 'replied to your post' : 'replied to you', r.text, p.id, `On “${cut(wordsOf(p), 50)}” · ${r.time}`) })
    const news = H.news.map(id => { const p = basePosts.find(x => x.id === id), c = p && groupOf(p.community); return p && newsRow(p.author, whoOf(p), 'posted', wordsOf(p), p.id, (c ? `In ${c.name} · ` : '') + p.time) })
    return [...replies, ...news].filter(Boolean).slice(0, 6)
  }
  const openTo = c => c.visibility === 'public' || state.joined.includes(c.id)
  const postsIn = id => basePosts.filter(p => p.community === id) // newest first, like the server sends them
  function communityOrder() { // somewhere with posts first, then ones I'm in, then whichever was written in last
    const last = new Map(); basePosts.forEach((p, i) => { if (p.community && !last.has(p.community)) last.set(p.community, i) })
    return groups.filter(openTo).map((c, i) => ({ c, k: [last.has(c.id) ? 0 : 1, state.joined.includes(c.id) ? 0 : 1, last.get(c.id) ?? 1e6, i] })).sort((a, b) => a.k.map((x, i) => x - b.k[i]).find(Boolean) || 0).map(x => x.c)
  }
  function featured(c, shownAbove) {
    const all = postsIn(c.id), other = all.filter(p => !shownAbove.has(p.id)), posts = (other.length ? other : all).slice(0, 3), mine = state.joined.includes(c.id)
    return `<section class="hm-feat" aria-label="${esc(c.name)}"><div class="hm-about">
        <h1><button data-community="${esc(c.id)}">${esc(c.name)}</button></h1><p>${esc(c.description)}</p>
        <form data-hs="home-add" data-id="${esc(c.id)}"><label for="homeAdd">${posts.length ? 'Add to it' : 'Write the first post'}</label>
          <textarea id="homeAdd" name="body" rows="3" maxlength="5000" placeholder="What are you working on, or stuck on?">${esc(adding[c.id] || '')}</textarea>
          <div><button class="button primary">Post</button>${mine ? '' : '<small>Posting also joins you to this community.</small>'}</div></form></div>
      <div class="hm-latest">${posts.length ? posts.map(p => `<article><button class="hm-who" data-person="${esc(p.author)}">${face(p.author, whoOf(p))}<span><b>${esc(whoOf(p))}</b><small>${esc(p.time)}</small></span></button>
        <button class="hm-open" data-post="${esc(p.id)}">${thumb(p)}${postWords(p, 220)}</button></article>`).join('') : '<p class="hm-first">Nobody has posted here yet. The first post is what the next person will see.</p>'}</div></section>`
  }
  const unansweredCard = p => { const c = groupOf(p.community)
    return `<article class="hm-card"><button class="hm-who" data-person="${esc(p.author)}">${face(p.author, whoOf(p))}<span><b>${esc(whoOf(p))}</b><small>${c ? `In ${esc(c.name)} · ` : ''}${esc(p.time)}</small></span></button>
      <button class="hm-open" data-post="${esc(p.id)}">${thumb(p)}${postWords(p, 200)}<span class="hm-reply">${ICON('comment')}Reply</span></button></article>` }
  const communityTile = (c, posts) => `<article class="hm-card hm-comm"><h3><button data-community="${esc(c.id)}">${esc(c.name)}</button></h3><p>${esc(cut(c.description, 110))}</p>
      ${posts.map(p => `<button class="hm-line" data-post="${esc(p.id)}">${face(p.author, whoOf(p))}<span><b>${esc(whoOf(p))}</b> ${esc(cut(wordsOf(p), 90))}</span></button>`).join('')}</article>`
  const setupCard = () => me().onboarded === false && me().ageBand !== 'unknown'
    ? `<div class="dk-setup"><p><b>Look around first.</b> When you feel like it, add a thing you like and a photo so people can find you.</p><div><button class="button" data-hs4="setup">Add a bit about me</button><button class="hs-textlink" data-hs4="setup-no">No thanks</button></div></div>` : ''
  window.homePage = function () {
    const news = homeNews(), above = new Set([...(state.home?.replies || []).map(r => r.post), ...(state.home?.news || [])]), list = communityOrder()
    let c = list.find(x => x.id === feat); if (!c) { c = list[0]; feat = c ? c.id : null }
    const s = p => (recOf('posts', p.id) || { s: -99 }).s, inFeat = new Set(c ? postsIn(c.id).slice(0, 3).map(p => p.id) : [])
    const quiet = basePosts.filter(p => !p.own && !p.comments && !above.has(p.id) && !inFeat.has(p.id)).sort((a, b) => s(b) - s(a))
      .filter((p, i, l) => l.findIndex(x => x.author === p.author) === i).slice(0, 3) // three different people
    const shown = new Set([...above, ...inFeat, ...quiet.map(p => p.id)]), left = x => postsIn(x.id).filter(p => !shown.has(p.id)).slice(0, 2) // nothing appears twice on the page
    const more = list.filter(x => x !== c && left(x).length).slice(0, 12)
    const sec = (h, cls, inner) => `<section class="hm-sec"><h2>${h}</h2><div class="${cls}">${inner}</div></section>`
    return `<div class="page active hm-home">${news.length ? sec('Replies and news', 'hm-newslist', news.join('')) : ''}
      ${c ? featured(c, above) : `<section class="hm-none"><h1>Start the first community</h1><p>A community is a small group around one specific thing, like fixing up first cars or learning guitar from zero. There aren’t any here yet.</p><button class="button primary" data-go="create-community">Start one</button></section>`}
      ${quiet.length ? sec('Nobody has answered these yet', 'hm-grid three', quiet.map(unansweredCard).join('')) : ''}
      ${more.length ? sec('More communities', 'hm-grid', more.map(x => communityTile(x, left(x))).join('')) : ''}
      ${c ? setupCard() : ''}</div>${footer()}`
  }
  document.addEventListener('input', e => { const f = e.target.closest('form[data-hs="home-add"]'); if (f) adding[f.dataset.id] = e.target.value })
  document.addEventListener('submit', async e => {
    const f = e.target; if (f.dataset.hs !== 'home-add') return
    e.preventDefault()
    const id = f.dataset.id, box = f.querySelector('textarea'), body = box.value.trim(), btn = f.querySelector('button'); if (!body) return toast('Write something first.')
    btn.disabled = true
    try {
      if (!state.joined.includes(id)) await K.api('POST', `/api/communities/${encodeURIComponent(id)}/join`)
      await K.api('POST', '/api/posts', { body, communityId: id })
      delete adding[id]; if (box.isConnected) box.value = ''
      await K.refresh(); toast('Posted.')
    } catch (err) { btn.disabled = false; toast(err.message || 'Could not post.') }
  })

  // image helpers (downscale on the client before upload)
  const readAsDataURL = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(f) })
  async function downscale(file, maxW, maxH, crop) {
    if (file.type === 'image/gif') return readAsDataURL(file) // CLUE: canvas would drop the animation; server still caps the size
    const url = await readAsDataURL(file)
    const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url })
    let sx = 0, sy = 0, sw = im.naturalWidth, sh = im.naturalHeight
    if (crop) { const r = maxW / maxH; if (sw / sh > r) { const w = sh * r; sx = (sw - w) / 2; sw = w } else { const h = sw / r; sy = (sh - h) / 2; sh = h } }
    const k = Math.min(1, maxW / sw, maxH / sh), c = document.createElement('canvas')
    c.width = Math.round(sw * k); c.height = Math.round(sh * k)
    c.getContext('2d').drawImage(im, sx, sy, sw, sh, 0, 0, c.width, c.height)
    return c.toDataURL('image/jpeg', 0.86)
  }
  window.hsDownscale = downscale

  // ======================= PROFILE + PERSON =======================
  function profileShell({ p, accent, actions, stats, aside, main, live, why }) {
    return `<div class="page active hs-profile" style="--pa:${esc(accent || 'var(--accent)')}">
      <div class="hs-cover"><img src="${img('banner:' + p.id)}" alt=""></div>
      <div class="hs-phead"><img src="${img('avatar:' + p.id, p.name)}" alt=""><div class="hs-phead-main">${live ? '<span class="hs-live-badge"><i></i>Live now</span>' : ''}<h1>${esc(p.name)}</h1><p class="handle">@${esc(String(p.handle || p.id).replace('@', ''))}${placeText(p) ? ` · ${placeLine(p)}` : ''}</p>${why ? `<p class="hs-phead-why">${esc(why)}</p>` : ''}</div>${actions}</div>
      <div class="hs-pstats">${stats}</div>
      <div class="hs-pgrid"><aside>${aside}</aside><div>${main}</div></div></div>${footer()}`
  }
  window.profilePage = function () {
    const p = { ...me(), id: me().id }, tab = ['saved', 'met'].includes(params.tab) ? params.tab : 'posts', showMet = K.liveOn || (state.met || []).length // people already met stay findable
    const mine = basePosts.filter(x => x.own), saved = basePosts.filter(x => state.saved.includes(x.id))
    const list = tab === 'saved' ? saved : mine
    const main = `<div class="hs-tabs"><button class="${tab === 'posts' ? 'active' : ''}" data-hs="ptab" data-tab="posts">Posts</button><button class="${tab === 'saved' ? 'active' : ''}" data-hs="ptab" data-tab="saved">Saved</button>${showMet ? `<button class="${tab === 'met' ? 'active' : ''}" data-hs="ptab" data-tab="met">People you've met${(state.met || []).length ? ` <small>${state.met.length}</small>` : ''}</button>` : ''}</div>` +
      (tab === 'met' ? (window.hsMetList ? window.hsMetList() : '') : list.length ? `<div class="hs-masonry">${list.map(masonryCard).join('')}</div>` : `<div class="hs-empty"><strong>${tab === 'saved' ? 'Nothing saved yet' : 'No posts yet'}</strong>${tab === 'saved' ? 'Save posts from Explore to keep them here.' : 'Share what you are making or finding. It shows up here and on Explore.'}<br><br><button class="button" data-go="explore">Go to Explore</button></div>`)
    const comms = groups.filter(g => state.joined.includes(g.id))
    const aside = `<div class="hs-pcard"><h3>About</h3><p>${p.bio ? esc(p.bio) : '<span style="color:var(--muted)">Say a little about yourself in Edit profile.</span>'}</p></div>
      <div class="hs-pcard"><h3>Interests</h3><div class="hs-tags">${tags(p.interests) || '<span style="color:var(--muted)">None yet.</span>'}</div></div>
      ${comms.length ? `<div class="hs-pcard"><h3>Communities</h3>${comms.map(c => `<button class="side-community" data-community="${esc(c.id)}"><img src="${img(c.img)}" alt=""><span>${esc(c.name)}</span></button>`).join('')}</div>` : ''}
      <button class="button small" data-go="settings-connections">Connected accounts</button>`
    const stats = `<span><b>${state.followers || 0}</b>followers</span><span><b>${state.following.length}</b>following</span><span><b>${state.joined.length}</b>${state.joined.length === 1 ? 'community' : 'communities'}</span><span><b>${mine.length}</b>${mine.length === 1 ? 'post' : 'posts'}</span>`
    return profileShell({ p, accent: p.accent, live: L().live, actions: '<div class="hs-pactions"><button class="button primary" data-go="edit-profile">Edit profile</button><button class="button" data-go="settings">Settings</button><button class="button k-danger" data-k="logout">Log out</button></div>', stats, aside, main })
  }
  window.personPage = function () {
    const p = personById(params.id) || { id: params.id || '', name: 'Unknown person', handle: '', about: 'This account is not available.', interests: [], communityIds: [] }
    currentPerson = p
    const isMe = p.id === me().id, following = state.following.includes(p.id), requested = state.conversationRequests.includes(p.id), tab = params.tab || 'posts'
    const livePerson = (L().people || []).find(x => x.userId === p.id)
    const mineSet = lcSet(me().interests)
    let main = `<div class="hs-tabs">${['posts', 'interests', 'communities'].map(t => `<button class="${tab === t ? 'active' : ''}" data-persontab="${t}">${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}</div>`
    if (tab === 'interests') main += `<div class="profile-interest-grid">${p.interests.map(i => `<div class="interest-tile">${esc(i)}</div>`).join('') || '<p class="notice">No interests listed.</p>'}</div>`
    else if (tab === 'communities') { const rel = groups.filter(c => (p.communityIds || []).includes(c.id)); main += `<div class="community-grid">${rel.map(communityCard).join('') || '<p class="notice">No public communities are listed here yet.</p>'}</div>` }
    else { const posts = basePosts.filter(x => x.author === p.id); main += posts.length ? `<div class="hs-masonry">${posts.map(masonryCard).join('')}</div>` : '<p class="notice">No posts yet.</p>' }
    const actions = isMe ? '<div class="hs-pactions"><button class="button primary" data-go="edit-profile">Edit profile</button></div>' :
      // meaning scale tier 4: ONE primary action (Meet now if they're live, otherwise Follow); safety actions stay available but quiet
      `<div class="detail-side hs-pactions">${livePerson ? (L().pendingOut === livePerson.id ? '<button class="button primary" disabled>Requested…</button>' : `<button class="button primary" data-live="meet" data-id="${esc(livePerson.id)}">Meet now</button>`) : ''}<button class="button ${following || livePerson ? '' : 'primary'}" data-action="follow-person" data-id="${esc(p.id)}">${following ? 'Following' : 'Follow'}</button><button class="button" data-action="message-person" data-id="${esc(p.id)}">Message</button>${livePerson ? '' : `<button class="button" data-action="request-person" data-id="${esc(p.id)}" ${requested ? 'disabled' : ''}>${requested ? 'Request sent' : 'Request a conversation'}</button>`}<span class="hs-quiet-acts"><button class="hs-textlink" data-action="report-person" data-id="${esc(p.id)}">Report</button><button class="hs-textlink k-danger" data-k="block" data-id="${esc(p.id)}">Block</button></span></div>`
    const pr = isMe ? null : recOf('people', p.id)
    const aside = (pr && pr.why.length && state.settings.showMatchReasons !== false ? `<div class="hs-pcard hs-whycard"><h3>Why you two might get on</h3><ul>${pr.why.map(w => `<li>${esc(w)}</li>`).join('')}</ul></div>` : '') + `<div class="hs-pcard"><h3>About</h3><p>${esc(p.about || '') || '<span style="color:var(--muted)">No bio yet.</span>'}</p></div>
      <div class="hs-pcard"><h3>Interests</h3><div class="hs-tags">${tags(p.interests, mineSet) || '<span style="color:var(--muted)">None listed.</span>'}</div>${p.overlap ? `<p style="margin-top:12px;font-size:15px">In common: ${esc(p.overlap)}</p>` : ''}</div>`
    const nPosts = basePosts.filter(x => x.author === p.id).length
    const stats = `<span><b>${p.interests.length}</b>interests</span><span><b>${(p.communityIds || []).length}</b>${(p.communityIds || []).length === 1 ? 'community' : 'communities'}</span><span><b>${nPosts}</b>${nPosts === 1 ? 'post' : 'posts'}</span>`
    const why = pr && state.settings.showMatchReasons !== false ? (pr.why || []).find(w => !/^New to hellosame$/.test(w)) : ''
    return `<div class="breadcrumb" style="margin-top:14px"><button data-go="home">Home</button> / <span>${esc(p.name)}</span></div>` + profileShell({ p, accent: p.accent, live: !!livePerson, actions, stats, aside, main, why })
  }

  // ======================= ROOMS: create / edit, detail =======================
  const THEMES = ['#b8a0f2', '#e0a458', '#4fb3a9', '#e46e70', '#7ab88a', '#6f8fe8', '#d98bd0', '#c9c46a']
  const roomCache = (window.hsRoomCache = {})
  // ---- room cover picker (camera snapshot / upload / profile picture / theme) ----
  let cov = null, coverCam = null
  const COVER_MODES = [['camera', 'Take a photo'], ['upload', 'Upload'], ['avatar', 'My profile picture'], ['theme', 'Colour only']]
  function initCov(editing) {
    if (cov && cov.forParams === params) return
    stopCoverCam()
    cov = { forParams: params, mode: editing ? (editing.coverKind === 'image' ? 'upload' : editing.coverKind || 'theme') : 'avatar', data: null, existing: editing?.coverUrl || '' }
  }
  const coverSeg = () => COVER_MODES.map(([m, t]) => `<button type="button" class="${cov.mode === m ? 'on' : ''}" data-hs="cover-mode" data-m="${m}">${t}</button>`).join('')
  function drawCoverBox() {
    const box = document.getElementById('hsCoverBox'); if (!box || !cov) return
    document.getElementById('hsCoverSeg').innerHTML = coverSeg()
    const shown = cov.data || ((cov.mode === 'upload' || cov.mode === 'camera') && cov.existing)
    if (cov.mode === 'camera' && !cov.data) { box.innerHTML = `<div class="hs-cover-cam"><video id="hsCoverVideo" class="self" autoplay playsinline muted></video><div class="hs-cover-count" id="hsCoverCount"></div></div><div style="margin-top:10px;display:flex;gap:8px"><button type="button" class="button primary small" data-hs="cover-snap">Take photo</button><button type="button" class="button small" data-hs="cover-snap" data-delay="3">3-second timer</button></div>`; startCoverCam() }
    else if (cov.mode === 'camera' || cov.mode === 'upload') { stopCoverCam(); box.innerHTML = `${shown ? `<img class="hs-cover-shot" src="${esc(shown)}" alt="Cover">` : ''}<div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap">${cov.mode === 'camera' ? '<button type="button" class="button small" data-hs="cover-retake">Retake</button>' : ''}<label class="button small">${shown ? 'Choose another image' : 'Choose an image'}<input type="file" class="hs-file" data-hs-file="cover" accept="image/png,image/jpeg,image/gif,image/webp"></label></div>` }
    else if (cov.mode === 'avatar') { stopCoverCam(); box.innerHTML = `<div class="hs-upload-row"><img src="${img('avatar:' + me().id, me().name)}" alt="">${me().avatarUrl ? '<span class="hs-fine">Your profile picture is the cover. If you change it later, the cover changes too.</span>' : '<span class="hs-fine">You have no profile picture yet, so this shows your initial. Add one in Edit profile.</span>'}</div>` }
    else { stopCoverCam(); box.innerHTML = '<p class="hs-fine" style="margin:0">The cover is your theme colour with the room name on it.</p>' }
    drawRoomPreview()
  }
  async function startCoverCam() {
    if (coverCam) { const v = document.getElementById('hsCoverVideo'); if (v) v.srcObject = coverCam; return }
    try { coverCam = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }) } catch { toast('Camera access was not allowed. You can upload an image instead.'); return }
    if (route !== 'create-room' || !cov || cov.mode !== 'camera' || cov.data) return stopCoverCam()
    const v = document.getElementById('hsCoverVideo'); if (v) v.srcObject = coverCam
  }
  function stopCoverCam() { coverCam?.getTracks().forEach(t => t.stop()); coverCam = null }
  function snapCover() {
    const v = document.getElementById('hsCoverVideo'); if (!v || !v.videoWidth) return toast('The camera is not ready yet.')
    const c = document.createElement('canvas'); c.width = 1280; c.height = 720
    const r = 16 / 9; let sw = v.videoWidth, sh = v.videoHeight, sx = 0, sy = 0
    if (sw / sh > r) { sx = (sw - sh * r) / 2; sw = sh * r } else { sy = (sh - sw / r) / 2; sh = sw / r }
    c.getContext('2d').drawImage(v, sx, sy, sw, sh, 0, 0, 1280, 720)
    cov.data = c.toDataURL('image/jpeg', 0.86); stopCoverCam(); drawCoverBox()
  }
  // kindred.js's newRoomForm merges this into the create/edit request
  window.hsRoomCover = function () {
    if (!cov) return {}
    if (cov.mode === 'avatar' || cov.mode === 'theme') return { coverKind: cov.mode }
    if (cov.data) return { coverKind: 'image', cover: cov.data }
    if (cov.existing) return { coverKind: 'image' }
    throw new Error(cov.mode === 'camera' ? 'Take a photo for the cover, or pick another cover option.' : 'Choose an image for the cover, or pick another cover option.')
  }
  function roomForm() {
    const editing = params.edit ? (openRooms.find(r => r.id === params.edit) || roomCache[params.edit]) : null
    // params.topic: "Start a room about this" from a post or person page pre-fills the name and tags
    const r = editing || { name: params.topicName || '', description: '', tags: params.topic ? String(params.topic).split(',').map(x => x.trim()).filter(Boolean).slice(0, 6) : [], theme: THEMES[0], rules: '', visibility: 'public', type: 'small', capacity: 6 }
    initCov(editing)
    const sw = THEMES.map(c => `<button type="button" class="hs-swatch ${c === r.theme ? 'on' : ''}" style="background:${c}" data-hs="room-theme" data-c="${c}" aria-label="Theme ${c}"></button>`).join('')
    const typeOpt = (v, t, d) => `<label class="hs-radio"><input type="radio" name="roomType" value="${v}" ${r.type === v ? 'checked' : ''} ${editing ? 'disabled' : ''}><b>${t}</b><small>${d}</small></label>`
    return `<div class="page active">${pageHead(editing ? 'Edit room' : 'Create a room', editing ? 'Changes show for everyone in the room straight away.' : 'Set the mood and the rules. You join as the host as soon as it is created.')}
      <div class="hs-editor"><form id="newRoomForm" class="form-layout">
        <div class="form-field"><label for="roomTitle">Room name</label><input id="roomTitle" required maxlength="80" value="${esc(r.name)}" placeholder="Give the conversation a name"></div>
        <div class="form-field"><label for="roomDescription">Description</label><textarea id="roomDescription" maxlength="400" placeholder="What are people gathering to talk about?">${esc(r.description)}</textarea></div>
        <div class="form-field"><label for="roomTopics">Tags, separated by commas</label><input id="roomTopics" class="setting-field" maxlength="200" value="${esc((r.tags || []).join(', '))}" placeholder="Up to 6, e.g. music, beginners welcome"></div>
        <div class="form-field"><label>Size</label><div class="hs-studio-right" style="gap:8px">${me().ageBand === 'adult' ? typeOpt('one', 'One-to-one', 'Exactly two people') : ''}${typeOpt('small', 'Small group', '3 to 6 people')}${typeOpt('large', 'Large room', '7 to 100 people. Video works best up to about 8 for now.')}</div></div>
        ${editing ? `<div class="form-field"><label>Capacity</label><p class="form-help">${r.capacity} people. Size and capacity cannot be changed after a room is created.</p></div>` : '<div class="form-field"><label for="roomCapacity">Maximum participants, including you</label><select id="roomCapacity" class="setting-field" style="max-width:240px"></select></div>'}
        <div class="form-field"><label>Who can find it</label><div class="option-row"><label class="option"><input type="radio" name="roomVis" value="public" ${r.visibility !== 'unlisted' ? 'checked' : ''}> Public, listed on Home</label><label class="option"><input type="radio" name="roomVis" value="unlisted" ${r.visibility === 'unlisted' ? 'checked' : ''}> Unlisted, invite link only</label></div></div>
        <div class="form-field"><label>Theme colour</label><div class="hs-swatches">${sw}<input type="color" id="roomThemePick" value="${esc(r.theme)}" title="Pick any colour"><input type="hidden" id="roomTheme" value="${esc(r.theme)}"></div></div>
        <div class="form-field"><label>Cover</label><div class="hs-seg" id="hsCoverSeg">${coverSeg()}</div><div id="hsCoverBox" style="margin-top:14px"></div>
          <div class="form-help">The cover is what people see on Home. Camera photos are saved the way others see you (not mirrored). Anyone can report a cover and moderators can remove it.</div></div>
        <div class="form-field"><label class="option" style="display:flex"><input type="checkbox" id="roomShowJoins" ${r.showJoins === false ? '' : 'checked'}> Show how many people have joined this room</label></div>
        <div class="form-field"><label for="roomRules">Rules (optional)</label><textarea id="roomRules" maxlength="600" style="min-height:90px" placeholder="Shown to people before they join">${esc(r.rules || '')}</textarea></div>
        <button class="button primary hs-btn-xl">${editing ? 'Save changes' : 'Create and join'}</button> <button type="button" class="button" data-go="${editing ? 'room-detail' : 'home'}">Cancel</button>
      </form><aside class="hs-preview-sticky"><p class="hs-fine" style="margin:0 0 10px">Preview on Home</p><div id="hsRoomPreview"></div></aside></div></div>${footer()}`
  }
  function roomDraft() {
    const v = id => document.getElementById(id)?.value || ''
    const type = document.querySelector('input[name=roomType]:checked')?.value || 'small'
    const editing = params.edit ? (openRooms.find(r => r.id === params.edit) || roomCache[params.edit]) : null
    const showJoins = document.getElementById('roomShowJoins')?.checked !== false
    const coverKind = !cov ? 'theme' : cov.mode === 'avatar' || cov.mode === 'theme' ? cov.mode : (cov.data || cov.existing) ? 'image' : 'theme'
    return { id: '', name: v('roomTitle') || 'Your room name', description: v('roomDescription'), tags: v('roomTopics').split(',').map(x => x.trim()).filter(Boolean).slice(0, 6), theme: v('roomTheme') || THEMES[0], type, capacity: editing ? editing.capacity : Number(v('roomCapacity')) || (type === 'one' ? 2 : 6), occupancy: 0, host: me().name, hostId: me().id, locked: false, coverKind, coverUrl: cov?.data || cov?.existing || '', joins: showJoins ? (editing?.joins || 0) : null }
  }
  function drawRoomPreview() { const el = document.getElementById('hsRoomPreview'); if (el) el.innerHTML = themedRoomCard(roomDraft()).replace(/ data-(room|person)="[^"]*"/g, '') }
  async function loadRoom(id) {
    if (roomCache[id] === undefined) { roomCache[id] = null; try { roomCache[id] = await K.api('GET', '/api/rooms/' + encodeURIComponent(id)) } catch { roomCache[id] = false } if (route === 'room-detail') render() }
  }
  window.roomPage = function () {
    const id = params.id, r = openRooms.find(x => x.id === id) || roomCache[id]
    if (!r) { if (roomCache[id] === undefined) loadRoom(id); if (roomCache[id] !== false) return `<div class="page active"><p class="notice">Loading room…</p></div>`; return `<div class="page active"><div class="hs-empty" style="margin-top:30px"><strong>This room is closed</strong>The host closed it, or the link is wrong.<br><br><button class="button" data-go="home">Back to Home</button></div></div>${footer()}` }
    currentRoom = r
    const occ = roomOcc(r), isHost = r.hostId === me().id, full = occ >= r.capacity
    const cover = roomCoverSrc(r), pct = Math.min(100, Math.round(occ / r.capacity * 100))
    const seats = `<div class="hs-rcap hs-rcap-lg"><span class="hs-rcap-text"><b>${occ}</b> / ${r.capacity} spots taken</span><span class="hs-rcap-bar"><i style="width:${pct}%"></i></span></div>`
    return `<div class="page active"><div class="breadcrumb" style="margin-top:14px"><button data-go="home">Home</button> / <span>${esc(r.name)}</span></div>
      <section class="hs-room-hero" style="--t:${esc(r.theme)}"><div>
        <span class="hs-kicker"><i></i>${r.type === 'one' ? 'One-to-one room' : r.type === 'small' ? 'Small group room' : 'Large room'}${r.visibility === 'unlisted' ? ' · Unlisted' : ''}${r.locked ? ' · Locked' : ''}</span>
        <h1>${esc(r.name)}</h1>${r.description ? `<p>${esc(r.description)}</p>` : ''}
        ${(r.tags || []).length ? `<div class="hs-tags">${tags(r.tags)}</div>` : ''}${seats}
        ${r.joins ? `<div class="hs-joins hs-joins-lg">${PEOPLE_ICO}${esc(joinsText(r.joins))}</div>` : ''}
        <button class="hs-room-host" data-person="${esc(r.hostId)}"><img src="${img('avatar:' + r.hostId, r.host)}" alt=""><span>Hosted by <b>${esc(r.host)}</b>${isHost ? ' (you)' : ''}</span></button>
      </div><div class="hs-room-actions">${cover ? `<img class="hs-room-cover" src="${esc(cover)}" alt="Room cover">` : ''}
        <button class="button primary hs-btn-xl" data-action="join-room" data-id="${esc(r.id)}" ${full || (r.locked && !isHost) ? 'disabled' : ''}>${full ? 'Room is full' : r.locked && !isHost ? 'Locked by the host' : isHost ? 'Join as host' : 'Join room'}</button>
        <button class="button" data-live="room-invite" data-id="${esc(r.id)}">Copy invite link</button>
        ${isHost ? `<button class="button" data-hs="room-edit" data-id="${esc(r.id)}">Edit room</button><button class="button k-danger" data-hs="room-close" data-id="${esc(r.id)}">Close room</button>` : `<button class="button subtle" data-hs="room-report" data-id="${esc(r.id)}">Report room</button>`}
      </div></section>
      <div class="hs-pgrid" style="padding:28px 0">${r.rules ? `<div class="hs-pcard"><h3>Rules</h3><p class="hs-rules">${esc(r.rules)}</p></div>` : '<div class="hs-pcard"><h3>Rules</h3><p>The host has not added rules. The community guidelines apply.</p></div>'}
        <div class="hs-pcard"><h3>How it works</h3><p>${isHost ? 'You are the host. Inside the room you can lock it, ask someone to mute, remove people and end the room.' : 'Before you join you can check your camera and microphone. Nobody sees or hears you until you press Join.'} Video is peer-to-peer, so rooms work best with up to about 8 people right now. Rooms close by themselves shortly after the last person leaves.</p></div></div>
    </div>${footer()}`
  }
  const _formPage = window.formPage
  window.formPage = function () { if (route === 'create-room') return roomForm(); if (route === 'edit-profile') return profileEditor(); return _formPage() }

  // ======================= EDIT PROFILE: appearance editor =======================
  // CLUE: `ed` holds unsaved appearance changes; kindred.js's editProfileForm calls window.hsAppearance() to get the PATCH body.
  const ACCENTS = ['#b8a0f2', '#e0a458', '#4fb3a9', '#e46e70', '#7ab88a', '#6f8fe8', '#d98bd0', '#f0efed']
  let ed = null
  function freshEd() {
    const p = me(), st = p.bannerStyle || {}
    return { forParams: params, avatar: null, clearAvatar: false, banner: null, mode: p.bannerUrl ? 'image' : st.type === 'gradient' ? 'gradient' : st.type === 'color' ? 'color' : 'default', a: st.a || '#2b4a6f', b: st.b || '#e0a458', angle: st.angle || 135, accent: p.accent || '', changed: false }
  }
  function previewImgs() {
    const p = me()
    const avatar = ed.avatar || (ed.clearAvatar ? K.iniImg(p.name) : img('avatar:' + p.id, p.name))
    const banner = ed.mode === 'image' ? (ed.banner || p.bannerUrl || K.gradImg('banner:' + p.id)) : ed.mode === 'default' ? K.gradImg('banner:' + p.id) : K.styleImg({ type: ed.mode, a: ed.a, b: ed.b, angle: ed.angle }, 'banner:' + p.id)
    return { avatar, banner }
  }
  function drawProfilePreview() {
    const el = document.getElementById('hsProfilePreview'); if (!el || !ed) return
    const { avatar, banner } = previewImgs(), name = document.getElementById('editName')?.value || me().name
    const ints = (document.getElementById('editInterests')?.value || '').split(',').map(x => x.trim()).filter(Boolean)
    el.style.setProperty('--pa', ed.accent || 'var(--accent)')
    el.innerHTML = `<div class="pv-cover"><img src="${banner}" alt=""></div><div class="pv-body"><img src="${avatar}" alt=""><h3>${esc(name)}</h3><p>@${esc(me().id)}</p><div class="hs-tags">${tags(ints.slice(0, 6))}</div></div>`
    const av = document.getElementById('hsAvatarThumb'); if (av) av.src = avatar
    const bn = document.getElementById('hsBannerThumb'); if (bn) bn.src = banner
  }
  function profileEditor() {
    if (!ed || ed.forParams !== params) ed = freshEd()
    const p = me(), seg = (m, t) => `<button type="button" class="${ed.mode === m ? 'on' : ''}" data-hs="banner-mode" data-m="${m}">${t}</button>`
    const acc = ACCENTS.map(c => `<button type="button" class="hs-swatch ${ed.accent === c ? 'on' : ''}" style="background:${c}" data-hs="accent" data-c="${c}" aria-label="Accent ${c}"></button>`).join('')
    return `<div class="page active">${pageHead('Edit profile', 'Choose what people see about you.')}<div class="hs-editor">
      <form id="editProfileForm" class="form-layout">
        <div class="form-field"><label>Profile picture</label><div class="hs-upload-row"><img id="hsAvatarThumb" alt=""><label class="button small">Upload a photo<input type="file" class="hs-file" data-hs-file="avatar" accept="image/png,image/jpeg,image/gif,image/webp"></label>${p.avatarUrl || ed.avatar ? '<button type="button" class="button small subtle" data-hs="avatar-clear">Remove</button>' : ''}</div><div class="form-help">Cropped to a square and resized in your browser before upload.</div></div>
        <div class="form-field"><label>Banner</label><div class="hs-seg">${seg('image', 'Image')}${seg('gradient', 'Gradient')}${seg('color', 'Solid colour')}${seg('default', 'Default')}</div>
          <div style="margin-top:14px">${ed.mode === 'image' ? `<div class="hs-upload-row"><img id="hsBannerThumb" class="wide" alt=""><label class="button small">Upload a banner<input type="file" class="hs-file" data-hs-file="banner" accept="image/png,image/jpeg,image/gif,image/webp"></label></div><div class="form-help">Wide images work best. Resized to at most 1800 px wide before upload.</div>`
            : ed.mode === 'gradient' ? `<div class="hs-swatches"><label class="hs-fine" style="margin:0">From <input type="color" data-hs-in="a" value="${ed.a}"></label><label class="hs-fine" style="margin:0">To <input type="color" data-hs-in="b" value="${ed.b}"></label><label class="hs-fine" style="margin:0;display:flex;gap:8px;align-items:center">Angle <input type="range" min="0" max="360" step="5" data-hs-in="angle" value="${ed.angle}"></label></div>`
            : ed.mode === 'color' ? `<div class="hs-swatches"><label class="hs-fine" style="margin:0">Colour <input type="color" data-hs-in="a" value="${ed.a}"></label></div>` : '<p class="form-help">A soft gradient generated from your handle.</p>'}</div></div>
        <div class="form-field"><label>Profile accent colour</label><div class="hs-swatches">${acc}<input type="color" data-hs-in="accent" value="${ed.accent || '#b8a0f2'}" title="Pick any colour"><button type="button" class="button small subtle" data-hs="accent" data-c="">Use site accent</button></div><div class="form-help">Used for your avatar ring, buttons and tags on your profile.</div></div>
        ${!K.liveOn || me().ageBand !== 'adult' ? '' : `<div class="form-field" id="hsLocation"><label>Location <span class="hs-fine">(optional, for the nearby filters)</span></label>
          <div class="hs-locrow"><select id="editCountry" class="setting-field"><option value="">No country</option>${COUNTRIES.map(([c, n]) => `<option value="${c}" ${me().country === c ? 'selected' : ''}>${flag(c)} ${esc(n)}</option>`).join('')}</select>
          <input id="editCity" class="setting-field" maxlength="60" list="hsCityList" placeholder="Town or city" value="${esc(me().city || '')}" autocomplete="address-level2"><datalist id="hsCityList">${cityOptions(me().country)}</datalist></div>
          <div class="hs-studio-right" style="gap:8px;margin-top:6px">${[['city', 'Town or city and country', 'People can find you with the town/city and country filters'], ['country', 'Country only', 'Your town stays private; you appear only in the country filter'], ['none', "Don't share", 'Nobody sees your location. You can still filter by it yourself']].map(([v, t, d]) => `<label class="hs-radio"><input type="radio" name="editLocShare" value="${v}" ${(me().locShare || 'none') === v ? 'checked' : ''}><b>${t}</b><small>${d}</small></label>`).join('')}</div>
          <div class="form-help">Typed by you. hellosame never uses GPS or your IP address for this.</div></div>`}
        <div class="form-field"><label for="editName">Display name</label><input id="editName" value="${esc(p.name)}" required maxlength="40"></div>
        <div class="form-field"><label for="editBio">About</label><textarea id="editBio" maxlength="600">${esc(p.bio)}</textarea></div>
        <div class="form-field"><label for="editInterests">Interests, separated by commas</label><input id="editInterests" class="setting-field" value="${esc((p.interests || []).join(', '))}"></div>
        <button class="button primary hs-btn-xl">Save profile</button> <button type="button" class="button" data-go="profile">Cancel</button>
      </form><aside class="hs-preview-sticky"><p class="hs-fine" style="margin:0 0 10px">Preview</p><div class="hs-preview-card" id="hsProfilePreview"></div></aside></div></div>${footer()}`
  }
  // towns other people already use in that country, so "Leeds" doesn't become "leeds" and "Leeds UK"
  const cityOptions = c => [...new Set(people.filter(p => p.country === c && p.city).map(p => p.city.trim()))].sort().map(x => `<option value="${esc(x)}">`).join('')
  window.hsLocation = function () {
    const el = document.getElementById('editCountry'); if (!el) return null
    const country = el.value, city = (document.getElementById('editCity')?.value || '').trim(), share = document.querySelector('input[name=editLocShare]:checked')?.value || 'none'
    if (country === (me().country || '') && city === (me().city || '') && share === (me().locShare || 'none')) return null
    if (share !== 'none' && !country) throw new Error('Choose a country, or pick "Don\u2019t share".')
    if (share === 'city' && !city) throw new Error('Type your town or city, or share only your country.')
    return { country, city, share }
  }
  window.hsAppearance = async function () {
    if (!ed || !ed.changed) return null
    const out = { profileAccent: ed.accent }
    if (ed.avatar) out.avatar = ed.avatar; else if (ed.clearAvatar) out.clearAvatar = true
    if (ed.mode === 'image') { if (ed.banner) out.banner = ed.banner }
    else { out.clearBanner = true; out.bannerStyle = ed.mode === 'default' ? { type: 'none' } : { type: ed.mode, a: ed.a, b: ed.b, angle: Number(ed.angle) } }
    if (ed.mode === 'image' && !ed.banner && !me().bannerUrl) { out.clearBanner = true; out.bannerStyle = { type: 'none' } }
    ed = null
    return out
  }
  const reEditor = () => {
    const ids = ['editName', 'editBio', 'editInterests', 'editCountry', 'editCity'], keep = Object.fromEntries(ids.map(id => [id, document.getElementById(id)?.value]))
    const share = document.querySelector('input[name=editLocShare]:checked')?.value
    render()
    for (const id of ids) { const el = document.getElementById(id); if (el && keep[id] !== undefined) el.value = keep[id] }
    if (share) { const r = document.querySelector(`input[name=editLocShare][value=${share}]`); if (r) r.checked = true }
  }

  // ======================= clicks / forms for data-hs =======================
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-hs]'); if (!b || b.tagName === 'FORM') return
    const a = b.dataset.hs
    if (a === 'ptab') { e.preventDefault(); go('profile', { tab: b.dataset.tab }) }
    else if (a === 'room-theme') { e.preventDefault(); document.getElementById('roomTheme').value = b.dataset.c; document.getElementById('roomThemePick').value = b.dataset.c; document.querySelectorAll('[data-hs="room-theme"]').forEach(x => x.classList.toggle('on', x === b)); drawRoomPreview() }
    else if (a === 'place') { e.preventDefault(); place = b.dataset.p; render() }
    else if (a === 'place-setup') { e.preventDefault(); go('edit-profile', { focus: 'location' }) }
    else if (a === 'cover-mode') { e.preventDefault(); cov.mode = b.dataset.m; drawCoverBox() }
    else if (a === 'cover-retake') { e.preventDefault(); cov.data = null; cov.existing = ''; drawCoverBox() }
    else if (a === 'cover-snap') {
      e.preventDefault(); let n = Number(b.dataset.delay) || 0; const el = document.getElementById('hsCoverCount')
      if (!n) return snapCover()
      const tick = () => { if (!document.getElementById('hsCoverVideo')) return; if (n === 0) { if (el) el.textContent = ''; return snapCover() } if (el) el.textContent = n; n--; setTimeout(tick, 1000) }; tick()
    }
    else if (a === 'room-report') { e.preventDefault(); window.__report = { type: 'room', id: b.dataset.id }; go('report') }
    else if (a === 'room-edit') { e.preventDefault(); go('create-room', { edit: b.dataset.id }) }
    else if (a === 'room-close') { e.preventDefault(); if (!confirm('Close this room? Anyone inside is sent out and the room disappears.')) return; K.api('DELETE', '/api/rooms/' + encodeURIComponent(b.dataset.id)).then(async () => { delete roomCache[b.dataset.id]; await K.refresh(false); go('home'); toast('Room closed.') }).catch(err => toast(err.message)) }
    else if (a === 'banner-mode') { e.preventDefault(); ed.mode = b.dataset.m; ed.changed = true; reEditor() }
    else if (a === 'accent') { e.preventDefault(); ed.accent = b.dataset.c; ed.changed = true; document.querySelectorAll('[data-hs="accent"]').forEach(x => x.classList.toggle('on', x === b && !!b.dataset.c)); drawProfilePreview() }
    else if (a === 'avatar-clear') { e.preventDefault(); ed.avatar = null; ed.clearAvatar = true; ed.changed = true; drawProfilePreview() }
    else if (a === 'compose-clear') { e.preventDefault(); draft.media = null; draft.mediaType = ''; const pv = document.getElementById('hsComposePreview'); if (pv) pv.innerHTML = '' }
  })
  document.addEventListener('input', e => {
    if (e.target.closest('#newRoomForm')) { if (e.target.id === 'roomThemePick') { document.getElementById('roomTheme').value = e.target.value; document.querySelectorAll('[data-hs="room-theme"]').forEach(x => x.classList.remove('on')) } drawRoomPreview() }
    if (e.target.closest('#editProfileForm')) { const k = e.target.dataset.hsIn; if (k && ed) { ed[k] = e.target.value; ed.changed = true } drawProfilePreview() }
    const f = e.target.closest('form[data-hs="compose"]'); if (f && e.target.name in draft) draft[e.target.name] = e.target.value
  })
  document.addEventListener('change', async e => {
    const t = e.target
    if (t.id === 'editCountry') { const dl = document.getElementById('hsCityList'); if (dl) dl.innerHTML = cityOptions(t.value) }
    if (t.closest && t.closest('#newRoomForm')) drawRoomPreview()
    if (t.dataset && t.dataset.hsFile === 'cover' && cov) {
      const f = t.files[0]; if (!f) return
      if (!/^image\/(png|jpeg|gif|webp)$/.test(f.type)) { toast('Use a PNG, JPEG, GIF or WebP image.'); return }
      try { cov.data = f.type === 'image/gif' ? await readAsDataURL(f) : await downscale(f, 1280, 720, true) } catch { return toast('Could not read that image.') }
      if (cov.data.length * 0.75 > 5 * 1024 * 1024) { cov.data = null; return toast('That image is too large (5 MB max).') }
      return drawCoverBox()
    }
    if (t.dataset && t.dataset.hsFile && ed) {
      const f = t.files[0]; if (!f) return
      if (!/^image\/(png|jpeg|gif|webp)$/.test(f.type)) { toast('Use a PNG, JPEG, GIF or WebP image.'); return }
      try {
        const data = t.dataset.hsFile === 'avatar' ? await downscale(f, 512, 512, true) : await downscale(f, 1800, 900, false)
        if (data.length * 0.75 > (t.dataset.hsFile === 'avatar' ? 5 : 8) * 1024 * 1024) { toast('That image is still too large after resizing.'); return }
        if (t.dataset.hsFile === 'avatar') { ed.avatar = data; ed.clearAvatar = false } else { ed.banner = data; ed.mode = 'image' }
        ed.changed = true; drawProfilePreview()
      } catch { toast('Could not read that image.') }
    }
    if (t.name === 'file' && t.closest('form[data-hs="compose"]')) {
      const f = t.files[0]; if (!f) return
      if (f.size > 25 * 1024 * 1024) { toast('That file is over 25 MB.'); t.value = ''; return }
      try { draft.media = f.type.startsWith('image/') ? await downscale(f, 2000, 2000, false) : await readAsDataURL(f); draft.mediaType = f.type } catch { toast('Could not read that file.'); return }
      const pv = document.getElementById('hsComposePreview'); if (pv) pv.innerHTML = (f.type.startsWith('video') ? `<video src="${draft.media}" muted controls></video>` : `<img src="${draft.media}" alt="">`) + '<br><button type="button" class="button small" data-hs="compose-clear">Remove</button>'
    }
  })
  document.addEventListener('submit', async e => {
    const f = e.target; if (f.dataset.hs !== 'compose') return
    e.preventDefault()
    const body = draft.body.trim(), title = draft.title.trim(), link = draft.link.trim()
    if (!body && !draft.media && !link) return toast('Write something, or add a photo, video or link.')
    if (link && !/^https?:\/\//i.test(link)) return toast('Links need to start with http:// or https://')
    const btn = f.querySelector('button.primary'); if (btn) { btn.disabled = true; btn.textContent = 'Posting…' }
    try {
      await K.api('POST', '/api/posts', { title, body, link, media: draft.media })
      draft = { title: '', body: '', link: '', media: null, mediaType: '' }
      await K.refresh(); toast('Posted.')
    } catch (err) { toast(err.message || 'Could not post.'); if (btn) { btn.disabled = false; btn.textContent = 'Post' } }
  })

  // after every render: fill live previews on the editor pages
  const _render = window.render
  window.render = function () { if (!K.liveOn && ['create-room', 'room-detail', 'call'].includes(route)) { route = 'home'; params = {} } if (route !== 'home') feat = null; _render(); { const g = document.getElementById('sidebarCommunities')?.parentElement; if (g) g.hidden = !state.joined.length } try { if (route === 'create-room') drawCoverBox(); else { stopCoverCam(); if (cov) cov = null } if (route === 'edit-profile') { drawProfilePreview(); if (params.focus === 'location') document.getElementById('hsLocation')?.scrollIntoView({ block: 'center' }) } } catch (e) { console.error('hs afterRender', e) } }

  // shared with public/hs2.js
  window.HSU = { whyLine, recOf, L, me, img, personById, plural, tags, placeLine, placeText, placeChips, flag, countryName, COUNTRIES, norm, cityOptions, masonryCard, downscale, ICON, myPlace, getPlace: () => place }
  if (K.ready) render()
})()
;(function () { // Explore composer: one quiet line until you start writing (meaning scale: discovery leads, creating is one tap away)
  document.addEventListener('focusin', e => { const f = e.target.closest && e.target.closest('.hs-composer'); if (f) f.classList.add('open') })
})()
window.HS_MARK = `<svg class="hs-mark" viewBox="0 0 34 24" aria-hidden="true"><defs><clipPath id="hsMarkB"><circle cx="12" cy="12" r="10"/></clipPath></defs><circle class="lit" cx="22" cy="12" r="10" clip-path="url(#hsMarkB)"/><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="22" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="2.2"/></svg>`
;(function () { // the hellosame mark: two people, the overlap lit (public/look.css)
  const b = document.querySelector('.brand'); if (!b || b.querySelector('.hs-mark')) return
  b.setAttribute('aria-label', 'hellosame, go to Home')
  b.innerHTML = `<svg class="hs-mark" viewBox="0 0 34 24" aria-hidden="true"><defs><clipPath id="hsMarkA"><circle cx="12" cy="12" r="10"/></clipPath></defs>
    <circle class="lit" cx="22" cy="12" r="10" clip-path="url(#hsMarkA)"/><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="22" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="2.2"/></svg><span>hello<em>same</em></span>`
})()

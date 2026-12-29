// hellosame v18 page layer: the Connection Lattice, made visible. Loaded after hs2.js.
//   1. Explore > People: everyone in your age group, in the server's diversity-ranked order (server/lattice.js rerank), with
//      the reason, Follow, and "Not for me".
//   2. Posts lead to people: "People into this" + "Start a room about this" on every post.
//   3. Settings > Discovery > Your interests: what you said, what hellosame inferred (confidence + evidence, Add / Not me),
//      what you said isn't you (Undo), and vibe tags on your own interests (the user-approved links the lattice learns from).
//   4. v19 Resonance: "People into this" + "More like this" by MEANING (server/meaning.js, GET /api/meaning/near), and
//      Settings > "What hellosame understands about you": your sides, with "Don't match me on this".
// CLUE: nothing here computes scores. The server sends K.recs.people[id] = { s, rank, slot, why, hidden, feedback } and
//       state.interestModel. This file only shows them and sends the person's corrections back.
;(function () {
  'use strict'
  const U = window.HSU
  const { me, img, personById, plural, tags, placeLine, whyLine, recOf } = U
  const $ = s => document.querySelector(s)
  const api = (m, p, b) => K.api(m, p, b)
  const lc = s => String(s || '').toLowerCase().trim()
  const lcSet = a => new Set((a || []).map(lc))
  const model = () => state.interestModel || { explicit: [], inferred: [], rejected: [], vibes: {}, facets: [] }
  const ranked = () => people.filter(p => p.id !== me().id).map(p => ({ p, r: recOf('people', p.id) || {} }))
    .filter(x => !x.r.hidden).sort((a, b) => (a.r.rank ?? 1e6) - (b.r.rank ?? 1e6))

  // ---------- 1. Explore > People ----------
  function personCard(p, r) {
    const mine = lcSet(me().interests), following = state.following.includes(p.id)
    return `<article class="hs-pc" style="--pa:${esc(p.accent || 'var(--accent)')}">
      <button class="hs-pc-top" data-person="${esc(p.id)}" aria-label="View ${esc(p.name)}'s profile"><img class="hs-pc-av" src="${img('avatar:' + p.id, p.name)}" alt=""><span><b>${esc(p.name)}</b><small>@${esc(p.id)}</small></span></button>
      ${placeLine(p)}${whyLine(r)}
      ${p.about ? `<p class="hs-pc-about">${esc(p.about)}</p>` : ''}
      <div class="hs-tags">${tags((p.interests || []).slice(0, 6), mine)}</div>
      <div class="hs-pc-act"><button class="button small ${following ? '' : 'primary'}" data-action="follow-person" data-id="${esc(p.id)}">${following ? 'Following' : 'Follow'}</button><button class="button small" data-action="message-person" data-id="${esc(p.id)}">Message</button>
        <button class="hs-textlink" data-hs3="less" data-id="${esc(p.id)}" title="Show them less: they move to the end for 14 days">Not for me</button></div></article>`
  }
  window.hsPeopleTab = function () {
    let list = ranked()
    if (window.hsPlaceOk) list = list.filter(x => window.hsPlaceOk(x.p.id))
    const hiddenN = people.filter(p => (recOf('people', p.id) || {}).hidden).length
    const note = hiddenN ? `<p class="hs-fine">${plural(hiddenN, 'person', 'people')} you marked "Not for me" ${hiddenN === 1 ? 'is' : 'are'} left out for 14 days. <button class="hs-textlink" data-hs3="unhide-all">Show them again</button></p>` : ''
    if (!list.length) return `<div class="hs-empty"><strong>Nobody to show yet</strong>${people.length <= 1 ? 'You\u2019re one of the first people here. ' + (K.liveOn ? 'Invite a friend, or start a room and see who turns up.' : 'Put something up on Explore so the next person finds you.') : 'Try a wider area.'}</div>${note}`
    return `<p class="hs-fine hs-pc-lead">In an order that mixes close matches with people you wouldn't have searched for. <button class="hs-textlink" data-go="settings-discovery">Why these people?</button></p>
      <div class="hs-pcgrid">${list.slice(0, 60).map(x => personCard(x.p, x.r)).join('')}</div>${note}`
  }

  // ---------- 2. posts lead to people ----------
  function postPeople() {
    const p = basePosts.find(x => x.id === params.id), panel = $('#view .info-panel'); if (!p || !panel || $('#hsPostPeople')) return
    const topics = lcSet(p.interests)
    const into = ranked().filter(x => x.p.id !== p.author && (x.p.interests || []).some(i => topics.has(lc(i)))).slice(0, 6)
    const room = (p.interests || []).slice(0, 3)
    panel.insertAdjacentHTML('beforeend', `<div id="hsPostPeople" class="hs-postpeople"><h3 ${into.length ? '' : 'hidden'}>People into this</h3>
      ${into.length ? into.map(x => `<button class="hs-pp" data-person="${esc(x.p.id)}"><img src="${img('avatar:' + x.p.id, x.p.name)}" alt=""><span><b>${esc(x.p.name)}</b><small>${esc((x.p.interests || []).filter(i => topics.has(lc(i))).slice(0, 2).join(' · '))}</small></span></button>`).join('')
        : ''}
      ${room.length && K.liveOn ? `<button class="button small" data-hs3="room-about" data-topic="${esc(room.join(', '))}" data-name="${esc('Talking about ' + (p.title || room[0]).slice(0, 60))}">Start a room about this</button>` : ''}</div>`)
    meaningNear(p)
  }
  const nearCache = (window.hsNearCache = new Map())
  async function meaningNear(p) {
    let r = nearCache.get(p.id)
    if (!r) { try { r = await api('GET', '/api/meaning/near?kind=post&id=' + encodeURIComponent(p.id)) } catch { return } if (r.ready) { nearCache.set(p.id, r); setTimeout(() => nearCache.delete(p.id), 15e3) } }
    const box = $('#hsPostPeople'); if (!box || route !== 'post-detail' || params.id !== p.id || !r.ready) return
    const ppl = (r.people || []).map(x => ({ x, p: personById(x.id) })).filter(y => y.p)
    if (ppl.length) {
      box.querySelectorAll('.hs-pp, .hs-fine').forEach(n => n.remove())
      box.querySelector('h3').hidden = false; box.querySelector('h3').insertAdjacentHTML('afterend', ppl.map(({ x, p: q }) => `<button class="hs-pp" data-person="${esc(q.id)}"><img src="${img('avatar:' + q.id, q.name)}" alt=""><span><b>${esc(q.name)}</b><small>${esc(x.why || (q.interests || []).slice(0, 2).join(' \u00b7 '))}</small></span></button>`).join(''))
    }
    const more = (r.posts || []).map(id => basePosts.find(x => x.id === id)).filter(Boolean)
    if (more.length && !$('#hsMoreLike')) box.insertAdjacentHTML('afterend', `<div id="hsMoreLike" class="hs-postpeople"><h3>More like this</h3>
      ${more.map(m => `<button class="hs-ml" data-post="${esc(m.id)}"><b>${esc((window.hsRealTitle ? window.hsRealTitle(m) : m.title) || String(m.body || '').slice(0, 70) || 'Post')}</b><small>${esc((personById(m.author) || {}).name || (m.author === K.me?.id ? 'You' : ''))}</small></button>`).join('')}</div>`)
  }

  // ---------- 4. Settings: what hellosame understands about you (your sides) ----------
  const KIND = { interest: 'Interest', bio: 'Bio', post: 'Post', room: 'Room', event: 'Event', community: 'Community' }
  function sidesPanel() {
    const host = $('#hsInterests'), m = state.meaning || {}; if (!host || $('#hsSides') || !m.on) return
    const sides = m.sides || []
    host.insertAdjacentHTML('beforebegin', `<div class="setting-block" id="hsSides"><h3>What hellosame understands about you</h3>
      <p class="hs-fine">Read only from what you've published: your interests, bio, public posts, rooms, events and communities. Never your messages or calls. Each group is one side of you; people are matched side to side.</p>
      ${!m.ready ? '<p class="hs-fine">Still reading. This takes a few seconds after you post or edit your profile.</p>'
        : !sides.length ? '<p class="hs-fine">Nothing yet. Add interests, a bio or a post.</p>'
        : `<ul class="hs-sides">${sides.map(sd => `<li class="${sd.muted ? 'muted' : ''}"><div><b>${esc(sd.label)}</b><small>${sd.share}% of what you publish${sd.muted ? ' \u00b7 not used for matching' : ''}</small>
            <ul>${sd.items.map(it => `<li><span class="hs-inf-lvl">${esc(KIND[it.kind] || '')}</span> ${esc(it.text)}</li>`).join('')}</ul></div>
            <button class="button small ${sd.muted ? '' : 'subtle'}" data-hs3="side-mute" data-i="${sd.i}" data-on="${sd.muted ? '' : '1'}">${sd.muted ? 'Match me on this again' : "Don't match me on this"}</button></li>`).join('')}</ul>`}</div>`)
  }

  // ---------- 3. Settings > Discovery > Your interests ----------
  let openVibe = null
  function interestsPanel() {
    const host = $('#hsRecReset'); if (!host || $('#hsInterests')) return
    const M = model(), vib = M.vibes || {}, learn = state.settings.learnFromKindred !== false
    const canonOf = s => lc(s)
    const vibeRow = i => {
      const c = canonOf(i), on = new Set(vib[c] || [])
      return `<div class="hs-int-row"><button class="hs-tag ${on.size ? 'shared' : ''}" data-hs3="vibe-open" data-c="${esc(i)}" aria-expanded="${openVibe === c}">${esc(i)}${on.size ? ` <small>${esc([...on].join(', '))}</small>` : ''}</button>
        ${openVibe === c ? `<div class="hs-vibes" role="group" aria-label="What is ${esc(i)} like?">${M.facets.map(f => `<button class="chip ${on.has(f) ? 'active' : ''}" data-hs3="vibe" data-c="${esc(i)}" data-f="${esc(f)}" aria-pressed="${on.has(f)}">${esc(f)}</button>`).join('')}<small class="hs-fine">Up to 3.</small></div>` : ''}</div>`
    }
    host.insertAdjacentHTML('beforebegin', `<div class="setting-block" id="hsInterests"><h3>Your interests</h3>
      <p style="color:var(--muted)">What you've told hellosame, and what it has worked out. Only you can see this page.</p>
      <h4 class="hs-int-h">On your profile</h4>
      <p class="hs-fine">Tap one to say what it's like. These vibe tags help people with different interests find each other: if two people call different things "atmospheric", their fans get suggested to each other.</p>
      <div class="hs-int-list">${(M.explicit || []).map(vibeRow).join('') || '<p class="hs-fine">No interests yet. <button class="hs-textlink" data-go="edit-profile">Add some</button></p>'}</div>
      <h4 class="hs-int-h">hellosame thinks you're into</h4>
      ${!learn ? '<p class="hs-fine">"Learn from my activity" is off, so nothing is being inferred.</p>' : (M.inferred || []).length ? `<ul class="hs-inf">${M.inferred.map(x => `<li><div><b>${esc(x.label)}</b> <span class="hs-inf-lvl ${esc(x.level)}">${esc(x.level)}</span><small>From ${esc(x.evidence || 'your activity')}</small></div>
          <div class="hs-inf-act"><button class="button small" data-hs3="int-add" data-c="${esc(x.concept)}">Add to profile</button><button class="button small subtle" data-hs3="int-reject" data-c="${esc(x.concept)}">Not me</button></div></li>`).join('')}</ul>` : '<p class="hs-fine">Nothing yet. It needs a few likes, follows or good conversations first, and it never guesses from one click.</p>'}
      ${(M.rejected || []).length ? `<h4 class="hs-int-h">You said these aren't you</h4><div class="hs-int-list">${M.rejected.map(x => `<span class="hs-tag">${esc(x.label)} <button class="hs-textlink" data-hs3="int-undo" data-c="${esc(x.concept)}">Undo</button></span>`).join('')}</div><p class="hs-fine">hellosame won't learn these from your activity again.</p>` : ''}
    </div>`)
  }

  // ---------- clicks ----------
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-hs3]'); if (!b) return
    e.preventDefault(); e.stopImmediatePropagation()
    const a = b.dataset.hs3
    try {
      if (a === 'less') { b.disabled = true; await api('POST', '/api/recs/feedback', { id: b.dataset.id, verdict: 'less' }); await K.refresh(); toast('Got it. You\u2019ll see them less.') }
      else if (a === 'unhide-all') { for (const p of people) if ((recOf('people', p.id) || {}).hidden) await api('POST', '/api/recs/feedback', { id: p.id, verdict: '' }); await K.refresh() }
      else if (a === 'room-about') go('create-room', { topic: b.dataset.topic, topicName: b.dataset.name })
      else if (a === 'vibe-open') { const c = lc(b.dataset.c); openVibe = openVibe === c ? null : c; rerenderPanel() }
      else if (a === 'vibe') {
        const c = lc(b.dataset.c), cur = new Set((model().vibes || {})[c] || []), f = b.dataset.f
        if (cur.has(f)) cur.delete(f); else { if (cur.size >= 3) return toast('Up to 3 per interest.'); cur.add(f) }
        const r = await api('PUT', '/api/me/vibes', { concept: b.dataset.c, facets: [...cur] })
        state.interestModel.vibes = { ...(state.interestModel.vibes || {}), [c]: r.facets }; rerenderPanel()
      }
      else if (a === 'int-add') { await api('POST', '/api/me/interests/feedback', { concept: b.dataset.c, verdict: 'add' }); await K.refresh(); toast('Added to your profile.') }
      else if (a === 'int-reject') { await api('POST', '/api/me/interests/feedback', { concept: b.dataset.c, verdict: 'reject' }); await K.refresh(); toast('Removed. hellosame won\u2019t learn that again.') }
      else if (a === 'side-mute') { b.disabled = true; await api('POST', '/api/me/sides/mute', { i: Number(b.dataset.i), on: !!b.dataset.on }); await K.refresh(); toast(b.dataset.on ? 'Okay. Nobody will be matched to you on that.' : 'Back on.') }
      else if (a === 'int-undo') { await api('POST', '/api/me/interests/feedback', { concept: b.dataset.c, verdict: 'undo' }); await K.refresh() }
    } catch (x) { toast(x.message || 'Something went wrong.'); b.disabled = false }
  }, true)
  function rerenderPanel() { $('#hsInterests')?.remove(); $('#hsSides')?.remove(); interestsPanel(); sidesPanel() }

  const _render = window.render
  window.render = function () {
    _render()
    try { if (route === 'post-detail') postPeople(); if (route === 'settings-discovery') { interestsPanel(); sidesPanel() } } catch (e) { console.error('hs3', e) }
  }
  if (K.ready) render()
})()
;(function () { // v20: your email, your trust, your warnings (docs/SAFETY_DESIGN.md). Only ever about YOU.
  'use strict'
  const $ = s => document.querySelector(s)
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
  const LEVEL = { new: 'New account', verified: 'Verified', trusted: 'Trusted', banned: 'Suspended' }
  const ACTION = { warning: 'Warning', cooldown: 'Break from random video', ban: 'Suspended' }
  function panel() {
    if (route !== 'settings-account' || $('#hsTrust')) return
    const p = state.profile || {}, t = p.trust || {}, host = document.querySelector('#view .setting-block'); if (!host) return
    const strikes = p.strikes || []
    host.insertAdjacentHTML('beforebegin', `<div class="setting-block hs-trust" id="hsTrust"><h3>Email and safety</h3>
      <form data-hs3form="email" class="hs-email-row"><label for="hsEmail">Email <span class="hs-fine">(never shown to anyone)</span></label>
        <div><input id="hsEmail" class="setting-field" type="email" maxlength="254" value="${esc(p.email || '')}" placeholder="you@example.com" autocomplete="email">
        <button class="button">${p.email && !p.emailVerified ? 'Resend link' : p.email ? 'Change' : 'Add email'}</button></div>
        <small class="hs-fine">${p.email ? (p.emailVerified ? '\u2713 Verified' : 'Not verified yet: check your inbox for the link.') : 'Needed to reset your password' + (t.gates ? ', send messages and meet people.' : '.')}</small></form>
      <div class="hs-trust-level"><b>${esc(LEVEL[t.level] || 'Account')}</b>${!K.liveOn ? '' : t.missing && t.missing.length ? `<span>Random video with strangers opens once you: ${t.missing.map(esc).join(' \u00b7 ')}.</span>` : t.can && t.can.random ? '<span>Everything is open to you, including random video.</span>' : ''}</div>
      ${strikes.length ? `<div class="hs-strikes"><b>Warnings on your account</b>${strikes.map(s => `<div class="hs-strike"><span>${esc(ACTION[s.action] || s.action)}: ${esc(s.reason)} <small>${esc(new Date(s.t).toLocaleDateString())}</small></span><button class="button small" data-hs3="appeal" data-id="${s.id}">Appeal</button></div>`).join('')}<small class="hs-fine">Warnings stop counting after 90 days.</small></div>` : ''}
    </div>`)
  }
  const _r = window.render
  window.render = function () { _r.apply(this, arguments); try { panel() } catch (e) { console.error('trust panel', e) } }
  document.addEventListener('submit', async e => {
    if (e.target.dataset.hs3form !== 'email') return
    e.preventDefault()
    try { await K.api('POST', '/api/me/email', { email: $('#hsEmail').value.trim() }); toast('Check your inbox for the link.'); await K.refresh() } catch (err) { toast(err.message || 'Could not send the email.') }
  }, true)
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-hs3="appeal"]'); if (!b) return
    const text = prompt('Tell a moderator why you think this was a mistake:'); if (!text) return
    try { await K.api('POST', '/api/appeals', { strikeId: Number(b.dataset.id), text }); toast('Appeal sent. A moderator will reply in your notifications.') } catch (err) { toast(err.message || 'Could not send the appeal.') }
  })
})()
;(function () { // v20: light / dark / system (public/theme.js). Settings > Appearance.
  const draw = () => {
    if (route !== 'settings-appearance' || document.getElementById('hsTheme') || !window.hsTheme) return
    const host = document.querySelector('#view .setting-block'); if (!host) return
    const cur = hsTheme.get(), opt = (v, t, d) => `<button class="hs-theme-opt ${cur === v ? 'on' : ''}" data-hstheme="${v}" aria-pressed="${cur === v}"><span class="hs-theme-sw ${v}"></span><b>${t}</b><small>${d}</small></button>`
    host.insertAdjacentHTML('beforebegin', `<div class="setting-block" id="hsTheme"><h3>Light or dark</h3><p>Video calls and rooms always stay dark, so faces stand out.</p>
      <div class="hs-theme-row">${opt('system', 'Match my device', 'Changes with your phone or computer')}${opt('light', 'Light', 'White')}${opt('dark', 'Dark', 'Dark grey')}</div></div>`)
  }
  const _r = window.render
  window.render = function () { _r.apply(this, arguments); try { draw() } catch (e) { console.error('theme panel', e) } }
  document.addEventListener('click', e => { const b = e.target.closest('[data-hstheme]'); if (!b) return; hsTheme.set(b.dataset.hstheme); document.getElementById('hsTheme')?.remove(); draw() })
})()
;(function () { // v20: when video uploads are off (production, until videos can be checked), file pickers only offer photos
  let videos = true
  fetch('/api/config').then(r => r.json()).then(c => { videos = c.videoUploads !== false; fix() }).catch(() => {})
  const fix = () => { if (videos) return; for (const i of document.querySelectorAll('input[type=file][accept*="video"]')) { i.accept = i.accept.split(',').filter(a => !/video/.test(a)).join(','); i.title = 'Photos only for now: videos can\u2019t be checked for safety yet' } }
  new MutationObserver(fix).observe(document.documentElement, { childList: true, subtree: true })
})()
;(function () { // search (server/search.js, POST /api/search): exact matches first, then things that mean something similar
  const U = window.HSU, LABEL = { person: 'People', community: 'Communities', post: 'Posts', event: 'Events' }
  let last = '', got = null, failed = false, n = 0
  async function ask(q) { const mine = ++n; last = q; got = null; failed = false; try { const r = await K.api('POST', '/api/search', { q }); if (mine === n) got = r } catch { if (mine === n) failed = true } if (mine === n && route === 'search') render() }
  const card = {
    person: id => { const p = people.find(x => x.id === id); return p && personCard(p) }, community: id => { const c = groups.find(x => x.id === id); return c && communityCard(c) },
    post: id => { const p = basePosts.find(x => x.id === id); return p && window.hsPostCard(p) },
    event: id => { const e = events.find(x => x.id === id); return e && `<article class="event-card"><div><h3><button data-event="${esc(e.id)}">${esc(e.title)}</button></h3><p>${esc(e.date || '')}${e.place ? ' \u00b7 ' + esc(e.place) : ''}</p></div></article>` },
  }, GRID = { person: 'people-grid', community: 'community-grid', post: 'hs-masonry', event: 'event-list' }
  const group = list => Object.keys(LABEL).map(k => { const c = list.filter(x => x.kind === k).map(x => card[k](x.id)).filter(Boolean); return c.length ? `<h3 class="hs-search-kind">${LABEL[k]}</h3><div class="${GRID[k]}">${c.join('')}</div>` : '' }).join('') // empty kinds are simply not there
  window.searchPage = function () {
    const q = String(params.q || '').trim(); if (!q) return `<div class="page active"><div class="page-head"><div><h1>Search</h1></div></div><p class="r3-note">Type a word, a name or a whole sentence in the box above.</p></div>${footer()}`
    if (q !== last) ask(q)
    const head = `<div class="page-head"><div><h1>\u201c${esc(q)}\u201d</h1></div></div>`
    if (failed) return `<div class="page active">${head}<div class="hs-empty"><strong>Search didn\u2019t load</strong>Check your connection and search again.</div></div>`
    if (!got) return `<div class="page active" aria-busy="true">${head}<p class="hs-fine">Searching\u2026</p></div>`
    const a = group(got.exact), b = group(got.close)
    return `<div class="page active">${head}${a}${b ? `<h2 class="section-title hs-search-close">${a ? 'Close to what you searched' : 'No exact matches, but these are close'}</h2>${b}` : ''}
      ${a || b ? '' : `<div class="hs-empty"><strong>Nothing about that yet</strong>Try fewer words, or post about it so the next person finds you.<br><button class="button primary" data-go="explore">Post about it</button></div>`}</div>`
  }
})()

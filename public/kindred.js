// hellosame data layer: sign-in, real data from the server, and every mutation (posts, comments, communities, events, DMs, settings...).
// Loaded AFTER public/app.js (the prototype UI) and BEFORE public/live.js (video).
// CLUE: app.js still owns all page rendering. This file (1) pours /api/bootstrap into the globals app.js renders from
//       (people, groups, basePosts, events, openRooms, state, seeded*), and (2) intercepts clicks/forms/changes in the CAPTURE phase,
//       sends them to the server, then refreshes. Nothing authoritative is stored in the browser.
// CLUE: if you rename a field in server/index.js bootstrap(), update apply() below and the render code patched in port.py.
// TODO(phase 7): Collections, Library, Projects; discovery that expands beyond known interests. TODO(scale): pagination of bootstrap.
(function () {
  'use strict'
  const css = document.createElement('style')
  css.textContent = `
  #authWrap{position:fixed;inset:0;z-index:2000;background:var(--bg,#0f0f10);display:flex;align-items:center;justify-content:center;padding:20px;overflow:auto}
  #authBox{width:100%;max-width:400px}
  #authBox h1{font-size:28px;margin:0 0 6px}
  #authBox p.sub{color:var(--muted,#a5a3a0);font-size:13px;margin:0 0 22px;line-height:1.5}
  #authBox .form-field{margin-bottom:14px}
  #authBox .err{color:var(--red,#e46e70);font-size:12px;min-height:16px;margin:8px 0}
  #authBox .swap{margin-top:16px;font-size:12px;color:var(--muted,#a5a3a0)}
  #authBox .swap button{background:none;border:0;color:var(--accent);padding:0;font-size:12px}
  .nbadge{position:absolute;top:5px;right:5px;min-width:15px;height:15px;border-radius:8px;background:var(--accent);color:#111;font-size:9px;font-weight:700;display:flex;align-items:center;justify-content:center;font-style:normal;padding:0 3px}
  .k-danger{border-color:color-mix(in srgb,var(--red) 55%,transparent)!important;color:var(--red)!important}`
  document.head.appendChild(css)

  // ---------- helpers ----------
  const K = (window.K = { me: null, commentIds: {}, unread: 0, ready: false })
  async function call(method, path, body) {
    const r = await fetch(path, { method, headers: { 'content-type': 'application/json' }, credentials: 'same-origin', body: body ? JSON.stringify(body) : undefined })
    let j = {}; try { j = await r.json() } catch {}
    return { s: r.status, j }
  }
  async function mut(method, path, body) {
    const r = await call(method, path, body)
    if (r.s === 401) { showAuth(); throw new Error('Please sign in again.') }
    if (r.s >= 400) throw new Error(r.j.error || 'Something went wrong.')
    return r.j
  }
  K.api = mut
  const hue = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % 360 }
  const svg = s => 'data:image/svg+xml;utf8,' + encodeURIComponent(s)
  const gradImg = key => { const h = hue(key); return svg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 100" preserveAspectRatio="none"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${h} 38% 30%)"/><stop offset="1" stop-color="hsl(${(h + 50) % 360} 34% 14%)"/></linearGradient></defs><rect width="160" height="100" fill="url(#g)"/></svg>`) }
  const iniImg = name => { const h = hue(name), ch = esc(String(name || '?').trim().slice(0, 1).toUpperCase() || '?'); return svg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="hsl(${h} 30% 28%)"/><text x="32" y="43" text-anchor="middle" font-family="system-ui,sans-serif" font-size="30" font-weight="600" fill="hsl(${h} 60% 78%)">${ch}</text></svg>`) }
  const silhouette = h => svg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="hsl(${h} 22% 24%)"/><circle cx="32" cy="25" r="10" fill="hsl(${h} 25% 46%)"/><path d="M12 58c2-12 10-18 20-18s18 6 20 18z" fill="hsl(${h} 25% 46%)"/></svg>`)
  const AVATAR_KEYS = ['personPurple', 'personViolet', 'animeRoom', 'darkMedia', 'catRoom']
  // CLUE: the prototype shipped stock photos in IMG. Replace them all with neutral art so no sample imagery remains.
  for (const k of Object.keys(IMG)) IMG[k] = AVATAR_KEYS.includes(k) ? silhouette(hue(k)) : gradImg(k)
  // CLUE: 'avatar:ID' / 'banner:ID' come from the person's real uploads or chosen style; 'theme:HEX' is a room's colour.
  //       They change whenever someone edits their profile, so apply() rewrites them on EVERY refresh (setPersonImgs).
  const themeImg = h => svg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 100" preserveAspectRatio="none"><defs><radialGradient id="r" cx=".2" cy=".1" r="1.2"><stop offset="0" stop-color="${h}"/><stop offset=".55" stop-color="${h}" stop-opacity=".55"/><stop offset="1" stop-color="#111" stop-opacity="1"/></radialGradient></defs><rect width="160" height="100" fill="#141316"/><rect width="160" height="100" fill="url(#r)"/></svg>`)
  const styleImg = (st, key) => {
    if (st && st.type === 'color' && st.a) return svg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 10" preserveAspectRatio="none"><rect width="16" height="10" fill="${st.a}"/></svg>`)
    if (st && st.type === 'gradient' && st.a && st.b) {
      const r = ((Number(st.angle) || 135) - 90) * Math.PI / 180, x = Math.cos(r) / 2, y = Math.sin(r) / 2
      return svg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 100" preserveAspectRatio="none"><defs><linearGradient id="g" x1="${0.5 - x}" y1="${0.5 - y}" x2="${0.5 + x}" y2="${0.5 + y}"><stop offset="0" stop-color="${st.a}"/><stop offset="1" stop-color="${st.b}"/></linearGradient></defs><rect width="160" height="100" fill="url(#g)"/></svg>`)
    }
    return gradImg(key)
  }
  const setPersonImgs = p => {
    IMG['avatar:' + p.id] = p.avatarUrl || iniImg(p.name)
    IMG['banner:' + p.id] = p.bannerUrl || styleImg(p.bannerStyle, 'banner:' + p.id)
  }
  const ensureImg = key => {
    if (!key || IMG[key]) return
    if (key.startsWith('theme:')) IMG[key] = themeImg(/^[0-9a-f]{6}$/i.test(key.slice(6)) ? '#' + key.slice(6) : '#b8a0f2')
    else if (key.startsWith('avatar:')) IMG[key] = iniImg(key.slice(7))
    else IMG[key] = key.startsWith('ini:') ? iniImg(key.slice(4)) : gradImg(key)
  }
  Object.assign(K, { iniImg, gradImg, styleImg, themeImg, hue, ensureImg })
  const fmtTime = ms => { const d = new Date(ms), n = new Date(); return d.toDateString() === n.toDateString() ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString([], { month: 'short', day: 'numeric' }) }
  const fill = (arr, items) => { arr.length = 0; arr.push(...items) }
  const setObj = (o, src) => { for (const k of Object.keys(o)) delete o[k]; Object.assign(o, src) }

  // ---------- pour server data into the prototype's globals ----------
  let signalsTimer = null
  function apply(d) {
    K.liveOn = d.liveEnabled !== false; document.documentElement.toggleAttribute('data-nolive', !K.liveOn) // the server refuses live things while this is off; every page leaves them out
    K.me = d.profile; state.interestModel = d.interestModel; state.meaning = d.meaning || { on: false, ready: false, sides: [] }; K.recs = d.recs || { people: {}, rooms: {}, posts: {}, events: {} }; K.commentIds = d.commentIds || {}; K.unread = d.unread || 0
    fill(people, d.people); fill(groups, d.groups); fill(basePosts, d.basePosts); fill(openRooms, d.rooms)
    fill(events, d.events.map(e => ({ ...e, date: e.startsAt ? new Date(e.startsAt).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : e.date })))
    setObj(seededComments, d.comments); setObj(seededReplies, d.replies); setObj(eventAttendeeSeed, d.eventAttendees)
    setObj(communityMessagesSeed, {}); setObj(eventDiscussionSeed, {}); setObj(defaultMessages, {})
    const msgs = {}; for (const [k, v] of Object.entries(d.messages)) msgs[k] = v.map(m => [m[0], m[1], fmtTime(m[2])])
    Object.assign(state, {
      shelves: d.shelves || [], things: d.things || {}, followedBoards: d.followedBoards || [], playingNow: d.playingNow || {}, pagesAt: d.pagesAt || {},
      profile: { ...d.profile }, settings: { ...d.settings }, accent: d.accent, joined: d.joined, following: d.following, followers: d.followers,
      rsvps: d.rsvps, met: d.met || [], likes: d.likes, saved: d.saved, conversationRequests: d.conversationRequests, blocked: d.blocked, messageContacts: d.messageContacts,
      notifications: d.notifications, messages: msgs, createdPosts: [], createdRooms: [], createdEvents: [], comments: {}, replies: {},
      communityMessages: Object.fromEntries(Object.entries(d.communityMessages).map(([k, v]) => [k, v.map(m => [m[0], m[1]])])),
      eventMessages: Object.fromEntries(Object.entries(d.eventMessages).map(([k, v]) => [k, v.map(m => [m[0], m[1]])]))
    })
    if (!signalsTimer) state.interestSignals = d.interestSignals || {}
    if (!messageTarget && d.messageContacts.length) messageTarget = d.messageContacts[0]
    if (d.accent === '#efe2b0') d.accent = state.accent = '#ff8a6b' // v22's cream default goes back to coral
    document.documentElement.style.setProperty('--accent', d.accent);
    for (const p of d.people) setPersonImgs(p)
    setPersonImgs({ id: d.profile.id, name: d.profile.name, avatarUrl: d.profile.avatarUrl, bannerUrl: d.profile.bannerUrl, bannerStyle: d.profile.bannerStyle })
    for (const g of d.groups) ensureImg(g.img)
    for (const p of d.basePosts) { ensureImg(p.img); ensureImg(p.avatar) }
    for (const e of d.events) ensureImg(e.img)
    for (const r of d.rooms) ensureImg(r.img)
    for (const g of d.groups) for (const m of g.memberList || []) ensureImg(m.avatar)
    document.querySelector('#headerAvatar') && (document.querySelector('#headerAvatar').src = IMG['avatar:' + d.profile.id])
  }
  // CLUE: one refresh at a time. A call made while one is running waits for a fresh one after it, so `await K.refresh()`
  //       always means "the data on screen is at least as new as this moment".
  let inflight = null, queued = null
  async function refreshOnce(rerender) {
    const r = await call('GET', '/api/bootstrap')
    if (r.s === 401) { showAuth(); return false }
    if (r.s !== 200) return false
    apply(r.j)
    if (rerender) safeRender()
    return true
  }
  function refresh(rerender = true) {
    if (!inflight) { inflight = refreshOnce(rerender).finally(() => { inflight = null }); return inflight }
    if (!queued) queued = inflight.catch(() => {}).then(() => { queued = null; return refresh(rerender) })
    return queued
  }
  K.refresh = refresh; K.redraw = () => safeRender()
  const NO_AUTO_RENDER = r => /^create-/.test(r) || r === 'edit-profile' || r === 'report' || r === 'settings-account'
  function safeRender() {
    if (NO_AUTO_RENDER(route) || document.getElementById('authWrap')) return
    const a = document.activeElement
    const keep = a && a.id && /^(INPUT|TEXTAREA)$/.test(a.tagName) ? { id: a.id, value: a.value, s: a.selectionStart, e: a.selectionEnd } : null
    const scroll = window.scrollY
    render()
    if (keep) { const el = document.getElementById(keep.id); if (el && !el.value) { el.value = keep.value; el.focus(); try { el.setSelectionRange(keep.s, keep.e) } catch {} } }
    window.scrollTo(0, scroll)
  }

  // ---------- sign in / sign up ----------
  const CFG = fetch('/api/config').then(r => r.json()).catch(() => ({}))
  const qs0 = new URLSearchParams(location.search), resetTok = qs0.get('reset'), verified = qs0.get('verified')
  if (resetTok || verified) history.replaceState(null, '', location.pathname) // tokens never stay in the address bar
  if (verified) setTimeout(() => toast({ 1: 'Email verified. Thank you!', expired: 'That link has expired. Send a new one from Settings.', taken: 'That email is already used by another account.' }[verified] || 'Done.'), 900)
  let tsWidget = null
  function mountTurnstile(c) {
    const box = document.getElementById('tsBox'); if (!box || !c.turnstileSiteKey) return
    const go = () => { try { tsWidget = window.turnstile.render(box, { sitekey: c.turnstileSiteKey, theme: 'auto' }) } catch {} }
    if (window.turnstile) return go()
    const sc = document.createElement('script'); sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; sc.async = true; sc.onload = go; document.head.appendChild(sc)
  }
  function showAuth(mode = 'login') {
    if (resetTok && mode === 'login' && !showAuth.didReset) { showAuth.didReset = true; mode = 'reset' }
    document.body.classList.add('booting')
    window.liveDisconnect && window.liveDisconnect()
    document.getElementById('authWrap')?.remove()
    const w = document.createElement('div'); w.id = 'authWrap'
    const signup = mode === 'signup'
    // the welcome side: what hellosame is, in true statements (no invented numbers or people)
    w.innerHTML = `<aside class="hs-welcome" aria-hidden="true"><svg class="hs-welcome-mark" viewBox="0 0 34 24"><defs><clipPath id="hsMarkW"><circle cx="12" cy="12" r="10"/></clipPath></defs><circle class="lit" cx="22" cy="12" r="10" clip-path="url(#hsMarkW)"/><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="22" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>
      <h2>Meet people who get <em>the thing you love.</em></h2>
      <p>Wander through things people love. Find out who else loves them. Say hello.</p></aside>
      <form id="authBox" data-kform="auth" autocomplete="on">
      <div class="brand hs-auth-brand">${window.HS_MARK || ''}<span>hello<em>same</em></span></div>
      <h1>${{ signup: 'Create your account', forgot: 'Reset your password', reset: 'Choose a new password' }[mode] || 'Welcome back'}</h1>
      <p class="sub">${{ signup: 'Pick a handle people can find you by. Your password is stored hashed and never shown to anyone.', forgot: 'We\u2019ll email you a link. It only works if your email was verified.', reset: 'This signs you out everywhere else.' }[mode] || 'Your people are where you left them.'}</p>
      ${mode === 'forgot' ? `<div class="form-field"><label>Your handle or email</label><input class="setting-field" name="who" required maxlength="254" autocomplete="username"></div>
        <div id="tsBox"></div><div class="err" id="authErr"></div><button class="button primary" style="width:100%">Email me a reset link</button>
        <div class="swap"><button type="button" data-k="auth-mode" data-mode="login">Back to sign in</button></div>`
      : mode === 'reset' ? `<div class="form-field"><label>New password</label><input class="setting-field" name="password" type="password" required minlength="8" maxlength="72" autocomplete="new-password" placeholder="At least 8 characters"></div>
        <div class="err" id="authErr"></div><button class="button primary" style="width:100%">Set new password</button>
        <div class="swap"><button type="button" data-k="auth-mode" data-mode="login">Back to sign in</button></div>`
      : `<div class="form-field"><label>Handle</label><input class="setting-field" name="handle" required minlength="3" maxlength="24" autocomplete="username" placeholder="letters, numbers, . _ -"></div>
      ${signup ? '<div class="form-field"><label for="authEmail">Email</label><input class="setting-field" id="authEmail" name="email" type="email" maxlength="254" autocomplete="email" placeholder="you@example.com"><small class="hs-fine">Never shown to anyone. Used to confirm it\u2019s you and to reset your password.</small></div>' : ''}
      ${signup ? '<div class="form-field"><label>Display name</label><input class="setting-field" name="name" maxlength="40" placeholder="What people see"></div>' : ''}
      ${signup ? '<div class="form-field"><label for="authDob">Date of birth</label><input class="setting-field" id="authDob" name="dob" type="date" required autocomplete="bday"><small class="hs-fine" id="dobHint">Never shown to anyone. You must be 13 or older. Under-18s and adults are kept in separate spaces.</small></div>' : ''}
      <div class="form-field"><label>Password</label><input class="setting-field" name="password" type="password" required minlength="${signup ? 8 : 1}" maxlength="72" autocomplete="${signup ? 'new-password' : 'current-password'}" placeholder="${signup ? 'At least 8 characters' : ''}"></div>
      <div id="tsBox"></div><div class="err" id="authErr"></div>
      <button class="button primary" style="width:100%">${signup ? 'Create account' : 'Sign in'}</button>
      ${signup ? '' : '<div class="swap"><button type="button" data-k="auth-mode" data-mode="forgot">Forgot your password?</button></div>'}
      <div class="swap" id="authNew" ${signup ? '' : 'hidden'}>${signup ? 'Already have an account? <button type="button" data-k="auth-mode" data-mode="login">Sign in</button>' : 'New here? <button type="button" data-k="auth-mode" data-mode="signup">Create an account</button>'}</div>`}
    </form>`
    w.dataset.mode = mode
    document.body.appendChild(w)
    tsWidget = null
    CFG.then(c => {
      if (c.signupsOpen === false) { if (mode === 'signup') return showAuth('login'); const n = w.querySelector('#authNew'); if (n) { n.textContent = 'New accounts are closed for now.'; n.hidden = false } }
      else w.querySelector('#authNew')?.removeAttribute('hidden')
      if (c.adultsOnly) { const hint = document.getElementById('dobHint'); if (hint) hint.textContent = 'Never shown to anyone. hellosame is for adults (18+) for now.' }
      const em = document.getElementById('authEmail'); if (em && c.requireEmail) em.required = true
      if (mode !== 'reset') mountTurnstile(c)
    })
    w.querySelector('input')?.focus()
  }
  async function submitAuth(form) {
    const mode = document.getElementById('authWrap').dataset.mode, f = Object.fromEntries(new FormData(form))
    const err = document.getElementById('authErr'); err.textContent = ''
    const ts = tsWidget !== null && window.turnstile ? window.turnstile.getResponse(tsWidget) : undefined
    if (mode === 'forgot') { const r = await call('POST', '/api/password/forgot', { who: f.who, turnstile: ts }); if (r.s !== 200) { err.textContent = r.j.error || 'Something went wrong.'; return } form.innerHTML = '<h1>Check your email</h1><p class="sub">If that account has a verified email, a reset link is on its way. It works for 1 hour.</p><div class="swap"><button type="button" data-k="auth-mode" data-mode="login">Back to sign in</button></div>'; return }
    if (mode === 'reset') { const r = await call('POST', '/api/password/reset', { token: resetTok, password: f.password }); if (r.s !== 200) { err.textContent = r.j.error || 'Something went wrong.'; return } showAuth('login'); setTimeout(() => toast('Password changed. Sign in with your new password.'), 50); return }
    const body = { handle: f.handle, password: f.password, turnstile: ts }
    if (mode === 'signup') { body.email = f.email; body.name = f.name; body.dob = f.dob; body.interests = String(f.interests || '').split(',').map(x => x.trim()).filter(Boolean) }
    const r = await call('POST', mode === 'signup' ? '/api/signup' : '/api/login', body)
    if (r.s !== 200) { err.textContent = r.j.error || 'Could not sign in.'; if (tsWidget !== null) try { window.turnstile.reset(tsWidget) } catch {} return }
    await enter()
  }
  async function enter() {
    document.getElementById('authWrap')?.remove()
    messageTarget = null
    if (!(await refresh(false))) return
    document.body.classList.remove('booting'); K.ready = true
    window.liveConnect && window.liveConnect()
    const qs = new URLSearchParams(location.search)
    if (qs.get('post')) go('post-detail', { id: qs.get('post') })
    else if (qs.get('event')) go('event-detail', { id: qs.get('event') })
    else if (qs.get('community')) go('community-detail', { id: qs.get('community'), tab: 'posts' })
    else if (qs.get('room')) go('room-detail', { id: qs.get('room') })
    else render()
    // CLUE: a new account meets a wall of words first (public/wall.js). One tap skips it, and someone who followed a link sees what they came for instead
    // CLUE: accounts from before age safety have no date of birth: ask once (public/hs2.js), then onboarding as usual
    if (state.profile && state.profile.ageBand === 'unknown' && window.hsAgeGate) window.hsAgeGate()
    else if (!qs.toString()) window.hsFirst?.()
    if (qs.toString()) history.replaceState(null, '', location.pathname + '#' + route)
  }
  async function logout() {
    try { await call('POST', '/api/logout') } catch {}
    document.getElementById('hsAgeGate')?.remove(); document.getElementById('hsOnboard')?.remove(); window.hsWallClose?.()
    window.liveDisconnect && window.liveDisconnect(); K.ready = false; route = 'home'; params = {}; showAuth('login')
  }

  // ---------- interest learning (signals saved to the server, debounced) ----------
  const _track = window.trackInterest
  window.trackInterest = function (p, w) { _track(p, w); clearTimeout(signalsTimer); signalsTimer = setTimeout(async () => { signalsTimer = null; try { await mut('PUT', '/api/me/signals', { signals: state.interestSignals }) } catch {} }, 2500) }
  const postById = id => basePosts.find(p => p.id === id)

  // ---------- notifications page (real) ----------
  window.notificationsPage = function () {
    const list = state.notifications || []
    const face = n => { const p = n.by && people.find(x => x.id === n.by); return p ? IMG['avatar:' + p.id] || iniImg(p.name) : iniImg(n.by ? n.title : 'hellosame') }
    const rows = list.map(n => `<button class="nt ${n.read ? '' : 'new'}" data-k="notif" data-kind="${esc(n.kind)}" data-ref="${esc(n.ref)}"><img src="${face(n)}" alt=""><span><b>${esc(n.title)}</b>${n.text ? `<i class="hs-desc">${esc(n.text)}</i>` : ''}</span><small>${esc(n.time)}</small></button>`).join('')
    return `<div class="page active">${pageHead('Notifications')}<div class="nt-list">${rows || '<div class="r3-empty"><h2>Nothing yet</h2><p>Messages, comments, new followers and guestbook lines show up here.</p></div>'}</div></div>${footer()}`
  }

  // ---------- click handling (capture phase: runs before the prototype's own handlers) ----------
  const SEL = 'button,[data-person],[data-community],[data-post],[data-event],[data-room],[data-like],[data-save],[data-share],[data-join],[data-rsvp],[data-go],[data-action],[data-homefilter],[data-exploretab],[data-communitytab],[data-eventtab],[data-persontab],[data-thread],[data-color],[data-k]'
  const copy = async text => { try { await navigator.clipboard.writeText(text); return true } catch { return false } }
  const linkTo = (kind, id) => `${location.origin}/?${kind}=${encodeURIComponent(id)}`
  const toggleIn = (arr, id, on) => on ? (arr.includes(id) ? arr : [...arr, id]) : arr.filter(x => x !== id)
  async function joinCommunityReal(id) {
    if (state.joined.includes(id)) return go('community-detail', { id, tab: 'posts' })
    const r = await mut('POST', `/api/communities/${id}/join`)
    await refresh(false)
    if (r.pending) { toast('Request sent. The owner will review it.'); return render() }
    go('community-detail', { id, tab: 'posts' })
  }
  const actions = {
    async 'leave-community'(b) { const id = b.dataset.id; await mut('POST', `/api/communities/${id}/leave`); await refresh(false); go('community-detail', { id, tab: 'posts' }); toast('You left the community.') },
    async 'follow-person'(b) { const id = b.dataset.id, on = !state.following.includes(id); state.following = toggleIn(state.following, id, on); render(); try { await mut('POST', '/api/follow', { id, on }) } catch (e) { await refresh(); throw e } toast(on ? 'Following' : 'Unfollowed') },
    async 'request-person'(b) { await mut('POST', '/api/requests', { to: b.dataset.id }); await refresh(); toast('Conversation request sent.') },
    async 'message-person'(b) { const id = b.dataset.id; messageTarget = id; if (!state.messageContacts.includes(id)) state.messageContacts.unshift(id); go('messages') },
    async 'join-room'(b) { window.liveJoinRoom ? window.liveJoinRoom(b.dataset.id) : toast('Video is not ready yet.') },
    async 'save-account'() { const name = ($('#accountName')?.value || '').trim(); if (!name) return toast('Display name is required.'); await mut('PATCH', '/api/me', { name, bio: state.profile.bio, interests: state.profile.interests }); await refresh(); toast('Display name updated.') },
    async 'demo-only'() { toast('This is not available yet.') },
    async 'report-person'(b) { window.__report = { type: 'person', id: b.dataset.id }; go('report') },
    async 'report-post'(b) { window.__report = { type: 'post', id: b.dataset.id }; go('report') },
    async 'share-event'(b) { const ok = await copy(linkTo('event', b.dataset.id)); toast(ok ? 'Event link copied.' : linkTo('event', b.dataset.id)) },
    async 'toggle-mic'() {}, async 'toggle-camera'() {}
  }
  const kactions = {
    async 'auth-mode'(b) { showAuth(b.dataset.mode) },
    async logout() { await logout() },
    async notif(b) {
      if (b.dataset.kind === 'moment') { const [what, id] = b.dataset.ref.split(':'); return go(what === 'thing' ? 'thing' : 'post-detail', { id }) }
      const { kind, ref } = b.dataset
      if (kind === 'message') { messageTarget = ref; go('messages') }
      else if (kind === 'reply') go('post-detail', { id: ref })
      else if (kind === 'event' || kind === 'event-reminder') go('event-detail', { id: ref })
      else if (kind === 'community') go('community-detail', { id: ref, tab: 'posts' })
      else if (kind === 'room') ref ? go('room-detail', { id: ref }) : go('home')
      else if (kind === 'space') ref === state.profile.id ? go('profile', { tab: 'space' }) : go('person-detail', { id: ref, tab: 'space' })
      else if (kind === 'shelf') go('thing', { id: ref })
      else if (kind === 'board') go('shelf', { id: ref })
      else if (kind === 'guestbook') go('profile', { tab: 'guestbook' })
      else if (kind === 'moderation') go('settings')
      else go('person-detail', { id: ref })
    },
    async approve(b) { await mut('POST', `/api/communities/${b.dataset.community}/approve`, { user: b.dataset.user, approve: b.dataset.yes === '1' }); await refresh(); toast(b.dataset.yes === '1' ? 'Approved.' : 'Declined.') },
    async 'community-post'() { go('create-post', { communityId: params.id }) },
    async 'delete-community'() { if (!confirm('Delete this community and all of its posts and chat? This cannot be undone.')) return; await mut('DELETE', `/api/communities/${params.id}`); await refresh(false); go('communities'); toast('Community deleted.') },
    async 'delete-post'() { if (!confirm('Delete this post? This cannot be undone.')) return; await mut('DELETE', `/api/posts/${params.id}`); await refresh(false); go('explore'); toast('Post deleted.') },
    async block(b) { if (!confirm('Block this person? You will no longer see each other.')) return; await mut('POST', '/api/blocks', { id: b.dataset.id, on: true }); await refresh(false); go('home'); toast('Blocked.') },
    async unblock(b) { await mut('POST', '/api/blocks', { id: b.dataset.id, on: false }); await refresh(); toast('Unblocked.') }
  }
  document.addEventListener('click', e => {
    const b = e.target.closest(SEL); if (!b) return
    const d = b.dataset
    const take = fn => { e.preventDefault(); e.stopImmediatePropagation(); Promise.resolve().then(fn).catch(err => toast(err.message || 'Something went wrong.')) }
    if (d.k) return kactions[d.k] && take(() => kactions[d.k](b))
    if (d.join) return take(() => joinCommunityReal(d.join))
    if (d.like) return take(async () => {
      const id = d.like, on = !state.likes.includes(id); state.likes = toggleIn(state.likes, id, on); if (on) trackInterest(postById(id), 2); render()
      try { await mut('POST', `/api/posts/${id}/like`, { on }) } catch (err) { await refresh(); throw err }
    })
    if (d.save) return take(async () => {
      const id = d.save, on = !state.saved.includes(id); state.saved = toggleIn(state.saved, id, on); if (on) trackInterest(postById(id), 2); render(); toast(on ? 'Saved' : 'Removed from saved')
      try { await mut('POST', `/api/posts/${id}/save`, { on }) } catch (err) { await refresh(); throw err }
    })
    if (d.share) return take(async () => { const ok = await copy(linkTo('post', d.share)); toast(ok ? 'Link copied.' : linkTo('post', d.share)) })
    if (d.rsvp) return take(async () => {
      const id = d.rsvp, on = !state.rsvps.includes(id); state.rsvps = toggleIn(state.rsvps, id, on); render()
      try { await mut('POST', `/api/events/${id}/rsvp`, { on }); await refresh(); toast(on ? 'You are going' : 'RSVP removed') } catch (err) { await refresh(); throw err }
    })
    if (d.color) return take(async () => { state.accent = d.color; document.documentElement.style.setProperty('--accent', d.color); await mut('PATCH', '/api/me/accent', { accent: d.color }) })
    if (d.action && actions[d.action]) return take(() => actions[d.action](b))
  }, true)

  // ---------- form handling ----------
  const val = sel => ($(sel)?.value || '').trim()
  const forms = {
    async auth(f) { await submitAuth(f) },
    async dmForm() {
      const text = val('#dmInput'); if (!text) return; if (!messageTarget) return toast('Pick a conversation first.')
      $('#dmInput').value = ''; await mut('POST', '/api/messages', { to: messageTarget, text }); await refresh()
    },
    async communityChatForm() { const text = val('#communityChatInput'); if (!text) return; $('#communityChatInput').value = ''; await mut('POST', `/api/communities/${currentCommunity?.id || params.id}/messages`, { text }); await refresh() },
    async commentForm() { const text = val('#commentInput'); if (!text) return; $('#commentInput').value = ''; await mut('POST', `/api/posts/${params.id}/comments`, { text }); trackInterest(postById(params.id), 3); await refresh() },
    async eventDiscussionForm() { const text = val('#eventDiscussionInput'); if (!text) return; $('#eventDiscussionInput').value = ''; await mut('POST', `/api/events/${currentEvent?.id || params.id}/messages`, { text }); await refresh() },
    async newPostForm() {
      const body = val('#postBody'); if (!body && !previewFile) return toast('Add some text or media first.')
      const communityId = params.communityId || null
      await mut('POST', '/api/posts', { title: val('#postTitle'), body, link: val('#postLink'), media: previewFile, communityId })
      previewFile = null; await refresh(false)
      if (communityId) go('community-detail', { id: communityId, tab: 'posts' }); else go('explore'); toast('Posted.')
    },
    async newRoomForm() {
      // CLUE: fields come from the room editor in public/hs.js. Creating a room AUTO-JOINS you as its host.
      const body = { name: val('#roomTitle'), description: val('#roomDescription'), tags: val('#roomTopics'), rules: $('#roomRules')?.value || '', theme: val('#roomTheme') || undefined, visibility: $('input[name=roomVis]:checked')?.value || 'public' }
      Object.assign(body, window.hsRoomCover ? window.hsRoomCover() : {}, { showJoins: $('#roomShowJoins') ? $('#roomShowJoins').checked : true })
      if (params.edit) {
        const id = params.edit; await mut('PATCH', `/api/rooms/${id}`, body); if (window.hsRoomCache) delete window.hsRoomCache[id]
        await refresh(false); go('room-detail', { id }); toast('Room updated.'); return
      }
      const type = $('input[name=roomType]:checked').value
      const r = await mut('POST', '/api/rooms', { ...body, type, capacity: Number($('#roomCapacity')?.value || 2) })
      await refresh(false); go('room-detail', { id: r.id })
      if (window.liveJoinRoom) window.liveJoinRoom(r.id, { direct: true })
    },
    async newCommunityForm() {
      const r = await mut('POST', '/api/communities', { name: val('#newCommunityName'), description: val('#newCommunityDesc'), topic: val('#newCommunityTopic'), visibility: $('input[name=communityVisibility]:checked').value })
      await refresh(false); go('community-detail', { id: r.id, tab: 'posts' })
    },
    async newEventForm() {
      const v = $('#newEventDate').value, startsAt = v ? new Date(v).toISOString() : null
      const where = window.hsEventBody ? window.hsEventBody() : { mode: $('input[name=eventPlace]:checked').value, venue: val('#newEventLocation') }
      const r = await mut('POST', '/api/events', { title: val('#newEventName'), description: val('#newEventDescription'), startsAt, dateLabel: v ? '' : 'Date to be confirmed', ...where })
      await refresh(false); go('event-detail', { id: r.id })
    },
    async editProfileForm() {
      const loc = window.hsLocation ? window.hsLocation() : null // validates before anything is saved
      await mut('PATCH', '/api/me', { name: val('#editName'), bio: $('#editBio').value, interests: $('#editInterests').value.split(',').map(x => x.trim()).filter(Boolean) })
      // CLUE: avatar/banner/accent come from the editor in public/hs.js (null when nothing changed)
      if (loc) await mut('PATCH', '/api/me/location', loc)
      const look = window.hsAppearance ? await window.hsAppearance() : null
      if (look) await mut('PATCH', '/api/me/appearance', look)
      await refresh(false); go('profile')
    },
    async reportForm(f) {
      const sels = f.querySelectorAll('select'), t = window.__report
      await mut('POST', '/api/reports', { type: t ? t.type : sels[0].value.toLowerCase(), id: t ? t.id : '', reason: sels[1].value, details: f.querySelector('textarea').value })
      window.__report = null; toast('Report sent. Thank you.'); go('home')
    },
    async pwForm(f) {
      const fd = Object.fromEntries(new FormData(f)); await mut('POST', '/api/me/password', { oldPassword: fd.oldPassword, newPassword: fd.newPassword }); f.reset(); toast('Password changed. Other devices were signed out.')
    },
    async delForm(f) {
      if (!confirm('Delete your account and everything you posted? This cannot be undone.')) return
      await mut('DELETE', '/api/me', { password: new FormData(f).get('password') }); window.liveDisconnect && window.liveDisconnect(); K.ready = false; showAuth('login')
    }
  }
  document.addEventListener('submit', e => {
    const f = e.target
    let h = f.dataset.kform ? forms[f.dataset.kform === 'auth' ? 'auth' : f.dataset.kform] : forms[f.id]
    if (f.matches('[data-reply-form]')) h = async () => {
      const id = f.dataset.post, parentId = (K.commentIds[id] || [])[Number(f.dataset.index)], text = f.querySelector('input[name=replyText]').value.trim(); if (!text || !parentId) return
      f.querySelector('input[name=replyText]').value = ''; await mut('POST', `/api/posts/${id}/comments`, { text, parentId }); trackInterest(postById(id), 4); await refresh()
    }
    if (!h) return
    e.preventDefault(); e.stopImmediatePropagation()
    Promise.resolve().then(() => h(f)).catch(err => { const a = document.getElementById('authErr'); if (a) a.textContent = err.message; else toast(err.message || 'Something went wrong.') })
  }, true)
  document.addEventListener('change', e => {
    const t = e.target
    if (t.dataset && t.dataset.setting) {
      const key = t.dataset.setting, on = t.checked
      mut('PATCH', '/api/me/settings', { [key]: on }).then(() => { if (key === 'discoverable' && !on && window.liveStop) window.liveStop(true) }).catch(err => { toast(err.message); refresh() })
    }
    if (t.id === 'accentColor') mut('PATCH', '/api/me/accent', { accent: t.value }).catch(() => {})
  }, true)

  // ---------- small additions to prototype pages (after every render) ----------
  const blockByTitle = title => [...document.querySelectorAll('.settings-content .setting-block')].find(b => (b.querySelector('h3')?.textContent || '').trim() === title)
  function afterRender() {
    if (!K.me) return
    const v = document.getElementById('view'); if (!v) return
    const av = document.getElementById('headerAvatar'); if (av) av.src = IMG['avatar:' + K.me.id] || iniImg(K.me.name)
    // unread badge
    const bell = document.querySelector('.header-actions [data-go="notifications"]')
    if (bell) { bell.style.position = 'relative'; bell.querySelector('.nbadge')?.remove(); if (K.unread > 0 && route !== 'notifications') bell.insertAdjacentHTML('beforeend', `<i class="nbadge">${K.unread > 9 ? '9+' : K.unread}</i>`) }
    if (route === 'notifications' && K.unread > 0) { K.unread = 0; mut('POST', '/api/notifications/read').then(() => { (state.notifications || []).forEach(n => { n.read = true }) }).catch(() => {}); bell?.querySelector('.nbadge')?.remove() }
    // chat threads stay scrolled to the newest message
    document.querySelectorAll('.chat-scroll').forEach(el => { el.scrollTop = el.scrollHeight })
    // controls with no behaviour behind them are disabled instead of pretending to work
    if (route.startsWith('settings')) document.querySelectorAll('.settings-content input[type=checkbox]:not([data-setting]), .settings-content input[type=radio]').forEach(i => { i.disabled = true; i.title = 'Not available yet' })
    if (route === 'settings-account') {
      const acc = blockByTitle('Account access'), del = blockByTitle('Deactivate or delete')
      if (acc) acc.innerHTML = `<h3>Password</h3><form data-kform="pwForm" style="max-width:340px"><label>Current password</label><input class="setting-field" name="oldPassword" type="password" required autocomplete="current-password"><label>New password</label><input class="setting-field" name="newPassword" type="password" required minlength="8" maxlength="72" autocomplete="new-password"><button class="button">Change password</button> <button type="button" class="button" data-k="logout">Log out</button></form>`
      if (del) del.innerHTML = `<h3>Delete account</h3><p>This permanently deletes your profile, posts, comments and messages you sent. It cannot be undone.</p><form data-kform="delForm" style="max-width:340px"><label>Confirm with your password</label><input class="setting-field" name="password" type="password" required autocomplete="current-password"><button class="button k-danger">Delete my account</button></form>`
    }
    if (route === 'settings-blocked') {
      const blk = blockByTitle('Blocked accounts'), list = state.blocked || []
      if (blk && list.length) blk.querySelector('.empty-state')?.replaceWith(Object.assign(document.createElement('div'), { innerHTML: list.map(b => `<div class="member-row"><img src="${iniImg(b.name)}" alt=""><div><strong>${esc(b.name)}</strong><small>@${esc(b.id)}</small></div><button class="button small" data-k="unblock" data-id="${esc(b.id)}">Unblock</button></div>`).join('') }))
    }
    if (route === 'person-detail') {
      const side = v.querySelector('.detail-side'); if (side && params.id) {
        if (params.id === K.me.id) side.querySelectorAll('[data-action="follow-person"],[data-action="request-person"],[data-action="message-person"],[data-action="report-person"]').forEach(x => x.remove())
        else if (!side.querySelector('[data-k="block"]')) side.insertAdjacentHTML('beforeend', `<button class="button subtle" data-k="block" data-id="${esc(params.id)}">Block</button>`) // hs.js already has one: never two
      }
    }
    if (route === 'community-detail') {
      const c = groups.find(x => x.id === params.id); if (c) {
        const tabs = v.querySelector('.detail-tabs'), tab = params.tab || 'posts'
        if (c.canManage && c.requests.length && tabs) tabs.insertAdjacentHTML('beforebegin', `<div class="info-panel" style="margin:16px 0"><h3>Requests to join</h3>${c.requests.map(r => `<div class="member-row"><img src="${iniImg(r.name)}" alt=""><div><strong>${esc(r.name)}</strong></div><button class="button small primary" data-k="approve" data-yes="1" data-community="${esc(c.id)}" data-user="${esc(r.id)}">Approve</button><button class="button small" data-k="approve" data-yes="0" data-community="${esc(c.id)}" data-user="${esc(r.id)}">Decline</button></div>`).join('')}</div>`)
        if (c.pending) { const jb = v.querySelector(`[data-join="${CSS.escape(c.id)}"]`); if (jb) { jb.textContent = 'Request sent'; jb.disabled = true } }
        if (tab === 'posts' && state.joined.includes(c.id)) { const g = v.querySelector('.post-grid'); g && g.insertAdjacentHTML('beforebegin', '<div style="margin:0 0 14px"><button class="button primary small" data-k="community-post">Post in this community</button></div>') }
        if (tab === 'about' && c.isOwner) v.querySelector('.info-panel')?.insertAdjacentHTML('beforeend', '<button class="button k-danger" style="margin-top:14px" data-k="delete-community">Delete community</button>')
      }
    }
    if (route === 'post-detail') { const p = postById(params.id); if (p && p.own) v.querySelector('.info-panel')?.insertAdjacentHTML('beforeend', '<button class="button k-danger" style="margin-top:10px" data-k="delete-post">Delete post</button>') }
    if (route === 'create-post' && params.communityId) { const c = groups.find(x => x.id === params.communityId); if (c) v.querySelector('.page-head p')?.append(` Posting in ${c.name}.`) }
    if (route === 'messages') {
      const hasThreads = (state.messageContacts || []).length > 0
      if (!hasThreads && !messageTarget) { const w = v.querySelector('.thread-window'); if (w) w.innerHTML = '<div class="empty-state" style="padding:40px"><h2>No conversations yet</h2><p>Open someone\u2019s profile and choose Message, or meet people live from Home.</p></div>' }
    }
  }
  const _render = window.render
  window.render = function () { _render(); try { afterRender() } catch (e) { console.error('afterRender', e) } }

  // ---------- start ----------
  async function init() {
    const r = await call('GET', '/api/bootstrap')
    if (r.s === 200) await enter(); else showAuth('login')
  }
  window.addEventListener('focus', () => { if (K.ready) refresh() })
  init()
})()

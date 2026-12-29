// hellosame v15 page layer, loaded after hs.js. Four features:
//   1. After-meet card (after a 1:1 call or a room) + "People you've met" (profile tab, data from /api/bootstrap `met`)
//   2. Onboarding after sign-up: interests -> location -> photo + bio (skippable; profile.onboarded)
//   3. Events: structured place (country + town), nearby chips, Going / Interested
//   4. Safety: Block on profiles/after calls, admin moderation page (route 'admin', KINDRED_ADMINS only)
// CLUE: helpers come from hs.js via window.HSU. Globals from the prototype (state, people, events, route, params, go, render,
//       footer, esc, IMG, currentEvent) are shared script globals.
;(() => {
  const U = window.HSU
  const { L, me, img, personById, plural, tags, placeLine, flag, countryName, COUNTRIES, norm, cityOptions } = U
  const $ = s => document.querySelector(s)
  const api = (m, p, b) => K.api(m, p, b)
  const avatarOf = (id, name) => img('avatar:' + id, name)
  const isFollowing = id => state.following.includes(id)

  // ======================= 1. AFTER-MEET CARD =======================
  let after = null // { kind: 'call' | 'room', label, secs, people: [{ userId, name }] }
  window.hsAfterMeet = info => {
    const ppl = (info.people || []).filter(p => p.userId && p.userId !== me().id && personById(p.userId))
    if (!ppl.length) return
    after = { ...info, people: ppl.slice(0, 12) }; drawAfter()
  }
  const liveConn = uid => (L().people || []).find(x => x.userId === uid)
  const durText = s => s < 60 ? 'less than a minute' : plural(Math.round(s / 60), 'minute', 'minutes')
  function afterPerson(p, big) {
    const prof = personById(p.userId) || { name: p.name, interests: [] }, live = liveConn(p.userId), f = isFollowing(p.userId)
    const shared = (prof.overlap || '').split(' · ').filter(Boolean)
    return `<div class="hs-af-person ${big ? 'big' : ''}">
      <button class="hs-af-av" data-person="${esc(p.userId)}"><img src="${avatarOf(p.userId, prof.name)}" alt=""></button>
      <div class="hs-af-who"><b>${esc(prof.name)}</b><small>@${esc(p.userId)}</small>${placeLine(prof)}${big && shared.length ? `<span class="hs-af-shared">You both like ${esc(shared.join(', '))}</span>` : ''}</div>
      <div class="hs-af-act">
        <button class="button ${f ? '' : 'primary'}" data-hs2="af-follow" data-id="${esc(p.userId)}">${f ? '✓ Following' : 'Follow'}</button>
        <button class="button" data-action="message-person" data-id="${esc(p.userId)}">Message</button>
        ${big && live ? `<button class="button" data-live="meet" data-id="${esc(live.id)}">Meet again</button>` : ''}
        ${big ? `<button class="button subtle" data-action="report-person" data-id="${esc(p.userId)}">Report</button><button class="button subtle k-danger" data-k="block" data-id="${esc(p.userId)}">Block</button>` : ''}
      </div></div>`
  }
  function drawAfter() {
    let el = $('#hsAfter')
    if (!after) { el?.remove(); return }
    if (!el) { el = document.createElement('div'); el.id = 'hsAfter'; el.className = 'hs-after-wrap'; document.body.appendChild(el) }
    const one = after.kind === 'call'
    el.innerHTML = `<div class="hs-after" role="dialog" aria-label="After your conversation">
      <button class="hs-x" data-hs2="af-close" aria-label="Close">×</button>
      <span class="hs-kicker"><i></i>${one ? 'Call ended' : 'You left the room'}</span>
      <h2>${one ? `You talked for ${durText(after.secs || 0)}` : `People you met in ${esc(after.label || 'the room')}`}</h2>
      <p class="hs-fine">${one ? 'Clicked? Follow or message them so you don\u2019t lose each other.' : 'Follow anyone you\u2019d like to see again.'} They\u2019re saved under <button class="hs-textlink" data-hs2="af-met">People you\u2019ve met</button> on your profile, which only you can see.</p>
      <div class="hs-af-list">${after.people.map(p => afterPerson(p, one)).join('')}</div>
      <div class="hs-af-foot">${one && L().live ? '<span class="hs-fine">You\u2019re still live. The next request will show in your dock.</span>' : '<span></span>'}<button class="button" data-hs2="af-close">Done</button></div>
    </div>`
  }
  const closeAfter = () => { after = null; drawAfter() }
  // anything that navigates away from the card (profile, message, meet, report, block) also closes it
  document.addEventListener('click', e => {
    if (e.target.closest('#hsAfter [data-person],#hsAfter [data-action],#hsAfter [data-live],#hsAfter [data-k]')) setTimeout(closeAfter, 0)
  }, true)
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && after) closeAfter() })

  // "People you've met" (profile tab). Only the owner ever receives this list.
  window.hsMetList = function () {
    const list = (state.met || []).filter(m => personById(m.id))
    if (!list.length) return '<div class="hs-empty"><strong>Nobody yet</strong>When you talk to someone one-on-one or share a room, they show up here so you can find them again. Only you can see this list.</div>'
    return `<p class="hs-fine" style="margin:0 0 14px">Only you can see this list.</p><div class="hs-met">${list.map(m => {
      const p = personById(m.id), f = isFollowing(m.id), live = liveConn(m.id)
      return `<div class="hs-met-row"><button class="hs-af-av" data-person="${esc(m.id)}"><img src="${avatarOf(m.id, p.name)}" alt=""></button>
        <div class="hs-af-who"><b>${esc(p.name)}</b><small>${m.kind === 'call' ? '1:1 video call' : 'In ' + esc(m.label || 'a room')} · ${esc(m.last)}${m.times > 1 ? ` · met ${m.times} times` : ''}</small>${placeLine(p)}</div>
        <div class="hs-af-act">${live ? `<button class="button primary" data-live="meet" data-id="${esc(live.id)}">Meet</button>` : ''}
          <button class="button ${f || live ? '' : 'primary'}" data-hs2="af-follow" data-id="${esc(m.id)}">${f ? '✓ Following' : 'Follow'}</button>
          <button class="button" data-action="message-person" data-id="${esc(m.id)}">Message</button>
          <button class="button subtle" data-hs2="met-hide" data-id="${esc(m.id)}" title="Remove from this list">Remove</button></div></div>`
    }).join('')}</div>`
  }

  // ======================= 2. ONBOARDING =======================
  // CLUE: NOT offered as choices (that would sort people into categories). Only used to spot a broad word and ask "which one?".
  const BROAD = ['Music', 'Movies', 'Gaming', 'Football', 'Basketball', 'Fitness', 'Running', 'Cooking', 'Travel', 'Art', 'Photography', 'Books', 'Tech', 'Fashion', 'Anime',
    'Pets', 'Hiking', 'Languages', 'Comedy', 'Science', 'Dance', 'Cars', 'Podcasts', 'Writing', 'Coffee', 'Board games', 'Gardening', 'Design', 'History', 'Skating', 'Art', 'Games', 'Video games', 'Film', 'Films', 'Reading', 'Sports', 'Food', 'Nature', 'Animals', 'Tv', 'Netflix', 'Memes', 'Movies']
  const broadSet = new Set(BROAD.map(x => x.toLowerCase()))
  let ob = null, obCam = null
  const stopObCam = () => { obCam?.getTracks().forEach(t => t.stop()); obCam = null }
  window.hsOnboard = function () {
    if (ob) return
    ob = { step: 0, interests: new Set(me().interests || []), extra: [], country: me().country || '', city: me().city || '', share: me().country ? (me().locShare || 'city') : 'city', avatar: null, cam: false, bio: me().bio || '' }
    drawOb()
  }
  function suggestions() {
    const n = new Map()
    for (const p of people) for (const i of p.interests || []) { const k = i.trim(); if (k) n.set(k, (n.get(k) || 0) + 1) }
    // only what real people here have written, most specific first among equals; never a preset list
    const picked = new Set([...ob.interests].map(x => x.toLowerCase()))
    return [...n].filter(([k]) => !picked.has(k.toLowerCase())).sort((a, b) => b[1] - a[1] || broadSet.has(a[0].toLowerCase()) - broadSet.has(b[0].toLowerCase())).map(x => x[0]).slice(0, 24)
  }
  function drawOb() {
    let el = $('#hsOnboard')
    if (!ob) { el?.remove(); document.body.classList.remove('hs-noscroll'); return }
    if (!el) { el = document.createElement('div'); el.id = 'hsOnboard'; el.className = 'hs-ob-wrap'; document.body.appendChild(el); document.body.classList.add('hs-noscroll') }
    if (ob.step === 1 && (!K.liveOn || me().ageBand !== 'adult')) ob.step = ob.back ? 0 : 2 // location is for adults only
    ob.back = false
    const steps = ['Been into anything lately?', 'Where are you?', 'Put a face to the name']
    const dots = steps.map((_, i) => `<i class="${i === ob.step ? 'on' : i < ob.step ? 'done' : ''}"></i>`).join('')
    let body = ''
    if (ob.step === 0) {
      const mine = [...ob.interests], sug = suggestions(), broad = mine.filter(x => broadSet.has(x.toLowerCase()))
      body = `<p class="hs-ob-sub">A song on repeat, a game you went back to, a place you keep walking past. One small thing is plenty.</p>
        <div class="form-field"><label for="obAdd">One thing you like</label>
        <form class="hs-ob-add" data-hs2form="ob-add"><input id="obAdd" class="setting-field" maxlength="30" placeholder="A band, a game, a craft, a place, a show… then Enter"><button class="button">Add</button></form></div>
        ${mine.length ? `<div class="hs-ob-chips hs-ob-mine">${mine.map(t => `<button class="chip active" data-hs2="ob-int" data-t="${esc(t)}" aria-label="Remove ${esc(t)}">${esc(t)} ×</button>`).join('')}</div>` : ''}
        ${broad.length ? `<p class="hs-ob-nudge">“${esc(broad[0])}” is a big one. Which ${esc(broad[0].toLowerCase())}? A name, a style, a favourite: the specific thing finds the people who really share it.</p>` : ''}
        ${sug.length ? `<p class="hs-fine hs-ob-suglabel">What people on hellosame are into right now</p><div class="hs-ob-chips">${sug.map(t => `<button class="chip" data-hs2="ob-int" data-t="${esc(t)}">+ ${esc(t)}</button>`).join('')}</div>` : ''}
        <div class="form-field hs-ob-love"><label for="obBio">Want to say more? (optional)</label><textarea id="obBio" maxlength="300" rows="3" placeholder="e.g. I record the hum of empty train stations at night.">${esc(ob.bio)}</textarea><small class="hs-fine">This becomes your bio. You can change it whenever you like.</small></div>
        <p class="hs-fine">${ob.interests.size > 12 ? 'Only the first 12 are kept.' : 'Write something or add at least one thing to continue.'}</p>`
    } else if (ob.step === 1) {
      body = `<p class="hs-ob-sub">So you can find people in your town or country with the nearby filters. You type it; hellosame never uses GPS or your IP address.</p>
        <div class="hs-locrow"><select id="obCountry" class="setting-field"><option value="">Choose a country</option>${COUNTRIES.map(([c, n]) => `<option value="${c}" ${ob.country === c ? 'selected' : ''}>${flag(c)} ${esc(n)}</option>`).join('')}</select>
        <input id="obCity" class="setting-field" maxlength="60" list="obCityList" placeholder="Town or city" value="${esc(ob.city)}"><datalist id="obCityList">${cityOptions(ob.country)}</datalist></div>
        <div class="hs-ob-share">${[['city', 'Town and country', 'Show up in both nearby filters'], ['country', 'Country only', 'Your town stays private'], ['none', "Don't share", 'Nobody sees it; you can still filter by it']].map(([v, t, d]) => `<label class="hs-radio"><input type="radio" name="obShare" value="${v}" ${ob.share === v ? 'checked' : ''}><b>${t}</b><small>${d}</small></label>`).join('')}</div>`
    } else {
      const pic = ob.avatar || (me().avatarUrl ? img('avatar:' + me().id) : '')
      body = `<p class="hs-ob-sub">People are far more likely to say hi to a real face. Take one now or upload one.</p>
        <div class="hs-ob-photo">
          <div class="hs-ob-circle">${ob.cam ? '<video id="obVideo" class="self" autoplay playsinline muted></video>' : pic ? `<img src="${pic}" alt="Your picture">` : `<img src="${K.iniImg(me().name || '?')}" alt="">`}</div>
          <div class="hs-ob-photo-btns">${ob.cam ? '<button class="button primary" data-hs2="ob-snap">Take photo</button><button class="button" data-hs2="ob-cam-off">Cancel</button>'
            : `<button class="button ${pic ? '' : 'primary'}" data-hs2="ob-cam">${pic ? 'Retake with camera' : 'Use my camera'}</button><label class="button hs-upload-btn">Upload a picture<input type="file" accept="image/png,image/jpeg,image/gif,image/webp" data-hs2file="ob-avatar" hidden></label>`}</div>
        </div>
`
    }
    const last = ob.step === 2
    el.innerHTML = `<div class="hs-ob" role="dialog" aria-label="Set up your profile">
      <div class="hs-ob-top"><span class="hs-ob-brand brand">${window.HS_MARK || ''}<span>hello<em>same</em></span></span><div class="hs-ob-dots">${dots}</div><button class="hs-textlink" data-hs2="ob-skip">Skip for now</button></div>
      <h1>${steps[ob.step]}</h1>${body}
      <div class="hs-ob-foot">${ob.step ? '<button class="button" data-hs2="ob-back">Back</button>' : '<span></span>'}
        <button class="button primary hs-btn-xl" data-hs2="ob-next">${last ? 'Finish' : 'Continue'}</button></div>
      <div class="err" id="obErr"></div></div>`
    if (ob.cam && obCam) { const v = $('#obVideo'); if (v) { v.srcObject = obCam; try { v.play()?.catch?.(() => {}) } catch {} } }
  }
  function keepObInputs() {
    if (!ob) return
    if ($('#obCountry')) { ob.country = $('#obCountry').value; ob.city = $('#obCity').value.trim(); ob.share = document.querySelector('input[name=obShare]:checked')?.value || 'none' }
    if ($('#obBio')) ob.bio = $('#obBio').value
  }
  async function finishOb(skip) {
    keepObInputs(); const err = $('#obErr')
    try {
      if (!skip) {
        if (ob.share !== 'none' && ob.country && ob.share === 'city' && !ob.city) ob.share = 'country'
        await api('PATCH', '/api/me', { name: me().name, bio: ob.bio.trim(), interests: [...ob.interests].slice(0, 12) })
        if (ob.country && me().ageBand === 'adult') await api('PATCH', '/api/me/location', { country: ob.country, city: ob.city, share: ob.share })
        if (ob.avatar) await api('PATCH', '/api/me/appearance', { avatar: ob.avatar })
      }
      await api('POST', '/api/me/onboarded')
    } catch (e) { if (err) err.textContent = e.message || 'Could not save. Try again.'; return }
    stopObCam(); ob = null; drawOb(); await K.refresh(); if (!skip) toast('You\u2019re all set. Welcome to hellosame!')
  }

  // ======================= 3. EVENTS =======================
  let evWhen = 'foryou', evType = 'all'
  const eventPlaceOk = e => {
    const p = U.getPlace(); if (p === 'anywhere') return true
    const m = U.myPlace(); if (e.mode !== 'in-person' || !m.country || e.country !== m.country) return false
    return p === 'country' || (!!e.city && norm(e.city) === norm(m.city))
  }
  const evPlaceText = e => e.mode === 'in-person' ? [e.venue, e.city, e.country ? countryName(e.country) : ''].filter(Boolean).join(', ') : 'Online'
  const evDate = e => { const d = e.startsAt ? new Date(e.startsAt) : null; return d ? { mon: d.toLocaleString([], { month: 'short' }), day: d.getDate(), time: d.toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' }) } : { mon: 'TBC', day: '?', time: 'Date to be confirmed' } }
  const rsvpBtns = (e, big) => {
    if (e.hostId === me().id) return `<span class="hs-pill-host">You're hosting</span>`
    const s = e.myStatus
    return `<div class="hs-rsvp ${big ? 'big' : ''}"><button class="${s === 'going' ? 'on' : ''}" data-hs2="rsvp" data-id="${esc(e.id)}" data-s="going">${s === 'going' ? '✓ Going' : 'Going'}</button><button class="${s === 'interested' ? 'on' : ''}" data-hs2="rsvp" data-id="${esc(e.id)}" data-s="interested">${s === 'interested' ? '★ Interested' : '☆ Interested'}</button></div>`
  }
  const counts = e => [e.going ? `<b>${e.going}</b> going` : '', e.interested ? `<b>${e.interested}</b> interested` : ''].filter(Boolean).join(' · ') || 'Be the first to say you\u2019re going'
  // the people are the point of an event: show who's going (people you follow first), not just a number
  function goingFaces(e) {
    const ids = (e.goingList || []).filter(id => id !== e.hostId), fol = new Set(state.following || [])
    if (!ids.length) return ''
    const sorted = ids.slice().sort((a, b) => fol.has(b) - fol.has(a)), show = sorted.slice(0, 6), known = ids.filter(id => fol.has(id))
    const nm = id => (people.find(p => p.id === id) || {}).name || (id === K.me?.id ? 'You' : id)
    return `<div class="hs-going">${show.map(id => `<button data-person="${esc(id)}" title="${esc(nm(id))}"><img src="${avatarOf(id, nm(id))}" alt="${esc(nm(id))}"></button>`).join('')}<span>${known.length ? `${esc(nm(known[0]))}${known.length > 1 ? ` and ${known.length - 1} more you follow` : ''} ${known.length > 1 ? 'are' : 'is'} going` : ''}</span></div>`
  }
  function eventCard(e) {
    const d = evDate(e)
    return `<article class="hs-ecard">
      <button class="hs-edate" data-event="${esc(e.id)}"><small>${esc(d.mon)}</small><b>${esc(d.day)}</b></button>
      <div class="hs-ebody"><span class="hs-etime">${esc(d.time)}</span>
        <h3><button data-event="${esc(e.id)}">${esc(e.title)}</button></h3>
        <p class="hs-eplace">${e.mode === 'in-person' ? `${flag(e.country)} ${esc(evPlaceText(e))}` : '💻 Online'}</p>
        ${U.whyLine(U.recOf('events', e.id))}
        <div class="hs-ehost"><button data-person="${esc(e.hostId)}"><img src="${avatarOf(e.hostId, e.host)}" alt=""></button><span>Hosted by <button data-person="${esc(e.hostId)}">${esc(e.host)}</button></span><span class="hs-ecount">${counts(e)}</span></div>
        ${goingFaces(e)}
      </div>
      <div class="hs-eside">${rsvpBtns(e)}</div></article>`
  }
  window.eventsPage = function () {
    const week = Date.now() + 7 * 86400e3
    let list = events.slice()
      .filter(e => evType === 'all' || e.mode === evType)
      .filter(e => evWhen === 'upcoming' || evWhen === 'foryou' || (evWhen === 'week' ? e.startsAt && e.startsAt < week : e.myStatus))
      .filter(eventPlaceOk)
    if (evWhen === 'foryou') { const s = e => (U.recOf('events', e.id) || { s: 0 }).s; list.sort((a, b) => s(b) - s(a)) }
    const chip = (v, cur, k, label) => `<button class="chip ${cur === v ? 'active' : ''}" data-hs2="${k}" data-v="${v}">${label}</button>`
    const pl = U.getPlace() !== 'anywhere' ? (window.hsPlaceLabel() || '') : ''
    return `<section class="page active">
      <div class="hs-homebar"><div><h1 class="hs-h1">Events</h1></div><div class="hs-homebar-r"><button class="button primary" data-go="create-event">＋ Create event</button></div></div>
      <div class="top-chipbar hs-wrapbar">${chip('foryou', evWhen, 'ev-when', 'For you')}${chip('upcoming', evWhen, 'ev-when', 'Soonest')}${chip('week', evWhen, 'ev-when', 'This week')}${chip('mine', evWhen, 'ev-when', 'Going or interested')}<span class="hs-chipsep"></span>${chip('all', evType, 'ev-type', 'All')}${chip('in-person', evType, 'ev-type', 'In person')}${chip('online', evType, 'ev-type', 'Online')}${U.placeChips()}</div>
      ${pl ? `<p class="hs-fine" style="margin:6px 0 0">In-person events in ${esc(pl)}. Online events show under Anywhere.</p>` : ''}
      <div class="hs-elist">${list.map(eventCard).join('') || `<div class="hs-empty"><strong>${pl ? 'Nothing planned in ' + esc(pl) + ' yet' : evWhen === 'mine' ? 'You haven\u2019t picked any events yet' : 'No events yet'}</strong>${pl ? 'Start something: a walk, a meetup, a game night. People nearby will see it here.' : 'Create one and people can say they\u2019re going.'}<br><button class="button primary" data-go="create-event" style="margin-top:14px">Create an event</button></div>`}</div>
    </section>${footer()}`
  }
  window.eventPage = function () {
    const e = events.find(x => x.id === params.id)
    if (!e) return `<section class="page active"><div class="hs-empty" style="margin-top:40px"><strong>This event isn't available</strong>It may have ended or been removed.<br><button class="button" data-go="events" style="margin-top:14px">All events</button></div></section>${footer()}`
    currentEvent = e
    const d = evDate(e), going = (eventAttendeeSeed[e.id] || []).filter(id => personById(id) || id === me().id), interested = (e.interestedList || []).filter(id => personById(id) || id === me().id)
    const face = id => { const p = id === me().id ? me() : personById(id); return `<button class="hs-face-btn" data-person="${esc(id)}" title="${esc(p?.name || id)}"><img src="${avatarOf(id, p?.name)}" alt=""></button>` }
    const msgs = state.eventMessages[e.id] || []
    return `<section class="page active">
      <div class="breadcrumb" style="margin-top:14px"><button data-go="events">Events</button> / <span>${esc(e.title)}</span></div>
      <div class="hs-ehero" style="background-image:linear-gradient(180deg,#0000 30%,#111 100%),url('${img(e.img)}')">
        <div class="hs-edate big"><small>${esc(d.mon)}</small><b>${esc(d.day)}</b></div>
        <div><span class="hs-etime">${esc(d.time)}</span><h1>${esc(e.title)}</h1><p class="hs-eplace">${e.mode === 'in-person' ? `${flag(e.country)} ${esc(evPlaceText(e))}` : '💻 Online' + (e.venue ? ' · ' + esc(e.venue) : '')}</p></div>
      </div>
      <div class="hs-edetail">
        <div class="hs-emain">
          <div class="hs-pcard"><h3>About</h3><p style="white-space:pre-wrap">${esc(e.description)}</p></div>
          <div class="hs-pcard"><h3>Discussion</h3><div class="hs-chat hs-echat" id="eventThread">${msgs.map(m => `<div class="hs-msg"><b>${esc(m[0])}</b><span>${esc(m[1])}</span></div>`).join('') || '<p class="hs-fine">No messages yet. Ask a question or say you\u2019re coming.</p>'}</div>
            <form class="chat-compose" id="eventDiscussionForm"><input id="eventDiscussionInput" placeholder="Write a message about this event…" maxlength="1000"><button>Send</button></form></div>
        </div>
        <aside class="hs-easide">
          <div class="hs-pcard">${rsvpBtns(e, true)}<p class="hs-ecount" style="margin-top:12px">${counts(e)}</p>
            ${going.length ? `<h4>Going</h4><div class="hs-faces-row">${going.slice(0, 24).map(face).join('')}</div>` : ''}
            ${interested.length ? `<h4>Interested</h4><div class="hs-faces-row">${interested.slice(0, 24).map(face).join('')}</div>` : ''}</div>
          <div class="hs-pcard"><h3>Host</h3><button class="hs-room-host" data-person="${esc(e.hostId)}"><img src="${avatarOf(e.hostId, e.host)}" alt=""><span><b>${esc(e.host)}</b><small>@${esc(e.hostId)}</small></span></button></div>
          <div class="hs-eacts"><button class="button" data-action="share-event" data-id="${esc(e.id)}">Copy link</button>${e.hostId !== me().id ? `<button class="button subtle" data-hs2="report-event" data-id="${esc(e.id)}">Report event</button>` : ''}</div>
        </aside>
      </div></section>${footer()}`
  }
  function eventForm() {
    const c = me().country || '', city = me().city || ''
    return `<section class="page active form-layout"><div class="hs-homebar"><h1 class="hs-h1">Create an event</h1></div>
      <form id="newEventForm" class="hs-form">
        <div class="form-field"><label for="newEventName">Event name</label><input id="newEventName" class="setting-field" required maxlength="100" placeholder="e.g. Sunday walk round the park"></div>
        <div class="form-field"><label for="newEventDescription">What's the plan?</label><textarea id="newEventDescription" required maxlength="1500" rows="4" placeholder="What will people do together? Who is it for?"></textarea></div>
        <div class="form-field"><label for="newEventDate">Date and time</label><input id="newEventDate" type="datetime-local" class="setting-field"></div>
        <div class="form-field"><label>Where</label><div class="hs-seg" id="evModeSeg">${me().ageBand === 'adult' ? '<label class="hs-radio"><input type="radio" name="eventPlace" value="In person" checked><b>In person</b><small>' + (K.liveOn ? 'Shows up in the nearby filters' : 'You choose the town and a public meeting point') + '</small></label>' : ''}<label class="hs-radio"><input type="radio" name="eventPlace" value="Online" ${me().ageBand === 'adult' ? '' : 'checked'}><b>Online</b><small>A link or platform</small></label></div></div>
        <div id="evInPerson" ${me().ageBand === 'adult' ? '' : 'hidden'}><div class="form-field"><label>Town and country</label><div class="hs-locrow"><select id="newEventCountry" class="setting-field"><option value="">Choose a country</option>${COUNTRIES.map(([k, n]) => `<option value="${k}" ${k === c ? 'selected' : ''}>${flag(k)} ${esc(n)}</option>`).join('')}</select>
          <input id="newEventCity" class="setting-field" maxlength="60" list="evCityList" placeholder="Town or city" value="${esc(city)}"><datalist id="evCityList">${cityOptions(c)}</datalist></div></div>
          <div class="form-field"><label for="newEventLocation">Meeting point</label><input id="newEventLocation" class="setting-field" maxlength="120" placeholder="A public place, e.g. the café by the park gates"><div class="form-help">Meet somewhere public. Don't put your home address here: anyone can see it.</div></div></div>
        <div id="evOnline" ${me().ageBand === 'adult' ? 'hidden' : ''}><div class="form-field"><label for="newEventLink">Link or platform</label><input id="newEventLink" class="setting-field" maxlength="120" placeholder="e.g. a hellosame room, or a link you'll share later"></div></div>
        <div class="err" id="evErr"></div>
        <div style="display:flex;gap:10px"><button class="button primary">Create event</button><button type="button" class="button" data-go="events">Cancel</button></div>
      </form></section>${footer()}`
  }
  window.hsEventBody = () => {
    const mode = document.querySelector('input[name=eventPlace]:checked')?.value === 'Online' ? 'online' : 'in-person'
    if (mode === 'in-person') {
      if (!$('#newEventCountry').value) throw new Error('Choose the country the event is in.')
      if (!$('#newEventCity').value.trim()) throw new Error('Type the town or city the event is in.')
      return { mode, country: $('#newEventCountry').value, city: $('#newEventCity').value.trim(), venue: $('#newEventLocation').value.trim() }
    }
    return { mode, venue: $('#newEventLink').value.trim() }
  }
  const _formPage = window.formPage
  window.formPage = function () { if (route === 'create-event') return eventForm(); return _formPage() }

  // ======================= 4. ADMIN (moderation queue) =======================
  let adm = { status: 'open', data: null, loading: false }
  async function loadAdmin() {
    adm.loading = true
    try {
      if (adm.status === 'appeals') adm.data = { appeals: (await api('GET', '/api/admin/appeals')).appeals, counts: adm.data?.counts }
      else if (adm.status === 'log') adm.data = { log: (await api('GET', '/api/admin/log')).log, counts: adm.data?.counts }
      else adm.data = await api('GET', '/api/admin/reports?status=' + adm.status)
    } catch (e) { adm.data = { error: e.message } }
    adm.loading = false; if (route === 'admin') render()
  }
  const TYPE_LABEL = { person: 'Profile', user: 'Profile', post: 'Post', room: 'Room', event: 'Event', shelf: 'Shelf', place: 'Community room', 'place-item': 'Put up in a room', 'place-line': 'Said in a room', 'guest-line': 'Guestbook', playing: 'Playing now' }
  function reportCard(r) {
    const t = r.target, o = r.owner
    let preview = '<p class="hs-fine">Nothing to preview for this report.</p>', acts = ''
    if (t?.kind === 'person') {
      preview = `<div class="hs-adm-person">${t.bannerUrl ? `<img class="hs-adm-banner" src="${esc(t.bannerUrl)}" alt="Banner">` : ''}${t.avatarUrl ? `<img class="hs-adm-av" src="${esc(t.avatarUrl)}" alt="Profile picture">` : ''}${t.helloUrl ? `<img class="hs-adm-hello" src="${esc(t.helloUrl)}" alt="Hello clip">` : ''}<div><b>${esc(t.name)}</b><p>${esc(t.bio || '')}</p></div></div>`
      if (t.live) acts += `<button class="button" data-person="${esc(r.targetId)}">View profile</button>${t.avatarUrl || t.bannerUrl || t.helloUrl ? `<button class="button" data-hs2="adm" data-do="clear-images" data-id="${esc(r.targetId)}">Remove pictures + clip</button>` : ''}`
    } else if (t?.kind === 'post') {
      preview = `${t.mediaUrl ? (t.mediaKind === 'video' ? `<video src="${esc(t.mediaUrl)}" controls muted class="hs-adm-media"></video>` : `<img src="${esc(t.mediaUrl)}" alt="" class="hs-adm-media">`) : ''}<b>${esc(t.title)}</b><p>${esc(t.body)}</p>${t.link ? `<p class="hs-fine">${esc(t.link)}</p>` : ''}`
      if (t.live) acts += `<button class="button" data-post="${esc(r.targetId)}">Open post</button><button class="button k-danger" data-hs2="adm" data-do="remove-post" data-id="${esc(r.targetId)}">Remove post</button>`
    } else if (t?.kind === 'room') {
      preview = `${t.coverUrl ? `<img src="${esc(t.coverUrl)}" alt="Room cover" class="hs-adm-media">` : ''}<b>${esc(t.name)}</b><p>${esc(t.description)}</p>`
      if (t.live) acts += `${t.coverUrl ? `<button class="button" data-hs2="adm" data-do="remove-cover" data-id="${esc(r.targetId)}">Remove cover</button>` : ''}<button class="button k-danger" data-hs2="adm" data-do="close-room" data-id="${esc(r.targetId)}">Close room</button>`
    } else if (t?.kind === 'shelf' || t?.kind === 'place') {
      preview = `<b>${esc(t.name)}</b><p style="white-space:pre-line">${esc(t.description)}</p>${(t.images || []).map(u => `<img src="${esc(u)}" alt="" style="max-width:160px;border-radius:8px;margin:0 8px 8px 0">`).join('')}`
      if (t.live) acts += t.kind === 'place' ? `<button class="button k-danger" data-hs2="adm" data-do="remove-${esc(r.type)}" data-id="${esc(r.targetId)}">Remove it</button>` : `<button class="button k-danger" data-hs2="adm" data-do="remove-shelf" data-id="${esc(r.targetId)}">Remove shelf</button>`
    } else if (t?.kind === 'event') {
      preview = `<b>${esc(t.name)}</b><p>${esc(t.description)}</p>`
      if (t.live) acts += `<button class="button" data-event="${esc(r.targetId)}">Open event</button><button class="button k-danger" data-hs2="adm" data-do="remove-event" data-id="${esc(r.targetId)}">Remove event</button>`
    }
    const ev = r.evidence || {}
    if (ev.frameUrl || (ev.chat || []).length) preview += `<div class="hs-adm-ev"><b>Evidence from the reporter's screen${ev.inCall ? ' (during a call)' : ''}</b>
      ${ev.frameUrl ? `<button class="hs-adm-frame" data-hs2="adm-reveal" aria-label="Show the captured frame"><img src="${esc(ev.frameUrl)}" alt="Captured frame"><span>Click to view. It may be explicit.</span></button>` : ''}
      ${(ev.chat || []).length ? `<div class="hs-adm-chat">${ev.chat.map(m => `<p><b>${esc(m[0])}:</b> ${esc(m[1])}</p>`).join('')}</div>` : ''}</div>`
    if (o && t?.kind === 'person' && !o.banned) acts += `<button class="button" data-hs2="adm" data-do="strike" data-id="${esc(o.id)}" data-report="${r.id}" data-reason="${esc(r.reason)}">Give a strike</button><button class="button" data-hs2="adm" data-do="cooldown" data-id="${esc(o.id)}">Pause random video</button><button class="button k-danger" data-hs2="adm" data-do="severe" data-id="${esc(o.id)}" data-report="${r.id}" data-reason="${esc(r.reason)}">Confirmed serious: ban</button>`
    if (o) acts += `<button class="button subtle" data-hs2="adm" data-do="history" data-id="${esc(o.id)}">History</button>`
    if (o && t?.kind === 'person') acts += `<button class="button" data-hs2="adm" data-do="dob" data-id="${esc(o.id)}">Correct date of birth</button>`
    if (o) acts += o.banned ? `<button class="button" data-hs2="adm" data-do="unban" data-id="${esc(o.id)}">Unban @${esc(o.id)}</button>` : `<button class="button k-danger" data-hs2="adm" data-do="ban" data-id="${esc(o.id)}" data-name="${esc(o.name)}">Ban @${esc(o.id)}</button>`
    return `<article class="hs-adm-card">
      <header><span class="hs-sev s${r.severity || 1}">${['', 'Low', 'Medium', 'High', 'Urgent'][r.severity || 1]}</span><span class="hs-rtype">${TYPE_LABEL[r.type] || esc(r.type)}</span><b>${esc(r.reasonLabel || r.reason)}</b>${r.automatic ? '<span class="hs-adm-many">Automatic</span>' : ''}${r.ownerStrikes ? `<span class="hs-adm-many">${r.ownerStrikes} active strike${r.ownerStrikes > 1 ? 's' : ''}</span>` : ''}${r.sameTarget > 1 ? `<span class="hs-adm-many">${r.sameTarget} reports</span>` : ''}${o && o.ageBand ? `<span class="hs-adm-age ${o.ageBand}">${{ adult: 'Adult account', teen: 'Under-18 account', unknown: 'No date of birth' }[o.ageBand] || ''}</span>` : ''}<span class="hs-fine">${esc(r.time)}${r.reporter ? ` · reported by @${esc(r.reporter.id)}` : ''}</span></header>
      ${r.details ? `<blockquote>${esc(r.details)}</blockquote>` : ''}
      <div class="hs-adm-preview">${t && !t.live ? '<span class="hs-adm-gone">Already deleted or closed. This is what was reported.</span>' : ''}${preview}${o ? `<p class="hs-fine">Owner: ${esc(o.name)} (@${esc(o.id)})${o.banned ? ' · banned' : ''}</p>` : ''}</div>
      <footer>${r.status === 'open' ? `${acts}<span style="flex:1"></span><button class="button subtle" data-hs2="adm" data-do="dismiss" data-id="${r.id}">Dismiss</button><button class="button" data-hs2="adm" data-do="resolve" data-id="${r.id}">Mark handled</button>`
        : `<span class="hs-fine">${r.status === 'dismissed' ? 'Dismissed' : 'Handled'}${r.action ? ': ' + esc(r.action) : ''}</span><span style="flex:1"></span><button class="button subtle" data-hs2="adm" data-do="reopen" data-id="${r.id}">Reopen</button>`}</footer>
    </article>`
  }
  function adminPage() {
    if (!me().isAdmin) return `<section class="page active"><div class="hs-empty" style="margin-top:40px"><strong>Not available</strong>This page is for moderators.</div></section>`
    if (!adm.data && !adm.loading) loadAdmin()
    const d = adm.data || {}, c = d.counts || {}
    const tab = (s, label) => `<button class="${adm.status === s ? 'active' : ''}" data-hs2="adm-tab" data-s="${s}">${label}${c[s] ? ` (${c[s]})` : ''}</button>`
    return `<section class="page active"><div class="hs-homebar"><h1 class="hs-h1">Moderation</h1><button class="button" data-hs2="adm-reload">Refresh</button></div>
      <p class="hs-fine" style="margin:0 0 16px">Reports from people on hellosame. Removing something notifies its owner. Banning signs them out everywhere, closes their rooms and hides everything they posted.</p>
      <div class="hs-tabs">${tab('open', 'To review')}${tab('resolved', 'Handled')}${tab('dismissed', 'Dismissed')}${tab('appeals', 'Appeals')}${tab('log', 'Audit log')}</div>
      <p class="hs-fine" style="margin:0 0 12px">Most serious first. Evidence is only what the reporter's own screen showed; nothing is recorded otherwise. Strikes go: warning, 24h break from random video, 7 days, ban. Every action here is logged.</p>
      <div id="hsAdmHist"></div>
      ${adm.status === 'appeals' && d.appeals ? (d.appeals.length ? `<div class="hs-adm-list">${d.appeals.map(a => `<article class="hs-adm-card"><header><b>@${esc(a.user_id)} appeals: ${esc(a.action || '')} (${esc(a.reason || '')})</b></header>${a.note ? `<p class="hs-fine">Strike note: ${esc(a.note)}</p>` : ''}<blockquote>${esc(a.text)}</blockquote>
        <footer><button class="button subtle" data-hs2="adm" data-do="history" data-id="${esc(a.user_id)}">History</button><span style="flex:1"></span><button class="button" data-hs2="adm" data-do="appeal-uphold" data-id="${a.id}">Keep the decision</button><button class="button primary" data-hs2="adm" data-do="appeal-accept" data-id="${a.id}">Accept: remove strike</button></footer></article>`).join('')}</div>` : '<div class="hs-empty"><strong>No open appeals</strong></div>')
      : adm.status === 'log' && d.log ? `<div class="hs-pcard"><table class="hs-adm-log"><tr><th>When</th><th>Who</th><th>Action</th><th>Account</th><th>Note</th></tr>${d.log.map(l => `<tr><td>${esc(new Date(l.created_at).toLocaleString())}</td><td>${esc(l.by)}</td><td>${esc(l.action)}</td><td>${esc(l.target)}</td><td>${esc(l.note)}</td></tr>`).join('')}</table></div>`
      : d.error ? `<div class="hs-empty"><strong>Could not load reports</strong>${esc(d.error)}</div>` : !adm.data || !d.reports ? '<p class="hs-fine">Loading…</p>' : d.reports.length ? `<div class="hs-adm-list">${d.reports.map(reportCard).join('')}</div>` : `<div class="hs-empty"><strong>${adm.status === 'open' ? 'Nothing to review' : 'Nothing here'}</strong>${adm.status === 'open' ? 'New reports show up here.' : ''}</div>`}
      ${d.banned?.length ? `<div class="hs-pcard" style="margin-top:24px"><h3>Banned accounts</h3>${d.banned.map(u => `<div class="hs-adm-banned"><span>${esc(u.name)} <small>@${esc(u.id)}</small></span><button class="button small" data-hs2="adm" data-do="unban" data-id="${esc(u.id)}">Unban</button></div>`).join('')}</div>` : ''}
    </section>${footer()}`
  }
  const _home = window.homePage
  window.homePage = function () { return route === 'admin' ? adminPage() : _home() }
  async function admDo(b) {
    const id = b.dataset.id, x = b.dataset.do
    const ask = { 'remove-post': 'Remove this post for everyone?', 'close-room': 'Close this room? Everyone inside is sent out.', 'remove-event': 'Remove this event for everyone?', 'clear-images': 'Remove this person\u2019s profile picture, banner and hello clip?', ban: `Ban @${id}? They are signed out everywhere, can't sign back in, and everything they posted disappears.` }[x]
    if (ask && !confirm(ask)) return
    let dob = ''
    let note = '', days = 1
    if (x === 'strike' || x === 'severe') { note = prompt(x === 'severe' ? `Ban @${id} for a confirmed serious violation. Write what you saw (they are told the reason, and it goes in the audit log):` : `Strike for @${id}. What did they do? (They are told, and can appeal.)`); if (note === null) return }
    if (x === 'cooldown') { days = Number(prompt(`Pause random video for @${id} for how many days? (1-30)`, '1')); if (!days) return }
    if (x === 'appeal-uphold' || x === 'appeal-accept') { note = prompt('Your reply to them (they will see it):', x === 'appeal-accept' ? 'You\u2019re right, the strike is removed.' : 'We looked again and the decision stands.'); if (note === null) return }
    if (x === 'history') { const h = await api('GET', `/api/admin/users/${encodeURIComponent(id)}/history`); const box = document.getElementById('hsAdmHist'); if (box) { box.innerHTML = `<div class="hs-pcard hs-adm-hist"><h3>@${esc(id)}: ${esc(h.user.name)}</h3><p class="hs-fine">Joined ${esc(h.user.created)} · email ${h.user.email_verified ? 'verified' : 'not verified'}${h.user.cooldownUntil > Date.now() ? ' · random video paused until ' + esc(new Date(h.user.cooldownUntil).toLocaleString()) : ''}${h.user.banned ? ' · banned' : ''} · camera pauses (30 days): ${h.flags?.own || 0} own, seen by others: ${h.flags?.seen || 0}</p>
      <p><b>Strikes:</b> ${h.strikes.length ? h.strikes.map(s => `${esc(s.action)} / ${esc(s.reason)}${s.removed ? ' (removed on appeal)' : ''}`).join('; ') : 'none'}</p><p><b>Reports against them:</b> ${h.reportsAgainst.length}</p>
      ${h.linked.length ? `<p><b>Same device or network as:</b> ${h.linked.map(l => '@' + esc(l.id) + ' (' + esc(l.kind) + ')').join(', ')}</p>` : ''}
      ${h.user.cooldownUntil > Date.now() ? `<button class="button small" data-hs2="adm" data-do="cooldown-clear" data-id="${esc(id)}">End the random-video pause</button>` : ''}<button class="button small subtle" data-hs2="adm-hist-close">Close</button></div>`; box.scrollIntoView({ behavior: 'smooth' }) } return }
    if (x === 'dob') { dob = (prompt(`New date of birth for @${id} (YYYY-MM-DD). Use this when a report shows someone lied about their age. They are moved to the right age group straight away.`) || '').trim(); if (!dob) return }
    const calls = {
      dob: () => api('POST', `/api/admin/users/${encodeURIComponent(id)}/dob`, { dob }),
      dismiss: () => api('POST', '/api/admin/reports/' + id, { status: 'dismissed' }),
      resolve: () => api('POST', '/api/admin/reports/' + id, { status: 'resolved', action: 'handled' }),
      reopen: () => api('POST', '/api/admin/reports/' + id, { status: 'open' }),
      'remove-post': () => api('DELETE', '/api/admin/posts/' + encodeURIComponent(id)),
      'remove-cover': () => api('POST', `/api/admin/rooms/${encodeURIComponent(id)}/remove-cover`),
      'close-room': () => api('DELETE', '/api/admin/rooms/' + encodeURIComponent(id)),
      'remove-shelf': () => api('DELETE', '/api/admin/shelves/' + encodeURIComponent(id)),
      ...Object.fromEntries(['place', 'place-item', 'place-line'].map(k => ['remove-' + k, () => api('DELETE', `/api/admin/places/${k}/${encodeURIComponent(id)}`)])),
      ...Object.fromEntries(['guest-line', 'playing'].map(k => ['remove-' + k, () => api('DELETE', `/api/admin/profile/${k}/${encodeURIComponent(id)}`)])),
      'remove-event': () => api('DELETE', '/api/admin/events/' + encodeURIComponent(id)),
      'clear-images': () => api('POST', `/api/admin/users/${encodeURIComponent(id)}/clear-images`),
      ban: () => api('POST', `/api/admin/users/${encodeURIComponent(id)}/ban`, { on: true }),
      unban: () => api('POST', `/api/admin/users/${encodeURIComponent(id)}/ban`, { on: false }),
      strike: () => api('POST', `/api/admin/users/${encodeURIComponent(id)}/strike`, { reason: b.dataset.reason, note, reportId: b.dataset.report }),
      severe: () => api('POST', `/api/admin/users/${encodeURIComponent(id)}/strike`, { reason: b.dataset.reason, note, severe: true, reportId: b.dataset.report }),
      cooldown: () => api('POST', `/api/admin/users/${encodeURIComponent(id)}/cooldown`, { days }),
      'cooldown-clear': () => api('POST', `/api/admin/users/${encodeURIComponent(id)}/cooldown`, { clear: true }),
      'appeal-accept': () => api('POST', '/api/admin/appeals/' + id, { accept: true, answer: note }),
      'appeal-uphold': () => api('POST', '/api/admin/appeals/' + id, { accept: false, answer: note })
    }
    await calls[x](); toast({ strike: 'Strike given. They have been told why.', severe: 'Banned. Their device can\u2019t make new accounts.', cooldown: 'Random video paused.', 'cooldown-clear': 'Pause ended.', 'appeal-accept': 'Appeal accepted.', 'appeal-uphold': 'Decision kept.', dismiss: 'Dismissed.', resolve: 'Marked as handled.', reopen: 'Reopened.', ban: 'Account banned.', unban: 'Account unbanned.', dob: 'Date of birth corrected.' }[x] || 'Done.')
    await loadAdmin()
  }

  // ======================= clicks / forms / files =======================
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-hs2]'); if (!b) return
    e.preventDefault()
    const a = b.dataset.hs2
    try {
      if (a === 'af-close') closeAfter()
      else if (a === 'af-met') { closeAfter(); go('profile', { tab: 'met' }) }
      else if (a === 'af-follow') {
        const id = b.dataset.id, on = !isFollowing(id)
        state.following = on ? [...state.following, id] : state.following.filter(x => x !== id); drawAfter(); if (route === 'profile') render()
        try { await api('POST', '/api/follow', { id, on }) } catch (err) { await K.refresh(); throw err }
        toast(on ? 'Following' : 'Unfollowed')
      }
      else if (a === 'met-hide') { await api('DELETE', '/api/met/' + encodeURIComponent(b.dataset.id)); state.met = (state.met || []).filter(m => m.id !== b.dataset.id); render() }
      else if (a === 'ob-int') { keepObInputs(); const t = b.dataset.t, hit = [...ob.interests].find(x => x.toLowerCase() === t.toLowerCase()); hit ? ob.interests.delete(hit) : ob.interests.add(t); drawOb() }
      else if (a === 'ob-next') { keepObInputs(); if (ob.step === 0 && !ob.interests.size && ob.bio.trim().length < 12) { $('#obErr').textContent = 'Write a line about what you love, or add one specific thing.'; $('#obBio')?.focus(); return } if (ob.step === 1 && ob.share !== 'none' && !ob.country) { $('#obErr').textContent = 'Choose a country, or pick "Don\u2019t share".'; return } if (ob.step < 2) { ob.step++; drawOb() } else await finishOb(false) }
      else if (a === 'ob-back') { keepObInputs(); stopObCam(); ob.cam = false; ob.step--; ob.back = true; drawOb() }
      else if (a === 'ob-skip') { if (ob.step < 2 && !confirm('Skip setting up your profile? You can do it later in Edit profile.')) return; keepObInputs(); await finishOb(ob.step === 2 ? false : true) }
      else if (a === 'ob-cam') {
        keepObInputs()
        try { obCam = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }) } catch { toast('Could not open your camera. Check the browser permission, or upload a picture.'); return }
        ob.cam = true; drawOb()
      }
      else if (a === 'ob-cam-off') { keepObInputs(); stopObCam(); ob.cam = false; drawOb() }
      else if (a === 'ob-snap') {
        const v = $('#obVideo'); if (!v || !v.videoWidth) return toast('The camera is not ready yet.')
        keepObInputs()
        const s = Math.min(v.videoWidth, v.videoHeight), c = document.createElement('canvas'); c.width = c.height = 512
        c.getContext('2d').drawImage(v, (v.videoWidth - s) / 2, (v.videoHeight - s) / 2, s, s, 0, 0, 512, 512) // saved unmirrored: how others see you
        ob.avatar = c.toDataURL('image/jpeg', 0.88); stopObCam(); ob.cam = false; drawOb()
      }
      else if (a === 'rsvp') {
        const ev = events.find(x => x.id === b.dataset.id); if (!ev) return
        const next = ev.myStatus === b.dataset.s ? '' : b.dataset.s
        await api('POST', `/api/events/${encodeURIComponent(ev.id)}/rsvp`, { status: next }); await K.refresh()
        toast(next === 'going' ? 'You\u2019re going. We\u2019ll remind you an hour before if reminders are on.' : next === 'interested' ? 'Marked as interested.' : 'Removed.')
      }
      else if (a === 'ev-when') { evWhen = b.dataset.v; render() }
      else if (a === 'ev-type') { evType = b.dataset.v; render() }
      else if (a === 'report-event') { window.__report = { type: 'event', id: b.dataset.id }; go('report') }
      else if (a === 'rec-reset') { if (!confirm('Clear everything hellosame has learned about what you like? Your interests and profile stay.')) return; await api('DELETE', '/api/me/recs'); await K.refresh(); toast('Your recommendations start fresh from your interests.') }
      else if (a === 'adm-tab') { adm.status = b.dataset.s; adm.data = null; render() }
      else if (a === 'adm-reveal') b.classList.add('shown')
      else if (a === 'adm-hist-close') { const box = document.getElementById('hsAdmHist'); if (box) box.innerHTML = '' }
      else if (a === 'adm-reload') { adm.data = null; render() }
      else if (a === 'adm') await admDo(b)
    } catch (err) { toast(err.message || 'Something went wrong.') }
  })
  document.addEventListener('submit', e => {
    if (e.target.dataset.hs2form !== 'ob-add') return
    e.preventDefault(); keepObInputs(); const v = $('#obAdd').value.trim().slice(0, 30); if (!v) return
    if (![...ob.interests].some(x => x.toLowerCase() === v.toLowerCase())) ob.interests.add(v)
    if (!ob.extra.some(x => x.toLowerCase() === v.toLowerCase())) ob.extra.unshift(v)
    drawOb(); $('#obAdd')?.focus()
  }, true)
  document.addEventListener('change', async e => {
    const t = e.target
    if (t.id === 'obCountry') { const dl = $('#obCityList'); if (dl) dl.innerHTML = cityOptions(t.value) }
    if (t.id === 'newEventCountry') { const dl = $('#evCityList'); if (dl) dl.innerHTML = cityOptions(t.value) }
    if (t.name === 'eventPlace') { const on = t.value === 'Online'; $('#evOnline').hidden = !on; $('#evInPerson').hidden = on }
    if (t.dataset?.hs2file === 'ob-avatar') {
      const f = t.files?.[0]; if (!f) return
      if (!/^image\/(png|jpeg|gif|webp)$/.test(f.type)) return toast('Use a PNG, JPEG, GIF or WebP image.')
      keepObInputs()
      try { ob.avatar = await U.downscale(f, 512, 512, true) } catch { return toast('Could not read that image.') }
      drawOb()
    }
  })

  // ======================= date of birth for older accounts =======================
  // CLUE: accounts made before age safety have no date of birth, so the server keeps them apart from everyone (ageBand 'unknown').
  //       This asks once. It can't be skipped (signing out is the only other way out) and can't be changed later except by a moderator.
  window.hsAgeGate = function () {
    if ($('#hsAgeGate')) return
    const el = document.createElement('div'); el.id = 'hsAgeGate'; el.className = 'hs-ob-wrap'
    el.innerHTML = `<form class="hs-ob hs-agegate" role="dialog" aria-modal="true" aria-labelledby="hsAgeH" data-hs2form="age">
      <div class="hs-ob-top"><span class="hs-ob-brand brand">${window.HS_MARK || ''}<span>hello<em>same</em></span></span><span></span><button type="button" class="hs-textlink" data-k="logout">Sign out</button></div>
      <h1 id="hsAgeH">When were you born?</h1>
      <p class="hs-ob-sub">hellosame keeps under-18s and adults in separate spaces, and one-to-one video with strangers is for adults only. Your date of birth is never shown to anyone, and you can only set it once.</p>
      <div class="form-field"><label for="hsAgeDob">Date of birth</label><input id="hsAgeDob" name="dob" type="date" class="setting-field" required autocomplete="bday" max="${new Date().toISOString().slice(0, 10)}"></div>
      <div class="err" id="hsAgeErr" role="alert"></div>
      <div class="hs-ob-foot"><span></span><button class="button primary hs-btn-xl">Continue</button></div></form>`
    document.body.appendChild(el); document.body.classList.add('hs-noscroll'); $('#hsAgeDob')?.focus()
  }
  document.addEventListener('submit', async e => {
    if (e.target.dataset?.hs2form !== 'age') return
    e.preventDefault(); e.stopImmediatePropagation()
    const err = $('#hsAgeErr'); err.textContent = ''
    try { await api('POST', '/api/me/dob', { dob: $('#hsAgeDob').value }) } catch (x) { err.textContent = x.message || 'Could not save that.'; return }
    await K.refresh() // load everyone in your age group BEFORE the screen closes, so nothing flashes empty
    $('#hsAgeGate')?.remove(); document.body.classList.remove('hs-noscroll')
  }, true)

  // keep the after-meet card and admin link in step with data refreshes
  const _render = window.render
  window.render = function () {
    _render()
    if (after) drawAfter()
    if (route === 'settings-privacy' && !K.liveOn) [...document.querySelectorAll('#view .setting-block')].find(b => b.querySelector('h3')?.textContent === 'Location')?.remove()
    if (route === 'settings-discovery' && !document.getElementById('hsRecReset')) {
      const host = document.querySelector('#view .setting-block:last-of-type') || document.querySelector('#view .page')
      host?.insertAdjacentHTML('afterend', `<div class="setting-block" id="hsRecReset"><h3>Start your recommendations over</h3>
        <p style="color:var(--muted)">hellosame learns from what you do here: ${K.liveOn ? 'long calls, rooms you stay in, ' : ''}who you follow and message, posts you like and events you go to. Quick skips count too, but only for the person who skipped. It never reads or records what anyone says. This clears everything it has learned about you; your interests and profile stay.</p>
        <button class="button" data-hs2="rec-reset">Reset my recommendations</button></div>`)
    }
    // the collapsed (phone) sidebar hides the text labels, so give every icon button its name for screen readers
    document.querySelectorAll('.nav-link:not([aria-label])').forEach(n => { const t = n.querySelector('span')?.textContent.trim(); if (t) n.setAttribute('aria-label', t) })
    if (route === 'report') { const sel = document.querySelectorAll('#reportForm select')[1]; if (sel && ![...sel.options].some(o => /age/i.test(o.text))) sel.querySelector('option:last-child')?.insertAdjacentHTML('beforebegin', '<option>May be under 18, or lying about their age</option>') }
    if (me().isAdmin && !document.querySelector('.nav-link[data-go="admin"]')) {
      const s = document.querySelector('.nav-link[data-go="settings"]')
      if (s) s.insertAdjacentHTML('afterend', '<button class="nav-link" data-go="admin"><svg class="ico"><use href="#i-shield"/></svg><span>Moderation</span></button>')
    }
  }
  if (K.ready) render()
})()

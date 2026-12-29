// hellosame live layer: presence, Go Live studio, live dock + request queue, 1:1 call v2, rooms (lobby + in-room). Loaded after kindred.js.
// CLUE: one WebSocket (/ws, session cookie). The server relays handshakes only; video is peer-to-peer, through Cloudflare TURN when
//       direct fails (short-lived credentials from /api/ice). public/guard.js checks both videos ON THIS DEVICE (docs/SAFETY_DESIGN.md).
// CLUE: MIRRORING is CSS only (video.self + body.hs-mirror -> scaleX(-1)) on YOUR OWN previews. The transmitted stream is never flipped.
// CLUE: Home calls window.liveGrid(); hs.js reads window.HSLive.state(). Overlays (#hsStudio, #hsDock, #hsLobby, #liveOverlay) live
//       outside #view so render() never destroys them.
// TODO(launch): SFU for rooms past ~6-8 people (mesh).
(function () {
  'use strict'
  let ICE = { iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }] }
  // relay credentials (Cloudflare TURN) are short-lived: fetched on load and refreshed every 2 hours
  // CLUE: only when signed in. Asked for earlier, the 401 made kindred.js show the sign-in form and wipe a half-typed sign-up.
  const refreshIce = () => !(window.K && K.ready && K.liveOn) ? Promise.resolve() : K.api('GET', '/api/ice').then(j => { if (j && Array.isArray(j.iceServers) && j.iceServers.length) ICE = { iceServers: j.iceServers } }).catch(() => {})
  setInterval(refreshIce, 2 * 3600e3)
  const PREF = 'hs-mirror' // UI preference only (not content)
  const S = {
    ws: null, wsOpen: false, want: false, retry: null,
    live: false, cfg: { headline: '', topics: [], acceptFrom: 'anyone' },
    stream: null, micOn: true, camOn: true, camId: '', micId: '',
    livePeople: [], queue: [], pendingOut: null, afterLive: null,
    call: null, room: null, studio: false, lobby: null, dockMin: false,
    random: null, // { mode: 'topic'|'anyone'|'shared', say, start: 'text'|'video', waiting, note } while the Talk-to-someone screen is open
    pref: { mode: 'topic', say: '', start: 'text' } // last choices, this visit only
  }
  let mirror = true; try { mirror = localStorage.getItem(PREF) !== '0' } catch {}
  document.body.classList.toggle('hs-mirror', mirror)

  const SVG = {
    mic: '<path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    micoff: '<path d="M9 9v3a3 3 0 0 0 5 2.2M15 10V6a3 3 0 0 0-5.7-1.3"/><path d="M5 11a7 7 0 0 0 11 5.7M19 11a7 7 0 0 1-.6 2.8M12 18v3M3 3l18 18"/>',
    cam: '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3z"/>',
    camoff: '<path d="M16 16v1a1 1 0 0 1-1 1H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h2M10 6h5a1 1 0 0 1 1 1v3l5-3v10M3 3l18 18"/>',
    chat: '<path d="M4 5h16v11H8l-4 4z"/>',
    next: '<path d="M5 5v14l9-7zM17 5v14"/>',
    leave: '<path d="M4 15c4-4 12-4 16 0l-2 3-3-1v-2.5a10 10 0 0 0-6 0V17l-3 1z"/>',
    shuffle: '<path d="M3 7h3c4 0 6 10 10 10h5M3 17h3c1.6 0 2.8-1.6 3.9-3.5M14 9.5C15 8 16 7 18 7h3M18 4l3 3-3 3M18 14l3 3-3 3"/>',
    users: '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-4 3-6 6-6s6 2 6 6M16 5a3 3 0 0 1 0 6M18 14c2 1 3 3 3 6"/>',
    look: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4"/>',
    table: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 15l3-4 3 3 2-2 3 3"/>',
    link: '<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/>'
  }
  const ic = n => `<svg viewBox="0 0 24 24" class="hs-i" aria-hidden="true">${SVG[n]}</svg>`
  const tx = o => { if (S.ws && S.wsOpen) S.ws.send(JSON.stringify(o)) }
  const $id = id => document.getElementById(id)
  const pageWantsRefresh = () => typeof route !== 'undefined' && ['home', 'room-detail', 'person-detail', 'profile'].includes(route)
  const rerender = () => { if (pageWantsRefresh() && window.K?.ready) render() }
  const personOf = uid => (typeof people !== 'undefined' ? people : []).find(p => p.id === uid)
  const avatarOf = (uid, name, url) => url || (IMG['avatar:' + uid]) || (window.K ? K.iniImg(name) : '')
  const fmt = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
  const copy = async t => { try { await navigator.clipboard.writeText(t); return true } catch { return false } }

  // ======================= connection =======================
  function connect() {
    if (S.ws) return
    S.want = true
    S.ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws')
    S.ws.onopen = () => { S.wsOpen = true; if (S.live) announce(); rerender(); window.dispatchEvent(new CustomEvent('hs-ws', { detail: { type: 'open' } })) }
    S.ws.onclose = () => {
      S.wsOpen = false; S.ws = null; S.livePeople = []; S.queue = []
      if (S.call) { toast('Connection lost. The call ended.'); closeCall(false) }
      if (S.random) { S.random.waiting = false; drawRandom() }
      if (S.room) { toast('Connection lost. You left the room.'); leaveRoom(false) }
      renderDock(); rerender()
      if (S.want) { clearTimeout(S.retry); S.retry = setTimeout(connect, 2000) }
    }
    S.ws.onmessage = ev => { let m; try { m = JSON.parse(ev.data) } catch { return } onMsg(m) }
  }
  const RANDOM_DENIED = { age: 'Random video chat is for adults only.', 'age-required': 'Add your date of birth first.', busy: 'Leave your current conversation first.', slow: 'You have started a lot of chats in the last hour. Take a break and come back later.',
    town: 'Add your town in Edit profile, and choose to show it, to meet people near you.',
    trust: 'Random video opens once you\u2019re set up:', cooldown: 'You\u2019re on a break from random video.' }
  const UNAVAILABLE = { busy: 'They have a full queue or are busy right now. Try again in a moment.', gone: 'They are no longer live.', shared: 'They are only taking requests from people with shared interests.', following: 'They are only taking requests from people they follow.' }
  function onMsg(m) {
    switch (m.type) {
      case 'presence': S.livePeople = m.people; if (S.pendingOut && !m.people.some(p => p.id === S.pendingOut)) S.pendingOut = null; rerender(); break
      case 'changed': window.K && K.refresh(); window.dispatchEvent(new CustomEvent('hs-ws', { detail: m })); break
      case 'here': case 'place-changed': case 'place-gone': case 'guestbook-changed': window.dispatchEvent(new CustomEvent('hs-ws', { detail: m })); break // public/places.js, public/profile.js
      case 'table': case 'table-ink': case 'table-no': if (S.call) window.HSCalls?.msg(m); break // public/calls.js
      case 'rooms': for (const r of openRooms) r.occupancy = m.occupancy[r.id] || 0; if (!S.room) rerender(); break
      case 'live-ok': if (S.afterLive) { const id = S.afterLive; S.afterLive = null; sendRequest(id) } break
      case 'not-live': S.live = false; S.afterLive = null; toast(m.reason === 'verify' ? 'Verify your email to go live. Check your inbox, or resend it in Settings.' : 'You are not live. Check "Show me in people discovery" in Settings.'); renderDock(); releaseMedia(); rerender(); break
      case 'incoming': if (!S.queue.some(q => q.id === m.from.id)) S.queue.push({ ...m.from, at: Date.now() }); S.dockMin = false; renderDock(); rerender(); break
      case 'cancelled': S.queue = S.queue.filter(q => q.id !== m.id); renderDock(); rerender(); break
      case 'queue-cleared': S.queue = []; renderDock(); rerender(); break
      case 'declined': S.pendingOut = null; toast('They declined this time.'); rerender(); break
      case 'expired': S.pendingOut = null; toast('No answer. The request expired.'); rerender(); break
      case 'unavailable': S.pendingOut = null; toast(UNAVAILABLE[m.reason] || 'That person is not available right now.'); rerender(); break
      case 'matched': if (m.random) { const r = S.random; closeRandom(true); startCall(m.partner, m.initiator, { random: true, shared: m.shared || [], mode: r ? r.mode : S.pref.mode, text: !!m.text, say: m.say, why: m.why, wide: m.wide }) } else startCall(m.partner, m.initiator); break
      case 'random-waiting': if (S.random) { S.random.waiting = true; drawRandom() } break
      case 'random-denied': if (S.random) { S.random.waiting = false; drawRandom() } toast((RANDOM_DENIED[m.reason] || 'Random chat is not available right now.') + (m.missing && m.missing.length ? ' ' + m.missing.join(' \u00b7 ') + '.' : '')); if (m.reason === 'age' || m.reason === 'age-required') closeRandom(); break
      case 'live-off': toast('Live video is switched off for now.'); break
      case 'random-left': break
      case 'video-asked': if (S.call?.text) { S.call.theyAsk = true; drawVideoAsk() } break
      case 'video-unasked': if (S.call?.text) { S.call.theyAsk = false; drawVideoAsk() } break
      case 'video-no': if (S.call?.text) { S.call.asked = false; releaseMedia(true); drawVideoAsk(); drawCallCtrls(); toast(`${S.call.partner.name} would rather keep typing for now.`) } break
      case 'video-on': if (S.call?.text) goVideo(m.initiator); break
      case 'signal': onSignal(m.data); break
      case 'call-chat': if (S.call) { S.call.chat.push({ name: m.name, text: m.text }); if (S.call.panel !== 'chat') S.call.unread++; drawCallSide(); drawCallCtrls() } break
      case 'ended': if (S.call) { const wasRandom = S.call.random, mode = S.call.mode; toast(`${S.call.partner.name} left the conversation.`); closeCall(false, null, wasRandom); if (wasRandom) openRandom(mode, `${S.lastPartner || 'They'} moved on. Ready for someone new?`) } break
      case 'room-joined': enterRoom(m); break
      case 'room-peer': addRoomPeer(m.peer, false); break
      case 'room-peer-left': removeRoomPeer(m.id); break
      case 'room-signal': onRoomSignal(m.from, m.data); break
      case 'room-chat': if (S.room) { S.room.chat.push(m.msg); if (S.room.panel !== 'chat') S.room.unread++; drawRoomSide(); drawRoomCtrls() } break
      case 'room-info': if (S.room) { S.room.info = { ...S.room.info, ...m.info }; drawRoomTop(); drawRoomSide(); themeRoom() } break
      case 'room-full': toast('This room is full.'); closeLobby(); releaseMedia(); break
      case 'room-denied': toast(m.reason === 'verify' ? 'Verify your email to join video rooms. Check your inbox, or resend it in Settings.' : m.reason === 'locked' ? 'The host has locked this room.' : m.reason === 'removed' ? 'The host removed you from this room.' : 'You cannot join this room.'); closeLobby(); releaseMedia(); break
      case 'room-kicked': toast('The host removed you from the room.'); leaveRoom(false); break
      case 'room-ended': toast('The host ended the room.'); leaveRoom(false); break
      case 'room-mute-request': showBanner('The host asked you to mute your microphone.', S.micOn ? '<button class="button small primary" data-live="mute-now">Mute me</button>' : ''); break
    }
  }
  function disconnect() {
    S.want = false; clearTimeout(S.retry)
    if (S.call) closeCall(false); if (S.room) leaveRoom(false)
    S.live = false; S.queue = []; S.livePeople = []; closeStudio(); closeLobby(); renderDock(); releaseMedia(true)
    try { S.ws && S.ws.close() } catch {} S.ws = null; S.wsOpen = false
  }
  window.liveConnect = () => { refreshIce(); return connect() }
  window.liveDisconnect = disconnect

  // ======================= media =======================
  async function ensureStream() {
    if (S.stream) return true
    if (!navigator.mediaDevices?.getUserMedia) { toast('This browser cannot use a camera here. Use a current browser over HTTPS.'); return false }
    try {
      S.stream = await navigator.mediaDevices.getUserMedia({
        video: S.camId ? { deviceId: { exact: S.camId } } : { width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: S.micId ? { deviceId: { exact: S.micId } } : true
      })
    } catch { toast('Camera or microphone access was not allowed.'); return false }
    applyEnabled(); return true
  }
  function applyEnabled() {
    S.stream?.getAudioTracks().forEach(t => { t.enabled = S.micOn })
    S.stream?.getVideoTracks().forEach(t => { t.enabled = S.camOn }); if (S.look) S.look.enabled = S.camOn
    refreshLook()
    document.querySelectorAll('.hs-camoff-self').forEach(el => { el.hidden = S.camOn })
  }
  function releaseMedia(force) {
    if (!force && (S.live || S.call || S.room || S.studio || S.lobby || S.random || S.homeCam)) return
    S.homeCam = false; stopMeter(); window.HSLooks?.stop(); S.look = S.shown = null; S.stream?.getTracks().forEach(t => t.stop()); S.stream = null
  }
  // CLUE: what others get is the camera, or the camera with your look on it (public/looks.js). S.stream always stays the real camera.
  function outVideo() {
    const raw = S.stream?.getVideoTracks()[0], X = window.HSLooks, t = raw && S.camOn && X?.on() ? X.use(raw) : null // camera off = the real, switched-off camera at once, not whenever the next picture gets drawn
    if (!t) { X?.stop(); S.look = S.shown = null; return raw }
    if (S.look !== t) { S.look = t; S.shown = new MediaStream([t]) } return t
  }
  const outTracks = () => [...(S.stream?.getAudioTracks() || []), outVideo()].filter(Boolean)
  function refreshLook() { if (!S.stream) return; const was = S.look, t = outVideo(); if (S.look !== was) { for (const s of allSenders()) if (s.track?.kind === 'video') s.replaceTrack(t).catch(() => {}) } attachSelf() }
  function allSenders() {
    const pcs = []; if (S.call?.pc) pcs.push(S.call.pc); if (S.room) for (const r of S.room.peers.values()) if (r.pc) pcs.push(r.pc)
    return pcs.flatMap(pc => pc.getSenders())
  }
  async function switchDevice(kind, id) {
    if (kind === 'video') S.camId = id; else S.micId = id
    if (!S.stream) return
    let ns; try { ns = await navigator.mediaDevices.getUserMedia({ [kind]: { deviceId: { exact: id } } }) } catch { return toast('Could not switch to that device.') }
    const nt = kind === 'video' ? ns.getVideoTracks()[0] : ns.getAudioTracks()[0]; if (!nt) return
    const old = kind === 'video' ? S.stream.getVideoTracks()[0] : S.stream.getAudioTracks()[0]
    if (kind === 'video' && S.look) window.HSLooks.use(nt) // the look carries on with the new camera
    else for (const s of allSenders()) if (s.track && s.track.kind === nt.kind) s.replaceTrack(nt).catch(() => {})
    if (old) { S.stream.removeTrack(old); old.stop() }
    S.stream.addTrack(nt); applyEnabled(); attachSelf()
    if (kind === 'audio') startMeter()
  }
  function attachSelf() { document.querySelectorAll('video.self, #hsRaw').forEach(v => { const want = v.id !== 'hsRaw' && S.shown || S.stream; if (v.srcObject !== want) v.srcObject = want; try { const p = v.play?.(); p?.catch?.(() => {}) } catch {} }) }
  async function fillDevices() {
    if (!navigator.mediaDevices?.enumerateDevices) return
    let list = []; try { list = await navigator.mediaDevices.enumerateDevices() } catch { return }
    const cur = k => S.stream?.[k === 'videoinput' ? 'getVideoTracks' : 'getAudioTracks']()[0]?.getSettings?.().deviceId
    for (const [sel, kind] of [['hsCamSel', 'videoinput'], ['hsMicSel', 'audioinput']]) {
      const el = $id(sel); if (!el) continue
      const devs = list.filter(d => d.kind === kind), c = cur(kind)
      el.innerHTML = devs.map((d, i) => `<option value="${esc(d.deviceId)}" ${d.deviceId === c ? 'selected' : ''}>${esc(d.label || (kind === 'videoinput' ? 'Camera ' : 'Microphone ') + (i + 1))}</option>`).join('') || '<option>None found</option>'
    }
  }
  let meter = null
  function startMeter() {
    stopMeter()
    const AC = window.AudioContext || window.webkitAudioContext, t = S.stream?.getAudioTracks()[0]
    if (!AC || !t) return
    try {
      const ctx = new AC(), src = ctx.createMediaStreamSource(new MediaStream([t])), an = ctx.createAnalyser(); an.fftSize = 512; src.connect(an)
      const buf = new Uint8Array(an.fftSize)
      const loop = () => {
        an.getByteTimeDomainData(buf); let sum = 0; for (const v of buf) { const x = (v - 128) / 128; sum += x * x }
        const lvl = S.micOn ? Math.min(1, Math.sqrt(sum / buf.length) * 4) : 0
        document.querySelectorAll('.hs-meter i').forEach(el => { el.style.width = Math.round(lvl * 100) + '%' })
        meter.raf = requestAnimationFrame(loop)
      }
      meter = { ctx, raf: requestAnimationFrame(loop) }
    } catch {}
  }
  function stopMeter() { if (!meter) return; cancelAnimationFrame(meter.raf); try { meter.ctx.close() } catch {} meter = null }
  const mediaPanel = () => `<div class="hs-preview"><video id="hsPreview" class="self" autoplay playsinline muted></video><div class="hs-camoff hs-camoff-self" ${S.camOn ? 'hidden' : ''}>Camera is off</div><div class="hs-meter" title="Microphone level"><i></i></div></div>
    <div class="hs-tools"><button type="button" class="hs-tool ${S.micOn ? '' : 'off'}" data-live="mic">${ic(S.micOn ? 'mic' : 'micoff')}<span>${S.micOn ? 'Mic on' : 'Mic off'}</span></button><button type="button" class="hs-tool ${S.camOn ? '' : 'off'}" data-live="cam">${ic(S.camOn ? 'cam' : 'camoff')}<span>${S.camOn ? 'Camera on' : 'Camera off'}</span></button>
    <label class="hs-switch"><input type="checkbox" id="hsMirror" ${mirror ? 'checked' : ''}> Mirror my preview</label></div>
    <div class="hs-devices"><label>Camera<select id="hsCamSel"></select></label><label>Microphone<select id="hsMicSel"></select></label></div>
    <p class="hs-fine">Mirroring only changes what you see. Other people always see you the right way round.</p>`
  async function bindMedia() { attachSelf(); applyEnabled(); startMeter(); await fillDevices() }
  function toggleMic() { S.micOn = !S.micOn; applyEnabled(); redrawToggles() }
  function toggleCam() { S.camOn = !S.camOn; applyEnabled(); redrawToggles() }
  function redrawToggles() {
    document.querySelectorAll('[data-live="mic"]').forEach(b => { b.classList.toggle('off', !S.micOn); b.innerHTML = ic(S.micOn ? 'mic' : 'micoff') + `<span>${b.classList.contains('hs-ctrl') ? (S.micOn ? 'Mute' : 'Unmute') : (S.micOn ? 'Mic on' : 'Mic off')}</span>` })
    document.querySelectorAll('[data-live="cam"]').forEach(b => { b.classList.toggle('off', !S.camOn); b.innerHTML = ic(S.camOn ? 'cam' : 'camoff') + `<span>${b.classList.contains('hs-ctrl') ? (S.camOn ? 'Stop video' : 'Start video') : (S.camOn ? 'Camera on' : 'Camera off')}</span>` })
  }

  // ======================= Go Live studio =======================
  let studioTopics = []
  async function openStudio(note) {
    if (S.call || S.room) return toast('Leave your current conversation first.')
    if ((state.profile || {}).ageBand !== 'adult') return toast('Going live for one-to-one video is for adults only.')
    if (S.random) closeRandom(true)
    if (!state.settings.discoverable) { toast('Turn on "Show me in people discovery" in Settings first.'); return }
    closeStudio(true); S.studio = true
    const mine = (state.profile.interests || []).slice(0, 12)
    studioTopics = S.live ? S.cfg.topics.slice() : (S.cfg.topics.length ? S.cfg.topics.slice() : mine.slice(0, 3))
    const o = document.createElement('div'); o.id = 'hsStudio'; o.className = 'hs-ov'
    o.innerHTML = `<div class="hs-studio" role="dialog" aria-label="Go live studio">
      <header class="hs-studio-head"><div><span class="hs-kicker ${S.live ? 'on' : ''}"><i></i>${S.live ? 'You are live' : 'Go live studio'}</span><h2>${S.live ? 'Edit how you appear' : 'Check how you look, then go live'}</h2>${note ? `<p class="hs-note">${esc(note)}</p>` : ''}</div><button class="hs-x" data-live="studio-close" aria-label="Close">×</button></header>
      <div class="hs-studio-grid"><div class="hs-studio-left">${mediaPanel()}</div>
      <form class="hs-studio-right" id="hsStudioForm">
        <label class="hs-field"><span>Headline</span><input id="hsHeadline" maxlength="80" value="${esc(S.cfg.headline)}" placeholder="What would you like to talk about?" autocomplete="off"></label>
        <div class="hs-field"><span>Topics <small>(up to 6)</small></span><div class="hs-chips" id="hsTopicChips"></div>
          <div class="hs-addtopic"><input id="hsTopicNew" maxlength="30" placeholder="Add your own topic" autocomplete="off"><button type="button" class="button small" data-live="topic-add">Add</button></div></div>
        <fieldset class="hs-field hs-accept"><span>Who can send you requests</span>
          ${[['anyone', 'Anyone', 'Anyone who can see you on Home'], ['shared', 'Shared interests', 'Only people with an interest or topic in common'], ['following', 'People I follow', 'Only people you follow']].map(([v, t, d]) => `<label class="hs-radio"><input type="radio" name="hsAccept" value="${v}" ${S.cfg.acceptFrom === v ? 'checked' : ''}><b>${t}</b><small>${d}</small></label>`).join('')}
        </fieldset>
        <div class="hs-studio-go"><button class="button primary hs-btn-xl" id="hsGoLive">${S.live ? 'Save changes' : '● Go live'}</button>${S.live ? '<button type="button" class="button hs-btn-xl" data-live="stop">Stop being live</button>' : ''}</div>
        <p class="hs-fine">You appear on Home for people who can meet you. Requests wait 45 seconds and you can hold up to 5 at once. Accepting one declines the rest.</p>
      </form></div></div>`
    document.body.appendChild(o); document.body.classList.add('hs-noscroll')
    drawTopics()
    if (await ensureStream()) bindMedia(); else { closeStudio(); return }
    $id('hsHeadline')?.focus()
  }
  function drawTopics() {
    const box = $id('hsTopicChips'); if (!box) return
    const all = [...new Set([...(state.profile.interests || []), ...studioTopics])]
    box.innerHTML = all.map(t => `<button type="button" class="hs-chip ${studioTopics.includes(t) ? 'on' : ''}" data-live="topic" data-t="${esc(t)}">${esc(t)}</button>`).join('') || '<span class="hs-fine">Add a topic below, or add interests to your profile.</span>'
  }
  function closeStudio(keep) {
    $id('hsStudio')?.remove(); document.body.classList.remove('hs-noscroll')
    if (!S.studio) return; S.studio = false
    if (!keep) { if (!S.live) S.afterLive = null; stopMeter(); releaseMedia() }
  }
  function announce() { tx({ type: 'available', headline: S.cfg.headline, topics: S.cfg.topics, acceptFrom: S.cfg.acceptFrom }) }
  function submitStudio() {
    S.cfg = { headline: ($id('hsHeadline')?.value || '').trim().slice(0, 80), topics: studioTopics.slice(0, 6), acceptFrom: document.querySelector('input[name=hsAccept]:checked')?.value || 'anyone' }
    const was = S.live
    S.live = true; announce(); S.studio = false; $id('hsStudio')?.remove(); document.body.classList.remove('hs-noscroll'); stopMeter()
    S.dockMin = false; renderDock(); rerender()
    toast(was ? 'Updated.' : 'You are live. People who can meet you see you on Home.')
  }
  function stopLive(silent) {
    if (S.call) closeCall(true)
    tx({ type: 'unavailable' }); S.live = false; S.queue = []; S.afterLive = null; closeStudio(); renderDock(); releaseMedia(); rerender()
    if (!silent) toast('You are no longer live.')
  }
  window.liveStop = stopLive

  // ======================= live dock + queue =======================
  function renderDock() {
    let d = $id('hsDock')
    if (!S.live || S.call || S.room) { d?.remove(); return }
    if (!d) { d = document.createElement('div'); d.id = 'hsDock'; document.body.appendChild(d) }
    d.className = 'hs-dock' + (S.dockMin ? ' min' : '')
    if (S.dockMin) { d.innerHTML = `<button class="hs-pill" data-live="dock-expand"><i></i>Live${S.queue.length ? ` · ${S.queue.length} ${S.queue.length === 1 ? 'request' : 'requests'}` : ''}</button>`; return }
    const who = { anyone: 'Anyone can request', shared: 'Shared interests only', following: 'People you follow only' }[S.cfg.acceptFrom]
    if (!d.querySelector('#hsDockVideo')) d.innerHTML = `<header><span class="hs-kicker on"><i></i>You're live</span><button class="hs-x small" data-live="dock-min" aria-label="Minimise">–</button></header>
      <div class="hs-dock-top"><video id="hsDockVideo" class="self" autoplay playsinline muted></video><div><b id="hsDockHead"></b><small id="hsDockSub"></small></div></div>
      <div class="hs-queue" id="hsQueue"></div>
      <footer><button class="button small" data-live="studio">Edit</button><button class="button small k-danger" data-live="stop">Stop</button></footer>`
    $id('hsDockHead').textContent = S.cfg.headline || 'Open to talk'
    $id('hsDockSub').textContent = [S.cfg.topics.join(' · '), who].filter(Boolean).join(' — ')
    const mine = new Set((state.profile.interests || []).map(x => x.toLowerCase()))
    $id('hsQueue').innerHTML = `<h4>Requests <span>${S.queue.length} / 5</span></h4>` + (S.queue.length ? S.queue.map(q => {
      const shared = (q.interests || []).filter(i => mine.has(String(i).toLowerCase()))
      return `<div class="hs-q" data-qid="${esc(q.id)}"><img src="${esc(avatarOf(q.userId, q.name, q.avatarUrl))}" alt=""><div class="hs-q-main"><b>${esc(q.name)}</b><small>${esc(q.headline || (shared.length ? 'In common: ' + shared.join(', ') : (q.interests || []).slice(0, 3).join(' · ')))}</small><div class="hs-q-bar"><i style="width:${Math.max(0, 100 - (Date.now() - q.at) / 450)}%"></i></div></div>
        <div class="hs-q-act"><button class="button small primary" data-live="accept" data-id="${esc(q.id)}">Accept</button><button class="button small" data-live="decline" data-id="${esc(q.id)}">Decline</button></div></div>`
    }).join('') : '<p class="hs-fine">Waiting for requests. People who can meet you see you on Home.</p>')
    attachSelf()
  }
  setInterval(() => {
    if (S.queue.length) { const n = S.queue.length; S.queue = S.queue.filter(q => Date.now() - q.at < 46000); if (S.queue.length !== n) renderDock(); document.querySelectorAll('.hs-q').forEach(el => { const q = S.queue.find(x => x.id === el.dataset.qid); const b = el.querySelector('.hs-q-bar i'); if (q && b) b.style.width = Math.max(0, 100 - (Date.now() - q.at) / 450) + '%' }) }
    if (S.call?.started) { const t = $id('hsTimer'); if (t) t.textContent = fmt(Math.floor((Date.now() - S.call.started) / 1000)) }
  }, 1000)

  // ======================= meeting someone =======================
  function meet(id) {
    const p = S.livePeople.find(x => x.id === id); if (!p) return toast('They are no longer live.')
    if (!S.live) { S.afterLive = id; openStudio(`Go live to send your request to ${p.name}. You both need your camera on to meet.`); return }
    sendRequest(id)
  }
  function sendRequest(id) {
    if (S.pendingOut) return toast('You already have a request waiting.')
    S.pendingOut = id; tx({ type: 'request', to: id }); toast('Request sent. Waiting for them to accept.'); rerender()
  }

  // ======================= Talk to someone (random encounters) =======================
  // CLUE: the server picks the partner (server/index.js randomMatch): random among eligible adults, not ranked by recommendations.
  //       v21: say what you want to talk about (matched by meaning, server/talk.js) and start by typing; video needs a yes from both.
  //       Next ends the conversation and goes straight back into the queue.
  function openRandom(mode, note) {
    if (S.call || S.room) return toast('Leave your current conversation first.')
    if ((state.profile || {}).ageBand !== 'adult') return toast(state.profile?.ageBand === 'teen' ? 'Random video chat is for adults only. Try a group room instead.' : 'Add your date of birth first.')
    if (S.live) stopLive(true)
    closeStudio(true)
    S.random = { ...S.pref, mode: mode || S.pref.mode, waiting: false, note: note || '' }
    drawRandom(true)
  }
  // keep what's typed and picked when the screen redraws
  function readRandom() {
    const R = S.random, t = $id('hsSay'); if (!R) return
    if (t) R.say = t.value.replace(/\s+/g, ' ').trim()
    R.mode = document.querySelector('input[name=hsRandMode]:checked')?.value || R.mode
    R.start = document.querySelector('input[name=hsRandStart]:checked')?.value || R.start
  }
  const canKeep = say => { const bio = state.profile?.bio || ''; return say.length >= 8 && !bio.toLowerCase().includes(say.toLowerCase()) && bio.length + say.length + 2 <= 300 }
  async function drawRandom(first) {
    const R = S.random; if (!R) return
    let o = $id('hsRandom')
    if (!o) { o = document.createElement('div'); o.id = 'hsRandom'; o.className = 'hs-ov'; document.body.appendChild(o); document.body.classList.add('hs-noscroll') }
    const video = R.start === 'video'
    if (!video && S.stream) { stopMeter(); releaseMedia(true) } // starting in text: the camera stays off
    const opt = (name, on, v, t, d) => `<label class="hs-radio"><input type="radio" name="${name}" value="${v}" ${on === v ? 'checked' : ''}><b>${t}</b><small>${d}</small></label>`
    const who = R.mode === 'topic' && R.say ? 'Looking for someone close to what you wrote. If nobody fits within 30 seconds, you\u2019ll meet anyone who\u2019s looking.' : R.mode === 'near' ? 'Only people who show the same town as you.' : R.mode === 'foryou' ? 'Whoever is looking and fits you best.' : 'Anyone who is looking right now.'
    const right = R.waiting
      ? `<div class="hs-rand-wait" role="status" aria-live="polite"><span class="hs-rand-pulse" aria-hidden="true"></span><h3>Looking for someone…</h3>${R.say ? `<blockquote class="hs-say-quote">${esc(R.say)}</blockquote>` : ''}<p class="hs-fine">${who} ${video ? 'You start on video, unless they chose text.' : 'You start by typing. Cameras stay off until you both say yes.'}</p>
          ${R.say && canKeep(R.say) ? '<button type="button" class="button" data-live="say-keep">Add this to my profile</button><p class="hs-fine">So people can find you by it when you\u2019re not here.</p>' : ''}
          <button type="button" class="button hs-btn-xl" data-live="random-cancel">Stop looking</button></div>`
      : `<div class="hs-field hs-say"><label for="hsSay">What do you want to talk about right now?</label><textarea id="hsSay" maxlength="140" rows="2" placeholder="The more specific, the better the match">${esc(R.say)}</textarea><small class="hs-fine">Matched by meaning, not keywords. The person you meet sees it. It isn\u2019t saved to your profile.</small></div>
        <fieldset class="hs-field hs-accept"><span>Who do you want to meet?</span>${opt('hsRandMode', R.mode, 'foryou', 'For you', 'Whoever is looking and fits you best')}${opt('hsRandMode', R.mode, 'topic', 'Closest to what I wrote', 'Opens up to anyone if nobody fits within 30 seconds')}${opt('hsRandMode', R.mode, 'anyone', 'Anyone', 'A completely random person who is also looking')}${opt('hsRandMode', R.mode, 'near', 'Near me', 'Only people who show the same town as you')}</fieldset>
        <fieldset class="hs-field hs-accept hs-startpick"><span>How do you want to start?</span>${opt('hsRandStart', R.start, 'text', 'Typing', 'Cameras come on only if you both want to')}${opt('hsRandStart', R.start, 'video', 'On video', 'If they chose typing, you start with that')}</fieldset>
        <div class="hs-studio-go"><button type="button" class="button primary hs-btn-xl" data-live="random-go">${ic('shuffle')} Start</button></div>
        <p class="hs-fine">You can press Next at any time to meet someone else, and Report ends the conversation. You won't be matched with the same person again straight away, or ever with someone you've blocked. Calls aren't recorded.</p>`
    const lr = S.lastRandom, following = lr && (state.following || []).includes(lr.userId)
    const lastRow = lr ? `<div class="hs-rand-last"><span>You just talked to <b>${esc(lr.name)}</b></span><button type="button" class="button small ${following ? '' : 'primary'}" data-action="follow-person" data-id="${esc(lr.userId)}">${following ? 'Following' : 'Follow'}</button></div>` : ''
    o.innerHTML = `<div class="hs-studio ${video ? '' : 'hs-rand-text'}" role="dialog" aria-label="Talk to someone">
      <header class="hs-studio-head"><div>${R.waiting ? '<span class="hs-kicker on"><i></i>Looking</span>' : ''}<h2>Talk to someone new</h2>${R.note ? `<p class="hs-note">${esc(R.note)}</p>` : ''}</div><button class="hs-x" data-live="random-close" aria-label="Close">×</button></header>
      <div class="hs-studio-grid">${video ? `<div class="hs-studio-left">${mediaPanel()}</div>` : ''}<div class="hs-studio-right">${lastRow}${right}</div></div></div>`
    if (!video) { if (first && !R.waiting && innerWidth > 820) $id('hsSay')?.focus(); return }
    if (S.stream) { attachSelf(); applyEnabled(); startMeter(); fillDevices() }
    else if (await ensureStream()) { if (S.random === R) bindMedia(); else if (!S.call) releaseMedia() }
    else if (S.random === R) { R.start = 'text'; R.waiting = false; drawRandom() } // no camera: typing still works
  }
  async function keepSay() {
    const R = S.random, p = state.profile || {}; if (!R || !canKeep(R.say)) return
    const bio = (p.bio || '').trim(), next = (bio ? bio + (/[.!?\u2026]$/.test(bio) ? ' ' : '. ') : '') + R.say
    try { await K.api('PATCH', '/api/me', { name: p.name, bio: next, interests: p.interests || [] }); p.bio = next; toast('Added to your profile. You can edit it there any time.'); if (S.random?.waiting) drawRandom(); K.refresh && K.refresh() } catch (e) { toast(e.message || 'Could not save that.') }
  }
  function startRandom() {
    const R = S.random; if (!R) return
    readRandom()
    if (R.start === 'video' && !S.stream) return toast('Allow your camera and microphone first, or start by typing.')
    if (!S.wsOpen) return toast('Still connecting. Try again in a moment.')
    S.pref = { mode: R.mode, say: R.say, start: R.start }
    R.waiting = true; R.note = ''; drawRandom(); if (R.start === 'video') window.HSGuard?.warm?.()
    tx({ type: 'random-join', mode: R.mode, say: R.say, start: R.start, topics: [] })
  }
  // your own half of the random chat on Home. Off until you press it, off again when you leave Home.
  async function homeCam(on) {
    if (!on) { S.homeCam = false; releaseMedia(); return rerender() }
    S.camOn = true; if (!(await ensureStream())) return
    S.homeCam = true; rerender(); attachSelf(); setTimeout(() => window.HSGuard?.warm?.(), 600) // your own picture first
  }
  function closeRandom(keepMedia) {
    if (S.random?.waiting) tx({ type: 'random-leave' })
    S.random = null; S.lastRandom = null; $id('hsRandom')?.remove()
    if (!S.call && !S.studio) document.body.classList.remove('hs-noscroll')
    if (!keepMedia) { stopMeter(); releaseMedia() }
  }
  window.liveRandom = openRandom

  // ======================= 1:1 call v2 =======================
  // ---------- camera guard (public/guard.js): on THIS device only, frames never leave it ----------
  let stopIn = null, stopOut = null
  function stopGuard() { stopIn && stopIn(); stopOut && stopOut(); stopIn = stopOut = null }
  function startGuard(rv, p) {
    stopGuard(); if (!window.HSGuard) return
    const stage = $id('hsStage'), random = S.call && S.call.random
    // random calls open blurred until the first check of their video is done (min 1.5s): nobody is flashed in the first second
    if (random) { stage.classList.add('hs-blur-start'); const t0 = Date.now(); S.call.unblur = safe => { if (!safe) return; setTimeout(() => stage.classList.remove('hs-blur-start'), Math.max(0, 1500 - (Date.now() - t0))) } }
    stopIn = HSGuard.watch(rv, { dir: 'in',
      onFirst: (safe, why) => { S.call?.unblur?.(safe || why === 'unavailable'); if (why === 'unavailable') stage.classList.remove('hs-blur-start') },
      onFlag: () => {
        stage.classList.remove('hs-blur-start')
        if (S.guardShown && Date.now() - S.guardShown < 15000) return // you chose to see it: no nagging for 15s
        if (stage.classList.contains('hs-guard-blur')) return
        stage.classList.add('hs-guard-blur')
        stage.insertAdjacentHTML('beforeend', `<div class="hs-guard-msg" id="hsGuardMsg" role="alert"><b>We blurred this for you</b><span>It may show nudity. Only your device checked it: nothing was recorded or sent.</span>
          <div><button class="button primary" data-live="call-report">Report and leave</button><button class="button" data-live="hangup">Leave</button><button class="hs-textlink" data-live="guard-show">Show anyway</button></div></div>`)
        K.api('POST', '/api/safety/flag', { dir: 'in', partner: p.userId }).catch(() => {})
      } })
    const lv = $id('localVideo'), raw = $id('hsRaw') // the check looks at the real camera, never at the look on top of it
    if (lv) stopOut = HSGuard.watch(raw || lv, { dir: 'out', onFlag: async () => {
      if (!S.camOn) return
      S.camOn = false; applyEnabled(); redrawToggles(); if (S.call) drawCallCtrls()
      const pip = lv.closest('.hs-pip'); $id('hsGuardSelf')?.remove()
      pip?.insertAdjacentHTML('afterend', `<div class="hs-guard-self" id="hsGuardSelf" role="alert"><b>Your camera was paused</b><span>It may have shown nudity, which isn't allowed here. Only your device checked: nothing was sent.</span><button class="button small" data-live="guard-resume">Turn camera back on</button></div>`)
      try { const r = await K.api('POST', '/api/safety/flag', { dir: 'out' }); if (r && r.cooldown) { toast('You\u2019re on a 24-hour break from random video. A moderator will check.'); if (S.call?.random) closeCall(true) } } catch {}
    } })
  }
  // reporting from inside a call: what YOU saw (their last frame) and the call chat go with it as evidence; the call ends at once
  let reasons = null
  async function callReport() {
    if (!reasons) try { reasons = (await K.api('GET', '/api/config')).reasons } catch { reasons = [{ k: 'other', label: 'Something else' }] }
    const p = S.call?.partner; if (!p) return
    S.reportFrame = HSGuard?.snapshot($id('remoteVideo')) || ''; if (window.HSCalls?.hasTable()) S.reportFrame = await HSCalls.evidence(S.reportFrame) || ''
    S.reportChat = (S.call.chat || []).slice(-20).map(m => [m.me ? 'You' : (m.name || p.name), m.text])
    S.reportWho = { id: p.userId, name: p.name }
    $id('hsCReport')?.remove()
    document.getElementById('liveOverlay')?.insertAdjacentHTML('beforeend', `<div class="hs-creport" id="hsCReport" role="dialog" aria-label="Report ${esc(p.name)}"><div class="hs-creport-in">
      <h2>Report ${esc(p.name)}</h2><p>The call ends and they're blocked for you straight away. You'll never be matched with them again.</p>
      <div class="hs-creport-list">${reasons.map((r, i) => `<label><input type="radio" name="crr" value="${esc(r.k)}" ${i === 1 ? 'checked' : ''}><span>${esc(r.label)}</span></label>`).join('')}</div>
      <textarea id="hsCRDetails" maxlength="1500" placeholder="Anything else a moderator should know? (optional)"></textarea>
      <p class="hs-fine">${S.reportFrame ? 'A still of what was on your screen and the call chat go with your report, to moderators only.' : 'The call chat goes with your report, to moderators only.'} If someone is in danger right now, call your local emergency number.</p>
      <div class="hs-creport-acts"><button class="button" data-live="creport-cancel">Cancel</button><button class="button primary" data-live="creport-send">Send report and end call</button></div></div></div>`)
  }
  async function sendCallReport() {
    const w = S.reportWho; if (!w) return
    const reason = document.querySelector('#hsCReport input[name=crr]:checked')?.value || 'other', details = $id('hsCRDetails')?.value || ''
    $id('hsCReport')?.remove()
    try { await K.api('POST', '/api/reports', { type: 'person', id: w.id, reason, details, frame: S.reportFrame, chat: S.reportChat, inCall: true }); toast('Report sent. ' + w.name + ' is blocked for you.') } catch (e) { toast(e.message || 'Could not send the report. Try again from their profile.') }
    S.reportFrame = ''; S.reportChat = []; S.reportWho = null
    if (S.call) { const random = S.call.random; closeCall(true); if (!random) stopLive(true) }
    window.K && K.refresh && K.refresh()
  }
  function startCall(p, initiator, extra) {
    closeStudio(true); S.queue = []; S.pendingOut = null
    S.call = { pc: null, partner: p, pending: [], chat: [], started: 0, unread: 0, panel: null, random: !!extra?.random, shared: extra?.shared || [], mode: extra?.mode || 'anyone', text: !!extra?.text, say: extra?.say || null, wide: !!extra?.wide, asked: false, theyAsk: false }
    if (S.call.text) { S.call.started = Date.now(); S.call.panel = 'chat' }
    S.lastPartner = p.name
    // meaning scale, tier 2: the reason you two are talking is the call's opening line (icebreaker), not their bio
    const why = S.call.random ? (extra.why || (S.call.say?.theirs ? `They want to talk about "${S.call.say.theirs}"` : S.call.shared.length ? 'You both like ' + S.call.shared.join(', ') : '')) : ((K.recs?.people?.[p.userId]?.why || []).find(w => !/^New to hellosame$/.test(w)) || '')
    S.call.why = why
    const byTopic = S.call.random && S.call.mode === 'topic' && !!S.call.say?.mine && !S.call.wide && !!why
    const sub = byTopic ? why : (S.call.random ? 'Random match' + (why ? ' \u00b7 ' : '') : '') + (why || (S.call.random ? '' : p.headline || 'One-to-one conversation'))
    renderDock()
    $id('liveOverlay')?.remove()
    const o = document.createElement('div'); o.id = 'liveOverlay'; o.className = 'hs-call' + (S.call.text ? ' hs-textcall' : '')
    o.innerHTML = `<header class="hs-top"><img src="${esc(avatarOf(p.userId, p.name, p.avatarUrl))}" alt=""><div class="hs-top-who"><b>${esc(p.name)}</b><small class="${why ? 'hs-top-why' : ''}">${esc(sub)}</small></div><span class="hs-timer" id="hsTimer">00:00</span><div class="hs-sp"></div>
      <button class="button small" data-live="call-panel" data-panel="profile">View profile</button><button class="button small subtle" data-live="call-report">Report</button></header><div id="hsBanner"></div>
      <div class="hs-main"><div class="hs-stage-wrap"><div class="hs-stage" id="hsStage"><video id="remoteVideo" autoplay playsinline></video><div class="hs-wait" id="liveWait">Connecting to ${esc(p.name)}…</div>${why ? `<div class="hs-ice" id="hsIce"><b>${esc(why)}</b><span>A good place to start.</span></div>` : ''}
        <div class="hs-pip"><video id="localVideo" class="self" autoplay playsinline muted></video><video id="hsRaw" autoplay playsinline muted aria-hidden="true"></video><div class="hs-camoff hs-camoff-self" ${S.camOn ? 'hidden' : ''}>Camera off</div></div></div></div>
        <aside class="hs-side" id="hsSide" hidden></aside></div>
      <footer class="hs-ctrls" id="hsCtrls"></footer>`
    document.body.appendChild(o); document.body.classList.add('hs-noscroll')
    if (why) setTimeout(() => $id("hsIce")?.classList.add("gone"), 20000) // the reason stays in the header afterwards
    drawCallCtrls()
    if (S.call.text) drawCallSide(); else connectVideo(initiator)
  }
  // both said yes: the same conversation carries on, now with cameras
  function goVideo(initiator) {
    const c = S.call; c.text = c.asked = c.theyAsk = false
    if (innerWidth <= 820) c.panel = null // the chat would cover the video on a phone
    $id('liveOverlay')?.classList.remove('hs-textcall'); $id('hsBanner').innerHTML = ''; $id('hsIce')?.remove() // they've already read why they matched
    drawCallSide(); drawCallCtrls(); connectVideo(initiator)
  }
  async function askVideo() {
    const c = S.call; if (!c?.text || c.asked) return
    if (!(await ensureStream())) return
    if (S.call !== c || !c.text) { if (!S.call) releaseMedia(true); return } // it ended while the browser was asking
    c.asked = !c.theyAsk; tx({ type: 'video-ask' }); if (!c.theyAsk) { drawVideoAsk(); drawCallCtrls() }
  }
  function drawVideoAsk() {
    const c = S.call, el = $id('hsBanner'); if (!c || !el) return
    el.innerHTML = c.theyAsk ? `<div class="hs-banner" role="alert"><span><b>${esc(c.partner.name)}</b> would like to turn cameras on.</span><button class="button small primary" data-live="video-ask">Turn on cameras</button><button class="button small" data-live="video-no">Not now</button></div>`
      : c.asked ? `<div class="hs-banner" role="status"><span>Asked ${esc(c.partner.name)}. They can\u2019t see you unless they say yes.</span><button class="button small" data-live="video-no">Cancel</button></div>` : ''
  }
  function connectVideo(initiator) {
    const p = S.call.partner; attachSelf()
    const rv = $id('remoteVideo')
    startGuard(rv, p)
    const fit = () => rv.classList.toggle('portrait', rv.videoHeight > rv.videoWidth)
    rv.addEventListener('loadedmetadata', fit); rv.addEventListener('resize', fit)
    if (typeof RTCPeerConnection === 'undefined') return
    const pc = S.call.pc = new RTCPeerConnection(ICE)
    outTracks().forEach(t => pc.addTrack(t, S.stream)); attachSelf()
    pc.ontrack = e => { rv.srcObject = e.streams[0]; $id('liveWait')?.remove(); if (S.call && !S.call.started) S.call.started = Date.now() }
    pc.onicecandidate = e => { if (e.candidate) tx({ type: 'signal', to: p.id, data: { candidate: e.candidate } }) }
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') { const w = $id('liveWait'); if (w) w.textContent = 'Could not connect. One of your networks is blocking video calls. Try another network (mobile data or different Wi-Fi).' } }
    if (initiator) pc.createOffer().then(x => pc.setLocalDescription(x)).then(() => tx({ type: 'signal', to: p.id, data: { sdp: pc.localDescription } }))
  }
  function drawCallCtrls() {
    const c = $id('hsCtrls'); if (!c || !S.call) return
    if (S.call.text) {
      c.innerHTML = `<button class="hs-ctrl ${S.call.asked ? 'on' : ''}" data-live="video-ask" ${S.call.asked ? 'disabled' : ''}>${ic('cam')}<span>${S.call.asked ? 'Asked' : 'Turn on cameras'}</span></button>
        <button class="hs-ctrl" data-live="next" title="End this conversation and meet someone new">${ic('next')}<span>Next</span></button>
        <button class="hs-ctrl danger" data-live="hangup">${ic('leave')}<span>Leave</span></button>`
      return
    }
    c.innerHTML = `<button class="hs-ctrl ${S.micOn ? '' : 'off'}" data-live="mic">${ic(S.micOn ? 'mic' : 'micoff')}<span>${S.micOn ? 'Mute' : 'Unmute'}</span></button>
      <button class="hs-ctrl ${S.camOn ? '' : 'off'}" data-live="cam">${ic(S.camOn ? 'cam' : 'camoff')}<span>${S.camOn ? 'Stop video' : 'Start video'}</span></button>
      <button class="hs-ctrl ${S.call.panel === 'chat' ? 'on' : ''}" data-live="call-panel" data-panel="chat">${ic('chat')}<span>Chat${S.call.unread ? ` (${S.call.unread})` : ''}</span></button>
      <button class="hs-ctrl ${S.call.panel === 'table' ? 'on' : ''}" data-live="call-panel" data-panel="table">${ic('table')}<span>Table</span></button>
      <button class="hs-ctrl ${S.call.panel === 'looks' ? 'on' : ''}" data-live="call-panel" data-panel="looks">${ic('look')}<span>Looks</span></button>
      <button class="hs-ctrl" data-live="next" title="${S.call.random ? 'End this call and meet someone new' : 'End this call and stay live for the next person'}">${ic('next')}<span>Next</span></button>
      <button class="hs-ctrl danger" data-live="hangup">${ic('leave')}<span>Leave</span></button>`
  }
  function drawCallSide(again) {
    const s = $id('hsSide'); if (!s || !S.call) return
    s.hidden = !S.call.panel; document.querySelector('#liveOverlay')?.classList.toggle('side-open', !!S.call.panel)
    if (!S.call.panel) return
    const p = S.call.partner, prof = personOf(p.userId) || {}, inp0 = $id('hsChatInput'), draft = inp0 ? inp0.value : '' // a new message must not wipe what you're typing
    const tabs = `<div class="hs-side-tabs"><button class="${S.call.panel === 'chat' ? 'on' : ''}" data-live="call-panel" data-panel="chat">Chat</button><button class="${S.call.panel === 'profile' ? 'on' : ''}" data-live="call-panel" data-panel="profile">Profile</button>${S.call.text ? '' : ['table', 'looks'].map(k => `<button class="${S.call.panel === k ? 'on' : ''}" data-live="call-panel" data-panel="${k}">${k === 'table' ? 'Table' : 'Looks'}</button>`).join('')}<button class="hs-x small" data-live="call-panel" data-panel="" aria-label="Close panel">×</button></div>`
    if (S.call.panel === 'table' || S.call.panel === 'looks') { if (s.dataset.kind === S.call.panel && !again) return; const top = s.querySelector('.cl-panel')?.scrollTop || 0; s.dataset.kind = S.call.panel; s.innerHTML = tabs + window.HSCalls.panel(S.call.panel, true); if (again) s.querySelector('.cl-panel').scrollTop = top; return } // a message arriving must not pull a slider out of your hand
    s.dataset.kind = ''
    if (S.call.panel === 'chat') {
      const y = S.call.say || {}, quoted = /^(They|You) want to talk about/.test(S.call.why || '') && (S.call.why || '').includes('\u2194')
      const opener = S.call.random && (y.mine || y.theirs || S.call.why) ? `<div class="hs-opener">${S.call.wide ? '<p>Nobody was on your topic just now, so here\u2019s someone else who\u2019s looking.</p>' : ''}${y.theirs ? `<div><small>${esc(p.name)} wants to talk about</small><b>${esc(y.theirs)}</b></div>` : ''}${y.mine ? `<div><small>You want to talk about</small><b>${esc(y.mine)}</b></div>` : ''}${quoted ? `<p>${esc(S.call.why)}</p>` : !y.theirs && S.call.why ? `<div><b>${esc(S.call.why)}</b></div>` : ''}</div>` : ''
      s.innerHTML = tabs + `<div class="hs-chat" id="hsChat">${opener}${S.call.chat.map(m => `<div class="hs-msg ${m.me ? 'me' : ''}">${m.me ? '' : `<b>${esc(m.name)}</b>`}<span>${esc(m.text)}</span></div>`).join('') || '<p class="hs-fine">Messages here are only between you two and disappear when the call ends.</p>'}</div>
        <form class="hs-chat-form" data-live-form="call-chat"><input id="hsChatInput" maxlength="500" placeholder="Write a message…" autocomplete="off"><button class="button small primary">Send</button></form>`
      const ch = $id('hsChat'); ch.scrollTop = ch.scrollHeight; S.call.unread = 0; drawCallCtrls(); const inp1 = $id('hsChatInput'); if (inp1) { inp1.value = draft; inp1.focus() }
    } else {
      const following = state.following.includes(p.userId)
      s.innerHTML = tabs + `<div class="hs-side-prof"><div class="hs-side-cover"><img src="${esc(IMG['banner:' + p.userId] || '')}" alt=""></div><img class="hs-side-av" src="${esc(avatarOf(p.userId, p.name, p.avatarUrl))}" alt="">
        <h3>${esc(p.name)}</h3><p class="hs-fine">@${esc(p.userId)}</p>${p.headline ? `<p>${esc(p.headline)}</p>` : ''}${prof.about ? `<p>${esc(prof.about)}</p>` : ''}
        <div class="hs-tags">${(prof.interests || []).map(i => `<span class="hs-tag">${esc(i)}</span>`).join('')}</div>
        <button class="button small ${following ? '' : 'primary'}" data-action="follow-person" data-id="${esc(p.userId)}">${following ? 'Following' : 'Follow'}</button></div>`
    }
  }
  async function onSignal(d) {
    const pc = S.call?.pc; if (!pc) return
    try {
      if (d.sdp) {
        await pc.setRemoteDescription(d.sdp); for (const c of S.call.pending) await pc.addIceCandidate(c); S.call.pending = []
        if (d.sdp.type === 'offer') { const a = await pc.createAnswer(); await pc.setLocalDescription(a); tx({ type: 'signal', to: S.call.partner.id, data: { sdp: pc.localDescription } }) }
      } else if (d.candidate) { if (pc.remoteDescription) await pc.addIceCandidate(d.candidate); else S.call.pending.push(d.candidate) }
    } catch (e) { console.error('signal error', e) }
  }
  function closeCall(notify, how, keepMedia) {
    if (!S.call) return
    stopGuard()
    // CLUE: after a call that actually connected, public/hs2.js shows the "follow / message / meet again" card
    const was = S.call
    // still in random chat (Next, or they moved on): no blocking card, the Talk-to-someone screen offers Follow instead
    if (was.random && keepMedia) S.lastRandom = was.started ? { userId: was.partner.userId, name: was.partner.name } : null
    else if (was.started && window.hsAfterMeet) setTimeout(() => window.hsAfterMeet({ kind: 'call', secs: Math.round((Date.now() - was.started) / 1000), people: [{ userId: was.partner.userId, name: was.partner.name }] }), 0)
    if (notify) tx({ type: 'hangup', reason: how || 'leave' })
    try { S.call.pc?.close() } catch {} window.HSCalls?.end()
    S.call = null; $id('liveOverlay')?.remove(); document.body.classList.remove('hs-noscroll')
    if (S.live) announce() // CLUE: the server hides you from the live list during a call; re-announce afterwards
    renderDock(); if (!keepMedia) releaseMedia(); rerender()
  }

  // ======================= rooms =======================
  async function roomInfo(id) {
    const r = openRooms.find(x => x.id === id); if (r) return r
    try { return await K.api('GET', '/api/rooms/' + encodeURIComponent(id)) } catch { return null }
  }
  async function joinRoom(id, opts = {}) {
    if (S.room || S.call) return toast('Leave your current conversation first.')
    const r = await roomInfo(id); if (!r) return toast('This room is no longer open.')
    const isHost = r.hostId === state.profile.id
    if (opts.direct || isHost) { if (!(await ensureStream())) return; tx({ type: 'room-join', roomId: id }); return }
    openLobby(r)
  }
  window.liveJoinRoom = joinRoom
  async function openLobby(r) {
    closeLobby(); S.lobby = r
    const o = document.createElement('div'); o.id = 'hsLobby'; o.className = 'hs-ov'; o.style.setProperty('--t', r.theme || '#b8a0f2')
    const occ = Number(r.occupancy) || 0
    o.innerHTML = `<div class="hs-studio hs-lobby" role="dialog" aria-label="Join room">
      <header class="hs-studio-head"><div><span class="hs-kicker"><i></i>${occ} / ${r.capacity} inside · hosted by ${esc(r.host || '')}</span><h2>${esc(r.name)}</h2>${r.description ? `<p class="hs-note">${esc(r.description)}</p>` : ''}</div><button class="hs-x" data-live="lobby-close" aria-label="Close">×</button></header>
      <div class="hs-studio-grid"><div class="hs-studio-left">${mediaPanel()}</div>
      <div class="hs-studio-right">${r.rules ? `<div class="hs-field"><span>Room rules</span><p class="hs-rules">${esc(r.rules)}</p></div>` : ''}
        ${(r.tags || []).length ? `<div class="hs-field"><span>Topics</span><div class="hs-tags">${r.tags.map(t => `<span class="hs-tag">${esc(t)}</span>`).join('')}</div></div>` : ''}
        <div class="hs-studio-go"><button class="button primary hs-btn-xl" data-live="lobby-join">Join room</button></div>
        <p class="hs-fine">Choose your camera and microphone first. Nobody in the room sees or hears you until you press Join.</p></div></div></div>`
    document.body.appendChild(o); document.body.classList.add('hs-noscroll')
    if (await ensureStream()) bindMedia(); else closeLobby()
  }
  function closeLobby() { $id('hsLobby')?.remove(); if (!S.lobby) return; S.lobby = null; if (!S.room && !S.studio) document.body.classList.remove('hs-noscroll'); stopMeter(); releaseMedia() }
  function enterRoom(m) {
    const wasLive = S.live
    $id('hsLobby')?.remove(); S.lobby = null; stopMeter(); closeStudio(true)
    S.live = false; S.queue = []; renderDock()
    if (wasLive) toast('You stopped being live while you are in the room.')
    S.room = { id: m.roomId, info: m.info, isHost: m.isHost, peers: new Map(), chat: m.chat || [], panel: null, unread: 0 }
    $id('liveOverlay')?.remove()
    const o = document.createElement('div'); o.id = 'liveOverlay'; o.className = 'hs-call hs-roomv'
    o.innerHTML = `<header class="hs-top" id="hsRoomTop"></header><div id="hsBanner"></div>
      <div class="hs-main"><div class="hs-stage-wrap" id="hsGridWrap"><div class="tiles hs-grid" id="roomTiles"></div></div><aside class="hs-side" id="hsSide" hidden></aside></div>
      <footer class="hs-ctrls" id="hsCtrls"></footer>`
    document.body.appendChild(o); document.body.classList.add('hs-noscroll')
    themeRoom()
    addTile('me', state.profile.name + ' (you)', true, S.room.isHost)
    for (const p of m.peers) addRoomPeer(p, true)
    drawRoomTop(); drawRoomCtrls(); layoutGrid()
  }
  function themeRoom() { const o = $id('liveOverlay'); if (o && S.room) o.style.setProperty('--t', S.room.info.theme || '#b8a0f2') }
  function drawRoomTop() {
    const t = $id('hsRoomTop'); if (!t || !S.room) return
    const i = S.room.info, n = S.room.peers.size + 1
    t.innerHTML = `<span class="hs-dot"></span><div class="hs-top-who"><b>${esc(i.name)}</b><small id="roomWho">${n} / ${i.capacity} participants${i.locked ? ' · Locked' : ''}</small></div><div class="hs-sp"></div>
      <button class="button small" data-live="room-invite">${ic('link')} Copy invite link</button>
      ${S.room.isHost ? `<button class="button small" data-live="room-lock">${i.locked ? 'Unlock room' : 'Lock room'}</button><button class="button small k-danger" data-live="room-end">End room</button>` : ''}`
  }
  function drawRoomCtrls() {
    const c = $id('hsCtrls'); if (!c || !S.room) return
    c.innerHTML = `<button class="hs-ctrl ${S.micOn ? '' : 'off'}" data-live="mic">${ic(S.micOn ? 'mic' : 'micoff')}<span>${S.micOn ? 'Mute' : 'Unmute'}</span></button>
      <button class="hs-ctrl ${S.camOn ? '' : 'off'}" data-live="cam">${ic(S.camOn ? 'cam' : 'camoff')}<span>${S.camOn ? 'Stop video' : 'Start video'}</span></button>
      <button class="hs-ctrl ${S.room.panel === 'chat' ? 'on' : ''}" data-live="room-panel" data-panel="chat">${ic('chat')}<span>Chat${S.room.unread ? ` (${S.room.unread})` : ''}</span></button>
      <button class="hs-ctrl ${S.room.panel === 'people' ? 'on' : ''}" data-live="room-panel" data-panel="people">${ic('users')}<span>People</span></button>
      <button class="hs-ctrl ${S.room.panel === 'looks' ? 'on' : ''}" data-live="room-panel" data-panel="looks">${ic('look')}<span>Looks</span></button>
      <button class="hs-ctrl danger" data-live="room-leave">${ic('leave')}<span>Leave</span></button>`
  }
  function drawRoomSide(again) {
    const s = $id('hsSide'); if (!s || !S.room) return
    const R = S.room; s.hidden = !R.panel; $id('liveOverlay')?.classList.toggle('side-open', !!R.panel); layoutGrid()
    if (!R.panel) return
    const tabs = `<div class="hs-side-tabs">${['chat', 'people', 'looks', 'about'].map(t => `<button class="${R.panel === t ? 'on' : ''}" data-live="room-panel" data-panel="${t}">${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}<button class="hs-x small" data-live="room-panel" data-panel="" aria-label="Close panel">×</button></div>`
    if (R.panel === 'looks') { if (s.dataset.kind === 'looks' && !again) return; const top = s.querySelector('.cl-panel')?.scrollTop || 0; s.dataset.kind = 'looks'; s.innerHTML = tabs + window.HSCalls.panel('looks', false); if (again) s.querySelector('.cl-panel').scrollTop = top; return }
    s.dataset.kind = ''
    if (R.panel === 'chat') {
      s.innerHTML = tabs + `<div class="hs-chat" id="hsChat">${R.chat.map(m => `<div class="hs-msg ${m.userId === state.profile.id ? 'me' : ''}">${m.userId === state.profile.id ? '' : `<b>${esc(m.from)}</b>`}<span>${esc(m.text)}</span></div>`).join('') || '<p class="hs-fine">Say hello. Room chat is not saved after everyone leaves.</p>'}</div>
        <form class="hs-chat-form" data-live-form="room-chat"><input id="hsChatInput" maxlength="500" placeholder="Message the room…" autocomplete="off"><button class="button small primary">Send</button></form>`
      const ch = $id('hsChat'); ch.scrollTop = ch.scrollHeight; R.unread = 0; drawRoomCtrls()
    } else if (R.panel === 'people') {
      const row = (id, name, uid, host, mine) => `<div class="hs-prow"><img src="${esc(avatarOf(uid, name))}" alt=""><div><b>${esc(name)}</b>${host ? '<small>Host</small>' : ''}</div>${R.isHost && !mine && !host ? `<button class="button small" data-live="room-mute" data-id="${esc(id)}">Ask to mute</button><button class="button small k-danger" data-live="room-kick" data-id="${esc(id)}">Remove</button>` : ''}</div>`
      s.innerHTML = tabs + `<div class="hs-plist">${row('me', state.profile.name + ' (you)', state.profile.id, R.isHost, true)}${[...R.peers.entries()].map(([id, p]) => row(id, p.name, p.userId, p.isHost, false)).join('')}</div>`
    } else {
      const i = R.info
      s.innerHTML = tabs + `<div class="hs-side-prof"><h3>${esc(i.name)}</h3>${i.description ? `<p>${esc(i.description)}</p>` : ''}${i.rules ? `<h4>Rules</h4><p class="hs-rules">${esc(i.rules)}</p>` : ''}<div class="hs-tags">${(i.tags || []).map(t => `<span class="hs-tag">${esc(t)}</span>`).join('')}</div><p class="hs-fine">Capacity ${i.capacity}${i.locked ? ' · locked by the host' : ''}</p></div>`
    }
  }
  function addTile(id, name, mine, host) {
    const box = $id('roomTiles'); if (!box || $id('tile-' + id)) return
    const t = document.createElement('div'); t.className = 'tile'; t.id = 'tile-' + id
    t.innerHTML = `<video autoplay playsinline ${mine ? 'muted class="self"' : ''}></video>${mine ? `<div class="hs-camoff hs-camoff-self" ${S.camOn ? 'hidden' : ''}>Camera off</div>` : ''}<span class="hs-tile-name">${esc(name)}${host ? ' · Host' : ''}</span>`
    box.appendChild(t); if (mine) { attachSelf(); watchLevel(id, S.stream) } layoutGrid()
  }
  function layoutGrid() {
    const wrap = $id('hsGridWrap'), grid = $id('roomTiles'); if (!wrap || !grid) return
    const sp = n0 => n0 >= 3 && grid.querySelector('.tile.speaking') ? 3 : 0 // a speaking tile takes 4 cells instead of 1
    const n = (grid.children.length || 1) + sp(grid.children.length), cols = n <= 1 ? 1 : n <= 4 ? 2 : n <= 9 ? 3 : 4, rows = Math.ceil(n / cols), gap = 12
    grid.classList.toggle('hs-speaker', !!sp(grid.children.length))
    const W = wrap.clientWidth - 32, H = wrap.clientHeight - 32
    const w = Math.max(120, Math.floor(Math.min((W - gap * (cols - 1)) / cols, ((H - gap * (rows - 1)) / rows) * 16 / 9)))
    grid.style.gridTemplateColumns = `repeat(${cols}, ${W > 0 ? w + 'px' : '1fr'})`
  }
  window.addEventListener('resize', layoutGrid)
  // ---- speaker view: whoever is talking gets the biggest tile (meaning scale: the person speaking is tier 1) ----
  // Local audio level only (WebAudio analyser on streams already playing here). Nothing is recorded or sent anywhere.
  const levels = new Map(); let speakTimer = null, actx = null
  function watchLevel(id, stream) {
    try {
      if (!stream || !stream.getAudioTracks().length) return
      actx ||= new (window.AudioContext || window.webkitAudioContext)()
      const an = actx.createAnalyser(); an.fftSize = 512; actx.createMediaStreamSource(stream).connect(an)
      levels.set(id, { an, buf: new Uint8Array(an.fftSize), loud: 0 })
      speakTimer ||= setInterval(pickSpeaker, 300)
    } catch {}
  }
  function pickSpeaker() {
    if (!S.room) { clearInterval(speakTimer); speakTimer = null; levels.clear(); return }
    let best = null, bv = 0
    for (const [id, l] of levels) {
      if (!$id('tile-' + id)) { levels.delete(id); continue }
      l.an.getByteTimeDomainData(l.buf); let sum = 0; for (const x of l.buf) sum += (x - 128) ** 2
      const rms = Math.sqrt(sum / l.buf.length); l.loud = rms > 6 ? Math.min(l.loud + 1, 6) : Math.max(l.loud - 1, 0)
      if (l.loud >= 2 && rms > bv) { bv = rms; best = id }
    }
    const grid = $id('roomTiles'); if (!grid) return
    const cur = grid.querySelector('.tile.speaking')?.id.slice(5)
    if (best && best !== cur) { grid.querySelectorAll('.tile.speaking').forEach(t => t.classList.remove('speaking')); $id('tile-' + best)?.classList.add('speaking'); layoutGrid() }
    else if (!best && cur && (levels.get(cur)?.loud || 0) === 0) { $id('tile-' + cur)?.classList.remove('speaking'); layoutGrid() }
  }
  function makeRoomPc(peerId) {
    const rec = S.room.peers.get(peerId); if (typeof RTCPeerConnection === 'undefined') return rec
    const p = rec.pc = new RTCPeerConnection(ICE)
    outTracks().forEach(t => p.addTrack(t, S.stream)); attachSelf()
    p.ontrack = e => { const v = document.querySelector('#tile-' + CSS.escape(peerId) + ' video'); if (v && v.srcObject !== e.streams[0]) { v.srcObject = e.streams[0]; watchLevel(peerId, e.streams[0]) } }
    p.onicecandidate = e => { if (e.candidate) tx({ type: 'room-signal', to: peerId, data: { candidate: e.candidate } }) }
    return rec
  }
  function addRoomPeer(peer, offer) {
    if (!S.room) return
    if (!S.room.peers.has(peer.id)) S.room.peers.set(peer.id, { pc: null, pending: [], name: peer.name, userId: peer.userId, isHost: !!peer.isHost })
    ;(S.room.seen ||= new Map()).set(peer.userId, peer.name)
    addTile(peer.id, peer.name, false, peer.isHost)
    if (offer) { const rec = makeRoomPc(peer.id); rec.pc?.createOffer().then(o => rec.pc.setLocalDescription(o)).then(() => tx({ type: 'room-signal', to: peer.id, data: { sdp: rec.pc.localDescription } })) }
    drawRoomTop(); if (S.room.panel === 'people') drawRoomSide()
  }
  function removeRoomPeer(id) {
    if (!S.room) return
    try { S.room.peers.get(id)?.pc?.close() } catch {} S.room.peers.delete(id); $id('tile-' + id)?.remove(); layoutGrid(); drawRoomTop(); if (S.room.panel === 'people') drawRoomSide()
  }
  async function onRoomSignal(from, d) {
    if (!S.room) return
    if (!S.room.peers.has(from)) addRoomPeer({ id: from, name: 'Someone' }, false)
    let rec = S.room.peers.get(from); if (!rec.pc) rec = makeRoomPc(from); if (!rec.pc) return
    try {
      if (d.sdp) {
        await rec.pc.setRemoteDescription(d.sdp); for (const c of rec.pending) await rec.pc.addIceCandidate(c); rec.pending = []
        if (d.sdp.type === 'offer') { const a = await rec.pc.createAnswer(); await rec.pc.setLocalDescription(a); tx({ type: 'room-signal', to: from, data: { sdp: rec.pc.localDescription } }) }
      } else if (d.candidate) { if (rec.pc.remoteDescription) await rec.pc.addIceCandidate(d.candidate); else rec.pending.push(d.candidate) }
    } catch (e) { console.error('room signal error', e) }
  }
  function leaveRoom(notify) {
    if (!S.room) return
    const seen = [...(S.room.seen || new Map()).entries()].map(([userId, name]) => ({ userId, name })), label = S.room.info?.name
    if (seen.length && window.hsAfterMeet) setTimeout(() => window.hsAfterMeet({ kind: 'room', label, people: seen }), 0)
    if (notify) tx({ type: 'room-leave' })
    for (const r of S.room.peers.values()) try { r.pc?.close() } catch {}
    S.room = null; $id('liveOverlay')?.remove(); document.body.classList.remove('hs-noscroll'); releaseMedia(); rerender()
  }
  function showBanner(text, actions) {
    const b = $id('hsBanner'); if (!b) return
    b.innerHTML = `<div class="hs-banner"><span>${esc(text)}</span>${actions || ''}<button class="button small subtle" data-live="banner-close">Dismiss</button></div>`
  }

  // ======================= clicks / forms =======================
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-live]'); if (!b) return
    const a = b.dataset.live, id = b.dataset.id
    e.preventDefault()
    if (a === 'toggle' || a === 'studio') openStudio()
    else if (a === 'studio-close') closeStudio()
    else if (a === 'stop') stopLive()
    else if (a === 'dock' || a === 'dock-expand') { S.dockMin = false; renderDock() }
    else if (a === 'dock-min') { S.dockMin = true; renderDock() }
    else if (a === 'topic') { const t = b.dataset.t; if (studioTopics.includes(t)) studioTopics = studioTopics.filter(x => x !== t); else if (studioTopics.length < 6) studioTopics.push(t); else toast('Up to 6 topics.'); drawTopics() }
    else if (a === 'topic-add') addTopic()
    else if (a === 'meet') meet(id)
    else if (a === 'accept') { if (S.queue.some(q => q.id === id)) tx({ type: 'respond', to: id, accept: true }) }
    else if (a === 'decline') { tx({ type: 'respond', to: id, accept: false }); S.queue = S.queue.filter(q => q.id !== id); renderDock() }
    else if (a === 'mic') { if (S.call || S.room) { toggleMic(); S.call ? drawCallCtrls() : drawRoomCtrls() } else toggleMic() }
    else if (a === 'cam') { if (S.call || S.room) { toggleCam(); S.call ? drawCallCtrls() : drawRoomCtrls() } else toggleCam() }
    else if (a === 'hangup') { closeCall(true); stopLive(true); toast('Call ended.') }
    else if (a === 'next' && S.call?.random) { const mode = S.call.mode; closeCall(true, 'next', true); S.random = { ...S.pref, mode, waiting: false, note: '' }; drawRandom().then(startRandom) }
    else if (a === 'next') { closeCall(true, 'next'); toast('You are still live. The next request will show in your dock.') }
    else if (a === 'random') { const on = S.homeCam && S.stream; if (on) S.pref.start = 'video'; openRandom(b.dataset.mode || undefined); if (on && S.random) startRandom() } // camera already on: straight to looking
    else if (a === 'home-cam') homeCam(!S.homeCam)
    else if (a === 'random-go') startRandom()
    else if (a === 'random-cancel') { tx({ type: 'random-leave' }); if (S.random) { S.random.waiting = false; drawRandom() } }
    else if (a === 'random-close') closeRandom()
    else if (a === 'say-keep') keepSay()
    else if (a === 'video-ask') askVideo()
    else if (a === 'video-no') { const c = S.call; if (!c?.text) return; tx({ type: 'video-no' }); c.asked = c.theyAsk = false; releaseMedia(true); drawVideoAsk(); drawCallCtrls() }
    else if (a === 'call-panel') { if (!S.call) return; S.call.panel = b.dataset.panel && S.call.panel !== b.dataset.panel ? b.dataset.panel : (b.closest('.hs-side-tabs') && b.dataset.panel ? b.dataset.panel : null); drawCallSide(); drawCallCtrls() }
    else if (a === 'call-report') { if (S.call) callReport() }
    else if (a === 'guard-show') { $id('hsStage')?.classList.remove('hs-guard-blur'); S.guardShown = Date.now(); $id('hsGuardMsg')?.remove() }
    else if (a === 'guard-resume') { S.camOn = true; applyEnabled(); redrawToggles(); $id('hsGuardSelf')?.remove(); if (S.call) drawCallCtrls() }
    else if (a === 'creport-send') sendCallReport()
    else if (a === 'creport-cancel') $id('hsCReport')?.remove()
    else if (a === 'room-leave') leaveRoom(true)
    else if (a === 'room-panel') { if (!S.room) return; S.room.panel = b.dataset.panel && (S.room.panel !== b.dataset.panel || b.closest('.hs-side-tabs')) ? b.dataset.panel : null; drawRoomSide(); drawRoomCtrls() }
    else if (a === 'room-invite') { const u = `${location.origin}/?room=${encodeURIComponent(S.room?.id || id)}`; copy(u).then(ok => toast(ok ? 'Invite link copied.' : u)) }
    else if (a === 'room-lock') tx({ type: 'room-lock', on: !S.room?.info.locked })
    else if (a === 'room-end') { if (confirm('End the room for everyone?')) tx({ type: 'room-end' }) }
    else if (a === 'room-kick') { const p = S.room?.peers.get(id); if (p && confirm(`Remove ${p.name} from the room? They will not be able to rejoin this session.`)) tx({ type: 'room-kick', id }) }
    else if (a === 'room-mute') { tx({ type: 'room-mute', id }); toast('Asked them to mute.') }
    else if (a === 'mute-now') { if (S.micOn) toggleMic(); drawRoomCtrls(); $id('hsBanner').innerHTML = '' }
    else if (a === 'banner-close') $id('hsBanner').innerHTML = ''
    else if (a === 'lobby-join') { const r = S.lobby; if (r) tx({ type: 'room-join', roomId: r.id }) }
    else if (a === 'lobby-close') closeLobby()
  })
  // Follow from the Talk-to-someone screen: kindred.js does the request; refresh just the button here
  window.addEventListener('click', e => { const f = e.target.closest('#hsRandom [data-action="follow-person"]'); if (f) setTimeout(() => { const on = (state.following || []).includes(f.dataset.id); f.textContent = on ? 'Following' : 'Follow'; f.classList.toggle('primary', !on) }, 0) }, true)
  function addTopic() {
    const inp = $id('hsTopicNew'), t = (inp?.value || '').trim().slice(0, 30); if (!t) return
    if (studioTopics.length >= 6) return toast('Up to 6 topics.')
    if (!studioTopics.some(x => x.toLowerCase() === t.toLowerCase())) studioTopics.push(t)
    inp.value = ''; drawTopics()
  }
  document.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.id === 'hsTopicNew') { e.preventDefault(); addTopic() }
    if (e.key === 'Escape') { if (S.studio) closeStudio(); else if (S.lobby) closeLobby(); else if (S.random) closeRandom() }
  })
  document.addEventListener('submit', e => {
    const f = e.target
    if (f.id === 'hsStudioForm') { e.preventDefault(); e.stopImmediatePropagation(); submitStudio() }
    const k = f.dataset.liveForm; if (!k) return
    e.preventDefault(); e.stopImmediatePropagation()
    const inp = $id('hsChatInput'), text = (inp?.value || '').trim(); if (!text) return
    inp.value = ''
    if (k === 'call-chat' && S.call) { tx({ type: 'call-chat', text }); S.call.chat.push({ me: true, text }); drawCallSide() }
    if (k === 'room-chat' && S.room) tx({ type: 'room-chat', text })
  }, true)
  document.addEventListener('change', e => {
    const t = e.target
    if (t.id === 'hsMirror') { mirror = t.checked; document.body.classList.toggle('hs-mirror', mirror); try { localStorage.setItem(PREF, mirror ? '1' : '0') } catch {} }
    if (t.name === 'hsRandStart') { readRandom(); drawRandom().then(() => document.querySelector('input[name=hsRandStart]:checked')?.focus()) }
    if (t.id === 'hsCamSel') switchDevice('video', t.value)
    if (t.id === 'hsMicSel') switchDevice('audio', t.value)
  })
  window.addEventListener('beforeunload', () => { try { S.ws?.close() } catch {} })

  // ======================= Home hooks =======================
  window.HSLive = { send: tx, attachSelf, homeCam, refreshLook, partner: () => S.call?.partner || null, closePanel: () => { if (S.call) { S.call.panel = null; drawCallSide(); drawCallCtrls() } }, redrawPanel: () => S.call ? drawCallSide(true) : S.room && drawRoomSide(true), state: () => ({ homeCam: !!S.homeCam && !!S.stream, connected: S.wsOpen, live: S.live, people: S.livePeople, queue: S.queue, pendingOut: S.pendingOut, inCall: !!S.call, inRoom: !!S.room, random: S.random ? { ...S.random } : null, callRandom: !!S.call?.random }), openStudio, joinRoom, openRandom }
  window.liveButton = () => `<button class="button small ${S.live ? '' : 'primary'}" data-live="${S.live ? 'stop' : 'studio'}">${S.live ? 'Stop being live' : 'Go live'}</button>`
  const DAY = 86400e3
  function rankedPeople() {
    const mine = new Set((state.profile.interests || []).map(x => x.toLowerCase()))
    const topics = new Set(groups.filter(g => state.joined.includes(g.id)).map(g => String(g.topic).toLowerCase()))
    const tagsOf = p => [...(p.interests || []), ...(p.topics || [])]
    const overlap = p => tagsOf(p).filter(i => mine.has(String(i).toLowerCase())).length
    const related = p => tagsOf(p).some(i => topics.has(String(i).toLowerCase()))
    let list = S.livePeople.slice()
    const R = p => (K.recs && K.recs.people[p.userId]) || {}
    if (homeFilter === 'similar') list = list.filter(p => R(p).direct || overlap(p) > 0)
    else if (homeFilter === 'related') list = list.filter(p => !R(p).direct && overlap(p) === 0 && (R(p).related || related(p)))
    else if (homeFilter === 'new') list = list.filter(p => Date.now() - p.created < 14 * DAY)
    if (window.hsPlaceOk) list = list.filter(p => window.hsPlaceOk(p.userId))
    if (homeInterestFilter.length) list = list.filter(p => homeInterestFilter.some(t => tagsOf(p).some(i => String(i).toLowerCase() === t.toLowerCase())))
    // CLUE: scores + reasons come from the server (server/recs.js) in K.recs; live topics typed in the studio add a little on top
    const rec = p => (K.recs && K.recs.people[p.userId]) || { s: 0 }
    const score = p => rec(p).s + 0.5 * (p.topics || []).filter(i => mine.has(String(i).toLowerCase())).length
    // CLUE: rank comes from the server's diversity re-ranker (server/lattice.js rerank): varied, not five of the same type in a row
    const rk = p => Number.isInteger(rec(p).rank) ? rec(p).rank : 1e6
    return list.filter(p => !rec(p).hidden).sort((a, b) => rk(a) - rk(b) || score(b) - score(a))
  }
  window.liveGrid = function () {
    const note = (h, t) => `<div class="hs-empty"><strong>${h}</strong>${t}</div>`
    if ((state.profile || {}).ageBand === 'teen') return note('Group rooms are where you meet people', 'One-to-one video with people you don\u2019t know is for adults only. Join a room below, or start one for people your age.')
    if (!state.settings.discoverable) return note('Discovery is off', 'Discovery is turned off in Settings, so other people are hidden here and you are not listed.')
    if (!S.wsOpen) return note('Connecting…', 'Connecting to hellosame\u2026')
    // meaning scale: meeting someone is the point, so the way to do it right now is the big thing when the grid is short
    const talk = (wide, quiet) => S.live || S.random?.waiting ? '' : `<article class="hs-person hs-talk ${wide ? 'wide' : ''}"><div class="hs-talk-in">
      <span class="hs-kicker on"><i></i>${quiet ? 'Nobody is live right now' : 'Or meet someone new'}</span><h3>Talk to someone</h3>
      <p>Say what’s on your mind and meet someone who wants to talk about it too. Start by typing, and turn cameras on if you both want to.</p>
      <div class="hs-talk-act"><button class="button primary" data-live="random">Start</button><button class="button" data-live="studio">Go live instead</button></div></div></article>`
    if (!S.livePeople.length) return S.live ? note('Nobody else is live right now', 'You are live, so others can find you.') : `<div class="hs-people">${talk(true, true)}</div>`
    const list = rankedPeople()
    if (!list.length) { const pl = window.hsPlaceLabel ? window.hsPlaceLabel() : ''; return note(pl ? `Nobody live in ${esc(pl)} right now` : 'No matches', pl ? 'Try a wider area, or go live and be the first person here.' : 'Nobody live matches these filters right now.') }
    return `<div class="hs-people">${list.map(p => window.hsLiveCard ? window.hsLiveCard(p) : `<article class="person-card"><h3>${esc(p.name)}</h3><span>Live now</span><button data-live="meet" data-id="${esc(p.id)}">Meet</button></article>`).join('')}${list.length < 3 ? talk(list.length === 1, false) : ''}</div>`
  }
  if (window.K?.ready) window.liveConnect() // the page's data can arrive before this file does; kindred.js then had nothing to call
})()

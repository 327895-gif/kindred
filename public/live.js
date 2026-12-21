// KINDRED live layer: real presence + real WebRTC video. Loaded AFTER app.js and kindred.js.
// CLUE: one WebSocket (/ws, authenticated by the session cookie). The server never sees video; it relays handshake messages only.
// CLUE: 1:1 = presence list on Home -> Meet -> other person accepts -> peer connection. Exactly 2 people.
//       Rooms = join by id; capacity is enforced by the SERVER. Video is a peer-to-peer mesh (fine for small rooms).
// CLUE: Home's grid and "Go live" button come from window.liveGrid / window.liveButton (called by the patched homePage() in app.js).
// TODO(scale): mesh is heavy past ~6-8 people; use an SFU (LiveKit/mediasoup) for large rooms. TODO: TURN server for strict networks.
(function () {
  'use strict'
  const ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] }
  let ws = null, wsOpen = false, wantConnected = false, retry = null
  let live = false, localStream = null, people = []
  let pc = null, partner = null, pendingCandidates = [], pendingOut = null, incoming = null
  let roomId = null, roomName = '', roomCapacity = 0, roomPcs = new Map(), roomNames = new Map()

  const css = document.createElement('style')
  css.textContent = `
  .live-thumb{display:flex;align-items:center;justify-content:center;width:100%;aspect-ratio:16/9;position:relative;overflow:hidden;background:linear-gradient(135deg,#2a2530,#161517)}
  .live-thumb b{font-size:54px;font-weight:600;color:var(--accent);opacity:.7}
  #liveOverlay{position:fixed;inset:0;z-index:1000;background:#0b0b0c;display:flex;flex-direction:column}
  #liveOverlay .stage{position:relative;flex:1;min-height:0}
  #liveOverlay #remoteVideo{width:100%;height:100%;object-fit:contain;background:#000}
  #liveOverlay #localVideo{position:absolute;right:18px;bottom:18px;width:min(24vw,240px);aspect-ratio:16/10;object-fit:cover;background:#111;border:1px solid var(--line2,#41403e)}
  #liveOverlay .who{position:absolute;left:18px;top:16px;background:rgba(9,9,9,.78);padding:7px 11px;font-size:13px;z-index:2}
  #liveOverlay .bar{display:flex;justify-content:center;gap:12px;padding:14px;border-top:1px solid var(--line,#2c2b2a)}
  #liveOverlay .wait{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:var(--muted);font-size:14px;pointer-events:none}
  #liveOverlay .tiles{display:grid;gap:8px;padding:56px 12px 12px;height:100%;box-sizing:border-box;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));grid-auto-rows:minmax(0,1fr)}
  #liveOverlay .tile{position:relative;background:#000;min-height:0;overflow:hidden}
  #liveOverlay .tile video{width:100%;height:100%;object-fit:cover}
  #liveOverlay .tile span{position:absolute;left:8px;bottom:8px;background:rgba(9,9,9,.78);padding:4px 8px;font-size:12px}
  #liveIncoming{position:fixed;right:20px;bottom:20px;z-index:1001;background:var(--panel,#171718);border:1px solid var(--line2,#41403e);padding:16px 18px;max-width:300px}
  #liveIncoming p{margin:0 0 12px;font-size:14px}
  #liveIncoming .row{display:flex;gap:10px}`
  document.head.appendChild(css)

  const tx = o => { if (ws && wsOpen) ws.send(JSON.stringify(o)) }
  const onHome = () => typeof route !== 'undefined' && route === 'home'
  const rerender = () => { if ((onHome() || route === 'room-detail') && !pc && !roomId) render() }

  // ---------- connection ----------
  function connect() {
    if (ws) return
    wantConnected = true
    ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws')
    ws.onopen = () => { wsOpen = true; if (live) tx({ type: 'available' }); rerender() }
    ws.onclose = () => {
      wsOpen = false; ws = null; people = []; rerender()
      if (wantConnected) { clearTimeout(retry); retry = setTimeout(connect, 2000) }
    }
    ws.onmessage = ev => {
      let m; try { m = JSON.parse(ev.data) } catch { return }
      switch (m.type) {
        case 'presence': people = m.people; rerender(); break
        case 'changed': window.K && K.refresh(); break
        case 'rooms': for (const r of openRooms) r.occupancy = m.occupancy[r.id] || 0; if (!roomId && !pc && (onHome() || route === 'room-detail')) render(); break
        case 'incoming': showIncoming(m.from); break
        case 'cancelled': hideIncoming(); break
        case 'declined': pendingOut = null; toast('They declined.'); rerender(); break
        case 'expired': pendingOut = null; toast('No answer.'); rerender(); break
        case 'unavailable': pendingOut = null; toast('That person is not available right now.'); rerender(); break
        case 'not-live': live = false; releaseMedia(); rerender(); break
        case 'matched': startCall(m.partner, m.initiator); break
        case 'signal': onSignal(m.data); break
        case 'ended': toast('The conversation ended.'); closeCall(false); break
        case 'room-joined': enterRoom(m); break
        case 'room-peer': addRoomPeer(m.peer, false); break
        case 'room-peer-left': removeRoomPeer(m.id); break
        case 'room-signal': onRoomSignal(m.from, m.data); break
        case 'room-full': toast('This room is full.'); releaseMedia(); break
        case 'room-denied': toast('You cannot join this room.'); releaseMedia(); break
      }
    }
  }
  function disconnect() {
    wantConnected = false; clearTimeout(retry)
    if (pc) closeCall(false); if (roomId) leaveRoom(false)
    live = false; releaseMedia(); hideIncoming(); people = []
    try { ws && ws.close() } catch {} ws = null; wsOpen = false
  }
  window.liveConnect = connect
  window.liveDisconnect = disconnect

  // ---------- media + going live ----------
  async function getMedia() {
    if (localStream) return true
    if (!navigator.mediaDevices?.getUserMedia) { toast('This browser cannot use a camera here. Use Chrome, Edge, Firefox or Safari over HTTPS.'); return false }
    try { localStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true }); return true }
    catch { toast('Camera or microphone access was not allowed.'); return false }
  }
  function releaseMedia() { if (live || pc || roomId) return; localStream?.getTracks().forEach(t => t.stop()); localStream = null }
  async function goLive() {
    if (live) return true
    if (!state.settings.discoverable) { toast('Turn on "Show me in people discovery" in Settings first.'); return false }
    if (!(await getMedia())) return false
    live = true; tx({ type: 'available' }); rerender(); return true
  }
  function stopLive(silent) {
    if (pc) closeCall(true)
    tx({ type: 'unavailable' }); live = false; releaseMedia(); rerender()
    if (!silent) toast('You are no longer live.')
  }
  window.liveStop = stopLive

  async function meet(id) {
    if (!(await goLive())) return
    pendingOut = id; tx({ type: 'request', to: id }); toast('Request sent. Waiting for them to accept.'); rerender()
  }
  function showIncoming(from) {
    hideIncoming(); incoming = from
    const d = document.createElement('div'); d.id = 'liveIncoming'
    d.innerHTML = `<p><strong>${esc(from.name)}</strong> would like to talk.</p><div class="row"><button class="button primary small" data-live="accept">Accept</button><button class="button small" data-live="decline">Decline</button></div>`
    document.body.appendChild(d)
  }
  function hideIncoming() { document.getElementById('liveIncoming')?.remove(); incoming = null }

  // ---------- one-to-one call ----------
  function overlayOne(name) {
    document.getElementById('liveOverlay')?.remove()
    const o = document.createElement('div'); o.id = 'liveOverlay'
    o.innerHTML = `<div class="stage"><video id="remoteVideo" autoplay playsinline></video><video id="localVideo" autoplay playsinline muted></video><div class="who">${esc(name)} · One-to-one</div><div class="wait" id="liveWait">Connecting…</div></div>
    <div class="bar"><button class="button" data-live="mic">Mute</button><button class="button" data-live="cam">Camera off</button><button class="button primary" data-live="hangup">Leave</button></div>`
    document.body.appendChild(o)
    document.getElementById('localVideo').srcObject = localStream
  }
  function startCall(p, initiator) {
    hideIncoming(); pendingOut = null; partner = p; pendingCandidates = []
    overlayOne(p.name)
    pc = new RTCPeerConnection(ICE)
    localStream.getTracks().forEach(t => pc.addTrack(t, localStream))
    pc.ontrack = e => { const v = document.getElementById('remoteVideo'); if (v) { v.srcObject = e.streams[0]; document.getElementById('liveWait')?.remove() } }
    pc.onicecandidate = e => { if (e.candidate) tx({ type: 'signal', to: p.id, data: { candidate: e.candidate } }) }
    pc.onconnectionstatechange = () => { if (pc && pc.connectionState === 'failed') toast('Could not connect directly. This network may need a relay (TURN) server.') }
    if (initiator) pc.createOffer().then(o => pc.setLocalDescription(o)).then(() => tx({ type: 'signal', to: p.id, data: { sdp: pc.localDescription } }))
  }
  async function onSignal(d) {
    if (!pc) return
    try {
      if (d.sdp) {
        await pc.setRemoteDescription(d.sdp)
        for (const c of pendingCandidates) await pc.addIceCandidate(c)
        pendingCandidates = []
        if (d.sdp.type === 'offer') { const a = await pc.createAnswer(); await pc.setLocalDescription(a); tx({ type: 'signal', to: partner.id, data: { sdp: pc.localDescription } }) }
      } else if (d.candidate) { if (pc.remoteDescription) await pc.addIceCandidate(d.candidate); else pendingCandidates.push(d.candidate) }
    } catch (e) { console.error('signal error', e) }
  }
  function closeCall(notify) {
    if (notify) tx({ type: 'hangup' })
    pc?.close(); pc = null; partner = null; pendingCandidates = []
    document.getElementById('liveOverlay')?.remove()
    if (live) tx({ type: 'available' }) // CLUE: the server removes you from the live list during a call; re-announce afterwards
    releaseMedia(); rerender()
  }

  // ---------- group rooms (mesh) ----------
  async function joinRoom(id) {
    if (roomId || pc) return toast('Leave your current conversation first.')
    if (!(await getMedia())) return
    tx({ type: 'room-join', roomId: id })
  }
  window.liveJoinRoom = joinRoom
  function enterRoom(m) {
    hideIncoming(); live = false; roomId = m.roomId; roomName = m.name; roomCapacity = m.capacity; roomPcs = new Map(); roomNames = new Map()
    document.getElementById('liveOverlay')?.remove()
    const o = document.createElement('div'); o.id = 'liveOverlay'
    o.innerHTML = `<div class="stage"><div class="who" id="roomWho"></div><div class="tiles" id="roomTiles"></div></div>
    <div class="bar"><button class="button" data-live="mic">Mute</button><button class="button" data-live="cam">Camera off</button><button class="button primary" data-live="room-leave">Leave</button></div>`
    document.body.appendChild(o)
    addTile('me', 'You', localStream, true)
    for (const p of m.peers) addRoomPeer(p, true)
    updateRoomWho()
  }
  function updateRoomWho() { const el = document.getElementById('roomWho'); if (el) el.textContent = `${roomName} · ${roomPcs.size + 1} / ${roomCapacity} participants` }
  function addTile(id, name, stream, mine) {
    const box = document.getElementById('roomTiles'); if (!box || document.getElementById('tile-' + id)) return
    const t = document.createElement('div'); t.className = 'tile'; t.id = 'tile-' + id
    t.innerHTML = `<video autoplay playsinline ${mine ? 'muted' : ''}></video><span>${esc(name)}</span>`
    box.appendChild(t); if (stream) t.querySelector('video').srcObject = stream
  }
  function makeRoomPc(peerId, name) {
    const p = new RTCPeerConnection(ICE)
    localStream.getTracks().forEach(t => p.addTrack(t, localStream))
    const rec = { pc: p, pending: [] }
    p.ontrack = e => { const v = document.querySelector('#tile-' + CSS.escape(peerId) + ' video'); if (v) v.srcObject = e.streams[0] }
    p.onicecandidate = e => { if (e.candidate) tx({ type: 'room-signal', to: peerId, data: { candidate: e.candidate } }) }
    roomPcs.set(peerId, rec); roomNames.set(peerId, name); return rec
  }
  function addRoomPeer(peer, offer) {
    roomNames.set(peer.id, peer.name); addTile(peer.id, peer.name, null, false)
    if (offer) {
      const rec = makeRoomPc(peer.id, peer.name)
      rec.pc.createOffer().then(o => rec.pc.setLocalDescription(o)).then(() => tx({ type: 'room-signal', to: peer.id, data: { sdp: rec.pc.localDescription } }))
    }
    updateRoomWho()
  }
  function removeRoomPeer(id) { roomPcs.get(id)?.pc.close(); roomPcs.delete(id); roomNames.delete(id); document.getElementById('tile-' + id)?.remove(); updateRoomWho() }
  async function onRoomSignal(from, d) {
    if (!roomId) return
    let rec = roomPcs.get(from) || makeRoomPc(from, roomNames.get(from) || 'Someone')
    if (!document.getElementById('tile-' + from)) addTile(from, roomNames.get(from) || 'Someone', null, false)
    try {
      if (d.sdp) {
        await rec.pc.setRemoteDescription(d.sdp)
        for (const c of rec.pending) await rec.pc.addIceCandidate(c)
        rec.pending = []
        if (d.sdp.type === 'offer') { const a = await rec.pc.createAnswer(); await rec.pc.setLocalDescription(a); tx({ type: 'room-signal', to: from, data: { sdp: rec.pc.localDescription } }) }
      } else if (d.candidate) { if (rec.pc.remoteDescription) await rec.pc.addIceCandidate(d.candidate); else rec.pending.push(d.candidate) }
    } catch (e) { console.error('room signal error', e) }
    updateRoomWho()
  }
  function leaveRoom(notify) {
    if (notify) tx({ type: 'room-leave' })
    for (const r of roomPcs.values()) r.pc.close()
    roomPcs = new Map(); roomNames = new Map(); roomId = null
    document.getElementById('liveOverlay')?.remove(); releaseMedia(); rerender()
  }

  // ---------- clicks ----------
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-live]'); if (!b) return
    const a = b.dataset.live
    if (a === 'toggle') live ? stopLive() : goLive()
    else if (a === 'meet') meet(b.dataset.id)
    else if (a === 'accept') { const f = incoming; hideIncoming(); if (!f) return; goLive().then(ok => tx({ type: 'respond', to: f.id, accept: !!ok })) }
    else if (a === 'decline') { if (incoming) tx({ type: 'respond', to: incoming.id, accept: false }); hideIncoming() }
    else if (a === 'hangup') closeCall(true)
    else if (a === 'room-leave') leaveRoom(true)
    else if (a === 'mic') { const t = localStream?.getAudioTracks()[0]; if (t) { t.enabled = !t.enabled; b.textContent = t.enabled ? 'Mute' : 'Unmute' } }
    else if (a === 'cam') { const t = localStream?.getVideoTracks()[0]; if (t) { t.enabled = !t.enabled; b.textContent = t.enabled ? 'Camera off' : 'Camera on' } }
  })
  window.addEventListener('beforeunload', () => { try { ws?.close() } catch {} })

  // ---------- Home hooks (called by the patched homePage() in app.js) ----------
  window.liveButton = () => `<button class="button small ${live ? '' : 'primary'}" data-live="toggle">${live ? 'Stop being live' : 'Go live to meet'}</button>`
  const DAY = 86400e3
  function rankedPeople() {
    const mine = new Set((state.profile.interests || []).map(x => x.toLowerCase()))
    const topics = new Set(groups.filter(g => state.joined.includes(g.id)).map(g => String(g.topic).toLowerCase()))
    const overlap = p => (p.interests || []).filter(i => mine.has(String(i).toLowerCase())).length
    const related = p => (p.interests || []).some(i => topics.has(String(i).toLowerCase()))
    let list = people.slice()
    if (homeFilter === 'similar') list = list.filter(p => overlap(p) > 0)
    else if (homeFilter === 'related') list = list.filter(p => overlap(p) === 0 && related(p))
    else if (homeFilter === 'new') list = list.filter(p => Date.now() - p.created < 14 * DAY)
    if (homeInterestFilter.length) list = list.filter(p => homeInterestFilter.some(t => (p.interests || []).some(i => String(i).toLowerCase() === t.toLowerCase())))
    const learn = state.settings.learnFromKindred
    const score = p => overlap(p) * 2 + (learn ? (p.interests || []).reduce((s, i) => s + (state.interestSignals?.[i] || 0), 0) / 5 : 0)
    return list.sort((a, b) => score(b) - score(a))
  }
  window.liveGrid = function () {
    const note = t => `</div><p class="notice">${t}</p><div>`
    if (!state.settings.discoverable) return note('Discovery is turned off in Settings, so other people are hidden here and you are not listed.')
    if (!wsOpen) return note('Connecting to hellosame\u2026')
    if (!people.length) return note(`Nobody is live right now. People appear here when they turn on their camera and go live.${live ? ' You are live, so others can find you.' : ''}`)
    const list = rankedPeople()
    if (!list.length) return note('Nobody live matches these filters right now.')
    return list.map(p => {
      const meetBtn = pendingOut === p.id ? '<button disabled>Requested</button>' : `<button data-live="meet" data-id="${esc(p.id)}">Meet</button>`
      const initial = esc((p.name || '?').slice(0, 1).toUpperCase())
      const mine = (state.profile.interests || []).map(x => x.toLowerCase())
      const shared = (p.interests || []).filter(i => mine.includes(String(i).toLowerCase())).slice(0, 3)
      return `<article class="person-card"><div class="live-thumb"><b>${initial}</b><span class="availability"><i></i>Live now</span><span class="room-chip">1 : 1</span></div><div class="person-info"><span class="person-avatar" style="display:grid;place-items:center;font-size:14px">${initial}</span><div><h3>${esc(p.name)} <span style="font-weight:400;color:#8d8984">@${esc(p.userId)}</span></h3><p>${esc(p.about || '')}</p><div class="person-meta">${shared.length ? 'In common: ' + esc(shared.join(' · ')) : esc((p.interests || []).slice(0, 4).join(' · '))}</div><div class="person-actions"><button data-person="${esc(p.userId)}">View profile</button>${meetBtn}</div></div></div></article>`
    }).join('')
  }
})()

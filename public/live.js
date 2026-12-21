// KINDRED live layer (Phase A): real presence + real 1:1 WebRTC video. Loaded AFTER app.js.
// CLUE: relies on app.js globals: state, route, render, toast, esc. Nothing here is simulated.
// CLUE: a person only appears on Home after they press "Go live" (camera/mic permission granted). Never before.
// CLUE: signaling lives in server/index.js; video flows peer-to-peer. Max 2 participants per call.
// TODO(phase 8): TURN server (some networks block direct peer connections), auth, block/report enforcement.
(function () {
  const ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] }
  let ws = null, myId = null, wsOpen = false
  let live = false, localStream = null, people = []
  let pc = null, partner = null, pendingCandidates = [], pendingOut = null, incoming = null

  const css = document.createElement('style')
  css.textContent = `
  .live-thumb{display:flex;align-items:center;justify-content:center;width:100%;aspect-ratio:16/9;position:relative;overflow:hidden;background:linear-gradient(135deg,#2a2530,#161517)}
  .live-thumb b{font-size:54px;font-weight:600;color:var(--accent);opacity:.7}
  #liveOverlay{position:fixed;inset:0;z-index:1000;background:#0b0b0c;display:flex;flex-direction:column}
  #liveOverlay .stage{position:relative;flex:1;min-height:0}
  #liveOverlay #remoteVideo{width:100%;height:100%;object-fit:contain;background:#000}
  #liveOverlay #localVideo{position:absolute;right:18px;bottom:18px;width:min(24vw,240px);aspect-ratio:16/10;object-fit:cover;background:#111;border:1px solid var(--line2,#41403e)}
  #liveOverlay .who{position:absolute;left:18px;top:16px;background:rgba(9,9,9,.78);padding:7px 11px;font-size:13px}
  #liveOverlay .bar{display:flex;justify-content:center;gap:12px;padding:14px;border-top:1px solid var(--line,#2c2b2a)}
  #liveOverlay .wait{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:var(--muted);font-size:14px;pointer-events:none}
  #liveIncoming{position:fixed;right:20px;bottom:20px;z-index:1001;background:var(--panel,#171718);border:1px solid var(--line2,#41403e);padding:16px 18px;max-width:300px}
  #liveIncoming p{margin:0 0 12px;font-size:14px}
  #liveIncoming .row{display:flex;gap:10px}`
  document.head.appendChild(css)

  const WS_URL = (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws'
  const tx = o => { if (ws && wsOpen) ws.send(JSON.stringify(o)) }
  const rerenderHome = () => { if (route === 'home' && !pc) render() }

  function connect() {
    ws = new WebSocket(WS_URL)
    ws.onopen = () => { wsOpen = true; if (live) announce(); rerenderHome() }
    ws.onclose = () => { wsOpen = false; people = []; rerenderHome(); setTimeout(connect, 2000) }
    ws.onmessage = ev => {
      const m = JSON.parse(ev.data)
      if (m.type === 'welcome') myId = m.id
      else if (m.type === 'presence') { people = m.people; rerenderHome() }
      else if (m.type === 'incoming') showIncoming(m.from)
      else if (m.type === 'cancelled') hideIncoming()
      else if (m.type === 'declined') { pendingOut = null; toast('They declined.') }
      else if (m.type === 'unavailable') { pendingOut = null; toast('That person is not available right now.') }
      else if (m.type === 'matched') startCall(m.partner, m.initiator)
      else if (m.type === 'signal') onSignal(m.data)
      else if (m.type === 'ended') { toast('The conversation ended.'); closeCall(false) }
    }
  }

  function announce() {
    const p = state.profile || {}
    tx({ type: 'available', name: p.name, about: p.bio, interests: p.interests })
  }

  async function goLive() {
    if (live) return true
    if (!navigator.mediaDevices?.getUserMedia) { toast('This browser cannot use a camera here. Try Chrome, Edge, Firefox or Safari over HTTPS.'); return false }
    try { localStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true }) }
    catch (e) { toast('Camera or microphone access was not allowed.'); return false }
    live = true; announce(); rerenderHome(); return true
  }
  function stopLive() {
    if (pc) closeCall(true)
    tx({ type: 'unavailable' })
    localStream?.getTracks().forEach(t => t.stop()); localStream = null
    live = false; rerenderHome()
  }

  async function meet(id) {
    if (!(await goLive())) return
    pendingOut = id; tx({ type: 'request', to: id }); toast('Request sent. Waiting for them to accept.')
  }

  function showIncoming(from) {
    hideIncoming(); incoming = from
    const d = document.createElement('div'); d.id = 'liveIncoming'
    d.innerHTML = `<p><strong>${esc(from.name)}</strong> would like to talk.</p><div class="row"><button class="button primary small" data-live="accept">Accept</button><button class="button small" data-live="decline">Decline</button></div>`
    document.body.appendChild(d)
  }
  function hideIncoming() { document.getElementById('liveIncoming')?.remove(); incoming = null }

  function overlay(name) {
    document.getElementById('liveOverlay')?.remove()
    const o = document.createElement('div'); o.id = 'liveOverlay'
    o.innerHTML = `<div class="stage"><video id="remoteVideo" autoplay playsinline></video><video id="localVideo" autoplay playsinline muted></video><div class="who">${esc(name)} · One-to-one</div><div class="wait" id="liveWait">Connecting…</div></div>
    <div class="bar"><button class="button" data-live="mic">Mute</button><button class="button" data-live="cam">Camera off</button><button class="button primary" data-live="hangup">Leave</button></div>`
    document.body.appendChild(o)
    document.getElementById('localVideo').srcObject = localStream
  }

  function startCall(p, initiator) {
    hideIncoming(); pendingOut = null; partner = p; pendingCandidates = []
    overlay(p.name)
    pc = new RTCPeerConnection(ICE)
    localStream.getTracks().forEach(t => pc.addTrack(t, localStream))
    pc.ontrack = e => { const v = document.getElementById('remoteVideo'); if (v) { v.srcObject = e.streams[0]; document.getElementById('liveWait')?.remove() } }
    pc.onicecandidate = e => { if (e.candidate) tx({ type: 'signal', to: p.id, data: { candidate: e.candidate } }) }
    pc.onconnectionstatechange = () => { if (pc && pc.connectionState === 'failed') { toast('Could not connect directly. A relay (TURN) server is needed for this network.'); } }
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
      } else if (d.candidate) {
        if (pc.remoteDescription) await pc.addIceCandidate(d.candidate); else pendingCandidates.push(d.candidate)
      }
    } catch (e) { console.error('signal error', e) }
  }

  function closeCall(notify) {
    if (notify) tx({ type: 'hangup' })
    pc?.close(); pc = null; partner = null; pendingCandidates = []
    document.getElementById('liveOverlay')?.remove()
    rerenderHome()
  }

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-live]'); if (!b) return
    const a = b.dataset.live
    if (a === 'toggle') live ? stopLive() : goLive()
    else if (a === 'meet') meet(b.dataset.id)
    else if (a === 'accept') { const f = incoming; hideIncoming(); goLive().then(ok => { if (ok) tx({ type: 'respond', to: f.id, accept: true }); else tx({ type: 'respond', to: f.id, accept: false }) }) }
    else if (a === 'decline') { tx({ type: 'respond', to: incoming.id, accept: false }); hideIncoming() }
    else if (a === 'hangup') closeCall(true)
    else if (a === 'mic') { const t = localStream?.getAudioTracks()[0]; if (t) { t.enabled = !t.enabled; b.textContent = t.enabled ? 'Mute' : 'Unmute' } }
    else if (a === 'cam') { const t = localStream?.getVideoTracks()[0]; if (t) { t.enabled = !t.enabled; b.textContent = t.enabled ? 'Camera off' : 'Camera on' } }
  })
  window.addEventListener('beforeunload', () => { try { ws?.close() } catch (e) {} })

  // ---- hooks called from the patched homePage() in app.js ----
  window.liveButton = function () {
    return `<button class="button small ${live ? '' : 'primary'}" data-live="toggle">${live ? 'Stop being live' : 'Go live to meet'}</button>`
  }
  window.liveGrid = function () {
    if (!state.settings.discoverable) return '</div><p class="notice">Discovery is turned off in Settings, so other people are hidden here.</p><div>'
    if (!wsOpen) return '</div><p class="notice">Can\u2019t reach the Kindred server right now. Reconnecting\u2026</p><div>'
    if (!people.length) return `</div><p class="notice">Nobody is live right now. People appear here when they turn on their camera and go live.${live ? ' You are live, so others can find you.' : ''}</p><div>`
    return people.map(p => {
      const meetBtn = pendingOut === p.id ? '<button disabled>Requested</button>' : `<button data-live="meet" data-id="${esc(p.id)}">Meet</button>`
      const initial = esc((p.name || '?').slice(0, 1).toUpperCase())
      return `<article class="person-card"><div class="live-thumb"><b>${initial}</b><span class="availability"><i></i>Live now</span><span class="room-chip">1 : 1</span></div><div class="person-info"><span class="person-avatar" style="display:grid;place-items:center;font-size:14px">${initial}</span><div><h3>${esc(p.name)}</h3><p>${esc(p.about || '')}</p><div class="person-meta">${esc((p.interests || []).slice(0, 4).join(' · '))}</div><div class="person-actions">${meetBtn}</div></div></div></article>`
    }).join('')
  }

  connect()
  if (typeof route !== 'undefined' && route === 'home') render() // CLUE: app.js boots before this file loads, so repaint Home once the hooks exist
})()

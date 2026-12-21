// KINDRED signaling + presence server (Phase A).
// CLUE: this server never touches video. It only (1) lists who is live, (2) brokers 1:1 requests, (3) relays WebRTC handshake messages.
// Rules enforced here: a call has exactly 2 participants; you must be live (camera on) to request or receive; no viewer counts exist.
// TODO(phase 8): auth, persistence, blocking/reporting enforcement, rate limits per account, TURN credentials.
import http from 'node:http'
import { randomUUID } from 'node:crypto'
import { WebSocketServer } from 'ws'

const PORT = process.env.PORT || 3001
const server = http.createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/plain' })
  res.end('Kindred signaling server\n')
})
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 64 * 1024 })
const peers = new Map()

const clip = (v, n) => String(v ?? '').slice(0, n)
const send = (p, msg) => { if (p && p.ws.readyState === 1) p.ws.send(JSON.stringify(msg)) }
const listLive = () => [...peers.values()].filter(p => p.live && !p.partner)
  .map(p => ({ id: p.id, name: p.name, about: p.about, interests: p.interests }))
function broadcast() {
  const list = listLive()
  for (const p of peers.values()) send(p, { type: 'presence', people: list.filter(x => x.id !== p.id) })
}
function clearIncoming(t, reason) {
  if (!t.incomingFrom) return
  const r = peers.get(t.incomingFrom)
  clearTimeout(t.timer)
  if (r) { r.outgoingTo = null; if (reason) send(r, { type: reason, id: t.id }) }
  t.incomingFrom = null
}
function clearOutgoing(r) {
  if (!r.outgoingTo) return
  const t = peers.get(r.outgoingTo)
  if (t && t.incomingFrom === r.id) { clearTimeout(t.timer); t.incomingFrom = null; send(t, { type: 'cancelled', id: r.id }) }
  r.outgoingTo = null
}
function hangup(me) {
  if (!me.partner) return
  const q = peers.get(me.partner)
  me.partner = null
  if (q) { q.partner = null; send(q, { type: 'ended' }) }
}

wss.on('connection', ws => {
  const me = { id: randomUUID(), ws, name: '', about: '', interests: [], live: false, partner: null, incomingFrom: null, outgoingTo: null, timer: null, count: 0 }
  peers.set(me.id, me)
  send(me, { type: 'welcome', id: me.id })
  send(me, { type: 'presence', people: listLive() })
  const rate = setInterval(() => { me.count = 0 }, 10000)

  ws.on('message', raw => {
    if (++me.count > 200) return ws.close()
    let m; try { m = JSON.parse(raw) } catch { return }
    switch (m.type) {
      case 'available':
        me.name = clip(m.name, 40) || 'Someone'
        me.about = clip(m.about, 160)
        me.interests = Array.isArray(m.interests) ? m.interests.slice(0, 12).map(i => clip(i, 40)) : []
        me.live = true
        broadcast()
        break
      case 'unavailable':
        me.live = false; hangup(me); clearOutgoing(me); clearIncoming(me, 'declined'); broadcast()
        break
      case 'request': {
        const t = peers.get(m.to)
        const ok = me.live && !me.partner && !me.outgoingTo && !me.incomingFrom && t && t.id !== me.id && t.live && !t.partner && !t.incomingFrom && !t.outgoingTo
        if (!ok) return send(me, { type: 'unavailable', id: m.to })
        me.outgoingTo = t.id; t.incomingFrom = me.id
        t.timer = setTimeout(() => { clearIncoming(t, 'expired'); send(t, { type: 'cancelled', id: me.id }) }, 30000)
        send(t, { type: 'incoming', from: { id: me.id, name: me.name } })
        break
      }
      case 'respond': {
        if (me.incomingFrom !== m.to) return
        const r = peers.get(m.to)
        if (!m.accept) return clearIncoming(me, 'declined')
        clearTimeout(me.timer); me.incomingFrom = null
        if (!r || !r.live || r.partner) return send(me, { type: 'ended' })
        r.outgoingTo = null; me.partner = r.id; r.partner = me.id
        send(r, { type: 'matched', partner: { id: me.id, name: me.name }, initiator: true })
        send(me, { type: 'matched', partner: { id: r.id, name: r.name }, initiator: false })
        broadcast()
        break
      }
      case 'signal':
        if (me.partner && m.to === me.partner) send(peers.get(m.to), { type: 'signal', from: me.id, data: m.data })
        break
      case 'hangup':
        hangup(me); broadcast()
        break
    }
  })
  ws.on('close', () => {
    clearInterval(rate)
    hangup(me); clearOutgoing(me); clearIncoming(me, 'declined')
    peers.delete(me.id); broadcast()
  })
})

server.listen(PORT, () => console.log(`Kindred signaling on :${PORT}`))

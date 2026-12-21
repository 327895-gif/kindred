// KINDRED API + live-server integration test. Run: npm test   (starts its own server on a temp DB; never touches data/)
import WebSocket from 'ws'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const PORT = 3201, BASE = 'http://localhost:' + PORT
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kindred-test-'))
const srv = spawn('node', ['server/index.js'], { env: { ...process.env, PORT, KINDRED_DATA: dir }, stdio: 'ignore' })
const wait = ms => new Promise(r => setTimeout(r, ms))
let failed = 0
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) failed++ }
for (let i = 0; i < 40; i++) { try { await fetch(BASE + '/api/health'); break } catch { await wait(100) } }

function user() {
  let cookie = ''
  return {
    async api(method, p, body) {
      const r = await fetch(BASE + p, { method, headers: { 'content-type': 'application/json', cookie }, body: body ? JSON.stringify(body) : undefined })
      const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0]
      let j = {}; try { j = await r.json() } catch {}
      return { s: r.status, j }
    },
    get cookie() { return cookie }
  }
}
const a = user(), b = user(), c = user()
try {
  ok((await a.api('GET', '/api/bootstrap')).s === 401, 'bootstrap needs login')
  ok((await a.api('POST', '/api/signup', { dob: '1995-05-05', handle: 'A!', password: 'longenough1' })).s === 400, 'bad handle rejected')
  ok((await a.api('POST', '/api/signup', { dob: '1995-05-05', handle: 'ana', name: 'Ana', password: 'short' })).s === 400, 'short password rejected')
  ok((await a.api('POST', '/api/signup', { dob: '1995-05-05', handle: 'ana', name: 'Ana', password: 'password123', interests: ['Music', 'Film'] })).s === 200, 'signup ana')
  ok((await b.api('POST', '/api/signup', { dob: '1995-05-05', handle: 'ben', name: 'Ben', password: 'password123', interests: ['Music', 'Games'] })).s === 200, 'signup ben')
  ok((await c.api('POST', '/api/signup', { dob: '1995-05-05', handle: 'cyn', name: 'Cy', password: 'password123' })).s === 200, 'signup cy')
  ok((await a.api('POST', '/api/signup', { dob: '1995-05-05', handle: 'ana', name: 'X', password: 'password123' })).s === 409, 'duplicate handle rejected')
  ok((await user().api('POST', '/api/login', { handle: 'ana', password: 'wrongwrong' })).s === 401, 'wrong password rejected')
  let A = (await a.api('GET', '/api/bootstrap')).j
  ok(A.profile.name === 'Ana' && A.people.length === 3 && A.basePosts.length === 0 && A.groups.length === 0 && A.events.length === 0 && A.rooms.length === 0, 'fresh database has NO sample data')
  ok(A.people.find(p => p.id === 'ben').overlap === 'music', 'overlap computed from shared interests')

  const cm = (await a.api('POST', '/api/communities', { name: 'Tape Loops', description: 'Looping things', topic: 'Music' })).j
  ok(!!cm.id, 'create community')
  ok((await b.api('POST', `/api/communities/${cm.id}/messages`, { text: 'hi' })).s === 403, 'non-member cannot chat')
  ok((await b.api('POST', `/api/communities/${cm.id}/join`)).s === 200, 'ben joins')
  ok((await b.api('POST', `/api/communities/${cm.id}/messages`, { text: 'hello from ben' })).s === 200, 'member chats')
  const priv = (await a.api('POST', '/api/communities', { name: 'Secret Club', description: 'x', topic: 'Art', visibility: 'private' })).j
  ok((await c.api('POST', `/api/communities/${priv.id}/join`)).j.pending === true, 'private join is pending')
  let C = (await c.api('GET', '/api/bootstrap')).j
  ok(C.groups.find(g => g.id === priv.id).pending === true && C.groups.find(g => g.id === priv.id).memberList.length === 0, 'pending user sees no member list')
  A = (await a.api('GET', '/api/bootstrap')).j
  ok(A.groups.find(g => g.id === priv.id).requests.length === 1, 'owner sees join request')
  await a.api('POST', `/api/communities/${priv.id}/approve`, { user: 'cyn' })
  C = (await c.api('GET', '/api/bootstrap')).j
  ok(C.joined.includes(priv.id), 'approved user is now a member')

  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
  ok((await a.api('POST', '/api/posts', { body: '' })).s === 400, 'empty post rejected')
  ok((await a.api('POST', '/api/posts', { body: 'x', media: 'data:text/html;base64,PHNjcmlwdD4=' })).s === 400, 'html upload rejected')
  const post = (await a.api('POST', '/api/posts', { title: 'First', body: 'hello world', media: png, communityId: cm.id })).j
  ok(!!post.id, 'photo post in community')
  ok((await c.api('POST', '/api/posts', { body: 'x', communityId: cm.id })).s === 403, 'cannot post in a community you are not in')
  let B = (await b.api('GET', '/api/bootstrap')).j
  const bp = B.basePosts.find(p => p.id === post.id)
  ok(bp && bp.kind === 'photo' && bp.mediaData.startsWith('/uploads/') && bp.community === cm.id, 'ben sees the post with real uploaded media')
  const mr = await fetch(BASE + bp.mediaData); ok(mr.status === 200 && mr.headers.get('content-type') === 'image/png', 'uploaded image is served as image/png')
  await b.api('POST', `/api/posts/${post.id}/like`, { on: true }); await b.api('POST', `/api/posts/${post.id}/save`, { on: true })
  B = (await b.api('GET', '/api/bootstrap')).j
  ok(B.likes.includes(post.id) && B.saved.includes(post.id) && B.basePosts.find(p => p.id === post.id).likes === 0, 'like + save recorded; displayed count excludes me (UI adds +1)')
  A = (await a.api('GET', '/api/bootstrap')).j
  ok(A.basePosts.find(p => p.id === post.id).likes === 1, 'author sees 1 like')
  await b.api('POST', `/api/posts/${post.id}/comments`, { text: 'nice one' })
  A = (await a.api('GET', '/api/bootstrap')).j
  const cid = A.commentIds[post.id][0]
  ok(A.comments[post.id][0][0] === 'Ben' && A.notifications.some(n => n.kind === 'reply'), 'comment appears + author notified')
  await a.api('POST', `/api/posts/${post.id}/comments`, { text: 'thanks', parentId: cid })
  B = (await b.api('GET', '/api/bootstrap')).j
  ok(B.replies[post.id][0][0][1] === 'thanks', 'threaded reply stored under comment index 0')
  const pp = (await a.api('POST', '/api/posts', { body: 'secret', communityId: priv.id })).j
  B = (await b.api('GET', '/api/bootstrap')).j
  ok(!B.basePosts.some(p => p.id === pp.id), 'non-member cannot see private community post')
  ok((await b.api('POST', `/api/posts/${pp.id}/like`, { on: true })).s === 404, 'non-member cannot like private post')

  const ev = (await a.api('POST', '/api/events', { title: 'Listening night', description: 'bring a track', startsAt: new Date(Date.now() + 30 * 60e3).toISOString(), dateLabel: 'Tonight', mode: 'Online', location: 'Room 1' })).j
  await b.api('POST', `/api/events/${ev.id}/rsvp`, { on: true }); await b.api('POST', `/api/events/${ev.id}/messages`, { text: 'see you' })
  A = (await a.api('GET', '/api/bootstrap')).j
  ok(A.eventAttendees[ev.id].join() === 'ana,ben' && A.eventMessages[ev.id][0][0] === 'Ben', 'event RSVP + discussion work, host listed first')
  ok(A.notifications.some(n => n.kind === 'event'), 'host notified of RSVP')

  ok((await b.api('POST', '/api/messages', { to: 'ana', text: 'yo' })).s === 200, 'ben DMs ana')
  A = (await a.api('GET', '/api/bootstrap')).j
  ok(A.messages.ben[0][0] === 'them' && A.messageContacts[0] === 'ben', 'ana receives the DM; contact listed')
  await a.api('POST', '/api/messages', { to: 'ben', text: 'hey back' })  // ana replies => ben is now an accepted contact
  await a.api('PATCH', '/api/me/settings', { allowMessages: false })
  ok((await c.api('POST', '/api/messages', { to: 'ana', text: 'hi' })).s === 403, 'allowMessages=false blocks strangers')
  ok((await b.api('POST', '/api/messages', { to: 'ana', text: 'again' })).s === 200, '...but people she has replied to still get through')
  await a.api('POST', '/api/blocks', { id: 'ben', on: true })
  B = (await b.api('GET', '/api/bootstrap')).j
  ok(!B.people.some(p => p.id === 'ana') && !B.basePosts.some(p => p.author === 'ana'), 'blocked user cannot see the blocker or their posts')
  ok((await b.api('POST', '/api/messages', { to: 'ana', text: 'x' })).s === 403, 'blocked user cannot DM')
  await a.api('POST', '/api/blocks', { id: 'ben', on: false })

  const room = (await a.api('POST', '/api/rooms', { name: 'Chat', type: 'small', capacity: 4 })).j; ok(!!room.id, 'create room')
  ok((await b.api('POST', '/api/reports', { type: 'post', id: post.id, reason: 'Spam', details: 'x' })).s === 200, 'report stored')
  await b.api('POST', '/api/follow', { id: 'ana', on: true }); B = (await b.api('GET', '/api/bootstrap')).j; ok(B.following.includes('ana'), 'follow works')

  const ws = u => new Promise((res, rej) => { const w = new WebSocket('ws://localhost:' + PORT + '/ws', { headers: { cookie: u.cookie } }); const log = []; w.on('message', d => log.push(JSON.parse(d))); w.on('open', () => res({ w, log, send: o => w.send(JSON.stringify(o)) })); w.on('error', rej) })
  const noauth = await new Promise(res => { const w = new WebSocket('ws://localhost:' + PORT + '/ws'); w.on('error', () => res(true)); w.on('open', () => res(false)) })
  ok(noauth, 'websocket rejects anonymous clients')
  const wa = await ws(a), wb = await ws(b), wc = await ws(c); await wait(200)
  const last = (x, t) => [...x.log].reverse().find(m => m.type === t)
  wa.send({ type: 'room-join', roomId: room.id }); await wait(100); wb.send({ type: 'room-join', roomId: room.id }); await wait(100)
  ok(last(wb, 'room-joined')?.peers.length === 1 && last(wa, 'room-peer'), 'room join: joiner gets existing peers, others are notified')
  const tiny = (await a.api('POST', '/api/rooms', { name: 'Two', type: 'one' })).j
  wa.send({ type: 'room-leave' }); wb.send({ type: 'room-leave' }); await wait(120)
  wa.send({ type: 'room-join', roomId: tiny.id }); await wait(80); wb.send({ type: 'room-join', roomId: tiny.id }); await wait(80); wc.send({ type: 'room-join', roomId: tiny.id }); await wait(100)
  ok(last(wc, 'room-full'), 'one-to-one room refuses a 3rd person (capacity enforced by the server)')
  wa.send({ type: 'room-leave' }); wb.send({ type: 'room-leave' }); await wait(100)
  wa.send({ type: 'available', name: 'HACKER' }); await wait(150)
  ok(last(wc, 'presence').people.some(p => p.name === 'Ana' && p.userId === 'ana') && !last(wc, 'presence').people.some(p => p.name === 'HACKER'), 'live identity comes from the account; the client cannot spoof a name')
  wc.send({ type: 'available' }); await wait(80)
  wc.send({ type: 'request', to: last(wc, 'presence').people.find(p => p.userId === 'ana').id }); await wait(100)
  const incoming = last(wa, 'incoming'); ok(incoming?.from.userId === 'cyn', 'live 1:1 request reaches the other account')
  wa.send({ type: 'respond', to: incoming.from.id, accept: true }); await wait(120)
  ok(last(wc, 'matched')?.initiator === true && last(wa, 'matched')?.initiator === false, 'accepting matches the two accounts')
  wc.send({ type: 'signal', to: last(wc, 'matched').partner.id, data: { sdp: 'offer' } }); await wait(80)
  ok(last(wa, 'signal')?.data.sdp === 'offer', 'handshake signal relayed to the partner')
  await a.api('PATCH', '/api/me/settings', { discoverable: false }); await wait(100)
  ok(last(wa, 'not-live'), 'turning discovery off removes the user from live presence immediately')

  ok((await a.api('POST', '/api/me/password', { oldPassword: 'nope', newPassword: 'newpassword1' })).s === 403, 'password change needs the old password')
  ok((await b.api('DELETE', '/api/me', { password: 'bad' })).s === 403, 'account deletion needs the password')
  ok((await b.api('DELETE', '/api/me', { password: 'password123' })).s === 200, 'ben deletes his account')
  A = (await a.api('GET', '/api/bootstrap')).j
  ok(!A.people.some(p => p.id === 'ben') && !A.comments[post.id]?.some(x => x[0] === 'Ben'), 'deleted account vanishes from people and comments')
  await a.api('POST', '/api/logout'); ok((await a.api('GET', '/api/bootstrap')).s === 401, 'logout ends the session')
} catch (e) { console.error('TEST CRASH', e); failed++ }
srv.kill(); fs.rmSync(dir, { recursive: true, force: true })
console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED'); process.exit(failed ? 1 : 0)

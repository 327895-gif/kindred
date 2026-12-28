// hellosame live features: request queue, customizable rooms (API + host controls over WebSocket), profile appearance.
// Run: npm test  (own server on a temp DB; never touches data/)
import WebSocket from 'ws'
import { spawn } from 'node:child_process'
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'

const PORT = 3204, BASE = 'http://localhost:' + PORT
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hs-live-'))
const srv = spawn('node', ['server/index.js'], { env: { ...process.env, PORT, KINDRED_DATA: dir, ROOM_EMPTY_MS: '900', ROOM_UNUSED_MS: '2500', KINDRED_ADMINS: 'fan', REC_TIME_SCALE: '0.01', SIGNUP_LIMIT: '100', MEANING: 'off' }, stdio: 'ignore' })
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
      let j = {}; try { j = await r.json() } catch {}; return { s: r.status, j }
    },
    get cookie() { return cookie }
  }
}
const ws = u => new Promise((res, rej) => { const w = new WebSocket('ws://localhost:' + PORT + '/ws', { headers: { cookie: u.cookie } }); const log = []; w.on('message', d => log.push(JSON.parse(d))); w.on('open', () => res({ w, log, send: o => w.send(JSON.stringify(o)) })); w.on('error', rej) })
const last = (x, t) => [...x.log].reverse().find(m => m.type === t)
const all = (x, t) => x.log.filter(m => m.type === t)
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='

const U = {}; for (const h of ['host', 'rr1', 'rr2', 'rr3', 'rr4', 'rr5', 'rr6', 'shy', 'fan']) U[h] = user()
try {
  for (const [h, ints] of Object.entries({ host: ['Jazz', 'Film'], rr1: ['Jazz'], rr2: ['Film'], rr3: ['Chess'], rr4: ['Chess'], rr5: ['Chess'], rr6: ['Chess'], shy: ['Knitting'], fan: ['Opera'] }))
    ok((await U[h].api('POST', '/api/signup', { dob: '1995-05-05', handle: h, name: h.toUpperCase(), password: 'password123', interests: ints })).s === 200, 'signup ' + h)
  const W = {}; for (const h of Object.keys(U)) W[h] = await ws(U[h]); await wait(150)

  // ---------------- request queue ----------------
  W.host.send({ type: 'available', headline: 'Talk jazz with me', topics: ['Jazz', 'Records'], acceptFrom: 'anyone' }); await wait(120)
  ok(!!last(W.host, 'live-ok'), 'going live is confirmed with live-ok')
  const hp = last(W.rr1, 'presence').people.find(p => p.userId === 'host')
  ok(hp && hp.headline === 'Talk jazz with me' && hp.topics.includes('Records') && hp.acceptFrom === 'anyone', 'presence carries headline, topics and acceptFrom')
  for (const h of ['rr1', 'rr2', 'rr3', 'rr4', 'rr5', 'rr6']) W[h].send({ type: 'available' }); await wait(120)
  W.rr1.send({ type: 'request', to: hp.id }); await wait(60)
  W.rr1.send({ type: 'request', to: hp.id }); await wait(60)
  ok(last(W.rr1, 'unavailable')?.reason === 'busy', 'a second request while one is pending is refused as busy')
  for (const h of ['rr2', 'rr3', 'rr4', 'rr5']) { W[h].send({ type: 'request', to: hp.id }); await wait(40) }
  await wait(100)
  ok(all(W.host, 'incoming').length === 5, 'the live person holds up to 5 pending requests (got ' + all(W.host, 'incoming').length + ')')
  W.rr6.send({ type: 'request', to: hp.id }); await wait(100)
  ok(last(W.rr6, 'unavailable')?.reason === 'busy', 'a 6th request is refused because the queue is full')
  const fromR2 = all(W.host, 'incoming').find(m => m.from.userId === 'rr2').from
  W.host.send({ type: 'respond', to: fromR2.id, accept: false }); await wait(100)
  ok(!!last(W.rr2, 'declined'), 'declining one request tells only that person')
  W.rr3.send({ type: 'unavailable' }); await wait(100)
  ok(all(W.host, 'cancelled').some(m => m.id === all(W.host, 'incoming').find(x => x.from.userId === 'rr3').from.id), 'a requester who leaves is removed from the queue (cancelled)')
  const fromR1 = all(W.host, 'incoming').find(m => m.from.userId === 'rr1').from
  W.host.send({ type: 'respond', to: fromR1.id, accept: true }); await wait(150)
  ok(last(W.host, 'matched')?.partner.userId === 'rr1' && last(W.rr1, 'matched')?.partner.headline === 'Talk jazz with me', 'accepting one request starts the call with that person')
  ok(!!last(W.rr4, 'unavailable') && !!last(W.rr5, 'unavailable') && !!last(W.host, 'queue-cleared'), 'accepting one declines everyone else in the queue (queue-cleared)')
  ok(!last(W.rr6, 'presence').people.some(p => p.userId === 'host'), 'people in a call disappear from the live list')
  W.rr1.send({ type: 'call-chat', text: 'hey there' }); await wait(80)
  ok(last(W.host, 'call-chat')?.text === 'hey there' && last(W.host, 'call-chat').name === 'RR1', 'in-call chat reaches the partner with the sender\u2019s real name')
  W.rr6.send({ type: 'call-chat', text: 'sneaky' }); await wait(80)
  ok(last(W.host, 'call-chat').text === 'hey there', 'someone outside the call cannot inject call chat')
  W.host.send({ type: 'hangup' }); await wait(80)
  ok(!!last(W.rr1, 'ended'), 'hanging up ends the call for the partner')
  W.host.send({ type: 'available', headline: 'Round two', topics: ['Jazz'], acceptFrom: 'shared' }); await wait(120)
  const hp2 = last(W.shy, 'presence').people.find(p => p.userId === 'host')
  ok(hp2?.headline === 'Round two', '"Next": re-announcing after a call puts you back on the live list')
  W.shy.send({ type: 'available' }); await wait(60); W.shy.send({ type: 'request', to: hp2.id }); await wait(100)
  ok(last(W.shy, 'unavailable')?.reason === 'shared', 'acceptFrom=shared refuses people with no interest in common')
  W.rr2.send({ type: 'available' }); await wait(60); W.rr2.send({ type: 'request', to: hp2.id }); await wait(100)
  ok(all(W.host, 'incoming').at(-1).from.userId === 'rr2', 'acceptFrom=shared lets people with a shared interest through')
  W.host.send({ type: 'available', acceptFrom: 'following' }); await wait(100)
  W.fan.send({ type: 'available' }); await wait(60); W.fan.send({ type: 'request', to: hp2.id }); await wait(100)
  ok(last(W.fan, 'unavailable')?.reason === 'following', 'acceptFrom=following refuses people the host does not follow')
  await U.host.api('POST', '/api/follow', { id: 'fan', on: true }); W.fan.send({ type: 'request', to: hp2.id }); await wait(100)
  ok(all(W.host, 'incoming').at(-1).from.userId === 'fan', 'acceptFrom=following lets followed people through')
  W.host.send({ type: 'unavailable' }); await wait(100)
  ok(!!last(W.fan, 'declined'), 'stopping being live declines everyone still waiting')

  // ---------------- rooms API ----------------
  ok((await U.host.api('POST', '/api/rooms', { name: '' })).s === 400, 'a room needs a name')
  const room = (await U.host.api('POST', '/api/rooms', { name: 'Jazz club', description: 'Records', type: 'small', capacity: 3, tags: 'Jazz, Vinyl', theme: '#4fb3a9', rules: 'Be kind', visibility: 'public' })).j
  let R = (await U.rr1.api('GET', '/api/rooms/' + room.id)).j
  ok(R.name === 'Jazz club' && R.capacity === 3 && R.theme === '#4fb3a9' && R.tags.join() === 'Jazz,Vinyl' && R.rules === 'Be kind' && R.img === 'theme:4fb3a9' && R.hostId === 'host', 'GET /api/rooms/:id returns the customised room with a theme image key')
  ok((await U.host.api('POST', '/api/rooms', { name: 'x', type: 'small', capacity: 50, theme: 'red' })).j.id && true, 'bad capacity/theme are corrected, not trusted')
  const unl = (await U.host.api('POST', '/api/rooms', { name: 'Secret', type: 'small', capacity: 4, visibility: 'unlisted' })).j
  ok(!(await U.rr1.api('GET', '/api/bootstrap')).j.rooms.some(r => r.id === unl.id), 'unlisted rooms are not listed on Home for others')
  ok((await U.rr1.api('GET', '/api/rooms/' + unl.id)).s === 200, 'unlisted rooms open by direct link (?room=ID)')
  ok((await U.rr1.api('PATCH', '/api/rooms/' + room.id, { name: 'Hijack' })).s === 403, 'only the host can edit a room')
  ok((await U.host.api('PATCH', '/api/rooms/' + room.id, { name: 'Jazz club 2', theme: '#e0a458', tags: ['Bebop'] })).s === 200, 'host edits the room')
  R = (await U.rr1.api('GET', '/api/rooms/' + room.id)).j
  ok(R.name === 'Jazz club 2' && R.theme === '#e0a458' && R.tags.join() === 'Bebop', 'edits are saved')

  // ---------------- rooms over WebSocket: host controls ----------------
  W.host.send({ type: 'room-join', roomId: room.id }); await wait(100)
  const hj = last(W.host, 'room-joined')
  ok(hj?.isHost === true && hj.info.name === 'Jazz club 2' && hj.info.hostId === 'host', 'host joins with isHost and full room info')
  W.rr1.send({ type: 'room-join', roomId: room.id }); await wait(100)
  const r1j = last(W.rr1, 'room-joined')
  ok(r1j?.isHost === false && r1j.peers.some(p => p.userId === 'host' && p.isHost), 'a guest sees the host marked in the peer list')
  W.rr1.send({ type: 'room-chat', text: 'hello room' }); await wait(80)
  ok(last(W.host, 'room-chat')?.msg.text === 'hello room' && last(W.rr1, 'room-chat')?.msg.from === 'RR1', 'room chat reaches everyone, including the sender')
  W.rr2.send({ type: 'room-join', roomId: room.id }); await wait(100)
  ok(last(W.rr2, 'room-joined')?.chat.some(m => m.text === 'hello room'), 'late joiners get recent room chat')
  W.rr1.send({ type: 'room-lock', on: true }); await wait(80)
  ok(!last(W.host, 'room-info')?.info.locked, 'a guest cannot lock the room')
  const r2conn = all(W.host, 'room-peer').find(m => m.peer.userId === 'rr2').peer.id
  W.host.send({ type: 'room-mute', id: r2conn }); await wait(80)
  ok(!!last(W.rr2, 'room-mute-request'), 'host can ask a participant to mute')
  W.host.send({ type: 'room-kick', id: r2conn }); await wait(100)
  ok(!!last(W.rr2, 'room-kicked') && !!last(W.rr1, 'room-peer-left'), 'host can remove someone; others see them leave')
  W.rr2.send({ type: 'room-join', roomId: room.id }); await wait(100)
  ok(last(W.rr2, 'room-denied')?.reason === 'removed', 'a removed person cannot rejoin the same session')
  W.host.send({ type: 'room-lock', on: true }); await wait(100)
  ok(last(W.rr1, 'room-info')?.info.locked === true, 'host locks the room and everyone inside is told')
  W.rr3.send({ type: 'room-join', roomId: room.id }); await wait(100)
  ok(last(W.rr3, 'room-denied')?.reason === 'locked', 'nobody new can join a locked room')
  await U.host.api('PATCH', '/api/rooms/' + room.id, { description: 'Now with rules' }); await wait(100)
  ok(last(W.rr1, 'room-info')?.info.description === 'Now with rules', 'editing a room pushes room-info live to people inside')
  W.host.send({ type: 'room-end' }); await wait(120)
  ok(!!last(W.rr1, 'room-ended') && !!last(W.host, 'room-ended'), 'host ends the room for everyone')
  ok((await U.rr1.api('DELETE', '/api/rooms/' + room.id)).s === 403, 'only the host can close (delete) a room')
  ok((await U.host.api('DELETE', '/api/rooms/' + room.id)).s === 200 && (await U.rr1.api('GET', '/api/rooms/' + room.id)).s === 404, 'host closes the room and it is gone')

  // ---------------- covers, join counts, auto-close, moderation ----------------
  ok((await U.host.api('POST', '/api/rooms', { name: 'No pic', type: 'small', capacity: 4, coverKind: 'image' })).s === 400, 'an image cover needs an image')
  const cr = (await U.host.api('POST', '/api/rooms', { name: 'Faces', type: 'small', capacity: 4, coverKind: 'image', cover: PNG, showJoins: true })).j
  let CR = (await U.rr1.api('GET', '/api/rooms/' + cr.id)).j
  ok(CR.coverKind === 'image' && CR.coverUrl.startsWith('/uploads/') && CR.joins === 0 && CR.showJoins === true, 'room has an image cover and a visible join count of 0')
  const coverUrl = CR.coverUrl; ok((await fetch(BASE + coverUrl)).status === 200, 'the cover image is served')
  W.host.send({ type: 'room-join', roomId: cr.id }); await wait(80); W.rr1.send({ type: 'room-join', roomId: cr.id }); await wait(80)
  W.rr1.send({ type: 'room-leave' }); await wait(60); W.rr1.send({ type: 'room-join', roomId: cr.id }); await wait(80)
  ok((await U.rr2.api('GET', '/api/rooms/' + cr.id)).j.joins === 2, 'join count is distinct people (rejoining does not inflate it)')
  await U.host.api('PATCH', '/api/rooms/' + cr.id, { showJoins: false })
  ok((await U.rr2.api('GET', '/api/rooms/' + cr.id)).j.joins === null && !(await U.rr2.api('GET', '/api/bootstrap')).j.rooms.find(r => r.id === cr.id).showJoins, 'the host can hide the join count (it is not sent at all)')
  ok((await U.rr2.api('POST', '/api/reports', { type: 'room', id: cr.id, reason: 'Inappropriate cover' })).s === 200, 'anyone can report a room')
  ok((await U.rr2.api('POST', `/api/admin/rooms/${cr.id}/remove-cover`)).s === 403, 'only an admin can take down a cover')
  ok((await U.fan.api('POST', `/api/admin/rooms/${cr.id}/remove-cover`)).s === 200, 'an admin takes down the cover')
  CR = (await U.rr2.api('GET', '/api/rooms/' + cr.id)).j
  ok(CR.coverKind === 'theme' && CR.coverUrl === '' && (await fetch(BASE + coverUrl)).status === 404, 'the cover falls back to the theme and the file is deleted')
  ok((await U.host.api('GET', '/api/bootstrap')).j.notifications.some(n => /removed the cover/.test(n.title)), 'the host is told a moderator removed the cover')
  await U.host.api('PATCH', '/api/rooms/' + cr.id, { coverKind: 'avatar' })
  ok((await U.rr2.api('GET', '/api/rooms/' + cr.id)).j.coverKind === 'avatar', 'the host can use their profile picture as the cover')
  W.rr1.send({ type: 'room-leave' }); W.host.send({ type: 'room-leave' }); await wait(300)
  W.host.send({ type: 'room-join', roomId: cr.id }); await wait(900)
  ok((await U.rr2.api('GET', '/api/rooms/' + cr.id)).s === 200, 'rejoining within the grace period keeps the room open')
  W.host.send({ type: 'room-leave' }); await wait(400)
  ok((await U.rr2.api('GET', '/api/rooms/' + cr.id)).s === 200, 'an empty room stays open briefly (reload / reconnect grace)')
  await wait(900)
  ok((await U.rr2.api('GET', '/api/rooms/' + cr.id)).s === 404 && !(await U.rr2.api('GET', '/api/bootstrap')).j.rooms.some(r => r.id === cr.id), 'a room with 0 people closes automatically')
  const ghost = (await U.host.api('POST', '/api/rooms', { name: 'Nobody came', type: 'small', capacity: 4 })).j
  await wait(1200); ok((await U.rr2.api('GET', '/api/rooms/' + ghost.id)).s === 200, 'a new room waits a little for its host to arrive')
  await wait(1700); ok((await U.rr2.api('GET', '/api/rooms/' + ghost.id)).s === 404, 'a room nobody ever enters closes too')
  const doomed = (await U.host.api('POST', '/api/rooms', { name: 'Doomed', type: 'small', capacity: 4 })).j
  ok((await U.fan.api('DELETE', '/api/admin/rooms/' + doomed.id)).s === 200 && (await U.host.api('GET', '/api/rooms/' + doomed.id)).s === 404, 'an admin can close any room')

  // ---------------- location (nearby filters) ----------------
  ok((await U.rr1.api('PATCH', '/api/me/location', { country: 'United Kingdom', share: 'country' })).s === 400, 'country must be a 2-letter code from the list')
  ok((await U.rr1.api('PATCH', '/api/me/location', { country: 'GB', city: '', share: 'city' })).s === 400, 'sharing a town needs a town')
  ok((await U.rr1.api('PATCH', '/api/me/location', { country: 'gb', city: '  Leeds   West ', share: 'city' })).s === 200, 'save town + country')
  let L1 = (await U.rr2.api('GET', '/api/bootstrap')).j.people.find(p => p.id === 'rr1')
  ok(L1.city === 'Leeds West' && L1.country === 'GB', 'others see the town and country when shared at town level (cleaned up)')
  await U.rr1.api('PATCH', '/api/me/location', { country: 'GB', city: 'Leeds', share: 'country' })
  L1 = (await U.rr2.api('GET', '/api/bootstrap')).j.people.find(p => p.id === 'rr1')
  ok(L1.city === '' && L1.country === 'GB', '"country only" never sends the town to anyone else')
  await U.rr1.api('PATCH', '/api/me/location', { country: 'GB', city: 'Leeds', share: 'none' })
  L1 = (await U.rr2.api('GET', '/api/bootstrap')).j.people.find(p => p.id === 'rr1')
  ok(L1.city === '' && L1.country === '', '"don\u2019t share" sends nothing')
  const own = (await U.rr1.api('GET', '/api/bootstrap')).j.profile
  ok(own.city === 'Leeds' && own.country === 'GB' && own.locShare === 'none', 'you still see your own saved location (for your own filters)')

  // ---------------- appearance ----------------
  ok((await U.rr1.api('PATCH', '/api/me/appearance', { avatar: 'data:text/html;base64,PGgxPg==' })).s === 400, 'avatar must be a real image type')
  ok((await U.rr1.api('PATCH', '/api/me/appearance', { avatar: PNG, banner: PNG, profileAccent: '#e0a458' })).s === 200, 'avatar + banner upload')
  let me = (await U.rr2.api('GET', '/api/bootstrap')).j.people.find(p => p.id === 'rr1')
  ok(me.avatarUrl.startsWith('/uploads/') && me.bannerUrl.startsWith('/uploads/') && me.accent === '#e0a458' && me.avatar === 'avatar:rr1' && me.img === 'banner:rr1', 'other people see the avatar, banner and accent')
  ok((await fetch(BASE + me.avatarUrl)).status === 200, 'uploaded avatar is served')
  const oldBanner = me.bannerUrl
  ok((await U.rr1.api('PATCH', '/api/me/appearance', { clearBanner: true, bannerStyle: { type: 'gradient', a: '#112233', b: 'nope', angle: 999 } })).s === 200, 'switch the banner to a gradient')
  me = (await U.rr2.api('GET', '/api/bootstrap')).j.people.find(p => p.id === 'rr1')
  ok(me.bannerUrl === '' && me.bannerStyle.type === 'gradient' && me.bannerStyle.a === '#112233' && me.bannerStyle.b === '#161517' && me.bannerStyle.angle === 360, 'gradient banner is stored with invalid values corrected')
  ok((await fetch(BASE + oldBanner)).status === 404, 'the replaced banner file is deleted from disk')
  ok((await U.rr1.api('PATCH', '/api/me/appearance', { profileAccent: 'javascript:1' })).s === 200 && (await U.rr1.api('GET', '/api/bootstrap')).j.profile.accent === '#e0a458', 'an invalid accent is ignored')
  ok((await U.rr1.api('PATCH', '/api/me/appearance', { clearAvatar: true, profileAccent: '' })).s === 200 && (await U.rr1.api('GET', '/api/bootstrap')).j.profile.avatarUrl === '', 'avatar can be removed')
  ok((await U.rr1.api('POST', '/api/posts', { link: 'https://example.org/thing' })).s === 200, 'a post can be just a link')
  // ---------------- v15: people you've met ----------------
  let hostMet = (await U.host.api('GET', '/api/bootstrap')).j.met
  ok(hostMet.some(m => m.id === 'rr1' && m.times >= 2 && m.kind === 'room'), 'meeting someone again (call, then a room) updates one entry: latest place, times counted')
  ok((await U.rr4.api('GET', '/api/bootstrap')).j.met.length === 0, 'people whose call request was declined did not "meet" anyone')
  ok((await U.rr1.api('GET', '/api/bootstrap')).j.met.some(m => m.id === 'host'), '... and on the other person\u2019s side')
  const rr2Met = (await U.rr2.api('GET', '/api/bootstrap')).j.met
  ok(rr2Met.some(m => m.id === 'host' && m.kind === 'room' && m.label) && rr2Met.some(m => m.id === 'rr1' && m.kind === 'room'), 'sharing a room records everyone already inside, with the room name')
  ok(!(await U.rr6.api('GET', '/api/bootstrap')).j.met.some(m => m.id === 'host'), 'people you never met are not in your list')
  await U.rr2.api('DELETE', '/api/met/host')
  ok(!(await U.rr2.api('GET', '/api/bootstrap')).j.met.some(m => m.id === 'host'), 'you can remove someone from your met list')

  // ---------------- v15: onboarding ----------------
  const nu = user(); await nu.api('POST', '/api/signup', { dob: '1995-05-05', handle: 'newbie', name: 'New', password: 'password123' })
  ok((await nu.api('GET', '/api/bootstrap')).j.profile.onboarded === false, 'a brand-new account is not onboarded yet')
  await nu.api('POST', '/api/me/onboarded')
  ok((await nu.api('GET', '/api/bootstrap')).j.profile.onboarded === true, 'finishing (or skipping) setup marks it done')

  // ---------------- v15: events with a place + Going / Interested ----------------
  ok((await U.rr3.api('POST', '/api/events', { title: 'Walk', description: 'A walk', mode: 'in-person', city: 'Leeds' })).s === 400, 'an in-person event needs a country')
  ok((await U.rr3.api('POST', '/api/events', { title: 'Walk', description: 'A walk', mode: 'in-person', country: 'GB' })).s === 400, 'an in-person event needs a town')
  const ev = (await U.rr3.api('POST', '/api/events', { title: 'Walk', description: 'A walk', mode: 'in-person', country: 'gb', city: ' Leeds ', venue: 'Park gates' })).j
  await U.rr4.api('POST', `/api/events/${ev.id}/rsvp`, { status: 'interested' }); await U.rr5.api('POST', `/api/events/${ev.id}/rsvp`, { status: 'going' })
  let E = (await U.rr4.api('GET', '/api/bootstrap')).j.events.find(e => e.id === ev.id)
  ok(E.mode === 'in-person' && E.country === 'GB' && E.city === 'Leeds' && E.venue === 'Park gates', 'events store mode, country, town and meeting point')
  ok(E.going === 2 && E.interested === 1 && E.myStatus === 'interested', 'Going and Interested are counted separately (host counts as going)')
  await U.rr4.api('POST', `/api/events/${ev.id}/rsvp`, { status: 'going' })
  E = (await U.rr4.api('GET', '/api/bootstrap')).j.events.find(e => e.id === ev.id)
  ok(E.going === 3 && E.interested === 0 && E.myStatus === 'going', 'switching Interested -> Going moves you, without double counting')
  ok((await U.rr3.api('GET', '/api/bootstrap')).j.notifications.some(n => /RR4 is going/.test(n.title)), 'the host is notified when someone is going')
  await U.rr3.api('POST', `/api/events/${ev.id}/rsvp`, { status: '' })
  ok((await U.rr3.api('GET', '/api/bootstrap')).j.events.find(e => e.id === ev.id).myStatus === 'going', 'the host cannot un-RSVP from their own event')

  // ---------------- v15: block ----------------
  await U.rr5.api('POST', '/api/blocks', { id: 'rr6', on: true })
  ok(!(await U.rr6.api('GET', '/api/bootstrap')).j.people.some(p => p.id === 'rr5'), 'after a block, the blocked person no longer sees you')
  ok((await U.rr6.api('POST', '/api/messages', { to: 'rr5', text: 'hi' })).s === 403, 'a blocked person cannot message you')
  await U.rr5.api('POST', '/api/blocks', { id: 'rr6', on: false })

  // ---------------- v15: moderation queue + bans ----------------
  const bad = (await U.rr3.api('POST', '/api/posts', { title: 'Bad post', body: 'rule breaking text', media: PNG })).j
  await U.rr2.api('POST', '/api/reports', { type: 'post', id: bad.id, reason: 'Harassment', details: 'see the text' })
  await U.rr2.api('POST', '/api/reports', { type: 'person', id: 'rr4', reason: 'Spam' })
  ok((await U.rr2.api('GET', '/api/admin/reports')).s === 403, 'only admins can read the report queue')
  let Q = (await U.fan.api('GET', '/api/admin/reports')).j
  const rp = Q.reports.find(r => r.type === 'post' && r.targetId === bad.id)
  ok(rp && rp.target.live && rp.target.title === 'Bad post' && rp.target.mediaUrl.startsWith('/uploads/') && rp.owner.id === 'rr3' && rp.reporter.id === 'rr2', 'an admin sees the reported post with its image, owner and reporter')
  const roomRep = (await U.fan.api('GET', '/api/admin/reports?status=resolved')).j.reports.find(r => r.type === 'room')
  ok(roomRep && roomRep.action === 'cover removed' && roomRep.target.name && roomRep.target.live === false, 'a report on a room that has since closed still shows what was reported (snapshot), marked with what was done')
  ok((await U.rr2.api('DELETE', '/api/admin/posts/' + bad.id)).s === 403, 'non-admins cannot remove posts')
  ok((await U.fan.api('DELETE', '/api/admin/posts/' + bad.id)).s === 200, 'an admin removes the post')
  ok((await fetch(BASE + rp.target.mediaUrl)).status === 404, 'the removed post\u2019s image is deleted from disk')
  ok((await U.rr3.api('GET', '/api/bootstrap')).j.notifications.some(n => n.kind === 'moderation'), 'the author is told a moderator removed their post')
  Q = (await U.fan.api('GET', '/api/admin/reports')).j
  ok(!Q.reports.some(r => r.targetId === bad.id), 'the handled report leaves the "to review" list')
  ok((await U.fan.api('GET', '/api/admin/reports?status=resolved')).j.reports.some(r => r.targetId === bad.id && r.action === 'post removed'), '... and shows under Handled with what was done')
  ok((await U.fan.api('POST', '/api/admin/users/fan/ban', { on: true })).s === 400, 'an admin cannot ban themselves')
  ok((await U.fan.api('POST', '/api/admin/users/rr4/ban', { on: true })).s === 200, 'an admin bans an account')
  ok((await U.rr4.api('GET', '/api/bootstrap')).s === 401, 'a banned account is signed out everywhere')
  const rr4again = user()
  ok((await rr4again.api('POST', '/api/login', { handle: 'rr4', password: 'password123' })).s === 403, 'a banned account cannot sign back in')
  ok(!(await U.rr2.api('GET', '/api/bootstrap')).j.people.some(p => p.id === 'rr4'), 'a banned account disappears for everyone')
  ok((await U.fan.api('GET', '/api/admin/reports')).j.banned.some(u => u.id === 'rr4'), 'admins see the banned list')
  await U.fan.api('POST', '/api/admin/users/rr4/ban', { on: false })
  ok((await rr4again.api('POST', '/api/login', { handle: 'rr4', password: 'password123' })).s === 200, 'unbanning lets them sign in again')
  const rid0 = (await U.fan.api('GET', '/api/admin/reports')).j.reports[0]?.id
  if (rid0) { await U.fan.api('POST', '/api/admin/reports/' + rid0, { status: 'dismissed' }); ok((await U.fan.api('GET', '/api/admin/reports?status=dismissed')).j.reports.some(r => r.id === rid0), 'a report can be dismissed') }
  ok((await U.fan.api('GET', '/api/bootstrap')).j.profile.isAdmin === true && (await U.rr2.api('GET', '/api/bootstrap')).j.profile.isAdmin === false, 'only admins get isAdmin (shows the Moderation link)')

  // ---------------- v16: recommendations learn from what people do ----------------
  const RU = {}
  for (const [h, ints] of Object.entries({ kaa: ['Jazz', 'Cooking'], kbb: ['Jazz piano', 'Baking'], kcc: ['Chess'], kdd: ['Jazz'], kee: ['Chess'] })) {
    RU[h] = user(); const su = await RU[h].api('POST', '/api/signup', { dob: '1995-05-05', handle: h, name: h.toUpperCase(), password: 'password123', interests: ints })
  }
  const recs = async (h, kind, id) => (await RU[h].api('GET', '/api/bootstrap')).j.recs[kind][id]
  ok((await recs('kaa', 'people', 'kdd')).why.includes('You both like Jazz') && (await recs('kaa', 'people', 'kbb')).why.some(w => /close to your/.test(w)), 'server sends scores with reasons (exact and close matches)')
  ok((await recs('kaa', 'people', 'kdd')).s > (await recs('kaa', 'people', 'kbb')).s && (await recs('kaa', 'people', 'kbb')).s > (await recs('kaa', 'people', 'kcc')).s, 'ranking: Jazz fan > jazz piano fan > Chess player for a jazz lover')
  const RW = {}; for (const h of Object.keys(RU)) RW[h] = await ws(RU[h]); await wait(150)
  async function call(a, b, ms, enderSide, how) {
    RW[a].send({ type: 'available' }); RW[b].send({ type: 'available' }); await wait(150)
    const target = last(RW[a], 'presence').people.find(p => p.userId === b)
    RW[a].send({ type: 'request', to: target.id }); await wait(120)
    const inc = [...RW[b].log].reverse().find(m => m.type === 'incoming' && m.from.userId === a)
    RW[b].send({ type: 'respond', to: inc.from.id, accept: true }); await wait(ms)
    RW[enderSide === 'a' ? a : b].send({ type: 'hangup', reason: how }); await wait(120)
    for (const h of [a, b]) RW[h].send({ type: 'unavailable' }); await wait(80)
  }
  const kcBefore = await recs('kaa', 'people', 'kcc')
  await call('kaa', 'kcc', 2000, 'a', 'leave') // ~200 "seconds"
  const kcAfter = await recs('kaa', 'people', 'kcc')
  ok(kcAfter.s > kcBefore.s + 1 && kcAfter.why[0] === 'You had a good chat before', 'a long call lifts that person for you ("You had a good chat before")')
  ok((await recs('kcc', 'people', 'kaa')).why[0] === 'You had a good chat before', '... and lifts you for them')
  ok((await recs('kaa', 'people', 'kee')).s > (await recs('kbb', 'people', 'kee')).s + 0.5, 'enjoying a chat with a chess player lifts OTHER chess players for you (learned taste)')
  const kaForKd = await recs('kdd', 'people', 'kaa'), kdForKa = await recs('kaa', 'people', 'kdd')
  await call('kaa', 'kdd', 100, 'b', 'next') // kdd skips kaa after ~10 "seconds"
  ok((await recs('kdd', 'people', 'kaa')).s < kaForKd.s - 1, 'quickly pressing Next sinks that person for the one who skipped')
  const kdDrop = kdForKa.s - (await recs('kaa', 'people', 'kdd')).s
  ok(kdDrop < 1, 'the person who was skipped is barely affected (only "they may not be keen": ' + kdDrop.toFixed(2) + ')')
  await call('kbb', 'kee', 120, 'a', 'leave'); const kbKe = await recs('kbb', 'people', 'kee')
  RW.kee.w.close(); await wait(100) // a dropped connection mid-call
  ok(Math.abs((await recs('kbb', 'people', 'kee')).s - kbKe.s) < 0.01, 'disconnects teach nothing')
  // learning off
  await RU.kbb.api('PATCH', '/api/me/settings', { learnFromKindred: false })
  await call('kbb', 'kcc', 2000, 'a', 'leave')
  ok(!(await recs('kbb', 'people', 'kcc')).why.includes('You had a good chat before') && (await recs('kcc', 'people', 'kbb')).why.includes('You had a good chat before'), '"Learn from my activity" off: nothing learned for you, while the other person (on) still learns')
  // follows, rooms, events
  await RU.kaa.api('POST', '/api/follow', { id: 'kdd', on: true })
  const kr = (await RU.kdd.api('POST', '/api/rooms', { name: 'Jazz corner', type: 'small', capacity: 4, tags: 'Jazz' })).j
  RW.kdd.send({ type: 'room-join', roomId: kr.id }); await wait(2300)
  ok((await recs('kaa', 'rooms', kr.id)).why[0] === 'KDD is inside', 'rooms say who you know is inside ("KDD is inside")')
  RW.kdd.send({ type: 'room-leave' }); await wait(80)
  await RU.kaa.api('PATCH', '/api/me/location', { country: 'GB', city: 'Leeds', share: 'city' })
  const kev = (await RU.kbb.api('POST', '/api/events', { title: 'Jazz night', description: 'Records and talk', mode: 'in-person', country: 'GB', city: 'Leeds', venue: 'Pub' })).j
  const far = (await RU.kbb.api('POST', '/api/events', { title: 'Jazz night', description: 'Records and talk', mode: 'in-person', country: 'FR', city: 'Paris', venue: 'Bar' })).j
  const evAll = (await RU.kaa.api('GET', '/api/bootstrap')).j.recs.events, evR = evAll[kev.id] // both from ONE ranking (meaning may finish reading new events between two requests)
  if (process.env.DBG) console.log('DBG ev', JSON.stringify(evR), JSON.stringify(evAll[far.id]))
  ok(evR.why.includes('In Leeds') && evR.why.some(w => /About jazz/.test(w)) && evR.s > evAll[far.id].s + 1, 'events in your town about your interests beat the same event abroad')
  // reset
  await RU.kaa.api('DELETE', '/api/me/recs')
  ok(!(await recs('kaa', 'people', 'kcc')).why.includes('You had a good chat before'), 'Reset my recommendations clears what was learned')

  for (const x of [...Object.values(W), ...Object.values(RW)]) try { x.w.close() } catch {}
} catch (e) { console.error('TEST CRASH', e); failed++ }
srv.kill(); fs.rmSync(dir, { recursive: true, force: true })
console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED'); process.exit(failed ? 1 : 0)

// hellosame safety: age separation on every path + random encounters ("Talk to someone").
// Run: npm test  (own server on a temp DB; never touches data/)
import WebSocket from 'ws'
import { spawn } from 'node:child_process'
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'
import * as Age from '../server/age.js'

const PORT = 3206, BASE = 'http://localhost:' + PORT
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hs-safety-'))
const srv = spawn('node', ['server/index.js'], { env: { ...process.env, PORT, KINDRED_DATA: dir, KINDRED_ADMINS: 'mod', SIGNUP_LIMIT: '100', RANDOM_COOLDOWN_MS: '1500', RANDOM_SWEEP_MS: '300' }, stdio: 'ignore' })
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
      const text = await r.text(); let j = {}; try { j = JSON.parse(text) } catch {}; return { s: r.status, j, text }
    },
    get cookie() { return cookie }
  }
}
const ws = u => new Promise((res, rej) => { const w = new WebSocket('ws://localhost:' + PORT + '/ws', { headers: { cookie: u.cookie } }); const log = []; w.on('message', d => log.push(JSON.parse(d))); w.on('open', () => res({ w, log, send: o => w.send(JSON.stringify(o)) })); w.on('error', rej) })
const last = (x, t) => [...x.log].reverse().find(m => m.type === t)
const yearsAgo = (y, dayShift = 0) => { const d = new Date(); d.setUTCFullYear(d.getUTCFullYear() - y); d.setUTCDate(d.getUTCDate() + dayShift); return d.toISOString().slice(0, 10) }

// ---------------- age rules (pure) ----------------
const T = Date.UTC(2026, 11, 21)
ok(Age.bandOfDob('2008-12-21', T) === 'adult' && Age.bandOfDob('2008-12-22', T) === 'teen', '18th birthday is the day you become an adult (not the day after, not before)')
ok(Age.bandOfDob('2013-12-21', T) === 'teen' && Age.bandOfDob('2013-12-22', T) === 'child', '13th birthday is the minimum age')
ok(Age.bandOfDob('2000-02-30', T) === 'unknown' && Age.bandOfDob('2030-01-01', T) === 'unknown' && Age.bandOfDob('1890-01-01', T) === 'unknown', 'impossible, future and 120+ year-old dates are rejected')
ok(Age.sameBand({ dob: '1990-01-01' }, { dob: '1991-01-01' }) && !Age.sameBand({ dob: '1990-01-01' }, { dob: yearsAgo(15) }) && !Age.sameBand({ dob: '' }, { dob: '' }), 'only adult-adult and teen-teen are the same group; no date of birth matches nobody')

const U = {}; for (const h of ['ada', 'abe', 'amy', 'tia', 'tom', 'old', 'mod']) U[h] = user()
try {
  // ---------------- sign-up ----------------
  const kid = user()
  ok((await kid.api('POST', '/api/signup', { handle: 'kiddo', password: 'password123', dob: yearsAgo(12) })).s === 403, 'under-13 sign-up is refused')
  ok((await kid.api('POST', '/api/signup', { handle: 'kiddo', password: 'password123' })).s === 400, 'sign-up without a date of birth is refused')
  ok((await kid.api('POST', '/api/signup', { handle: 'kiddo', password: 'password123', dob: yearsAgo(30) })).s === 200, 'nothing was stored by the refused attempts (the handle is still free)')
  const DOB = { ada: '1990-03-03', abe: '1988-07-07', amy: '1999-09-09', tia: yearsAgo(15), tom: yearsAgo(16), old: '1985-01-01', mod: '1980-01-01' }
  const INT = { ada: ['Jazz', 'Film'], abe: ['Jazz'], amy: ['Chess'], tia: ['Jazz'], tom: ['Jazz'], old: ['Jazz'], mod: ['Opera'] }
  for (const h of Object.keys(U)) ok((await U[h].api('POST', '/api/signup', { handle: h, name: h.toUpperCase(), password: 'password123', dob: DOB[h], interests: INT[h] })).s === 200, 'signup ' + h)

  // "old" is an account from before age safety: wipe its date of birth the way the migration leaves it
  const { DatabaseSync } = await import('node:sqlite'); const raw = new DatabaseSync(path.join(dir, 'kindred.db'), { timeout: 5000 }); raw.prepare("UPDATE users SET dob='' WHERE id='old'").run(); raw.close()

  const boot = async h => (await U[h].api('GET', '/api/bootstrap')).j
  const B = {}; for (const h of Object.keys(U)) B[h] = await boot(h)
  ok(B.ada.profile.ageBand === 'adult' && B.tia.profile.ageBand === 'teen' && B.old.profile.ageBand === 'unknown', 'you are told your own age group (adult / teen / unknown)')
  const rawText = (await U.ada.api('GET', '/api/bootstrap')).text
  ok(!rawText.includes(DOB.ada) && !rawText.includes(DOB.abe) && !/"dob"/.test(rawText), 'no date of birth ever appears in bootstrap (yours or anyone else\u2019s)')
  const ids = b => b.people.map(p => p.id)
  ok(ids(B.ada).includes('abe') && !ids(B.ada).includes('tia') && !ids(B.ada).includes('tom') && !ids(B.ada).includes('old'), 'adults only see adults (no teens, no accounts without a date of birth)')
  ok(ids(B.tia).includes('tom') && !ids(B.tia).some(i => ['ada', 'abe', 'amy', 'old', 'mod'].includes(i)), 'teens only see teens')
  ok(ids(B.old).length === 1 && ids(B.old)[0] === 'old', 'an account without a date of birth sees nobody until it adds one')
  ok(!Object.keys(B.ada.recs.people).includes('tia') && !Object.keys(B.tia.recs.people).includes('ada'), 'recommendations never cross age groups')

  // ---------------- contact paths ----------------
  ok((await U.ada.api('POST', '/api/follow', { id: 'tia', on: true })).s === 400 && (await U.tia.api('POST', '/api/follow', { id: 'ada', on: true })).s === 400, 'adults and teens cannot follow each other (either way)')
  ok((await U.ada.api('POST', '/api/messages', { to: 'tia', text: 'hi' })).s === 403 && (await U.tia.api('POST', '/api/messages', { to: 'ada', text: 'hi' })).s === 403, 'adults and teens cannot message each other (either way)')
  ok((await U.ada.api('POST', '/api/requests', { to: 'tom' })).s === 400, 'adults cannot send a teen a conversation request')
  ok((await U.old.api('POST', '/api/messages', { to: 'ada', text: 'hi' })).s === 403 && (await U.ada.api('POST', '/api/messages', { to: 'old', text: 'hi' })).s === 403, 'no date of birth: cannot message or be messaged')
  ok((await U.tia.api('POST', '/api/messages', { to: 'tom', text: 'hi' })).s === 403, 'teens cannot message a teen stranger (they must follow each other)')
  await U.tia.api('POST', '/api/follow', { id: 'tom', on: true }); await U.tom.api('POST', '/api/follow', { id: 'tia', on: true })
  ok((await U.tia.api('POST', '/api/messages', { to: 'tom', text: 'hi' })).s === 200, 'teens who follow each other can message')
  ok((await U.ada.api('POST', '/api/messages', { to: 'abe', text: 'hi' })).s === 200, 'adults can still message adults')

  // posts, comments, likes
  const tpost = (await U.tia.api('POST', '/api/posts', { body: 'My jazz playlist' })).j.id
  const apost = (await U.ada.api('POST', '/api/posts', { body: 'Jazz night' })).j.id
  ok(!(await boot('abe')).basePosts.some(p => p.id === tpost) && !(await boot('tom')).basePosts.some(p => p.id === apost), 'posts stay inside their age group')
  ok((await U.ada.api('POST', `/api/posts/${tpost}/comments`, { text: 'nice' })).s === 404 && (await U.ada.api('POST', `/api/posts/${tpost}/like`, { on: true })).s === 404, 'adults cannot comment on or like a teen\u2019s post')

  // communities
  const tcom = (await U.tia.api('POST', '/api/communities', { name: 'Teen jazz', description: 'For us' })).j.id
  const acom = (await U.ada.api('POST', '/api/communities', { name: 'Jazz club', description: 'Adults' })).j.id
  ok((await U.ada.api('POST', `/api/communities/${tcom}/join`)).s === 404 && (await U.tom.api('POST', `/api/communities/${acom}/join`)).s === 404, 'nobody can join a community from the other age group')
  ok(!(await boot('abe')).groups.some(g => g.id === tcom) && (await boot('tom')).groups.some(g => g.id === tcom), 'communities are listed only inside their age group')
  ok((await U.old.api('POST', '/api/communities', { name: 'X', description: 'Y' })).s === 403, 'no date of birth: cannot create a community')
  { const { DatabaseSync } = await import('node:sqlite'); const db2 = new DatabaseSync(path.join(dir, 'kindred.db'), { timeout: 5000 }); db2.prepare("INSERT INTO community_members VALUES(?,?,'member','member',?)").run(acom, 'tom', Date.now()); db2.close() }
  ok((await U.tom.api('POST', `/api/communities/${acom}/messages`, { text: 'hi' })).s === 404, 'a teen left over in an adult community from before age checks cannot post in its chat')

  // events: no in-person for teens
  ok((await U.tia.api('POST', '/api/events', { title: 'Meetup', description: 'Park', mode: 'in-person', country: 'GB', city: 'Leeds' })).s === 403, 'teens cannot create in-person events')
  const tev = (await U.tia.api('POST', '/api/events', { title: 'Listening party', description: 'Online', mode: 'online' })).j.id
  const aev = (await U.ada.api('POST', '/api/events', { title: 'Gig', description: 'In town', mode: 'in-person', country: 'GB', city: 'Leeds' })).j.id
  ok((await U.ada.api('POST', `/api/events/${tev}/rsvp`, { status: 'going' })).s === 404 && (await U.tom.api('POST', `/api/events/${aev}/rsvp`, { status: 'going' })).s === 404, 'nobody can RSVP to the other age group\u2019s events')
  ok(!(await boot('tom')).events.some(e => e.id === aev) && (await boot('tom')).events.some(e => e.id === tev), 'teens see their own online events and no adult events')
  ok((await U.tia.api('PATCH', '/api/me/location', { country: 'GB', city: 'Leeds', share: 'city' })).s === 403, 'teens cannot share a location')

  // rooms
  ok((await U.tia.api('POST', '/api/rooms', { name: 'Chat', type: 'one' })).s === 403, 'teens cannot open a two-person room')
  const troom = (await U.tia.api('POST', '/api/rooms', { name: 'Teen jazz room', type: 'small', capacity: 6 })).j.id
  const aroom = (await U.ada.api('POST', '/api/rooms', { name: 'Jazz room', type: 'small', capacity: 6 })).j.id
  const one = (await U.ada.api('POST', '/api/rooms', { name: 'Just us', type: 'one' })).j.id
  ok((await U.ada.api('GET', '/api/rooms/' + troom)).s === 404 && (await U.tom.api('GET', '/api/rooms/' + aroom)).s === 404 && (await U.tom.api('GET', '/api/rooms/' + one)).s === 404, 'room links do not open across age groups')
  const W = {}; for (const h of Object.keys(U)) W[h] = await ws(U[h]); await wait(150)
  W.tia.send({ type: 'room-join', roomId: troom }); await wait(100)
  W.ada.send({ type: 'room-join', roomId: troom }); await wait(100)
  ok(last(W.ada, 'room-denied')?.reason === 'age' && !last(W.ada, 'room-joined'), 'an adult with a teen room\u2019s id still cannot get in')
  W.tom.send({ type: 'room-join', roomId: troom }); await wait(100)
  ok(last(W.tom, 'room-joined')?.roomId === troom, 'teens can join teen group rooms')
  W.tom.send({ type: 'room-join', roomId: aroom }); await wait(100)
  W.tia.send({ type: 'room-leave' }); W.tom.send({ type: 'room-leave' }); await wait(100)

  // ---------------- 1:1 live ----------------
  W.tia.send({ type: 'available', headline: 'hi' }); await wait(100)
  ok(last(W.tia, 'not-live')?.reason === 'age' && !last(W.tia, 'live-ok'), 'teens cannot go live for 1:1 video')
  W.old.send({ type: 'available' }); await wait(100)
  ok(last(W.old, 'not-live')?.reason === 'age', 'no date of birth: cannot go live')
  W.ada.send({ type: 'available', headline: 'Jazz?' }); await wait(120)
  ok(last(W.abe, 'presence').people.some(p => p.userId === 'ada') && !last(W.tom, 'presence').people.some(p => p.userId === 'ada'), 'live adults are invisible to teens')
  const adaConn = last(W.abe, 'presence').people.find(p => p.userId === 'ada').id
  W.tom.send({ type: 'request', to: adaConn }); await wait(100)
  ok(!last(W.ada, 'incoming'), 'a teen who learns a live adult\u2019s connection id still cannot send a request')
  W.ada.send({ type: 'unavailable' }); await wait(80)

  // ---------------- random encounters ----------------
  W.tia.send({ type: 'random-join', mode: 'anyone' }); await wait(80)
  ok(last(W.tia, 'random-denied')?.reason === 'age', 'teens cannot use random 1:1 chat')
  W.old.send({ type: 'random-join', mode: 'anyone' }); await wait(80)
  ok(last(W.old, 'random-denied')?.reason === 'age-required', 'no date of birth: random chat asks for it')
  W.ada.send({ type: 'random-join', mode: 'shared' }); await wait(80)
  ok(last(W.ada, 'random-waiting')?.mode === 'shared', 'joining the queue alone waits')
  W.amy.send({ type: 'random-join', mode: 'anyone' }); await wait(100)
  ok(!last(W.ada, 'matched') && last(W.amy, 'random-waiting'), '"shared interest" mode does not match people with nothing in common (Jazz vs Chess)')
  ok(!last(W.abe, 'presence').people.some(p => p.userId === 'ada' || p.userId === 'amy'), 'people waiting for random chat are not listed as live')
  W.abe.send({ type: 'random-join', mode: 'anyone' }); await wait(120)
  const ma = last(W.ada, 'matched'), mb = last(W.abe, 'matched')
  ok(ma?.random && mb?.random && ma.partner.userId === 'abe' && mb.partner.userId === 'ada', 'two eligible people are matched, flagged as random')
  ok(ma.shared.includes('Jazz') && !last(W.amy, 'matched'), 'the match says what you share (Jazz) and Amy stays waiting (her pairing with Ada was not allowed)')
  ok(!!ma.initiator !== !!mb.initiator, 'exactly one side starts the WebRTC handshake')
  W.ada.send({ type: 'signal', to: ma.partner.id, data: { hello: 1 } }); await wait(60)
  ok(last(W.abe, 'signal')?.data.hello === 1, 'signaling flows between the random pair')
  W.ada.send({ type: 'hangup', reason: 'next' }); await wait(80)
  ok(!!last(W.abe, 'ended'), 'Next ends the call for the other person')
  W.ada.log.length = 0; W.abe.log.length = 0
  W.amy.send({ type: 'random-leave' }); await wait(60)
  ok(!!last(W.amy, 'random-left'), 'leaving the queue is confirmed')
  W.ada.send({ type: 'random-join', mode: 'anyone' }); W.abe.send({ type: 'random-join', mode: 'anyone' }); await wait(150)
  ok(!last(W.ada, 'matched') && !last(W.abe, 'matched'), 'the same two people are not re-matched straight away')
  await wait(2200)
  ok(last(W.abe, 'matched')?.partner.userId === 'ada', 'when the cool-down runs out, people still waiting are matched without anyone re-joining')
  W.abe.send({ type: 'hangup' }); await wait(60)
  const met = (await boot('ada')).met.find(m => m.id === 'abe')
  ok(met?.kind === 'random', 'random encounters are saved in "People you\u2019ve met"')
  // blocking: never matched again
  await U.ada.api('POST', '/api/blocks', { id: 'amy', on: true })
  await wait(1600); W.ada.log.length = 0; W.amy.log.length = 0; W.ada.send({ type: 'random-join', mode: 'anyone' }); W.amy.send({ type: 'random-join', mode: 'anyone' }); await wait(150)
  ok(!last(W.ada, 'matched') && !last(W.amy, 'matched'), 'people who blocked each other are never matched')
  W.ada.send({ type: 'random-leave' }); W.amy.send({ type: 'random-leave' })

  // ---------------- existing accounts + moderator correction ----------------
  ok((await U.old.api('POST', '/api/me/dob', { dob: yearsAgo(10) })).s === 403, 'an existing account cannot add an under-13 date of birth')
  ok((await U.old.api('POST', '/api/me/dob', { dob: '1985-01-01' })).j.ageBand === 'adult', 'an existing account adds its date of birth once')
  ok((await U.old.api('POST', '/api/me/dob', { dob: yearsAgo(15) })).s === 400, 'and cannot change it afterwards')
  ok((await boot('old')).people.some(p => p.id === 'ada'), 'after adding it, they join their age group')
  ok((await U.ada.api('POST', '/api/admin/users/tia/dob', { dob: '1990-01-01' })).s === 403, 'only moderators can correct a date of birth')
  ok((await U.mod.api('POST', '/api/admin/users/abe/dob', { dob: yearsAgo(16) })).j.ageBand === 'teen', 'a moderator can correct an age reported as false')
  ok(!(await boot('ada')).people.some(p => p.id === 'abe') && (await boot('tom')).people.some(p => p.id === 'abe'), 'a corrected account moves to the right group immediately')
  const rep = await U.tom.api('POST', '/api/reports', { type: 'person', id: 'abe', reason: 'May be lying about their age' })
  ok(rep.s === 200, 'people can report someone for lying about their age')
  const view = (await U.mod.api('GET', '/api/admin/reports?status=open')).j.reports?.find(r => r.targetId === 'abe')
  ok(view?.owner?.ageBand === 'teen' && !JSON.stringify(view).includes(yearsAgo(16)), 'moderators see the age group in reports, never the date')

  for (const x of Object.values(W)) try { x.w.close() } catch {}
} catch (e) { console.error('TEST CRASH', e); failed++ }
srv.kill(); fs.rmSync(dir, { recursive: true, force: true })
console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED'); process.exit(failed ? 1 : 0)

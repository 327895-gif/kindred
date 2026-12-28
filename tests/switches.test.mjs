// The two launch switches (server/safety.js CONFIG): LIVE_ENABLED and SIGNUPS_OPEN, both off in production unless set.
// One database, three runs: both on (accounts, a location), production with nothing set (every refusal), both on again (nothing was lost).
// Run: node tests/switches.test.mjs
import { JSDOM, VirtualConsole } from 'jsdom'
import WebSocket from 'ws'
import { spawn } from 'node:child_process'
import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'

const PORT = 3231, BASE = 'http://localhost:' + PORT, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hs-switches-'))
const wait = ms => new Promise(r => setTimeout(r, ms))
let failed = 0, srv = null
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) failed++ }
process.on('exit', () => { try { srv?.kill('SIGKILL') } catch {} })
async function start(env) {
  if (srv) { const gone = new Promise(r => srv.once('exit', r)); srv.kill('SIGKILL'); await gone }
  const base = { ...process.env, PORT, KINDRED_DATA: dir, MEANING: 'off' }; delete base.LIVE_ENABLED; delete base.SIGNUPS_OPEN; delete base.NODE_ENV
  srv = spawn('node', ['server/index.js'], { env: { ...base, ...env }, stdio: 'ignore' })
  for (let i = 0; i < 100; i++) { try { await fetch(BASE + '/api/health'); return } catch { await wait(100) } }
  throw new Error('server did not start')
}
function user() {
  let cookie = ''
  const api = async (method, p, body) => {
    const r = await fetch(BASE + p, { method, headers: { 'content-type': 'application/json', cookie }, body: body ? JSON.stringify(body) : undefined })
    const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0]
    const text = await r.text(); let j = {}; try { j = JSON.parse(text) } catch {} return { s: r.status, j, text }
  }
  return { api, get cookie() { return cookie }, set cookie(v) { cookie = v } }
}
const socket = u => new Promise((res, rej) => { const w = new WebSocket('ws://localhost:' + PORT + '/ws', { headers: { cookie: u.cookie } }), log = []; w.on('message', d => log.push(JSON.parse(d))); w.on('open', () => res({ w, log, send: o => w.send(JSON.stringify(o)) })); w.on('error', rej) })
const got = async (x, f) => { for (let i = 0; i < 40; i++) { const m = x.log.find(f); if (m) return m; await wait(50) } return null }
const db = f => { const d = new DatabaseSync(path.join(dir, 'kindred.db'), { timeout: 5000 }); try { return f(d) } finally { d.close() } }
const ada = user(), ben = user(), config = async () => (await user().api('GET', '/api/config')).j

try {
  // ---------- run 1: both on (what development and the other suites use) ----------
  await start({})
  let c = await config(); ok(c.liveEnabled === true && c.signupsOpen === true, 'development: both on unless told otherwise')
  for (const [u, handle] of [[ada, 'ada'], [ben, 'ben']]) ok((await u.api('POST', '/api/signup', { handle, name: handle.toUpperCase(), password: 'password123', dob: '1990-03-03' })).s === 200, 'signup ' + handle)
  ok((await ada.api('PATCH', '/api/me/location', { country: 'GB', city: 'Leeds', share: 'city' })).s === 200, 'location can be set')
  ok((await ben.api('GET', '/api/bootstrap')).j.people.find(p => p.id === 'ada')?.city === 'Leeds', 'and is shared')
  const rid = (await ada.api('POST', '/api/rooms', { name: 'Open room', type: 'small', capacity: 4 })).j.id, on = await socket(ada)
  on.send({ type: 'available' }); ok(await got(on, m => m.type === 'live-ok'), 'going live works')
  on.send({ type: 'room-join', roomId: rid }); ok(await got(on, m => m.type === 'room-joined'), 'rooms work')
  on.w.close()

  // ---------- run 2: production, neither switch set ----------
  await start({ NODE_ENV: 'production', TRUST_GATES: '0' }) // trust gates off, so a refusal here can only come from the switch
  c = await config(); ok(c.liveEnabled === false && c.signupsOpen === false, 'production: both off unless set')
  const eve = await user().api('POST', '/api/signup', { handle: 'eve', name: 'Eve', password: 'password123', dob: '1990-03-03', email: 'eve@example.com' })
  ok(eve.s === 403 && /new accounts/i.test(eve.j.error) && !db(d => d.prepare("SELECT 1 x FROM users WHERE id='eve'").get()), 'sign-up refused with a clear message: "' + eve.j.error + '"')
  for (const [u, handle] of [[ada, 'ada'], [ben, 'ben']]) ok((await u.api('POST', '/api/login', { handle, password: 'password123' })).s === 200, 'people who already have an account can still sign in: ' + handle)

  const A = await socket(ada), B = await socket(ben)
  const TYPES = { available: {}, 'random-join': { mode: 'anyone' }, request: { to: 'x' }, respond: { to: 'x', accept: true }, signal: { to: 'x', data: {} }, 'video-ask': {}, 'call-chat': { text: 'hi' }, 'room-join': { roomId: 'r1' }, 'room-signal': { to: 'x', data: {} }, 'room-chat': { text: 'hi' } }
  for (const [type, more] of Object.entries(TYPES)) { A.send({ type, ...more }); B.send({ type, ...more }); ok(await got(A, m => m.type === 'live-off' && m.refused === type), 'WebSocket refused: ' + type) }
  await wait(400)
  ok(![...A.log, ...B.log].some(m => ['live-ok', 'matched', 'random-waiting', 'room-joined', 'incoming'].includes(m.type) || (m.type === 'presence' && m.people.length)), 'nobody became live, waiting, matched or in a room')

  db(d => d.prepare("INSERT INTO rooms(id,name,description,type,capacity,host,topic,created_at,visibility,theme,rules,tags,cover,cover_kind,show_joins) VALUES('r1','Old room','','small',4,'ada','',?,'public','#b8a0f2','','[]','','theme',1)").run(Date.now()))
  for (const [m, p, b] of [['POST', '/api/rooms', { name: 'New' }], ['PATCH', '/api/rooms/r1', { name: 'Changed' }], ['DELETE', '/api/rooms/r1'], ['PATCH', '/api/me/location', { country: 'FR', city: 'Lyon', share: 'city' }]]) {
    const r = await ada.api(m, p, b); ok(r.s === 403 && /switched off/i.test(r.j.error), `refused: ${m} ${p}`)
  }
  ok(db(d => d.prepare("SELECT name FROM rooms WHERE id='r1'").get())?.name === 'Old room', 'the refused room changes changed nothing')
  ok((await ada.api('GET', '/api/ice')).s === 403, 'no call-server passwords are handed out')
  const bb = await ben.api('GET', '/api/bootstrap'), ab = await ada.api('GET', '/api/bootstrap')
  ok(bb.j.liveEnabled === false && !bb.text.includes('Leeds') && !bb.j.people.some(p => p.city || p.country), 'nobody else\u2019s location is sent')
  ok(!ab.text.includes('Leeds') && !ab.j.profile.city && !ab.j.profile.country && ab.j.profile.locShare === 'none', 'nor your own')
  ok(!bb.j.rooms.length, 'nor any room')
  ok((await ben.api('POST', '/api/posts', { body: 'Fixing my bike brakes today' })).s === 200 && (await ada.api('POST', '/api/messages', { to: 'ben', text: 'hi' })).s === 200, 'posts and messages still work')

  // ---------- the interface, in the same run ----------
  const page = async u => {
    const errors = [], vc = new VirtualConsole(); vc.on('jsdomError', e => { if (!/scrollTo|navigation|HTMLMediaElement/i.test(e.message)) errors.push(e.message) }); vc.on('error', m => errors.push(String(m)))
    const dom = await JSDOM.fromURL(BASE + '/', { runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, virtualConsole: vc, beforeParse(w) {
      w.fetch = async (x, o = {}) => fetch(new URL(x, BASE), { ...o, headers: { ...(o.headers || {}), cookie: u.cookie } })
      w.WebSocket = class extends WebSocket { constructor(x) { super(x, { headers: { cookie: u.cookie } }) } }
      w.structuredClone = globalThis.structuredClone; w.scrollTo = () => {}; w.confirm = () => true; w.CSS = { escape: s => String(s) } } })
    return { w: dom.window, d: dom.window.document, errors }
  }
  const until = async f => { for (let i = 0; i < 100; i++) { if (f()) return true; await wait(50) } return false }
  const out = await page(user())
  ok(await until(() => /closed/i.test(out.d.querySelector('#authBox')?.textContent || '')), 'the sign-in page says new accounts are closed')
  ok(!out.d.querySelector('[data-mode="signup"]'), 'and does not offer one'); out.w.close()

  const { w, d, errors } = await page(ada); ok(await until(() => w.K?.ready && d.readyState === 'complete'), 'signed-in page loads') // every script in, not just the first few
  const LIVE = '[data-live],[data-room],[data-go="create-room"],[data-hs="place"],[data-hs="place-setup"],[data-hs3="room-about"],[data-action="join-room"],#hsLocation,#obCountry'
  const WORDS = /go live|talk to someone|live now|people live|start a room|open a room|random video|nearby|set your location/i
  const pid = bb.j.basePosts[0]?.id || (await ben.api('GET', '/api/bootstrap')).j.basePosts[0].id
  const visits = [['home'], ['explore'], ['explore', {}, () => { w.eval("exploreTab='people'") }], ['communities'], ['events'], ['create-event'], ['messages'], ['profile'], ['saved'], ['edit-profile'], ['person-detail', { id: 'ben' }], ['post-detail', { id: pid }], ['notifications'], ['settings'], ['settings-discovery'], ['settings-account'], ['settings-privacy']]
  for (const [r, p, before] of visits) {
    before?.(); w.go(r, p || {}); await wait(60)
    const v = d.querySelector('#view'), el = v.querySelector(LIVE), t = v.cloneNode(true); t.querySelectorAll('footer,.footer').forEach(x => x.remove())
    const said = t.textContent.match(WORDS); ok(!el && !said, `nothing live or nearby on ${r}${before ? ' (people)' : ''}${el ? ': ' + el.outerHTML.slice(0, 120) : ''}${said ? ': "' + said[0] + '"' : ''}`)
  }
  for (const r of ['create-room', 'room-detail', 'call']) { w.go(r, { id: 'r1' }); await wait(30); ok(!d.querySelector('#newRoomForm') && w.eval('route') === 'home', 'an old link to ' + r + ' goes Home') }
  w.hsOnboard(); d.querySelector('[data-hs2="ob-int"]') ; d.querySelector('#obBio').value = 'I fix old bikes.'; d.querySelector('[data-hs2="ob-next"]').click(); await wait(60)
  ok(!d.querySelector('#obCountry') && /face/i.test(d.querySelector('#hsOnboard h1').textContent), 'setup skips the location step')
  ok(!errors.length, 'no page errors' + (errors.length ? ': ' + errors[0] : '')); w.close()

  // ---------- run 3: on again ----------
  A.w.close(); B.w.close(); await start({ NODE_ENV: 'production', TRUST_GATES: '0', REQUIRE_EMAIL: '0', LIVE_ENABLED: '1', SIGNUPS_OPEN: '1' })
  c = await config(); ok(c.liveEnabled === true && c.signupsOpen === true, 'production: on when set')
  ok((await ben.api('GET', '/api/bootstrap')).j.people.find(p => p.id === 'ada')?.city === 'Leeds', 'the location is still there: switching off deleted nothing')
  ok((await user().api('POST', '/api/signup', { handle: 'eve', name: 'Eve', password: 'password123', dob: '1990-03-03' })).s === 200, 'sign-up works again')
  const C = await socket(ada); C.send({ type: 'available' }); ok(await got(C, m => m.type === 'live-ok'), 'going live works again'); C.w.close()
} catch (e) { failed++; console.log('TEST CRASH', e) }
console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED'); process.exit(failed ? 1 : 0)

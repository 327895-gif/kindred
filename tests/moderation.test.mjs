// v20 safety + moderation, run the way production runs (gates on, adults only, email required). docs/SAFETY_DESIGN.md
// Run: node tests/moderation.test.mjs
import { spawn } from 'node:child_process'
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import WebSocket from 'ws'
import * as S from '../server/safety.js'

const PORT = 3215, BASE = 'http://localhost:' + PORT
let failed = 0
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) failed++ }
const wait = ms => new Promise(r => setTimeout(r, ms))
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hs-mod-'))
const srv = spawn('node', ['server/index.js'], { env: { ...process.env, PORT, KINDRED_DATA: dir, KINDRED_ADMINS: 'mod', SIGNUP_LIMIT: '200', ADULTS_ONLY: '1', TRUST_GATES: '1', REQUIRE_EMAIL: '1', MAIL_DEV: '1', MEANING: 'off', PUBLIC_URL: BASE }, stdio: process.env.DBG ? ['ignore', 'inherit', 'inherit'] : 'ignore' })
process.on('exit', () => { try { srv.kill() } catch {} fs.rmSync(dir, { recursive: true, force: true }) })
for (let i = 0; i < 80; i++) { try { await fetch(BASE + '/api/health'); break } catch { await wait(100) } }

// a tiny cookie jar per person (session + device cookie, like a browser)
const jar = {}
async function api(who, method, p, body, headers = {}) {
  const r = await fetch(BASE + p, { method, redirect: 'manual', headers: { 'content-type': 'application/json', cookie: Object.entries(jar[who] || {}).map(([k, v]) => k + '=' + v).join('; '), ...headers }, body: body ? JSON.stringify(body) : undefined })
  for (const c of r.headers.getSetCookie?.() || []) { const [kv] = c.split(';'); const [k, v] = kv.split('='); (jar[who] = jar[who] || {})[k] = v }
  let j = {}; try { j = await r.json() } catch {}
  return { s: r.status, j, h: r.headers }
}
const mail = async to => (await (await fetch(BASE + '/api/dev/mail')).json()).filter(m => m.to === to).pop()
const db = () => new DatabaseSync(path.join(dir, 'kindred.db'), { timeout: 5000 })
const sql = (q, ...a) => { const d = db(); try { return d.prepare(q).run(...a) } finally { d.close() } }
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
async function person(h, opts = {}) {
  const r = await api(h, 'POST', '/api/signup', { handle: h, name: h, password: 'password123', dob: opts.dob || '1990-01-01', email: opts.email === undefined ? h + '@example.com' : opts.email, interests: ['Jazz'] })
  if (r.s === 200 && opts.verify !== false) { const m = await mail(h + '@example.com'); const link = /\/api\/verify\?t=[\w-]+/.exec(m.text)[0]; await api(h, 'GET', link) }
  if (r.s === 200 && opts.trusted) { await api(h, 'PATCH', '/api/me/appearance', { avatar: PNG }); sql('UPDATE users SET created_at=? WHERE id=?', Date.now() - 2 * 86400e3, h) }
  return r
}
const me = async h => (await api(h, 'GET', '/api/bootstrap')).j.profile
const sock = h => new Promise((res, rej) => { const w = new WebSocket('ws://localhost:' + PORT + '/ws', { headers: { cookie: Object.entries(jar[h]).map(([k, v]) => k + '=' + v).join('; ') } }); const log = []; w.on('message', d => log.push(JSON.parse(d))); w.on('open', () => res({ w, log, send: m => w.send(JSON.stringify(m)) })); w.on('error', rej) })
const until = async (f, ms = 4000) => { for (let t = 0; t < ms; t += 50) { if (await f()) return true; await wait(50) } return false }

try {
  // ---------- pure rules ----------
  ok(S.clientIp({ headers: { 'x-forwarded-for': '6.6.6.6' }, socket: { remoteAddress: '1.2.3.4' } }) === '1.2.3.4', 'a spoofed X-Forwarded-For header is ignored (rate limits and bans use the real address)')
  ok(S.ladder(1).action === 'warning' && S.ladder(2).cooldownMs === 86400e3 && S.ladder(3).cooldownMs === 7 * 86400e3 && S.ladder(4).action === 'ban' && S.ladder(1, true).action === 'ban', 'strike ladder: warning, 24h break, 7-day break, ban; confirmed severe harm bans at once')
  ok(S.severityOf('child') === 4 && S.severityOf('sexual') === 3 && S.severityOf('Inappropriate behaviour') === 1 && S.severityOf('He is a minor') === 4, 'report severity: child safety first, sexual/threats next')
  const fake = async () => ({ ok: true, json: async () => ({ iceServers: [{ urls: ['stun:stun.cloudflare.com:3478', 'turn:turn.cloudflare.com:3478?transport=udp', 'turn:turn.cloudflare.com:53?transport=udp', 'turns:turn.cloudflare.com:443?transport=tcp'], username: 'u', credential: 'c' }] }) })
  S.CONFIG.turnKeyId = 'k'; S.CONFIG.turnToken = 't'; const ice = await S.iceServers(fake); S.CONFIG.turnKeyId = S.CONFIG.turnToken = ''
  ok(ice.relay && ice.iceServers[0].urls.length === 3 && !ice.iceServers[0].urls.some(u => /:53\?/.test(u)), 'TURN credentials from Cloudflare are used, with the browser-blocked port 53 removed')

  // ---------- headers ----------
  const h = (await fetch(BASE + '/')).headers
  ok(/frame-ancestors 'none'/.test(h.get('content-security-policy') || '') && /object-src 'none'/.test(h.get('content-security-policy')) && h.get('x-content-type-options') === 'nosniff', 'security headers: content security policy, no framing, nosniff')
  ok(/camera=\(self\)/.test(h.get('permissions-policy') || ''), 'camera and microphone only for hellosame itself')

  // ---------- sign-up rules ----------
  ok((await person('teen', { dob: '2010-01-01' })).s === 403, 'adults only at launch: a 15-year-old cannot sign up')
  ok((await person('noemail', { email: '' })).s === 400, 'an email address is required')
  ok((await person('bademail', { email: 'not-an-email' })).s === 400, 'a malformed email is refused')
  await person('ana', { verify: false })
  let p = await me('ana')
  ok(p.email === 'ana@example.com' && !p.emailVerified && p.trust.level === 'new', 'a new account starts unverified, trust level "new"')
  ok((await api('ana', 'POST', '/api/messages', { to: 'ana', text: 'hi' })).s === 403, 'unverified accounts cannot send messages')
  const m1 = await mail('ana@example.com')
  ok(m1 && /\/api\/verify\?t=/.test(m1.text), 'a verification email is sent (development: kept in memory, never sent)')
  const vr = await api('ana', 'GET', /\/api\/verify\?t=[\w-]+/.exec(m1.text)[0])
  ok(vr.s === 302 && /verified=1/.test(vr.h.get('location')), 'the link verifies the email')
  p = await me('ana')
  ok(p.emailVerified && p.trust.level === 'verified' && p.trust.missing.some(x => /photo/.test(x)) && p.trust.missing.some(x => /day old/.test(x)), 'verified, but random video needs a photo and a day-old account (and says so)')
  ok((await api('ana', 'GET', /\/api\/verify\?t=[\w-]+/.exec(m1.text)[0])).h.get('location').includes('expired'), 'a verification link works once')
  ok((await person('ana2', { email: 'ana@example.com' })).s === 409, 'a verified email cannot be reused by a second account')

  // random video needs trust
  const wa = await sock('ana'); wa.send({ type: 'random-join', mode: 'anyone' })
  ok(await until(() => wa.log.some(x => x.type === 'random-denied' && x.reason === 'trust' && (x.missing || []).length)), 'random video is refused until trusted, with the reasons')
  await api('ana', 'PATCH', '/api/me/appearance', { avatar: PNG }); sql('UPDATE users SET created_at=? WHERE id=?', Date.now() - 2 * 86400e3, 'ana')
  ok((await me('ana')).trust.level === 'trusted', 'photo + verified email + a day old = trusted')

  // ---------- password reset ----------
  const f1 = await api('x', 'POST', '/api/password/forgot', { who: 'nobody-here' }), f2 = await api('x', 'POST', '/api/password/forgot', { who: 'ana@example.com' })
  ok(f1.s === 200 && f2.s === 200, 'forgot-password answers the same whether or not an account exists')
  const rm = await mail('ana@example.com'); const tok = /reset=([\w-]+)/.exec(rm.text)[1]
  ok((await api('x', 'POST', '/api/password/reset', { token: tok, password: 'short' })).s === 400, 'reset refuses a weak password')
  ok((await api('x', 'POST', '/api/password/reset', { token: tok, password: 'newpassword1' })).s === 200, 'the emailed link resets the password')
  ok((await api('ana', 'GET', '/api/bootstrap')).s === 401, 'resetting signs the account out everywhere')
  ok((await api('x', 'POST', '/api/password/reset', { token: tok, password: 'another123' })).s === 400, 'a reset link works once')
  ok((await api('ana', 'POST', '/api/login', { handle: 'ana', password: 'newpassword1' })).s === 200, 'the new password works')

  // ---------- reports with evidence ----------
  await person('ben', { trusted: true }); await person('cal', { trusted: true }); await person('dee', { trusted: true }); await person('eve', { trusted: true }); await person('mod', { trusted: true })
  await api('ben', 'POST', '/api/follow', { id: 'eve', on: true })
  const frame = 'data:image/jpeg;base64,' + Buffer.from('fake-jpeg-bytes').toString('base64')
  const rep = await api('ben', 'POST', '/api/reports', { type: 'person', id: 'eve', reason: 'sexual', details: 'during a random call', frame, chat: [['Eve', 'hey'], ['Eve', 'something nasty']], inCall: true })
  ok(rep.s === 200 && rep.j.blocked, 'reporting someone works and blocks them for you at once')
  const bb = (await api('ben', 'GET', '/api/bootstrap')).j
  ok(!bb.following.includes('eve'), 'and unfollows them')
  const ev = fs.readdirSync(path.join(dir, 'evidence'))
  ok(ev.length === 1, 'the evidence frame is stored')
  ok((await fetch(BASE + '/uploads/' + ev[0])).status === 404 && (await fetch(BASE + '/evidence/' + ev[0])).status !== 200, 'evidence is never publicly reachable')
  ok((await api('cal', 'GET', '/api/admin/evidence/' + ev[0])).s === 403, 'only moderators can open evidence')
  const q1 = (await api('mod', 'GET', '/api/admin/reports')).j.reports.find(r => r.targetId === 'eve')
  ok(q1 && q1.severity === 3 && /\/api\/admin\/evidence\/ev-/.test(q1.evidence.frameUrl) && q1.evidence.chat.length === 2 && q1.evidence.inCall, 'the moderator sees severity, the frame and the call chat')
  ok((await api('mod', 'GET', q1.evidence.frameUrl)).s !== 403, 'a moderator can open the evidence')
  await api('cal', 'POST', '/api/reports', { type: 'person', id: 'dee', reason: 'other' })
  await api('dee', 'POST', '/api/reports', { type: 'person', id: 'cal', reason: 'child' })
  const order = (await api('mod', 'GET', '/api/admin/reports')).j.reports.map(r => r.severity)
  ok(order.every((v, i) => !i || order[i - 1] >= v) && order[0] === 4, 'the queue puts the most serious reports first: ' + order.join(','))
  ok((await me('cal')).trust.can.random === false, 'a child-safety report pauses random video for that account until a moderator looks')

  // three different people reporting the same person -> break from random video (never an automatic ban)
  await api('cal', 'POST', '/api/reports', { type: 'person', id: 'eve', reason: 'harassment' }); await api('dee', 'POST', '/api/reports', { type: 'person', id: 'eve', reason: 'harassment' })
  p = await me('eve')
  ok(p.trust.can.random === false && p.trust.missing.some(x => /break/.test(x)), '3 different people reporting someone in a day: a break from random video, explained')
  ok((await api('eve', 'GET', '/api/bootstrap')).s === 200, '...but no automatic ban: a person decides that')

  // ---------- camera flags ----------
  for (let i = 0; i < 3; i++) await api('dee', 'POST', '/api/safety/flag', { dir: 'out' })
  p = await me('dee')
  ok(p.trust.can.random === false, 'your own camera paused 3 times in 10 minutes: 24h break from random video')
  const auto = (await api('mod', 'GET', '/api/admin/reports')).j.reports.find(r => r.targetId === 'dee' && r.automatic)
  ok(auto && /No images were sent/.test(auto.details), 'and an automatic report for a moderator, with no images')

  // ---------- strikes, appeals ----------
  const s1 = await api('mod', 'POST', '/api/admin/users/ben/strike', { reason: 'harassment', note: 'rude in a call' })
  ok(s1.j.action === 'warning', 'first strike is a warning')
  const s2 = await api('mod', 'POST', '/api/admin/users/ben/strike', { reason: 'harassment' })
  ok(s2.j.action === 'cooldown' && (await me('ben')).trust.can.random === false, 'second strike: 24h break from random video')
  const notes = (await api('ben', 'GET', '/api/bootstrap')).j
  ok(JSON.stringify(notes).includes('You can appeal this'), 'the person is told what happened and that they can appeal')
  const sid = (await me('ben')).strikes[0].id
  ok((await api('ben', 'POST', '/api/appeals', { strikeId: sid, text: 'It was a misunderstanding' })).s === 200, 'appeals can be sent')
  const ap = (await api('mod', 'GET', '/api/admin/appeals')).j.appeals[0]
  await api('mod', 'POST', '/api/admin/appeals/' + ap.id, { accept: true, answer: 'Fair, removed.' })
  ok((await me('ben')).strikes.length === 1, 'an accepted appeal removes the strike')
  ok((await api('cal', 'POST', '/api/admin/users/ben/strike', { reason: 'other' })).s === 403, 'only moderators can give strikes')

  // ---------- ban sticks to the device ----------
  const sev = await api('mod', 'POST', '/api/admin/users/eve/strike', { reason: 'sexual', severe: true, note: 'confirmed from evidence' })
  ok(sev.j.action === 'ban' && (await api('eve', 'GET', '/api/bootstrap')).s === 401, 'a confirmed severe report bans at once and signs them out')
  jar.eve2 = { hsd: jar.eve.hsd }
  ok((await api('eve2', 'POST', '/api/signup', { handle: 'eve2', name: 'Eve', password: 'password123', dob: '1990-01-01', email: 'eve2@example.com', interests: [] })).s === 403, 'the banned person cannot open a new account from the same device')
  const hist = (await api('mod', 'GET', '/api/admin/users/eve/history')).j
  ok(hist.strikes.length === 1 && hist.log.some(l => l.action === 'ban'), 'the moderator sees their history and the audit log')
  ok((await api('mod', 'GET', '/api/admin/log')).j.log.some(l => l.action === 'viewed evidence'), 'even opening evidence is logged')

  // ---------- retention: evidence is not kept forever (docs/SAFETY_DESIGN.md, Privacy page) ----------
  {
    const evDir = path.join(dir, 'evidence'), before = fs.readdirSync(evDir)
    ok(before.length >= 1, 'there is evidence on disk from a closed report (' + before.length + ')')
    const soon = (await api('mod', 'POST', '/api/dev/purge', { at: Date.now() + 30 * 864e5 })).j
    ok(fs.readdirSync(evDir).length === before.length, 'evidence is kept for the 90-day appeal window after a report is closed: ' + JSON.stringify(soon))
    const later = (await api('mod', 'POST', '/api/dev/purge', { at: Date.now() + 91 * 864e5 })).j
    ok(later.evidence >= 1 && fs.readdirSync(evDir).length < before.length, 'after 90 days the evidence still and call chat are deleted: ' + JSON.stringify(later))
    const gone = (await api('mod', 'GET', '/api/admin/reports?status=dismissed')).j.reports || []
    ok(!gone.some(r => r.evidence?.frameUrl || (r.evidence?.chat || []).length), '...and the report no longer points to them')
    ok(soon.flags >= 1, 'camera flags older than 30 days are deleted (' + soon.flags + ')')
  }

  // ---------- rate limits ----------
  let last = 0; for (let i = 0; i < 62; i++) last = (await api('cal', 'POST', '/api/messages', { to: 'dee', text: 'hi ' + i })).s
  ok(last === 429, 'message flooding is rate limited (last status ' + last + ')')
  ok((await api('x', 'GET', '/api/config')).j.adultsOnly === true, 'public config says adults only')

  wa.w.close()
} catch (e) { console.log('TEST CRASH', e.stack); failed++ }
console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED')
process.exit(failed ? 1 : 0)

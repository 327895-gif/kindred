// hello clips: every still is checked, the loop is built by the server, adults only. Also: an odd frame hidden in a GIF is found.
// Uses the real image check. Run: node tests/hello.test.mjs
import { spawn } from 'node:child_process'
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'
import sharp from 'sharp'
import { pick, HELLO } from '../server/imagecheck.js'
let failed = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) failed++ }
const wait = ms => new Promise(r => setTimeout(r, ms)), servers = []
async function server(port, env = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hs-hello-')), p = spawn('node', ['server/index.js'], { env: { ...process.env, PORT: port, KINDRED_DATA: dir, KINDRED_ADMINS: 'mod', MEANING: 'off', MAIL_DEV: '1', SIGNUPS_OPEN: '1', SIGNUP_LIMIT: '50', ADULTS_ONLY: '0', LIVE_ENABLED: '0', ...env }, stdio: 'ignore' }); servers.push([p, dir])
  for (let i = 0; i < 80; i++) { try { await fetch(`http://localhost:${port}/api/health`); break } catch { await wait(100) } }
  const jar = {}, api = async (who, method, u, body) => { const r = await fetch(`http://localhost:${port}` + u, { method, headers: { 'content-type': 'application/json', cookie: jar[who] || '' }, body: body ? JSON.stringify(body) : undefined }); const c = r.headers.getSetCookie?.().map(x => x.split(';')[0]).join('; '); if (c) jar[who] = c; let j = {}; try { j = await r.json() } catch {} return { s: r.status, j } }
  const join = (h, dob = '1990-01-01') => api(h, 'POST', '/api/signup', { handle: h, name: h, password: 'password123', dob, email: h + '@example.com' })
  const post = async (who, f) => { const r = await api(who, 'POST', '/api/me/hello', { frames: f }); for (let i = 0; r.s === 200 && i < 600; i++) { if (!(await api(who, 'GET', '/api/bootstrap')).j.profile.helloChecking) break; await wait(200) } return r } // sends one and waits for the check
  return { api, join, post, base: `http://localhost:${port}`, files: () => fs.readdirSync(path.join(dir, 'uploads')), dir }
}
process.on('exit', () => { for (const [p, d] of servers) { try { p.kill('SIGKILL') } catch {} fs.rmSync(d, { recursive: true, force: true }) } })
const scene = (x, bg = '#4a7a9c', w = 640, h = 400) => sharp(Buffer.from(`<svg width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="${bg}"/><circle cx="${x}" cy="200" r="60" fill="#f2c14e"/></svg>`)).jpeg().toBuffer()
const url = b => 'data:image/jpeg;base64,' + b.toString('base64')
const frames = []; for (let i = 0; i < HELLO.frames; i++) frames.push(url(await scene(100 + i * 15)))
try {
  const odd = []; for (let i = 0; i < 60; i++) odd.push(await scene(320 + i % 3, i === 37 ? '#b03a48' : '#4a7a9c'))
  const gif = await sharp(odd, { join: { animated: true } }).gif().toBuffer(), got = await pick(gif)
  ok((await sharp(gif).metadata()).pages > 30 && got.length < 16 && got.length >= 2, 'a long GIF needs only a few looks: ' + got.join(', '))
  const meta = await sharp(gif).metadata(); let red = -1; for (let p = 0; p < meta.pages; p++) { const { channels: [r, , b] } = await sharp(gif, { page: p }).stats(); if (r.mean > b.mean + 40) red = p }
  ok(red > 0 && got.includes(red), 'the one odd frame hidden in the middle is among them (frame ' + red + ')')

  const A = await server(3261); for (const h of ['ana', 'ben', 'mod']) await A.join(h); await A.join('kid', new Date(Date.now() - 15 * 31557600e3).toISOString().slice(0, 10))
  const t0 = Date.now(), quick = await A.api('ana', 'POST', '/api/me/hello', { frames }); ok(quick.s === 200 && Date.now() - t0 < 5000 && !(await A.api('ben', 'GET', '/api/bootstrap')).j.people.find(p => p.id === 'ana').helloUrl && A.files().length === 0, 'the page answers at once, and nobody sees the clip before it is checked'); ok((await A.api('ana', 'POST', '/api/me/hello', { frames })).s === 429, 'one at a time')
  for (let i = 0; i < 600 && A.files().length < 2; i++) await wait(200); const r = (await A.api('ana', 'GET', '/api/bootstrap')).j.profile; ok(!!r.helloUrl && !r.helloChecking, `a harmless clip is accepted (${((Date.now() - t0) / 1000).toFixed(1)} s with the real check, model loading included)`)
  const t1 = Date.now(); await A.post('ana', frames); console.log(`     a second one took ${((Date.now() - t1) / 1000).toFixed(1)} s`)
  ok(A.files().length === 2, 'a new clip replaces the old one, and the old files are gone')
  const see = async who => (await A.api(who, 'GET', '/api/bootstrap')).j, seen = (await see('ben')).people.find(p => p.id === 'ana')
  const loop = await sharp(Buffer.from(await (await fetch(A.base + seen.helloUrl)).arrayBuffer())).metadata(); ok(loop.format === 'webp' && loop.pages === HELLO.frames && loop.loop === 0 && loop.width === 640, 'others get a silent loop with exactly the stills that were checked'); ok((await fetch(A.base + seen.helloStill)).status === 200, '...and a still for people who want less motion')
  ok((await A.api('kid', 'POST', '/api/me/hello', { frames })).s === 403 && !(await see('kid')).people.some(p => p.id === 'ana'), 'under 18: cannot record one, and never sees one')
  ok((await A.api('ben', 'POST', '/api/me/hello', { frames: frames.slice(0, 3) })).s === 400 && (await A.api('ben', 'POST', '/api/me/hello', { frames: [...frames.slice(1), 'data:video/mp4;base64,AAAA'] })).s === 400 && (await A.api('ben', 'POST', '/api/me/hello', { frames: [...frames, frames[0]] })).s === 400, 'too short, too long or not stills is refused')
  ok((await fetch(A.base + '/api/me/hello', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).status === 401, 'signed out is refused')
  await A.api('ben', 'POST', '/api/reports', { type: 'person', id: 'ana', reason: 'harassment' }); const q = (await A.api('mod', 'GET', '/api/admin/reports')).j.reports || []; ok(!!q.find(x => x.targetId === 'ana')?.target?.helloUrl, 'a moderator sees the clip with a report about the person')
  await A.api('mod', 'POST', '/api/admin/users/ana/clear-images'); ok(A.files().length === 0 && !(await see('ana')).profile.helloUrl, 'and can remove it')
  await A.post('ana', frames); const had = A.files().length; await A.api('ana', 'DELETE', '/api/me/hello'); ok(had === 2 && A.files().length === 0, 'you can take yours down, and the files go')
  await A.api('ana', 'POST', '/api/me/hello', { frames }); await A.api('ana', 'DELETE', '/api/me/hello'); await A.post('ben', frames); ok(!(await see('ana')).profile.helloUrl && A.files().length === 2, 'taking it down while it is being checked cancels it'); await A.api('ben', 'DELETE', '/api/me/hello')
  await A.post('ana', frames); await A.api('ana', 'DELETE', '/api/me', { password: 'password123' }); ok(A.files().length === 0, 'deleting the account deletes the clip')

  const B = await server(3262, { IMAGE_REJECT: '0', IMAGE_CHECK: 'required' }); await B.join('bea'); await B.join('mod'); let last; for (let i = 0; i < 3; i++) last = await B.post('bea', frames)
  const notes = (await B.api('bea', 'GET', '/api/bootstrap')).j.notifications; ok(notes.length === 3 && /nudity/.test(notes[0].text) && B.files().length === 0, 'a clip the check flags is stored nowhere, and they are told why'); ok(((await B.api('mod', 'GET', '/api/admin/reports')).j.reports || []).some(x => x.targetId === 'bea' && x.automatic), '...and three in a day go to a moderator')
  const C = await server(3263, { IMAGE_REVIEW: '0' }); await C.join('cyd'); await C.join('mod'); await C.post('cyd', frames); ok(((await C.api('mod', 'GET', '/api/admin/reports')).j.reports || []).some(x => x.targetId === 'cyd' && /hello clip/.test(x.details)), 'when the check is unsure, a moderator is asked to look')
} catch (e) { console.log('TEST CRASH', e.stack); failed++ }
console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED'); process.exit(failed ? 1 : 0)

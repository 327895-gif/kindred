// v20 upload safety: every image is cleaned (location data removed) and checked on OUR server before it is stored. server/imagecheck.js
// Two servers: one with the real thresholds (harmless images pass, GPS removed), one with the refusal bar at 0 so every image
// counts as "looks like nudity" (we never use real explicit images in tests). Run: node tests/uploads.test.mjs
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'
const sharp = createRequire(import.meta.url)('sharp')

let failed = 0
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) failed++ }
const wait = ms => new Promise(r => setTimeout(r, ms))
const servers = []
async function server(port, env) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hs-up-'))
  const p = spawn('node', ['server/index.js'], { env: { ...process.env, PORT: port, KINDRED_DATA: dir, KINDRED_ADMINS: 'mod', MEANING: 'off', MAIL_DEV: '1', ...env }, stdio: 'ignore' })
  servers.push([p, dir])
  for (let i = 0; i < 80; i++) { try { await fetch(`http://localhost:${port}/api/health`); break } catch { await wait(100) } }
  const jar = {}
  const api = async (who, method, p, body) => {
    const r = await fetch(`http://localhost:${port}` + p, { method, headers: { 'content-type': 'application/json', cookie: Object.entries(jar[who] || {}).map(([k, v]) => k + '=' + v).join('; ') }, body: body ? JSON.stringify(body) : undefined })
    for (const c of r.headers.getSetCookie?.() || []) { const [kv] = c.split(';'); const [k, v] = kv.split('='); (jar[who] = jar[who] || {})[k] = v }
    let j = {}; try { j = await r.json() } catch {}
    return { s: r.status, j }
  }
  const join = h => api(h, 'POST', '/api/signup', { handle: h, name: h, password: 'password123', dob: '1990-01-01', email: h + '@example.com', interests: ['Jazz'] })
  return { api, join, dir, base: `http://localhost:${port}` }
}
process.on('exit', () => { for (const [p, d] of servers) { try { p.kill() } catch {} fs.rmSync(d, { recursive: true, force: true }) } })

// a harmless photo that carries GPS coordinates in its EXIF, like a phone photo does
const photo = await sharp({ create: { width: 800, height: 600, channels: 3, background: '#4a7a9c' } })
  .composite([{ input: Buffer.from('<svg width="800" height="600"><circle cx="400" cy="300" r="150" fill="#f2c14e"/><rect x="0" y="450" width="800" height="150" fill="#2e5e3e"/></svg>') }])
  .jpeg().withExif({ IFD0: { Make: 'TestPhone' }, IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '53/1 47/1 0/1', GPSLongitudeRef: 'W', GPSLongitude: '1/1 32/1 0/1' } }).toBuffer()
const JPG = 'data:image/jpeg;base64,' + photo.toString('base64')
ok(!!(await sharp(photo).metadata()).exif, '(the test photo really carries GPS location data)')

try {
  // ---------- normal thresholds ----------
  {
    const A = await server(3220, {})
    await A.join('ana')
    const r = await A.api('ana', 'PATCH', '/api/me/appearance', { avatar: JPG })
    ok(r.s === 200, 'a normal photo is accepted as a profile photo: ' + r.s + ' ' + (r.j.error || ''))
    const files = fs.readdirSync(path.join(A.dir, 'uploads'))
    const meta = await sharp(path.join(A.dir, 'uploads', files[0])).metadata()
    ok(files.length === 1 && !meta.exif, 'the stored copy has no EXIF at all: the GPS location in the original is gone')
    ok(!fs.readFileSync(path.join(A.dir, 'uploads', files[0])).includes(Buffer.from('TestPhone')), '...not even the phone model')
    const p = await A.api('ana', 'POST', '/api/posts', { kind: 'photo', title: 'Lake', body: 'Morning walk', media: JPG })
    ok(p.s === 200, 'a normal photo post is accepted: ' + p.s + ' ' + (p.j.error || ''))
    const bad = await A.api('ana', 'PATCH', '/api/me/appearance', { banner: 'data:image/png;base64,' + Buffer.from('not an image').toString('base64') })
    ok(bad.s === 400, 'a file that isn\u2019t really an image is refused: ' + bad.j.error)
    ok((await A.api('ana', 'GET', '/api/config')).j.videoUploads === true, 'development: video uploads still on (config says so)')
  }
  // ---------- "everything looks like nudity" (refusal bar at 0) ----------
  {
    const B = await server(3221, { IMAGE_REJECT: '0', IMAGE_CHECK: 'required' })
    await B.join('bea')
    const r = await B.api('bea', 'PATCH', '/api/me/appearance', { avatar: JPG })
    ok(r.s === 400 && /nudity/.test(r.j.error), 'an image the check flags is refused with a clear reason: ' + r.j.error)
    ok(!fs.existsSync(path.join(B.dir, 'uploads')) || fs.readdirSync(path.join(B.dir, 'uploads')).length === 0, 'a refused image is never stored anywhere')
    await B.api('bea', 'POST', '/api/posts', { kind: 'photo', title: 'x', body: 'y', media: JPG })
    await B.api('bea', 'POST', '/api/posts', { kind: 'photo', title: 'x', body: 'y', media: JPG })
    await B.join('mod')
    const q = (await B.api('mod', 'GET', '/api/admin/reports')).j.reports || []
    const auto = q.find(x => x.targetId === 'bea' && /uploads refused/.test(x.details))
    ok(auto && auto.severity === 3 && auto.automatic, '3 refused uploads in a day put the account in front of a moderator (images not stored)')
    ok(q.filter(x => x.targetId === 'bea').length === 1, '...once, not once per upload')
    const log = (await B.api('mod', 'GET', '/api/admin/log')).j.log || []
    ok(log.filter(l => l.action === 'upload refused').length === 3, 'each refusal is in the audit log')
  }
  // ---------- "unsure" (review bar at 0): stored, and a moderator is asked to look ----------
  {
    const C = await server(3222, { IMAGE_REVIEW: '0' })
    await C.join('cyd'); await C.join('mod')
    const p = await C.api('cyd', 'POST', '/api/posts', { kind: 'photo', title: 'Hmm', body: 'z', media: JPG })
    ok(p.s === 200, 'an image the check is unsure about is still posted: ' + p.s + ' ' + (p.j.error || ''))
    await wait(200)
    const q = (await C.api('mod', 'GET', '/api/admin/reports')).j.reports || []
    ok(q.some(x => x.type === 'post' && /wasn\u2019t sure/.test(x.details) && x.automatic), '...and a moderator is asked to look at that post')
  }
  // ---------- production defaults ----------
  {
    const D = await server(3223, { NODE_ENV: 'production', SIGNUPS_OPEN: '1', LIVE_ENABLED: '1', ADULTS_ONLY: '0', REQUIRE_EMAIL: '0', TRUST_GATES: '0' })
    await D.join('dee')
    const v = await D.api('dee', 'POST', '/api/posts', { kind: 'video', title: 'clip', body: 'b', media: 'data:video/mp4;base64,AAAAIGZ0eXBpc29t' })
    ok(v.s === 400 && /Video uploads are off/.test(v.j.error), 'production: video uploads are off until videos can be checked: ' + v.j.error)
    ok((await D.api('dee', 'GET', '/api/config')).j.videoUploads === false, '...and the app is told, so it can say so')
  }
} catch (e) { console.log('TEST CRASH', e.stack); failed++ }
console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED')
process.exit(failed ? 1 : 0)

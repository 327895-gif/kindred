// Rooms inside a community: who gets in, who sees whom, what belongs to whom, moderation. Run: node tests/places.test.mjs
import { spawn } from 'node:child_process'
import { DatabaseSync } from 'node:sqlite'
import WebSocket from 'ws'
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'
import { cleanStroke, toSvg, sizeOf } from '../server/places.js'
let failed = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) failed++ }
ok(cleanStroke({ c: '#AABBCC', w: 999, p: [-5, 10.4, 2000, 900] }).p.join() === '0,10,1000,625' && cleanStroke({ c: '#aabbcc', w: 999, p: [1, 1] }).w === 60, 'a line is kept inside the page')
ok([{ c: 'red"/><script>', p: [1, 1] }, { c: '#aabbcc', p: [1] }, { c: '#aabbcc', p: ['1', 2] }, { c: '#aabbcc', p: Array(602).fill(1) }, null].every(s => cleanStroke(s) === null), 'broken or unsafe lines are refused')
ok(toSvg([{ c: '#aabbcc', w: 3, p: [1, 1] }]).includes('points="1 1 1 1"') && sizeOf(1) < sizeOf(3) && sizeOf(3) < sizeOf(9), 'a dot is drawn, and a room grows with the people who went in')
const PORT = 3249, BASE = 'http://localhost:' + PORT, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hs-place-'))
const start = async () => { const s = spawn('node', ['server/index.js'], { env: { ...process.env, PORT, KINDRED_DATA: dir, MEANING: 'off', IMAGE_CHECK: 'off', SIGNUP_LIMIT: '50', SIGNUPS_OPEN: '1', LIVE_ENABLED: '0', KINDRED_ADMINS: 'mod' }, stdio: 'ignore' }); for (let i = 0; i < 80; i++) { try { await fetch(BASE + '/api/health'); return s } catch { await wait(100) } } throw new Error('no server') }
const wait = ms => new Promise(r => setTimeout(r, ms)), until = async f => { for (let i = 0; i < 60; i++) { if (await f()) return true; await wait(50) } return false }
let srv = await start(); process.on('exit', () => { try { srv.kill('SIGKILL') } catch {} })
const y = new Date().getFullYear(), PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
async function user(h, dob = '1990-03-03') { let cookie = ''; const f = async (m, p, b) => { const r = await fetch(BASE + p, { method: m, headers: { 'content-type': 'application/json', cookie }, body: b ? JSON.stringify(b) : undefined }); const c = r.headers.get('set-cookie'); if (c) cookie = c.split(';')[0]; const t = await r.text(); let j = {}; try { j = JSON.parse(t) } catch {} return { s: r.status, j, t } }
  const r = await f('POST', '/api/signup', { handle: h, name: h[0].toUpperCase() + h.slice(1), password: 'password123', dob }); if (r.s !== 200) throw new Error(h + JSON.stringify(r)); f.boot = async () => (await f('GET', '/api/bootstrap')).j
  f.open = async () => { const ws = new WebSocket('ws://localhost:' + PORT + '/ws', { headers: { cookie } }); f.here = {}; f.news = []; ws.on('message', x => { const m = JSON.parse(x); f.news.push(m); if (m.type === 'here') f.here = m.places }); await new Promise((a, b) => { ws.on('open', a); ws.on('error', b) }); f.walk = id => ws.send(JSON.stringify({ type: 'place', id })); f.close = () => ws.close() }
  return f }
try {
  const [ana, ben, cat, mod] = [await user('ana'), await user('ben'), await user('cat'), await user('mod')], kid = await user('kid', `${y - 15}-01-01`)
  const cid = (await ana('POST', '/api/communities', { name: 'Night walks', description: 'x', topic: 'x' })).j.id, main = 'm-' + cid; await ben('POST', `/api/communities/${cid}/join`)
  const plan = async u => (await u.boot()).groups.find(g => g.id === cid)?.places
  let p = await plan(ana); ok(p.length === 1 && p[0].main && p[0].id === main, 'a new community starts with one room')
  await ben('POST', `/api/communities/${cid}/messages`, { text: 'old way in' }); ok((await ana('GET', '/api/places/' + main)).j.talk[0]?.text === 'old way in', 'the community\u2019s chat is the talk in its first room')
  ok((await cat('GET', '/api/places/' + main)).s === 404 && (await cat('POST', `/api/places/${main}/talk`, { text: 'x' })).s === 404 && !(await plan(cat))[0].said, 'you have to join to go in, and talk is not shown outside')
  ok(!(await plan(kid)) && (await kid('GET', '/api/places/' + main)).s === 404, 'an under-18 sees nothing of an adult community')
  const mk = b => ben('POST', `/api/communities/${cid}/places`, b)
  ok((await mk({ name: 'Songs', middle: 'queue' })).s === 400 && (await mk({ name: 'Songs', middle: 'casino', first: 'x' })).s === 400 && (await cat('POST', `/api/communities/${cid}/places`, { name: 'x', middle: 'board', first: 'x' })).s === 403, 'a room needs a first line, a known middle, and a member')
  const songs = (await mk({ name: 'Songs', middle: 'queue', first: 'what do you walk to?' })).j.id, page = (await mk({ name: 'Page', middle: 'drawing', first: 'draw your street' })).j.id
  ok(songs && page && (await mk({ name: 'songs', middle: 'board', first: 'x' })).s === 400, 'rooms open, and two cannot share a name'); ok(!(await ana.boot()).communityMessages[cid].some(m => /walk to/.test(m[1])), 'talk stays in its own room')
  // listening
  const put = (u, id, b) => u('POST', `/api/places/${id}/things`, b), a1 = (await put(ana, songs, { link: 'https://youtu.be/jNQXAC9IVRw?si=track', title: 'Zoo' })).j.id, a2 = (await put(ben, songs, { link: 'https://youtu.be/aqz-KE-bpKQ', title: 'Bunny' })).j.id
  ok(a1 && a2 && (await put(ben, songs, { link: 'https://www.youtube.com/watch?v=jNQXAC9IVRw', title: 'again' })).s === 400 && (await put(ben, songs, { link: 'javascript:alert(1)', title: 'x' })).s === 400 && (await put(ben, songs, { words: 'x' })).s === 400, 'songs are added once, and only real links')
  await ana('POST', `/api/places/${songs}/play`, { id: a1 }); await wait(1100); let r = (await ben('GET', '/api/places/' + songs)).j; ok(r.playing === a1 && r.playingFor >= 1 && r.items[0].yt === 'jNQXAC9IVRw' && !/si=/.test(r.items[0].link), 'everyone gets the same song and how far in it is')
  await Promise.all([ana, ben, ana].map(u => u('POST', `/api/places/${songs}/play`, { id: a2, after: a1 }))); await ben('POST', `/api/places/${songs}/play`, { id: '', after: a1 }); ok((await ben('GET', '/api/places/' + songs)).j.playing === a2, 'when several people finish a song together it moves on once')
  // drawing
  const st = (await put(ben, page, { stroke: { c: '#ff0000', w: 5, p: [1, 2, 300, 400] } })).j.id; await put(ana, page, { stroke: { c: '#0000ff', w: 5, p: [9, 9] } })
  const svg = await cat('GET', `/api/places/${page}/drawing.svg`); ok(/1 2 300 400/.test(svg.t) && (await ana('GET', '/api/places/' + page)).j.strokes.length === 2 && (await put(ben, page, { stroke: { c: 'x', p: [1, 1] } })).s === 400, 'lines from two people are on one page, and a public community shows it on its floor plan')
  ok((await kid('GET', `/api/places/${page}/drawing.svg`)).s === 404 && (await fetch(BASE + `/api/places/${page}/drawing.svg`)).status === 401, 'but not to under-18s or signed-out visitors')
  // who may take down what
  await user('dan').then(async dan => { await dan('POST', `/api/communities/${cid}/join`); ok((await dan('DELETE', `/api/places/${page}/things/${st}`)).s === 403 && (await dan('PATCH', '/api/places/' + page, { newPage: true })).s === 403 && (await dan('DELETE', '/api/places/' + page)).s === 403, 'a member cannot remove other people\u2019s things') })
  ok((await ben('DELETE', '/api/places/' + page)).s === 403 && (await ben('DELETE', `/api/places/${page}/things/${st}`)).s === 200 && (await ana('DELETE', '/api/places/' + main)).s === 400, 'you can take down your own; a room others have used is not yours to remove; the first room stays')
  // who is here
  await ana.open(); await ben.open(); ana.walk(main); ben.walk(songs); await until(() => ana.here[main]); await wait(150)
  ok(ana.here[main]?.join() === 'ana' && !ana.here[songs] && !ben.here[main], 'nobody is shown as being in a room unless they said so')
  await ben('PATCH', '/api/me/settings', { showInRooms: true }); ok(await until(() => ana.here[songs]?.join() === 'ben'), 'after saying yes, others see which room you are in')
  await cat.open(); cat.walk(songs); await wait(150); ok(!Object.keys(cat.here).length && !cat.news.some(m => m.type === 'here'), 'people outside the community are told nothing, and cannot walk in')
  await ben('POST', `/api/places/${songs}/talk`, { text: 'psst' }); await wait(150); ok(ben.news.some(m => m.type === 'place-changed') && !ana.news.some(m => m.type === 'place-changed' && m.id === songs), 'only the room you are in is redrawn')
  ben.close(); ok(await until(() => !ana.here[songs]), 'leaving the site leaves the room'); await ben.open(); ben.walk(main); await until(() => ana.here[main]?.includes('ben'))
  // blocking
  await ana('POST', '/api/blocks', { id: 'ben', on: true }); r = (await ana('GET', '/api/places/' + songs)).j; ok(await until(() => !ana.here[main]?.includes('ben')) && !r.items.some(i => i.by === 'ben') && !r.talk.some(m => m.by === 'ben'), 'blocking hides them, what they put up and what they said'); await ana('POST', '/api/blocks', { id: 'ben', on: false })
  // reports
  const ph = (await put(ben, main, { media: PNG, title: 'lamp' })).j.id, url = (await ana('GET', '/api/places/' + main)).j.items.find(i => i.id === ph).media, file = path.join(dir, 'uploads', url.split('/').pop()), line = (await ana('GET', '/api/places/' + main)).j.talk[0].id
  await ana('POST', '/api/reports', { type: 'place-item', id: ph, reason: 'other' }); await ana('POST', '/api/reports', { type: 'place-line', id: line, reason: 'other' }); await ana('POST', '/api/reports', { type: 'place', id: page, reason: 'other' })
  const reps = (await mod('GET', '/api/admin/reports')).j.reports, by = t => reps.find(x => x.type === t)
  ok(by('place-item').owner.id === 'ben' && by('place-item').target.images[0] === url && by('place-line').target.description === 'old way in' && /@ana/.test(by('place').target.description) && by('place').target.images.length === 1, 'reported photos, words and drawings reach moderators with who made them')
  ok((await ana('DELETE', '/api/admin/places/place-item/' + ph)).s === 403 && (await mod('DELETE', '/api/admin/places/place-item/' + ph)).s === 200 && !fs.existsSync(file) && (await mod('DELETE', '/api/admin/places/place-line/' + line)).s === 200 && !(await ana('GET', '/api/places/' + main)).j.talk.length, 'a moderator can remove them, file included')
  // put away, restart, delete
  { const w = new DatabaseSync(path.join(dir, 'kindred.db')); w.exec('PRAGMA busy_timeout=3000'); w.prepare('UPDATE places SET last_at=? WHERE id=?').run(Date.now() - 15 * 864e5, songs); w.close() }
  ok((await plan(ana)).find(x => x.id === songs).away, 'a room nobody uses for two weeks is put away'); await ana('POST', `/api/places/${songs}/talk`, { text: 'back' }); ok(!(await plan(ana)).find(x => x.id === songs).away, 'saying something brings it back')
  const ph2 = (await put(ana, main, { media: PNG })).j.id, f2 = path.join(dir, 'uploads', (await ana('GET', '/api/places/' + main)).j.items.find(i => i.id === ph2).media.split('/').pop())
  await ben('POST', `/api/communities/${cid}/leave`); ok((await ben('GET', '/api/places/' + main)).s === 404 && await until(() => ben.news.some(m => m.type === 'place-gone')), 'leaving the community takes you out of its rooms')
  srv.kill('SIGTERM'); await new Promise(r => srv.on('exit', r)); srv = await start(); ok((await plan(ana)).length === 3, 'rooms are still there after a restart, with no second first room')
  await ana('DELETE', '/api/communities/' + cid); const db = new DatabaseSync(path.join(dir, 'kindred.db'), { readOnly: true }); ok(!fs.existsSync(f2) && !db.prepare('SELECT 1 FROM places').get() && !db.prepare('SELECT 1 FROM place_items').get() && !db.prepare('SELECT 1 FROM community_messages').get(), 'deleting a community deletes its rooms, talk and photos')
} catch (e) { console.error(e); failed++ }
srv.kill('SIGKILL'); fs.rmSync(dir, { recursive: true, force: true }); console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED'); process.exit(failed ? 1 : 0)

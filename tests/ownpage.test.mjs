// Your own page: what may be on one, who can see it, and how it is taken down. Run: node tests/ownpage.test.mjs
import { spawn } from 'node:child_process'
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'
import * as O from '../server/ownpage.js'
let failed = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) failed++ }
const S = { c: '#d0312d', w: 6, p: [10, 10, 200, 300] }, B = (k, id, more = {}) => ({ k, id, x: 0, y: 0, w: 12, h: 8, ...more }), page = { bg: '#202020', pattern: 'dots' }
// ---------- what may be on a page ----------
{ const evil = '"><script>alert(1)</script>', c = O.clean({ page: { bg: 'red;}' + evil, pattern: evil, pic: evil, css: 'x' }, blocks: [B('name', 'n', { bg: evil, ink: evil, font: evil, shape: evil, align: evil, size: evil, tilt: 1e9, x: -50, w: 900, h: NaN, onclick: 'x', html: evil })] })
  ok(!JSON.stringify(c).includes('script') && !('css' in c.page) && !('html' in c.blocks[0]) && !('onclick' in c.blocks[0]), 'nothing but our own fields is kept, never code')
  ok(c.blocks[0].tilt === 12 && c.blocks[0].x === 0 && c.blocks[0].w === O.COLS && c.blocks[0].h === 8, 'numbers stay inside the page') }
{ const one = (page, b) => O.clean({ page, blocks: [B('words', 'w', { text: 'hi', ...b })] }).blocks[0]; let low = 99
  for (let i = 0; i < 4000; i++) { const h = () => '#' + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, '0'), bg = h(), b = one({ bg: h() }, { bg, ink: h() }); low = Math.min(low, O.contrast(b.ink, bg)) }
  ok(low >= 4.5, 'any colours at all: the words can be read (lowest contrast of 4000: ' + low.toFixed(2) + ')'); ok(one({ bg: '#ffffff' }, { ink: '#aa0000' }).ink === '#aa0000', 'and a colour that can be read is left alone') }
{ const own = { boards: new Set(['b1']), things: new Set(['t1', 't2']), pics: new Set(['t1']) }, c = O.clean({ page: { ...page, pic: 't1' }, blocks: [B('board', 'a', { ref: 'b1' }), B('board', 'b', { ref: 'theirs' }), B('thing', 'c', { ref: 't2' }), B('thing', 'd', { ref: 'theirs' }), B('words', 'e', { text: 'x' }), B('words', 'f', { text: '  ' }), B('words', 'g', { text: 'x', shape: 'circle' })] }, own)
  ok(c.blocks.filter(b => b.ref).map(b => b.ref).join() === 'b1,t2' && c.page.pic === 't1' && O.clean({ page: { ...page, pic: 't2' }, blocks: [] }, own).page.pic === '', 'only boards and things of your own, and only a picture goes behind')
  ok(c.blocks.find(b => b.id === 'e').bg === '#202020' && !c.blocks.some(b => b.id === 'f') && c.blocks.find(b => b.id === 'g').shape === 'soft', 'words never lie straight on a photo, empty ones go, and no shape cuts them off')
  ok(c.blocks.filter(b => b.k === 'name').length === 1 && O.clean({ page, blocks: [B('name', 'x'), B('name', 'y')] }).blocks.length === 1, 'the name is always there, once') }
ok(O.clean({ page }).error && O.clean({ page, blocks: Array.from({ length: 41 }, (_, i) => B('colour', 'c' + i)) }).error && O.clean({ page, blocks: Array.from({ length: 7 }, (_, i) => B('drawing', 'c' + i, { strokes: [S] })) }).error && O.clean({ page, blocks: [B('colour', 'a'), B('colour', 'a')] }).error && O.clean({ page, blocks: [B('iframe', 'a')] }).error && O.clean({ page, blocks: [B('drawing', 'a', { strokes: [{ ...S, c: 'red"/><script>' }] })] }).error, 'too much, or not a page: refused with a reason')
// ---------- server ----------
const PORT = 3276, BASE = 'http://localhost:' + PORT, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hs-own-'))
const srv = spawn('node', ['server/index.js'], { env: { ...process.env, PORT, KINDRED_DATA: dir, MEANING: 'off', IMAGE_CHECK: 'off', SIGNUP_LIMIT: '50', SIGNUPS_OPEN: '1', KINDRED_ADMINS: 'mod' }, stdio: 'ignore' })
process.on('exit', () => { try { srv.kill('SIGKILL') } catch {} })
for (let i = 0; i < 80; i++) { try { await fetch(BASE + '/api/health'); break } catch { await new Promise(r => setTimeout(r, 100)) } }
async function user(h, dob = '1990-03-03') { let cookie = ''; const f = async (m, p, b) => { const r = await fetch(BASE + p, { method: m, headers: { 'content-type': 'application/json', cookie }, body: b ? JSON.stringify(b) : undefined }); const c = r.headers.get('set-cookie'); if (c) cookie = c.split(';')[0]; return { s: r.status, j: await r.json().catch(() => ({})) } }
  const r = await f('POST', '/api/signup', { handle: h, name: h[0].toUpperCase() + h.slice(1), password: 'password123', dob }); if (r.s !== 200) throw new Error(h + ' ' + JSON.stringify(r)); f.raw = async p => { const r = await fetch(BASE + p, { headers: { cookie } }); return { status: r.status, type: r.headers.get('content-type'), text: await r.text() } }; f.boot = async () => (await f('GET', '/api/bootstrap')).j; return f }
try {
  const [ana, ben, cat, mod] = [await user('ana'), await user('ben'), await user('cat'), await user('mod')], kid = await user('kid', `${new Date().getFullYear() - 15}-01-01`), see = (f, id) => f('GET', `/api/people/${id}/page`), save = (f, blocks, p = page) => f('PUT', '/api/me/page', { page: p, blocks })
  const mine = (await ana('POST', '/api/keep', { words: 'one', newShelf: 'waiting rooms' })).j, theirs = (await ben('POST', '/api/keep', { words: 'two', newShelf: 'ben only' })).j
  ok((await see(ben, 'ana')).s === 404 && !(await ben.boot()).pagesAt.ana, 'nobody has one until they make one')
  ok((await save(ana, [B('name', 'n'), B('board', 'b', { ref: mine.shelfId }), B('thing', 't', { ref: mine.thingId }), B('board', 'x', { ref: theirs.shelfId }), B('thing', 'y', { ref: theirs.thingId }), B('words', 'w', { text: 'Ring the bell twice' }), B('drawing', 'd', { strokes: [S] })])).s === 200, 'you save yours')
  const got = (await see(ben, 'ana')).j, d = got.blocks.find(b => b.k === 'drawing'), t1 = (await ben.boot()).pagesAt.ana
  ok(got.blocks.map(b => b.id).join() === 'n,b,t,w,d' && t1 === got.t, 'someone else sees it, without the board and the thing that were never yours')
  const svg = await ben.raw(d.src); ok(!d.strokes && svg.status === 200 && /svg/.test(svg.type) && svg.text.includes('#d0312d') && !/<rect/.test(svg.text) && (await see(ana, 'ana')).j.blocks.find(b => b.k === 'drawing').strokes.length === 1, 'the drawing is a picture for them, and still lines for you')
  ok((await see(kid, 'ana')).s === 404 && !(await kid.boot()).pagesAt.ana && (await kid.raw(d.src)).status === 404 && (await fetch(BASE + '/api/people/ana/page')).status === 401 && (await fetch(BASE + d.src)).status === 401, 'not from the other age group, and not without an account, drawing included')
  await ana('POST', '/api/blocks', { id: 'cat', on: true }); ok((await see(cat, 'ana')).s === 404 && !(await cat.boot()).pagesAt.ana && (await cat.raw(d.src)).status === 404, 'nor for someone you blocked')
  const bad = await save(ana, 'x'); ok(bad.s === 400 && bad.j.error && (await see(ben, 'ana')).j.blocks.length === 5, 'a broken save changes nothing')
  await save(ana, [B('words', 'w', { text: 'Something cruel' })]); ok((await ben.boot()).pagesAt.ana > t1, 'every save is a new version')
  // ---------- reports ----------
  await ben('POST', '/api/reports', { type: 'person', id: 'ana', reason: 'harassment' }); const pg = await ben('POST', '/api/reports', { type: 'page', id: 'ana', reason: 'harassment' }); await save(ana, [B('words', 'w', { text: 'Nothing to see' })])
  const reps = async () => (await mod('GET', '/api/admin/reports')).j.reports, rp = (await reps()).find(r => r.targetType === 'person' || r.target?.kind === 'person')
  ok(rp && /Nothing to see/.test(rp.target.page.description) && /Something cruel/.test(rp.target.pageWas), 'reporting someone shows the moderator their page now, and what it said when it was reported')
  ok(pg.s === 200 && (await reps()).length === 2, 'a page can be reported by itself')
  ok((await ben('DELETE', '/api/admin/own-pages/ana')).s === 403 && (await mod('DELETE', '/api/admin/own-pages/ana')).s === 200 && (await see(ben, 'ana')).s === 404 && (await ana.boot()).notifications.some(n => n.kind === 'moderation'), 'only a moderator takes it down, and the person is told')
  await save(ana, [B('name', 'n')]); await mod('POST', '/api/admin/users/ana/ban', { on: true }); ok((await see(ben, 'ana')).s === 404, 'someone banned has no page')
  await save(ben, [B('name', 'n')]); ok((await see(cat, 'ben')).s === 200 && (await ben('DELETE', '/api/me/page')).s === 200 && (await see(cat, 'ben')).s === 404 && !(await cat.boot()).pagesAt.ben, 'you can go back to the plain profile')
  await save(ben, [B('name', 'n')]); await ben('DELETE', '/api/me', { password: 'password123' }); ok((await see(cat, 'ben')).s === 404, 'an account that leaves takes its page along')
} catch (e) { console.error(e); failed++ }
srv.kill('SIGKILL'); fs.rmSync(dir, { recursive: true, force: true }); console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED'); process.exit(failed ? 1 : 0)

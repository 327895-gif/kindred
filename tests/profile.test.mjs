// Profile: guestbook, playing now, following a board. Run: node tests/profile.test.mjs
import { spawn } from 'node:child_process'
import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'
import { cleanDrawing, sameName } from '../server/profile.js'
let failed = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) failed++ }
const S = { c: '#d0312d', w: 6, p: [10, 10, 200, 300] }
ok(cleanDrawing(undefined).length === 0 && cleanDrawing([S]).length === 1 && cleanDrawing('x') === null && cleanDrawing([{ ...S, c: 'red"/><script>' }]) === null && cleanDrawing(Array(201).fill(S)) === null, 'a drawing is only plain lines, and not too many')
ok(sameName('  Outer   WILDS! ') === sameName('outer wilds') && sameName('Zorblat 9') !== sameName('Zorblat 8') && sameName('風の歌') === '風の歌', 'the same words are the same thing, in any alphabet, with no list of names')
// ---------- server ----------
const PORT = 3252, BASE = 'http://localhost:' + PORT, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hs-prof-'))
const srv = spawn('node', ['server/index.js'], { env: { ...process.env, PORT, KINDRED_DATA: dir, MEANING: 'off', IMAGE_CHECK: 'off', SIGNUP_LIMIT: '50', SIGNUPS_OPEN: '1', KINDRED_ADMINS: 'mod' }, stdio: 'ignore' })
process.on('exit', () => { try { srv.kill('SIGKILL') } catch {} })
for (let i = 0; i < 80; i++) { try { await fetch(BASE + '/api/health'); break } catch { await new Promise(r => setTimeout(r, 100)) } }
const y = new Date().getFullYear(), PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
async function user(h, dob = '1990-03-03') { let cookie = ''; const f = async (m, p, b) => { const r = await fetch(BASE + p, { method: m, headers: { 'content-type': 'application/json', cookie }, body: b ? JSON.stringify(b) : undefined }); const c = r.headers.get('set-cookie'); if (c) cookie = c.split(';')[0]; return { s: r.status, j: await r.json().catch(() => ({})) } }
  const r = await f('POST', '/api/signup', { handle: h, name: h[0].toUpperCase() + h.slice(1), password: 'password123', dob }); if (r.s !== 200) throw new Error(h + ' ' + JSON.stringify(r)); f.raw = async p => { const r = await fetch(BASE + p, { headers: { cookie } }); return { status: r.status, type: r.headers.get('content-type'), text: await r.text() } }; f.boot = async () => (await f('GET', '/api/bootstrap')).j; return f }
try {
  const [ana, ben, cat, dan, mod] = [await user('ana'), await user('ben'), await user('cat'), await user('dan'), await user('mod')], Y = `${y - 15}-01-01`, kid = await user('kid', Y), kim = await user('kim', Y)
  const book = async (f, id) => (await f('GET', `/api/people/${id}/guestbook`)), sign = (f, id, b) => f('POST', `/api/people/${id}/guestbook`, b), notes = async (f, k) => (await f.boot()).notifications.filter(n => n.kind === k), wdb = fn => { const w = new DatabaseSync(path.join(dir, 'kindred.db')); w.exec('PRAGMA busy_timeout=3000'); fn(w); w.close() }
  // ---------- guestbook ----------
  const l1 = await sign(ben, 'ana', { text: 'I came for the carpet and stayed', drawing: [S] }); let b = (await book(cat, 'ana')).j
  ok(l1.s === 200 && b.lines.length === 1 && b.lines[0].by === 'ben' && b.lines[0].drawing && b.can, 'someone signs, and a third person can read it')
  const svg = await cat.raw(b.lines[0].drawing); ok(/^<svg/.test(svg.text) && svg.text.includes('#d0312d') && /svg/.test(svg.type), 'the drawing comes back as a picture')
  ok((await notes(ana, 'guestbook')).length === 1, 'the owner is told')
  ok((await sign(ana, 'ana', { text: 'hi me' })).s === 403 && (await sign(ben, 'ana', {})).s === 400 && (await sign(ben, 'ana', { drawing: [{ c: 'x' }] })).s === 400, 'not your own book, not empty, not nonsense')
  ok((await cat('DELETE', '/api/guestbook/' + l1.j.id)).s === 404 && (await book(cat, 'ana')).j.lines.length === 1, 'a third person cannot take it down')
  await sign(ben, 'ana', { text: 'two' }); await sign(ben, 'ana', { text: 'three' }); ok((await sign(ben, 'ana', { text: 'four' })).s === 429, 'three a day from one person')
  const mine = (await book(ben, 'ana')).j.lines; ok((await ben('DELETE', '/api/guestbook/' + mine[0].id)).s === 200 && (await ana('DELETE', '/api/guestbook/' + mine[1].id)).s === 200 && (await book(cat, 'ana')).j.lines.length === 1, 'the writer or the owner can take a line down')
  await ana('PATCH', '/api/me/settings', { guestbookOpen: false }); b = (await book(cat, 'ana')).j; ok(!b.can && b.lines.length === 1 && (await sign(cat, 'ana', { text: 'x' })).s === 403, 'a closed book keeps what is there and takes nothing new'); await ana('PATCH', '/api/me/settings', { guestbookOpen: true })
  ok((await book(kid, 'ana')).s === 404 && (await sign(kid, 'ana', { text: 'x' })).s === 404 && (await sign(ana, 'kid', { text: 'x' })).s === 404 && (await kid.raw((await book(cat, 'ana')).j.lines[0].drawing)).status === 404, 'adults and under-18s never reach each other here, drawings included')
  ok((await sign(kid, 'kim', { text: 'hi' })).s === 403, 'a teen cannot write to a stranger'); await kid('POST', '/api/follow', { id: 'kim', on: true }); ok((await sign(kid, 'kim', { text: 'hi' })).s === 403, 'nor after following one way'); await kim('POST', '/api/follow', { id: 'kid', on: true }); ok((await sign(kid, 'kim', { text: 'hi' })).s === 200, 'but can once they follow each other')
  const l2 = (await sign(cat, 'ana', { text: 'rude' })).j.id; await dan('POST', '/api/reports', { type: 'guest-line', id: l2, reason: 'harassment' }); const rep = (await mod('GET', '/api/admin/reports')).j.reports.find(r => r.targetId === l2)
  ok(rep?.owner?.id === 'cat' && /@ana/.test(rep.target.name) && rep.target.description === 'rude', 'a moderator sees who wrote it, where, and what')
  ok((await dan('DELETE', '/api/admin/profile/guest-line/' + l2)).s === 403 && (await mod('DELETE', '/api/admin/profile/guest-line/' + l2)).s === 200 && (await book(dan, 'ana')).j.lines.length === 1 && !(await mod('GET', '/api/admin/reports')).j.reports.some(r => r.targetId === l2), 'and only a moderator can remove it that way')
  await ana('POST', '/api/blocks', { id: 'ben', on: true }); ok((await book(cat, 'ana')).j.lines.length === 0 && (await book(ben, 'ana')).s === 404 && (await sign(ben, 'ana', { text: 'x' })).s === 404, 'blocking takes their lines out for everyone, and they cannot come back'); await ana('POST', '/api/blocks', { id: 'ben', on: false })
  // ---------- playing now ----------
  const play = async (f, id) => (await f('GET', `/api/people/${id}/playing`)).j.items
  await ana('POST', '/api/me/playing', { title: 'Zorblat 9', note: 'third time round', link: 'https://youtu.be/jNQXAC9IVRw?si=abc' }); await ben('POST', '/api/me/playing', { title: 'zorblat 9!' }); await dan('POST', '/api/me/playing', { title: 'that swimming level', link: 'https://www.youtube.com/watch?v=jNQXAC9IVRw' })
  let p = await play(cat, 'ana'); ok(p.length === 1 && p[0].on && !/si=/.test(p[0].link) && p[0].also.join() === 'dan,ben', 'the same words or the same link join people, and tracking parts are gone')
  let bt = await ana.boot(); ok(bt.playingNow.ben === 'zorblat 9!' && /You both have \u201cZorblat 9\u201d on/.test(bt.recs.people.ben.why.join()) && /You both have/.test(bt.recs.people.dan.why.join()) && bt.recs.people.dan.s > bt.recs.people.cat.s && !/You both have/.test((await ben.boot()).recs.people.dan.why.join()), 'having the same thing on brings people together, and says why')
  ok(!(await kid.boot()).playingNow.ana && (await kid('GET', '/api/people/ana/playing')).s === 404 && (await ana('POST', '/api/me/playing', { title: '' })).s === 400 && (await ana('POST', '/api/me/playing', { title: 'x', link: 'javascript:alert(1)' })).s === 400, 'age groups hold, and only real links')
  for (const t of ['two', 'three', 'four', 'five']) await ana('POST', '/api/me/playing', { title: t }); p = await play(ana, 'ana'); ok(p.filter(x => x.on).map(x => x.title).join() === 'five,four,three,two' && p.find(x => x.title === 'Zorblat 9' && !x.on), 'four at once; the oldest moves to Before')
  await ana('PATCH', '/api/me/playing/' + p.find(x => x.title === 'Zorblat 9').id, { on: true }); p = await play(ana, 'ana'); ok(p[0].title === 'Zorblat 9' && p.filter(x => x.on).length === 4, 'and can go on again'); ok((await ben('DELETE', '/api/me/playing/' + p[0].id)).s === 404 && (await ben('PATCH', '/api/me/playing/' + p[0].id, { on: false })).s === 404, 'nobody else can change it')
  wdb(w => w.prepare("UPDATE playing SET on_at=? WHERE user_id='ana'").run(Date.now() - 15 * 864e5)); ok((await play(cat, 'ana')).every(x => !x.on) && !(await ben.boot()).playingNow.ana && !/You both have/.test((await ben.boot()).recs.people.ana.why.join()), 'after two weeks nothing claims to be on')
  // ---------- following a board ----------
  const k = (await ana('POST', '/api/keep', { words: 'one', newShelf: 'waiting rooms' })).j.shelfId, fol = (f, on = true) => f('POST', `/api/shelves/${k}/follow`, { on })
  ok((await fol(ana)).s === 400 && (await fol(kid)).s === 404 && (await fol(cat)).s === 200 && (await cat.boot()).followedBoards.join() === k && !(await dan.boot()).followedBoards.length, 'you follow someone else\u2019s board, inside your age group')
  await fol(cat, false); await fol(cat); ok((await notes(ana, 'board')).length === 1, 'the owner is told once, not each time someone changes their mind')
  await ana('POST', '/api/keep', { words: 'two', shelfId: k }); await ana('POST', '/api/keep', { words: 'three', shelfId: k }); ok((await notes(cat, 'board')).length === 1 && /Ana added to/.test((await notes(cat, 'board'))[0].title), 'new things make one notice until it is read')
  await cat('POST', '/api/notifications/read'); const cid = (await ana('POST', '/api/communities', { name: 'Hidden', description: 'x', topic: 'x', visibility: 'private' })).j.id, sec = (await ana('POST', '/api/posts', { title: 'Secret title', body: 'b', communityId: cid })).j.id
  const kp = await ana('POST', '/api/keep', { postId: sec, shelfId: k }); ok(kp.s === 200 && !JSON.stringify(await cat.boot()).includes('Secret title'), 'a post from a private community is not given away in a notice')
  await ana('POST', '/api/blocks', { id: 'cat', on: true }); await ana('POST', '/api/blocks', { id: 'cat', on: false }); ok(!(await cat.boot()).followedBoards.length, 'blocking ends the following')
  await fol(cat); await sign(ana, 'cat', { text: 'bye' }); await ana('DELETE', '/api/me', { password: 'password123' }); ok(!(await cat.boot()).followedBoards.length && !(await book(dan, 'cat')).j.lines.length, 'an account that leaves takes its lines and boards along')
} catch (e) { console.error(e); failed++ }
srv.kill('SIGKILL'); fs.rmSync(dir, { recursive: true, force: true }); console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED'); process.exit(failed ? 1 : 0)

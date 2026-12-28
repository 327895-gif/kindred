// Shelves: server rules (who sees what, the 12 limit, whose photo it is, reports) and matching on rare shared things. Run: node tests/shelves.test.mjs
import { spawn } from 'node:child_process'
import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'
import { linkKey, cleanLink, kinship, MAX_THINGS } from '../server/shelves.js'
let failed = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) failed++ }
// ---------- pure ----------
ok(new Set(['https://www.youtube.com/watch?v=jNQXAC9IVRw&t=3s', 'https://youtu.be/jNQXAC9IVRw?si=abc', 'https://m.youtube.com/shorts/jNQXAC9IVRw'].map(linkKey)).size === 1, 'three ways to paste one YouTube video are one thing')
ok(linkKey('https://www.example.com/a/?utm_source=x&b=2&a=1') === linkKey('http://example.com/a?a=1&b=2') && linkKey('https://example.com/a') !== linkKey('https://example.com/b'), 'tracking parts and www are ignored; different pages stay different')
ok(cleanLink('https://example.com/a?id=5&fbclid=abc&utm_source=x') === 'https://example.com/a?id=5' && linkKey('https://example.com:8443/a') !== linkKey('https://example.com/a'), 'tracking parts are not stored or shown, and another port is another place')
ok(['javascript:alert(1)', 'data:text/html,x', 'nope', 'https://me:pw@example.com', 'http://localhost/x'].every(x => linkKey(x) === null), 'things that are not web links are refused')
{ const rows = [['me', 'rare'], ['a', 'rare'], ...['me', 'b', 'c', 'd', 'e', 'f', 'g'].map(u => [u, 'common'])].map(([user, thing]) => ({ user, thing })), k = kinship(rows, 'me', 20)
  ok(k.get('a').s > k.get('b').s * 2, 'sharing something hardly anyone keeps counts far more than sharing something popular') }
// ---------- server ----------
const PORT = 3241, BASE = 'http://localhost:' + PORT, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hs-shelf-'))
const srv = spawn('node', ['server/index.js'], { env: { ...process.env, PORT, KINDRED_DATA: dir, MEANING: 'off', IMAGE_CHECK: 'off', SIGNUP_LIMIT: '50', SIGNUPS_OPEN: '1', KINDRED_ADMINS: 'mod' }, stdio: 'ignore' })
process.on('exit', () => { try { srv.kill('SIGKILL') } catch {} })
for (let i = 0; i < 80; i++) { try { await fetch(BASE + '/api/health'); break } catch { await new Promise(r => setTimeout(r, 100)) } }
const y = new Date().getFullYear(), PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
async function user(h, dob = '1990-03-03') { let cookie = ''; const f = async (m, p, b) => { const r = await fetch(BASE + p, { method: m, headers: { 'content-type': 'application/json', cookie }, body: b ? JSON.stringify(b) : undefined }); const c = r.headers.get('set-cookie'); if (c) cookie = c.split(';')[0]; return { s: r.status, j: await r.json().catch(() => ({})) } }
  const r = await f('POST', '/api/signup', { handle: h, name: h[0].toUpperCase() + h.slice(1), password: 'password123', dob }); if (r.s !== 200) throw new Error(h + ' ' + JSON.stringify(r)); f.boot = async () => (await f('GET', '/api/bootstrap')).j; return f }
try {
  const [ana, ben, cat, dan, mod] = [await user('ana'), await user('ben'), await user('cat'), await user('dan'), await user('mod')], kid = await user('kid', `${y - 15}-01-01`), LINK = 'https://example.com/arcade-carpet'
  const a = await ana('POST', '/api/keep', { link: LINK, title: 'Arcade carpet', note: 'the carpet is the best part', newShelf: 'waiting rooms' })
  ok(a.s === 200 && a.j.shelfId, 'a first link makes a first shelf')
  let b = await ben.boot(); ok(b.shelves.length === 1 && b.shelves[0].owner === 'ana' && b.shelves[0].items[0].note === 'the carpet is the best part', 'someone else sees it, with the line about why it is there')
  ok((await ben('POST', '/api/keep', { link: LINK, newShelf: 'x' })).s === 400, 'a link needs a name')
  const k = await ben('POST', '/api/keep', { thingId: a.j.thingId, from: a.j.shelfId, note: 'I worked here', newShelf: 'floors' }); b = await ben.boot()
  ok(k.s === 200 && k.j.thingId === a.j.thingId && b.shelves.find(s => s.owner === 'ben').items[0].title === 'Arcade carpet', 'keeping it from a shelf is the same thing, with the name carried over')
  ok((await ana.boot()).notifications.some(n => n.kind === 'shelf' && n.ref === a.j.thingId && /Ben/.test(n.title) && /floors/.test(n.title)), 'the person it came from is told, by name')
  const c = await cat('POST', '/api/keep', { link: LINK + '/?utm_source=z', title: 'That carpet', newShelf: 'mine' })
  ok(c.j.thingId === a.j.thingId && (await ana.boot()).shelves.find(s => s.owner === 'ana').items[0].title === 'Arcade carpet', 'finding the same link alone joins you too, and nobody can rename it on your shelf')
  const rec = (await ana.boot()).recs.people; ok(/You both kept “Arcade carpet”/.test(rec.ben.why.join()) && rec.ben.s > rec.dan.s, 'people who kept the same thing come first, and the reason says which thing')
  // limits and ownership
  for (let i = 0; i < 11; i++) await ana('POST', '/api/keep', { words: 'thought ' + i, shelfId: a.j.shelfId })
  { const w = new DatabaseSync(path.join(dir, 'kindred.db')); w.exec('BEGIN'); for (let i = 12; i < MAX_THINGS; i++) { w.prepare("INSERT INTO things(id,key,kind,words,owner,created_at) VALUES(?,?,'words','x','ana',1)").run('fill' + i, 'fill' + i); w.prepare('INSERT INTO shelf_items(shelf_id,thing_id,pos,created_at) VALUES(?,?,?,1)').run(a.j.shelfId, 'fill' + i, i) } w.exec('COMMIT'); w.close() }
  const full = await ana('POST', '/api/keep', { words: 'one too many', shelfId: a.j.shelfId }); ok(full.s === 400 && full.j.error.includes(MAX_THINGS), 'a full board refuses one more')
  ok((await ben('POST', '/api/keep', { words: 'hi', shelfId: a.j.shelfId })).s === 404 && (await ben('PATCH', '/api/shelves/' + a.j.shelfId, { name: 'ha' })).s === 404 && (await ben('DELETE', '/api/shelves/' + a.j.shelfId)).s === 404, 'nobody else can change your shelf')
  const ids = (await ana.boot()).shelves.find(s => s.owner === 'ana').items.map(i => i.id).reverse(); await ana('PATCH', '/api/shelves/' + a.j.shelfId, { order: ids })
  ok((await ana.boot()).shelves.find(s => s.owner === 'ana').items.map(i => i.id).join() === ids.join(), 'you decide the order')
  ok((await ana('PATCH', '/api/shelves/' + a.j.shelfId, { order: [ids[0], ids[0]] })).s === 409, 'a broken order is refused instead of scrambling the shelf')
  // photos belong to who added them
  const ph = await ben('POST', '/api/keep', { media: PNG, title: 'mine', newShelf: 'photos' }); await cat('POST', '/api/keep', { thingId: ph.j.thingId, from: ph.j.shelfId, newShelf: 'cat finds' })
  const url = (await cat.boot()).things[ph.j.thingId]?.mediaUrl; ok(!!url && (await fetch(BASE + url)).status === 200, 'a photo can be kept by someone else')
  await ben('DELETE', `/api/shelves/${ph.j.shelfId}/things/${ph.j.thingId}`)
  ok(!(await cat.boot()).things[ph.j.thingId] && !fs.existsSync(path.join(dir, 'uploads', url.split('/').pop())), 'when its owner takes a photo down it is gone for everyone, file included')
  // age groups
  ok(!(await kid.boot()).shelves.length && (await kid('POST', '/api/keep', { thingId: a.j.thingId, newShelf: 'k' })).s === 404, 'an under-18 sees no adult shelves and cannot keep from them')
  const kk = await kid('POST', '/api/keep', { link: LINK, title: 'kid version', newShelf: 'kid shelf' }); ok(kk.s === 200 && kk.j.thingId !== a.j.thingId && !(await ana.boot()).shelves.some(s => s.owner === 'kid'), 'the same link kept by an under-18 is a separate thing, unseen by adults')
  // private posts
  const g = await ana('POST', '/api/communities', { name: 'Quiet', description: 'x', topic: 'x', visibility: 'private' }); const gid = g.j.id || (await ana.boot()).groups[0]?.id
  const pp = await ana('POST', '/api/posts', { title: 'secret', body: 'inside only', communityId: gid }); await ana('POST', '/api/keep', { postId: pp.j.id, newShelf: 'inside' }); b = await dan.boot()
  ok(pp.s === 200 && !JSON.stringify([b.shelves, b.things]).includes('secret') && !b.shelves.find(s => s.name === 'inside').items.length, 'a post from a private community never shows through a shelf')
  // reporting and removal
  await dan('POST', '/api/reports', { type: 'shelf', id: k.j.shelfId, reason: 'other' }); const rep = (await mod('GET', '/api/admin/reports')).j.reports.find(r => r.type === 'shelf')
  ok(rep?.target.live && rep.target.name === 'floors' && rep.owner.id === 'ben', 'a reported shelf reaches moderators with what is on it')
  ok((await dan('DELETE', '/api/admin/shelves/' + k.j.shelfId)).s === 403 && (await mod('DELETE', '/api/admin/shelves/' + k.j.shelfId)).s === 200 && !(await dan.boot()).shelves.some(s => s.id === k.j.shelfId), 'only a moderator can remove it')
  await dan('POST', '/api/blocks', { id: 'cat', on: true }); ok(!(await dan.boot()).shelves.some(s => s.owner === 'cat') && !(await cat.boot()).shelves.some(s => s.owner === 'dan'), 'blocking hides shelves both ways')
  const p2 = await cat('POST', '/api/keep', { media: PNG, newShelf: 'last' }), f2 = path.join(dir, 'uploads', (await cat.boot()).things[p2.j.thingId].mediaUrl.split('/').pop()); await cat('DELETE', '/api/me', { password: 'password123' })
  const db = new DatabaseSync(path.join(dir, 'kindred.db'), { readOnly: true }); ok(!fs.existsSync(f2) && !db.prepare("SELECT 1 FROM shelves WHERE owner='cat'").get() && !db.prepare("SELECT 1 FROM things WHERE owner='cat'").get(), 'deleting an account deletes its shelves and photos')
} catch (e) { console.error('TEST CRASH', e); failed++ }
console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED'); process.exit(failed ? 1 : 0)

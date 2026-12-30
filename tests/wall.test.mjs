// The first visit's wall of words: only what people here wrote, unlike each other, close ones open beside a tap, and a tap leads to whoever wrote it.
// Nonsense words on purpose: nothing may depend on knowing a word. Run: node tests/wall.test.mjs
import { spawn } from 'node:child_process'
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'
import * as Wall from '../server/wall.js'
let failed = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) failed++ }
{
  const W = Wall.gather([{ user: 'a', text: 'Vorble rooms' }, { user: 'b', text: ' vorble  ROOMS ' }, { user: 'a', text: 'Quint' }, { user: 'b', text: 'quint' }, { user: 'c', text: 'Plimth' }, { user: 'c', text: 'vorble at night' }, { user: 'c', text: 'x' }, { user: 'c', text: 'write me: a@b.co' }, { user: 'c', text: '07700 900123' }, { user: 'c', text: 'w'.repeat(31) }])
  ok(W.length === 4 && W[0].t === 'Vorble rooms' && W[0].by.size === 2, 'one tile per word however it is spelled; addresses, phone numbers and things too long for a tile stay out')
  ok(Wall.beside('Vorble rooms', W).join() === 'Quint,vorble at night', 'beside a word: what the same two people wrote, and what shares a word with it')
  ok(!Wall.beside('Zibber', W).length && Wall.beside('old vorble', W).length === 2, 'a word nobody wrote opens what is close to it, or nothing')
  ok(Wall.beside('Plimth', W, { meaning: (a, b) => a === 'plimth' && b === 'quint' ? 0.7 : 0.3 })[0] === 'Quint', 'meaning counts, a faint likeness does not')
  const rows = []; for (let i = 0; i < 30; i++) rows.push({ user: 'loud', text: 'snorf ' + String.fromCharCode(97 + i % 26) + i }); for (let i = 0; i < 8; i++) rows.push({ user: 'u' + i, text: ['blen', 'crag', 'dofe', 'eblu', 'fimp', 'gorl', 'hest', 'ivvo'][i] })
  const N = Wall.gather(rows), first = Wall.next(N, { n: 12, seed: 'me' }); ok(first.words.filter(t => !/snorf/.test(t)).length >= 6 && first.more, 'one person with thirty words does not fill the first screen'); ok(Wall.next(N, { have: N.map(w => w.t) }).words.length === 0 && Wall.next(N, { n: 12, have: first.words }).words.every(t => !first.words.includes(t)), '"More words" never repeats one')
  ok(Wall.next(N, { n: 12, seed: 'someone else' }).words.join() !== first.words.join(), 'two newcomers do not see the same wall')
  const e = Wall.echo(['Plimth rooms', 'quint'], [{ user: 'a', text: 'plimth  Rooms', kind: 'board' }, { user: 'b', text: 'Quint', kind: 'on' }, { user: 'c', text: 'Quint', kind: 'on' }, { user: 'me', text: 'quint', kind: 'on' }], 'me', 20)
  ok(e.size === 3 && e.get('a').s > e.get('b').s && /board called \u201cPlimth rooms\u201d/.test(e.get('a').line) && /\u201cquint\u201d on/.test(e.get('b').line), 'a word on one person\u2019s board says more than one two people have')
  ok(!/\[\s*'[A-Za-z]+'\s*,\s*'[A-Za-z]+'\s*,\s*'/.test(fs.readFileSync('server/wall.js', 'utf8') + fs.readFileSync('public/wall.js', 'utf8')), 'no list of words in the code')
}
const PORT = 3271, BASE = 'http://localhost:' + PORT, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hs-wall-'))
const srv = spawn('node', ['server/index.js'], { env: { ...process.env, PORT, KINDRED_DATA: dir, MEANING: 'off', IMAGE_CHECK: 'off', SIGNUP_LIMIT: '50', SIGNUPS_OPEN: '1', ADMINS: 'boss' }, stdio: ['ignore', 'ignore', 'inherit'] })
process.on('exit', () => { try { srv.kill('SIGKILL') } catch {} })
for (let i = 0; i < 80; i++) { try { await fetch(BASE + '/api/health'); break } catch { await new Promise(r => setTimeout(r, 100)) } }
async function user(h, interests = [], y = 1990) { let cookie = ''; const f = async (m, p, b) => { const r = await fetch(BASE + p, { method: m, headers: { 'content-type': 'application/json', cookie }, body: b ? JSON.stringify(b) : undefined }); const c = r.headers.get('set-cookie'); if (c) cookie = c.split(';')[0]; return { s: r.status, j: await r.json().catch(() => ({})) } }
  const r = await f('POST', '/api/signup', { handle: h, name: h, password: 'password123', dob: y + '-03-03', interests }); if (r.s !== 200) throw new Error(JSON.stringify(r)); return f }
try {
  const teen = new Date().getFullYear() - 15, ben = await user('ben', ['Vorble', 'Quint moss']), cat = await user('cat', ['Drabbix']), hid = await user('hid', ['Hidden thing']), blk = await user('blk', ['Blocked thing']), kid = await user('kid', ['Teen thing'], teen), me = await user('mee')
  await hid('PATCH', '/api/me/settings', { discoverable: false }); await me('POST', '/api/blocks', { id: 'blk', on: true })
  await cat('POST', '/api/keep', { words: 'a lamp', newShelf: 'Plimth at night' }); await ben('POST', '/api/me/playing', { title: 'Outer Snorf' })
  await ben('POST', '/api/communities', { name: 'Open', description: 'x', topic: 'zibber', visibility: 'public' }); await ben('POST', '/api/communities', { name: 'Shut', description: 'x', topic: 'secret topic', visibility: 'private' })
  const wall = async (f, b = {}) => (await f('POST', '/api/wall', b)).j.words, all = await wall(me)
  ok(['Vorble', 'Quint moss', 'Drabbix', 'Plimth at night', 'Outer Snorf', 'zibber'].every(t => all.includes(t)), 'likes, board names, what people have on and what communities are about: ' + all.join(', '))
  ok(all.length === 6, 'and nothing from people you blocked, people who switched discovery off, private communities or under-18s'); ok((await wall(kid)).length === 0 && (await wall(await user('kidtwo', [], teen))).join() === 'Teen thing', 'an under-18 only sees words of other under-18s')
  ok((await wall(me, { word: 'Vorble', have: ['Vorble', 'zibber'] })).sort().join() === 'Outer Snorf,Quint moss', 'tapping one opens what the same person wrote, and nothing already on screen'); ok((await fetch(BASE + '/api/wall', { method: 'POST' })).status === 401, 'signed out: nothing')
  const top = async () => { const r = (await me('GET', '/api/bootstrap')).j.recs.people; return Object.entries(r).sort((a, b) => b[1].s - a[1].s).map(([id, x]) => [id, x.why.join(' / ')])[0] }
  for (const [word, who, why] of [['Drabbix', 'cat', /Drabbix/i], ['Plimth at night', 'cat', /board called \u201cPlimth at night\u201d/], ['Outer Snorf', 'ben', /\u201cOuter Snorf\u201d on/]]) { await me('PATCH', '/api/me', { name: 'mee', bio: '', interests: [word] }); const t = await top(); ok(t[0] === who && why.test(t[1]), `tapped "${word}": first is ${t[0]}, because ${t[1]}`) }
} catch (e) { ok(false, e.stack) } finally { srv.kill(); fs.rmSync(dir, { recursive: true, force: true }) }
console.log(failed ? failed + ' failed' : 'all passed'); process.exit(failed ? 1 : 0)

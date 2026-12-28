// Explore's algorithm through the real server: what you press changes your page, your communities and who you meet, and nobody else's. Run: node tests/feed.server.test.mjs
import { spawn } from 'node:child_process'
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'
let failed = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) failed++ }
const PORT = 3247, BASE = 'http://localhost:' + PORT, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hs-feed-'))
const srv = spawn('node', ['server/index.js'], { env: { ...process.env, PORT, KINDRED_DATA: dir, MEANING: 'off', IMAGE_CHECK: 'off', SIGNUP_LIMIT: '50', SIGNUPS_OPEN: '1' }, stdio: ['ignore', 'ignore', 'inherit'] })
process.on('exit', () => { try { srv.kill('SIGKILL') } catch {} })
for (let i = 0; i < 80; i++) { try { await fetch(BASE + '/api/health'); break } catch { await new Promise(r => setTimeout(r, 100)) } }
async function user(h, y = 1990) { let cookie = ''; const f = async (m, p, b) => { const r = await fetch(BASE + p, { method: m, headers: { 'content-type': 'application/json', cookie }, body: b ? JSON.stringify(b) : undefined }); const c = r.headers.get('set-cookie'); if (c) cookie = c.split(';')[0]; return { s: r.status, j: await r.json().catch(() => ({})) } }
  const r = await f('POST', '/api/signup', { handle: h, name: h, password: 'password123', dob: y + '-03-03' }); if (r.s !== 200) throw new Error(JSON.stringify(r)); f.boot = async () => (await f('GET', '/api/bootstrap')).j; return f }
try {
  const [me, ben, cat, eve] = [await user('mee'), await user('ben'), await user('cat'), await user('eve')], kid = await user('kid', new Date().getFullYear() - 15)
  const post = async (u, title, communityId) => (await u('POST', '/api/posts', { title, body: title + ' again', communityId })).j.id
  const vorb = (await ben('POST', '/api/communities', { name: 'Vorble rooms', description: 'about vorble', topic: 'vorble', visibility: 'public' })).j.id, drab = (await cat('POST', '/api/communities', { name: 'Drabbix hall', description: 'about drabbix', topic: 'drabbix', visibility: 'public' })).j.id
  const V = [], D = []; for (let i = 0; i < 6; i++) { V.push(await post(ben, 'Vorble quint ' + 'abcdef'[i], vorb)); D.push(await post(cat, 'Drabbix loaf ' + 'abcdef'[i], drab)) }
  const odd = await post(eve, 'Plimth at night'); const s = await ben('POST', '/api/keep', { postId: V[1], newShelf: 'mix' }); await ben('POST', '/api/keep', { postId: V[2], shelfId: s.j.shelfId }); await ben('POST', '/api/keep', { postId: odd, shelfId: s.j.shelfId })
  let b = await me.boot(); ok(b.recs.feed.length === 13 && new Set(b.recs.feed.map(x => x.id)).size === 13, 'a new person gets everything they may see, once each')
  ok((await me('POST', '/api/feed/act', { id: V[1], kind: 'open' })).s === 200 && (await me('POST', '/api/posts/' + V[1] + '/save', { on: true })).s === 200, 'opening and saving are noted')
  b = await me.boot(); const feed = b.recs.feed, w = feed.find(x => x.id === V[2])
  ok(feed.slice(0, 4).filter(x => V.includes(x.id)).length >= 2 && /Vorble quint b|boards/.test(w.why), 'more of what you saved comes up, with the reason: ' + w.why); ok(feed.find(x => x.id === odd).why.length > 0 && feed.findIndex(x => x.id === odd) < 9, 'and something unrelated in words that people keep beside it: ' + feed.find(x => x.id === odd).why)
  ok(b.recs.communities[vorb].s > b.recs.communities[drab].s && b.recs.communities[vorb].why === 'You saved something from here', 'your communities follow')
  ok(b.recs.people.ben.s > b.recs.people.cat.s && /Put up/.test(b.recs.people.ben.why.join()), 'so does who you meet: ' + b.recs.people.ben.why.join(', '))
  const other = (await eve.boot()).recs; ok(!other.feed.some(x => /Vorble/.test(x.why)) && !/feed_acts|"acts"/.test(JSON.stringify(await cat.boot())), 'nobody else sees or gets any of it')
  const l = await me('POST', '/api/feed/act', { id: V[3], kind: 'less' }); ok(!l.j.feed.some(x => x.id === V[3]) && l.j.feed.length === 12, '"Less of this" answers with a new page, without it')
  await me('POST', '/api/posts/' + V[1] + '/save', { on: false }); await me('POST', '/api/feed/act', { id: V[1], kind: 'open', on: false }); const after = (await me.boot()).recs.feed.map(x => x.id), firstV = Math.min(...V.filter(x => x !== V[3]).map(x => after.indexOf(x)))
  ok(firstV >= 6, `with the save undone, the subject you said less about is at the end (from place ${firstV + 1} of 12)`)
  await me('DELETE', '/api/me/recs'); ok((await me.boot()).recs.feed.length === 13, 'resetting recommendations clears all of it')
  await me('PATCH', '/api/me/settings', { learnFromKindred: false }); await me('POST', '/api/feed/act', { id: D[0], kind: 'open' }); await me('POST', '/api/posts/' + D[1] + '/save', { on: true }); ok(!(await me.boot()).recs.feed.some(x => /Drabbix/.test(x.why)), 'with learning switched off, nothing you do changes the page')
  const priv = (await ben('POST', '/api/communities', { name: 'Hidden', description: 'x', topic: 'x', visibility: 'private' })).j.id, secret = await post(ben, 'Secret thing', priv)
  ok(!(await me.boot()).recs.feed.some(x => x.id === secret) && (await me('POST', '/api/feed/act', { id: secret, kind: 'open' })).s === 404, 'private posts stay private'); ok(!(await kid.boot()).recs.feed.length && (await kid('POST', '/api/feed/act', { id: V[0], kind: 'open' })).s === 404, 'an under-18 gets nothing from adults')
  ok((await me('POST', '/api/feed/act', { id: V[0], kind: 'hack' })).s === 404, 'unknown actions are refused')
} catch (e) { console.error('TEST CRASH', e); failed++ }
console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED'); process.exit(failed ? 1 : 0)

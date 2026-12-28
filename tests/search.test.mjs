// Search: pure ranking (made-up closeness) + the real endpoint on a throwaway server. Run: node tests/search.test.mjs
import { spawn } from 'node:child_process'
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'
import * as S from '../server/search.js'
let failed = 0
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) failed++ }
const docs = [
  { id: 'dead', kind: 'post', title: '', text: 'my engine is dead and I have work in an hour' }, { id: 'start', kind: 'post', title: '', text: 'my car wont start when its cold' },
  { id: 'cat', kind: 'post', title: '', text: 'my cat will not stop yelling' }, { id: 'guitar', kind: 'community', title: 'Beginner guitar', text: 'Learning from zero' },
  { id: 'mention', kind: 'post', title: '', text: 'sold my guitar to pay rent' }, { id: 'sam', kind: 'person', title: 'Sam Ortega samo', text: '' }]
const near = { dead: .7, start: .9, cat: .1 }, run = (q, o) => S.search(q, docs, { close: d => near[d.id] || 0, ...o }), ids = l => l.map(x => x.id).join()
let r = run("car won't start"); ok(ids(r.exact) === 'start' && ids(r.close) === 'dead', '"car won\'t start" finds the car post, then "my engine is dead"')
ok(ids(run('guitar').exact) === 'guitar,mention', 'about it beats mentioning it')
ok(ids(run('guitra').exact).startsWith('guitar') && ids(run('begginer guitar').exact) === 'guitar', 'typos are forgiven')
ok(!ids(run('car').exact).includes('cat') && S.wordMatch('car', 'cat') === 0, 'but short words must be right: car is not cat')
ok(ids(run('sam').exact) === 'sam' && ids(run('samo').exact) === 'sam', 'people by name or handle')
ok(ids(S.search('the engine', docs).exact) === 'dead' && !ids(S.search('guitar', docs).close), 'works on words alone when the model is off')
r = run('xylophone'); ok(!r.exact.length && ids(r.close) === 'start,dead', 'nothing exact: only what is close enough'); ok(!run('  !!').exact.length, 'an empty search is empty')
const many = Array.from({ length: 800 }, (_, i) => ({ id: 'd' + i, kind: 'post', title: '', text: Array.from({ length: 60 }, (_, k) => 'word' + (i * 7 + k * 13) % 3000).join(' ') })), t0 = Date.now(); S.search('word12 word900 something', many); ok(Date.now() - t0 < 700, `800 posts in ${Date.now() - t0} ms`)

const PORT = 3219, BASE = 'http://localhost:' + PORT, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hs-search-'))
const srv = spawn('node', ['server/index.js'], { env: { ...process.env, PORT, KINDRED_DATA: dir, MEANING: 'off' }, stdio: 'ignore' })
for (let i = 0; i < 60; i++) { try { await fetch(BASE + '/api/health'); break } catch { await new Promise(r => setTimeout(r, 100)) } }
const user = () => { let cookie = ''; return async (m, p, b) => { const r = await fetch(BASE + p, { method: m, headers: { 'content-type': 'application/json', cookie }, body: b ? JSON.stringify(b) : undefined }); const c = r.headers.get('set-cookie'); if (c) cookie = c.split(';')[0]; let j = {}; try { j = await r.json() } catch {} return { s: r.status, j } } }
const a = user(), b = user(), teen = user(), find = async (u, q) => { const { j } = await u('POST', '/api/search', { q }); return (j.exact || []).map(x => x.kind + ':' + x.id) }
try {
  ok((await a('POST', '/api/search', { q: 'x' })).s === 401, 'needs an account')
  for (const [u, h, dob] of [[a, 'ana', '1995-05-05'], [b, 'ben', '1995-05-05'], [teen, 'tee', new Date(Date.now() - 15 * 365.3 * 86400e3).toISOString().slice(0, 10)]]) ok((await u('POST', '/api/signup', { dob, handle: h, name: h.toUpperCase(), password: 'password123' })).s === 200, 'signup ' + h)
  const { id } = (await a('POST', '/api/posts', { body: 'Replaced the brakes on my first car today' })).j, g = (await a('POST', '/api/communities', { name: 'Secret brakes', description: 'private one', topic: 'Cars', visibility: 'private' })).j.id, hid = (await a('POST', '/api/posts', { body: 'brakes notes nobody else should see', communityId: g })).j.id
  ok((await find(b, 'brakes')).includes('post:' + id) && (await find(b, 'braeks')).includes('post:' + id), 'finds a real post, typo or not')
  ok(!(await find(b, 'brakes')).includes('post:' + hid) && (await find(a, 'brakes')).includes('post:' + hid), 'private community posts stay private')
  ok(!(await find(teen, 'brakes')).length && !(await find(teen, 'ana')).length && !(await find(a, 'tee')).length, 'searching never crosses age groups')
  await b('POST', '/api/blocks', { id: 'ana', on: true }); ok(!(await find(b, 'brakes')).includes('post:' + id) && !(await find(b, 'ana')).length && !(await find(a, 'ben')).length, 'blocked people cannot be found, either way')
} catch (e) { failed++; console.log('TEST CRASH', e) }
srv.kill(); console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED'); process.exit(failed ? 1 : 0)

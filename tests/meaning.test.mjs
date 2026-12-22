// hellosame v19 Resonance (server/meaning.js): maths, measured calibration, privacy, age separation, endpoints.
// Uses the real local model (.models/). Test accounts live in a temp database only. Run: node tests/meaning.test.mjs
import { spawn } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import * as M from '../server/meaning.js'

let failed = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) failed++ }
const wait = ms => new Promise(r => setTimeout(r, ms))

// ---------------- pure: the model + maths ----------------
const E = new M.Embedder({ cacheDir: path.resolve('.models') })
const T = {
  bread: 'Also I bake bread on Sundays.', starter: 'My sourdough starter is bubbling away on the counter.',
  striker: 'Sunday league striker, five a side on Wednesdays.', gym: 'Leg day at the gym, then a long run.',
  hum: 'I record the hum of empty train stations at night.', fog: 'Long exposures of foggy streets under orange lamps after midnight.',
  jazz: 'Jazz', chess: 'Chess', music: 'Music', baking: 'Baking', cooking: 'Cooking',
}
const V = Object.fromEntries(Object.keys(T).map((k, i, a) => [k, null]))
const vs = await E.embed(Object.values(T)); Object.keys(T).forEach((k, i) => { V[k] = vs[i] })
const item = (k, w = 1) => ({ key: k, vec: V[k], w, own: true, short: T[k].split(' ').length <= 2 })

const s1 = M.sidesOf([item('bread'), item('starter'), item('striker'), item('gym')])
ok(s1.length === 2 && s1.some(s => s.keys.includes('bread') && s.keys.includes('starter')) && s1.some(s => s.keys.includes('striker') && s.keys.includes('gym')),
  'a person who bakes AND plays football becomes two sides, not one blurred average: ' + s1.map(s => s.keys.join('+')).join(' | '))
ok(Math.abs(s1.reduce((a, s) => a + s.w, 0) - 1) < 1e-6, 'side weights add up to 1')

const sh = (a, b) => M.cal(M.dot(V[a], V[b]), true, true)
ok(sh('jazz', 'chess') < M.PARAMS.shown, `measured short-text calibration: Jazz vs Chess is NOT shown as related (${sh('jazz', 'chess').toFixed(2)})`)
ok(sh('baking', 'cooking') >= M.PARAMS.shown && sh('jazz', 'music') > sh('jazz', 'chess'), `Baking~Cooking shown as related (${sh('baking', 'cooking').toFixed(2)}); Jazz~Music closer than Jazz~Chess`)
ok(M.cal(M.dot(V.baking, V.bread), true, false) >= M.PARAMS.shown, 'an interest matches a sentence that means it, with no shared word ("Baking" ~ "I bake bread")')

const ana = M.sidesOf([item('hum'), item('bread')]), ben = M.sidesOf([item('fog')]), cal = M.sidesOf([item('striker'), item('gym')])
const rb = M.resonance(ana, ben), rc = M.resonance(ana, cal)
ok(rb.score > rc.score, `night field-recordist resonates more with a foggy-night photographer (${rb.score.toFixed(2)}) than with a footballer (${rc.score.toFixed(2)}): zero shared words`)
ok(rb.common > 0 && rb.thread > rb.breadth, 'one strong thread with otherwise different lives is measured ("one thing in common" = thread - breadth)')
const muted = M.sidesOf([item('hum'), item('bread')], { mutes: [M.sidesOf([item('hum')])[0].c] })
ok(muted.find(s => s.keys.includes('hum')).muted && (M.resonance(muted, ben)?.score ?? 0) < rb.score, '"Don\'t match me on this" removes that side from matching')
const ev = M.evidence(rb.at, k => V[k], () => true, k => T[k].split(' ').length <= 2)
ok(ev && ev.mine === 'hum' && ev.theirs === 'fog', 'the explanation is the closest pair of REAL things: their foggy-night photo note <-> your night recordings')
ok(M.evidence(rb.at, k => V[k], () => false) === null, 'nothing of theirs is quoted unless the caller says it may be shown')
E.close()

// ---------------- server ----------------
const PORT = 3209, BASE = 'http://localhost:' + PORT
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hs-mean-'))
const srv = spawn('node', ['server/index.js'], { env: { ...process.env, PORT, KINDRED_DATA: dir, SIGNUP_LIMIT: '100' }, stdio: 'ignore' })
for (let i = 0; i < 60; i++) { try { await fetch(BASE + '/api/health'); break } catch { await wait(100) } }
const C = {}
const api = async (h, m, p, b) => { const r = await fetch(BASE + p, { method: m, headers: { 'content-type': 'application/json', cookie: C[h] || '' }, body: b ? JSON.stringify(b) : undefined }); const sc = r.headers.get('set-cookie'); if (sc) C[h] = sc.split(';')[0]; return { s: r.status, j: await r.json().catch(() => ({})) } }
const mk = async (h, interests, bio, dob = '1992-02-02') => { await api(h, 'POST', '/api/signup', { handle: h, name: h[0].toUpperCase() + h.slice(1), password: 'password123', dob, interests }); if (bio) await api(h, 'PATCH', '/api/me', { name: h[0].toUpperCase() + h.slice(1), bio, interests }) }
const boot = async h => (await api(h, 'GET', '/api/bootstrap')).j
const ready = async h => { for (let i = 0; i < 80; i++) { const b = await boot(h); if (b.meaning && b.meaning.ready && Object.values(b.recs.people).every(r => 'res' in r || !r.why)) return b; await wait(250) } return boot(h) }
const mhash = t => crypto.createHash('sha1').update(M.MODEL + '\u0001' + t).digest('base64url')
const rawDb = () => new DatabaseSync(path.join(dir, 'kindred.db'), { readOnly: true, timeout: 5000 })
try {
  await mk('ana', ['Ambient'], T.hum + ' ' + T.bread)
  await mk('ben', ['Photography'], T.fog)
  await mk('cal', ['Football'], T.striker)
  await mk('dee', ['Knitting'], 'Night trains and empty platforms are my favourite places to sit and listen.', '2010-06-06') // a teen
  const pid = (await api('ben', 'POST', '/api/posts', { body: 'Walked through the empty car park at 3am, nothing but sodium light and fog.' })).j.id
  const secret = 'Meet me at the old pier at nine, bring the blue notebook'
  await api('ana', 'POST', '/api/follow', { id: 'ben', on: true }); await api('ben', 'POST', '/api/follow', { id: 'ana', on: true })
  await api('ana', 'POST', '/api/messages', { to: 'ben', text: secret })
  const pc = (await api('cal', 'POST', '/api/communities', { name: 'Closed circle', description: 'private', topic: 'Football', visibility: 'private' })).j
  const privPost = pc.id ? (await api('cal', 'POST', '/api/posts', { body: 'Private club notes about the empty car park at night and the fog.', communityId: pc.id })).j.id : null
  await wait(1500)
  const b = await ready('ana')
  ok(b.meaning.ready && b.meaning.sides.length >= 2, 'Ana sees her own sides: ' + b.meaning.sides.map(s => s.label).join(' | '))
  const R = b.recs.people
  ok(R.ben.s > R.cal.s, `Ben (foggy night photos, no shared interest) ranks above Cal (football) for Ana: ${R.ben.s} vs ${R.cal.s}`)
  ok(R.ben.why.some(w => w.includes('\u2194') && /your "I record the hum/.test(w)), 'the reason quotes real things on both sides: ' + JSON.stringify(R.ben.why[0]))
  ok(!('dee' in R), 'a teen is never scored for an adult (age separation runs before meaning)')
  const s = JSON.stringify(b)
  ok(!/"vec"|"c":\[|Float32/.test(s), 'no vectors are ever sent to a browser')
  ok(!s.includes('platforms are my favourite'), "the teen's words never reach an adult, not even as an explanation")
  const db = rawDb(), keys = db.prepare('SELECT key, hash FROM meaning').all(); db.close()
  ok(!keys.some(k => k.hash === mhash(secret)), 'private messages are never read (no vector of the message exists)')
  ok(privPost && !keys.some(k => k.key === 'p:' + privPost), 'posts in a private community are never read')
  ok(keys.some(k => k.key === 'p:' + pid), "a public post is read")
  // content -> people
  const near = (await api('cal', 'GET', '/api/meaning/near?kind=post&id=' + pid)).j
  ok(near.ready && near.people.some(p => p.id === 'ana') && !near.people.some(p => p.id === 'ben' || p.id === 'cal' || p.id === 'dee'), '"People into this" on Ben\'s post finds Ana by meaning, never the author, the viewer, or a teen: ' + JSON.stringify(near.people))
  ok((await api('dee', 'GET', '/api/meaning/near?kind=post&id=' + pid)).s === 404, 'a teen cannot even look up an adult post through it')
  ok(privPost && (await api('ana', 'GET', '/api/meaning/near?kind=post&id=' + privPost)).s === 404, 'nor can a non-member reach a private-community post through it')
  // the person can switch a side off
  const night = b.meaning.sides.find(x => /hum|Ambient/.test(x.label + JSON.stringify(x.items)))
  const before = R.ben.s
  await api('ana', 'POST', '/api/me/sides/mute', { i: night.i, on: true }); const b2 = await boot('ana')
  ok(b2.meaning.sides.find(x => x.i === night.i)?.muted && b2.recs.people.ben.s < before, `"Don't match me on this" lowers Ben (${before} -> ${b2.recs.people.ben.s})`)
  await api('ana', 'POST', '/api/me/sides/mute', { i: night.i, on: false }); const b3 = await boot('ana')
  ok(!b3.meaning.sides.some(x => x.muted), 'and "Match me on this again" brings it back')
  // deleting removes the vector
  await api('ben', 'DELETE', '/api/posts/' + pid); await wait(2500)
  const db2 = rawDb(), gone = !db2.prepare('SELECT 1 FROM meaning WHERE key=?').get('p:' + pid); db2.close()
  ok(gone, 'deleting a post deletes what was read from it')
} catch (e) { console.error('TEST CRASH', e); failed++ }
srv.kill(); fs.rmSync(dir, { recursive: true, force: true })
console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED'); process.exit(failed ? 1 : 0)

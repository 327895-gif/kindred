// "Talk about something" (server/talk.js + the queue in server/index.js) and "people like the people you get on with".
// Real local meaning model, temp database only. Run: node tests/talk.test.mjs
import WebSocket from 'ws'
import { spawn } from 'node:child_process'
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'
import * as Talk from '../server/talk.js'
let failed = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) failed++ }
const wait = ms => new Promise(r => setTimeout(r, ms))
const until = async (f, ms = 8000) => { const t = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t > ms) return null; await wait(60) } }
ok(Talk.wordLink('old synths', 'my synth broke') > 0 && Talk.wordLink('I really like this', 'really like that') === 0, 'without the model: shared real words connect, filler words do not')
ok(Talk.accepts({ mode: 'topic' }, { linked: null, waited: 10, widenMs: 100 }) !== true && Talk.accepts({ mode: 'topic' }, { waited: 100, widenMs: 100 }) === true && !Talk.accepts({ mode: 'topic', reading: true }, { linked: {}, waited: 100, widenMs: 100 }), 'a topic search waits for a match, opens up after the wait, and never pairs before the line is read')

const PORT = 3217, BASE = 'http://localhost:' + PORT, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hs-talk-'))
const srv = spawn('node', ['server/index.js'], { env: { ...process.env, PORT, KINDRED_DATA: dir, SIGNUP_LIMIT: '100', RANDOM_COOLDOWN_MS: '1', RANDOM_SWEEP_MS: '200', RANDOM_WIDEN_MS: '2500', REC_TIME_SCALE: '0.005' }, stdio: ['ignore', 'ignore', 'inherit'] })
const C = {}, W = {}
const api = async (h, m, p, b) => { const r = await fetch(BASE + p, { method: m, headers: { 'content-type': 'application/json', cookie: C[h] || '' }, body: b ? JSON.stringify(b) : undefined }); const sc = r.headers.get('set-cookie'); if (sc) C[h] = sc.split(';')[0]; return { s: r.status, j: await r.json().catch(() => ({})) } }
const mk = async (h, bio = '', interests = []) => { const name = h[0].toUpperCase() + h.slice(1); await api(h, 'POST', '/api/signup', { handle: h, name, password: 'password123', dob: '1992-02-02', interests }); if (bio) await api(h, 'PATCH', '/api/me', { name, bio, interests }) }
const sock = h => new Promise((res, rej) => { const w = new WebSocket('ws://localhost:' + PORT + '/ws', { headers: { cookie: C[h] } }), log = []; w.on('message', d => log.push(JSON.parse(d))); w.on('open', () => res(W[h] = { log, send: o => w.send(JSON.stringify(o)) })); w.on('error', rej) })
const got = (h, t) => [...W[h].log].reverse().find(m => m.type === t)
const join = (h, say, o = {}) => { W[h].log.length = 0; W[h].send({ type: 'random-join', mode: 'topic', say, start: 'text', ...o }) }
const boot = async h => (await api(h, 'GET', '/api/bootstrap')).j
try {
  for (let i = 0; i < 100; i++) { try { await fetch(BASE + '/api/health'); break } catch { await wait(100) } }
  await mk('ana'); await mk('ben'); await mk('cal'); await mk('dee', 'I restore old motorbikes in my garage every weekend.')
  for (const h of ['ana', 'ben', 'cal', 'dee']) await sock(h)
  ok(await until(async () => (await boot('ana')).meaning?.ready, 30000), 'the meaning model is ready')

  // meaning, not keywords
  join('cal', 'Arsenal this season'); join('ana', 'first marathon training'); await wait(500)
  ok(got('ana', 'random-waiting') && !got('ana', 'matched') && !got('cal', 'matched'), 'two people on different topics are not paired straight away')
  join('ben', 'long distance running')
  await until(() => got('ana', 'matched'))
  const a = got('ana', 'matched'), b = got('ben', 'matched')
  ok(a?.partner.userId === 'ben' && b?.partner.userId === 'ana' && !got('cal', 'matched'), '"first marathon training" meets "long distance running" (no shared words); the football fan keeps waiting')
  ok(a?.say?.mine === 'first marathon training' && a?.say?.theirs === 'long distance running' && a.why === '' && !a.wide, 'both see both lines, word for word')
  ok(a?.text === true && b?.text === true, 'the chat starts in text')

  // cameras only when both say yes, enforced by the server
  W.ana.send({ type: 'signal', to: a.partner.id, data: { sdp: 'x' } }); W.ana.send({ type: 'call-chat', text: 'hi' }); await until(() => got('ben', 'call-chat'))
  ok(got('ben', 'call-chat')?.text === 'hi' && !got('ben', 'signal'), 'typing works; a video connection (which would reveal an IP address) is refused by the server while in text')
  W.ana.send({ type: 'video-ask' }); await until(() => got('ben', 'video-asked'))
  ok(got('ben', 'video-asked') && !got('ben', 'video-on') && !got('ana', 'video-on'), 'one person asking does not turn anything on')
  W.ben.send({ type: 'video-no' }); await until(() => got('ana', 'video-no'))
  W.ben.log.length = 0; W.ana.send({ type: 'video-ask' }); await wait(200)
  ok(got('ana', 'video-no') && !got('ben', 'video-asked'), '"Not now" is passed on, and asking again straight away does not nag them')
  W.ben.send({ type: 'video-ask' }); await until(() => got('ana', 'video-asked')); W.ana.send({ type: 'video-ask' }); await until(() => got('ana', 'video-on') && got('ben', 'video-on'))
  ok(got('ana', 'video-on') && got('ben', 'video-on') && got('ana', 'video-on').initiator !== got('ben', 'video-on').initiator, 'both said yes: cameras on, exactly one side starts the connection')
  W.ana.send({ type: 'signal', to: a.partner.id, data: { hello: 1 } }); ok(await until(() => got('ben', 'signal')), 'and now the video connection goes through')
  await wait(900) // 180+ s at this time scale
  W.ana.send({ type: 'hangup' }); await until(() => got('ben', 'ended'))

  // something they published answers your line
  W.cal.send({ type: 'random-leave' }); await wait(80)
  join('dee', '', { mode: 'anyone', start: 'video' }); join('ana', 'fixing up vintage motorcycles')
  await until(() => got('ana', 'matched'))
  ok(got('ana', 'matched')?.partner.userId === 'dee' && /their "I restore old motorbikes/.test(got('ana', 'matched').why) && got('ana', 'matched').text, 'your line can match what someone wrote on their profile, and it quotes it; if either person chose text, it starts in text')
  W.ana.send({ type: 'hangup' }); await wait(80)

  // small site: nobody waits for ever, and it says so
  join('cal', 'Arsenal this season'); join('ana', 'black holes'); await wait(700)
  ok(!got('ana', 'matched'), 'no match yet: still looking')
  await until(() => got('ana', 'matched'), 6000)
  ok(got('ana', 'matched')?.wide === true && got('ana', 'matched').why === '', 'after the wait it opens up to anyone, and says it is not a topic match')
  W.ana.send({ type: 'hangup' }); await wait(80)
  join('ana', 'black holes'); W.ana.send({ type: 'random-leave' }); await wait(500); join('ben', 'space and how strange the universe is'); await wait(700)
  ok(!got('ben', 'matched'), 'leaving while your line is being read really takes you out of the queue'); W.ben.send({ type: 'random-leave' })
  ok(!JSON.stringify(await boot('ben')).includes('black holes'), 'what you type here is not stored on your profile')

  // the more you talk to someone, the more people like them you see
  await mk('fay', 'Most evenings I am birdwatching and photographing owls.'); await mk('gus', 'I photograph wild birds and owls near the river.'); await mk('hal', 'Quarterly tax law and corporate accounting news.')
  await sock('fay')
  const rec = async id => (await boot('cal')).recs.people[id]
  await until(async () => { const r = (await boot('fay')).recs.people.gus; return r && r.why.some(w => /\u2194/.test(w)) }, 15000)
  const g0 = await rec('gus'), h0 = await rec('hal')
  W.fay.log.length = 0; W.fay.send({ type: 'random-join', mode: 'anyone', start: 'text' }); join('cal', '', { mode: 'anyone' }); await until(() => got('cal', 'matched')); await wait(1100); W.cal.send({ type: 'hangup' }); await wait(300)
  const g1 = await rec('gus'), h1 = await rec('hal')
  ok(g1.s - g0.s > 0.5 && g1.s - g0.s > 3 * Math.abs(h1.s - h0.s), `after one good chat with Fay (birds), Gus (birds) rises for Cal: ${g0.s} -> ${g1.s}; Hal (tax law) does not: ${h0.s} -> ${h1.s}`)
  ok(g1.why.some(w => /Fay/.test(w)) && !h1.why.some(w => /Fay/.test(w)), 'and it says why: ' + JSON.stringify(g1.why))
  await api('cal', 'PATCH', '/api/me/settings', { learnFromKindred: false })
  const st = (await boot('cal')).settings || {}
  if (st.learnFromKindred === false) ok(!(await rec('gus')).why.some(w => /Fay/.test(w)), 'with "Learn from my activity" off, none of this is used'); else ok(false, 'could not switch learning off in the test')
} catch (e) { console.error('TEST CRASH', e); failed++ }
srv.kill(); fs.rmSync(dir, { recursive: true, force: true })
console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED'); process.exit(failed ? 1 : 0)

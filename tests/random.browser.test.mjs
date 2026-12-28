// Random video chat from Home, with real browsers and fake cameras: your camera is off until you press, "For you" and "Near me" pair the right people.
// Run: PW_PATH=$(npm root -g)/playwright node tests/random.browser.test.mjs
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'
const { chromium } = createRequire(import.meta.url)(process.env.PW_PATH || 'playwright')
let failed = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) failed++ }
const PORT = 3258, B = 'http://localhost:' + PORT, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hs-rand-'))
const srv = spawn('node', ['server/index.js'], { env: { ...process.env, PORT, KINDRED_DATA: dir, MEANING: 'off', IMAGE_CHECK: 'off', SIGNUPS_OPEN: '1', LIVE_ENABLED: '1', SIGNUP_LIMIT: '50', TRUST_OFF: '1' }, stdio: ['ignore', 'ignore', 'inherit'] }); process.on('exit', () => { try { srv.kill('SIGKILL') } catch {} })
for (let i = 0; i < 80; i++) { try { await fetch(B + '/api/health'); break } catch { await new Promise(r => setTimeout(r, 100)) } }
const br = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] }), errs = []
async function person(h, city, share = 'city') {
  const c = await br.newContext({ permissions: ['camera', 'microphone'] }), p = await c.newPage(); p.on('pageerror', e => errs.push(e.message))
  const api = async (m, u, b) => { const r = await c.request.fetch(B + u, { method: m, data: b }); return r.ok() ? r.json() : Promise.reject(new Error(u + ' ' + await r.text())) }
  await api('POST', '/api/signup', { handle: h, name: h.toUpperCase(), password: 'password123', dob: '1990-01-01' }); await api('PATCH', '/api/me', { name: h.toUpperCase(), bio: 'Here most evenings, usually fixing something.', interests: [] })
  await api('PATCH', '/api/me/location', { city, country: 'GB', share }); await api('POST', '/api/me/onboarded', {}); await p.goto(B); await p.waitForFunction(() => window.K?.ready && HSLive.state().connected && document.querySelector('.r3-start')); return { p, api }
}
const start = async (x, mode, cam) => { await x.p.evaluate(() => go('home')); await x.p.click(`[data-r3="meet"][data-v="${mode}"]`); if (cam && !(await x.p.$('#hmSelf'))) { await x.p.click('[data-live="home-cam"]'); await x.p.waitForSelector('#hmSelf') } await x.p.click('.r3-go') }
const inCall = (x, ms = 6000) => x.p.waitForFunction(() => HSLive.state().inCall, null, { timeout: ms }).then(() => true, () => false), who = x => x.p.evaluate(() => document.querySelector('#hsStage, .hs-call')?.textContent || '')
try {
  const a = await person('ana', 'Leeds'), b = await person('ben', 'York'), c = await person('cat', 'Leeds')
  ok(!(await a.p.$('#hmSelf')), 'the camera is off when you arrive')
  await a.p.click('[data-live="home-cam"]'); await a.p.waitForSelector('#hmSelf'); ok(await a.p.waitForFunction(() => document.querySelector('#hmSelf').videoWidth > 0).then(() => true, () => false), 'press it and you see yourself')
  await a.p.evaluate(() => { document.querySelector('#hmSelf').dataset.same = '1'; render() }); ok(await a.p.$('#hmSelf[data-same]'), 'your picture does not blink when Home redraws')
  await a.p.evaluate(() => go('explore')); await a.p.waitForTimeout(150); await a.p.evaluate(() => go('home')); ok(!(await a.p.evaluate(() => HSLive.state().homeCam)) && !(await a.p.$('#hmSelf')), 'leaving Home turns it off')
  // near me: York never meets Leeds
  await a.p.click('[data-live="home-cam"]'); await c.p.click('[data-live="home-cam"]'); await Promise.all([a, c].map(x => x.p.waitForTimeout(700).then(() => x.p.evaluate(() => HSGuard.warm()))))
  await start(b, 'near', true); await start(a, 'near', true); ok(!(await inCall(a, 2500)), '"Near me" does not pair two different towns')
  await start(c, 'near', true); ok(await inCall(c) && await inCall(a), '"Near me" pairs two people who show the same town'); ok(/CAT/.test(await who(a)), 'and it is the right person')
  ok(await a.p.waitForFunction(() => [...document.querySelectorAll('.hs-call video, #hsStage video')].some(v => !v.classList.contains('self') && v.videoWidth > 0), null, { timeout: 12000 }).then(() => true, () => false), 'both cameras were on, so it starts on video')
  ok(await a.p.evaluate(async () => { let worst = 0, last = performance.now(); for (let i = 0; i < 60; i++) { await new Promise(r => setTimeout(r, 50)); const n = performance.now(); worst = Math.max(worst, n - last); last = n } window.worst = worst; return worst < 3000 }), `the call does not freeze while the safety check runs (longest pause ${Math.round(await a.p.evaluate(() => window.worst))} ms)`)
  // for you
  for (const x of [a, b, c]) await x.p.close() // the camera check is heavy: only the people still needed stay open
  const d = await person('dan', 'Hull'), e = await person('eve', 'Bath'), f = await person('fin', 'Ely')
  const post = (await e.api('POST', '/api/posts', { title: 'vorble quint', body: 'vorble quint again' })).id, p2 = (await e.api('POST', '/api/posts', { title: 'vorble quint two', body: 'vorble quint more' })).id; await d.api('POST', `/api/posts/${post}/save`, { on: true }); await d.api('POST', '/api/follow', { id: 'eve', on: true })
  await start(d, 'foryou', true); await start(e, 'foryou', true); ok(await inCall(d, 45000) && /EVE/.test(await who(d)), '"For you" connects two people who are both looking')
  // no camera: Start still works and asks how you want to begin
  await f.p.evaluate(() => go('explore')); await f.p.waitForTimeout(150); await f.p.evaluate(() => go('home')); await f.p.click('.r3-go'); await f.p.waitForSelector('#hsRandom'); ok(!(await f.p.evaluate(() => HSLive.state().random.waiting)), 'with the camera off, Start asks how you want to begin instead of switching it on')
  ok(!errs.length, 'no page errors' + (errs[0] ? ': ' + errs[0] : ''))
} catch (x) { console.error('TEST CRASH', x.message.slice(0, 600)); failed++ }
await br.close(); console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED'); process.exit(failed ? 1 : 0)

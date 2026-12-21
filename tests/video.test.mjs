// KINDRED real-browser video test (Chromium with a fake camera/mic): real 1:1 call and a 3-person room. Run: node tests/video.test.mjs
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)(process.env.PW_PATH || 'playwright')
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
const PORT = 3203, BASE = 'http://localhost:' + PORT
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kindred-vid-'))
const srv = spawn('node', ['server/index.js'], { env: { ...process.env, PORT, KINDRED_DATA: dir }, stdio: 'ignore' })
const wait = ms => new Promise(r => setTimeout(r, ms))
let failed = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) failed++ }
for (let i = 0; i < 40; i++) { try { await fetch(BASE + '/api/health'); break } catch { await wait(100) } }
const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] })
async function person(handle, name) {
  const ctx = await browser.newContext({ permissions: ['camera', 'microphone'] }), page = await ctx.newPage()
  const errs = []; page.on('pageerror', e => errs.push(e.message))
  await page.goto(BASE); await page.waitForSelector('#authBox')
  await page.click('[data-k="auth-mode"]'); await page.fill('#authBox [name=handle]', handle); await page.fill('#authBox [name=name]', name); await page.fill('#authBox [name=password]', 'password123')
  await page.click('#authBox button.primary'); await page.waitForSelector('#authWrap', { state: 'detached' })
  return { page, errs }
}
const flowing = (page, sel) => page.evaluate(s => { const v = document.querySelector(s); return !!v && v.videoWidth > 0 && !v.paused }, sel)
try {
  const A = await person('amy', 'Amy'), B = await person('bob', 'Bob'), C = await person('cat', 'Cat')
  // --- 1:1 ---
  await A.page.click('[data-live="toggle"]'); await B.page.waitForSelector('text=Live now')
  ok(await B.page.locator('.person-card', { hasText: 'Amy' }).count() === 1, 'Bob sees Amy under Live now after she goes live')
  await B.page.click('[data-live="meet"]')
  await A.page.waitForSelector('#liveIncoming'); ok(true, 'Amy gets an Accept/Decline prompt')
  await A.page.click('[data-live="accept"]')
  await A.page.waitForSelector('#remoteVideo'); await B.page.waitForSelector('#remoteVideo')
  let tries = 0; while (tries++ < 60 && !(await flowing(A.page, '#remoteVideo') && await flowing(B.page, '#remoteVideo'))) await wait(250)
  ok(await flowing(A.page, '#remoteVideo'), 'Amy is receiving Bob\u2019s live video (real WebRTC)')
  ok(await flowing(B.page, '#remoteVideo'), 'Bob is receiving Amy\u2019s live video (real WebRTC)')
  ok(await C.page.locator('.person-card').count() === 0, 'a third person cannot see or join a call in progress')
  await B.page.click('[data-live="hangup"]'); await A.page.waitForSelector('#liveOverlay', { state: 'detached' }); ok(true, 'hanging up ends the call for both people')
  // --- group room (capacity 3) ---
  const room = await A.page.evaluate(async () => (await K.api('POST', '/api/rooms', { name: 'Trio', type: 'small', capacity: 3 })).id)
  for (const P of [A, B, C]) await P.page.evaluate(id => liveJoinRoom(id), room)
  await A.page.waitForSelector('#roomTiles'); await wait(500)
  let n = 0; while (n++ < 60 && !(await Promise.all([A, B, C].map(P => P.page.evaluate(() => [...document.querySelectorAll('#roomTiles .tile video')].filter(v => v.videoWidth > 0).length)))).every(c => c === 3)) await wait(250)
  const counts = await Promise.all([A, B, C].map(P => P.page.evaluate(() => [...document.querySelectorAll('#roomTiles .tile video')].filter(v => v.videoWidth > 0).length)))
  ok(counts.every(c => c === 3), 'all three people see three live video tiles in the room (counts: ' + counts.join(',') + ')')
  ok((await A.page.textContent('#roomWho')).includes('3 / 3'), 'room shows participants/capacity as 3 / 3')
  const D = await person('dan', 'Dan'); await D.page.evaluate(id => liveJoinRoom(id), room); await wait(800)
  ok(await D.page.locator('#roomTiles').count() === 0, 'a 4th person is refused because the host-set capacity is full')
  await C.page.click('[data-live="room-leave"]'); await wait(500)
  ok((await A.page.textContent('#roomWho')).includes('2 / 3'), 'when someone leaves, the count drops to 2 / 3')
  ok([A, B, C, D].every(P => P.errs.length === 0), 'no script errors in any real browser' + ([A, B, C, D].flatMap(P => P.errs).slice(0, 2).join(' | ')))
} catch (e) { console.error('TEST CRASH', e); failed++ }
await browser.close(); srv.kill(); fs.rmSync(dir, { recursive: true, force: true })
console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED'); process.exit(failed ? 1 : 0)

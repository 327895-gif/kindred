// "Talk to someone" by topic, in real Chromium: type a line, meet someone on it, start in text, cameras only when both say yes.
// Run: PW_PATH=$(npm root -g)/playwright node tests/talk.browser.test.mjs [folder for screenshots]
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)(process.env.PW_PATH || 'playwright')
import { spawn } from 'node:child_process'
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'
const PORT = 3218, BASE = 'http://localhost:' + PORT, SHOTS = process.argv[2]
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hs-talkb-'))
const srv = spawn('node', ['server/index.js'], { env: { ...process.env, PORT, KINDRED_DATA: dir, RANDOM_COOLDOWN_MS: '1' }, stdio: 'ignore' })
const live = (page, what) => page.evaluate(w => { const b = document.createElement('button'); b.dataset.live = w; document.body.append(b); b.click(); b.remove() }, what) // Home has no live buttons (Stage 2), so press one directly
const wait = ms => new Promise(r => setTimeout(r, ms))
let failed = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) failed++ }
for (let i = 0; i < 100; i++) { try { await fetch(BASE + '/api/health'); break } catch { await wait(100) } }
const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] })
const snap = async (P, n) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await P.page.screenshot({ path: path.join(SHOTS, n + '.png') }) } }
async function person(h, name, view, scheme) {
  const ctx = await browser.newContext({ permissions: ['camera', 'microphone'], viewport: view, colorScheme: scheme }), page = await ctx.newPage(), errs = []
  page.on('pageerror', e => errs.push(e.message)); page.setDefaultTimeout(15000)
  await page.addInitScript(() => { const g = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); window.__cam = 0; navigator.mediaDevices.getUserMedia = c => { window.__cam++; return g(c) } })
  await page.goto(BASE); await page.evaluate(async ([h, name]) => { const j = (m, u, b) => fetch(u, { method: m, headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }); await j('POST', '/api/signup', { handle: h, name, password: 'password123', dob: '1992-02-02', interests: [] }); await j('PATCH', '/api/me', { name, bio: 'Hello from ' + name + '.', interests: [] }) }, [h, name])
  await page.reload(); await page.waitForFunction(() => window.HSLive && HSLive.state().connected)
  await page.evaluate(() => document.querySelector('#hsOnboard') && document.querySelector('[data-hs2="ob-skip"]')?.click()); await page.evaluate(() => go('home'))
  return { page, errs }
}
const txt = (P, s) => P.page.textContent(s)
const wide = P => P.page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
const flowing = P => P.page.waitForFunction(() => { const v = document.querySelector('#remoteVideo'); return !!v && v.videoWidth > 0 && !v.paused }, null, { timeout: 30000 }).then(() => true, () => false)
try {
  const [A, B] = await Promise.all([person('amy', 'Amy', { width: 1280, height: 860 }, 'dark'), person('ben', 'Ben', { width: 390, height: 844 }, 'light')])
  await A.page.waitForFunction(async () => (await (await fetch('/api/bootstrap')).json()).meaning.ready, null, { timeout: 40000, polling: 500 })
  for (const P of [A, B]) { if (await P.page.$('#hsOnboard')) await P.page.evaluate(() => document.querySelector('#hsOnboard').remove()); await live(P.page, 'random'); await P.page.waitForSelector('#hsSay') }
  ok(await A.page.evaluate(() => __cam === 0 && !document.querySelector('#hsPreview')), 'opening Talk to someone does not ask for the camera')
  await A.page.fill('#hsSay', 'recording train stations at night'); await B.page.fill('#hsSay', 'field recordings and strange ambient sounds')
  await B.page.click('input[name=hsRandStart][value=video]'); await B.page.waitForSelector('#hsPreview')
  ok(await B.page.inputValue('#hsSay') === 'field recordings and strange ambient sounds', 'switching to video keeps what you typed')
  await B.page.click('input[name=hsRandStart][value=text]'); await B.page.waitForSelector('#hsPreview', { state: 'detached' })
  ok(await wide(A) <= 0 && await wide(B) <= 0, 'no sideways scroll on desktop or phone')
  await snap(A, '1-start-desktop-dark'); await snap(B, '1-start-phone-light')
  await A.page.click('[data-live="random-go"]'); await A.page.waitForSelector('.hs-rand-wait')
  await A.page.click('[data-live="say-keep"]'); await A.page.waitForSelector('[data-live="say-keep"]', { state: 'detached' })
  ok(await A.page.evaluate(async () => (await (await fetch('/api/bootstrap')).json()).profile.bio) === 'Hello from Amy. recording train stations at night', '"Add this to my profile" adds the line to your bio, only when you press it')
  await snap(A, '2-looking')
  await B.page.click('[data-live="random-go"]'); await Promise.all([A, B].map(P => P.page.waitForSelector('.hs-textcall #hsChatInput')))
  ok((await txt(A, '.hs-opener')).includes('field recordings and strange ambient sounds') && (await txt(B, '.hs-opener')).includes('recording train stations at night'), 'both see what the other wants to talk about, first thing')
  ok(await A.page.evaluate(() => __cam === 0), 'no camera was used to get here')
  await A.page.fill('#hsChatInput', 'half a thought'); await B.page.fill('#hsChatInput', 'Which station is the best one?'); await B.page.press('#hsChatInput', 'Enter')
  await A.page.waitForSelector('.hs-msg:has-text("Which station")')
  ok(await A.page.inputValue('#hsChatInput') === 'half a thought', 'a message arriving does not wipe what you are typing')
  await A.page.press('#hsChatInput', 'Enter'); await B.page.waitForSelector('.hs-msg:has-text("half a thought")')
  await A.page.click('[data-live="video-ask"]'); await B.page.waitForSelector('#hsBanner [data-live="video-ask"]')
  ok(await B.page.evaluate(() => !document.querySelector('#remoteVideo').srcObject) && await wide(B) <= 0, 'Amy asks for cameras: Ben is asked, and sees nothing of her yet')
  await snap(A, '3-text-asked-desktop'); await snap(B, '3-text-asked-phone')
  await B.page.click('#hsBanner [data-live="video-no"]'); await A.page.waitForSelector('.hs-ctrl[data-live="video-ask"]:not([disabled])')
  ok(await A.page.evaluate(() => !document.querySelector('#localVideo').srcObject?.active), 'Ben says not now: Amy\u2019s camera is switched off again')
  await B.page.click('.hs-ctrl[data-live="video-ask"]'); await A.page.waitForSelector('#hsBanner [data-live="video-ask"]'); await A.page.click('#hsBanner [data-live="video-ask"]')
  ok((await Promise.all([flowing(A), flowing(B)])).every(Boolean), 'later both say yes: real video both ways, in the same conversation')
  ok(await A.page.evaluate(() => document.querySelector('#hsChat').textContent.includes('Which station')), 'the messages are still there')
  await wait(1800); await snap(A, '4-video-desktop'); await snap(B, '4-video-phone')
  await A.page.click('[data-live="next"]'); await B.page.waitForSelector('#hsRandom .hs-note')
  ok(await B.page.inputValue('#hsSay') === 'field recordings and strange ambient sounds' && await B.page.evaluate(() => !document.querySelector('#hsPreview')), 'when they move on, your line is kept and your camera is off again')
  await A.page.click('[data-live="random-cancel"]'); await A.page.click('[data-live="random-close"]'); await B.page.click('[data-live="random-close"]')
  await snap(A, '5-home')
  ok(!A.errs.length && !B.errs.length, 'no script errors ' + [...A.errs, ...B.errs].slice(0, 2).join(' | '))
} catch (e) { console.error('TEST CRASH', e.message); failed++; }
await browser.close(); srv.kill(); fs.rmSync(dir, { recursive: true, force: true })
console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED'); process.exit(failed ? 1 : 0)

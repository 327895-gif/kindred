// v20 camera guard in REAL browsers (Chromium, fake camera). docs/SAFETY_DESIGN.md
// The real model (NSFWJS) can't be shown real nudity in a test, so a stand-in model is injected: the test decides when a
// frame "looks explicit". Everything else is the real thing: real call, real guard code, real server.
// (tests/guard-model check at the end runs the REAL model on a harmless frame to prove it loads from our own server.)
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)(process.env.PW_PATH || 'playwright')
import { spawn } from 'node:child_process'
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'
const PORT = 3216, BASE = 'http://localhost:' + PORT
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hs-guard-'))
const srv = spawn('node', ['server/index.js'], { env: { ...process.env, PORT, KINDRED_DATA: dir, KINDRED_ADMINS: 'amy', MEANING: 'off' }, stdio: 'ignore' })
process.on('exit', () => { try { srv.kill() } catch {} fs.rmSync(dir, { recursive: true, force: true }) })
const live = (page, what) => page.evaluate(w => { const b = document.createElement('button'); b.dataset.live = w; document.body.append(b); b.click(); b.remove() }, what) // Home has no live buttons (Stage 2), so press one directly
const wait = ms => new Promise(r => setTimeout(r, ms))
const SHOTS = process.env.GUARD_SHOTS; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true }) // optional: screenshots of each safety screen
const snap = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png') }) }
let failed = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) failed++ }
for (let i = 0; i < 60; i++) { try { await fetch(BASE + '/api/health'); break } catch { await wait(100) } }
const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] })
// stand-in model: window.__fake = { in: bool, out: bool } decides per video (own camera = #hsRaw, the real camera: checking #localVideo instead would miss what a look covers, and must fail here)
const STUB = () => { window.__fake = { in: false, out: false }; window.nsfwjs = { load: async () => ({ classify: async c => { const own = c.__own; const bad = own ? window.__fake.out : window.__fake.in; return [{ className: 'Porn', probability: bad ? 0.97 : 0.01 }, { className: 'Neutral', probability: bad ? 0.03 : 0.99 }] } }) }
  const d = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, o) { const g = d.call(this, t, o); if (g && !g.__w) { const di = g.drawImage; g.drawImage = function (v, ...a) { this.canvas.__own = !!(v && v.id === 'hsRaw'); return di.call(this, v, ...a) }; g.__w = 1 } return g } }
async function person(handle, name) {
  const ctx = await browser.newContext({ permissions: ['camera', 'microphone'] }), page = await ctx.newPage()
  await page.addInitScript(STUB)
  const errs = []; page.on('pageerror', e => errs.push(e.message))
  await page.goto(BASE); await page.waitForSelector('#authBox')
  await page.click('[data-k="auth-mode"][data-mode="signup"]'); await page.fill('#authBox [name=handle]', handle); await page.fill('#authBox [name=dob]', '1995-05-05'); await page.fill('#authBox [name=name]', name); await page.fill('#authBox [name=password]', 'password123')
  await page.click('#authBox button.primary'); await page.waitForSelector('#authWrap', { state: 'detached' })
  await page.evaluate(() => hsOnboard()); await page.waitForSelector('#hsOnboard'); await page.fill('#obAdd', 'Field recording'); await page.press('#obAdd', 'Enter'); await page.click('[data-hs2="ob-next"]')
  await page.selectOption('#obCountry', 'GB'); await page.fill('#obCity', 'Leeds'); await page.click('[data-hs2="ob-next"]'); await page.click('[data-hs2="ob-next"]'); await page.waitForSelector('#hsOnboard', { state: 'detached' })
  return { page, errs }
}
const flowing = (page, sel) => page.evaluate(s => { const v = document.querySelector(s); return !!v && v.videoWidth > 0 && !v.paused }, sel)
async function match(A, B) {
  for (const P of [A, B]) { if (await P.page.$('[data-hs2="af-close"]')) await P.page.click('[data-hs2="af-close"]'); await P.page.evaluate(() => go('home')); await live(P.page, 'random'); await P.page.click('input[name=hsRandStart][value=video]'); await P.page.waitForSelector('#hsRandom #hsPreview'); await P.page.waitForFunction(() => document.querySelector('#hsPreview')?.videoWidth > 0, null, { timeout: 15000 }); await P.page.click('[data-live="random-go"]') }
  // wait until BOTH see each other's live video (the call UI is drawn as soon as they're matched)
  let t = 0; while (t++ < 200 && !((await flowing(A.page, '#remoteVideo')) && (await flowing(B.page, '#remoteVideo')))) await wait(200)
}
try {
  { // somebody who types slowly: nothing in the background may wipe the sign-up form (it did until v22: /api/ice 401)
    const c = await browser.newContext(), p = await c.newPage(), early = []; p.on('request', r => { if (r.url().includes('/api/ice')) early.push(1) })
    await p.goto(BASE); await p.waitForSelector('#authBox'); await p.click('[data-k="auth-mode"][data-mode="signup"]'); await p.fill('#authBox [name=handle]', 'slowtypist'); await wait(3000)
    ok(!early.length && await p.inputValue('#authBox [name=handle]') === 'slowtypist' && await p.locator('#authBox [name=dob]').count() === 1, 'a half-typed sign-up is still there after a few seconds'); await c.close()
  }
  const A = await person('amy', 'Amy'), B = await person('bob', 'Bob')
  await match(A, B)
  ok(await flowing(A.page, '#remoteVideo'), 'a random call connects with the guard running')
  if (!(await flowing(A.page, '#remoteVideo'))) { for (const P of [A, B]) console.log('DIAG', JSON.stringify(await P.page.evaluate(() => ({ live: HSLive.state(), overlay: !!document.getElementById('liveOverlay'), random: document.getElementById('hsRandom')?.textContent.slice(0, 160), toast: document.getElementById('toast')?.textContent })))); throw new Error('random call did not connect; see DIAG lines') }
  const blurredAtStart = await B.page.evaluate(() => document.getElementById('hsStage').classList.contains('hs-blur-start'))
  ok(await A.page.waitForFunction(() => !document.getElementById('hsStage').classList.contains('hs-blur-start'), null, { timeout: 8000 }).then(() => true, () => false), 'random calls open blurred and clear once the first check says the video is fine' + (blurredAtStart ? '' : ' (start blur already cleared when checked)'))
  // what you SEE looks explicit -> blurred for you, offered Report / Leave / Show anyway; the server only gets a flag
  await A.page.evaluate(() => { window.__fake.in = true })
  ok(await A.page.waitForSelector('#hsGuardMsg', { timeout: 8000 }).then(() => true, () => false) && await A.page.evaluate(() => document.getElementById('hsStage').classList.contains('hs-guard-blur')), 'an explicit frame from the other person is blurred on your screen, with Report and leave / Leave / Show anyway')
  await snap(A.page, 'g1-incoming-blurred')
  ok(/nothing was recorded or sent/.test(await A.page.textContent('#hsGuardMsg')), '...and it says only your device checked it')
  await A.page.click('[data-live="guard-show"]')
  ok(await A.page.evaluate(() => !document.getElementById('hsStage').classList.contains('hs-guard-blur')), '"Show anyway" is your choice and unblurs it')
  await A.page.evaluate(() => { window.__fake.in = false })
  // YOUR camera looks explicit -> paused before the other person sees more
  await B.page.evaluate(() => { window.__fake.out = true })
  ok(await B.page.waitForSelector('#hsGuardSelf', { timeout: 10000 }).then(() => true, () => false), 'when your own camera looks explicit, it is paused, with a clear message')
  ok(await B.page.evaluate(() => { const v = document.getElementById('localVideo'); const t = v && v.srcObject && v.srcObject.getVideoTracks()[0]; return !!t && t.enabled === false }), 'your camera track is really switched off (not just hidden)')
  await snap(B.page, 'g2-own-camera-paused')
  await B.page.evaluate(() => { window.__fake.out = false })
  await B.page.click('[data-live="guard-resume"]')
  ok(await B.page.evaluate(() => !document.getElementById('hsGuardSelf')), 'you can turn your camera back on (a false alarm costs you one tap)')
  // in-call report: evidence from YOUR screen + chat, the call ends, they're blocked
  await A.page.fill('#liveOverlay textarea, #liveOverlay input[name=text], #hsCallChat input', 'hello').catch(() => {})
  await A.page.click('[data-live="call-report"]'); await A.page.waitForSelector('#hsCReport')
  ok(/blocked for you straight away/.test(await A.page.textContent('#hsCReport')), 'reporting from a call explains what happens (call ends, they are blocked)')
  await snap(A.page, 'g3-in-call-report')
  await A.page.check('#hsCReport input[value=sexual]'); await A.page.fill('#hsCRDetails', 'test report')
  await A.page.click('[data-live="creport-send"]')
  ok(await A.page.waitForSelector('#liveOverlay', { state: 'detached', timeout: 8000 }).then(() => true, () => false), 'sending the report ends the call')
  const q = await A.page.evaluate(() => K.api('GET', '/api/admin/reports'))
  const r = q.reports.find(x => x.targetId === 'bob')
  ok(r && r.reason === 'sexual' && /\/api\/admin\/evidence\/ev-/.test(r.evidence.frameUrl) && r.evidence.inCall, 'the moderator gets the report with a still from the reporter\u2019s screen')
  if (SHOTS) { if (await A.page.$('[data-hs2="af-close"]')) await A.page.click('[data-hs2="af-close"]'); await A.page.evaluate(() => go('admin')); await wait(1200); await snap(A.page, 'g4-moderation-evidence'); await A.page.evaluate(() => go('settings-account')); await wait(1000); await A.page.evaluate(() => document.getElementById('hsTrust')?.scrollIntoView()); await snap(A.page, 'g5-email-and-safety') }
  const img = await A.page.evaluate(async u => { const x = await fetch(u); return x.status + ' ' + x.headers.get('content-type') }, r.evidence.frameUrl)
  ok(/^200 image\/jpeg/.test(img), 'the evidence still is a real JPEG frame of the call: ' + img)
  ok(await A.page.evaluate(() => state.blocked.some(b => b.id === 'bob' || b === 'bob')), 'the reported person is blocked for the reporter')
  // v20 light/dark: follows the device, a manual choice sticks (this device only), camera screens stay dark
  {
    const ctx = await browser.newContext({ colorScheme: 'light' }), pg = await ctx.newPage(); await pg.goto(BASE); await pg.waitForSelector('#authBox')
    ok(await pg.evaluate(() => document.documentElement.dataset.theme) === 'light', 'a device set to light mode gets the light theme from the first paint (sign-in screen included)')
    const bg = await pg.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)
    await pg.emulateMedia({ colorScheme: 'dark' }); await wait(800)
    ok(await pg.evaluate(() => document.documentElement.dataset.theme) === 'dark' && bg !== await pg.evaluate(() => getComputedStyle(document.documentElement).backgroundColor), '"Match my device" follows the device live when it switches to dark')
    await ctx.close()
  }
  if (await A.page.$('[data-hs2="af-close"]')) await A.page.click('[data-hs2="af-close"]')
  await A.page.evaluate(() => go('settings-appearance')); await A.page.waitForSelector('#hsTheme')
  await A.page.emulateMedia({ colorScheme: 'dark' }); await wait(300)
  ok(await A.page.evaluate(() => document.documentElement.dataset.theme) === 'dark', '(this device is set to dark)')
  await A.page.click('[data-hstheme="light"]')
  ok(await A.page.evaluate(() => document.documentElement.dataset.theme) === 'light', 'Settings > Appearance: choosing Light switches straight away')
  await A.page.reload(); await A.page.waitForSelector('#view'); await wait(300)
  ok(await A.page.evaluate(() => document.documentElement.dataset.theme) === 'light' && await A.page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor) === 'rgb(255, 255, 255)', '...and it is still light after a reload')
  if (await A.page.$('[data-hs2="af-close"]')) await A.page.click('[data-hs2="af-close"]')
  await A.page.evaluate(() => go('settings-appearance')); await A.page.waitForSelector('#hsTheme')
  await snap(A.page, 'g6-appearance-light')
  ok(await A.page.evaluate(() => document.querySelector('[data-hstheme="light"]').getAttribute('aria-pressed')) === 'true', 'the chosen option shows as selected')
  await A.page.click('[data-hstheme="system"]')
  ok(await A.page.evaluate(() => localStorage.getItem('hs-theme')) === null, '"Match my device" stores nothing')
  // the REAL model: loads only from our server, and leaves a normal camera alone
  const ctx = await browser.newContext({ permissions: ['camera'] }), pg = await ctx.newPage(), outside = []
  pg.on('request', q => { if (!q.url().startsWith(BASE)) outside.push(q.url()) })
  await pg.goto(BASE + '/api/health')
  const real = await pg.evaluate(async () => { await new Promise((res, rej) => { const s = document.createElement('script'); s.src = '/guard.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s) })
    const v = document.createElement('video'); v.muted = true; v.srcObject = await navigator.mediaDevices.getUserMedia({ video: true }); await v.play()
    return await new Promise(res => { const stop = HSGuard.watch(v, { dir: 'out', onFirst: safe => { stop(); res(safe) } }); setTimeout(() => res('timeout'), 60000) }) })
  ok(real === true, 'the real model loads and treats a normal (test-pattern) camera as fine: ' + real)
  ok(outside.length === 0, 'no request leaves our own server (no CDN sees anyone\u2019s camera): ' + outside.join(','))
  ok(!A.errs.length && !B.errs.length, 'no script errors: ' + [...A.errs, ...B.errs].join(' | '))
} catch (e) { console.log('TEST CRASH', e.stack); failed++ }
await browser.close()
console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED')
process.exit(failed ? 1 : 0)

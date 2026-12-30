// Recording a hello clip in a real browser with a fake camera, and how others see it. Run: PW_PATH=$(npm root -g)/playwright node tests/hello.browser.test.mjs [screenshot dir]
import { createRequire } from 'node:module'
import { spawn } from 'node:child_process'
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'
const { chromium } = createRequire(import.meta.url)(process.env.PW_PATH || 'playwright'), OUT = process.argv[2] || ''; if (OUT) fs.mkdirSync(OUT, { recursive: true })
let failed = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) failed++ }
const PORT = 3264, BASE = 'http://localhost:' + PORT, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hs-hellob-')), wait = ms => new Promise(r => setTimeout(r, ms))
const srv = spawn('node', ['server/index.js'], { env: { ...process.env, PORT, KINDRED_DATA: dir, MEANING: 'off', SIGNUP_LIMIT: '50', SIGNUPS_OPEN: '1', LIVE_ENABLED: '1' }, stdio: 'ignore' }); process.on('exit', () => { try { srv.kill('SIGKILL') } catch {} })
for (let i = 0; i < 80; i++) { try { await fetch(BASE + '/api/health'); break } catch { await wait(100) } }
const b = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] }), errs = []
async function person(h, name, bio) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark', permissions: ['camera'] }); await ctx.request.post(BASE + '/api/signup', { data: { handle: h, name, password: 'password123', dob: '1995-05-05' } }); await ctx.request.post(BASE + '/api/me/onboarded', { data: {} })
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(h + ': ' + e.message)); p.on('console', m => m.type() === 'error' && errs.push(h + ': ' + m.text())); await p.goto(BASE); await p.waitForFunction(() => window.K && K.ready); p.api = (m, u, d) => p.evaluate(([m, u, d]) => K.api(m, u, d), [m, u, d]); await p.api('PATCH', '/api/me', { name, bio, interests: [] }); return p
}
const shot = async (p, n) => { if (OUT) { await wait(500); await p.screenshot({ path: path.join(OUT, n + '.png') }) } }, home = p => p.evaluate(async () => { await K.refresh(false); go('home') })
try {
  const A = await person('mira', 'Mira Okafor', 'I shoot 35mm on long walks.'), B = await person('theo', 'Theo Lindqvist', 'Closed arcades and their carpets.')
  await home(A); await A.waitForSelector('.hc-blank'); await shot(A, '1-home-before')
  await A.click('.hc-blank [data-hello=open]'); await A.waitForSelector('[data-hello=record]'); await shot(A, '2-ready')
  await A.click('[data-hello=record]'); await B.api('PATCH', '/api/me', { name: 'Theo Lindqvist', bio: 'Closed arcades, and their carpets.', interests: [] }) // the page redraws during the recording
  await A.waitForSelector('[data-hello=use]', { timeout: 30000 }); ok(await A.evaluate(() => { const c = document.querySelector('.hc canvas'); return !c.hidden && c.getContext('2d').getImageData(320, 200, 1, 1).data[3] === 255 }), 'records, and plays back what people will see'); await shot(A, '3-playback')
  await A.click('[data-hello=use]'); await A.waitForSelector('.hc', { state: 'detached', timeout: 30000 }); await A.waitForFunction(() => /Being checked/.test(document.querySelector('.hc-blank')?.innerText)); ok(true, 'the box closes at once and your tile says it is being checked'); await shot(A, '3b-checking'); await A.waitForSelector('.hm-home [data-hello=open]', { timeout: 180000 }); ok(await A.locator('.hm-home [data-hello=open]').innerText() === 'Redo', 'after the real check, your own tile shows it'); await shot(A, '4-home-own')
  await home(B); const tile = B.locator('.r3-tile', { hasText: 'Mira' }); ok(await tile.locator('.hm-on').innerText() === 'Clip' && !/Live/.test(await tile.innerText()), 'others see it on Home, labelled Clip and never Live')
  ok(await tile.locator('img').evaluate(async i => { await i.decode(); return i.naturalWidth === 640 && i.currentSrc.endsWith('.webp') }), 'and it really loads'); await shot(B, '5-home-other')
  await B.emulateMedia({ reducedMotion: 'reduce' }); await B.waitForFunction(() => document.querySelector('.hm-person[data-person=mira] img').currentSrc.endsWith('.jpg')); ok(true, 'someone who asked for less motion gets the still'); await B.emulateMedia({ reducedMotion: 'no-preference' })
  await B.click('.hm-person[data-person=mira]'); await B.waitForSelector('.hc-mine'); ok(await B.locator('.hc-mine [data-hello]').count() === 0, 'it is on the person’s page, without the owner’s buttons'); await shot(B, '6-profile')
  await home(B); await tile.locator('[data-action=message-person]').click(); await B.waitForFunction(() => route === 'messages' && messageTarget === 'mira'); ok(true, 'Say hi opens a message to them')
  await A.evaluate(() => { window.__cams = []; const g = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); navigator.mediaDevices.getUserMedia = async c => { const s = await g(c); __cams.push(s); return s } }); await A.click('.hm-home [data-hello=open]'); await A.waitForSelector('[data-hello=record]'); await A.click('[data-hello=record]'); await A.keyboard.press('Escape'); await A.waitForSelector('.hc', { state: 'detached' }); ok(await A.evaluate(() => __cams.length === 1 && __cams[0].getTracks().every(t => t.readyState === 'ended' && t.kind === 'video')), 'closing in the middle switches the camera off, and the microphone was never asked for')
  await A.setViewportSize({ width: 390, height: 844 }); await A.click('.hm-home [data-hello=open]'); await A.waitForSelector('[data-hello=record]'); ok(await A.evaluate(() => { const r = document.querySelector('.hc').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && document.documentElement.scrollWidth <= innerWidth + 1 }), 'fits a phone'); await shot(A, '7-phone'); await A.click('[data-hello=close]')
  await A.evaluate(() => go('profile')); await A.click('[data-hello=remove]'); await A.waitForSelector('.hc-mine', { state: 'detached' }); await home(B); ok(await B.locator('.r3-tile', { hasText: 'Mira' }).locator('.hm-on').count() === 0, 'taken down is taken down for everyone')
  ok(!errs.length, 'no errors in any browser ' + errs.join(' | '))
} catch (e) { console.error(e, errs); failed++ }
await b.close(); srv.kill('SIGKILL'); fs.rmSync(dir, { recursive: true, force: true }); console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED'); process.exit(failed ? 1 : 0)

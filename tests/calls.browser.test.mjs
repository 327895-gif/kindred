// The table and looks inside a call, with two real browsers and fake cameras. Run: PW_PATH=$(npm root -g)/playwright node tests/calls.browser.test.mjs [table|looks|all] [screenshot dir]
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'
const { chromium } = createRequire(import.meta.url)(process.env.PW_PATH || 'playwright')
const OUT = process.argv[3] || '', PART = process.argv[2] || 'all', TABLE = PART !== 'looks', LOOKS = PART !== 'table'; if (OUT) fs.mkdirSync(OUT, { recursive: true }); let failed = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) failed++ }
const PORT = 3259, B = 'http://localhost:' + PORT, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hs-calls-'))
const srv = spawn('node', ['server/index.js'], { env: { ...process.env, PORT, KINDRED_DATA: dir, MEANING: 'off', IMAGE_CHECK: 'off', SIGNUPS_OPEN: '1', LIVE_ENABLED: '1', SIGNUP_LIMIT: '50', TRUST_OFF: '1' }, stdio: ['ignore', 'ignore', 'inherit'] }); process.on('exit', () => { try { srv.kill('SIGKILL') } catch {} })
for (let i = 0; i < 80; i++) { try { await fetch(B + '/api/health'); break } catch { await new Promise(r => setTimeout(r, 100)) } }
const br = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] }), errs = []
async function person(h, city, share = 'city') {
  const c = await br.newContext({ permissions: ['camera', 'microphone'], viewport: { width: 1440, height: 900 } }), p = await c.newPage(); p.on('pageerror', e => errs.push(e.message))
  const api = async (m, u, b) => { const r = await c.request.fetch(B + u, { method: m, data: b }); return r.ok() ? r.json() : Promise.reject(new Error(u + ' ' + await r.text())) }
  await api('POST', '/api/signup', { handle: h, name: h.toUpperCase(), password: 'password123', dob: '1990-01-01' }); await api('PATCH', '/api/me', { name: h.toUpperCase(), bio: 'Here most evenings, usually fixing something.', interests: [] })
  await api('PATCH', '/api/me/location', { city, country: 'GB', share }); await api('POST', '/api/me/onboarded', {}); await p.goto(B); await p.waitForFunction(() => window.K?.ready && HSLive.state().connected && document.querySelector('.r3-start')); return { p, api }
}
const start = async (x, mode, cam) => { await x.p.evaluate(() => go('home')); await x.p.click(`[data-r3="meet"][data-v="${mode}"]`); if (cam && !(await x.p.$('#hmSelf'))) { await x.p.click('[data-live="home-cam"]'); await x.p.waitForSelector('#hmSelf') } await x.p.click('.r3-go') }
const shot = async (p, n) => { if (OUT) { await p.waitForTimeout(500); await p.screenshot({ path: path.join(OUT, n + '.png') }) } }
const until = (p, fn, arg, ms = 12000) => p.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false)
// the average colour of what one side SEES of the other, or of any video or canvas
const look = (p, sel) => p.evaluate(s => { const v = document.querySelector(s), c = document.createElement('canvas'); c.width = 32; c.height = 18; const x = c.getContext('2d'); x.drawImage(v, 0, 0, 32, 18); const d = x.getImageData(0, 0, 32, 18).data; let r = 0, g = 0, b = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2] } const n = d.length / 4; return { r: r / n, g: g / n, b: b / n } }, sel)
const pic = (p, a, z) => p.evaluate(([a, z]) => { const c = document.createElement('canvas'); c.width = 800; c.height = 600; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 800, 0); g.addColorStop(0, a); g.addColorStop(1, z); x.fillStyle = g; x.fillRect(0, 0, 800, 600); x.fillStyle = '#0006'; x.fillRect(260, 220, 280, 380); return c.toDataURL('image/png') }, [a, z])
try {
  const a = await person('ana', 'Leeds'), b = await person('ben', 'Leeds'), c = await person('cat', 'Leeds')
  const red = (await a.api('POST', '/api/keep', { media: await pic(a.p, '#ff3010', '#d01808'), title: 'Red room, closed', newShelf: 'places nobody dusts' })), words = await a.api('POST', '/api/keep', { words: 'The bakery on Mill Road turns its lights on at 3:40.', shelfId: red.shelfId })
  const hers = await c.api('POST', '/api/keep', { words: 'only for some', newShelf: 'mine' }); await c.api('POST', '/api/blocks', { id: 'ben', on: true }); await c.p.close()
  for (const x of [a, b]) await x.p.evaluate(() => K.refresh(false)); for (const x of [a, b]) { await x.p.click('[data-live="home-cam"]'); await x.p.waitForSelector('#hmSelf'); await x.p.evaluate(() => HSGuard.warm()) } await start(a, 'anyone', true); await start(b, 'anyone', true)
  ok(await until(a.p, () => document.querySelector('#remoteVideo')?.videoWidth > 0, null, 45000) && await until(b.p, () => document.querySelector('#remoteVideo')?.videoWidth > 0, null, 20000), 'two people are in a call')
  if (TABLE) {
  // ---------- table ----------
  await a.p.click('.hs-ctrls [data-panel=table]'); await a.p.waitForSelector('.ct-pick button'); await a.p.click(`.ct-pick [data-id="${red.thingId}"]`)
  ok(await until(b.p, () => document.querySelector('#hsTable img')?.naturalWidth > 0) && /Red room/.test(await b.p.innerText('#hsTable')) && /From ANA/.test(await b.p.innerText('#hsTable')), 'something from your board lands in front of both of you')
  const pull = async (p, pts) => { const r = await p.locator('#ctInk').boundingBox(), at = ([x, y]) => [r.x + r.width * x, r.y + r.height * y]; await p.mouse.move(...at(pts[0])); await p.mouse.down(); for (const q of pts.slice(1)) await p.mouse.move(...at(q), { steps: 6 }); await p.mouse.up() }
  const ink = (p, x, y) => p.evaluate(([x, y]) => [...document.querySelector('#ctInk').getContext('2d').getImageData(x, y, 1, 1).data].join(), [x, y])
  await pull(a.p, [[.2, .3], [.6, .3]]); await b.p.click('#hsTable [data-c="#ffffff"]'); await pull(b.p, [[.2, .7], [.6, .7]]); await b.p.waitForTimeout(400)
  ok(await ink(b.p, 400, 187) === '232,144,44,255' && await ink(a.p, 400, 437) === '255,255,255,255', 'each draws on it and the other sees it'); await shot(a.p, '1-table'); await shot(b.p, '2-table-other')
  await a.p.click('[data-call=undo]'); await b.p.waitForTimeout(400); ok(await ink(b.p, 400, 187) === '0,0,0,0' && await ink(b.p, 400, 437) === '255,255,255,255', 'undo takes back only your own line')
  b.p.once('dialog', d => d.accept('things from calls')); await b.p.selectOption('#ctSave', '+'); ok(await until(b.p, () => (state.shelves || []).some(s => s.name === 'things from calls' && s.items[0]?.title === 'Red room, closed')), 'the other person keeps it on a board of their own'); ok(await until(b.p, () => !document.querySelector('#ctSave')), 'and is not asked again')
  await a.p.evaluate(id => HSLive.send({ type: 'table-put', id }), hers.thingId); ok(await until(a.p, () => /can.t see that one/.test(document.querySelector('.toast')?.textContent || '')) && /Red room/.test(await b.p.innerText('#hsTable')), 'something they are blocked from does not go on the table')
  const ev = await a.p.evaluate(async () => { const i = new Image(); i.src = await HSCalls.evidence(HSGuard.snapshot(document.querySelector('#remoteVideo'))); await i.decode(); return i.width + 'x' + i.height }); ok(ev === '480x600', 'a report would carry both their picture and the table')
  // ---------- phone ----------
  await b.p.setViewportSize({ width: 390, height: 844 }); await b.p.waitForTimeout(300); ok(await b.p.evaluate(() => [...document.querySelectorAll('.hs-ctrls button')].every(x => { const r = x.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.height >= 40 })), 'every call button fits a phone'); await shot(b.p, '7-phone-table')
  await a.p.click('[data-call=off]'); ok(await until(b.p, () => !document.querySelector('#hsTable')), 'taking it off clears both sides'); await shot(b.p, '8-phone-call'); await a.p.click('.hs-ctrls [data-panel=table]'); await a.p.click(`.ct-pick [data-id="${words.thingId}"]`); await until(b.p, () => document.querySelector('.ct-words')); await shot(a.p, '9-words')
  await b.p.setViewportSize({ width: 1440, height: 900 })
  }
  if (LOOKS) {
  // ---------- looks ----------
  const plain = await look(b.p, '#remoteVideo'); await a.p.click('.hs-ctrls [data-panel=looks]'); await a.p.waitForSelector('[data-call=light]'); await a.p.click('[data-call=light]'); await a.p.waitForTimeout(1500); console.log('one picture with a look, here without a graphics card:', JSON.stringify(await a.p.evaluate(() => HSLooks.speed())))
  // the fake camera is nearly all green, so red light shows as green going down
  const green = (p, sel, lo, hi) => until(p, ([sel, lo, hi]) => { const v = document.querySelector(sel), c = document.createElement('canvas'); c.width = 32; c.height = 18; const x = c.getContext('2d'); x.drawImage(v, 0, 0, 32, 18); const d = x.getImageData(0, 0, 32, 18).data; let g = 0; for (let i = 1; i < d.length; i += 4) g += d[i]; g /= d.length / 4; return g > lo && g < hi }, [sel, lo, hi])
  ok(await green(b.p, '#remoteVideo', 10, plain.g * .75), 'the light of a red picture reaches the other person')
  await a.p.waitForTimeout(500); const raw = await look(a.p, '#hsRaw'), own = await look(a.p, '#localVideo'); ok(raw.g > plain.g * .85 && own.g < plain.g * .75, 'you see your own look, and the safety check still gets the real camera'); await shot(a.p, '3-looks'); await shot(b.p, '4-looks-other')
  await a.p.evaluate(() => { document.querySelector('.cl-panel').dataset.same = '1' }); await b.p.click('.hs-ctrls [data-panel=chat]'); await b.p.fill('#hsChatInput', 'nice light'); await b.p.press('#hsChatInput', 'Enter'); await until(a.p, () => /\(1\)/.test(document.querySelector('.hs-ctrls').innerText)); ok(await a.p.evaluate(() => document.querySelector('.cl-panel').dataset.same === '1'), 'a message arriving does not redraw the sliders under your hand')
  for (const [v] of await a.p.evaluate(() => HSLooks.LENSES.slice(1))) { await a.p.click(`[data-call=lens][data-v=${v}]`); await a.p.waitForTimeout(500); const s = await look(a.p, '#localVideo'); ok(s.r + s.g + s.b > 20 && !(await a.p.evaluate(() => HSLooks.canvas().getContext('webgl').getError())), `lens: ${v}`); await shot(a.p, '5-lens-' + v) }
  await a.p.click('[data-call=slow]'); await a.p.waitForTimeout(400); await shot(a.p, '6-slow'); ok(await a.p.isVisible('[data-call=slow-stop]'), 'coming in slowly can be skipped'); await a.p.click('[data-call=slow-stop]')
  await a.p.click('.hs-ctrls [data-live=cam]'); ok(await a.p.evaluate(() => !HSLooks.running()), 'camera off stops the look too'); const t0 = Date.now(), sum = async () => { const v = await look(b.p, '#remoteVideo'); return v.r + v.g + v.b }; let took = 0; while (await sum() >= 12 && (took = Date.now() - t0) < 5000) await b.p.waitForTimeout(50)
  // pictures already on their way still arrive: under 0.4 s normally, 1.3 s measured with this machine overloaded. It must then STAY black
  await b.p.waitForTimeout(1000); ok(took < 5000 && await sum() < 12, `camera off goes black for the other person and stays black, whatever look is on (${took} ms)`); await a.p.click('.hs-ctrls [data-live=cam]'); ok(await until(a.p, () => HSLooks.running()), 'and it comes back with the camera')
  await a.p.click('[data-call=clear]'); ok(await green(b.p, '#remoteVideo', plain.g * .85, 256) && !(await a.p.evaluate(() => HSLooks.running())), 'everything off gives the real camera back')
  }
  await a.p.click('.hs-ctrls [data-live=hangup]'); await until(b.p, () => !HSLive.state().inCall); ok(await a.p.evaluate(() => !HSCalls.hasTable() && !HSLooks.running()), 'hanging up leaves nothing running')
  if (LOOKS) {
  const corner = await a.p.evaluate(async () => { // a small camera, 640 x 360, all white: the look must fill the whole picture
    const c = document.createElement('canvas'); c.width = 640; c.height = 360; const x = c.getContext('2d'), fill = () => { x.fillStyle = '#fff'; x.fillRect(0, 0, 640, 360) }; fill(); const i = setInterval(fill, 40)
    HSLooks.set({ warmth: .5 }); const v = document.createElement('video'); v.muted = true; v.srcObject = new MediaStream([HSLooks.use(c.captureStream(24).getVideoTracks()[0])]); v.play().catch(() => {})
    const o = document.createElement('canvas'); o.width = 64; o.height = 36; const y = o.getContext('2d'); let d = [0]
    for (let n = 0; n < 40 && d[0] < 150; n++) { await new Promise(r => setTimeout(r, 200)); if (v.videoWidth) { y.drawImage(v, 0, 0, 64, 36); d = [...y.getImageData(60, 2, 1, 1).data] } } clearInterval(i); HSLooks.clear(); HSLooks.stop(); return d[0] })
  ok(corner >= 150, 'a small camera is filled to the corners')
  }
  ok(!errs.length, 'no page errors' + (errs[0] ? ': ' + errs[0] : ''))
} catch (x) { console.error('TEST CRASH', x.message.slice(0, 900)); failed++ }
await br.close(); console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED'); process.exit(failed ? 1 : 0)

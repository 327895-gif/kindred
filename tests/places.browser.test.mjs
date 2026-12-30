// Rooms inside a community with two real browsers: floor plan, talking, drawing, listening, phone. Run: PW_PATH=$(npm root -g)/playwright node tests/places.browser.test.mjs [screenshot dir]
// CLUE: YouTube itself is replaced by a stand-in page, so this proves our side (what we ask it to play and how we react), not YouTube.
import { createRequire } from 'node:module'
import { spawn } from 'node:child_process'
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'
const { chromium } = createRequire(import.meta.url)(process.env.PW_PATH || 'playwright'), OUT = process.argv[2] || ''; if (OUT) fs.mkdirSync(OUT, { recursive: true })
let failed = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) failed++ }
const PORT = 3248, BASE = 'http://localhost:' + PORT, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hs-placeb-')), wait = ms => new Promise(r => setTimeout(r, ms))
const srv = spawn('node', ['server/index.js'], { env: { ...process.env, PORT, KINDRED_DATA: dir, MEANING: 'off', IMAGE_CHECK: 'off', SIGNUP_LIMIT: '50', SIGNUPS_OPEN: '1', LIVE_ENABLED: '0' }, stdio: 'ignore' }); process.on('exit', () => { try { srv.kill('SIGKILL') } catch {} })
for (let i = 0; i < 80; i++) { try { await fetch(BASE + '/api/health'); break } catch { await wait(100) } }
const b = await chromium.launch(), errs = [], asked = []
async function person(h, name) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' })
  await ctx.request.post(BASE + '/api/signup', { data: { handle: h, name, password: 'password123', dob: '1995-05-05' } }); await ctx.request.post(BASE + '/api/me/onboarded', { data: {} })
  await ctx.route('https://www.youtube-nocookie.com/**', r => { asked.push({ url: r.request().url(), ref: r.request().headers().referer || '' }); r.fulfill({ contentType: 'text/html', body: '<body style="background:#234">stand-in<script>addEventListener("message",e=>{if(/listening/.test(e.data))window.p=e.source});window.end=()=>window.p.postMessage(JSON.stringify({event:"onStateChange",info:0}),"*")</script>' }) })
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(h + ': ' + e.message)); p.on('console', m => m.type() === 'error' && errs.push(h + ': ' + m.text())); p.on('dialog', d => d.accept()); await p.goto(BASE); await p.waitForFunction(() => window.K && K.ready); p.api = (m, u, d) => p.evaluate(([m, u, d]) => K.api(m, u, d), [m, u, d]); return p
}
const shot = async (p, n) => { if (OUT) { await wait(400); await p.screenshot({ path: path.join(OUT, n + '.png') }) } }
const art = (p, w, h, a, z) => p.evaluate(([w, h, a, z]) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, a); g.addColorStop(1, z); x.fillStyle = g; x.fillRect(0, 0, w, h); for (let i = 0; i < 9; i++) { x.globalAlpha = .2; x.fillStyle = i % 2 ? '#fff' : '#000'; x.fillRect(w * i / 9, h * (.3 + (i * 37 % 50) / 100), w / 11, h) } return c.toDataURL('image/jpeg', .85) }, [w, h, a, z])
try {
  const A = await person('mira', 'Mira Okafor'), B = await person('theo', 'Theo Lindqvist')
  for (const [P, a, z] of [[A, '#e0a458', '#4b2a58'], [B, '#4fb3a9', '#1d2b53']]) await P.api('PATCH', '/api/me/appearance', { avatar: await art(P, 300, 300, a, z) })
  const cid = (await A.api('POST', '/api/communities', { name: 'Night walks', description: 'What we see when everyone else is asleep.', topic: 'Walking' })).id, main = 'm-' + cid
  await B.api('POST', `/api/communities/${cid}/join`)
  for (const [P, d] of [[A, { media: await art(A, 900, 1200, '#1d2b53', '#c46a4a') }], [B, { media: await art(B, 1200, 800, '#333a2a', '#d8b04c') }], [A, { words: 'The bakery on Mill Road turns its lights on at 3:40.' }], [B, { link: 'https://example.org/streetlamps', title: 'Every kind of streetlamp in Leeds' }], [B, { media: await art(B, 900, 900, '#402a3a', '#7fa0c0') }]]) await P.api('POST', `/api/places/${main}/things`, d)
  await A.evaluate(id => go('community-detail', { id, tab: 'posts' }), cid)
  // open a room through the form
  await A.click('[data-pl="new"]'); await A.fill('#plName', 'Songs for walking'); await A.check('input[value=queue]'); await A.fill('#plFirst', 'What do you play when it is just you out there?'); await shot(A, '1-new-room'); await A.click('#plNew .primary'); await A.waitForSelector('#plPlayer')
  ok(await A.locator('#plTalk').innerText().then(t => /just you out there/.test(t)), 'a new room opens with the first thing already said')
  const songs = await A.evaluate(() => params.id)
  await A.fill('#plPut [name=text]', 'https://youtu.be/jNQXAC9IVRw'); await A.fill('#plPut [name=title]', 'Low tide tape'); await A.click('#plPut .primary'); await A.waitForSelector('.pl-queue li')
  await B.api('POST', `/api/places/${songs}/things`, { link: 'https://youtu.be/aqz-KE-bpKQ', title: 'Window seat, last train' }); await A.waitForFunction(() => document.querySelectorAll('.pl-queue li').length === 2)
  ok(!asked.length, 'nothing is asked of YouTube before someone presses play')
  // listening
  await A.click('.pl-queue li:nth-child(1) [data-pl=play]'); await A.waitForSelector('#plPlayer iframe'); await wait(500); await B.evaluate(id => go('place', { id }), songs); await B.waitForSelector('[data-pl=listen]'); ok(asked.length === 1, 'someone walking in is asked first'); await wait(1600); await B.click('[data-pl=listen]'); await B.waitForSelector('#plPlayer iframe'); await wait(500)
  ok(/embed\/jNQXAC9IVRw/.test(asked[1]?.url) && Number(/start=(\d+)/.exec(asked[1].url)[1]) >= 1 && asked[1].ref.startsWith(BASE), 'the second person joins at the same part of the song, and YouTube gets the page address it needs')
  await A.evaluate(() => { document.querySelector('#plPlayer iframe').dataset.same = '1' }); await B.fill('#plSay input', 'this one, every time'); await B.press('#plSay input', 'Enter'); await A.waitForFunction(() => /every time/.test(document.querySelector('#plTalk').innerText)); await wait(1900)
  ok(await A.evaluate(() => document.querySelector('#plPlayer iframe')?.dataset.same === '1'), 'talk arrives without restarting the song')
  await A.click('#plSay input'); await A.keyboard.type('half a sent'); await B.api('POST', `/api/places/${songs}/talk`, { text: 'and rain helps' }); await wait(1900); ok(await A.inputValue('#plSay input') === 'half a sent', 'nor eating what you are typing'); await A.fill('#plSay input', '')
  await shot(A, '2-listening')
  for (const P of [A, B]) await P.frames().find(f => f.url().includes('youtube')).evaluate(() => window.end()); await A.waitForFunction(() => /Window seat/.test(document.querySelector('.pl-queue li.on')?.innerText || '')); await wait(400); ok((await A.locator('.pl-queue li.on').innerText()).includes('Window seat'), 'when it ends for both, the next one starts once')
  // drawing
  const page = (await B.api('POST', `/api/communities/${cid}/places`, { name: 'Draw your street', middle: 'drawing', first: 'Start with the lamp outside your window.' })).id; for (const P of [A, B]) { await P.evaluate(async id => { await K.refresh(false); go('place', { id }) }, page); await P.waitForSelector('#plSheet'); await wait(200) }
  const pull = async (P, pts) => { const r = await P.locator('#plSheet').boundingBox(), at = ([x, y]) => [r.x + r.width * x, r.y + r.height * y]; await P.mouse.move(...at(pts[0])); await P.mouse.down(); for (const q of pts.slice(1)) await P.mouse.move(...at(q), { steps: 8 }); await P.mouse.up() }
  await pull(A, [[.05, .85], [.95, .85]]); await pull(A, [[.12, .85], [.12, .4], [.3, .4], [.3, .85]]); await pull(A, [[.1, .4], [.21, .22], [.32, .4]]); await B.click('[data-c="#e8902c"]'); await B.fill('#plWidth', '14'); await pull(B, [[.6, .84], [.6, .3], [.68, .24], [.72, .3]]); await B.click('[data-c="#f2cf3b"]'); await pull(B, [[.70, .36], [.74, .36], [.72, .4]]); await B.click('[data-c="#2d63c8"]'); await pull(B, [[.42, .85], [.42, .5], [.52, .5], [.52, .85]])
  const px = (P, x, y) => P.evaluate(([x, y]) => [...document.querySelector('#plSheet').getContext('2d').getImageData(x, y, 1, 1).data].slice(0, 3).join(), [x, y]); await wait(800)
  ok(await px(A, 600, 400) === '232,144,44' && await px(B, 120, 400) === '31,31,31', 'each sees what the other draws'); await shot(A, '3-drawing')
  await B.click('[data-pl=undo]'); await wait(700); ok(await px(A, 420, 400) === '244,241,234' && await px(A, 600, 400) === '232,144,44', 'undo takes back your last line only')
  // floor plan with someone inside
  await B.click('[data-pl=seen]'); await A.click('#plRoom [data-community]'); await A.waitForSelector('.pl-room'); await A.waitForFunction(() => /Theo is in here/.test(document.querySelector('.pl-plan').innerText)); ok(/Draw your street/.test(await A.locator('.pl-room').first().innerText()), 'the floor plan opens with the room someone is in'); await wait(1800); await shot(A, '4-floor-plan')
  await A.evaluate(id => go('place', { id }), main); await A.waitForSelector('.pl-board article'); await shot(A, '5-board')
  await A.fill('#plPut [name=text]', 'https://example.org/x'); ok(await A.isVisible('#plPut [name=title]'), 'pasting a link asks what it is'); await A.fill('#plPut [name=text]', 'Foxes on the ring road again.'); await A.click('#plPut .primary'); await A.waitForFunction(() => /Foxes/.test(document.querySelector('.pl-board').innerText)); ok(!(await A.isVisible('#plPut [name=title]')), 'words do not')
  await A.setInputFiles('#plPhoto', { name: 'a.jpg', mimeType: 'image/jpeg', buffer: Buffer.from((await art(A, 600, 400, '#223', '#aa8')).split(',')[1], 'base64') }); await A.waitForFunction(() => document.querySelectorAll('.pl-board img[alt=""]:not(.av)').length === 4); ok(true, 'a photo can be put up')
  // phone and light
  await A.setViewportSize({ width: 390, height: 844 }); await A.evaluate(() => window.scrollTo(0, 0)); await shot(A, '6-phone-board'); const wide = () => A.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1); ok(await wide(), 'a room fits a phone')
  await A.evaluate(id => go('community-detail', { id, tab: 'posts' }), cid); await wait(300); ok(await wide(), 'so does the floor plan'); await shot(A, '7-phone-plan'); await A.setViewportSize({ width: 1440, height: 900 }); await A.evaluate(() => { document.documentElement.dataset.theme = 'light' }); await shot(A, '8-light-plan')
  ok(!errs.length, 'no errors in either browser ' + errs.join(' | '))
} catch (e) { console.error(e, errs); failed++ }
await b.close(); srv.kill('SIGKILL'); fs.rmSync(dir, { recursive: true, force: true }); console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED'); process.exit(failed ? 1 : 0)

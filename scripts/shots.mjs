// Screenshot tour in real Chromium (fake camera). Uses a THROWAWAY temp database with test accounts, deleted afterwards.
//   PW_PATH=$(npm root -g)/playwright node scripts/shots.mjs [outDir]
import { createRequire } from 'node:module'
import { spawn } from 'node:child_process'
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'
const { chromium } = createRequire(import.meta.url)(process.env.PW_PATH || 'playwright')
const OUT = process.argv[2] || path.join(os.tmpdir(), 'hs-shots'); fs.mkdirSync(OUT, { recursive: true })
const PORT = 3290, BASE = 'http://localhost:' + PORT
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hs-shots-db-'))
const srv = spawn('node', ['server/index.js'], { env: { ...process.env, PORT, KINDRED_DATA: dir, KINDRED_ADMINS: 'mira' }, stdio: 'ignore' })
const live = (page, what) => page.evaluate(w => { const b = document.createElement('button'); b.dataset.live = w; document.body.append(b); b.click(); b.remove() }, what) // Home has no live buttons (Stage 2), so press one directly
const wait = ms => new Promise(r => setTimeout(r, ms))
for (let i = 0; i < 50; i++) { try { await fetch(BASE + '/api/health'); break } catch { await wait(100) } }
const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] })
const errs = []
async function person(handle, name, interests) {
  const ctx = await browser.newContext({ permissions: ['camera', 'microphone'], viewport: { width: 1440, height: 900 }, colorScheme: process.env.SHOTS_SCHEME || 'dark' }), page = await ctx.newPage()
  page.on('pageerror', e => errs.push(handle + ': ' + e.message))
  await page.goto(BASE); await page.waitForSelector('#authBox')
  await page.click('[data-k="auth-mode"][data-mode="signup"]'); await page.fill('#authBox [name=handle]', handle); await page.fill('#authBox [name=dob]', '1995-05-05'); await page.fill('#authBox [name=name]', name); await page.fill('#authBox [name=password]', 'password123')
  await page.click('#authBox button.primary'); await page.waitForSelector('#authWrap', { state: 'detached' }); await wait(300)
  await page.waitForSelector('#hsWall')
  if (handle === 'mira') { // the first visit for real, with screenshots
    await shot(page, '19a-first-visit'); for (const t of ['Film photography', 'Jazz', 'Music']) { await page.fill('#wlOwn', t); await page.press('#wlOwn', 'Enter') }
    await shot(page, '19b-first-visit-picked'); await page.click('[data-wall=done]'); await page.waitForSelector('#hsWall', { state: 'detached' })
    await page.evaluate(async () => { await K.api('PATCH', '/api/me/location', { country: 'GB', city: 'Leeds', share: 'city' }); await K.api('PATCH', '/api/me', { name: state.profile.name, bio: 'I shoot 35mm on long walks and cook too much on Sundays.', interests: state.profile.interests }); await K.refresh() })
    await page.evaluate(() => hsPhoto()); await page.click('[data-hs2="ob-cam"]'); await page.waitForFunction(() => document.querySelector('#obVideo')?.videoWidth > 0); await shot(page, '19d-photo-camera')
    await page.click('[data-hs2="ob-snap"]'); await shot(page, '19e-photo-taken'); await page.click('[data-hs2="ob-save"]'); await page.waitForSelector('#hsOnboard', { state: 'detached' })
  } else {
    await page.click('[data-wall=skip]'); await page.waitForSelector('#hsWall', { state: 'detached' })
    await page.evaluate(([n, i]) => K.api('PATCH', '/api/me', { name: n, bio: '', interests: i.split(',').map(x => x.trim()) }), [name, interests])
  }
  return page
}
// canvas-drawn abstract test images (no stock photos)
const art = (page, w, h, a, b) => page.evaluate(([w, h, a, b]) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, a); g.addColorStop(1, b); x.fillStyle = g; x.fillRect(0, 0, w, h); for (let i = 0; i < 14; i++) { x.globalAlpha = .18; x.fillStyle = i % 2 ? '#fff' : '#000'; x.beginPath(); x.arc(Math.random() * w, Math.random() * h, 30 + Math.random() * w / 4, 0, 7); x.fill() } return c.toDataURL('image/jpeg', .85) }, [w, h, a, b])
const AUDIT = process.env.SHOTS_AUDIT ? fs.readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), 'contrast.js'), 'utf8') : ''
const shot = async (page, name) => { await wait(500); await page.screenshot({ path: path.join(OUT, name + '.png') }); console.log('shot', name)
  if (AUDIT) { const bad = await page.evaluate(src => { eval(src); return window.hsContrast() }, AUDIT); for (const b of bad) console.log('  LOW', name, JSON.stringify(b)) } }
try {
  const A = await person('mira', 'Mira Okafor', 'Film photography, Jazz, Cooking')
  const B = await person('theo', 'Theo Lindqvist', 'Jazz, Climbing, Synths')
  const C = await person('june', 'June Park', 'Cooking, Poetry, Gardening')
  await A.evaluate(async ([av, bn]) => { await K.api('PATCH', '/api/me', { name: 'Mira Okafor', bio: 'I shoot 35mm on long walks and cook too much on Sundays.', interests: ['Film photography', 'Jazz', 'Cooking'] }); await K.api('PATCH', '/api/me/appearance', { avatar: av, banner: bn, profileAccent: '#e0a458' }) }, [await art(A, 400, 400, '#e0a458', '#4b2a58'), await art(A, 1600, 500, '#2b4a6f', '#e0a458')])
  await B.evaluate(async av => { await K.api('PATCH', '/api/me/appearance', { avatar: av, bannerStyle: { type: 'gradient', a: '#4fb3a9', b: '#1d2b53', angle: 120 }, profileAccent: '#4fb3a9' }) }, await art(B, 400, 400, '#4fb3a9', '#1d2b53'))
  await C.evaluate(async () => { await K.api('PATCH', '/api/me/appearance', { bannerStyle: { type: 'color', a: '#7a3b4f' } }) })
  await A.evaluate(() => K.api('PATCH', '/api/me/location', { country: 'GB', city: 'Leeds', share: 'city' }))
  await B.evaluate(() => K.api('PATCH', '/api/me/location', { country: 'GB', city: 'Leeds', share: 'city' }))
  await C.evaluate(() => K.api('PATCH', '/api/me/location', { country: 'GB', city: 'Manchester', share: 'city' }))
  const photo = await art(B, 1200, 1500, '#1d2b53', '#c46a4a')
  await B.evaluate(async ph => { await K.api('POST', '/api/posts', { title: 'Night shift at the bouldering gym', body: 'Empty walls, one playlist on loop.', media: ph }); await K.api('POST', '/api/posts', { title: 'Patch notes for a broken synth', body: 'Replaced two capacitors and now it only plays in D minor. I think I prefer it.' }) }, photo)
  await C.evaluate(async () => { await K.api('POST', '/api/posts', { body: 'Planted garlic in November like the old man next door said. We will see who was right.' }); await K.api('POST', '/api/posts', { title: 'A poem a day archive', body: 'Where I keep these.', link: 'https://example.org/poems' }) })
  await A.evaluate(async ph => { await K.api('POST', '/api/posts', { title: 'Expired Portra, rainy market', body: 'Colours went strange in the best way.', media: ph }) }, await art(A, 1500, 1000, '#8a5a3c', '#2b4a6f'))
  await C.evaluate(async () => { await K.api('POST', '/api/rooms', { coverKind: 'avatar', name: 'Sunday soup swap', description: 'Bring a recipe you love, leave with three new ones.', type: 'small', capacity: 5, tags: 'Cooking, Food', theme: '#e0a458', rules: 'Be kind about cilantro opinions.' }) })
  await B.evaluate(c => { window.__cov = c }, await art(B, 1280, 720, '#4fb3a9', '#2a1d53'))
  await B.evaluate(async () => { await K.api('POST', '/api/rooms', { coverKind: 'image', cover: window.__cov, name: 'Late-night synth jam', description: 'Share patches, ask questions, play badly together.', type: 'large', capacity: 12, tags: 'Synths, Music', theme: '#4fb3a9' }) })
  await A.evaluate(() => K.refresh())
  // B and C go live through the real studio
  for (const [P, h] of [[B, 'Ask me about modular synths'], [C, 'Trading soup recipes, come say hi']]) {
    await live(P, 'studio'); await P.waitForSelector('#hsStudioForm'); await P.fill('#hsHeadline', h); await P.click('#hsGoLive'); await P.waitForSelector('#hsDock')
  }
  await A.evaluate(() => go('home')); await wait(800); await shot(A, '01-home')
  await A.evaluate(() => window.scrollTo(0, 560)); await shot(A, '02-home-cards')
  await A.evaluate(() => go('explore')); await shot(A, '03-explore')
  await A.evaluate(() => go('profile')); await shot(A, '04-profile')
  await A.evaluate(() => go('person-detail', { id: 'theo' })); await shot(A, '05-person')
  await A.evaluate(() => go('home')); await live(A, 'studio'); await A.waitForSelector('#hsStudioForm'); await wait(800); await shot(A, '06-studio')
  await A.fill('#hsHeadline', 'Looking for jazz recs'); await A.click('#hsGoLive'); await A.waitForSelector('#hsDock')
  // C requests A -> A's dock shows the queue
  await C.evaluate(() => go('person-detail', { id: 'mira' })); await C.waitForSelector('[data-live="meet"]')
  await C.click('[data-live="meet"]'); await A.waitForSelector('#hsDock [data-live="accept"]'); await shot(A, '07-dock-queue')
  await A.click('#hsDock [data-live="accept"]'); await A.waitForSelector('#remoteVideo'); await wait(2500)
  await A.click('[data-live="call-panel"][data-panel="chat"]'); await A.fill('#hsChatInput', 'Hi June! Love the soup room idea.'); await A.press('#hsChatInput', 'Enter'); await wait(400)
  await shot(A, '08-call'); await shot(C, '09-call-other-side')
  await A.click('[data-live="hangup"]'); await A.waitForSelector('#hsAfter'); await wait(300); await shot(A, '20-after-call')
  for (const P of [A, C]) if (await P.$('#hsAfter')) await P.click('#hsAfter .hs-af-foot [data-hs2="af-close"]')
  // room: create through the UI -> auto-join as host
  await A.evaluate(() => go('create-room')); await wait(300); await shot(A, '10-create-room')
  if (await A.$('#roomTitle')) {
    await A.click('[data-hs="cover-mode"][data-m="camera"]'); await A.waitForFunction(() => document.querySelector('#hsCoverVideo')?.videoWidth > 0); await A.click('[data-hs="cover-snap"]:not([data-delay])'); await A.waitForSelector('.hs-cover-shot')
    await A.fill('#roomTitle', 'Jazz listening club'); await A.fill('#roomTopics', 'Jazz, Vinyl'); await shot(A, '10b-create-room-cover'); await A.fill('#roomDescription', 'One record, start to finish, then we talk.')
    await A.click('#newRoomForm button.primary'); await A.waitForSelector('#roomTiles'); await wait(800); await shot(A, '11-room-host')
    const rid = await A.evaluate(() => HSLive && document.querySelector('#roomTiles') && openRooms.find(r => r.name === 'Jazz listening club')?.id)
    await B.evaluate(() => liveStop(true)); await B.evaluate(id => go('room-detail', { id }), rid); await shot(B, '12-room-detail')
    await B.evaluate(id => liveJoinRoom(id), rid); await B.waitForSelector('#hsLobby'); await wait(800); await shot(B, '13-lobby')
    await B.click('[data-live="lobby-join"]'); await B.waitForSelector('#roomTiles'); await wait(3000)
    await A.click('[data-live="room-panel"][data-panel="people"]'); await wait(400); await shot(A, '14-room-two')
  }
  if (await A.$('[data-live="room-leave"]')) { await A.click('[data-live="room-leave"]'); await A.waitForSelector('#hsAfter'); await wait(300); await shot(A, '21-after-room'); await A.click('#hsAfter .hs-af-foot [data-hs2="af-close"]') }
  for (const P of [B]) if (await P.$('#hsAfter')) await P.click('#hsAfter .hs-af-foot [data-hs2="af-close"]')
  await A.evaluate(() => go('home')); await wait(600); await A.screenshot({ path: path.join(OUT, '16-home-rooms.png'), fullPage: true }); console.log('shot 16-home-rooms (full page)')
  await A.evaluate(() => K.refresh()); await wait(300); await A.click('[data-hs="place"][data-p="city"]'); await wait(500)
  await A.screenshot({ path: path.join(OUT, '17-home-leeds.png'), fullPage: true }); console.log('shot 17-home-leeds')
  await A.evaluate(() => go('profile')); await shot(A, '18-profile-logout')
  await A.evaluate(() => go('edit-profile')); await wait(400); await shot(A, '15-edit-profile')
  await A.evaluate(() => go('profile', { tab: 'met' })); await shot(A, '22-people-met')
  // events
  const soon = d => new Date(Date.now() + d * 86400e3).toISOString()
  const e1 = (await B.evaluate(b => K.api('POST', '/api/events', b), { title: 'Sunday film walk', description: 'Bring any camera. We walk the canal, stop for coffee, swap rolls at the end.', startsAt: soon(3), mode: 'in-person', country: 'GB', city: 'Leeds', venue: 'Granary Wharf' })).id
  await C.evaluate(b => K.api('POST', '/api/events', b), { title: 'Soup & stories', description: 'Everyone brings a pot. We eat, then read something short aloud.', startsAt: soon(6), mode: 'in-person', country: 'GB', city: 'Manchester', venue: 'Community hall, Ancoats' })
  await B.evaluate(b => K.api('POST', '/api/events', b), { title: 'Synth patch swap', description: 'Online. Share a patch, explain it in two minutes.', startsAt: soon(9), mode: 'online', venue: 'A hellosame room' })
  await C.evaluate(id => K.api('POST', `/api/events/${id}/rsvp`, { status: 'interested' }), e1)
  await A.evaluate(() => K.refresh()); await A.evaluate(() => go('events')); await shot(A, '23-events')
  await A.click('[data-hs="place"][data-p="city"]'); await shot(A, '23b-events-leeds')
  await A.click(`[data-hs2="rsvp"][data-id="${e1}"][data-s="going"]`); await wait(400)
  await A.evaluate(id => go('event-detail', { id }), e1); await shot(A, '24-event')
  await A.evaluate(() => go('create-event')); await shot(A, '25-create-event')
  // moderation
  const cpost = await C.evaluate(() => basePosts.find(p => p.author === 'june').id)
  await B.evaluate(id => K.api('POST', '/api/reports', { type: 'post', id, reason: 'Spam', details: 'Same post three times today.' }), cpost)
  await C.evaluate(() => K.api('POST', '/api/reports', { type: 'person', id: 'theo', reason: 'Inappropriate profile picture' }))
  await A.evaluate(() => go('admin')); await wait(800); await shot(A, '26-admin')
} catch (e) { console.error('SHOTS CRASH', e) }
console.log(errs.length ? 'PAGE ERRORS:\n' + errs.join('\n') : 'no page errors')
await browser.close(); srv.kill(); fs.rmSync(dir, { recursive: true, force: true })

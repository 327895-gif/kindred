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
async function person(handle, name, photo) {
  const ctx = await browser.newContext({ permissions: ['camera', 'microphone'] }), page = await ctx.newPage()
  const errs = []; page.on('pageerror', e => errs.push(e.message))
  await page.goto(BASE); await page.waitForSelector('#authBox')
  await page.click('[data-k="auth-mode"]'); await page.fill('#authBox [name=handle]', handle); await page.fill('#authBox [name=dob]', '1995-05-05'); await page.fill('#authBox [name=name]', name); await page.fill('#authBox [name=password]', 'password123')
  await page.click('#authBox button.primary'); await page.waitForSelector('#authWrap', { state: 'detached' })
  // new accounts go through the 3-step setup
  await page.waitForSelector('#hsOnboard'); await page.click('[data-hs2="ob-int"][data-t="Music"]'); await page.click('[data-hs2="ob-next"]')
  await page.selectOption('#obCountry', 'GB'); await page.fill('#obCity', 'Leeds'); await page.click('[data-hs2="ob-next"]')
  if (photo) {
    await page.click('[data-hs2="ob-cam"]'); await page.waitForFunction(() => document.querySelector('#obVideo')?.videoWidth > 0)
    await page.click('[data-hs2="ob-snap"]'); await page.waitForSelector('.hs-ob-circle img[src^="data:image/jpeg"]')
  }
  await page.click('[data-hs2="ob-next"]'); await page.waitForSelector('#hsOnboard', { state: 'detached' })
  return { page, errs }
}
const flowing = (page, sel) => page.evaluate(s => { const v = document.querySelector(s); return !!v && v.videoWidth > 0 && !v.paused }, sel)
try {
  const A = await person('amy', 'Amy', true), B = await person('bob', 'Bob'), C = await person('cat', 'Cat')
  ok(await A.page.evaluate(() => state.profile.avatarUrl.startsWith('/uploads/') && state.profile.city === 'Leeds' && state.profile.interests.includes('Music')), 'setup in a real browser: camera photo becomes the profile picture, town + interests saved')
  ok(await A.page.evaluate(() => !document.querySelector('#obVideo')) , 'the setup camera is switched off after the photo')
  const mirrored = (page, sel) => page.evaluate(s => getComputedStyle(document.querySelector(s)).transform, sel)
  // --- Go Live studio ---
  await A.page.click('[data-live="studio"]'); await A.page.waitForSelector('#hsStudio #hsPreview')
  let t = 0; while (t++ < 40 && !(await flowing(A.page, '#hsPreview'))) await wait(150)
  ok(await flowing(A.page, '#hsPreview'), 'studio shows a live camera preview')
  ok((await mirrored(A.page, '#hsPreview')).startsWith('matrix(-1'), 'the studio preview is mirrored by default')
  await A.page.uncheck('#hsMirror'); ok(await mirrored(A.page, '#hsPreview') === 'none', '"Mirror my preview" off shows the true image'); await A.page.check('#hsMirror')
  ok(await A.page.locator('#hsCamSel option').count() >= 1 && await A.page.locator('#hsMicSel option').count() >= 1, 'camera and microphone pickers list devices')
  await A.page.fill('#hsHeadline', 'Say hi'); await A.page.click('#hsGoLive'); await A.page.waitForSelector('#hsDock')
  ok(true, 'Go live closes the studio and opens the live dock')
  await B.page.waitForSelector('.person-card:has-text("Amy")')
  ok(/Say hi/.test(await B.page.textContent('.person-card')), 'Bob sees Amy live with her headline')
  // Bob presses Meet -> studio (he is not live) -> Go live -> request lands in Amy's dock queue
  await B.page.click('[data-live="meet"]'); await B.page.waitForSelector('#hsStudioForm'); await B.page.click('#hsGoLive')
  await A.page.waitForSelector('#hsDock [data-live="accept"]'); ok(true, 'Bob’s request appears in Amy’s dock queue')
  await A.page.click('#hsDock [data-live="accept"]')
  await A.page.waitForSelector('#remoteVideo'); await B.page.waitForSelector('#remoteVideo')
  let tries = 0; while (tries++ < 60 && !(await flowing(A.page, '#remoteVideo') && await flowing(B.page, '#remoteVideo'))) await wait(250)
  ok(await flowing(A.page, '#remoteVideo'), 'Amy is receiving Bob’s live video (real WebRTC)')
  ok(await flowing(B.page, '#remoteVideo'), 'Bob is receiving Amy’s live video (real WebRTC)')
  ok((await mirrored(A.page, '#localVideo')).startsWith('matrix(-1') && await mirrored(A.page, '#remoteVideo') === 'none', 'self-view PiP is mirrored, the other person is not')
  const box = await A.page.evaluate(() => { const r = document.querySelector('#hsStage').getBoundingClientRect(); return r.width / r.height })
  ok(Math.abs(box - 16 / 9) < 0.02, 'the call stage is 16:9 (' + box.toFixed(3) + ')')
  ok(await C.page.locator('.person-card').count() === 0, 'a third person cannot see or join a call in progress')
  await A.page.click('[data-live="call-panel"][data-panel="chat"]'); await A.page.fill('#hsChatInput', 'hello bob'); await A.page.press('#hsChatInput', 'Enter')
  await B.page.waitForSelector('[data-live="call-panel"][data-panel="chat"]:has-text("(1)")'); ok(true, 'in-call chat reaches Bob (unread count on his Chat button)')
  await B.page.click('[data-live="next"]'); await A.page.waitForSelector('#liveOverlay', { state: 'detached' }); await B.page.waitForSelector('#liveOverlay', { state: 'detached' })
  ok(await B.page.locator('#hsDock').count() === 1, '"Next" ends the call and keeps Bob live (dock is back)')
  await A.page.waitForSelector('#hsAfter:has-text("You talked for")'); await B.page.waitForSelector('#hsAfter:has-text("Amy")')
  ok(true, 'after the call both people get the "follow / message" card, naming the other person')
  await B.page.click('#hsAfter [data-hs2="af-follow"]'); await B.page.waitForSelector('#hsAfter [data-hs2="af-follow"]:has-text("Following")')
  ok(await B.page.evaluate(() => state.following.includes('amy')), 'Follow on the card works (Bob now follows Amy)')
  for (const P of [A, B]) { await P.page.click('#hsAfter .hs-af-foot [data-hs2="af-close"]'); await P.page.waitForSelector('#hsAfter', { state: 'detached' }) }
  ok(await A.page.evaluate(async () => { await K.refresh(false); return state.met.some(m => m.id === 'bob' && m.kind === 'call') }), 'Bob is saved in Amy’s "People you’ve met"')
  await C.page.waitForSelector('.person-card:has-text("Bob")'); ok(true, 'after Next, Bob is listed as live again')
  for (const P of [A, B]) await P.page.click('#hsDock [data-live="stop"]')
  // --- room: create through the UI -> host auto-joins; guests come through the lobby ---
  await A.page.evaluate(() => go('create-room')); await A.page.fill('#roomTitle', 'Trio'); await A.page.check('input[name=roomType][value=small]'); await A.page.selectOption('#roomCapacity', '3')
  await A.page.click('[data-hs="cover-mode"][data-m="camera"]'); await A.page.waitForFunction(() => document.querySelector('#hsCoverVideo')?.videoWidth > 0)
  await A.page.click('[data-hs="cover-snap"]:not([data-delay])'); await A.page.waitForSelector('.hs-cover-shot')
  ok(await A.page.evaluate(() => document.querySelector('#hsRoomPreview img')?.src.startsWith('data:image/jpeg')), 'taking a photo makes it the cover in the live preview card')
  await A.page.click('#newRoomForm button.primary'); await A.page.waitForSelector('#roomTiles')
  ok((await A.page.textContent('#roomWho')).includes('1 / 3'), 'creating a room auto-joins the creator as host (1 / 3)')
  const room = await A.page.evaluate(() => params.id)
  await B.page.waitForFunction(id => openRooms.some(r => r.id === id), room)
  ok(await B.page.evaluate(id => openRooms.find(r => r.id === id).coverUrl.startsWith('/uploads/'), room), 'the camera photo is saved as the cover other people see')
  ok(await A.page.evaluate(() => !document.querySelector('#hsCoverVideo')), 'the cover camera is switched off after creating the room')
  for (const P of [B, C]) { await P.page.evaluate(id => liveJoinRoom(id), room); await P.page.waitForSelector('#hsLobby [data-live="lobby-join"]'); await P.page.click('[data-live="lobby-join"]'); await P.page.waitForSelector('#roomTiles') }
  ok(true, 'guests see a lobby with a preview before joining')
  let n = 0; while (n++ < 60 && !(await Promise.all([A, B, C].map(P => P.page.evaluate(() => [...document.querySelectorAll('#roomTiles .tile video')].filter(v => v.videoWidth > 0).length)))).every(c => c === 3)) await wait(250)
  const counts = await Promise.all([A, B, C].map(P => P.page.evaluate(() => [...document.querySelectorAll('#roomTiles .tile video')].filter(v => v.videoWidth > 0).length)))
  ok(counts.every(c => c === 3), 'all three people see three live video tiles in the room (counts: ' + counts.join(',') + ')')
  ok((await A.page.textContent('#roomWho')).includes('3 / 3'), 'room shows participants/capacity as 3 / 3')
  const D = await person('dan', 'Dan'); await D.page.evaluate(id => liveJoinRoom(id), room); await D.page.waitForSelector('#hsLobby [data-live="lobby-join"]'); await D.page.click('[data-live="lobby-join"]'); await wait(800)
  ok(await D.page.locator('#roomTiles').count() === 0, 'a 4th person is refused because the host-set capacity is full')
  await C.page.click('[data-live="room-leave"]'); await wait(500)
  await C.page.waitForSelector('#hsAfter:has-text("People you met in Trio")')
  ok(await C.page.evaluate(() => ['amy', 'bob'].every(id => document.querySelector(`#hsAfter [data-hs2="af-follow"][data-id="${id}"]`))), 'leaving a room shows everyone you met there, each with a Follow button')
  await C.page.click('#hsAfter .hs-af-foot [data-hs2="af-close"]')
  ok((await A.page.textContent('#roomWho')).includes('2 / 3'), 'when someone leaves, the count drops to 2 / 3')
  await A.page.click('[data-live="room-panel"][data-panel="people"]'); A.page.once('dialog', d => d.accept()); await A.page.click('[data-live="room-kick"]')
  await B.page.waitForSelector('#liveOverlay', { state: 'detached' }); ok(true, 'host removes Bob and his room screen closes')
  A.page.once('dialog', d => d.accept()); await A.page.click('[data-live="room-end"]'); await A.page.waitForSelector('#liveOverlay', { state: 'detached' }); ok(true, 'host ends the room')
  ok([A, B, C, D].every(P => P.errs.length === 0), 'no script errors in any real browser' + ([A, B, C, D].flatMap(P => P.errs).slice(0, 2).join(' | ')))
} catch (e) { console.error('TEST CRASH', e); failed++ }
await browser.close(); srv.kill(); fs.rmSync(dir, { recursive: true, force: true })
console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED'); process.exit(failed ? 1 : 0)

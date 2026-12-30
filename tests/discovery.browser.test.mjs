// hellosame discovery screens in a real browser (Chromium): Explore > People, "Not for me", posts -> people,
// "Start a room about this", Settings > Your interests (vibe tags, inferred interests with Add / Not me / Undo).
// Run: npm run test:video   (own server on a temp DB; never touches data/)
import { createRequire } from 'node:module'
import { spawn } from 'node:child_process'
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'
const { chromium } = createRequire(import.meta.url)(process.env.PW_PATH || 'playwright')
const PORT = 3208, BASE = 'http://localhost:' + PORT
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hs-disc-'))
const srv = spawn('node', ['server/index.js'], { env: { ...process.env, PORT, KINDRED_DATA: dir, SIGNUP_LIMIT: '100' }, stdio: process.env.DBG ? ['ignore', 'inherit', 'inherit'] : 'ignore' })
const wait = ms => new Promise(r => setTimeout(r, ms))
let failed = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) failed++ }
for (let i = 0; i < 40; i++) { try { await fetch(BASE + '/api/health'); break } catch { await wait(100) } }
const browser = await chromium.launch()
async function person(handle, interests, viewport) {
  const page = await (await browser.newContext({ viewport: viewport || { width: 1400, height: 900 } })).newPage(), errs = []
  page.on('pageerror', e => errs.push(e.message))
  await page.goto(BASE); await page.waitForSelector('#authBox')
  await page.evaluate(async a => { await fetch('/api/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ handle: a[0], name: a[0][0].toUpperCase() + a[0].slice(1), password: 'password123', dob: '1993-03-03', interests: a[1] }) }); await fetch('/api/me/onboarded', { method: 'POST' }) }, [handle, interests])
  await page.reload(); await page.waitForFunction(() => window.K && K.ready); return { page, errs }
}
try {
  const A = await person('lia', ['Silent Hill 3', 'Photography']), B = await person('max', ['Ambient', 'Synths']), C = await person('noa', ['Football', 'Gym'])
  const D = await person('kai', ['Silent Hill 3', 'Chess'])
  // ---- Explore > People ----
  await A.page.evaluate(() => { exploreTab = 'people'; go('explore') }); await A.page.waitForSelector('.hs-pcgrid')
  // the lattice rebuilds ~2 s after sign-ups and the server then pushes fresh recommendations to every open page
  await A.page.waitForFunction(() => document.querySelector('.hs-pcgrid')?.textContent.includes('You both like Silent Hill 3'), null, { timeout: 8000 }).catch(() => {})
  const names = await A.page.$$eval('.hs-pc .hs-pc-top b', els => els.map(e => e.textContent))
  ok(names.length === 3 && !names.includes('Lia'), 'Explore > People lists everyone else in your age group (not you): ' + names.join(', '))
  ok(names[0] === 'Kai', 'the person who shares your rare interest (Silent Hill 3) comes first')
  ok((await A.page.textContent('.hs-pc')).includes('You both like Silent Hill 3'), 'each card says why')
  ok(await A.page.$eval('.r3-chips', el => { const l = [...el.querySelectorAll('button')].map(b => b.textContent); return l[0] === 'For you' && l.includes('People') }), 'People is a tab on Explore')
  await A.page.click('.hs-pc:has-text("Noa") [data-hs3="less"]'); await A.page.waitForFunction(() => ![...document.querySelectorAll('.hs-pc-top b')].some(b => b.textContent === 'Noa'))
  ok((await A.page.textContent('#view')).includes('marked "Not for me"'), '"Not for me" removes them and says how to bring them back')
  await A.page.click('[data-hs3="unhide-all"]'); await A.page.waitForFunction(() => [...document.querySelectorAll('.hs-pc-top b')].some(b => b.textContent === 'Noa'))
  ok(true, '"Show them again" brings them back')
  // ---- posts lead to people ----
  const pid = await B.page.evaluate(async () => (await K.api('POST', '/api/posts', { body: 'Ambient field recordings and synths from an empty car park at 3am' })).id)
  await A.page.evaluate(() => K.refresh())
  const pidC = await C.page.evaluate(async () => (await K.api('POST', '/api/posts', { body: 'Sunday league' })).id)
  await D.page.evaluate(() => K.refresh()); await wait(200)
  await D.page.evaluate(id => go('post-detail', { id }), pid); await D.page.waitForSelector('#hsPostPeople')
  ok(await D.page.$eval('#hsPostPeople h3', h => h.hidden) && !(await D.page.$('#hsPostPeople .hs-pp')), 'a post with no fans yet shows nobody, instead of made-up fans')
  const E = await person('eve', ['Ambient', 'Knitting'])
  await D.page.evaluate(() => K.refresh()); await D.page.evaluate(id => go('post-detail', { id }), pid); await D.page.waitForSelector('#hsPostPeople .hs-pp')
  ok((await D.page.textContent('#hsPostPeople')).includes('Eve') && !(await D.page.textContent('#hsPostPeople')).includes('Max'), 'a post shows other people into its topics (not its author)')
  await D.page.click('[data-hs3="room-about"]'); await D.page.waitForSelector('#roomTitle')
  ok((await D.page.inputValue('#roomTitle')).startsWith('Talking about') && (await D.page.inputValue('#roomTopics')).includes('Ambient'), '"Start a room about this" opens the room form already filled in')
  // ---- Settings > Your interests ----
  await A.page.evaluate(() => go('settings-discovery')); await A.page.waitForSelector('#hsInterests')
  ok((await A.page.textContent('#hsInterests')).includes('It needs a few likes, follows or good conversations first'), 'with no activity, it says it has inferred nothing (it never guesses from one click)')
  await A.page.click('[data-hs3="vibe-open"][data-c="Silent Hill 3"]'); await A.page.click('[data-hs3="vibe"][data-f="atmospheric"]'); await wait(300)
  ok(await A.page.evaluate(() => (state.interestModel.vibes['silent hill 3'] || []).includes('atmospheric')) && (await A.page.textContent('#hsInterests .hs-tag.shared')).includes('atmospheric'), 'tagging Silent Hill 3 as "atmospheric" is saved and shown')
  await A.page.evaluate(async id => { await K.api('POST', `/api/posts/${id}/like`, { on: true }); await K.api('POST', `/api/posts/${id}/save`, { on: true }); await K.api('POST', '/api/follow', { id: 'max', on: true }); await K.refresh() }, pid)
  await A.page.evaluate(() => go('settings-discovery')); await A.page.waitForSelector('#hsInterests .hs-inf li')
  const inf = await A.page.textContent('#hsInterests .hs-inf')
  ok(/Ambient/.test(inf) && /post you liked/.test(inf), 'after liking, saving and following, it shows what it inferred and from what: "' + inf.replace(/\s+/g, ' ').trim().slice(0, 90) + '"')
  await A.page.click('.hs-inf li:has-text("Ambient") [data-hs3="int-reject"]'); await A.page.waitForFunction(() => document.querySelector('#hsInterests')?.textContent.includes("You said these aren't you"))
  ok(!(await A.page.textContent('#hsInterests .hs-inf')?.catch?.(() => '') || '').includes('Ambient'), '"Not me" moves it to "You said these aren\u2019t you"')
  await A.page.click('[data-hs3="int-undo"][data-c="ambient"]'); await A.page.waitForFunction(() => !document.querySelector('#hsInterests')?.textContent.includes("You said these aren't you"))
  ok(true, 'Undo works')
  await A.page.evaluate(async id => { await K.api('POST', `/api/posts/${id}/like`, { on: false }); await K.api('POST', `/api/posts/${id}/like`, { on: true }) }, pid)
  await A.page.evaluate(() => K.refresh()); await A.page.evaluate(() => go('settings-discovery')); await A.page.waitForSelector('#hsInterests')
  const synthsL = A.page.locator('.hs-inf li:has-text("Synths") [data-hs3="int-add"]') // a locator re-finds the button if the panel re-renders (new meaning results arrive)
  const synths = await synthsL.first().waitFor({ timeout: 8000 }).then(() => true, () => false)
  if (synths) { await synthsL.first().click(); await A.page.waitForFunction(() => state.profile.interests.includes('Synths')); ok(true, '"Add to profile" adds the inferred interest to your profile') }
  else ok(false, 'Synths should be inferred too (from the post that says so)')
  // ---- v19 Resonance on screen ----
  await B.page.evaluate(async () => { await K.api('PATCH', '/api/me', { name: 'Max', bio: 'I record the hum of empty train stations at night.', interests: ['Ambient', 'Synths'] }) })
  const p2 = await E.page.evaluate(async () => (await K.api('POST', '/api/posts', { body: 'Sat on an empty night platform recording the hum of the last train.' })).id)
  await A.page.waitForFunction(() => state.meaning && state.meaning.ready && (state.meaning.sides || []).length > 0, null, { timeout: 20000 }).catch(() => {})
  await A.page.evaluate(() => go('settings-discovery')); await A.page.waitForSelector('#hsSides', { timeout: 10000 }).catch(() => {})
  const sidesTxt = (await A.page.textContent('#hsSides').catch(() => '')) || ''
  ok(/What hellosame understands about you/.test(sidesTxt) && /Never your messages or calls/.test(sidesTxt) && /Silent Hill 3|Photography/.test(sidesTxt), 'Settings shows your own sides and says what is (and is never) read')
  const muteL = A.page.locator('#hsSides [data-hs3="side-mute"][data-on="1"]').first()
  const mute = await muteL.waitFor({ timeout: 8000 }).then(() => true, () => false)
  if (mute) { await muteL.click(); await A.page.waitForFunction(() => (state.meaning.sides || []).some(s => s.muted), null, { timeout: 8000 }).catch(() => {}) }
  ok(await A.page.evaluate(() => (state.meaning.sides || []).some(s => s.muted)) && /Match me on this again/.test(await A.page.textContent('#hsSides')), '"Don\u2019t match me on this" works and can be undone')
  await A.page.click('#hsSides [data-hs3="side-mute"]:not([data-on="1"])'); await A.page.waitForFunction(() => !(state.meaning.sides || []).some(s => s.muted), null, { timeout: 8000 }).catch(() => {})
  // the new post is read in the background (~1-2s): wait until the server knows it, then open the post fresh
  for (let i = 0; i < 40; i++) { if (await D.page.evaluate(async ([id, p2]) => ((await K.api('GET', '/api/meaning/near?kind=post&id=' + id)).posts || []).includes(p2), [pid, p2])) break; await wait(500) }
  if (process.env.DBG) console.log('DBG near', JSON.stringify(await D.page.evaluate(async id => K.api('GET', '/api/meaning/near?kind=post&id=' + id), pid)), 'p2', p2)
  await D.page.evaluate(async () => { window.hsNearCache.clear(); await K.refresh() }); await D.page.evaluate(id => go('post-detail', { id }), pid)
  await D.page.waitForSelector('#hsMoreLike .hs-ml', { timeout: 15000 }).catch(() => {})
  ok(await D.page.$eval('#hsMoreLike', el => el.textContent).catch(() => '').then(t => /last train/.test(t)), '"More like this" on a post finds a post that means the same thing in other words')
  const pp = (await D.page.textContent('#hsPostPeople')) || ''
  ok(/Eve|Max/.test(pp), '"People into this" now finds people by meaning: ' + pp.replace(/\s+/g, ' ').slice(0, 120))
  // ---- phone ----
  const P = await person('pip', ['Ambient'], { width: 390, height: 844 })
  for (const r of ['explore-people', 'settings-discovery']) {
    await P.page.evaluate(r => { if (r === 'explore-people') { exploreTab = 'people'; go('explore') } else go(r) }, r); await wait(300)
    ok(await P.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `no sideways overflow on a phone: ${r}`)
  }
  ok([A, B, C, D, E, P].every(x => x.errs.length === 0), 'no script errors ' + [A, B, C, D, E, P].flatMap(x => x.errs).slice(0, 2).join(' | '))
} catch (e) { console.error('TEST CRASH', e); failed++ }
await browser.close(); srv.kill(); fs.rmSync(dir, { recursive: true, force: true })
console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED'); process.exit(failed ? 1 : 0)

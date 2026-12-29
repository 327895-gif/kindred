// Home (public/hs.js homePage): people who are live first, then everyone else, with zero, one and many people, in jsdom against a real server. Run: node tests/home.test.mjs
import { JSDOM, VirtualConsole } from 'jsdom'
import WebSocket from 'ws'
import { spawn } from 'node:child_process'
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'
const PORT = 3232, BASE = 'http://localhost:' + PORT, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hs-home-'))
const srv = spawn('node', ['server/index.js'], { env: { ...process.env, PORT, KINDRED_DATA: dir, MEANING: 'off', SIGNUP_LIMIT: '50', LIVE_ENABLED: '1', SIGNUPS_OPEN: '1' }, stdio: 'ignore' }) // live ON here; Home with live OFF is checked at the end and in switches.test.mjs
process.on('exit', () => { try { srv.kill('SIGKILL') } catch {} })
const wait = ms => new Promise(r => setTimeout(r, ms)); let failed = 0
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) failed++ }
for (let i = 0; i < 80; i++) { try { await fetch(BASE + '/api/health'); break } catch { await wait(100) } }
async function user(h, name) {
  let cookie = ''
  const api = async (m, p, b) => { const r = await fetch(BASE + p, { method: m, headers: { 'content-type': 'application/json', cookie }, body: b ? JSON.stringify(b) : undefined }); const c = r.headers.get('set-cookie'); if (c) cookie = c.split(';')[0]; const j = await r.json().catch(() => ({})); if (r.status !== 200) throw new Error(p + ' ' + r.status + ' ' + j.error); return j }
  await api('POST', '/api/signup', { handle: h, name, password: 'password123', dob: '1990-03-03' }); return { api, get cookie() { return cookie } }
}
try {
  const sam = await user('sam', 'Sam'), ben = await user('ben', 'Ben'), cat = await user('cat', 'Cat')
  const errors = [], vc = new VirtualConsole(); vc.on('jsdomError', e => { if (!/scrollTo|navigation|HTMLMediaElement/i.test(e.message)) errors.push(e.message) }); vc.on('error', m => errors.push(String(m)))
  const dom = await JSDOM.fromURL(BASE + '/', { runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, virtualConsole: vc, beforeParse(w) {
    w.fetch = async (x, o = {}) => fetch(new URL(x, BASE), { ...o, headers: { ...(o.headers || {}), cookie: sam.cookie } })
    w.WebSocket = class extends WebSocket { constructor(x) { super(x, { headers: { cookie: sam.cookie } }) } }
    w.structuredClone = globalThis.structuredClone; w.scrollTo = () => {}; w.confirm = () => true; w.CSS = { escape: s => String(s) } } })
  const w = dom.window, d = w.document, $ = s => d.querySelector('#view ' + s), $$ = s => [...d.querySelectorAll('#view ' + s)]
  const until = async f => { for (let i = 0; i < 80; i++) { try { if (f()) return true } catch {} await wait(50) } return false }
  const text = () => { const c = d.querySelector('#view').cloneNode(true); c.querySelectorAll('footer,.footer').forEach(x => x.remove()); return c.textContent }
  const home = async () => { await w.K.refresh(false); w.go('home'); await wait(30) }, tiles = () => $$('.r3-tile:not(.r3-mine)'), names = () => tiles().map(x => x.querySelector('.r3-under b').textContent)
  const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
  const clean = n => {
    ok(!$('[data-go="create-room"],[data-room],[data-homefilter],[data-hs="place"],[data-hs="place-setup"]') && !/\b0 |\d+ (people )?live|quiet right now/i.test(text()), `${n}: no rooms, locations or live counter`)
    ok(!$('[data-community],[data-post],[data-go="create-community"]') && !/\d+ members?\b/i.test(text()), `${n}: no communities, posts or member counts`)
    ok($$('.button.primary').length <= 1, `${n}: at most one primary button`)
    ok(!d.querySelector('#view').querySelector('form,textarea,input') && !/\b(repl(y|ies)|comments?|threads?|topics?)\b/i.test(text()), `${n}: nothing that reads like a forum`)
  }
  await until(() => w.K?.ready && d.readyState === 'complete')

  // ---------- nobody shows themselves yet ----------
  await home(); clean('nobody')
ok(!tiles().length && /Nobody else is live right now/.test(text()) && $('.button.primary').dataset.live === 'random' && $('.button.primary').dataset.mode === 'foryou' && !!$('[data-live="studio"]') && !!$('[data-live="home-cam"]') && !$('#hmSelf'), 'nobody: nobody is made up; you can start a random chat or go live, and your camera is off')
  $('[data-r3="meet"][data-v="anyone"]').click(); await wait(20); ok($('.button.primary').dataset.mode === 'anyone', 'you choose who random chat finds'); $('[data-r3="meet"][data-v="foryou"]').click()

  // ---------- one person, in words, then with a photo ----------
  await ben.api('PATCH', '/api/me', { name: 'Ben', bio: 'Fixing up my first car.', interests: [] }); await home(); clean('one')
  ok(names().join() === 'Ben' && /Fixing up my first car/.test($('.hm-said').textContent) && !$('.r3-tile img') && $$('.r3-mine [data-hello=open]').length === 1, 'without a photo, their own words are the picture')
  await ben.api('PATCH', '/api/me/appearance', { avatar: PNG }); await home()
  ok($('.r3-tile img')?.getAttribute('src').startsWith('/uploads/') && /Fixing up my first car/.test($('.r3-tile:not(.r3-mine) .hs-desc').textContent), 'with a photo, the photo is large and their words are under the name')
  $('.hm-person').click(); await wait(60); ok(w.eval('route') === 'person-detail' && w.eval('params.id') === 'ben', 'pressing a tile opens that person')

  // ---------- communities and posts exist, and stay off Home ----------
  const cars = (await ben.api('POST', '/api/communities', { name: 'First cars club', description: 'Old cars.', topic: 'Cars', visibility: 'public' })).id
  await ben.api('POST', '/api/posts', { body: 'Nobody here knows brakes yet', communityId: cars }); await home(); clean('with a community and a post')
  ok(!/First cars club|knows brakes/.test(text()), 'a community and its post are not on Home')

  // ---------- order, me, blocks ----------
  await cat.api('PATCH', '/api/me', { name: 'Cat', bio: 'Learning guitar from zero.', interests: [] }); await home()
  ok(names().join() === 'Ben,Cat', 'people with a photo come before people without one')
  await sam.api('PATCH', '/api/me/appearance', { avatar: PNG }); await home()
  ok(!names().includes('Sam'), 'I am not in my own grid')
  await sam.api('POST', '/api/blocks', { id: 'ben', on: true }); await home(); ok(names().join() === 'Cat', 'someone I blocked is gone'); await sam.api('POST', '/api/blocks', { id: 'ben', on: false })

  // ---------- many ----------
  for (let i = 0; i < 20; i++) { const u = await user('person' + i, 'Person ' + i); await u.api('PATCH', '/api/me', { name: 'Person ' + i, bio: 'Baking bread, attempt ' + i, interests: [] }) }
  await home(); clean('many'); ok(tiles().length === 22 && new Set(names()).size === 22, 'many: everyone is there once')

  // ---------- someone goes live ----------
  ok(!$('.hm-live') && $('.hm-h').textContent === 'Not live right now', 'while nobody is live, nobody is shown as live, and the page says so')
  const cam = new WebSocket(BASE.replace('http', 'ws') + '/ws', { headers: { cookie: cat.cookie } }); await new Promise(r => cam.on('open', r))
  cam.send(JSON.stringify({ type: 'available', headline: 'Learning my first song tonight', topics: [], acceptFrom: 'everyone' }))
  ok(await until(() => $('.hm-live')), 'someone who goes live appears on Home by themselves, without a reload')
  ok(names()[0] === 'Cat' && $('.hm-on').textContent === 'Live' && names().filter(n => n === 'Cat').length === 1 && !!$('.hm-live [data-live="meet"]'), 'they are first, marked Live, shown once, and you can say hi'); clean('someone live')
  cam.send(JSON.stringify({ type: 'unavailable' })); ok(await until(() => !$('.hm-live')) && names().includes('Cat'), 'when they stop, the Live mark goes and they are back with everyone else'); cam.close()

  // ---------- under 18 ----------
  w.eval("state.profile.ageBand = 'teen'"); w.render(); ok(!$('[data-live]') && !$('.hm-live') && !/\blive\b/i.test(text()), 'someone under 18 sees nothing live on Home'); w.eval("state.profile.ageBand = 'adult'")

  // ---------- live switched off ----------
  w.eval("K.liveOn = false; state.profile.avatarUrl = ''"); w.render()
  ok(!$('[data-live]') && !$('.hm-h') && tiles().length === 22 && $('.button.primary').textContent === 'Add my photo', 'live off: no live button anywhere, the same people, and the thing to do is add your photo')
  ok(!errors.length, 'no page errors' + (errors[0] ? ': ' + errors[0] : '')); w.close()
} catch (e) { failed++; console.log('TEST CRASH', e) }
console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED'); process.exit(failed ? 1 : 0)

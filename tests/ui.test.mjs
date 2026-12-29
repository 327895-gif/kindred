// KINDRED UI end-to-end test: loads the real site (index.html + public/*.js) in jsdom against a real server and temp DB.
// Drives the prototype's own forms/buttons, with a second account acting live via the API. Run: npm test
import { JSDOM, VirtualConsole, CookieJar } from 'jsdom'
import WebSocket from 'ws'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const PORT = 3202, BASE = 'http://localhost:' + PORT
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kindred-ui-'))
const srv = spawn('node', ['server/index.js'], { env: { ...process.env, PORT, KINDRED_DATA: dir }, stdio: 'ignore' })
process.on('exit', () => { try { srv.kill() } catch {} }) // never leave a server holding the port after a crash
const wait = ms => new Promise(r => setTimeout(r, ms))
let failed = 0
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) failed++ }
for (let i = 0; i < 40; i++) { try { await fetch(BASE + '/api/health'); break } catch { await wait(100) } }

// ---- second account (Ben) driven through the API ----
let benCookie = ''
async function ben(method, p, body) {
  const r = await fetch(BASE + p, { method, headers: { 'content-type': 'application/json', cookie: benCookie }, body: body ? JSON.stringify(body) : undefined })
  const sc = r.headers.get('set-cookie'); if (sc) benCookie = sc.split(';')[0]
  let j = {}; try { j = await r.json() } catch {}; return { s: r.status, j }
}

// ---- browser for Ana ----
const errors = []
const vc = new VirtualConsole(); vc.on('jsdomError', e => { if (!/scrollTo|navigation|HTMLMediaElement/i.test(e.message)) errors.push(e.message) }); vc.on('error', m => errors.push(String(m)))
let cookie = ''
const dom = await JSDOM.fromURL(BASE + '/', {
  runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, virtualConsole: vc,
  beforeParse(w) {
    w.fetch = async (u, o = {}) => { const r = await fetch(new URL(u, BASE), { ...o, headers: { ...(o.headers || {}), cookie } }); const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0]; return r }
    w.WebSocket = class extends WebSocket { constructor(u) { super(u, { headers: { cookie } }) } }
    Object.defineProperty(w.navigator, 'mediaDevices', { value: { getUserMedia: async () => ({ getTracks: () => [], getAudioTracks: () => [], getVideoTracks: () => [] }) } })
    w.structuredClone = globalThis.structuredClone; w.scrollTo = () => {}; w.confirm = () => true
    w.CSS = { escape: s => String(s).replace(/[^a-zA-Z0-9_-]/g, c => '\\' + c) }
  }
})
const w = dom.window, d = w.document
const G = n => w.eval(n)
const $ = s => d.querySelector(s), $$ = s => [...d.querySelectorAll(s)]
const text = () => d.querySelector('#view')?.textContent || ''
const setv = (sel, v) => { const el = typeof sel === 'string' ? $(sel) : sel; el.value = v; el.dispatchEvent(new w.Event('input', { bubbles: true })) }
const submit = f => f.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }))
const click = el => el.dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true }))
const until = async (fn, ms = 4000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (fn()) return true } catch {} await wait(50) } return false }
const goto = async (r, p) => { w.go(r, p); await wait(60) }

try {
  ok(await until(() => $('#authWrap')), 'signed-out visitors see the sign-in screen, not the app')
  ok(d.body.classList.contains('booting'), 'app content is hidden until sign-in')
  click($('[data-k="auth-mode"][data-mode="signup"]')); await wait(50)
  const f = $('#authBox'); f.querySelector('[name=handle]').value = 'ana'; f.querySelector('[name=dob]').value = '1995-05-05'; f.querySelector('[name=name]').value = 'Ana'; f.querySelector('[name=password]').value = 'password123'
  submit(f)
  ok(await until(() => !$('#authWrap') && !d.body.classList.contains('booting')), 'sign-up through the form signs you in')
  // onboarding: interests -> location -> photo/bio
  ok(await until(() => d.readyState === 'complete' && /Nobody else is live right now/.test(text())) && !$('#hsOnboard'), 'a new account lands on Home, and setup is not forced')
  ok(!$('input[name=filter-interest]'), 'no preset interest list in the filter drawer')
  G('go')('explore'); click($('.app-header .brand')); await wait(30); ok(G('route') === 'home', 'the logo goes Home')
  w.hsOnboard()
  ok(await until(() => !!$('#hsOnboard') && /Been into anything lately/.test($('#hsOnboard').textContent)), 'setup starts with one small thing')
  ok(!$('[data-hs2="ob-int"][data-t="Music"]') && !$('[data-hs2="ob-int"][data-t="Basketball"]'), 'no preset category list: on an empty site there are no made-up suggestions')
  click($('[data-hs2="ob-next"]')); await wait(30)
  ok(!!$('#hsOnboard') && /Write a line about what you love/.test($('#obErr').textContent), 'Continue needs your own words or one specific thing')
  setv('#obAdd', 'Music'); $('[data-hs2form="ob-add"]').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await wait(30)
  ok(/is a big one. Which music\?/.test($('#hsOnboard').textContent), 'a broad word gets a friendly "which one?" nudge (still allowed)')
  setv('#obBio', 'Here for walks and records')
  setv('#obAdd', 'Film'); $('[data-hs2form="ob-add"]').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await wait(30)
  ok($('#obBio').value === 'Here for walks and records' && $$('.hs-ob-mine .chip').length === 2, 'adding things keeps what you wrote; both things are shown')
  click($('[data-hs2="ob-next"]')); await wait(50)
  ok(/Where are you/.test($('#hsOnboard').textContent) && !!$('#obCountry'), 'step 2 asks for a location')
  click($('[data-hs2="ob-next"]')); await wait(50)
  ok(/Choose a country/.test($('#obErr').textContent), 'sharing a location without a country is refused with a clear message')
  $('input[name=obShare][value=none]').checked = true; click($('[data-hs2="ob-next"]')); await wait(50)
  ok(/Put a face to the name/.test($('#hsOnboard').textContent) && !!$('[data-hs2="ob-cam"]'), 'step 3 offers the camera or an upload for a profile picture')
  click($('[data-hs2="ob-next"]'))
  ok(await until(() => !$('#hsOnboard') && G('state').profile.onboarded === true), 'Finish saves and closes the setup')
  ok(G('state').profile.interests.join(',') === 'Music,Film' && G('state').profile.bio === 'Here for walks and records', 'interests and bio from the setup are saved')
  await goto('home'); ok(/Nobody else is live right now/.test(text()) && !$('#view [data-person]'), 'Home on an empty site shows no people and no posts (nothing made up), and says what to do')
  ok(G('people').length === 1 && G('people')[0].id === 'ana', 'the only person in the system is Ana herself')
  ok(G('basePosts').length === 0 && G('groups').length === 0 && G('events').length === 0, 'no seeded posts, communities or events exist')

  // Ben arrives and acts; Ana's open page should update by itself
  await ben('POST', '/api/signup', { dob: '1995-05-05', handle: 'ben', name: 'Ben', password: 'password123', interests: ['Music', 'Games'] })
  const bc = (await ben('POST', '/api/communities', { name: 'Tape Loops', description: 'Looping things', topic: 'Music' })).j
  const bp = (await ben('POST', '/api/posts', { title: 'Four track experiments', body: 'Recorded this on cassette last night.', communityId: bc.id })).j
  await goto('explore')
  ok(await until(() => /Four track experiments/.test(text())), 'Ben\u2019s post appears on Ana\u2019s Explore feed (live update, no reload)')
  await goto('communities')
  ok(await until(() => [...$$('.cm-card')].some(x => /Tape Loops/.test(x.textContent) && !!x.querySelector('.cm-who [aria-label="Ben"]'))), 'Ben\u2019s community appears with the person who is really in it')

  // join -> detail -> chat
  click($(`[data-join="${bc.id}"]`))
  ok(await until(() => G('route') === 'community-detail' && /Tape Loops/.test(text())), 'Join leads to the community detail page')
  ok(G('state').joined.includes(bc.id) && $$('.side-community').length === 1, 'community appears in Ana\u2019s sidebar list')
  click($('[data-communitytab="members"]')); await wait(60)
  ok(/Ana/.test(text()) && /Ben/.test(text()) && !/Join this community to see/.test(text()), 'Members tab lists the two real members')
  click($('.pl-room[data-place]')); ok(await until(() => G('route') === 'place' && $('#plSay') && /Nobody has said anything yet/.test(text())), 'the front room opens')
  setv('#plSay input[name=text]', 'hello from ana'); submit($('#plSay'))
  ok(await until(() => /hello from ana/.test(text())), 'community chat message is sent and shown')
  await ben('POST', `/api/communities/${bc.id}/messages`, { text: 'hey ana!' })
  ok(await until(() => /hey ana!/.test(text())), 'Ben\u2019s chat message arrives live')

  // post detail, comment, reply, like, save
  await goto('post-detail', { id: bp.id })
  setv('#commentInput', 'sounds great'); submit($('#commentForm'))
  ok(await until(() => /sounds great/.test(text())), 'comment posts')
  click($('[data-reply-toggle="0"]')); setv($('#replyBox-0 input[name=replyText]'), 'agreed'); submit($('#replyBox-0 form'))
  ok(await until(() => /agreed/.test(text())), 'threaded reply posts under the comment')
  click($(`[data-like="${bp.id}"]`)); await wait(200)
  ok((await ben('GET', '/api/bootstrap')).j.basePosts.find(p => p.id === bp.id).likes === 1, 'like is stored on the server and visible to Ben')
  await w.K.api('POST', `/api/posts/${bp.id}/save`, { on: true }); await w.K.refresh(false); await goto('saved')
  ok(/Four track experiments/.test(text()), 'something saved before boards existed is still on the Saved page')

  // create a post (text) from the composer
  await goto('create-post'); setv('#postTitle', 'My first post'); setv('#postBody', 'Hello Kindred'); submit($('#newPostForm'))
  ok(await until(() => G('route') === 'explore' && /My first post/.test(text())), 'creating a post lands on Explore with the post shown')
  ok((await ben('GET', '/api/bootstrap')).j.basePosts.some(p => p.title === 'My first post'), 'Ben can see Ana\u2019s post')

  // communities + events + rooms creation
  await goto('create-community'); setv('#newCommunityName', 'Night Walkers'); setv('#newCommunityDesc', 'Walks after dark'); setv('#newCommunityTopic', 'Outdoors'); submit($('#newCommunityForm'))
  ok(await until(() => G('route') === 'community-detail' && /Night Walkers/.test(text())), 'creating a community opens its detail page')
  await goto('create-event'); setv('#newEventName', 'Lantern walk'); setv('#newEventDescription', 'Meet at the bridge'); setv('#newEventDate', '2030-05-01T19:30'); setv('#newEventCountry', ''); submit($('#newEventForm')); await wait(300)
  ok(G('route') === 'create-event' && G('events').length === 0, 'an in-person event without a country is not created')
  setv('#newEventCountry', 'GB'); setv('#newEventCity', 'Leeds'); setv('#newEventLocation', 'the bridge'); submit($('#newEventForm'))
  ok(await until(() => G('route') === 'event-detail' && /Lantern walk/.test(text()) && /Leeds, United Kingdom/.test(text())), 'creating an in-person event opens it with its town and country')
  setv('#eventDiscussionInput', 'bring a torch'); submit($('#eventDiscussionForm'))
  ok(await until(() => /bring a torch/.test(text())), 'event discussion accepts messages')
  const evId = G('currentEvent').id
  await ben('POST', `/api/events/${evId}/rsvp`, { status: 'interested' })
  ok(await until(() => /1 interested/.test(text()) && /1 going/.test(text())), 'Interested is counted separately from Going')
  await ben('POST', `/api/events/${evId}/rsvp`, { status: 'going' })
  ok(await until(() => /2 going/.test(text()) && $$('.hs-faces-row [data-person]').map(b => b.dataset.person).join() === 'ana,ben'), 'switching to Going moves Ben into the Going faces (Ana is host)')
  await goto('create-room'); setv('#roomTitle', 'Late chat'); $$('input[name=roomType]').find(i => i.value === 'small').checked = true; $('input[name=roomType][value=small]').dispatchEvent(new w.Event('change', { bubbles: true })); setv('#roomCapacity', '4'); submit($('#newRoomForm'))
  ok(await until(() => G('route') === 'room-detail' && !!$('#roomTiles') && /Late chat/.test($('#liveOverlay').textContent)), 'creating a room auto-joins you as its host (in-room screen opens)')
  ok(await until(() => /1 \/ 4 participants/.test($('#roomWho')?.textContent || '')), 'in-room header shows participants/capacity (1 / 4) with the host-chosen capacity')
  ok(!!$('[data-live="room-lock"]') && !!$('[data-live="room-end"]'), 'the host sees Lock and End room controls')
  click($('[data-live="room-leave"]'))
  ok(await until(() => !$('#liveOverlay') && /1 \/ 4|0 \/ 4/.test(text())), 'leaving returns to the room detail page')

  // messages
  await ben('POST', '/api/messages', { to: 'ana', text: 'hi from ben' })
  await goto('messages')
  ok(await until(() => /hi from ben/.test(text())), 'a DM from Ben shows in Ana\u2019s inbox')
  setv('#dmInput', 'hi ben'); submit($('#dmForm'))
  ok(await until(() => /hi ben/.test(text())), 'Ana\u2019s reply is sent')
  ok((await ben('GET', '/api/bootstrap')).j.messages.ana.some(m => m[1] === 'hi ben'), 'Ben receives it')
  await goto('person-detail', { id: 'ben' })
  click($('[data-action="message-person"]')); ok(await until(() => G('route') === 'messages'), 'Message button from a profile opens the conversation')

  // notifications + settings + profile
  await goto('notifications')
  ok(await until(() => /Ben/.test(text())), 'notifications page lists real notifications')
  ok(G('state').notifications.some(n => n.by === 'ben') && !!$('.nt[data-kind] img'), 'a notification knows who it is from, so it can show their face')
  await goto('settings'); ok(G('route') === 'settings-account' && !!$('[data-kform=pwForm]') && !!$('[data-kform=delForm]') && !!$('#hsEmail'), 'Settings opens on your account: email, password and deleting it')
  for (const r of ['settings-privacy', 'settings-discovery', 'settings-notifications', 'settings-appearance', 'settings-blocked', 'settings-safety']) { await goto(r); const dead = [...d.querySelectorAll('.settings-content :is(input:not([type=hidden]),button)')].filter(x => x.disabled || x.dataset.action === 'demo-only' || (x.type === 'checkbox' && !(x.dataset.setting in G('state').settings))); ok(!dead.length, r + ': nothing on it is only for show') }
  await goto('search'); ok(!/Searching/.test(text()), 'search with nothing typed does not search for ever')
  await goto('settings-privacy'); const tog = $('[data-setting="allowMessages"]'); tog.checked = false; tog.dispatchEvent(new w.Event('change', { bubbles: true })); await wait(250)
  ok(G('state').settings.allowMessages === false, 'settings toggle changes local state')
  await goto('edit-profile'); setv('#editName', 'Ana B'); setv('#editInterests', 'Music, Film, Gardening'); submit($('#editProfileForm'))
  ok(await until(() => G('route') === 'profile' && /Ana B/.test(text()) && /Gardening/.test(text())), 'profile edit persists and shows')
  // nearby: Ana sets her town; Ben is in another country
  await ben('PATCH', '/api/me/location', { country: 'FR', city: 'Lyon', share: 'city' })
  await goto('edit-profile'); setv('#editCountry', 'GB'); $('#editCountry').dispatchEvent(new w.Event('change', { bubbles: true })); setv('#editCity', 'Leeds')
  $('input[name=editLocShare][value=city]').checked = true; submit($('#editProfileForm'))
  ok(await until(() => G('route') === 'profile' && /Leeds/.test(text()) && /United Kingdom/.test(text())), 'location saved from Edit profile and shown on the profile')
  ok(!!d.querySelector('#sidebar [data-k="logout"]'), 'Log out is in the menu behind your face')
  await goto('explore')
  ok(await until(() => /Four track experiments/.test(text()) && !!$('[data-r3="explore"][data-v="near"]')), 'Explore has a Near me tab')
  click($('[data-r3="explore"][data-v="near"]'))
  ok(await until(() => !/Four track experiments/.test(text()) && /My first post/.test(text()) && /Leeds/.test(text())), 'Near me hides Ben\u2019s post (Lyon) and keeps Ana\u2019s own')
  click($('[data-r3="explore"][data-v="for-you"]'))
  ok(await until(() => /Four track experiments/.test(text())), 'For you shows everything again')
  { const it = $('.r3-card[data-item="' + bp.id + '"]'); click(it.querySelector('[data-r3="dots"]')); await wait(20); click(d.querySelector('#r3Pop [data-r3="less"]'))
    ok(await until(() => !/Four track experiments/.test(text())), '"Less of this" takes it off the page at once'); await w.K.api('DELETE', '/api/me/recs'); await goto('home'); await w.K.refresh(false); await goto('explore') }
  { click($('.r3-card[data-item="' + bp.id + '"] [data-r3="save"]')); await wait(20); const f = d.querySelector('#r3Pop form'); f.elements.n.value = 'tapes'; submit(f)
    ok(await until(() => G('state').shelves?.some(x => x.name === 'tapes') && $('.r3-card[data-item="' + bp.id + '"] .r3-save').textContent === 'Saved'), 'Save puts it on a new board without leaving the page')
    await goto('profile'); ok(/tapes/.test($('.r3-board').textContent), 'and the board is on your profile') }
  await ben('POST', '/api/events', { title: 'Online quiz', description: 'Trivia night', mode: 'online', venue: 'a room' })
  await ben('POST', '/api/events', { title: 'Paris picnic', description: 'Bring food', mode: 'in-person', country: 'FR', city: 'Paris', venue: 'Parc' })
  await goto('events')
  ok(await until(() => /Lantern walk/.test(text()) && /Online quiz/.test(text()) && /Paris picnic/.test(text())), 'Events shows every event under Anywhere')
  click($('[data-hs="place"][data-p="city"]'))
  ok(await until(() => /Lantern walk/.test(text()) && !/Online quiz/.test(text()) && !/Paris picnic/.test(text())), 'the Leeds chip on Events shows only in-person events in Leeds')
  click($('[data-hs="place"][data-p="anywhere"]')); await wait(50)
  click($('[data-hs2="rsvp"][data-s="interested"]'))
  ok(await until(() => G('events').some(e => e.hostId === 'ben' && e.myStatus === 'interested')), 'the Interested button on an event card works')
  await goto('settings-appearance'); setv('#accentColor', '#84c7df'); $('#accentColor').dispatchEvent(new w.Event('change', { bubbles: true })); await wait(250)

  // block flow
  await goto('person-detail', { id: 'ben' }); click($('[data-k="block"]'))
  ok(await until(() => !G('people').some(p => p.id === 'ben')), 'blocking removes the person from Ana\u2019s world')
  await until(() => w.eval('route') === 'home') // Block finishes by going Home; wait for that, like a person would, before moving on
  await goto('settings-blocked'); ok(/Ben/.test(text()) && !!$('[data-k="unblock"]'), 'blocked list shows Ben with an Unblock button')
  click($('[data-k="unblock"]')); ok(await until(() => G('people').some(p => p.id === 'ben')), 'unblocking restores him')

  // live presence: Ben goes live over his own websocket; Ana sees him and presses Meet
  const bws = await new Promise(res => { const x = new WebSocket(`ws://localhost:${PORT}/ws`, { headers: { cookie: benCookie } }); const log = []; x.on('message', m => log.push(JSON.parse(m))); x.on('open', () => res({ x, log })) })
  bws.x.send(JSON.stringify({ type: 'available' }))
  await goto('person-detail', { id: 'ben' })
  ok(await until(() => /Live now/.test(text()) && !!$('[data-live="meet"]')), 'Ben going live puts a Meet button on his page')
  click($('[data-live="meet"]'))
  ok(await until(() => !!$('#hsStudio') && !!$('#hsStudioForm')), 'Meet while not live opens the Go Live studio first')
  setv('#hsHeadline', 'Up for a chat about film'); submit($('#hsStudioForm'))
  ok(await until(() => !$('#hsStudio') && !!$('#hsDock')), 'going live closes the studio and shows the live dock')
  ok(await until(() => bws.log.some(m => m.type === 'incoming' && m.from.userId === 'ana' && m.from.headline === 'Up for a chat about film')), 'after going live, the Meet request reaches Ben with Ana’s headline (nothing is simulated)')
  bws.x.send(JSON.stringify({ type: 'respond', to: bws.log.find(m => m.type === 'incoming').from.id, accept: false }))
  ok(await until(() => G('HSLive').state().pendingOut === null), 'Ben declining clears Ana’s pending request')
  // Ben requests Ana: it lands in her dock queue with Accept/Decline
  const anaConn = bws.log.filter(m => m.type === 'presence').map(m => m.people.find(p => p.userId === 'ana')).filter(Boolean).pop()
  ok(!!anaConn, 'Ana appears in Ben’s live list after going live')
  bws.x.send(JSON.stringify({ type: 'request', to: anaConn.id }))
  ok(await until(() => !!$('#hsDock [data-live="accept"]') && /Ben/.test($('#hsDock').textContent)), 'Ben’s request appears in Ana’s live dock queue with Accept')
  click($('#hsDock [data-live="decline"]'))
  ok(await until(() => bws.log.some(m => m.type === 'declined')), 'Decline from the dock reaches Ben')
  click($('#hsDock [data-live="stop"]'))
  ok(await until(() => !$('#hsDock')), 'Stop ends being live and removes the dock')
  bws.x.close()

  // reload keeps the session and the data (server is the source of truth)
  const before = G('basePosts').length
  await w.K.refresh(); ok(G('basePosts').length === before && before >= 2, 'data is reloaded from the server, not browser storage')
  ok(!Object.keys(w.localStorage).some(k => /kindred-demo/.test(k)), 'no content is stored in browser localStorage')

  // route sweep + no leftover sample content anywhere
  const routes = ['home', 'explore', 'communities', 'events', 'messages', 'profile', 'saved', 'notifications', 'search', 'safety', 'about', 'terms', 'privacy-policy', 'guidelines', 'report', 'create-post', 'create-community', 'create-event', 'create-room', 'edit-profile', 'settings', 'settings-account', 'settings-privacy', 'settings-discovery', 'settings-connections', 'settings-notifications', 'settings-appearance', 'settings-blocked', 'settings-safety']
  const bad = []; const seeded = /moriya|void\.exe|valentine|sora\.wav|vhs\.val|Quiet Listening Room|Small Art Exchange|Old Web Preservation|Night Sky Club/i
  for (const r of routes) { try { w.go(r, r === 'search' ? { q: 'a' } : {}); await wait(30); await until(() => !$('#view [aria-busy="true"]')); if (seeded.test(d.body.textContent)) bad.push(r + ':seeded'); if ((d.querySelector('#view')?.innerHTML.length || 0) < 150) bad.push(r + ':empty') } catch (e) { bad.push(r + ':' + e.message) } }
  ok(bad.length === 0, 'all ' + routes.length + ' pages render with no errors and no sample content' + (bad.length ? ' -> ' + bad.join(', ') : ''))
  for (const id of ['events', 'communities']) { await goto(id); ok(!/undefined|NaN|\[object/.test(text()), id + ' page has no undefined/NaN text') }

  // logout
  await goto('settings-account'); click($('[data-k="logout"]'))
  ok(await until(() => !!$('#authWrap')), 'log out returns to the sign-in screen')
  // sign back in as Ana
  const fl = $('#authBox'); fl.querySelector('[name=handle]').value = 'ana'; fl.querySelector('[name=password]').value = 'password123'; submit(fl)
  ok(await until(() => !$('#authWrap') && G('state').profile.name === 'Ana B'), 'signing back in restores the account and its data')
  ok(errors.length === 0, 'no script errors in the browser' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''))
} catch (e) { console.error('TEST CRASH', e, errors.slice(0, 5)); failed++ }
try { w.close() } catch {}
srv.kill(); fs.rmSync(dir, { recursive: true, force: true })
console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED'); process.exit(failed ? 1 : 0)

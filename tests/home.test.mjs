// Home (public/hs.js homePage + bootstrap().home) with zero, one and twenty communities, in jsdom against a real server. Run: node tests/home.test.mjs
import { JSDOM, VirtualConsole } from 'jsdom'
import WebSocket from 'ws'
import { spawn } from 'node:child_process'
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'
const PORT = 3232, BASE = 'http://localhost:' + PORT, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hs-home-'))
const srv = spawn('node', ['server/index.js'], { env: { ...process.env, PORT, KINDRED_DATA: dir, MEANING: 'off', SIGNUP_LIMIT: '50', LIVE_ENABLED: '1', SIGNUPS_OPEN: '1' }, stdio: 'ignore' }) // live ON: Home must leave it out anyway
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
  const home = async () => { await w.K.refresh(false); w.go('home'); await wait(30) }, heads = () => $$('.hm-sec>h2').map(x => x.textContent)
  const clean = n => {
    ok(!$('[data-live],[data-go="create-room"],[data-room],[data-homefilter],[data-hs="place"],[data-hs="place-setup"],[data-action="open-filters"]') && !/live now|people live|quiet right now|talk to someone|go live|start a room/i.test(text()), `${n}: no live counter, rooms, filters or location, even with live switched on`)
    ok(!/\d+ members?\b/i.test(text()), `${n}: no member counts`)
    ok($$('.button.primary').length === 1, `${n}: one primary button (${$$('.button.primary').map(b => b.textContent)})`)
    ok($$('.hm-sec').every(s => s.querySelector('.hm-news,.hm-card')), `${n}: no empty sections`)
  }
  await until(() => w.K?.ready && d.readyState === 'complete')

  // ---------- zero communities ----------
  await home(); clean('zero')
  ok($$('button').filter(b => !b.closest('footer,.footer')).length === 1 && $('[data-go="create-community"]').textContent === 'Start one', 'zero: exactly one thing to do, start the first community')
  ok(!/Browse communities/.test(d.querySelector('#sidebar').textContent) && d.querySelector('#sidebarCommunities').parentElement.hidden, 'the sidebar has no second way to Communities, and no empty "Your communities"')

  // ---------- one community ----------
  const cars = (await ben.api('POST', '/api/communities', { name: 'Fixing up our first cars', description: 'Old cars, small budgets, learning as we go.', topic: 'Cars', visibility: 'public' })).id
  await home(); clean('one, no posts yet')
  ok($('h1').textContent === 'Fixing up our first cars' && /small budgets/.test(text()) && /Nobody has posted here yet/.test(text()) && !!$('#homeAdd'), 'one: its name, purpose and an input are right there, and it says plainly that nobody has posted')
  const brakes = (await ben.api('POST', '/api/posts', { body: 'Nobody here knows brakes yet. Where do I start?', communityId: cars })).id
  await home(); ok(/knows brakes/.test($('.hm-latest').textContent) && !heads().length, 'one: its latest real post is shown once, not repeated further down')
  const t = $('#homeAdd'); t.value = 'I have a spare jack'; t.dispatchEvent(new w.Event('input', { bubbles: true })); await cat.api('POST', '/api/communities', { name: 'Beginner guitar', description: 'Learning from zero.', topic: 'Guitar', visibility: 'public' })
  await until(() => w.eval('groups.length') === 2); w.render(); ok($('h1').textContent === 'Fixing up our first cars' && $('#homeAdd').value === 'I have a spare jack', 'what you are typing, and the community you are typing in, stay put when something new happens')
  ok(/joins you/.test($('.hm-feat').textContent), 'it says that posting joins you')
  ok($('.hm-home').lastElementChild.matches('.dk-setup'), 'setup is offered last, and not forced')
  $('form[data-hs="home-add"]').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }))
  ok(await until(() => /spare jack/.test($('.hm-latest').textContent)) && w.eval('state.joined').includes(cars) && $('#homeAdd').value === '' && !/joins you/.test($('.hm-feat').textContent), 'posting from Home joins you, posts it there, and empties the box')

  // ---------- replies and news ----------
  const mine = w.eval("basePosts.find(p=>p.own).id")
  await ben.api('POST', `/api/posts/${mine}/comments`, { text: 'Could I borrow it on Saturday?' }); await home()
  ok(heads()[0] === 'Replies and news' && /Ben replied to your post/.test($('.hm-news').textContent) && /borrow it on Saturday/.test(text()) && $('.hm-home').firstElementChild.contains($('.hm-news')), 'a reply to me is the first thing on Home, in their words')
  await cat.api('POST', '/api/posts', { body: 'My cat knocked the router over again' }); await home()
  ok(!/Cat posted/.test(text()) && heads().includes('Nobody has answered these yet') && /router/.test($('.hm-grid.three').textContent), 'a stranger is not news, but their unanswered post is offered')
  await sam.api('POST', '/api/follow', { id: 'cat', on: true }); await home()
  ok(/Cat posted/.test(text()) && (text().match(/knocked the router/g) || []).length === 1, 'once followed, it is news, and shown once')
  await sam.api('POST', `/api/posts/${mine}/comments`, { text: 'Yes, come by at ten' }); await home(); ok(!/replied to your post/.test(text()), 'a reply you have answered goes away')
  await sam.api('POST', `/api/posts/${brakes}/comments`, { text: 'Start with the pads' }); await cat.api('POST', '/api/communities', { name: 'Private club', description: 'Secret things.', topic: 'x', visibility: 'private' }).then(r => cat.api('POST', '/api/posts', { body: 'members only text', communityId: r.id }))
  await home(); ok(!/Private club|members only/.test(text()), 'a private community you are not in is not shown')
  const { id: dm } = await ben.api('POST', '/api/posts', { body: 'Changed my first oil filter' }); await home(); ok(!/Ben posted/.test(text()), 'someone I never spoke to is not news')
  await ben.api('POST', '/api/messages', { to: 'sam', text: 'hi' }); await home(); ok(!/Ben posted/.test(text()), 'nor is someone who only wrote to me')
  await sam.api('POST', '/api/messages', { to: 'ben', text: 'hello' }); await home(); ok(/Ben posted/.test(text()), 'someone I have talked with is')
  await sam.api('POST', '/api/blocks', { id: 'ben', on: true }); await home(); ok(!/Ben|oil filter/.test(text()), 'someone I blocked is gone from every section'); await sam.api('POST', '/api/blocks', { id: 'ben', on: false })

  // ---------- twenty communities ----------
  const names = ['Balcony vegetables', 'Bike repair for beginners', 'Learning Spanish slowly', 'Couch to 5k', 'Home bread', 'Old laptops', 'Board games on weeknights', 'Sewing repairs', 'First time landlords', 'Night shift nurses', 'Budget cooking', 'Chess openings', 'Dog training', 'Watercolour basics', 'Guitar pedals', 'Garden ponds', 'Model trains']
  for (const [i, n] of names.entries()) { const u = i % 2 ? ben : cat, id = (await u.api('POST', '/api/communities', { name: n, description: 'For people trying ' + n.toLowerCase() + '.', topic: n, visibility: 'public' })).id; if (i < 15) await u.api('POST', '/api/posts', { body: `First question about ${n.toLowerCase()}`, communityId: id }) }
  w.go('explore'); await home(); clean('twenty')
  ok(w.eval('groups.length') >= 20 && $$('.hm-comm').length === 9 && $$('.hm-comm').every(x => x.querySelector('.hm-line')), `twenty: ${$$('.hm-comm').length} more communities, every one through a real post (15 have posts, 6 of those are already higher up)`)
  const ids = $$('[data-post]').map(x => x.dataset.post), askers = $$('.hm-grid.three [data-person]').map(x => x.dataset.person)
  ok(new Set(ids).size === ids.length, 'twenty: no post appears twice'); ok(askers.length > 1 && new Set(askers).size === askers.length, 'twenty: the unanswered posts are from different people')
  ok($('h1').textContent === 'Fixing up our first cars', 'twenty: the one you are in is still the one on show')
  ok(!errors.length, 'no page errors' + (errors[0] ? ': ' + errors[0] : '')); w.close()
} catch (e) { failed++; console.log('TEST CRASH', e) }
console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED'); process.exit(failed ? 1 : 0)

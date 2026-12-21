// hellosame Connection Lattice: algorithm properties (pure) + the server endpoints that let people inspect and correct it.
// The small populations below exist ONLY inside this test (they are test fixtures, never written to data/).
import { spawn } from 'node:child_process'
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'
import * as L from '../server/lattice.js'
import * as Rec from '../server/recs.js'

let failed = 0
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) failed++ }

// ---------------- 1. graph building ----------------
{
  const g = L.build({ profiles: [['Silent Hill 3', 'Synths'], ['Ambient', 'Urban exploration'], ['Football'], ['Music'], ['Music', 'Football']],
    vibes: [{ user: 'a', concept: 'Silent Hill 3', facet: 'atmospheric' }, { user: 'b', concept: 'Silent Hill 3', facet: 'atmospheric' }, { user: 'c', concept: 'Ambient', facet: 'atmospheric' }, { user: 'd', concept: 'Urban exploration', facet: 'atmospheric' }] })
  const v = L.ppr(g, new Map([['silent hill 3', 1]]))
  ok(v.has('ambient') && v.has('urban exploration'), 'Silent Hill 3 reaches Ambient and Urban exploration through people\u2019s vibe tags (no LLM, no shared category)')
  ok(![...v.keys()].some(L.isBridge), 'vibe/family bridge nodes never appear as recommendations themselves')
  const p = L.bestPath(g, ['Silent Hill 3'], ['Ambient'])
  ok(p && p.via === 'atmospheric' && p.src.includes('vibes'), 'the explanation names the path and its evidence (vibe "atmospheric", from people\u2019s tags)')
  const one = L.build({ vibes: [{ user: 'a', concept: 'Pottery', facet: 'calm' }] }), many = L.build({ vibes: 'abcdef'.split('').map(u => ({ user: u, concept: 'Pottery', facet: 'calm' })) })
  ok(many.adj.get('pottery').get('f:calm').w > one.adj.get('pottery').get('f:calm').w, 'more people agreeing on a vibe = a stronger, more confident link')
  const dupe = L.build({ vibes: [1, 2, 3, 4].map(() => ({ user: 'same', concept: 'Pottery', facet: 'calm' })) })
  ok(Math.abs(dupe.adj.get('pottery').get('f:calm').w - one.adj.get('pottery').get('f:calm').w) < 1e-9, 'one person voting many times counts once')
  ok(!L.build({ vibes: [{ user: 'a', concept: 'Pottery', facet: 'you are stupid' }] }).adj.get('pottery')?.has('f:you are stupid'), 'only the fixed vibe list is accepted (no free text)')
  const co1 = L.build({ profiles: [['Chess', 'Jazz']] }), co3 = L.build({ profiles: [['Chess', 'Jazz'], ['Chess', 'Jazz'], ['Chess', 'Jazz'], ['Football']] })
  ok(!co1.adj.get('chess')?.has('jazz') && co3.adj.get('chess')?.get('jazz')?.src.has('profiles'), 'co-occurrence needs at least 2 people before it becomes a link (one profile proves nothing)')
  const cn = L.build({ connections: [[['Knitting'], ['Climbing']], [['Knitting'], ['Climbing']], [['Knitting', 'Tea'], ['Climbing']]] })
  ok(cn.adj.get('knitting')?.get('climbing')?.src.has('connections'), 'people into Knitting who keep getting on with people into Climbing create a Knitting\u2013Climbing link')
  const w = L.ppr(g, new Map([['silent hill 3', 1], ['football', 1]])); const tot = [...w.values()].reduce((a, b) => a + b, 0)
  ok(tot <= 1.0001 && tot > 0 && JSON.stringify([...L.ppr(g, new Map([['silent hill 3', 1]]))]) === JSON.stringify([...v]), 'PageRank mass is bounded and the result is deterministic')
  ok(L.ppr(g, new Map()).size === 0, 'no interests = empty vector (no made-up taste)')
  // Illusions questioned whether ppr() is real Personalized PageRank. It is the series form r = a * sum_h (1-a)^h (P^T)^h s0,
  // truncated at PARAMS.hops. Check against the classic recurrence r <- a*s0 + (1-a)*P^T r with the same truncation.
  {
    const seeds = new Map([['silent hill 3', 1]]), a = L.PARAMS.restart, H = L.PARAMS.hops
    let r = new Map([['silent hill 3', a]]), walk = new Map([['silent hill 3', 1]])
    for (let h = 1; h <= H; h++) { const nx = new Map(); for (const [n, m] of walk) { const nb = g.adj.get(n); if (!nb) continue; let sw = 0; for (const e of nb.values()) sw += e.w; for (const [x, e] of nb) nx.set(x, (nx.get(x) || 0) + (1 - a) * m * e.w / sw) } for (const [x, m] of nx) r.set(x, (r.get(x) || 0) + a * m); walk = nx }
    let power = new Map(); for (let it = 0; it < H + 1; it++) { const nx = new Map([['silent hill 3', a]]); for (const [n, m] of power) { const nb = g.adj.get(n); if (!nb) continue; let sw = 0; for (const e of nb.values()) sw += e.w; for (const [x, e] of nb) nx.set(x, (nx.get(x) || 0) + (1 - a) * m * e.w / sw) } power = nx }
    const mine = L.ppr(g, seeds, { bridges: true, keep: 1e9 }), maxDiff = Math.max(...[...power].filter(([k]) => mine.has(k)).map(([k, v]) => Math.abs(v - mine.get(k))))
    ok(maxDiff < 1e-12 && [...power.keys()].every(k => mine.has(k) || power.get(k) < 1e-15), 'ppr() equals classic power-iteration PageRank with restart (same truncation), max difference ' + maxDiff.toExponential(1))
  }
}

// ---------------- 2. rarity ----------------
{
  const profiles = [...Array(20)].map((_, i) => i < 2 ? ['Music', 'Silent Hill 3'] : ['Music'])
  const g = L.build({ profiles })
  ok(L.idf(g, 'silent hill 3') > L.idf(g, 'music') + 0.8 && L.idf(g, 'never seen') <= 2.5, 'rare interests weigh more than common ones; the weight is capped at 2.5')
  const rare = L.direct(g, ['Music', 'Silent Hill 3'], ['Silent Hill 3']), common = L.direct(g, ['Music', 'Silent Hill 3'], ['Music'])
  ok(rare.v > common.v * 1.5 && rare.rare.includes('silent hill 3'), 'sharing the rare interest counts far more than sharing the common one')
}

// ---------------- 3. diversity ----------------
{
  const people = [
    ...['a1', 'a2', 'a3', 'a4', 'a5'].map((id, i) => ({ id, s: 5 - i * 0.05, interests: ['Football', 'Gym', 'Basketball'] })),
    { id: 'b1', s: 4.6, interests: ['Pottery', 'Tea'] }, { id: 'c1', s: 3.0, interests: ['Chess', 'Jazz'] }, { id: 'd1', s: 2.2, interests: ['Birdwatching'] }
  ]
  const items = people.map(p => ({ id: p.id, s: p.s, sig: L.signature(p.interests), tags: { lattice: p.id === 'c1', different: p.id === 'b1' } }))
  const byScore = people.slice().sort((a, b) => b.s - a.s).map(p => p.id)
  const mmr = L.rerank(items).map(x => x.id)
  const sigOf = id => L.signature(people.find(p => p.id === id).interests)
  ok(L.intraListSimilarity(mmr, sigOf, 5) < L.intraListSimilarity(byScore, sigOf, 5) * 0.7, 'MMR re-ranking makes the top 5 noticeably more varied than sorting by score')
  ok(mmr[0] === 'a1', 'the single best match still comes first')
  ok(mmr.indexOf('d1') > 4, 'a weak match is not promoted just for being different (relevance floor)')
  ok(new Set(mmr).size === people.length, 'nobody is dropped by re-ranking')
  ok(JSON.stringify(L.rerank(items.slice().reverse())) === JSON.stringify(L.rerank(items)), 'the order does not depend on the order the server happened to list people in')
  const slots = L.rerank(items); ok(slots[3].slot === 'related' && slots[3].id === 'c1', 'position 4 is reserved for someone linked through the lattice, even if their plain score would have left them out')
}

// ---------------- 4. complementary ----------------
{
  ok(L.complement(['Learning guitar'], ['Guitar'])[0]?.kind === 'learn' && L.complement(['Guitar'], ['learning guitar'])[0]?.kind === 'teach', '"Learning guitar" pairs with "Guitar" (both directions)')
  ok(L.complement(['Photography'], ['Fashion'])[0]?.kind === 'pair', 'photography + fashion is a complementary pair')
}

// ---------------- 5. scorePerson with the lattice ----------------
{
  const profiles = [...Array(30)].map((_, i) => i < 2 ? ['Music', 'Silent Hill 3'] : ['Music', 'Football'])
  Rec.learnLinks(profiles)
  const g = L.build({ profiles, vibes: [{ user: 'x', concept: 'Silent Hill 3', facet: 'atmospheric' }, { user: 'y', concept: 'Silent Hill 3', facet: 'atmospheric' }, { user: 'z', concept: 'Ambient', facet: 'atmospheric' }, { user: 'w', concept: 'Ambient', facet: 'atmospheric' }] })
  const vec = interests => L.ppr(g, new Map(interests.map(c => [Rec.canon(c), 1])), { bridges: true })
  const me = { id: 'me', interests: ['Music', 'Silent Hill 3'], learn: true }
  const ctx = { me, aff: { i: new Map(), p: new Map() }, follows: new Set(), followersOf: new Map(), people: new Map(), reports: new Map(), now: Date.now(), lat: { g, myVec: vec(me.interests), vecOf: vec, feedback: new Map([['hid', { v: 'less', t: Date.now() }]]) } }
  const P = (id, interests) => ({ id, name: id, interests, created: 0 })
  const sh = Rec.scorePerson(ctx, P('sh', ['Silent Hill 3']), { noJitter: true }), mu = Rec.scorePerson(ctx, P('mu', ['Music']), { noJitter: true }), am = Rec.scorePerson(ctx, P('am', ['Ambient']), { noJitter: true }), fo = Rec.scorePerson(ctx, P('fo', ['Football']), { noJitter: true })
  ok(sh.s > mu.s, 'a stranger who shares your rare interest ranks above one who shares only your common one')
  ok(sh.why[0] === 'You both like Silent Hill 3', 'the reason names the rare shared interest')
  ok(am.s > fo.s && am.related && am.lattice, 'someone into Ambient (no overlap, but linked by vibe) ranks above someone into Football')
  ok(/Ambient and your Silent Hill 3: both atmospheric/.test(am.why[0]), 'and the reason shows the link: "' + am.why[0] + '"')
  ok(Rec.scorePerson(ctx, P('hid', ['Silent Hill 3']), { noJitter: true }).hidden, '"Not for me" hides someone from recommendations')
  ok(!/%/.test(JSON.stringify([sh, mu, am, fo])), 'no made-up compatibility percentages anywhere')
}

// ---------------- 6. the server: inspect + correct ----------------
const PORT = 3207, BASE = 'http://localhost:' + PORT
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hs-lat-'))
const srv = spawn('node', ['server/index.js'], { env: { ...process.env, PORT, KINDRED_DATA: dir, SIGNUP_LIMIT: '100' }, stdio: 'ignore' })
const wait = ms => new Promise(r => setTimeout(r, ms))
for (let i = 0; i < 40; i++) { try { await fetch(BASE + '/api/health'); break } catch { await wait(100) } }
function user() { let cookie = ''; return { async api(method, p, body) { const r = await fetch(BASE + p, { method, headers: { 'content-type': 'application/json', cookie }, body: body ? JSON.stringify(body) : undefined }); const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0]; let j = {}; try { j = await r.json() } catch {}; return { s: r.status, j } } } }
try {
  const U = {}; const INT = { lia: ['Silent Hill 3', 'Photography'], max: ['Ambient', 'Synths'], noa: ['Football'], kai: ['Silent Hill 3'], teo: ['Ambient'], tee: ['Silent Hill 3'] }
  for (const h of Object.keys(INT)) { U[h] = user(); ok((await U[h].api('POST', '/api/signup', { handle: h, name: h.toUpperCase(), password: 'password123', dob: h === 'tee' ? (() => { const d = new Date(); d.setUTCFullYear(d.getUTCFullYear() - 15); return d.toISOString().slice(0, 10) })() : '1992-02-02', interests: INT[h] })).s === 200, 'signup ' + h) }
  const boot = async h => (await U[h].api('GET', '/api/bootstrap')).j
  // vibes: only your own interests, fixed list
  ok((await U.lia.api('PUT', '/api/me/vibes', { concept: 'Ambient', facets: ['atmospheric'] })).s === 400, 'you can only tag the vibe of interests on your own profile')
  const vb = await U.lia.api('PUT', '/api/me/vibes', { concept: 'Silent Hill 3', facets: ['atmospheric', 'nostalgic', 'made-up'] })
  ok(vb.s === 200 && vb.j.facets.join() === 'atmospheric,nostalgic', 'tagging keeps only real vibes from the list')
  await U.kai.api('PUT', '/api/me/vibes', { concept: 'Silent Hill 3', facets: ['atmospheric'] })
  await U.max.api('PUT', '/api/me/vibes', { concept: 'Ambient', facets: ['atmospheric'] }); await U.teo.api('PUT', '/api/me/vibes', { concept: 'Ambient', facets: ['atmospheric'] })
  await wait(2600) // the lattice rebuilds 2 s after a vibe change
  const B = await boot('lia')
  ok(B.interestModel.vibes['silent hill 3'].includes('atmospheric') && B.interestModel.facets.includes('cozy'), 'bootstrap tells you your own vibe tags and the vibe list')
  const rMax = B.recs.people.max, rNoa = B.recs.people.noa
  ok(rMax.s > rNoa.s && rMax.lattice && /both atmospheric/.test(rMax.why.join(' ')), 'after real people tag vibes, Lia (Silent Hill 3) is shown Max (Ambient) above Noa (Football), with the reason "' + rMax.why[0] + '"')
  ok(Object.values(B.recs.people).every(r => Number.isInteger(r.rank)) && new Set(Object.values(B.recs.people).map(r => r.rank)).size === Object.keys(B.recs.people).length, 'every recommended person gets a unique rank from the diversity re-ranker')
  ok(!('tee' in B.recs.people), 'the lattice never crosses the age boundary')
  // inferred interests with evidence
  const pid = (await U.max.api('POST', '/api/posts', { body: 'Field recordings at night' })).j.id
  await U.lia.api('POST', `/api/posts/${pid}/like`, { on: true }); await U.lia.api('POST', `/api/posts/${pid}/save`, { on: true }); await U.lia.api('POST', '/api/follow', { id: 'max', on: true })
  let inf = (await boot('lia')).interestModel.inferred.find(x => x.concept === 'ambient')
  ok(inf && ['maybe', 'likely', 'clearly'].includes(inf.level) && inf.confidence <= 0.75, 'hellosame shows what it inferred about you, with a confidence word, capped at 75%')
  ok(inf && /post you liked/.test(inf.evidence) && /post you saved/.test(inf.evidence) && /person you follow/.test(inf.evidence), 'and the evidence: "' + (inf && inf.evidence) + '"')
  ok(!(await boot('max')).interestModel.inferred.length || !(await boot('max')).interestModel.inferred.some(x => x.concept === 'ambient'), 'explicit interests are never listed as inferred')
  // not me
  await U.lia.api('POST', '/api/me/interests/feedback', { concept: 'Ambient', verdict: 'reject' })
  let M = (await boot('lia')).interestModel
  ok(!M.inferred.some(x => x.concept === 'ambient') && M.rejected.some(x => x.concept === 'ambient'), '"Not me" removes the inference and lists it under things you said aren\u2019t you')
  const p2 = (await U.max.api('POST', '/api/posts', { body: 'More ambient' })).j.id; await U.lia.api('POST', `/api/posts/${p2}/like`, { on: true })
  ok(!(await boot('lia')).interestModel.inferred.some(x => x.concept === 'ambient'), 'after "Not me", liking more of it teaches nothing about that interest')
  await U.lia.api('POST', '/api/me/interests/feedback', { concept: 'Ambient', verdict: 'undo' })
  ok(!(await boot('lia')).interestModel.rejected.length, 'undo works')
  await U.lia.api('POST', '/api/me/interests/feedback', { concept: 'Synths', verdict: 'add' })
  ok((await boot('lia')).profile.interests.includes('Synths'), '"Add to profile" turns an inference into an explicit interest')
  // not for me / more like this
  await U.lia.api('POST', '/api/recs/feedback', { id: 'noa', verdict: 'less' })
  const after = (await boot('lia')).recs.people.noa
  ok(after.hidden && after.feedback === 'less' && after.rank === Math.max(...Object.values((await boot('lia')).recs.people).map(r => r.rank)), '"Not for me" moves someone to the very end and marks them hidden')
  ok((await U.lia.api('POST', '/api/recs/feedback', { id: 'tee', verdict: 'more' })).s === 400, 'feedback cannot be used to reach someone in the other age group')
  await U.lia.api('POST', '/api/recs/feedback', { id: 'noa', verdict: '' })
  ok(!(await boot('lia')).recs.people.noa.hidden, 'and can be undone')
  // privacy: nobody sees anyone else's inferences or vibes
  const other = JSON.stringify(await boot('max'))
  ok(!other.includes('"nostalgic"]') && !/post you saved/.test(other), 'your inferred interests and vibe tags are never sent to anyone else')
  await U.lia.api('DELETE', '/api/me/recs')
  ok(!(await boot('lia')).interestModel.inferred.length, 'Reset my recommendations clears inferences too')
} catch (e) { console.error('TEST CRASH', e); failed++ }
srv.kill(); fs.rmSync(dir, { recursive: true, force: true })
console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED'); process.exit(failed ? 1 : 0)

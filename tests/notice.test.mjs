// Unit tests for server/notice.js (pure, made-up vectors: no model needed). Run: node tests/notice.test.mjs
import * as T from '../server/notice.js'
import * as M from '../server/meaning.js'
let failed = 0
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) failed++ }
const now = 20000 * T.DAY + 5000, H = 3600e3, D = 64
let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647 - 0.5
const TOPICS = ['music', 'chess', 'camping', 'bread', 'poetry', 'trains'], base = Object.fromEntries(TOPICS.map((t, i) => [t, M.norm(Float32Array.from({ length: D }, (_, k) => k === i ? 1 : 0))]))
const V = new Map(), thing = (k, t) => { V.set(k, M.norm(Float32Array.from(base[t], x => x + rnd() * 0.36))); return k } // same subject ~0.55 alike, like real posts
const vecOf = k => V.get(k), act = (k, days, kind = 'saved') => ({ key: k, kind, t: now - days * T.DAY })
for (const t of TOPICS) for (let i = 0; i < 40; i++) thing(t + i, t)
const same = M.dot(vecOf('music1'), vecOf('music2')), diff = M.dot(vecOf('music1'), vecOf('chess2')); console.log('     alike', same.toFixed(2), 'unrelated', diff.toFixed(2))

// ---- people who type nothing ----
const L = T.leanings([act('chess0', 1), act('chess1', 2), act('trains0', 1), act('trains1', 3)], vecOf, { now }), care = T.taste([], L)
ok(L.sides.length === 2, 'four saves and no typing: two separate leanings, not one blurred average')
const best = [...V.keys()].filter(k => !/[01]$/.test(k)).sort((a, b) => care(vecOf(b)).v - care(vecOf(a)).v).slice(0, 20)
ok(best.every(k => /chess|trains/.test(k)), 'the next 20 best things are all what they lean towards, no words typed')
ok(M.fit([], vecOf('chess9')) === null && care(vecOf('chess9')).v > 0.4, 'today that person has no taste at all in meaning.js; now they do')
const typed = M.sidesOf([{ key: 'b', vec: base.poetry, w: 1, own: true }]), both = T.taste(typed, L)
ok(both(vecOf('poetry5')).v > 0.4 && both(vecOf('chess9')).v >= care(vecOf('chess9')).v, 'typing something only ever adds')
ok(!T.leanings([act('chess0', 1)], vecOf, { now, learn: false }).sides.length, 'learning off = nothing learned')
const binge = T.leanings(Array.from({ length: 30 }, (_, i) => act('music' + i, 0)), vecOf, { now }), steady = T.leanings([0, 1, 2, 3].map(i => act('music' + i, i)), vecOf, { now })
ok(steady.sides[0].strength > binge.sides[0].strength, `four quiet days beat thirty saves in one evening (${steady.sides[0].strength.toFixed(2)} > ${binge.sides[0].strength.toFixed(2)})`)
ok(!T.leanings([{ key: 'chess0', kind: 'opened', t: now }, { key: 'chess1', kind: 'watched', t: now }], vecOf, { now }).sides.length, 'opening and watching teach nothing')
ok(T.leanings([act('chess0', 300)], vecOf, { now }).sides.length === 0 && T.leanings([act('chess0', 60)], vecOf, { now }).sides.length === 1, 'old acts fade')
const first = T.spread([...V.keys()].map(k => ({ id: k, vec: vecOf(k), s: k.startsWith('music') ? 2 : 1 })), 6)
ok(new Set(first.map(k => k.replace(/\d+/, ''))).size === 6, 'first page covers six different subjects even when one is most popular')
ok(T.surpriseEvery(0) === 2 && T.surpriseEvery(1) === 5, 'explores a lot at first, 1 in 5 once it knows you')

// ---- sharing the page ----
const loud = T.leanings([...Array.from({ length: 30 }, (_, i) => act('music' + i, i)), act('chess0', 1), act('camping0', 1)], vecOf, { now }), lc = T.taste([], loud)
const items = (keys, o = {}) => keys.map((k, i) => ({ id: k, author: 'a-' + k, lane: lc(vecOf(k)).lane, s: 1 - i / 1e3, ...o })), all = items([...V.keys()])
const subj = p => p.reduce((m, x) => { const k = x.id.replace(/\d+/, ''); m[k] = (m[k] || 0) + 1; return m }, {}), page = T.sharePage(all, loud, [], { now }), c0 = subj(page)
ok(c0.music <= 9 && c0.chess >= 3 && c0.camping >= 3, 'a loud leaning leaves room: ' + JSON.stringify(c0))
ok(page.filter(x => x.lane === -1).length >= 3, 'some of every page is from outside their usual')
ok(T.sharePage([1, 2, 3, 4, 5].map(i => ({ id: 'x' + i, author: 'same', lane: 0, s: i })), loud, [], { now }).length === 3, 'nobody gets more than three')
ok(T.sharePage([...all, ...items(['poetry1', 'poetry2', 'poetry3', 'poetry4'], { followed: true, s: -5 }).map(x => ({ ...x, id: 'f' + x.id }))], loud, [], { now }).slice(0, 8).filter(x => x.id[0] === 'f').length === 4, 'people you follow are never buried')

// ---- less of this, with no topic names ----
const mus = loud.sides[lc(vecOf('music39')).lane].c, recent = page.map(x => vecOf(x.id)), tap = T.readLess({ lane: mus, recent, now })
ok(tap.meaning === 'too_much' && T.readLess({ lane: null, recent, now }).meaning === 'just_this', 'a bare tap is read from the page')
const c1 = subj(T.sharePage(all, loud, [tap.pref], { now })); ok(c1.music < c0.music && c1.music > 0, `less, not gone (${c0.music} -> ${c1.music})`)
ok(T.taste([], loud)(vecOf('music39')).v === lc(vecOf('music39')).v, 'they still like it just as much')
const rest = T.readLess({ lane: mus, recent, now, meaning: 'not_now' }).pref
ok(!subj(T.sharePage(all, loud, [rest], { now })).music && subj(T.sharePage(all, loud, [rest], { now: now + 8 * T.DAY })).music, 'not now comes back by itself')
let p = []; for (let i = 0; i < 9; i++) p = [T.readLess({ lane: mus, recent, prefs: p, now, meaning: 'too_much' }).pref]; ok(p[0].room === T.N.floor, 'never shrinks to nothing')
ok(T.readLess({ lane: mus, now, meaning: 'never' }).mute === mus && !tap.mute, 'only "never" touches taste')
ok(T.unseen(0) === 9 && T.unseen(5) === 5 && T.unseen(100) < 1.01, 'unseen boost starts at 9 and fades to 1')

// ---- communities ----
const com = (id, o = {}) => ({ id, vec: base.chess, needs: [], answered: [], lastAt: now, memberIds: [], ...o }), order = (l, o = {}) => T.rankCommunities(l, { care, now, conf: 1, ...o }).map(x => x.id).join()
ok(order([com('huge', { memberIds: Array(5000).fill('x'), answered: Array(40).fill(false) }), com('small', { answered: [...Array(9).fill(true), false] })]) === 'small,huge', '12 people who answer beat 5000 who don\'t')
ok(order([com('plain'), com('needs', { needs: [{ text: 'endgames', vec: vecOf('chess7') }] }), com('known', { memberIds: ['pal'] })], { knows: x => x === 'pal' }) === 'known,needs,plain', 'people you know, then the group that needs you')
ok(order([com('in', { joined: true }), com('out')]) === 'out' && order([com('worn', { shown: 9 }), com('fresh')]) === 'fresh,worn', 'not ones you are in, and no one group forever')
const drift = T.communityVec(base.music, Array.from({ length: 20 }, (_, i) => vecOf('chess' + i))); ok(M.dot(drift, base.chess) > M.dot(drift, base.music) && T.communityVec(base.music, []) !== null, 'a "music" group where everyone talks chess is a chess group')
ok(T.newcomerLine([true, true, true, true]) === null && T.newcomerLine([...Array(9).fill(true), false]) === '9 of the last 10 newcomers got an answer', 'newcomer line is silent until it is true')

// ---- silence ----
const P = (id, o = {}) => ({ id, author: id, s: 1, at: now - H, comments: 0, askedOf: 0, authorSince: now - 90 * T.DAY, ...o })
ok(T.unanswered('me', [P('old'), P('new', { authorSince: now - T.DAY }), P('done', { comments: 1 }), P('early', { at: now - 60e3 }), P('me'), P('asked', { askedOf: 3 })], now).join() === 'new,old', 'silence goes to a few people, newcomers first')
ok(T.unanswered('me', [P('a', { at: now - 30 * H, askedOf: 3 })], now).length === 1, 'still silent next day: three more')
console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED'); process.exit(failed ? 1 : 0)

// Unit tests for server/recs.js (pure: no server, no database). Run: npm test
import * as R from '../server/recs.js'
let failed = 0
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) failed++ }

// ---- vocabulary ----
ok(R.canon('  Film-Photography ') === 'film photography' && R.canon('CAFÉ') === 'cafe', 'case, dashes, spaces and accents do not matter')
ok(R.canon('映画') === '映画' && R.sim('映画', '映画') === 1, 'interests work in any alphabet')
ok(R.sim('Jazz', 'jazz') === 1 && R.sim('Synth', 'synths') === 1, 'same interest = 1, plural or not')
ok(R.sim('jazz piano', 'Jazz') === 0.5, 'sharing a word makes two interests close')
ok(R.sim('Zorbel', 'Quint') === 0 && R.sim('Chess', 'Jazz') === 0, 'nothing in common = 0')
{ const fs = await import('node:fs'); ok(!['recs', 'lattice', 'feed'].some(f => /FAMILIES|SYNONYMS|LEXICON|COMPLEMENT/.test(fs.readFileSync(new URL(`../server/${f}.js`, import.meta.url), 'utf8'))), 'no hand-written topic list anywhere in the matching') }
ok(R.sim('Knitting', 'Climbing') === 0, 'before learning, knitting and climbing are unrelated')
R.learnLinks([['Climbing', 'Knitting'], ['climbing', 'knitting', 'jazz'], ['Climbing', 'Knitting', 'Chess']])
ok(R.sim('Knitting', 'Climbing') > 0.4, 'links learned from real profiles ("people who list climbing also list knitting")')
R.learnLinks([['Coffee', 'Night walks'], ['Vorble']])
ok(R.interestsInText('Sunday night walk, bring some coffee').sort().join() === 'coffee,night walks' && !R.interestsInText('football').length, 'event text is matched to interests people here really wrote')
R.learnLinks([])

// ---- learning rules ----
const L = R.callLessons
ok(L(200, 'a', 'a', 'b', 'leave').length === 2 && L(200, 'a', 'a', 'b', 'leave').every(x => x.person > 0), 'a 3+ minute call is a good sign for both people')
const skip = L(10, 'b', 'a', 'b', 'next')
ok(skip.length === 1 && skip[0].user === 'b' && skip[0].about === 'a' && skip[0].person < 0, 'a quick skip only counts against... nobody but the skipper\u2019s own taste (b learns, a is not punished)')
ok(L(10, 'a', 'a', 'b', 'disconnect').length === 0 && L(500, 'a', 'a', 'b', 'blocked').length === 0, 'disconnects and blocks teach nothing about the call')
ok(L(45, 'a', 'a', 'b', 'leave').length === 0, 'a 30-60 s call is neutral')
ok(Math.abs(R.decayed('i:jazz', 10, 0, R.HALF_LIFE.i) - 5) < 1e-9 && Math.abs(R.decayed('p:x', 10, 0, R.HALF_LIFE.p) - 5) < 1e-9, 'weights halve after their half-life (interests 45 d, people 21 d)')

// ---- scoring ----
const now = Date.now(), old = now - 90 * 86400e3
const people = new Map([
  ['jazzfan', { id: 'jazzfan', name: 'Jazz Fan', interests: ['Jazz'], created: old }],
  ['musico', { id: 'musico', name: 'Musico', interests: ['Jazz piano', 'Baking'], created: old }],
  ['chessy', { id: 'chessy', name: 'Chessy', interests: ['Chess'], created: old }],
  ['local', { id: 'local', name: 'Local', interests: ['Chess'], city: 'Leeds', country: 'GB', created: old }],
  ['newbie', { id: 'newbie', name: 'Newbie', interests: ['Chess'], created: now - 86400e3 }],
  ['friend', { id: 'friend', name: 'Friend', interests: [], created: old }]
])
const base = (over = {}) => ({ me: { id: 'me', interests: ['Jazz', 'Cooking'], city: 'Leeds', country: 'GB', learn: true }, aff: { i: new Map(), p: new Map() }, follows: new Set(), followersOf: new Map(), people, reports: new Map(), now, ...over })
const S = (ctx, id) => R.scorePerson(ctx, people.get(id), { noJitter: true })
let c = base()
ok(S(c, 'jazzfan').s > S(c, 'musico').s && S(c, 'musico').s > S(c, 'chessy').s, 'exact match > shares a word > unrelated')
ok(S(c, 'jazzfan').direct && S(c, 'jazzfan').why[0] === 'You both like Jazz', 'exact match reason: "You both like Jazz"')
ok(S(c, 'musico').related && /close to your/.test(S(c, 'musico').why[0]), 'close match reason: "Into jazz piano, close to your jazz"')
ok(S(c, 'local').s > S(c, 'chessy').s && S(c, 'local').why.includes('Also in Leeds'), 'same town ranks higher, with "Also in Leeds"')
ok(S(c, 'newbie').s > S(c, 'chessy').s && S(c, 'newbie').why.includes('New to hellosame'), 'new people get a boost so they get seen')
c = base({ aff: { i: new Map(), p: new Map([['chessy', 4]]) } })
ok(S(c, 'chessy').s > S(base(), 'jazzfan').s && S(c, 'chessy').why[0] === 'You had a good chat before', 'a good call before outweighs a shared interest ("You had a good chat before")')
c = base({ aff: { i: new Map([['chess', 6]]), p: new Map() } })
ok(S(c, 'chessy').s > S(base(), 'chessy').s + 1, 'learned taste (enjoying chess people) lifts chess people even if chess is not on your profile')
c = base({ aff: { i: new Map(), p: new Map([['chessy', -3]]) } })
ok(S(c, 'chessy').s < S(base(), 'chessy').s - 1, 'someone you skipped quickly sinks')
c = base({ me: { id: 'me', interests: ['Jazz'], learn: false }, aff: { i: new Map(), p: new Map([['chessy', 4]]) } })
ok(!S(c, 'chessy').why.includes('You had a good chat before'), 'with "learn from my activity" off, learned weights are ignored')
c = base({ follows: new Set(['friend']), followersOf: new Map([['chessy', new Set(['friend'])]]) })
ok(S(c, 'chessy').why.some(w => /Followed by Friend/.test(w)) && S(c, 'chessy').s > S(base(), 'chessy').s, 'friends of friends: "Followed by Friend"')
c = base({ affOf: id => id === 'chessy' ? { i: new Map([['jazz', 6]]), p: new Map([['me', 3]]) } : null })
ok(S(c, 'chessy').s > S(base(), 'chessy').s + 1, 'two-way: people who would enjoy talking to YOU rank higher')
c = base({ reports: new Map([['chessy', 3]]) })
ok(S(c, 'chessy').s < S(base(), 'chessy').s - 1, 'people reported by several others sink')
const j1 = R.scorePerson(base(), people.get('chessy')).s, j2 = R.scorePerson(base({ now: now + 86400e3 }), people.get('chessy')).s
ok(Math.abs(j1 - j2) <= 0.31 && R.scorePerson(base(), people.get('chessy')).s === j1, 'daily rotation is small and stable within a day')

// rooms + events + posts
c = base({ follows: new Set(['friend']) })
const room = { id: 'r', tags: ['Jazz'], topic: 'Jazz', hostId: 'chessy', capacity: 6 }
const rr = R.scoreRoom(c, room, ['friend', 'jazzfan'])
ok(rr.why[0] === 'Friend is inside' && rr.why[1] === '1 person with your interests inside', 'room reasons: who you know inside, people like you inside')
ok(R.scoreRoom(c, room, ['a', 'b', 'c', 'd', 'e', 'f']).s < rr.s - 2, 'full rooms sink')
const ev = (o) => ({ id: 'e', title: 'Jazz night', description: 'Records and talk', hostId: 'chessy', mode: 'in-person', city: 'Leeds', country: 'GB', startsAt: now + 2 * 86400e3, ...o })
const eHere = R.scoreEvent(c, ev(), ['friend']), eFar = R.scoreEvent(c, ev({ city: 'Paris', country: 'FR' }), [])
ok(eHere.why.join() === 'Friend is going,In Leeds' && eHere.s > eFar.s + 2, 'events: friends going + in your town beat the same event abroad')
const p1 = R.scorePost(c, { id: 'p', author: 'friend', interests: ['Jazz'], createdAt: now }), p2 = R.scorePost(c, { id: 'q', author: 'chessy', interests: ['Jazz'], createdAt: now - 5 * 86400e3 })
ok(p1.s > p2.s && p1.why[0] === 'From someone you follow', 'posts: from people you follow and fresh beat old')

console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED'); process.exit(failed ? 1 : 0)

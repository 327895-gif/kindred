// The Explore algorithm (server/feed.js), with made-up words and no server. The names mean nothing on purpose: the algorithm must work on subjects nobody ever typed into the code. Run: node tests/feed.test.mjs
import { plan, communities, person, wordsOf, closeness, P } from '../server/feed.js'
let failed = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) failed++ }
const DAY = 86400e3, now = 1.8e12
const item = (id, name, topics = [], o = {}) => ({ id, name, owner: o.owner || 'u' + id, boards: new Set(o.boards || []), topics, words: wordsOf(name), community: o.community || '', t: now - (o.age ?? 2) * DAY, ownerNew: !!o.isNew })
const many = (n, pre, name, topics, o = {}) => Array.from({ length: n }, (_, i) => item(pre + i, name + ' ' + pre + i, topics, { ...o, boards: (o.boards || []) }))
const sh = many(30, 'sh', 'Vorble Quint 7', ['vorble quint 7'], { boards: ['b1'] })                       // the thing itself
const fog = many(8, 'fog', 'Mistrel Oke', ['mistrel oke'], { boards: ['b1', 'b2'] })                  // other games people put beside it
const mall = many(8, 'mall', 'Plimth', [], { boards: ['b2'] })                                      // never beside it, only beside those
const bread = many(10, 'br', 'Drabbix', ['drabbing'], { boards: ['b9'] }), bikes = many(10, 'bk', 'Oolun', ['oolun'], { boards: ['b8'] })
const fresh = many(4, 'nw', 'Hello', [], { isNew: true }), rest = many(30, 'x', 'Zzz', [])
const all = [...sh, ...fog, ...mall, ...bread, ...bikes, ...fresh, ...rest]
const run = (o = {}) => plan({ meId: 'me', now, seed: 'd1', items: all, acts: [], less: [], listed: [], follows: new Set(), ...o })
const top = (r, n = 20) => r.order.slice(0, n).map(x => x.id), n = (ids, pre) => ids.filter(i => i.startsWith(pre) && /\d/.test(i[pre.length])).length
const act = (id, kind, age = 0) => ({ id, kind, t: now - age * DAY })

// ---------- one click must not take over ----------
{ const before = n(top(run()), 'sh'), r = run({ acts: [act('sh0', 'open')] }), c = n(top(r), 'sh')
  ok(c >= 1 && c <= Math.max(2, before) + 1, `opening one thing once adds a little, not a flood (${before} -> ${c} of 20)`) }
// ---------- Vorble Quint 7: more of it, and not only it ----------
{ const r = run({ acts: [act('sh0', 'save'), act('sh1', 'save', 1), act('sh2', 'like', 1)] }), t = top(r)
  ok(n(t, 'sh') >= 2 && n(t, 'sh') <= 7, `saving Vorble Quint 7 brings more of it, never only it (${n(t, 'sh')} of 20)`)
  ok(n(t, 'fog') >= 1, `other games that people put on boards with it show up (${n(t, 'fog')})`)
  ok(n(t, 'mall') >= 1, `and a step further: things, which were never beside it (${n(t, 'mall')})`)
  let worst = 0; for (let i = 0; i + 10 <= 20; i++) worst = Math.max(worst, n(t.slice(i, i + 10), 'sh') + n(t.slice(i, i + 10), 'fog') + n(t.slice(i, i + 10), 'mall')); ok(worst <= P.perTen, `no ten in a row holds more than ${P.perTen} from one interest`)
  ok(r.order.find(x => x.id.startsWith('sh') && x.slot === 's')?.why.includes('Vorble Quint 7'), 'the reason names the thing you picked')
  ok(n(t, 'nw') >= 1 && r.order.slice(0, 20).some(x => x.slot === 'w'), 'new people and something different are always on the first page') }
// ---------- separate interests stay separate ----------
{ const acts = [...[0, 1, 2, 3, 4, 5, 6, 7].map(i => act('sh' + i, 'save')), act('br0', 'save', 1)], r = run({ acts }), t = top(r)
  ok(r.groups.length === 2 && n(t, 'br') >= 2, `eight saves of one thing do not bury one save of another (${n(t, 'br')} bread on the first page)`)
  const old = run({ acts: [...acts, act('bk0', 'save', 12), act('bk1', 'save', 13)] }); ok(old.order.slice(0, 20).some(x => x.slot === 'o' && x.id.startsWith('bk')), 'something you left alone for a while comes back once in a while') }
// ---------- the buttons work on the very next page ----------
{ const acts = [act('sh0', 'open'), act('br0', 'save')], r = run({ acts, less: [act('sh1', 'less')] }), t = r.order.map(x => x.id)
  ok(n(t.slice(0, 40), 'sh') === 0 && !t.includes('sh1'), '"Less of this" clears it from the next two pages, and the one you pressed is gone')
  ok(t.length === all.length - 1, 'nothing else is lost: it is at the end')
  const more = top(run({ acts: [act('bk0', 'more')] })); ok(n(more, 'bk') > n(top(run()), 'bk'), '"More like this" brings more')
  const st = top(run({ acts: [act('sh0', 'stranger')] })); ok(n(st, 'mall') + n(st, 'fog') > n(st, 'sh'), `"More, but stranger" goes sideways (${n(st, 'fog') + n(st, 'mall')} beside it, ${n(st, 'sh')} of it)`) }
// ---------- no popularity, no loss, no repeats ----------
{ const r = run({ acts: [act('sh0', 'save')] }), ids = r.order.map(x => x.id); ok(new Set(ids).size === all.length, 'everything appears exactly once')
  ok(JSON.stringify(run({ items: all.map(i => ({ ...i, likes: i.id === 'x3' ? 9999 : 0 })) }).order) === JSON.stringify(run().order), 'nine thousand likes change nothing')
  ok(run({ items: [] }).order.length === 0 && run({ items: [sh[0]] }).order.length === 1, 'works with nothing and with one thing')
  const mono = many(12, 'one', 'Trains', ['trains'], { owner: 'same' }); ok(plan({ meId: 'me', now, seed: 'a', items: mono, acts: [act('one0', 'save')], less: [], listed: [], follows: new Set() }).order.length === 12, 'when only one kind of thing exists, it is still shown') }
// ---------- a listed interest starts you off ----------
{ const r = run({ listed: ['Drabbing'] }); ok(n(top(r), 'br') >= 2 && r.order.some(x => x.why === 'You like Drabbing'), 'a new person starts from what they wrote on their profile') }
// ---------- it carries into communities and people ----------
{ const acts = [act('sh0', 'save'), act('sh1', 'save')], r = run({ acts })
  const c = communities(r.groups, [{ id: 'games', item: item('c1', 'Old game places'), posts: sh.slice(0, 4) }, { id: 'near', item: item('c2', 'Plimth rooms'), posts: fog.slice(0, 3) }, { id: 'bread', item: item('c3', 'Bread club'), posts: bread.slice(0, 4) }], acts)
  ok(c.get('games').s > c.get('near').s && c.get('near').s > c.get('bread').s, 'communities follow what you save: the match, then its neighbour, then the rest'); ok(c.get('games').why === 'You saved 2 things from here', 'and say why, with a true count')
  const a = person(r.groups, sh.slice(5, 7)), b = person(r.groups, bread.slice(0, 2)); ok(a && a.s > 0.3 && /Vorble Quint 7/.test(a.line) && !b, 'someone who puts up what you save is a better match') }
{ const t0 = Date.now(), big = Array.from({ length: 400 }, (_, i) => item('q' + i, 'Thing ' + (i % 40) + ' word' + (i % 25), ['topic' + (i % 30)], { boards: ['b' + (i % 50), 'c' + (i % 20)], owner: 'o' + (i % 60) })); plan({ meId: 'me', now, seed: 's', items: big, acts: big.slice(0, 100).map((x, i) => act(x.id, 'save', i / 10)), less: [], listed: [], follows: new Set() }); const ms = Date.now() - t0; ok(ms < 1500, `400 things and 100 saves take ${ms} ms`) }
{ const src = (await import('node:fs')).readFileSync(new URL('../server/feed.js', import.meta.url), 'utf8'); ok(!/recs\.js|FAMILIES|\bmusic\b|\bgaming\b|\bsports\b/i.test(src), 'the algorithm holds no list of topics and borrows none') }
ok(closeness(sh[0], sh[0]).v > closeness(sh[0], bread[0]).v, 'closeness is higher for the same subject')
console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED'); process.exit(failed ? 1 : 0)

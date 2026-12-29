// hellosame Explore algorithm (docs/DESIGN.md "Explore's algorithm"). Pure: no database, no clock, tested by tests/feed.test.mjs.
// What it borrows, and from where:
//   - Two things are close when PEOPLE put them on the same boards, not only when their words match (Pinterest, PinSage).
//   - A person is several separate interests, never one average (Pinterest, PinnerSage).
//   - The last click must not take over the page (Pinterest had to fix this in TransAct; it is the usual complaint about YouTube).
// What it refuses: nothing here looks at likes, views or how popular a thing is. "Less of this" acts on the very next page.
// CLUE: weights are starting points. Nobody real has used this yet, so nothing here is measured.
// CLUE: there is no list of topics in here and there must never be one (owner's rule). A subject is only ever: the words people wrote,
//       the boards people put it on, the community it is in, and what the words mean (server/meaning.js). It works on things nobody has heard of.
const canon = t => String(t || '').toLowerCase().replace(/\s+/g, ' ').trim()

export const W = { keep: 3, save: 3, more: 2.5, comment: 2, like: 1.5, stranger: 1.2, look: 1, open: 0.4, interest: 1.2 }
export const P = { near: 0.34, step: 0.12, halfLife: 30 * 86400e3, stale: 7 * 86400e3, screen: 20, perTen: 4, samePerTen: 3, weakPerScreen: 2, weak: 1, acts: 150 }
// one screen of 20: s = close to something you like, n = a step away, o = an interest you left alone lately, p = people who are new here, w = something else entirely
const SCREEN = 's s n s p s n o s n s s n o s w s n p o'.split(' ')

const STOP = new Set('about after again also always another anyone because been before being both came come could does done down each even ever every from have here into just like made make many more most much must never only other over really said same should some something still such than that their them then there these they thing things this those through very want were what when where which while with without would your youre dont cant photo video picture post'.split(' '))
export const wordsOf = t => new Set((String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/[a-z0-9]+/g) || []).filter(w => (w.length > 3 || /\d/.test(w)) && !STOP.has(w)))
const both = (a, b) => { let n = 0; for (const x of a) if (b.has(x)) n++; return n }
const rnd = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0) / 4294967295 }

/** how close two things are, 0..1. item = { id, boards:Set, topics:[canon], words:Set, community }. meaning(idA, idB) -> 0..1 or 0 when the model is off */
export function closeness(a, b, meaning) {
  const nb = both(a.boards, b.boards), boards = nb ? nb / Math.sqrt(a.boards.size * b.boards.size) * (0.5 + 0.5 * Math.min(1, nb / 3)) : 0
  const topic = a.topics.some(x => b.topics.includes(x)) ? 1 : 0
  const nw = both(a.words, b.words), words = nw ? Math.min(1, nw / Math.max(2, Math.min(a.words.size, b.words.size, 5))) : 0
  const m = meaning ? meaning(a.id, b.id) : 0, c = a.community && a.community === b.community ? 1 : 0
  return { v: 1 - (1 - 0.9 * boards) * (1 - 0.6 * topic) * (1 - 0.6 * words) * (1 - 0.8 * m) * (1 - 0.25 * c), boards: boards > 0.25 }
}

/** acts: [{ id, kind, t }] -> separate interests, each with the things that made it. listed = interests written on the profile */
export function interestsOf(acts, items, listed, now, meaning) {
  const by = new Map() // one entry per thing: the strongest thing you did with it counts, not how many times you clicked
  for (const a of acts) { if (!W[a.kind] || !items.has(a.id)) continue; const w = W[a.kind] * Math.pow(0.5, Math.max(0, now - a.t) / P.halfLife), o = by.get(a.id); if (!o || w > o.w) by.set(a.id, { id: a.id, kind: a.kind, t: Math.max(a.t, o?.t || 0), w, item: items.get(a.id) }); else o.t = Math.max(o.t, a.t) }
  const seeds = [...by.values()].sort((a, b) => b.w - a.w || (a.id < b.id ? -1 : 1)).slice(0, P.acts)
  for (const l of listed) { const c = canon(l); if (c) seeds.push({ id: 'i:' + c, kind: 'interest', t: now, w: W.interest, name: l, item: { id: 'i:' + c, boards: new Set(), topics: [c], words: wordsOf(l), community: '' } }) }
  const out = []
  for (const s of seeds) {
    let best = null, bv = P.near
    for (const g of out) { const v = Math.max(...g.seeds.slice(0, 6).map(x => closeness(x.item, s.item, meaning).v)); if (v >= bv) { bv = v; best = g } }
    if (best) { best.seeds.push(s); best.sum += s.w; best.last = Math.max(best.last, s.kind === 'interest' ? 0 : s.t) } else out.push({ seeds: [s], sum: s.w, last: s.kind === 'interest' ? 0 : s.t })
  }
  // more of the same thing adds less and less, so one obsession cannot push the others out
  return out.map((g, i) => ({ ...g, i, w: 1 - Math.exp(-g.sum / 3), weak: g.sum < P.weak, stranger: g.seeds.some(s => s.kind === 'stranger') })).sort((a, b) => b.w - a.w)
}

/** the best link between a thing and one interest */
function link(item, g, meaning) {
  let v = 0, seed = null, boards = false
  for (const s of g.seeds) { const c = closeness(s.item, item, meaning), x = c.v * (0.7 + 0.3 * Math.min(1, s.w / 2)); if (x > v) { v = x; seed = s; boards = c.boards } }
  return { v, seed, boards }
}
const DID = { keep: 'which is on your board', save: 'which you saved', like: 'which you liked', comment: 'which you talked about' }
const short = (t, n = 38) => { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n).replace(/\s+\S*$/, '') + '\u2026' : t }
function because(l, step) {
  const s = l.seed; if (!s) return ''
  if (s.kind === 'interest') return step ? `A step away from ${s.name}` : `You like ${s.name}`
  const n = short(s.item.name); if (!n) return step ? 'A step away from something you liked' : 'Like something you picked'
  if (step) return `A step away from \u201c${n}\u201d`
  if (s.kind === 'more' || s.kind === 'stranger') return `You asked for more like \u201c${n}\u201d`
  if (l.boards) return `People put it on boards with \u201c${n}\u201d`
  return DID[s.kind] ? `Like \u201c${n}\u201d, ${DID[s.kind]}` : `You looked at \u201c${n}\u201d`
}

/**
 * ctx = { meId, now, items: [{ id, owner, name, boards, topics, words, community, t, ownerNew }], acts, less: [{ id, t }], listed, follows:Set, meaning, seed }
 * returns { order: [{ id, slot, why }], groups }
 */
export function plan(ctx) {
  const { meId, now, meaning } = ctx, items = new Map(ctx.items.map(i => [i.id, i])), groups = interestsOf(ctx.acts, items, ctx.listed || [], now, meaning)
  const lessIds = new Set(ctx.less.map(l => l.id)), less = ctx.less.filter(l => now - l.t < 60 * 86400e3 && items.has(l.id)).map(l => items.get(l.id))
  const seen = new Set(ctx.acts.map(a => a.id)), pool = [], tail = [], first = []
  for (const it of ctx.items) {
    if (it.owner === meId) { if (it.board) continue; /* on your own board already */ (now - it.t < 3600e3 && first.length < 2 ? first : tail).push({ id: it.id, slot: 'own', why: '' }); continue }
    if (lessIds.has(it.id)) continue
    const links = groups.map(g => ({ g, ...link(it, g, meaning) })).filter(l => l.v >= P.step).sort((a, b) => b.v * (0.4 + b.g.w) - a.v * (0.4 + a.g.w))
    // closer to something you said "less" about than to anything you picked: out of the way, at the very end
    const no = less.length ? Math.max(...less.map(l => closeness(l, it, meaning).v)) : 0
    if (no >= P.near && no >= (links[0]?.v || 0) * 0.9) { tail.push({ id: it.id, slot: 'less', why: '' }); continue }
    if (seen.has(it.id)) { tail.push({ id: it.id, slot: 'seen', why: '' }); continue }
    const fresh = Math.exp(-(now - it.t) / (14 * 86400e3))
    pool.push({ it, links, base: 0.3 * fresh + (ctx.follows.has(it.owner) || (ctx.boards?.size && both(ctx.boards, it.boards)) ? 0.25 : 0) /* a person or a board you follow */ - 0.5 * no + 0.12 * rnd(ctx.seed + it.id) })
  }
  // a step further: not close to anything you picked itself, but close to the things that are (a game -> another game people keep beside it -> a photo kept beside that one)
  for (const g of groups.slice(0, 8)) {
    const lead = pool.filter(p => p.links.some(l => l.g === g && l.v >= P.near)).sort((a, b) => b.links.find(l => l.g === g).v - a.links.find(l => l.g === g).v).filter((p, i, a) => i < 3 || !a.slice(0, i).some(x => closeness(x.it, p.it, meaning).v > 0.8)).slice(0, 8); if (!lead.length) continue
    for (const p of pool) { if (p.links.some(l => l.g === g)) continue; const hop = Math.max(...lead.map(x => closeness(x.it, p.it, meaning).v)); if (hop >= P.near) p.links.push({ g, v: Math.min(P.near - 0.01, 0.6 * hop), seed: g.seeds[0], boards: false }) }
  }
  const out = [], taken = new Set(), left = () => pool.filter(p => !taken.has(p))
  const count = (g, n) => out.slice(-n).filter(o => o.g === g).length, room = (g, near) => count(g, 9) < P.perTen && (!near || out.slice(-9).filter(o => o.g === g && o.near).length < P.samePerTen) && (!g.weak || out.slice(Math.floor(out.length / P.screen) * P.screen).filter(o => o.g === g).length < P.weakPerScreen)
  const crowd = p => (out.slice(-3).some(o => o.owner === p.it.owner) ? 0.35 : 0) + (p.it.community && out.slice(-2).some(o => o.community === p.it.community) ? 0.1 : 0)
  // the fourth picture of the same thing says less than the first of its neighbour: compare with what this interest already put on the page
  const alikeC = new Map(), alike = (p, g) => { let m = 0; for (const o of out.slice(-9)) if (o.g === g) { const k = o.id + '\u0001' + p.it.id; let v = alikeC.get(k); if (v === undefined) alikeC.set(k, v = closeness(o.it, p.it, meaning).v); if (v > m) m = v } return m }
  const best = (list, score) => { let b = null, bs = -1e9; for (const p of list) { const r = score(p); if (r && r.s > bs) { bs = r.s; b = { p, ...r } } } return b }
  const from = (ok, pick) => best(left(), p => { let r = null; for (const l of p.links) { if (!ok(l) || !room(l.g, l.v >= P.near)) continue; const v = l.g.stranger ? 0.6 - Math.abs(l.v - 0.3) : Math.min(0.6, l.v) /* past a point, "even more the same" is not better */, s = l.g.w * v * pick + p.base - crowd(p) - 0.3 * count(l.g, 9) - 0.8 * alike(p, l.g); if (!r || s > r.s) r = { s, l } } return r })
  const find = {
    s: () => from(l => l.v >= P.near, 1.6), n: () => from(l => l.v < P.near, 2.5),
    o: () => from(l => l.v >= P.near && l.g.last && now - l.g.last > P.stale, 1.6),
    p: () => best(left().filter(p => p.it.ownerNew && !(p.links[0] && !room(p.links[0].g, p.links[0].v >= P.near))), p => ({ s: p.base - crowd(p), l: p.links[0] })),
    w: () => best(left().filter(p => !p.links.length), p => ({ s: rnd('wild' + ctx.seed + p.it.id) - crowd(p) }))
  }
  while (taken.size < pool.length) {
    const want = SCREEN[out.length % P.screen]; let got = null, slot = ''
    for (const k of [want, 's', 'n', 'w', 'p']) { got = find[k](); if (got) { slot = k; break } }
    if (!got) { got = best(left(), p => ({ s: p.base - crowd(p), l: p.links[0] })); slot = 'rest' } // only one kind of thing left: show it rather than nothing
    const l = got.l, why = slot === 'p' && !(l && l.v >= P.near) ? 'New here' : slot === 'w' ? (groups.length ? 'Something different' : '') : l ? because(l, l.v < P.near) : ''
    taken.add(got.p); out.push({ id: got.p.it.id, slot, why, g: l?.g, near: !!l && l.v >= P.near, it: got.p.it, owner: got.p.it.owner, community: got.p.it.community })
  }
  return { order: [...first, ...out.map(({ id, slot, why }) => ({ id, slot, why })), ...tail], groups }
}

/** what Explore says about where you would fit. comms: [{ id, item, posts:[item] }] -> Map(id -> { s, why }) */
export function communities(groups, comms, acts, meaning) {
  const out = new Map(), kept = new Map(); for (const a of acts) if (a.kind === 'save' || a.kind === 'keep' || a.kind === 'like') (kept.get(a.kind === 'like' ? 'liked' : 'saved') || kept.set(a.kind === 'like' ? 'liked' : 'saved', new Set()).get(a.kind === 'like' ? 'liked' : 'saved')).add(a.id)
  for (const c of comms) {
    let s = 0, top = null
    for (const g of groups) { const l = [link(c.item, g, meaning), ...c.posts.map(p => link(p, g, meaning))].sort((a, b) => b.v - a.v).slice(0, 3), v = (l[0].v + 0.5 * (l[1]?.v || 0) + 0.25 * (l[2]?.v || 0)) / 1.75; if (l[0].v < P.step) continue; s += g.w * v; if (!top || g.w * l[0].v > top.s) top = { s: g.w * l[0].v, l: l[0] } }
    const ids = new Set(c.posts.map(p => p.id)), n = k => [...(kept.get(k) || [])].filter(x => ids.has(x)).length, sv = n('saved'), lk = n('liked')
    out.set(c.id, { s: Math.round(s * 100) / 100, why: sv ? `You saved ${sv === 1 ? 'something' : sv + ' things'} from here` : lk ? `You liked ${lk === 1 ? 'something' : lk + ' things'} from here` : top && top.l.v >= P.near ? because(top.l, false) : '' })
  }
  return out
}

/** what you pick in Explore also decides who you meet: how much of what someone put up is close to your interests. things = what they published or put on boards */
export function person(groups, things, meaning) {
  let s = 0, top = null
  for (const g of groups) { let b = null; for (const t of things) { if (g.seeds.some(x => x.id === t.id && x.kind === 'keep')) continue; const l = link(t, g, meaning); if (!b || l.v > b.v) b = { ...l, t } } if (!b || b.v < P.near) continue; s += g.w * b.v; if (!g.weak && b.seed.kind !== 'interest' && (!top || g.w * b.v > top.s)) top = { s: g.w * b.v, t: b.t } }
  const n = top && short(top.t.name, 34); return s ? { s: Math.min(1.5, s), line: n ? `Put up \u201c${n}\u201d, close to what you save` : '' } : null
}

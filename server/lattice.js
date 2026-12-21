// hellosame Connection Lattice: a graph of concepts that learns what goes with what, from real people.
// PURE module (no database). server/index.js gathers the inputs every few minutes and calls build(); tests import it directly.
// Design + the decisions behind it: .ai-collab/shared-notes.md "Milestone 2" (Claude and Illusions both designed it).
//
// CLUE: nodes are concepts (canonical interests from recs.js canon()), plus two kinds of BRIDGE nodes that never get recommended
//       themselves: facets 'f:<vibe>' and families 'fam:<name>'. Every edge keeps where its evidence came from and how sure we are:
//         curated      hand-made families/related families in recs.js (small, the cold-start backbone)
//         vibes        people tag the vibe of THEIR OWN interests from a fixed list (user-approved associations)
//         profiles     interests listed together on profiles (NPMI, shrunk by support)
//         connections  interests on either side of a GOOD connection (3+ min call, mutual follow): if people into A keep
//                      clicking with people into B, A-B is real. Uses interests only, never anything said.
//         content      concepts mentioned together in event text and room tags
//       Evidence from different sources is combined with noisy-OR: w = 1 - prod(1 - w_i * c_i).
// CLUE: relevance = Personalized PageRank from a person's seeds (restart 0.45, at most 3 hops). Bridges carry mass but are
//       dropped from the final vector, so "both in the music family" alone never looks like a deep match.
import { canon, familiesOf, FAMILY_NAMES, RELATED_PAIRS } from './recs.js'

// Fixed vibe list (no free text: can't be used to write insults onto someone's interest). Plain, neutral words.
export const FACETS = ['atmospheric', 'nostalgic', 'cozy', 'high-energy', 'experimental', 'handmade', 'competitive', 'deep-dive', 'outdoorsy', 'social', 'calm', 'funny']
export const FACET_LABEL = { atmospheric: 'atmospheric', nostalgic: 'nostalgic', cozy: 'cozy', 'high-energy': 'high-energy', experimental: 'experimental', handmade: 'handmade', competitive: 'competitive', 'deep-dive': 'deep-dive', outdoorsy: 'outdoorsy', social: 'social', calm: 'calm', funny: 'funny' }
// Small curated base so a brand-new site isn't empty. Low confidence on purpose: people's own tags outvote it quickly.
const LEXICON = {
  atmospheric: 'ambient, lo-fi, film photography, street photography, photography, architecture, urban exploration, indie games, synths, electronic, astronomy, jazz, classical, cinema, film',
  nostalgic: 'vinyl, records, retro games, film photography, thrifting, vintage, anime, comics, manga, polaroid',
  cozy: 'baking, knitting, tea, books, board games, cats, plants, gardening, coffee, crafts, journaling, sewing',
  'high-energy': 'edm, techno, house, metal, punk, festivals, dance, football, basketball, crossfit, boxing, mma, skateboarding, esports',
  experimental: 'electronic, synths, music production, digital art, 3d art, ai, modular synths, noise, game dev, 3d printing',
  handmade: 'pottery, woodworking, knitting, sewing, crafts, calligraphy, diy, baking, leathercraft, jewellery',
  competitive: 'chess, esports, poker, football, tennis, formula 1, speedrunning, boxing, debate, basketball',
  'deep-dive': 'history, philosophy, physics, astronomy, programming, linux, warhammer, dungeons & dragons, documentaries, science',
  outdoorsy: 'hiking, camping, climbing, bouldering, surfing, cycling, birdwatching, fishing, running, walking, mountains, nature',
  social: 'karaoke, nightlife, board games, volunteering, dance, festivals, concerts, comedy, improv, book club',
  calm: 'yoga, meditation, tea, gardening, fishing, birdwatching, reading, books, painting, pottery, walking',
  funny: 'comedy, stand-up, improv, memes, podcasts'
}
// built on first use: recs.js and this file import each other, so nothing here may call canon() while modules load
let LEX = null
const lex = () => { if (!LEX) { LEX = new Map(); for (const [f, list] of Object.entries(LEXICON)) for (const t of list.split(',').map(x => canon(x.trim()))) (LEX.get(t) || LEX.set(t, new Set()).get(t)).add(f) } return LEX }

export const PARAMS = { restart: 0.45, hops: 3, iters: 25, keep: 60, curatedFam: 0.6, curatedRel: 0.3, lexicon: 0.35, lexiconConf: 0.5, vibeW: 0.7, minSupport: 2, shrink: 3 }

const key = (a, b) => a < b ? a + '\u0001' + b : b + '\u0001' + a
/** normalised PMI in [-1, 1] from counts */
function npmi(nab, na, nb, N) { if (!nab || !na || !nb || !N) return 0; const pab = nab / N, pa = na / N, pb = nb / N; if (pab >= 1) return 1; return Math.log(pab / (pa * pb)) / -Math.log(pab) }

/**
 * inputs (all REAL data gathered by the server):
 *   profiles:    [[interest, ...], ...]                       one list per eligible account
 *   vibes:       [{ user, concept, facet }]                    one row per vote
 *   connections: [[interestsA[], interestsB[]], ...]           one pair per good connection
 *   contents:    [[concept, ...], ...]                         concepts appearing together in one event / room
 * returns a graph { adj: Map(node -> Map(node -> {w, c, src:Set})), df: Map(concept -> users listing it), N, stats }
 */
export function build({ profiles = [], vibes = [], connections = [], contents = [] } = {}) {
  const ev = new Map() // edge key -> { a, b, parts: [{src, w, c}] }
  const add = (a, b, src, w, c) => { if (!a || !b || a === b || w <= 0) return; const k = key(a, b); const e = ev.get(k) || ev.set(k, { a, b, parts: [] }).get(k); e.parts.push({ src, w: Math.min(1, w), c: Math.max(0, Math.min(1, c)) }) }
  const P = PARAMS
  // concepts we know about
  const df = new Map(), lists = profiles.map(l => [...new Set((l || []).map(canon).filter(Boolean))])
  for (const l of lists) for (const c of l) df.set(c, (df.get(c) || 0) + 1)
  const N = lists.filter(l => l.length).length
  const concepts = new Set([...df.keys()])
  for (const v of vibes) concepts.add(canon(v.concept))
  for (const l of contents) for (const c of l) concepts.add(canon(c))
  // curated
  for (const c of concepts) {
    for (const f of familiesOf(c)) add(c, 'fam:' + f, 'curated', P.curatedFam, 0.6)
    for (const f of lex().get(c) || []) add(c, 'f:' + f, 'curated', P.lexicon, P.lexiconConf)
  }
  for (const f of FAMILY_NAMES) for (const g of FAMILY_NAMES) if (f < g && RELATED_PAIRS.has(f + '|' + g)) add('fam:' + f, 'fam:' + g, 'curated', P.curatedRel, 0.6)
  // vibes: votes per (concept, facet), one per person
  const votes = new Map()
  for (const v of vibes) { const c = canon(v.concept); if (!c || !FACETS.includes(v.facet)) continue; const k = c + '\u0001' + v.facet; (votes.get(k) || votes.set(k, new Set()).get(k)).add(v.user) }
  for (const [k, who] of votes) { const [c, f] = k.split('\u0001'); add(c, 'f:' + f, 'vibes', P.vibeW, 1 - Math.exp(-who.size / 2)) }
  // co-occurrence on profiles
  const pair = (rows, src) => {
    const n = new Map(), co = new Map(); let M = 0
    for (const r of rows) { if (!r.length) continue; M++; for (const a of r) n.set(a, (n.get(a) || 0) + 1); for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) { const k = key(r[i], r[j]); co.set(k, (co.get(k) || 0) + 1) } }
    for (const [k, c] of co) { if (c < P.minSupport) continue; const [a, b] = k.split('\u0001'); const v = npmi(c, n.get(a), n.get(b), M); if (v > 0.05) add(a, b, src, v, c / (c + P.shrink)) }
  }
  pair(lists, 'profiles')
  pair(contents.map(l => [...new Set(l.map(canon).filter(Boolean))]), 'content')
  // connections: count (a on one side, b on the other) across good connections; NPMI over sides
  {
    const sideN = new Map(), co = new Map(); let M = 0
    for (const [A0, B0] of connections) {
      const A = [...new Set((A0 || []).map(canon).filter(Boolean))], B = [...new Set((B0 || []).map(canon).filter(Boolean))]; if (!A.length || !B.length) continue
      M++; const seen = new Set()
      for (const x of new Set([...A, ...B])) sideN.set(x, (sideN.get(x) || 0) + 1)
      for (const a of A) for (const b of B) { if (a === b) continue; const k = key(a, b); if (!seen.has(k)) { seen.add(k); co.set(k, (co.get(k) || 0) + 1) } }
    }
    for (const [k, c] of co) { if (c < P.minSupport) continue; const [a, b] = k.split('\u0001'); const v = Math.max(npmi(c, sideN.get(a), sideN.get(b), M), 0.15); add(a, b, 'connections', v, c / (c + P.shrink)) }
  }
  // combine evidence (noisy-OR) into an adjacency map
  const adj = new Map(), put = (x, y, e) => (adj.get(x) || adj.set(x, new Map()).get(x)).set(y, e)
  let edges = 0; const bySrc = {}
  for (const { a, b, parts } of ev.values()) {
    let miss = 1; const src = new Set(); let c = 0
    for (const p of parts) { miss *= 1 - p.w * p.c; src.add(p.src); c = Math.max(c, p.c); bySrc[p.src] = (bySrc[p.src] || 0) + 1 }
    const w = 1 - miss; if (w < 0.01) continue
    const e = { w, c, src }; put(a, b, e); put(b, a, e); edges++
  }
  return { adj, df, N, stats: { concepts: concepts.size, edges, bySrc } }
}

export const isBridge = n => n.startsWith('f:') || n.startsWith('fam:')
// an interest the lattice hasn't seen yet (typed a moment ago, before the next rebuild) still gets its obvious curated links,
// so a brand-new interest is never worse off than in the old flat scorer
const VIRT = new Map()
function virtualEdges(n) {
  if (isBridge(n)) return null
  if (VIRT.has(n)) return VIRT.get(n)
  const m = new Map()
  for (const f of familiesOf(n)) m.set('fam:' + f, { w: PARAMS.curatedFam, c: 0.6, src: new Set(['curated']) })
  for (const f of lex().get(n) || []) m.set('f:' + f, { w: PARAMS.lexicon, c: PARAMS.lexiconConf, src: new Set(['curated']) })
  if (VIRT.size > 5000) VIRT.clear()
  VIRT.set(n, m); return m
}

/**
 * Personalized PageRank (power iteration, truncated at PARAMS.hops). seeds: Map(concept -> weight).
 * Returns Map(concept -> score), concepts only (bridges removed), top PARAMS.keep, scores sum to <= 1.
 */
export function ppr(g, seeds, opts = {}) {
  const P = { ...PARAMS, ...opts }
  const s0 = new Map(); let tot = 0
  for (const [c0, w] of seeds) { const c = canon(c0); if (!c || !(w > 0)) continue; s0.set(c, (s0.get(c) || 0) + w); tot += w }
  if (!tot) return new Map()
  for (const [c, w] of s0) s0.set(c, w / tot)
  // walk: mass that hasn't restarted moves along edges proportionally to w; we stop after `hops` steps (bounded explanation length)
  let frontier = new Map(s0), out = new Map()
  for (const [c, w] of s0) out.set(c, P.restart * w)
  for (let h = 1; h <= P.hops; h++) {
    const next = new Map()
    for (const [n, m] of frontier) {
      const nb = g.adj.get(n) || virtualEdges(n); if (!nb || !nb.size) continue
      let sw = 0; for (const e of nb.values()) sw += e.w
      for (const [x, e] of nb) next.set(x, (next.get(x) || 0) + (1 - P.restart) * m * (e.w / sw))
    }
    for (const [x, m] of next) out.set(x, (out.get(x) || 0) + P.restart * m)
    frontier = next
  }
  // bridges: dropped for anything shown as a recommendation; kept (opts.bridges) when comparing two people, see cosine()
  return new Map([...out].filter(([n]) => opts.bridges || !isBridge(n)).sort((a, b) => b[1] - a[1]).slice(0, P.keep * (opts.bridges ? 2 : 1)))
}

/** smoothed, capped IDF (Illusions' form). Common interests ~1, rare ones up to 2.5. */
export const idf = (g, c) => Math.min(2.5, Math.log((g.N + 1) / ((g.df.get(canon(c)) || 0) + 1)) + 1)

/** direct resonance: how much of MY interest weight we share, weighted by rarity. 0..1, plus the rare shared concepts */
export function direct(g, mine, theirs) {
  const A = [...new Set(mine.map(canon).filter(Boolean))], B = new Set(theirs.map(canon).filter(Boolean))
  if (!A.length) return { v: 0, shared: [], rare: [] }
  let num = 0, den = 0; const shared = []
  for (const c of A) { const w = idf(g, c); den += w; if (B.has(c)) { num += w; shared.push(c) } }
  shared.sort((a, b) => idf(g, b) - idf(g, a))
  const rare = shared.filter(c => idf(g, c) >= 1.6) // listed by under about a fifth of people
  return { v: num / den, shared, rare }
}

/** cosine of two PPR vectors, excluding `skip` (shared concepts already counted by direct()) */
export function cosine(a, b, skip = new Set()) {
  // shared families/vibes count at half weight: "both somewhere in music" helps, but never looks like a deep match
  const k2 = k => isBridge(k) ? 0.5 : 1
  let dot = 0, na = 0, nb = 0
  for (const [k, v0] of a) { if (skip.has(k)) continue; const v = v0 * k2(k); na += v * v; const w = b.get(k); if (w && !skip.has(k)) dot += v * w * k2(k) }
  for (const [k, v0] of b) if (!skip.has(k)) { const v = v0 * k2(k); nb += v * v }
  return na && nb ? dot / Math.sqrt(na * nb) : 0
}

/** the strongest short path between one of mine and one of theirs, for the "why" line. Returns {from, to, via, src} or null */
export function bestPath(g, mine, theirs) {
  const A = [...new Set(mine.map(canon).filter(Boolean))], B = new Set(theirs.map(canon).filter(Boolean))
  let best = null
  const consider = (score, p) => { if (!best || score > best.score) best = { score, ...p } }
  for (const a of A) {
    const na = g.adj.get(a); if (!na) continue
    for (const [x, e1] of na) {
      if (B.has(x) && !A.includes(x) && !isBridge(x)) consider(e1.w * e1.c + (e1.src.has('connections') ? 0.2 : 0), { from: a, to: x, via: null, src: [...e1.src] })
      if (!x.startsWith('f:')) continue // two-hop explanations go through a vibe ("both atmospheric"), not a family
      for (const [y, e2] of g.adj.get(x) || []) if (B.has(y) && y !== a && !A.includes(y) && !isBridge(y)) consider(0.8 * e1.w * e1.c * e2.w * e2.c, { from: a, to: y, via: x.slice(2), src: [...new Set([...e1.src, ...e2.src])] })
    }
  }
  return best && best.score > 0.02 ? best : null
}

/** "learning guitar" <-> "guitar", plus a short list of pairs where one person's thing needs the other's */
const COMPLEMENT = [['photography', 'fashion'], ['photography', 'modelling'], ['screenwriting', 'acting'], ['game dev', 'digital art'], ['songwriting', 'music production'], ['singing', 'music production'], ['filmmaking', 'acting'], ['web development', 'design'], ['startups', 'programming'], ['podcasts', 'comedy']]
const COMP = new Set(COMPLEMENT.flatMap(([a, b]) => [a + '|' + b, b + '|' + a]))
export function complement(mine, theirs) {
  const raw = l => (l || []).map(x => String(x || '').toLowerCase().trim())
  const A = raw(mine), B = raw(theirs), Bc = new Set(B.map(canon)), out = []
  for (const a of A) {
    const m = /^(learning|learn|beginner|new to|getting into)\s+(.+)$/.exec(a)
    if (m && Bc.has(canon(m[2]))) out.push({ kind: 'learn', mine: canon(m[2]), theirs: canon(m[2]) })
  }
  for (const b of B) { const m = /^(learning|learn|beginner|new to|getting into)\s+(.+)$/.exec(b); if (m && A.map(canon).includes(canon(m[2]))) out.push({ kind: 'teach', mine: canon(m[2]), theirs: canon(m[2]) }) }
  for (const a of A.map(canon)) for (const b of Bc) if (COMP.has(a + '|' + b)) out.push({ kind: 'pair', mine: a, theirs: b })
  return out
}

/**
 * MMR re-rank with a relevance floor and two exploration slots (both decided in .ai-collab/shared-notes.md):
 *   items: [{ id, s, sig:Set (concepts+families), tags: { lattice: bool, different: bool } }]
 *   returns ids in order + which slot each came from
 */
export function rerank(items, { lambda = 0.75, top = 20, floor = 0.35, relatedSlot = 3, differentSlot = 8 } = {}) {
  if (!items.length) return []
  const lo = Math.min(...items.map(x => x.s)), hi = Math.max(...items.map(x => x.s)), rel = x => hi > lo ? (x.s - lo) / (hi - lo) : 1
  const jac = (a, b) => { if (!a.size || !b.size) return 0; let n = 0; for (const x of a) if (b.has(x)) n++; return n / (a.size + b.size - n) }
  const byS = (a, b) => b.s - a.s || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0) // ties broken by id, not by input order (Illusions' review)
  const pool = items.slice().sort(byS), out = []
  const take = (x, slot) => { out.push({ id: x.id, slot }); pool.splice(pool.indexOf(x), 1) }
  while (pool.length && out.length < top) {
    const i = out.length
    const slotKind = i === relatedSlot ? 'related' : i === differentSlot ? 'different' : null
    if (slotKind) {
      const c = pool.find(x => (slotKind === 'related' ? x.tags.lattice : x.tags.different) && rel(x) >= floor * 0.6)
      if (c) { take(c, slotKind); continue }
    }
    let best = null, bv = -Infinity
    for (const x of pool) {
      const r = rel(x); if (r < floor && out.length) continue
      const red = out.length ? Math.max(...out.map(o => jac(x.sig, items.find(y => y.id === o.id).sig))) : 0
      const v = lambda * r - (1 - lambda) * red
      if (v > bv + 1e-12) { bv = v; best = x }
    }
    if (!best) break
    take(best, 'mmr')
  }
  for (const x of pool.sort(byS)) out.push({ id: x.id, slot: 'rest' })
  return out
}
/** average pairwise Jaccard of the first k (lower = more varied). Used by tests and scripts/recs-eval.mjs */
export function intraListSimilarity(order, sigOf, k = 10) {
  const ids = order.slice(0, k); let s = 0, n = 0
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) { const a = sigOf(ids[i]), b = sigOf(ids[j]); let x = 0; for (const t of a) if (b.has(t)) x++; s += a.size + b.size - x ? x / (a.size + b.size - x) : 0; n++ }
  return n ? s / n : 0
}
/** the set used for diversity: concepts plus their families */
export function signature(interests) { const s = new Set(); for (const c of (interests || []).map(canon).filter(Boolean)) { s.add(c); for (const f of familiesOf(c)) s.add('fam:' + f) } return s }

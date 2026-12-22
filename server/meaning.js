// hellosame Resonance, step 1 (docs/RESONANCE_DESIGN.md layers 1, 2, 4, 9). Sits ON TOP of the Connection Lattice (layer 0).
// Layer 1 Meaning: what people write, as vectors (local model, server/meaning-worker.js).
// Layer 2 Sides:  a person = 1-5 clusters of the things they published (+ things they engaged with, if learning is on).
// Layer 4 Resonance: thread (strongest side-to-side match), breadth (how much of you they match), and
//         "one thing in common" = thread - breadth (relevant AND unexpected = serendipity).
// Layer 9 Content -> people: an item's vector vs everyone's sides.
// Everything here except Embedder is pure (no database, no network) so tests can check it directly.
import { Worker } from 'node:worker_threads'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// which open model reads text. Chosen by measurement (scripts/bench-models.mjs); override with MEANING_MODEL for experiments.
export const MODEL = process.env.MEANING_MODEL || 'Xenova/all-MiniLM-L6-v2'
export const POOLING = { 'Xenova/bge-small-en-v1.5': 'cls', 'Xenova/bge-base-en-v1.5': 'cls' } // others: mean
export const PARAMS = {
  mergeAt: 0.42,     // average-linkage cosine above which two groups of things are the same "side"
  maxSides: 5,
  // calibration from REAL pairs (Stack Exchange crafts + musicfans, 500 pairs): random posts on the same site have median
  // cosine 0.13 (95th percentile 0.34); a question and its own answer have median 0.60. So 0.15 -> 0 (unrelated), 0.60 -> 1.
  lo: 0.15, hi: 0.60,
  // single-word interests behave differently ("jazz" vs "chess" = 0.44 is noise). Measured on hellosame's 261 interest names:
  // different-family pairs median 0.25, 95th pct 0.40; same-family median 0.36, 95th 0.60 -> short<->short: 0.33 -> 0, 0.68 -> 1
  shortLo: 0.33, shortHi: 0.68,
  // interest name vs a real post (261 names x 150 real music posts): unrelated median 0.03, 95th 0.16; music<->music median 0.13,
  // 90th 0.26 -> mixed: 0.10 -> 0, 0.40 -> 1
  mixLo: 0.10, mixHi: 0.40,
  shown: 0.42, shownShort: 0.8,       // a "why" is only shown above calibrated 0.42 = raw 0.34, i.e. closer than 95% of random pairs
  maxItems: 80,      // most recent / heaviest things per person that shape their sides
}

// ---------- vector maths ----------
export const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s }
export const norm = v => { const n = Math.sqrt(dot(v, v)) || 1; const o = new Float32Array(v.length); for (let i = 0; i < v.length; i++) o[i] = v[i] / n; return o }
// sa / sb: is each side made only of short texts (listed interests)? Picks the measured calibration for that kind of comparison
export const cal = (c, sa = false, sb = false) => {
  const [lo, hi] = sa && sb ? [PARAMS.shortLo, PARAMS.shortHi] : sa || sb ? [PARAMS.mixLo, PARAMS.mixHi] : [PARAMS.lo, PARAMS.hi]
  return Math.max(0, Math.min(1, (c - lo) / (hi - lo)))
}
export const toBlob = v => Buffer.from(v.buffer, v.byteOffset, v.byteLength)
export const fromBlob = b => new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))

// ---------- layer 2: sides ----------
// items: [{ key, vec, w, own, short }] (short = a listed interest, a few words). Average-linkage agglomerative clustering on cosine, then merge down to maxSides.
// Returns sides sorted by weight: { c (unit centroid), w (share of the person, sums to 1), keys (closest first), own (own keys, closest first) }
export function sidesOf(items, { mutes = [] } = {}) {
  items = items.filter(x => x.vec && x.w > 0).sort((a, b) => b.w - a.w).slice(0, PARAMS.maxItems)
  if (!items.length) return []
  const n = items.length, S = Array.from({ length: n }, () => new Float32Array(n))
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) S[i][j] = S[j][i] = dot(items[i].vec, items[j].vec)
  let groups = items.map((_, i) => [i])
  const link = (A, B) => { let s = 0; for (const a of A) for (const b of B) s += S[a][b]; return s / (A.length * B.length) }
  for (;;) {
    if (groups.length <= 1) break
    let bi = -1, bj = -1, bv = -Infinity
    for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) { const v = link(groups[i], groups[j]); if (v > bv) { bv = v; bi = i; bj = j } }
    if (bv < PARAMS.mergeAt && groups.length <= PARAMS.maxSides) break
    groups[bi] = groups[bi].concat(groups[bj]); groups.splice(bj, 1)
  }
  const total = items.reduce((a, x) => a + x.w, 0)
  const sides = groups.map(g => {
    const c = new Float32Array(items[0].vec.length)
    for (const i of g) for (let k = 0; k < c.length; k++) c[k] += items[i].vec[k] * items[i].w
    const cn = norm(c), ranked = g.map(i => ({ x: items[i], s: dot(items[i].vec, cn) })).sort((a, b) => b.s - a.s)
    return { c: cn, w: g.reduce((a, i) => a + items[i].w, 0) / total, keys: ranked.map(r => r.x.key), own: ranked.filter(r => r.x.own).map(r => r.x.key), n: g.length, short: g.every(i => items[i].short) }
  }).sort((a, b) => b.w - a.w)
  // "don't match me on this": a muted side is kept for the owner's own view but marked, and never used for matching
  for (const s of sides) s.muted = mutes.some(m => dot(m, s.c) >= 0.8)
  return sides
}
export const active = sides => { const a = sides.filter(s => !s.muted), t = a.reduce((x, s) => x + s.w, 0) || 1; return a.map(s => ({ ...s, w: s.w / t })) }

// ---------- layer 4: resonance between two people (u -> v, asymmetric) ----------
// thread  = best single side-to-side match, scaled a little by how big that side of YOU is
// breadth = how much of you, weighted by side size, they match
// common  = thread - breadth: one strong thing in common, otherwise a different world
export function resonance(uSides, vSides) {
  const U = active(uSides), V = active(vSides)
  if (!U.length || !V.length) return null
  const maxW = Math.max(...U.map(s => s.w))
  let thread = 0, breadth = 0, at = null
  for (const a of U) {
    let best = 0, bj = null
    for (const b of V) { const v = cal(dot(a.c, b.c), a.short, b.short); if (v > best) { best = v; bj = b } }
    breadth += a.w * best
    const t = best * (0.6 + 0.4 * a.w / maxW)
    if (t > thread) { thread = t; at = [a, bj] }
  }
  return { score: 0.6 * thread + 0.4 * breadth, thread, breadth, common: Math.max(0, thread - breadth), at }
}

// The closest pair of real things behind a match: one of MINE (any), one of THEIRS that the caller says may be shown.
export function evidence(at, vecOf, canShowTheirs, isShort = () => false) {
  if (!at) return null
  const [a, b] = at
  let best = null, bv = -1
  for (const k1 of a.own.slice(0, 8)) { const v1 = vecOf(k1); if (!v1) continue
    for (const k2 of b.own.slice(0, 8)) { if (!canShowTheirs(k2)) continue; const v2 = vecOf(k2); if (!v2) continue; const s = cal(dot(v1, v2), isShort(k1), isShort(k2)); if (s > bv) { bv = s; best = [k1, k2] } } }
  return best && { mine: best[0], theirs: best[1], sim: bv }
}

// ---------- layer 9: content -> people / content -> content ----------
export function fit(sides, vec, short = false) {
  const A = active(sides); if (!A.length || !vec) return null
  const maxW = Math.max(...A.map(s => s.w)); let best = 0, side = null
  let claim = null, margin = 0 // what we may SAY: the side that clears its own bar by the most (see shownFor)
  for (const s of A) { const v = cal(dot(s.c, vec), s.short, short) * (0.6 + 0.4 * s.w / maxW); if (v > best) { best = v; side = s }; const m = v / shownFor(s); if (m >= 1 && m > margin) { margin = m; claim = s } }
  return { fit: best, side, claim }
}
// the bar for SAYING two things connect. A side made only of one-word interests needs much more:
// measured (MiniLM, interest vs post): unrelated reaches raw 0.27-0.31 (Gym vs a night field recording, Jazz vs "Sunday league"),
// while real ones sit at 0.34-0.58 (Gardening vs planting garlic 0.35, Football vs Sunday league 0.42, Field recording 0.58).
// mixed-regime cal 0.8 = raw 0.34. Ranking still uses the soft score; this only decides what we claim on screen.
export const shownFor = side => side && side.short ? PARAMS.shownShort : PARAMS.shown
export const near = (vec, pool, k = 6, min = 0.25) => pool.map(x => ({ ...x, sim: cal(dot(vec, x.vec)) })).filter(x => x.sim >= min).sort((a, b) => b.sim - a.sim).slice(0, k)

// ---------- text helpers ----------
// a bio is several thoughts: split it so each can join the side it belongs to
export const sentences = t => String(t || '').split(/(?<=[.!?])\s+|\n+/).map(s => s.trim()).filter(s => s.length >= 12).slice(0, 8)
export const quote = (t, n = 40) => { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, '') + '\u2026' : t }

// ---------- the model, in a worker thread ----------
export class Embedder {
  constructor({ cacheDir, offline = false } = {}) {
    this.ready = false; this.failed = ''; this.pending = new Map(); this.seq = 0
    const file = path.join(path.dirname(fileURLToPath(import.meta.url)), 'meaning-worker.js')
    this.w = new Worker(file, { workerData: { model: MODEL, pooling: POOLING[MODEL] || 'mean', cacheDir, offline } })
    this.loaded = new Promise(res => {
      this.w.on('message', m => {
        if ('ready' in m) { this.ready = m.ready; this.failed = m.error || ''; return res(m.ready) }
        const p = this.pending.get(m.id); if (!p) return; this.pending.delete(m.id); if (!this.pending.size) this.w.unref()
        m.error ? p.rej(new Error(m.error)) : p.res(m.vecs)
      })
      this.w.on('error', e => { this.failed = String(e.message || e); this.ready = false; res(false); for (const p of this.pending.values()) p.rej(e); this.pending.clear() })
    })
    this.w.unref()
  }
  async embed(texts) {
    if (!texts.length) return []
    this.w.ref()
    if (!(await this.loaded)) throw new Error('meaning model unavailable: ' + this.failed)
    const id = ++this.seq
    // keep the process alive only while the model is working (so a server or script can still exit when idle)
    return new Promise((res, rej) => { this.pending.set(id, { res, rej }); this.w.ref(); this.w.postMessage({ id, texts }) })
  }
  close() { this.w.terminate() }
}

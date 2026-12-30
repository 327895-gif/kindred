// hellosame first visit (docs/CONCEPT.md stage 4): a wall of words to tap.
// PURE module (no database, no network). server/index.js POST /api/wall gathers what this person may see and passes it in.
// CLUE: every word on the wall was written by somebody here: what they like, what they called a board, what they have on, what a community is about.
//       There is no starter list and there must never be one (owner's rule). On an empty site the wall is empty and says so.
// CLUE: how many people wrote a word is not an input. Popular words would make every newcomer the same.
import { canon } from './recs.js'
import { wordsOf } from './feed.js'

export const FIRST = 36, OPENS = 4, LONGEST = 30, POOL = 600
const rnd = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; return (h >>> 0) / 4294967296 }
// addresses, handles and phone numbers are not something to like, and nobody should meet a stranger's on their first screen
const private_ = t => /@|:\/\/|www\.|\.(com|net|org|gg|io|me)\b/i.test(t) || (t.match(/\d/g) || []).length > 5

/** rows: [{ user, text }] -> [{ t, c, by:Set, words:Set }], one per word however people spell it. Too long = left out, never cut */
export function gather(rows) {
  const out = new Map()
  for (const r of rows) {
    const t = String(r.text || '').replace(/\s+/g, ' ').trim(), c = canon(t); if (c.length < 2 || t.length > LONGEST || private_(t)) continue
    const w = out.get(c) || out.set(c, { t, c, by: new Set(), words: wordsOf(t) }).get(c); w.by.add(r.user)
  }
  return [...out.values()]
}

/** 0..1: the same people wrote both, they share a word, or they mean something similar. meaning(cA, cB) -> 0..1, 0 when the model is off */
export function closeness(a, b, meaning) {
  let n = 0; for (const x of a.by) if (b.by.has(x)) n++
  const people = n ? n / Math.sqrt(a.by.size * b.by.size) * Math.min(1, 0.3 + 0.2 * n) : 0 // one person liking two things says a little, several say a lot
  let w = 0; for (const x of a.words) if (b.words.has(x)) w = 0.6
  const m = meaning ? meaning(a.c, b.c) : 0
  return 1 - (1 - people) * (1 - w) * (1 - (m >= 0.35 ? m : 0)) // below that two short words are close by accident (measured, see PARAMS in meaning.js)
}

const left = (words, have) => { const h = new Set([...have].map(canon)); return words.filter(w => !h.has(w.c)) }

/** the next words to show: unlike each other, from different people, a phrase before a single word */
export function next(words, { have = [], seed = '', n = FIRST, meaning } = {}) {
  let pool = left(words, have).map(w => ({ w, s: rnd(seed + w.c) + (/\s/.test(w.c) ? 0.35 : 0), near: 0 })).sort((a, b) => b.s - a.s)
  const more = pool.length > n, out = [], used = new Map(); pool = pool.slice(0, POOL)
  while (out.length < n && pool.length) {
    const score = p => p.s - 0.9 * p.near - 0.25 * Math.min(...[...p.w.by].map(u => used.get(u) || 0))
    let best = 0, bs = -Infinity; pool.forEach((p, i) => { const v = score(p); if (v > bs) { bs = v; best = i } })
    const [p] = pool.splice(best, 1); out.push(p.w); for (const u of p.w.by) used.set(u, (used.get(u) || 0) + 1)
    for (const o of pool) o.near = Math.max(o.near, closeness(p.w, o.w, meaning))
  }
  return { words: out.map(w => w.t), more }
}

/** what opens beside a word when you tap it. The word may be one nobody here has written yet */
export function beside(text, words, { have = [], n = OPENS, meaning } = {}) {
  const c = canon(text); if (!c) return []
  const at = words.find(w => w.c === c) || { t: text, c, by: new Set(), words: wordsOf(text) }
  return left(words, [...have, text]).map(w => ({ w, s: closeness(at, w, meaning) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s || (a.w.c < b.w.c ? -1 : 1)).slice(0, n).map(x => x.w.t)
}

/**
 * You like the exact words someone put on a board, or the thing they have on: that joins you, the way a thing you both kept does.
 * mine: your interests. rows: [{ user, text, kind: 'board' | 'on' }] -> Map(user -> { s, line }). The fewer people have it, the more it says.
 */
export function echo(mine, rows, meId, people) {
  const likes = new Map(mine.map(t => [canon(t), t])), hits = new Map(), out = new Map(); likes.delete('')
  for (const r of rows) { const c = canon(r.text); if (r.user !== meId && likes.has(c)) (hits.get(c) || hits.set(c, new Map()).get(c)).set(r.user, r.kind) }
  for (const [c, who] of hits) {
    const s = Math.max(0, Math.log((people + 1) / (who.size + 1)))
    for (const [u, kind] of who) { const o = out.get(u) || out.set(u, { s: 0, top: -1, line: '' }).get(u); o.s += s; if (s > o.top) { o.top = s; o.line = kind === 'on' ? `Has \u201c${likes.get(c)}\u201d on, which you like` : `Has a board called \u201c${likes.get(c)}\u201d, which you like` } }
  }
  return out
}

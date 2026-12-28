// hellosame search: finds what someone meant, not only the letters they typed.
// PURE module (no database, no network). server/index.js POST /api/search gathers what this person may see and passes it in.
// Two honest groups, never blended:  exact = their words are in it (typos and word endings forgiven)
//                                    close = none or few of their words, but it means something similar (server/meaning.js)
// CLUE: likes, comments and member counts are not inputs on purpose. That is how big things bury small ones.
// CLUE: a search is a question, not a taste. It is never stored and never teaches recommendations anything.
const STOP = new Set('a an and are at be but by for from get got how i im in is it its me my of on or so that the this to was what when where who why will with you your'.split(' '))
export const words = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\u2019']/g, '').match(/[\p{L}\p{N}]+/gu) || []

/** Edits between two words (a swap of neighbours counts as one), giving up past max. */
export function edits(a, b, max = 2) {
  if (Math.abs(a.length - b.length) > max) return max + 1
  let two = [], prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const row = [i]; let low = i
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] !== b[j - 1]))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], two[j - 2] + 1)
      if (row[j] < low) low = row[j]
    }
    if (low > max) return max + 1
    two = prev; prev = row
  }
  return prev[b.length]
}
const stem = w => w.length > 4 ? w.replace(/(ing|ed|es|s)$/, '') : w.length === 4 ? w.replace(/s$/, '') : w
/** How well one typed word matches one written word, 0..1. Short words must be right: "cat" is not "car". */
export function wordMatch(q, w) {
  if (q === w) return 1
  if (q.length >= 3 && stem(q) === stem(w)) return 0.9
  if (q.length >= 3 && w.startsWith(q)) return 0.8
  const max = q.length >= 8 ? 2 : q.length >= 4 ? 1 : 0
  return max && q[0] === w[0] && edits(q, w, max) <= max ? 0.6 : 0
}
/**
 * docs: [{ id, kind, title, text, t }]. close(doc) -> 0..1 how near its meaning is (0 when unknown), bar = lowest worth showing.
 * Returns { exact: [{id, kind}], close: [{id, kind}] }, best first.
 */
export function search(query, docs, { close = () => 0, bar = 0.42, now = Date.now(), size = 30 } = {}) {
  const all = words(query), key = all.filter(w => !STOP.has(w)), Q = [...new Set(key.length ? key : all)].slice(0, 12); if (!Q.length) return { exact: [], close: [] }
  const phrase = all.join(' '), D = docs.map(d => ({ d, a: new Set(words(d.title)), b: new Set(words(d.text)), full: ' ' + words(`${d.title || ''} ${d.text || ''}`).join(' ') + ' ' }))
  const memo = new Map(), m = (q, w) => { const k = q + ' ' + w; if (!memo.has(k)) memo.set(k, wordMatch(q, w)); return memo.get(k) }
  const best = (q, set) => { if (set.has(q)) return 1; let v = 0; for (const w of set) { const x = m(q, w); if (x > v) v = x } return v }
  const hits = D.map(x => Q.map(q => { const a = best(q, x.a), b = best(q, x.b); return { v: Math.max(a, b), title: a >= b && a > 0 } }))
  const rare = Q.map((_, i) => Math.log(1 + D.length / (1 + hits.filter(h => h[i].v > 0).length))), sum = rare.reduce((a, x) => a + x, 0) || 1 // a rare word says more than a common one
  const exact = [], near = []
  D.forEach((x, k) => {
    const cover = hits[k].reduce((a, h, i) => a + h.v * rare[i], 0) / sum, title = hits[k].reduce((a, h, i) => a + (h.title ? h.v * rare[i] : 0), 0) / sum
    const got = hits[k].filter(h => h.v > 0).length / Q.length, fresh = x.d.t ? 0.1 * Math.pow(0.5, Math.max(0, now - x.d.t) / (30 * 86400e3)) : 0, c = close(x.d) || 0, r = { id: x.d.id, kind: x.d.kind }
    if (got === 1 || (Q.length > 2 && got >= 2 / 3)) exact.push({ ...r, s: cover + 0.4 * title + (all.length > 1 && x.full.includes(' ' + phrase + ' ') ? 0.5 : 0) + 0.3 * c + fresh })
    else if (c >= bar) near.push({ ...r, s: c + 0.2 * cover + fresh })
  })
  const done = l => l.sort((a, b) => b.s - a.s || (a.id < b.id ? -1 : 1)).slice(0, size).map(({ id, kind }) => ({ id, kind }))
  return { exact: done(exact), close: done(near) }
}

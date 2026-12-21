// Offline evaluation of people recommendations: v16 (flat interest overlap) vs v18 (Connection Lattice + diversity re-rank).
// Run: npm run recs:eval            (reads a COPY of data/kindred.db; never writes to data/)
//      npm run recs:eval -- path.db (any other copy)
// CLUE: honest by design. It only uses real rows. Ground truth = real positive outcomes (mutual follows, and people who both
//       learned a strong person-weight from each other, i.e. long calls / repeated good contact). With too few of those it
//       says so and prints structure only: it never fills gaps with made-up users.
// Method: leave-one-out. For each positive pair (u, v), rank every other same-age-group account for u using ONLY explicit
//       interests (no follows/affinity, which would leak the answer) and see where v lands. Metrics: HitRate@10, NDCG@10,
//       intra-list similarity of u's top 10 (lower = more varied), and how much of the top-10 exposure new accounts get.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import * as Rec from '../server/recs.js'
import * as Lat from '../server/lattice.js'
import * as Age from '../server/age.js'

const src = process.argv[2] || path.resolve('data/kindred.db')
if (!fs.existsSync(src)) { console.log('No database at ' + src + '. Nothing to evaluate.'); process.exit(0) }
const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'hs-eval-')), 'copy.db'); fs.copyFileSync(src, tmp)
for (const ext of ['-wal', '-shm']) if (fs.existsSync(src + ext)) fs.copyFileSync(src + ext, tmp + ext)
const db = new DatabaseSync(tmp, { readOnly: true })
const q = (sql, ...a) => { try { return db.prepare(sql).all(...a) } catch { return [] } }
const J = (s, d) => { try { return JSON.parse(s) } catch { return d } }

const users = q('SELECT id, interests, dob, created_at FROM users WHERE banned=0').map(u => ({ id: u.id, interests: J(u.interests, []) || [], band: Age.bandOfDob(u.dob), created: u.created_at }))
const byId = new Map(users.map(u => [u.id, u]))
const pairs = new Set()
for (const r of q('SELECT a.follower x, a.followee y FROM follows a JOIN follows b ON b.follower=a.followee AND b.followee=a.follower')) pairs.add(r.x + '|' + r.y)
for (const r of q("SELECT a.user_id x, substr(a.key,3) y FROM affinity a JOIN affinity b ON b.user_id=substr(a.key,3) AND b.key='p:'||a.user_id WHERE a.key LIKE 'p:%' AND a.w>=1.5 AND b.w>=1.5")) pairs.add(r.x + '|' + r.y)
// same age group, both known, the asker has interests (otherwise there's nothing to rank on)
const positives = [...pairs].map(k => k.split('|')).filter(([x, y]) => byId.has(x) && byId.has(y) && byId.get(x).interests.length && byId.get(x).band !== 'unknown' && byId.get(x).band === byId.get(y).band)

Rec.learnLinks(users.map(u => u.interests))
const g = Lat.build({ profiles: users.map(u => u.interests), vibes: q('SELECT user_id user, concept, facet FROM concept_facets'), connections: positives.map(([x, y]) => [byId.get(x).interests, byId.get(y).interests]),
  contents: q('SELECT title, description FROM events').map(e => Rec.interestsInText(e.title + ' ' + e.description)).filter(l => l.length > 1) })

console.log('hellosame recommendation evaluation (' + new Date().toISOString().slice(0, 10) + ')')
console.log(`accounts: ${users.length} (adults ${users.filter(u => u.band === 'adult').length}, teens ${users.filter(u => u.band === 'teen').length}, no date of birth ${users.filter(u => u.band === 'unknown').length})`)
console.log(`lattice: ${g.stats.concepts} concepts, ${g.stats.edges} links; evidence by source: ${JSON.stringify(g.stats.bySrc)}`)
console.log(`real positive outcomes (mutual follows / mutual strong contact): ${positives.length}`)

const vec = new Map(), vecOf = list => { const k = list.map(Rec.canon).sort().join(','); if (!vec.has(k)) vec.set(k, Lat.ppr(g, new Map(list.map(c => [Rec.canon(c), 1])), { bridges: true })); return vec.get(k) }
const NOW = Date.now()
function rankFor(u, variant) {
  const me = { id: u.id, interests: u.interests, learn: false }
  const ctx = { me, aff: { i: new Map(), p: new Map() }, follows: new Set(), followersOf: new Map(), people: new Map(), reports: new Map(), now: NOW }
  if (variant === 'v18') ctx.lat = { g, myVec: vecOf(u.interests), vecOf, feedback: new Map() }
  const cands = users.filter(v => v.id !== u.id && v.band === u.band && v.band !== 'unknown')
  const scored = cands.map(v => ({ v, r: Rec.scorePerson(ctx, { id: v.id, name: v.id, interests: v.interests, created: v.created }, { noJitter: true, quiet: true }) }))
  if (variant === 'v16') return scored.sort((a, b) => b.r.s - a.r.s).map(x => x.v.id)
  const order = Lat.rerank(scored.map(x => ({ id: x.v.id, s: x.r.s, sig: Lat.signature(x.v.interests), tags: { lattice: !!x.r.lattice, different: !!x.r.different } })))
  return order.map(o => o.id)
}
const MIN = 30
if (positives.length < MIN) {
  console.log(`\nNot enough real data to measure quality yet: ${positives.length} positive outcomes, need at least ${MIN}.`)
  console.log('Structure only (what the lattice can already do):')
}
const metrics = {}
for (const variant of ['v16', 'v18']) {
  let hits = 0, ndcg = 0, ils = 0, n = 0, lists = 0, newSlots = 0, slots = 0
  const sigOf = id => Lat.signature(byId.get(id).interests)
  // per person (Illusions' review): rank everyone for u once; relevant = ALL of u's real connections; NDCG@10 = DCG/IDCG; averaged over people
  const posOf = new Map(); for (const [x, y] of positives) (posOf.get(x) || posOf.set(x, new Set()).get(x)).add(y)
  for (const [x, rel] of posOf) {
    const r = rankFor(byId.get(x), variant).slice(0, 10); n++
    let dcg = 0; r.forEach((id, i) => { if (rel.has(id)) dcg += 1 / Math.log2(i + 2) })
    let idcg = 0; for (let i = 0; i < Math.min(10, rel.size); i++) idcg += 1 / Math.log2(i + 2)
    if (r.some(id => rel.has(id))) hits++; ndcg += idcg ? dcg / idcg : 0
  }
  for (const u of users.filter(u => u.interests.length && u.band !== 'unknown')) {
    const r = rankFor(u, variant).slice(0, 10); if (r.length < 2) continue
    ils += Lat.intraListSimilarity(r, sigOf, 10); lists++
    for (const id of r) { slots++; if (NOW - byId.get(id).created < 14 * 86400e3) newSlots++ }
  }
  const newShare = users.filter(u => NOW - u.created < 14 * 86400e3).length / Math.max(1, users.length)
  metrics[variant] = { 'HitRate@10 (any real connection in top 10)': n ? hits / n : null, 'NDCG@10': n ? ndcg / n : null, 'intra-list similarity (lower = more varied)': lists ? ils / lists : null, 'new accounts: share of top-10 slots / share of accounts': slots ? `${(newSlots / slots).toFixed(2)} / ${newShare.toFixed(2)}` : null, 'lists measured': lists, 'people evaluated': n }
}
const fmt = v => v === null ? 'n/a' : typeof v === 'number' ? v.toFixed(3) : v
console.log('\n' + ['metric', 'v16 flat', 'v18 lattice'].map((h, i) => h.padEnd(i ? 14 : 58)).join(''))
for (const k of Object.keys(metrics.v16)) console.log(k.padEnd(58) + fmt(metrics.v16[k]).padEnd(14) + fmt(metrics.v18[k]))
if (positives.length < MIN) console.log('\nHitRate/NDCG above are NOT meaningful at this size. Re-run when real people have made ' + MIN + '+ connections.')
db.close(); fs.rmSync(path.dirname(tmp), { recursive: true, force: true })

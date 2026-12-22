// Benchmark the people-matching layers on REAL public data (Stack Exchange data dump, CC BY-SA), offline only.
// Nothing from the dataset is copied into hellosame or the repo. Usage:
//   node scripts/bench-real.mjs <folder with Posts.xml + Comments.xml> [cutoff fraction, default 0.75]
// CLUE: proper evidence, not paragraphs we wrote. Real strangers, their own words, what they chose to engage with,
//       and who they actually went on to talk to. Time split: the algorithm sees ONLY what happened before the cut-off;
//       we check whether it predicts the NEW people each person talked to after it (pairs that had never interacted before).
// Inputs per person before the cut-off (mirrors hellosame):
//   - own writing (questions, answers)              -> like posts/bio     (Resonance layers 1-4, weight 1)
//   - posts they chose to answer/comment on         -> like liked/saved   (behaviour, weight 0.5)
//   - tags of what they asked/answered (top 8)      -> like listed interests (Layer 0 lattice)
//   - who they had already talked to                -> like follows/good calls (Layer 0 connections + social)
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'
import * as Rec from '../server/recs.js'
import * as Lat from '../server/lattice.js'
import * as M from '../server/meaning.js'

const dir = process.argv[2], cutFrac = Number(process.argv[3] || 0.75)
if (!dir || !fs.existsSync(path.join(dir, 'Posts.xml'))) { console.log('usage: node scripts/bench-real.mjs <dump folder> [cutoff]'); process.exit(1) }
const ent = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#xA;|&#xD;/g, ' ').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&amp;/g, '&')
const attrs = line => { const o = {}; for (const m of line.matchAll(/(\w+)="([^"]*)"/g)) o[m[1]] = m[2]; return o }
const rows = f => fs.readFileSync(path.join(dir, f), 'utf8').split('\n').filter(l => l.includes('<row ')).map(attrs)
const plain = h => ent(h).replace(/<pre[\s\S]*?<\/pre>|<code>[\s\S]*?<\/code>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()

// ---------- load ----------
const posts = new Map(), events = [] // events: { t, a (actor), b (other person), post (the question they engaged with) }
for (const r of rows('Posts.xml')) {
  if (!r.OwnerUserId || +r.OwnerUserId < 1 || !['1', '2'].includes(r.PostTypeId)) continue
  posts.set(r.Id, { id: r.Id, type: r.PostTypeId, owner: r.OwnerUserId, parent: r.ParentId, t: Date.parse(r.CreationDate), text: (r.Title ? ent(r.Title) + '. ' : '') + plain(r.Body || '').slice(0, 600), tags: (ent(r.Tags || '').match(/[^|<>]+/g) || []) })
}
const qOf = p => p.type === '1' ? p : posts.get(p.parent)
for (const p of posts.values()) if (p.type === '2') { const q = posts.get(p.parent); if (q && q.owner !== p.owner) events.push({ t: p.t, a: p.owner, b: q.owner, q: q.id, own: p.id }) }
for (const c of rows('Comments.xml')) { const p = posts.get(c.PostId); if (!p || !c.UserId || c.UserId === p.owner) continue; const q = qOf(p); events.push({ t: Date.parse(c.CreationDate), a: c.UserId, b: p.owner, q: q && q.id }) }
events.sort((x, y) => x.t - y.t)
const T = events[Math.floor(events.length * cutFrac)].t
const pairKey = (a, b) => a < b ? a + '|' + b : b + '|' + a
const before = new Set(events.filter(e => e.t < T).map(e => pairKey(e.a, e.b)))

// ---------- what each person looked like BEFORE the cut-off ----------
const P = new Map(), person = id => P.get(id) || P.set(id, { id, own: [], engaged: new Set(), tags: new Map(), talked: new Set(), n: 0 }).get(id)
for (const p of posts.values()) if (p.t < T) { const u = person(p.owner); u.own.push(p.id); u.n++; for (const t of (qOf(p) || {}).tags || []) u.tags.set(t, (u.tags.get(t) || 0) + 1) }
for (const e of events) if (e.t < T) { const u = person(e.a); u.n++; if (e.q) { u.engaged.add(e.q); for (const t of posts.get(e.q)?.tags || []) u.tags.set(t, (u.tags.get(t) || 0) + 0.5) } u.talked.add(e.b); person(e.b).talked.add(e.a) }
const cands = [...P.values()].filter(u => u.own.length + u.engaged.size >= 3)
const candSet = new Set(cands.map(u => u.id))
const interestsOf = u => [...u.tags].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([t]) => t.replace(/-/g, ' '))
// ground truth: NEW pairs after the cut-off, between people who were both active before it
const truth = new Map()
for (const e of events) if (e.t >= T && candSet.has(e.a) && candSet.has(e.b) && !before.has(pairKey(e.a, e.b))) {
  (truth.get(e.a) || truth.set(e.a, new Set()).get(e.a)).add(e.b); (truth.get(e.b) || truth.set(e.b, new Set()).get(e.b)).add(e.a)
}
console.log(`${path.basename(dir)}: ${posts.size} posts, ${events.length} interactions; cut-off ${new Date(T).toISOString().slice(0, 10)}; ${cands.length} people active before it; ${truth.size} of them made new connections after it`)

// ---------- embeddings (cached on disk next to the dump, never in the repo) ----------
const cacheFile = path.join(dir, '.vec-' + M.MODEL.replace(/\W+/g, '_') + '.bin'), need = new Set()
for (const u of cands) { for (const id of u.own) need.add(id); for (const id of u.engaged) need.add(id) }
const ids = [...need], vec = new Map()
const sig = crypto.createHash('sha1').update(M.MODEL + ids.join(',')).digest('hex')
if (fs.existsSync(cacheFile) && fs.readFileSync(cacheFile + '.sig', 'utf8') === sig) {
  const buf = fs.readFileSync(cacheFile), D = buf.byteLength / 4 / ids.length; ids.forEach((id, i) => vec.set(id, new Float32Array(buf.buffer.slice(buf.byteOffset + i * D * 4, buf.byteOffset + (i + 1) * D * 4))))
} else {
  const E = new M.Embedder({ cacheDir: path.resolve('.models') }), t0 = Date.now()
  for (let i = 0; i < ids.length; i += 64) { const vs = await E.embed(ids.slice(i, i + 64).map(id => posts.get(id).text)); vs.forEach((v, k) => vec.set(ids[i + k], v)); if (i % 1280 === 0) process.stderr.write(`\r  reading ${i}/${ids.length}`) }
  process.stderr.write(`\r  read ${ids.length} texts in ${((Date.now() - t0) / 1000).toFixed(0)} s\n`); E.close()
  fs.writeFileSync(cacheFile, Buffer.concat(ids.map(id => M.toBlob(vec.get(id))))); fs.writeFileSync(cacheFile + '.sig', sig)
}

// ---------- the methods ----------
const sidesCache = new Map()
const sidesOf = (u, withBehaviour) => {
  const k = u.id + (withBehaviour ? '+b' : ''); if (sidesCache.has(k)) return sidesCache.get(k)
  const items = u.own.map(id => ({ key: id, vec: vec.get(id), w: 1, own: true }))
  if (withBehaviour) for (const id of u.engaged) if (!u.own.includes(id)) items.push({ key: id, vec: vec.get(id), w: 0.5, own: false })
  const s = M.sidesOf(items); sidesCache.set(k, s); return s
}
// people with no material in one modality just get 0 for it
const lattice = Lat.build({ profiles: cands.map(interestsOf), connections: [...before].map(k => k.split('|')).filter(([a, b]) => P.has(a) && P.has(b)).map(([a, b]) => [interestsOf(P.get(a)), interestsOf(P.get(b))]) })
Rec.learnLinks(cands.map(interestsOf))
const vcache = new Map(), vecOfI = list => { const k = list.join(','); if (!vcache.has(k)) vcache.set(k, Lat.ppr(lattice, new Map(list.map(c => [Rec.canon(c), 1])), { bridges: true })); return vcache.get(k) }
const pop = new Map(cands.map(u => [u.id, u.talked.size]))
const followersOf = new Map(cands.map(u => [u.id, u.talked]))
// behaviour-only collaborative filtering: engaged with the same questions (Jaccard). A strong, honest baseline.
const jac = (a, b) => { let n = 0; for (const x of a) if (b.has(x)) n++; return n ? n / (a.size + b.size - n) : 0 }
const actsOf = u => new Set([...u.engaged, ...u.own.map(id => qOf(posts.get(id))?.id).filter(Boolean)])
const actCache = new Map(), acts = u => actCache.get(u.id) || actCache.set(u.id, actsOf(u)).get(u.id)

function layer0(u, v) {
  const ctx = { me: { id: u.id, interests: interestsOf(u), learn: false }, aff: { i: new Map(), p: new Map() }, follows: u.talked, followersOf, people: new Map(), reports: new Map(), now: T,
    lat: { g: lattice, myVec: vecOfI(interestsOf(u)), vecOf: vecOfI, feedback: new Map() } }
  return Rec.scorePerson(ctx, { id: v.id, name: v.id, interests: interestsOf(v), created: 0 }, { noJitter: true, quiet: true }).s
}
const res = (u, v, b) => (M.resonance(sidesOf(u, b), sidesOf(v, b)) || { score: 0 }).score
const METHODS = {
  'random (floor)': (() => { let x = 7; return () => (x = (x * 16807) % 2147483647) / 2147483647 })(), // seeded, so runs repeat
  'popularity': (u, v) => pop.get(v.id),
  'Layer 0: lattice on tags (today)': layer0,
  'Layer 1-4: meaning, own writing only': (u, v) => res(u, v, false),
  'Layer 1-4: meaning + behaviour': (u, v) => res(u, v, true),
  'behaviour only: same things engaged with': (u, v) => jac(acts(u), acts(v)),
  'Layer 0 + meaning + behaviour (hellosame)': (u, v) => layer0(u, v) + 3 * res(u, v, true),
}
// ---------- evaluate ----------
// CLUE: two views. "all" = everyone. "beyond hubs" = the 5% most-connected people are removed from both the candidates and the
//       answers, because hellosame deliberately does not push popular people; the question there is whether a layer finds the
//       RIGHT ordinary person, not the obvious hub.
const hubs = new Set([...pop].sort((a, b) => b[1] - a[1]).slice(0, Math.ceil(cands.length * 0.05)).map(([id]) => id))
const askers = [...truth.keys()].filter(id => P.get(id).own.length + P.get(id).engaged.size >= 3)
const sample = askers.length > 300 ? askers.filter((_, i) => i % Math.ceil(askers.length / 300) === 0) : askers
function evaluate(f, noHubs) {
  let hit = 0, ndcg = 0, mrr = 0, n = 0
  for (const id of sample) {
    const u = P.get(id), rel = new Set([...truth.get(id)].filter(x => !noHubs || !hubs.has(x))); if (!rel.size || (noHubs && hubs.has(id))) continue
    n++
    const ranked = cands.filter(v => v.id !== id && !u.talked.has(v.id) && (!noHubs || !hubs.has(v.id))).map(v => ({ id: v.id, s: f(u, v) })).sort((a, b) => b.s - a.s || (a.id < b.id ? -1 : 1))
    const first = ranked.findIndex(x => rel.has(x.id)); if (first >= 0) mrr += 1 / (first + 1)
    let dcg = 0; ranked.slice(0, 10).forEach((x, i) => { if (rel.has(x.id)) dcg += 1 / Math.log2(i + 2) })
    let idcg = 0; for (let i = 0; i < Math.min(10, rel.size); i++) idcg += 1 / Math.log2(i + 2)
    if (ranked.slice(0, 10).some(x => rel.has(x.id))) hit++; ndcg += dcg / idcg
  }
  return { hit: hit / n, ndcg: ndcg / n, mrr: mrr / n, n }
}
const results = {}
if (process.env.BENCH_GRID) {
  // tuning: score = a*L0 + b*meaning(own) + c*behaviour(jaccard) + d*log(1+popularity); grid from env (JSON list of [a,b,c,d])
  const L0 = new Map(), R = new Map(), key = (u, v) => u.id + '|' + v.id
  const memo = (m, f) => (u, v) => { const k = key(u, v); if (!m.has(k)) m.set(k, f(u, v)); return m.get(k) }
  const l0 = memo(L0, layer0), r = memo(R, (u, v) => res(u, v, false))
  for (const [a, b, c, d] of JSON.parse(process.env.BENCH_GRID)) {
    const f = (u, v) => a * l0(u, v) + b * r(u, v) + c * 10 * jac(acts(u), acts(v)) + d * Math.log1p(pop.get(v.id))
    const x = evaluate(f, false), y = evaluate(f, true); results[[a, b, c, d].join(',')] = { all: x, beyond: y }
    console.log(`L0 ${a} meaning ${b} behaviour ${c} popularity ${d}`.padEnd(46) + `all ndcg ${x.ndcg.toFixed(3)} hit ${x.hit.toFixed(3)} | beyond hubs ndcg ${y.ndcg.toFixed(3)} hit ${y.hit.toFixed(3)}`)
  }
} else {
  console.log(`evaluating ${sample.length} people, each ranking ${cands.length - 1} others (minus people they had already talked to); hubs = top ${hubs.size}\n`)
  console.log('method'.padEnd(46) + '| all: Hit@10  NDCG@10  MRR   | beyond hubs: Hit@10  NDCG@10  MRR')
  for (const [name, f] of Object.entries(METHODS)) {
    const x = evaluate(f, false), y = evaluate(f, true); results[name] = { all: x, beyond: y }
    console.log(name.padEnd(46) + '|      ' + [x.hit, x.ndcg, x.mrr].map(v => v.toFixed(3)).join('    ') + ' |              ' + [y.hit, y.ndcg, y.mrr].map(v => v.toFixed(3)).join('    '))
  }
}
fs.writeFileSync(path.join(dir, '.bench-result.json'), JSON.stringify({ site: path.basename(dir), cut: T, people: sample.length, cands: cands.length, results }, null, 1))

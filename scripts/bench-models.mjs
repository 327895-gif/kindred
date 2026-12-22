// Pick the meaning model by MEASUREMENT, not habit. For each open model (all run locally):
//   1. STS Benchmark (test split, 1,379 real sentence pairs rated 0-5 by people): Spearman correlation with human judgement
//   2. speed (texts per second on this machine)
//   3. the real people-matching benchmark (scripts/bench-real.mjs): meaning alone, and the full hellosame mix
// Usage: node scripts/bench-models.mjs <stsbenchmark test.jsonl> <stack exchange site folder>...
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process'
const [sts, ...sites] = process.argv.slice(2)
const MODELS = (process.env.MODELS || 'Xenova/all-MiniLM-L6-v2,Xenova/bge-small-en-v1.5,Xenova/gte-small,Xenova/all-mpnet-base-v2,Xenova/paraphrase-multilingual-MiniLM-L12-v2').split(',')
const rank = a => { const o = a.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0]), r = new Array(a.length); for (let i = 0; i < o.length;) { let j = i; while (j + 1 < o.length && o[j + 1][0] === o[i][0]) j++; for (let k = i; k <= j; k++) r[o[k][1]] = (i + j) / 2; i = j + 1 } return r }
const spearman = (a, b) => { const ra = rank(a), rb = rank(b), n = a.length, ma = ra.reduce((x, y) => x + y) / n, mb = rb.reduce((x, y) => x + y) / n; let num = 0, da = 0, db = 0; for (let i = 0; i < n; i++) { num += (ra[i] - ma) * (rb[i] - mb); da += (ra[i] - ma) ** 2; db += (rb[i] - mb) ** 2 } return num / Math.sqrt(da * db) }
const pairs = fs.readFileSync(sts, 'utf8').trim().split('\n').map(l => JSON.parse(l))
const out = []
for (const model of MODELS) {
  process.env.MEANING_MODEL = model
  const M = await import('../server/meaning.js?m=' + encodeURIComponent(model))
  const E = new M.Embedder({ cacheDir: path.resolve('.models') })
  const t0 = Date.now(); const a = []; const b = []
  for (let i = 0; i < pairs.length; i += 64) { a.push(...await E.embed(pairs.slice(i, i + 64).map(p => p.sentence1))); b.push(...await E.embed(pairs.slice(i, i + 64).map(p => p.sentence2))) }
  const secs = (Date.now() - t0) / 1000; E.close()
  const rho = spearman(pairs.map(p => p.score), a.map((v, i) => M.dot(v, b[i])))
  const row = { model, dims: a[0].length, sts: rho, perSec: (pairs.length * 2) / secs, sites: {} }
  for (const site of sites) {
    const txt = execFileSync('node', ['scripts/bench-real.mjs', site], { env: { ...process.env, MEANING_MODEL: model, BENCH_GRID: '[[0,1,0,0],[0.3,6,1,0]]' }, stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 26 }).toString()
    const r = JSON.parse(fs.readFileSync(path.join(site, '.bench-result.json'), 'utf8')).results
    row.sites[path.basename(site)] = { meaning: r['0,1,0,0'], mix: r['0.3,6,1,0'] }
  }
  out.push(row)
  const sv = Object.values(row.sites), avg = f => sv.length ? sv.reduce((x, s) => x + f(s), 0) / sv.length : NaN
  console.log(`${model.padEnd(46)} dims ${String(row.dims).padEnd(4)} STS ${rho.toFixed(3)}  ${row.perSec.toFixed(0).padStart(4)} texts/s | people (avg ${sv.length} sites) meaning NDCG all ${avg(s => s.meaning.all.ndcg).toFixed(3)} beyond-hubs ${avg(s => s.meaning.beyond.ndcg).toFixed(3)} | full mix all ${avg(s => s.mix.all.ndcg).toFixed(3)} beyond-hubs ${avg(s => s.mix.beyond.ndcg).toFixed(3)}`)
}
if (process.env.BENCH_OUT) fs.writeFileSync(process.env.BENCH_OUT, JSON.stringify(out, null, 1))

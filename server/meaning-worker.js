// Runs the text-meaning model (all-MiniLM-L6-v2) off the main thread, so the site never pauses while it reads.
// CLUE: the model runs HERE, on our own server. Model files are downloaded once into .models/ (weights only); no user text
//       is ever sent anywhere. Messages in: { id, texts }. Out: { id, vecs: Float32Array[] } or { id, error }.
import { parentPort, workerData } from 'node:worker_threads'

let pipe = null
async function load() {
  const { pipeline, env } = await import('@huggingface/transformers')
  env.cacheDir = workerData.cacheDir
  if (workerData.offline) env.allowRemoteModels = false
  pipe = await pipeline('feature-extraction', workerData.model, { dtype: 'q8' })
}
const ready = load().then(() => parentPort.postMessage({ ready: true }), e => parentPort.postMessage({ ready: false, error: String(e && e.message || e) }))
parentPort.on('message', async ({ id, texts }) => {
  try {
    await ready
    if (!pipe) throw new Error('model not loaded')
    const out = await pipe(texts, { pooling: workerData.pooling || 'mean', normalize: true }), d = out.dims[1], data = out.data
    const vecs = texts.map((_, i) => Float32Array.from(data.subarray(i * d, (i + 1) * d)))
    parentPort.postMessage({ id, vecs })
  } catch (e) { parentPort.postMessage({ id, error: String(e && e.message || e) }) }
})

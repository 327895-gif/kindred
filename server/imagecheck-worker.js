// Checks uploaded images for nudity, off the main thread. Model: AdamCodd/vit-base-nsfw-detector (Apache-2.0, ViT, labels sfw/nsfw),
// run by transformers.js on OUR server: images are never sent anywhere. Files are downloaded once into the models folder.
// In: { id, jpeg (Uint8Array, a small first-frame JPEG) }. Out: { id, nsfw (0..1) } or { id, error }.
import { parentPort, workerData } from 'node:worker_threads'

let pipe = null, RawImage = null
async function load() {
  const T = await import('@huggingface/transformers')
  T.env.cacheDir = workerData.cacheDir
  if (workerData.offline) T.env.allowRemoteModels = false
  RawImage = T.RawImage
  pipe = await T.pipeline('image-classification', workerData.model, { dtype: 'q8' })
}
const ready = load().then(() => parentPort.postMessage({ ready: true }), e => parentPort.postMessage({ ready: false, error: String(e && e.message || e) }))
parentPort.on('message', async ({ id, jpeg }) => {
  try {
    await ready
    if (!pipe) throw new Error('image model not loaded')
    const img = await RawImage.fromBlob(new Blob([jpeg], { type: 'image/jpeg' }))
    const out = await pipe(img, { top_k: 2 })
    const nsfw = out.find(o => /nsfw/i.test(o.label))?.score ?? (1 - (out.find(o => /sfw/i.test(o.label))?.score ?? 1))
    parentPort.postMessage({ id, nsfw })
  } catch (e) { parentPort.postMessage({ id, error: String(e && e.message || e) }) }
})

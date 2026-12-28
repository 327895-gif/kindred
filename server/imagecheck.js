// hellosame upload safety (v20). Every uploaded image (avatar, banner, post photo, room cover) passes through here BEFORE it is stored:
//  1. cleaned: re-encoded by sharp, which drops ALL metadata (phone photos carry GPS coordinates in EXIF: "never expose exact
//     locations"), turns it upright, and caps the size. What we store is the cleaned copy, never the original bytes.
//  2. checked: a nudity classifier on our own server (imagecheck-worker.js). Scores are probabilities, not certainty:
//       >= REJECT  -> refused ("looks like nudity"); the image is NOT stored anywhere (we never keep possibly-illegal images)
//       >= REVIEW  -> stored, and a moderator is asked to look (automatic report)
//     The thresholds are starting guesses (docs/SAFETY_DESIGN.md "open questions"): tune them on real reports.
//  3. known child-abuse images are matched by Cloudflare's CSAM Scanning Tool on the way out (docs/LAUNCH.md step 6), not here.
// Videos can't be cleaned or checked without ffmpeg, so video uploads are OFF in production unless VIDEO_UPLOADS=1.
import { Worker } from 'node:worker_threads'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const prod = process.env.NODE_ENV === 'production'
export const MODEL = 'AdamCodd/vit-base-nsfw-detector'
export const REJECT = Number(process.env.IMAGE_REJECT || 0.85), REVIEW = Number(process.env.IMAGE_REVIEW || 0.5)
// 'required': refuse uploads if the checker can't run (production). 'best-effort': allow them (development). 'off': no check.
export const MODE = ['off', 'best-effort', 'required'].includes(process.env.IMAGE_CHECK) ? process.env.IMAGE_CHECK : prod ? 'required' : 'best-effort'
export const VIDEO_UPLOADS = process.env.VIDEO_UPLOADS ? process.env.VIDEO_UPLOADS === '1' : !prod

const TYPES = { 'image/png': 'png', 'image/jpeg': 'jpeg', 'image/gif': 'gif', 'image/webp': 'webp' }
let worker = null, loaded = null, failed = '', seq = 0
const pending = new Map()
function start(cacheDir, offline) {
  if (worker || MODE === 'off') return
  worker = new Worker(path.join(path.dirname(fileURLToPath(import.meta.url)), 'imagecheck-worker.js'), { workerData: { model: MODEL, cacheDir, offline } })
  loaded = new Promise(res => {
    worker.on('message', m => {
      if ('ready' in m) { failed = m.error || ''; if (!m.ready) console.error('image check unavailable:', failed); return res(m.ready) }
      const p = pending.get(m.id); if (!p) return; pending.delete(m.id); if (!pending.size) worker.unref()
      m.error ? p.rej(new Error(m.error)) : p.res(m.nsfw)
    })
    worker.on('error', e => { failed = String(e.message || e); res(false); for (const p of pending.values()) p.rej(e); pending.clear() })
  })
  worker.unref()
}
export function init({ cacheDir, offline = false } = {}) { start(cacheDir, offline) }
async function score(jpeg) {
  worker.ref() // keep the process alive while the model loads and works
  if (!(await loaded)) { if (!pending.size) worker.unref(); throw new Error('image model unavailable: ' + failed) }
  const id = ++seq
  return new Promise((res, rej) => { const t = setTimeout(() => { pending.delete(id); rej(new Error('image check timed out')) }, 30000); pending.set(id, { res: v => { clearTimeout(t); res(v) }, rej: e => { clearTimeout(t); rej(e) } }); worker.ref(); worker.postMessage({ id, jpeg }) })
}

// dataUrl -> { dataUrl (cleaned), nsfw, review } or { error, code }. maxBytes applies to the upload as sent.
export async function clean(dataUrl, maxBytes, what = 'image') {
  const m = /^data:(image\/(?:png|jpeg|gif|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''))
  if (!m) return { error: `The ${what} must be a PNG, JPEG, GIF or WebP.`, code: 'type' }
  const buf = Buffer.from(m[2], 'base64'); if (!buf.length || buf.length > maxBytes) return { error: `The ${what} must be under ${Math.round(maxBytes / 1048576)} MB.`, code: 'size' }
  const fmt = TYPES[m[1]], animated = fmt === 'gif' || fmt === 'webp'
  let out, first
  try {
    const img = sharp(buf, { animated, limitInputPixels: 50e6 }).rotate().resize({ width: 2048, height: 2048, fit: 'inside', withoutEnlargement: true })
    out = await (fmt === 'jpeg' ? img.jpeg({ quality: 86, mozjpeg: true }) : fmt === 'png' ? img.png() : fmt === 'gif' ? img.gif() : img.webp({ quality: 86 })).toBuffer() // no .withMetadata(): EXIF/GPS dropped
    first = await sharp(buf, { pages: 1 }).rotate().resize({ width: 384, height: 384, fit: 'inside' }).flatten({ background: '#ffffff' }).jpeg({ quality: 90 }).toBuffer()
  } catch { return { error: `That ${what} couldn't be read. Try a different file.`, code: 'decode' } }
  let nsfw = null
  if (MODE !== 'off') {
    try { nsfw = await score(first) } catch (e) {
      if (MODE === 'required') return { error: 'Image checks are unavailable for a moment, so uploads are paused. Please try again shortly.', code: 'unavailable' }
    }
  }
  if (nsfw !== null && nsfw >= REJECT) return { error: `This ${what} looks like it may contain nudity, which isn\u2019t allowed on hellosame. If that\u2019s wrong, try a different photo.`, code: 'nudity', nsfw }
  return { dataUrl: `data:${m[1]};base64,${out.toString('base64')}`, nsfw, review: nsfw !== null && nsfw >= REVIEW }
}
export const status = () => ({ mode: MODE, model: MODEL, ready: !!worker && !failed, failed, reject: REJECT, review: REVIEW, videoUploads: VIDEO_UPLOADS })

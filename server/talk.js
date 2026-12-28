// "Talk about something": pairs two people who are looking right now by what they SAY they want to talk about (pure, no network/db).
// CLUE: the bars were measured, not guessed: node scripts/talk-calibrate.mjs (24 same-topic pairs in different words, 1104 unrelated).
//       At 0.30 it finds 18 of 24 real pairs and links 1.0% of unrelated ones. Both lines are always shown to both people, so
//       hellosame never claims "the same thing": you can see for yourself.
import { dot } from './meaning.js'
export const BAR = 0.30        // their line vs my line
export const BAR_THING = 0.34  // my line vs something they published (same bar as PARAMS.shown in meaning.js)

const STOP = new Set('about after again also always because been being could does doing dont from have here into just know like love more most much really some something stuff talk talking than that their them then there they thing things this very want what when where which while with would your'.split(' '))
const words = t => new Set(String(t || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').split(/[^\p{L}\p{N}]+/u).filter(w => w.length >= 4 && !STOP.has(w)).map(w => w.replace(/s$/, '')))
// only used when the meaning model is off or still loading: two lines connect if they share a real word
export function wordLink(a, b) { const A = words(a), B = words(b); let n = 0; for (const w of A) if (B.has(w)) n++; return n ? Math.min(1, 0.4 + 0.2 * n) : 0 }

/** a, b: { say, vec, things: [{ key, vec }] } (things = what they published, muted sides left out).
 *  Returns null, or { s, kind: 'say' } or { s, kind: 'thing', of: 'a' | 'b', key } = that person's published thing answers the other's line */
export function link(a, b) {
  if (a.say && b.say) {
    const s = a.vec && b.vec ? dot(a.vec, b.vec) : wordLink(a.say, b.say)
    if (s >= BAR) return { s: 1 + s, kind: 'say' } // two people here for the same conversation always beat a profile match
  }
  let best = null
  for (const [x, y, of] of [[a, b, 'b'], [b, a, 'a']]) {
    if (!x.vec) continue
    for (const t of y.things || []) { const s = t.vec ? dot(x.vec, t.vec) : 0; if (s >= BAR_THING && (!best || s > best.s)) best = { s, kind: 'thing', of, key: t.key } }
  }
  return best
}
/** would x accept y? mode: 'anyone' | 'foryou' | 'near' | 'shared' | 'topic'. 'foryou' takes anyone but in order of fit (server/index.js randomMatch). A topic search opens up to anyone after widenMs, and the screen says so first. */
export const accepts = (x, { linked, shared, near, waited, widenMs }) => x.mode === 'near' ? !!near : x.mode === 'topic' ? !x.reading && (linked || waited >= widenMs) : x.mode === 'shared' ? shared : true

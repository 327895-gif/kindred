// hellosame noticing: learn people from what they DO, not from words they type. Then: which community, how a page is shared out,
// what "less of this" meant, and who got no answer.
// PURE module (no database, no network). Uses the vectors server/meaning.js already makes. Sits on top of recs / lattice / meaning.
// CLUE: "sides" (meaning.js) = what someone WROTE about themselves, still used to match people. "Leanings" (here) = what they keep
//       coming back to, used for posts and communities. Kept apart on purpose: scripts/bench-real.mjs found mixing them hurts people-matching.
// CLUE: no keyword, tag or interest list is needed anywhere in this file. Typed interests only ever ADD, they are never required.
// CLUE: constants are starting points, tested on made-up vectors. Nothing here is measured on real people yet.
import * as Mean from './meaning.js'
export const DAY = 86400e3
// deliberate acts only. Not here on purpose: opening, watch time, scrolling, arguments, messages, calls.
export const ACTS = { wrote: 1.5, saved: 1.5, joined: 1, going: 1, replied: 0.7, liked: 0.5 }
export const N = { half: 45 * DAY, perDay: 1.5, about: 0.42, sameTaste: 0.6, crowded: 0.25, again: 7 * DAY, rest: 7 * DAY, floor: 0.1, minNewcomers: 5, perAuthor: 3, peers: 3, waitMs: 10 * 60e3, giveUpMs: 3 * DAY, newMs: 14 * DAY }

/**
 * What someone leans towards, from their acts. acts: [{ key, kind, t }], vecOf(key) -> unit vector or undefined.
 * Clustered with meaning.js sidesOf(), so two different interests stay two leanings and are never averaged into mush.
 * One evening on one subject counts once: strength adds up over separate DAYS. Returns { sides: [{...side, strength}], conf 0..1 }.
 */
export function leanings(acts, vecOf, { now = Date.now(), learn = true, mutes = [] } = {}) {
  if (!learn) return { sides: [], conf: 0 }
  const best = new Map()
  for (const a of acts) { const w = (ACTS[a.kind] || 0) * Math.pow(0.5, Math.max(0, now - a.t) / N.half); if (w > 0.02 && vecOf(a.key) && w > (best.get(a.key)?.w || 0)) best.set(a.key, { w, day: Math.floor(a.t / DAY) }) }
  const items = [...best].map(([key, x]) => ({ key, vec: vecOf(key), w: x.w, own: true }))
  let total = 0
  const sides = Mean.sidesOf(items, { mutes }).map(s => {
    const days = new Map(); for (const k of s.keys) { const x = best.get(k); days.set(x.day, (days.get(x.day) || 0) + x.w) }
    const x = [...days.values()].reduce((a, v) => a + Math.min(N.perDay, v), 0); if (!s.muted) total += x
    return { ...s, strength: 1 - Math.exp(-x / 2) }
  })
  return { sides, conf: 1 - Math.exp(-total / 4) }
}

/** One question for posts, communities and open needs: how much would this person care? typed = sidesFor() (may be empty), acted = leanings(). */
export function taste(typed, acted) {
  return vec => {
    if (!vec) return { v: 0, lane: -1, from: '' }
    const T = typed?.length ? Mean.fit(typed, vec) : null
    let a = 0, lane = -1, at = 0
    acted.sides.forEach((s, i) => { if (s.muted) return; const c = Mean.cal(Mean.dot(s.c, vec)), v = c * (0.4 + 0.6 * s.strength); if (v > a) a = v; if (c >= N.about && c > at) { at = c; lane = i } })
    return { v: 1 - (1 - (T?.fit || 0)) * (1 - a), lane, from: lane >= 0 && a >= (T?.fit || 0) ? 'acts' : T?.claim ? 'words' : '' } // either can carry it alone
  }
}

/** The first page asks the question so a form doesn't have to: real things, as different from each other as possible. What you touch is the answer.
 *  items: [{ id, vec, s }]. Also useful any time conf is low. */
export function spread(items, size = 12) {
  const pool = [...items].sort((a, b) => b.s - a.s || (a.id < b.id ? -1 : 1)), hi = pool[0]?.s ?? 0, lo = pool.at(-1)?.s ?? 0, out = []
  while (pool.length && out.length < size) {
    let bi = 0, bv = -Infinity
    pool.forEach((x, i) => { const near = out.length ? Math.max(...out.map(o => Mean.dot(o.vec, x.vec))) : 0, v = 0.3 * (hi > lo ? (x.s - lo) / (hi - lo) : 1) - near; if (v > bv + 1e-12) { bv = v; bi = i } })
    out.push(pool.splice(bi, 1)[0])
  }
  return out.map(x => x.id)
}
/** How often to show something outside their usual: every 2nd item while we barely know them, every 5th once we do. Never zero. */
export const surpriseEvery = conf => Math.round(2 + 3 * conf)

/** Up to 9x for something nobody has been shown, fading as it is. Shape borrowed from Polis. Add Math.log2(unseen(n)) to a score. */
export const unseen = shownTo => 1 + 8 * Math.pow(0.5, Math.max(0, shownTo) / 5)

// ---------- sharing the page ----------
/** Space choices are stored as vectors (like meaning_mute), so "less of this" needs no topic name. prefs: [{ vec, room, restUntil }] */
export const roomFor = (c, prefs, now = Date.now()) => prefs.reduce((r, p) => Mean.dot(p.vec, c) >= N.sameTaste ? (p.restUntil > now ? 0 : r * (p.room ?? 1)) : r, 1)
/**
 * items: [{ id, author, lane, s, followed }], lane from taste() (-1 = none of their leanings). acted = leanings().
 * A loud leaning can't push out a quiet one; people you follow get half while they have posts; surprises come from outside every lane.
 */
export function sharePage(items, acted, prefs = [], { size = 20, now = Date.now(), hidden = new Set(), quiet = new Set() } = {}) {
  const lanes = new Map(), used = new Map(), by = new Map(), out = [], every = surpriseEvery(acted.conf); let friends = 0
  for (const x of [...items].sort((a, b) => b.s - a.s || (a.id < b.id ? -1 : 1))) if (!hidden.has(x.id) && !quiet.has(x.author)) (lanes.get(x.lane) || lanes.set(x.lane, []).get(x.lane)).push(x)
  // square root: leaning on music 9x more earns 3x the space, not 9x
  const room = new Map([...lanes.keys()].map(l => [l, l < 0 ? 0.2 : Math.sqrt(acted.sides[l].strength) * roomFor(acted.sides[l].c, prefs, now)]))
  for (const [l, r] of room) if (r <= 0) lanes.delete(l)
  const next = (l, friend) => (lanes.get(l) || []).find(x => (by.get(x.author) || 0) < N.perAuthor && (!friend || x.followed))
  while (out.length < size) {
    let friend = friends * 2 <= out.length, open = friend ? [...lanes.keys()].filter(l => next(l, true)) : []
    if (!open.length) { friend = false; open = out.length % every === every - 1 && next(-1, false) ? [-1] : [...lanes.keys()].filter(l => next(l, false)) }
    if (!open.length) break
    const l = open.sort((a, b) => ((used.get(a) || 0) + 1) / room.get(a) - ((used.get(b) || 0) + 1) / room.get(b) || a - b)[0], x = next(l, friend)
    lanes.get(l).splice(lanes.get(l).indexOf(x), 1); used.set(l, (used.get(l) || 0) + 1); by.set(x.author, (by.get(x.author) || 0) + 1)
    friends += !!x.followed; out.push({ id: x.id, lane: l })
  }
  return out
}

/** "Less of this". lane = the leaning's centroid (null if the post matched none), recent = vectors of the last ~40 posts shown, prefs as above + tappedAt.
 *  A bare tap is read from what the page was doing. Only 'never' touches taste (store it in meaning_mute). SAY the result, with Undo and Change. */
export function readLess({ lane, recent = [], prefs = [], now = Date.now(), meaning }) {
  const old = lane && prefs.find(p => Mean.dot(p.vec, lane) >= N.sameTaste)
  const share = lane && recent.length >= 10 ? recent.filter(v => Mean.cal(Mean.dot(v, lane)) >= N.about).length / recent.length : 0
  const m = meaning || (lane && (share > N.crowded || (old?.tappedAt && now - old.tappedAt < N.again)) ? 'too_much' : 'just_this')
  if (!['too_much', 'not_now', 'just_this', 'this_person', 'never'].includes(m)) throw new Error('unknown meaning ' + m)
  const pref = lane && m !== 'this_person' && m !== 'never' ? { vec: old?.vec || lane, room: m === 'too_much' ? Math.max(N.floor, (old?.room ?? 1) * 0.5) : old?.room ?? 1, restUntil: m === 'not_now' ? now + N.rest : old?.restUntil || 0, tappedAt: now } : null
  return { meaning: m, hidePost: true, pref, quietAuthor: m === 'this_person', mute: m === 'never' ? lane : null }
}

// ---------- communities ----------
/** A community is what people post in it, not the label its creator picked. The description fades out as real posts arrive. */
export function communityVec(description, posts) {
  const n = Math.min(posts.length, 20), all = [...(description ? [[description, 3]] : []), ...posts.slice(0, 20).map(v => [v, 1])]; if (!all.length) return null
  const o = new Float32Array(all[0][0].length); for (const [v, w] of all) for (let i = 0; i < o.length; i++) o[i] += v[i] * w / (n + 3)
  return Mean.norm(o)
}
/** Share of newcomers who got an answer, starting at half and moving with evidence. */
export const kindness = answered => (answered.filter(Boolean).length + 2) / (answered.length + 4)
/** The honest replacement for a member count. Null until there's enough for it to be true. */
export function newcomerLine(answered) { const l = answered.slice(-10); return l.length >= N.minNewcomers ? `${l.filter(Boolean).length} of the last ${l.length} newcomers got an answer` : null }
/**
 * list: [{ id, vec, needs: [{ text, vec }], answered: [bool], lastAt, memberIds, joined, shown }]. care = taste(...). knows(id) -> follows or good chats.
 * Member count is deliberately not used. Reasons never mention saves: they'd be true but private-feeling, and only the viewer sees them anyway.
 */
export function rankCommunities(list, { care, knows = () => false, conf = 0, now = Date.now(), size = 12 }) {
  const rows = list.filter(c => !c.joined).map(c => {
    const fit = care(c.vec).v, need = (c.needs || []).map(n => ({ n, v: care(n.vec).v })).sort((a, b) => b.v - a.v)[0]
    const known = (c.memberIds || []).filter(knows).length, kind = kindness(c.answered || [])
    let s = (0.15 + 0.85 * fit) * (0.6 + 0.4 * (need?.v || 0)) * (0.3 + 0.7 * kind) + 0.3 * Math.min(3, known)
    if (now - (c.lastAt || 0) > 14 * DAY) s *= 0.5
    s /= 1 + 0.12 * (c.shown || 0)
    const why = known ? `${known} ${known === 1 ? 'person' : 'people'} you know here` : need?.v >= N.about ? `Needs: ${need.n.text}` : fit >= N.about ? 'Close to things you come back to' : 'Outside your usual'
    return { id: c.id, s, fit, kind, why }
  }), out = [], every = surpriseEvery(conf)
  while (rows.length && out.length < size) {
    const surprise = out.length % every === every - 1
    rows.sort((a, b) => (surprise ? (b.kind - b.fit) - (a.kind - a.fit) : b.s - a.s) || (a.id < b.id ? -1 : 1))
    const r = rows.shift(); out.push({ id: r.id, s: Math.round(r.s * 100) / 100, why: r.why, surprise })
  }
  return out
}

// ---------- silence ----------
/** Posts nobody answered, for this viewer. posts: [{ id, author, s, at, comments, askedOf, authorSince }]. askedOf = members already asked. */
export function unanswered(viewer, posts, now = Date.now(), size = 3) {
  return posts.filter(p => p.author !== viewer && !p.comments && now - p.at > N.waitMs && now - p.at < N.giveUpMs && (p.askedOf || 0) < (now - p.at > DAY ? 2 : 1) * N.peers)
    .map(p => ({ id: p.id, v: p.s + (now - p.authorSince < N.newMs ? 1 : 0) })).sort((a, b) => b.v - a.v || (a.id < b.id ? -1 : 1)).slice(0, size).map(p => p.id)
}

// KINDRED server: accounts + REST API + live signaling (presence, 1:1 calls, group rooms). Port 3001, proxied by Vite in dev.
// CLUE: this file is the single source of truth. The browser holds NO authoritative data.
// CLUE: GET /api/bootstrap returns everything the UI needs in the SAME SHAPES the prototype's render functions expect
//       (people, groups, basePosts, events, ...). public/kindred.js pours it into those globals. Do not rename fields casually.
// CLUE: video never touches this server. It only relays WebRTC handshake messages between peers.
// TODO(scale): pagination, Postgres, TURN credentials, email verification + password reset, moderation dashboard, SFU for big rooms.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import express from 'express'
import { WebSocketServer } from 'ws'
import { db, DATA_DIR } from './db.js'
import * as Rec from './recs.js'
import * as Age from './age.js'
import * as Lat from './lattice.js'
import * as Shelf from './shelves.js'
import * as Feed from './feed.js'
import * as Mean from './meaning.js'
import * as Wall from './wall.js'
import * as Moments from './moments.js'
import * as OwnPage from './ownpage.js'
import { search } from './search.js'
import * as Places from './places.js'
import * as Profile from './profile.js'
import * as Table from './table.js'
import * as Talk from './talk.js'
import * as Safety from './safety.js'
import * as ImageCheck from './imagecheck.js'
import { fileURLToPath } from 'node:url'

const PORT = process.env.PORT || 3001
const ADMINS = (process.env.KINDRED_ADMINS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean)
const DEFAULT_SETTINGS = { discoverable: true, allowMessages: true, learnFromKindred: true, showMatchReasons: true, notifyMessages: true, notifyReplies: true, notifyEvents: false, cameraPreview: false, showInRooms: false, guestbookOpen: true }

Shelf.schema(db)
Places.schema(db)
Profile.schema(db)
Moments.schema(db)
OwnPage.schema(db)
const J = (s, d = null) => { try { return JSON.parse(s) } catch { return d } }
const now = () => Date.now()
const rid = n => crypto.randomBytes(n || 6).toString('base64url')
const clip = (v, n) => String(v ?? '').trim().slice(0, n)
const lc = s => String(s).toLowerCase()
const q = (sql, ...a) => db.prepare(sql).all(...a)
const one = (sql, ...a) => db.prepare(sql).get(...a)
const run = (sql, ...a) => db.prepare(sql).run(...a)
function rel(t) { const s = Math.floor((now() - t) / 1000); if (s < 60) return 'just now'; if (s < 3600) return Math.floor(s / 60) + ' min ago'; if (s < 86400) return Math.floor(s / 3600) + ' hr ago'; return Math.floor(s / 86400) + ' d ago' }
const slug = s => lc(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'item'
const suffix = () => rid(3).toLowerCase().replace(/[^a-z0-9]/g, 'x')
const cleanInterests = a => [...new Set((Array.isArray(a) ? a : []).map(x => clip(x, 30)).filter(Boolean))].slice(0, 12)

// ---------- auth ----------
const hashPw = (pw, salt) => crypto.scryptSync(pw, salt, 64).toString('hex')
function pwOk(user, pw) { const a = Buffer.from(hashPw(String(pw), user.salt), 'hex'), b = Buffer.from(user.hash, 'hex'); return a.length === b.length && crypto.timingSafeEqual(a, b) }
function cookieOf(headers, name) { for (const part of String(headers.cookie || '').split(';')) { const i = part.indexOf('='); if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim() } return null }
function userFromHeaders(headers) {
  const tok = cookieOf(headers, 'kid'); if (!tok) return null
  const s = one('SELECT user_id, created_at FROM sessions WHERE token=?', tok)
  if (!s || now() - s.created_at > 30 * 86400e3) return null
  return one('SELECT * FROM users WHERE id=? AND banned=0', s.user_id) || null
}
const limits = new Map()
setInterval(() => { const t = now(); for (const [k, e] of limits) if (t - e.t > 86400e3) limits.delete(k) }, 600e3).unref() // forget old counters (longest window is a day)
function limited(req, key, max, windowMs) {
  const k = key + ':' + Safety.clientIp(req)
  const e = limits.get(k) || { n: 0, t: now() }
  if (now() - e.t > windowMs) { e.n = 0; e.t = now() }
  e.n++; limits.set(k, e); return e.n > max
}
const settingsOf = u => ({ ...DEFAULT_SETTINGS, ...(J(u.settings, {}) || {}) })

// ---------- live connections (WebSocket) ----------
const conns = new Map()      // connId -> conn
const byUser = new Map()     // userId -> Set(connId)
const roomPeers = new Map()  // roomId -> Set(connId)
const send = (c, m) => { if (c && c.ws.readyState === 1) c.ws.send(JSON.stringify(m)) }
function push(userIds, msg) { for (const id of userIds) for (const cid of byUser.get(id) || []) send(conns.get(cid), msg) }
const changed = userIds => { push(userIds, { type: 'changed' }); meaningSoon() }
const allUsers = () => [...byUser.keys()]
function notify(userId, kind, title, text, ref, by = '') {
  const u = one('SELECT settings FROM users WHERE id=?', userId); if (!u) return
  const s = { ...DEFAULT_SETTINGS, ...(J(u.settings, {}) || {}) }
  if (kind === 'message' && !s.notifyMessages) return
  if (kind === 'reply' && !s.notifyReplies) return
  if (kind === 'event-reminder' && !s.notifyEvents) return
  run('INSERT INTO notifications(user_id,kind,title,text,ref,by_id,created_at) VALUES(?,?,?,?,?,?,?)', userId, kind, clip(title, 120), clip(text, 200), clip(ref, 80), by, now())
  changed([userId])
}
// CLUE: age safety. Every path that lets two people see or reach each other goes through canReach (see server/age.js).
const userRow = id => one('SELECT * FROM users WHERE id=? AND banned=0', lc(String(id || '')))
const canReach = (meRow, otherId) => { const o = typeof otherId === 'object' ? otherId : userRow(otherId); return !!o && Age.sameBand(meRow, o) }
const AGE_REQUIRED = 'Add your date of birth first (Settings). It is never shown to anyone.'
const blockedSet = id => new Set(q('SELECT blocked x FROM blocks WHERE blocker=? UNION SELECT blocker FROM blocks WHERE blocked=?', id, id).map(r => r.x))

// what you did with things in Explore: private to you, used only to order your own pages (server/feed.js). id = a post, or 't:' + a thing
db.exec('CREATE TABLE IF NOT EXISTS feed_acts(user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, item TEXT NOT NULL, kind TEXT NOT NULL, t INTEGER NOT NULL, PRIMARY KEY(user_id, item, kind))')
const feedAct = (uid, item, kind, on = true) => on ? run('INSERT INTO feed_acts(user_id,item,kind,t) VALUES(?,?,?,?) ON CONFLICT(user_id,item,kind) DO UPDATE SET t=excluded.t', uid, item, kind, now()) : run('DELETE FROM feed_acts WHERE user_id=? AND item=? AND kind=?', uid, item, kind)
// ---------- recommendations: learning ----------
// CLUE: everything people DO nudges weights in the affinity table (see server/recs.js for the scoring side).
//       Nothing is recorded when "Learn from my activity" (learnFromKindred) is off. Tests speed time up with REC_TIME_SCALE.
const TS = Number(process.env.REC_TIME_SCALE) || 1
const canLearn = uid => { const u = one('SELECT settings FROM users WHERE id=?', uid); return !!u && settingsOf(u).learnFromKindred }
const rejectedOf = uid => new Set(q("SELECT concept c FROM interest_feedback WHERE user_id=? AND verdict='rejected'", uid).map(r => Rec.canon(r.c)))
function learnKey(uid, key, delta, kind = 'other') {
  if (!delta) return
  if (key.startsWith('i:') && one("SELECT 1 x FROM interest_feedback WHERE user_id=? AND concept=? AND verdict='rejected'", uid, key.slice(2))) return // they said "not me"
  const row = one('SELECT w, t, src FROM affinity WHERE user_id=? AND key=?', uid, key)
  const w = Math.max(-20, Math.min(40, (row ? Rec.decayed(key, row.w, row.t) : 0) + delta))
  const src = J(row?.src, {}) || {}; if (delta > 0) src[kind] = (src[kind] || 0) + 1
  run('INSERT INTO affinity(user_id,key,w,t,src) VALUES(?,?,?,?,?) ON CONFLICT(user_id,key) DO UPDATE SET w=excluded.w, t=excluded.t, src=excluded.src', uid, key, w, now(), JSON.stringify(src))
}
function learnInterests(uid, list, delta, kind) {
  const c = [...new Set((list || []).map(Rec.canon).filter(Boolean))]; if (!c.length) return
  const each = delta / Math.sqrt(c.length) // someone with 12 interests doesn't teach 12x as much as someone with 1
  for (const k of c) learnKey(uid, 'i:' + k, each, kind)
}
const interestsOf = uid => J(one('SELECT interests FROM users WHERE id=?', uid)?.interests, []) || []
/** uid did something about person `about` (personDelta) and, through them, their interests (interestDelta) */
function learnAbout(uid, about, personDelta, interestDelta, extraInterests, kind) {
  if (!uid || !about || uid === about || !canLearn(uid)) return
  learnKey(uid, 'p:' + about, personDelta, kind)
  if (interestDelta) learnInterests(uid, [...interestsOf(about), ...(extraInterests || [])], interestDelta, kind)
}
function learnTopics(uid, topics, delta, kind) { if (uid && canLearn(uid)) learnInterests(uid, topics, delta, kind) }
function affinityOf(uid) {
  const i = new Map(), p = new Map(), t = now()
  for (const r of q('SELECT key, w, t FROM affinity WHERE user_id=?', uid)) { const w = Rec.decayed(r.key, r.w, r.t, t); if (Math.abs(w) < 0.05) continue; if (r.key[0] === 'p') p.set(r.key.slice(2), w); else { const c = Rec.canon(r.key.slice(2)); i.set(c, (i.get(c) || 0) + w) } }
  // views/likes tracked in the browser (users.signals) count a little, on a log scale
  const sig = J(one('SELECT signals FROM users WHERE id=?', uid)?.signals, {}) || {}
  for (const [k, v] of Object.entries(sig)) { const c = Rec.canon(k); if (c) i.set(c, (i.get(c) || 0) + 0.3 * Math.log1p(Math.max(0, v))) }
  return { i, p }
}
// rebuild "people who list X also list Y" links from real profiles every few minutes
const relearnLinks = () => { try { Rec.learnLinks(q('SELECT interests FROM users WHERE banned=0').map(u => J(u.interests, []) || [])) } catch (e) { console.error('learnLinks', e) } }
relearnLinks(); setInterval(relearnLinks, 5 * 60e3).unref()
// ---------- the Connection Lattice (server/lattice.js) ----------
// CLUE: rebuilt in memory from REAL inputs only (profiles, vibe tags, good connections, event text, room tags). Every 5 min,
//       and 2 s after someone tags a vibe. Nothing about any one person is exposed: only concept-to-concept strengths.
let lattice = Lat.build({}), latticeAt = 0, latticeTimer = null
function rebuildLattice() {
  try {
    const live = new Map(q('SELECT id, interests FROM users WHERE banned=0').map(u => [u.id, J(u.interests, []) || []]))
    const pairs = new Set()
    for (const r of q('SELECT a.follower x, a.followee y FROM follows a JOIN follows b ON b.follower=a.followee AND b.followee=a.follower WHERE a.follower < a.followee')) pairs.add(r.x + '\u0001' + r.y)
    for (const r of q("SELECT a.user_id x, substr(a.key,3) y FROM affinity a JOIN affinity b ON b.user_id=substr(a.key,3) AND b.key='p:'||a.user_id WHERE a.key LIKE 'p:%' AND a.w>=1.5 AND b.w>=1.5 AND a.user_id < substr(a.key,3)")) pairs.add(r.x + '\u0001' + r.y)
    const connections = [...pairs].map(k => k.split('\u0001')).filter(([x, y]) => live.has(x) && live.has(y)).map(([x, y]) => [live.get(x), live.get(y)])
    const contents = [...q('SELECT title, description FROM events').map(e => Rec.interestsInText(e.title + ' ' + e.description)), ...q('SELECT tags FROM rooms').map(r => J(r.tags, []) || [])].filter(l => l.length > 1)
    relearnLinks() // keeps co-occurrence links + display spellings in step with the lattice
    lattice = Lat.build({ profiles: [...live.values()], vibes: q('SELECT user_id user, concept, facet FROM concept_facets'), connections, contents })
    latticeAt = now(); vecCache.clear(); changed(allUsers())
  } catch (e) { console.error('lattice', e) }
}
setTimeout(rebuildLattice, 0); setInterval(rebuildLattice, 5 * 60e3).unref()
const latticeSoon = () => { if (latticeTimer) return; latticeTimer = setTimeout(() => { latticeTimer = null; rebuildLattice() }, 2000) } // never pushed back by later signups
const vecCache = new Map() // `${uid}|${seedsKey}` -> PPR vector, cleared on every rebuild
function vecOf(seeds) {
  const k = [...seeds].map(([c, w]) => c + ':' + w.toFixed(2)).sort().join(',')
  if (!vecCache.has(k)) { if (vecCache.size > 5000) vecCache.clear(); vecCache.set(k, Lat.ppr(lattice, seeds, { bridges: true })) }
  return vecCache.get(k)
}
// ---------- Resonance (server/meaning.js, docs/RESONANCE_DESIGN.md layers 1, 2, 4, 9) ----------
// CLUE: ON TOP of the lattice, never instead of it. If the model can't load (MEANING=off, no files, no network) every caller
//       gets null and hellosame ranks exactly like v18.
// CLUE: only what people chose to PUBLISH is read: listed interests, bio, posts outside private communities, public rooms,
//       events, public communities. Never messages, calls, comments, private-community posts. Vectors never leave the server.
// CLUE: weights below were tuned on REAL public data (scripts/bench-real.mjs, Stack Exchange dump, time-split), not guessed.
const MROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
ImageCheck.init({ cacheDir: process.env.MODELS_DIR || path.join(MROOT, '.models'), offline: process.env.MEANING_OFFLINE === '1' }) // v20 upload checks (server/imagecheck.js)
const embedder = process.env.MEANING === 'off' ? null : new Mean.Embedder({ cacheDir: process.env.MODELS_DIR || path.join(MROOT, '.models'), offline: process.env.MEANING_OFFLINE === '1' })
const mvec = new Map()       // key -> { vec, owner, kind, ref, text }   keys: i:<interest> b:<user>:<n> p:<post> r:<room> e:<event> c:<community>
let mLoaded = false, mSyncing = false, mAgain = false, mTimer = null, mReady = false
const sideCache = new Map()  // user -> { sig, sides }
let engage = new Map()       // user -> Set of things they engaged with (only people with learning on)
const mhash = t => crypto.createHash('sha1').update(Mean.MODEL + '\u0001' + t).digest('base64url')
function meaningItems() {
  const out = new Map(), pubComm = new Set(q("SELECT id FROM communities WHERE visibility='public'").map(r => r.id))
  for (const u of q('SELECT id, bio, interests FROM users WHERE banned=0')) {
    for (const i of J(u.interests, []) || []) { const c = Rec.canon(i); if (c) out.set('i:' + c, { owner: '', kind: 'interest', ref: c, text: Rec.label(c) }) }
    Mean.sentences(u.bio).forEach((t, k) => out.set(`b:${u.id}:${k}`, { owner: u.id, kind: 'bio', ref: u.id, text: t }))
  }
  for (const p of q('SELECT id, author, community_id, title, body, created_at FROM posts')) {
    if (p.community_id && !pubComm.has(p.community_id)) continue
    const body = String(p.body || '').trim(), title = String(p.title || '').trim()
    const t = (title && !body.startsWith(title) ? title + '. ' + body : body || title) // auto-titles are the body's first words: read once
    if (t.length >= 8) out.set('p:' + p.id, { owner: p.author, kind: 'post', ref: p.id, text: t.slice(0, 600), t: p.created_at })
  }
  for (const r of q("SELECT id, host, name, description, tags FROM rooms WHERE visibility='public'")) out.set('r:' + r.id, { owner: r.host, kind: 'room', ref: r.id, text: [r.name, r.description, (J(r.tags, []) || []).join(', ')].filter(Boolean).join('. ').slice(0, 600) })
  for (const e of q('SELECT id, host, title, description FROM events')) out.set('e:' + e.id, { owner: e.host, kind: 'event', ref: e.id, text: [e.title, e.description].filter(Boolean).join('. ').slice(0, 600) })
  for (const c of q("SELECT id, creator, name, topic, description FROM communities WHERE visibility='public'")) out.set('c:' + c.id, { owner: c.creator || '', kind: 'community', ref: c.id, text: [c.name, c.topic, c.description].filter(Boolean).join('. ').slice(0, 600) })
  return out
}
function engagements() {
  const learn = new Set(q('SELECT id, settings FROM users WHERE banned=0').filter(u => ({ ...DEFAULT_SETTINGS, ...J(u.settings, {}) }).learnFromKindred).map(u => u.id))
  const m = new Map(), add = (u, k) => { if (learn.has(u)) (m.get(u) || m.set(u, new Set()).get(u)).add(k) }
  for (const r of q('SELECT user_id u, post_id x FROM post_likes')) add(r.u, 'p:' + r.x)
  for (const r of q('SELECT user_id u, post_id x FROM post_saves')) add(r.u, 'p:' + r.x)
  for (const r of q('SELECT author u, post_id x FROM comments')) add(r.u, 'p:' + r.x)
  for (const r of q('SELECT user_id u, event_id x FROM event_rsvps')) add(r.u, 'e:' + r.x)
  for (const r of q('SELECT user_id u, room_id x FROM room_joins')) add(r.u, 'r:' + r.x)
  for (const r of q("SELECT user_id u, community_id x FROM community_members WHERE status='member'")) add(r.u, 'c:' + r.x)
  return m
}
// layer 2: a person's sides, from what THEY published (the benchmark showed mixing in what they engaged with makes sides worse)
function sidesFor(uid) {
  if (!mReady) return []
  const u = one('SELECT interests FROM users WHERE id=?', uid); if (!u) return []
  const keys = (J(u.interests, []) || []).map(i => 'i:' + Rec.canon(i)).filter(k => mvec.has(k))
  for (const [k, it] of mvec) if (it.owner === uid) keys.push(k)
  const mutes = q('SELECT vec FROM meaning_mute WHERE user_id=?', uid).map(r => Mean.fromBlob(r.vec))
  const sig = keys.join(',') + '#' + mutes.length
  const c = sideCache.get(uid); if (c && c.sig === sig) return c.sides
  const t = now(), items = keys.map(k => { const it = mvec.get(k); const age = it.t ? (t - it.t) / 86400e3 : 0
    return { key: k, vec: it.vec, own: true, short: it.kind === 'interest', w: it.kind === 'post' ? Math.max(0.35, Math.pow(0.5, age / 120)) : it.kind === 'room' || it.kind === 'event' || it.kind === 'community' ? 0.8 : 1 } })
  const sides = Mean.sidesOf(items, { mutes }); sideCache.set(uid, { sig, sides }); return sides
}
async function meaningSync() {
  if (!embedder) return
  if (mSyncing) { mAgain = true; return }
  mSyncing = true
  try {
    if (!(await embedder.loaded)) return
    if (!mLoaded) { for (const r of q('SELECT key, hash, vec FROM meaning')) mvec.set(r.key, { vec: Mean.fromBlob(r.vec), h: r.hash }); mLoaded = true }
    const want = meaningItems(), todo = []
    let dirty = false
    for (const [k, it] of want) { it.h = mhash(it.text); const have = mvec.get(k); if (!have || have.h !== it.h) todo.push(k); else Object.assign(have, it) }
    for (const k of [...mvec.keys()]) if (!want.has(k)) { mvec.delete(k); run('DELETE FROM meaning WHERE key=?', k); dirty = true }
    for (let i = 0; i < todo.length; i += 32) {
      const ks = todo.slice(i, i + 32), vs = await embedder.embed(ks.map(k => want.get(k).text))
      db.exec('BEGIN') // one short write per batch instead of 32
      try { ks.forEach((k, j) => { const it = want.get(k); mvec.set(k, { ...it, vec: vs[j] }); run('INSERT INTO meaning(key, hash, vec, t) VALUES(?,?,?,?) ON CONFLICT(key) DO UPDATE SET hash=excluded.hash, vec=excluded.vec, t=excluded.t', k, it.h, Mean.toBlob(vs[j]), now()) }); db.exec('COMMIT') }
      catch (e) { db.exec('ROLLBACK'); throw e }
      dirty = true
    }
    engage = engagements()
    const first = !mReady; mReady = true
    if (dirty || first) changed(allUsers())
  } catch (e) { console.error('meaning', e.message) }
  finally { mSyncing = false; if (mAgain) { mAgain = false; meaningSoon() } }
}
// at most 1.2s after the FIRST change: later changes join that run instead of pushing it back
// (a reset-on-every-change debounce never fired on a busy site, so new posts were never read)
function meaningSoon() { if (!embedder || mTimer) return; mTimer = setTimeout(() => { mTimer = null; meaningSync() }, 1200); mTimer.unref?.() }
setTimeout(meaningSync, 0)
// how a thing is described in an explanation; theirs only ever comes from mvec (= currently published, public)
function describe(k, mine) {
  const it = mvec.get(k); if (!it) return ''
  const who = mine ? 'your' : 'their'
  if (it.kind === 'interest') return mine ? `your ${it.text}` : `their ${it.text}`
  if (it.kind === 'bio') return `${who} "${Mean.quote(it.text, 44)}"`
  return `${who} ${it.kind} "${Mean.quote(it.text, it.kind === 'post' ? 40 : 34)}"`
}
const cap = t => t.charAt(0).toUpperCase() + t.slice(1)
// layer 4 for computeRecs: me -> them. Returns null when there's nothing to say (then the lattice alone decides)
function resonanceFor(meId, otherId) {
  const A = sidesFor(meId), B = sidesFor(otherId); if (!A.length || !B.length) return null
  const r = Mean.resonance(A, B); if (!r) return null
  const ev = Mean.evidence(r.at, k => mvec.get(k)?.vec, k => mvec.has(k) && (mvec.get(k).owner === otherId || k.startsWith('i:')), k => k.startsWith('i:'))
  let line = ''
  if (ev && ev.sim >= Mean.PARAMS.shown && ev.mine !== ev.theirs) line = cap(describe(ev.theirs, false)) + ' \u2194 ' + describe(ev.mine, true)
  const ea = engage.get(meId), eb = engage.get(otherId); let beh = 0
  if (ea && eb && ea.size && eb.size) { let n = 0; for (const x of ea) if (eb.has(x)) n++; beh = n ? n / (ea.size + eb.size - n) : 0 }
  return { score: r.score, thread: r.thread, common: r.common, line, ev: ev ? ev.sim : 0, beh }
}
// "the more you talk to someone, the more people like them you see": how much `otherId` is like the people I got on with, by meaning.
// good = [[userId, 0..1 strength]]. Only published things are compared, both people's muted sides are left out, nothing of theirs is quoted.
function likePeople(good, otherId) {
  let best = null; const B = sidesFor(otherId); if (!B.length) return null
  for (const [g, w] of good) { if (g === otherId) continue; const r = Mean.resonance(sidesFor(g), B); if (r && r.thread >= Mean.PARAMS.shown && (!best || r.score * w > best.s)) best = { s: r.score * w, id: g } }
  return best
}
function mySidesView(uid) {
  const mutes = q('SELECT vec FROM meaning_mute WHERE user_id=?', uid).map(r => Mean.fromBlob(r.vec))
  return sidesFor(uid).map((s, i) => ({ i, share: Math.round(s.w * 100), muted: !!s.muted || mutes.some(m => Mean.dot(m, s.c) >= 0.8),
    label: (() => { const k = s.own[0], it = mvec.get(k); return !it ? '' : it.kind === 'interest' ? it.text : Mean.quote(it.text, 48) })(),
    items: s.own.slice(0, 4).map(k => ({ kind: mvec.get(k)?.kind, text: Mean.quote(mvec.get(k)?.text, 70) })) }))
}

// what hellosame has inferred about you (shown to you, and only you, in Settings > Your interests)
const KIND_WORDS = { like: ['post you liked', 'posts you liked'], save: ['post you saved', 'posts you saved'], comment: ['comment', 'comments'], follow: ['person you follow', 'people you follow'], message: ['conversation', 'conversations'], call: ['call', 'calls'], room: ['room you stayed in', 'rooms you stayed in'], event: ['event', 'events'], request: ['request', 'requests'], feedback: ['"more like this"', '"more like this"'], other: ['other activity', 'other activity'] }
const evidenceText = src => Object.entries(src || {}).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, n]) => `${n} ${(KIND_WORDS[k] || KIND_WORDS.other)[n === 1 ? 0 : 1]}`).join(', ')
function inferredOf(me) {
  const explicit = new Set((J(me.interests, []) || []).map(Rec.canon)), rejected = rejectedOf(me.id), t = now()
  return q("SELECT key, w, t, src FROM affinity WHERE user_id=? AND key LIKE 'i:%'", me.id)
    .map(r => ({ concept: r.key.slice(2), w: Rec.decayed(r.key, r.w, r.t, t), src: J(r.src, {}) || {} }))
    .filter(x => x.w >= 1 && !explicit.has(x.concept) && !rejected.has(x.concept))
    .sort((a, b) => b.w - a.w).slice(0, 12)
    .map(x => { const confidence = Math.min(0.75, 1 - Math.exp(-x.w / 4)); return { concept: x.concept, label: Rec.label(x.concept), confidence: Math.round(confidence * 100) / 100, level: confidence < 0.35 ? 'maybe' : confidence < 0.6 ? 'likely' : 'clearly', evidence: evidenceText(x.src) } })
}

// ---------- shaping rows into the prototype's shapes ----------
// CLUE: location is typed in by the user (no GPS, no IP lookup) and only shared at the level they chose.
//       Others never receive a city unless loc_share='city', nor a country unless loc_share is 'city' or 'country'.
const LIVE = Safety.CONFIG.liveEnabled, LIVE_OFF = 'Live video, rooms and location are switched off for now.'
const placeOf = u => !LIVE || Age.bandOf(u) !== 'adult' ? { city: '', country: '' } : ({ city: u.loc_share === 'city' ? u.city : '', country: u.loc_share === 'city' || u.loc_share === 'country' ? u.country : '' })
const helloOf = u => u.hello && Age.bandOf(u) === 'adult' ? { helloUrl: '/uploads/' + u.hello + '.webp', helloStill: '/uploads/' + u.hello + '.jpg', helloAt: u.hello_at } : { helloUrl: '', helloStill: '', helloAt: 0 }
function personShape(u, myInterests) {
  const interests = J(u.interests, [])
  const shared = interests.filter(i => myInterests.has(lc(i))).map(lc)
  return { id: u.id, name: u.name, handle: '@' + u.id, img: 'banner:' + u.id, avatar: 'avatar:' + u.id, about: u.bio, interests, overlap: shared.slice(0, 3).join(' · '), created: u.created_at,
    ...placeOf(u), ...helloOf(u), avatarUrl: u.avatar ? '/uploads/' + u.avatar : '', bannerUrl: u.banner ? '/uploads/' + u.banner : '', bannerStyle: J(u.banner_style, {}) || {}, accent: u.profile_accent || '' }
}
// everyone's shelves this viewer may see. name = { id: name } of reachable people, postIds = posts they can open
function shelvesFor(name, postIds) {
  const things = {}, shelves = [], items = new Map()
  for (const r of q('SELECT i.*, t.kind, t.link, t.media, t.words, t.post_id, t.owner FROM shelf_items i JOIN things t ON t.id=i.thing_id ORDER BY i.pos, i.created_at')) {
    if ((r.post_id && !postIds.has(r.post_id)) || (r.owner && !name[r.owner])) continue
    things[r.thing_id] ||= { id: r.thing_id, kind: r.kind, link: r.link, mediaUrl: r.media ? '/uploads/' + r.media : '', words: r.words, postId: r.post_id || '' }
    ;(items.get(r.shelf_id) || items.set(r.shelf_id, []).get(r.shelf_id)).push({ id: r.thing_id, title: r.title, note: r.note })
  }
  for (const s of q('SELECT * FROM shelves ORDER BY created_at')) if (name[s.owner]) shelves.push({ id: s.id, owner: s.owner, name: s.name, items: items.get(s.id) || [] })
  const used = new Set(shelves.flatMap(s => s.items.map(i => i.id))); for (const id of Object.keys(things)) if (!used.has(id)) delete things[id]
  return { shelves, things }
}
function bootstrap(me) {
  const myInterests = new Set(J(me.interests, []).map(lc))
  const blocked = blockedSet(me.id)
  const users = q('SELECT * FROM users WHERE banned=0').filter(u => u.id === me.id || (!blocked.has(u.id) && Age.sameBand(me, u)))
  const band = Age.bandOf(me)
  const name = Object.fromEntries(users.map(u => [u.id, u.name]))
  const memberships = q('SELECT * FROM community_members')
  const myMember = new Map(memberships.filter(m => m.user_id === me.id).map(m => [m.community_id, m]))
  const memberOf = new Map(); for (const m of memberships) if (m.status === 'member') (memberOf.get(m.user_id) || memberOf.set(m.user_id, []).get(m.user_id)).push(m.community_id)
  const people = users.map(u => ({ ...personShape(u, myInterests), communityIds: memberOf.get(u.id) || [] }))

  // communities belong to their creator's age group (a community whose creator deleted their account stays adults-only)
  const groups = q('SELECT * FROM communities ORDER BY created_at DESC').filter(c => c.creator ? name[c.creator] : band === 'adult').map(c => {
    const ms = memberships.filter(m => m.community_id === c.id)
    const active = ms.filter(m => m.status === 'member')
    const mine = myMember.get(c.id)
    const isMember = mine?.status === 'member'
    const canManage = !!(isMember && (mine.role === 'owner' || mine.role === 'mod'))
    return {
      id: c.id, name: c.name, description: c.description, topic: c.topic, visibility: c.visibility, img: 'grad:' + c.id,
      members: active.length + (active.length === 1 ? ' member' : ' members'), memberCount: active.length,
      creatorName: name[c.creator] || 'a former member', pending: mine?.status === 'pending', isOwner: isMember && mine.role === 'owner',
      memberList: isMember ? active.filter(m => name[m.user_id]).map(m => ({ id: m.user_id, name: name[m.user_id], avatar: 'avatar:' + m.user_id, role: m.role })) : [],
      requests: canManage ? ms.filter(m => m.status === 'pending' && name[m.user_id]).map(m => ({ id: m.user_id, name: name[m.user_id] })) : [],
      canManage
    }
  })
  const joined = [...myMember.values()].filter(m => m.status === 'member').map(m => m.community_id)
  const visibleCommunity = id => { const c = groups.find(g => g.id === id); return !!c && (c.visibility === 'public' || joined.includes(id)) }

  const plans = places.plans(groups, name, joined); for (const g of groups) g.places = plans[g.id] || []

  const likedByMe = new Set(q('SELECT post_id p FROM post_likes WHERE user_id=?', me.id).map(r => r.p))
  const savedByMe = new Set(q('SELECT post_id p FROM post_saves WHERE user_id=?', me.id).map(r => r.p))
  const likeCounts = Object.fromEntries(q('SELECT post_id p, COUNT(*) n FROM post_likes GROUP BY post_id').map(r => [r.p, r.n]))
  const commentCounts = Object.fromEntries(q('SELECT post_id p, COUNT(*) n FROM comments GROUP BY post_id').map(r => [r.p, r.n]))
  const topicBy = new Map(groups.map(g => [g.id, g.topic]))
  const basePosts = q('SELECT * FROM posts ORDER BY created_at DESC LIMIT 400')
    .filter(p => name[p.author] && (!p.community_id || visibleCommunity(p.community_id)))
    .map(p => ({
      id: p.id, author: p.author, authorName: name[p.author], handle: '@' + p.author, avatar: 'avatar:' + p.author, kind: p.kind, img: 'grad:' + p.id,
      title: p.title, body: p.body, interests: aboutPost(p, topicBy.get(p.community_id)), link: p.link, mediaData: p.media ? '/uploads/' + p.media : '',
      likes: (likeCounts[p.id] || 0) - (likedByMe.has(p.id) ? 1 : 0), comments: commentCounts[p.id] || 0, time: rel(p.created_at),
      own: p.author === me.id, community: p.community_id || ''
    }))
  const postIds = new Set(basePosts.map(p => p.id))

  const comments = {}, replies = {}, commentIds = {}
  for (const c of q('SELECT * FROM comments WHERE parent_id IS NULL ORDER BY created_at ASC')) {
    if (!postIds.has(c.post_id) || !name[c.author]) continue
    ;(comments[c.post_id] ||= []).push([name[c.author], c.text]); (commentIds[c.post_id] ||= []).push(c.id)
  }
  for (const c of q('SELECT * FROM comments WHERE parent_id IS NOT NULL ORDER BY created_at ASC')) {
    if (!postIds.has(c.post_id) || !name[c.author]) continue
    const idx = (commentIds[c.post_id] || []).indexOf(c.parent_id); if (idx < 0) continue
    ;((replies[c.post_id] ||= {})[idx] ||= []).push([name[c.author], c.text])
  }

  const communityMessages = {}
  for (const id of joined) communityMessages[id] = q('SELECT * FROM (SELECT * FROM community_messages WHERE community_id=? AND place=\'\' ORDER BY id DESC LIMIT 200) ORDER BY id ASC', id)
    .filter(m => name[m.author]).map(m => [name[m.author], m.text, m.created_at])

  const rsvpRows = q('SELECT * FROM event_rsvps ORDER BY created_at ASC')
  const events = q('SELECT * FROM events WHERE starts_at IS NULL OR starts_at > ? ORDER BY COALESCE(starts_at, 9e15) ASC', now() - 24 * 3600e3)
    .filter(e => name[e.host] && (band === 'adult' || eventMode(e) === 'online')).map(e => {
      const rs = rsvpRows.filter(r => r.event_id === e.id && name[r.user_id]), going = rs.filter(r => r.status === 'going'), interested = rs.filter(r => r.status === 'interested')
      const mine = rs.find(r => r.user_id === me.id)
      return { id: e.id, title: e.title, description: e.description, date: e.date_label, place: e.place, host: name[e.host], hostId: e.host, img: 'grad:' + e.id, attending: going.length + ' going', startsAt: e.starts_at,
        mode: eventMode(e), country: e.country, city: e.city, venue: e.venue, going: going.length, interested: interested.length, myStatus: mine ? mine.status : '',
        interestedList: interested.map(r => r.user_id), goingList: going.map(r => r.user_id) } // same age group only (name[])
    })
  const eventIds = new Set(events.map(e => e.id))
  const eventAttendees = {}
  for (const e of events) eventAttendees[e.id] = [e.hostId, ...rsvpRows.filter(r => r.event_id === e.id && r.user_id !== e.hostId && r.status === 'going' && name[r.user_id]).map(r => r.user_id)]
  const eventMessages = {}
  for (const id of eventIds) eventMessages[id] = q('SELECT * FROM (SELECT * FROM event_messages WHERE event_id=? ORDER BY id DESC LIMIT 200) ORDER BY id ASC', id).filter(m => name[m.author]).map(m => [name[m.author], m.text, m.created_at])

  const occ = occupancy()
  const rooms = !LIVE ? [] : q('SELECT * FROM rooms ORDER BY created_at DESC LIMIT 100').filter(r => name[r.host] && (r.visibility === 'public' || r.host === me.id) && (band === 'adult' || r.type !== 'one'))
    .map(r => roomShape(r, occ[r.id] || 0, name[r.host]))

  const dmRows = q('SELECT * FROM dms WHERE sender=? OR recipient=? ORDER BY id ASC', me.id, me.id)
  const messages = {}, last = {}
  for (const m of dmRows) { const other = m.sender === me.id ? m.recipient : m.sender; if (!name[other]) continue; (messages[other] ||= []).push([m.sender === me.id ? 'me' : 'them', m.text, m.created_at]); last[other] = m.id }
  const messageContacts = Object.keys(messages).sort((a, b) => last[b] - last[a])

  const notifications = q('SELECT * FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 50', me.id)
    .map(n => ({ id: n.id, kind: n.kind, title: n.title, text: n.text, ref: n.ref, by: n.by_id, time: rel(n.created_at), read: !!n.read }))

  const shelf = shelvesFor(name, postIds)
  const followedBoards = profiles.boardsOf(me.id).filter(id => shelf.shelves.some(s => s.id === id))
  const recs = computeRecs(me, users, basePosts, events, rooms, eventAttendees, likeCounts, commentCounts, { ...shelf, followedBoards, playing: profiles.joined(name, me.id), onNow: profiles.allOn(name), stopped: moments.shared(name, postIds, me.id, users.length) }, groups)
  return {
    recs, liveEnabled: LIVE, shelves: shelf.shelves, things: shelf.things, followedBoards, playingNow: profiles.latest(name), pagesAt: ownPages.at(name),
    profile: { id: me.id, name: me.name, handle: me.id, bio: me.bio, interests: J(me.interests, []), ...helloOf(me), helloChecking: helloBusy.has(me.id), avatarUrl: me.avatar ? '/uploads/' + me.avatar : '', bannerUrl: me.banner ? '/uploads/' + me.banner : '', bannerStyle: J(me.banner_style, {}) || {}, accent: me.profile_accent || '', city: LIVE ? me.city : '', country: LIVE ? me.country : '', locShare: LIVE ? me.loc_share : 'none', onboarded: !!me.onboarded, isAdmin: ADMINS.includes(me.id), ageBand: band === 'child' ? 'unknown' : band, email: me.email, emailVerified: !!me.email_verified, trust: trustFor(me), strikes: q('SELECT id, reason, action, created_at t FROM strikes WHERE user_id=? AND removed=0 ORDER BY id DESC LIMIT 10', me.id) },
    meaning: { on: !!embedder, ready: mReady, sides: mySidesView(me.id) }, // YOUR sides only; nobody else's are ever sent
    interestModel: { explicit: J(me.interests, []), inferred: recs.inferred || [], rejected: [...rejectedOf(me.id)].map(c => ({ concept: c, label: Rec.label(c) })), vibes: vibesOf(me.id), facets: Lat.FACETS },
    settings: settingsOf(me), accent: me.accent, interestSignals: J(me.signals, {}),
    joined, following: q('SELECT followee f FROM follows WHERE follower=?', me.id).map(r => r.f).filter(id => name[id]),
    followers: one('SELECT COUNT(*) n FROM follows WHERE followee=?', me.id).n,
    rsvps: rsvpRows.filter(r => r.user_id === me.id && r.status === 'going' && eventIds.has(r.event_id)).map(r => r.event_id),
    met: q('SELECT * FROM met WHERE user_id=? AND hidden=0 ORDER BY last_at DESC LIMIT 200', me.id).filter(m => name[m.other_id])
      .map(m => ({ id: m.other_id, kind: m.kind, label: m.label, times: m.times, last: rel(m.last_at), lastAt: m.last_at })),
    likes: [...likedByMe].filter(id => postIds.has(id)), saved: [...savedByMe].filter(id => postIds.has(id)),
    conversationRequests: q('SELECT to_user t FROM conv_requests WHERE from_user=?', me.id).map(r => r.t),
    blocked: q('SELECT blocked b FROM blocks WHERE blocker=?', me.id).map(r => ({ id: r.b, name: one('SELECT name FROM users WHERE id=?', r.b)?.name || r.b })),
    messages, messageContacts, notifications, unread: notifications.filter(n => !n.read).length,
    people, groups, basePosts, comments, replies, commentIds, communityMessages, events, eventAttendees, eventMessages, rooms
  }
}
// old events stored mode only inside the place text ("Online · ...")
const eventMode = e => e.mode || (/^online/i.test(e.place) ? 'online' : 'in-person')
const eventOk = (me, e) => (e.host === me.id || canReach(me, e.host)) && (Age.bandOf(me) === 'adult' || eventMode(e) === 'online')
function recordMet(a, b, kind, label) {
  if (a === b) return
  for (const [x, y] of [[a, b], [b, a]]) run(`INSERT INTO met(user_id,other_id,kind,label,first_at,last_at,times,hidden) VALUES(?,?,?,?,?,?,1,0)
    ON CONFLICT(user_id,other_id) DO UPDATE SET kind=excluded.kind, label=excluded.label, last_at=excluded.last_at, times=times+1, hidden=0`, x, y, kind, clip(label, 80), now(), now())
}
// Explore's order, and what it says about communities and people. Everything passed in is already filtered to what this viewer may see.
function feedFor(me, learn, users, posts, shelves, things, groups, ctx, unread, followedBoards = []) {
  const t0 = now(), when = new Map(q('SELECT id, created_at FROM posts ORDER BY created_at DESC LIMIT 400').map(p => [p.id, p.created_at])), born = new Map(users.map(u => [u.id, u.created_at]))
  const boards = new Map(), keptBy = new Map(), put = (k, s) => { (boards.get(k) || boards.set(k, new Set()).get(k)).add(s.id); (keptBy.get(s.owner) || keptBy.set(s.owner, new Set()).get(s.owner)).add(k) }
  const keyOf = id => things[id]?.postId || 't:' + id, first = new Map()
  for (const s of shelves) for (const i of s.items) { const k = keyOf(i.id); put(k, s); if (k[0] === 't' && k[1] === ':' && !first.has(k)) first.set(k, { s, i, t: things[i.id] }) }
  const topicOf = new Map(groups.map(g => [g.id, lc(g.topic)])), isNew = id => t0 - (born.get(id) || 0) < 14 * 86400e3
  // CLUE: a post is judged by its OWN words, never by its author's interests (that is what made old reasons wrong)
  const items = posts.map(p => ({ id: p.id, owner: p.author, name: p.title || p.body, boards: boards.get(p.id) || new Set(), topics: topicOf.get(p.community) ? [topicOf.get(p.community)] : [], words: Feed.wordsOf(p.title + ' ' + p.body), community: p.community, t: when.get(p.id) || 0, ownerNew: isNew(p.author) }))
  const kept = q('SELECT id, created_at FROM things'), tAt = new Map(kept.map(r => ['t:' + r.id, r.created_at]))
  for (const [k, { s, i, t }] of first) items.push({ id: k, owner: s.owner, name: i.title || t.words || i.note, boards: boards.get(k), topics: [], words: Feed.wordsOf([i.title, i.note, t.words].join(' ')), community: '', board: true, t: tAt.get(k) || 0, ownerNew: isNew(s.owner) })
  const mk = id => id.startsWith('i:') || id.startsWith('c:') ? id : 'p:' + id
  const meaning = !mReady || unread ? null : (a, b) => { const x = mvec.get(mk(a)), y = mvec.get(mk(b)); return x?.vec && y?.vec ? Math.max(0, Mean.cal(Mean.dot(x.vec, y.vec), a.startsWith('i:'), b.startsWith('i:'))) : 0 }
  const rows = q('SELECT item, kind, t FROM feed_acts WHERE user_id=?', me.id), at = new Map(rows.map(r => [r.item + '|' + r.kind, r.t])), acts = rows.filter(r => r.kind === 'more' || r.kind === 'stranger' || learn).filter(r => r.kind !== 'less').map(r => ({ id: r.item, kind: r.kind, t: r.t }))
  if (learn) {
    for (const [table, kind] of [['post_likes', 'like'], ['post_saves', 'save']]) for (const r of q(`SELECT post_id p FROM ${table} WHERE user_id=?`, me.id)) if (!at.has(r.p + '|' + kind)) acts.push({ id: r.p, kind, t: when.get(r.p) || 0 }) // from before feed_acts existed
    for (const r of q('SELECT post_id p, MAX(created_at) t FROM comments WHERE author=? GROUP BY post_id', me.id)) acts.push({ id: r.p, kind: 'comment', t: r.t })
    const mineAt = new Map(q('SELECT i.thing_id x, i.created_at t FROM shelf_items i JOIN shelves s ON s.id=i.shelf_id WHERE s.owner=?', me.id).map(r => [r.x, r.t]))
    for (const s of shelves) if (s.owner === me.id) for (const i of s.items) acts.push({ id: keyOf(i.id), kind: 'keep', t: mineAt.get(i.id) || t0 })
  }
  const blockedOut = new Set([...(ctx.lat.feedback || new Map())].filter(([, v]) => v.v === 'less').map(([id]) => id))
  const { order, groups: tastes } = Feed.plan({ meId: me.id, now: t0, seed: me.id + Math.floor(t0 / 86400e3), items: items.filter(i => !blockedOut.has(i.owner)), acts, less: rows.filter(r => r.kind === 'less').map(r => ({ id: r.item, t: r.t })), listed: ctx.me.interests, follows: ctx.follows, boards: new Set(followedBoards), meaning })
  const byComm = new Map(), byOwner = new Map(), byId = new Map(items.map(i => [i.id, i]))
  for (const i of items) { if (i.community) (byComm.get(i.community) || byComm.set(i.community, []).get(i.community)).push(i); (byOwner.get(i.owner) || byOwner.set(i.owner, new Map()).get(i.owner)).set(i.id, i) }
  for (const [u, ks] of keptBy) for (const k of ks) if (byId.has(k)) (byOwner.get(u) || byOwner.set(u, new Map()).get(u)).set(k, byId.get(k))
  const comms = Feed.communities(tastes, groups.map(g => ({ id: g.id, item: { id: 'c:' + g.id, boards: new Set(), topics: [lc(g.topic)], words: Feed.wordsOf(g.name + ' ' + g.description), community: '' }, posts: (byComm.get(g.id) || []).slice(0, 25) })), acts, meaning)
  return { order, communities: Object.fromEntries(comms), person: id => { const l = [...(byOwner.get(id)?.values() || [])].slice(0, 25); return l.length ? Feed.person(tastes, l, meaning) : null } }
}
// CLUE: scores are computed per viewer on every bootstrap. Fine for thousands of users; past that, cache per user.
function computeRecs(me, users, posts, events, rooms, attendees, likeCounts, commentCounts, { shelves = [], things = {}, followedBoards = [], playing = [], onNow = [], stopped = new Map() } = {}, groups = []) {
  const learn = settingsOf(me).learnFromKindred
  const people = new Map(users.filter(u => u.id !== me.id).map(u => [u.id, { id: u.id, name: u.name, interests: J(u.interests, []) || [], created: u.created_at, ...placeOf(u) }]))
  const followRows = q('SELECT follower, followee FROM follows'), followersOf = new Map()
  for (const f of followRows) (followersOf.get(f.followee) || followersOf.set(f.followee, new Set()).get(f.followee)).add(f.follower)
  const reports = new Map(q("SELECT target_id t, COUNT(DISTINCT reporter) n FROM reports WHERE target_type IN ('person','user') AND created_at > ? GROUP BY target_id", now() - 30 * 86400e3).map(r => [r.t, r.n]))
  const affCache = new Map(), affOf = id => affCache.get(id) || affCache.set(id, affinityOf(id)).get(id)
  const ctx = { me: { id: me.id, interests: J(me.interests, []) || [], city: LIVE ? me.city : '', country: LIVE ? me.country : '', learn }, aff: learn ? affinityOf(me.id) : { i: new Map(), p: new Map() },
    follows: new Set(followRows.filter(f => f.follower === me.id).map(f => f.followee)), followersOf, people, reports, now: now(),
    affOf: id => { const u = users.find(x => x.id === id); return u && settingsOf(u).learnFromKindred ? affOf(id) : null } }
  // lattice: my seeds = explicit interests (1) + inferred ones at 0.6 x confidence, only while learning is on; others: explicit only
  const myInferred = learn ? inferredOf(me) : []
  const mySeeds = new Map(ctx.me.interests.map(c => [Rec.canon(c), 1])); for (const x of myInferred) if (!mySeeds.has(x.concept)) mySeeds.set(x.concept, 0.6 * x.confidence)
  const fb = new Map(q('SELECT other_id o, verdict v, t FROM rec_feedback WHERE user_id=?', me.id).map(r => [r.o, r]))
  ctx.lat = { g: lattice, myVec: vecOf(mySeeds), vecOf: interests => vecOf(new Map((interests || []).map(c => [Rec.canon(c), 1]))), feedback: fb }
  // Resonance (layers 1-4, 9): null when the model isn't ready, and then the lattice alone decides
  // what you both chose to keep: rare things count most. Shelves are deliberate and public, so this doesn't depend on the learning switch.
  // The same goes for having the same thing on right now (server/profile.js).
  const kin = Shelf.kinship([...shelves.flatMap(s => s.items.map(i => ({ user: s.owner, thing: i.id }))), ...playing], me.id, users.length)
  const myTitles = new Map(shelves.filter(s => s.owner === me.id).flatMap(s => s.items.map(i => [i.id, i.title || i.note]))); for (const p of playing) if (p.user === me.id) myTitles.set(p.thing, p.title)
  if (kin.size) ctx.kept = id => { const k = kin.get(id); if (!k) return null; const t = Mean.quote(myTitles.get(k.things[0].id) || '', 40); return { s: k.s, line: k.things[0].id.startsWith('on:') ? `You both have \u201c${t}\u201d on` : `You both kept ${t ? '\u201c' + t + '\u201d' : 'the same thing'}${k.things.length > 1 ? ` and ${k.things.length - 1} more` : ''}` } }
  // the words you like are what they called a board, or the thing they have on (a word tapped on the first visit has to lead to whoever wrote it)
  const said = Wall.echo(ctx.me.interests, [...shelves.filter(s => people.has(s.owner)).map(s => ({ user: s.owner, text: s.name, kind: 'board' })), ...onNow.filter(p => people.has(p.user)).map(p => ({ user: p.user, text: p.text, kind: 'on' }))], me.id, users.length)
  // and people who stopped at the same second of the same video (server/moments.js)
  for (const more of [said, stopped]) if (more.size) { const kept = ctx.kept; ctx.kept = id => { const a = kept ? kept(id) : null, b = more.get(id); return a && b ? { s: a.s + b.s, line: a.line } : a || b || null } }
  const mySides = sidesFor(me.id)
  // fairness: if anyone here was JUST added and isn't read yet, rank everyone with the lattice alone this time (a second
  // later the sync finishes and pushes a refresh). Never score some people with meaning and others without.
  const unread = mReady && users.some(u => (J(u.interests, []) || []).some(i => { const c = Rec.canon(i); return c && !mvec.has('i:' + c) }))
  if (unread) meaningSoon()
  if (mySides.length && !unread) {
    ctx.res = id => resonanceFor(me.id, id)
    ctx.fit = key => { const v = mvec.get(key); if (!v) return null; const f = Mean.fit(mySides, v.vec); if (!f || !f.claim) return f && { fit: f.fit, line: '' }; const k = f.claim.own[0]; return { fit: f.fit, line: k && k !== key ? 'Close to ' + describe(k, true) : '' } }
  }
  if (learn && mReady && !unread) {
    const good = [...ctx.aff.p].filter(([id, w]) => w >= 1 && people.has(id)).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([id, w]) => [id, Math.tanh(w / 2)])
    if (good.length) ctx.like = id => likePeople(good, id)
  }
  const out = { people: {}, rooms: {}, posts: {}, events: {}, inferred: myInferred }
  const feed = feedFor(me, learn, users, posts, shelves, things, groups, ctx, unread, followedBoards)
  out.feed = feed.order; out.communities = feed.communities; ctx.taste = feed.person
  for (const p of people.values()) out.people[p.id] = Rec.scorePerson(ctx, p)
  // diversity + exploration slots over the top 20 (server/lattice.js rerank); hidden ("not for me") people go last
  const order = Lat.rerank([...people.values()].filter(p => !out.people[p.id].hidden).map(p => ({ id: p.id, s: out.people[p.id].s, sig: Lat.signature(p.interests), tags: { lattice: !!out.people[p.id].lattice, different: !!out.people[p.id].different } })))
  order.forEach((o, i) => { const r = out.people[o.id]; r.rank = i; r.slot = o.slot; if (o.slot === 'different' && !r.why.includes('Something different')) r.why = ['Something different', ...r.why].slice(0, 2) })
  let n = order.length; for (const p of people.values()) if (out.people[p.id].hidden) out.people[p.id].rank = n++
  const inside = {}; for (const [rid2, set] of roomPeers) inside[rid2] = [...set].map(c => conns.get(c)?.user.id).filter(Boolean)
  for (const r of rooms) out.rooms[r.id] = Rec.scoreRoom(ctx, r, inside[r.id] || [])
  const created = new Map(q('SELECT id, created_at FROM posts ORDER BY created_at DESC LIMIT 400').map(p => [p.id, p.created_at]))
  for (const p of posts) if (!p.own) out.posts[p.id] = Rec.scorePost(ctx, { ...p, likes: likeCounts[p.id] || 0, comments: commentCounts[p.id] || 0, createdAt: created.get(p.id) || 0 })
  for (const e of events) out.events[e.id] = Rec.scoreEvent(ctx, e, attendees[e.id] || [])
  return out
}
function roomShape(r, occ, hostName) {
  const tags = J(r.tags, [])
  // CLUE: joins = distinct people who have ever joined; only sent when the host allows it (show_joins)
  const joins = r.show_joins ? one('SELECT COUNT(*) n FROM room_joins WHERE room_id=?', r.id).n : null
  return { id: r.id, name: r.name, description: r.description, rules: r.rules, type: r.type, capacity: r.capacity, occupancy: occ, host: hostName, hostId: r.host,
    topic: tags[0] || r.topic || 'Anything', tags, visibility: r.visibility, theme: r.theme, locked: !!r.locked, img: 'theme:' + String(r.theme).replace('#', ''),
    coverKind: r.cover_kind, coverUrl: r.cover_kind === 'image' && r.cover ? '/uploads/' + r.cover : '', showJoins: !!r.show_joins, joins }
}
const hex = v => /^#[0-9a-f]{6}$/i.test(String(v || '')) ? String(v).toLowerCase() : null
function saveImage(dataUrl, maxBytes) {
  const m = /^data:(image\/(?:png|jpeg|gif|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || '')); if (!m) return null
  const buf = Buffer.from(m[2], 'base64'); if (!buf.length || buf.length > maxBytes) return null
  const file = rid(9) + '.' + { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp' }[m[1]]
  fs.writeFileSync(path.join(DATA_DIR, 'uploads', file), buf); return file
}
const rmFile = f => { if (f) fs.rmSync(path.join(DATA_DIR, 'uploads', f), { force: true }) }
const rmHello = u => { if (u.hello) { rmFile(u.hello + '.webp'); rmFile(u.hello + '.jpg') } }
function saveMedia(dataUrl) {
  const m = /^data:((?:image\/(?:png|jpeg|gif|webp))|(?:video\/(?:mp4|webm)));base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''))
  if (!m) return null
  const buf = Buffer.from(m[2], 'base64'); if (!buf.length || buf.length > 25 * 1024 * 1024) return null
  const ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'video/mp4': 'mp4', 'video/webm': 'webm' }[m[1]]
  const file = rid(9) + '.' + ext
  fs.writeFileSync(path.join(DATA_DIR, 'uploads', file), buf)
  return { file, kind: m[1].startsWith('video') ? 'video' : 'photo' }
}

// ---------- HTTP ----------
const app = express()
app.disable('x-powered-by')
app.use(Safety.securityHeaders)
app.use(express.json({ limit: '35mb' }))
fs.mkdirSync(path.join(DATA_DIR, 'evidence'), { recursive: true }) // report evidence: served to admins only (/api/admin/evidence)
app.use('/uploads', express.static(path.join(DATA_DIR, 'uploads'), { maxAge: '1d', setHeaders: r => r.setHeader('X-Content-Type-Options', 'nosniff') }))
// CLUE: the same process serves the site (index.html + public/*) so there is ONE server and ONE port.
const ROOT = path.resolve('.')
app.use(express.static(path.join(ROOT, 'public'), { maxAge: 0, etag: true, index: false }))
app.get('/', (req, res) => res.sendFile(path.join(ROOT, 'index.html')))
const fail = (res, code, error) => res.status(code).json({ error })
// the live switch (server/safety.js): these stay refused while it is off. CLUE: must stay above every route it guards
app.use(['/api/rooms', '/api/me/location', '/api/ice'], (req, res, next) => LIVE || (req.method === 'GET' && req.baseUrl !== '/api/ice') ? next() : fail(res, 403, LIVE_OFF))
async function botCheck(req, res, next) { if (await Safety.turnstileOk(req.body && req.body.turnstile, Safety.clientIp(req))) return next(); fail(res, 403, 'Please complete the check that you\u2019re a person.') }
const auth = fn => (req, res) => {
  const me = userFromHeaders(req.headers); if (!me) return fail(res, 401, 'Please sign in.')
  try { fn(req, res, me) } catch (e) { console.error(e); fail(res, 500, 'Something went wrong on the server.') }
}
// what a post is about: its community's topic and the words IN it that people here also list. CLUE: never its author's interests (posts.interests holds those
// for posts from before v34): a chess fan's bread post is about bread, and liking it must not teach anyone chess.
const aboutPost = (p, topic) => cleanInterests([topic, ...Rec.interestsInText(`${p.title} ${p.body}`).map(Rec.label)])
const aboutPostRow = p => aboutPost(p, p.community_id ? one('SELECT topic FROM communities WHERE id=?', p.community_id)?.topic : '')
const visiblePost = (me, id) => {
  const p = one('SELECT * FROM posts WHERE id=?', id); if (!p) return null
  if (blockedSet(me.id).has(p.author)) return null
  if (p.author !== me.id && !canReach(me, p.author)) return null
  if (p.community_id) { const c = one('SELECT visibility FROM communities WHERE id=?', p.community_id); const m = one("SELECT 1 x FROM community_members WHERE community_id=? AND user_id=? AND status='member'", p.community_id, me.id); if (!c || (c.visibility !== 'public' && !m)) return null }
  return p
}
const isMember = (cid, uid) => !!one("SELECT 1 x FROM community_members WHERE community_id=? AND user_id=? AND status='member'", cid, uid)

app.get('/api/health', (req, res) => res.json({ ok: true }))
function startSession(req, res, userId) {
  const tok = crypto.randomBytes(32).toString('base64url')
  run('INSERT INTO sessions(token,user_id,created_at) VALUES(?,?,?)', tok, userId, now())
  const secure = process.env.NODE_ENV === 'production' || String(req.headers['x-forwarded-proto'] || '').includes('https') ? '; Secure' : '' // production is always HTTPS (Cloudflare)
  const dev = deviceOf(req) || crypto.randomBytes(18).toString('base64url')
  res.setHeader('Set-Cookie', [`kid=${tok}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${30 * 86400}${secure}`, `hsd=${dev}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${5 * 365 * 86400}${secure}`])
  seen(userId, req, dev)
}
// ---------- v20 safety helpers (server/safety.js, docs/SAFETY_DESIGN.md) ----------
const SECRET = (() => { const f = path.join(DATA_DIR, '.secret'); try { return fs.readFileSync(f, 'utf8').trim() } catch { const v = crypto.randomBytes(32).toString('hex'); fs.writeFileSync(f, v, { mode: 0o600 }); return v } })()
const deviceOf = req => { const m = /(?:^|;\s*)hsd=([A-Za-z0-9_-]{16,64})/.exec(req.headers.cookie || ''); return m ? m[1] : '' }
const netOf = (req, dev) => [['ip', Safety.netHash(SECRET, 'ip', Safety.clientIp(req))], ['device', Safety.netHash(SECRET, 'device', dev || deviceOf(req))]].filter(x => x[1])
function seen(userId, req, dev) { for (const [k, h] of netOf(req, dev)) run('INSERT INTO user_net(user_id,kind,hash,last_seen) VALUES(?,?,?,?) ON CONFLICT(user_id,kind,hash) DO UPDATE SET last_seen=excluded.last_seen', userId, k, h, now()) }
// a banned person's device always, and their network address for 30 days, can't open new accounts
const netBanned = req => netOf(req).some(([k, h]) => { const b = one('SELECT created_at FROM net_bans WHERE kind=? AND hash=?', k, h); return b && (k === 'device' || now() - b.created_at < 30 * 86400e3) })
const activeStrikes = uid => one('SELECT COUNT(*) n FROM strikes WHERE user_id=? AND removed=0 AND created_at>?', uid, now() - Safety.STRIKE_DAYS * 86400e3).n
const trustFor = u => Safety.trustOf(u, u ? activeStrikes(u.id) : 0)
const modlog = (by, action, target, note = '') => run('INSERT INTO mod_log(by,action,target,note,created_at) VALUES(?,?,?,?,?)', by, action, String(target || ''), clip(note, 300), now())
const gate = (res, u, what) => { const t = trustFor(u); if (t.can[what]) return false; fail(res, 403, what === 'message' ? 'Verify your email to send messages.' : 'Verify your email first.'); return true }
app.post('/api/signup', (req, res, next) => Safety.CONFIG.signupsOpen ? next() : fail(res, 403, 'New accounts are closed for now. If you already have one, you can still sign in.'), botCheck, (req, res) => {
  if (limited(req, 'signup', Number(process.env.SIGNUP_LIMIT) || 10, 3600e3)) return fail(res, 429, 'Too many sign-up attempts. Try again later.')
  const id = lc(clip(req.body.handle, 24)), name = clip(req.body.name, 40) || id, pw = String(req.body.password || '')
  if (!/^[a-z0-9][a-z0-9._-]{2,23}$/.test(id)) return fail(res, 400, 'Handle must be 3-24 characters: letters, numbers, dot, dash or underscore.')
  if (pw.length < 8 || pw.length > 72) return fail(res, 400, 'Password must be 8-72 characters.')
  if (!Age.parseDob(req.body.dob)) return fail(res, 400, 'Enter your date of birth.')
  if (Age.bandOfDob(req.body.dob) === 'child') return fail(res, 403, 'You need to be 13 or older to use hellosame.')
  if (Safety.CONFIG.adultsOnly && Age.bandOfDob(req.body.dob) !== 'adult') return fail(res, 403, 'hellosame is for adults (18+) for now. We\u2019ll open to younger people once it\u2019s safe to.')
  const email = String(req.body.email || '').trim().toLowerCase()
  if (email && !Safety.validEmail(email)) return fail(res, 400, 'That email address doesn\u2019t look right.')
  if (Safety.CONFIG.requireEmail && !email) return fail(res, 400, 'Enter your email address. It\u2019s never shown to anyone.')
  if (email && one('SELECT 1 x FROM users WHERE email=? AND email_verified=1', email)) return fail(res, 409, 'That email is already used by another account.')
  if (netBanned(req)) return fail(res, 403, 'New accounts can\u2019t be made from this device.')
  if (one('SELECT 1 x FROM users WHERE id=?', id)) return fail(res, 409, 'That handle is taken.')
  const salt = crypto.randomBytes(16).toString('hex')
  run('INSERT INTO users(id,name,bio,interests,salt,hash,created_at,onboarded,dob,accent) VALUES(?,?,?,?,?,?,?,0,?,\'#ff8a6b\')', id, name, clip(req.body.bio, 300), JSON.stringify(cleanInterests(req.body.interests)), salt, hashPw(pw, salt), now(), String(req.body.dob).trim())
  startSession(req, res, id); latticeSoon(); changed(allUsers())
  if (email) { run('UPDATE users SET email=? WHERE id=?', email, id); sendVerify(id, email).catch(e => console.error('verify mail', e.message)) }
  res.json({ ok: true })
})
app.post('/api/login', botCheck, (req, res) => {
  if (limited(req, 'login', 15, 600e3)) return fail(res, 429, 'Too many attempts. Wait a few minutes.')
  const u = one('SELECT * FROM users WHERE id=?', lc(clip(req.body.handle, 24)))
  if (!u || !pwOk(u, req.body.password || '')) return fail(res, 401, 'Wrong handle or password.')
  if (u.banned) return fail(res, 403, 'This account has been suspended for breaking the community guidelines.')
  startSession(req, res, u.id); res.json({ ok: true })
})
app.post('/api/logout', (req, res) => {
  const tok = cookieOf(req.headers, 'kid'); if (tok) run('DELETE FROM sessions WHERE token=?', tok)
  res.setHeader('Set-Cookie', 'kid=; HttpOnly; Path=/; Max-Age=0'); res.json({ ok: true })
})
app.get('/api/bootstrap', auth((req, res, me) => res.json(bootstrap(me))))

app.patch('/api/me', auth((req, res, me) => {
  const name = clip(req.body.name, 40); if (!name) return fail(res, 400, 'Display name is required.')
  run('UPDATE users SET name=?, bio=?, interests=? WHERE id=?', name, clip(req.body.bio, 300), JSON.stringify(cleanInterests(req.body.interests)), me.id)
  latticeSoon()
  changed(allUsers()); res.json({ ok: true })
}))
app.patch('/api/me/location', auth((req, res, me) => {
  if (Age.bandOf(me) !== 'adult') return fail(res, 403, 'Location sharing is for adults only.')
  const country = String(req.body.country || '').toUpperCase(); if (country && !/^[A-Z]{2}$/.test(country)) return fail(res, 400, 'Pick a country from the list.')
  const city = clip(String(req.body.city || '').replace(/\s+/g, ' '), 60)
  const share = ['city', 'country', 'none'].includes(req.body.share) ? req.body.share : 'none'
  if (share !== 'none' && !country) return fail(res, 400, 'Choose a country to share your location.')
  if (share === 'city' && !city) return fail(res, 400, 'Type your town or city, or share only your country.')
  run('UPDATE users SET city=?, country=?, loc_share=? WHERE id=?', city, country, share, me.id)
  changed(allUsers()); res.json({ ok: true })
}))
app.post('/api/me/dob', auth((req, res, me) => {
  if (me.dob) return fail(res, 400, 'Your date of birth is already set. Contact a moderator through Report if it is wrong.')
  if (!Age.parseDob(req.body.dob)) return fail(res, 400, 'Enter a real date of birth.')
  if (Age.bandOfDob(req.body.dob) === 'child') return fail(res, 403, 'You need to be 13 or older to use hellosame.')
  run('UPDATE users SET dob=? WHERE id=?', String(req.body.dob).trim(), me.id)
  if (Age.bandOfDob(req.body.dob) !== 'adult') run("UPDATE users SET loc_share='none' WHERE id=?", me.id)
  latticeSoon(); changed(allUsers()); res.json({ ok: true, ageBand: Age.bandOfDob(req.body.dob) })
}))
const vibesOf = uid => { const o = {}; for (const r of q('SELECT concept, facet FROM concept_facets WHERE user_id=? ORDER BY concept, facet', uid)) (o[r.concept] ||= []).push(r.facet); return o }
// "hellosame thinks you're into X": add it to your profile, or say "not me" (stops all learning on it), or undo
app.post('/api/me/interests/feedback', auth((req, res, me) => {
  const c = Rec.canon(clip(req.body.concept, 40)); if (!c) return fail(res, 400, 'Which interest?')
  const v = req.body.verdict
  if (v === 'reject') { run("INSERT INTO interest_feedback(user_id,concept,verdict,t) VALUES(?,?,'rejected',?) ON CONFLICT(user_id,concept) DO UPDATE SET verdict='rejected', t=excluded.t", me.id, c, now()); run('DELETE FROM affinity WHERE user_id=? AND key=?', me.id, 'i:' + c) }
  else if (v === 'undo') run('DELETE FROM interest_feedback WHERE user_id=? AND concept=?', me.id, c)
  else if (v === 'add') {
    const list = J(me.interests, []) || []; if (list.length >= 12) return fail(res, 400, 'You already have 12 interests. Remove one first.')
    if (!list.some(x => Rec.canon(x) === c)) run('UPDATE users SET interests=? WHERE id=?', JSON.stringify(cleanInterests([...list, Rec.label(c)])), me.id)
    run('DELETE FROM interest_feedback WHERE user_id=? AND concept=?', me.id, c); latticeSoon()
  } else return fail(res, 400, 'Unknown choice.')
  changed([me.id]); res.json({ ok: true })
}))
// vibe tags on your OWN interests (the user-approved associations the lattice learns from). Fixed list only.
app.put('/api/me/vibes', auth((req, res, me) => {
  const c = Rec.canon(clip(req.body.concept, 40)); if (!c) return fail(res, 400, 'Which interest?')
  if (!(J(me.interests, []) || []).some(x => Rec.canon(x) === c)) return fail(res, 400, 'You can only describe interests on your own profile.')
  const facets = [...new Set((Array.isArray(req.body.facets) ? req.body.facets : []).filter(f => Lat.FACETS.includes(f)))].slice(0, 3)
  run('DELETE FROM concept_facets WHERE user_id=? AND concept=?', me.id, c)
  for (const f of facets) run('INSERT INTO concept_facets(user_id,concept,facet,t) VALUES(?,?,?,?)', me.id, c, f, now())
  latticeSoon(); changed([me.id]); res.json({ ok: true, facets })
}))
// "Not for me" / "More like this" on a recommended person
// ---- v19 layer 9: content -> people, content -> content, by meaning. Only for something the viewer can already see. ----
app.get('/api/meaning/near', auth((req, res, me) => {
  const kind = String(req.query.kind || ''), id = String(req.query.id || '')
  if (kind !== 'post') return res.status(400).json({ error: 'kind' })
  const p = visiblePost(me, id); if (!p) return res.status(404).json({ error: 'not found' })
  const it = mvec.get('p:' + id)
  if (!mReady || !it) return res.json({ ready: mReady, people: [], posts: [] })
  const blocked = blockedSet(me.id)
  const ok = uid => uid !== me.id && uid !== p.author && !blocked.has(uid) && canReach(me, uid)
  const people = q('SELECT id FROM users WHERE banned=0').map(u => u.id).filter(ok)
    .map(uid => { const f = Mean.fit(sidesFor(uid), it.vec); return f && f.claim ? { id: uid, fit: f.fit, k: f.claim.own[0] } : null }).filter(Boolean)
    .sort((a, b) => b.fit - a.fit).slice(0, 6)
    .map(x => ({ id: x.id, why: x.k && x.k !== 'p:' + id ? cap(describe(x.k, false)) : '' }))
  const pool = [...mvec].filter(([k, v]) => v.kind === 'post' && k !== 'p:' + id && !blocked.has(v.owner) && (v.owner === me.id || canReach(me, v.owner))).map(([k, v]) => ({ id: k.slice(2), vec: v.vec }))
  const posts = Mean.near(it.vec, pool, 6, Mean.PARAMS.shown).filter(x => visiblePost(me, x.id)).map(x => x.id)
  res.json({ ready: true, people, posts })
}))
// search by meaning + words (server/search.js). POST, so what people look for never lands in a URL or a log.
// CLUE: it only searches what bootstrap() already lets this person see, so blocks, bans, age groups and private communities
//       can't be got around by searching. The query is not stored and teaches nothing.
app.post('/api/search', auth(async (req, res, me) => {
  if (limited(req, 'search:' + me.id, 120, 600e3)) return fail(res, 429, 'That\u2019s a lot of searching. Try again in a few minutes.')
  const text = clip(req.body.q, 200); if (!text) return res.json({ exact: [], close: [], meaning: false })
  let qv = null
  if (mReady && embedder) { let tm; try { qv = (await Promise.race([embedder.embed([text]), new Promise((_, no) => { tm = setTimeout(() => no(new Error('slow')), 1500) })]))[0] } catch {} finally { clearTimeout(tm) } } // words still work if the model is slow
  const b = bootstrap(me), short = text.split(/\s+/).length <= 3, at = Object.fromEntries(q('SELECT id, created_at t FROM posts').map(r => [r.id, r.t]))
  const listed = new Set(q('SELECT id, settings FROM users WHERE banned=0').filter(u => settingsOf(u).discoverable).map(u => u.id)) // discovery off = found by name only
  const docs = [
    ...b.people.filter(p => p.id !== me.id).map(p => ({ kind: 'person', id: p.id, title: p.name + ' ' + p.id, text: listed.has(p.id) ? [p.about, ...(p.interests || [])].join(' ') : '' })),
    ...b.basePosts.map(p => ({ kind: 'post', id: p.id, title: p.title, text: p.body, t: at[p.id] })),
    ...b.groups.map(c => ({ kind: 'community', id: c.id, title: c.name, text: c.description + ' ' + c.topic })),
    ...b.events.map(e => ({ kind: 'event', id: e.id, title: e.title, text: e.description + ' ' + (e.place || '') }))]
  const near = d => {
    if (!qv) return 0
    if (d.kind === 'person') return listed.has(d.id) ? Mean.fit(sidesFor(d.id), qv, short)?.fit || 0 : 0
    const it = mvec.get({ post: 'p:', community: 'c:', event: 'e:' }[d.kind] + d.id); return it ? Mean.cal(Mean.dot(qv, it.vec), short, false) : 0
  }
  res.json({ ...search(text, docs, { close: near, bar: short ? Mean.PARAMS.shownShort : Mean.PARAMS.shown }), meaning: !!qv })
}))
// the first visit's wall of words (server/wall.js). { have } -> the next words; { word, have } -> what opens beside that word.
// CLUE: POST for the same reason as search: what people tap or type never lands in a URL or a log. It is not stored until they press "See who's here".
// CLUE: it is built from bootstrap(), so blocks, age groups and private communities hold. Words of people who switched discovery off, or who have
//       a strike that still counts, are left out: this is the first thing a stranger sees.
const wallVecs = new Map() // canon word -> vector, for board names and the like that are nobody's listed interest. In memory only
app.post('/api/wall', auth(async (req, res, me) => {
  if (limited(req, 'wall:' + me.id, 200, 600e3)) return fail(res, 429, 'That\u2019s a lot at once. Try again in a few minutes.')
  const have = (Array.isArray(req.body.have) ? req.body.have : []).slice(0, 800).map(x => clip(x, Wall.LONGEST)), word = clip(req.body.word, Wall.LONGEST)
  const b = bootstrap(me), struck = new Set(q('SELECT DISTINCT user_id u FROM strikes WHERE removed=0 AND created_at>?', now() - Safety.STRIKE_DAYS * 86400e3).map(r => r.u))
  const ok = new Set(q('SELECT id, settings FROM users WHERE banned=0').filter(u => u.id !== me.id && !struck.has(u.id) && settingsOf(u).discoverable).map(u => u.id)), name = Object.fromEntries(b.people.map(p => [p.id, p.name]))
  const by = Object.fromEntries(q('SELECT id, creator FROM communities').map(c => [c.id, c.creator]))
  const words = Wall.gather([...b.people.flatMap(p => p.interests.map(text => ({ user: p.id, text }))), ...b.shelves.map(s => ({ user: s.owner, text: s.name })), ...profiles.allOn(name),
    ...b.groups.filter(g => g.visibility === 'public').map(g => ({ user: by[g.id], text: g.topic }))].filter(r => ok.has(r.user)))
  let tapped = null
  const vec = c => c === Rec.canon(word) && tapped || mvec.get('i:' + c)?.vec || wallVecs.get(c)
  if (mReady && embedder) {
    const need = words.filter(w => !vec(w.c)).slice(0, 64), ask = word && !vec(Rec.canon(word)) && !need.some(w => w.c === Rec.canon(word)) ? word : ''
    if (need.length || ask) { // the words still work if the model is slow; what it reads late is there for the next tap
      const job = embedder.embed([...(ask ? [ask] : []), ...need.map(w => w.t)]).then(vs => { if (ask) tapped = vs.shift(); if (wallVecs.size > 4000) wallVecs.clear(); need.forEach((w, i) => wallVecs.set(w.c, vs[i])) }).catch(() => {})
      let tm; await Promise.race([job, new Promise(r => { tm = setTimeout(r, 1500) })]); clearTimeout(tm)
    }
  }
  const meaning = (a, c) => { const x = vec(a), y = vec(c); return x && y ? Mean.cal(Mean.dot(x, y), true, true) : 0 }
  res.json(word ? { words: Wall.beside(word, words, { have, meaning }) } : Wall.next(words, { have, seed: me.id, meaning }))
}))
// "don't match me on this": switch one of your sides off (or back on). Stores only that side's direction, for you.
app.post('/api/me/sides/mute', auth((req, res, me) => {
  const i = Number(req.body.i), on = !!req.body.on, sides = sidesFor(me.id)
  if (!Number.isInteger(i) || !sides[i]) return res.status(400).json({ error: 'side' })
  const c = sides[i].c
  if (on) run('INSERT INTO meaning_mute(user_id, vec, label, t) VALUES(?,?,?,?)', me.id, Mean.toBlob(c), '', now())
  else for (const r of q('SELECT rowid, vec FROM meaning_mute WHERE user_id=?', me.id)) if (Mean.dot(Mean.fromBlob(r.vec), c) >= 0.8) run('DELETE FROM meaning_mute WHERE rowid=?', r.rowid)
  sideCache.delete(me.id); changed([me.id]); res.json({ ok: true })
}))
app.post('/api/recs/feedback', auth((req, res, me) => {
  const id = lc(clip(req.body.id, 24)); if (id === me.id || !canReach(me, id)) return fail(res, 400, 'Cannot do that.')
  const v = req.body.verdict
  if (v === 'less') { run("INSERT INTO rec_feedback VALUES(?,?,'less',?) ON CONFLICT(user_id,other_id) DO UPDATE SET verdict='less', t=excluded.t", me.id, id, now()); learnKey(me.id, 'p:' + id, -3, 'feedback') }
  else if (v === 'more') { run("INSERT INTO rec_feedback VALUES(?,?,'more',?) ON CONFLICT(user_id,other_id) DO UPDATE SET verdict='more', t=excluded.t", me.id, id, now()); if (canLearn(me.id)) { learnKey(me.id, 'p:' + id, 1.5, 'feedback'); learnInterests(me.id, interestsOf(id), 0.5, 'feedback') } }
  else run('DELETE FROM rec_feedback WHERE user_id=? AND other_id=?', me.id, id)
  changed([me.id]); res.json({ ok: true })
}))
app.delete('/api/me/recs', auth((req, res, me) => { run('DELETE FROM affinity WHERE user_id=?', me.id); run('DELETE FROM rec_feedback WHERE user_id=?', me.id); run('DELETE FROM feed_acts WHERE user_id=?', me.id); run('DELETE FROM interest_feedback WHERE user_id=?', me.id); run("UPDATE users SET signals='{}' WHERE id=?", me.id); changed([me.id]); res.json({ ok: true }) }))
app.post('/api/me/onboarded', auth((req, res, me) => { run('UPDATE users SET onboarded=1 WHERE id=?', me.id); res.json({ ok: true }) }))
app.delete('/api/met/:id', auth((req, res, me) => { run('UPDATE met SET hidden=1 WHERE user_id=? AND other_id=?', me.id, lc(req.params.id)); changed([me.id]); res.json({ ok: true }) }))
app.patch('/api/me/settings', auth((req, res, me) => {
  const s = settingsOf(me)
  for (const k of Object.keys(DEFAULT_SETTINGS)) if (typeof req.body[k] === 'boolean') s[k] = req.body[k]
  run('UPDATE users SET settings=? WHERE id=?', JSON.stringify(s), me.id)
  if (!s.discoverable) for (const cid of byUser.get(me.id) || []) { const c = conns.get(cid); if (c?.live) { c.live = false; hangup(c); clearOutgoing(c); declineAll(c, 'declined'); send(c, { type: 'not-live' }) } }
  places.recheck(me.id); broadcastPresence(); res.json({ ok: true })
}))
// ---------- v20: every uploaded image is cleaned (location data removed) and checked BEFORE the route stores it. server/imagecheck.js ----------
const UPLOADS = { '/api/places': [['media', 5 << 20, 'photo']], '/api/keep': [['media', 5 << 20, 'photo']], '/api/me/appearance': [['avatar', 5 << 20, 'profile photo'], ['banner', 8 << 20, 'banner']], '/api/posts': [['media', 25 << 20, 'photo']], '/api/rooms': [['cover', 5 << 20, 'cover']] }
app.use(async (req, res, next) => {
  if (req.method !== 'POST' && req.method !== 'PATCH') return next()
  const key = /^\/api\/rooms(\/[^/]+)?$/.test(req.path) ? '/api/rooms' : /^\/api\/places\/[^/]+\/things\/?$/i.test(req.path) ? '/api/places' : req.path, fields = UPLOADS[key]
  if (!fields || !req.body) return next()
  const me = userFromHeaders(req.headers); if (!me) return next() // the route itself refuses signed-out requests
  for (const [field, max, what] of fields) {
    const v = req.body[field]; if (!v || typeof v !== 'string') continue
    if (v.startsWith('data:video/')) { if (!ImageCheck.VIDEO_UPLOADS) return fail(res, 400, 'Video uploads are off for now, because videos can\u2019t yet be checked for safety. Photos work.'); continue }
    if (limited(req, 'upload:' + me.id, 60, 3600e3)) return fail(res, 429, 'That\u2019s a lot of uploads in an hour. Try again later.')
    const r = await ImageCheck.clean(v, max, what)
    if (r.error) { if (r.code === 'nudity') uploadRefused(me, what, r.nsfw); return fail(res, r.code === 'unavailable' ? 503 : 400, r.error) }
    req.body[field] = r.dataUrl
    if (r.review) res.on('finish', () => { if (res.statusCode < 300) uploadReview(me, key, req.params?.id || req.path.split('/')[3], what, r.nsfw) })
  }
  next()
})
// unsure: stored, and a moderator is asked to look. Refused: never stored; 3 in a day -> a moderator looks at the account.
function uploadReview(me, key, roomId, what, nsfw) {
  const [type, id] = key === '/api/places' ? ['place-item', one("SELECT id FROM place_items WHERE user_id=? AND kind='photo' ORDER BY rowid DESC LIMIT 1", me.id)?.id] : key === '/api/keep' ? ['shelf', one('SELECT s.id FROM shelf_items i JOIN shelves s ON s.id=i.shelf_id WHERE s.owner=? ORDER BY i.rowid DESC LIMIT 1', me.id)?.id] : key === '/api/posts' ? ['post', one('SELECT id FROM posts WHERE author=? ORDER BY rowid DESC LIMIT 1', me.id)?.id] : key === '/api/rooms' ? ['room', roomId || one('SELECT id FROM rooms WHERE host=? ORDER BY created_at DESC LIMIT 1', me.id)?.id] : ['person', me.id]
  if (!id) return
  run('INSERT INTO reports(reporter,target_type,target_id,reason,details,created_at,snapshot,severity,evidence) VALUES(NULL,?,?,?,?,?,?,?,?)', type, id, 'sexual', `Automatic: the image check wasn\u2019t sure about a new ${what} (score ${nsfw.toFixed(2)}). It is visible; please look.`, now(), JSON.stringify(snapshotOf(type, id)), 2, '{}')
  modlog('system', 'image held for review', type + ':' + id, what + ' ' + nsfw.toFixed(2))
}
function uploadRefused(me, what, nsfw) {
  run('INSERT INTO video_flags(user_id, dir, created_at) VALUES(?,?,?)', me.id, 'upload', now())
  modlog('system', 'upload refused', 'person:' + me.id, what + ' ' + nsfw.toFixed(2) + ' (image not stored)')
  const n = one("SELECT COUNT(*) n FROM video_flags WHERE user_id=? AND dir='upload' AND created_at>?", me.id, now() - 864e5).n
  if (n >= 3 && !one("SELECT 1 x FROM reports WHERE target_type='person' AND target_id=? AND reporter IS NULL AND status='open' AND details LIKE 'Automatic: % uploads refused%'", me.id))
    run('INSERT INTO reports(reporter,target_type,target_id,reason,details,created_at,snapshot,severity,evidence) VALUES(NULL,?,?,?,?,?,?,?,?)', 'person', me.id, 'sexual', `Automatic: ${n} uploads refused by the image check in a day for possible nudity. The images were not stored.`, now(), JSON.stringify(snapshotOf('person', me.id)), 3, '{}')
}

app.patch('/api/me/appearance', auth((req, res, me) => {
  const b = req.body || {}
  let avatar = me.avatar, banner = me.banner, style = J(me.banner_style, {}) || {}, acc = me.profile_accent
  if (b.clearAvatar) { rmFile(avatar); avatar = '' }
  if (b.avatar) { const f = saveImage(b.avatar, 5 * 1024 * 1024); if (!f) return fail(res, 400, 'Avatar must be a PNG, JPEG, GIF or WebP under 5 MB.'); rmFile(avatar); avatar = f }
  if (b.clearBanner) { rmFile(banner); banner = '' }
  if (b.banner) { const f = saveImage(b.banner, 8 * 1024 * 1024); if (!f) return fail(res, 400, 'Banner must be a PNG, JPEG, GIF or WebP under 8 MB.'); rmFile(banner); banner = f }
  if (b.bannerStyle && typeof b.bannerStyle === 'object') {
    const t = ['none', 'color', 'gradient'].includes(b.bannerStyle.type) ? b.bannerStyle.type : 'none'
    style = { type: t, a: hex(b.bannerStyle.a) || '#2a2530', b: hex(b.bannerStyle.b) || '#161517', angle: Math.max(0, Math.min(360, Math.floor(Number(b.bannerStyle.angle) || 135))) }
  }
  if ('profileAccent' in b) acc = b.profileAccent === '' ? '' : (hex(b.profileAccent) || acc)
  run('UPDATE users SET avatar=?, banner=?, banner_style=?, profile_accent=? WHERE id=?', avatar, banner, JSON.stringify(style), acc, me.id)
  changed(allUsers()); res.json({ ok: true })
}))
// hello clip: a few silent seconds of you, for people who come by when you're not here. Adults only, like everything with a camera.
// Checking every still takes a while, so the page gets its answer at once and the clip appears when it has passed. Nobody sees it before.
const helloBusy = new Map() // user id -> the clip being checked; taking yours down in the meantime cancels it
app.post('/api/me/hello', auth(async (req, res, me) => {
  if (Age.bandOf(me) !== 'adult') return fail(res, 403, 'Hello clips are for adults only.')
  if (helloBusy.has(me.id)) return fail(res, 429, 'Your last clip is still being checked.')
  if (limited(req, 'hello:' + me.id, 10, 3600e3)) return fail(res, 429, 'That\u2019s a lot of clips in an hour. Try again later.')
  const name = rid(9); helloBusy.set(me.id, name)
  const s = await ImageCheck.helloStills(req.body?.frames)
  if (s.error) { helloBusy.delete(me.id); return fail(res, 400, s.error) }
  res.json({ ok: true, checking: true })
  const no = why => notify(me.id, 'moderation', 'Your hello clip isn\u2019t up', why, '')
  try {
    const r = await ImageCheck.hello(s.stills), was = userRow(me.id)
    if (r.code === 'nudity' && was) uploadRefused(me, 'hello clip', r.nsfw) // counts even if it was cancelled
    if (!was || helloBusy.get(me.id) !== name) return // the account is gone, or they changed their mind
    if (r.error) return no(r.code === 'nudity' ? r.error : 'It couldn\u2019t be checked just now. Please record it again later.')
    if (Age.bandOf(was) !== 'adult') return
    const put = (ext, buf) => fs.writeFileSync(path.join(DATA_DIR, 'uploads', name + ext), buf); put('.webp', r.loop); put('.jpg', r.poster)
    run('UPDATE users SET hello=?, hello_at=? WHERE id=?', name, now(), me.id); rmHello(was)
    if (r.review) uploadReview(me, '/api/me/hello', '', 'hello clip', r.nsfw)
  } catch (e) { console.error('hello clip:', e); no('Something went wrong on our side. Please record it again.') }
  finally { if (helloBusy.get(me.id) === name) helloBusy.delete(me.id); changed(allUsers()) }
}))
app.delete('/api/me/hello', auth((req, res, me) => { helloBusy.delete(me.id); rmHello(me); run("UPDATE users SET hello='', hello_at=0 WHERE id=?", me.id); changed(allUsers()); res.json({ ok: true }) }))
app.patch('/api/me/accent', auth((req, res, me) => {
  if (!/^#[0-9a-f]{6}$/i.test(String(req.body.accent || ''))) return fail(res, 400, 'Invalid colour.')
  run('UPDATE users SET accent=? WHERE id=?', req.body.accent, me.id); res.json({ ok: true })
}))
app.put('/api/me/signals', auth((req, res, me) => {
  const out = {}; const src = req.body.signals && typeof req.body.signals === 'object' ? req.body.signals : {}
  for (const [k, v] of Object.entries(src).slice(0, 200)) if (Number.isFinite(v)) out[clip(k, 30)] = Math.max(0, Math.min(1000, v))
  run('UPDATE users SET signals=? WHERE id=?', JSON.stringify(out), me.id); res.json({ ok: true })
}))
app.post('/api/me/password', auth((req, res, me) => {
  if (!pwOk(me, req.body.oldPassword || '')) return fail(res, 403, 'Current password is wrong.')
  const pw = String(req.body.newPassword || ''); if (pw.length < 8 || pw.length > 72) return fail(res, 400, 'New password must be 8-72 characters.')
  const salt = crypto.randomBytes(16).toString('hex')
  run('UPDATE users SET salt=?, hash=? WHERE id=?', salt, hashPw(pw, salt), me.id)
  const keep = cookieOf(req.headers, 'kid'); run('DELETE FROM sessions WHERE user_id=? AND token<>?', me.id, keep); res.json({ ok: true })
}))
app.delete('/api/me', auth((req, res, me) => {
  if (!pwOk(me, req.body.password || '')) return fail(res, 403, 'Password is wrong.')
  for (const p of q("SELECT media FROM posts WHERE author=? AND media<>''", me.id)) fs.rmSync(path.join(DATA_DIR, 'uploads', p.media), { force: true })
  for (const t of q("SELECT media FROM things WHERE owner=? AND media<>''", me.id)) rmFile(t.media)
  for (const f of places.filesOf('user', me.id)) rmFile(f)
  rmFile(me.avatar); rmFile(me.banner); rmHello(me)
  for (const cid of [...(byUser.get(me.id) || [])]) conns.get(cid)?.ws.close()
  run('DELETE FROM users WHERE id=?', me.id)
  res.setHeader('Set-Cookie', 'kid=; HttpOnly; Path=/; Max-Age=0'); changed(allUsers()); res.json({ ok: true })
}))

app.post('/api/follow', auth((req, res, me) => {
  if (limited(req, 'follow:' + me.id, 120, 3600e3)) return fail(res, 429, 'You\u2019ve followed a lot of people in the last hour. Try again later.')
  const id = lc(clip(req.body.id, 24)); if (id === me.id || !canReach(me, id) || blockedSet(me.id).has(id)) return fail(res, 400, 'Cannot follow that account.')
  if (req.body.on) { const r = run('INSERT OR IGNORE INTO follows VALUES(?,?)', me.id, id); if (r.changes) { notify(id, 'follow', me.name + ' followed you', '', me.id, me.id); learnAbout(me.id, id, 1.5, 0.4, null, 'follow') } }
  else if (run('DELETE FROM follows WHERE follower=? AND followee=?', me.id, id).changes) learnAbout(me.id, id, -1, 0, null, 'follow')
  res.json({ ok: true })
}))
app.post('/api/blocks', auth((req, res, me) => {
  const id = lc(clip(req.body.id, 24)); if (id === me.id || !one('SELECT 1 x FROM users WHERE id=?', id)) return fail(res, 400, 'Cannot block that account.')
  if (req.body.on) {
    run('INSERT OR IGNORE INTO blocks VALUES(?,?)', me.id, id); learnAbout(me.id, id, -6, -0.3, null, 'block'); profiles.apart(me.id, id); ownPages.space.apart(me.id, id)
    run('DELETE FROM follows WHERE (follower=? AND followee=?) OR (follower=? AND followee=?)', me.id, id, id, me.id)
    run('DELETE FROM conv_requests WHERE (from_user=? AND to_user=?) OR (from_user=? AND to_user=?)', me.id, id, id, me.id)
    for (const cid of byUser.get(me.id) || []) { const c = conns.get(cid); if (c?.partner && conns.get(c.partner)?.user.id === id) hangup(c, 'blocked') }
  } else run('DELETE FROM blocks WHERE blocker=? AND blocked=?', me.id, id)
  places.recheck(me.id); places.recheck(id); broadcastPresence(); changed([me.id, id]); res.json({ ok: true })
}))
app.post('/api/reports', auth((req, res, me) => {
  if (limited(req, 'report:' + me.id, 20, 3600e3)) return fail(res, 429, 'You\u2019ve sent a lot of reports in the last hour. A moderator will look at them.')
  const type = clip(req.body.type, 40), reason = clip(req.body.reason, 80); if (!type || !reason) return fail(res, 400, 'Choose what you are reporting and why.')
  const tid = clip(req.body.id, 80), person = type === 'person' || type === 'user', sev = Safety.severityOf(reason)
  if (person) learnAbout(me.id, lc(tid), -4, -0.3, null, 'report')
  // evidence: the reporter's OWN view (last frame of the other person's video + recent call chat). Never public, admins only.
  const ev = {}, f = String(req.body.frame || '')
  if (person && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(f) && f.length < 700e3) { const file = 'ev-' + rid(12) + '.jpg'; fs.writeFileSync(path.join(DATA_DIR, 'evidence', file), Buffer.from(f.split(',')[1], 'base64')); ev.frame = file }
  if (Array.isArray(req.body.chat)) ev.chat = req.body.chat.slice(-20).map(x => [clip(x && x[0], 40), clip(x && x[1], 500)])
  if (req.body.inCall) ev.inCall = true
  const r = run('INSERT INTO reports(reporter,target_type,target_id,reason,details,created_at,snapshot,severity,evidence) VALUES(?,?,?,?,?,?,?,?,?)', me.id, type, tid, reason, clip(req.body.details, 1500), now(), JSON.stringify(snapshotOf(type, tid)), sev, JSON.stringify(ev))
  if (person && one('SELECT 1 x FROM users WHERE id=?', lc(tid))) {
    // instant safety: reporting someone blocks them for you and ends any call with them; you're never matched again
    const id = lc(tid)
    if (id !== me.id) { run('INSERT OR IGNORE INTO blocks VALUES(?,?)', me.id, id); profiles.apart(me.id, id); ownPages.space.apart(me.id, id); run('DELETE FROM follows WHERE (follower=? AND followee=?) OR (follower=? AND followee=?)', me.id, id, id, me.id)
      for (const cid of byUser.get(me.id) || []) { const c = conns.get(cid); if (c?.partner && conns.get(c.partner)?.user.id === id) hangup(c, 'blocked') } }
    // several different people reporting the same person within a day: a break from random video until a moderator looks (never an automatic ban)
    const distinct = one("SELECT COUNT(DISTINCT reporter) n FROM reports WHERE target_type IN ('person','user') AND target_id=? AND status='open' AND created_at>?", tid, now() - 86400e3).n
    if (distinct >= 3 || sev >= 4) coolDown(id, 86400e3, 'system', distinct >= 3 ? distinct + ' people reported this account today' : 'child-safety report')
    places.recheck(me.id); places.recheck(id); broadcastPresence(); changed([me.id, id])
  }
  res.json({ ok: true, id: Number(r.lastInsertRowid), blocked: person })
}))
function coolDown(uid, ms, by, why) {
  const u = one('SELECT cooldown_until FROM users WHERE id=?', uid); if (!u) return
  const until = Math.max(u.cooldown_until || 0, now() + ms); run('UPDATE users SET cooldown_until=? WHERE id=?', until, uid)
  for (const cid of byUser.get(uid) || []) { const c = conns.get(cid); if (c && randomQ.delete(c.id)) send(c, { type: 'random-denied', reason: 'cooldown' }); if (c?.random && c.partner) hangup(c, 'leave') }
  modlog(by, 'cooldown', uid, why + ' (until ' + new Date(until).toISOString() + ')')
}
// ---------- v20: public config, call relay, email, password reset ----------
app.get('/api/config', (req, res) => res.json({ turnstileSiteKey: Safety.CONFIG.turnstileSite, adultsOnly: Safety.CONFIG.adultsOnly, liveEnabled: LIVE, signupsOpen: Safety.CONFIG.signupsOpen, requireEmail: Safety.CONFIG.requireEmail, operator: Safety.CONFIG.operator, videoUploads: ImageCheck.VIDEO_UPLOADS, reasons: Object.entries(Safety.REASONS).map(([k, v]) => ({ k, label: v.label })) }))
app.get('/api/ice', auth(async (req, res, me) => { res.setHeader('Cache-Control', 'no-store'); res.json(await Safety.iceServers()) }))
async function sendVerify(uid, email) {
  const t = crypto.randomBytes(24).toString('base64url')
  run("DELETE FROM tokens WHERE user_id=? AND kind='verify'", uid)
  run('INSERT INTO tokens(hash,user_id,kind,email,expires_at) VALUES(?,?,?,?,?)', Safety.tokenHash(t), uid, 'verify', email, now() + 24 * 3600e3)
  const link = (Safety.CONFIG.baseUrl || '') + '/api/verify?t=' + t
  await Safety.sendMail(email, 'Confirm your email for hellosame', `Hi! Tap this link to confirm your email for hellosame:\n\n${link}\n\nIt works for 24 hours. If you didn't sign up, ignore this email.`)
  return link
}
app.post('/api/me/email', auth(async (req, res, me) => {
  if (limited(req, 'email:' + me.id, 5, 3600e3)) return fail(res, 429, 'Too many emails in the last hour. Try again later.')
  const email = String(req.body.email || me.email || '').trim().toLowerCase(); if (!Safety.validEmail(email)) return fail(res, 400, 'That email address doesn\u2019t look right.')
  if (one('SELECT 1 x FROM users WHERE email=? AND email_verified=1 AND id<>?', email, me.id)) return fail(res, 409, 'That email is already used by another account.')
  if (email !== me.email) run('UPDATE users SET email=?, email_verified=0 WHERE id=?', email, me.id)
  try { await sendVerify(me.id, email) } catch (e) { return fail(res, 502, e.message) }
  changed([me.id]); res.json({ ok: true })
}))
app.get('/api/verify', (req, res) => {
  const t = one("SELECT * FROM tokens WHERE hash=? AND kind='verify'", Safety.tokenHash(String(req.query.t || '')))
  if (!t || t.expires_at < now()) return res.redirect('/?verified=expired')
  run("DELETE FROM tokens WHERE user_id=? AND kind='verify'", t.user_id)
  if (one('SELECT 1 x FROM users WHERE email=? AND email_verified=1 AND id<>?', t.email, t.user_id)) return res.redirect('/?verified=taken')
  run('UPDATE users SET email=?, email_verified=1 WHERE id=?', t.email, t.user_id); changed([t.user_id]); res.redirect('/?verified=1')
})
app.post('/api/password/forgot', botCheck, async (req, res) => {
  if (limited(req, 'forgot', 10, 3600e3)) return fail(res, 429, 'Too many attempts. Try again later.')
  const k = String(req.body.who || '').trim().toLowerCase()
  const u = one('SELECT id, email FROM users WHERE (email=? OR id=?) AND email_verified=1 AND banned=0', k, k)
  if (u) {
    const t = crypto.randomBytes(24).toString('base64url'); run("DELETE FROM tokens WHERE user_id=? AND kind='reset'", u.id)
    run('INSERT INTO tokens(hash,user_id,kind,email,expires_at) VALUES(?,?,?,?,?)', Safety.tokenHash(t), u.id, 'reset', u.email, now() + 3600e3)
    try { await Safety.sendMail(u.email, 'Reset your hellosame password', `Someone asked to reset the password for @${u.id}. If it was you, open this link (it works for 1 hour):\n\n${Safety.CONFIG.baseUrl || ''}/?reset=${t}\n\nIf it wasn't you, ignore this email: your password hasn't changed.`) } catch (e) { console.error('reset mail', e.message) }
  }
  res.json({ ok: true }) // same answer either way: nobody can use this to find out who has an account
})
app.post('/api/password/reset', (req, res) => {
  if (limited(req, 'reset', 20, 3600e3)) return fail(res, 429, 'Too many attempts. Try again later.')
  const t = one("SELECT * FROM tokens WHERE hash=? AND kind='reset'", Safety.tokenHash(String(req.body.token || '')))
  if (!t || t.expires_at < now()) return fail(res, 400, 'This reset link has expired. Ask for a new one.')
  const pw = String(req.body.password || ''); if (pw.length < 8 || pw.length > 72) return fail(res, 400, 'Password must be 8-72 characters.')
  const salt = crypto.randomBytes(16).toString('hex'); run('UPDATE users SET salt=?, hash=? WHERE id=?', salt, hashPw(pw, salt), t.user_id)
  run("DELETE FROM tokens WHERE user_id=? AND kind='reset'", t.user_id); run('DELETE FROM sessions WHERE user_id=?', t.user_id) // signed out everywhere
  res.json({ ok: true })
})
// ---------- v20: retention (what the Privacy page promises). Runs at start and every 6 hours. ----------
// evidence stills + call chat: 90 days after the report is closed (appeal window); child-safety reports: 1 year (possible police request).
// camera flags: 30 days. network hashes: 1 year after last seen. IP bans: 30 days (device bans stay). audit log: 2 years. expired links: removed.
const RETAIN = { evidence: 90 * 864e5, evidenceSevere: 365 * 864e5, flags: 30 * 864e5, net: 365 * 864e5, ipBan: 30 * 864e5, log: 730 * 864e5 }
function purgeOld(at = now()) {
  const out = { evidence: 0, flags: 0, net: 0, bans: 0, log: 0, tokens: 0 }, evDir = path.join(DATA_DIR, 'evidence')
  for (const r of q("SELECT id, severity, evidence, resolved_at FROM reports WHERE evidence NOT IN ('', '{}') AND status IN ('resolved','dismissed') AND resolved_at IS NOT NULL")) {
    if (at - r.resolved_at < ((r.severity || 1) >= 4 ? RETAIN.evidenceSevere : RETAIN.evidence)) continue
    const e = J(r.evidence, {}) || {}; if (e.frame && /^ev-[A-Za-z0-9_-]+\.jpg$/.test(e.frame)) fs.rmSync(path.join(evDir, e.frame), { force: true })
    run("UPDATE reports SET evidence='{}' WHERE id=?", r.id); out.evidence++
  }
  const kept = new Set(q("SELECT evidence FROM reports WHERE evidence NOT IN ('', '{}')").map(r => (J(r.evidence, {}) || {}).frame).filter(Boolean))
  for (const f of fs.existsSync(evDir) ? fs.readdirSync(evDir) : []) if (!kept.has(f) && at - fs.statSync(path.join(evDir, f)).mtimeMs > 864e5) { fs.rmSync(path.join(evDir, f), { force: true }); out.evidence++ } // orphans (report never saved / account deleted)
  out.flags = run('DELETE FROM video_flags WHERE created_at<?', at - RETAIN.flags).changes
  out.net = run('DELETE FROM user_net WHERE last_seen<?', at - RETAIN.net).changes
  out.bans = run("DELETE FROM net_bans WHERE kind='ip' AND created_at<?", at - RETAIN.ipBan).changes
  out.log = run('DELETE FROM mod_log WHERE created_at<?', at - RETAIN.log).changes
  out.tokens = run('DELETE FROM tokens WHERE expires_at<?', at).changes
  return out
}
setTimeout(() => { try { purgeOld() } catch (e) { console.error('purge', e) } }, 5000).unref()
setInterval(() => { try { purgeOld() } catch (e) { console.error('purge', e) } }, 6 * 3600e3).unref()
if (Safety.CONFIG.mailDev) app.post('/api/dev/purge', (req, res) => res.json(purgeOld(Number(req.body.at) || now()))) // development only: run retention as if it were a later date (tests)
if (Safety.CONFIG.mailDev) app.get('/api/dev/mail', (req, res) => res.json(Safety.outbox.slice(-10))) // development only: read the emails that would have been sent
// ---------- v20: camera safety flags (a flag from the person's own device, never a picture) ----------
app.post('/api/safety/flag', auth((req, res, me) => {
  if (limited(req, 'flag:' + me.id, 60, 600e3)) return res.json({ ok: true })
  const dir = req.body.dir === 'in' ? 'in' : 'out'
  if (dir === 'out') {
    run('INSERT INTO video_flags(user_id,dir,created_at) VALUES(?,?,?)', me.id, 'out', now())
    const n = one("SELECT COUNT(*) n FROM video_flags WHERE user_id=? AND dir='out' AND created_at>?", me.id, now() - Safety.FLAG_WINDOW).n
    if (n >= Safety.FLAG_LIMIT) {
      coolDown(me.id, 86400e3, 'system', 'camera paused ' + n + ' times in 10 minutes')
      if (!one("SELECT 1 x FROM reports WHERE target_type='person' AND target_id=? AND reporter IS NULL AND status='open'", me.id))
        run('INSERT INTO reports(reporter,target_type,target_id,reason,details,created_at,snapshot,severity,evidence) VALUES(NULL,?,?,?,?,?,?,?,?)', 'person', me.id, 'sexual', 'Automatic: their own device paused their camera ' + n + ' times in 10 minutes for possible nudity. No images were sent.', now(), JSON.stringify(snapshotOf('person', me.id)), 3, '{}')
      notify(me.id, 'moderation', 'You\u2019re taking a 24-hour break from random video', 'Your camera was paused several times for possible nudity. A moderator will check. If it was a mistake, it will be cleared.', '')
      changed([me.id]); return res.json({ ok: true, cooldown: true })
    }
    return res.json({ ok: true })
  }
  // what someone SAW: only counts when several different people see it from the same person
  const other = lc(clip(req.body.partner, 24)); if (!other || other === me.id) return res.json({ ok: true })
  run('INSERT INTO video_flags(user_id,dir,created_at) VALUES(?,?,?)', other, 'in:' + me.id, now())
  const viewers = one("SELECT COUNT(DISTINCT dir) n FROM video_flags WHERE user_id=? AND dir LIKE 'in:%' AND created_at>?", other, now() - 86400e3).n
  if (viewers >= 2) coolDown(other, 86400e3, 'system', viewers + ' people\u2019s devices blurred this person\u2019s video today')
  res.json({ ok: true })
}))
// ---------- v20: strikes, appeals, evidence, audit log ----------
function strike(uid, reason, note, severe, by, reportId) {
  const n = activeStrikes(uid) + 1, step = Safety.ladder(n, severe)
  const r = run('INSERT INTO strikes(user_id,reason,note,severe,action,report_id,by,created_at) VALUES(?,?,?,?,?,?,?,?)', uid, reason, clip(note, 500), severe ? 1 : 0, step.action, reportId || null, by, now())
  if (step.cooldownMs) coolDown(uid, step.cooldownMs, by, 'strike ' + n)
  if (step.action === 'ban') banUser(uid, by)
  else notify(uid, 'moderation', step.label + ': ' + (Safety.REASONS[reason]?.label || reason), (note ? note + ' ' : '') + 'You can appeal this from Settings > Account.', '')
  modlog(by, 'strike', uid, step.label + ' / ' + reason + (note ? ' / ' + note : '')); changed([uid])
  return { id: Number(r.lastInsertRowid), ...step, n }
}
function banUser(uid, by) {
  run('UPDATE users SET banned=1 WHERE id=?', uid); run('DELETE FROM sessions WHERE user_id=?', uid)
  for (const n of q('SELECT kind, hash FROM user_net WHERE user_id=?', uid)) run('INSERT OR IGNORE INTO net_bans(kind,hash,user_id,created_at) VALUES(?,?,?,?)', n.kind, n.hash, uid, now())
  for (const r of q('SELECT id FROM rooms WHERE host=?', uid)) closeRoom(r.id)
  for (const cid of [...(byUser.get(uid) || [])]) conns.get(cid)?.ws.close()
  closeReports('person', uid, 'account banned', by); for (const p of q('SELECT id FROM posts WHERE author=?', uid)) closeReports('post', p.id, 'author banned', by)
  modlog(by, 'ban', uid); broadcastPresence(); changed(allUsers())
}
app.post('/api/admin/users/:id/strike', auth((req, res, me) => {
  if (!isAdmin(me)) return fail(res, 403, 'Not allowed.')
  const u = one('SELECT id FROM users WHERE id=?', lc(req.params.id)); if (!u) return fail(res, 404, 'Account not found.')
  if (ADMINS.includes(u.id)) return fail(res, 400, 'Admins cannot be given strikes here.')
  const reason = Safety.REASONS[req.body.reason] ? req.body.reason : 'other'
  const out = strike(u.id, reason, clip(req.body.note, 500), !!req.body.severe, me.id, Number(req.body.reportId) || null)
  if (req.body.reportId) run("UPDATE reports SET status='resolved', action=?, resolved_by=?, resolved_at=? WHERE id=?", out.label, me.id, now(), Number(req.body.reportId))
  res.json({ ok: true, ...out })
}))
app.post('/api/admin/users/:id/cooldown', auth((req, res, me) => {
  if (!isAdmin(me)) return fail(res, 403, 'Not allowed.')
  const u = one('SELECT id FROM users WHERE id=?', lc(req.params.id)); if (!u) return fail(res, 404, 'Account not found.')
  if (req.body.clear) { run('UPDATE users SET cooldown_until=0 WHERE id=?', u.id); modlog(me.id, 'cooldown cleared', u.id); changed([u.id]); return res.json({ ok: true }) }
  coolDown(u.id, Math.min(30, Math.max(1, Number(req.body.days) || 1)) * 86400e3, me.id, clip(req.body.note, 200) || 'moderator'); changed([u.id]); res.json({ ok: true })
}))
app.get('/api/admin/users/:id/history', auth((req, res, me) => {
  if (!isAdmin(me)) return fail(res, 403, 'Not allowed.')
  const id = lc(req.params.id), u = one('SELECT id, name, created_at, email_verified, cooldown_until, banned FROM users WHERE id=?', id); if (!u) return fail(res, 404, 'Account not found.')
  res.json({ user: { ...u, created: rel(u.created_at), cooldownUntil: u.cooldown_until }, strikes: q('SELECT * FROM strikes WHERE user_id=? ORDER BY id DESC', id),
    reportsAgainst: q("SELECT id, reason, status, action, created_at FROM reports WHERE target_type IN ('person','user') AND target_id=? ORDER BY id DESC LIMIT 50", id),
    flags: one("SELECT SUM(dir='out') own, SUM(dir LIKE 'in:%') seen FROM video_flags WHERE user_id=? AND created_at>?", id, now() - 30 * 86400e3),
    // accounts on the same device or network (ban evasion check). Hashes only, never addresses.
    linked: q("SELECT DISTINCT n2.user_id id, n2.kind FROM user_net n1 JOIN user_net n2 ON n1.kind=n2.kind AND n1.hash=n2.hash AND n2.user_id<>n1.user_id WHERE n1.user_id=? LIMIT 20", id),
    log: q('SELECT * FROM mod_log WHERE target=? ORDER BY id DESC LIMIT 50', id) })
}))
app.get('/api/admin/evidence/:file', auth((req, res, me) => {
  if (!isAdmin(me)) return fail(res, 403, 'Not allowed.')
  const f = String(req.params.file); if (!/^ev-[A-Za-z0-9_-]+\.jpg$/.test(f)) return fail(res, 404, 'Not found.')
  modlog(me.id, 'viewed evidence', f); res.setHeader('Cache-Control', 'no-store'); res.sendFile(path.join(DATA_DIR, 'evidence', f), e => { if (e && !res.headersSent) fail(res, 404, 'Not found.') })
}))
app.get('/api/admin/log', auth((req, res, me) => { if (!isAdmin(me)) return fail(res, 403, 'Not allowed.'); res.json({ log: q('SELECT * FROM mod_log ORDER BY id DESC LIMIT 200') }) }))
app.post('/api/appeals', auth((req, res, me) => {
  if (limited(req, 'appeal:' + me.id, 5, 86400e3)) return fail(res, 429, 'You\u2019ve sent several appeals today. A moderator will reply.')
  const s = one('SELECT * FROM strikes WHERE id=? AND user_id=? AND removed=0', Number(req.body.strikeId), me.id); if (!s) return fail(res, 404, 'Nothing to appeal.')
  if (one("SELECT 1 x FROM appeals WHERE strike_id=? AND status='open'", s.id)) return fail(res, 409, 'You already appealed this. A moderator will reply.')
  const text = clip(req.body.text, 1500); if (!text) return fail(res, 400, 'Say why you think this was a mistake.')
  run('INSERT INTO appeals(user_id,strike_id,text,created_at) VALUES(?,?,?,?)', me.id, s.id, text, now()); res.json({ ok: true })
}))
app.get('/api/admin/appeals', auth((req, res, me) => { if (!isAdmin(me)) return fail(res, 403, 'Not allowed.'); res.json({ appeals: q("SELECT a.*, s.reason, s.action, s.note FROM appeals a LEFT JOIN strikes s ON s.id=a.strike_id WHERE a.status='open' ORDER BY a.id") }) }))
app.post('/api/admin/appeals/:id', auth((req, res, me) => {
  if (!isAdmin(me)) return fail(res, 403, 'Not allowed.')
  const a = one("SELECT * FROM appeals WHERE id=? AND status='open'", Number(req.params.id)); if (!a) return fail(res, 404, 'Appeal not found.')
  const upheld = !req.body.accept, answer = clip(req.body.answer, 1000)
  run('UPDATE appeals SET status=?, answer=?, resolved_at=? WHERE id=?', upheld ? 'upheld' : 'accepted', answer, now(), a.id)
  if (!upheld) { run('UPDATE strikes SET removed=1 WHERE id=?', a.strike_id); if (!activeStrikes(a.user_id)) run('UPDATE users SET cooldown_until=0 WHERE id=?', a.user_id) }
  notify(a.user_id, 'moderation', upheld ? 'Your appeal was looked at: the decision stands' : 'Your appeal was accepted: the strike is removed', answer, '')
  modlog(me.id, upheld ? 'appeal upheld' : 'appeal accepted', a.user_id, answer); changed([a.user_id]); res.json({ ok: true })
}))
// CLUE: a snapshot is kept with each report (names, text, the image file name) so a moderator can still see what was reported
//       after a room closes. Images in snapshots point at files that may since have been deleted (that is fine: removed is removed).
function snapshotOf(type, id) {
  if (type === 'person' || type === 'user') { const u = one('SELECT id,name,bio,avatar,banner,hello FROM users WHERE id=?', lc(id)); return u ? { name: u.name, bio: u.bio, avatar: u.avatar, banner: u.banner, hello: u.hello, page: (ownPages.reported(u.id)?.description || '').slice(0, 1500) } : {} }
  if (type === 'post') { const p = one('SELECT author,title,body,media,kind,link FROM posts WHERE id=?', id); return p ? { author: p.author, title: p.title, body: p.body.slice(0, 600), media: p.media, kind: p.kind, link: p.link } : {} }
  if (type === 'room') { const r = one('SELECT host,name,description,cover FROM rooms WHERE id=?', id); return r ? { host: r.host, name: r.name, description: r.description, cover: r.cover } : {} }
  if (type === 'shelf') { const s = one('SELECT owner,name FROM shelves WHERE id=?', id); return s ? { owner: s.owner, name: s.name, text: shelfText(id) } : {} }
  if (type === 'guest-line' || type === 'playing') { const p = profiles.reported(type, id); return p ? { owner: p.owner, name: p.name, description: p.description.slice(0, 1000) } : {} }
  if (type === 'page') { const p = ownPages.reported(id); return p ? { owner: p.owner, name: p.name, description: p.description.slice(0, 1500) } : {} }
  if (type === 'space-bit') { const m = ownPages.space.reported(id); return m ? { owner: m.owner, name: m.name, description: m.description.slice(0, 1000) } : {} }
  if (type === 'moment') { const m = moments.reported(id); return m ? { owner: m.owner, name: m.name, description: m.description.slice(0, 1000) } : {} }
  if (type.startsWith('place')) { const p = places.reported(type, id); return p ? { owner: p.owner, name: p.name, description: p.description.slice(0, 1000) } : {} }
  if (type === 'event') { const e = one('SELECT host,title,description FROM events WHERE id=?', id); return e ? { host: e.host, title: e.title, description: e.description.slice(0, 600) } : {} }
  return {}
}
const isAdmin = me => ADMINS.includes(me.id)
const upl = f => f ? '/uploads/' + f : ''
function reportView(r) {
  const snap = J(r.snapshot, {}) || {}, nameOf = id => one('SELECT name FROM users WHERE id=?', id)?.name || id
  let target = null, owner = ''
  if (r.target_type === 'person' || r.target_type === 'user') {
    const u = one('SELECT * FROM users WHERE id=?', lc(r.target_id)); owner = u ? u.id : lc(r.target_id)
    target = u ? { kind: 'person', live: true, name: u.name, bio: u.bio, avatarUrl: upl(u.avatar), bannerUrl: upl(u.banner), helloUrl: u.hello ? upl(u.hello + '.webp') : '', banned: !!u.banned, page: ownPages.reported(u.id), pageWas: snap.page || '' } : { kind: 'person', live: false, name: snap.name || r.target_id }
  } else if (r.target_type === 'post') {
    const p = one('SELECT * FROM posts WHERE id=?', r.target_id), s = p || snap; owner = s.author || ''
    target = { kind: 'post', live: !!p, title: s.title || '', body: (s.body || '').slice(0, 600), mediaUrl: p ? upl(p.media) : '', mediaKind: s.kind || '', link: s.link || '' }
  } else if (r.target_type === 'room') {
    const x = one('SELECT * FROM rooms WHERE id=?', r.target_id), s = x || snap; owner = s.host || ''
    target = { kind: 'room', live: !!x, name: s.name || '', description: s.description || '', coverUrl: x && x.cover_kind === 'image' ? upl(x.cover) : '' }
  } else if (r.target_type === 'event') {
    const e = one('SELECT * FROM events WHERE id=?', r.target_id), s = e || snap; owner = s.host || ''
    target = { kind: 'event', live: !!e, name: s.title || '', description: (s.description || '').slice(0, 600) }
  }
  else if (r.target_type === 'shelf') {
    const x = one('SELECT * FROM shelves WHERE id=?', r.target_id); owner = (x || snap).owner || ''
    target = { kind: 'shelf', live: !!x, name: (x || snap).name || '', description: x ? shelfText(x.id) : snap.text || '', images: x ? q("SELECT t.media m FROM shelf_items i JOIN things t ON t.id=i.thing_id WHERE i.shelf_id=? AND t.media<>''", x.id).map(m => upl(m.m)) : [] }
  }
  else if (r.target_type.startsWith('place') || r.target_type === 'guest-line' || r.target_type === 'playing' || r.target_type === 'moment' || r.target_type === 'space-bit' || r.target_type === 'page') { const x = r.target_type === 'space-bit' ? ownPages.space.reported(r.target_id) : r.target_type === 'page' ? ownPages.reported(r.target_id) : r.target_type === 'moment' ? moments.reported(r.target_id) : (r.target_type.startsWith('place') ? places : profiles).reported(r.target_type, r.target_id), s = x || snap; owner = s.owner || ''; target = { kind: 'place', live: !!x, name: s.name || '', description: s.description || '', images: x ? x.images : [] } }
  const o = owner ? one('SELECT id,name,banned FROM users WHERE id=?', owner) : null
  return { id: r.id, type: r.target_type, targetId: r.target_id, reason: r.reason, details: r.details, time: rel(r.created_at), status: r.status, action: r.action,
    reporter: r.reporter ? { id: r.reporter, name: nameOf(r.reporter) } : null, target, owner: o ? { id: o.id, name: o.name, banned: !!o.banned, ageBand: Age.bandOf(one('SELECT dob FROM users WHERE id=?', o.id)) } : null,
    sameTarget: one('SELECT COUNT(*) n FROM reports WHERE target_type=? AND target_id=?', r.target_type, r.target_id).n,
    severity: r.severity || 1, reasonLabel: Safety.REASONS[r.reason]?.label || r.reason, evidence: (() => { const e = J(r.evidence, {}) || {}; return { frameUrl: e.frame ? '/api/admin/evidence/' + e.frame : '', chat: e.chat || [], inCall: !!e.inCall } })(),
    ownerStrikes: owner ? activeStrikes(owner) : 0, automatic: !r.reporter }
}
app.get('/api/admin/reports', auth((req, res, me) => {
  if (!isAdmin(me)) return fail(res, 403, 'Not allowed.')
  const status = ['open', 'resolved', 'dismissed'].includes(req.query.status) ? req.query.status : 'open'
  res.json({ reports: q("SELECT * FROM reports WHERE status=? ORDER BY severity DESC, (evidence<>'{}') DESC, id ASC LIMIT 200", status).map(reportView),
    counts: Object.fromEntries(q('SELECT status, COUNT(*) n FROM reports GROUP BY status').map(r => [r.status, r.n])),
    banned: q('SELECT id, name FROM users WHERE banned=1 ORDER BY name') })
}))
const closeReports = (type, id, action, by) => run("UPDATE reports SET status='resolved', action=?, resolved_by=?, resolved_at=? WHERE target_type=? AND target_id=? AND status='open'", action, by, now(), type, id)
app.post('/api/admin/reports/:id', auth((req, res, me) => {
  if (!isAdmin(me)) return fail(res, 403, 'Not allowed.')
  const st = ['open', 'resolved', 'dismissed'].includes(req.body.status) ? req.body.status : null; if (!st) return fail(res, 400, 'Unknown status.')
  run('UPDATE reports SET status=?, action=?, resolved_by=?, resolved_at=? WHERE id=?', st, st === 'dismissed' ? 'no action' : clip(req.body.action, 60), me.id, st === 'open' ? null : now(), Number(req.params.id))
  res.json({ ok: true })
}))
app.delete('/api/admin/posts/:id', auth((req, res, me) => {
  if (!isAdmin(me)) return fail(res, 403, 'Not allowed.')
  const p = one('SELECT * FROM posts WHERE id=?', req.params.id); if (!p) return fail(res, 404, 'Post not found.')
  rmFile(p.media); run('DELETE FROM posts WHERE id=?', p.id); closeReports('post', p.id, 'post removed', me.id)
  notify(p.author, 'moderation', 'A moderator removed one of your posts', p.title, ''); changed(allUsers()); res.json({ ok: true })
}))
app.delete('/api/admin/shelves/:id', auth((req, res, me) => {
  if (!isAdmin(me)) return fail(res, 403, 'Not allowed.')
  const s = one('SELECT * FROM shelves WHERE id=?', req.params.id); if (!s) return fail(res, 404, 'Shelf not found.')
  dropShelf(s); closeReports('shelf', s.id, 'shelf removed', me.id); modlog(me.id, 'shelf removed', 'person:' + s.owner, s.name)
  notify(s.owner, 'moderation', 'A moderator removed one of your shelves', s.name, ''); changed(allUsers()); res.json({ ok: true })
}))
app.delete('/api/admin/events/:id', auth((req, res, me) => {
  if (!isAdmin(me)) return fail(res, 403, 'Not allowed.')
  const e = one('SELECT * FROM events WHERE id=?', req.params.id); if (!e) return fail(res, 404, 'Event not found.')
  run('DELETE FROM events WHERE id=?', e.id); closeReports('event', e.id, 'event removed', me.id)
  notify(e.host, 'moderation', 'A moderator removed your event', e.title, ''); changed(allUsers()); res.json({ ok: true })
}))
app.post('/api/admin/users/:id/clear-images', auth((req, res, me) => {
  if (!isAdmin(me)) return fail(res, 403, 'Not allowed.')
  const u = one('SELECT * FROM users WHERE id=?', lc(req.params.id)); if (!u) return fail(res, 404, 'Account not found.')
  rmFile(u.avatar); rmFile(u.banner); rmHello(u); run("UPDATE users SET avatar='', banner='', hello='', hello_at=0 WHERE id=?", u.id); closeReports('person', u.id, 'profile images removed', me.id)
  for (const t of q("SELECT id, media FROM things WHERE owner=? AND media<>''", u.id)) { rmFile(t.media); run('DELETE FROM things WHERE id=?', t.id) } // photos on their shelves too
  notify(u.id, 'moderation', 'A moderator removed your profile pictures and hello clip', 'They broke the community guidelines.', ''); changed(allUsers()); res.json({ ok: true })
}))
app.post('/api/admin/users/:id/dob', auth((req, res, me) => {
  if (!isAdmin(me)) return fail(res, 403, 'Not allowed.')
  const u = one('SELECT id FROM users WHERE id=?', lc(req.params.id)); if (!u) return fail(res, 404, 'No such account.')
  const dob = String(req.body.dob || '').trim(); if (dob && !Age.parseDob(dob)) return fail(res, 400, 'Enter a real date of birth.')
  run('UPDATE users SET dob=? WHERE id=?', dob, u.id); if (Age.bandOfDob(dob) !== 'adult') run("UPDATE users SET loc_share='none' WHERE id=?", u.id)
  for (const cid of [...(byUser.get(u.id) || [])]) conns.get(cid)?.ws.close() // re-sorted into the right group on reconnect
  changed(allUsers()); res.json({ ok: true, ageBand: Age.bandOfDob(dob) })
}))
app.post('/api/admin/users/:id/ban', auth((req, res, me) => {
  if (!isAdmin(me)) return fail(res, 403, 'Not allowed.')
  const u = one('SELECT * FROM users WHERE id=?', lc(req.params.id)); if (!u) return fail(res, 404, 'Account not found.')
  if (u.id === me.id || ADMINS.includes(u.id)) return fail(res, 400, 'Admins cannot be banned here.')
  if (req.body.on === false) { run('UPDATE users SET banned=0 WHERE id=?', u.id); run('DELETE FROM net_bans WHERE user_id=?', u.id); modlog(me.id, 'unban', u.id); changed(allUsers()); return res.json({ ok: true }) }
  banUser(u.id, me.id); res.json({ ok: true })
}))
// moderation: an admin can take down a room's cover (falls back to the theme) or close the room
app.post('/api/admin/rooms/:id/remove-cover', auth((req, res, me) => {
  if (!isAdmin(me)) return fail(res, 403, 'Not allowed.')
  const r = one('SELECT * FROM rooms WHERE id=?', req.params.id); if (!r) return fail(res, 404, 'Room not found.')
  rmFile(r.cover); run("UPDATE rooms SET cover='', cover_kind='theme' WHERE id=?", r.id); closeReports('room', r.id, 'cover removed', me.id)
  notify(r.host, 'room', 'A moderator removed the cover of your room', r.name, r.id); changed(allUsers()); res.json({ ok: true })
}))
app.delete('/api/admin/rooms/:id', auth((req, res, me) => {
  if (!ADMINS.includes(me.id)) return fail(res, 403, 'Not allowed.')
  const r = one('SELECT * FROM rooms WHERE id=?', req.params.id); if (!r) return fail(res, 404, 'Room not found.')
  closeRoom(r.id); closeReports('room', r.id, 'room closed', me.id); notify(r.host, 'room', 'A moderator closed your room', r.name, ''); res.json({ ok: true })
}))

// ---------- shelves (server/shelves.js, docs/CONCEPT.md) ----------
const shelfText = id => q('SELECT i.title, i.note, t.words, t.link FROM shelf_items i JOIN things t ON t.id=i.thing_id WHERE i.shelf_id=? ORDER BY i.pos', id).map(r => [r.title, r.note, r.words, r.link].filter(Boolean).join(' / ')).join('\n').slice(0, 1500)
const myShelf = (me, id) => one('SELECT * FROM shelves WHERE id=? AND owner=?', String(id || ''), me.id)
// a photo or writing leaves with the last shelf of the person who added it; a link nobody keeps any more is just tidied away
function tidyThing(id) {
  const t = one('SELECT * FROM things WHERE id=?', id); if (!t) return
  const kept = t.owner ? one('SELECT 1 x FROM shelf_items i JOIN shelves s ON s.id=i.shelf_id WHERE i.thing_id=? AND s.owner=?', id, t.owner) : one('SELECT 1 x FROM shelf_items WHERE thing_id=?', id)
  if (!kept) { rmFile(t.media); run('DELETE FROM things WHERE id=?', id) }
}
function dropShelf(s) { const ids = q('SELECT thing_id t FROM shelf_items WHERE shelf_id=?', s.id).map(r => r.t); run('DELETE FROM shelves WHERE id=?', s.id); ids.forEach(tidyThing) }
// can this person see this thing? only through a shelf of someone they can reach, their own shelves, or the post itself
function visibleThing(me, id) {
  const t = one('SELECT * FROM things WHERE id=?', String(id || '')); if (!t || (t.post_id && !visiblePost(me, t.post_id))) return null
  const blocked = blockedSet(me.id)
  if (t.owner && t.owner !== me.id && (blocked.has(t.owner) || !canReach(me, t.owner))) return null
  return q('SELECT DISTINCT s.owner o FROM shelf_items i JOIN shelves s ON s.id=i.shelf_id JOIN users u ON u.id=s.owner WHERE i.thing_id=? AND u.banned=0', t.id).some(r => r.o === me.id || (!blocked.has(r.o) && canReach(me, r.o))) ? t : null
}
app.post('/api/keep', auth((req, res, me) => {
  if (limited(req, 'keep:' + me.id, 60, 3600e3)) return fail(res, 429, 'You\u2019ve kept a lot in the last hour. Try again later.')
  const b = req.body || {}, note = clip(b.note, 200), title = clip(b.title, 100), band = Age.bandOf(me)
  let shelf = b.shelfId ? myShelf(me, b.shelfId) : null; if (b.shelfId && !shelf) return fail(res, 404, 'That board is gone.')
  const newName = shelf ? '' : clip(b.newShelf, 60); if (!shelf && !newName) return fail(res, 400, 'Choose a board, or name a new one.')
  if (!shelf && one('SELECT COUNT(*) n FROM shelves WHERE owner=?', me.id).n >= Shelf.MAX_SHELVES) return fail(res, 400, `You have ${Shelf.MAX_SHELVES} boards, which is the most. Clear one first.`)
  if (shelf && one('SELECT COUNT(*) n FROM shelf_items WHERE shelf_id=?', shelf.id).n >= Shelf.MAX_THINGS) return fail(res, 400, `A board holds ${Shelf.MAX_THINGS} things. Take something off first, or start another board.`)
  // what is being kept: something already on a shelf, a post, a link, a photo, or words
  let thing = null, fresh = null
  if (b.thingId) { thing = visibleThing(me, b.thingId); if (!thing) return fail(res, 404, 'That is gone.') }
  else if (b.postId) { const p = visiblePost(me, String(b.postId)); if (!p) return fail(res, 404, 'Post not found.'); fresh = { key: band + '|post:' + p.id, kind: 'post', post: p.id } }
  else if (b.media) { fresh = { kind: 'photo' } }
  else if (b.link) { const k = Shelf.linkKey(b.link); if (!k) return fail(res, 400, 'That doesn\u2019t look like a web link. It should start with https://'); fresh = { key: band + '|' + k, kind: 'link', link: Shelf.cleanLink(b.link) } }
  else if (clip(b.words, 600)) fresh = { kind: 'words', words: clip(b.words, 600) }
  else return fail(res, 400, 'Add a link, a photo or some words.')
  if (fresh?.kind === 'link' && !title) return fail(res, 400, 'Give the link a short name, so people know what it is.')
  if (fresh?.key) thing = one('SELECT * FROM things WHERE key=?', fresh.key)
  if (thing && shelf && one('SELECT 1 x FROM shelf_items WHERE shelf_id=? AND thing_id=?', shelf.id, thing.id)) return fail(res, 400, 'That is already on this board.')
  if (!thing) {
    const media = fresh.kind === 'photo' ? saveImage(b.media, 5 * 1024 * 1024) : ''; if (media === null) return fail(res, 400, 'Photos must be PNG, JPEG, GIF or WebP under 5 MB.')
    const id = rid(7); run('INSERT INTO things(id,key,kind,link,media,words,post_id,owner,created_at) VALUES(?,?,?,?,?,?,?,?,?)', id, fresh.key || band + '|own:' + id, fresh.kind, fresh.link || '', media, fresh.words || '', fresh.post || null, fresh.key ? null : me.id, now())
    thing = one('SELECT * FROM things WHERE id=?', id)
  }
  if (!shelf) { const id = rid(7); run('INSERT INTO shelves(id,owner,name,created_at) VALUES(?,?,?,?)', id, me.id, newName, now()); shelf = one('SELECT * FROM shelves WHERE id=?', id) }
  // kept from someone's shelf: keep their name for it unless you gave your own, and tell them, once
  const from = b.from ? one('SELECT s.*, i.title t FROM shelves s JOIN shelf_items i ON i.shelf_id=s.id WHERE s.id=? AND i.thing_id=?', String(b.from), thing.id) : null
  const okFrom = from && from.owner !== me.id && canReach(me, from.owner) && !blockedSet(me.id).has(from.owner) ? from : null
  const first = !one('SELECT 1 x FROM shelf_items i JOIN shelves s ON s.id=i.shelf_id WHERE s.owner=? AND i.thing_id=?', me.id, thing.id)
  const name = title || okFrom?.t || (thing.post_id ? clip(one('SELECT title FROM posts WHERE id=?', thing.post_id)?.title, 100) : '')
  run('INSERT INTO shelf_items(shelf_id,thing_id,title,note,pos,created_at) VALUES(?,?,?,?,?,?)', shelf.id, thing.id, name, note, one('SELECT COALESCE(MAX(pos),-1)+1 n FROM shelf_items WHERE shelf_id=?', shelf.id).n, now())
  profiles.added(shelf, me, name || clip(thing.words, 100), u => !!visibleThing(userRow(u), thing.id))
  if (okFrom && first) notify(okFrom.owner, 'shelf', `${me.name} put something of yours on \u201c${shelf.name}\u201d`, name, thing.id, me.id)
  changed(allUsers()); res.json({ ok: true, shelfId: shelf.id, thingId: thing.id })
}))
app.patch('/api/shelves/:id', auth((req, res, me) => {
  const s = myShelf(me, req.params.id); if (!s) return fail(res, 404, 'That board is gone.')
  if ('name' in req.body) { const n = clip(req.body.name, 60); if (!n) return fail(res, 400, 'A board needs a name.'); run('UPDATE shelves SET name=? WHERE id=?', n, s.id) }
  if (Array.isArray(req.body.order)) {
    const want = req.body.order.map(String), have = new Set(q('SELECT thing_id t FROM shelf_items WHERE shelf_id=?', s.id).map(r => r.t))
    if (want.length !== have.size || new Set(want).size !== want.length || want.some(t => !have.has(t))) return fail(res, 409, 'The board changed while you were arranging it. Try again.')
    want.forEach((t, i) => run('UPDATE shelf_items SET pos=? WHERE shelf_id=? AND thing_id=?', i, s.id, t))
  }
  if (req.body.thingId && 'note' in req.body) run('UPDATE shelf_items SET note=? WHERE shelf_id=? AND thing_id=?', clip(req.body.note, 200), s.id, String(req.body.thingId))
  changed(allUsers()); res.json({ ok: true })
}))
app.delete('/api/shelves/:id', auth((req, res, me) => {
  const s = myShelf(me, req.params.id); if (!s) return fail(res, 404, 'That board is gone.')
  dropShelf(s); changed(allUsers()); res.json({ ok: true })
}))
app.delete('/api/shelves/:id/things/:thing', auth((req, res, me) => {
  const s = myShelf(me, req.params.id); if (!s) return fail(res, 404, 'That board is gone.')
  run('DELETE FROM shelf_items WHERE shelf_id=? AND thing_id=?', s.id, req.params.thing); tidyThing(req.params.thing)
  changed(allUsers()); res.json({ ok: true })
}))

app.post('/api/posts', auth((req, res, me) => {
  if (limited(req, 'post:' + me.id, 30, 3600e3)) return fail(res, 429, 'You have posted a lot in the last hour. Take a breather and try again later.')
  const title = clip(req.body.title, 120), body = clip(req.body.body, 5000), link = /^https?:\/\/\S+$/i.test(String(req.body.link || '').trim()) ? clip(req.body.link, 500) : ''
  let media = null; if (req.body.media) { media = saveMedia(req.body.media); if (!media) return fail(res, 400, 'Media must be a PNG, JPEG, GIF, WebP, MP4 or WebM under 25 MB.') }
  if (!body && !media && !link) return fail(res, 400, 'Add some text, media or a link first.')
  const cid = req.body.communityId ? String(req.body.communityId) : null
  if (cid && !isMember(cid, me.id)) return fail(res, 403, 'Join that community before posting in it.')
  const id = rid(7)
  run('INSERT INTO posts(id,author,community_id,kind,title,body,link,media,interests,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)', id, me.id, cid, media ? media.kind : 'text', title || body.slice(0, 55) || link.replace(/^https?:\/\//i, '').slice(0, 55), body, link, media ? media.file : '', '[]', now())
  changed(allUsers()); res.json({ id })
}))
app.delete('/api/posts/:id', auth((req, res, me) => {
  const p = one('SELECT * FROM posts WHERE id=? AND author=?', req.params.id, me.id); if (!p) return fail(res, 404, 'Post not found.')
  if (p.media) fs.rmSync(path.join(DATA_DIR, 'uploads', p.media), { force: true })
  run('DELETE FROM posts WHERE id=?', p.id); changed(allUsers()); res.json({ ok: true })
}))
for (const [route, table] of [['like', 'post_likes'], ['save', 'post_saves']]) app.post(`/api/posts/:id/${route}`, auth((req, res, me) => {
  if (!visiblePost(me, req.params.id)) return fail(res, 404, 'Post not found.')
  const p = visiblePost(me, req.params.id)
  if (req.body.on) { if (run(`INSERT OR IGNORE INTO ${table} VALUES(?,?)`, req.params.id, me.id).changes && p.author !== me.id) { learnTopics(me.id, aboutPostRow(p), route === 'save' ? 1.5 : 1, route); learnAbout(me.id, p.author, 0.3, 0, null, route) } }
  else run(`DELETE FROM ${table} WHERE post_id=? AND user_id=?`, req.params.id, me.id)
  if (canLearn(me.id) || !req.body.on) feedAct(me.id, p.id, route, !!req.body.on)
  res.json({ ok: true })
}))
// Explore: opened, looked at for a while, more like this, more but stranger, less of this. Never shown to anyone, never counted in public.
const visibleItem = (me, id) => id.startsWith('t:') ? visibleThing(me, id.slice(2)) : visiblePost(me, id)
app.post('/api/feed/act', auth((req, res, me) => {
  if (limited(req, 'feed:' + me.id, 1500, 3600e3)) return fail(res, 429, 'Slow down a little.')
  const id = String(req.body.id || ''), kind = String(req.body.kind || '')
  if (!['open', 'look', 'more', 'stranger', 'less'].includes(kind) || !visibleItem(me, id)) return fail(res, 404, 'That is gone.')
  if ((kind === 'open' || kind === 'look') && !canLearn(me.id)) return res.json({ ok: true }) // "learn from my activity" is off
  if (kind === 'less') for (const k of ['more', 'stranger', 'open', 'look']) feedAct(me.id, id, k, false)
  else if (kind === 'more' || kind === 'stranger') for (const k of ['less', kind === 'more' ? 'stranger' : 'more']) feedAct(me.id, id, k, false)
  feedAct(me.id, id, kind, req.body.on !== false)
  if (kind === 'more' || kind === 'stranger' || kind === 'less') return res.json({ ok: true, feed: bootstrap(me).recs.feed }) // the page changes right away
  res.json({ ok: true })
}))
app.post('/api/posts/:id/comments', auth((req, res, me) => {
  if (limited(req, 'comment:' + me.id, 60, 3600e3)) return fail(res, 429, 'You\u2019ve commented a lot in the last hour. Try again later.')
  const p = visiblePost(me, req.params.id); if (!p) return fail(res, 404, 'Post not found.')
  const text = clip(req.body.text, 2000); if (!text) return fail(res, 400, 'Write something first.')
  let parent = null; if (req.body.parentId) { parent = one('SELECT * FROM comments WHERE id=? AND post_id=? AND parent_id IS NULL', String(req.body.parentId), p.id); if (!parent) return fail(res, 400, 'That comment is gone.') }
  run('INSERT INTO comments(id,post_id,author,parent_id,text,created_at) VALUES(?,?,?,?,?,?)', rid(7), p.id, me.id, parent ? parent.id : null, text, now())
  const targets = new Set([p.author]); if (parent) targets.add(parent.author); targets.delete(me.id)
  if (p.author !== me.id) { learnTopics(me.id, aboutPostRow(p), 1, 'comment'); learnAbout(me.id, p.author, 0.4, 0, null, 'comment') }
  for (const t of targets) notify(t, 'reply', me.name + (parent ? ' replied to a comment' : ' commented on your post'), text, p.id, me.id)
  changed(allUsers()); res.json({ ok: true })
}))

app.post('/api/communities', auth((req, res, me) => {
  if (Age.bandOf(me) === 'unknown') return fail(res, 403, AGE_REQUIRED)
  const name = clip(req.body.name, 60), description = clip(req.body.description, 500); if (!name || !description) return fail(res, 400, 'Name and description are required.')
  const id = slug(name) + '-' + suffix(), vis = req.body.visibility === 'private' ? 'private' : 'public'
  run('INSERT INTO communities(id,name,description,topic,visibility,creator,created_at) VALUES(?,?,?,?,?,?,?)', id, name, description, clip(req.body.topic, 40) || 'Community', vis, me.id, now())
  run("INSERT INTO community_members VALUES(?,?,'owner','member',?)", id, me.id, now()); places.opened(id)
  changed(allUsers()); res.json({ id })
}))
app.post('/api/communities/:id/join', auth((req, res, me) => {
  const c = one('SELECT * FROM communities WHERE id=?', req.params.id); if (!c || !(c.creator ? canReach(me, c.creator) || c.creator === me.id : Age.bandOf(me) === 'adult')) return fail(res, 404, 'Community not found.')
  if (one('SELECT 1 x FROM community_members WHERE community_id=? AND user_id=?', c.id, me.id)) return res.json({ ok: true })
  if (c.visibility === 'private') {
    run("INSERT INTO community_members VALUES(?,?,'member','pending',?)", c.id, me.id, now())
    if (c.creator) notify(c.creator, 'community', me.name + ' asked to join ' + c.name, '', c.id, me.id); changed([me.id]); return res.json({ pending: true })
  }
  run("INSERT INTO community_members VALUES(?,?,'member','member',?)", c.id, me.id, now()); changed(allUsers()); res.json({ ok: true })
}))
app.post('/api/communities/:id/leave', auth((req, res, me) => {
  const m = one('SELECT * FROM community_members WHERE community_id=? AND user_id=?', req.params.id, me.id); if (!m) return res.json({ ok: true })
  if (m.role === 'owner') return fail(res, 400, 'Owners cannot leave their community. Delete it instead.')
  run('DELETE FROM community_members WHERE community_id=? AND user_id=?', req.params.id, me.id); places.recheck(me.id); changed(allUsers()); res.json({ ok: true })
}))
app.delete('/api/communities/:id', auth((req, res, me) => {
  const m = one("SELECT 1 x FROM community_members WHERE community_id=? AND user_id=? AND role='owner'", req.params.id, me.id); if (!m) return fail(res, 403, 'Only the owner can delete a community.')
  const files = [...places.filesOf('community', req.params.id), ...q("SELECT media m FROM posts WHERE community_id=? AND media<>''", req.params.id).map(r => r.m)]
  run('DELETE FROM communities WHERE id=?', req.params.id); files.forEach(rmFile); changed(allUsers()); res.json({ ok: true })
}))
app.post('/api/communities/:id/approve', auth((req, res, me) => {
  const mgr = one("SELECT 1 x FROM community_members WHERE community_id=? AND user_id=? AND role IN ('owner','mod') AND status='member'", req.params.id, me.id); if (!mgr) return fail(res, 403, 'Not allowed.')
  const uid = lc(clip(req.body.user, 24)), c = one('SELECT name FROM communities WHERE id=?', req.params.id)
  if (req.body.approve === false) run("DELETE FROM community_members WHERE community_id=? AND user_id=? AND status='pending'", req.params.id, uid)
  else if (run("UPDATE community_members SET status='member' WHERE community_id=? AND user_id=? AND status='pending'", req.params.id, uid).changes) notify(uid, 'community', 'You can now join ' + c.name, '', req.params.id)
  changed(allUsers()); res.json({ ok: true })
}))
app.post('/api/communities/:id/messages', auth((req, res, me) => {
  if (!isMember(req.params.id, me.id)) return fail(res, 403, 'Join the community first.')
  if (Age.bandOf(me) === 'unknown') return fail(res, 403, AGE_REQUIRED)
  if (!canEnter(me, req.params.id)) return fail(res, 404, 'Community not found.')
  const text = clip(req.body.text, 1000); if (!text) return fail(res, 400, 'Write a message first.')
  run('INSERT INTO community_messages(community_id,author,text,created_at) VALUES(?,?,?,?)', req.params.id, me.id, text, now())
  changed(q("SELECT user_id u FROM community_members WHERE community_id=? AND status='member'", req.params.id).map(r => r.u)); places.mainTouched(req.params.id); res.json({ ok: true })
}))
// ---------- rooms inside a community (server/places.js) ----------
// a community belongs to its creator's age group; can this person be in it at all?
function canEnter(me, cid) { const c = one('SELECT creator FROM communities WHERE id=?', cid); return !!c && Age.bandOf(me) !== 'unknown' && (c.creator ? c.creator === me.id || canReach(me, c.creator) : Age.bandOf(me) === 'adult') }
// reach(viewer)(other): same age group, not blocked either way, not banned. Answers are remembered for one use only.
function reach(uid) { const me = userRow(uid), blocked = blockedSet(uid), memo = new Map(); return id => { if (id === uid) return true; if (!memo.has(id)) { const u = one('SELECT * FROM users WHERE id=?', id); memo.set(id, !!me && !!u && !u.banned && !blocked.has(id) && canReach(me, u)) } return memo.get(id) } }
const places = Places.mount(app, { q, one, run, rid, now, clip, auth, fail, limited, isMember, canEnter, reach, saveImage, rmFile, conns, send, changed, notify, isAdmin, closeReports, modlog, shows: uid => !!settingsOf(userRow(uid) || {}).showInRooms })
const ownPages = OwnPage.mount(app, { q, one, run, rid, now, clip, auth, fail, limited, gate, bandOf: Age.bandOf, visibleThing, push, reach, changed, notify, isAdmin, closeReports, modlog, allUsers })
const moments = Moments.mount(app, { q, one, run, rid, now, clip, auth, fail, limited, reach, visiblePost, visibleThing, userRow, changed, notify, isAdmin, closeReports, modlog, allUsers })
const profiles = Profile.mount(app, { q, one, run, rid, now, clip, auth, fail, limited, gate, bandOf: Age.bandOf, reach, push, changed, notify, isAdmin, closeReports, modlog, settingsOf, allUsers })

app.post('/api/events', auth((req, res, me) => {
  if (limited(req, 'event:' + me.id, 10, 3600e3)) return fail(res, 429, 'You\u2019ve made a lot of events in the last hour. Try again later.')
  const title = clip(req.body.title, 100), description = clip(req.body.description, 1500); if (!title || !description) return fail(res, 400, 'Name and description are required.')
  const startsAt = Number.isFinite(Date.parse(req.body.startsAt)) ? Date.parse(req.body.startsAt) : null
  const label = clip(req.body.dateLabel, 80) || (startsAt ? new Date(startsAt).toUTCString() : 'Date to be confirmed')
  const mode = req.body.mode === 'In person' || req.body.mode === 'in-person' ? 'in-person' : 'online'
  const country = String(req.body.country || '').toUpperCase(), city = clip(String(req.body.city || '').replace(/\s+/g, ' '), 60), venue = clip(req.body.venue ?? req.body.location, 120)
  if (Age.bandOf(me) === 'unknown') return fail(res, 403, AGE_REQUIRED)
  if (mode === 'in-person' && Age.bandOf(me) !== 'adult') return fail(res, 403, 'In-person events are for adults only. Make it an online event.')
  if (mode === 'in-person') {
    if (!/^[A-Z]{2}$/.test(country)) return fail(res, 400, 'Choose the country the event is in.')
    if (!city) return fail(res, 400, 'Type the town or city the event is in.')
  }
  const place = mode === 'online' ? 'Online · ' + (venue || 'Link shared with people going') : 'In person · ' + [venue, city].filter(Boolean).join(', ')
  const id = slug(title) + '-' + suffix()
  run('INSERT INTO events(id,title,description,starts_at,date_label,place,host,created_at,mode,country,city,venue) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)', id, title, description, startsAt, label, place, me.id, now(), mode, mode === 'online' ? '' : country, mode === 'online' ? '' : city, venue)
  run("INSERT INTO event_rsvps(event_id,user_id,created_at,status) VALUES(?,?,?,'going')", id, me.id, now()); changed(allUsers()); res.json({ id })
}))
app.post('/api/events/:id/rsvp', auth((req, res, me) => {
  const e = one('SELECT * FROM events WHERE id=?', req.params.id); if (!e || !eventOk(me, e)) return fail(res, 404, 'Event not found.')
  // status: 'going' | 'interested' | '' (remove). Older clients send { on }.
  const status = 'status' in req.body ? (['going', 'interested'].includes(req.body.status) ? req.body.status : '') : (req.body.on ? 'going' : '')
  if (e.host === me.id) return res.json({ ok: true }) // the host is always going
  const before = one('SELECT status FROM event_rsvps WHERE event_id=? AND user_id=?', e.id, me.id)?.status || ''
  if (!status) run('DELETE FROM event_rsvps WHERE event_id=? AND user_id=?', e.id, me.id)
  else run('INSERT INTO event_rsvps(event_id,user_id,created_at,status) VALUES(?,?,?,?) ON CONFLICT(event_id,user_id) DO UPDATE SET status=excluded.status', e.id, me.id, now(), status)
  if (status !== before) { const topics = Rec.interestsInText(e.title + ' ' + e.description), wt = { going: 0.8, interested: 0.4, '': 0 }; learnTopics(me.id, topics, wt[status] - wt[before], 'event'); if (status === 'going' && before !== 'going') learnAbout(me.id, e.host, 0.3, 0) }
  if (status === 'going' && before !== 'going') notify(e.host, 'event', me.name + ' is going to ' + e.title, '', e.id, me.id)
  changed(allUsers()); res.json({ ok: true })
}))
app.post('/api/events/:id/messages', auth((req, res, me) => {
  const ev = one('SELECT * FROM events WHERE id=?', req.params.id); if (!ev || !eventOk(me, ev)) return fail(res, 404, 'Event not found.')
  const text = clip(req.body.text, 1000); if (!text) return fail(res, 400, 'Write a message first.')
  run('INSERT INTO event_messages(event_id,author,text,created_at) VALUES(?,?,?,?)', req.params.id, me.id, text, now()); changed(allUsers()); res.json({ ok: true })
}))

app.post('/api/messages', auth((req, res, me) => {
  if (gate(res, me, 'message')) return
  if (limited(req, 'dm:' + me.id, 60, 600e3)) return fail(res, 429, 'You\u2019re sending messages very fast. Take a short break.')
  const to = lc(clip(req.body.to, 24)), text = clip(req.body.text, 2000), other = one('SELECT * FROM users WHERE id=?', to)
  if (!other || to === me.id) return fail(res, 400, 'Pick someone to message.'); if (!text) return fail(res, 400, 'Write a message first.')
  if (blockedSet(me.id).has(to) || !Age.sameBand(me, other)) return fail(res, 403, 'You cannot message this account.')
  // teens only message teens they BOTH follow (no stranger DMs between minors either)
  if (Age.bandOf(me) === 'teen' && !(one('SELECT 1 x FROM follows WHERE follower=? AND followee=?', me.id, to) && one('SELECT 1 x FROM follows WHERE follower=? AND followee=?', to, me.id))) return fail(res, 403, 'You can message people who follow you back.')
  if (!settingsOf(other).allowMessages) {
    const ok = one('SELECT 1 x FROM dms WHERE sender=? AND recipient=?', to, me.id) || one('SELECT 1 x FROM follows WHERE follower=? AND followee=?', to, me.id)
    if (!ok) return fail(res, 403, 'This person is not accepting new messages.')
  }
  if (!one('SELECT 1 x FROM dms WHERE sender=? AND recipient=? AND created_at>?', me.id, to, now() - 3600e3)) learnAbout(me.id, to, 0.4, 0.1, null, 'message') // once an hour, not per message
  run('INSERT INTO dms(sender,recipient,text,created_at) VALUES(?,?,?,?)', me.id, to, text, now())
  notify(to, 'message', me.name + ' sent you a message', text, me.id, me.id); changed([me.id, to]); res.json({ ok: true })
}))
app.post('/api/requests', auth((req, res, me) => {
  const to = lc(clip(req.body.to, 24)); if (to === me.id || !canReach(me, to) || blockedSet(me.id).has(to)) return fail(res, 400, 'Cannot send that request.')
  if (run('INSERT OR IGNORE INTO conv_requests VALUES(?,?,?)', me.id, to, now()).changes) { learnAbout(me.id, to, 0.5, 0.2, null, 'request'); notify(to, 'request', me.name + ' would like to start a conversation', '', me.id, me.id) }
  changed([me.id]); res.json({ ok: true })
}))
// room cover: 'image' (camera photo or upload, stored like an avatar), 'avatar' (host's profile picture), 'theme' (colour only)
function roomCover(b, row) {
  const kind = ['image', 'avatar', 'theme'].includes(b.coverKind) ? b.coverKind : (row ? row.cover_kind : 'theme')
  if (kind !== 'image') return { kind, cover: '', drop: row?.cover || '' }
  if (b.cover) { const f = saveImage(b.cover, 5 * 1024 * 1024); if (!f) return { error: 'The cover must be a PNG, JPEG, GIF or WebP under 5 MB.' }; return { kind, cover: f, drop: row?.cover || '' } }
  if (row?.cover) return { kind, cover: row.cover, drop: '' }
  return { error: 'Take a photo or choose an image for the cover.' }
}
const roomOk = (me, r) => (r.host === me.id || canReach(me, r.host)) && (r.type !== 'one' || Age.canOneToOne(me))
const cleanTags = v => [...new Set((Array.isArray(v) ? v : String(v || '').split(',')).map(x => clip(x, 30)).filter(Boolean))].slice(0, 6)
app.post('/api/rooms', auth((req, res, me) => {
  if (limited(req, 'room:' + me.id, 20, 3600e3)) return fail(res, 429, 'You have opened a lot of rooms in the last hour. Try again later.')
  if (gate(res, me, 'live')) return
  const name = clip(req.body.name, 80); if (!name) return fail(res, 400, 'Give the room a name.')
  if (Age.bandOf(me) === 'unknown') return fail(res, 403, AGE_REQUIRED)
  const type = ['one', 'small', 'large'].includes(req.body.type) ? req.body.type : (Age.canOneToOne(me) ? 'one' : 'small')
  if (type === 'one' && !Age.canOneToOne(me)) return fail(res, 403, 'Two-person rooms are for adults only. Open a small or large room instead.')
  let cap = type === 'one' ? 2 : Math.floor(Number(req.body.capacity))
  if (type === 'small' && !(cap >= 3 && cap <= 6)) cap = 6
  if (type === 'large' && !(cap >= 7 && cap <= 100)) cap = 20
  const tags = cleanTags(req.body.tags ?? req.body.topic), vis = req.body.visibility === 'unlisted' ? 'unlisted' : 'public'
  const cov = roomCover(req.body, null); if (cov.error) return fail(res, 400, cov.error)
  const id = rid(6)
  run('INSERT INTO rooms(id,name,description,type,capacity,host,topic,created_at,visibility,theme,rules,tags,cover,cover_kind,show_joins) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', id, name, clip(req.body.description, 400), type, cap, me.id, tags[0] || '', now(), vis, hex(req.body.theme) || '#b8a0f2', clip(req.body.rules, 600), JSON.stringify(tags), cov.cover, cov.kind, req.body.showJoins === false ? 0 : 1)
  scheduleEmptyClose(id, ROOM_UNUSED_MS)
  changed(allUsers()); res.json({ id })
}))
app.get('/api/rooms/:id', auth((req, res, me) => {
  const r = LIVE && one('SELECT * FROM rooms WHERE id=?', req.params.id); if (!r) return fail(res, 404, 'Room not found.')
  if (blockedSet(me.id).has(r.host) || !roomOk(me, r)) return fail(res, 404, 'Room not found.')
  res.json(roomShape(r, occupancy()[r.id] || 0, one('SELECT name FROM users WHERE id=?', r.host)?.name || 'a member'))
}))
app.patch('/api/rooms/:id', auth((req, res, me) => {
  const r = one('SELECT * FROM rooms WHERE id=? AND host=?', req.params.id, me.id); if (!r) return fail(res, 403, 'Only the host can edit this room.')
  const b = req.body || {}, tags = 'tags' in b ? cleanTags(b.tags) : J(r.tags, [])
  const cov = 'coverKind' in b || b.cover ? roomCover(b, r) : { kind: r.cover_kind, cover: r.cover, drop: '' }; if (cov.error) return fail(res, 400, cov.error)
  if (cov.drop && cov.drop !== cov.cover) rmFile(cov.drop)
  run('UPDATE rooms SET cover=?, cover_kind=?, show_joins=? WHERE id=?', cov.cover, cov.kind, 'showJoins' in b ? (b.showJoins ? 1 : 0) : r.show_joins, r.id)
  run('UPDATE rooms SET name=?, description=?, rules=?, theme=?, tags=?, topic=?, visibility=? WHERE id=?', clip(b.name, 80) || r.name, 'description' in b ? clip(b.description, 400) : r.description, 'rules' in b ? clip(b.rules, 600) : r.rules, hex(b.theme) || r.theme, JSON.stringify(tags), tags[0] || '', b.visibility === 'unlisted' ? 'unlisted' : b.visibility === 'public' ? 'public' : r.visibility, r.id)
  pushRoomInfo(r.id); changed(allUsers()); res.json({ ok: true })
}))
app.delete('/api/rooms/:id', auth((req, res, me) => {
  const r = one('SELECT * FROM rooms WHERE id=? AND host=?', req.params.id, me.id); if (!r) return fail(res, 403, 'Only the host can close this room.')
  closeRoom(r.id); res.json({ ok: true })
}))
app.post('/api/notifications/read', auth((req, res, me) => { run('UPDATE notifications SET read=1 WHERE user_id=?', me.id); res.json({ ok: true }) }))

// ---------- live signaling ----------
// CLUE: presence = people who pressed "Go live". Each can hold up to 5 pending requests (a queue); accepting one declines the rest.
// CLUE: rooms are persistent rows in the DB; who is INSIDE a room is in-memory (roomPeers). Capacity, lock and kicks are enforced here.
const roomChat = new Map()    // roomId -> last 100 chat messages (memory only)
const roomKicked = new Map()  // roomId -> Set(userId) kicked this session
// CLUE: rooms only exist while people are in them. When the last person leaves, the room closes after a short grace period
//       (so a page reload or a brief disconnect does not kill it). A room nobody ever enters closes too.
const ROOM_EMPTY_MS = Number(process.env.ROOM_EMPTY_MS) || 30000
const ROOM_UNUSED_MS = Number(process.env.ROOM_UNUSED_MS) || 120000
const emptyTimers = new Map()
function scheduleEmptyClose(roomId, ms) {
  clearTimeout(emptyTimers.get(roomId))
  emptyTimers.set(roomId, setTimeout(() => { emptyTimers.delete(roomId); if (!(roomPeers.get(roomId)?.size)) closeRoom(roomId) }, ms))
}
function closeRoom(roomId) {
  clearTimeout(emptyTimers.get(roomId)); emptyTimers.delete(roomId)
  endRoom(roomId)
  const r = one('SELECT cover FROM rooms WHERE id=?', roomId); if (!r) return
  rmFile(r.cover); run('DELETE FROM rooms WHERE id=?', roomId); run('DELETE FROM room_joins WHERE room_id=?', roomId)
  changed(allUsers())
}
// nobody is inside any room after a restart, so every leftover room is empty: close them
for (const r of q('SELECT id, cover FROM rooms')) { rmFile(r.cover); run('DELETE FROM rooms WHERE id=?', r.id) }
run('DELETE FROM room_joins')
// who is inside rooms changes the room recommendations ("Theo is inside"): refresh everyone, at most every 2 s
let roomsTimer = null
const roomsChanged = () => { if (!roomsTimer) roomsTimer = setTimeout(() => { roomsTimer = null; changed(allUsers()) }, 2000) }
function occupancy() { const o = {}; for (const [id, s] of roomPeers) o[id] = s.size; return o }
function broadcastOccupancy() { const msg = { type: 'rooms', occupancy: occupancy() }; for (const c of conns.values()) send(c, msg) }
function listLiveFor(viewer) {
  const bl = blockedSet(viewer.user.id), vu = userRow(viewer.user.id)
  return [...conns.values()].filter(p => p.live && !p.partner && !p.room && !p.queue && p.user.id !== viewer.user.id && !bl.has(p.user.id) && canReach(vu, p.user.id))
    .map(p => ({ id: p.id, userId: p.user.id, name: p.name, about: p.about, interests: p.interests, created: p.created, headline: p.headline, topics: p.topics, avatarUrl: p.avatar, acceptFrom: p.acceptFrom }))
}
// ---------- random encounters ("Talk to someone") ----------
// CLUE: this is deliberately NOT the recommender. "Anyone" is random among eligible people (same age group, adults only, not blocked,
//       not just met), longest wait first. "shared" is a filter. "topic" (v21) pairs people by what they SAY they want to talk about
//       (server/talk.js); what they type is kept in memory for this search only, and shown to the person they meet.
// CLUE: a chat starts in text if either person asked for that. While it is text the server refuses to pass video signals (they
//       contain IP addresses), and cameras only come on after BOTH have sent video-ask.
const randomQ = new Map()        // connId -> { mode: 'anyone' | 'shared' | 'topic', at, say, vec, reading, start: 'text' | 'video' }
const recentPair = new Map()     // 'a|b' -> time the two last met at random
const RANDOM_COOLDOWN_MS = Number(process.env.RANDOM_COOLDOWN_MS) || 10 * 60e3
const RANDOM_WIDEN_MS = Number(process.env.RANDOM_WIDEN_MS) || 30e3 // a topic search opens up to anyone after this
const VIDEO_ASK_AGAIN_MS = 60e3
const pairKey = (a, b) => a < b ? a + '|' + b : b + '|' + a
function sharedOf(a, b) { const A = new Map([...a.interests, ...a.topics].map(x => [lc(x), x])); return [...new Set([...b.interests, ...b.topics].map(lc))].filter(x => A.has(x)).map(x => A.get(x)).slice(0, 4) }
// "Near me" pairs two people only when BOTH chose to show their town. Nobody learns a town that wasn't already shown to them.
const town = u => { const p = placeOf(u); return p.city && p.country ? Rec.canon(p.city) + '|' + p.country : '' }
const sameTown = (a, b) => !!town(a) && town(a) === town(b)
function randomEligible(a, b) {
  if (a === b || a.user.id === b.user.id || a.partner || b.partner || a.room || b.room) return false
  const ua = userRow(a.user.id), ub = userRow(b.user.id)
  if (!ua || !ub || !Age.canOneToOne(ua) || !Age.canOneToOne(ub) || !Age.sameBand(ua, ub)) return false
  if (blockedSet(a.user.id).has(b.user.id)) return false
  if (now() - (recentPair.get(pairKey(a.user.id, b.user.id)) || 0) < RANDOM_COOLDOWN_MS) return false
  const qa = randomQ.get(a.id), qb = randomQ.get(b.id); if (!qa || !qb) return false
  const t = now(), shared = sharedOf(a, b).length > 0, linked = qa.mode === 'topic' || qb.mode === 'topic' ? talkLink(a, b) : null
  const near = qa.mode !== 'near' && qb.mode !== 'near' ? false : sameTown(ua, ub)
  return [qa, qb].every(x => Talk.accepts(x, { linked, shared, near, waited: t - x.at, widenMs: RANDOM_WIDEN_MS }))
}
// what someone published, for matching against a line (muted sides left out)
const thingsOf = uid => sidesFor(uid).filter(s => !s.muted).flatMap(s => s.own).map(k => ({ key: k, vec: mvec.get(k)?.vec })).filter(x => x.vec)
function talkLink(a, b) {
  const qa = randomQ.get(a.id), qb = randomQ.get(b.id); if (!qa?.say && !qb?.say) return null
  return Talk.link({ say: qa.say, vec: qa.vec, things: thingsOf(a.user.id) }, { say: qb.say, vec: qb.vec, things: thingsOf(b.user.id) })
}
function randomMatch(me) {
  const cands = [...randomQ.entries()].filter(([cid]) => cid !== me.id).map(([cid, e]) => ({ c: conns.get(cid), at: e.at })).filter(x => x.c && randomEligible(me, x.c))
  if (!cands.length || !randomQ.has(me.id)) return false
  const topic = randomQ.get(me.id).mode === 'topic' // only a topic search is ordered by closeness; everyone else: longest wait first
  // "For you": whoever fits you both best, by the same score as Home. Waiting counts too, so nobody is left standing.
  const fit = (e, uid) => e.mode === 'foryou' ? e.fit?.[uid]?.s || 0 : 0, qme = randomQ.get(me.id), t0 = now()
  for (const x of cands) x.s = topic ? talkLink(me, x.c)?.s || 0 : qme.mode === 'foryou' ? fit(qme, x.c.user.id) + fit(randomQ.get(x.c.id), me.user.id) + Math.min(2, (t0 - x.at) / 30e3) : 0
  cands.sort((x, y) => y.s - x.s || x.at - y.at)
  const o = cands[0].c, qm = randomQ.get(me.id), qo = randomQ.get(o.id), lk = talkLink(me, o)
  const text = qm.start === 'text' || qo.start === 'text'
  // the reason each of them sees. A published thing is quoted; two lines are simply shown side by side
  const extra = (mine, theirs, iAmA) => ({ text, say: { mine: mine.say, theirs: theirs.say }, wide: !lk && mine.mode === 'topic',
    why: lk?.kind !== 'thing' ? '' : (lk.of === 'a') === iAmA ? `They want to talk about "${Mean.quote(theirs.say, 60)}" \u2194 ${describe(lk.key, true)}` : `You want to talk about "${Mean.quote(mine.say, 60)}" \u2194 ${describe(lk.key, false)}` })
  for (const [c, x] of [[me, qm], [o, qo]]) { c.text = text; c.wantVideo = false; c.noVideoAt = 0; c.said = x.say }
  randomQ.delete(me.id); randomQ.delete(o.id); me.queue = o.queue = null
  me.partner = o.id; o.partner = me.id; me.callStart = o.callStart = now(); me.random = o.random = true
  recentPair.set(pairKey(me.user.id, o.user.id), now())
  recordMet(me.user.id, o.user.id, 'random', '')
  const card = c => ({ id: c.id, userId: c.user.id, name: c.name, avatarUrl: c.avatar, headline: c.headline })
  send(o, { type: 'matched', random: true, shared: sharedOf(o, me), partner: card(me), initiator: true, ...extra(qo, qm, false) })
  send(me, { type: 'matched', random: true, shared: sharedOf(me, o), partner: card(o), initiator: false, ...extra(qm, qo, true) })
  broadcastPresence(); return true
}
// people stay in the queue until someone eligible turns up, so look again every few seconds (cool-downs run out, blocks change)
setInterval(() => { for (const [cid] of [...randomQ].sort((a, b) => a[1].at - b[1].at)) { const c = conns.get(cid); if (!c) randomQ.delete(cid); else if (randomQ.has(cid)) randomMatch(c) } }, Number(process.env.RANDOM_SWEEP_MS) || 3000).unref()
function leaveRandom(me) { if (randomQ.delete(me.id)) { me.queue = null; send(me, { type: 'random-left' }) } }
function broadcastPresence() { for (const c of conns.values()) send(c, { type: 'presence', people: listLiveFor(c) }) }
const sharesInterest = (a, b) => { const A = new Set([...a.interests, ...a.topics].map(lc)); return [...b.interests, ...b.topics].some(x => A.has(lc(x))) }
function declineAll(t, reason) {
  for (const [rid2, timer] of t.requests) { clearTimeout(timer); const r = conns.get(rid2); if (r) { r.outgoingTo = null; if (reason) send(r, { type: reason, id: t.id }) } }
  if (t.requests.size) { t.requests.clear(); send(t, { type: 'queue-cleared' }) }
}
function clearOutgoing(r) {
  if (!r.outgoingTo) return
  const t = conns.get(r.outgoingTo)
  if (t && t.requests.has(r.id)) { clearTimeout(t.requests.get(r.id)); t.requests.delete(r.id); send(t, { type: 'cancelled', id: r.id }) }
  r.outgoingTo = null
}
// how: 'leave' | 'next' | 'disconnect' | 'blocked'. me is the person who ended the call.
function hangup(me, how = 'leave') {
  if (!me.partner) return
  const other = conns.get(me.partner); me.partner = null
  if (other) { other.partner = null; send(other, { type: 'ended' }) }
  if (other && me.callStart) {
    const secs = (now() - me.callStart) / 1000 / TS
    for (const l of Rec.callLessons(secs, me.user.id, me.user.id, other.user.id, how)) learnAbout(l.user, l.about, l.person, l.interests, [...(l.user === me.user.id ? other : me).topics, ...Rec.interestsInText((l.user === me.user.id ? other : me).said)], 'call')
  }
  for (const c of [me, other]) if (c) { c.callStart = 0; c.random = c.text = c.wantVideo = false; c.said = ''; c.table = null }
}
function leaveRoom(me) {
  if (!me.room) return
  const set = roomPeers.get(me.room); const roomId = me.room; me.room = null
  // what a room visit teaches: 5+ minutes = you liked the topic and the people; under 30 s = not for you
  const stay = (now() - (me.roomAt || now())) / 1000 / TS, row = one('SELECT tags, topic FROM rooms WHERE id=?', roomId)
  if (row && canLearn(me.user.id)) {
    const topics = [...(J(row.tags, []) || []), row.topic].filter(Boolean)
    if (stay >= 300) { learnInterests(me.user.id, topics, 0.6, 'room'); for (const pid of set || []) { const o = conns.get(pid); if (o && o.id !== me.id) learnKey(me.user.id, 'p:' + o.user.id, 0.6, 'room') } }
    else if (stay < 30) learnInterests(me.user.id, topics, -0.2, 'room')
  }
  me.roomAt = 0; roomsChanged()
  if (set) { set.delete(me.id); for (const pid of set) send(conns.get(pid), { type: 'room-peer-left', id: me.id }); if (!set.size) { roomPeers.delete(roomId); roomChat.delete(roomId); roomKicked.delete(roomId); scheduleEmptyClose(roomId, ROOM_EMPTY_MS) } }
  broadcastOccupancy(); broadcastPresence()
}
function endRoom(roomId) { for (const pid of [...(roomPeers.get(roomId) || [])]) { const c = conns.get(pid); if (c) { send(c, { type: 'room-ended' }); leaveRoom(c) } } }
function pushRoomInfo(roomId) {
  const r = one('SELECT * FROM rooms WHERE id=?', roomId); if (!r) return
  for (const pid of roomPeers.get(roomId) || []) send(conns.get(pid), { type: 'room-info', info: { name: r.name, description: r.description, rules: r.rules, theme: r.theme, tags: J(r.tags, []), locked: !!r.locked, capacity: r.capacity } })
}

const table = Table.mount({ send, conns, one, clip, fresh: c => userRow(c.user.id), see: visibleThing })
const server = http.createServer(app)
const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 })
server.on('upgrade', (req, socket, head) => {
  if (!String(req.url).startsWith('/ws')) return socket.destroy()
  const user = userFromHeaders(req.headers); if (!user) { socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n'); return socket.destroy() }
  wss.handleUpgrade(req, socket, head, ws => wss.emit('connection', ws, req, user))
})
const LIVE_ONLY = new Set(['available', 'random-join', 'request', 'respond', 'signal', 'video-ask', 'call-chat', 'room-join', 'room-signal', 'room-chat']) // refused while the live switch is off
wss.on('connection', (ws, req, user) => {
  const me = { id: crypto.randomUUID(), ws, user: { id: user.id }, name: '', about: '', interests: [], topics: [], headline: '', acceptFrom: 'anyone', avatar: '', created: 0, live: false, partner: null, room: null, outgoingTo: null, requests: new Map(), count: 0 }
  conns.set(me.id, me); (byUser.get(user.id) || byUser.set(user.id, new Set()).get(user.id)).add(me.id)
  send(me, { type: 'welcome', id: me.id }); send(me, { type: 'presence', people: listLiveFor(me) }); send(me, { type: 'rooms', occupancy: occupancy() }); places.welcome(me)
  const rate = setInterval(() => { me.count = 0 }, 10000)
  const fresh = () => one('SELECT * FROM users WHERE id=?', me.user.id)
  const roomRow = () => me.room ? one('SELECT * FROM rooms WHERE id=?', me.room) : null
  ws.on('message', raw => {
    if (++me.count > 300) return ws.close()
    let m; try { m = JSON.parse(raw) } catch { return }
    if (!LIVE && LIVE_ONLY.has(m.type)) return send(me, { type: 'live-off', refused: m.type })
    switch (m.type) {
      case 'available': {
        const u = fresh(); if (!u || !Age.canOneToOne(u)) return send(me, { type: 'not-live', reason: 'age' })
        if (!trustFor(u).can.live) return send(me, { type: 'not-live', reason: 'verify' })
        if (!settingsOf(u).discoverable) return send(me, { type: 'not-live' })
        if (me.room) return
        me.name = u.name; me.about = u.bio; me.interests = J(u.interests, []); me.created = u.created_at; me.avatar = u.avatar ? '/uploads/' + u.avatar : ''
        me.headline = clip(m.headline, 80); me.topics = cleanInterests(m.topics).slice(0, 6)
        me.acceptFrom = ['anyone', 'shared', 'following'].includes(m.acceptFrom) ? m.acceptFrom : 'anyone'
        leaveRandom(me); me.live = true; broadcastPresence(); send(me, { type: 'live-ok' }); break
      }
      case 'random-join': {
        const u = fresh(); if (!u) return
        if (!Age.canOneToOne(u)) return send(me, { type: 'random-denied', reason: Age.bandOf(u) === 'unknown' ? 'age-required' : 'age' })
        if (me.partner || me.room) return send(me, { type: 'random-denied', reason: 'busy' })
        { const t = trustFor(u); if (!t.can.random) return send(me, { type: 'random-denied', reason: (u.cooldown_until || 0) > now() ? 'cooldown' : 'trust', missing: t.missing }) }
        if (limited({ headers: {}, socket: { remoteAddress: 'u:' + me.user.id } }, 'random', 120, 3600e3)) return send(me, { type: 'random-denied', reason: 'slow' })
        me.name = u.name; me.about = u.bio; me.interests = J(u.interests, []); me.created = u.created_at; me.avatar = u.avatar ? '/uploads/' + u.avatar : ''
        me.topics = cleanInterests(m.topics).slice(0, 6); me.headline = clip(m.headline, 80)
        me.live = false; clearOutgoing(me); declineAll(me, 'declined')
        const say = clip(String(m.say || '').replace(/\s+/g, ' '), 140)
        if (m.mode === 'near' && !town(u)) return send(me, { type: 'random-denied', reason: 'town' })
        const entry = { mode: m.mode === 'topic' && say ? 'topic' : ['shared', 'foryou', 'near'].includes(m.mode) ? m.mode : 'anyone', at: now(), say, vec: null, reading: false, start: m.start === 'text' ? 'text' : 'video' }
        if (entry.mode === 'foryou') try { entry.fit = bootstrap(u).recs.people } catch (e) { console.error('for you', e) }
        me.queue = entry.mode; randomQ.set(me.id, entry); broadcastPresence()
        if (say && embedder && mReady) {
          entry.reading = true
          const done = v => { entry.vec = v; entry.reading = false; if (randomQ.get(me.id) === entry) randomMatch(me) } // they may have left meanwhile
          embedder.embed([say]).then(v => done(v[0]), () => done(null))
        }
        if (!randomMatch(me)) send(me, { type: 'random-waiting', mode: me.queue })
        break
      }
      case 'random-leave': leaveRandom(me); broadcastPresence(); break
      case 'unavailable': me.live = false; hangup(me); clearOutgoing(me); declineAll(me, 'declined'); broadcastPresence(); break
      case 'request': {
        const t = conns.get(m.to); let reason = null
        if (!(me.live && !me.partner && !me.room && !me.outgoingTo)) reason = 'busy'
        else if (!t || t.user.id === me.user.id || !t.live || t.partner || t.room || blockedSet(me.user.id).has(t.user.id) || !canReach(fresh(), t.user.id)) reason = 'gone'
        else if (t.requests.size >= 5) reason = 'busy'
        else if (t.acceptFrom === 'shared' && !sharesInterest(me, t)) reason = 'shared'
        else if (t.acceptFrom === 'following' && !one('SELECT 1 x FROM follows WHERE follower=? AND followee=?', t.user.id, me.user.id)) reason = 'following'
        if (reason) return send(me, { type: 'unavailable', id: m.to, reason })
        me.outgoingTo = t.id; learnAbout(me.user.id, t.user.id, 0.3, 0.15, t.topics, 'request') // you asked to meet them
        t.requests.set(me.id, setTimeout(() => { if (t.requests.delete(me.id)) { me.outgoingTo = null; send(me, { type: 'expired', id: t.id }); send(t, { type: 'cancelled', id: me.id }) } }, 45000))
        send(t, { type: 'incoming', from: { id: me.id, userId: me.user.id, name: me.name, headline: me.headline, avatarUrl: me.avatar, interests: me.interests.slice(0, 4) } }); break
      }
      case 'respond': {
        if (!me.requests.has(m.to)) return
        const r = conns.get(m.to); clearTimeout(me.requests.get(m.to)); me.requests.delete(m.to)
        if (!m.accept) { if (r) { r.outgoingTo = null; send(r, { type: 'declined', id: me.id }); learnAbout(me.user.id, r.user.id, -0.5, 0, null, 'request') } return }
        if (!r || !r.live || r.partner || r.room || !me.live || me.partner) { if (r) r.outgoingTo = null; return send(me, { type: 'ended' }) }
        r.outgoingTo = null; clearOutgoing(me); declineAll(me, 'unavailable')
        me.partner = r.id; r.partner = me.id; me.callStart = r.callStart = now()
        learnAbout(me.user.id, r.user.id, 0.5, 0, null, 'call') // accepting someone's request
        recordMet(me.user.id, r.user.id, 'call', '')
        send(r, { type: 'matched', partner: { id: me.id, userId: me.user.id, name: me.name, avatarUrl: me.avatar, headline: me.headline }, initiator: true })
        send(me, { type: 'matched', partner: { id: r.id, userId: r.user.id, name: r.name, avatarUrl: r.avatar, headline: r.headline }, initiator: false })
        broadcastPresence(); break
      }
      case 'signal': if (me.partner && !me.text && m.to === me.partner) send(conns.get(m.to), { type: 'signal', from: me.id, data: m.data }); break
      // cameras come on only when BOTH have asked. Saying no is quiet, and stops repeat asks for a minute
      case 'video-ask': {
        const o = me.partner && conns.get(me.partner); if (!o || !me.text) break
        if (o.wantVideo) {
          me.text = o.text = me.wantVideo = o.wantVideo = false
          send(o, { type: 'video-on', initiator: true }); send(me, { type: 'video-on', initiator: false }); break
        }
        if (now() - (o.noVideoAt || 0) < VIDEO_ASK_AGAIN_MS) { send(me, { type: 'video-no' }); break }
        if (!me.wantVideo) { me.wantVideo = true; send(o, { type: 'video-asked' }) }
        break
      }
      case 'video-no': { // "not now" to their ask, or taking back your own
        const o = me.partner && conns.get(me.partner); if (!o || !me.text) break
        if (me.wantVideo) { me.wantVideo = false; send(o, { type: 'video-unasked' }) }
        else if (o.wantVideo) { o.wantVideo = false; me.noVideoAt = now(); send(o, { type: 'video-no' }) }
        break
      }
      case 'call-chat': { const text = clip(m.text, 500); if (me.partner && text) send(conns.get(me.partner), { type: 'call-chat', name: me.name, text }); break }
      case 'table-put': case 'table-ink': case 'table-undo': case 'table-wipe': case 'table-off': table.handle(me, m); break
      case 'hangup': hangup(me, m.reason === 'next' ? 'next' : 'leave'); broadcastPresence(); break
      case 'room-join': {
        const room = one('SELECT * FROM rooms WHERE id=?', String(m.roomId || '')); if (!room || me.room || me.partner) return
        const set = roomPeers.get(room.id) || new Set(), isHost = room.host === me.user.id
        const ju = fresh(); if (!ju || !roomOk(ju, room) || [...set].some(pid => !canReach(ju, conns.get(pid).user.id))) return send(me, { type: 'room-denied', roomId: room.id, reason: 'age' })
        if (roomKicked.get(room.id)?.has(me.user.id)) return send(me, { type: 'room-denied', roomId: room.id, reason: 'removed' })
        if (!trustFor(ju).can.meet) return send(me, { type: 'room-denied', roomId: room.id, reason: 'verify' }) // video with others needs a verified email
        if (room.locked && !isHost) return send(me, { type: 'room-denied', roomId: room.id, reason: 'locked' })
        if (set.size >= room.capacity) return send(me, { type: 'room-full', roomId: room.id })
        const bl = blockedSet(me.user.id); const u = fresh()
        if ([...set].some(pid => bl.has(conns.get(pid).user.id))) return send(me, { type: 'room-denied', roomId: room.id, reason: 'blocked' })
        me.live = false; leaveRandom(me); clearOutgoing(me); declineAll(me, 'declined'); me.name = u.name
        const peers = [...set].map(pid => ({ id: pid, userId: conns.get(pid).user.id, name: conns.get(pid).name, isHost: conns.get(pid).user.id === room.host }))
        set.add(me.id); roomPeers.set(room.id, set); me.room = room.id; me.roomAt = now(); roomsChanged()
        for (const p of peers) recordMet(me.user.id, p.userId, 'room', room.name)
        clearTimeout(emptyTimers.get(room.id)); emptyTimers.delete(room.id)
        if (run('INSERT OR IGNORE INTO room_joins VALUES(?,?)', room.id, me.user.id).changes) changed(allUsers())
        send(me, { type: 'room-joined', roomId: room.id, info: { name: room.name, description: room.description, rules: room.rules, theme: room.theme, tags: J(room.tags, []), locked: !!room.locked, capacity: room.capacity, hostId: room.host }, isHost, peers, chat: roomChat.get(room.id) || [] })
        for (const p of peers) send(conns.get(p.id), { type: 'room-peer', peer: { id: me.id, userId: me.user.id, name: me.name, isHost } })
        broadcastOccupancy(); broadcastPresence(); break
      }
      case 'room-signal': { const t = conns.get(m.to); if (t && me.room && t.room === me.room) send(t, { type: 'room-signal', from: me.id, data: m.data }); break }
      case 'room-chat': {
        const text = clip(m.text, 500); if (!me.room || !text) break
        const msg = { from: one('SELECT name FROM users WHERE id=?', me.user.id)?.name || 'Someone', userId: me.user.id, text, t: now() }
        const log = roomChat.get(me.room) || []; log.push(msg); if (log.length > 100) log.shift(); roomChat.set(me.room, log)
        for (const pid of roomPeers.get(me.room) || []) send(conns.get(pid), { type: 'room-chat', msg }); break
      }
      case 'room-lock': { const r = roomRow(); if (!r || r.host !== me.user.id) break; run('UPDATE rooms SET locked=? WHERE id=?', m.on ? 1 : 0, r.id); pushRoomInfo(r.id); changed(allUsers()); break }
      case 'room-kick': {
        const r = roomRow(); if (!r || r.host !== me.user.id) break
        const t = conns.get(m.id); if (!t || t.room !== r.id || t.user.id === r.host) break
        const k = roomKicked.get(r.id) || new Set(); k.add(t.user.id); roomKicked.set(r.id, k)
        send(t, { type: 'room-kicked' }); leaveRoom(t); break
      }
      case 'room-mute': { const r = roomRow(); if (!r || r.host !== me.user.id) break; const t = conns.get(m.id); if (t && t.room === r.id && t.user.id !== r.host) send(t, { type: 'room-mute-request' }); break }
      case 'room-end': { const r = roomRow(); if (!r || r.host !== me.user.id) break; endRoom(r.id); break }
      case 'room-leave': leaveRoom(me); break
      case 'place': places.walk(me, String(m.id || '')); break
    }
  })
  ws.on('close', () => {
    clearInterval(rate); places.walk(me, ''); randomQ.delete(me.id); leaveRoom(me); hangup(me, 'disconnect'); clearOutgoing(me); declineAll(me, 'declined')
    conns.delete(me.id); const s = byUser.get(user.id); s?.delete(me.id); if (s && !s.size) byUser.delete(user.id)
    broadcastPresence()
  })
})

// event reminders + housekeeping (every minute)
setInterval(() => {
  for (const e of q('SELECT * FROM events WHERE reminded=0 AND starts_at IS NOT NULL AND starts_at BETWEEN ? AND ?', now(), now() + 3600e3)) {
    run('UPDATE events SET reminded=1 WHERE id=?', e.id)
    for (const r of q('SELECT user_id u FROM event_rsvps WHERE event_id=?', e.id)) notify(r.u, 'event-reminder', e.title + ' starts within the hour', e.date_label, e.id)
  }
  for (const [k, v] of limits) if (now() - v.t > 3600e3) limits.delete(k)
  run('DELETE FROM sessions WHERE created_at < ?', now() - 30 * 86400e3)
}, 60000).unref()

server.listen(PORT, () => console.log(`hellosame server on :${PORT} (data: ${DATA_DIR})`))
// graceful stop (systemd sends SIGTERM on restart/deploy): stop taking requests, let in-flight writes finish, close the database
for (const sig of ['SIGTERM', 'SIGINT']) process.once(sig, () => {
  console.log('hellosame: stopping (' + sig + ')')
  for (const c of wss.clients) { try { c.close(1012, 'restarting') } catch {} }
  server.close(() => { try { db.close() } catch {} process.exit(0) })
  setTimeout(() => process.exit(0), 5000).unref()
})

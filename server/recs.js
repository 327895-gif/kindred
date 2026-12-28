import * as LAT from './lattice.js'
// hellosame recommendations: interest understanding + one scorer for people, rooms, posts and events.
// PURE module: no database, no network. server/index.js gathers the data and calls score*(); tests import this directly.
// CLUE: three ideas make it work
//   1. interests are matched by MEANING, not spelling: "Jazz" ~ "Music" (same family), "movies" == "film" (synonym),
//      plus links learned from your own users ("people who list Climbing also list Hiking")
//   2. what you DO teaches it (affinity): long calls, follows, messages, Meet again, room time, likes, RSVPs (+);
//      quick skips, declines, blocks, reports (-). Weights fade with a half-life, so it follows who you are now.
//   3. every score comes with short human reasons ("You both like jazz", "Theo is going"), shown on the cards.

// ---------- 1. interest vocabulary ----------
const FAMILIES = {
  music: 'music, jazz, hip hop, rap, rock, metal, punk, indie, pop, k-pop, classical, opera, electronic, edm, techno, house, dj, djing, synths, vinyl, records, guitar, piano, drums, bass, singing, choir, songwriting, music production, r&b, soul, funk, country, folk, blues, reggae, afrobeats, latin, concerts, festivals, karaoke, lo-fi',
  film: 'film, tv, documentaries, animation, anime, filmmaking, screenwriting, acting, theatre, cinema, netflix, k-drama',
  performing: 'dance, theatre, acting, singing, comedy, stand-up, improv, karaoke, musicals, magic',
  gaming: 'gaming, esports, minecraft, pc gaming, console gaming, nintendo, playstation, xbox, speedrunning, retro games, indie games, game dev, vr',
  tabletop: 'board games, card games, chess, dungeons & dragons, tabletop, puzzles, poker, magic the gathering, warhammer',
  sports: 'sports, football, basketball, baseball, american football, cricket, rugby, tennis, golf, formula 1, motorsport, boxing, mma, wrestling, hockey, volleyball, badminton, table tennis, athletics, skating, skateboarding, snowboarding, skiing, surfing, swimming, martial arts, cycling',
  fitness: 'fitness, gym, running, cycling, yoga, pilates, weightlifting, crossfit, calisthenics, climbing, bouldering, hiking, marathons, wellness, meditation, swimming',
  outdoors: 'outdoors, hiking, camping, nature, gardening, fishing, birdwatching, walking, climbing, mountains, beach, plants',
  food: 'food, cooking, baking, coffee, tea, wine, beer, cocktails, vegan, restaurants, bbq, street food, recipes',
  travel: 'travel, backpacking, languages, culture, road trips, vanlife',
  art: 'art, drawing, painting, illustration, sculpture, design, graphic design, photography, film photography, street photography, crafts, knitting, sewing, pottery, calligraphy, tattoos, digital art, 3d art, animation, architecture',
  reading: 'books, writing, poetry, fiction, fantasy, sci-fi, manga, comics, journaling, history, philosophy, book club',
  tech: 'tech, programming, ai, web development, startups, crypto, gadgets, hardware, linux, cybersecurity, robotics, data science, game dev, 3d printing, electronics',
  science: 'science, space, astronomy, physics, biology, chemistry, maths, psychology, history, environment, philosophy',
  fashion: 'fashion, streetwear, sneakers, makeup, beauty, skincare, thrifting, vintage, jewellery',
  pets: 'pets, dogs, cats, animals, horses, birds, reptiles',
  community: 'volunteering, activism, politics, debate, spirituality, religion, parenting, mental health, self improvement, career, business, entrepreneurship, investing, personal finance, podcasts, memes, nightlife',
  making: 'diy, woodworking, home improvement, mechanics, cars, motorbikes, 3d printing, electronics, crafts, sewing'
}
const RELATED = [['music', 'performing'], ['film', 'performing'], ['film', 'reading'], ['film', 'art'], ['gaming', 'tabletop'], ['gaming', 'tech'], ['sports', 'fitness'],
  ['fitness', 'outdoors'], ['outdoors', 'travel'], ['food', 'travel'], ['art', 'fashion'], ['art', 'making'], ['reading', 'science'], ['tech', 'science'], ['tech', 'making'],
  ['making', 'sports'], ['pets', 'outdoors'], ['community', 'reading']]
const SYNONYMS = {
  movies: 'film', movie: 'film', films: 'film', cinema: 'film', 'tv shows': 'tv', series: 'tv', television: 'tv', 'video games': 'gaming', games: 'gaming', 'videogames': 'gaming', gamer: 'gaming',
  coding: 'programming', code: 'programming', 'software': 'programming', 'web dev': 'web development', dnd: 'dungeons & dragons', 'd&d': 'dungeons & dragons', f1: 'formula 1',
  reading: 'books', 'hip-hop': 'hip hop', hiphop: 'hip hop', 'sci fi': 'sci-fi', scifi: 'sci-fi', 'science fiction': 'sci-fi', motorcycles: 'motorbikes', bikes: 'cycling', biking: 'cycling',
  soccer: 'football', 'working out': 'fitness', workout: 'fitness', lifting: 'weightlifting', 'rock climbing': 'climbing', photo: 'photography', photos: 'photography', analog: 'film photography',
  'analogue photography': 'film photography', '35mm': 'film photography', synth: 'synths', synthesizers: 'synths', 'electronic music': 'electronic', 'classical music': 'classical',
  'board game': 'board games', boardgames: 'board games', 'stand up': 'stand-up', 'standup': 'stand-up', 'house music': 'house', plant: 'plants', houseplants: 'plants', 'ai art': 'digital art',
  walk: 'walking', walks: 'walking', camera: 'photography', cameras: 'photography', recipe: 'recipes', picnic: 'food', hike: 'hiking', hikes: 'hiking', run: 'running', gig: 'concerts', gigs: 'concerts',
  math: 'maths', mathematics: 'maths', astro: 'astronomy', 'mental health': 'mental health', meditating: 'meditation', 'k pop': 'k-pop', kpop: 'k-pop', 'lofi': 'lo-fi', 'lo fi': 'lo-fi'
}
const FAM_OF = new Map()   // canonical term -> Set(family)
for (const [f, list] of Object.entries(FAMILIES)) for (const t of list.split(',').map(s => s.trim())) (FAM_OF.get(t) || FAM_OF.set(t, new Set()).get(t)).add(f)
for (const f of Object.keys(FAMILIES)) (FAM_OF.get(f) || FAM_OF.set(f, new Set()).get(f)).add(f) // a family name belongs to itself
const REL = new Set(RELATED.flatMap(([a, b]) => [a + '|' + b, b + '|' + a]))
const TERMS = [...FAM_OF.keys(), ...Object.keys(SYNONYMS)].sort((a, b) => b.length - a.length)

/** "  Film-Photography " -> "film photography"; "Movies" -> "film"; "Synth" -> "synths" */
export function canon(t) {
  let s = String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9&+#' -]+/g, ' ').replace(/\s+/g, ' ').trim()
  if (!s) return ''
  if (SYNONYMS[s]) return SYNONYMS[s]
  if (FAM_OF.has(s)) return s
  const sp = s.replace(/-/g, ' '); if (SYNONYMS[sp]) return SYNONYMS[sp]; if (FAM_OF.has(sp)) return sp
  if (s.endsWith('s') && (FAM_OF.has(s.slice(0, -1)) || SYNONYMS[s.slice(0, -1)])) return SYNONYMS[s.slice(0, -1)] || s.slice(0, -1)
  if (FAM_OF.has(s + 's')) return s + 's'
  return s
}
/** families of a term; unknown multi-word terms borrow from known words inside them ("jazz piano" -> music) */
export function familiesOf(c) {
  if (FAM_OF.has(c)) return FAM_OF.get(c)
  const out = new Set(); const words = ' ' + c + ' '
  for (const t of TERMS) if (t.length > 2 && words.includes(' ' + t + ' ')) for (const f of FAM_OF.get(canon(t)) || []) out.add(f)
  return out
}
/** learned links from the site's own users: co-occurrence of interests on profiles. Rebuilt by the server every few minutes. */
let learnedLinks = new Map() // "a|b" -> 0..1
export function learnLinks(interestLists) {
  const n = new Map(), co = new Map(), spell = new Map()
  for (const list of interestLists) for (const raw of list) { const c = canon(raw), t = String(raw || '').trim(); if (!c || !t || t === t.toLowerCase() && c === t) continue; const m = spell.get(c) || spell.set(c, new Map()).get(c); m.set(t, (m.get(t) || 0) + 1) }
  displayOf = new Map([...spell].map(([c, m]) => [c, [...m].sort((a, b) => b[1] - a[1])[0][0]]))
  for (const list of interestLists) {
    const u = [...new Set(list.map(canon).filter(Boolean))]
    for (const a of u) n.set(a, (n.get(a) || 0) + 1)
    for (let i = 0; i < u.length; i++) for (let j = i + 1; j < u.length; j++) { const k = u[i] < u[j] ? u[i] + '|' + u[j] : u[j] + '|' + u[i]; co.set(k, (co.get(k) || 0) + 1) }
  }
  const out = new Map()
  for (const [k, c] of co) { if (c < 2) continue; const [a, b] = k.split('|'); const v = c / Math.sqrt(n.get(a) * n.get(b)); if (v >= 0.2) { out.set(a + '|' + b, v); out.set(b + '|' + a, v) } }
  learnedLinks = out; return out.size / 2
}
/** how close two interests are: 1 same, 0.5 same family, 0.25 related families, up to 0.6 learned from users */
export function sim(a, b) {
  a = canon(a); b = canon(b); if (!a || !b) return 0
  if (a === b) return 1
  let s = 0
  const fa = familiesOf(a), fb = familiesOf(b)
  for (const f of fa) { if (fb.has(f)) { s = 0.5; break } }
  if (s < 0.25) for (const f of fa) for (const g of fb) if (REL.has(f + '|' + g)) { s = 0.25; break }
  const l = learnedLinks.get(a + '|' + b); if (l) s = Math.max(s, Math.min(0.6, l * 0.75))
  return s
}
/** interests mentioned in free text (event titles/descriptions) */
export function interestsInText(text) {
  const words = ' ' + String(text || '').toLowerCase().replace(/[^a-z0-9&+' -]+/g, ' ').replace(/\s+/g, ' ') + ' '
  const out = new Set()
  for (const t of TERMS) if (t.length > 2 && words.includes(' ' + t + ' ')) out.add(canon(t))
  return [...out]
}
export const pretty = t => String(t || '').trim()
/** canonical concept -> display label: 'film photography' -> 'Film photography', 'dj' -> 'DJ' */
// how people actually write each concept: most common spelling on profiles, set by learnLinks()
let displayOf = new Map()
export const label = c => { const d = displayOf.get(c); if (d) return d; const t = String(c || '').replace(/\b(ai|dj|edm|tv|vr|mma|bbq|diy|r&b|f1)\b/g, m => m.toUpperCase()); return t.charAt(0).toUpperCase() + t.slice(1) }

// ---------- 2. affinity (learned weights) ----------
export const HALF_LIFE = { i: 45 * 86400e3, p: 21 * 86400e3 } // interest weights fade over ~6 weeks, person weights over 3
/** weight now, given stored weight w last updated at time t */
export const decayed = (key, w, t, now = Date.now()) => w * Math.pow(0.5, (now - t) / HALF_LIFE[key[0] === 'p' ? 'p' : 'i'])
/** what a finished 1:1 call teaches, for each side. secs is real seconds (already divided by any test time scale). */
export function callLessons(secs, enderId, aId, bId, how) {
  if (how === 'disconnect' || how === 'blocked') return [] // says nothing about whether they got on
  const out = []
  if (secs >= 180) for (const [x, y] of [[aId, bId], [bId, aId]]) out.push({ user: x, about: y, person: 2, interests: 1 })
  else if (secs >= 60) for (const [x, y] of [[aId, bId], [bId, aId]]) out.push({ user: x, about: y, person: 1, interests: 0.4 })
  else if (secs < 30 && enderId) out.push({ user: enderId, about: enderId === aId ? bId : aId, person: -2.5, interests: -0.2 }) // only the person who skipped
  return out
}

// ---------- 3. scoring ----------
const tanh = Math.tanh
function interestMatch(mine, theirs) {
  let total = 0; const exact = [], close = []
  const T = [...new Set(theirs.map(canon).filter(Boolean))]
  for (const a0 of mine) {
    const a = canon(a0); if (!a) continue
    let best = 0, bb = null
    for (const b of T) { const s = sim(a, b); if (s > best) { best = s; bb = b } }
    if (best >= 1) exact.push(bb); else if (best >= 0.25) close.push([bb, a, best])
    total += best + (best >= 1 ? 0.25 : 0) // a specific shared interest is a better conversation starter than two loosely related ones
  }
  close.sort((x, y) => y[2] - x[2])
  return { total: Math.min(total, 5), exact, close }
}
/** sum of learned interest weights that apply to a list of interests */
function affinityFor(aff, theirs) {
  let s = 0; const T = [...new Set(theirs.map(canon).filter(Boolean))]
  for (const [k, w] of aff.i) { let best = 0; for (const b of T) { const x = sim(k, b); if (x > best) best = x } s += w * best }
  return s
}
const nice = c => c.replace(/\b(ai|dj|edm|tv|vr|mma|bbq|diy|r&b)\b/g, m => m.toUpperCase())
const listWords = a => a.length <= 1 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0) / 4294967295 }

/**
 * ctx = { me: {id, interests, city, country, learn}, aff: {i: Map(canon->w), p: Map(userId->w)}, follows: Set, followersOf: Map(uid->Set of their followers),
 *         affOf: uid -> {i,p} (for reciprocity), people: Map(uid -> {id,name,interests,city,country,created}), reports: Map(uid->n), now }
 */
export function scorePerson(ctx, u, opts = {}) {
  const { me, aff } = ctx
  const m = interestMatch(me.interests, u.interests)
  const why = [], L = ctx.lat && ctx.lat.g && ctx.lat.g.N ? ctx.lat : null
  let s = m.total, flags = {}
  // ---- v18: the Connection Lattice replaces flat overlap when it's available (server/lattice.js) ----
  // direct = rarity-weighted share of MY interests they have; lattice = cosine of our PPR vectors with the shared ones removed;
  // complement = learning X <-> does X, and pairs that need each other. Weights picked so one rare shared interest ~ three common ones.
  let latWhy = null
  if (L && !opts.flat) {
    const d = LAT.direct(L.g, me.interests, u.interests)
    const theirVec = L.vecOf(u.interests), lat = LAT.cosine(L.myVec, theirVec, new Set(d.shared))
    const comp = LAT.complement(me.interests, u.interests)
    // + v16's family closeness at half weight (jazz ~ music), so the lattice is never worse than the old scorer on obvious matches
    const close = m.close.reduce((a, c) => a + c[2], 0)
    s = 3 * d.v + 0.5 * Math.min(2, d.rare.length) + (d.rare.length >= 2 ? 0.5 : 0) + 2.2 * lat + 0.5 * Math.min(2, close) + 0.6 * Math.min(2, comp.length)
    const path = !d.shared.length || lat > 0.1 ? LAT.bestPath(L.g, me.interests, u.interests) : null
    if (d.rare.length) latWhy = 'You both like ' + listWords(d.rare.slice(0, 2).map(label))
    else if (path) latWhy = path.via ? `${label(path.to)} and your ${label(path.from)}: both ${path.via}` : path.src.includes('connections') ? `Into ${label(path.to)}: people into ${label(path.from)} get on with them` : `Into ${label(path.to)}, often liked with ${label(path.from)}`
    else if (comp.length) latWhy = comp[0].kind === 'learn' ? `You're learning ${label(comp[0].mine)}; they're into it` : comp[0].kind === 'teach' ? `They're learning ${label(comp[0].mine)}, which you're into` : `Your ${label(comp[0].mine)} + their ${label(comp[0].theirs)}`
    else if (d.shared.length) latWhy = 'You both like ' + listWords(d.shared.slice(0, 2).map(label))
    const mySig = LAT.signature(me.interests), theirSig = LAT.signature(u.interests)
    let fam = false; for (const x of theirSig) if (x.startsWith('fam:') && mySig.has(x)) { fam = true; break }
    flags = { direct: d.shared.length > 0, related: !d.shared.length && (lat > 0.12 || !!path), lattice: !d.shared.length && !!path, different: !fam && !d.shared.length && (u.interests || []).length > 0, lat: Math.round(lat * 100) / 100 }
    // ---- v19 Resonance on top (server/meaning.js). Interest-matching part = 0.3 x lattice + 6 x meaning + 10 x shared behaviour:
    //      the mix that predicted real new connections best on REAL data (scripts/bench-real.mjs; docs/RESONANCE_DESIGN.md).
    //      Social / place / newness / feedback below are unchanged.
    const R = ctx.res && ctx.res(u.id)
    if (R) {
      s = 0.3 * s + 6 * R.score + 10 * R.beh
      if (R.line && !d.rare.length) latWhy = R.line
      if (R.thread >= 0.55 && R.common >= 0.3) flags.different = true // one strong thing in common, otherwise a different world
      if (R.score >= 0.35 && !d.shared.length) flags.related = true
      flags.res = Math.round(R.score * 100) / 100
    }
  }
  // ---- v21: people like the people you've got on with, by meaning (server/index.js likePeople). Weight is a starting point, not measured yet.
  const like = me.learn && ctx.like ? ctx.like(u.id) : null; if (like) s += 2.5 * like.s
  const a = me.learn ? 1.5 * tanh(affinityFor(aff, u.interests) / 4) : 0; s += a
  const pw = me.learn ? (aff.p.get(u.id) || 0) : 0; s += 2 * tanh(pw / 3)
  const kept = ctx.kept ? ctx.kept(u.id) : null; if (kept) s += 0.6 + 1.5 * Math.min(4, kept.s) // the same things on both your shelves, rare ones most. Weight is a starting point, not measured yet.
  if (pw >= 1.5) why.push('You had a good chat before')
  if (kept) why.push(kept.line)
  const taste = ctx.taste ? ctx.taste(u.id) : null; if (taste) { s += 2 * taste.s; if (taste.line && !kept) why.push(taste.line) } // what you pick in Explore decides who you meet (server/feed.js)
  if (latWhy) why.push(latWhy)
  else if (m.exact.length) why.push('You both like ' + listWords(m.exact.slice(0, 2).map(label)))
  else if (m.close.length) why.push(`Into ${label(m.close[0][0])}, close to your ${label(m.close[0][1])}`)
  if (like && why.length < 2) { const n = ctx.people.get(like.id)?.name; if (n) why.push(`Into the same sort of thing as ${n}`) }
  if (ctx.follows.has(u.id)) s += 0.6
  const mutual = [...(ctx.followersOf.get(u.id) || [])].filter(x => ctx.follows.has(x) && x !== me.id)
  if (mutual.length) { s += 0.3 * Math.min(3, mutual.length); const n = ctx.people.get(mutual[0])?.name; if (n) why.push(`Followed by ${n}${mutual.length > 1 ? ` and ${mutual.length - 1} more you follow` : ''}`) }
  if (me.city && u.city && canon(u.city) === canon(me.city) && u.country === me.country) { s += 0.8; why.push('Also in ' + u.city) }
  else if (me.country && u.country === me.country) s += 0.25
  // reciprocity: would THEY want to talk to you? (their learned taste for your interests and for you)
  const theirs = ctx.affOf ? ctx.affOf(u.id) : null
  if (theirs) s += 0.5 * (1.5 * tanh(affinityFor(theirs, me.interests) / 4) + 2 * tanh((theirs.p.get(me.id) || 0) / 3))
  // fairness: new people get seen; heavily reported people sink
  if (ctx.now - (u.created || 0) < 7 * 86400e3) { s += 0.4; if (!opts.quiet && why.length < 2) why.push('New to hellosame') }
  s -= Math.min(1.2, 0.4 * (ctx.reports.get(u.id) || 0))
  if (!opts.noJitter) s += 0.3 * hash(me.id + '|' + u.id + '|' + Math.floor(ctx.now / 86400e3)) // rotates near-ties daily so the same faces aren't always first
  // "not for me" hides them from recommendations for 14 days; "more like this" is learned through affinity (server/index.js)
  const fbk = ctx.lat && ctx.lat.feedback && ctx.lat.feedback.get(u.id), hidden = !!fbk && fbk.v === 'less' && ctx.now - fbk.t < 14 * 86400e3
  const base = { s: Math.round(s * 100) / 100, why: why.slice(0, 2), direct: m.exact.length > 0, related: !m.exact.length && m.close.length > 0 }
  return ctx.lat && !opts.flat ? { ...base, ...flags, hidden, feedback: fbk ? fbk.v : '' } : base
}
export function scoreRoom(ctx, r, insiders) {
  const { me, aff } = ctx
  const tags = [...(r.tags || []), r.topic].filter(Boolean)
  const m = interestMatch(me.interests, tags), why = []
  let s = m.total + (me.learn ? 1.2 * tanh(affinityFor(aff, tags) / 4) : 0)
  const host = ctx.people.get(r.hostId)
  if (host) s += 0.5 * scorePerson(ctx, host, { noJitter: true, quiet: true }).s
  const known = insiders.filter(id => id !== me.id && (ctx.follows.has(id) || (me.learn && (aff.p.get(id) || 0) >= 1.5)))
  const alike = insiders.filter(id => id !== me.id && ctx.people.get(id) && interestMatch(me.interests, ctx.people.get(id).interests).total >= 1)
  if (known.length) { s += 0.7 * Math.min(3, known.length); const n = ctx.people.get(known[0])?.name; if (n) why.push(`${n}${known.length > 1 ? ` and ${known.length - 1} more you know` : ''} ${known.length > 1 ? 'are' : 'is'} inside`) }
  if (alike.length) { s += 0.3 * Math.min(4, alike.length); if (why.length < 2) why.push(`${alike.length} ${alike.length === 1 ? 'person' : 'people'} with your interests inside`) }
  const F = ctx.fit && ctx.fit('r:' + r.id)
  if (F) { s += 2 * F.fit; if (F.line && why.length < 2) why.push(F.line) }
  if (m.exact.length && why.length < 2) why.push('About ' + listWords(m.exact.slice(0, 2).map(nice)) + ', like you')
  else if (m.close.length && why.length < 2) why.push(`About ${nice(m.close[0][0])}, close to your ${nice(m.close[0][1])}`)
  if (host && me.learn && (aff.p.get(host.id) || 0) >= 1.5 && why.length < 2) why.push(`Hosted by ${host.name}, who you've talked to`)
  const occ = insiders.length
  if (occ >= r.capacity) s -= 3; else if (occ === 0) s -= 0.3; else s += 0.2
  if (host && me.city && host.city && canon(host.city) === canon(me.city)) { s += 0.4; if (why.length < 2) why.push('Host is in ' + host.city) }
  return { s: Math.round(s * 100) / 100, why: why.slice(0, 2) }
}
export function scorePost(ctx, p) {
  const { me, aff } = ctx
  const m = interestMatch(me.interests, p.interests || []), why = []
  let s = 0.7 * m.total + (me.learn ? 1.5 * tanh(affinityFor(aff, p.interests || []) / 4) : 0)
  if (ctx.follows.has(p.author)) { s += 1; why.push('From someone you follow') }
  else if (me.learn && (aff.p.get(p.author) || 0) >= 1.5) { s += 0.8; why.push('From someone you\u2019ve talked to') }
  const F = ctx.fit && ctx.fit('p:' + p.id) // v19: what it MEANS vs your sides
  if (F) { s += 2.5 * F.fit; if (F.line && why.length < 2) why.push(F.line) }
  if (m.exact.length && why.length < 2) why.push('Because you like ' + nice(m.exact[0]))
  else if (m.close.length && why.length < 2) why.push('Because you like ' + nice(m.close[0][1]))
  s += 0.3 * Math.log2(1 + (p.likes || 0) + (p.comments || 0))
  s -= (ctx.now - p.createdAt) / (36 * 3600e3) // a day and a half of age costs about one shared interest
  return { s: Math.round(s * 100) / 100, why: why.slice(0, 2) }
}
export function scoreEvent(ctx, e, goingIds) {
  const { me, aff } = ctx
  const topics = interestsInText(e.title + ' ' + e.description), host = ctx.people.get(e.hostId)
  const m = interestMatch(me.interests, topics), why = []
  let s = m.total + (me.learn ? 1.2 * tanh(affinityFor(aff, topics) / 4) : 0)
  if (host) s += 0.3 * interestMatch(me.interests, host.interests).total
  const F = ctx.fit && ctx.fit('e:' + e.id)
  if (F) { s += 2 * F.fit; if (F.line) why.push(F.line) }
  const friends = goingIds.filter(id => id !== me.id && (ctx.follows.has(id) || (me.learn && (aff.p.get(id) || 0) >= 1.5)))
  if (friends.length) { s += 0.7 * Math.min(3, friends.length); const n = ctx.people.get(friends[0])?.name; if (n) why.push(`${n}${friends.length > 1 ? ` and ${friends.length - 1} more you know` : ''} ${friends.length > 1 ? 'are' : 'is'} going`) }
  if (e.mode === 'in-person') {
    if (me.city && e.city && canon(e.city) === canon(me.city) && e.country === me.country) { s += 1.2; why.push('In ' + e.city) }
    else if (me.country && e.country === me.country) s += 0.3
    else if (me.country) s -= 1
  }
  if (m.exact.length && why.length < 2) why.push('About ' + listWords(m.exact.slice(0, 2).map(nice)))
  else if (m.close.length && why.length < 2) why.push(`About ${nice(m.close[0][0])}, close to your ${nice(m.close[0][1])}`)
  if (e.startsAt && e.startsAt - ctx.now < 7 * 86400e3) s += 0.3
  return { s: Math.round(s * 100) / 100, why: why.slice(0, 2) }
}
// for server/lattice.js (the Connection Lattice builds its curated backbone from these)
export const FAMILY_NAMES = Object.keys(FAMILIES)
export const RELATED_PAIRS = REL

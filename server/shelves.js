// hellosame shelves (docs/CONCEPT.md): boards: sets of up to 200 things, each with a line saying why it is there.
// CLUE: a "thing" is shared. When two people keep the same link or the same post it is ONE row in `things`, and that is what joins them.
//       The title and the line belong to the person who kept it (shelf_items), so nobody can put words on someone else's shelf.
//       A photo or a piece of writing belongs to whoever added it: when they take it off their last shelf, or leave, it is gone for everyone.
// CLUE: the key starts with the age group, so an adult and an under-18 who keep the same link never share a row.
export const MAX_THINGS = 200, MAX_SHELVES = 60

export function schema(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS things(
    id TEXT PRIMARY KEY, key TEXT NOT NULL UNIQUE, kind TEXT NOT NULL, link TEXT NOT NULL DEFAULT '', media TEXT NOT NULL DEFAULT '', words TEXT NOT NULL DEFAULT '',
    post_id TEXT REFERENCES posts(id) ON DELETE CASCADE, owner TEXT REFERENCES users(id) ON DELETE CASCADE, created_at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS shelves(
    id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, name TEXT NOT NULL, created_at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS shelf_items(
    shelf_id TEXT NOT NULL REFERENCES shelves(id) ON DELETE CASCADE, thing_id TEXT NOT NULL REFERENCES things(id) ON DELETE CASCADE,
    title TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', pos INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, PRIMARY KEY(shelf_id, thing_id));
  CREATE INDEX IF NOT EXISTS shelf_items_thing ON shelf_items(thing_id)`)
}

// the same page pasted two ways is the same thing: no tracking parts, no www, and every kind of YouTube link becomes one
const JUNK = /^(utm_\w+|fbclid|gclid|igshid|si|feature|ref|ref_src|pp|ab_channel)$/i
export function linkKey(raw) {
  let u; try { u = new URL(String(raw || '').trim()) } catch { return null }
  if (!/^https?:$/.test(u.protocol) || u.username || u.password || !u.hostname.includes('.')) return null
  const host = u.host.toLowerCase().replace(/^(www|m)\./, '')
  const yt = host === 'youtu.be' ? u.pathname.slice(1) : /^(music\.)?youtube\.com$/.test(host) ? u.searchParams.get('v') || (/^\/(?:shorts|live|embed)\/([\w-]+)/.exec(u.pathname) || [])[1] : ''
  if (yt && /^[\w-]{11}$/.test(yt)) return 'youtube:' + yt
  for (const k of [...u.searchParams.keys()]) if (JUNK.test(k)) u.searchParams.delete(k)
  u.searchParams.sort()
  const qs = u.searchParams.toString()
  return host + (u.pathname.replace(/\/+$/, '') || '/') + (qs ? '?' + qs : '')
}

// the address we store and show: without tracking parts, which can point back at the person who shared it
export function cleanLink(raw) { const u = new URL(String(raw).trim()); for (const k of [...u.searchParams.keys()]) if (JUNK.test(k)) u.searchParams.delete(k); return u.href.slice(0, 500) }

// how much two people have in common through what they keep. rows: [{ user, thing }] for the people this viewer can see.
// The fewer people keep a thing, the more it says: ln((people + 1) / (keepers + 1)).
export function kinship(rows, meId, peopleCount) {
  const keepers = new Map(), mine = new Set()
  for (const r of rows) { (keepers.get(r.thing) || keepers.set(r.thing, new Set()).get(r.thing)).add(r.user); if (r.user === meId) mine.add(r.thing) }
  const out = new Map()
  for (const t of mine) {
    const ks = keepers.get(t), w = Math.log((peopleCount + 1) / (ks.size + 1))
    for (const u of ks) if (u !== meId) { const o = out.get(u) || { s: 0, things: [] }; o.s += w; o.things.push({ id: t, w, keepers: ks.size }); out.set(u, o) }
  }
  for (const o of out.values()) o.things.sort((a, b) => b.w - a.w || (a.id < b.id ? -1 : 1))
  return out
}

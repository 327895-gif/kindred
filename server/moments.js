// hellosame moments (docs/CONCEPT.md stage 6): a line, or just "here", pinned to one second of a video. Two people who stop at the same second have something to say.
// CLUE: a moment belongs to the VIDEO, not to a page: the same YouTube video on two boards and in a post shares its moments, the way one link is one thing (linkKey).
//       The exception is a post in a private community: what is said there stays there.
// CLUE: you only ever get moments of people you can reach (age group, blocks, bans). No counts, and nobody is told how long you watched.
// CLUE: they are shown beside the player, never on it: YouTube's rules forbid drawing over it.
import { linkKey } from './shelves.js'
export const NEAR = 5, MAX_EACH = 12, MAX_AT = 12 * 3600, MAX_TEXT = 200

export const clock = s => { const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}` }
/** moments [{ at }] -> the places people stopped, in order: [{ at, list }]. A place is never longer than NEAR seconds, so a chain of moments cannot swallow a whole video */
export function stops(list) {
  const out = []
  for (const m of [...list].sort((a, b) => a.at - b.at || a.t - b.t)) { const s = out.at(-1); if (s && m.at - s.at <= NEAR) s.list.push(m); else out.push({ at: m.at, list: [m] }) }
  return out
}
/** who stopped where I did. rows: [{ user, key, at, title }] -> Map(user -> { s, line }). The fewer people stopped there, the more it says */
export function met(rows, meId, people) {
  const out = new Map(), done = new Map()
  for (const m of rows) {
    if (m.user !== meId) continue
    const who = new Set(rows.filter(r => r.key === m.key && r.user !== meId && Math.abs(r.at - m.at) <= NEAR).map(r => r.user)), s = Math.max(0, Math.log((people + 1) / (who.size + 2)))
    for (const u of who) {
      const o = out.get(u) || out.set(u, { s: 0, top: -1, line: '' }).get(u), k = u + '|' + m.key, had = done.get(k) || 0 // one video counts once, however many times you both stopped in it
      if (s > had) { o.s += s - had; done.set(k, s) }
      if (s > o.top) { o.top = s; o.line = `You both stopped at ${clock(m.at)}${m.title ? ` in \u201c${m.title.length > 40 ? m.title.slice(0, 39).trimEnd() + '\u2026' : m.title}\u201d` : ''}` }
    }
  }
  return out
}

export function schema(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS moments(
    id TEXT PRIMARY KEY, key TEXT NOT NULL, post_id TEXT REFERENCES posts(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    at INTEGER NOT NULL, text TEXT NOT NULL DEFAULT '', title TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL);
  CREATE INDEX IF NOT EXISTS moments_key ON moments(key, at);
  CREATE INDEX IF NOT EXISTS moments_user ON moments(user_id)`)
}

export function mount(app, d) {
  const { q, one, run, rid, now, clip, auth, fail, limited, reach, visiblePost, visibleThing, userRow, changed, notify, isAdmin, closeReports, modlog, allUsers } = d
  const youtube = link => { const k = linkKey(link); return k && k.startsWith('youtube:') ? k : '' }
  // the video behind a thing on a board or a post, if this person may see it: { key, post, title }
  function video(me, kind, id) {
    let title = ''
    if (kind === 'thing') {
      const t = visibleThing(me, id); if (!t) return null
      if (!t.post_id) { const own = q('SELECT s.owner o, i.title t FROM shelf_items i JOIN shelves s ON s.id=i.shelf_id WHERE i.thing_id=? ORDER BY i.created_at', t.id), can = reach(me.id), x = own.find(r => r.o === me.id) || own.find(r => can(r.o)); const key = youtube(t.link); return key ? { key, post: null, title: x?.t || '' } : null }
      id = t.post_id
    }
    const p = visiblePost(me, id); if (!p) return null
    title = p.title || clip(p.body, 100)
    const closed = p.community_id && one('SELECT visibility v FROM communities WHERE id=?', p.community_id)?.v !== 'public', yt = youtube(p.link)
    if (p.kind === 'video' && p.media) return { key: 'post:' + p.id, post: p, title }
    return yt ? { key: closed ? 'post:' + p.id : yt, post: p, title } : null
  }
  const rows = (me, key) => { const can = reach(me.id); return q('SELECT * FROM moments WHERE key=? ORDER BY at, created_at', key).filter(m => m.user_id === me.id || can(m.user_id)) }
  const view = (me, v) => ({ stops: stops(rows(me, v.key).map(m => ({ id: m.id, by: m.user_id, at: m.at, text: m.text, t: m.created_at }))) })
  const asked = req => req.params.kind === 'thing' || req.params.kind === 'post' ? req.params.kind : ''

  app.get('/api/moments/:kind/:id', auth((req, res, me) => {
    const v = asked(req) && video(me, asked(req), String(req.params.id)); if (!v) return fail(res, 404, 'That video isn\u2019t here.')
    res.json(view(me, v))
  }))
  app.post('/api/moments/:kind/:id', auth((req, res, me) => {
    const v = asked(req) && video(me, asked(req), String(req.params.id)); if (!v) return fail(res, 404, 'That video isn\u2019t here.')
    const at = Math.floor(Number(req.body.at)), text = clip(req.body.text, MAX_TEXT); if (typeof req.body.at !== 'number' || !(at >= 0 && at <= MAX_AT)) return fail(res, 400, 'Press Play first, so it knows where you are.')
    if (limited(req, 'moment:' + me.id, 60, 3600e3)) return fail(res, 429, 'You\u2019ve stopped in a lot of places in the last hour. Try again later.')
    const mine = q('SELECT * FROM moments WHERE key=? AND user_id=?', v.key, me.id), here = mine.find(m => Math.abs(m.at - at) <= NEAR && (!m.text || !text))
    if (here) { if (text) run('UPDATE moments SET text=?, at=? WHERE id=?', text, at, here.id) } // you were already here: the words join the stop, and "here" twice is once
    else {
      if (mine.length >= MAX_EACH) return fail(res, 400, `${MAX_EACH} places in one video is the most. Take one of yours down first.`)
      const id = rid(7); run('INSERT INTO moments(id,key,post_id,user_id,at,text,title,created_at) VALUES(?,?,?,?,?,?,?,?)', id, v.key, v.key.startsWith('post:') ? v.post.id : null, me.id, at, text, clip(v.title, 100), now())
      // people who stopped here before, once per person and video a day; whoever put the video up, the way a comment tells them
      const told = new Set([me.id])
      for (const m of rows(me, v.key)) {
        if (told.has(m.user_id) || Math.abs(m.at - at) > NEAR) continue; told.add(m.user_id)
        const them = userRow(m.user_id), ref = req.params.kind === 'thing' ? (visibleThing(them, req.params.id) ? 'thing:' + req.params.id : '') : visiblePost(them, v.post.id) ? 'post:' + v.post.id : ''
        if (ref && !one("SELECT 1 x FROM notifications WHERE user_id=? AND by_id=? AND kind='moment' AND ref=? AND created_at>?", m.user_id, me.id, ref, now() - 864e5)) notify(m.user_id, 'moment', `${me.name} stopped where you did, at ${clock(m.at)}`, text || v.title, ref, me.id)
      }
      if (v.post && !told.has(v.post.author)) notify(v.post.author, 'reply', `${me.name} stopped at ${clock(at)} in your video`, text, v.post.id, me.id)
    }
    changed(allUsers()); res.json({ ok: true, ...view(me, v) })
  }))
  app.delete('/api/moments/:id', auth((req, res, me) => {
    if (!run('DELETE FROM moments WHERE id=? AND user_id=?', req.params.id, me.id).changes) return fail(res, 404, 'That is gone.')
    changed(allUsers()); res.json({ ok: true })
  }))
  function reported(id) { const m = one('SELECT * FROM moments WHERE id=?', id); return m ? { owner: m.user_id, name: `At ${clock(m.at)} in \u201c${m.title || 'a video'}\u201d`, description: [m.text, m.key.startsWith('youtube:') ? 'https://youtu.be/' + m.key.slice(8) : ''].filter(Boolean).join('\n'), images: [] } : null }
  app.delete('/api/admin/moments/:id', auth((req, res, me) => {
    if (!isAdmin(me)) return fail(res, 403, 'Not allowed.')
    const m = reported(req.params.id); if (!m) return fail(res, 404, 'That is gone.')
    run('DELETE FROM moments WHERE id=?', req.params.id); closeReports('moment', req.params.id, 'removed', me.id); modlog(me.id, 'moment removed', 'person:' + m.owner, m.name)
    notify(m.owner, 'moderation', 'A moderator removed something of yours', m.name, ''); changed(allUsers()); res.json({ ok: true })
  }))
  // for matching: my stops and everyone's near them. name = people this viewer can see, postIds = posts they can open
  const shared = (name, postIds, meId, people) => { const keys = q('SELECT DISTINCT key k FROM moments WHERE user_id=?', meId).map(r => r.k).filter(k => !k.startsWith('post:') || postIds.has(k.slice(5))); return keys.length ? met(keys.flatMap(k => q('SELECT user_id user, key, at, title FROM moments WHERE key=?', k)).filter(r => name[r.user]), meId, people) : new Map() }
  return { shared, reported }
}

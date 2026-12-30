// hellosame profiles (docs/DESIGN.md "Profile"): the guestbook, what someone has on right now, and following a board.
// CLUE: a guestbook is a way to reach someone, so it follows the same rules as messages: age groups, blocks, verified email, and teens only when both follow each other.
//       Its owner can take anything down or close it; closing keeps what is there. Blocking takes both people's pages out of each other's book for good.
// CLUE: "on" ends by itself after two weeks. Nothing says somebody is playing something they put down months ago.
// CLUE: what you have on also helps you meet people: two people with the same thing on are joined the way a shared board joins them (joined() -> kinship in index.js).
//       "The same" means the same link, or the same words. There is no list of games or genres and there must never be one.
import { linkKey, cleanLink } from './shelves.js'
import { cleanStroke, toSvg } from './places.js'
export const MAX_LINES = 500, MAX_ON = 4, MAX_KEPT = 60, STAYS_ON = 14 * 864e5, MAX_LINE_STROKES = 200, MAX_POINTS = 12000
const DAY = 864e5

export const sameName = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
/** strokes from a browser -> clean strokes, [] when there are none, null when they make no sense */
export function cleanDrawing(list) {
  if (list === undefined || list === null) return []
  if (!Array.isArray(list) || list.length > MAX_LINE_STROKES) return null
  const out = list.map(cleanStroke); if (out.some(s => !s) || out.reduce((n, s) => n + s.p.length, 0) > MAX_POINTS) return null
  return out
}

export function schema(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS guest_lines(
    id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, author TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    text TEXT NOT NULL DEFAULT '', drawing TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS playing(
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, title TEXT NOT NULL, name TEXT NOT NULL, link TEXT NOT NULL DEFAULT '', key TEXT NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '', on_at INTEGER NOT NULL, ended INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE IF NOT EXISTS board_follows(
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, shelf_id TEXT NOT NULL REFERENCES shelves(id) ON DELETE CASCADE, created_at INTEGER NOT NULL, PRIMARY KEY(user_id, shelf_id));
  CREATE INDEX IF NOT EXISTS guest_lines_owner ON guest_lines(owner, created_at);
  CREATE INDEX IF NOT EXISTS playing_user ON playing(user_id, on_at);
  CREATE INDEX IF NOT EXISTS board_follows_shelf ON board_follows(shelf_id)`)
}

export function mount(app, d) {
  const { q, one, run, rid, now, clip, auth, fail, limited, gate, bandOf, reach, push, changed, notify, isAdmin, closeReports, modlog, settingsOf, allUsers } = d
  const person = id => one('SELECT * FROM users WHERE id=? AND banned=0', String(id || '').toLowerCase())
  const follows = (a, b) => !!one('SELECT 1 x FROM follows WHERE follower=? AND followee=?', a, b)
  const bookChanged = owner => push(allUsers(), { type: 'guestbook-changed', id: owner })
  // the same notice twice in a day tells nobody anything new
  const tellOnce = (to, kind, title, text, ref, by) => { if (!one('SELECT 1 x FROM notifications WHERE user_id=? AND kind=? AND ref=? AND title=? AND created_at>?', to, kind, ref, clip(title, 120), now() - DAY)) notify(to, kind, title, text, ref, by) }

  // ---- guestbook ----
  function whyNot(me, owner) { // '' = go ahead
    if (owner.id === me.id) return 'This is where other people write to you.'
    if (settingsOf(owner).guestbookOpen === false) return 'This guestbook is closed right now.'
    if (bandOf(me) === 'teen' && !(follows(me.id, owner.id) && follows(owner.id, me.id))) return 'You can write to people who follow you back.'
    return ''
  }
  app.get('/api/people/:id/guestbook', auth((req, res, me) => {
    const o = person(req.params.id), can = reach(me.id); if (!o || !can(o.id)) return fail(res, 404, 'This person isn\u2019t here.')
    const why = whyNot(me, o)
    res.json({ owner: o.id, open: settingsOf(o).guestbookOpen !== false, can: !why, why,
      lines: q('SELECT id, author, text, drawing, created_at FROM guest_lines WHERE owner=? ORDER BY created_at DESC, rowid DESC', o.id).filter(l => can(l.author)).map(l => ({ id: l.id, by: l.author, text: l.text, drawing: l.drawing ? `/api/guestbook/${l.id}/drawing.svg` : '', t: l.created_at })) })
  }))
  app.get('/api/guestbook/:id/drawing.svg', auth((req, res, me) => {
    const l = one('SELECT * FROM guest_lines WHERE id=?', req.params.id), can = l && reach(me.id)
    if (!l || !l.drawing || !(isAdmin(me) || (can(l.owner) && can(l.author)))) return fail(res, 404, 'Not found.')
    res.setHeader('Cache-Control', 'private, no-cache'); res.type('image/svg+xml').send(toSvg(JSON.parse(l.drawing)))
  }))
  app.post('/api/people/:id/guestbook', auth((req, res, me) => {
    if (gate(res, me, 'message')) return
    const o = person(req.params.id); if (!o || !reach(me.id)(o.id)) return fail(res, 404, 'This person isn\u2019t here.')
    const why = whyNot(me, o); if (why) return fail(res, 403, why)
    const text = clip(req.body.text, 500), drawing = cleanDrawing(req.body.drawing)
    if (!drawing) return fail(res, 400, 'That drawing is too big to keep. Try a simpler one.')
    if (!text && !drawing.length) return fail(res, 400, 'Write or draw something first.')
    if (one('SELECT COUNT(*) n FROM guest_lines WHERE owner=? AND author=? AND created_at>?', o.id, me.id, now() - DAY).n >= 3) return fail(res, 429, 'You\u2019ve written here three times today. Leave some room for others.')
    if (one('SELECT COUNT(*) n FROM guest_lines WHERE owner=?', o.id).n >= MAX_LINES) return fail(res, 400, 'This guestbook is full.')
    if (limited(req, 'guest:' + me.id, 20, 3600e3)) return fail(res, 429, 'You\u2019ve signed a lot of guestbooks in the last hour. Try again later.')
    const id = rid(7); run('INSERT INTO guest_lines(id,owner,author,text,drawing,created_at) VALUES(?,?,?,?,?,?)', id, o.id, me.id, text, drawing.length ? JSON.stringify(drawing) : '', now())
    notify(o.id, 'guestbook', me.name + (text ? ' wrote in your guestbook' : ' drew in your guestbook'), text, o.id, me.id); bookChanged(o.id); res.json({ ok: true, id })
  }))
  app.delete('/api/guestbook/:id', auth((req, res, me) => {
    const l = one('SELECT * FROM guest_lines WHERE id=?', req.params.id); if (!l || (l.owner !== me.id && l.author !== me.id)) return fail(res, 404, 'That is gone.')
    run('DELETE FROM guest_lines WHERE id=?', l.id); bookChanged(l.owner); res.json({ ok: true })
  }))

  // ---- playing now: whatever someone has on, a game, a record, a show ----
  const isOn = r => !r.ended && now() - r.on_at < STAYS_ON
  const trim = uid => q('SELECT * FROM playing WHERE user_id=? ORDER BY on_at DESC, rowid DESC', uid).forEach((r, i) => { if (i >= MAX_KEPT) run('DELETE FROM playing WHERE id=?', r.id) })
  const endOld = uid => q('SELECT * FROM playing WHERE user_id=? ORDER BY on_at DESC, rowid DESC', uid).filter(isOn).slice(MAX_ON).forEach(r => run('UPDATE playing SET ended=1 WHERE id=?', r.id))
  app.get('/api/people/:id/playing', auth((req, res, me) => {
    const o = person(req.params.id), can = reach(me.id); if (!o || !can(o.id)) return fail(res, 404, 'This person isn\u2019t here.')
    const all = q('SELECT * FROM playing ORDER BY on_at DESC, rowid DESC')
    res.json({ owner: o.id, items: all.filter(r => r.user_id === o.id).map(r => ({ id: r.id, title: r.title, link: r.link, note: r.note, on: isOn(r), t: r.on_at,
      also: [...new Set(all.filter(x => x.user_id !== o.id && ((r.key && x.key === r.key) || x.name === r.name)).map(x => x.user_id))].filter(can).slice(0, 8) })) })
  }))
  app.post('/api/me/playing', auth((req, res, me) => {
    const title = clip(req.body.title, 100), note = clip(req.body.note, 200), raw = clip(req.body.link, 500), key = raw ? linkKey(raw) : '', name = sameName(title) || title.toLowerCase()
    if (!title) return fail(res, 400, 'Say what it is.'); if (key === null) return fail(res, 400, 'That doesn\u2019t look like a web link. It should start with https://')
    if (limited(req, 'playing:' + me.id, 40, 3600e3)) return fail(res, 429, 'That\u2019s a lot of changes in an hour. Try again later.')
    run('DELETE FROM playing WHERE user_id=? AND name=?', me.id, name) // the same thing again moves up instead of showing twice
    const id = rid(7); run('INSERT INTO playing(id,user_id,title,name,link,key,note,on_at) VALUES(?,?,?,?,?,?,?,?)', id, me.id, title, name, raw ? cleanLink(raw) : '', key, note, now())
    endOld(me.id); trim(me.id); changed(allUsers()); res.json({ ok: true, id })
  }))
  app.patch('/api/me/playing/:id', auth((req, res, me) => {
    const r = one('SELECT * FROM playing WHERE id=? AND user_id=?', req.params.id, me.id); if (!r) return fail(res, 404, 'That is gone.')
    if (req.body.on) { run('UPDATE playing SET ended=0, on_at=? WHERE id=?', now(), r.id); endOld(me.id) } else run('UPDATE playing SET ended=1 WHERE id=?', r.id)
    changed(allUsers()); res.json({ ok: true })
  }))
  app.delete('/api/me/playing/:id', auth((req, res, me) => {
    if (!run('DELETE FROM playing WHERE id=? AND user_id=?', req.params.id, me.id).changes) return fail(res, 404, 'That is gone.')
    changed(allUsers()); res.json({ ok: true })
  }))
  const onNow = name => q('SELECT * FROM playing WHERE ended=0 AND on_at>? ORDER BY on_at DESC, rowid DESC', now() - STAYS_ON).filter(r => name[r.user_id])
  // { person: what they put on last } for everyone this viewer can see
  const allOn = name => onNow(name).map(r => ({ user: r.user_id, text: r.title }))
  const latest = name => { const out = {}; for (const r of onNow(name)) out[r.user_id] ||= r.title; return out }
  // rows for kinship: each thing I have on, and everyone with the same link or the same words on. Seen from me only: A = B and B = C does not make A = C
  function joined(name, meId) {
    const rows = onNow(name), out = []
    for (const m of rows) if (m.user_id === meId) for (const r of rows) if (r === m || (r.user_id !== meId && ((m.key && r.key === m.key) || r.name === m.name))) out.push({ user: r.user_id, thing: 'on:' + m.id, title: m.title })
    return out
  }

  // ---- following a board ----
  app.post('/api/shelves/:id/follow', auth((req, res, me) => {
    const s = one('SELECT * FROM shelves WHERE id=?', req.params.id); if (!s || !reach(me.id)(s.owner)) return fail(res, 404, 'That board is gone.')
    if (s.owner === me.id) return fail(res, 400, 'This one is yours.')
    if (limited(req, 'follow:' + me.id, 120, 3600e3)) return fail(res, 429, 'You\u2019ve followed a lot in the last hour. Try again later.')
    if (!req.body.on) run('DELETE FROM board_follows WHERE user_id=? AND shelf_id=?', me.id, s.id)
    else if (run('INSERT OR IGNORE INTO board_follows VALUES(?,?,?)', me.id, s.id, now()).changes) tellOnce(s.owner, 'board', `${me.name} follows your board \u201c${s.name}\u201d`, '', s.id, me.id)
    changed([me.id]); res.json({ ok: true })
  }))
  const boardsOf = uid => q('SELECT shelf_id s FROM board_follows WHERE user_id=? ORDER BY created_at DESC', uid).map(r => r.s)
  // something new on a board: one notice per board until it is read, however much goes up
  function added(shelf, by, what, canSee) {
    for (const { u } of q('SELECT user_id u FROM board_follows WHERE shelf_id=?', shelf.id)) {
      if (!reach(u)(by.id) || !canSee(u) || one("SELECT 1 x FROM notifications WHERE user_id=? AND kind='board' AND ref=? AND read=0", u, shelf.id)) continue
      notify(u, 'board', `${by.name} added to \u201c${shelf.name}\u201d`, what, shelf.id, by.id)
    }
  }

  // two people who blocked each other
  function apart(a, b) {
    if (run('DELETE FROM guest_lines WHERE (owner=? AND author=?) OR (owner=? AND author=?)', a, b, b, a).changes) { bookChanged(a); bookChanged(b) }
    for (const [x, y] of [[a, b], [b, a]]) run('DELETE FROM board_follows WHERE user_id=? AND shelf_id IN (SELECT id FROM shelves WHERE owner=?)', x, y)
  }

  // ---- reports: 'guest-line' and 'playing' ----
  function reported(type, id) {
    if (type === 'guest-line') { const l = one('SELECT * FROM guest_lines WHERE id=?', id); return l ? { owner: l.author, name: 'Written in @' + l.owner + '\u2019s guestbook', description: l.text, images: l.drawing ? [`/api/guestbook/${l.id}/drawing.svg`] : [] } : null }
    const r = type === 'playing' && one('SELECT * FROM playing WHERE id=?', id); return r ? { owner: r.user_id, name: r.title, description: ['Playing now, on their profile', r.note, r.link].filter(Boolean).join('\n'), images: [] } : null
  }
  app.delete('/api/admin/profile/:type/:id', auth((req, res, me) => {
    const { type, id } = req.params; if (!isAdmin(me)) return fail(res, 403, 'Not allowed.')
    const r = reported(type, id); if (!r) return fail(res, 404, 'That is gone.')
    const book = type === 'guest-line' ? one('SELECT owner o FROM guest_lines WHERE id=?', id).o : ''
    run(`DELETE FROM ${book ? 'guest_lines' : 'playing'} WHERE id=?`, id)
    closeReports(type, id, 'removed', me.id); modlog(me.id, type + ' removed', 'person:' + r.owner, r.name); notify(r.owner, 'moderation', 'A moderator removed something of yours', r.name, '')
    book ? bookChanged(book) : changed(allUsers()); res.json({ ok: true })
  }))
  return { latest, allOn, joined, boardsOf, added, apart, reported }
}

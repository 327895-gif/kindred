// hellosame rooms inside a community (docs/DESIGN.md "Communities"). Code says "place" because "room" already means a video room.
// A place has one thing in the middle that people do together (board | queue | drawing) and talk beside it. It works with LIVE_ENABLED off: no cameras here.
// CLUE: every community has one main place. Its talk is the community's old chat (community_messages rows with place=''), so nothing was lost.
// CLUE: size on the floor plan = how many different people went in this week. It is never shown as a number.
//       A place nobody has touched for two weeks is put away: still there, listed small, and saying anything in it brings it back.
// CLUE: who is inside right now lives in memory only (conn.place) and is shown only for people who switched on showInRooms.
import { linkKey, cleanLink } from './shelves.js'
export const MIDDLES = ['board', 'queue', 'drawing'], MAX_OPEN = 12, MAX_ITEMS = 200, MAX_STROKES = 2500
const DAY = 864e5, AWAY = 14 * DAY, W = 1000, H = 625

/** a stroke from a browser -> { c, w, p } with whole numbers inside the page, or null */
export function cleanStroke(s) {
  if (!s || !/^#[0-9a-f]{6}$/i.test(String(s.c)) || !Array.isArray(s.p) || s.p.length < 2 || s.p.length > 600 || s.p.length % 2 || !s.p.every(Number.isFinite)) return null
  return { c: s.c.toLowerCase(), w: Math.min(60, Math.max(1, Math.round(Number(s.w) || 4))), p: s.p.map((v, i) => Math.min(i % 2 ? H : W, Math.max(0, Math.round(v)))) }
}
export const toSvg = strokes => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#f4f1ea"/>${strokes.map(s => `<polyline points="${(s.p.length === 2 ? [...s.p, ...s.p] : s.p).join(' ')}" fill="none" stroke="${s.c}" stroke-width="${s.w}" stroke-linecap="round" stroke-linejoin="round"/>`).join('')}</svg>`
export const sizeOf = people => people >= 5 ? 3 : people >= 2 ? 2 : 1

export function schema(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS places(
    id TEXT PRIMARY KEY, community_id TEXT NOT NULL REFERENCES communities(id) ON DELETE CASCADE, name TEXT NOT NULL, middle TEXT NOT NULL, main INTEGER NOT NULL DEFAULT 0,
    opener TEXT REFERENCES users(id) ON DELETE SET NULL, created_at INTEGER NOT NULL, last_at INTEGER NOT NULL, playing TEXT NOT NULL DEFAULT '', playing_at INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE IF NOT EXISTS place_items(
    id TEXT PRIMARY KEY, place_id TEXT NOT NULL REFERENCES places(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL, title TEXT NOT NULL DEFAULT '', link TEXT NOT NULL DEFAULT '', media TEXT NOT NULL DEFAULT '', words TEXT NOT NULL DEFAULT '', stroke TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS place_visits(place_id TEXT NOT NULL REFERENCES places(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, at INTEGER NOT NULL, PRIMARY KEY(place_id, user_id));
  CREATE INDEX IF NOT EXISTS places_community ON places(community_id);
  CREATE INDEX IF NOT EXISTS place_items_place ON place_items(place_id, created_at)`)
  if (!db.prepare('PRAGMA table_info(community_messages)').all().some(c => c.name === 'place')) db.exec("ALTER TABLE community_messages ADD COLUMN place TEXT NOT NULL DEFAULT ''")
  db.exec(`INSERT OR IGNORE INTO places(id,community_id,name,middle,main,opener,created_at,last_at) SELECT 'm-' || id, id, 'Front room', 'board', 1, NULL, created_at, created_at FROM communities`)
}

export function mount(app, d) {
  const { q, one, run, rid, now, clip, auth, fail, limited, isMember, canEnter, reach, saveImage, rmFile, conns, send, changed, notify, isAdmin, closeReports, modlog, shows } = d
  const placeRow = id => one('SELECT * FROM places WHERE id=?', String(id || ''))
  const talkKey = p => p.main ? '' : p.id
  const manages = (me, cid) => !!one("SELECT 1 x FROM community_members WHERE community_id=? AND user_id=? AND status='member' AND role IN ('owner','mod')", cid, me.id)
  const enter = (me, id) => { const p = placeRow(id); return p && isMember(p.community_id, me.id) && canEnter(me, p.community_id) ? p : null }
  const members = cid => q("SELECT user_id u FROM community_members WHERE community_id=? AND status='member'", cid).map(r => r.u)
  const drop = id => { const files = q("SELECT media m FROM place_items WHERE place_id=? AND media<>''", id); run('DELETE FROM community_messages WHERE place=?', id); run('DELETE FROM places WHERE id=?', id); files.forEach(f => rmFile(f.m)) }

  // ---- telling people ----
  const waiting = new Map() // the floor plan redraws at most every 1.5 s, however fast people draw
  const planChanged = cid => { if (!waiting.has(cid)) waiting.set(cid, setTimeout(() => { waiting.delete(cid); changed(members(cid)) }, 1500)) }
  function touched(p, by) {
    run('UPDATE places SET last_at=? WHERE id=?', now(), p.id); inside(p.id, by); planChanged(p.community_id)
  }
  function inside(id, by) { const ok = new Map(); for (const c of conns.values()) if (c.place === id) { if (!ok.has(c.user.id)) ok.set(c.user.id, !by || by === c.user.id || reach(c.user.id)(by)); if (ok.get(c.user.id)) send(c, { type: 'place-changed', id }) } }
  function hereFor(uid, cid) {
    const can = reach(uid), out = {}
    for (const c of conns.values()) if (c.place && c.placeIn === cid && (c.user.id === uid || (shows(c.user.id) && can(c.user.id)))) { const l = out[c.place] ||= []; if (!l.includes(c.user.id)) l.push(c.user.id) }
    return out
  }
  function tellHere(cid) { const m = new Set(members(cid)), made = new Map(); for (const c of conns.values()) if (m.has(c.user.id)) { if (!made.has(c.user.id)) made.set(c.user.id, hereFor(c.user.id, cid)); send(c, { type: 'here', community: cid, places: made.get(c.user.id) }) } }
  function walk(conn, id) { // '' = left. Called by the socket, and again when it closes.
    const me = one('SELECT * FROM users WHERE id=?', conn.user.id), p = id && me ? enter(me, id) : null, was = conn.placeIn
    if ((conn.place || '') === (p ? p.id : '')) return
    conn.place = p ? p.id : ''; conn.placeIn = p ? p.community_id : ''
    if (p) run('INSERT INTO place_visits VALUES(?,?,?) ON CONFLICT(place_id,user_id) DO UPDATE SET at=excluded.at', p.id, me.id, now())
    if (was && was !== conn.placeIn) tellHere(was)
    if (conn.placeIn) tellHere(conn.placeIn)
  }
  const welcome = conn => { for (const r of q("SELECT community_id c FROM community_members WHERE user_id=? AND status='member'", conn.user.id)) { const h = hereFor(conn.user.id, r.c); if (Object.keys(h).length) send(conn, { type: 'here', community: r.c, places: h }) } }
  // someone left, was blocked, or changed their mind about being seen
  const recheck = uid => { for (const c of conns.values()) if (c.user.id === uid && c.place) { if (!isMember(c.placeIn, uid)) { walk(c, ''); send(c, { type: 'place-gone' }) } else tellHere(c.placeIn) } }

  // ---- the floor plan: { community: [place] }, for communities this viewer can see. name = people they can reach ----
  function plans(groups, name, joined) {
    const see = new Map(groups.filter(g => g.visibility === 'public' || joined.includes(g.id)).map(g => [g.id, []]))
    const went = new Map(q('SELECT place_id p, COUNT(*) n FROM place_visits WHERE at>? GROUP BY place_id', now() - 7 * DAY).map(r => [r.p, r.n]))
    for (const p of q('SELECT * FROM places ORDER BY main DESC, last_at DESC')) {
      const list = see.get(p.community_id); if (!list || (p.opener && !name[p.opener])) continue
      const shown = p.middle === 'drawing' ? [] : q('SELECT * FROM place_items WHERE place_id=? ORDER BY created_at DESC LIMIT 12', p.id).filter(i => name[i.user_id])
      const said = joined.includes(p.community_id) ? q('SELECT author, text FROM community_messages WHERE community_id=? AND place=? ORDER BY id DESC LIMIT 10', p.community_id, talkKey(p)).find(m => name[m.author]) : null
      const play = p.playing && shown.find(i => i.id === p.playing)
      list.push({ id: p.id, name: p.name, middle: p.middle, main: !!p.main, size: p.main ? Math.max(2, sizeOf(went.get(p.id) || 0)) : sizeOf(went.get(p.id) || 0), away: !p.main && now() - p.last_at > AWAY,
        pics: shown.filter(i => i.media).slice(0, 4).map(i => '/uploads/' + i.media), lines: (play ? [play, ...shown.filter(i => i !== play)] : shown).filter(i => !i.media).slice(0, 4).map(i => i.title || i.words.slice(0, 90)),
        drawing: p.middle === 'drawing' && one('SELECT 1 x FROM place_items WHERE place_id=? LIMIT 1', p.id) ? `/api/places/${p.id}/drawing.svg?v=${p.last_at}` : '', said: said ? { by: said.author, text: said.text.slice(0, 120) } : null })
    }
    return Object.fromEntries(see)
  }

  // ---- routes ----
  app.post('/api/communities/:id/places', auth((req, res, me) => {
    const cid = String(req.params.id); if (!isMember(cid, me.id) || !canEnter(me, cid)) return fail(res, 403, 'Join the community first.')
    const name = clip(req.body.name, 40), first = clip(req.body.first, 500), middle = String(req.body.middle)
    if (!name) return fail(res, 400, 'Give the room a name.'); if (!MIDDLES.includes(middle)) return fail(res, 400, 'Choose what goes in the middle.')
    if (!first) return fail(res, 400, 'Say the first thing, so nobody walks into an empty room.')
    if (one('SELECT 1 x FROM places WHERE community_id=? AND lower(name)=lower(?)', cid, name)) return fail(res, 400, 'There is already a room with that name.')
    if (one('SELECT COUNT(*) n FROM places WHERE community_id=? AND (main=1 OR last_at>?)', cid, now() - AWAY).n >= MAX_OPEN) return fail(res, 400, `${MAX_OPEN} rooms are open, which is the most. Rooms nobody uses are put away after two weeks.`)
    if (limited(req, 'place:' + me.id, 5, DAY)) return fail(res, 429, 'You\u2019ve opened a lot of rooms today. Try again tomorrow.')
    const id = rid(7); run('INSERT INTO places(id,community_id,name,middle,opener,created_at,last_at) VALUES(?,?,?,?,?,?,?)', id, cid, name, middle, me.id, now(), now())
    run('INSERT INTO community_messages(community_id,author,text,created_at,place) VALUES(?,?,?,?,?)', cid, me.id, first, now(), id)
    changed(members(cid)); res.json({ id })
  }))
  app.get('/api/places/:id', auth((req, res, me) => {
    const p = enter(me, req.params.id); if (!p) return fail(res, 404, 'You can\u2019t get into this room.')
    const can = reach(me.id), items = q('SELECT * FROM place_items WHERE place_id=? ORDER BY created_at, rowid', p.id).filter(i => can(i.user_id)), mod = manages(me, p.community_id)
    res.json({ id: p.id, community: p.community_id, name: p.name, middle: p.middle, main: !!p.main, manage: mod, mine: p.opener === me.id,
      items: items.filter(i => i.kind !== 'stroke').map(i => ({ id: i.id, by: i.user_id, kind: i.kind, title: i.title, link: i.link, media: i.media ? '/uploads/' + i.media : '', words: i.words, yt: (/^youtube:(.+)$/.exec(linkKey(i.link) || '') || [])[1] || '' })),
      strokes: items.filter(i => i.kind === 'stroke').map(i => ({ id: i.id, by: i.user_id, ...JSON.parse(i.stroke) })),
      talk: q('SELECT * FROM (SELECT * FROM community_messages WHERE community_id=? AND place=? ORDER BY id DESC LIMIT 200) ORDER BY id', p.community_id, talkKey(p)).filter(m => can(m.author)).map(m => ({ id: m.id, by: m.author, text: m.text, t: m.created_at })),
      playing: items.some(i => i.id === p.playing) ? p.playing : '', playingFor: p.playing ? Math.max(0, Math.floor((now() - p.playing_at) / 1000)) : 0 })
  }))
  app.get('/api/places/:id/drawing.svg', auth((req, res, me) => {
    const p = placeRow(req.params.id), c = p && one('SELECT visibility v FROM communities WHERE id=?', p.community_id)
    if (!p || !(isAdmin(me) || (canEnter(me, p.community_id) && (c.v === 'public' || isMember(p.community_id, me.id))))) return fail(res, 404, 'Not found.')
    const can = isAdmin(me) ? () => true : reach(me.id)
    res.setHeader('Cache-Control', 'private, no-cache'); res.type('image/svg+xml').send(toSvg(q("SELECT user_id u, stroke s FROM place_items WHERE place_id=? AND kind='stroke' ORDER BY created_at, rowid", p.id).filter(r => can(r.u)).map(r => JSON.parse(r.s))))
  }))
  app.post('/api/places/:id/talk', auth((req, res, me) => {
    const p = enter(me, req.params.id); if (!p) return fail(res, 404, 'You can\u2019t get into this room.')
    const text = clip(req.body.text, 1000); if (!text) return fail(res, 400, 'Write a message first.')
    if (limited(req, 'talk:' + me.id, 60, 300e3)) return fail(res, 429, 'Slow down a little.')
    run('INSERT INTO community_messages(community_id,author,text,created_at,place) VALUES(?,?,?,?,?)', p.community_id, me.id, text, now(), talkKey(p)); touched(p, me.id); res.json({ ok: true })
  }))
  app.post('/api/places/:id/things', auth((req, res, me) => {
    const p = enter(me, req.params.id); if (!p) return fail(res, 404, 'You can\u2019t get into this room.')
    const b = req.body || {}, n = one('SELECT COUNT(*) n FROM place_items WHERE place_id=?', p.id).n, put = (kind, f) => { const id = rid(7); run('INSERT INTO place_items(id,place_id,user_id,kind,title,link,media,words,stroke,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)', id, p.id, me.id, kind, clip(b.title, 100), f.link || '', f.media || '', f.words || '', f.stroke || '', now()); touched(p, me.id); res.json({ ok: true, id }) }
    if (p.middle === 'drawing') {
      const s = cleanStroke(b.stroke); if (!s) return fail(res, 400, 'That line could not be drawn.')
      if (n >= MAX_STROKES) return fail(res, 400, 'This page is full. Whoever opened the room can start a new one.')
      if (limited(req, 'draw:' + me.id, 600, 600e3)) return fail(res, 429, 'Slow down a little.')
      return put('stroke', { stroke: JSON.stringify(s) })
    }
    if (n >= MAX_ITEMS) return fail(res, 400, `This room holds ${MAX_ITEMS} things. Take something down first.`)
    if (limited(req, 'put:' + me.id, 60, 3600e3)) return fail(res, 429, 'You\u2019ve put up a lot in the last hour. Try again later.')
    if (b.link) {
      const k = linkKey(b.link); if (!k) return fail(res, 400, 'That doesn\u2019t look like a web link. It should start with https://')
      if (!clip(b.title, 100)) return fail(res, 400, 'Give the link a short name, so people know what it is.')
      if (q("SELECT link l FROM place_items WHERE place_id=? AND link<>''", p.id).some(r => linkKey(r.l) === k)) return fail(res, 400, 'That is already in this room.')
      return put('link', { link: cleanLink(b.link) })
    }
    if (p.middle === 'queue') return fail(res, 400, 'Paste a link to something to listen to.')
    if (b.media) { const media = saveImage(b.media, 5 << 20); return media ? put('photo', { media }) : fail(res, 400, 'Photos must be PNG, JPEG, GIF or WebP under 5 MB.') }
    const words = clip(b.words, 600); return words ? put('words', { words }) : fail(res, 400, 'Add a link, a photo or some words.')
  }))
  app.post('/api/places/:id/play', auth((req, res, me) => { // after = what I was hearing: ten people finishing a song together skip once, not ten times
    const p = enter(me, req.params.id), id = String(req.body.id || ''); if (!p || p.middle !== 'queue') return fail(res, 404, 'You can\u2019t get into this room.')
    if ('after' in req.body && req.body.after !== p.playing) return res.json({ ok: true })
    const next = id ? one("SELECT user_id u FROM place_items WHERE id=? AND place_id=?", id, p.id) : null; if (id && !(next && reach(me.id)(next.u))) return fail(res, 404, 'That is gone.')
    if (limited(req, 'play:' + me.id, 60, 600e3)) return fail(res, 429, 'Slow down a little.')
    run('UPDATE places SET playing=?, playing_at=? WHERE id=?', id, now(), p.id); touched(p); res.json({ ok: true })
  }))
  function dropItem(i, p) { rmFile(i.media); run('DELETE FROM place_items WHERE id=?', i.id); run("UPDATE places SET playing='' WHERE id=? AND playing=?", p.id, i.id); inside(p.id); planChanged(p.community_id) }
  app.delete('/api/places/:id/things/:thing', auth((req, res, me) => {
    const p = enter(me, req.params.id), i = p && one('SELECT * FROM place_items WHERE id=? AND place_id=?', req.params.thing, p.id); if (!i) return fail(res, 404, 'That is gone.')
    if (i.user_id !== me.id && !manages(me, p.community_id)) return fail(res, 403, 'Only the person who put it there can take it down.')
    dropItem(i, p); res.json({ ok: true })
  }))
  app.delete('/api/places/:id/talk/:line', auth((req, res, me) => {
    const p = enter(me, req.params.id), m = p && one('SELECT * FROM community_messages WHERE id=? AND community_id=? AND place=?', Number(req.params.line), p.community_id, talkKey(p)); if (!m) return fail(res, 404, 'That is gone.')
    if (m.author !== me.id && !manages(me, p.community_id)) return fail(res, 403, 'Only the person who said it can delete it.')
    run('DELETE FROM community_messages WHERE id=?', m.id); inside(p.id); planChanged(p.community_id); res.json({ ok: true })
  }))
  const clearPage = p => { run("DELETE FROM place_items WHERE place_id=? AND kind='stroke'", p.id); inside(p.id); planChanged(p.community_id) }
  app.patch('/api/places/:id', auth((req, res, me) => {
    const p = enter(me, req.params.id); if (!p) return fail(res, 404, 'You can\u2019t get into this room.')
    if (p.opener !== me.id && !manages(me, p.community_id)) return fail(res, 403, 'Only the person who opened this room, or who runs the community, can change it.')
    if ('name' in req.body) { const n = clip(req.body.name, 40); if (!n) return fail(res, 400, 'Give the room a name.'); run('UPDATE places SET name=? WHERE id=?', n, p.id) }
    if (req.body.newPage && p.middle === 'drawing') clearPage(p)
    inside(p.id); planChanged(p.community_id); res.json({ ok: true })
  }))
  app.delete('/api/places/:id', auth((req, res, me) => {
    const p = enter(me, req.params.id); if (!p) return fail(res, 404, 'You can\u2019t get into this room.')
    if (p.main) return fail(res, 400, 'The first room stays.')
    const others = one('SELECT 1 x FROM place_items WHERE place_id=? AND user_id<>? UNION SELECT 1 FROM community_messages WHERE place=? AND author<>?', p.id, me.id, p.id, me.id)
    if (!manages(me, p.community_id) && !(p.opener === me.id && !others)) return fail(res, 403, 'Other people have put things in here, so only whoever runs the community can remove it.')
    close(p); res.json({ ok: true })
  }))
  function close(p) { drop(p.id); for (const c of conns.values()) if (c.place === p.id) { c.place = c.placeIn = ''; send(c, { type: 'place-gone' }) } tellHere(p.community_id); changed(members(p.community_id)) }

  // ---- reports: 'place' (the room, or its drawing), 'place-item', 'place-line' ----
  const seenIn = p => one('SELECT name n FROM communities WHERE id=?', p.community_id)?.n || ''
  function reported(type, id) { // -> what a moderator sees, and who is responsible
    if (type === 'place') { const p = placeRow(id); if (!p) return null
      const drew = p.middle === 'drawing' ? q('SELECT user_id u, COUNT(*) n FROM place_items WHERE place_id=? GROUP BY user_id ORDER BY n DESC', p.id).map(r => `@${r.u} (${r.n} lines)`).join(', ') : ''
      return { owner: p.opener || '', name: p.name, description: `Room in ${seenIn(p)}.${drew ? ' Drawn by ' + drew + '.' : ''}`, images: drew ? [`/api/places/${p.id}/drawing.svg?v=${p.last_at}`] : [] } }
    if (type === 'place-item') { const i = one('SELECT * FROM place_items WHERE id=?', id), p = i && placeRow(i.place_id); return i ? { owner: i.user_id, name: i.title || 'Put up in ' + p.name, description: [`Room \u201c${p.name}\u201d in ${seenIn(p)}`, i.words, i.link].filter(Boolean).join('\n'), images: i.media ? ['/uploads/' + i.media] : [] } : null }
    const m = one('SELECT * FROM community_messages WHERE id=?', Number(id) || 0); return m ? { owner: m.author, name: 'Said in ' + (one('SELECT name n FROM communities WHERE id=?', m.community_id)?.n || ''), description: m.text, images: [] } : null
  }
  app.delete('/api/admin/places/:type/:id', auth((req, res, me) => {
    const { type, id } = req.params; if (!isAdmin(me)) return fail(res, 403, 'Not allowed.')
    const r = ['place', 'place-item', 'place-line'].includes(type) && reported(type, id); if (!r) return fail(res, 404, 'That is gone.')
    if (type === 'place') { const p = placeRow(id); if (p.main) { for (const i of q('SELECT * FROM place_items WHERE place_id=?', p.id)) dropItem(i, p) } else close(p) }
    else if (type === 'place-item') { const i = one('SELECT * FROM place_items WHERE id=?', id); dropItem(i, placeRow(i.place_id)) }
    else { const m = one('SELECT * FROM community_messages WHERE id=?', Number(id)); run('DELETE FROM community_messages WHERE id=?', m.id); inside(m.place || 'm-' + m.community_id); planChanged(m.community_id) }
    closeReports(type, id, 'removed', me.id); modlog(me.id, type + ' removed', 'person:' + r.owner, r.name); if (r.owner) notify(r.owner, 'moderation', 'A moderator removed something of yours', r.name, '')
    res.json({ ok: true })
  }))
  return { plans, walk, welcome, recheck, reported,
    opened: cid => run("INSERT OR IGNORE INTO places(id,community_id,name,middle,main,created_at,last_at) VALUES(?,?,'Front room','board',1,?,?)", 'm-' + cid, cid, now(), now()),
    filesOf: (col, id) => q(`SELECT i.media m FROM place_items i JOIN places p ON p.id=i.place_id WHERE i.media<>'' AND ${col === 'user' ? 'i.user_id' : 'p.community_id'}=?`, id).map(r => r.m), mainTouched: cid => { const p = placeRow('m-' + cid); if (p) touched(p) } }
}

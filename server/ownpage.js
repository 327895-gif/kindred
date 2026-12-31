// hellosame own pages (docs/CONCEPT.md stage 7): a person's page as blocks they place, size and restyle. The browser half is public/ownpage.js.
// CLUE: a page is made of OUR blocks with numbers and colours in them, never of anyone's code. Everything is rebuilt here from a short list of fields; whatever else is sent is dropped.
// CLUE: pictures on a page are only ever things already on that person's own boards (so they were checked), their photo and their clip. A page has no upload of its own.
// CLUE: text can always be read: lettering that is too close to what is behind it is turned black or white here, whatever the browser sent.
import { cleanDrawing } from './profile.js'
import { toSvg } from './places.js'
export const COLS = 48, MAX_BLOCKS = 40, MAX_DRAWINGS = 6, MAX_ROWS = 400, MAX_WORDS = 600
export const KINDS = ['name', 'photo', 'about', 'words', 'board', 'thing', 'clip', 'playing', 'drawing', 'colour']
export const FONTS = ['plain', 'typed', 'heavy', 'book', 'black', 'hand', 'wide'], SHAPES = ['square', 'soft', 'cut', 'circle', 'leaf'], PATTERNS = ['', 'dots', 'lines', 'grid', 'checks']
const TEXT = ['name', 'about', 'words', 'playing'], ONCE = ['name', 'photo', 'about', 'clip', 'playing']

const hex = c => /^#[0-9a-f]{6}$/i.test(String(c || '')) ? String(c).toLowerCase() : ''
const light = c => { const v = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255).map(x => x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2] }
export const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + .05) / (y + .05) }
/** the lettering someone chose if it can be read on that background, otherwise black or white */
export const readable = (ink, bg) => hex(ink) && contrast(ink, bg) >= 4.5 ? hex(ink) : contrast('#000000', bg) >= contrast('#ffffff', bg) ? '#000000' : '#ffffff'
const int = (v, lo, hi, or) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : or }
const oneOf = (v, list) => list.includes(v) ? v : list[0]

/** what a browser sent -> { page, blocks } that is safe to show, or { error }. boards and things are Sets of ids on this person's own boards; pics are the things with a picture */
export function clean(raw, { boards = new Set(), things = new Set(), pics = new Set() } = {}) {
  const r = raw && typeof raw === 'object' ? raw : {}, p = r.page && typeof r.page === 'object' ? r.page : {}
  if (!Array.isArray(r.blocks)) return { error: 'There is nothing on this page.' }
  if (r.blocks.length > MAX_BLOCKS) return { error: `A page holds ${MAX_BLOCKS} blocks. Take something off first.` }
  const page = { bg: hex(p.bg) || '#181818', pattern: oneOf(p.pattern, PATTERNS), pic: pics.has(p.pic) ? p.pic : '', tile: !!p.tile }
  const blocks = [], ids = new Set(), once = new Set(); let drawings = 0
  for (const b of r.blocks) {
    if (!b || !KINDS.includes(b.k) || !/^[a-z0-9]{1,12}$/.test(String(b.id)) || ids.has(b.id)) return { error: 'This page could not be read. Reload and try again.' }
    if (ONCE.includes(b.k)) { if (once.has(b.k)) continue; once.add(b.k) }
    const w = int(b.w, 4, COLS, 12), text = TEXT.includes(b.k), o = { id: b.id, k: b.k, w, h: int(b.h, 2, 100, 8), x: int(b.x, 0, COLS - w, 0), y: int(b.y, 0, MAX_ROWS, 0) }
    if (b.k === 'board') { if (!boards.has(b.ref)) continue; o.ref = b.ref }
    if (b.k === 'thing') { if (!things.has(b.ref)) continue; o.ref = b.ref }
    if (b.k === 'words') { o.text = String(b.text || '').replace(/\r/g, '').trim().slice(0, MAX_WORDS); if (!o.text) continue }
    if (b.k === 'drawing') { const s = cleanDrawing(b.strokes); if (!s) return { error: 'That drawing is too big to keep. Try a simpler one.' }; if (!s.length) continue; if (++drawings > MAX_DRAWINGS) return { error: `A page holds ${MAX_DRAWINGS} drawings.` }; o.strokes = s }
    o.bg = hex(b.bg); if (!o.bg && (b.k === 'colour' || (page.pic && (text || b.k === 'board' || (b.k === 'thing' && !pics.has(b.ref)))))) o.bg = b.k === 'colour' ? '#808080' : page.bg // words never lie straight on a photo
    o.ink = readable(b.ink, o.bg || page.bg); o.font = oneOf(b.font, FONTS); o.size = int(b.size, 1, 5, 2); o.align = oneOf(b.align, ['left', 'center', 'right'])
    o.shape = oneOf(b.shape, SHAPES); if (text && ['circle', 'leaf'].includes(o.shape)) o.shape = 'soft'
    o.tilt = int(b.tilt, -12, 12, 0); o.edge = int(b.edge, 0, 3, 0); ids.add(o.id); blocks.push(o)
  }
  // whose page it is can always be seen
  if (!once.has('name')) { let id = 'name'; while (ids.has(id)) id += 'x'; blocks.push({ id, k: 'name', w: 24, h: 5, x: 0, y: Math.min(MAX_ROWS, blocks.reduce((m, b) => Math.max(m, b.y + b.h), 0)), bg: page.pic ? page.bg : '', ink: readable('', page.bg), font: 'plain', size: 4, align: 'left', shape: 'square', tilt: 0, edge: 0 }) }
  return { page, blocks }
}

export function schema(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS own_pages(user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, doc TEXT NOT NULL, updated_at INTEGER NOT NULL)`)
}

export function mount(app, d) {
  const { q, one, run, now, auth, fail, limited, reach, changed, notify, isAdmin, closeReports, modlog, allUsers } = d
  const row = id => one('SELECT p.* FROM own_pages p JOIN users u ON u.id=p.user_id WHERE p.user_id=? AND u.banned=0', String(id || '').toLowerCase())
  const pic = (uid, b, t) => `/api/own-pages/${encodeURIComponent(uid)}/${b.id}.svg?v=${t}`
  // { person: when their page last changed } for everyone this viewer can see; the browser fetches a page when someone opens it
  const at = name => { const out = {}; for (const r of q('SELECT user_id u, updated_at t FROM own_pages')) if (name[r.u]) out[r.u] = r.t; return out }

  app.get('/api/people/:id/page', auth((req, res, me) => {
    const r = row(req.params.id); if (!r || !reach(me.id)(r.user_id)) return fail(res, 404, 'This person hasn\u2019t made a page.')
    const doc = JSON.parse(r.doc), mine = r.user_id === me.id
    res.json({ owner: r.user_id, t: r.updated_at, page: doc.page, blocks: doc.blocks.map(({ strokes, ...b }) => strokes ? { ...b, src: pic(r.user_id, b, r.updated_at), ...(mine ? { strokes } : {}) } : b) })
  }))
  app.get('/api/own-pages/:id/:block.svg', auth((req, res, me) => {
    const r = row(req.params.id), b = r && (isAdmin(me) || reach(me.id)(r.user_id)) && JSON.parse(r.doc).blocks.find(x => x.id === req.params.block && x.strokes)
    if (!b) return fail(res, 404, 'Not found.')
    res.setHeader('Cache-Control', 'private, no-cache'); res.type('image/svg+xml').send(toSvg(b.strokes).replace(/<rect[^>]*>/, '')) // no paper: the block's own colour shows through
  }))
  app.put('/api/me/page', auth((req, res, me) => {
    if (limited(req, 'page:' + me.id, 120, 3600e3)) return fail(res, 429, 'That\u2019s a lot of saves in an hour. Try again later.')
    const mine = q('SELECT i.thing_id t, th.media m FROM shelf_items i JOIN shelves s ON s.id=i.shelf_id JOIN things th ON th.id=i.thing_id WHERE s.owner=?', me.id)
    const c = clean(req.body, { boards: new Set(q('SELECT id FROM shelves WHERE owner=?', me.id).map(s => s.id)), things: new Set(mine.map(r => r.t)), pics: new Set(mine.filter(r => r.m).map(r => r.t)) })
    if (c.error) return fail(res, 400, c.error)
    const t = Math.max(now(), (row(me.id)?.updated_at || 0) + 1); run('INSERT INTO own_pages(user_id,doc,updated_at) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET doc=excluded.doc, updated_at=excluded.updated_at', me.id, JSON.stringify(c), t)
    changed(allUsers()); res.json({ ok: true, t })
  }))
  app.delete('/api/me/page', auth((req, res, me) => { run('DELETE FROM own_pages WHERE user_id=?', me.id); changed(allUsers()); res.json({ ok: true }) }))

  // ---- reports: 'page', and what a report about the person shows ----
  function reported(id) {
    const r = one('SELECT * FROM own_pages WHERE user_id=?', String(id || '').toLowerCase()); if (!r) return null
    const { page, blocks } = JSON.parse(r.doc), refs = [page.pic, ...blocks.map(b => b.k === 'thing' && b.ref)].filter(Boolean)
    return { owner: r.user_id, name: 'The page of @' + r.user_id, description: blocks.filter(b => b.text).map(b => b.text).join('\n\n'),
      images: [...blocks.filter(b => b.strokes).map(b => pic(r.user_id, b, r.updated_at)), ...refs.map(t => one('SELECT media m FROM things WHERE id=?', t)?.m).filter(Boolean).map(m => '/uploads/' + m)] }
  }
  app.delete('/api/admin/own-pages/:id', auth((req, res, me) => {
    if (!isAdmin(me)) return fail(res, 403, 'Not allowed.')
    const r = reported(req.params.id); if (!r) return fail(res, 404, 'That is gone.')
    run('DELETE FROM own_pages WHERE user_id=?', r.owner); closeReports('page', r.owner, 'removed', me.id); modlog(me.id, 'page removed', 'person:' + r.owner, r.description.slice(0, 200))
    notify(r.owner, 'moderation', 'A moderator took down the page you arranged', 'Your profile shows the plain way again. Your boards and posts are still there.', ''); changed(allUsers()); res.json({ ok: true })
  }))
  return { at, reported }
}

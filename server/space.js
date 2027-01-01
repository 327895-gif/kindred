// hellosame spaces: the parts of someone's space that visitors use (the browser half is public/space.js; the page itself is server/ownpage.js).
// A "bit" is one thing a visitor left in one block: a vote, a question (the owner answers it there), something given off their own board, or a drawing on the wall.
// CLUE: leaving something in a space is a way to reach someone, so it follows the guestbook's rules: age groups, blocks, verified email, and teens only when both follow each other.
// CLUE: a question nobody has answered is seen by two people only, whoever asked and whoever was asked. The owner decides what becomes public by answering.
// CLUE: a vote was for the words as they stood. When the owner changes the question, or an answer, those votes go (sync()), or people would be shown choosing what they never chose.
import { cleanDrawing } from './profile.js'
import { toSvg } from './places.js'
export const LIVE = ['play', 'flick', 'ask', 'questions', 'swap', 'wall', 'same'], KIND = { ask: 'vote', questions: 'question', swap: 'gift', wall: 'mark' }
const DAY = 864e5, MOST = { question: 300, gift: 200, mark: 250 }, A_DAY = { question: 3, gift: 3, mark: 10 }

export function schema(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS space_bits(
    id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, block TEXT NOT NULL, kind TEXT NOT NULL, by_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    text TEXT NOT NULL DEFAULT '', data TEXT NOT NULL DEFAULT '', answer TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL);
  CREATE INDEX IF NOT EXISTS space_bits_owner ON space_bits(owner, block, created_at)`)
}

export function mount(app, d) {
  const { q, one, run, rid, now, clip, auth, fail, limited, gate, bandOf, reach, push, notify, isAdmin, closeReports, modlog, allUsers, visibleThing } = d
  const person = id => one('SELECT * FROM users WHERE id=? AND banned=0', String(id || '').toLowerCase())
  const blocksOf = id => { const r = one('SELECT doc FROM own_pages WHERE user_id=?', id); return r ? JSON.parse(r.doc).blocks : null }
  const follows = (a, b) => !!one('SELECT 1 x FROM follows WHERE follower=? AND followee=?', a, b)
  const moved = owner => push(allUsers(), { type: 'space-changed', id: owner })
  const whyNot = (me, o) => o.id === me.id ? 'This is where other people take part.' : bandOf(me) === 'teen' && !(follows(me.id, o.id) && follows(o.id, me.id)) ? 'You can take part with people who follow you back.' : ''

  app.get('/api/people/:id/space', auth((req, res, me) => {
    const o = person(req.params.id), can = reach(me.id), blocks = o && can(o.id) && (blocksOf(o.id) || []); if (!blocks) return fail(res, 404, 'This person isn\u2019t here.') // no space, or taken down a moment ago: nothing in it
    const mine = o.id === me.id, why = whyNot(me, o), out = {}, all = q('SELECT * FROM space_bits WHERE owner=? ORDER BY created_at DESC, rowid DESC', o.id).filter(b => can(b.by_id))
    for (const b of blocks) {
      const kind = KIND[b.k]; if (!kind) continue; const list = all.filter(x => x.block === b.id && x.kind === kind)
      if (kind === 'vote') { out[b.id] = { votes: Object.fromEntries(b.options.map(a => [a.id, list.filter(x => x.data === a.id).map(x => x.by_id)])), mine: list.find(x => x.by_id === me.id)?.data || '' } }
      else if (kind === 'question') out[b.id] = { list: list.filter(x => x.answer || mine || x.by_id === me.id).map(x => ({ id: x.id, by: x.by_id, text: x.text, answer: x.answer, t: x.created_at })) }
      else if (kind === 'gift') out[b.id] = { list: list.filter(x => visibleThing(me, x.data)).map(x => ({ id: x.id, by: x.by_id, thing: x.data, text: x.text, t: x.created_at })) }
      else out[b.id] = { list: list.map(x => ({ id: x.id, by: x.by_id, t: x.created_at })), src: list.length ? `/api/people/${encodeURIComponent(o.id)}/space/${b.id}/wall.svg?v=${list.length}-${list[0].id}` : '' }
    }
    res.json({ owner: o.id, can: !why, why, blocks: out })
  }))
  const svg = (res, strokes) => { res.setHeader('Cache-Control', 'private, no-cache'); res.type('image/svg+xml').send(toSvg(strokes).replace(/<rect[^>]*>/, '')) }
  app.get('/api/people/:id/space/:block/wall.svg', auth((req, res, me) => {
    const o = person(req.params.id), can = reach(me.id); if (!o || !can(o.id)) return fail(res, 404, 'Not found.')
    svg(res, q("SELECT by_id, data FROM space_bits WHERE owner=? AND block=? AND kind='mark' ORDER BY created_at, rowid", o.id, req.params.block).filter(x => can(x.by_id)).flatMap(x => JSON.parse(x.data)))
  }))
  app.get('/api/space/:id/mark.svg', auth((req, res, me) => { // one person's drawing by itself, for a moderator
    const x = isAdmin(me) && one("SELECT data FROM space_bits WHERE id=? AND kind='mark'", req.params.id); if (!x) return fail(res, 404, 'Not found.')
    res.setHeader('Cache-Control', 'private, no-cache'); res.type('image/svg+xml').send(toSvg(JSON.parse(x.data)))
  }))

  app.post('/api/people/:id/space/:block', auth((req, res, me) => {
    if (gate(res, me, 'message')) return
    const o = person(req.params.id), b = o && reach(me.id)(o.id) && (blocksOf(o.id) || []).find(x => x.id === req.params.block && KIND[x.k]); if (!b) return fail(res, 404, 'That isn\u2019t there any more.')
    const why = whyNot(me, o); if (why) return fail(res, 403, why)
    if (limited(req, 'space:' + me.id, 120, 3600e3)) return fail(res, 429, 'That\u2019s a lot in an hour. Try again later.')
    const kind = KIND[b.k], body = req.body || {}, add = (text, data) => { const id = rid(7); run('INSERT INTO space_bits(id,owner,block,kind,by_id,text,data,created_at) VALUES(?,?,?,?,?,?,?,?)', id, o.id, b.id, kind, me.id, text, data, now()); return id }
    if (kind === 'vote') {
      const a = b.options.find(x => x.id === body.option); if (!a) return fail(res, 400, 'That answer isn\u2019t there any more.')
      const was = one("SELECT data FROM space_bits WHERE owner=? AND block=? AND kind='vote' AND by_id=?", o.id, b.id, me.id)
      run("DELETE FROM space_bits WHERE owner=? AND block=? AND kind='vote' AND by_id=?", o.id, b.id, me.id); if (was?.data !== a.id) add('', a.id) // the same one again takes it back
      if (!was) notify(o.id, 'space', `${me.name} picked \u201c${a.text}\u201d`, b.text, o.id, me.id)
      moved(o.id); return res.json({ ok: true })
    }
    const text = clip(body.text, kind === 'question' ? 300 : 140); let data = ''
    if (kind === 'question' && !text) return fail(res, 400, 'Write your question first.')
    if (kind === 'gift') {
      data = String(body.thing || ''); if (!one('SELECT 1 x FROM shelf_items i JOIN shelves s ON s.id=i.shelf_id WHERE s.owner=? AND i.thing_id=?', me.id, data)) return fail(res, 400, 'Pick something from your own boards.')
      if (!visibleThing(o, data)) return fail(res, 400, `${o.name} can\u2019t see that one. Pick something else.`)
      if (one("SELECT 1 x FROM space_bits WHERE owner=? AND block=? AND kind='gift' AND by_id=? AND data=?", o.id, b.id, me.id, data)) return fail(res, 400, 'You gave them that already.')
    }
    if (kind === 'mark') { const s = cleanDrawing(body.strokes); if (!s) return fail(res, 400, 'That drawing is too big to keep. Try a simpler one.'); if (!s.length) return fail(res, 400, 'Draw something first.'); data = JSON.stringify(s) }
    if (one('SELECT COUNT(*) n FROM space_bits WHERE owner=? AND kind=? AND by_id=? AND created_at>?', o.id, kind, me.id, now() - DAY).n >= A_DAY[kind]) return fail(res, 429, 'That\u2019s enough here for today. Leave some room for others.')
    if (one('SELECT COUNT(*) n FROM space_bits WHERE owner=? AND block=?', o.id, b.id).n >= MOST[kind]) return fail(res, 400, 'This is full.')
    const id = add(text, data), first = one('SELECT COUNT(*) n FROM space_bits WHERE owner=? AND kind=? AND by_id=? AND created_at>?', o.id, kind, me.id, now() - DAY).n === 1
    if (kind !== 'mark' || first) notify(o.id, 'space', me.name + { question: ' asked you something', gift: ' gave you something', mark: ' drew on your wall' }[kind], text, o.id, me.id)
    moved(o.id); res.json({ ok: true, id })
  }))
  app.patch('/api/space/:id', auth((req, res, me) => {
    const x = one("SELECT * FROM space_bits WHERE id=? AND owner=? AND kind='question'", req.params.id, me.id), answer = clip(req.body?.answer, 600); if (!x || !reach(me.id)(x.by_id)) return fail(res, 404, 'That is gone.')
    if (!answer) return fail(res, 400, 'Write an answer first.')
    run('UPDATE space_bits SET answer=? WHERE id=?', answer, x.id); if (!x.answer) notify(x.by_id, 'space', `${me.name} answered you`, answer, me.id, me.id); moved(me.id); res.json({ ok: true })
  }))
  app.delete('/api/space/:id', auth((req, res, me) => {
    const x = one('SELECT * FROM space_bits WHERE id=?', req.params.id); if (!x || (x.owner !== me.id && x.by_id !== me.id)) return fail(res, 404, 'That is gone.')
    run('DELETE FROM space_bits WHERE id=?', x.id); moved(x.owner); res.json({ ok: true })
  }))
  app.delete('/api/me/space/:block/marks', auth((req, res, me) => { run("DELETE FROM space_bits WHERE owner=? AND block=? AND kind='mark'", me.id, req.params.block); moved(me.id); res.json({ ok: true }) }))

  /** the owner saved their space: what was left in blocks that are gone goes too, and so do votes for words that changed */
  function sync(owner, before, after) {
    for (const { b } of q('SELECT DISTINCT block b FROM space_bits WHERE owner=?', owner)) {
      const was = (before || []).find(x => x.id === b), is = after.find(x => x.id === b && x.k === (was || x).k)
      if (!is || !KIND[is.k]) { run('DELETE FROM space_bits WHERE owner=? AND block=?', owner, b); continue }
      if (is.k !== 'ask' || !was) continue
      if (was.text !== is.text) run('DELETE FROM space_bits WHERE owner=? AND block=?', owner, b)
      else for (const a of was.options) if (is.options.find(x => x.id === a.id)?.text !== a.text) run('DELETE FROM space_bits WHERE owner=? AND block=? AND data=?', owner, b, a.id)
    }
  }
  const apart = (a, b) => { if (run('DELETE FROM space_bits WHERE (owner=? AND by_id=?) OR (owner=? AND by_id=?)', a, b, b, a).changes) { moved(a); moved(b) } }
  const answers = owner => q("SELECT text, answer FROM space_bits WHERE owner=? AND kind='question' AND answer<>''", owner).map(x => `Asked: ${x.text}\nAnswered: ${x.answer}`)

  // ---- reports: 'space-bit' ----
  function reported(id) {
    const x = one('SELECT * FROM space_bits WHERE id=?', String(id || '')); if (!x) return null; const m = x.kind === 'gift' && one('SELECT title, words, media FROM things WHERE id=?', x.data)
    return { owner: x.by_id, name: { vote: 'Voted', question: 'Asked', gift: 'Gave something', mark: 'Drew on the wall' }[x.kind] + ' in @' + x.owner + '\u2019s space', description: [x.text, m && (m.title || m.words), x.answer && 'Answer: ' + x.answer].filter(Boolean).join('\n'), images: x.kind === 'mark' ? [`/api/space/${x.id}/mark.svg`] : m?.media ? ['/uploads/' + m.media] : [] }
  }
  app.delete('/api/admin/space/:id', auth((req, res, me) => {
    if (!isAdmin(me)) return fail(res, 403, 'Not allowed.'); const r = reported(req.params.id); if (!r) return fail(res, 404, 'That is gone.')
    const owner = one('SELECT owner o FROM space_bits WHERE id=?', req.params.id).o; run('DELETE FROM space_bits WHERE id=?', req.params.id)
    closeReports('space-bit', req.params.id, 'removed', me.id); modlog(me.id, 'space bit removed', 'person:' + r.owner, r.name); notify(r.owner, 'moderation', 'A moderator removed something of yours', r.name, ''); moved(owner); res.json({ ok: true })
  }))
  return { sync, apart, answers, reported }
}

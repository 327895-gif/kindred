// The table in a one-to-one call (docs/DESIGN.md "Calls"): either person puts something from a board in the middle, and both can draw on it.
// CLUE: it lives in memory with the call and is gone when the call ends. Nothing is stored unless someone saves the thing to a board of their own.
// CLUE: a thing goes on the table only if BOTH people are allowed to see it (see(user, id)), so a call is not a way around blocks, private communities or age groups.
//       Photos on boards have already been through the image check; nothing can be uploaded straight to the table.
import { cleanStroke } from './places.js'
export const MAX_INK = 1500

export function mount({ send, conns, one, fresh, see, clip }) {
  const other = me => me.partner && conns.get(me.partner)
  const view = t => t ? { type: 'table', item: t.item, by: t.by, ink: t.ink.map(s => s.s) } : { type: 'table', item: null }
  function shape(t, uid) { // the name and words are from the board of whoever put it there, never from someone else's
    const p = t.post_id && one('SELECT * FROM posts WHERE id=?', t.post_id), kept = one('SELECT i.title FROM shelf_items i JOIN shelves s ON s.id=i.shelf_id WHERE i.thing_id=? AND s.owner=? LIMIT 1', t.id, uid)
    const media = t.media || (p && p.kind !== 'video' ? p.media : '')
    return { id: t.id, title: clip(p?.title || kept?.title, 100), media: media ? '/uploads/' + media : '', words: clip(t.words || p?.body, 600), link: t.link || p?.link || '' }
  }
  function handle(me, m) {
    const o = other(me); if (!o) return
    const both = msg => { send(me, msg); send(o, msg) }
    if (m.type === 'table-put') {
      const u = fresh(me), v = fresh(o), t = u && see(u, m.id); if (!t) return send(me, { type: 'table-no', reason: 'That is gone.' })
      if (!v || !see(v, m.id)) return send(me, { type: 'table-no', reason: 'They can\u2019t see that one, so it can\u2019t go on the table.' })
      me.table = o.table = { item: shape(t, me.user.id), by: me.user.id, ink: [] }; return both(view(me.table))
    }
    if (m.type === 'table-off') { if (me.table) { me.table = o.table = null; both(view(null)) } return }
    const T = me.table; if (!T || (m.on && m.on !== T.item.id)) return // drawn on something that has just been swapped
    if (m.type === 'table-ink') { const s = cleanStroke(m.s); if (s && T.ink.length < MAX_INK) { T.ink.push({ by: me.user.id, s }); send(o, { type: 'table-ink', s }) } }
    else if (m.type === 'table-undo') { const i = T.ink.map(x => x.by).lastIndexOf(me.user.id); if (i >= 0) { T.ink.splice(i, 1); both(view(T)) } }
    else if (m.type === 'table-wipe') { T.ink = []; both(view(T)) }
  }
  return { handle }
}

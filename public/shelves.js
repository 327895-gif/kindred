// hellosame shelves (docs/CONCEPT.md, server/shelves.js): a shelf, the page for one thing ("the door"), and the form that puts things on a shelf.
// CLUE: every page here answers one question: who is behind this? A thing shows the people who kept it; a shelf shows whose it is.
//       No likes and no totals anywhere. Reasons ("You both kept ...") come from the server.
// Loaded after hs4.js. Styles: public/dusk.css (.sh-*). Clicks: data-shelf, data-thing, data-sh.
;(function () {
  'use strict'
  const U = window.HSU, { me, img, personById, ICON } = U, MAX = 200
  const shelves = () => state.shelves || [], thing = id => (state.things || {})[id]
  const shelfById = id => shelves().find(s => s.id === id), of = uid => shelves().filter(s => s.owner === uid)
  const nameOf = id => id === me().id ? me().name : personById(id)?.name || ''
  const host = u => { try { return new URL(u).hostname.replace(/^www\./, '') } catch { return '' } }
  const rank = id => id === me().id ? 1e9 : window.K.recs?.people?.[id]?.rank ?? 1e8 // the server's order of people
  const post = t => t.postId ? basePosts.find(p => p.id === t.postId) : null
  const titleOf = (t, it) => (it && it.title) || (post(t) && (window.hsRealTitle ? window.hsRealTitle(post(t)) : post(t).title)) || (t.kind === 'link' ? host(t.link) : '')
  // everyone who kept a thing: [{ shelf, item }], one per person, the people closest to you first
  const keepers = id => { const seen = new Set(); return shelves().flatMap(s => s.items.filter(i => i.id === id).map(item => ({ shelf: s, item }))).sort((a, b) => !!b.item.note - !!a.item.note).filter(k => !seen.has(k.shelf.owner) && seen.add(k.shelf.owner)).sort((a, b) => rank(a.shelf.owner) - rank(b.shelf.owner)) }
  window.hsShelfName = id => shelfById(id)?.name || ''
  window.hsThingName = id => { const t = thing(id), k = t && keepers(id)[0]; return t ? (titleOf(t, k?.item) || String(t.words || post(t)?.body || 'A photo').slice(0, 40)) : '' }

  // the thing itself: a picture, or its words large enough to be one
  function face(t, it, big) {
    const p = post(t), src = t.mediaUrl || (p && p.kind !== 'video' && p.mediaData) || ''
    if (src) return `<img src="${esc(src)}" alt="${esc(titleOf(t, it))}" loading="lazy">`
    if (p && p.kind === 'video') return `<video src="${esc(p.mediaData)}" muted playsinline preload="metadata" ${big ? 'controls' : ''}></video>`
    const h = K.hue(t.id), w = t.words || (p && p.body) || ''
    if (t.kind === 'link') return `<span class="sh-link" style="--h:${h}"><b>${esc(titleOf(t, it))}</b><small>${esc(host(t.link))}</small></span>`
    return `<span class="hm-said sh-words" style="--h:${h}">${esc(big ? w : w.slice(0, 160))}</span>`
  }
  const who = id => `<button class="sh-who" data-person="${esc(id)}"><img src="${img('avatar:' + id, nameOf(id))}" alt=""><span>${esc(nameOf(id))}</span></button>`
  const mini = s => `<span class="sh-strip-art">${s.items.slice(0, 4).map(i => `<span>${face(thing(i.id), i)}</span>`).join('')}</span>`
  const newest = uid => of(uid).filter(s => s.items.length).at(-1)
  window.hsShelfStrip = uid => { const s = newest(uid); return s ? `<button class="sh-strip" data-shelf="${esc(s.id)}">${mini(s)}<b>${esc(s.name)}</b></button>` : '' }
  window.hsShelfWall = uid => { const s = newest(uid); return s ? `<button class="sh-shelf sh-wall" data-shelf="${esc(s.id)}">${mini(s)}<b>${esc(s.name)}</b></button>` : '' }
  const gone = t => `<div class="page active"><div class="hs-empty" style="margin-top:30px"><strong>${t}</strong>It may have been taken down.<br><br><button class="button" data-go="home">Back to Home</button></div></div>${footer()}`

  // ---------- a shelf ----------
  let editing = false
  function shelfPage() {
    const s = shelfById(params.id); if (!s) return gone('This board is gone')
    const mine = s.owner === me().id, edit = mine && editing
    const card = (i, n) => { const t = thing(i.id), others = keepers(i.id).filter(k => k.shelf.owner !== s.owner)
      return `<article class="sh-item"><button class="sh-art" data-thing="${esc(i.id)}" data-from="${esc(s.id)}">${face(t, i)}</button>
        ${titleOf(t, i) && t.kind !== 'link' ? `<b>${esc(titleOf(t, i))}</b>` : ''}
        ${edit ? `<form data-sh-note="${esc(i.id)}"><input name="note" maxlength="200" value="${esc(i.note)}" placeholder="Why is it here?" aria-label="Why is it here?"><button class="button small">Save</button></form>
          <div class="sh-move"><button class="button small" data-sh="move" data-id="${esc(i.id)}" data-by="-1" ${n ? '' : 'disabled'}>Earlier</button><button class="button small" data-sh="move" data-id="${esc(i.id)}" data-by="1" ${n < s.items.length - 1 ? '' : 'disabled'}>Later</button><button class="button small k-danger" data-sh="take-off" data-id="${esc(i.id)}">Take off</button></div>`
          : i.note ? `<p class="hs-desc">${esc(i.note)}</p>` : ''}
        ${!edit && others.length ? `<button class="sh-also" data-shelf="${esc(others[0].shelf.id)}">also on ${esc(nameOf(others[0].shelf.owner))}’s board <i>${esc(others[0].shelf.name)}</i></button>` : ''}</article>` }
    const acts = mine ? `${s.items.length < MAX ? `<button class="button primary" data-sh="add" data-id="${esc(s.id)}">Add something</button>` : ''}<button class="button" data-sh="edit">${edit ? 'Done' : 'Arrange'}</button>${edit ? '<button class="button" data-sh="rename">Rename</button><button class="button k-danger" data-sh="clear">Delete board</button>' : ''}`
      : `<button class="button" data-sh="follow" data-id="${esc(s.id)}">${(state.followedBoards || []).includes(s.id) ? 'Following' : 'Follow'}</button><button class="hs-textlink" data-sh="report" data-id="${esc(s.id)}">Report</button>`
    return `<div class="page active sh-page"><header class="sh-head"><div><h1>${esc(s.name)}</h1>${who(s.owner)}</div><div class="sh-acts">${acts}</div></header>
      ${s.items.length ? `<div class="sh-grid">${s.items.map(card).join('')}</div>` : `<p class="hs-desc">${mine ? 'Nothing on it yet.' : 'Nothing on it right now.'}</p>`}</div>${footer()}`
  }

  // ---------- the door: one thing, and the people behind it ----------
  function thingPage() {
    const t = thing(params.id), ks = t ? keepers(t.id) : []; if (!t || !ks.length) return gone('This isn’t on anyone’s board now')
    const p = post(t), lead = ks.find(k => k.shelf.id === params.from) || ks[0], title = titleOf(t, lead.item), have = ks.some(k => k.shelf.owner === me().id)
    // near this: what sits beside it on the same shelves. Things found on several of those shelves come first.
    const near = new Map(); for (const s of shelves()) if (s.items.some(i => i.id === t.id)) for (const i of s.items) if (i.id !== t.id) { const n = near.get(i.id) || { n: 0, i, s }; n.n++; near.set(i.id, n) }
    const beside = [...near.values()].sort((a, b) => b.n - a.n || rank(a.s.owner) - rank(b.s.owner)).slice(0, 8)
    const row = k => { const mine = k.shelf.owner === me().id
      return `<li>${who(k.shelf.owner)}${k.item.note ? `<p class="hs-desc">${esc(k.item.note)}</p>` : ''}<div class="sh-row"><button class="sh-also" data-shelf="${esc(k.shelf.id)}">on <i>${esc(k.shelf.name)}</i></button>${mine ? '' : `<button class="hs-textlink" data-sh="say" data-id="${esc(k.shelf.owner)}">Say something</button>`}</div></li>` }
    return `<div class="page active sh-door"><div class="sh-stage"><main><div class="sh-big">${face(t, lead.item, true)}</div>
        ${title ? `<h1>${esc(title)}</h1>` : ''}
        <div class="sh-acts"><button class="button ${have ? '' : 'primary'}" data-sh="keep" data-id="${esc(t.id)}" data-from="${esc(lead.shelf.id)}">${have ? 'Save to another board' : 'Save to a board'}</button>
          ${t.link ? `<a class="button" href="${esc(t.link)}" target="_blank" rel="noopener noreferrer">Open ${esc(host(t.link))}</a>` : ''}${p ? `<button class="button" data-post="${esc(p.id)}">See the post</button>` : ''}</div></main>
      <aside><h2>On these boards</h2><ul class="sh-keepers">${ks.map(row).join('')}</ul></aside></div>
      ${beside.length ? `<h2 class="sh-near">Saved beside it</h2><div class="sh-grid">${beside.map(b => `<article class="sh-item"><button class="sh-art" data-thing="${esc(b.i.id)}" data-from="${esc(b.s.id)}">${face(thing(b.i.id), b.i)}</button><button class="sh-also" data-shelf="${esc(b.s.id)}">${esc(nameOf(b.s.owner))}, <i>${esc(b.s.name)}</i></button></article>`).join('')}</div>` : ''}</div>${footer()}`
  }

  // ---------- putting something on a shelf ----------
  let photo = null, kind = 'photo'
  function keepPage() {
    const mine = of(me().id), open = mine.filter(s => s.items.length < MAX), t = params.thing && thing(params.thing), p = params.post && basePosts.find(x => x.id === params.post)
    const pick = t ? `<div class="sh-pick">${face(t, null)}</div>` : p ? `<div class="sh-pick">${face({ id: p.id, kind: 'post', postId: p.id }, null)}</div>`
      : `<div class="hs-seg">${[['photo', 'A photo'], ['link', 'A link'], ['words', 'Words']].map(([k, x]) => `<button type="button" class="${kind === k ? 'on' : ''}" data-sh="kind" data-k2="${k}">${x}</button>`).join('')}</div>
        <div class="form-field sh-kind">${kind === 'photo' ? `${photo ? `<div class="sh-pick"><img src="${photo}" alt="Your photo"></div>` : ''}<label class="button small">${photo ? 'Choose another' : 'Choose a photo'}<input type="file" class="hs-file" id="shPhoto" accept="image/png,image/jpeg,image/gif,image/webp"></label>`
          : kind === 'link' ? '<label for="shLink">Link</label><input id="shLink" name="link" class="setting-field" type="url" maxlength="500" placeholder="https://" required>'
          : '<label for="shWords">Words</label><textarea id="shWords" name="words" maxlength="600" required placeholder="A line from a song, a thought, something you overheard"></textarea>'}</div>`
    const shelf = params.shelf && shelfById(params.shelf)
    return `<div class="page active sh-form">${pageHead('Add to a board')}<form id="keepForm" class="form-layout">${pick}
      ${t || p ? '' : `<div class="form-field"><label for="shTitle">What is it? ${kind === 'link' ? '' : '<span class="hs-fine">(optional)</span>'}</label><input id="shTitle" name="title" class="setting-field" maxlength="100" ${kind === 'link' ? 'required' : ''}></div>`}
      <div class="form-field"><label for="shNote">Why is it here? <span class="hs-fine">(optional)</span></label><input id="shNote" name="note" class="setting-field" maxlength="200" placeholder="One line, in your words"></div>
      <div class="form-field"><label for="shWhich">Board</label><select id="shWhich" name="shelf" class="setting-field">${open.map(s => `<option value="${esc(s.id)}" ${shelf && shelf.id === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}<option value="" ${open.length ? '' : 'selected'}>A new board</option></select></div>
      <div class="form-field" id="shNewWrap" ${open.length ? 'hidden' : ''}><label for="shNew">Name the new board</label><input id="shNew" name="newShelf" class="setting-field" maxlength="60" placeholder="Something only you would call it"></div>
      <button class="button primary hs-btn-xl">Save</button></form></div>${footer()}`
  }

  // ---------- on profiles: three shelves at a glance ----------
  function rowFor(uid) {
    const list = of(uid).filter(s => s.items.length || uid === me().id), mine = uid === me().id; if (!list.length && !mine) return ''
    const all = params.shelves === 'all', show = all ? list : list.slice(-3).reverse()
    return `<section class="sh-row3"><div class="sh-rowhead"><h2>Shelves</h2>${list.length > 3 && !all ? `<button class="hs-textlink" data-sh="all" data-id="${esc(uid)}">See all</button>` : ''}${mine ? '<button class="button small" data-sh="add">Put something on a shelf</button>' : ''}</div>
      ${show.length ? `<div class="sh-shelves">${show.map(s => `<button class="sh-shelf" data-shelf="${esc(s.id)}">${mini(s)}<b>${esc(s.name)}</b></button>`).join('')}</div>` : '<p class="hs-desc">Keep a few things you love: a photo, a link, a line. People find you through them.</p>'}</section>`
  }
  const withRow = (html, uid) => html.replace(/<span><b>0<\/b>[^<]*<\/span>/g, '').replace( // a row of zeros says nothing about anyone
    '<div class="hs-tabs">', () => rowFor(uid) + '<div class="hs-tabs">')
  const _profile = window.profilePage, _person = window.personPage, _home = window.homePage, _explore = window.explorePage
  window.profilePage = () => withRow(_profile(), me().id)
  window.personPage = () => withRow(_person(), params.id)
  // Explore opens on things people kept; each one carries the person
  window.explorePage = () => {
    const seen = new Set(), found = shelves().filter(s => s.owner !== me().id).sort((a, b) => rank(a.owner) - rank(b.owner)).flatMap(s => s.items.slice(0, 3).map(i => ({ s, i }))).filter(x => !seen.has(x.i.id) && seen.add(x.i.id)).slice(0, 8)
    const html = _explore(); if (!found.length) return html
    const part = `<section class="sh-found"><h2>From people’s shelves</h2><div class="sh-grid">${found.map(x => `<article class="sh-item"><button class="sh-art" data-thing="${esc(x.i.id)}" data-from="${esc(x.s.id)}">${face(thing(x.i.id), x.i)}</button>${x.i.note ? `<p class="hs-desc">${esc(x.i.note)}</p>` : ''}${who(x.s.owner)}</article>`).join('')}</div></section>`
    // before the posts: things with a person attached come first. With no posts yet, the shelves are Explore.
    const doc = new DOMParser().parseFromString(html, 'text/html'), page = doc.querySelector('.page'), spot = page.querySelector('.hs-masonry,.post-grid,.hs-empty')
    if (!spot || exploreTab === 'people') return html
    spot.insertAdjacentHTML('beforebegin', part); if (spot.matches('.hs-empty')) spot.remove(); return doc.body.innerHTML
  }
  // routes the prototype's render() doesn't know end up in homePage()
  window.homePage = () => route === 'shelf' ? shelfPage() : route === 'thing' ? thingPage() : route === 'create-keep' ? keepPage() : _home()

  // ---------- clicks and forms ----------
  const act = async fn => { try { await fn() } catch (e) { toast(e.message || 'Something went wrong.') } }
  const startKeep = p => { photo = null; kind = 'photo'; go('create-keep', p) }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-sh],[data-shelf],[data-thing]'); if (!b) return
    const d = b.dataset; e.preventDefault(); e.stopPropagation()
    if (d.shelf) { editing = false; return go('shelf', { id: d.shelf }) }
    if (d.thing) return go('thing', { id: d.thing, from: d.from || '' })
    const s = shelfById(params.id), a = d.sh
    if (a === 'add') startKeep({ shelf: d.id || '' })
    else if (a === 'keep') startKeep({ thing: d.id, from: d.from })
    else if (a === 'keep-post') startKeep({ post: d.id })
    else if (a === 'kind') { kind = d.k2; render() }
    else if (a === 'edit') { editing = !editing; render() }
    else if (a === 'all') go(d.id === me().id ? 'profile' : 'person-detail', { id: d.id, shelves: 'all' })
    else if (a === 'follow') act(async () => { const on = !(state.followedBoards || []).includes(d.id); await K.api('POST', `/api/shelves/${d.id}/follow`, { on }); toast(on ? 'New things on it show in Explore, under Following.' : 'Unfollowed'); await K.refresh() })
    else if (a === 'report') { window.__report = { type: 'shelf', id: d.id }; go('report') }
    else if (a === 'say') { const what = window.hsThingName(params.id); messageTarget = d.id; if (!state.messageContacts.includes(d.id)) state.messageContacts.unshift(d.id); go('messages'); const i = document.querySelector('#view form input:not([type=hidden]),#view form textarea'); if (i && !i.value) { i.value = `About “${what}”: `; i.focus() } }
    else if (a === 'rename') { const n = prompt('Name this board', s.name); if (n && n.trim()) act(async () => { await K.api('PATCH', '/api/shelves/' + s.id, { name: n }); await K.refresh() }) }
    else if (a === 'clear') { if (confirm('Delete this board? Photos and words you added go with it.')) act(async () => { await K.api('DELETE', '/api/shelves/' + s.id); editing = false; await K.refresh(false); go('profile') }) }
    else if (a === 'take-off') act(async () => { await K.api('DELETE', `/api/shelves/${s.id}/things/${d.id}`); await K.refresh() })
    else if (a === 'move') { const ids = s.items.map(i => i.id), i = ids.indexOf(d.id), j = i + Number(d.by); if (j < 0 || j >= ids.length) return; [ids[i], ids[j]] = [ids[j], ids[i]]; act(async () => { await K.api('PATCH', '/api/shelves/' + s.id, { order: ids }); await K.refresh() }) }
  }, true)
  document.addEventListener('change', async e => {
    if (e.target.id === 'shWhich') document.getElementById('shNewWrap').hidden = !!e.target.value
    if (e.target.id === 'shPhoto' && e.target.files[0]) act(async () => {
      const keep = Object.fromEntries(new FormData(e.target.form)); photo = await U.downscale(e.target.files[0], 1400, 1400); render()
      const f = document.getElementById('keepForm'); for (const [k, v] of Object.entries(keep)) if (f.elements[k] && f.elements[k].type !== 'file') f.elements[k].value = v
      document.getElementById('shNewWrap').hidden = !!f.elements.shelf.value
    })
  })
  document.addEventListener('submit', e => {
    const f = e.target; if (f.id !== 'keepForm' && !f.dataset.shNote) return
    e.preventDefault(); e.stopPropagation(); const v = Object.fromEntries(new FormData(f)), btn = f.querySelector('button:not([type])')
    if (f.dataset.shNote) return act(async () => { await K.api('PATCH', '/api/shelves/' + params.id, { thingId: f.dataset.shNote, note: v.note }); await K.refresh(); toast('Saved.') })
    btn.disabled = true
    act(async () => {
      try {
        const what = params.thing ? { thingId: params.thing, from: params.from } : params.post ? { postId: params.post } : kind === 'photo' ? { media: photo } : kind === 'link' ? { link: v.link } : { words: v.words }
        const r = await K.api('POST', '/api/keep', { ...what, title: v.title, note: v.note, shelfId: v.shelf, newShelf: v.newShelf })
        photo = null; await K.refresh(false); go('shelf', { id: r.shelfId })
      } finally { btn.disabled = false }
    })
  }, true)
  if (K.ready) render()
})()

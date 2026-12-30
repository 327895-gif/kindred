// hellosame first visit: tap what sounds like you (docs/CONCEPT.md stage 4). Styles: .wl-* in public/shell.css. Words: server/wall.js.
// CLUE: every word shown comes from the server, and was written by somebody here. Never put a list of words in this file.
// CLUE: tiles are added, never redrawn, so nothing you are about to tap moves away except to make room for what your own tap opened.
;(function () {
  'use strict'
  const $ = s => document.querySelector(s), MAX = 12, me = () => state.profile, key = t => t.toLowerCase().trim()
  let w = null // { picks: Map(key -> text), have: Map(key -> text), edit, busy }

  function open({ edit = false, picks = [] } = {}) {
    if (w) return
    w = { picks: new Map(picks.map(t => [key(t), t])), have: new Map(), edit }
    const el = document.createElement('div'); el.id = 'hsWall'; el.className = 'wl'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'wlTitle')
    el.innerHTML = `<div class="wl-top"><h1 id="wlTitle" tabindex="-1">Tap what sounds like you</h1><form class="wl-add" data-wall-form><input id="wlOwn" maxlength="30" placeholder="Or type your own" aria-label="Type your own" autocomplete="off"><button class="button">Add</button></form><button class="hs-textlink" data-wall="skip">${edit ? 'Cancel' : 'Skip'}</button></div>
      <div class="wl-in"><p class="wl-note" id="wlNote" role="status"></p><div class="wl-words" id="wlWords"></div><button class="button wl-more" data-wall="more" hidden>More words</button></div>
      <div class="wl-foot"><span id="wlCount" role="status"></span><button class="button primary" data-wall="done">${edit ? 'Use these' : 'See who’s here'}</button></div>`
    document.body.append(el); document.body.classList.add('hs-noscroll')
    for (const x of document.body.children) if (x !== el && x.id !== 'toast' && !x.classList.contains('toast') && x.tagName !== 'SCRIPT') x.inert = true // the page behind cannot be reached with Tab
    for (const t of picks) put(t); count(); $('#wlTitle').focus({ preventScroll: true }); more(true)
  }
  function close() { if (!w) return; w = null; $('#hsWall')?.remove(); document.body.classList.remove('hs-noscroll'); for (const x of document.body.children) x.inert = false }
  window.hsWallClose = close

  function put(t, after, fresh) { // one tile, once
    if (w.have.has(key(t))) return null
    w.have.set(key(t), t); const b = document.createElement('button'); b.type = 'button'; b.className = 'wl-word' + (fresh ? ' wl-new' : ''); b.dataset.wall = 'word'; b.dataset.t = t; b.textContent = t; b.setAttribute('aria-pressed', w.picks.has(key(t)))
    after ? after.after(b) : $('#wlWords').append(b); return b
  }
  const tile = t => [...document.querySelectorAll('.wl-word')].find(b => key(b.dataset.t) === key(t))
  const ask = async word => (await K.api('POST', '/api/wall', { word, have: [...w.have.values()] }))
  async function more(first) {
    const mine = w, btn = $('.wl-more'); btn.disabled = true
    try {
      const r = await ask(); if (w !== mine) return
      for (const t of r.words) put(t); btn.hidden = !r.more
      if (first) $('#wlNote').textContent = r.words.length ? 'Everything here was written by people on hellosame.' : w.have.size ? 'Nobody here has written anything else yet.' : 'Nobody here has written anything yet. Type a song, a game, a place, whatever it is.'
      if (first && !r.words.length && !w.have.size) { $('#wlTitle').textContent = 'What are you into?'; $('#wlOwn').placeholder = 'Type one thing'; $('#wlOwn').focus() }
    } catch (e) { if (w === mine) { $('#wlNote').textContent = e.message || 'Could not load the words.'; btn.hidden = false } } finally { btn.disabled = false }
  }
  async function beside(t, b) { // what is close to it opens next to it
    const mine = w; try { const r = await ask(t); if (w !== mine || !w.picks.has(key(t))) return; let at = b; for (const x of r.words) at = put(x, at, true) || at } catch {} // the tap itself worked; the extra words are only extra
  }
  function pick(t, b) {
    if (w.picks.size >= MAX) { toast(`${MAX} is the most you can pick. Tap one again to undo it.`); return false }
    w.picks.set(key(t), t); b.setAttribute('aria-pressed', 'true'); count(); beside(t, b); return true
  }
  const count = () => { const n = w.picks.size; $('#wlCount').textContent = n ? `${n} picked. Tap one again to undo.` : ''; $('[data-wall=done]').disabled = !n }
  async function done() {
    const picks = [...w.picks.values()]
    if (w.edit) { close(); const f = $('#editInterests'); if (f) { f.value = picks.join(', '); f.dispatchEvent(new Event('input', { bubbles: true })) } return }
    const b = $('[data-wall=done]'); b.disabled = true
    try { await K.api('PATCH', '/api/me', { name: me().name, bio: me().bio || '', interests: picks }); await K.api('POST', '/api/me/onboarded') } catch (e) { toast(e.message || 'Could not save. Try again.'); b.disabled = false; return }
    await K.refresh(); close(); go('home')
  }
  async function skip() {
    if (w.edit) return close()
    close(); try { await K.api('POST', '/api/me/onboarded'); me().onboarded = true } catch (e) { toast(e.message || 'Something went wrong.') }
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-wall]'); if (!b) return
    const a = b.dataset.wall
    if (a === 'edit') return open({ edit: true, picks: [...new Map(($('#editInterests')?.value || '').split(',').map(x => x.trim()).filter(Boolean).map(t => [key(t), t])).values()].slice(0, MAX) })
    if (!w) return
    if (a === 'word') { const t = b.dataset.t; if (w.picks.delete(key(t))) { b.setAttribute('aria-pressed', 'false'); count() } else pick(t, b) }
    else if (a === 'more') more()
    else if (a === 'skip') skip()
    else if (a === 'done') done()
  })
  document.addEventListener('submit', e => {
    if (!e.target.matches('[data-wall-form]')) return
    e.preventDefault(); const f = $('#wlOwn'), t = f.value.replace(/[\s,]+/g, ' ').trim(); if (!t || !w) return // a comma separates interests in Edit profile
    let b = tile(t); if (b && w.picks.has(key(t))) { f.value = ''; return b.scrollIntoView?.({ block: 'center' }) }
    if (w.picks.size >= MAX) return pick(t, b)
    if (!b) { b = put(t); $('#wlWords').prepend(b) }
    if (pick(b.dataset.t, b)) { f.value = ''; b.scrollIntoView?.({ block: 'nearest' }) }
  }, true)

  // a new account sees this once. Someone who already said what they like never does
  window.hsFirst = () => { const p = me(); if (K.ready && p && p.id && p.ageBand !== 'unknown' && !p.onboarded && !(p.interests || []).length) open() }
  if (K.ready && !location.search) window.hsFirst()
})()

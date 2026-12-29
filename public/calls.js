// hellosame in-call extras (docs/DESIGN.md "Calls"). Loaded before live.js, which owns the call itself and asks here for the two panels.
//   Table: put something from one of your boards between you, draw on it together, save it. server/table.js keeps it for as long as the call lasts.
//   Looks: light, colour and lens on your OWN camera (public/looks.js). Nobody can change how someone else looks.
// Clicks: data-call. Styles: .ct-* and .cl-* in public/shell.css.
;(function () {
  'use strict'
  const $ = s => document.querySelector(s), live = () => window.HSLive, L = window.HSLooks, W = 1000, H = 625
  const me = () => state.profile || {}, tx = m => live().send(m), host = u => { try { return new URL(u).hostname.replace(/^www\./, '') } catch { return '' } }
  const boards = () => (state.shelves || []).filter(s => s.owner === me().id && s.items.length), thing = id => (state.things || {})[id]
  const src = t => { const p = t.postId && basePosts.find(x => x.id === t.postId); return t.mediaUrl || (p && p.kind !== 'video' ? p.mediaData : '') || '' }

  // ---------- the table ----------
  let table = null, mine = [], pen = { c: '#e8902c', w: 8 }, board = '' // mine = my lines the other side has been sent, in order
  const COLORS = ['#ffffff', '#1f1f1f', '#d0312d', '#e8902c', '#f2cf3b', '#2f7d4f', '#2d63c8', '#8b4fb3']
  const P = window.HSPen({ id: 'ctInk', pen: () => pen, base: x => { for (const s of table?.ink || []) window.HSPen.line(x, s) }, done: s => { if (!table) return; table.ink.push(s); tx({ type: 'table-ink', on: table.item.id, s }) } })
  function drawTable() {
    const o = $('#liveOverlay'), wrap = $('.hs-stage-wrap'); if (!o || !wrap) return
    o.classList.toggle('has-table', !!table); $('#hsTable')?.remove(); if (!table) return
    const i = table.item, own = table.by === me().id, had = boards().some(s => s.items.some(x => x.id === i.id)), all = (state.shelves || []).filter(s => s.owner === me().id)
    wrap.insertAdjacentHTML('beforeend', `<section class="ct" id="hsTable" aria-label="On the table"><div class="ct-top"><b>${esc(i.title || (i.link ? host(i.link) : ''))}</b><small>${own ? 'You put this here' : 'From ' + esc((live().partner() || {}).name || 'them')}</small></div>
      <div class="ct-page">${i.media ? `<img src="${esc(i.media)}" alt="${esc(i.title)}">` : `<div class="ct-words">${i.words ? `<p class="hs-desc">${esc(i.words)}</p>` : `<b>${esc(i.title)}</b>`}${i.link ? `<small>${esc(host(i.link))}</small>` : ''}</div>`}<canvas id="ctInk" width="${W}" height="${H}" aria-label="Draw on it. You both see it"></canvas></div>
      <div class="pl-pens" role="group" aria-label="Pens">${COLORS.map(c => `<button class="pl-ink" data-call="ink" data-c="${c}" style="--ink-c:${c}" aria-label="Colour ${c}" aria-pressed="${c === pen.c}"></button>`).join('')}<input type="range" id="ctWidth" min="2" max="40" value="${pen.w}" aria-label="Pen size"></div>
      <div class="ct-acts"><button class="button" data-call="undo">Undo mine</button><button class="button" data-call="wipe">Clear drawing</button>${i.link ? `<a class="button" href="${esc(i.link)}" target="_blank" rel="noopener noreferrer">Open ${esc(host(i.link))}</a>` : ''}${had ? '' : `<select id="ctSave" class="setting-field" aria-label="Save to a board"><option value="">Save to a board</option>${all.map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('')}<option value="+">A new board</option></select>`}<button class="button" data-call="off">Take it off</button></div></section>`)
    P.paint()
  }
  function tablePanel() {
    const bs = boards(), cur = bs.find(s => s.id === board) || bs.at(-1)
    if (!cur) return '<div class="cl-panel"><p class="r3-note">You have nothing on a board yet. Save things in Explore, and you can put them between you here.</p></div>'
    return `<div class="cl-panel"><p class="hs-fine">Pick something of yours. You both see it, and you can both draw on it.</p>${bs.length > 1 ? `<select id="ctBoard" class="setting-field" aria-label="Board">${bs.slice().reverse().map(s => `<option value="${esc(s.id)}" ${s === cur ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>` : `<h3>${esc(cur.name)}</h3>`}
      <div class="ct-pick">${cur.items.map(i => { const t = thing(i.id); if (!t) return ''; const u = src(t); return `<button data-call="put" data-id="${esc(i.id)}" aria-label="Put ${esc(i.title || 'this')} on the table">${u ? `<img src="${esc(u)}" alt="" loading="lazy">` : `<span>${esc((i.title || t.words || host(t.link)).slice(0, 70))}</span>`}</button>` }).join('')}</div></div>`
  }

  // ---------- looks ----------
  const chip = (a, v, t, on) => `<button class="r3-chip ${on ? 'on' : ''}" data-call="${a}" data-v="${esc(v)}" aria-pressed="${!!on}">${t}</button>`
  function looksPanel(solo) {
    const k = L.get(), pics = boards().flatMap(s => s.items).map(i => ({ i, u: thing(i.id) && src(thing(i.id)) })).filter((x, n, a) => x.u && a.findIndex(y => y.u === x.u) === n).slice(0, 12)
    const slider = (id, t, min, v) => `<label class="cl-slide"><span>${t}</span><input type="range" data-look="${id}" min="${min}" max="1" step="0.05" value="${v}"></label>`, slow = k.slow && Date.now() - k.slow < 6e4
    return `<div class="cl-panel"><h3>Light</h3><p class="hs-fine">Take the light from a picture on one of your boards${solo ? ', or from their side' : ''}.</p>
      <div class="r3-chips">${chip('light-off', '', 'Your own', !k.light)}${solo ? chip('light-them', '', 'Their light', k.from === 'them') : ''}</div>
      ${pics.length ? `<div class="ct-pick small">${pics.map(p => `<button class="${k.from === p.u ? 'on' : ''}" data-call="light" data-v="${esc(p.u)}" aria-pressed="${k.from === p.u}" aria-label="Light from ${esc(p.i.title || 'this picture')}"><img src="${esc(p.u)}" alt=""></button>`).join('')}</div>` : ''}
      ${k.light ? slider('strength', 'How much', 0, k.strength) : ''}${slider('warmth', 'Cool to warm', -1, k.warmth)}${slider('flicker', 'Candle flicker', 0, k.flicker)}
      <h3>Lens</h3><div class="r3-chips">${L.LENSES.map(([v, t]) => chip('lens', v, t, k.lens === v)).join('')}</div>
      <h3>Come in slowly</h3><p class="hs-fine">You start as big squares and sharpen over a minute.</p><div class="r3-chips">${slow ? chip('slow-stop', '', 'Show me now', true) : chip('slow', '', 'Start', false)}</div>
      <p class="hs-fine cl-foot">Only your own picture changes, on this device.${solo ? ' The nudity check still looks at your real camera.' : ''}</p>${L.on() ? '<button class="button" data-call="clear">Everything off</button>' : ''}</div>`
  }
  const redraw = () => { live().refreshLook(); live().redrawPanel() }
  const imageOf = u => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('That picture could not be opened.')); i.src = u })

  // ---------- clicks ----------
  const act = async fn => { try { await fn() } catch (e) { toast(e.message || 'Something went wrong.') } }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-call]'); if (!b) return; const d = b.dataset, a = d.call; e.preventDefault(); e.stopPropagation()
    if (a === 'put') { tx({ type: 'table-put', id: d.id }); live().closePanel() } // room for the thing itself
    else if (a === 'off') tx({ type: 'table-off' })
    else if (a === 'undo') tx({ type: 'table-undo', on: table?.item.id })
    else if (a === 'wipe') tx({ type: 'table-wipe', on: table?.item.id })
    else if (a === 'ink') { pen.c = d.c; document.querySelectorAll('#hsTable .pl-ink').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.c === pen.c))) }
    else if (a === 'light') act(async () => { const i = await imageOf(d.v); L.set({ light: L.lightOf(i, i.naturalWidth, i.naturalHeight), from: d.v }); redraw() })
    else if (a === 'light-them') { const v = $('#remoteVideo'), l = v && L.lightOf(v, v.videoWidth, v.videoHeight); if (!l) return toast('Their camera isn’t on yet.'); L.set({ light: l, from: 'them' }); redraw() }
    else if (a === 'light-off') { L.set({ light: null, from: '' }); redraw() }
    else if (a === 'lens') { L.set({ lens: d.v }); redraw() }
    else if (a === 'slow') { const at = Date.now(); L.set({ slow: at }); redraw(); setTimeout(() => { if (L.get().slow === at) { L.set({ slow: 0 }); redraw() } }, 60500) }
    else if (a === 'slow-stop') { L.set({ slow: 0 }); redraw() }
    else if (a === 'clear') { L.clear(); redraw() }
  }, true)
  document.addEventListener('input', e => { const t = e.target; if (t.dataset?.look) { L.set({ [t.dataset.look]: Number(t.value) }); live().refreshLook() } else if (t.id === 'ctWidth') pen.w = Number(t.value) })
  document.addEventListener('change', e => {
    const t = e.target
    if (t.id === 'ctBoard') { board = t.value; live().redrawPanel() }
    if (t.id === 'ctSave' && t.value && table) act(async () => {
      const id = table.item.id, to = t.value === '+' ? { newShelf: (prompt('Name the new board') || '').trim() } : { shelfId: t.value }; t.value = ''; if ('newShelf' in to && !to.newShelf) return
      const from = (state.shelves || []).find(s => s.owner !== me().id && s.items.some(i => i.id === id)); await K.api('POST', '/api/keep', { thingId: id, from: from?.id, ...to }); await K.refresh(false); toast('Saved to your board.'); drawTable()
    })
  })

  window.HSCalls = {
    msg(m) { // from the server, through live.js
      if (m.type === 'table') { P.drop(); table = m.item ? { item: m.item, by: m.by, ink: m.ink || [] } : null; drawTable() }
      else if (m.type === 'table-ink' && table) { table.ink.push(m.s); P.paint() }
      else if (m.type === 'table-no') toast(m.reason)
    },
    panel: (kind, solo) => kind === 'table' ? tablePanel() : looksPanel(solo), draw: drawTable, hasTable: () => !!table, end() { table = null; P.drop() },
    /** what is on the table as a picture, for a report: never shown to anyone but moderators */
    async evidence(face) {
      if (!table) return face
      const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 480; c.height = 600
      try {
        x.fillStyle = '#222'; x.fillRect(0, 0, 480, 600); if (face) { const f = await imageOf(face), k = Math.min(480 / f.width, 290 / f.height); x.drawImage(f, 0, 0, f.width * k, f.height * k) }
        x.save(); x.translate(0, 300); x.scale(.48, .48); if (table.item.media) { const i = await imageOf(table.item.media), k = Math.min(W / i.width, H / i.height); x.drawImage(i, (W - i.width * k) / 2, (H - i.height * k) / 2, i.width * k, i.height * k) } else { x.fillStyle = '#fff'; x.font = '28px sans-serif'; (table.item.words || table.item.title || table.item.link).match(/.{1,60}(\s|$)|.{1,60}/g)?.slice(0, 16).forEach((t, n) => x.fillText(t, 30, 50 + n * 36)) }
        for (const s of table.ink) window.HSPen.line(x, s); x.restore(); return c.toDataURL('image/jpeg', .8)
      } catch { return face }
    }
  }
})()

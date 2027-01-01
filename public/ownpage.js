// hellosame spaces (docs/CONCEPT.md stage 7, server/ownpage.js): the second layer behind someone's profile, and arranging it. What visitors use in it is public/space.js, loaded before this.
// A page is blocks on a grid 48 columns wide (--u is one column). They may overlap and lean. Everything is sized in --u, so it looks the same on every wide screen.
// On a phone (.op-c under 760px) the same blocks stand under each other in reading order: public/shell.css, .op-*.
// CLUE: public/shell.js profile() shows this only for the tab 'space', behind a button. It never replaces the profile.
// CLUE: the editor is route 'create-page', which live updates never redraw (kindred.js NO_AUTO_RENDER). It draws itself: draw() after a change, only styles while something is being dragged.
// CLUE: no ready-made themes or templates, and there must never be any. The first arrangement and its colours come from the person's own words, boards and pictures.
;(function () {
  'use strict'
  const U = window.HSU, { me, img, personById } = U, $ = s => document.querySelector(s), COLS = 48, MAX = 40
  const thing = id => (state.things || {})[id], board = id => (state.shelves || []).find(s => s.id === id), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), copy = x => JSON.parse(JSON.stringify(x))
  const act = async fn => { try { await fn() } catch (e) { toast(e.message || 'Something went wrong.') } }
  const TEXT = ['name', 'about', 'words', 'playing'], ONCE = ['name', 'photo', 'about', 'clip', 'playing', 'questions', 'swap', 'wall', 'same'], SP = window.HSSpace, live = b => SP.KINDS.includes(b.k)
  const LABEL = { name: 'Your name', photo: 'Your photo', about: 'About you', words: 'Words', board: 'A board', thing: 'One thing off a board', clip: 'Your hello clip', playing: 'Playing now', drawing: 'A drawing', colour: 'Plain colour', ...SP.LABEL }
  const FONTS = [['plain', 'Plain'], ['typed', 'Typed'], ['heavy', 'Heavy'], ['book', 'Old book'], ['black', 'Blackletter'], ['hand', 'By hand'], ['wide', 'Wide']]

  // ---------- colours: the same reading rule as the server ----------
  const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), hexOf = a => '#' + a.map(v => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('')
  const light = c => { const v = rgb(c).map(x => x / 255).map(x => x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2] }
  const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + .05) / (y + .05) }
  const readable = (ink, bg) => ink && contrast(ink, bg) >= 4.5 ? ink : contrast('#000000', bg) >= contrast('#ffffff', bg) ? '#000000' : '#ffffff'
  const behind = (b, page) => b.bg || page.bg

  // ---------- one block ----------
  const photoOf = t => t.mediaUrl || (t.postId && (p => p && p.kind !== 'video' && p.mediaData)(basePosts.find(p => p.id === t.postId))) || ''
  function inside(b, p) { // '' = there is nothing to show for it any more
    if (live(b)) return SP.html(b, p)
    const t = b.k === 'thing' && thing(b.ref), s = b.k === 'board' && board(b.ref)
    if (b.k === 'name') return `<h1>${esc(p.name)}</h1>`
    if (b.k === 'photo') return p.avatarUrl ? `<img src="${esc(p.avatarUrl)}" alt="${esc(p.name)}">` : ''
    if (b.k === 'about') { const w = String(p.bio ?? p.about ?? '').trim(); return w ? `<p>${esc(w)}</p>` : '' }
    if (b.k === 'words') return `<p>${esc(b.text)}</p>`
    if (b.k === 'clip') return p.helloUrl ? `<picture><source media="(prefers-reduced-motion: reduce)" srcset="${esc(p.helloStill)}"><img src="${esc(p.helloUrl)}" alt="Hello clip of ${esc(p.name)}"></picture>` : ''
    if (b.k === 'playing') { const w = (state.playingNow || {})[p.id]; return w ? `<button data-r3="tab" data-v="playing"><small>Playing now</small><p>${esc(w)}</p></button>` : '' }
    if (b.k === 'drawing') return b.src || b.strokes?.length ? `<img class="op-ink" src="${esc(b.strokes ? inkUrl(b.strokes) : b.src)}" alt="A drawing by ${esc(p.name)}">` : ''
    if (b.k === 'colour') return '<i></i>'
    if (b.k === 'board') return s && s.owner === p.id && s.items.length ? `<button class="op-board" data-shelf="${esc(s.id)}">${window.hsBoardCover(s, 5)}<b>${esc(s.name)}</b></button>` : ''
    const from = t && (state.shelves || []).find(s => s.owner === p.id && s.items.some(i => i.id === t.id)), it = from?.items.find(i => i.id === t.id); if (!it) return ''
    const src = photoOf(t), words = t.words || (t.postId && basePosts.find(x => x.id === t.postId)?.body) || ''
    return `<button data-thing="${esc(t.id)}" data-from="${esc(from.id)}">${src ? `<img src="${esc(src)}" alt="${esc(it.title || it.note || 'A picture')}" loading="lazy">` : `<span class="op-say">${esc(it.title && !words ? it.title : words.slice(0, 400) || it.title)}</span>`}</button>`
  }
  const inkUrl = strokes => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 625">${strokes.map(s => `<polyline points="${(s.p.length === 2 ? [...s.p, ...s.p] : s.p).join(' ')}" fill="none" stroke="${s.c}" stroke-width="${s.w}" stroke-linecap="round" stroke-linejoin="round"/>`).join('')}</svg>`)
  const wordy = b => TEXT.includes(b.k) || (b.k === 'thing' && thing(b.ref) && !photoOf(thing(b.ref)))
  const plate = (b, page) => b.bg || !page.pic || !(wordy(b) || live(b) || b.k === 'board') ? b : { ...b, bg: page.bg } // words never lie straight on a photo: the server does the same
  const place = (b, z) => `--x:${b.x};--y:${b.y};--w:${b.w};--h:${b.h};--t:${b.tilt || 0};z-index:${z + 1}`
  const look = (b, page) => `${b.bg ? `--b:${b.bg};` : ''}--i:${readable(b.ink, behind(b, page))}`
  const attrs = b => `class="op-b${wordy(b) ? ' wordy' : ''}${live(b) ? ' live' : ''}${b.bg ? '' : ' clear'}" data-k="${b.k}" data-font="${b.font || 'plain'}" data-size="${b.size || 2}" data-shape="${b.shape || 'square'}" data-align="${b.align || 'left'}" data-edge="${b.edge || 0}" data-id="${esc(b.id)}"`
  const reading = blocks => blocks.map((b, z) => ({ b, z })).sort((a, c) => a.b.y - c.b.y || a.b.x - c.b.x)
  function sheet(doc, html, p) { // the page behind the blocks
    const { page, blocks } = doc, t = page.pic && (state.shelves || []).some(s => s.owner === p.id && s.items.some(i => i.id === page.pic)) && thing(page.pic), src = t && photoOf(t), rows = Math.max(12, ...blocks.map(b => b.y + b.h)) + 2
    return `<div class="op" data-pattern="${esc(page.pattern || '')}" style="--page:${page.bg};--mark:${readable('', page.bg)}">${src ? `<div class="op-back ${page.tile ? 'tile' : ''}" style="background-image:url('${esc(src).replace(/'/g, '%27')}')"></div>` : ''}<div class="op-c"><div class="op-in" style="--rows:${rows}">${html}</div></div></div>`
  }
  function view(doc, p) {
    const list = reading(doc.blocks).map(x => ({ ...x, in: inside(x.b, p) })).filter(x => x.in), flow = list.filter(x => x.b.k !== 'colour')
    // on a phone, narrow blocks stand two beside each other; one without a neighbour takes the whole width
    const half = new Set(); for (let i = 0; i < flow.length; i++) if (flow[i].b.w <= 22 && flow[i + 1]?.b.w <= 22 && !live(flow[i].b) && !live(flow[i + 1].b)) { half.add(flow[i].b.id); half.add(flow[++i].b.id) }
    return sheet(doc, list.map(({ b, z, in: h }) => `<div ${attrs(plate(b, doc.page))} ${half.has(b.id) ? 'data-half' : ''} style="${place(b, z)};${look(plate(b, doc.page), doc.page)}">${h}</div>`).join(''), p)
  }

  // ---------- on a profile ----------
  const got = {}, asking = {}
  async function load(id, v) {
    if (asking[id] === v) return; asking[id] = v
    try { got[id] = await K.api('GET', `/api/people/${encodeURIComponent(id)}/page`); got[id].v = v; if ((route === 'person-detail' && params.id === id) || (route === 'profile' && me().id === id)) { if (params.tab === 'space') K.redraw() } } catch { /* taken down a moment ago: the next update says so */ } finally { delete asking[id] }
  }
  window.hsOwn = {
    has: id => !!(state.pagesAt || {})[id],
    html(p) { const v = (state.pagesAt || {})[p.id], g = got[p.id]; if (!g || g.v !== v) load(p.id, v); return g ? view(g, p) : '<div class="op" aria-busy="true"></div>' },
  }

  // ---------- the editor ----------
  let doc = null, first = '', sel = '', past = [], swatches = [], see = '', shown = '', pen = { c: '#111111', w: 10 }, drag = null
  const mine = () => ({ ...me() }), cur = () => doc?.blocks.find(b => b.id === sel), newId = () => { let id; do id = Math.random().toString(36).slice(2, 8); while (doc.blocks.some(b => b.id === id)); return id }
  const keep = () => { past.push(JSON.stringify(doc)); if (past.length > 60) past.shift() }, dirty = () => doc && JSON.stringify(doc) !== first
  const boardsOf = () => (state.shelves || []).filter(s => s.owner === me().id && s.items.length), mineThings = () => [...new Set(boardsOf().flatMap(s => s.items.map(i => i.id)))].map(thing).filter(Boolean)

  // colours out of someone's own pictures: the ones that take up most room and differ from each other
  async function colours() {
    const srcs = [me().avatarUrl, me().bannerUrl, ...mineThings().map(photoOf)].filter(Boolean).slice(0, 14), bins = new Map()
    await Promise.all(srcs.map(src => new Promise(done => { const i = new Image(); i.onerror = done; i.onload = () => { try { const c = document.createElement('canvas'); c.width = c.height = 28; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(i, 0, 0, 28, 28); const d = x.getImageData(0, 0, 28, 28).data; for (let n = 0; n < d.length; n += 4) { if (d[n + 3] < 200) continue; const k = [d[n] >> 5, d[n + 1] >> 5, d[n + 2] >> 5].join(), o = bins.get(k) || [0, 0, 0, 0]; o[0] += d[n]; o[1] += d[n + 1]; o[2] += d[n + 2]; o[3]++; bins.set(k, o) } } catch {} done() }; i.src = src })))
    const all = [...bins.values()].map(o => ({ c: [o[0] / o[3], o[1] / o[3], o[2] / o[3]], n: o[3] })).map(x => ({ ...x, n: x.n * (1 + (Math.max(...x.c) - Math.min(...x.c)) / 60) })).sort((a, b) => b.n - a.n), out = []
    for (const x of all) if (out.length < 9 && out.every(y => Math.hypot(...x.c.map((v, i) => v - y[i])) > 62)) out.push(x.c)
    return out.map(hexOf)
  }
  const pick = a => a[Math.floor(Math.random() * a.length)], between = (a, b) => a + Math.floor(Math.random() * (b - a + 1))
  // an arrangement nobody else has: every block takes the highest free spot it fits in, in a size and lettering drawn at random. Your words and drawings stay as they are
  function starters() { // what visitors can use, from what is really there
    const v = SP.videosOf(me().id), pics = SP.boardsOf(me().id).filter(s => s.items.length > 1).at(-1)
    return [...(v.length ? [{ k: 'play', refs: v.slice(-12) }] : []), ...(pics ? [{ k: 'flick', ref: pics.id }] : []), { k: 'questions' }, { k: 'swap' }, { k: 'wall' }, { k: 'same' }]
  }
  function arrange(kept) {
    const p = mine(), tones = swatches.length ? swatches : ['#181818', '#f1f1f1'], bg = pick(tones), other = () => pick(tones.filter(c => c !== bg).concat(tones.length < 2 ? ['#111111', '#ffffff'] : [])), voice = [pick(FONTS)[0], pick(FONTS)[0]], shape = pick(['square', 'soft', 'cut'])
    const old = kept?.blocks || [], was = k => old.find(b => b.k === k) || {}, base = (k, w, h, more = {}) => ({ ...was(k), k, w, h, bg: '', ink: '', font: voice[0], size: 2, align: 'left', shape, tilt: 0, edge: 0, ...more })
    const title = base('name', p.name.length > 14 ? between(28, 44) : between(20, 34), 8, { size: Math.random() < .5 ? 5 : 4, align: pick(['left', 'center', 'right']) }), rest = []
    if (p.avatarUrl) { const s = between(11, 18); rest.push(base('photo', s, s, { shape: pick(['circle', 'square', 'leaf', 'soft', 'cut']) })) }
    if (String(p.bio || '').trim()) rest.push(base('about', between(15, 24), 8, { bg: other(), size: 2, font: pick([voice[1], 'plain', 'typed']) }))
    if (p.helloUrl) { const w = between(14, 22); rest.push(base('clip', w, Math.round(w * .625))) }
    if ((state.playingNow || {})[p.id]) rest.push(base('playing', between(11, 18), 5, { bg: other() }))
    const free = kept ? old.filter(b => ['words', 'drawing', 'board', 'thing'].includes(b.k) || live(b)) : [...starters(), ...SP.boardsOf(me().id).slice(-2).map(s => ({ k: 'board', ref: s.id })), ...mineThings().filter(photoOf).slice(-2).map(t => ({ k: 'thing', ref: t.id }))]
    for (const b of free) { if (live(b)) { const [w, h] = SP.SIZE[b.k]; rest.push({ ...base(b.k, w + between(0, 4), h, { bg: other(), font: pick(['plain', voice[1]]), size: 1, shape: shape === 'cut' ? 'square' : shape }), id: b.id, ref: b.ref, text: b.text, refs: b.refs, options: b.options }); continue } const w = b.k === 'thing' ? between(9, 17) : between(13, 23); rest.push({ ...base(b.k, w, b.k === 'words' ? 6 : Math.round(w * (b.k === 'thing' ? pick([.75, 1, 1.25]) : .7)), { bg: b.k === 'words' ? other() : '', font: b.k === 'words' ? b.font || voice[1] : voice[1] }), ...{ id: b.id, ref: b.ref, text: b.text, strokes: b.strokes, src: b.src } }) }
    rest.sort(() => Math.random() - .5); const list = [title, ...rest], used = new Set(['']), put = []
    for (const b of list) { if (!b.id || used.has(b.id)) do b.id = Math.random().toString(36).slice(2, 8); while (used.has(b.id)); used.add(b.id) }
    const d = { page: { bg, pattern: pick(['', '', 'dots', 'lines', 'grid', 'checks']), pic: '', tile: false }, blocks: list }
    measure(d, '', true); const gap = between(0, 2)
    for (const b of list) { Object.assign(b, spot(b, put, gap)); put.push(b); if (gap && !wordy(b) && b.k !== 'board' && Math.random() < .3) b.tilt = between(-3, 3) } // leaning only where there is room for it
    return d
  }
  // words are never cut off: a block of words grows to hold them, or with fit takes exactly their height. Measured on a hidden page as wide as a real one
  function measure(d, only, fit) {
    const list = d.blocks.filter(b => wordy(b) && (!only || b.id === only)); if (!list.length) return
    const box = document.createElement('div'); box.className = 'op-measure'; box.innerHTML = view({ page: d.page, blocks: list.map((b, i) => ({ ...b, x: 0, y: i, tilt: 0 })) }, mine()); document.body.append(box)
    // CLUE: the same words can break into one more line at another width, so they get the most they need at any of these
    const need = new Map(), els = [...box.querySelectorAll('.op-b')]; for (const el of els) el.style.minHeight = '0'
    for (const w of new Set([1244, 1000, 860, $('#oeCanvas .op-in')?.clientWidth].filter(w => w > 760))) { box.style.width = w + 'px'; const u = box.querySelector('.op-in').clientWidth / COLS; if (u) for (const el of els) need.set(el.dataset.id, Math.max(need.get(el.dataset.id) || 0, clamp(Math.ceil((el.scrollHeight + 1) / u), 2, 100))) }
    for (const b of list) { const n = need.get(b.id); if (n && (fit || n > b.h)) b.h = n }
    box.remove()
  }
  // the highest place at or under row `from` where b covers nothing
  function spot(b, others, gap, from = gap) {
    let best = null
    for (let x = gap; x <= COLS - b.w - gap || x === gap; x++) {
      let y = from; for (let again = true; again;) { again = false; for (const o of others) if (x < o.x + o.w + gap && o.x < x + b.w + gap && y < o.y + o.h + gap && o.y < y + b.h + gap) { y = o.y + o.h + gap; again = true } }
      if (!best || y < best.y || (y === best.y && Math.random() < .3)) best = { x: clamp(x, 0, COLS - b.w), y }
    }
    return best
  }

  const opt = (key, list, on) => `<div class="oe-opts" role="group">${list.map(([v, t]) => `<button type="button" data-oe="set" data-key="${key}" data-v="${esc(String(v))}" aria-pressed="${String(v) === String(on)}">${t}</button>`).join('')}</div>`
  const tint = (key, on, clear) => `<div class="oe-ink">${clear ? `<button type="button" class="none" data-oe="set" data-key="${key}" data-v="" aria-pressed="${!on}">${clear}</button>` : ''}${[...swatches, '#111111', '#ffffff'].map(c => `<button type="button" style="--c:${c}" data-oe="set" data-key="${key}" data-v="${c}" aria-pressed="${on === c}" aria-label="Colour ${c}"></button>`).join('')}<label title="Any colour"><input type="color" data-oe-in="${key}" value="${on || '#888888'}" aria-label="Any colour"></label></div>`
  const part = (t, h) => `<section><h3>${t}</h3>${h}</section>`
  function panel() {
    const b = cur(), page = doc.page
    if (!b) {
      const n = doc.blocks.length, have = k => ONCE.includes(k) && doc.blocks.some(x => x.k === k), can = { photo: me().avatarUrl, about: String(me().bio || '').trim(), clip: me().helloUrl, playing: (state.playingNow || {})[me().id], board: boardsOf().length, thing: mineThings().length, play: SP.videosOf(me().id).length, flick: SP.boardsOf(me().id).length }, button = k => `<button type="button" data-oe="add" data-v="${k}" ${n >= MAX ? 'disabled' : ''}>${LABEL[k]}${SP.NOTE[k] ? `<small>${SP.NOTE[k]}</small>` : ''}</button>`, offer = l => l.filter(k => !have(k) && (!(k in can) || can[k]))
      const pics = mineThings().filter(photoOf)
      return part('Things people can use', `<div class="oe-add">${offer(SP.KINDS).map(button).join('')}</div>${can.play ? '' : '<p class="hs-fine">Save a YouTube link to a board and you can put a player here.</p>'}`) + part('Things to look at', `<div class="oe-add">${offer(['words', 'thing', 'board', 'drawing', 'colour', 'photo', 'about', 'clip', 'playing', 'name']).map(button).join('')}</div>${n >= MAX ? `<p class="hs-fine">That’s ${MAX} blocks, the most a page holds.</p>` : ''}`)
        + part('Behind everything', tint('page.bg', page.bg) + opt('page.pattern', [['', 'Flat'], ['dots', 'Dots'], ['lines', 'Lines'], ['grid', 'Grid'], ['checks', 'Checks']], page.pattern) + (pics.length ? `<div class="ct-pick small oe-pics"><button type="button" data-oe="set" data-key="page.pic" data-v="" class="${page.pic ? '' : 'on'}"><span>None</span></button>${pics.map(t => `<button type="button" data-oe="set" data-key="page.pic" data-v="${esc(t.id)}" class="${page.pic === t.id ? 'on' : ''}" aria-label="Use this picture"><img src="${esc(photoOf(t))}" alt="" loading="lazy"></button>`).join('')}</div>${page.pic ? opt('page.tile', [['', 'Fill the page'], ['1', 'Repeat it']], page.tile ? '1' : '') : ''}` : '<p class="hs-fine">Photos on your boards can go here too.</p>'))
        + part('Start over', '<div class="oe-row"><button type="button" class="button" data-oe="mix">Mix it up</button>' + ((state.pagesAt || {})[me().id] ? '<button type="button" class="hs-textlink" data-oe="gone">Take my space down</button>' : '') + '</div>')
    }
    const text = TEXT.includes(b.k), letters = wordy(b) || live(b) || b.k === 'board'
    return `<div class="oe-head"><h2>${LABEL[b.k]}</h2><button type="button" class="hs-textlink" data-oe="none">Done</button></div>`
      + (b.k === 'words' ? `<section><textarea id="oeText" maxlength="600" rows="4" aria-label="Words">${esc(b.text)}</textarea></section>` : '')
      + (live(b) ? `<p class="hs-fine">${SP.NOTE[b.k]}</p>` + part(b.k === 'ask' ? 'Your question' : 'Heading', `<input class="oe-line" data-oe-in="text" maxlength="140" value="${esc(b.text || '')}" placeholder="${b.k === 'ask' ? 'What do you want to know?' : 'Leave empty for the usual one'}" aria-label="${b.k === 'ask' ? 'Your question' : 'Heading'}">`) : '')
      + (b.k === 'ask' ? part('Answers to pick from', b.options.map((a, i) => `<div class="oe-row oe-answer"><input class="oe-line" data-oe-in="opt" data-id="${esc(a.id)}" maxlength="60" value="${esc(a.text)}" placeholder="Answer ${i + 1}" aria-label="Answer ${i + 1}">${b.options.length > 2 ? `<button type="button" class="hs-textlink" data-oe="unopt" data-v="${esc(a.id)}">Remove</button>` : ''}</div>`).join('') + (b.options.length < 6 ? '<button type="button" class="button" data-oe="opt">Another answer</button>' : '') + '<p class="hs-fine">Changing the question clears its votes. Changing an answer clears the votes for that answer.</p>') : '')
      + (b.k === 'flick' ? part('Which board', `<select data-oe-in="ref" aria-label="Which board">${SP.boardsOf(me().id).map(s => `<option value="${esc(s.id)}" ${s.id === b.ref ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>`) : '')
      + (b.k === 'play' ? part('Which videos', `<div class="oe-add">${SP.videosOf(me().id).map(id => `<button type="button" data-oe="vid" data-v="${esc(id)}" aria-pressed="${b.refs.includes(id)}">${esc(SP.title(id))}</button>`).join('')}</div>`) : '')
      + (b.k === 'about' ? '<p class="hs-fine">These are the words from Edit profile.</p>' : '')
      + (b.k === 'board' ? part('Which board', `<select data-oe-in="ref" aria-label="Which board">${boardsOf().map(s => `<option value="${esc(s.id)}" ${s.id === b.ref ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>`) : '')
      + (b.k === 'thing' ? part('Which one', `<div class="ct-pick small oe-pics">${mineThings().map(t => `<button type="button" data-oe="set" data-key="ref" data-v="${esc(t.id)}" class="${t.id === b.ref ? 'on' : ''}">${photoOf(t) ? `<img src="${esc(photoOf(t))}" alt="" loading="lazy">` : `<span>${esc((t.words || window.hsThingName(t.id)).slice(0, 40))}</span>`}</button>`).join('')}</div>`) : '')
      + (b.k === 'drawing' ? `<section><canvas id="oeSheet" width="1000" height="625" aria-label="Draw here"></canvas><div class="pl-pens" role="group" aria-label="Pens">${[...new Set(['#111111', '#ffffff', ...swatches.slice(0, 6)])].map(c => `<button type="button" class="pl-ink" data-oe="pen" data-v="${c}" style="--ink-c:${c}" aria-label="Pen ${c}" aria-pressed="${c === pen.c}"></button>`).join('')}<input type="color" data-oe-in="pen" value="${pen.c}" aria-label="Any pen colour"><input type="range" data-oe-in="nib" min="2" max="50" value="${pen.w}" aria-label="Pen size"><button type="button" class="button" data-oe="unline">Take back a line</button></div></section>` : '')
      + (letters ? part('Lettering', `<div class="oe-fonts">${FONTS.map(([v, t]) => `<button type="button" class="oe-font" data-font="${v}" data-oe="set" data-key="font" data-v="${v}" aria-pressed="${v === b.font}">${t}</button>`).join('')}</div>` + opt('size', [[1, 'XS'], [2, 'S'], [3, 'M'], [4, 'L'], [5, 'XL']], b.size) + opt('align', [['left', 'Left'], ['center', 'Middle'], ['right', 'Right']], b.align)) + part('Lettering colour', tint('ink', b.ink, 'Automatic') + (b.ink && readable(b.ink, behind(b, doc.page)) !== b.ink ? '<p class="hs-fine">Too close to what is behind it to read, so it shows in black or white.</p>' : '')) : '')
      + part(b.k === 'colour' ? 'Colour' : 'Behind it', tint('bg', b.bg, b.k === 'colour' ? '' : 'Nothing') + (plate(b, doc.page) !== b ? '<p class="hs-fine">Your page has a picture, so words get your page colour behind them.</p>' : ''))
      + part('Shape', opt('shape', [['square', 'Square'], ['soft', 'Soft'], ...(live(b) ? [] : [['cut', 'Cut']]), ...(text || live(b) ? [] : [['circle', 'Round'], ['leaf', 'Leaf']])], b.shape) + opt('edge', [[0, 'No edge'], [1, 'Thin'], [2, 'Medium'], [3, 'Thick']], b.edge) + (live(b) ? '' : `<label class="cl-slide"><span>Lean</span><input type="range" data-oe-in="tilt" min="-12" max="12" value="${b.tilt || 0}"></label>`))
      + `<section class="oe-row"><button type="button" class="button" data-oe="front">To the front</button><button type="button" class="button" data-oe="back">To the back</button><button type="button" class="button" data-oe="twin" ${ONCE.includes(b.k) || doc.blocks.length >= MAX ? 'hidden' : ''}>Copy</button>${b.k === 'name' ? '' : '<button type="button" class="button k-danger" data-oe="off">Take off</button>'}</section>`
  }
  function canvas() {
    const p = mine(); if (see) return view(doc, p)
    return sheet(doc, reading(doc.blocks).map(({ b, z }) => `<div ${attrs(plate(b, doc.page))} data-b="${b.id}" tabindex="0" role="button" aria-pressed="${b.id === sel}" aria-label="${LABEL[b.k]}. Arrow keys move it, Shift and arrow keys size it, Delete takes it off." style="${place(b, z)};${look(plate(b, doc.page), doc.page)}"><div class="oe-in" inert>${inside(b, p) || `<span class="op-say">${b.k === 'drawing' ? 'Draw something in the panel' : 'Nothing to show here now'}</span>`}</div></div>`).join('') + (cur() ? `<div class="oe-hold" style="${place(cur(), 99)}"><span class="oe-grip" data-grip></span></div>` : ''), p)
  }
  function draw(all = true) {
    const c = $('#oeCanvas'); if (!c || !doc) return
    const f = document.activeElement?.dataset?.b; c.innerHTML = canvas(); c.className = 'oe-canvas ' + (see ? 'seeing ' + see : 'editing'); if (f) c.querySelector(`[data-b="${f}"]`)?.focus({ preventScroll: true })
    if (all) { const p = $('#oePanel'), key = sel + see, y = shown === key ? p.scrollTop : 0; p.innerHTML = see ? '' : panel(); p.hidden = !!see; p.scrollTop = y; shown = key; P.paint() }
    $('#oeUndo').disabled = !past.length; document.querySelectorAll('[data-oe=see]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === see)))
  }
  function editor() {
    return `<div class="page active oe"><header class="oe-top"><h1>Your space</h1><div class="detail-tabs">${[['', 'Arrange'], ['wide', 'Computer'], ['phone', 'Phone']].map(([v, t]) => `<button type="button" data-oe="see" data-v="${v}" aria-pressed="${see === v}">${t}</button>`).join('')}</div><button type="button" class="button" id="oeUndo" data-oe="undo">Undo</button><button type="button" class="button" data-oe="cancel">Cancel</button><button type="button" class="button primary" data-oe="save">Save</button></header>
      <div class="oe-two"><div id="oeCanvas" class="oe-canvas"></div><aside id="oePanel" class="oe-panel" aria-label="What you can change"></aside></div></div>`
  }
  async function begin() {
    const v = (state.pagesAt || {})[me().id]; swatches = await colours(); let d
    if (v) { d = await K.api('GET', `/api/people/${encodeURIComponent(me().id)}/page`); d = { page: d.page, blocks: d.blocks.map(({ src, ...b }) => b) } }
    else { await Promise.allSettled(['IM Fell English', 'Pirata One', 'Reenie Beanie', 'Michroma', 'Dela Gothic One'].map(f => document.fonts.load(`20px "${f}"`))); d = arrange() }
    if (route !== 'create-page') return; doc = d; first = v ? JSON.stringify(doc) : ''; past = []; sel = ''; see = ''; draw()
  }
  const _home = window.homePage; window.homePage = () => route === 'create-page' ? editor() : _home()
  const _render = window.render
  window.render = function () { _render.apply(this, arguments); document.documentElement.toggleAttribute('data-own', !!$('#view .op') || route === 'create-page'); if (route === 'create-page' && K.ready) { if (doc) draw(); else act(begin) } }

  // ---------- changing things ----------
  const fitted = b => { const d = { page: doc.page, blocks: [{ ...b }] }; measure(d, '', true); return d.blocks[0].h === b.h } // as high as its words: keep it so when they change. One made higher by hand stays that way
  // change something, then give words the room they need now. When one grows, what stood under it moves down, only as far as it must
  function change(list, fn) {
    const was = list.filter(wordy).map(b => ({ b, h: b.h, fits: fitted(b) })); fn()
    for (const { b, h, fits } of was.sort((p, q) => p.b.y - q.b.y)) {
      measure(doc, b.id, fits); const old = b.y + h, end = b.y + b.h + 1; if (b.h <= h) continue // one row between them, so a leaning picture does not poke into the words
      const under = doc.blocks.filter(o => o !== b && o.y >= old), hit = under.filter(o => o.y < end && o.x < b.x + b.w && b.x < o.x + o.w), by = Math.max(0, ...hit.map(o => end - o.y)); for (const o of under) o.y = Math.min(390, o.y + by)
    }
  }
  function set(key, v) {
    keep(); if (key.startsWith('page.')) { change(key === 'page.pic' ? doc.blocks : [], () => { doc.page[key.slice(5)] = key === 'page.tile' ? !!v : v }); return draw() }
    const b = cur(); if (!b) return; change(['font', 'size', 'ref', 'edge', 'shape', 'bg'].includes(key) ? [b] : [], () => { b[key] = ['size', 'edge', 'tilt'].includes(key) ? Number(v) : v }); draw()
  }
  function add(k) {
    keep(); const u = $('#oeCanvas .op-in'), row = u ? clamp(Math.round((-u.getBoundingClientRect().top + 160) / (u.clientWidth / COLS)), 0, 390) : 0
    const size = { name: [28, 8], photo: [14, 14], about: [20, 7], words: [18, 5], board: [20, 14], thing: [16, 14], clip: [18, 11], playing: [16, 5], drawing: [24, 15], colour: [14, 10], ...SP.SIZE }[k], tone = swatches.find(c => c !== doc.page.bg) || '#888888'
    const b = { id: newId(), k, x: Math.floor((COLS - size[0]) / 2), y: row, w: size[0], h: size[1], bg: ['colour', 'words'].includes(k) || SP.KINDS.includes(k) ? tone : '', ink: '', font: 'plain', size: k === 'name' ? 4 : SP.KINDS.includes(k) ? 1 : 2, align: 'left', shape: 'square', tilt: 0, edge: 0 }
    if (k === 'ask') b.options = [1, 2].map(n => ({ id: 'a' + n, text: '' })); if (k === 'play') b.refs = SP.videosOf(me().id).slice(-12); if (k === 'flick') b.ref = SP.boardsOf(me().id).at(-1).id
    if (k === 'words') b.text = 'Write something'; if (k === 'drawing') { b.strokes = []; pen.c = readable('', doc.page.bg) } if (k === 'board') b.ref = boardsOf().at(-1).id; if (k === 'thing') b.ref = (mineThings().filter(photoOf).at(-1) || mineThings().at(-1)).id
    k === 'colour' ? doc.blocks.unshift(b) : doc.blocks.push(b); measure(doc, b.id, true); Object.assign(b, spot(b, doc.blocks.filter(x => x !== b && x.k !== 'colour'), 1, row)); b.y = Math.min(b.y, 390); sel = b.id; draw(); $('#oeCanvas .oe-hold').scrollIntoView({ block: 'nearest' }); if (k === 'words') $('#oeText')?.select()
  }
  const off = () => { const b = cur(); if (!b || b.k === 'name') return; keep(); doc.blocks = doc.blocks.filter(x => x !== b); sel = ''; draw() }
  const undo = () => { if (!past.length) return; doc = JSON.parse(past.pop()); if (!cur()) sel = ''; draw() }
  const P = window.HSPen({ id: 'oeSheet', pen: () => pen, base: x => { const b = cur(); if (!b?.strokes) return; x.fillStyle = behind(b, doc.page); x.fillRect(0, 0, 1000, 625); for (const s of b.strokes) window.HSPen.line(x, s) }, done: s => { const b = cur(); if (!b?.strokes) return; keep(); b.strokes.push(s); draw(false) } })
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-oe]'); if (!t) { if (route === 'create-page' && innerWidth <= 1060 && e.target.closest('#oeCanvas.editing [data-b]')) $('#oeCanvas .oe-hold')?.scrollIntoView({ block: 'nearest' }) // the options open over the bottom of a small screen: keep the chosen block clear of them
      if (route === 'create-page' && e.target.closest('#oeCanvas.editing') && !e.target.closest('[data-b]') && sel) { sel = ''; draw() } return }
    e.preventDefault(); e.stopPropagation(); const a = t.dataset.oe, v = t.dataset.v
    if (a === 'open') { doc = null; return go('create-page') }
    if (!doc) { if (a === 'cancel') go('profile'); return }
    if (a === 'set') set(t.dataset.key, v)
    else if (a === 'add') add(v)
    else if (a === 'opt' || a === 'unopt') { keep(); const b = cur(); if (a === 'opt') b.options.push({ id: newId(), text: '' }); else b.options = b.options.filter(x => x.id !== v); draw(); if (a === 'opt') [...document.querySelectorAll('[data-oe-in=opt]')].at(-1)?.focus() }
    else if (a === 'vid') { const b = cur(), has = b.refs.includes(v); if (has && b.refs.length === 1) return toast('Keep at least one, or take the block off.'); if (!has && b.refs.length >= 12) return toast('Twelve is the most.'); keep(); b.refs = has ? b.refs.filter(x => x !== v) : [...b.refs, v]; draw() }
    else if (a === 'none') { sel = ''; draw() }
    else if (a === 'off') off()
    else if (a === 'front' || a === 'back') { keep(); const b = cur(); doc.blocks = doc.blocks.filter(x => x !== b); a === 'front' ? doc.blocks.push(b) : doc.blocks.unshift(b); draw() }
    else if (a === 'twin') { keep(); const b = { ...copy(cur()), id: newId() }; b.x = clamp(b.x + 2, 0, COLS - b.w); b.y += 2; doc.blocks.push(b); sel = b.id; draw() }
    else if (a === 'pen') { pen.c = v; document.querySelectorAll('[data-oe=pen]').forEach(x => x.setAttribute('aria-pressed', String(x === t))) }
    else if (a === 'unline') { const b = cur(); if (b.strokes.length) { keep(); b.strokes.pop(); P.paint(); draw(false) } }
    else if (a === 'undo') undo()
    else if (a === 'mix') { keep(); sel = ''; doc = arrange(doc); draw(); scrollTo(0, 0) }
    else if (a === 'see') { see = v; sel = ''; draw(); scrollTo(0, 0) }
    else if (a === 'cancel') { if (dirty() && past.length && !confirm('Leave without saving? What you changed is lost.')) return; doc = null; go('profile', (state.pagesAt || {})[me().id] ? { tab: 'space' } : {}) }
    else if (a === 'gone') { if (confirm('Take your space down? Your profile, boards and posts stay. The space, and everything people left in it, can’t be brought back.')) act(async () => { await K.api('DELETE', '/api/me/page'); doc = null; await K.refresh(false); go('profile') }) }
    else if (a === 'save') { const blank = doc.blocks.find(x => x.k === 'ask' && (!String(x.text || '').trim() || x.options.filter(o => o.text.trim()).length < 2)); if (blank) { sel = blank.id; draw(); return toast('Your vote needs a question and at least two answers.') }
      const lost = first ? JSON.parse(first).blocks.filter(x => SP.count(x.id) && !doc.blocks.some(y => y.id === x.id)) : []; if (lost.length && !confirm(`You took off ${lost.map(x => LABEL[x.k].toLowerCase()).join(' and ')}. What people left there goes too, for good. Save anyway?`)) return; act(async () => { t.disabled = true; try { await K.api('PUT', '/api/me/page', doc); await K.refresh(false); doc = null; go('profile', { tab: 'space' }); toast('Saved.') } finally { t.disabled = false } }) }
  }, true)
  let typing = 0 // one step back per go at a slider or a text, not one per letter
  const once = () => { if (!typing) keep(); clearTimeout(typing); typing = setTimeout(() => { typing = 0 }, 900) }
  document.addEventListener('input', e => {
    if (route !== 'create-page' || !doc) return; const k = e.target.dataset?.oeIn, b = cur(), v = e.target.value
    if (e.target.id === 'oeText' && b) { once(); change([b], () => { b.text = v }); return draw(false) }
    if (!k) return
    if (k === 'pen') pen.c = v; else if (k === 'nib') pen.w = Number(v)
    else if (k === 'ref') set('ref', v)
    else if (k === 'opt') { once(); b.options.find(x => x.id === e.target.dataset.id).text = v; draw(false) }
    else if (k.startsWith('page.')) { once(); doc.page[k.slice(5)] = v; draw(false) }
    else if (b) { once(); b[k] = k === 'tilt' ? Number(v) : v; draw(false) }
  })
  document.addEventListener('change', e => { if (route === 'create-page' && doc && e.target.type === 'color' && e.target.dataset.oeIn !== 'pen') draw() })

  // ---------- drag and size: mouse, finger and keys ----------
  document.addEventListener('pointerdown', e => {
    if (route !== 'create-page' || !doc || see || e.button || drag) return
    const grip = !!e.target.closest('#oeCanvas [data-grip]'), el = grip ? $(`#oeCanvas [data-b="${sel}"]`) : e.target.closest('#oeCanvas [data-b]'); if (!el) return // the corner lies above every block, so it can be reached when another one covers it
    const b = doc.blocks.find(x => x.id === el.dataset.b), finger = e.pointerType === 'touch', was = b.id === sel, u = el.parentElement.clientWidth / COLS
    if (!was) { sel = b.id; draw() } if (finger && !was) return // with a finger the first tap chooses and the next one drags, so the page can still be scrolled
    e.preventDefault(); const now = $(`#oeCanvas [data-b="${b.id}"]`); now.focus({ preventScroll: true })
    drag = { b, el: now, id: e.pointerId, size: grip, hold: $('#oeCanvas .oe-hold'), x: e.pageX, y: e.pageY, u, from: { ...b }, before: JSON.stringify(doc) }
  })
  document.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return; const { b, from, u } = drag, dx = Math.round((e.pageX - drag.x) / u), dy = Math.round((e.pageY - drag.y) / u)
    if (drag.size) { b.w = clamp(from.w + dx, 4, COLS - from.x); b.h = clamp(from.h + dy, 2, 100) } else { b.x = clamp(from.x + dx, 0, COLS - from.w); b.y = clamp(from.y + dy, 0, 390) }
    for (const k of ['x', 'y', 'w', 'h']) for (const el of [drag.el, drag.hold]) el.style.setProperty('--' + k, b[k])
    const box = drag.el.parentElement; box.style.setProperty('--rows', Math.max(Number(box.style.getPropertyValue('--rows')), b.y + b.h + 2)); drag.el.classList.add('moving')
  })
  for (const t of ['pointerup', 'pointercancel']) document.addEventListener(t, e => { if (!drag || e.pointerId !== drag.id) return; const d = drag; drag = null; if (d.size) measure(doc, d.b.id); if (JSON.stringify(doc) !== d.before) past.push(d.before); draw(false) })
  document.addEventListener('keydown', e => {
    if (route !== 'create-page' || !doc || see) return; const field = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)
    if (!field && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); return undo() }
    if (e.key === 'Escape' && sel) { sel = ''; return draw() }
    const id = e.target.dataset?.b; if (!id) return; const b = doc.blocks.find(x => x.id === id), step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); sel = id; draw(); $('#oePanel button,#oePanel textarea')?.focus() }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); sel = id; off() }
    else if (step) { e.preventDefault(); once(); const [x, y] = step; if (e.shiftKey) { b.w = clamp(b.w + x, 4, COLS - b.x); b.h = clamp(b.h + y, 2, 100); measure(doc, id) } else { b.x = clamp(b.x + x, 0, COLS - b.w); b.y = clamp(b.y + y, 0, 390) } const changed = sel !== id; sel = id; draw(changed) }
  })
  addEventListener('beforeunload', e => { if (route === 'create-page' && doc && past.length && dirty()) e.preventDefault() })
  if (K.ready) render()
})()

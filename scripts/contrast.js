// hellosame contrast audit (browser): every visible text element vs. the colour actually behind it.
// Returns the failures: WCAG ratio < 4.5 (normal text) or < 3 (large/bold text). Text over a photo/gradient is
// reported as 'on image' when its colour is dark (text on images must be light in both themes).
window.hsContrast = function () {
  const px = c => { const g = c.match(/^color\(srgb ([^)]+)\)/); if (g) { const p = g[1].split(/[ /]+/).map(Number); return { r: p[0] * 255, g: p[1] * 255, b: p[2] * 255, a: p.length > 3 ? p[3] : 1 } } const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 } }
  const L = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4) }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b) }
  const mix = (top, bot) => ({ r: top.r * top.a + bot.r * (1 - top.a), g: top.g * top.a + bot.g * (1 - top.a), b: top.b * top.a + bot.b * (1 - top.a), a: 1 })
  const out = [], seen = new Set()
  for (const el of document.querySelectorAll('body *')) {
    if (!el.childNodes.length || ![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue
    const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > innerHeight) continue
    const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || +cs.opacity === 0) continue
    let fg = px(cs.color); if (!fg) continue
    const layers = []; let onImage = false
    for (let a = el; a; a = a.parentElement) { const s = getComputedStyle(a); if (s.backgroundImage !== 'none' && !/^url\("data:image\/svg/.test(s.backgroundImage)) {
        if (/url\(/.test(s.backgroundImage)) { onImage = true; break }
        const cols = (s.backgroundImage.match(/rgba?\([^)]+\)|color\(srgb[^)]+\)/g) || []).map(c => c.startsWith('color(') ? (p => ({ r: p[0] * 255, g: p[1] * 255, b: p[2] * 255, a: p.length > 3 ? p[3] : 1 }))(c.slice(11, -1).split(/[ /]+/).filter(Boolean).map(Number)) : px(c)).filter(Boolean)
        if (cols.length) { const n = cols.length, avg = k => cols.reduce((t, c) => t + c[k], 0) / n; layers.push({ r: avg('r'), g: avg('g'), b: avg('b'), a: Math.min(1, avg('a')) }) }
      } const b = px(s.backgroundColor); if (b && b.a > 0) { layers.push(b); if (b.a >= 1) break } if (['IMG', 'VIDEO', 'CANVAS'].some(t => a.parentElement && [...a.parentElement.children].some(c => c.tagName === t && c !== a && c.getBoundingClientRect().top <= r.top && c.getBoundingClientRect().bottom >= r.bottom))) { onImage = true; break } }
    const text = el.textContent.trim().slice(0, 40), key = text + '|' + el.className
    if (seen.has(key)) continue; seen.add(key)
    if (onImage) { if (L(fg) < 0.35) out.push({ text, cls: String(el.className).slice(0, 40), why: 'dark text on image' }); continue }
    let bg = { r: 255, g: 255, b: 255, a: 1 }; const root = px(getComputedStyle(document.documentElement).backgroundColor); if (root && root.a) bg = mix(root, bg)
    for (const b of layers.reverse()) bg = mix(b, bg)
    if (fg.a < 1) fg = mix(fg, bg)
    const k = (Math.max(L(fg), L(bg)) + 0.05) / (Math.min(L(fg), L(bg)) + 0.05), big = parseFloat(cs.fontSize) >= 24 || (parseFloat(cs.fontSize) >= 18.6 && +cs.fontWeight >= 700)
    if (k < (big ? 3 : 4.5)) out.push({ text, cls: String(el.className).slice(0, 40), ratio: +k.toFixed(2) })
  }
  return out
}

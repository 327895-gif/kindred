# hellosame light/dark: converts hard-coded colours to theme tokens (public/look.css defines them for dark + light). Decides by property + colour.
import re, pathlib, sys, collections
HEX = re.compile(r'#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{4}|[0-9a-fA-F]{3})\b')
def parse(h):
    h = h.lower()
    if len(h) in (3, 4): h = ''.join(c * 2 for c in h)
    r, g, b = int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16); a = int(h[6:8], 16) / 255 if len(h) == 8 else 1
    return r, g, b, a
def lum(r, g, b): return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
stats = collections.Counter()
def token(prop, h):
    r, g, b, a = parse(h); L = lum(r, g, b); sat = max(r, g, b) - min(r, g, b)
    if sat > 28 and not (L > 0.85): return None                      # real colours (coral, red, green, purple...) stay
    if L > 0.93 and a < 1: return 'rgb(var(--ink) / %s)' % round(a, 3) # white veils -> ink veils
    if a < 1: return None                                             # dark overlays (on video/images) stay dark
    textish = prop in ('color', 'fill', 'stroke', 'caret-color', '-webkit-text-fill-color')
    if L >= 0.55:                                                     # light neutrals
        if textish: return 'var(--text)' if L > 0.86 else 'var(--text2)' if L > 0.74 else 'var(--muted)'
        return 'var(--text)'                                          # light surface (e.g. active chip) inverts
    if L >= 0.3: return 'var(--muted)' if textish else 'var(--line2)'
    if textish: return 'var(--on-text)'                               # dark text on a light chip -> flips with it
    if prop.startswith('border') or prop.startswith('outline'): return 'var(--line)' if L < 0.2 else 'var(--line2)'
    return 'var(--bg)' if L < 0.065 else 'var(--panel)' if L < 0.095 else 'var(--panel2)' if L < 0.16 else 'var(--line)'
def convert(css):
    out, i = [], 0
    # walk declarations: prop:value pairs inside blocks; skip :root{} token definitions
    for m in re.finditer(r'([{;]\s*)([-a-zA-Z]+)\s*:\s*([^;{}]*)', css):
        out.append(css[i:m.start(3)]); prop, val = m.group(2).lower(), m.group(3)
        before = css[max(0, css.rfind('}', 0, m.start()) + 1):m.start()]
        if prop.startswith('--') or re.search(r'(^|[\s,]):root\s*(\[|\{|$)', before.split('{')[0] if '{' in before else ''):
            out.append(val)
        else:
            def sub(mm):
                t = token(prop, mm.group(1)); stats['kept' if t is None else 'tokenized'] += 1
                return mm.group(0) if t is None else t
            v2 = HEX.sub(sub, val)
            v2 = re.sub(r'rgba\(\s*255\s*,\s*255\s*,\s*255\s*,\s*([.\d]+)\s*\)', lambda mm: (stats.update(['tokenized']) or 'rgb(var(--ink) / %s)' % mm.group(1)), v2)
            out.append(v2)
        i = m.end(3)
    out.append(css[i:]); return ''.join(out)

if __name__ == '__main__':
    for f in sys.argv[1:]:
        p = pathlib.Path(f); p.write_text(convert(p.read_text()))
    print(dict(stats))

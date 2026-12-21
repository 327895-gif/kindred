import re, pathlib, sys
ref = pathlib.Path('reference/kindred_full_prototype_v10.html').read_text(encoding='utf-8')
m_style = re.search(r'<style>(.*?)</style>', ref, re.S)
m_script = re.search(r'<script>(.*?)</script>', ref, re.S)
assert m_style and m_script, 'could not find style/script blocks'
css, js = m_style.group(1), m_script.group(1)

# --- patch 1: Home shows ONLY real live users (no seeded people) ---
old_grid = '''${filtered.slice(0,6).map(personCard).join('')}</div><h2 class="section-title">More people</h2><div class="people-grid">${filtered.slice(6).map(personCard).join('')}'''
assert js.count(old_grid) == 1, 'home grid string not found exactly once'
js = js.replace(old_grid, '${window.liveGrid?window.liveGrid():""}')

old_actions = '<div class="head-actions"><button class="button small" data-go="create-room">Create room</button></div>'
assert js.count(old_actions) == 1, 'home head-actions not found exactly once'
js = js.replace(old_actions, "<div class=\"head-actions\">${window.liveButton?window.liveButton():''}<button class=\"button small\" data-go=\"create-room\">Create room</button></div>")

header = '// KINDRED: exact port of reference/kindred_full_prototype_v10.html. See docs/CHECKPOINT.md for the 2 patches (search "KINDRED-PATCH").\n'
js = js.replace('function homePage(){', '/* KINDRED-PATCH: Home people grid + Go live button come from public/live.js */\nfunction homePage(){', 1)

out = ref.replace(m_style.group(0), '<link rel="stylesheet" href="/styles.css">')
out = out.replace(m_script.group(0), '<script src="/app.js"></script>\n<script src="/live.js"></script>')
pathlib.Path('public').mkdir(exist_ok=True)
pathlib.Path('public/styles.css').write_text(css, encoding='utf-8')
pathlib.Path('public/app.js').write_text(header + js, encoding='utf-8')
pathlib.Path('index.html').write_text(out, encoding='utf-8')
print('ported:', len(css), 'css chars,', len(js), 'js chars')

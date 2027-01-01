#!/usr/bin/env python3
"""
KINDRED port: reference/kindred_full_prototype_v10.html  ->  index.html + public/styles.css + public/app.js
CLUE: public/app.js is the prototype's own UI code, with (1) all seeded fake data emptied and (2) a few hardcoded-fake spots patched.
      Real data is poured in at runtime by public/kindred.js (accounts + database) and public/live.js (video).
      Every patch asserts it matched, so a changed reference file fails loudly instead of silently shipping fake data.
Re-run:  python3 port.py
"""
import re, pathlib, sys

ref = pathlib.Path('reference/kindred_full_prototype_v10.html').read_text(encoding='utf-8')
m_style = re.search(r'<style>(.*?)</style>', ref, re.S)
m_script = re.search(r'<script>(.*?)</script>', ref, re.S)
assert m_style and m_script, 'could not find style/script blocks'
css, js = m_style.group(1), m_script.group(1)


def swap(old, new, count=1):
    """exact-text patch; fails loudly if the text is missing"""
    global js
    n = js.count(old)
    assert n == count, f'patch target found {n}x (expected {count}x): {old[:90]!r}'
    js = js.replace(old, new)


def blank(name, empty):
    """replace `const NAME=<literal>;` with an empty literal, matching brackets while skipping string literals"""
    global js
    m = re.search(r'const ' + re.escape(name) + r'\s*=\s*', js)
    assert m, f'const {name} not found'
    i = m.end()
    assert js[i] in '[{', f'{name} does not start with a bracket'
    depth, j, q = 0, i, None
    while j < len(js):
        ch = js[j]
        if q:
            if ch == '\\':
                j += 1
            elif ch == q:
                q = None
        elif ch in '\'"`':
            q = ch
        elif ch in '[{':
            depth += 1
        elif ch in ']}':
            depth -= 1
            if depth == 0:
                break
        j += 1
    assert depth == 0, f'unbalanced literal for {name}'
    js = js[:i] + empty + js[j + 1:]


# ---------- 1. empty every seeded dataset (real data arrives from the server) ----------
for n, e in [('people', '[]'), ('groups', '[]'), ('openRooms', '[]'), ('events', '[]'), ('basePosts', '[]'),
             ('seededComments', '{}'), ('seededReplies', '{}'), ('communityMessagesSeed', '{}'),
             ('eventDiscussionSeed', '{}'), ('eventAttendeeSeed', '{}'), ('defaultMessages', '{}')]:
    blank(n, e)

# initial state: nobody is joined/following; no fake profile
swap("joined:['quiet-listening-room']", 'joined:[]')
swap("following:['moriya','sora']", 'following:[]')
swap("messageContacts:['moriya','sora','ren','valentine']", 'messageContacts:[]')
js, n = re.subn(r"profile:\{name:'Alex'[^}]*\}", "profile:{name:'',handle:'',bio:'',interests:[]}", js)
assert n == 1, 'initial profile not found'
# nothing authoritative lives in the browser any more
swap("function save(){try{localStorage.setItem('kindred-demo-v9',JSON.stringify(state))}catch(e){}}", 'function save(){}')
swap("messageTarget='moriya'", 'messageTarget=null')

# ---------- 2. Home: only real live people ----------
old_grid = '''${filtered.slice(0,6).map(personCard).join('')}</div><h2 class="section-title">More people</h2><div class="people-grid">${filtered.slice(6).map(personCard).join('')}'''
swap(old_grid, '${window.liveGrid?window.liveGrid():""}')
swap('<div class="head-actions"><button class="button small" data-go="create-room">Create room</button></div>',
     '<div class="head-actions">${window.liveButton?window.liveButton():\'\'}<button class="button small" data-go="create-room">Create room</button></div>')
swap('function homePage(){', '/* KINDRED-PATCH: Home people grid + Go live button come from public/live.js */\nfunction homePage(){')
swap('<span class="availability"><i></i>Available</span>', '')  # personCard is only used by search now; "Available" would be a false claim

# ---------- 3. hardcoded fakes in the prototype's page functions ----------
# profile page
swap('<span><b>24</b> connections</span>', '<span><b>${state.followers||0}</b> followers</span>')
swap('<span><b>${(state.createdPosts.length+2)}</b> posts</span>', '<span><b>${basePosts.filter(x=>x.own).length}</b> posts</span>')
swap("filter(p=>p.own||p.author==='moriya'||p.author==='sora').slice(0,4)", "filter(p=>p.own).slice(0,4)")
# person page
swap("let p=people.find(x=>x.id===params.id)||people[0];currentPerson=p;",
     "let p=people.find(x=>x.id===params.id)||{id:'',name:'Unknown person',handle:'',about:'This account is not available.',interests:[],overlap:'',img:'',avatar:'',communityIds:[]};currentPerson=p;")
swap(' · <span style="color:var(--green)">Available</span>', '')
swap("groups.filter(c=>p.interests.some(i=>i.toLowerCase()===c.topic.toLowerCase()||c.description.toLowerCase().includes(i.toLowerCase())))",
     "groups.filter(c=>(p.communityIds||[]).includes(c.id))")
swap("filter(x=>x.author===p.name||p.interests.some(i=>(x.interests||[]).includes(i))).slice(0,6)", "filter(x=>x.author===p.id).slice(0,6)")
swap('<p style="margin-top:14px">${esc(p.overlap)}.</p>', '${p.overlap?`<p style="margin-top:14px">In common: ${esc(p.overlap)}</p>`:\'\'}')
# community page
swap("people.slice(0,6).map((p,i)=>`<div class=\"member-row\"><img src=\"${IMG[p.avatar]}\" alt=\"\"><div><strong>${esc(p.name)}</strong><small>${i===0?'Moderator':'Member'}</small></div></div>`).join('')",
     "(c.memberList||[]).map((p,i)=>`<div class=\"member-row\"><img src=\"${IMG[p.avatar]}\" alt=\"\"><div><strong>${esc(p.name)}</strong><small>${p.role==='owner'?'Owner':p.role==='mod'?'Moderator':'Member'}</small></div><button class=\"button small\" data-person=\"${p.id}\">View profile</button></div>`).join('')||'<p class=\"notice\">Join this community to see its members.</p>'")
swap(" have joined this community. Member counts are sample data in this preview.", " in this community.")
swap("Created by ${c.id==='quiet-listening-room'?'moriya':'community members'}", "Created by ${esc(c.creatorName||'a member')}")
swap("${basePosts.slice(0,4).map(postCard).join('')}</div>`}",
     "${basePosts.filter(x=>x.community===c.id).map(postCard).join('')||'<p class=\"notice\">No posts here yet.</p>'}</div>`}")
# event page: attendee list comes from the server (already includes me)
swap("[...new Set([...(eventAttendeeSeed[e.id]||['moriya','sora']),...(rsvp?[state.profile.name]:[])])]", "[...new Set(eventAttendeeSeed[e.id]||[])]")
swap("let e=[...state.createdEvents,...events].find(x=>x.id===params.id)||events[0],rsvp",
     "let e=[...state.createdEvents,...events].find(x=>x.id===params.id)||{id:'',title:'Event not found',description:'This event is not available.',date:'',place:'',host:'',img:'',attending:''},rsvp")
# messages
swap("state.messageContacts||['moriya','sora','ren','valentine']", "state.messageContacts||[]", count=2)
swap("let person=people.find(p=>p.id===id)||people[0],msgs", "let person=people.find(p=>p.id===id)||{name:id,avatar:'ini:'+id},msgs")
swap("[['them','Hey, nice to meet you here. What have you been interested in lately?','now']]", "[]", count=2)
swap("Direct conversation · Demo messages", "Direct conversation")
# rooms
swap("{id:params.id,name:'Late night conversation',capacity:6,type:'small',img:'vaporRoom',host:'moriya',description:'A small group conversation about music, art, and whatever comes up.',occupancy:3}",
     "{id:params.id,name:'Room closed',capacity:2,type:'one',img:'',host:'',description:'This room is no longer open.',occupancy:0}")
swap('Video and audio are simulated in this prototype. Camera and microphone are not accessed.', 'Your browser will ask for camera and microphone access when you join. Nobody sees you until you do.')
swap("go('call',{id:people[0].id,roomId:id});", "")  # real join is handled in public/live.js
swap(' · Online</p>', '</p>')

# empty rooms must read 0 participants (the prototype shows 1-2 when nobody is in)
swap("${r.occupancy||2} / ${r.capacity} participants", "${r.occupancy||0} / ${r.capacity} participants")
swap("${r.occupancy||2} of ${r.capacity} participants", "${r.occupancy||0} of ${r.capacity} participants")
swap("Number((r.occupancy.match(/^\\s*(\\d+)/)||[])[1]||1):Number(r.occupancy||1)", "Number((r.occupancy.match(/^\\s*(\\d+)/)||[])[1]||0):Number(r.occupancy||0)", count=3)

# legal drafts must not contradict reality: the app now stores data on a server
swap("This prototype does not send profile, post, or settings data to a server.", "Kindred stores your account, profile, posts, messages and settings on its server so that they work across devices.")
swap("Draft for the Kindred design prototype · December 2026", "Draft for Kindred · December 2026")
swap("Prototype draft — not legal terms.", "Draft — not legal terms.")
swap("Prototype draft — not an operational privacy policy.", "Draft — not an operational privacy policy.")
swap("toast('Share link copied in this prototype')", "toast('Link copied')")
swap(" · Prototype preview</small>", "</small>")
# plural
swap("${posts.length} posts</span>", "${posts.length} ${posts.length===1?'post':'posts'}</span>")
# honest wording
swap('Kindred prototype', 'Kindred', count=1) if js.count('Kindred prototype') == 1 else None
swap('Prototype preview · Sample profiles, posts and conversations are simulated.', 'Kindred · early build')
swap("This is a front-end prototype with fictional profiles, sample posts, and simulated messages. Authentication, real-time video, moderation, server storage, and external account connections are not implemented.",
     "Kindred is an early build. Accounts, posts, communities, events, messages and one-to-one and group video are real. Moderation tooling and external account connections are still being built.")
swap('<div class="notice">The post will be added to this browser\'s local prototype feed only.</div>', '')
swap('No connection is active in this prototype.', 'External connections are not available yet.')
swap("You haven't blocked anyone in this prototype.", "You haven't blocked anyone.")
swap('Review and remove interests Kindred has suggested from your activity. This is a demo control in the prototype.', 'Your interests come from your profile and the activity you choose to share.')
swap('This prototype does not send reports to a moderation team.', 'Reports are stored for review by the Kindred team.')


# dead-code seeds inside homePage filters (Home no longer uses `people`; real filtering lives in live.js)
js, n = re.subn(r"if\(homeFilter==='new'\)return \[[^\]]*\]\.includes\(p\.id\);if\(homeFilter==='similar'\)return \[[^\]]*\]\.includes\(p\.id\);if\(homeFilter==='related'\)return \[[^\]]*\]\.includes\(p\.id\);", "", js)
assert n == 1, 'homePage filter seeds not found'


# ---------- brand: the site is called hellosame (lowercase). Replace user-visible "Kindred" but never identifiers like learnFromKindred ----------
BRAND = re.compile(r'(?<![A-Za-z])Kindred(?![A-Za-z])')
js = BRAND.sub('hellosame', js)

# ---------- type scale (owner feedback: prototype text was 9-12px; body must be >=15px, labels >=13px) ----------
# CLUE: one mapping for every px font size in the CSS and in app.js inline styles, so proportions stay consistent.
TYPE = {8: 13, 9: 13, 10: 13, 11: 14, 12: 15, 13: 15, 14: 16, 15: 17, 16: 18, 17: 19, 18: 20, 19: 21, 20: 23, 21: 24, 22: 25, 23: 26, 24: 27}
def tsize(px): return TYPE.get(px, round(px * 1.12))
def scale_fonts(src, shorthand):
    src = re.sub(r'font-size:(\d+)px', lambda m: f'font-size:{tsize(int(m.group(1)))}px', src)
    if shorthand:
        src = re.sub(r'(font:[^;}]*?)(\d+)px', lambda m: f'{m.group(1)}{tsize(int(m.group(2)))}px', src)
    return src
css = scale_fonts(css, True)
js = scale_fonts(js, False)
css = css.replace('--sidebar:224px;--top:58px', '--sidebar:256px;--top:66px')
assert '--sidebar:256px' in css, 'sidebar/top vars not found'

# ---------- 4. write outputs ----------
header = '// KINDRED: port of reference/kindred_full_prototype_v10.html with seeded data emptied. Search KINDRED-PATCH and see docs/CHECKPOINT.md.\n'
html = ref.replace(m_style.group(0), '<meta name="theme-color" content="#181818">\n<script src="/theme.js"></script>\n<link rel="stylesheet" href="/styles.css">\n<link rel="preload" href="/fonts/roboto-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>\n<link rel="stylesheet" href="/fonts/fonts.css">\n<link rel="stylesheet" href="/hs.css">\n<link rel="stylesheet" href="/look.css">\n<link rel="stylesheet" href="/dusk.css">\n<link rel="stylesheet" href="/shell.css">')
html = html.replace(m_script.group(0), '<script src="/app.js"></script>\n<script src="/kindred.js"></script>\n<script src="/guard.js"></script>\n<script src="/pen.js"></script>\n<script src="/looks.js"></script>\n<script src="/calls.js"></script>\n<script src="/live.js"></script>\n<script src="/hs.js"></script>\n<script src="/hs2.js"></script>\n<script src="/hs3.js"></script>\n<script src="/hs4.js"></script>\n<script src="/shelves.js"></script>\n<script src="/shell.js"></script>\n<script src="/places.js"></script>\n<script src="/profile.js"></script>\n<script src="/pages.js"></script>\n<script src="/hello.js"></script>\n<script src="/wall.js"></script>\n<script src="/moments.js"></script>\n<script src="/space.js"></script>\n<script src="/ownpage.js"></script>\n<script src="/legal.js"></script>')
html = html.replace('<body>', '<body class="booting">', 1)
html = html.replace('Kindred prototype', 'Kindred').replace('Kindred · demo content', 'Kindred')
html = BRAND.sub('hellosame', html)
html = html.replace('<div class="brand">hellosame<b>.</b></div>', '<button type="button" class="brand" data-go="home">hellosame<b>.</b></button>') # the logo goes Home
_dup = '<button class="nav-link" data-go="communities" style="height:34px;color:var(--muted)"><svg class="ico"><use href="#i-arrow"/></svg><span>Browse communities</span></button>'
assert _dup in html, 'Browse communities link not found'; html = html.replace(_dup, '') # the sidebar already has Communities
css += '\nbody.booting .app-header,body.booting .sidebar,body.booting .main{visibility:hidden}\n'
css += '\n/* CLUE: bigger profile banner (user feedback) */.profile-cover{height:300px;filter:none}.profile-head{margin-top:-64px;gap:20px}.profile-head img{width:116px;height:116px}.profile-head h1{font-size:32px}.profile-head p{font-size:16px}.profile-stats{font-size:16px}.profile-about p,.profile-about .interest-list span{font-size:16px}.detail-cover.person-cover{height:300px}@media(max-width:760px){.profile-cover{height:200px}.profile-head{margin-top:-48px}.profile-head img{width:88px;height:88px}}\n'
pathlib.Path('public').mkdir(exist_ok=True)
# CLUE: light/dark mode: hard-coded colours become theme tokens (scripts/theme_tokens.py; tokens defined in public/look.css)
import sys as _sys; _sys.path.insert(0, 'scripts'); import theme_tokens
css = theme_tokens.convert(css)
for _sel in ('::selection{', '.button.primary{', '.button.primary:hover{', '.chat-compose button{'):  # text on accent: fixed dark ink
    _i = css.find(_sel)
    while _i != -1:
        _j = css.index('}', _i); css = css[:_i] + css[_i:_j].replace('color:var(--on-text)', 'color:var(--on-accent)') + css[_j:]; _i = css.find(_sel, _j)
import re as _re; css = _re.sub(r'color:var\(--accent\)([;}!])', r'color:var(--accent-text)\1', css) # accent as TEXT gets a readable shade in light mode
css = _re.sub(r"font:(?:400 )?(\d+px(?:/[\d.]+)?) Georgia,(?:'Times New Roman',)?serif", r'font:700 \1 var(--display)', css) # the prototype's Georgia headings use the site's heading font
assert 'Georgia' not in css, 'a Georgia heading was missed'
pathlib.Path('public/styles.css').write_text(css, encoding='utf-8')
# CLUE: hellosame coral (#ff8a6b) is the default accent and the first choice (public/look.css)
js = js.replace("accent:'#b8a0f2'", "accent:'#ff8a6b'").replace("['#b8a0f2','#84c7df'", "['#ff8a6b','#b8a0f2','#84c7df'")
for _a, _b in ((">About hellosame</button>", ">About<i> hellosame</i></button>"), (">Terms of Service</button><button data-go=\"privacy-policy\">Privacy Policy</button><button data-go=\"guidelines\">Community Guidelines</button><button data-go=\"safety\">Safety</button><span>", ">Terms<i> of Service</i></button><button data-go=\"privacy-policy\">Privacy<i> Policy</i></button><button data-go=\"guidelines\"><i>Community </i>Guidelines</button><button data-go=\"safety\">Safety</button><span>")):
    assert js.count(_a) == 1, _a; js = js.replace(_a, _b) # the bottom bar uses the short names on a phone (public/dusk.css .footer)
pathlib.Path('public/app.js').write_text(header + js, encoding='utf-8')
pathlib.Path('index.html').write_text(html, encoding='utf-8')
print('ported:', len(css), 'css chars,', len(js), 'js chars')

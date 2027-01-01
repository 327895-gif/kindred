# hellosame — CHECKPOINT (read this first in any new chat)

(Repo and some identifiers still say Kindred: kindred.js, learnFromKindred, kindred.db. The product is **hellosame**, always lowercase.)

## v36, spaces: a second layer behind the profile (2027-01-01). READ THIS ONE FIRST
The owner on v35: a page must NOT overwrite the profile, and text and drawings are not enough; visitors need things they can use that matter.
- **The profile is always the normal one.** A button on it, "Mira's space" (params.tab === 'space'), opens the space. "Explore more" was the owner's own idea for the name, and they were unsure of it; the word is in one place, `space` in profile() in public/shell.js.
- **Blocks visitors use** (`public/space.js`, `server/space.js`, `.sp-*`): videos to play, photos to flick through, a vote with faces, questions the owner answers, giving something off your own board, a wall everyone draws on, what you two share. A new space starts with the ones that fit what the person really has. Everything from v35 is still there as decoration.
- **CLUE**: what visitors leave is one table, `space_bits`. Votes are cleared when their words change; taking a block off deletes what was in it (the editor asks first).
- **CLUE**: unanswered questions are seen by the asker and the owner only.
- **CLUE**: the player is #spPlayer on the body, over `.sp-tv`, like moments. What you typed, a half-made drawing and the picture you are on live in variables, so a live update loses nothing.
- **CLUE**: `''.link` is a function in JavaScript. Never write `x && y` where the result is then asked for `.link`.
- **Safety**: the guestbook's rules (age groups, blocks, verified email, under 18 only when both follow each other), daily limits, report and remove for each thing. Privacy page updated.
- **Not tested**: a real YouTube video, a real phone, Safari, real photos.
- Tests: tests/space.test.mjs (npm test), tests/space.browser.test.mjs (npm run test:video).

## v35, your own page (2026-12-31). Since v36 it no longer replaces the profile
Stage 7 of docs/CONCEPT.md. Code: `server/ownpage.js`, `public/ownpage.js`, `.op-*` (the page) and `.oe-*` (arranging it) in public/shell.css.
- **What it is**: Profile > Arrange my page. Blocks (name, photo, about, words, boards, things off a board, hello clip, playing now, drawings, plain colour) are dragged, sized, leaned, coloured and lettered, over a colour, a pattern or a picture from your boards. It then replaces the profile: only the menu and a strip at the bottom stay. The strip has the other tabs, Message, Follow, Report and Block. Whoever never arranges one keeps the plain profile.
- **No templates, and there must never be any**: the first arrangement and Mix it up are drawn at random from the person's own words, boards and picture colours.
- **Settings** left the profile header to make room; it is still behind your face at the top.
- **On a phone** the same blocks stand under each other. Arranging there shows the page small: tap to choose, then drag.
- **Safety**: no code, no uploads and no links on a page; pictures are only things already on your own boards. Age groups and blocks hold, drawings included. Reporting a person shows the moderator their page now and its words when reported; it can be taken down. Privacy page updated.
- **CLUE**: words are always readable: lettering too close to what is behind it turns black or white, on the server too. It must be #000000: on some mid greys #111111 and white both fall under 4.5.
- **CLUE**: letters never go under 12px, so a block of words has a min-height and stretches on a narrow window.
- **CLUE**: in a browser test, a tap within about half a second of a simulated finger drag gives no click. That is Chrome, not the page.
- **CLUE**: running suites side by side works, two at a time on two cores, except tests/talk.browser.test.mjs (real camera calls: run it alone) and the two halves of calls.browser.test.mjs (same port).
- **Not tested**: a real phone, Safari, real photos. The pictures in the tests are drawn.
- Tests: tests/ownpage.test.mjs (npm test), tests/ownpage.browser.test.mjs (npm run test:video).

## v34, moments, and posts judged by their own words (2026-12-30)
Stages 5 and 6 of docs/CONCEPT.md.
**Moments.** Code: `server/moments.js`, `public/moments.js`, `.mo-*` in public/shell.css.
- **What it is**: on the page of a YouTube link (on a board or in a post), Play shows the video on our page. Stop here pins a line, or nothing but your face, to that second. A timeline under the video shows the faces; opening one goes to that second and shows everyone who stopped within 5 seconds, with Write to them and I stopped here too.
- **It belongs to the video, not the page**: the same video on two boards and in a post has the same moments. A post in a private community keeps its own.
- **It leads to people**: stopping at the same second is a reason on Home ("You both stopped at 2:14 in ..."), and the earlier person is told. The weight is a starting point, not measured.
- **Safety**: age groups and blocks hold, can be reported, moderators can remove them. 12 per person per video. No counts. Nothing loads from YouTube before Play. Privacy page updated.
- **CLUE**: the player is NOT in #view. #view is redrawn on every live update, which would start the video over. It lies in `#moPlayer` on the body, exactly over `#moBox`.
- **Uploaded videos** use the same code, but uploads are off in production, and **no test covers them**.
- **Not tested**: a real YouTube video (the tests use a stand-in that keeps time), a real phone, Safari.
**Posts.** `aboutPost` in server/index.js: a post is about its community's topic and the words in it. Before, it carried its author's interests, so liking a chess fan's bread post taught the site you like chess. What was learned that way before v34 stays until it fades or is reset. `server/notice.js` is still not connected: server/feed.js does that job since v27.
- Tests: tests/moments.test.mjs (npm test), tests/moments.browser.test.mjs (npm run test:video).

## v33, the first visit: words to tap (2026-12-30)
Stage 4 of docs/CONCEPT.md. Code: `server/wall.js` (pure), `POST /api/wall` in server/index.js, `public/wall.js`, `.wl-*` in public/shell.css.
- **What it is**: a new account lands on a wall of words, taps what fits or types their own (12 at most), and "See who's here" opens Home. Skip is one tap, and it never comes back. Someone who arrived through a link to a post is not stopped. Edit profile opens the same wall ("Tap words instead").
- **Every word was written by somebody here**: interests, board names, what people have on, topics of public communities. No starter list; on an empty site it says so and asks you to type. The old hard-coded list of "broad" words in hs2.js is deleted.
- **Left out**: people you blocked, other age groups, private communities, people with discovery off or a strike that still counts, and anything like an address or phone number.
- **Tapping a word** opens up to four close ones right beside it: written by the same people, sharing a word, or close in meaning. How many people wrote a word is never used.
- **A tap leads to whoever wrote it**: liking the words of someone's board, or what they have on, now counts for people on Home and says so (`echo` -> `ctx.kept`). Weight = a shared board item, not measured.
- **Replaced**: the three-step setup, which nothing opened any more. Its camera photo is now behind "Add my photo" on Home (`hsPhoto`); town is asked for by Near me and Edit profile.
- **CLUE**: Home still puts clips first, then photos, then the best match. A perfect match without a photo stands below strangers with one.
- **CLUE**: a browser test that signs people up must POST /api/me/onboarded, or the wall covers the page.
- **Not tested**: real people's words, a real phone, Safari.
- Tests: tests/wall.test.mjs (npm test), tests/wall.browser.test.mjs with the real meaning model (npm run test:video).

## v32, where things sit: a pass over every page (2026-12-29)
Every page was photographed at desktop and phone size, dark and partly light, and fixed from the pictures. Code: `public/pages.js` (Settings, Safety, About, new post) and the last block of public/shell.css.
- **Home, nobody live**: the people who are not live stand beside the random chat box, instead of an empty right half.
- **Settings**: rebuilt. Opens on Account. Real switches only. Removed because nothing was behind them: Connect YouTube / Spotify, email notifications, reduce motion, text size, "who can contact you", camera preview, and the site accent colour (ignored since v27). Added: Guestbook open, Show which room I'm in.
- **New post**: the photo comes first and fills its space; it can be dropped in. **Notifications**: the person's own face (`notifications.by_id`), new ones stand out. **Events**: no random gradient, no emoji. **Search** with nothing typed no longer searches for ever. **Safety and About**: the old "this is a concept" text is gone.
- **CLUE**: `pages.js` replaces settingsPage, safetyPage and aboutPage from the generated app.js. hs2.js, hs3.js and kindred.js still add live parts to `.setting-block`, so keep that class.
- Tests: tests/ui.test.mjs fails if a settings control does nothing; tests/pages.browser.test.mjs (npm run test:video).

## v31, hello clips (2026-12-29)
Code: `hello()` and `helloStills()` in server/imagecheck.js, `/api/me/hello` in server/index.js, `public/hello.js`, `myTile` and `clip` in public/shell.js, `.hc-*` in public/shell.css.
- **What it is**: about three silent seconds of you, on Home and on your page while you're away. Labelled Clip, with Say hi; never shown as live. Works with LIVE_ENABLED off. Adults only.
- **Why it is safe to allow when video uploads are not**: the browser sends 28 stills, never a video. The server checks every one, then builds the loop from exactly those stills. No sound is ever recorded.
- **The check runs after the answer**: about a second a still on this 2-core machine (30 to 40 s in all). Your tile says "Being checked", nobody sees the clip before it passes, and a refusal comes as a notice. Taking it down meanwhile cancels it. A restart in the middle loses it (record again).
- **Moderation**: shown with a report about the person; "Remove pictures + clip" takes it down. Three refusals in a day go to a moderator.
- **Fixed on the way**: the nudity check looked only at the FIRST frame of a GIF or animated WebP. `pick()` now chooses up to 16 frames that differ most from each other, so one odd frame in the middle is checked. Someone could still hide one among 16 wilder ones.
- **Not tested**: a real camera, a real phone, Safari, the droplet's speed. Tests use a fake camera and harmless pictures.
- Tests: tests/hello.test.mjs (npm test), tests/hello.browser.test.mjs (npm run test:video).

## v30, in a call: the table and looks (2026-12-29)
Code: `server/table.js`, `public/calls.js` (both panels), `public/looks.js` (the camera part), `public/pen.js` (drawing, shared with guestbooks), `.ct-*` and `.cl-*` in public/shell.css.
- **Table** (one-to-one calls): put something from one of your boards between you; it sits beside their picture. Both draw on it, Undo takes back only your own line, either can clear or take it off, and the other person can save it to a board of theirs. It is in memory only and gone when the call ends.
- **Who can put what**: only things already on boards (so photos were checked), and only if BOTH people are allowed to see it.
- **Looks** (your own camera only, one-to-one and group calls): light taken from a picture on your boards or from the other person's picture, cool to warm, slow candle flicker, four lenses (camcorder, dots, low-res, heat), and Come in slowly (big squares that sharpen over a minute, can be skipped). Runs on the device, forgotten when the page is reloaded.
- **Safety**: the nudity check on your camera watches `#hsRaw`, the real camera, never the look. Camera off drops the look at once and sends black. A report made during a call carries what is on the table too.
- **CLUE**: `S.stream` in live.js is always the real camera; `outVideo()` decides what others get. Never point the check at `#localVideo`.
- **CLUE**: a slow computer skips and shrinks pictures (looks.js `R.took`), or the whole page stops answering.
- **Not built**: Place (another background) and Wear (things on your face), which both need a model that finds people in a picture. (Hello clips: v31.) **Not tested**: looks on a real camera, a real phone or a weak laptop. The tests use a fake camera.
- Test: tests/calls.browser.test.mjs, in two halves, `table` and `looks` (npm run test:video).

## v29, the profile tabs: guestbook, Playing now, following a board (2026-12-29)
Code: `server/profile.js`, `public/profile.js`, `.gb-*` and `.pn-*` in public/shell.css. No cameras, so it works with LIVE_ENABLED off.
- **Guestbook**: write a line, draw something, or both. The owner reads it on their own page and can take down any line, or close the book (what is there stays). Three a day per person per book.
- **Guestbook rules are the message rules**: verified email, age groups, blocks, and teens only when both follow each other. Blocking someone removes what you two wrote in each other's books, for good.
- **Playing now**: a game, a record, a show, anything, with a line and a link if there is one. Up to 4 at once; each ends by itself after two weeks and moves to Before. The newest shows under your name.
- **It leads to people**: the same link or the same words (capitals and punctuation ignored) shows who else had it on, and people with the same thing on right now are suggested to each other ("You both have ... on"). No list of games or genres.
- **Following a board**: Follow on anyone's board. New things show in Explore under Following and get the same small push in For you as people you follow; one notice per board until it is read. The owner is told; nobody else sees which boards you follow.
- **Moderation**: guestbook lines, drawings and Playing now can be reported and removed. Privacy page updated.
- **CLUE**: forms with `data-keep` are carried over when the page redraws, or a half-drawn picture would vanish.
- **Not measured**: how much "the same thing on" should count (it uses the weight of a shared board item). Linking a music or game account is not built; people type it.
- Tests: tests/profile.test.mjs (npm test), tests/profile.browser.test.mjs (npm run test:video).

## v28, rooms inside a community (2026-12-29)
Code: `server/places.js`, `public/places.js`, `.pl-*` in public/shell.css. The code says **place**, because "room" already means a video room. No cameras, so it works with LIVE_ENABLED off.
- **Floor plan** on top of a community's page: bigger = more different people went in this week (never a number); rooms with people in them come first; two weeks unused = put away, and saying anything brings it back.
- **In the middle of a room**: a board (photos, links, words), listening (YouTube, same part of the song for everyone, next one starts by itself), or a drawing (one shared page). Talk beside it. Opening a room needs a first line. At most 12 open.
- **First room**: every community has one, "Front room", and the old community chat is its talk. The Talk tab is gone.
- **Who is here** is opt-in (`showInRooms`, off by default, switch inside the room). It also feeds "Around now".
- **Safety**: members only inside, age groups and blocks hold, photos pass the image check, and rooms, things and messages can be reported and removed by moderators. In a public community, visitors can see what is in the middle on the floor plan, but not the talk.
- **Fixed on the way**: deleting a community left its posts' photo files on disk. They go now.
- **YouTube**: the page's security rules now allow frames from youtube-nocookie.com only; nothing loads until someone presses Listen along or Play.
- **CLUE**: while you are in a room, render() only repaints parts (`paint`), or the video would restart.
- **Not built**: choosing the best-fitting room for you by meaning, doors between communities, building a room together. **Not tested**: a real song playing. The real YouTube player loads and answers our page, but it asks this cloud machine to sign in as "not a bot". Try it from a normal computer.
- **Already failing before v28**: 3 checks in tests/meaning.test.mjs (not in npm test), since the topic lists were removed in v27.
- Tests: tests/places.test.mjs (npm test), tests/places.browser.test.mjs (npm run test:video). tests/search has a speed limit and fails if other suites run beside it.

## v27, round three: the approved look and the Explore algorithm (2026-12-28)
Owner approved the round three design ("looks 10x BETTER") and asked for the algorithm. Spec: docs/DESIGN.md. Tags: `cp-before-round-three` (before), `cp-algorithm`, `cp-round-three` (this).
- **Look**: `public/shell.css` + `public/shell.js`, last loaded. Neutral greys, Roboto, pixel font only on the About/Terms bar, icon menu on the left (above the bar on a phone). Red = live or leave. A person's own colour shows only on their page; the sign-up default does not count as chosen. dusk.css/look.css are still under it.
- **Home**: people only. Random chat (your half: camera off until pressed, off again when you leave; Start), Meet: For you / Anyone / Near me, then live people, then people not live and labelled so. Chips: For you, Near me, Groups, Following.
- **Random chat modes** `foryou` (best score for both, plus waiting time) and `near` (only when BOTH show the same town). `shared` still works on the server but is no longer offered.
- **Explore**: `server/feed.js` (pure) + `feedFor` in server/index.js + table `feed_acts`. Separate interests, boards as links, one step outward, set mix per 20, max 4 in 10 from one interest, 60 days of "Less of this". No likes or popularity. Card menu: More like this / More, but stranger / Less of this / Why. "Same mood" is NOT built (needs a picture model).
- **NO TOPIC LISTS (owner's rule)**: the families, synonyms, vibe lexicon and pair list are deleted from recs.js and lattice.js. Interests are close when people write the same words, share a word, list them together, or the meaning model says so. tests/recs + tests/feed fail if a list comes back. Cost: with the meaning model off, "Jazz" and "Music" are no longer linked until real people list both.
- **Boards** = the old shelves (200 things, 60 boards). Code, routes and tables still say shelf. Save on a card opens the board picker.
- **Profile**: banner, face, words, then Boards / Posts / Communities. **Communities**: photos + faces, ordered by what you save; inside: posts, Around now, talk.
- **Fixed**: the nudity check froze the page about 10 s at the start of a call on a slow machine; it now warms up before the call (`HSGuard.warm`), longest pause about 60 ms. The check itself is unchanged.
- **Not built yet**: Looks panel and shared table in calls, hello clips. (Guestbook, Playing now and following a board: v29.)
- **Not measured**: every weight in feed.js is a starting point; no real person has used it.
- **CLUE**: `npm run test:video` now ends with tests/random.browser.test.mjs. Run one browser suite at a time.

## v24, the look (2026-12-28): no more blue, a font for each job, the bar at the bottom
- **Colours**: v22's evening blue and cream are gone. Near-black (dark) or warm off-white (light) with coral, from public/look.css. Accounts saved with the cream default are shown coral.
- **Fonts, one job each** (tokens at the top of public/look.css, all self-hosted, all SIL OFL): **Roboto** for reading, titles and buttons (what YouTube uses for text; YouTube Sans is Google's own and not licensed to us); **Roboto Mono italic** (`--words`) for the text of posts; **Dela Gothic One** (`--sign`) for community names; **Pixelify Sans** (`--pixel`) for the bottom bar. Averia, Fraunces and Figtree files were removed.
- **Bottom bar**: About, Terms, Privacy, Guidelines and Safety are fixed to the bottom of the screen (`.footer` in public/dusk.css), with short names on a phone. The sidebar's copy of those links is hidden.
- **Home is where people go live** (owner: "The home page is the place where people go live... based on what you do on the site it influences who you meet"; no communities on Home; laid out like YouTube's; "i do not want anything to feel like a forum at all"). `window.homePage` in public/hs.js: Go live and Meet someone now; then live people as large tiles, ordered by the existing person score, with Say hi; then "Not live right now" with everyone else (their photo, or their own words), so the page is never blank and nobody is shown as live who isn't. No posts, communities, locations or counts. Replaces Stage 2 below and the brief's Home; `homeNews` on the server is gone (replies are in Notifications).
- **Safety on Home**: live is for adults only (`canLive`); under-18s see no trace of it. With LIVE_ENABLED off (the production default) Home is the people grid alone, and the brief's conditions for switching live on still stand.
- **Fixed**: if the page's data arrived before live.js loaded, the live connection never started.
- **CLUE**: public/dusk.css is now only layout; the name is historical.
- **CLUE**: tests/live.test.mjs runs with MEANING=off. It checks word-match reasons, and failed at random whenever the model finished loading halfway through. The model has its own test: node tests/meaning.test.mjs.
- **CLUE**: server/notice.js (learning from what people do) is still not connected. That is Stage 3.

### v25, shelves (2026-12-28), stages 1 to 3 of docs/CONCEPT.md
- **Built:** shelves of at most 12 things (photo, link, words, or a post), the page for one thing with who kept it and what sits beside it, shelves on profiles, Home and Explore, "Say something" starting with the thing, and matching on rare shared things ("You both kept ..."). Code: server/shelves.js, public/shelves.js, routes under "shelves" in server/index.js.
- **Rules held by tests/shelves.test.mjs (25 checks):** age groups never mix, blocks and private communities hold, a photo leaves everywhere when its owner takes it down, moderators can see and remove a reported shelf, links are stored without tracking parts.
- **Not measured:** the weight of a shared thing in scorePerson is a starting point. Nobody real has used it.
- **Not built:** choosing three things on the first visit, posts judged by their own words, moments, personal pages, watching together.
- ChatGPT (Codex, read-only) reviewed it: two real bugs and one loose check, all fixed; one claim was wrong (the title of an unreachable shelf was already blocked). His product point stands: shared taste does not prove two people will talk, and day 2 needs a reason to return.

### v26, the frame and hierarchy (2026-12-28), docs/CONCEPT.md "Hierarchy"
- `public/shell.js` + `public/shell.css`, loaded last (added in `port.py`). To go back: remove those two tags and run `python3 port.py`.
- Sidebar gone: five places across the top, bottom of the screen on a phone; your own things behind your face (the old `#sidebar` element, reused).
- A person's page takes the accent THEY chose. A community card shows its newest photos or words and the faces inside, not a member count.
- Compared with screenshots of YouTube, Twitch, Neocities, itch.io, SoundCloud and Tumblr: list pages now start with content, not a giant title. Not seen: Are.na, Reddit, Letterboxd, Bandcamp (blocked), Pinterest past its login, Instagram, TikTok, Discord.
- Not committed yet.

### Is the matching useless? Measured on two sites it was never tuned on (scripts/bench-real.mjs, NDCG@10)
| Ranking | coffee (54 people) | martialarts (145 people) |
|---|---|---|
| random | 0.003 | 0.011 |
| shared interests only | 0.086 | 0.047 |
| meaning model only | 0.028 | 0.034 |
| full mix, what runs now | 0.087 | 0.052 |
| full mix without the meaning model | 0.094 | 0.039 |
| simply the most talkative people | 0.089 | 0.156 |

Matching beats random. The meaning model shows no measurable gain here. Small samples from single-topic sites, not our users.

## v23, Stage 2 of docs/HELLOSAME_AI_BRIEF.md (2026-12-28): Home
- **Home** (`window.homePage` in public/hs.js, styles `.hm-*` in public/dusk.css). Top to bottom: replies I haven't answered and posts by people I follow or have talked with (last 14 days); one community at full width with its purpose, latest posts and an input; up to three posts nobody has answered, from three different people; more communities, each through its real posts; the skippable setup card. Empty sections are not drawn, and no post appears twice.
- **Data**: `home: { replies, news }` in bootstrap (`homeNews` in server/index.js), newest first, nothing scored. The unanswered posts are ordered by the existing post score, with no reason shown, because those reasons can be wrong until Stage 3 (topics are still copied from the author).
- **Posting from Home** joins you to a public community first, and says so. What you typed, and the community you typed it in, stay put while the page refreshes.
- **No communities**: one action, start the first. The setup card waits until there is one.
- **Removed**: v22's stage and "Keep wandering", the live counter, Live now, Talk to someone, Go live, Start a room, filter chips, the location chip, and the sidebar's second link to Communities (port.py does it too).
- **CLUE**: with LIVE_ENABLED=1 nothing on Home opens Talk to someone or Go live any more. The features work (tests press a `data-live` button directly) but need a new doorway before live is ever switched on.
- **Look**: the brief asks to keep coral and the old fonts because it was written from v21. The code already had v22's evening blue, so that stayed.
- **Proof**: tests/home.test.mjs (zero, one, twenty communities), in npm test.

## v23, Stage 1 of docs/HELLOSAME_AI_BRIEF.md (2026-12-28): the safety switches
- **Two switches** in server/safety.js, both OFF in production unless set to 1: `LIVE_ENABLED` (live video, random chat, rooms, location) and `SIGNUPS_OPEN` (new accounts). Both are on in development, so the other suites test the real features.
- **Live off**: the server answers `live-off` to available, random-join, request, respond, signal, video-ask, call-chat, room-join, room-signal and room-chat; refuses writes to /api/rooms, PATCH /api/me/location and GET /api/ice (call-server passwords); and sends no rooms and no location, not even your own. Pages leave all of it out (`K.liveOn`), and old links to rooms go Home. Nothing is deleted: switch it on and saved locations are back.
- **Sign-ups closed**: /api/signup says so, and the sign-in page stops offering an account. Existing accounts sign in as before.
- **Proof**: tests/switches.test.mjs (one database, three runs: on, production default, on again). In npm test.
- **CLUE**: the refusal for /api/rooms, /api/me/location and /api/ice has to stay above those routes in server/index.js. The test caught it sitting below one of them.
- **Before updating hellosame.com**: with nothing set, this closes sign-ups and live there.

## How to resume (paste this to Claude in a new chat)
> Read `reference/kindred_v10_handoff.md`, `docs/CHECKPOINT.md` and `docs/VISION_MAP.md`. Run `ls -R server public tests` and `npm test`. Do not assume anything exists that you have not listed. Continue from NEXT.

Rules for Claude: never claim a feature works unless a test or a real browser check proved it. Never invent sample people/posts. Never restructure the UI; extend it.

## Product rules (owner's non-negotiables)
- Source of truth for the product: `reference/kindred_v10_handoff.md`. UI + layout reference: `reference/kindred_full_prototype_v10.html`.
- NO fake/sample data anywhere. Home lists ONLY real people who pressed "Go live" (camera/mic allowed). Meet = real request; call starts only after the other person accepts.
- One-to-one = exactly 2 people. Rooms show participants/capacity (capacity set by host, enforced by the server). Never show viewer counts.
- Explore = ONE mixed feed (text/photo/video/link). Communities are NOT group video rooms. Events have Details/Discussion/Attendees.
- The prototype's example interests (urban exploring, weirdcore...) were the owner's examples only. Kindred is not niche. Do not turn it into horror/any single theme.
- Legal pages stay marked DRAFT. Safety/moderation still needs real operational process before a public launch.

## Architecture (one process, one port 3001)
| File | Role |
|---|---|
| `server/index.js` | Express API + WebSocket signaling + serves the site. Accounts (scrypt hashes, httpOnly cookie sessions), all CRUD, privacy rules, blocking, notifications, live presence, 1:1 calls, rooms. |
| `server/db.js` | SQLite schema using Node's built-in `node:sqlite` (Node >= 22.5, no native module to compile). `data/kindred.db`, uploads in `data/uploads/`. |
| `port.py` | Builds `index.html`, `public/app.js`, `public/styles.css` from `reference/…v10.html`: empties every seeded dataset and patches hardcoded fakes. Every patch asserts it matched. Search `KINDRED-PATCH` in app.js. Also applies the TYPE SCALE (every px font size mapped up; body 16px, labels >=13px) and sets --sidebar 256px / --top 66px. |
| `public/app.js` | The prototype's own UI code (generated; do not hand-edit, edit `port.py`). Renders from globals: `people, groups, basePosts, events, openRooms, state, seeded*`. |
| `public/kindred.js` | Sign-in screen; `apply()` pours `/api/bootstrap` into those globals; capture-phase handlers send every click/form/change to the server then refresh; small DOM additions after each render (`afterRender`). Exposes `window.K`. |
| `public/live.js` | WebSocket client + WebRTC + every live screen: Go Live studio (`#hsStudio`), live dock + request queue (`#hsDock`), 1:1 call v2 (`#liveOverlay.hs-call`), room lobby (`#hsLobby`), in-room screen (`#liveOverlay.hs-roomv`). Exposes `window.HSLive.state()`, `liveJoinRoom(id,{direct})`, `liveGrid()`. |
| `public/hs.js` | Page layer, loaded last: overrides `homePage` (hero + live cards + themed rooms), `explorePage` (masonry + composer), `savedPage`, `profilePage`, `personPage`, `roomPage`, `roomCard`, and `formPage` for `create-room` (also edit via `params.edit`) and `edit-profile` (appearance editor). `window.hsAppearance()` gives kindred.js the PATCH body. |
| `public/hs.css` | Design layer on top of the generated styles.css: proportions, Home/Explore/profile/rooms, and all live UI. |
| `scripts/shots.mjs` | `npm run shots -- /some/dir`: real-Chromium screenshot tour on a throwaway temp DB. |
| `tests/` | `npm test` = `api.test.mjs` (54) + `live.test.mjs` (~60: queue, rooms API + host controls, appearance) + `ui.test.mjs` (~45, jsdom). `npm run test:video` = `video.test.mjs` (24 checks, real Chromium + fake camera: studio, mirroring, 1:1, 16:9 stage, chat, Next, host auto-join, lobby, 3-person room, capacity, kick, end). Needs Playwright installed globally (`npm i -g playwright && npx playwright install --with-deps chromium`). |

Data flow: server `bootstrap()` returns everything in the shapes the prototype renders. A WebSocket `changed` message makes every open client re-fetch. If you rename a bootstrap field, update `apply()` in kindred.js and the patched render code in port.py.

## Conventions
`// CLUE:` explains why code is shaped a certain way. `// TODO(...)` marks unfinished work. `grep -rn "CLUE\|TODO" server public port.py`.

## Status
- [x] Accounts (sign up/in/out, change password, delete account), sessions
- [x] Home live presence + 1:1 video (tested in real Chromium), filters (similar/related/new/interests) on live people
- [x] Group rooms with host-set capacity, enforced server-side; mesh video (tested with 3 real browsers)
- [x] Explore mixed feed with real image/video upload, likes, saves, comments, threaded replies, delete own post, share links (`/?post=ID`)
- [x] Communities (public + private request-to-join with owner approval), detail Posts/Chat/Members/About, post inside a community, delete (owner)
- [x] Events (create, RSVP, discussion, attendees, reminder notification 1h before)
- [x] Messages (real DMs, "allow message requests" setting enforced), conversation requests, follow, block/unblock, reports stored
- [x] Notifications (real, unread badge), settings persisted (privacy/discovery/notifications/accent)
- [x] (v12, branch feature/design-pass) Type scale + design pass: Home hero, big image person cards, themed room cards, masonry Explore with a working composer (text/photo/video/link), profile + person v2 with banner/avatar/accent
- [x] (v12) Go Live studio: mirrored preview + toggle, mic/cam toggles, device pickers, mic meter, headline, topics, who-can-request. Live dock (minimisable pill) with request queue (Accept/Decline, 45 s countdown), Edit, Stop
- [x] (v12) Call v2: 16:9 stage, mirrored PiP, top bar (name, headline, timer, profile panel, report), chat panel (call-chat), Mic/Camera/Chat/Next/Leave
- [x] (v12) Rooms: create/edit page with live preview + theme swatches, AUTO-JOIN as host, detail page (theme hero, rules, host Edit/Close, invite link `?room=ID`), lobby for guests, in-room screen (proportioned grid, Chat/People/About panel, lock, ask-to-mute, remove, end)
- [x] (v15) After-meet card (after a connected 1:1 call or leaving a room): Follow / Message / Meet again (if live) / Report / Block. "People you've met" profile tab (private, table `met`, DELETE /api/met/:id hides).
- [x] (v15) Onboarding for new accounts (users.onboarded; existing accounts count as done): interests (popular + starter + custom) -> location -> camera/upload profile picture + bio. Skippable. Signup form no longer asks for interests.
- [x] (v15) Events: mode/country/city/venue columns, in-person needs country+town, nearby chips, This week / Going or interested filters, RSVP status going|interested (POST /api/events/:id/rsvp {status}), new list + detail + create pages (public/hs2.js).
- [x] (v15) Moderation page + bans + Block on profiles (see Moderation section).
- [x] (v14) Nearby filters: users type a town/city + pick a country in Edit profile and choose what to share (town+country / country only / nothing; PATCH /api/me/location). Chips Anywhere / Country / Town on Home (live people + rooms, by host) and Explore (posts, by author). No GPS or IP lookup. Home hero removed (slim bar). Log out + Settings on the profile. Join count is its own pill.
- [x] (v13) Rooms are live-only: they close 30 s after the last person leaves (ROOM_EMPTY_MS), 2 min if nobody ever enters (ROOM_UNUSED_MS), and all leftover rooms are cleared on server start
- [x] (v13) Room covers: camera photo (with 3 s timer), upload, host's profile picture (default), or colour only. YouTube-style cards: cover, live status, spots bar, host avatar + name, opt-in distinct-join count. Report room; admins (KINDRED_ADMINS) can remove a cover (POST /api/admin/rooms/:id/remove-cover) or close a room (DELETE /api/admin/rooms/:id); the host is notified
- [x] (v12) Profile appearance editor: avatar upload (square crop), banner image/gradient/solid/default, profile accent; uploads downscaled in the browser
- [x] (v16) Recommendations (server/recs.js, pure + unit-tested): interest families + synonyms + learned co-occurrence links, learned affinity (people + interests, with half-life decay) from follows, messages, call length, room stays, likes, RSVPs; reciprocity, new-user lift, report penalty; every rec carries a "why" line. Reset in Settings > Discovery. Calls: 3+ min = positive for both, under 30 s = negative only for whoever skipped. Nothing said in a call is ever read or stored.
- [x] (v17) AGE SAFETY (server/age.js + canReach in server/index.js): date of birth required at sign-up (13+; under-13 refused, nothing stored), never sent to any browser. Adults (18+) and teens (13-17) only ever see/follow/message/request/call/share rooms, communities, posts, events with their OWN group (bootstrap filters + a server check on every write path and WebSocket message). Teens: no Go live, no random chat, no 2-person rooms, no in-person events, no location; teens can only DM teens they mutually follow. Accounts from before v17 have no DOB: they see nobody and can't contact anyone until they enter it once (hsAgeGate); only a moderator can change it later (POST /api/admin/users/:id/dob, "Correct date of birth" on the Moderation page; reports show the age group, never the date). Report reason "May be under 18, or lying about their age". HONEST LIMIT: self-reported, not age verification.
- [x] (v17) RANDOM ENCOUNTERS ("Talk to someone" on Home, adults only): server queue (randomQ in server/index.js), deliberately NOT the recommender. Anyone / Someone who shares an interest (a filter, not a score). Longest wait first; no rematch for 10 min (RANDOM_COOLDOWN_MS); never people who blocked each other; swept every 3 s. Next = back into the queue with the camera still on; the screen then shows "You just talked to X · Follow". Saved to People you've met (kind 'random'). Rate limit 120 starts/hour.
- [x] (v17) Phones: Explore/Events no longer overflow sideways at 390 px; collapsed sidebar icons have accessible names. Fixed a refresh race in public/kindred.js (await K.refresh() now always waits for fresh data).
- [ ] Phase 7 (new vs v10): Collections, Personal library, Collaborative projects, richer profiles, discovery that expands beyond known interests
- [ ] Phase 8 (launch blockers): email verification + password reset, moderation process + appeals, image scanning + CSAM hash matching, rate limits on all write endpoints (messages, follows, reports still unlimited), pagination, backups, TURN server, SFU for big rooms, HTTPS domain, privacy/terms reviewed by a lawyer

## Known limits (be honest about these)
- WebRTC uses Google STUN only. Some networks (corporate, some mobile) need a TURN server or calls will not connect.
- Rooms are a mesh: fine for ~6, poor beyond ~8 people even though the host can set up to 100. Needs an SFU (LiveKit/mediasoup).
- Not tested: real internet NAT traversal, mobile browsers, Safari, long-running load.
- `/api/bootstrap` sends all data each refresh: fine for hundreds of users, needs pagination for more.
- Connected accounts (YouTube/Spotify), email, notifications outside the page: not built. Those buttons say "not available yet".
- Settings controls with no behaviour behind them are shown disabled (e.g. "Reduce motion", "Who can contact you" radios).
- Uploads: PNG/JPEG/GIF/WebP/MP4/WebM up to 25 MB, stored on local disk, no virus/content scanning.

## Branches and tags
- `main` = v11 baseline (no `cp-baseline-v11` tag exists; the first tag is `cp-20261221-0631`).
- `feature/live-studio` = v12 server (queue, rooms API, appearance). `feature/design-pass` branches from it and holds all the v12 client work above. Latest tags: `git tag -l "cp-*"`.
- Not merged to main yet: owner should try it first (two browsers), then merge.

## Verified vs not (v12)
- VERIFIED by tests: everything in `npm test` and `npm run test:video` (run on 2026-12-21, all passing). Screenshots of every new screen were taken with scripts/shots.mjs and checked by eye.
- NOT verified: phones/Safari/Firefox, real internet between two networks (no TURN), rooms above 4 people, a real (non-fake) camera, device switching mid-call with a second real camera.

## Moderation (honest state)
Built (v15): Moderation page (route #admin, sidebar link only for KINDRED_ADMINS) with To review / Handled / Dismissed; each report keeps a snapshot so closed rooms/deleted posts can still be reviewed; actions: remove post, remove profile picture + banner, remove room cover, close room, remove event, ban / unban (ban = signed out everywhere, cannot sign in, hidden from everyone, their rooms closed). Block is on every profile and the after-call card. Upload rate limits: 30 posts/hour, 20 rooms/hour per account. STILL MISSING before a public launch: automatic image scanning on uploads, PhotoDNA-style CSAM hash matching + legal reporting process, appeals.

## Verified (v17, 2026-12-21)
- `npm test` = 5 suites, all passing: recs 31, safety 69 (NEW: every age rule + the random queue), api 54, live 130, ui 73.
- `npm run test:video` (real Chromium, fake camera) = 52 checks, passed 4 runs in a row: random match with live video both ways, Next, "moved on" screen + Follow, teen UI, DOB prompt for older accounts.
- Phone audit (Playwright 390x844, all main pages): 0 sideways overflow, 0 controls without a name.
- NOT verified: real phones, Safari/Firefox, two real networks (no TURN), the random queue with more than ~4 people at once.

## Verified (v18, 2026-12-21): the Connection Lattice
- `npm test` = 6 suites, all passing: recs 31, lattice 51 (NEW), safety 69, api 54, live 130, ui 73.
- `npm run test:video` = video 52 + discovery 18 (NEW, real Chromium): People tab, Not for me, posts -> people, Start a room about this, vibe tags, inferred interests (Add / Not me / Undo), phone overflow. Passed 3+ runs in a row.
- `npm run recs:eval` on a copy of the real DB: honestly reports "not enough real data" (0 real connections). On a throwaway 40-person population it computes per-person NDCG@10: v18 0.679 vs v16 0.682 (equal, as expected with unlinked clusters).
- ChatGPT reviewed M2 (.ai-collab/illusions-review-m2.md): 2 points accepted + fixed (per-person NDCG, tie-breaking), 1 disproved with a test (PPR equals power iteration).
- Directive docs: docs/PROJECT_VISION, CURRENT_ARCHITECTURE, PRODUCT_GAPS, RECOMMENDATION_ENGINE, DESIGN_SYSTEM, DEVELOPMENT_ROADMAP, ARCHITECTURE_DECISIONS, QA_REPORT.

## v22 (2026-12-28): "dusk", a new look and a new way in
Owner: the site felt bland, setup "puts you on the spot", wants to flow in, layered like YouTube's side panel, no corporate look, not compact.
- **Home opens on one real thing** somebody put up, with the people into it beside it (public/hs4.js). "Something else" shows the next; nothing autoplays. Empty site says so. Then who is here, open rooms, more things.
- **Post page**: same shape, one layer deeper. **Trail**: the things and people you came through (memory only).
- **Setup is optional**: a card on Home, not a wall. First question is now "Been into anything lately?".
- **Look** (public/dusk.css, loaded last; remove the link to go back): evening blue, moon cream, leaf green for "here now", text posts on paper, Averia Serif Libre (OFL, self-hosted). The background is one still colour (a glow taken from the post was tried and the owner disliked it). New default accent #efe2b0; the old default #ff8a6b is shown as the new one.
- **Fixed**: the logo goes Home. The filter drawer's preset interest list is gone. /api/ice was asked for before sign-in and its 401 wiped a half-typed sign-up (live bug, regression test in guard.browser). guard.browser clicked before the camera was ready.
- **Not verified**: real phones, Safari, Firefox.

## v21 (2026-12-28): talk about something, start by typing, people like the people you get on with
Ideas taken from looking at nightcap.chat (only its public write-ups; the site blocks automated reading). No design or code copied.
- **Topic matching** (server/talk.js, queue in server/index.js): Talk to someone asks "What do you want to talk about right now?" (optional, 140 characters). Lines are compared by meaning with each other, and with what people published. Opens up to anyone after 30 s (`RANDOM_WIDEN_MS`), and says so before and after. "Anyone" stays unranked. The text is in memory only, never in the database.
- **Bars measured** (scripts/talk-calibrate.mjs, 24 hand-written same-topic pairs, 1104 unrelated): at 0.30 finds 18/24, wrongly links 1.0%. Small set written by Claude, so re-measure when real lines exist. Fallback without the model: shared real words.
- **Text first**: default start is typing, no camera prompt. If either person picks typing, it starts there. Cameras come on only when BOTH ask (video-ask / video-no / video-on); until then the server refuses to pass video signals (they contain IP addresses). "Not now" blocks repeat asks for 60 s.
- **People like the people you get on with** (likePeople in server/index.js, used in recs.js scorePerson): someone you follow or had a good chat with lifts people whose published words mean similar things, with the reason "Into the same sort of thing as Fay". Off when "Learn from my activity" is off. Weight 2.5 is a starting point, NOT measured.
- **Add this to my profile**: one press puts your line in your bio, so you can be found by it when offline.
- Fixed: an incoming call message used to wipe what you were typing.
- **Tests**: tests/talk.test.mjs (in `npm test`), tests/talk.browser.test.mjs (in `npm run test:video`; optional screenshot folder argument).
- **Running tests**: server suites can run beside one browser suite, but never two browser suites at once: each loads the on-device camera checker and a 2-core machine stalls (seen 2026-12-28). OPEN: check whether that checker makes real calls stutter on slow phones. `live` has fixed 60 ms waits and can fail when the machine is busy.
- **Not verified**: real phones, Safari/Firefox, how well matching feels with real people. Same trust gate as random video applies to text chats.
- **Next ideas agreed with the owner**: background blur; later, live translation and a soft "near me".

## v20 (2026-12-22): launch safety + light/dark (design and sources: docs/SAFETY_DESIGN.md; going live: docs/LAUNCH.md)
- **Adults only, trust levels, gates** (server/safety.js): production defaults ADULTS_ONLY / REQUIRE_EMAIL / TRUST_GATES on. new → verified (email) → trusted (photo, 24h, no strikes) for random video.
- **Accounts**: email verification, password reset (Resend; dev keeps mail in memory at /api/dev/mail), Turnstile bot check when keys are set.
- **Calls**: Cloudflare TURN credentials minted server-side (/api/ice, refreshed every 2h); on-device camera check (public/guard.js, NSFWJS self-hosted in public/vendor/nsfw): incoming blurred with Report / Leave / Show anyway, own camera paused, random calls start blurred.
- **Reports**: in-call report with the reporter's own screen still + call chat; instant block + hang-up; severity-sorted queue; strikes (warning, 24h, 7d, ban; 90-day window), cooldowns, appeals, device + hashed-IP ban stickiness, audit log (even viewing evidence is logged).
- **Uploads** (server/imagecheck.js): re-encoded (EXIF/GPS removed) and checked by a local ViT model before storing; refused images never stored; unsure ones go to moderators. Video uploads off in production.
- **Retention**: purgeOld() every 6h (table in SAFETY_DESIGN.md). Rate-limit map swept.
- **Headers**: CSP, frame-ancestors none, nosniff, Referrer-Policy, Permissions-Policy, HSTS in prod; Secure cookies in prod.
- **Legal pages** (public/legal.js) rewritten to match the code; operator name/contact from OPERATOR_NAME / CONTACT_EMAIL, shown as "not filled in yet" until set.
- **Deploy kit** (deploy/): setup.sh (Ubuntu 24.04, Node 24, locked-down systemd unit, firewall: SSH only, Cloudflare Tunnel), env example, nightly backup timer (scripts/backup.mjs, VACUUM INTO, 14 days, optional R2). Graceful SIGTERM shutdown.
- **Light/dark**: public/theme.js (before paint, follows the device, Settings > Appearance choice stored on this device only); scripts/theme_tokens.py turned ~290 hard-coded colours into tokens (port.py applies it); camera screens and text on photos stay dark. scripts/contrast.js audit: 0 low-contrast texts across 33 screens in both themes.
- **Tests**: moderation (rules, gates, evidence, strikes, appeals, bans, retention, limits), uploads (GPS stripped, refuse/review paths, video off in prod), guard.browser (real Chromium call: blur, pause, in-call report, evidence JPEG, theme switch, real model loads with no outside requests).
- **Not done / honest**: thresholds unmeasured on real footage; age self-reported; on-device check bypassable by a modified browser (reports/bans are the backstop); legal review + Ofcom risk assessment still to write; nothing deployed.

## v19 (2026-12-22): Resonance (meaning, not keywords) + the hellosame look
**Resonance** (docs/RESONANCE_DESIGN.md; layers ON TOP of the v18 lattice, nothing replaced):
- A small text-meaning model (all-MiniLM-L6-v2, q8) runs on our own server in a worker thread (server/meaning.js, meaning-worker.js). No user text leaves the server. Off with `MEANING=off`.
- Reads only published, public things: bio sentences, listed interests, public posts, public rooms/events/communities. Never messages or calls. Teens' words never reach adults (age separation runs first).
- Each person becomes 1-5 "sides" (clusters of what they wrote), so someone who bakes AND plays football isn't blurred into an average. People see and can mute their own sides (Settings > Discovery).
- Reasons quote real things on both sides ("Their post "..." <-> your "...""). Calibrated thresholds, measured on real data; one-word interests need a much higher bar before a connection is claimed (measured: Gym vs a night field-recording post 0.27 = noise).
- Posts: "More like this" + "People into this" by meaning.
- Weights tuned on REAL public data (Stack Exchange crafts + musicfans, time-split): NDCG@10 0.163 vs 0.118 for the lattice alone; beyond the most-connected 5%: 0.099 vs 0.054.
- Model bake-off: MiniLM kept. bge-small / gte-small rate sentence similarity better (STS 0.856 vs 0.821) but scored ~0 on people because the calibration was measured for MiniLM; a fair comparison needs per-model calibration (open). mpnet run died (memory).
- Fixed: the meaning reader and lattice rebuild used a reset-on-every-change debounce that never fired on a busy site.
- Known open: tests/meaning.test.mjs 3 checks fail on short casual sentences (MiniLM limit). Not in `npm test` yet.

**Design** (docs/DESIGN_SYSTEM.md "the meaning scale"; public/look.css = the identity layer):
- Identity: the "same" mark (two circles, the overlap lit), hellosame coral #ff8a6b as default accent (people can still pick theirs), Fraunces + Figtree self-hosted (OFL, no font CDN).
- Size follows meaning: person > why you'd connect > the thing > actions > context > chrome. The "why" is readable everywhere; calls open with it; speaker view in rooms; Talk-to-someone tile on Home; quieter profile actions; one-line composer; zero counts hidden; events show who's going.
- Sign-in explains what hellosame is (true statements only). Setup starts with "What could you talk about for hours?" in your own words, no preset category list; suggestions only from what real people here wrote; broad words ("Music") get a "which one?" nudge.
- Phone + desktop audit of 12 pages: 0 sideways overflow, 0 unlabeled controls, 0 targets under 24px.
- Tests: recs, lattice, safety, api, live, ui all pass; video + discovery (real Chromium) 73 checks pass.

## AI collaboration (.ai-collab/)
Owner directive: .ai-collab/DIRECTIVE.md (THE HUMAN CONNECTION PROJECT) + .ai-collab/vision.md. Codex (ChatGPT) runs via .ai-collab/codex-turn.mjs (unsandboxed, git credentials stripped, own branch ai-collab/*). Audits: .ai-collab/claude-findings.md, .ai-collab/illusions-findings.md. Honest note: in v17 Codex agreed the plan and reviewed, but made no code changes in 3 turns (it stopped each time without editing); Claude built and tested v17.

## NEXT
0. Milestone 3 (proposed, see docs/DEVELOPMENT_ROADMAP.md): launch safety: TURN, image scanning + CSAM hash matching, rate limits on messages/follows/reports, CSP, email verification + password reset.
1. Owner runs the app with two browsers/devices, reports anything off, then merge `feature/design-pass` into main.
2. Remaining design pass on other pages (communities, events, messages, settings) in the new style.
3. Phase 7 features (start with Collections: new tables + `bootstrap` fields + pages in the same style as Communities).
3. Then Phase 8 blockers before any public domain launch.

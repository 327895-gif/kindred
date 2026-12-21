# Kindred — CHECKPOINT (read this first in any new chat)

## How to resume (paste this to Claude in a new chat)
> Read `reference/kindred_v10_handoff.md` and `docs/CHECKPOINT.md`. Run `ls -R server public tests` and `npm test`. Do not assume anything exists that you have not listed. Continue from NEXT.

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
| `port.py` | Builds `index.html`, `public/app.js`, `public/styles.css` from `reference/…v10.html`: empties every seeded dataset and patches hardcoded fakes. Every patch asserts it matched. Search `KINDRED-PATCH` in app.js. |
| `public/app.js` | The prototype's own UI code (generated; do not hand-edit, edit `port.py`). Renders from globals: `people, groups, basePosts, events, openRooms, state, seeded*`. |
| `public/kindred.js` | Sign-in screen; `apply()` pours `/api/bootstrap` into those globals; capture-phase handlers send every click/form/change to the server then refresh; small DOM additions after each render (`afterRender`). Exposes `window.K`. |
| `public/live.js` | WebSocket client, Go live, Home people grid (`liveGrid`/`liveButton`), 1:1 WebRTC, group-room mesh WebRTC. |
| `tests/` | `api.test.mjs` (54 server checks), `ui.test.mjs` (jsdom end-to-end with the real server), `video.test.mjs` (real Chromium + fake camera; needs Playwright, run manually). |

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
- [x] Interest learning: signals saved to server; ranks live people. Simple heuristic, NOT a recommendation model.
- [ ] Phase 7 (new vs v10): Collections, Personal library, Collaborative projects, richer profiles, discovery that expands beyond known interests
- [ ] Phase 8 (launch blockers): email verification + password reset, moderation dashboard/process, age/consent safeguards, rate limits on all write endpoints, pagination, backups, TURN server, SFU for big rooms, HTTPS domain, privacy/terms reviewed by a lawyer

## Known limits (be honest about these)
- WebRTC uses Google STUN only. Some networks (corporate, some mobile) need a TURN server or calls will not connect.
- Rooms are a mesh: fine for ~6, poor beyond ~8 people even though the host can set up to 100. Needs an SFU (LiveKit/mediasoup).
- Not tested: real internet NAT traversal, mobile browsers, Safari, long-running load.
- `/api/bootstrap` sends all data each refresh: fine for hundreds of users, needs pagination for more.
- Connected accounts (YouTube/Spotify), email, notifications outside the page: not built. Those buttons say "not available yet".
- Settings controls with no behaviour behind them are shown disabled (e.g. "Reduce motion", "Who can contact you" radios).
- Uploads: PNG/JPEG/GIF/WebP/MP4/WebM up to 25 MB, stored on local disk, no virus/content scanning.

## NEXT
1. Owner runs the app in the Codespace with two browsers/devices, reports anything off.
2. Phase 7 features (start with Collections: new tables + `bootstrap` fields + pages in the same style as Communities).
3. Then Phase 8 blockers before any public domain launch.

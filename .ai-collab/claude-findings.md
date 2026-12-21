# Claude: independent audit (step 1)
Written without reading .ai-collab/illusions-findings.md. Evidence = file paths in this repo plus a Playwright pass (phone 390x844 and desktop 1440x900, structured checks, no screenshots).

## Classification
1 functioning · 2 incomplete · 3 malfunctioning · 4 not implemented · 5 architecturally problematic

| Feature | Status | Evidence |
|---|---|---|
| Auth + sessions | 1 (with gaps) | server/index.js `startSession` (HttpOnly, SameSite=Lax, Secure on https, 30-day), scrypt `hashPw`, login/signup rate limits. Missing: password reset, email verification, session list/revoke-all. No CSP/security headers (no `Content-Security-Policy`, `X-Frame-Options`). |
| Profiles + appearance | 1 | `PATCH /api/me`, `/api/me/appearance`, public/hs.js `profileEditor`. |
| Onboarding | 1 | public/hs2.js `hsOnboard`, `users.onboarded`. No age step (see Age safety). |
| Explore feed (posts, photo/video/link) | 2 | public/hs.js `explorePage`/`masonryCard`. Video is uploaded files only. **No pathway from content to people**: a post doesn't lead to "people into this", the conversation, or a room. Posts' `interests` are copied from the AUTHOR's profile (server/index.js `POST /api/posts`), not from the post itself, so content→interest mapping is weak. |
| Search | 2 | public/app.js `searchPage`: plain substring match on loaded data; no meaning-based matching (doesn't use server/recs.js `sim`). |
| People discovery + recommendations | 2 | server/recs.js: curated interest families + learned co-occurrence links + learned affinity + reasons, unit-tested (tests/recs.test.mjs). Gaps vs directive §5: no explicit feedback ("not for me"), no diversity re-ranking (only a daily jitter, `hash()` in `scorePerson`), inferred interests are invisible to users (affinity table never shown, so they can't inspect/correct them: directive §2C), no complementary-interest logic, no evaluation metrics. Ranks everyone on every `/api/bootstrap` (fine now, O(users²) later). |
| Live 1:1 video (go live + requests) | 1 | public/live.js (studio, dock, queue, call screen), server/index.js `request`/`respond`/`signal`. |
| **Random encounters** | **4** | No random/instant match anywhere (grep: no queue/matchmaker in server/index.js or public/live.js). Every 1:1 meeting needs browsing + a request + acceptance. Directive §2D says this must exist and stay separate from ranking. |
| Rooms (group video) | 1 | P2P mesh, capacity, lock/kick/mute/end, covers, auto-close. Mesh caps out around 4-6 people (no SFU). |
| **WebRTC connectivity** | **5** | public/live.js `ICE` = Google STUN only, **no TURN**. Calls between people behind strict NAT/mobile carriers will fail silently. A real-user reliability problem, not a test one (tests run on one machine). |
| Messaging (DMs) | 1 | `POST /api/messages`, allowMessages setting, block check. Message *requests* exist. No typing/read receipts (fine). |
| Communities | 1 | create/join/private approval/chat. |
| Events | 1 | v15: country/town, Going/Interested, discussion (public/hs2.js). |
| Nearby/location | 1 | typed city/country, share level (`placeOf`), never GPS/IP. Coarse by design. |
| Blocking/reporting/moderation | 1 | `/api/blocks`, `/api/reports` with snapshots, admin page + bans (public/hs2.js `adminPage`). Gap: block doesn't remove someone already in the same room. No image scanning / CSAM hash matching (launch blocker). |
| **Age safety** | **4** | No date of birth or age anywhere (grep for birth/dob/minor/adult: nothing). **Today a 13-year-old and an adult stranger can be put in 1:1 video.** Directive §7: "Do not launch unrestricted one-to-one stranger video matching for minors." |
| Rate limiting | 2 | signup/login/posts/rooms (`limited()`), WS 300 msgs/10 s. Keyed by IP (+user for posts/rooms); none on messages, reports, follows. |
| Tests | 1 | tests/recs, api, live, ui (jsdom) = 288 checks; tests/video.test.mjs = real Chromium WebRTC (33). No accessibility checks, no mobile checks. |
| **Responsive/mobile** | **3** | Playwright at 390px: **Explore overflows sideways by 209px, Events by 29px**. Sidebar collapses to a 66px icon rail. |
| **Accessibility** | **2** | 9 controls with no accessible name on phone (collapsed sidebar icons); 17-26 controls under 24px per page (WCAG 2.2 2.5.8 target size). Custom `[data-*]` buttons are real `<button>`s (good). No skip link, no automated a11y check. |
| Frontend architecture | 5 (contained) | public/app.js is generated from the prototype by port.py; real pages are overridden in public/hs.js/hs2.js via `window.X = ...`. Works, tested, but every page re-renders with `innerHTML` (focus/scroll loss, handled ad hoc in `safeRender`). Not worth a rewrite now; worth a rule: new UI goes in hs*.js only. |
| Backend architecture | 1 | One Node process, Express 5, `ws`, node:sqlite, additive migrations (server/db.js `addCol`). In-memory live state (fine for one server). |

## Biggest gaps against the directive (ranked)
1. **Age safety is missing while stranger 1:1 video exists.** This is a live risk in the current product, not a missing feature. Everything else is secondary to not pairing minors with adult strangers.
2. **No random encounters.** The directive's core spontaneity (§2D) doesn't exist; meeting someone takes browse → request → wait.
3. **No TURN server**, so a share of real calls will fail outside our test machine.
4. **Content doesn't lead to people.** A post is a dead end; nothing says "14 people into this are live / talk about this in a room".
5. **Recommendations aren't inspectable or correctable** (inferred interests hidden, no "not for me", no diversity re-rank).

## The milestone I want first: "Safe spontaneous encounters"
One vertical slice:
- **Age gate**: date of birth at sign-up (13+ only), stored, never shown; existing accounts are asked once. Under-18 accounts are kept in a separate pool: never shown to, matched with, requested by, or put in 1:1 video with adults, in either direction. Adult/minor separation enforced on the SERVER (presence lists, requests, random queue, rooms 1:1).
- **Random encounters ("Talk to someone")**: a server matchmaking queue, separate from the recommender. Modes: *Anyone* (truly random among eligible people) and *Someone who shares an interest* (eligibility filter, not ranking). Same call screen; Next = re-queue; never re-match people who blocked/skipped each other recently; after-call card reused for reconnection.
- **Tests**: server tests for age separation in every path (presence, request, queue, rooms), queue fairness/no immediate rematch, and a real-browser random match.
Why first: (1) it closes the most serious risk in the product, (2) it delivers the directive's most distinctive missing feature, (3) it reuses the existing call screen and after-call card, so it's a real slice, not a sketch.

## Where I expect Illusions to disagree
- It may want the **Connection Lattice / semantic recommendations** first, as the "most important system". My answer: recommendations already exist and are tested; a better ranker doesn't matter if spontaneous meeting doesn't exist and minors aren't protected.
- It may want **content→people pathways** first. Strong candidate for milestone 2.
- It may push **embeddings**. I'd only accept them as an offline/background step feeding `server/recs.js` links, never per-request AI calls (directive §2B).
- It may call the mobile overflow "polish". It's a broken page on most people's devices; it should be fixed inside milestone 1 (small).

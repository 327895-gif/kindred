# Current architecture (v18, 2026-12-21)

## Runtime
One Node 24 process (`npm start`, port 3001): Express 5 serves the API and the static site, `ws` handles WebSocket signaling and presence, and SQLite comes from `node:sqlite` (`data/kindred.db`). There is no build step. Video is WebRTC peer-to-peer, and the server only relays handshakes. STUN only, with no TURN server yet.

## Server (`server/`)
| File | What it owns |
|---|---|
| `index.js` | Auth (scrypt, HttpOnly cookie sessions); `GET /api/bootstrap` (everything one viewer may see, already filtered); every REST write; WebSocket: presence, 1:1 requests, **random queue** (`randomQ`, `randomMatch`), rooms (mesh), moderation, rate limits; learning hooks (`learnKey` with provenance); lattice rebuild (`rebuildLattice`, every 5 min + 2 s after changes) |
| `db.js` | Schema + additive migrations (`addCol`). v17: `users.dob`. v18: `affinity.src`, `interest_feedback`, `concept_facets`, `rec_feedback` |
| `age.js` | Pure age rules: `parseDob`, `bandOf` (adult / teen / child / unknown), `sameBand`, `canOneToOne` |
| `recs.js` | Pure interest vocabulary (families, synonyms, `canon`, `label`), call lessons, scoring for people/rooms/posts/events with reasons |
| `lattice.js` | Pure Connection Lattice: `build`, `ppr`, `idf`, `direct`, `cosine`, `bestPath`, `complement`, `rerank` (MMR + slots), `signature` |

### Safety enforcement points
- `bootstrap()` filters `users` to the viewer's own age group. Everything downstream (posts, comments, communities, events, DMs, met, recs) is keyed off that list, so the other group simply doesn't exist for the viewer.
- Every write and contact path checks `canReach(me, other)`: follow, messages (teens: mutual follows only), requests, likes/saves/comments (`visiblePost`), communities (join + chat), events (`eventOk`), rooms (`roomOk`, plus every peer on `room-join`), live presence (`listLiveFor`), WebSocket `request`, and the random queue (`randomEligible`).

## Client (`public/`)
Load order: `app.js` (generated from the v10 prototype by `port.py`), then `kindred.js` (data layer, `K.refresh`, auth, actions), `live.js` (camera, live, calls, **Talk to someone**, rooms), `hs.js` (Home, Explore incl. People tab, rooms, profiles), `hs2.js` (after-meet card, onboarding, events, moderation, **DOB prompt**), `hs3.js` (**People tab cards, posts→people, Your interests**). Pages override `window.X` functions. New UI goes in `hs*.js`, never in `app.js`.

## Data flow for a recommendation
user actions → `learnKey` (affinity weight + evidence kind) → every 5 min, `rebuildLattice` (profiles + vibe tags + good connections + event/room text) → per bootstrap, `computeRecs` (PPR vector per seed set, cached) → `scorePerson` (rarity + lattice + family closeness + complements + social/locality/reciprocity) → `rerank` (MMR + exploration slots) → `recs.people[id] = { s, rank, slot, why, hidden }` → client sorts by rank.

## Tests
`npm test`: recs, lattice, safety, api, live, ui (jsdom). `npm run test:video`: real Chromium (fake camera) for video and discovery. `npm run shots`: screenshot tour. `npm run recs:eval`: offline evaluation on a copy of the real database.

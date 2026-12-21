# QA report (2026-12-21, after v18)
Everything below was run in this Codespace on the date above. "NOT verified" means not run, not "probably fine".

## Automated
| Suite | Checks | Result | Covers |
|---|---|---|---|
| tests/recs.test.mjs | 31 | pass | v16 scorer, call lessons |
| tests/lattice.test.mjs | 51 | pass | graph build, PPR (incl. equality with power iteration), rarity, MMR + slots + determinism, complements, scorer with lattice, inspect/correct endpoints, privacy of inferences, age boundary |
| tests/safety.test.mjs | 69 | pass | every age rule on every path (HTTP + WebSocket), DOB never sent, under-13 refused, older accounts, moderator correction, random queue (matching, shared-interest filter, cool-down, sweep, blocks, Next, met) |
| tests/api.test.mjs | 54 | pass | auth, posts, communities, messages, events, reports |
| tests/live.test.mjs | 130 | pass | request queue, rooms + host controls, covers, auto-close, location, appearance, met, onboarding, events, block, moderation, learning |
| tests/ui.test.mjs | 73 | pass | pages in jsdom |
| tests/video.test.mjs (real Chromium, fake camera) | 52 | pass ×4 in a row | 1:1 call, rooms, onboarding camera, **random match with video both ways, Next, "moved on" + Follow, teen UI, DOB prompt** |
| tests/discovery.browser.test.mjs (real Chromium) | 18 | pass ×3 in a row | People tab order + reasons, Not for me / Show again, posts → people, Start a room about this, vibe tags, inferred + Not me / Undo / Add, no phone overflow |

## Structured browser audit (Playwright, no screenshots)
- Phone 390×844 across 12 pages: 0 sideways overflow (Explore was 209 px, Events 29 px; fixed), 0 controls without an accessible name (was 9; fixed).
- Remaining: 17–26 interactive targets per page under 24 px (WCAG 2.2 2.5.8). No axe-core scan (not installed; Playwright alone can't do one). That does not establish WCAG compliance.

## Screens checked by eye (6 compressed screenshots)
Talk to someone, Looking, random call header ("Random match · You both like Jazz"), "moved on" + Follow, adult Home, teen Home. Two problems were found this way and fixed: the location chip still showed for teens, and a bloated empty "Live now" section appeared on teen Home.

## Bugs found by testing (all fixed)
- After a random partner pressed Next, the after-call card covered the "find someone new" screen.
- `K.refresh()` returned before fresh data when another refresh was already running (race).
- New accounts weren't in the lattice until the 5-minute rebuild (flat scoring, lowercase labels).
- "Not for me" only worked when the lattice was built.
- Interests the lattice hadn't seen yet lost even obvious family matches.

## NOT verified
Real phones, Safari, Firefox, two real networks (no TURN), the random queue with more than ~4 concurrent people, recommendation quality with real users (0 real connections so far), screen readers.

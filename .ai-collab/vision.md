# The owner's vision for hellosame (the tie-breaker for every disagreement)

Written by Claude from everything the owner has said. If ILLUSIONS and CLAUDE disagree, the side that serves THIS wins, not the side with the cleverer argument.

## What it is
- **hellosame** (always lowercase): a real social-discovery site for meeting new people, NOT a niche site. Anyone, any interest.
- People connect through what they're into: random/requested 1:1 video chat, rooms (small or large group video), communities, posts (Explore), events, and optional nearby discovery (town/city/country).
- The point is that people actually **meet, click, and keep in touch** (follow, message, meet again).
- Recommendations should feel like the site *understands* people: interests by meaning (jazz ~ music), what you actually do (long calls, follows, rooms you stay in), people near you, two-way fit (they'd want to talk to you too), and new people getting seen.

## Non-negotiables
- **NO fake data, ever**: no seeded users, posts, rooms, counts, or buttons that don't do anything.
- **Proof over claims**: don't say something works unless it was run. Tests (`npm test`, `npm run test:video`) and screenshots are the proof.
- Keep what works working. Checkpoints and branches before risky changes.
- Privacy: location is typed by the user and shared only at the level they choose; nobody's calls are recorded; "learn from my activity" off means nothing is learned; people can reset recommendations, block, and report.
- Safety before a public launch: moderation, bans, rate limits are built; image scanning and CSAM hash-matching are NOT yet and are required before going public.
- Never write "root system / cosmic horror", generic horror, or organization-style (Stranger Things) content anywhere in the product.

## Look and feel
- Visual reference: `reference/kindred_full_prototype_v10.html` (dark, warm, big readable type, display serif headings).
- The owner hates bloat: no big marketing heroes or filler copy on working screens ("we don't need that shit, it's just bloating the screen").
- Cards should be rich and clear (e.g. YouTube-style room cards: cover, live status, spots bar, host avatar + name).
- Things should look intentional and well-formatted; the owner notices bad formatting fast.

## How the owner wants us to work
- Be a buddy, not a yes-man: say plainly when an idea is weak and offer a better one.
- Short, plain explanations. Don't re-paste commands they already have.
- They want ambition ("really good"), but real and working beats impressive-sounding.

## Where things live
- docs/CHECKPOINT.md: what's built and verified. server/index.js + server/db.js (API, WebSocket signaling, SQLite), server/recs.js (recommendations, pure + unit-tested), public/hs.js + public/hs2.js (pages), public/live.js (video), public/kindred.js (data layer), tests/.

## The owner's full directive (2026-12-21)
.ai-collab/DIRECTIVE.md is the owner's detailed brief (THE HUMAN CONNECTION PROJECT). Where it and this file overlap, the directive is more recent and more detailed.
Reconciliation notes:
- The directive's "Silent Hill 3" example is about MATCHING people by conceptual links. Matching on any interest is fine; the old rule still holds for what WE write: never write horror / "cosmic horror" / Stranger-Things-style content into the product (copy, seed text, examples).
- Age safety (section 7) is NEW and currently absent from the code: there is no age or date of birth anywhere yet.

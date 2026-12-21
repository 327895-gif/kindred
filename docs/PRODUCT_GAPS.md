# Product gaps (after milestones 1 + 2, 2026-12-21)
Status: 1 functioning · 2 incomplete · 3 malfunctioning · 4 not implemented · 5 architecturally problematic. Evidence is in `.ai-collab/claude-findings.md` and `.ai-collab/illusions-findings.md` (the independent audits) and the files named.

| Area | Status | Notes |
|---|---|---|
| Age separation (adult / teen / under-13) | 1 | v17, `server/age.js` + `canReach`. Self-reported date of birth, **not verification**. |
| Random encounters | 1 | v17, adults only. Untested above ~4 simultaneous people. |
| People discovery + recommendations | 1 (quality unmeasured) | v18 lattice. Quality can't be measured until there are ~30 real connections (`npm run recs:eval`). |
| Inspect / correct inferred interests | 1 | v18 Settings > Discovery > Your interests. |
| Content → people | 2 | Posts show "People into this" + "Start a room about this". Posts still take their topics from the author's profile, not from the post itself. |
| Search | 2 | Substring only (`public/app.js searchPage`). Doesn't use the lattice. |
| Explore feed diversity | 2 | People are diversified; the post feed isn't yet. |
| WebRTC connectivity | 5 | STUN only, **no TURN**. Some real calls will fail. |
| Rooms above ~6 people | 5 | Mesh. Needs an SFU. |
| Mobile | 2 | Layout fixed at 390 px (no overflow, all controls named). Real phones and Safari not tested. |
| Accessibility | 2 | Names fixed. 17–26 targets per page are under 24 px (WCAG 2.2 2.5.8). No automated axe check. |
| Image scanning / CSAM hash matching | 4 | **Launch blocker.** |
| Email verification, password reset | 4 | Launch blocker. |
| Rate limits on messages, follows, reports | 4 | Posts, rooms, signup, login and random are limited. |
| Security headers (CSP, frame-ancestors) | 4 | |
| Collections, personal library, collaborative projects | 4 | From the owner's earlier vision (VISION_MAP 9–11). |

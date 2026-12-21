# Recommendation engine (v18: the Connection Lattice)
Designed independently by both AIs (`.ai-collab/claude-m2.md`, `.ai-collab/illusions-m2.md`) and reconciled in `.ai-collab/shared-notes.md`. Code: `server/lattice.js`, `server/recs.js`, `computeRecs` / `rebuildLattice` in `server/index.js`. No LLM calls, no new dependencies.

## The 13 layers from the directive, and where each lives
| # | Layer | Implementation |
|---|---|---|
| 1 | Signal collection | `learnKey(uid, key, delta, kind)`. Follows, messages, requests, calls (3+ min positive for both; under 30 s negative only for whoever skipped), room stays, likes/saves/comments, RSVPs, "more like this" / "not for me". Each weight records **what taught it** (`affinity.src`). Nothing is learned when "Learn from my activity" is off, or for an interest marked "Not me". |
| 2 | Interest interpretation | `canon()` (synonyms, plurals, accents), `label()` (the spelling people actually use) |
| 3 | Semantic representation | Personalized PageRank vector per seed set (`ppr`, restart 0.45, at most 3 hops). Proven equal to classic power iteration in the tests. |
| 4 | Graph construction | `build()`: concepts plus bridge nodes (`f:<vibe>`, `fam:<family>`). Edges from curated families, **vibe tags people put on their own interests**, NPMI co-occurrence on profiles (support ≥ 2, shrunk), **good connections** (people into A who keep getting on with people into B), and event/room text. Evidence is combined with noisy-OR. Every edge keeps weight, confidence and source. |
| 5 | Candidate generation | Everyone in the viewer's age group (fine at current scale). Above ~1,500 people per group: concept inverted index + 2-hop social + newest + random slice (planned, not built). |
| 6 | Direct resonance | `direct()`: rarity-weighted share of my interests that they have. IDF = min(2.5, ln((N+1)/(df+1))+1). |
| 7 | Conceptual scoring | cosine of PPR vectors with shared concepts removed; bridge dims at half weight. Plus v16 family closeness at half weight. |
| 8 | Complementary interests | `complement()`: "learning X" ↔ "X", plus curated pairs (photography↔fashion, screenwriting↔acting…). |
| 9 | Diversity / serendipity | `rerank()`: MMR λ = 0.75 over the top 20, relevance floor 0.35, slot 4 = related through the lattice, slot 9 = something different. Ties broken by id. Random video chat is the true serendipity channel and is **not** ranked. |
| 10 | Eligibility and safety | Same age group only (bootstrap filter + `canReach`), blocks, bans, report penalty, "not for me" hides for 14 days. |
| 11 | Explanation | `why` lines: "You both like Silent Hill 3", "Ambient and your Silent Hill 3: both atmospheric", "Into Climbing: people into Knitting get on with them", "Something different". No compatibility percentages. |
| 12 | Voluntary feedback | Not for me / Show them again; Add to profile / Not me / Undo on inferred interests; vibe tags; Reset my recommendations. |
| 13 | Adaptive improvement | Affinity half-lives (interests 45 days, people 21 days); lattice rebuilt every 5 min; `npm run recs:eval` compares v16 and v18. |

## Cold start
A new person has only explicit interests. Their PPR vector still reaches 2–3 hops through curated and crowd edges, and an interest the lattice hasn't seen yet gets its curated links on the fly. The new-user lift (+0.4 for 7 days) and the exploration slots keep new people visible.

## Honest state of evaluation
- Properties are proven by tests (`tests/lattice.test.mjs`): multi-hop discovery, rarity, diversity, no cross-age leaks, privacy of inferences, determinism.
- **Quality is unmeasured.** The real database has 0 real connections, and the evaluator refuses to report HitRate/NDCG as meaningful below 30. On a throwaway 40-person test population with five unlinked clusters, v18 ≈ v16 (NDCG 0.679 vs 0.682). That's expected, because nothing linked the clusters.

## Known weaknesses
- Vibe tags could be gamed by coordinated accounts. Mitigations: own interests only, one vote per person, fixed list, saturating confidence.
- Post topics come from the author's profile, not from the post.
- Inferred interests don't seed other people's vectors, on purpose: only explicit interests are used to match *you* to others.

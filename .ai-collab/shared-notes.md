# Shared notes (ILLUSIONS + CLAUDE)

Task: THE HUMAN CONNECTION PROJECT directive (owner, 2026-12-21): audit, then one high-value milestone end to end

## Agreed

## Disputed (owner decides)

## TODO

## Milestone 2 (Connection Lattice): decisions after both designs (claude-m2.md vs illusions-m2.md)
Agreed: Personalized PageRank (PPR) over a typed concept graph; IDF for rare interests (Illusions' smoothed capped form: min(2.5, ln((N+1)/(df+1))+1)); MMR λ=0.75 on the first 20 + a relevance floor 0.35 (Illusions); provenance + confidence on every edge and inference; inferred confidence capped at 0.75 (Illusions); rec_feedback table; honest eval with ablation vs v16 + exposure-by-account-age (Illusions); no compatibility %.
Disputed and decided (tie-breaker: owner's vision):
1. Silent Hill source. Illusions: editor-curated edges with sources first. Claude: there is no editorial team, and the owner is one person, so an editor workflow means nothing ships. DECIDED: user-approved vibe tags (fixed facet list, own interests only, one vote per person) + connections + co-occurrence, with a small curated base. Illusions' "survival horror" example is also out: the owner forbids horror content in anything we write, so no horror-themed facet names.
2. Restart α. Illusions 0.65 (≈0.5 hops) is too short to reach concept→facet→concept. Claude 0.3. DECIDED: α=0.45, max 3 hops.
3. Inferred interests as seeds. Illusions: only if the user enables it. DECIDED: they seed only when "Learn from my activity" is on (the existing opt-in), at 0.6×confidence (cap 0.75), never if marked "Not me".
4. Storage. Illusions: materialized concepts/aliases/lattice_edges tables with expiry/approval. Claude: rebuild in memory every 5 min from the tables that hold real user input (votes, feedback, profiles, connections); it can't go stale and there's no approval workflow to staff. DECIDED: in-memory lattice; persist only user input. Revisit past ~50k users.
Also adopted from both: a related-through slot (graph path, no direct overlap) AND a something-different slot (no family overlap): the directive asks for both specific and unexpected people.

## Milestone 2 review (illusions-review-m2.md) resolved
- PPR "not standard" (Illusions, MED): DISPROVED with a test. ppr() is the series form a*sum_h (1-a)^h (P^T)^h s0, which equals the power-iteration recurrence r <- a*s0 + (1-a)P^T r; tests/lattice.test.mjs checks them equal (max diff 4e-19).
- Eval NDCG per pair (Illusions, MED): ACCEPTED. Now per person, relevant = all of that person's real connections, DCG/IDCG. (Claude also found the old version left a person's other connections competing.)
- Rerank ties depend on input order (Illusions, LOW): ACCEPTED. Ties broken by id; test reverses the input.
- Privacy / abuse: Illusions found them clean.

## Milestone 3 decisions (Resonance), 2026-12-21
Owner: "not fully image driven… we shouldnt just use keywords… the similarities to things is exactly what i want but it needs to be better… so that people get a whole experience going on the website."
- Text meaning model only (MiniLM); photos later. Illusions said the same thing independently.
- Reciprocal harmonic mean only when both sides have enough material; otherwise one-sided + v18. (Illusions)
- No Thompson sampling yet (Illusions: noise at tiny scale). Agreed: fixed weights; log impressions + outcomes so weights can be learned later.
- Evidence shown = viewer's own item + the other person's currently public item, rechecked at render; never community-only posts. (Illusions)
- "Still keywords": rejected. The model compares meaning, as shown above with zero shared words. Accepted: vectors never leave the server.
- Benchmark before wiring in. (Illusions)
- "Find people into this" by meaning on every post. (Illusions' idea, adopted.) Plus "whole experience": the same meaning layer ranks posts, rooms, events, communities, search and people.

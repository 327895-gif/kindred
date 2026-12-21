## 1. Silent Hill 3 → related interests (ranked)

1. **Curated, evidence-linked concept graph**, starting with explicit human-authored links. For example, connect the game to survival horror, sound design, ambient electronic music, abandoned architecture, and atmospheric photography only when an editor or community contributor supplies a source and relation. “Silent Hill 3” should not magically imply all four: the graph must record why each edge exists.
2. **User-approved co-occurrence**, aggregated from explicit profiles, posts, and community topics. It can surface real associations after enough independent users connect those concepts, with minimum support and confidence thresholds.
3. **Lexical/structured metadata** from user-entered descriptions and licensed/public catalogs, if available later. Token overlap alone is weak evidence; it can propose candidates for review, not assert relationships.

Do not mine private messages or invent links from a single user’s profile.

## 2. Concept relevance algorithm

Use **bounded personalized random walk with restart (PPR)** over a typed, weighted graph. It handles multi-hop conceptual paths while keeping explanations traceable. Restrict traversal to at most 3 hops and to user-interest, concept, content, and community nodes; do not traverse person-to-person edges for interest inference.

For each explicit interest seed, run 20 power iterations with restart probability `0.65`; normalize outgoing edge weights per node. Aggregate seed scores by max, then combine with direct overlap: `relevance = 0.7 * max(PPR) + 0.3 * direct_similarity`. Exclude inferred interests from the seed set unless the user explicitly enables them. Return the top path as the explanation, with edge provenance and confidence.

## 3. Concrete schema

- `concepts(id, canonical, label, kind, created_at)`
- `concept_aliases(alias, concept_id, source, confidence)`
- `lattice_edges(id, src_id, dst_id, relation, weight, confidence, provenance_type, provenance_ref, created_at, expires_at, approved_by)`
- `user_concepts(user_id, concept_id, source, confidence, evidence_ref, created_at, updated_at, hidden, opted_out)`
- `rec_feedback(user_id, candidate_id, action, created_at)` — explicit “more like this”, “less like this”, “not relevant”; never raw private conversation text.

Use SQLite foreign keys and indexes on edge endpoints, user/concept, and expiry. Enforce age-band filtering before candidate generation and again before returning results, using `server/age.js`.

## 4. Rare interests

Replace raw overlap with smoothed inverse document frequency: `idf(c) = min(2.5, ln((N + 1)/(df(c) + 1)) + 1)`, where `N` is eligible users with at least one explicit interest and `df` counts eligible users listing concept `c`. Score a pair’s best matching concept with `idf(c) * similarity`; cap per-interest contribution at `2.5`, then normalize by the user’s total capped weights. This lets unusual shared interests matter without making singleton data dominate.

## 5. Diversity and serendipity

After safety filtering and base ranking, use **MMR** for the first 20 results: repeatedly select `0.75 * normalized_relevance - 0.25 * max_similarity_to_selected`, where candidate similarity is weighted concept overlap. Keep a relevance floor of 0.35; otherwise diversity could promote a bad fit. Reserve up to 10% of slots for candidates with at least one strong graph path but no direct overlap, selected by relevance and marked “Related through …”. Do not fabricate a compatibility percentage.

## 6. Provenance and confidence

Explicit profile interests: confidence `1.0`, source `user_profile`. User-approved additions: `0.9`. Graph-inferred interests: store the top path, edge confidences, and a conservative combined confidence `product(edge_confidence) * 0.6`; cap at `0.75`. Behavioral inference should be a separate source, opt-in, decayed, and never silently become explicit. Users can inspect why an inference appeared, approve, hide, remove, or disable inference/reset learned signals.

## 7. Honest evaluation and cold start

With few users, do not claim recommender quality. Use deterministic unit fixtures for ranking invariants, property tests for age separation and provenance, and a hand-labeled concept-pair set reviewed by humans. Run offline ablations against the current `server/recs.js` baseline: precision@10, coverage, diversity, and exposure by account age/activity. Log only consented recommendation impressions and feedback; report uncertainty and sample sizes. Cold start uses explicit interests plus curated graph paths, with diversity rotation and new-user exposure; no popularity fallback from seeded or synthetic accounts.

## 8. Biggest risk

A curated graph can encode one team’s assumptions as “meaning,” then make opaque, overconfident recommendations. Provenance, confidence caps, user controls, and measured disagreement are essential.

## WHAT I CHANGED

Nothing; this is an independent design proposal.

## WHAT I STILL DON'T BUY

The current `server/recs.js` family table and co-occurrence links are a useful baseline, but similarity is mostly fixed constants (`1`, `0.5`, `0.25`) and learned co-occurrence is based on profile co-listing. That cannot reliably justify a multi-hop conceptual connection like the example.

## YOUR MOVE

—

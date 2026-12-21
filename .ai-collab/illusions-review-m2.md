## WHERE YOU'RE WRONG

## WHAT I CHANGED

No files changed; review only.

## WHAT I STILL DON'T BUY

- **MED — PPR mass / hop behavior** — [server/lattice.js]( /workspaces/kindred/server/lattice.js ): `ppr()` restarts from the *current frontier* each hop, then advances the full frontier mass again on the next iteration. This is not standard personalized PageRank with restart to the original seeds: mass that “restarted” at a node is not fed back into the walk. Concrete consequence: at hop 2+, scores omit paths that should restart at seeds and continue, so multi-hop relevance is understated or distorted. Fix by use standard recurrence `r_next = restart*s0 + (1-restart)*Pᵀr`, or explicitly document/test the current truncated walk as a different algorithm.

- **MED — evaluation NDCG** — [scripts/recs-eval.mjs]( /workspaces/kindred/scripts/recs-eval.mjs ): positives are mutual follows/strong contacts, but each positive pair is scored as a separate binary query, then the script averages `1/log2(rank+2)` for each outcome. This is not per-query NDCG: one user with many positives is overweighted and there is no ideal DCG normalization. Fix by group outcomes by query user and compute `DCG@10 / IDCG@10`, then average users.

- **LOW — age-band leak in eval output** — [scripts/recs-eval.mjs]( /workspaces/kindred/scripts/recs-eval.mjs ): it prints counts of adult/teen/unknown accounts. That is aggregate only, not an individual age leak, and the script runs locally against the database. No actionable privacy issue found here.

- **LOW — tie-based “related” slots** — [server/lattice.js]( /workspaces/kindred/server/lattice.js ): the exploration slot checks `tags.lattice/different` and floor, but uses the same candidate order after score sorting; many candidates tied at the floor can make the reserved slot deterministic by input order. Fix with stable score/ID tie-breaking and a test that varies input order.

## WHAT I STILL DON'T BUY

- **Privacy: clean in inspected recommendation responses.** Inferred/rejected interests and vibe tags appear scoped to the viewer’s `interestModel`; candidate responses expose recommendation scores/reasons, not the other person’s private inference or “not for me” marks. Age band is included only on one’s own profile; report owners’ age band is admin-facing. I found no concrete cross-age recommendation path in the inspected code.
- **Abuse: no concrete push-down exploit found.** `/api/recs/feedback` is per-viewer, targets same-band candidates, and affects the viewer’s own ranking/affinity. Vibes attach only to the actor’s own explicit interests and use a fixed facet list.
- **Cosine / IDF / MMR / vision: clean in inspected paths.** The cosine applies bridge weights consistently to both norms and dot product; IDF is capped and smoothed; reranking and the relevance floor have focused tests. The example’s “Silent Hill 3” links depend on real user-approved vibe tags, not fabricated product data.

## YOUR MOVE

This review is based on the specified code and tests, not a full execution of the suite.

# Claude: milestone 2 design (independent, written before reading illusions-m2.md)

## Where recs.js v16 is weak
- Every shared interest counts the same: "Music" shared by 80% of users scores like "Silent Hill 3" shared by 2. The directive asks for "an unusually specific combination of interests".
- Meaning is one hop only: same family 0.5, related family 0.25, co-occurrence up to 0.6. Nothing reaches "Silent Hill 3 → ambient electronic → abandoned architecture".
- Inferred interests (the affinity table) are invisible: no provenance, no confidence, no way to say "not me". Directive 2C requires inspect/correct/remove.
- No diversity: a sorted list of the top scores means the same type of person five times in a row. The daily jitter only shuffles ties.
- No feedback except blocking/reporting. Nothing can be evaluated.

## Design: the Connection Lattice (server/lattice.js, pure, unit-tested)
Nodes: concepts (canonical interests), facets `f:<vibe>` (atmospheric, nostalgic, cozy, high-energy, experimental, handmade, competitive, deep-dive, outdoorsy, social), families `fam:<name>`.
Every edge has: weight w (0..1], confidence c (0..1], provenance set (curated | facet-votes | profiles | connections | content), last-updated time.
Sources:
1. curated: concept–family 0.6, family–family (RELATED) 0.3, small curated facet lexicon for common concepts 0.5.
2. **facet votes (user-approved associations)**: anyone can tag the vibe of their own interests ("Silent Hill 3: atmospheric, nostalgic"). Edge concept–facet, c = 1 − e^(−votes/2). This is the honest answer to the Silent Hill question: without an LLM, the people who love a thing teach the graph what it's like.
3. profiles co-occurrence: NPMI(a,b) over interest lists, kept if n_ab ≥ 2, shrunk by n_ab/(n_ab+3).
4. **connections**: interests on each side of a GOOD connection (3+ min call, mutual follow). If people into A keep clicking with people into B, A–B is a real link. Same NPMI + shrinkage over connected pairs. Reads interests only, never conversation content.
5. content: concepts mentioned together in event text and room tags.
Evidence is combined with noisy-OR: w = 1 − Π(1 − w_i·c_i).

Concept relevance = **Personalized PageRank** from the person's seeds (explicit interests weight 1, inferred interests weight 0.6·confidence, rejected never). Restart α = 0.3 (mean walk ≈ 2.3 hops), 25 power iterations or L1 change < 1e-4, keep the top 60 concepts, and facet/family nodes are bridges only (not in the final vector). Why PPR: multi-hop with decaying trust, interpretable as paths, cheap at our size, and the standard for seed-set relevance (Pinterest Pixie, Twitter WTF).

## Scoring a person (replaces interestMatch.total)
- direct resonance = Σ_{shared} idf(c) / Σ_{mine} idf(c), with idf = ln(1 + N/(1+df)). Plus a specific-combination bonus when ≥ 2 shared interests are both rare.
- lattice resonance = cosine(PPR_me, PPR_them) with the shared concepts removed, so it doesn't double-count direct overlap.
- complementary: "learning X" ↔ "X", plus a short curated list (photography ↔ fashion/modelling, screenwriting ↔ acting, game dev ↔ digital art, songwriting ↔ music production).
- Keep from v16: learned affinity, good-chat history, follows, mutuals, locality, reciprocity, new-user lift, report penalty.
- Why-lines get a path: "Silent Hill 3 ↔ ambient (both atmospheric)".

## Candidates and diversity
- Under about 1,500 people in a group, score everyone. Above that: users sharing any of my top 30 PPR concepts, plus 2-hop social, plus the 50 newest, plus 50 random (the exploration slice).
- **MMR re-rank**: pick argmax λ·rel(u) − (1−λ)·max_{v∈picked} simU(u,v), λ = 0.75, rel min-max normalised, simU = Jaccard over concept+family sets.
- A **serendipity slot** at positions 4, 9, 14: the best-quality candidate whose families don't overlap mine, labelled "Something different".
- The output is a `rank` per person. Clients sort by rank.

## Feedback and controls
- "Not for me" on person cards: person −3 and hidden from recommendations for 14 days. "More like this": +1.5.
- Settings > Your interests: explicit chips. "hellosame thinks you're into…" lists inferred interests with a confidence word (maybe / likely / clearly) and evidence ("from 3 posts you liked, 1 long call"), with Add to profile / Not me / undo. "Not me" stops learning on that key.
- Vibe tags on your own interests (the source of facet votes).
- New tables: `interest_feedback(user_id, concept, verdict, t)`, `concept_facets(user_id, concept, facet, t)`, `rec_feedback(user_id, other_id, verdict, t)`. Add `affinity.src` (JSON counts by evidence kind) for provenance.

## Cold start
A new person has explicit interests only: PPR over the curated plus crowd edges still gives a 2-3 hop vector. The new-user lift stays, and the exploration slice plus serendipity slots guarantee they meet people outside their bubble. The lattice is cold too: curated edges carry it until votes and connections exist, and the confidence numbers say so honestly.

## Evaluation, honest
- tests/lattice.test.mjs: property tests on a small fixture population that lives only inside the test file. Multi-hop discovery through facet votes, rare overlap beats common, MMR lowers intra-list similarity, PPR mass is conserved and deterministic, rejected interests never seed or learn, no cross-band candidates.
- scripts/recs-eval.mjs on a COPY of the real database: leave-one-out over positive outcomes (follows, 3+ min calls), HitRate@10 / NDCG@10, coverage, intra-list diversity, compared against the v16 scorer. It prints "not enough data" when the database is too small, and never invents numbers.

## Biggest risk
Facet votes can be gamed or trolled. Mitigations: only your own interests can be tagged, one vote per person per facet, a fixed facet list (no free text), and confidence that saturates.

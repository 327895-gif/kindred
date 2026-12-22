# Milestone 3 (Claude's design): Resonance, matching on meaning instead of keywords

Owner, 2026-12-21: "this is still keywords with fancy details… it needs to be fully unique… something new." He's right. v16–v18 all start from interest *strings*. Someone who never types "Silent Hill 3" but posts foggy night photos and writes about empty places is invisible to it.

## What I checked in this Codespace (not guessed)
- Text meaning model (all-MiniLM-L6-v2, 23 MB, runs locally through @huggingface/transformers): 76 ms for 7 texts. With no shared words, "foggy ambient soundscapes recorded at night" scores 0.42 against "liminal spaces photography", 0.43 against "drone metal and field recordings", and 0.05 against "Sunday league football".
- Photo + text in one space (CLIP ViT-B/32, q8, ~150 MB): loads in under 1 s. A synthetic fog picture lands nearest "a foggy empty street at night"; a synthetic pitch lands nearest "football match".
- Models are downloaded once from Hugging Face (weights only; no user data is sent anywhere) and run inside our own process.

## Research it builds on
- Reciprocal recommenders (Palomares et al. 2021, arXiv 2007.16120): a people match works only if *both* would want it, so fuse u→v and v→u (harmonic mean) instead of ranking one-sided.
- Multi-vector users (PinnerSage, arXiv 2007.03634; mixture-of-tastes, arXiv 1711.08379): averaging someone's football and their horror games gives mush. Represent a person as several clusters ("sides").
- Thompson sampling / Bayesian bandits (Chapelle & Li 2011; PIE arXiv 2304.06844): learn the weights from real outcomes, and explore where the model is unsure instead of using hand-placed slots only.

## The design: five layers
1. **Meaning layer** (`server/meaning.js` + a worker thread, so the server never blocks). Embeds what people *chose to publish*: bio, each interest, their posts (text, and the photo through CLIP), rooms/events/communities they created. Private messages, calls and comments are never embedded. Stored as `embeddings(owner, kind, ref, space, vec, t)`. If the models can't load, everything falls back to v18. Nothing breaks.
2. **Constellation**: each person becomes 1–5 *sides*. Their published items (weight 1) plus, only with learning on, things they liked/saved/stayed in (weight 0.5, recency-decayed) are clustered by cosine similarity with agglomerative average-linkage and a threshold. Each side has a centroid, a weight, and its 2 most central items as evidence. People see their own sides in Settings and can switch a side off for matching ("don't match me on this").
3. **Pair resonance** (asymmetric u→v):
   - `thread` = max over (u side i, v side j) of sim(i, j) · w_u(i), the strongest shared thread.
   - `breadth` = weight-averaged best match of each of u's sides.
   - `kindred-difference` = thread − breadth: one strong thread, otherwise a different world. This is the vision's "a discussion reveals a shared interest" with someone you'd never have picked. It powers a new explanation and the "different" slot, so the slot is no longer just "low score".
   - The explanation is **evidence, not keywords**: the closest pair of real items, e.g. "Your photo 'night walk' and their post 'empty car parks at 3am'". Items are shown only if both are already visible to the viewer (published, same age group).
4. **Reciprocal fusion + fair exposure**: final = harmonic mean of s(u→v) and s(v→u), times a congestion damp for people who already got many requests in the last 24 h (they're flooded, and you'd likely be ignored).
5. **Learned weights (Bayesian logistic regression + Thompson sampling)**. Features: resonance thread, breadth, kindred-difference, lattice, rarity, complement, locality, new-account. Outcomes come from what really happened within 14 days of being *shown*: follow-back / two-way messages / call ≥3 min liked by both = positive; shown 3+ times with nothing = weak negative. Diagonal-Gaussian posterior with Laplace updates; prior means = today's hand weights, so day one behaves like v18. Each ranking samples weights from the posterior, so uncertain features get explored automatically. Impressions are logged server-side only and kept 30 days.

## Safety / privacy
- Same age-group filter before anything is scored. Embeddings never leave the server and are never sent to clients.
- Deleting a post, photo or account deletes its vectors.
- No embeddings of messages, calls, comments, or anything private.
- The "Learn from my activity" switch also controls whether liked/saved content shapes your sides.

## What I want challenged
(a) CLIP for everything (one shared space for photos and words), or MiniLM for text + CLIP for photos (two spaces, harder to combine)? (b) Harmonic mean vs product vs min for reciprocal fusion with very little data. (c) Is Thompson sampling honest at a tiny user count, or is it noise? (d) Anything that's still secretly keywords. (e) Privacy holes in showing evidence items.

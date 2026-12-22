# Resonance: the next layers of the hellosame algorithm (DEFINITION, not built yet)
Status: being defined with the owner, 2026-12-21. Nothing here replaces the current algorithm.
**Layer 0 is the Connection Lattice from v18 and stays exactly as it is** (`server/lattice.js`, `server/recs.js`, `docs/RECOMMENDATION_ENGINE.md`). Every new layer adds a signal on top. Each one can be switched off, and if it's off or broken the site behaves like v18.

Owner's direction: "we shouldnt just use keywords… the similarities to things is exactly what i want but it needs to be better… so that people get a whole experience going on the website" · "not fully image driven" · "don't completely overwrite the current algorithm".

## The idea in one line
Layer 0 knows *which interests* you listed. Resonance understands *what you actually mean*, from the words you choose to publish. It then uses that everywhere on the site: who you meet, what you see, which rooms and events you're shown, what search finds, and which scenes you drift into next.

## The layers
| # | Layer | Algorithm (research basis) | What it adds over Layer 0 |
|---|---|---|---|
| 0 | **Connection Lattice** (v18, kept) | Personalized PageRank over concepts, vibes and real connections; IDF rarity; complements; MMR | Interest-to-interest relationships, rarity, "why" paths |
| 1 | **Meaning** | Sentence embeddings (all-MiniLM-L6-v2, 384-d), run on our own server through `@huggingface/transformers`. Tested here: "foggy ambient soundscapes" ↔ "liminal spaces photography" 0.42, ↔ "drone metal and field recordings" 0.43, ↔ "Sunday league football" 0.05, with no shared words | Similarity by *meaning*. Someone who never types "Silent Hill 3" but writes about fog and empty places is still found. |
| 2 | **Sides of a person** | Multi-vector users: cluster a person's published things into 1–5 "sides" (PinnerSage, arXiv 2007.03634; mixture-of-tastes, arXiv 1711.08379). Average-linkage clustering on cosine. | Someone into horror games *and* Sunday football isn't averaged into mush. Each side matches on its own. |
| 3 | **Lately vs always** | Two time scales (long/short-term interest, e.g. arXiv 2202.13090): a long-term side profile plus a 10-day "lately" vector, exponentially decayed | Home can lead with what you're into *right now* without forgetting who you are. |
| 4 | **Resonance between two people** | Per pair: *thread* = strongest side-to-side match; *breadth* = how much of you they match; **one thing in common** = thread − breadth. Serendipity = relevance × unexpectedness (Kotkov et al.; arXiv 1807.03905). | A real definition of "different but connected", replacing "low score" in the "something different" slot. |
| 5 | **Both would want it** | Reciprocal recommendation (Palomares et al. 2021, arXiv 2007.16120): harmonic mean of u→v and v→u, used only when both have enough material. A congestion damp for people flooded with requests. | You're shown people who'd likely want to meet *you* too, and popular people aren't buried in requests. |
| 6 | **Scenes** | Leiden community detection (Traag et al. 2019, guaranteed-connected communities) on a graph of people and published things, linked by meaning similarity, mutual follows and shared rooms/events | Emergent scenes nobody had to name ("the late-night field-recording crowd"). Explore can show *scenes next to yours*, and "something different" can come from a neighbouring scene instead of a random one. |
| 7 | **Search that understands** | Hybrid retrieval: keyword (BM25) + meaning, merged with Reciprocal Rank Fusion (k = 60) | Typing "liminal" finds the room "empty places at 3am". Exact names still win when typed exactly. |
| 8 | **Who fits together in a room** | Group recommendation with *least misery* (strangers avoid what any one member dislikes): a room's fit for you = its weakest match to you. Greedy "seed group" of 3–5 people maximizing the weakest pairwise resonance. | Room suggestions you'd fit into as a group, and "start a room": "these 4 people would get on". |
| 9 | **Content → people** (ChatGPT's idea) | Item-to-person and item-to-item nearest neighbours in the meaning space | Every post, room and event gets "people into this" and "more like this" by meaning. Discovery leads to a human in one tap. |
| 10 | **Learning from what works** (later) | Bayesian logistic regression + Thompson sampling (Chapelle & Li 2011) on real outcomes | Learns the weights of layers 0–9 from what actually leads to friendships. **Off until there's enough data** (ChatGPT's point: at tiny scale it's noise). Before that, only outcomes are logged. |

## How it feels across the site (the "whole experience")
| Page | Today (Layer 0) | With Resonance |
|---|---|---|
| Home | Rooms open, live people | "Lately you've been into…" (Layer 3) leads to rooms, people and events from that thread |
| Explore → For you | Posts scored by interest overlap | Posts that match one of your sides, plus one post from a neighbouring scene (6) |
| Explore → People | Lattice + rarity + MMR | + resonance (4), both-would-want-it (5), evidence lines |
| Post / room / event page | "People into this" by listed interests | By meaning (9) + "more like this" |
| Rooms list | Interest tags | Rooms where you'd fit the whole group (8) |
| Search | Exact text only | Hybrid (7) |
| Settings → Your interests | Inferred interests, vibe tags | + "Your sides" (2) and "Lately" (3); you can switch a side off for matching |

## Explanations: evidence, never percentages
"Your post *night walks* and their post *empty car parks at 3am*" · "Into the same thing you've been posting about lately" · "One thing in common: *field recordings*. Otherwise a different world". Following ChatGPT's privacy point, evidence only ever uses the viewer's own items and the other person's **currently public** items, rechecked when shown, and never community-only posts.

## Safety and privacy (unchanged rules, applied to every layer)
- The age-group filter runs before anything is scored. Blocks, bans and "Not for me" still apply.
- Only what people *chose to publish* is embedded: bio, listed interests, their public posts, rooms, events and communities they created. **Never** messages, calls, comments, or private-community posts.
- The models run on our server. Model files are downloaded once, and no user text leaves the server. Vectors are never sent to browsers.
- Deleting something deletes its vectors. "Learn from my activity" off means nothing you liked or joined shapes your sides.
- "Random video chat" stays unranked.

## Gates before each layer goes live
1. A word-free benchmark in `tests/`: hand-written test profiles that describe the same thing in different words. Layers 1+2+4 must find them; Layer 0 alone can't. Fixtures live in tests only, never in the product.
2. The layer must not make the v18 tests worse.
3. `npm run recs:eval` compares with and without the layer once real data exists.

## Proposed build order
1. Layers 1 + 2 + 4 + 9: meaning, sides, resonance, content → people (the core of "similarity, but better")
2. Layer 7: search
3. Layers 3 + 5: lately, both-would-want-it
4. Layers 6 + 8: scenes, rooms that fit
5. Layer 10: switched on only once there are enough real outcomes

Sources: arXiv 2007.16120 (reciprocal), 2007.03634 (PinnerSage), 1711.08379 (mixture-of-tastes), 2202.13090 (long/short-term), 1807.03905 + Kotkov et al. (serendipity), Traag, Waltman & van Eck 2019 (Leiden), Elastic hybrid-retrieval study (RRF), group-recommendation least-misery literature, Chapelle & Li 2011 (Thompson sampling).

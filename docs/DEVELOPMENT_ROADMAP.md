# Development roadmap
Chosen by the collaboration protocol (independent audits, then argument, then one milestone at a time). Ranked by mission importance, safety and dependencies.

## Done
- **M1 Safe spontaneous encounters (v17).** Age separation on every path, random video chat (adults), teen UI, DOB prompt for older accounts, phone layout fixes.
- **M2 The Connection Lattice (v18).** Concept graph with provenance, PageRank relevance, rarity, complements, diversity re-ranking, inspect/correct inferred interests, Not for me, People tab, posts → people, offline evaluator.

## Next (proposed order; the owner decides)
1. **M3 Launch safety.** TURN server (calls work on real networks), image scanning + CSAM hash matching on uploads, rate limits on messages/follows/reports, security headers (CSP), email verification + password reset. *Why first: it blocks any public launch, and the TURN gap breaks the core feature for real users.*
2. **M4 Content → people, part 2.** Topics taken from the post itself (text + chosen tags) instead of the author's profile; the post feed diversified like People; search through the lattice ("ambient" finds Silent Hill 3 fans, labelled as related).
3. **M5 Rooms that scale + recurring connection.** SFU for rooms above ~6, scheduled community rooms, "meet again" invitations from People you've met.
4. **M6 Collections / personal library / collaborative projects** (owner's earlier vision, VISION_MAP 9–11).
5. Real-device QA (iPhone Safari, Android Chrome, two different networks) after M3.

# Architecture decisions
Format: decision, why, and who argued what. Full arguments are in `.ai-collab/shared-notes.md` and `.ai-collab/discussion-*.md`.

1. **Age separation by filtering who exists, plus a check on every write** (v17). Bootstrap only returns the viewer's own age group, and `canReach` guards every contact path. *Why:* hiding alone isn't enough, because ids leak; checks alone would miss indirect leaks such as comment lists. Both AIs agreed.
2. **Minimum age 13; teens get no 1:1 stranger video at all, not even teen-to-teen** (v17). *Why:* random 1:1 video between minors is the Omegle failure mode, and adults who lie land in the teen pool. Claude proposed it; Illusions accepted.
3. **Self-reported DOB, stated as such** (v17). Only moderators can change it. *Why:* real age verification needs a provider; pretending would be worse than being honest. Both agreed.
4. **Age safety and random chat in one milestone, age first** (v17). Illusions wanted age safety alone. Claude argued the matchmaker needs the same eligibility rules, so sequencing *inside* the milestone keeps it safe without designing eligibility twice. Illusions agreed.
5. **Random chat is not the recommender** (v17). Longest wait first among eligible people; "shares an interest" is a filter, not a score. *Why:* directive 2D.
6. **Vibe tags (user-approved associations) instead of an editorial concept graph** (v18). Illusions proposed editor-curated edges with sources. Claude: there is no editorial team, so that ships nothing. Decided against the owner's vision (one person, real and working).
7. **PageRank restart 0.45, max 3 hops** (v18). Illusions proposed 0.65 (too short to go concept→vibe→concept); Claude proposed 0.3. Compromise.
8. **In-memory lattice rebuilt from real inputs; persist only user input** (v18). Illusions proposed materialized edge tables with expiry and approval. Decided: nothing goes stale and there's no workflow to staff. Revisit past ~50k users.
9. **Inferred interests seed only your own vector, only while "Learn from my activity" is on, capped at 75% confidence** (v18). Illusions' cap was adopted.
10. **`ppr()` stays in series form** (v18). Illusions said it wasn't standard PageRank. A test proves it equals power iteration (difference 4e-19).
11. **New UI goes in `public/hs*.js`, never `public/app.js`** (generated from the prototype by `port.py`).

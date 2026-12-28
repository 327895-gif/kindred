# hellosame: illegal content risk assessment (DRAFT for the operator to complete)

UK Online Safety Act. Ofcom expects this **in writing before launch** and kept up to date. Use Ofcom's free online toolkit
(ofcom.org.uk/os-toolkit) alongside this: it walks the same four steps and gives the official risk tables.
Not legal advice. Claude filled in what the code does; **you** decide the risk levels and sign it.

Ofcom's four steps: 1. understand the kinds of illegal content → 2. assess likelihood and impact of each → 3. decide, implement and record measures → 4. report, review, update.
(Ofcom's pages count the priority kinds as 17; its guidance PDF says 18. Check the current list in the toolkit.)

## Service facts (step 1 inputs)
- User-to-user: profiles, posts with photos, comments, private messages, communities, events, **1:1 video calls, group video rooms, random video with strangers**.
- Users: adults only (18+, self-declared date of birth; under-18 sign-ups refused in production).
- Ofcom risk factors that apply: **video calling, stranger matching (random video), private messaging, image upload, livestream-like "go live", location (town level), groups**. Not present: anonymous use (accounts required), payments, ads, public search of people by exact location.
- Size: new, small. Operator: ________ (named person responsible for online safety: ________).

## Steps 2 and 3: risks and what's in place
| Harm (Ofcom priority kind) | Where it could happen on hellosame | Measures in place (code) | Your risk level (low / medium / high) |
|---|---|---|---|
| CSEA: grooming | random video, messages, rooms | adults only; email verification; trust gate for random video; "Child safety" report = severity 4, instant cooldown; reports end calls + block | ____ |
| CSEA: child sexual abuse material | uploads, calls | Cloudflare CSAM Scanning Tool (hash match, NCMEC reporting); upload nudity check refuses and never stores; on-device call check | ____ |
| Intimate image abuse / extreme pornography | uploads, calls, messages | upload check; on-device call check (blur incoming, pause own camera); no call recording; reports with evidence | ____ |
| Harassment, stalking, threats | messages, calls, comments | block; report = instant block + hang-up; rate limits; strikes; exact location never shown | ____ |
| Hate offences | posts, comments, calls | reports (hate), strikes, moderator queue | ____ |
| Fraud / scams | messages, posts, events | rate limits; reports (scam); bans stick to device + network hash | ____ |
| Encouraging or assisting suicide / self-harm | messages, posts, calls | report reason "Someone may hurt themselves" (severity 3, front of queue); emergency-number guidance in report dialog | ____ |
| Terrorism | posts, rooms | reports; moderator removal + ban | ____ |
| Sexual exploitation of adults / trafficking | messages, events | reports; strikes; bans | ____ |
| Drugs, weapons, other priority offences | posts, events | reports; removal | ____ |
| Controlling or coercive behaviour, foreign interference, animal cruelty, proceeds of crime, immigration offences | posts, messages | reports; removal (low expected relevance: confirm) | ____ |

## Governance (Ofcom expects these for every service)
- Named person accountable for online safety: ________
- How reports are handled: Moderation page, most serious first; target response time: ________ (suggest: child-safety same day).
- Appeals: users appeal strikes in Settings > Account; moderator answers. Complaints address: CONTACT_EMAIL.
- Terms say how protection works: public/legal.js (Terms, Privacy, Community guidelines).
- Records: audit log (2 years), reports, strikes, appeals.

## Step 4: review
Review this at least once a year, and **before** any big change: letting teens in, removing the trust gate, adding video uploads, adding new contact features, or after any serious incident.
Last reviewed: ________ by ________

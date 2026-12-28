# Design system (as built, read from `public/styles.css` + `public/hs.css`)

> **v22:** the current look is "dusk" in `public/dusk.css` (tokens, type and shapes there override the ones below). The meaning scale still applies.
Visual reference: `reference/kindred_full_prototype_v10.html`. Dark, warm, big readable type, display-serif headings. The owner hates bloat and notices bad formatting fast.

## Tokens (`:root` in styles.css)
`--bg #0f0f10` · `--panel #171718` · `--panel2 #202022` · `--text #f0efed` · `--muted #a5a3a0` · `--quiet #777571` · `--line #2c2b2a` · `--line2 #41403e` · `--accent #b8a0f2` (users can change it in Settings) · `--green #7ab88a` (live / available) · `--red #e46e70` (danger) · `--sidebar 256px` · `--top 66px`. Profiles set `--pa` (profile accent) and fall back to `--accent`.

## Type
Body sizes in use: 16 px (most), 15, 14 (secondary / help), 13 (meta). Headings use the display serif (`--display`). Kickers are 14 px uppercase with letter-spacing, and carry a status dot (`.hs-kicker`, red pulse when live).

## Shape
Pills 999 px (chips, tags, small buttons) · cards 18 px · panels/list rows 14 px · inputs 12 px · large dialogs 24 px.

## Components
- `.button` (+ `.primary`, `.small`, `.subtle`, `.k-danger`) and `.hs-textlink` for inline text actions.
- `.chip` / `.chip.active` for filters. `.hs-tag` (`.shared` = you have it too).
- `.hs-why` ("✦ reason") is the recommendation explanation, shown everywhere a recommendation appears.
- Cards: `.hs-person` (live), `.hs-pc` (People tab), `.room-card` (YouTube-style), `.hs-ecard` (events), masonry post cards.
- Dialogs: `.hs-ov > .hs-studio` (Go live, Talk to someone, lobby), `.hs-ob-wrap > .hs-ob` (onboarding, DOB prompt), `#hsAfter` (after-meet).
- Empty states: `.hs-empty` (one bold line + one sentence, no illustration).

## Rules
- One primary action per area. Explanations are one line. No gradients, glass or nested cards on new work (the only gradients left are the profile banner option and the legacy hero, which has been removed from Home).
- Motion: only the live pulse and the random-chat "looking" pulse, both turned off by `prefers-reduced-motion`.
- Phones: nothing may overflow at 390 px. Chip bars wrap (`.hs-wrapbar`). Icon-only controls need `aria-label`.

## The meaning scale (v19 design pass, 2026-12-22)
Owner: "Design this well for the meanings it holds, like important text would be bigger… even… wether if a video screen is big or small, or medium". Agreed independently by Claude and ChatGPT (`.ai-collab/illusions-design.md`).
**Rule: size, contrast and position follow meaning, never decoration.** On every screen, decide what matters most in the vision (a real person > why you'd connect > the thing itself > what to do > context > chrome) and give it the most space.

| Tier | Meaning | Type | Video / image | Examples |
|---|---|---|---|---|
| 1 | **A person, now** | name 40 px on a profile and in a call | 1:1 call: the other person's video gets ≥ 75% of the width (chat closed) / ≥ 65% (chat open); self-view ~18%. Rooms: whoever is speaking gets the biggest tile. Live cards on Home: 300–380 px wide | call stage, live cards, profile header |
| 2 | **Why you'd connect** | 16 px, near-white, accent mark | — | "You both like Jazz", "Their post … ↔ your …", the icebreaker at the start of a call |
| 3 | **The thing itself** | card titles 20 px, page titles 32 px (a page is a container; a person outranks it) | post images at full card width; covers 16:9 | posts, rooms, events |
| 4 | **What to do** | 15–16 px buttons; ONE primary per area | — | Meet now / Talk to someone / Join |
| 5 | **Context** | 13–14 px, muted | avatars 40 px in lists | time, place, counts, host |
| 6 | **Chrome** | 14 px, quiet | — | nav, filters (collapsed until used) |

Popularity numbers (likes, followers) are tier 5 and hidden at zero: hellosame is not a popularity contest.

# Design system (as built, read from `public/styles.css` + `public/hs.css`)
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

# hellosame safety design (v20, 2026-12-22)

Goal: strangers can meet face to face, and abuse does not pay. Owner: "some of those omegle websites spend so much money on it just for it not to work". This doc says why they failed and what we do instead.

## What failed elsewhere (sources at the end)
- **Omegle** (shut 8 Nov 2023): anonymous, no account, instant stranger video. The founder said it had "a great deal of moderation", including AI, and still could not keep up; it closed as part of settling a $22M lawsuit. Lesson: moderation bolted onto an anonymous design loses.
- **Chatroulette** (Hive AI on streams, 2020): vendor says 1.5M unsafe streams closed a month, flagged in under 1s. The founder admitted people evade it "between the sampling times" and by clearing cookies or changing IPs. Lesson: server sampling has gaps and costs money per stream; bans are cheap to dodge without identity.
- **Azar**: pauses video when automated tools detect a violation, then prompts the user to report; AI plus human review. Lesson: act on the device, at once, then let people report with context.

## The hellosame approach: make abuse not pay
1. **No anonymous strangers.** Every call is between accounts. Random video needs **trust** (below). Bans stick to the account, a device token and a hashed network address, so a new account doesn't simply reset it.
2. **Adults only at launch** (`ADULTS_ONLY=1`, default on in production). The teen code and age separation stay and stay tested; teens open only after stronger age assurance, a UK Online Safety Act children's risk assessment and real moderation capacity.
3. **Your camera is checked on your own device, several times a second when it can (every 0.4 to 2 s, adapting to the device), for free.** A small open nudity model (NSFWJS, MIT, self-hosted) runs in the browser on both video streams:
   - **Incoming** (what you see): a flagged frame is blurred for you instantly, and you're offered Leave / Report. You never have to see it.
   - **Outgoing** (your own camera): a flagged frame pauses your video before the other person sees more, with a clear message. The server only learns "flag", never the picture. Repeated flags mean a cooldown from random chat, then review.
   - No gap "between samples" that matters: the start is covered by the **start blurred** rule: random calls open blurred until the first check says the picture is fine (at least 1.5 s).
   - Nothing is recorded or uploaded unless *you* report; then the reported person's last frame (already on your screen) and the last chat lines go with the report as evidence.
4. **Report = instant safety for the reporter**: the call ends, the person is blocked for you, and you are never matched again. Evidence goes to the queue.
5. **Graduated, explained enforcement** (strikes): warning, then a 24h random-chat cooldown, then 7 days, then a ban, with a fast lane straight to a ban for child-safety, sexual or credible-threat reports confirmed by a moderator. Each action tells the person what and why, and they can appeal once.
6. **Moderator console that works for one person**: the queue is sorted by severity and evidence, not age. One screen shows the report, evidence, the person's history and strikes, and one-click actions. Every action goes in an audit log.
7. **Uploaded images** (server/imagecheck.js): before anything is stored, every photo, avatar, banner and room cover is (a) **re-encoded**, which removes all metadata, including the GPS position phone photos carry, and (b) **checked on our own server** by an open model (AdamCodd/vit-base-nsfw-detector, Apache-2.0, ViT, run by transformers.js; never sent anywhere). Score ≥ 0.85: refused and **not stored** (we never keep possibly-illegal images); 3 refusals in a day → automatic report. Score 0.5 to 0.85: posted, and a moderator is asked to look. If the checker can't run, production refuses uploads rather than letting them through. **Video uploads are off in production** (no way to check them or strip their location data without ffmpeg) until that's built. Known child-abuse imagery: **Cloudflare CSAM Scanning Tool** (free, fuzzy hashes against NCMEC lists, Cloudflare reports matches to NCMEC), switched on in the Cloudflare dashboard for the domain.
8. **Rate limits on everything social**: messages, follows, reports, rooms, events, posts, random matches, logins, password resets.
9. **Accounts**: email verification before anyone can call or message strangers; password reset by email. Cloudflare Turnstile (free, privacy-friendly) on sign-up and login when configured.
10. **Calls connect everywhere**: Cloudflare Realtime TURN (1,000 GB a month free, then $0.05/GB). Short-lived credentials minted by our server; the TURN key never reaches a browser.
11. **Security headers**: Content-Security-Policy, frame-ancestors none, no referrer leaks, secure cookies; HTTPS + HSTS via Cloudflare.

## How long things are kept (server/index.js purgeOld, runs every 6 hours)
| What | Kept for |
|---|---|
| Report evidence (screen still + call chat) | 90 days after the report is closed (appeal window); child-safety reports 1 year |
| Camera-check flags, refused-upload counts | 30 days |
| Device / network hashes | 1 year after last seen |
| Network (IP) bans | 30 days; device bans stay |
| Moderator audit log | 2 years |
| Password-reset / verify links | until they expire (1 h / 48 h) |
| Rate-limit counters | memory only, at most a day |
| Backups | 14 days |

## Trust (who may do what)
| Level | How you get it | Unlocks |
|---|---|---|
| new | signed up | browse, post, follow, join public rooms |
| verified | email verified | messages, meet people you chose, go live |
| trusted | verified + profile photo + account 24h old + no active strikes | random video with strangers |
A cooldown or ban removes random video first.

## What we never do
Never read private messages or calls to profile anyone. Never record calls. Never send camera frames to a server unless the viewer reports. Never show anyone's exact location.

## Legal (UK; not legal advice: have a person check)
Ofcom illegal-content codes for user-to-user services are in force since 17 Mar 2025 and apply to services of every size, including individuals. Needed before opening to the public: a written illegal-content risk assessment (Ofcom risk profiles and its list of priority illegal content; draft in docs/RISK_ASSESSMENT.md), a named person responsible, a working report and complaint process (built), and terms that say how it works (drafted).

## Open questions (honest list)
- **Thresholds are guesses.** NSFWJS (calls) and the ViT upload model have *self-reported* accuracy (~90% and ~96%), measured on their own test sets, not on webcam video or our users. Track false alarms ("Show anyway" taps, appeals of automatic flags) and refused-upload complaints, then tune `IMAGE_REJECT` / `IMAGE_REVIEW` and the guard thresholds in public/guard.js.
- **Age is self-reported.** Adults-only relies on the date of birth people give plus reports. Stronger age assurance is needed before teens are ever allowed in, and Ofcom expects "highly effective" age checks for some features.
- **The on-device check can be bypassed** by someone who modifies their own browser. It protects honest users from accidents and protects *viewers* (their own device blurs what arrives). Reports, strikes, device bans and moderators are the backstop.
- **One moderator** (the owner) at launch: invite-only growth until the report volume is known.
- **Legal review** of Terms / Privacy and the Ofcom risk assessment is still needed.

## Sources
- Omegle: https://www.npr.org/2023/11/09/1211807851/omegle-shut-down-leif-k-brooks , https://www.nbcnews.com/tech/social-media/omegle-shut-down-did-why-leif-k-brooks-shutdown-alternatives-rcna124393
- Chatroulette + Hive: https://www.techdirt.com/articles/20210224/15064246314/content-moderation-case-study-chatroulette-leverages-new-ai-to-combat-unwanted-nudity-2020.shtml , https://www.inverse.com/input/culture/chatroulette-swears-it-solved-its-unwanted-pervert-problem
- Azar: https://techcrunch.com/2024/10/19/matchs-random-video-chat-app-azar-could-be-the-next-chatroulette-for-better-or-for-worse
- Cloudflare CSAM tool: https://developers.cloudflare.com/cache/reference/csam-scanning/ , https://blog.cloudflare.com/a-simpler-path-to-a-safer-internet-an-update-to-our-csam-scanning-tool/
- Cloudflare TURN: https://developers.cloudflare.com/realtime/turn/generate-credentials/ , https://developers.cloudflare.com/realtime/turn/faq/
- NSFWJS: https://github.com/infinitered/nsfwjs
- Ofcom: https://www.ofcom.org.uk/online-safety/illegal-and-harmful-content/illegal-content-duties-under-the-online-safety-act

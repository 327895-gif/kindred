# hellosame — vision map (every part of the owner's vision, and where it stands)

Name: **hellosame** (lowercase). Philosophy: discovery that leads somewhere meaningful. A video introduces an artist, a photo starts a discussion, a discussion reveals a shared interest, and that becomes a friendship, collaboration, community or real-world experience. Not followers/popularity/endless scroll. Not niche. An independent corner of the internet with its own culture; expressive, image-driven, room for every aesthetic.

Status: DONE = built and tested. PART = exists but thin. TODO = not built.

| # | Vision | Status | What is missing |
|---|---|---|---|
| 1 | Home = people available to meet; 1:1 video default | DONE (v12) | Studio, dock + queue, call v2, Next, chat all built and tested in Chromium. Still needs TURN + mobile testing (CP10) |
| 2 | Larger group rooms, capacity set by host | DONE (v12) | Themed rooms, rules, unlisted + invite link, lobby, host lock/mute-request/remove/end, room chat. SFU needed past ~8 people (CP10) |
| 3 | Explore: photos, video, writing, music, artwork, external sites, discussions, projects in ONE flexible feed | PART | Masonry feed + inline composer (text/photo/video/link) DONE (v12). Still: audio, multi-attachment, real link previews, reactions (CP3) |
| 4 | Universal comments, replies, reactions, sharing | PART | Reactions; reply depth; edit/delete comments |
| 5 | Recommendations quietly learn from voluntary activity | DONE (v16+v18) | Connection Lattice (server/lattice.js): PageRank over concepts + vibe tags + good connections, rarity weighting, provenance + confidence; people can see/correct inferred interests. Quality NOT yet measurable: needs 30+ real connections (npm run recs:eval) |
| 6 | Never trap people in what they already like; keep introducing unfamiliar corners | PART (v17+v18) | People: MMR diversity + "related through" and "something different" slots; random video chat. Still TODO for the Explore feed and communities |
| 7 | Communities: gather, publish, converse, collaborate, own social environment | PART | Real channels (currently one), roles/mods, rules, banner/theme, community events (CP6) |
| 8 | Events: online, real-world, meetups, exhibitions via people/communities | PART | Community-hosted events, cover image, calendar export, email reminders (CP8) |
| 9 | Shared collections (photos, video, music, sites, articles, art), collaborative | TODO | New feature (CP4) |
| 10 | Personal library: saved discoveries, discussions, people, communities | PART | Saved is posts only; needs folders + people/communities/discussions (CP5) |
| 11 | Collaborative projects: people looking to create something together | TODO | New feature (CP5) |
| 12 | Richer profiles: interests, creations, discoveries, not a tag list | PART | Avatar, banner (image/gradient/colour), accent DONE (v12). Still: creations showcase, collections, "now exploring" |
| 13 | Every section is a real destination with its own interface | PART | Type scale + Home/Explore/profile/rooms DONE (v12). Still: communities, events, messages, settings in the new style |
| 14 | Visual identity: distinctive, expressive, image-driven, many aesthetics | PART | Profile + room theming DONE (v12). Still: community theming |
| 18 | Find people nearby (town/city/country) | DONE (v14) | Events are not filtered by place yet (their location is free text) |
| 15 | User control: profile, connected accounts, recommendations, privacy, shared info | PART | Connected accounts (YouTube/Spotify), manage inferred interests, working privacy radios (CP9) |
| 16 | Internet feels interconnected: pull in things from other sites | TODO | Link embeds, connected accounts, import (CP3/CP9) |
| 17 | Safe enough for the public | TODO | Moderation dashboard, email verify/reset, age safeguards, TURN/SFU, backups, rate limits, lawyer-reviewed legal (CP10) |

## Checkpoint roadmap (each is a git branch `feature/...`, merged to main and tagged `cp-*` when tests pass)
- CP1 `feature/live-studio` (server) + `feature/design-pass` (client): DONE in v12, see CHECKPOINT.md
- CP2 `feature/design-pass`: type scale + profile v2 appearance DONE; creations/now exploring and remaining pages still to do
- CP3 `feature/explore-v2`: audio, multi-attachment posts, link previews, reactions
- CP4 `feature/collections`: shared collaborative collections
- CP5 `feature/library-projects`: personal library + collaborative projects
- CP6 `feature/communities-v2`: channels, roles, rules, theming, community events
- CP7 `feature/discovery-v2`: interest graph, exploration quota, explain-on-demand
- CP8 `feature/events-v2`
- CP9 `feature/connected-accounts`
- CP10 `feature/launch-hardening`

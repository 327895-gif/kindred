# Kindred — CHECKPOINT (read this first in any new chat)

## How to resume
Say: "Read reference/kindred_v10_handoff.md and docs/CHECKPOINT.md, run `ls -R public server`, then continue from NEXT."
Never assume a file exists. Never claim a feature works until it has been tested in a real browser.

## Source of truth
- Product rules: reference/kindred_v10_handoff.md
- UI + features: reference/kindred_full_prototype_v10.html. The app is a FAITHFUL PORT of it. Do not redesign or remove features.
- Example interests in the prototype (urban exploration, weirdcore, etc.) are the owner's examples only. Kindred is not niche.

## Layout
- port.py: regenerates index.html, public/styles.css, public/app.js from the reference file and applies 2 patches (search KINDRED-PATCH). Re-run if the reference changes.
- public/live.js: real presence + 1:1 WebRTC. Defines window.liveGrid / window.liveButton used by the patched homePage().
- server/index.js: WebSocket signaling (port 3001). Proxied by vite.config.js at /ws.
- old-starter/: my earlier React attempt. Abandoned. Ignore.
- Run: npm run dev (starts server + Vite). Port 5173.

## Rules the owner set (do not break)
- No fake people on Home. Home lists ONLY users who pressed "Go live" with camera/mic allowed.
- Meet sends a real request; call starts only after the other person accepts. Exactly 2 participants. No viewer counts.
- Do not invent sample people/names. Do not strip prototype features.

## Status
- [x] Phase A: faithful port + live presence + 1:1 video (server logic tested with simulated clients; all prototype routes render in a simulated DOM)
- [ ] NOT yet tested by Claude in a real browser: camera permission, actual WebRTC connection, mobile layout
- [ ] Phase B: real accounts + database. Until then the prototype's seeded sample content (Explore posts, community members, Messages contacts, person profile pages) is still FICTIONAL demo data from the prototype. Replace with real user-generated data.
- [ ] Phase C: group rooms with real video (host-set capacity, participants/capacity display)
- [ ] Phase D: TURN server, block/report/moderation enforced server-side
- [ ] Phase E: NEW vs v10: Collections, Library, Collaborative projects; discovery that expands beyond known interests

## NEXT
Test Phase A with two browsers. Then decide Phase B (auth + database provider).

## Known issues / notes
- Display name/bio/interests shown to others come from Profile (default prototype name is "Alex"). Edit under Profile.
- STUN only. Some networks need TURN for calls to connect.

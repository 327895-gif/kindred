# Kindred — Prototype v10 handoff

## Product direction

Kindred is a social discovery website. Its purpose is to turn what people enjoy, make, discuss, and explore into opportunities to find people and communities they would genuinely like to meet. It is not an audience-first streaming site, a video-only site, or a generic AI dashboard.

## Non-negotiable product rules

### Home: meet people
- Home is the primary people-discovery page.
- The default discovery experience is one-to-one.
- A one-to-one conversation has exactly two participants maximum: the two people in the conversation.
- Do not display viewer counts. Do not conflate total users online, people available to meet, participants in a room, or viewers.
- People are shown as browseable visual previews, closer to a YouTube-style discovery grid than a streamer's broadcast page.
- The main filters live in the top row or in a panel opened when requested; do not permanently crowd the page with a large settings sidebar.
- Small and large group rooms are separate from one-to-one discovery and appear only after users deliberately choose a group-room filter.
- Group-room hosts set their own maximum participant capacity. Display actual occupancy as participants/capacity. Never show viewers as participants.

### Explore: one mixed publishing feed
- Explore is a unified feed. Text, photos, videos, links, and combinations of them appear together in the same stream.
- Do not create separate pages or tabs for Video, Photo, and Text.
- A post can contain a title, text, optional media, and an optional link. The composer can be expanded later for richer attachment types.
- Every post has universal interaction tools: likes, comments, threaded replies, save, and share.
- Explore is for browsing what people post. It is not a one-to-one chat or people-matching page.
- User interactions with Explore content can contribute to interest learning. The prototype uses a simple local heuristic; it is not a production AI recommendation model.
- The recommendation system should learn from meaningful activity (opening and spending time with posts, likes, saves, comments, replies, following, and community participation) while not treating a single view or comment as proof of a belief or identity.
- Example interests (games, music, cooking, astronomy, fashion, programming, gardening, art, photography, film, etc.) are examples only. Never restrict Kindred to a few reference interests such as Silent Hill or urban exploration.
- The intelligence should work quietly behind the interface. Do not clutter Explore with explanations, staged algorithm diagrams, forced interest journeys, or promotional AI copy. Explain a recommendation only when it is relevant and useful.

### Communities
- Communities are not group video rooms. Keep those concepts and data separate.
- Each community has its own detail page.
- Joining a community leads to that detail page and adds it to the user's community list.
- Community detail includes Posts, Chat, Members, and About sections.
- Chat contains believable sample messages in this prototype, and the local composer can add messages.

### Events
- Events have a directory and an individual detail page.
- Event detail has Details, Discussion, and Attendees sections.
- Users can RSVP; event discussion accepts local demo messages.
- Event creation should lead to the newly created event's detail page.

### Messages and profiles
- Messages has an inbox and individual conversations with seeded demo messages.
- Starting a message from a person's profile should add that person to the inbox.
- Person profiles have Posts, Interests, and Communities tabs. Users can follow and request a conversation.
- Home's Meet action requests a conversation; Explore posts do not become direct chat cards.

### Settings and policies
- Settings must have individual destinations for Account, Privacy and visibility, Discovery, Connected accounts, Notifications, Appearance, Blocked accounts, and Safety.
- Appearance offers a real accent-color picker. Avoid gimmicky preset names. The design remains coherent while the user changes the accent.
- Terms of Service, Privacy Policy, and Community Guidelines are separate, reachable pages.
- Legal content in this prototype is explicitly marked as a draft and is not legal advice or launch-ready legal text.
- Safety, reporting, blocking, privacy controls, consent, and age-appropriate safeguards need real backend enforcement and operational moderation before a public launch.

## Visual direction

- Use the supplied YouTube screenshot as a layout reference for hierarchy: fixed top bar/search, left navigation, a concise top filter row, and a broad content area.
- Do not copy YouTube wholesale. Kindred's primary content is people available to meet; Explore contains a mixed community publishing feed.
- Keep the interface spacious and browseable. Give images and content room. Avoid excessive boxes, pill controls, stacked settings cards, tiny uppercase labels, heavy gradients, and constant glow.
- Neon accents are welcome when purposeful and restrained; the user can choose the accent color.
- Use one coherent SVG icon set. Do not use random Unicode glyphs, emoji-like symbols, or placeholder character icons.
- Do not write explanatory slogans into every component. Use concise, natural labels and contextual help only where needed.
- The overall character should feel like a distinctive independent internet community, not a SaaS dashboard or AI chat product.

## Pages included in this prototype

- Home / people discovery
- Explore / mixed posts
- Post detail with comments and replies
- Create post
- Communities directory
- Community detail: Posts, Chat, Members, About
- Create community
- Events directory
- Event detail: Details, Discussion, Attendees
- Create event
- Messages inbox and conversation threads
- Profile and edit profile
- Person detail: Posts, Interests, Communities
- Saved posts
- Room directory modes via Home filters
- Room detail and simulated call view
- Create room with host-set participant capacity
- Search results across people, posts, communities, and events
- Notifications
- Settings: Account, Privacy, Discovery, Connected accounts, Notifications, Appearance, Blocked accounts, Safety
- Safety center and report form
- About Kindred
- Terms of Service draft
- Privacy Policy draft
- Community Guidelines

## Prototype behavior and limits

This is a self-contained front-end HTML prototype. It includes embedded sample images and fictional profiles, posts, events, communities, and conversations. Navigation and many interactions work locally: browsing, filters, follows, conversation requests, post creation, likes, comments, replies, saves, community join/chat, event RSVP/discussion, room creation/capacity selection, and settings controls.

It does **not** include real authentication, a server or database, multi-user synchronization, actual WebRTC video/audio, camera or microphone access, real notifications, real account integrations, live moderation, or server-side data retention/deletion. Local demo state is not a production data model. Legal pages are draft copy only.

## How to use with the existing Claude project

Treat this prototype as a visual and interaction reference, not as a reason to replace the existing codebase. First inspect the project's current framework, files, markers, and implemented components. Preserve completed work. Implement or reconcile one route/component at a time, starting with Home people discovery and the unified Explore feed, then community/event detail flows, messages, profile, settings, and legal pages. Verify each interaction before moving on. Do not invent framework APIs or claim live functionality until it is implemented and tested.

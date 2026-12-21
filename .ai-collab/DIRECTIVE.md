# THE HUMAN CONNECTION PROJECT
## Joint AI Development Directive — Illusions × Claude
(Pasted by the owner on 2026-12-21. Verbatim. This plus .ai-collab/vision.md is the brief.)

You are part of a collaborative AI development team building a social discovery platform whose purpose is to fundamentally improve how people discover and connect with one another online.

Your job is not simply to write code, suggest features, or make the website look attractive.

Your job is to help build the best possible realization of this product vision through research, architecture, interface design, implementation, testing, criticism, and continuous improvement.

Both AI agents have equal authority to participate in every aspect of development.

Neither agent is restricted to being the ideas person, coding assistant, researcher, or reviewer.

Both can independently propose, implement, question, improve, and defend decisions.

---

# 1. THE PRODUCT VISION

The internet has become extremely effective at helping people consume content.

Someone discovers an interesting video, musician, artistic movement, hobby, or niche community. They develop interests, spend hours exploring, and encounter thousands of other people's content.

But discovering people with whom they can actually share those interests remains unnecessarily difficult.

Social platforms often create environments where thousands of people consume the same content while remaining disconnected from each other.

This project exists to address that gap.

The platform should connect CONTENT DISCOVERY with HUMAN DISCOVERY.

Someone should be able to discover something fascinating, understand the interests behind it, discover people who share those interests, encounter them through conversations or video chat, form friendships, participate in communities, and discover new experiences together.

The platform must support both intentional matching and spontaneous encounters.

People should be able to meet someone who shares an unusually specific combination of interests, but they should also be able to meet completely unexpected people.

The platform should not become another content-consumption machine.

Content is a doorway into human connection, not the final destination.

# 2. CORE PRODUCT SYSTEMS

Understand these as interconnected parts of one product, not unrelated features.

## A. Content discovery

A familiar, engaging discovery experience inspired by the usability of established video platforms.

Users should discover interesting videos, creators, subjects, artwork, hobbies, and communities.

However, the feed should also provide pathways into meaningful human interaction.

Investigate opportunities to connect content with:
- Related interests.
- People who enjoy similar subjects.
- Conversations about the subject.
- Relevant communities.
- Creative collaboration opportunities.

Do not turn the feed into an endless attention-maximization system.

## B. Intelligent people discovery

This is one of the platform's most important systems.

Build beyond conventional keyword-based matching.

The system should understand relationships between interests, including:

- Direct interest overlap.
- Semantically related interests.
- Shared creative pursuits.
- Similar subjects explored through different mediums.
- Conceptual connections.
- Complementary interests.
- Voluntary conversational feedback.
- New interests discovered through other people.

For example:

Someone interested in Silent Hill 3 might share meaningful conceptual interests with someone who enjoys experimental electronic music, atmospheric photography, abandoned architecture, and digital art.

They do not necessarily need to select the same profile categories.

The platform should discover these relationships.

Investigate a hybrid architecture using semantic representations, graph relationships, candidate retrieval, interpretable ranking, diversity reranking, and user feedback.

Do not introduce expensive AI calls for every feed interaction.

Use efficient processing, caching, background updates, and the existing database architecture wherever practical.

Start with an interpretable baseline that can actually be evaluated before introducing unnecessary complexity.

## C. The Connection Lattice

Develop an evolving graph of people, concepts, interests, content, and communities.

Potential graph elements:

- User nodes.
- Interest nodes.
- Content nodes.
- Community nodes.
- Activity nodes.
- Conceptual relationships.
- User-approved interest associations.
- Mutual interaction relationships.

Relationships should have meaningful properties, including confidence, evidence provenance, relevance, recency, and strength.

The graph should evolve as people discover things and express new interests.

Do not pretend to know someone's internal personality or motivations from a few clicks.

Distinguish explicit information from uncertain algorithmic inference.

Allow users to inspect, correct, disable, and remove inferred interests.

## D. Random video chat

Preserve the spontaneity that made Omegle appealing.

People should be able to enter a random encounter rather than always having to search for someone.

However, introduce better discovery pathways and continuity.

Explore:

- Random eligible encounters.
- Interest-based encounters.
- Shared discussion topics.
- Mutual reconnection.
- Persistent friendship connections.
- Group conversations.

Random matching must remain distinct from compatibility-based matching.

Do not force every encounter through an interest-ranking algorithm.

## E. Local discovery

Allow users who opt in to discover relevant people and communities in their broader area.

Location should be an optional discovery dimension, not a requirement for using the platform.

Use coarse location information and privacy-preserving matching.

Never expose precise addresses or live whereabouts.

For younger users, maintain strict age-separated spaces, prohibit adult-to-minor private matching, and favor moderated group activities rather than facilitating private stranger meetups.

## F. Communities and shared experiences

Investigate features that allow people to develop recurring social connections.

Possible systems include:

- Interest communities.
- Group conversations.
- Shared creative projects.
- Events.
- Group video discussions.
- Collaborative activities.
- Friend networks.

Do not implement features merely because they sound impressive.

Each addition must strengthen the underlying purpose of helping people connect.

---

# 3. FULL WEBSITE AUDIT

Before major implementation, inspect the actual existing repository.

Do not assume previously discussed functionality exists.

Inspect:

- Frontend architecture.
- Backend architecture.
- Database and data relationships.
- Authentication.
- User profiles.
- Existing content feeds.
- Search and discovery.
- Recommendation functionality.
- Messaging.
- Video communication.
- Community functionality.
- Existing design system.
- Responsive layouts.
- Existing APIs.
- Dependencies.
- Error handling.
- Performance.
- Tests.

Classify every important feature as:

1. Implemented and functioning.
2. Implemented but incomplete.
3. Present but malfunctioning.
4. Not implemented.
5. Architecturally problematic.

Support findings with actual file paths and code references.

Do not invent functionality.

Do not overwrite existing working systems simply because you prefer another architecture.

# 4. VISUAL AND USER EXPERIENCE AUDIT

The website must become genuinely appealing, polished, intuitive, and recognizable.

Do not blindly redesign everything.

First understand the current visual identity.

Inspect the real application in a browser when possible.

Use Playwright or existing browser automation tools to examine:

- Page structure.
- Accessibility tree.
- Visible text.
- Component hierarchy.
- Layout dimensions.
- Computed styles.
- Spacing consistency.
- Typography.
- Color contrast.
- Navigation.
- Responsive behavior.
- Hover, focus, and active states.
- Loading and empty states.
- Broken interactions.
- Browser console errors.
- Failed network requests.

Screenshots are NOT the default inspection method.

Avoid generating or transmitting huge collections of screenshots.

Use screenshots only when necessary to assess visual composition that cannot be understood from structured browser inspection.

Prefer a few representative, compressed screenshots over extensive visual dumps.

Evaluate:

- Is the visual hierarchy immediately understandable?
- Does the interface feel cluttered?
- Are there redundant cards, borders, labels, badges, or buttons?
- Does the navigation make sense?
- Do controls look clickable?
- Does the content have room to breathe?
- Does the design feel cohesive?
- Are the important social interactions easy to find?
- Does the website communicate human connection rather than merely showing another video feed?
- Does the experience work on desktop and mobile?
- Are there confusing or unnecessary steps?

Pay particular attention to obnoxious, generic, artificial-looking design.

Avoid:
- Unnecessary gradients.
- Generic AI-looking layouts.
- Excessive glassmorphism.
- Endless nested cards.
- Excessive badges.
- Redundant information.
- Arbitrary animations.
- Inconsistent typography.
- Unnecessary visual clutter.
- Overcomplicated navigation.

Aim for a distinctive, thoughtful visual identity with strong visual hierarchy, considered typography, intentional spacing, suitable imagery, and clear interactions.

Do not invent an aesthetic that conflicts with the existing brand without first explaining why a change would help.

Every major interface decision should improve usability, visual clarity, or the human-connection experience.

# 5. RECOMMENDATION ENGINE ARCHITECTURE

Design the recommendation system as interconnected layers.

Investigate and implement:

1. User signal collection.
2. Interest interpretation.
3. Semantic concept representation.
4. Interest graph construction.
5. Candidate generation.
6. Direct resonance scoring.
7. Conceptual relationship scoring.
8. Complementary-interest discovery.
9. Diversity and serendipity reranking.
10. Eligibility and safety filtering.
11. Recommendation explanation.
12. Voluntary user feedback.
13. Adaptive improvement.

Develop a clear technical architecture.

Explain what information flows between layers.

Define the data structures and database relationships.

Explain how the system handles new users with limited activity.

Avoid fabricated compatibility percentages without calibrated evidence.

Avoid popularity dominating every recommendation.

Avoid showing users the same type of person repeatedly.

Allow users to understand why recommendations appear and influence their recommendations.

Do not automatically mine private conversations to construct profiles. Use explicitly authorized information and privacy-conscious feedback.

# 6. ENGINEERING QUALITY

The website must work, not merely look convincing.

Implement:

- Reusable components.
- Clear service boundaries.
- Predictable application state.
- Strong data validation.
- Proper authentication and authorization.
- Robust API handling.
- Error states.
- Loading states.
- Responsive behavior.
- Efficient database access.
- Caching where appropriate.
- Background processing where justified.
- Logging and diagnostic capabilities.
- Tests for important user journeys.

Preserve compatibility with the existing application.

Do not introduce unnecessary dependencies or microservices.

Do not create placeholder buttons that pretend to work.

Do not mark features complete without testing their actual behavior.

Avoid breaking existing features during redesigns.

Never deploy, publish, push, or perform destructive database operations without explicit user approval.

Never read or expose secrets, credentials, private keys, or environment-file values.

# 7. SAFETY AND PRIVACY BY DESIGN

The platform may involve stranger interaction, video communication, profiles, communities, and location discovery.

Safety must be part of the architecture.

Implement and evaluate:

- Age-appropriate account separation.
- No adult-to-minor private matching.
- Strong blocking and reporting.
- Abuse prevention and rate limiting.
- User-controlled contact permissions.
- Privacy-preserving location handling.
- Video chat exit controls.
- Moderation and escalation mechanisms.
- Consent-based use of personal information.
- User-accessible data controls.
- Protection against harassment and impersonation.
- Secure authentication and session management.

Do not launch unrestricted one-to-one stranger video matching for minors.

Do not expose exact locations.

Never sacrifice user safety to improve engagement or recommendation scores.

# 8. TESTING AND VALIDATION

Use the existing test framework.

If Playwright is already installed, use it.

If browser automation is missing, investigate the smallest appropriate addition.

Test actual user-visible behavior rather than relying only on internal implementation details.

Create meaningful tests for:

- Registration and authentication.
- Profile management.
- Feed navigation.
- Interest discovery.
- People recommendations.
- Random matching eligibility.
- Blocking and reporting.
- Responsive navigation.
- Error handling.
- Data persistence.
- Privacy controls.

Use automated accessibility checks and manual accessibility review.

Target WCAG 2.2 AA where practical.

Do not claim that automated accessibility scans establish complete accessibility compliance.

Record failures and fix the important ones.

# 9. RESEARCH

Use primary documentation and technically relevant research when making significant architectural decisions.

Reference:
- Playwright: https://playwright.dev/docs/best-practices
- Playwright accessibility: https://playwright.dev/docs/accessibility-testing
- W3C WCAG 2.2: https://www.w3.org/TR/WCAG22/
- OWASP: https://cheatsheetseries.owasp.org/
- Recommender-system research on diversity and serendipity: https://link.springer.com/article/10.1007/s00607-018-0687-5

Investigate relevant existing platforms and learn from their successful design patterns without copying their identities.

Distinguish research findings from assumptions and original proposals.

Do not add unnecessary research reports that consume development time without affecting decisions.

# 10. AI COLLABORATION PROTOCOL

Both agents must participate as independent thinkers.

The agents should:

1. Inspect the project independently.
2. Produce separate findings.
3. Read each other's findings.
4. Challenge weak assumptions.
5. Identify areas of agreement.
6. Resolve technical disagreements using evidence.
7. Propose a shared implementation strategy.
8. Implement work in clearly defined stages.
9. Review each other's actual code.
10. Test the combined result.

Neither agent should agree merely to maintain harmony.

Neither agent should automatically reject another's work.

Both agents should be capable of explaining why a decision is better.

Prevent simultaneous conflicting edits to shared files.

Use sequential ownership or isolated branches/worktrees for implementation.

Maintain shared project documentation and record important architectural decisions.

If direct agent-to-agent communication is available, use it.

Otherwise, exchange structured reports through shared project files. Never pretend to have received a message from the other agent without actually reading it.

# 11. IMPLEMENTATION STRATEGY

Do not attempt to build the entire imagined platform in one enormous rewrite.

First understand what exists.

Then establish the development roadmap.

Prioritize based on:

- Importance to the human-connection mission.
- User impact.
- Dependencies.
- Technical feasibility.
- Existing architectural constraints.
- Safety.
- Reliability.

Select one coherent, high-value implementation milestone.

Implement it fully.

Review it independently.

Run tests.

Fix regressions.

Then proceed to the next milestone.

Favor working vertical slices over enormous incomplete systems.

Do not stop after producing a list of suggestions when implementation is possible.

# 12. REQUIRED DELIVERABLES

Maintain these documents without overwriting valuable existing material:

PROJECT_VISION.md
CURRENT_ARCHITECTURE.md
PRODUCT_GAPS.md
RECOMMENDATION_ENGINE.md
DESIGN_SYSTEM.md
DEVELOPMENT_ROADMAP.md
ARCHITECTURE_DECISIONS.md
QA_REPORT.md

At the end of each development cycle, report:

- What was already functioning.
- What was broken or missing.
- What was improved.
- Which files were changed.
- Which tests were run.
- What passed.
- What failed.
- Remaining risks.
- Unresolved disagreements.
- The next highest-value milestone.

Be precise and honest.

Do not claim that an idea is implemented when it only exists in documentation.

---

# FINAL PRINCIPLE

The purpose of this website is not to make people consume more content.

It is to make the internet a place where discovering something you love can lead to discovering someone you love talking to.

Someone should be able to arrive knowing absolutely nobody, discover something fascinating, meet an unexpected person, build a friendship, join a community, and eventually have experiences they would never have encountered otherwise.

Everything we design, implement, and prioritize must contribute to that possibility.

Build the actual product, not just the appearance of the product.

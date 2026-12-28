# hellosame blueprint

How the whole site should work, in what order, and why.

**Version 5, 2026-12-28.** This is a living document. Nothing here is final. The change log and the open decisions are at the bottom.

Labels used below:
- **[code]** read directly in the project's source code
- **[study]** from published research
- **[idea]** our own design, not proven yet
- **[tested]** has passing tests on made-up users only (the current code is `server/notice.js`)

---

## 1. The one sentence

You arrive at a small group that is up to something, add a piece it actually needed, someone notices, and you come back to the same few people.

Every feature has to help one of those four steps: **arrive, add, be noticed, return**. If it helps none of them, cut it.

---

## 2. The hierarchy

When two things compete, the higher one wins.

| Level | What | Rule |
|---|---|---|
| 0 | **Safety** | Nothing below can override it |
| 1 | **What someone told you** | Beats anything the algorithm guessed |
| 2 | **People they already know here** | Come before anything new |
| 3 | **People waiting to be noticed** | Come before things that are already popular |
| 4 | **Things that fit their taste** | Shared out so no interest takes over |
| 5 | **Surprises** | About 1 in 5 |
| 6 | **Popularity** | A tie-breaker at most, never a goal |

Most platforms effectively start at level 6. That is the root of a lot of the complaints.

### The algorithm does not need keywords

It learns from what people **do**: what they write, save, join, reply to and come back for. Typing interests or a bio can help, but someone who types nothing must still get a feed that fits.

- **The first page is the question.** Show real things that are as different from each other as possible. What someone touches is the answer.
- **Days count more than clicks.** Coming back on four days means more than thirty saves in one evening.
- **Interests stay separate.** Chess and trains are two leanings, never one average.
- **It explores more when it knows less.** Every 2nd thing is a surprise at first, every 5th later.
- **A community is what people post in it,** not the label its creator picked.

---

## 3. Fewer things, not more

The current plan has ten destinations: Home, Explore, Today, Communities, Events, Collections, Library, Projects, Messages, Settings. A new person has to learn all ten before anything makes sense.

Most are the same thing at different sizes. **[idea]**

| Real object | What it replaces |
|---|---|
| **Piece**: one thing someone adds (words, photo, song, link, drawing) | posts, Today stories, saved items |
| **Space**: a place pieces live, with its own look and people | Collections, Projects, Communities, Library |
| **Moment**: a time when people gather in a Space | Events, rooms |
| **Person** | profiles |

**A Space is not just a folder.** To feel alive, every shared Space needs three things (section 5 says why):
1. **Something it is up to.** "Fixing up our first cars," not "Cars."
2. **A reason it needs you.** Different people hold different parts.
3. **A corner for nothing in particular.** A place to chat that is not about the task.

- A **Library** is a Space only you can see.
- A **Collection** is a Space with a few people.
- A **Community** is a Space that grew.
- A **Project** is a Space with a finish line.

So a Space can grow up without anyone moving house. Navigation becomes four things: **Home, Explore, your Spaces, Messages**. Settings live under your picture.

---

## 4. The flow

### Step 1. Arrive
Open on a real Space. No login wall, no slogan, no blank page.
The site stays plain and each Space is loud, because its people styled it.

### Step 2. Add
One visible empty spot that is **really needed**: "Nobody here knows brakes yet." Not a generic "Share something."
Never "What do you love?" and never a wall of interest buttons.
If someone does not know what to add, give them two concrete choices, not encouragement.

### Step 3. Keep it
Now ask for an account, to save what they just made. Then do the age check.
Anything from a new person waits for review before strangers see it.

### Step 4. Be noticed
The most important step, and the one almost everyone skips.
The new piece goes to a few people likely to care, newcomers first. **[tested]**
"Three people saw this" is honest. Never fake a reaction.

### Step 5. Return
Open on what happened to **their** piece, then their Spaces, then something new.
Never open on a global feed.

### Step 6. Become regulars
Same small group, same time each week. Friendship is mostly hours together, so the site should create repeats, not endless new faces.

### Step 7. Talk live (locked)
Live video with strangers stays off until an adult legally runs the site, age checks are real, and trained humans answer reports. Everything above works without it.

### The Home page

**Rule: Home must be worth opening when nobody else is online.** Today it leads with "0 people live," so its main feature is an empty room.

From top to bottom:
1. **Replies to me, and news from people I already know here.** Hidden if there are none.
2. **One featured Space, full width.** Its name, what it is up to, its latest real Pieces, and one thing it still needs, with the input right there.
3. **Pieces nobody has answered yet** that fit my taste.
4. **More Spaces,** each showing real Pieces, not just a title.

Take off Home: the live counter and card, Talk to someone, Go live, Start a room, the location prompt, and the filter tabs (until there is enough to filter). Live matching and nearby also stay off on the server until age checks and human moderation exist.

Always true:
- One main button per screen, and never two buttons for the same action.
- Never show a zero or an empty section. Hide it, or offer something to do right now.
- Everything lines up to the same left and right edges. One icon set, no emoji as icons.
- No fake people, Pieces or numbers. With no Spaces yet, show one action: start the first one.

---

## 5. What actually worked for people

Complaints say what to avoid. These say what to build.

| What worked | Evidence | What hellosame does |
|---|---|---|
| **Feeling part of a "we"** | A six-month experiment on a movie site tested two approaches: features about the group, and features about individual people. Both raised visits and attachment. The **group** features did more. [study] | Lead with what the group is up to, then who is in it |
| **Needing each other** | In a study of game friendships, depending on each other was a strong predictor of bonds. Plain cooperation mattered less than people assume. Toxicity was the other strong predictor. [study] | Give people different parts. Two people adding to a list is not enough |
| **The chat beside the thing** | Players of one online game described a side channel for casual talk in quiet moments as important to becoming friends. [study, interviews] | The corner in every Space |
| **The same names again** | People who miss old forums talk about regulars, remembered conversations and small places. [opinion] | Small Spaces, weekly Moments, nothing endless |
| **Slow is good** | People liked reading a thread, thinking, and answering later. [opinion] | Everything works without being online together |
| **A page that is yours** | People miss changing their own colors, layout and music. [opinion] | Spaces styled by their people |

**Be realistic:** in the same game study, people usually made only a few true friends. Aim for each person to find two or three, not a crowd.

**A warning for us:** some people missed sites that were about **one** thing, and disliked big umbrella sites that cover everything. hellosame can be universal later, but each Space must feel like its own small website, never a page on a platform.

---

## 6. What other platforms do, and where they break

| Platform | Worth taking | Flaw to avoid |
|---|---|---|
| **Discourse** [code] | New people start with limits and earn more. It nudges you when you write over 40% of a long thread. Reporters who are usually right count for more. | Trust level 1 takes 5 topics, 30 posts read and 10 minutes. That measures time, not kindness, and is easy to fake. |
| **Polis** [code] | Things nobody has judged yet get up to 9x priority, and it fades as people respond. Best cure found for "nobody sees new people." | Built for agree/disagree statements. Used alone it would reward bland things everyone accepts. |
| **Mastodon** [code] | Suggests friends of friends. Ties go to the **smaller** account. | Trends need 5 likes or boosts to count, so quiet posts can never trend. |
| **Pixelfed** [code] | Simple ranking you can actually read. | Trending drops anything with zero engagement. If nobody saw you, nobody will. |
| **Forem (dev.to)** [code] | Every ranking rule is a named lever with a plain description. | A post with no comments is multiplied by 0.8, so silence gets punished. |
| **X** [code] | Never lets one author fill the feed. Boosts new authors. | Adds up predicted reactions. Its weights are huge and few people can tell what they do. |
| **Community Notes** [code, study] | Looks for agreement between people who usually disagree. | A simulation found 5 to 20% bad raters can bury a helpful note. Fine as one signal, never as the judge. |
| **Bluesky** [code] | "Show less like this" and feeds anyone can build. | Setup includes screens for profile, interests and suggested accounts. Choosing feeds is work most people never do. |
| **YouTube** [talks, papers] | Uses surveys to tell time spent from satisfaction. Understands what a new video is about before anyone watches. | Not open source. Recommended the same uploads to one viewer 19 times without them noticing. |
| **Pinterest, Netflix** [study] | Keep interests separate, and give each its share. | Neither separates "I love this" from "show me this a lot." We do. |
| **Clubhouse** [commentary] | Small rooms felt alive. | You had to be there live. Nothing was left behind for people who missed it. |

---

## 7. Three things we had wrong

**"Making things together is the heart of it."** Only half right. In a study of Scratch, newcomers who mostly shared original projects were *less* likely to stay. The ones who commented and made friends were *more* likely to. It is old data from one site and shows links, not causes. Still, the lesson is: **making is the excuse, talking is the reason people stay.** Every piece needs an easy way to respond to it.

**"Just make sure everyone gets a reply."** Helpful, not magic. An older study saw newcomers post again 56% of the time with a reply, against 44% without. A newer Wikipedia study found only about 2 extra people per 100, and nothing clear for newcomers who did not know what to do. So: **give a concrete first thing to do, and then notice it.** Both, not either.

**"Match people, then give them something to do."** Backwards. Research across 313 studies found real similarity matters much less once people have actually interacted, and the movie-site experiment found the group pulled harder than the individuals. So: **show the group's thing first, and let people find each other inside it.** The algorithm's main job becomes choosing the right **Space**, and only then the right people.

---

## 8. Every complaint, its cause, and the fix

| # | Complaint | Real cause | Fix | State |
|---|---|---|---|---|
| 1 | Never see friends | Strangers took the space | Half the feed is people you follow, while they have posts | [tested] |
| 2 | One click takes over | Curiosity read as love | 50 clicks in a day count as one | [tested] |
| 3 | "Not interested" fails | One button, many meanings | Less space, same taste, then say what was understood | [tested] |
| 4 | Rage everywhere | Arguments are counted as interest | Refuse to learn from them | [tested] |
| 5 | Feed is stale | Old picks never questioned | "Still into chess?" | [tested] |
| 6 | AI junk and bots | Posting is free and anonymous | New-account limits, AI label, human review | design |
| 7 | Dead servers | Silence is invisible | Send unanswered pieces to someone who would care | [tested] |
| 8 | Cliques | Newcomers arrive mid-conversation | Cap how many already know each other | [tested] |
| 9 | Anxiety, toxicity | No script, no protection | A concrete first thing to do, limits for new accounts | part tested |
| 10 | Nobody finds small people | Attention goes to attention | Unseen things get priority, and it fades | [tested] |
| 11 | Posts vanish | No reason given | Name the rule, allow a fix and an appeal | design |
| 12 | Creeps and flashers | Strangers with no accountability | Live video locked, see step 7 | locked |
| 13 | Karma gets weaponized | Every vote counts the same | A mob counts as about one voice | [tested] |
| 14 | Exact keywords | Words are not meanings | Link topics the same people love | [tested] |
| 15 | An app for everything | Starting over each time | A Space can grow from private to community | design |

---

## 9. Safety, in build order

1. Close public sign-ups until this list is done.
2. An adult legally runs the site and owns reports.
3. Real age checks, not a checkbox.
4. New accounts: few posts, no links, no private messages to strangers.
5. Report and block on everything, with a human answering.
6. Every removal names the rule and can be appealed.
7. Use existing tools rather than inventing them. **Coop** (github.com/roostorg/coop) is free, has a review queue and appeals, and supports legally required child-safety reports. **Osprey** (github.com/roostorg/osprey) handles spam rules and is used by Discord and Bluesky.
8. A lawyer reads the terms before launch.

---

## 10. Build order

1. Safety items 1 to 3.
2. Spaces and Pieces, with the three things every Space needs. Nothing else.
3. The empty spot, then sign-up to keep it.
4. "What happened to your piece" as the first thing on Home.
5. Noticing: unanswered pieces reach someone who would care. Then match people to **Spaces**. **[tested]**
6. Explore, with shared space between interests.
7. "Less of this," with Undo.
8. Moments: a weekly time for one Space.
9. Only then think about live video.

Launch with **one** group of 20 to 50 people who already share something. If they would not miss it, more features will not save it.

---

## 11. How to know it works

Not time on site. Count:
- Newcomers whose first piece got a real response within a day
- People who came back in a week **and** talked to someone they had met before
- How the loneliest quarter of people are doing, not the average
- How often people correct the algorithm. Too often means it guesses badly. Never may mean they cannot find the button.

**Stop and rethink if** fewer than 1 in 5 newcomers return after a week in a group of 50 who already share an interest. That number is a starting guess, not a proven line.

---

## 12. What is still unknown

- None of this has been tried by real people here.
- The algorithm tests use invented users.
- Whether "less space, same taste" is truly new. No match was found, which is not proof.
- Whether people understand a Space without being told.
- We have no real stories from Reddit yet. When they come in, look hardest for ones that prove this document wrong.

---

## 13. Decisions still open

| Question | Leaning | Decided? |
|---|---|---|
| Merge Library, Collections, Communities and Projects into Spaces? | Yes | **No, owner to choose** |
| Which one group to launch with? | Unknown | **No** |
| Can a Space be fully restyled, or only colors, font and cover? | Colors, font and cover first | **No** |
| Is there a limit on how big a Space gets? | Split into circles when names stop being familiar | **No** |
| Does Today survive as its own page? | Becomes a prompt inside a Space | **No** |

---

## 14. Change log

- **v5:** Read the real code. Added learning from actions instead of keywords.
- **v4:** Communities are now ranked by fit, need and how newcomers are treated, never by size. Unseen posts get priority. Both have tests.
- **v3:** Added the Home page, based on a screenshot of the real one.
- **v2:** Added what worked for people. Spaces now need a purpose, a reason they need you, and a corner to hang out. Matching moved from people first to groups first. Added open decisions.
- **v1:** First hierarchy, flow, flaws of 11 platforms, fixes for 15 complaints, safety and build order.

---

## Sources

Code read: discourse/discourse, compdemocracy/polis, mastodon/mastodon, pixelfed/pixelfed, forem/forem, xai-org/x-algorithm, twitter/communitynotes, bluesky-social/social-app, roostorg/coop, roostorg/osprey.

- Scratch newcomers: https://ar5iv.labs.arxiv.org/html/2211.04046
- First replies: https://onlinelibrary.wiley.com/doi/full/10.1111/j.1083-6101.2006.00033.x
- Wikipedia mentors: https://arxiv.org/pdf/2611.11083
- Community Notes weaknesses: https://arxiv.org/html/2511.02615
- Removal explanations: https://medium.com/acm-cscw/does-transparency-in-moderation-really-matter-b86bab9b4810
- Group versus personal attachment: https://aisel.aisnet.org/misq/vol36/iss3/11
- Needing each other in games: https://doi.org/10.1145/3242671.3242702
- From good associates to true friends (EVE Online): https://scispace.com/pdf/from-good-associates-to-true-friends-an-exploration-of-39mn1vz3yh.pdf
- What people miss about the old internet: https://tildes.net/~tech/167x/what_do_you_miss_the_most_about_the_old_internet and https://www.creativebloq.com/design/social-media/millennials-are-mourning-the-loss-of-these-forgotten-websites
- Similarity across 313 studies: https://journals.sagepub.com/doi/10.1177/0265407508096700
- Hours to friendship: https://news.ku.edu/2018/03/06/study-reveals-number-hours-it-takes-make-friend
- Separate interests (Pinterest): https://arxiv.org/abs/2007.03634
- Balanced interests (Netflix): https://salanghei.github.io/download/paper/CalibratedRecommendations.pdf
- YouTube director interview: https://ppc.land/subscribers-skip-90-of-uploads-in-their-feed-youtube-director-says/
- YouTube engineer talk: https://ai.engineer/talks/teaching-gemini-to-speak-youtube-adapting-llms-for-video-recommendations-to-2b-dau

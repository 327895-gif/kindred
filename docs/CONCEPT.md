# The plan

Written 2026-12-28. Marks: **[V]** read in the source or seen on screen, **[S]** from a summary, not read in full, **[I]** my inference. Anything unmarked is a proposal.

## In one line
**Every interesting thing leads to a person, and every person leads to interesting things.**

Other sites end at the thing: another video, another pin, another thread. Here a thing is a door, and somebody is behind it.

## One evening on the site
1. **Mara opens Home.** Faces and shelves, not posts. One tile is Theo's, a stranger: a shelf called *places nobody dusts*, with four pictures showing.
2. **She opens the shelf.** Nine things. Under a photo of a closed-down arcade Theo wrote: *"the carpet is the best part."*
3. **She follows the trail.** Under the photo: *also on Ines's shelf, "carpets I think about"*. She laughs and goes there.
4. **She keeps something.** One goes onto her own shelf, with her own line. Theo is told: *Mara put your arcade on "waiting rooms".*
5. **Theo looks at Mara.** Her page looks like nobody else's. It says: *you both kept the arcade, and hardly anyone has.*
6. **They have something to say.** "Say something" opens with the arcade attached, so nobody has to write "hey".
7. **On Thursday they are both around.** They watch a video together on a call, and Ines joins.

Each step is one click from the last. If a feature is not a step on this path, or a way back onto it, we do not build it yet.

## The invention: shelves
A small set, **12 things at most**, with a name and one line on each thing saying why it is there.

| Rule | Why |
|---|---|
| 12 at most | A limit turns saving into choosing. A dump says nothing about you |
| Every thing can carry your line | Your reason is what makes someone want to talk to you |
| A thing can be on many shelves | That is the trail, and it joins people |
| Three shelves on show at once | A profile you can take in at a glance |
| No likes and no counts on a shelf | Being kept by someone, by name, is the reward |

One object does four jobs: Are.na's trail, Pinterest's graph, a profile worth reading, and the most honest signal for matching. Bandcamp has the nearest working version: a record shows the fans who bought it, and each face opens that person's collection [S].

Nobody fills in a questionnaire. **You arrive at a wall of specific words and tap what is yours.** Nearby words open as you tap, you can type your own, and you can skip it. (The owner rejected "keep three things" on 2026-12-28 and pointed to Pinterest's page of words to tap. No broad lists like Music or Art.)

## Hierarchy
What is loudest, on every screen, in this order:
1. **People and their things.** The first person on Home is the biggest thing on the page.
2. **The name of the place you are in.** A label on list pages, a painted sign on a community, a person's own name on theirs.
3. **One action** in coral.
4. **Everything else**, quiet.

Five places across the top (at the thumb on a phone): Home, Explore, Communities, Events, Messages. Your own things sit behind your face. The legal bar stays locked to the bottom. Built in `public/shell.js` and `public/shell.css`.

## The shadow of each part
Everything here can turn into the thing it was meant to replace. Most answers below are built; the ones marked * are still only planned.

| Part | Its shadow | The answer |
|---|---|---|
| Matching | It decides who you are and shows more of the same | The reason is always shown; rare counts more than popular |
| Live | A stage where a few perform and the rest watch | Small calls, you choose who you talk to, no viewer counts |
| Shelves | Collecting to look interesting | No likes or counts on a shelf |
| Communities | A forum with a member count | The sign shows what people put inside and the faces of who is there |
| Events | A calendar nobody goes to | The date is the biggest thing, and you see who hosts |
| Messages | An inbox that feels like work | A conversation, with the other person's real face |
| Personal colour | Every page shouting | One flat colour per person, only on their own page |
| First visit * | Boxing people in on day one | Skippable, specific words, and what you do later counts for more |

*Filterworld* is one argument, not a law. Its critics say it never proves feeds caused the sameness, and that human gatekeepers narrow things too. So the site keeps recommendations, and makes them explain themselves.

## The screens
**Home: who is here**
```
[ You: go live / finish your shelf ]
[ live face ] [ live face ] [ shelf of 4 pictures ] [ shelf ]
[ shelf     ] [ face      ] [ shelf               ] [ face  ]
   name          name          "places nobody dusts" · Theo
```
Live people first, then people through their shelves. No communities, no posts, no counters. When nobody is live, Home is still full of people.

**A thing: the door**
```
[                         ]   KEPT BY
[   the picture or video  ]   (face) Theo   "the carpet is the best part"
[                         ]   (face) Ines   "exactly this green"
[ Keep it ]                   (face) Sam    "I worked here"
------------------------------------------------------------
NEAR THIS   things kept beside it on other people's shelves
```
YouTube gives this right-hand column to more videos [V]. We give it to people. It is the most important layout decision on the site.

**A person:** their cover, colours and lettering; three shelves; what you share, in one sentence; one main button.

**Explore:** things, large and mixed. Every tile carries the name of someone who kept it.

**Communities and Events:** their own places in the menu, and they stay. In the MovieLens experiment, features that tied people to a group did more than features that tied them to individuals [S]. A community page opens on its people and what they keep, and talk comes after.

**The rail:** people you know who are around now, on every page. Twitch does this and it makes the site feel lived in, but it puts a viewer count on every row [V]. Ours has none.

## How it chooses
Two recommenders that feed each other and stay separate.

**Things for you**
- You are several people at once. Pinterest found that several interest groups per person beat one average, and describes each by a real pin rather than a midpoint [V]. We match against each side of you separately.
- Ask *and* watch. Topics people chose and interests found from behaviour overlapped by only 3.2% at Pinterest [V].
- Every page keeps space for something outside your usual. "Less of this" always shows what it understood, with Undo.

**People for you, in this order**
1. **Rare things in common.** Two people keeping the same obscure thing beats two people who both like music. Weight = ln((people + 1) / (keepers + 1)), so the fewer keepers, the more it counts.
2. **Close in meaning,** when nothing matches exactly.
3. **Would they want to meet you too.**
4. **Around now.**

Never used: followers, likes, popularity, or how long you stared at something.

**What teaches it:** keeping, writing, joining, talking again. **What does not:** scrolling past, lingering, leaving a call.

**Always true:** you can see why someone was suggested, switch learning off, and wipe it.

**Where it stands today, measured:** matching beats random, but on one test site simply showing the most talkative people scored 0.156 against our 0.052. That test rewards popularity, so it cannot settle the question. Shelves give us a better one: *do two people who kept the same rare thing go on to talk?*

## How it looks
- Near-black or warm white, one coral, no blue. A font for each job, and the slanted typewriter face for anything a person wrote.
- **The site stays quiet and people are loud.** Pictures and people's own pages bring the strangeness (weirdcore, cybercore); buttons and menus stay plain, so the site works however wild a page gets.
- Neocities shows each site as a picture of itself, so no two tiles look alike [V]. Shelves and personal pages do the same here.

## Build order
Each stage is useful by itself, and is finished only when its test passes in a real browser with two accounts.

| # | Build | Finished when |
|---|---|---|
| 1 | **Shelves**: make, fill, reorder, show on profile and Home | A stranger can get from a tile to a person to that person's shelf without the menu |
| 2 | **The door**: a page for each thing, "kept by", "near this", say something with it attached | Two accounts keep the same link and each finds the other through it |
| 3 | **Matching on rare things**, with the reason shown | A pair sharing one obscure thing ranks above a pair sharing one common thing |
| 4 | **First visit**: a wall of specific words to tap, skippable, no form | A new account with no bio gets a Home that fits it |
| 5 | **Posts judged by their own words** (`server/notice.js`, already written) | A chess fan's bread post no longer says "because you like chess" |
| 6 | **Moments**: comments pinned to a second of a video, with the faces beside it | Opening a moment shows who else stopped there |
| 7 | **Your own page**: blocks you drag, size and restyle | Two people's pages share nothing but the menu |
| 8 | **Watch together** inside a call | Two browsers stay in step through play, pause and skip |

YouTube forbids anything drawn over its player [V], so moments sit beside it. Personal pages are built from our blocks and never from pasted code: SpaceHey allowed HTML and CSS, had security problems, and went invite-only in March 2026 over spam [V].

## Filling an empty room
The plan's biggest risk is not a feature. It is that nobody is there.
- **Shelves work while people are asleep.** That is why they come before live.
- **Start with 20 to 30 invited people,** not an open door. A few people who all see each other beat hundreds who never overlap.
- **Open evenings.** One regular time each week when everyone is around, so live is not empty.
- Never fake people, activity or numbers.

## How we will know
**The one number: pairs of people who talk again within 14 days.** Friendship takes roughly 50 hours together [S], so coming back to the same person matters more than meeting many.

Beside it: how often opening a thing leads to opening a person, how many newcomers get an answer within a day, and how many people nobody ever finds. Not measured as success: time on site, views, likes.

**We change course if**, with 30 or more active people, shared shelves lead to conversation no more often than chance.

## Not now, and why
| Idea | Why it waits |
|---|---|
| Money, shops, commissions | Changes why people share. Trust comes first |
| Reblogs | Keeping something on your shelf already does the good half |
| Stories, streaks, diary | Reasons to check in, not reasons to meet |
| Linking a YouTube account | Liked videos are possible with permission, up to 1,000 [V], but not watch history through the normal API. Pasted links do most of the job |
| Many comment filters | Four filters over eight comments is clutter. Add them when threads are long |
| Rooms past about 8 | Everyone sends video to everyone. Bigger rooms need a media server |
| Nearby | Needs many people per town, and carries the most risk |

## Nothing here rewards sameness
When clicks decide what is shown, everyone copies what gets clicks: the same faces, the same titles, the same thumbnails. The Baby Tube parodies work because the formula is that recognisable (from a video the owner shared, which cites Kyle Chayka's *Filterworld*). So:
- Nobody, including the person who made it, sees a view count.
- Popular never means shown more. Rare counts for more.
- No separate thumbnail or headline to optimise: you see the thing and one honest line about why it was kept.
- **Check it:** if the first page looks alike for two people with different shelves, the ranking is wrong.

## What does not bend
Live video and rooms stay **off** on hellosame.com until an adult legally operates the site, age checks are real, and trained adult moderators exist. Shelves, things and pages need reporting, blocking and upload checks from their first day. Adults and under-18s never see each other's shelves.

## What I could not see
Reddit, Letterboxd and Are.na refused automated visits, Bandcamp showed a captcha and Pinterest a login wall. I did not open Instagram, TikTok or Discord. Two Pinterest engineering posts would not load. What is said about those rests on papers and summaries.

## Sources
[PinnerSage](https://arxiv.org/abs/2007.03634) · [Pinterest multi-interest retrieval](https://arxiv.org/html/2506.23060v1) · [YouTube player rules](https://developers.google.com/youtube/terms/required-minimum-functionality) · [YouTube liked videos](https://developers.google.com/youtube/v3/docs/videos/list) · [Bandcamp for fans](https://blog.bandcamp.com/2013/01/10/bandcamp-for-fans) · [MovieLens attachment study](https://carlsonschool-d8.prd.umn.edu/sites/carlsonschool.umn.edu/files/2018-10/RenHarper-MISQ-2012.pdf) · [Hours to make a friend](https://news.ku.edu/news/article/2018/03/06/study-reveals-number-hours-it-takes-make-friend) · [Neocities](https://neocities.org/browse) · [Twitch](https://www.twitch.tv/directory) · [SpaceHey](https://en.wikipedia.org/wiki/SpaceHey)

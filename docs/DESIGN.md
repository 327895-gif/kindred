# hellosame design, round three (2026-12-28): this wins over everything below

The owner rejected round two's pixel font everywhere, pixel corners, hallway drawings and all greens. Page jobs, Explore's algorithm, communities, calls and near me from round two still stand; its "Look" section does not.

- Pixelify Sans: only the About / Terms / Privacy bar. Everything else is Roboto (logo 700, titles 500, max 22px); what people write is Roboto Mono italic 13px.
- Neutral greys, no brand colour. Dark: bg #181818, panel #222, raised #303030, text #f1f1f1, quiet #aaa, line #383838, legal bar #0d0d0d. Light: bg #fff, panel #f2f2f2, raised #e8e8e8, text #111, quiet #606060, line #dcdcdc, legal bar #ebebeb. Main button is text colour on background colour. Red (#e0243a / #d0021b) means live or leave, nothing else.
- The colour comes from people: each profile picks its own page colours, seen only on that page. Text contrast is checked when they pick.
- Rounded pictures (12), pill buttons, no borders on cards.
- Home: only people on camera, never objects. Random chat is two halves: your own camera, and an empty side with Start that the next person fills. Camera stays off until the person turns it on.
- Match reason is plain small grey text under the person.
- Phone: menu has icons with labels; the legal bar sits below it as a separate darker strip in its own font.

---

# hellosame design, round two (2026-12-28)

This part replaces anything below that disagrees with it. Proposed, not built.
Pictures: https://claude.ai/artifact/6KYxJ9HRaguNcfnsQkVQUQ (private to the owner).

## What the owner said
Keep the colours and the pixel font. Drop the clean "coffee shop" look, it is basic. No slogans anywhere. Show dark mode. Fix what each page is for.

## Each page has one job
| Page | Job | Not here |
|---|---|---|
| Home | Meet people on video. Start = random call. Under it, people live now, endless scroll, ordered for you | Posts, communities, "Around now" |
| Explore | Things people post: photos, videos, GIFs, art, writing. Near me is a tab, with Everything / People / Photos / What's on | Live tiles |
| Communities | Groups you would fit, then rooms inside each one. "Around now" lives only here | A popularity list |
| Messages | People you already met | |
| Profile | Banner, name, description, then tabs: Boards, Posts, Communities, Guestbook, Playing now | A wall of loose photos |

Events are no longer a page: they are What's on inside Near me, and inside their community. One "+ Post" button, one Start button.

**When few people are live**, Home says so and shows hello clips: short videos people recorded of themselves, labelled as clips, with Say hi instead of Join. When those run out, it ends honestly. Never fake or replayed as live.

## Look
Pixelify Sans for menu, titles, names of things and the bottom bar. Roboto for buttons and small text. Roboto Mono italic for what people write. Stepped pixel corners, title strip above every picture, description and buttons under it. Pictures are shown as posted; the grain and dots in the drawings belong to the stand-ins.
Dark: bg #141713, surface #1e221c, raised #2a3027, text #eceee6, quiet #a9ada1, line #3a4136, button #d9f26b with #141713 on it, live #d12f4a. Light: bg #f4f5f1, surface #fff, raised #e3e6db, text #161714, quiet #565a50, line #cfd3c5, button #0b5d3b, live #c4122f. Match reason is always #d9f26b with #161714.
Copy rule: the site only writes labels and facts. No slogans, no lists of three, no jokes. Jokes belong to users.

## Explore's algorithm
From Pinterest: things are related because people put them on the same boards (PinSage), and a person is many separate interests, not one average (PinnerSage). Pinterest also found that reacting too hard to the last click flooded the next refresh with the same thing (TransAct), which is the YouTube complaint.

1. Keep separate interest groups per person, each with its own weight. Never average them.
2. Saves to a board count most, then long looks and comments, then opening. A single open can add at most two related posts to the next screen.
3. Spread outward: the same thing, then its neighbours by shared boards, then by mood and look. Silent Hill 3 leads to other fog-heavy PS2 games, their box art, their music, then photographs of empty places.
4. Each screen of 20, to start: 9 from strong interests, 5 from neighbours, 3 from something you have not looked at lately, 2 from new people, 1 wild card. At most 3 from one interest group in a row of screens' first 10.
5. "More like this", "More, but stranger", "Same mood, different subject", "Less of this", "Why am I seeing this". Less must visibly work on the next screen.
With few posts this uses words, tags and boards; image understanding comes later.

## Communities
Explore interests choose which communities you see, and inside one, which room opens first. A post in Explore shows the community it came from.
- A community is a floor plan of rooms, not a channel list. Room size follows who has been in lately; an unused room shrinks, then is stored, and can be reopened.
- A new community starts with one room. A second opens only when the first is busy or someone starts a real topic. No wall of empty channels.
- Entering puts you in the room with people in it that fits you best, and shows who is there.
- Every room has a thing in the middle people do together: build a room, fill a board, a listening queue, a drawing.
- Communities connect through shared members and shared boards. Two quiet neighbours can open a door between them if both agree.
- "Around now" is opt-in and only seen inside the community.

## Calls
The table: either person drags something from a board into the middle. Draw on it, Be in it (both backgrounds become the picture), or Save it.
Looks, on your own camera only:
1. Light: take colour and brightness from a saved picture, with strength, warmth, flicker. Match their light puts both in one scene. Canvas work on the device, no service.
2. Place: a board picture as background.
3. Wear: glasses, masks, or a cut-out made from something on your board. Face tracking with MediaPipe on the device; check the model licence first.
4. Lens: old camcorder, dot screen, low-res console, thermal.
Better ideas to add: reveal (both start as pixels and sharpen as you talk, with a button to skip it), pass the hat (an item moves from one face to the other), swap boards for two minutes, one-minute drawing of each other, finish a picture together, a strip of photos at the end only if both press yes.
Snap Camera Kit is described by Snap as free on the web but needs an account and approval, and is an outside service on people's faces. Not first choice.
Limits: a look must never hide the camera from the safety checks, Report and Leave always visible, no recording, live stays off until the launch blockers are cleared.

## Near me
Town level at most, typed by the person, off by default, never a distance or a map pin. Adults and minors never shown to each other here. Warn before posting a photo that shows a home, school or number plate. Strip location data from photos.

## Order to build
1 look and frame, dark and light. 2 Home. 3 Explore and its algorithm. 4 profile boards. 5 Near me. 6 communities. 7 call table and Light. 8 Place, Wear, Lens.

---

# Round one (kept for the measurements)

# hellosame design: "Window"

Status, 2026-12-28: **proposed, not built.** The owner has not picked it yet. It replaces the near-black, coral and heavy-heading look.

Evidence labels: **[M]** measured in a real browser today. **[S]** seen in a screenshot. **[R]** read in a published article. **[?]** not sure.
Are.na, Letterboxd and Bandcamp refuse our browser, so they were studied through their official App Store screenshots and articles. Letterboxd's App Store pictures show old iPhones, so its current app may differ.

## Part 1, short: what the sites really do

| Site | Eye goes to | Type | First screen | Thing to person | Steal | Avoid |
|---|---|---|---|---|---|---|
| YouTube | Picture, title, channel | Roboto 12 to 18px, weight 400 and 500 [M] | Search results: 500x281 video, then five 203x304 Shorts [M] | Channel name under every video [S] | Search in the middle, plain frame | View counts, everything leads to more videos |
| Twitch | Live picture, face, title | Inter 12 to 14px [M] | 3 columns, 352x198 [M] | Left list of live people on every page [S] | That list | Viewer counts on every row |
| Pinterest | Pictures only | Pin Sans 12 to 36px [M] | Phone: 2 uneven columns [S] | Small maker name under the picture [S] | Uneven grid, red used for one button | Login wall, shopping |
| Tumblr | Face and name, then picture | Favorit 14 to 18px [M] | 2 columns, 284px wide [M] | Name sits above the post [S] | A profile that looks like its owner | Numbered trends, navy background |
| itch.io | Cover art | Lato 13 to 16px [M] | 4 columns, 258x205 [M] | Maker name under the title [S] | Makers design their own cover | Sidebar full of filters |
| Are.na | Name, then blocks | One small sans size, grey and black [S] | Phone: 2 to 3 columns [S] | Path at the top: Are.na / person / channel [S]; "This channel appears in" [R] | One row per collection, showing what is inside | Everything the same weight, unlabelled icons [R] |
| Letterboxd | Posters | Small sans, dark slate [S] | Phone list: 4 posters across [S] | Friend's face and name on each review [R] | Art does the decorating | Star averages |
| Bandcamp | Cover art | Small sans [S] | Phone: 3 square columns [S] | "Supported by" row of faces; each opens that fan's collection [R] | Exactly that row | Hidden extras |

Phone or desktop details not listed here are [?].

## Part 2: patterns

**Shared by most of them**
1. Text is small. Nearly everything measured is 12 to 20px; the largest title recorded was 36px. Importance comes from weight and grey, not size.
2. The frame is white, grey or black. Pictures bring the colour.
3. One accent, used for one job.
4. Picture first, then a title, then a name, in that order, under the picture.
5. On a phone, about five things along the bottom.

**Different on purpose:** Are.na shows no popularity; Tumblr and itch.io let people style their own page; Twitch puts people in the menu itself.

**What fits us:** Are.na's row of things per person, Bandcamp's faces under a thing, Twitch's list of people without the numbers, YouTube's calm frame.

## Part 3: hierarchy

### Page map
```
Home ........ live people > people by what they keep
Explore ..... things > a thing > the people who kept it > a person
Communities . a community > what is inside, talk, people
Events ...... an event > who is hosting, who is coming
Messages .... a conversation, with the thing that started it on top
Your face ... Profile, Shelves, Saved, Settings, Light or dark, Log out
+ New ....... Go live, Keep something, Post, Start a community, Plan an event
Bottom bar .. About, Terms, Privacy, Guidelines, Safety
First visit . words to tap > Home
```

### Navigation
- **Menu:** Home, Explore, Communities, Events, Messages, then "Around now" (faces and what they are doing, no numbers). Only people who allow it are listed.
- **Phone:** Home, Explore, New, Together, Messages. Together holds Communities and Events, because six items do not fit.
- **One create button.** "+ New" is the only one, on every page. The page-level "Create community" and "Create event" buttons go. The one exception: Home's own live tile, because that is where you would appear.
- **Cut:** page titles that repeat the menu, the second search box on Communities, location chips on Explore (they move into Events), member and view counts.

### Page by page
| Page | Its one job | 1st | 2nd | 3rd | 4th | Main button |
|---|---|---|---|---|---|---|
| Home | See who is here | Live pictures | Name and what they are doing | Why you two | Rows of people's things | Turn your camera on |
| Explore | Find a thing | The pictures | Whose it is | Keep | Filters | Keep |
| A thing | Meet who kept it | The thing | Kept by: names | Their own words | Kept beside it | Keep |
| Profile | Know someone | Their shelves | Name | Their line | What you share | Say hello |
| Community | See what is inside | Things put there | Its name | Faces | Talk | Join |
| Events | Decide to go | Picture | What and when | Host | Their words | I'll come |
| Messages | Keep talking | The thing you started on | Messages | Face | Write box | Send |
| Call | Talk | Faces | What you both kept | Controls | Their shelves | Leave |
| First visit | Say what is you | The words | Your picks | Type your own | Skip | See who's here |

### Empty, or five people
| Page | What shows |
|---|---|
| Home, nobody live | One line, "Nobody is live right now. Go live", then a row per person with six of their things. Five people fill the screen. |
| Home, only you | "You're the first one here." Your own row with six empty squares to fill. |
| Explore | Everything kept so far, newest first. Under 12 things, 3 wide columns instead of 5. |
| Communities, none | Three shelves that two or more people overlap on, each with "Start one about this". If there are none, one line and one button. |
| Events, none | The people around now, each with "Suggest something". |
| Messages, none | People who kept something you kept, with the thing shown. |
| Profile, no shelves | Six empty squares and "Keep the first thing". |

Nothing is ever invented to fill a page.

### The loop
Arrive, tap a few words > Home shows people who kept things like that > open a thing > see who kept it and what they said > say something about it > it becomes a conversation or a call > tomorrow Home says who kept something of yours.

## Part 4: visual design

### Three directions
| | Mood | Colours | Fonts | Bottom bar |
|---|---|---|---|---|
| **Window** (recommended) | A quiet window full of other people's things | #f4f5f1, #ffffff, #161714, #0b5d3b, #d9f26b | Roboto, Roboto Mono italic | Pixelify Sans |
| **Index** | A library card drawer | #ffffff, #111111, #666666, #d9d9d9, #5a22d6 | Instrument Sans, Roboto Mono italic | Jacquard 12 |
| **Night shift** | Everyone still up at 3am | #121212, #1f1f1f, #f2f2f0, #cdf545 | Geist, Roboto Mono italic | Silkscreen |

**Why Window:** closest to the YouTube shape the owner asked for, works live or empty, and borrows Index's best idea (a row per person). Night shift looks strong but hides the reason you would talk to someone.

### 1. Colours
| Name | Light | Dark | Use | Contrast on background |
|---|---|---|---|---|
| Background | #f4f5f1 | #1b1d19 | The page | |
| Surface | #ffffff | #252822 | Search, written notes, message bubbles | |
| Raised | #e6e8e0 | #31352d | Selected menu item, second button, chips | |
| Text | #161714 | #eceee6 | Everything you read | 16.4 / 14.5 |
| Quiet text | #5c5f57 | #a9ada1 | Shelf names, times, hosts | 5.9 / 7.4 |
| Line | #dcded6 | #363a32 | 1px between rows | decoration |
| Accent | #0b5d3b | #8fd0a8 | The main button and Keep. Never a background, heading or icon | 7.3 / 9.5 |
| On accent | #ffffff | #10130e | Text on the main button | 7.9 / 10.5 |
| Same | #d9f26b with #161714 | same | Only the reason two people match. Nothing else, ever | 14.5 |
| Live | #c4122f with #ffffff | #d12f4a with #ffffff | Only the Live label and Leave | 6.0 / 5.0 |
| Warning | #8a4b00 | #e8b36a | Report, delete, errors, always with words | 6.2 / 9.0 |

### 2. Type
| Job | Font | Desktop | Phone |
|---|---|---|---|
| Profile name, first-visit question | Roboto 500 | 28/34 | 24/30 |
| Section title | Roboto 500 | 20/28 | 20/28 |
| Names, thing and event titles | Roboto 500 | 16/22 | 16/22 |
| Menu, buttons, plain text | Roboto 400, 500 when selected or pressable | 14/20 | 14/20 |
| Small facts and match reason | Roboto 400 | 12/16 | 12/16 |
| **Anything a person wrote** | Roboto Mono 400 italic | 14/20 | 14/20 |
| **Bottom bar only** | Pixelify Sans 400 | 16 | 14 |

28px is the ceiling. Nothing is heavier than 500 except the logo (700, 18px). Text boxes are 16px on a phone so iPhones do not zoom in. Dela Gothic One is retired.

### 3. Layout
- Top bar 56. Side menu 216. Outer margin 24 desktop, 16 phone. Bottom bar 32 desktop, 28 phone. Phone menu 60.
- Spacing: 4, 8, 12, 16, 20, 28, 40.
- Columns at 1365 wide: live 4, Explore 5, communities 3, a person's things 6. At 1000: 3, 4, 2, 6. At 390: live scrolls sideways, Explore 2, communities 1, things 4.
- Corners: pictures 10, small pictures 6, chips 8, buttons and search fully round. No shadows, gradients or boxes around content.

### 4. Wireframes
The pictures are the real reference. These show order only.
```
HOME, LIVE 1365                                              390
[o hellosame]   ( Search people and things )   [+ New] (me)  [o] ( Search ) (me)
Home         Live now                                        Live now
Explore      [ you ] [ live ] [ live ] [ live ]              [ you ][ live ][ li>
Communities   You     Kit      Ade      Ray                  People, by what they keep
Events                "doing"  "doing"  "doing"              (o) Theo "line" [why]
Messages              [why]    [why]    [why]                [ ][ ][ ][ ]
Around now   People, by what they keep                       (o) Ines "line"
(o) Kit      (o) Theo "line" [why]  [ ][ ][ ][ ][ ][ ]       [ ][ ][ ][ ]
(o) Ines     (o) Ines "line"        [ ][ ][ ][ ][ ][ ]       Home Explore New Together Messages
About   Terms   Privacy   Guidelines   Safety                About Terms Privacy Guidelines Safety

HOME, NOBODY LIVE                                            390
Nobody is live right now. Go live                            same line, then rows
(o) Theo  [ ][ ][ ][ ][ ][ ]   (one row per person)          (o) Theo / [ ][ ][ ][ ]

EXPLORE                                                      390
(For you)(Photos)(Words)(Videos)(Following)                  chips scroll sideways
[pic ][pic ][word][pic ][pic ]                               [pic ][pic ]
(o)Name Keep, under every tile                               (o)Name Keep

A THING                                                      390
[ the picture, big      ]  Kept by                           [ picture ]
Title      [Keep][Share]   (o) Ines "it only plays side B"   Title [Keep][Share]
Kept beside it             (o) Sol  "my dad had this one"    Kept by: people
[ ][ ][ ][ ][ ][ ]         (o) Kit  "..."  [Live]            Kept beside it
                           [Say something about it]          [Say something about it]

PROFILE                                                      390
(O) Theo "line" [why]        [Say hello][Follow]             (O) Theo "line"
places nobody dusts  [ ][ ][ ][ ][ ][ ]                      [Say hello][Follow]
doors I didn't open  [ ][ ][ ][ ][ ][ ]                      shelf name [ ][ ][ ][ ]

COMMUNITY                                                    390
Night walks "routes and sounds"  (o)(o)(o) names  [Join]     Name, faces, [Join]
(Inside)(Talk)(People)                                       (Inside)(Talk)(People)
[pic ][word][pic ][pic ][word]                               [pic ][word]

EVENTS                                                       390
Thu 31 20:00 [picture] Walk and listen "words"  [I'll come]  [picture] Thu 31 20:00
             (o) Theo is hosting                             Title, host, [I'll come]

MESSAGES                                                     390
(o) Theo "last"  [thing] You started talking about           list, then tap in:
(o) Ines "last"          Bridge line, 2am                    [thing] title
                 theirs            yours                     theirs      yours
                 ( Write to Theo                )            ( Write to Theo )

LIVE CALL                                                    390
[ their face ][ your face ]  You both kept [pic]             [ their face ]
                             Also on their shelves           [ yours, small ]
[Mute][Camera off][Watch something][Report][Leave]           [Mute][Camera][More][Leave]

FIRST VISIT                                                  390
Tap what sounds like you          ( Or type your own ) Skip  Tap what sounds like you
[night trains][mechs, not robots][third coffee, no plan]     two across, scrolls down
3 picked. Tap one again to undo.        [See who's here]     [See who's here] stays put
```

### 5. Parts
| Part | Normal | Hover | Pressed or on | Empty |
|---|---|---|---|---|
| Menu item | 40 high, 14px | Raised at half strength | Raised, weight 500 | |
| Search | 40 high, max 520, white | Line darkens | 2px accent ring | "Search people and things" |
| Main button | 36 high, accent | 8% darker | 14% darker | One per screen area |
| Second button | 36 high, raised | 6% darker | 12% darker | |
| Live person | 16:9, Live label, name, their words, why | Name underlined | Picture at 92% | The dashed "Turn your camera on" tile |
| Person row | Face 40, name, line, why, six squares | The square under the mouse brightens | Opens the thing, or the person if you press the name | Empty squares, only on your own row |
| Thing tile | Picture, then face, name, Keep | "More" appears on the picture | Keep turns into "Kept" in quiet text | |
| Shelf | Name, then a row of squares | Name underlined | Opens the shelf | "Keep the first thing" |
| Community | One large and two small pictures, name, line, faces | Name underlined | Opens it | Its newest words; with nothing inside, just the name and the faces |
| Bottom bar | 32 high, quiet text | Text colour | Underlined | Always there |

**The button overflow bug.** A tile now has one action, Keep. Like, comment, save and share live on the thing's own page, and share is also under "More". Names shorten with dots, Keep never wraps. Every pressable thing is at least 44px tall to a finger on phones, even when it looks smaller.

### 6. Motion
- Moves: a new live person fades in (150ms); Keep changes to Kept (120ms); pages appear at once.
- Still: everything else. No bouncing, autoplay with sound, parallax or moving backgrounds.
- The one odd detail: when the site finds a match, the green "why" label types itself once, in under 400ms. With reduced motion on, it just appears.

### Where the weirdness lives
The frame stays plain. The strangeness comes from the pixel bottom bar, the typed match label, shelf names people invent, and later their own pages.

## Part 5: weak spots and fixes
1. **Pale and polite; could feel generic.** Fix: the highlighter "why" label is used for one thing only, so it becomes the site's mark.
2. **Rows look poor when someone keeps two things.** Fix: things keep their size and sit left; no stretching, no filler.
3. **White words on bright photos (first visit).** Fix: photos darkened to 42% brightness and checked on the brightest tile.
4. **Slanted monospace is tiring in long text.** Fix: over 280 characters, lines loosen to 24px and stop at 62 characters wide.
5. **"Around now" could feel like being watched.** Fix: off until you turn it on, and it never says which page you are on unless you choose that. The mock-up's "on Explore" is an opt-in line.

### Hard bans
| Ban | Result |
|---|---|
| Blue backgrounds | None. The only blue is in people's photos |
| Forum layout | No thread lists; words and photos share one grid |
| Dashboards | No stats anywhere |
| Bulky cards | No boxes around content |
| Clutter | One action per tile, one create button |
| Oversized or heavy headings | 28px and weight 500 at most |
| View counts, rankings | None |
| Fake people | None. The mock-ups use invented people and must never ship |
| Everyone the same | Rare matches first, and the reason always shown |

### Build order
1. Colours, type and the frame (menu, top bar, "+ New", bottom bar).
2. Tiles and rows, then Home in both states.
3. Explore, with the overflow fix, and the thing page.
4. Profile and shelves.
5. Communities, Events, Messages.
6. First-visit words.
7. The call screen.
8. Dark mode and phone pass on every page, then all test suites and a real two-person call.

### Assumptions
- Light is the default; dark follows the device.
- Existing accounts, shelves and matching stay as they are. This changes how the site looks and where things sit.
- First-visit photos must be ones we have the right to use. Until then, words on plain tiles.

# Cogni UI playbook (web, dark app)

How kled.ai's grammar (`kled-reference.md`, the light marketing site) is applied inside Cogni's
**dark** web app. Values were measured on kled.ai/opportunities and kled.ai/datasets with
getComputedStyle and screenshots on 2026-12-09/10. When something is not covered here, measure
kled again rather than inventing.

Everything below lives in `public/lab.css`, which loads **last** and wins. Behaviour hooks are in
`src/app/main.js`. Cache-bust versions as of 2026-12-11: `lab.css?v=20261215-lab25`,
`landing-dots.js?v=20261210-dots7`, `ascii-brain.js?v=20261209-brain3`.

## Tokens

| Role | Value |
|---|---|
| Page | `#161616` |
| Card | `#1c1c1c` (hover `#202020`); raised / inside Advanced / footers | `#222222` |
| Text | `#eff0f3` |
| Titles and labels | `#dcdee4` |
| Secondary text, tags, eyebrows | `#969daf` |
| Dim copy, counts, notes | `#5c5c5c` |
| Inactive chip text | `#8a8a8a` |
| Hairline | `rgba(255,255,255,.08)` on dialogs; cards get kled's `::after` 1px `rgba(255,255,255,.05)` (hover `.07`) |
| Light pill (the one action) | fill `#dcdee4`, text `#161616`, hover `#eff0f3`, no transition (kled; it was the other way round before 2026-12-16). Selected chips/toggles and the nav pill stay `#eff0f3` |
| Quiet button | `#1c1c1c` or `#222` fill, `#eff0f3` text |
| Dialog backdrop | `rgba(0,0,0,.6)`, no blur |
| Radii | buttons and fields **10px**, chips **12px**, cards and dialogs **16px**, sidebar expand 8px |
| `--luxe-pill` | `10px` on `html.mode-pro` (no 999px pills anywhere) |

Button labels (actions, chips, tabs, toggles) use `--font-button` = PP Neue Montreal → **Inter
Tight** → Inter, tracking 0.02em (study 2026-12-16: kled's face is 7.5% narrower than Inter with
a lower x-height and a tighter word space; Inter Tight matched its width within 1%). One block
at the end of lab.css owns button colour, type and size; add new action buttons to its lists.
No gradients, glows, drop shadows or inverted white cards on the dark app. Fonts: Inter via
Google Fonts (PP Neue Montreal `@font-face` ready, files absent); mono for tags and counters.

## iPhone app palette: black and white (owner, 2026-12-28)

The app left the slate and bluish greys ("i wanna go for a black and white style", with two
pure-black references). Every token in `ios/Cogni/Cogni/Theme.swift` is a neutral grey; dark is
the default appearance. Dark / light: page `#000` / `#FFF`, card 26 / 243, raised 40 / 232,
line 50 / 222, text white / black, secondary text 152 / 112, tertiary 110 / 150. The primary
button is white with black text (black with white text in light). The travelling light is a
white light on a grey hairline. Colour is allowed only where it carries meaning: right and
wrong inside the games. Do not add a tint to a surface, line or text. The site keeps the kled
slate until the owner says otherwise.

## Components

- **Button** 40px tall, r10, padding `0 22px 2px` (kled sets the label 1px high: 7px top / 9px
  bottom at 32px), 16px/500, tracking **0.02em**, line-height 1, **no icon** (kled's in-page
  buttons have none; arrows read as clutter). Primary = light pill. Outline (secondary on the
  landing, `#landing-how`) = transparent with a 1px `#b9beca` inset ring and `#b9beca` text,
  both `#eff0f3` on hover. Quiet = `#1c1c1c`/`#222`. Nav button 36px, 14px/500. Press = scale
  0.98, never a lift or shadow. The single action inside a sheet (Start etc.) is 44px, full width, light.
- **Chip** 33px tall, r12, padding 8px 14px, 14px/500, gap 8. Inactive `#1c1c1c` / `#8a8a8a`,
  active `#eff0f3` / `#161616`. Inside the Advanced card chips sit on `#222`.
- **Field** (number, select, custom duration) 33px, r10, `#222`, inner input `#161616`.
  Checkbox accent `#eff0f3`.
- **Card** r16, `#1c1c1c` (= kled's `rgba(34,34,34,.5)` on `#161616`), `::after` hairline 1px
  `rgba(255,255,255,.05)` → `.07` on hover, 24px body padding. Outlined variant (create cards):
  transparent with an inset 14%-white ring.
- **Tag** 14px/500 `#969daf`, tracking 0.02em, with a 16px icon tile (`.lib-ic-*` sprites: time,
  preset star `#19a974`, yours person `#2f7cf6`, stack `#7e8390`, domain icons) and a 2×16 `#2e2e2e`
  r2 separator between tags. Icons only on domain tags.
- **Icon tile** (kled, measured 2026-12-16: Text = `#162456` tile, `#2d80ff` glyph): r4, tile =
  `color-mix(var(--ic) 30%, #07070a)`, glyph = `color-mix(var(--ic) 88%, #fff)`, shadow
  `0 1px 4px rgba(0,0,0,.15), inset 0 1px 2.5px rgba(255,255,255,.1), inset 0 0 0 .5px
  rgba(255,255,255,.07)`. A sprite only sets `--ic` and `--glyph`; never a flat colour square.
- **Eyebrow / section label** 14px/500 `#969daf`, sentence case.
- **Title** 24px/500 `#dcdee4` (dialogs, page heads); section 28px/400; hero 48px/400.
- **Back link** (`.back-button .quit-button .mini-ex-back .auth-back`) text 14px/500 `#969daf`
  with a masked chevron `::before`. No box, no border, no arrow glyph in the markup.
- **Segmented switch** (`.brain-tabs`): `--surface` r12 track, 4px padding, equal-width segments
  (grid `1fr`), one `--surface-2` r9 thumb (`::before`) that slides 320ms
  `cubic-bezier(.32,.72,0,1)`; text only changes colour. Never give the active tab its own fill.
- **Teaser numbers** (blurred, untested): `teaserReels(values, offset)`; columns roll together
  through `TEASER_IQ` (92–128) or `TEASER_AGE` (15–61). Never free-spinning 0–9 digits.
- **Close** 32px square, r10, `#1c1c1c` (`.modal-close-x`, `.dialog-close-button`).
- **Sidebar expand** (`.site-rail-expand`) icon only, no ring in any state; keyboard focus turns
  the icon white.

## Surfaces

**Dialogs and sheets** (`html.mode-pro[data-theme] dialog`): `#161616`, 1px hairline, r16,
padding 0 on the element, header row = eyebrow over 24px title, close at the right. Widths:
exercise sheet `min(640px, 100vw - 32px)` with `margin: max(16px, 6vh) auto auto`; How-it-works
560px; Quit 440px; Round summary 720px; Playlists `min(1200px, 100vw - 32px)`.

- **Exercise settings sheet** (`.exercise-sheet`): header carries the exercise type as eyebrow, the
  title, a "How it works" chip (`#exercise-sheet-howto`, 32px r10) and the close. Controls are a
  grid with 20px gaps; each group = label + chip row. Difficulty explainer 14px `#969daf`.
  Start buttons (`#start-session`, `#start-mot-session`, `#start-rrt-session`, `#start-cct-session`,
  `#start-ufov-session`, `#start-ict-session`) are the 44px light pill.
- **Advanced settings** (`details.advanced-settings`): one `#1c1c1c` r16 card. `summary` is a
  52px header row, full width, masked chevron `::after` at `margin-left:auto`, rotates 180° when
  open, background `#222` when open. Rows (`.control-row`) are a `1fr auto` grid (3 columns with
  a number or select), padding 10px 24px, hairline between rows. The fold tweens height through
  `toggleAdvancedSettings(details)` in main.js (Web Animations, 260 ms open / 220 ms close,
  `cubic-bezier(0.2,0.7,0.2,1)`, `.is-closing` keeps the chevron honest, reduced motion = plain
  toggle). `[hidden]` rows need `display:none !important` because the grid rule forces display.
- **How it works** (`.exercise-intro-dialog`, `.mini-intro-steps`): steps as rows `grid 32px 1fr`
  inside one card, numbered by a mono `counter(step, decimal-leading-zero)` (`01`, `02`).
- **Quit** (`.quit-dialog`, `.measure-quit-dialog`): two 40px r10 buttons in a 2-col grid, the
  last one light.
- **Round summary** (`.session-summary-dialog`): eyebrow row + light 32px Done, score 64px/500,
  best badge as a mono tag, 3-col grid of `#1c1c1c` r16 stat cards. Test/Coins cards stay hidden
  (`[hidden]`, `[data-summary="test"]`, `.is-free [data-pass]`).
- **Edit profile** (`dialog.profile-edit-dialog`, web, 2026-12-15): 440px; 20px/500 title + 32px
  close; 64px avatar with a 36px "Upload photo" / "Change photo" ghost button and a "Remove" text
  link; "Display name" label 14px/500 `#969daf` over a 44px r10 `#1c1c1c` field with a hairline
  that brightens to 30% on focus; the handle as a muted hint; Cancel (`#262626`) + Save (light) as
  two 40px buttons in a 2-col grid. Opens with a 200ms fade + 8px lift + 0.98 scale, closes with a
  140ms fade. Replaces the inline swap of the My brain hero.
- **Playlists dialog** (`.routine-load-dialog`): eyebrow "Playlists", title "Pick a playlist";
  cards are Exercises-page cards (`.routine-card.opp-card`) with tags (Preset / Yours + N
  exercises), name, blurb, footer (minutes, optional quiet Edit, light Start). The whole card is a
  button; "Create new playlist" is an outlined card in Yours. Rendered by `renderRoutineList()`.
- **Mini games** (`#mini-ex` overlay: How-to-play, Fallacy difficulty picker, Patience length
  picker, result): same sheet grammar. Pickers (`.fallacy-difficulty-option`,
  `.patience-picker-option`) are r16 cards, selected = light. Result = eyebrow + h2, a metric card
  with a 48px number, left-aligned stat rows, 2-col actions (light Play again, quiet Done).
  `.difficulty-reward` and `.mini-result-coins` are hidden. Fallacy answer rows r12 `#1c1c1c`.

**Scope rule (owner, 2026-12-09):** in-play exercise screens (N-Back grid, RRT trial, MOT field,
etc.) are not restyled. Only settings sheets, dialogs, pickers, summaries and pages are.

## The one flashy element

**Measurement box** (`section.brain-measure` on My brain › Overview, owner 2026-12-15): the only
place that breaks the no-gradient, no-glow rule, on purpose. A short strip at the full width
of the Activity card (owner: 60% was too narrow and too tall). 1.5px border =
`conic-gradient(from var(--bm-angle), #32353c 0–100deg, #566079 160deg, #a3aecb 215deg, #eff0f3
255deg, #b8aee8 290deg, #5e5880 330deg, #32353c)`: a grey hairline with one soft, faintly cool
light travelling round it once per 6 s via the registered property `--bm-angle` (the first
version was a rainbow; owner: too colourful). The same gradient blurred 16px at 30% opacity sits
behind it as a halo, so the glow follows the light (`.bm-glow`). Body `#1c1c1c` r14.5, padding 18/24, one row:
figure | text | CTA. Figure: `#222` r12 tile, 13px "Brain age" label, 40px number; untested it is
two digit reels blurred 4px (GPU-promoted; owner asked for less blur) that rest 0.42 s then glide 0.98 s with
`cubic-bezier(0.45, 0, 0.55, 1)` every 1.4 s (offset delays). Text: eyebrow "Cognitive
measurement", 20px/500 title, one 15px line of copy. CTA: 40px light pill, label only (kled pass 2026-12-16 dropped the arrow), scale 0.98 on press ("Reveal my brain age" / "Measure again"). Under
600px the CTA drops to a full-width row. Reduced motion stops both animations.
Its floating sibling, `.bm-float` (fixed, right 24px, bottom 40px), shows on every page but My
brain and hides on the landing, in exercises and during the test: same ring at r16 with a 14px
halo and a drop shadow, 60px `#262626` tile with a 28px number (reels blurred 3.5px until revealed),
"Brain age" over "Find out yours →" (opens Measure) or "Open My brain →"; lifts 2px on hover,
fades up on arrival; hidden under 600px. The ring variable is declared per element (it reads
`--bm-angle`, so it cannot sit on :root). Its third use (owner, 2026-12-16) is the curve card on My brain › Measure (`.mz-stage`,
8 s turn, 22px halo at 22%). Do not reuse the ring anywhere else.

**The measurement's button, iPhone app**: `.cogniGlowPill` in Theme.swift. Dark like the
measurement box (card grey, near-white label, 10pt corners) with a 1.5pt hairline, the ring's
light travelling round that edge on a 6 s cycle, and a faint halo of the same light behind
(drawn along the path, not as a conic gradient, which on a long thin button lights the whole
top edge at once). The owner picked it from four shown side by side on Home (2026-12-28); the
three fills before it all missed: a light on the rim of the white button ("i meant like a
gradient feel type of thing"), a mesh fill ("too cloudy"), a pale blue-to-lavender gradient
("i really dont enjoy this design"). Do not go back to a light or pastel fill. Used only for
the measurement's main action: "Start the measurement" and "Start a new measurement"
(`onCard: true` there, one grey lighter because it sits on a card). Inside the
travelling-light box itself ("Find out yours" under the brain age arc on My brain) the button
is the quiet grey one: the box carries the light, and a second light inside it would be a border in a border.
Every other primary button stays the plain white pill. Not on the site.

## The token and the Shop (iPhone app, owner 2026-12-28)

The app's currency is the **token**: a **gold coin with an hourglass** pressed into it, seen
slightly from above so its edge shows (`Token.swift`; drawn in code, original art, never an
image; under 22 pt it drops the rim lines and the glint). The word is still "tokens". With the
result rings' green, yellow and red, this gold is the only colour in the app.

History, so nobody repeats it. Black and white first: a round coin with a C was the copyright
sign; a round coin with a hexagonal hole was "not just a regular coin ... i dont want a coin
look ... the hexagon isnt bad though"; a hexagon shaded as a cube was "i dont like the cube"
within the hour; a flat solid hexagon was picked and lasted a few hours. Then the owner sent
another app's piles of gold hourglass coins ("maybe ill try like a coin look ... the coins having
like a time icon is also a decent idea"), was shown four black and white coins and answered "ill
go with custom made gold coin design", and from four gold ones (flat, thick, thick with a clock,
a gold hexagon) picked the thick round one by dialog. Do not copy the other app's coin art.

Every amount is shown as the mark plus the number (`TokenAmount`), never a bare number: a bare
"1 min / Screen time" and "earns 3" made the owner ask what they meant.

Rules of the economy (owner, 2026-12-29: "it will be counted per trial, and different exercise
trials amount to different amounts"): every finished trial pays its exercise's rate (`TrialPay` in
ExerciseKit.swift, 2 to 15 tokens, about 40 to 60 a minute), also in a run ended early. The daily
goal is 800 tokens' worth of trials, which is exactly one **Daily detox** (its blocks run for set
trial counts, and lives do not end them); reaching it pays +400 once a day. 20 tokens buy 1
minute: 5 / 15 / 60 minutes cost 100 / 300 / 1,200, so a full day buys the 60. Big numbers on
purpose: "300 coins for 15 minutes is much more satisfying than 15 for 15".

The Shop is screen time and nothing else (owner, 2026-12-29: "lets separate the screen time
area"): coins (top left) and day streak (top right) as plain bold figures (`CornerFigures`, the
same on Exercises), three unlock cards, Buy (the one white button), the locked-apps box. No
navigation bar, no headings. A tap on empty space lets go of the picked card.

**Locked apps** (owner: "a blocked apps visibility thing"): the locked-apps box shows the real
icons of the chosen apps, darkened with a small white lock while blocked, full colour while
unlocked; six at most, then "+N". No ice, no mascot.

**Unlock cards** (replaced the price rows; owner sent a picture of coin-pile cards, "can you do
design like this for buying the time"): 5 / 15 / 60 side by side, each a pile of our own coins
that grows with the minutes (`TokenPile`, drawn in code), the price, and the minutes on a strip
along the bottom. No card is picked at first; a tap picks one (taller, white strip), a second tap lets go, and buying clears it. Buy is dim until one is picked. One white **Buy screen
time** button under them buys the picked one, with no further question; Train above is a quiet
button so the page has one white one. (A white middle card that could not be moved was "always
selected" to the owner.) Barely visible white rays behind the piles (`SunRays`, 11% at most; gold ones were "wayy too strong"). No blue: the app stays black, white and gold. Too few tokens: price, minutes and Buy
dim, the piles stay bright. Keep the cards short (66 pt pile, 34 pt strip) and low on the page.

## Result rings (iPhone app, owner 2026-12-28)

The owner sent two looksmaxxing-app result screens (a photo over a grid of score rings): "after
a test this is the first thing you see its simple and vague but attractive ... 6 [circles] can
do", for marketing as much as for the app. So a result is always shown as rings
(`Assessment/ResultOverview.swift`):

- **`ResultRings`**: the IQ in one large ring with "IQ" under the number, one line saying where
  it stands ("Top 21%", or "Higher than 34% of people" below the middle), "Brain age N" when the
  age is known, then the six abilities as small rings, three to a row, one plain word under each
  (Verbal, Logic, Spatial, Numbers, Memory, Speed). The number in a small ring is the ability's
  score on the IQ scale. A ring is as full as the share of people the score beats, so average is
  half a ring.
- **Colour**: the arc is green, yellow or red by where the score stands ("color on the rings of
  green, yellow and red", owner, after a first all-white version): green from 110, yellow for the
  average band 90 to 109, red below 90 (`RingTone`). The track stays dark grey; numbers, labels
  and the standing line stay black and white. These are the system green, yellow and red
  (`cogniHigh`, `cogniMid`, `cogniLow` in Theme.swift) and the **only colour in the app**: do not
  use them for text, buttons or anything that is not a score. A ring has its final colour from
  the start of the reveal. The blurred example blends between colours as it drifts and its
  made-up results include one red and a few yellow so all three show.
- **Weight**: thick rings (15 pt on the 188 pt IQ ring, 9 pt on the 84 pt ability rings) carry
  **bold** numbers, semibold labels and a bold standing line. The first version had light and
  regular numbers: "looks a bit clunky ... everything feels like thin". Thin lettering inside a
  thick ring is the clunk; the owner picked bold over bold-rounded and over a bare big number.
- **After a test** (`ResultOverview`, full screen): only the rings, with Done (white) and a quiet
  "Full report" beside it that pushes the detailed report. The reveal takes about 2.3 s: the IQ
  counts up as its ring fills, the six follow 0.09 s apart, then the words fade in; one clock
  drives numbers and rings. A ring shows no "0" before its turn. Reduce Motion shows it finished.
- **Measure page** once measured: the same rings at 0.8 size in the top card (owner, by dialog),
  in place of the IQ / brain age / percentile tiles and the bars panel.
- **Start page** (`ResultPreview`): the same rings with made-up numbers blurred out, in the
  travelling-light box ("a blurred example like view of this ... before starting the
  measurement"). Rings and labels stay sharp; only the numbers are blurred (blur = 0.17 × the
  number's size).
  - **Layout is the real result's**: IQ ring on top, the six under it. Its size is set by the
    box's height, so the page gives the box all it can (12 pt card padding, tight gaps): 112 pt
    and 62 pt rings on an iPhone 17 Pro. The owner found it "too small"; a version with the six
    down the sides was a quarter bigger and got "whyd you change the layout design?". To make it
    bigger, find height on the page (ask before cutting anything), never rearrange the rings.
  - **Motion is a glide** (picked by dialog over rings refilling from empty and over none): every
    4.6 s the rings slide to the next made-up result, the IQ ring first and the six 0.09 s
    apart, on a damped-spring curve with no overshoot; a ring's colour turns as its value
    crosses 90 or 110; the blurred number cross-fades. Full frame rate. The first motion was
    "dogshit": all rings at once, 30 frames a second, colours cross-fading through brown,
    numbers snapping. Reduce Motion shows one still result.

## In play and results (iPhone app, owner 2026-12-29)

- **Difficulty**: not shown for now ("for now remove the arrows"). Last form: one, two or three
  arrows up in green, yellow or red (`DifficultyIcon`; picked over a small arc and dots). Turned down before it: four white bars,
  the coloured word, a stock dial ("this icon is dogshit": too fiddly at 20 pt).
- **Answer trail** (`AnswerTrail`, CCT and RRT): the last eight answers as 28 pt solid discs with
  a tick or a cross, an open ring for the one awaited. Thin outlined pills were too weak.
- **Progress line**: a rounded 4 pt track in its own strip under the top bar. It must never touch
  the close button.
- **Result**: exercise name, headline, what the number is ("Score"), the number in 76 pt bold,
  then the badge ("First result" white with a star, "New personal best" gold with a trophy), which
  springs in and catches one glint. No exercise icon, and the headline is said once.
- N-Back's centre tile is empty: no brain in it.

## Exercises page (iPhone app, owner 2026-12-29)

One page, no title and no Exercises / Playlists switch. Top to bottom: the corner figures on
a line of their own (beside the arc was "too crammed"); with air around it, the training arc with today's share as a big % and the +400 badge (the bar runs grey to white at its
tip, a gold one was turned down; the empty track is plain grey); a white **Daily detox** button
that starts the detox at once (it is exactly 100%); the person's own playlists as a sideways row
of 80 pt cards with a "+" card, each with a cover made of four of its exercises (`RoutineIcon`),
or one "New playlist" row while there are none; four equal category chips on
one line, All / Memory / Focus / Logic, each exercise in exactly one ("instead of a billion
categories"); the tiles.

## Exercise tiles (iPhone app, owner 2026-12-29)

Two tiles to a row, 170 pt tall, 22 pt corners. **One surface, lit**: near-black, soft white light
from the top right corner (20%), a faint pool of light behind the icon, the icon white at the top
falling to 45% at the bottom with a soft glow, a 1 pt edge that goes from 28% white at the top to
5% at the bottom, the name in semibold at the bottom left. Picked from three over a huge cropped
icon and over light coloured by category. What it replaced "didnt feel premium": flat grey, the
name centred on a second grey strip. The owner's reference was a brand board (one soft light over
everything, few words, no hard divisions); take that from it, not its purple.

## Exercise icons (iPhone app, owner 2026-12-28)

The coloured glossy emblems of 2026-12-26 are gone ("leave out the emblems and keep it
monochrome and maybe have more accurate like icon or image on them"); they are in git before
2026-12-28 if ever wanted. Every exercise and playlist now has one plain icon in the text
colour: no tile behind it, no colour, no shape code (`Exercises/ExerciseIcon.swift`).

- Where a stock symbol says little, the icon is the exercise's own screen in miniature, drawn
  in code: N-Back is its 3×3 board with one square lit, Grid Memory a 4×4 pattern, Sequence
  Memory a board with a path through three squares, CCT its running sum "3+4".
- The rest are SF Symbols: RRT three linked points, ICT a raised hand, Mental Math plus/minus,
  Number Recall "123", Word Memory "Abc", Spot the Fallacy a speech bubble with "!", Patience
  an hourglass. A playlist uses its own symbol (Daily detox: the sun).
- Sizes (the square box; the picture fills about three quarters): 44 on cards, 60 on the sheet
  banner and How to play, 48 on the result, 28 to 30 in rows.
- A new exercise gets an entry in `ExerciseIcon.art`; prefer a miniature of its screen.
- An exercise's level is still the bars in the card's footer, its categories the text beside
  them.

## Chip rows (iPhone app, owner 2026-12-26)

Category and filter chips sit on **one line that scrolls sideways** (`ChipRow` in Theme.swift;
Exercises categories, Studies filters). History, so nobody repeats it: a plain sideways row
"doesn't really look scrollable", a fading edge "still doesn't feel scrollable", wrapping onto
two lines was not wanted either ("instead of this stacking, have it scroll"). So the row says
it scrolls: it runs through the page margin to the screen's edge, the chips fade out well
before it, and while there is more an arrow stands on the cleared ground; tapping the arrow
moves the row on. The left edge fades once the row has moved.

## Page grammars

- **Exercises** (`.exercise-page`, kled opportunities): centred 24px/500 title, 36px to the chip
  row, 2-col grid (max 1152px), cards r16 `#1c1c1c`; body = tags / 18px/500 title / one-line
  16px `#5c5c5c` copy; footer 52px `#222` with 6px tier bars (on 12px `#dcdee4`, off 8px
  `#454545`, gap 6) + label + minutes. Markup `.opp-head / .opp-chips / .opp-chip[data-opp]`,
  `.opp-grid#lib-grid > .exercise-card > .opp-body + .opp-foot`. `wireLibrary()` filters by
  domain chip; the Playlists chip is `#open-routines`. The `.opp-*` rules carry `!important`
  for display and alignment because the old `.exercise-card` rules centre text.
- **Studies** (`.studies-page`, `/studies`, kled datasets): hero band `#1c1c1c` r16, 56/48px
  padding, 48px/400 title max 560px, 18px `#969daf` copy, light + quiet (`#262626`) 40px buttons;
  three featured cards with CSS radial-gradient thumbs (160px r12), 20px/500 title, 15px copy,
  wrapping tags (domain + design); head row = 28px/400 title + domain chips + `#5c5c5c` count;
  grid reuses the Exercises `.opp-*` rules (widened to `:is(.exercise-page, .studies-page)`),
  card titles clamp to two lines, footer link in light; `#5c5c5c` disclaimer note. Data:
  `STUDY_DOMAINS`, `STUDIES` (`{ d, design, n, title, authors, year, journal, doi }`),
  `STUDY_FEATURED`; `renderStudies()`, `showStudies()` (no auth gate). The shell `.hero` header is
  hidden on `.studies-open` like on `.exercises-open`.
- **My brain** (`.profile-page`, `#brain-head` segmented pill Overview / Measure / Progress):
  flat `--surface` cards r16, 13px muted eyebrow + 16px/500 title, regular-weight numbers,
  hairline-separated metric columns, light-pill active tile. Overview hero = `pre.ascii-brain`
  (`window.asciiBrain.mount(pre)`, 100×34 chars, one turn per 28 s, still under reduced motion;
  needs `max-height:none` because an old rule caps `pre`), name, promo card as a normal
  `--surface` card with a light button when untested, 53-week Monday-first year grid in GitHub's
  dark greens by sessions/day. Selectors are prefixed `html.mode-pro .app-shell.profile-open
  .profile-page` to beat iq.css `!important` rules; every auto grid inside is clamped with
  `minmax(0,1fr)`.
- **My brain › Measure, untested** (`.iq-hero.mz` from `renderMeasurementSales()`, owner
  2026-12-16: nothing under a scroll): two columns (0.95fr / 1.1fr, max 1180, gap clamp 32–72),
  `min-height: calc(100dvh - 184px)`, sizes clamp on `vh` so it fits a 738px-tall window with
  no scroll. Left: 36–64px title, lede, parts card, 40px light "Start the measurement", note.
  Right: `.mz-stage` = the brain-age ring around a `#1a1a1a` card: "Where will you land?" +
  `#5c5c5c` scale note, the IQ curve (`iqCompareHtml({ live: true })`: line draws in 1.6 s, area and
  public-figure marks fade up staggered, "You ?" ghost bobs, one light dot scans the curve via
  SVG `animateMotion` every 9 s), then three `#222` r12 tiles (IQ, Brain age, Six abilities)
  with blurred rolling digits / bars. Reduced motion stops all of it. Under 960px one column.
- **Landing** (`.landing`, dark on its own tokens regardless of theme): header = COGNI spaced-caps
  wordmark + muted nav (one active link) + Contact + light pill; 32px announcement bar; hero text
  centred; primary "Start improving" light pill; "Explore services" grey with kled's measured hover
  (about 350 ms: right arrow leaves, left arrow arrives, label slides 16px, fill darkens one step,
  done with two pseudo-elements). Texture = `canvas.landing-field#landing-field` driven by
  `public/landing-dots.js`.

## Motion

- **Landing skyline** (`landing-dots.js`): halftone skyline after kled's hero. Pitch 6px, dots
  1–4px, height 760, 30 fps, max alpha 0.38 (alpha `0.14 + v·0.45`), size `1 + v·3.2`. Lanes 2–11
  cells wide with occasional 1–2 cell gaps; each lane's level drifts on seeded value noise
  (`t·0.085`), blocks 3–9 rows fade on their own clocks (`t·0.18`), per-cell shimmer (`t·0.9`) and
  a slow sweeping wave `0.82 + 0.18·sin(k·0.05 − t·0.9)`. Mask: clear ellipse under the headline
  `rx = max(380, W·0.42)`, `ry = H·0.42`, denser toward the sides, fades from 62% height. About
  4 ms per frame. Pauses when hidden or off-screen; still runs under reduced motion (owner's
  call). Debug: `window.__landingDots.renderOnce() / cells() / lanes()`. The SVG dot tile stays
  as the no-script fallback (`.landing.has-field::before` hides it).
- **ASCII brain** (`ascii-brain.js`): `TURN = 2π / 28000` per ms. 20 fps, pauses off-screen.
- **Advanced fold**: see above. Everything else: 150 ms colour transitions, no scale on press
  except kled's 0.97 where it was measured.

## CSS architecture and gotchas

- Load order `styles.css → luxe.css → battle.css → iq.css → lab.css`. The older sheets carry
  `!important` at (0,4,x)/(0,5,x) specificity, so playbook rules use
  `html.mode-pro[data-theme] ...` prefixes and `!important` where needed.
- Forcing `display:flex/grid !important` on old components re-shows `[hidden]` elements; always
  pair it with `[hidden] { display:none !important }`.
- `summary::-webkit-details-marker` must be hidden when a custom chevron is used.
- Paths are one segment deep; `index.html` loads assets by relative URL.
- Routing: `routeTabToPath { exercises, assessments:"/measure", statistics:"/brain", progress,
  studies:"/studies" }`, `routeTabHandler` (`brain`, `progress`, `studies`), `sectionOpenClasses`
  (`exercises-open`, `studies-open`, ...). `[data-site-tab]` clicks call `enterApp()` then the
  handler; `.site-rail-nav` is moved into `#site-topnav` in pro mode.

## Less UI (owner's rules, 2026-12-23, web and app)

The owner shared a list of the corrections people make most often to
machine-made UI and wants it followed. In our words, the parts that apply:

**Text**
- Cut every word the user can act without. No sublabels that explain the
  obvious, no slogans or cute headings: plain, literal copy.
- One name per concept everywhere. No codebase or science jargon on screen
  (no CHC codes, no internal ids).
- Each fact once per screen. Buttons name the exact action.
- Do not join words with separators ("a · b", "a | b"); lay them out instead.

**Less**
- As little on screen as the job allows. Delete counts, timestamps, tiles and
  bars the user cannot act on. Hide a section that does not apply yet.
- Fewest borders, never nested. No coloured left borders.
- A badge only for an exception the user must notice, never the default state.
- Colour only for meaning. No decorative icons, no sparkles.

**Layout and behaviour**
- Related things close together, clear gaps between groups. A control sits
  next to what it changes.
- One dominant element and one filled primary button per screen.
- Reserve space so nothing shifts on load, hover or selection.
- Whole rows are tappable. Long lists show a summary first.

**Process**
- For a large redesign, show about three structurally different options and
  wait for a pick before coding.
- Critique the screen and delete more before showing it. Remove the dead code
  behind anything removed.
- A change to one page goes to its sibling pages too.

**Where this meets the kled grammar**
- The travelling-light border on the measurement box is the owner's own
  request and stays (see "The one flashy element").
- Mono-caps eyebrow labels and "·" separators are kled grammar. Owner's
  decision (2026-12-23): **the iPhone app drops both, the site keeps them.**
  In the app `Eyebrow` and `Pill` are plain sentence-case labels, lists are
  joined with commas, and an eyebrow that only repeats the heading under it is
  deleted. No mono font, no CHC codes on screen.
- Primary buttons stay white on dark (owner looked at slate, grey, violet and
  outline and chose "the original", 2026-12-23).

## Checklist before shipping a surface

1. Radii: 10 / 12 / 16. No 999px pills, no borders on cards, hairline only on dialogs.
2. One light action per surface; everything else quiet.
3. Eyebrow 14px/500 `#969daf` sentence case; title 24px/500 `#dcdee4`.
4. Tags carry an icon only when they name a domain.
5. Nothing white-inverted on the dark app.
6. Compare with the matching kled screen side by side at the same width.

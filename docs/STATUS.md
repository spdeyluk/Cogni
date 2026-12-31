# Cogni — status, open decisions, decision log

Last updated: **2026-12-16**. Append to this file at the end of every working session.
Newest first inside each section. Dates are absolute.

## Live now (web, https://getcogni.app)

- **Landing** (root URL for everyone; signed-in visitors get an "Open the app" button): kled dark
  page, COGNI spaced-caps wordmark, muted nav (Training · Studies · FAQ), 32px announcement bar,
  light-pill primary "Start improving", grey "Explore services" with kled's measured arrow hover,
  hero texture = animated halftone **skyline** canvas (`public/landing-dots.js`).
- **Top bar tabs:** My brain · Exercises (text only, no icons). Studies is not a tab: it sits in the
  sidebar's Explore list (above Leaderboard) and in Settings › About (phones have no sidebar). Sidebar closed by default
  (key `cogni.rail.v2`), expand button is a plain panel icon with no ring.
- **My brain** (`/brain`, `/measure`, `/progress`): one page, segmented sub-tabs Overview /
  Measure / Data. Overview = rotating ASCII brain (`public/ascii-brain.js`, one turn per 28 s),
  name, a "take the measurement" card when untested, GitHub-style year grid of sessions, stats.
  Between Edit profile and Activity sits the **measurement box** (a short strip, full Activity
  width, grey border with a travelling light): a blurred, rolling "Brain age" tile that a sitting reveals,
  one line of copy, "Reveal my brain age →" / "Measure again" on the right. Every other page has
  a floating card in the bottom-right corner (`.bm-float`, same ring). Brain age = `brainAgeEstimate()` in main.js.
  Measure = the cognitive measurement: About you (4 questions, first time) + the IQ test, one
  6-subtest battery, no Mini / Full choice (2026-12-15). Untested, the page is only the hero
  (title, parts, Start, a one-line note) and the IQ curve; the example report, How it works,
  What your report shows and Why it helps sections were removed (owner: useless). Data (`/data`, old `/progress` redirects)
  = the training record per exercise, **locked for free members** (`dataTabUnlocked()`: Pro /
  access code / owner; a tester walk is free) behind a Cogni Pro card; the only paid surface.
- **Exercises** (`/exercises`): kled "opportunities" grid. Domain chips filter; the "+ Playlists"
  button (outlined, reads as create, 2026-12-15)
  opens the Playlists dialog (cards in the same grammar, own playlists get Edit, a "Create new
  playlist" card). Routines are called **playlists** in all user-facing copy; code still says
  `routine`.
- **Exercise settings sheets, How-it-works dialogs, Advanced settings fold, Quit dialog, Round
  summary, mini-game pickers and results** all follow `design/UI-PLAYBOOK.md`. In-play screens are
  untouched by design.
- **Studies** (`/studies`, no sign-in needed; reached from the landing nav, sidebar Explore and
  Settings › About, not a tab): kled "datasets" grammar, hero band, three featured
  papers, domain chips, **79 verified papers** (array `STUDIES` in `src/app/main.js`), disclaimer.
- **Accounts:** Supabase auth (email, Google, Apple), state sync (`user_state`), handles and
  friends. Everything is free: `webPlanUnlocked()` returns true, all Pass/pricing surfaces hidden.
- **Payments:** Stripe Payment Link + `stripe-webhook` edge function are wired and were verified
  end to end on 2026-11-27 and 2026-11-28 (purchase → `entitlements` row → unlock; cancel → free in
  2 s). Dormant while everything is free. Live price is USD 15.99/month ("Cogni Premium").
- **Tester mode:** `?tester=1` makes the window a fresh guest with a bottom-left chip (Restart /
  Turn off). Every update message ends with `https://getcogni.app/?tester=1`.

## iOS app (ios/Cogni, native SwiftUI)

- Since 2026-12-17 the app has the site's structure in native components; since 2026-12-19 the
  tabs are **Home · My brain · Exercises** (owner). Home (`Screens/HomeView.swift`): greeting +
  date, streak in the top bar; a ring hero (72 ticks fill with today's minutes against the
  20-minute goal, a slowly turning dot orbit, brain age in the middle, blurred + "Find out yours"
  until measured; the blurred number rolls digit by digit (`RollingDigits` in Theme.swift: each
  digit its own reel on a fixed pseudo-random schedule: uneven waits (ones 0.35-1.5 s, tens
  1.3-3.4 s), spins of 1-5 places, fast start and a soft stop with a small capped overshoot;
  soft edges, 20-59; owner wants individual digits, smooth, not robotic)) with Start for the next recommended exercise; the **Screen
  time** points card; the retest card when a measurement is due; Recommended (the site's
  homeRecommendedIds: N-Back, RRT, Mental Math, Fallacy; done today sinks with a check).
- **Ring bonus (2026-12-19, owner chose "Full ring pays a bonus"):** closing Home's ring (20 min
  trained in a day) pays +100 points once per day, derived from the training record
  (`AppModel.goalBonusPoints`, no storage). The run that closes it shows "Ring closed: +100 bonus
  points" on its result screen; back on Home the ring glows, a haptic plays and a "+100 bonus
  points" pill shows for a few seconds. Subline: "Close the ring for +100 bonus points".
- **Screen time for points (2026-12-19):** the site's economy (`ScreenTime/ScreenTimeModel.swift`):
  every finished exercise pays its points (the old XP, now called points everywhere), 5 points
  = 1 minute, unlocks of 15/30/60 min (adds to a running unlock), 3 h a day at most, no refund
  for locking early. Balance = points earned by saved sessions − spends (UserDefaults
  `screenTime.spends.v1`). Blocking is real Family Controls: "Choose apps to lock" asks for
  Screen Time access and opens the FamilyActivityPicker; ManagedSettings shields them; an unlock
  lifts the shield and starts a DeviceActivity window; the **ShieldMonitor** extension target
  (`ios/Cogni/ShieldMonitor`, bundle `com.spidey.cogni.shieldmonitor`) re-shields when it ends.
  Shared code in `ios/Cogni/Shared/ScreenTimeShared.swift` (app group `group.com.spidey.cogni`),
  entitlements `ios/Cogni/Cogni.entitlements` + `ShieldMonitor.entitlements`. Only works on a
  real iPhone (the simulator can't shield); not yet tested on a device. App Store builds need
  Apple's Family Controls (Distribution) approval. Tabs use
  system Liquid Glass bars, kled Lab theme in `Theme.swift`, everything
  free). My brain has a segmented Overview / Measure / Data: Overview = profile hero + Edit
  profile sheet, brain-age card, activity year, "Where your practice goes" (empty until exercises
  run); Measure = the site's measurement (About you → board with the lifestyle questions and
  the 6 Mini subtests in any order, one sitting each, Get results, End test; `Model/Measurement.swift`
  ports the minutes, survey questions and brain-age maths); Data = training record (zeros for now).
  Exercises = "Explore exercises" with the site's category chips, tags, tier bars and Playlists
  (Presets / Yours). Studies = the site's 79 studies (`StudiesView.swift`), pushed from Settings ›
  About, not a tab. Settings (old Profile) is a sheet behind the person button. Plan tab, Mini/Full picker and IQHomeView are gone.
- Native IQ test: `scripts/export-item-bank.mjs` → `Resources/assessment.json`; `Assessment/` has
  the 2PL EAP IRT runner, scoring port, Canvas glyph renderers, result screen; sittings persist in
  Application Support `sittings.json`. Verified end to end on the simulator (2026-12-09).
- **Exercises play natively (2026-12-19):** all 12 site exercises in `Exercises/Games/`, ported from
  `src/app/main.js` / `src/core/exercises/` (rules, timings, adaptivity, scoring, settings screens).
  `Exercises/ExerciseKit.swift` = the contract (`ExerciseGame`, `ExerciseContext`, `ExerciseOutcome`,
  saved `ExerciseRecord`s in Application Support `exercise-sessions.json`, XP = the site's coin rule);
  `ExercisePlayer.swift` = how to play → setup → 3-2-1 → game → result, playlists back to back;
  `ExerciseRegistry.swift` maps ids to games. My brain (streak, XP, activity, practice) and Data
  (training record, progress sparklines) read the real sessions. Own playlists: builder in
  Exercises › Playlists, saved in UserDefaults. Fallacy bank bundled by `scripts/export-fallacy.mjs`.
- Dark mode = the site's dark tokens (neutral #161616/#1e1e1e/#282828, near-white primary with dark
  text). Onboarding beats and the dot-matrix texture are gone (site dropped its intro 2026-12-15).
  Screen Time row hidden until shielding exists. The paywall is reachable only with `-paywall 1`.
- Not built: Supabase auth + sync (proposal: email-code sign-in, read the web snapshot first, the
  phone's own data in a separate table; needs owner OK for the auth redirect URL and the table),
  Screen Time shielding (needs the Family Controls entitlement)
  (Family Controls entitlement + DeviceActivity extension; reference files in
  `ios/reference-capacitor-app`), StoreKit 2 (parked), App Store Connect submission.
- Build and screenshot recipe: `docs/OPERATIONS.md`.

## Chrome extension (extension/, v0.2.9)

- Distraction tools, rebuilt 2026-12-16 on the owner's brief ("disabling thumbnails on youtube,
  or youtube shorts ... removing colour from thumbnails ... removing views or comments ... just
  distractions", then X, TikTok, Instagram). YouTube 15 tools, X 9, TikTok 7, Instagram 6; the
  list is in `extension/README.md`. The v0.1 site shield is gone (owner didn't want it).
- Popup modelled on the NordVPN extension popup (owner's reference): icon rail per site, search,
  pause, hero card with "Hide every distraction", quick switches, grouped lists. Kled palette.
- Icons have rounded corners (owner asked). Loaded unpacked in the owner's Helium.
- YouTube verified live in a throwaway headless Helium. X verified logged in on 2026-12-16 after
  the owner reported "the twitter features dont really work at all": X had shipped a rebuilt web
  app with no data-testid markers, so every X rule was rewritten (v0.2.1). Instagram and
  logged-in TikTok selectors are still unverified, except TikTok's side menu (following list,
  Following avatar, badges), verified logged in on 2026-12-16.
- X serves two layouts: the rebuilt app (aside / section cards) and the old one
  (data-testid="sidebarColumn", plain div cards). Rules cover both since 0.2.6.
- The owner's Helium still ran a pre-0.2.2 build on 2026-12-16 (no self-update worker): it
  needs one manual reload on chrome://extensions. Claude can't do it (extension tools are
  blocked on chrome:// pages).
- Owner: X notification badges matter most to them, so X badges are on by default (0.2.2),
  including the account-button dot. Self-update added the same day: the unpacked install
  reloads itself and the site tabs when files in `extension/` change (needs Developer mode).

## Not started

- **Chrome extension: sync and listing.** v0.2 (distraction tools) is built, see above. Not
  built: sync with a Cogni account, schedules, the Chrome Web Store listing (needs the owner's
  developer registration).

## Open questions for the owner

1. Chrome extension: which tools to add next, and whether X / Instagram / TikTok hide correctly
   when logged in.
2. iOS: dark only like the web, or keep light?
3. PP Neue Montreal: buy Book + Medium and drop the woff2 files into `public/fonts/` and the iOS
   target, or keep Inter / SF Pro?
4. Brain age formula: currently the mean of the fluid, visual-spatial, working-memory and speed
   index scores, read against the age-band midpoint, 6 years per 15 points, capped at ±10 years.
   A product choice, not a validated scale. Keep, retune, or anchor to published age curves?
5. **Cognitive measurement, next parts.** Built 2026-12-15: no Mini / Full; the measurement is
   About you (4 questions, first time) + the IQ test (the 6-subtest battery). Which further parts
   join it (attention, reaction time, ...) is the owner's call. **Data tab content:** today it is
   the training record; the owner wants "all the most complicated data", to be scoped.
6. Offered, unanswered: show headline effect sizes on study cards; a search box on Studies; a
   calmer landing wave; fix the inverted "top 90%" IQ percentile copy on My brain; year-grid
   greens by minutes instead of sessions; rename the Stripe product "Cogni Premium" → "Cogni Pro"; delete the unused
   August Stripe secret key.

## Known issues

- `npm test`: 118 tests, 116 pass, **2 fail** in `test/catItemBank.test.js` (item `mx-c01` has
  provisional difficulty b = -2.6, the test's floor is -2.5). Pre-existing; decide whether to
  relax the floor or re-estimate the item.
- `[data-theme="light"]` CSS rules remain in the stylesheets as dead code. The `.ob-*` beat rules
  are dead since the web intro was removed; `.web-onboarding` is NOT dead (the about-you and plan
  survey overlays reuse it).
- Deep links must be one path segment (`/brain`, not `/brain/progress`): `index.html` loads assets
  by relative URL. Legacy paths `/measurement`, `/profile`, `/brain/measure`, `/brain/progress`
  redirect.

## Next steps (owner's rough order)

1. Chrome extension: retune selectors from the owner's logged-in checks, more tools, Web Store.
2. Supabase sync of sittings on iOS; iOS exercises; Screen Time shielding.
3. Buy the font licence, drop in the files.
4. StoreKit 2 (parked), App Store Connect.

## Decision log

- **2026-12-19** Home hero is a ring with the brain age in the middle, and points buy screen time
  (owner: "a cool visual like ring thing and the brain age in the middle", "the system where you
  get points to unlock more screen time"). Ported the retired Capacitor app's Family Controls
  code; added the ShieldMonitor extension target to the pbxproj by hand (the only pbxproj edit;
  files still come from synchronized folders). XP renamed to points in the app.
- **2026-12-19** iOS tabs are Home · My brain · Exercises (owner: "for the mobile app a home page
  then my brain and then exercises"). The web keeps its two sections. Home opens by default;
  "take the test" from Home or Studies switches to My brain › Measure (My brain clears the
  request a turn later so the root sees it). `-autoplay` runs are never saved.
- **2026-12-19** iOS: every exercise playable (shared player + 12 native ports), fake sample results
  and invented friends removed, real session records drive My brain and Data, playlist builder,
  site dark palette, onboarding intro removed. Owner's Mac overheated with five parallel helpers:
  run at most two, no helper simulators, `xcodebuild -jobs 2`. Merge fixes: dynamic colours must be
  `nonisolated` (UIKit resolves them off the main thread: Mental Math crashed), never hang `.task`
  on a `Group` that can be empty (Fallacy never started). Site copy corrected to the real rules
  (25 reaction trials, 20 math questions, five lives). Open: the site's RRT generator can key the
  wrong answer (about 1 in 4 two-premise linear trials, per the iOS port's check); iOS redraws
  those trials, the site still needs the fix.
- **2026-12-19** Studies is no longer a tab (owner: "have studies somewhere but i dont want it as
  the third tab"). Web: out of the top bar, into the sidebar's Explore list (lit while open) and
  Settings › About; `/studies` and the landing nav link stay. iOS: two tabs (My brain, Exercises);
  Studies is a row in Settings › About, its buttons close Settings and open Measure or Exercises
  (`AppModel.openExercises`).
- **2026-12-19** "You and your country" removed everywhere (owner: "remove the gloube and the
  country thing"): the globe card on web My brain › Overview and in the iOS app, the country
  upload after each sitting, the privacy-page country lines, and the files (`world.js`,
  `globe.js`, `geo-data.js`, `build-geo.mjs`, `public/flags/`, iOS `WorldCard.swift`, `geo.json`,
  `export-geo.mjs`). Still in production and harmless: the empty `country_scores` table and its
  two functions (`supabase/country-scores.sql`); dropping them needs the owner's OK.

- **2026-12-17** iOS matches the site's structure (owner: "match iphone app closer to site, Keep
  the UI same on the app though"): the site's sections, copy and flows, drawn with the app's own
  native components (system bars, `Theme.swift` cards and buttons, segmented pickers, sheets). The
  Plan tab is removed because the site has no plan; Profile became Settings behind the person
  button on My brain, like the site's account card. The measurement keeps the site's rules (any
  order, each subtest one sitting, lifestyle asked before results if skipped).

- **2026-12-17** Extension corner card: the download icon no longer runs its own dip animation
  (owner: "synced with the boxes hover animation and not look like a separate element"). The
  arrow is its own path; on hover it settles 3 units onto the tray line on the card's exact
  transition (transform 160ms ease) while the whole card lifts 2px.

- **2026-12-17** Daily check-in removed entirely (owner: "just remove the daily check ins
  ngl"): the card, the My brain tab dot and the Data insights built on it are gone, and
  `src/app/lifestyle.js` is deleted. The lifestyle questions inside the measurement stay (survey
  run "lifestyle", report section and retest changes). Any `cogni.lifestyle.v1` key a user saved
  today is simply unused.

- **2026-12-17** Daily check-in moved from Exercises to My brain › Overview, under the profile
  (owner: "i dont want daily check in there, maybe in mybrain? and a notification bubble there
  daily"). A red dot sits on the My brain tab and the Overview sub-tab until today's four
  answers are in; it comes back the next day (rechecked on window focus).

- **2026-12-17** Extension 0.2.9, TikTok (owner: "explore page on tiktok", "also live page and
  what not"). Separate switches: Explore (on), LIVE (on), Short dramas (on), Friends feed (off);
  each hides its side-menu row (`h2:has(a[data-e2e="nav-…"])`) and blanks its page with a note.
  TikTok dropped `<main>`: pages are the element right after the side-menu placeholder in
  `#app > BaseBodyContainer` (other children are fixed bars); LIVE is its own app in
  `main#tiktok-live-main-container-id`. For You moved to the same selector. Verified on the
  owner's logged-in TikTok by injecting the rules under a test attribute (the installed build is
  older and still needs its one manual reload).

- **2026-12-17** Lifestyle is a part of the measurement (owner: "i want the lifestyle things in
  the measurement", then "choose which one to answer first"). A "Lifestyle questions" row heads
  the test board; the person picks it or any subtest first. 10-11 tap screens in the About-you
  style (survey.js run "lifestyle"): sleep hours (required), time to fall asleep, how rested,
  last meal before bed, diet, heavy meals, foods most weeks, water, exercise frequency
  (required) + kind, short-form video (required). Answering marks the attempt (lifestyleAt);
  if every subtest is done without it, it is asked once before the result. Each sitting keeps
  `lifestyle` (snapshot); the report gains "Your lifestyle at this sitting" with real guidance
  only (sleep: Watson 2015 doi 10.5664/jcsm.4758; activity: WHO/Bull 2020 doi
  10.1136/bjsports-2020-102955) and what changed since the last sitting. survey_responses got
  `lifestyle jsonb` + `lifestyle_done_at` (applied). Daily check-in on Exercises stays.
- **2026-12-17** Button sweep (owner: "why do all buttons end up fucked like this"). Cause:
  styles.css, luxe.css, lab.css and iq.css each restyle buttons with !important, so a button
  can take its border from one file and its padding from another. End subtest (iq.css put a
  border back after lab.css zeroed the padding) is now a kled ghost; sidebar "+ New" is a kled
  mini button. A computed-style sweep over Measure, the board, a live subtest, Exercises,
  Playlists, the N-Back sheet, My brain, Data, Studies and the sidebar found nothing else.

- **2026-12-17** Daily check-in + lifestyle insights (owner pasted a "lifestyle metrics ->
  cognitive insights" blueprint). Built trimmed, on purpose: four taps (sleep, how rested,
  exercise, short videos) not twelve fields; check-in card above the Exercises grid (web, signed
  in), folds to one line once answered; stored in `cogni.lifestyle.v1` so it syncs with the
  account. Insights at the top of My brain › Data (`src/app/lifestyle.js`): each session is
  compared with the median of its own exercise's nearby sessions (practice gains removed), days
  split per factor, shown only at 10+ check-in days and 5+ sessions each side, with counts and a
  plain verdict (Welch t: 2.5+ clear, 1.5+ leaning). Left out of the paste: supplement dosing
  (creatine), diet prescriptions, the uncited [1]-[20] claims, week-one "+14%" figures, and the
  "2-week habit lock before training". Diet/late-meal fields can be added later as optional.

- **2026-12-17** "You and your country" card at the end of My brain › Overview (owner approved
  the honest version of the country idea and asked for kled's globe). Only Cogni's own results:
  no national-IQ tables, no ethnicity. Table `country_scores` (one row per member: country,
  latest score, taken_at; RLS own-row only) via `supabase/country-scores.sql` (applied).
  `country_score_stats()` (anon + authenticated) returns people per country and an average only
  at 20+; `country_score_rank()` (authenticated only; anon revoked explicitly because Supabase
  grants new functions to anon by default) returns the share below a score, also only at 20+.
  Country = browser time zone via IANA zone.tab (never IP), changeable, "Leave me out" deletes
  the row; tester mode never uploads; the owner IQ reset deletes it. Globe: `src/app/globe.js`
  (canvas, our own code, kled's measured look: dark sphere, grey land dots, pills with flag +
  name + value and a pointer), data `src/app/geo-data.js` generated by `scripts/build-geo.mjs`
  from Natural Earth 50m (world-atlas, ISC) + zone.tab; flags `public/flags/` (flag-icons, MIT,
  LICENSE.txt alongside). Labels: up to 3, yours always, never overlapping. Privacy page updated.
- **2026-12-17** IQ chart labels share one row (owner: "why does the text have to stack"):
  labels may read left or right of their line; "You" is labelled beside its dot.
- **2026-12-16** End test dialog fixed (owner: "what the actual fuck is wrong with this UI"): the
  restart dialog had no form wrapper so the dialog padding missed it; soft focus ring on dialog
  buttons. Extension card stays off My brain (it sat on the End test button). Its download icon
  dips on hover (the 2px card lift had cancelled the old 2px icon drop).

- **2026-12-16** Corner cards: both now have an x that hides them for good on that browser
  (`cogni-brain-promo-hidden`, `cogni-ext-promo-hidden`). The extension card is thinner than the
  brain-age card (40px tile), shows a puzzle-piece extension icon instead of the Chrome logo, and
  a download icon instead of the arrow (owner asked). Both cards share one width (264px).
- **2026-12-16** Extension promo card (owner: "above this box have a similar promo box but for
  the extension"; "add a X to hide"). Stacked above the brain-age card, same size, plain hairline
  instead of the moving ring (the ring stays the measurement's signature). Chromium only; the x
  hides it for good on that browser (localStorage `cogni-ext-promo-hidden`). Opens a short sheet,
  since the extension isn't on the Chrome Web Store; the sidebar's Web Extension link opens it too.
  When the store listing exists, the sheet's button should become "Add to Chrome".
- **2026-12-16** Extension 0.2.6-0.2.8. X: old-layout side column hidden; Frontrun's "Trending
  Now" box (another extension's panel, forced visible from a shadow root) collapsed; a switch for
  the new posts pill (on). YouTube: side menu switches for Subscriptions, You, Explore / More from
  YouTube (off). TikTok: following list and ringed Following avatar (on), badges (on).
- **2026-12-16** IQ chart: Average adult, Kim Kardashian (~105) and Elon Musk (owner removed
  Mensa cut-off, Kasparov and Einstein). Kim Kardashian has no published score; online guesses
  mostly run 95-119, so ~105 is marked as an estimate. Celebrity names on a paid product's page
  carry right-of-publicity risk; the owner was told.
- **2026-12-16** Mid-test board (owner: "things are a bit unnecessarily wide"; didn't like the
  Browse the questions / End test buttons): 560px list beside a 340px panel, centred. Start and
  Get results are the 40px kled button; Browse / End are one row of ghost buttons. Eyebrow no
  longer names Mini/Full test.
- **2026-12-16** Owner idea, not built: compare your score with your country's or ethnicity's
  average, shown on a kled-style dotted globe. Claude advised against ethnicity outright and
  against published national-IQ tables; suggested comparing with Cogni users in your country
  once there are enough of them. Waiting on the owner.
- **2026-12-16** Buttons, studied against kled with measurements. Differences: (1) face: PP Neue
  Montreal Medium is 7.5% narrower than Inter, x-height 0.51 vs 0.55 em, word space 0.21 vs 0.28
  em; of 30 free faces Inter Tight came closest (width +1%), so button labels use
  `--font-button` (PP Neue Montreal → Inter Tight → Inter), loaded from Google Fonts. (2) colour:
  kled rests at #dcdee4 and brightens to #eff0f3 on hover with no transition; ours was reversed.
  Selected chips keep #eff0f3. (3) sheet Start buttons 44 → 40px. Fixed: hover set the text to
  #dcdee4 on a #dcdee4 fill on sign-in / onboarding / notification buttons. The exact kled look
  needs a paid PP Neue Montreal web licence; drop PPNeueMontreal-Book.woff2 and -Medium.woff2 into
  public/fonts/ and the existing @font-face picks them up (owner decides).
- **2026-12-16** Extension 0.2.5: X feed switch renamed "Hide the whole home feed" (short "Feed"),
  sidebar description names Live on X. The owner's browser was still running a pre-0.2.1 build (no
  marks, old X rules), which is why Live on X, the feed and the Chat badge still showed; it needs
  one manual reload, with Developer mode on so later versions arrive by themselves.
- **2026-12-16** My brain tabs: equal-width segments with one grey thumb that glides between them
  (320 ms, CSS `:has()` on `.is-active`, no JS). The pill moved 5px between tabs because the
  page scrollbar came and went (Overview scrolls, Measure fits); `html.mode-pro:not(.landing-active)`
  now always has `overflow-y: scroll` (`scrollbar-gutter` is ignored because the root has
  `overflow-x: clip`). Blurred teaser numbers (`teaserReels()`, used by the brain age box, the
  floating chip and Measure) roll in lockstep through fixed believable lists: IQ 92–128, brain
  age 15–61 (owner: free-spinning digits showed IQ 900s). Measure tile renamed "Abilities".
- **2026-12-16** Kled pass on buttons, icons and cards, and a one-screen Measure page. Buttons now
  follow kled's measured in-page button: 40px r10, 16px/500, tracking .02em, label set 1px high,
  no arrow icons, no lift; the landing's "Explore services" is kled's outline (1px #b9beca).
  Every `.lib-ic` icon is now a kled tile (deep tint of its colour, bright glyph, layered
  shadow) and exercise/study/playlist cards gained kled's 5% hairline and 2px tag separators.
  My brain › Measure (untested) is two columns that fit the window: copy + Start left, the IQ
  curve in a brain-age-ring card right (curve draws in, a light scans it, blurred IQ / brain age
  / abilities tiles). Specs in design/UI-PLAYBOOK.md. lab.css v=20261216-lab28.
- **2026-12-16** Extension rail uses the real site logos in brand colour (owner asked); shapes from
  Simple Icons (CC0). One-colour versions of the same shapes for the hero badge and watermark.
- **2026-12-16** Extension group buttons say "Turn all on" / "Turn all off" (owner found "Show all"
  misleading: it read like "show all tools").
- **2026-12-16** My brain page: the "My brain" heading is visually hidden (kept for screen
  readers) because the top bar's active tab already says it; Overview / Measure / Data tabs centred.
- **2026-12-16** X badges on by default (owner: "something big in twitter for me is the
  notification badges"). Extension self-reloads in development installs so fixes land without
  the owner pressing reload.
- **2026-12-16** X rules rewritten for X's rebuilt web app (v0.2.1); all 8 X tools verified on a
  logged-in X. Tab-title unread count left alone (X re-adds it instantly).
- **2026-12-16** Extension rebuilt as distraction tools (owner's brief); site shield removed.
  Popup layout follows the NordVPN popup. Rounded icon corners.
- **2026-12-15** Chrome extension v0.1 built as the suggested default, a site shield (owner asked
  to "work on the google extension" without a scope). Friction, not a hard block: a 5 s pause, then
  5/15/30 min. Local only until the extension can sign in.
- **2026-12-15** The subscription is called **Cogni Pro** (was Cogni Pass) in every web and iOS
  string; the Stripe scripts keep their old object names. The Stripe product shown on the
  checkout page is renamed by the owner in the Stripe dashboard.
- **2026-12-15** One cognitive measurement (owner): Mini / Full choice removed; the IQ part is the
  6-subtest battery, the About-you questions are part 1. Progress renamed **Data** and locked for
  free members (Cogni Pass), reversing "everything free" for that one tab; the beta banner now
  says "Training and the measurement are free"; the Pass dialog lists what Data holds. The
  brain-age float moved from the top bar to a bottom-right card ("Find out yours →").
- **2026-12-15** Web onboarding removed (owner): no post-sign-in intro (the kinetic "Machines took
  over our physical work…" beats + test picker), no "You're all set" test funnel, no `?onboarding=1`
  replay. A new member lands in the app; the My brain measurement box invites the first test. The
  due-test card no longer shows to someone with no sitting ("Your first sitting" variant gone);
  the monthly "Your <Month> IQ test is due" card stays. Measurement box CTA is now "Reveal my
  brain age →". A tab coming back into view now pulls a newer account snapshot before it can
  push its old one (a resumed tab had undone an account reset).
- **2026-12-15** My brain gets a measurement box between Edit profile and Activity with a flashy
  border and a blurred brain age as the selling point (owner). It replaces the old untested-only
  promo card. Brain age stays blurred until a sitting plus the survey's age band exist, then shows
  the estimate; never a permanently hidden number.
- **2026-12-10** Studies tab added (62 papers, then 79 after verifying a pasted list; one paper
  dropped for garbled author data). Landing skyline tuned: less opacity, vignette further out, more
  movement. ASCII brain slowed to one turn per 28 s.
- **2026-12-09 (night)** Playbook pass on every settings/dialog surface; owner's scope rule: in-play
  exercise screens stay, only settings/dialog surfaces change. Web is **dark only** (theme switch
  removed). Profile overview redesigned (ASCII brain, year grid). Exercises page = kled
  opportunities grid; sidebar closed by default. Contour-line landing rejected ("the dotted / ascii
  version was better"), skyline kept.
- **2026-12-09** Lab rebrand on kled.ai's grammar (slate replaces teal; FaceIQ skin retired).
  Battles removed for good. Everything free, "less grifter": no locks, decoys or urgency copy.
  Chrome extension declared necessary (scope open). IQ test ported to native Swift on iOS.
  Routines renamed playlists in copy. Profile + Measure merged into "My brain".
- **2026-12-01** iOS: Capacitor wrapper scrapped for a native SwiftUI app; dark grey (not black)
  house appearance at the time; exercise library ordered by effectiveness tier; no mascot.
- **2026-11-28** Stripe cancel path verified; test code and coupon retired; Payment Link restored.
- **2026-11-27** All 101 accounts reset to default at the owner's request (identities kept; backup
  taken off-repo). Web bundle introduced (`public/build/app.js`, `/src` returns 403).
- **2026-11-26** Web sells one thing, Cogni Pass, via a Stripe Payment Link; price USD 15.99/month.
- **2026-11-22** Battle items follow the LANRT K/D visual idiom (`src/core/assessments/lanrtGenerator.js`).
  Battles are gone now; the generator remains in the tree.
- **2026-11-21** Tester link in every update. Web skin copied FaceIQ Labs (superseded 2026-12-09).
- **2026-11-08** Push after every commit, origin over SSH.
- **2026-07-25** getcogni.app live: Cloudflare DNS → Railway, www redirects to apex.

- 2026-12-20: iOS tab icon for My brain is now `brain.fill` (plain brain, filled like the other tabs) instead of `brain.head.profile`.
- 2026-12-21: iOS exercise cards no longer show the tier bars + minutes row, and the exercise brief subtitle drops the minutes (owner disliked it; matches the web rule "no duration"). The brief still shows the tier; Home's recommended list still shows bars + minutes.
- 2026-12-21: Home's Screen Time card is now a shop ("Buy screen time"): balance + "worth N minutes" (or how to earn), the three buys (15/30/60 min, 75/150/300 pts) always visible with a bar filling toward ones you can't afford yet, then a status row (N apps locked / Unlocked + Lock now / No apps locked yet + Choose apps). A buy before setup runs the setup, then asks to confirm. New launch arg `-homeBottom 1`.
- 2026-12-21: Home has no date or greeting any more (owner asked why both were there); the ring opens the page, the bar carries only the streak.
- 2026-12-21: Home's Recommended list removed (owner: "i dont rlly want this in the home page"). homeRecommendedIds still picks the ring's Start exercise. Home now fits one screen: ring, Start, shop.
- 2026-12-21: Home's Start N-Back button removed too (owner: "i dont want the n back thing there"); homeRecommendedIds no longer used on iOS. Home = ring + shop (+ retest card when due).
- 2026-12-23: RollingDigits no longer overshoots: each digit eases in and out (smootherstep) and stops dead on the number, max 3 places per spin (owner: digits "weirdly fall in place"). Blur up 10% (Home 7.7, My brain 6.6). Shop eyebrow is now "Get screen time".
- 2026-12-23 (iOS, owner feedback round):
  - Exercises: cards now copy the site's `.opp-card` (one full-width column: colour-tile category tags, name, one-line blurb, darker foot with the four-pill tier meter + tier name; no minutes). `CategoryTag` + `TierBars` are the shared pieces. The chip row fades at whichever end has more to scroll. Playlist cards lost their row of exercise icons and the clock glyph.
  - My brain: the brain-age box uses the site's travelling-light border + halo (`.cogniGlowCard()`, Theme.swift `GlowRingCard`) and the site's phone layout (tile + copy, full-width button). The Edit button left the header; name/username are edited only via the top-right icon › profile row (`EditProfilePage` in SettingsView.swift).
  - Switches use `Color.cogniSwitch` (slate): the near-white accent made an on switch white on white.
  - Buttons pinned to the bottom of full screens sit 28pt above the safe area (`CogniLayout.bottomBar`), was 12.
  - Screen Time: a failed authorization now says why (`ScreenTimeModel.explain`); in the simulator it says locking only works on a real iPhone.
  - OPEN: owner dislikes white primary buttons (site + app) and the My brain tab icon; options sheet shown, awaiting a pick.
- 2026-12-23: RollingDigits settled (owner: "yes now its clean"): the site's reel motion per digit (one place at a time, ~1 s move on cubic-bezier(0.45,0,0.55,1), short hold), each digit on its own slightly uneven schedule, digits in shuffled order. Do not go back to quick multi-place spins or overshoot.
- 2026-12-23: NEW `docs/MEASUREMENT.md`: the full measurement spec (owner: "quant out" the Data section, same on site and app). Three record kinds (session, trial, event) with one schema for both clients, per-exercise trial fields, per-session derived numbers, the per-user profile, storage, build order, privacy. Spec only. Findings while writing it: iOS keeps no trials and no settings; the 8 small games keep no trials on either platform; the site's SSRT uses mean go RT minus mean SSD (should be the integration method); nothing about app behaviour is recorded; data lives in per-account blobs, so no cross-user analysis is possible. OPEN: owner to pick where to start (recommended: steps 1-3, capture on device, no upload).
- 2026-12-23: My brain tab icon is now our own glyph (top view, two lobed halves), asset `BrainTab` (template PNGs), drawn by `ios/tools/render-brain-tab-icon.swift` (run: `swift ios/tools/render-brain-tab-icon.swift ios/Cogni/Cogni/Assets.xcassets/BrainTab.imageset`). Owner rejected SF Symbols `brain.head.profile` and `brain.fill`.
- 2026-12-23 (iOS, second round):
  - Measure page rebuilt as a lab report (owner: "look like a medical measurement"): header (title, one sentence, readings strip once measured, one Start button, duration + "not clinical" line), the ability panel (six abilities on one 55-145 scale, 85-115 band shaded, tick at 100, the reading a dot; empty scales before a first measurement), Steps, IQ scale, and History once measured. Pieces: `Readings`, `AbilityPanel`, `RangeBar` in MeasureView.swift.
  - Owner's "Less UI" rules recorded in design/UI-PLAYBOOK.md and applied to that page (no eyebrows, no badges, no separators, each fact once). OPEN: strip eyebrows and "·" from the rest of site + app or keep kled's.
  - My brain: Data merged into Overview (pages are Overview · Measure); the switch sits in the navigation bar and the "My brain" title is gone; avatar and name centred. On the SITE Data is still its own tab and still the Pro-locked surface: merging it there is a pricing decision, not done.
  - OPEN: My brain tab icon (owner rejected `brain.head.profile`, `brain.fill` and the custom top-view glyph), primary button colour.
- 2026-12-23 (iOS, owner's answers): all-caps labels and "·" separators removed from the app only (site keeps kled's): `Eyebrow`/`Pill` are plain labels, ~45 strings rejoined with commas, redundant eyebrows on My brain deleted, `Font.labTag` and `Measurement.chc` removed. Primary buttons stay white (owner chose "the original"). My brain tab icon still OPEN: owner wants "a brain", has rejected four drawings (Apple's head+brain, Apple's solid brain, Apple's outline is the same shape, our top-view glyph); next step is showing designed open-licence glyphs to pick from.
- 2026-12-23 (iOS): Exercises category chips no longer scroll sideways. Owner said twice the row "doesn't feel scrollable" (the fading edge did not fix it), so all eight wrap onto two lines via `FlowLayout` (Theme.swift). Do not go back to a horizontal chip scroller. Studies got the same fix for its filter chips; `-scroll library` opens Studies there for screenshots.
- 2026-12-23 (iOS, RRT session length): owner: "12 trials is not 6 minutes ... have 2 options to measure length, trials or minutes, not both at the same time". The setup's Session card now has a Trials / Minutes switch and one stepper (`ex.rrt.lengthMode`, `ex.rrt.trials`, `ex.rrt.minutes`; default 12 trials). Minutes is a real clock: the run ends with the trial on screen when time runs out, the top bar counts down, and the result strip shows the latest 12 answers. A playlist RRT block now runs for its real minutes (before, 6 min meant 12 trials, often under 2 minutes). The app no longer uses the site's minutes-to-trials conversion. OPEN on the SITE: RRT and MOT still turn the "5 / 10 / 15 min" presets into a fixed trial count (`updateRrtTrialCountFromSessionTime`, `updateMotTrialCountFromSessionTime`), so a "5 min" session ends after 10 trials however fast you answer. Robot check: `-play rrt -introSeen 1 -autobegin 1 -autoplay 1 -ex.rrt.lengthMode minutes` (30 s on the clock).
- 2026-12-23 (iOS): My brain tab icon is Apple's solid brain, `brain.fill` (owner asked for "the og", then "the one after that icon": the second of the three tried, not `brain.head.profile`). CLOSED: the custom `BrainTab` asset and `ios/tools/render-brain-tab-icon.swift` are deleted; do not redraw it.
- 2026-12-26 (iOS, Measure start screen + glow button):
  - Owner: the start-test screen should need no scrolling and be "almost like a paywall screen ... look pretty and list all the features of the test". The not-yet-measured state of My brain › Measure is now one screen: title + one sentence, the IQ curve in the travelling-light box ("Where will you land?", with a "you" dot gliding along the curve), six checked lines of what the report contains (each one is really in the report), and Start pinned above the tab bar. The curve box takes the spare height (170 to 270pt); `MinHeightLayout` (Theme.swift) makes the page exactly as tall as the visible area, and it grows and scrolls on a small phone or at large text. Removed from this state: the empty ability scales, the Steps card, the separate IQ scale card. Checked on iPhone 17 Pro only.
  - `.cogniGlowPill`: the measurement's button carries the box's travelling light (see UI-PLAYBOOK › The one flashy element).
  - OPEN, owner deciding: paywall before the test, or test first and paywall on the result. Nothing is gated today: `hasPass` is always true since 2026-12-09 ("everything free, less grifter") and the app's paywall cannot take money (PaywallView's Continue is a stand-in, StoreKit is not wired). The start screen says nothing about price. Advice given: whatever the buttons promise ("Reveal my brain age") should be free after the test; charge for the depth of the report and say so before the test starts.
  - Points, answered for the owner: 20 min on the four main exercises pays 240 to 270 plus the 100 ring bonus (about 70 min of screen time at 5 points a minute); short games pay a flat 60 each, about 30 a minute, more than double the main four. OPEN: even out the rates.
- 2026-12-26 (iOS, second round):
  - Home header is a half-arc gauge on trial (owner sent a level-gauge reference: "lets test a design like this for the home page"): thick rounded arc filling with today's minutes against 20, brain age large inside (blurred digits until measured), "Brain age" and one progress line under it, a check badge at the start and a "+100" badge at the far end that fills when the goal is reached. `BrainArcHero` + `GaugeArc` in HomeView.swift replace `BrainRingHero`, `TickRing`, `OrbitDots` (old ring is in git before this commit if the owner prefers it).
  - BUG fixed with it: Home's caption was drawn twice, one copy drifting, after coming back from another tab. Cause: the ring's `withAnimation(.linear(duration: 40).repeatForever)` in `onAppear` caught the caption's layout. The app now has no `repeatForever` animation; keep continuous motion in a TimelineView. Could not be reproduced from a cold launch, so the fix is by removing the cause, not by a before/after check.
  - `.cogniGlowPill` is now a drifting gradient fill (owner: "i meant like a gradient feel type of thing"), see UI-PLAYBOOK.
  - IQ curve: labels sit by their own points (Elon Musk's hung at the top of the taller chart) and "Average adult" is just "Average".
- 2026-12-26 (iOS): the measurement button's gradient is one smooth sweep, not a mesh of patches (owner: "a bit too cloudy"). My brain › Measure has no profile icon in its bar; Settings opens from Overview only (owner).
- 2026-12-26 (iOS, exercise emblems): owner liked a set of glossy medals and asked for clean art for "the exercise banners and stuff". Built `ExerciseEmblem` (Exercises/ExerciseEmblem.swift): shape = tier, colour = first category, glyph = the exercise; drawn in code. On the exercise cards (emblem left, two-line name and copy, categories as text in the footer; `CategoryTag` tiles removed), as the banner of the exercise sheet (sheet opens at 76% so the record and Start fit), and small in My brain's lists and the playlist builder. Spec in design/UI-PLAYBOOK.md › Exercise emblems. Not done: the site, playlists' own icons, the in-play intro and result screens, achievement medals (owner's "maybe").
- 2026-12-26 (iOS, emblems round two + five owner notes): (1) Category chips scroll sideways again, as `ChipRow` (fade + arrow at the edge); Studies filters too; `FlowLayout` removed. (2) Emblem glyphs are sized and centred by their ink (`GlyphInk`), checked on the `-emblems 1` sheet; How to play has the emblem centred over a centred title; the result screen carries it. (3) Home's "Find out yours" is the gradient measurement button. (4) Playlists have a seal emblem, Daily detox in gold; the playlist sheet has the same banner as the exercise sheet and its Start is pinned (it sat under nine rows). (5) My brain's avatar is a steel emblem disc (figure for a guest, initial otherwise) and "@guest" is hidden; owner had said of the white letter disc "lowk i dont like this" without saying what, so removing the header altogether is still an open option. Spec in design/UI-PLAYBOOK.md › Exercise emblems, Chip rows.
- 2026-12-28 (iOS, emblems): owner: "some lines too harsh inside the emblems". The sheen was an angular gradient with nine stops and straight ramps between them, which left a crease at every peak and trough (hard lines from the centre). Now 72 stops on a cosine, a little weaker, and the bevel line is fainter (0.5 to 0.32). Checked on the gallery and the N-Back sheet at 96pt.
- 2026-12-28 (iOS, the measurement button): owner on Home's pale-gradient "Find out yours": "i really dont enjoy this design" (fourth miss on this button). Showed four candidates side by side on Home and asked by dialog; owner picked the dark button with the travelling light on its edge, and "yes, match it" for the Measure page. `.cogniGlowPill` is now that everywhere (spec and history in design/UI-PLAYBOOK.md › The one flashy element); "Reveal my brain age" inside the travelling-light box on My brain became the quiet grey button, so there is no light inside a light. Checked on Home, My brain and the Measure start page (iPhone 17 Pro, dark). Not checked: "Start a new measurement" on its card (`onCard: true`), light appearance. Lesson: after two misses on one element, show candidates in the app and ask by dialog.
- 2026-12-28 (iOS, direction change): owner wants a **black and white style** and a **super simple** app, simplified **together, bit by bit** ("instead of you just starting to delete stuff lets make it simple together"). Rule for agents: one piece at a time, show it in the simulator, wait for the owner's word; do not delete features on your own.
  - Done: the palette is neutral greys on black, dark is the default appearance (Theme.swift; spec in design/UI-PLAYBOOK.md › iPhone app palette). No layout changed.
  - Owner's list for the next pieces: (1) brain age leaves Home and lives in My brain; Home is renamed **Shop** and is only for buying screen time "and stuff"; (2) drop points, training pays screen time in minutes (picked by dialog); (3) exercise icons: no emblems, monochrome, "more accurate icon or image" (owner's message; the dialog answer a moment earlier said keep them coloured, so show candidates and ask); (4) fewer exercises and/or easier category navigation.
- 2026-12-28 (iOS, simplifying piece 1: Shop, minutes, brain age to My brain). Owner: "the brain age thing doesnt really make sense in home and it could be moved to my brain. home could be renamed to shop and its full purpose is now the shop to buy screen time and stuff"; and by dialog, drop points.
  - **Tabs are Shop · My brain · Exercises.** `ShopView` (Screens/ShopView.swift) replaces HomeView: the balance in minutes, "Train 1 minute, earn 3.", a Train button only while the balance buys nothing, the three unlocks (15 / 30 / 60 min, each costs what it unlocks), the locked-apps row. No streak here (it is in My brain's strip), no measurement-due card (My brain's box says it).
  - **No points.** A finished run pays 3 minutes of screen time per minute trained, any exercise (`ExerciseRecord.earnedMinutes`, derived from the duration; a run ended early pays nothing). The daily 20-minute goal pays +20 min once a day. So 20 minutes of training = 60 + 20 = 80 minutes. Before: points at 12 to 14 a minute for the main four, a flat 60 for short games (about double per minute), 0 for Reaction Time, 5 points a minute of screen time. Balances are derived, so old runs were re-valued by the new rule; the "xp" and "points" figures on disk are no longer read. The site still counts coins: map them when accounts sync.
  - **My brain opens with the brain age arc** (Screens/BrainArcHero.swift) inside the travelling-light box, with a quiet "Find out yours" / "Measure again" and, once measured, one line on what the number means. The avatar and name left the page (owner had said "lowk i dont like this" of the avatar; the name is edited behind the top-right icon). The strip's third number is minutes trained (was points).
  - Checked in the simulator (iPhone 17 Pro, dark): Shop empty and with a balance and demo apps, My brain new and with sample data. Not checked: an unlock on a real device, the result screen's new "+N min of screen time" line, light appearance.
  - OPEN for the owner: the arc round the brain age fills with today's training, which is not what the number is; Shop opens first for a new user with nothing to spend. Next pieces on the owner's list: exercise icons (monochrome, no emblems; show candidates), fewer exercises / easier categories.
- 2026-12-28 (iOS, simplifying piece 2: icons, store tab, Reaction Time). Owner: "like i said let go of the emblems on the exercises. and on the shop add like a store icon", then "remove reaction time exercise".
  - **Emblems are gone.** `ExerciseIcon` / `RoutineIcon` (Exercises/ExerciseIcon.swift): one plain white picture per exercise, miniatures of the real screen where a symbol says little. Spec in design/UI-PLAYBOOK.md › Exercise icons. ExerciseEmblem.swift, the `-emblems 1` gallery and the category colours are deleted.
  - **Shop tab icon** is a storefront (was a bag). I read "add a store icon" as the tab; if the owner meant a picture on the Shop page itself, it is not there.
  - **Reaction Time is removed from the app** (catalogue, game file, Daily detox, sample data): 11 exercises. Saved runs of it stay on disk and still count in totals; a playlist that names it skips it. The site still has it.
  - Checked in the simulator: Exercises list (first four cards), Grid Memory, Sequence Memory and Word Memory sheets, the Daily detox sheet. Not seen on screen: the Mental Math, Number Recall, Spot the Fallacy and Patience icons; How to play and result screens with the new icon.
  - Owner asked for category name ideas, "3-4 categories to sort the exercises in", explicitly NOT to be built yet. Proposed: Memory / Focus / Logic (and optionally Words). Today's chips are All + seven tags.
- 2026-12-28 (iOS, simplifying piece 3: the meter and the brain age are split). Owner, on the arc inside My brain's box: "the brain age thing i want in my brain, but the daily training meter should exist in the shop in some form". The arc is now `TrainingArc` (Screens/TrainingArc.swift, takes what it sits round as content) on the **Shop**, round the screen time balance, with today's progress line and the +20 min badge; under it "Each minute you train earns 3." and a Train button that is always there. **My brain's** travelling-light box holds only the brain age (blurred until measured), one line on what it means once measured, and the quiet "Find out yours" / "Measure again". This settles the earlier open point (the arc round the brain age measured training, not the brain). Checked in the simulator: Shop empty and with a balance, My brain new. Not checked: the arc filling after a real session, the closing celebration on the Shop.
- 2026-12-28 (iOS, Shop layout): owner, of the Shop stacked under the status bar with half the screen empty below: "the whole thing is too high". The page now fills the screen (`MinHeightLayout`, same as the Measure start page): the meter sits in the middle of the room above, the unlocks rest at the bottom above the tab bar. Checked on iPhone 17 Pro; not on a small phone or at large text (it should grow and scroll).
- 2026-12-28 (iOS, the currency is back as tokens). A few hours after "drop points" the owner asked for a currency again: "design the kind of token or coin look basically currency of the app and have the prices listed so you can buy 5 minutes, 15 minutes and 60 minutes", and asked what the bare "1 min / Screen time" and "Each minute you train earns 3" meant.
  - **Token** (Token.swift): a hexagon shaded as a cube, picked by the owner from four hexagons by dialog, named "tokens". Two round coins were rejected on the way (see design/UI-PLAYBOOK.md › The token and the Shop).
  - **Economy**: 1 minute trained = 3 tokens (any exercise, nothing for a run ended early), +20 for the daily 20-minute goal, 1 token = 1 minute of unlock. So 20 minutes of training = 80 tokens = 80 minutes. Unlocks are now **5 / 15 / 60** (were 15 / 30 / 60). Model names: `earnedTokens`, `tokensEarned`, `tokensBalance`, `ScreenTimeModel.cost(_:)`, `Spend.tokens`.
  - **RISK, not tried on a device:** DeviceActivity refuses a window shorter than 15 minutes. The 5-minute unlock starts its window in the past so it is 15 minutes long and still ends on time (ScreenTimeModel.unlock). The simulator has no Screen Time, so this is untested; check it on a phone before trusting the 5-minute option.
  - **Shop layout**: one block in the middle of the screen, no navigation bar; the unlock tiles and their progress bars became a price list. The meter's line reads "Trained N of 20 min today".
  - Checked in the simulator: Shop empty and with a balance and demo apps. Not checked: the result screen's "+N" tokens line, My brain's "Tokens earned" figure, a real unlock, light appearance, small phones.
- 2026-12-28 (iOS, result rings + the token is a solid hexagon).
  - **Token changed again**: the cube lasted an hour ("i dont like the cube"). From four flat hexagons the owner picked the solid one (clicked "open hexagon" in the dialog but attached a picture of the solid one with "i like this. N 1"; the picture won). Token.swift now draws only that; the entry above that says "cube" is history.
  - **Result rings** (Assessment/ResultOverview.swift, rules in design/UI-PLAYBOOK.md › Result rings): after a test the first screen is the IQ in a big ring plus six ability rings, full screen, with Done and "Full report" (the old long report, unchanged, one tap behind). History rows open the same screen, and now open for every measurement, not only those with a stored report.
  - **Measure page once measured**: the same rings in the top card. The IQ / brain age / percentile tiles and the abilities bars panel (`Readings`, `AbilityPanel`, `RangeBar`) are deleted, by the owner's dialog answer.
  - **Start page**: the blurred example result took the glowing box where the IQ curve was.
  - **OPEN, the IQ curve**: asked by dialog whether the curve goes; the answer field was used for the token instead, so it is unanswered. `IQCurve` is still in MeasureView.swift, unused and marked so. Delete it or place it once the owner says.
  - New launch args: `-result 1` opens the latest (or sample) result, `-result 2` the same with a sample report behind it so the Full report button shows.
  - Checked in the simulator (iPhone 17 Pro, dark): start page with the blurred example (fits without scrolling), the reveal mid-way and finished, both buttons, the Measure page with rings, the Shop with the new token. Not checked: tapping Full report and back, a real finished test landing on the screen, the haptic, Reduce Motion, light appearance, small phones, large text, the site (unchanged: it still has its own result page).
- 2026-12-28 (iOS, result rings made bold). Owner on the first version: "looks a bit clunky", then "everything feels like thin". Shown three bold versions as swipeable pages on the result screen (bold, bold rounded, a bare big number with no large ring); picked **bold** by dialog. Numbers are bold, labels semibold and brighter, rings 15 pt / 9 pt, on all three places the rings appear (after a test, Measure page, blurred example). The pager and the other two looks are deleted. Checked in the simulator: all three screens. Still open: the IQ curve (see the entry above).

- 2026-12-28 (iOS, result rings in colour). Owner: "color on the rings of green, yellow and red". A ring's arc is now coloured by its score: green from 110, yellow 90 to 109, red below 90 (`RingTone` in Assessment/ResultOverview.swift; system green / yellow / red as `cogniHigh` / `cogniMid` / `cogniLow` in Theme.swift). This is the one exception to the black and white palette: tracks, numbers and labels are unchanged. Applies to all three places (after a test, Measure page, blurred example; the example's made-up results now include a red). The thresholds are my choice, not the owner's. Checked in the simulator (dark): all three screens; the sample result shows green and yellow, red seen only in the blurred example. Not checked: light appearance (yellow on white is weak), the colour during the reveal.
- 2026-12-28 (iOS, the token is a gold coin; the example on the start page).
  - **Token**: now a gold coin with an hourglass, drawn in code (Token.swift). The owner moved from "i dont want a coin look" to a coin after seeing another app's gold hourglass coins, turned down four black and white coins ("ill go with custom made gold coin design") and picked the thick round gold one from four by dialog. `inverted`, the hexagon and all candidates are deleted. The word is still "tokens"; nobody asked to rename it. Gold and the rings' green / yellow / red are the app's only colours.
  - **Example on the start page**: owner, "too small in the preview and animations are dogshit". Motion rebuilt (full frame rate, rings one after another, colour turns at the boundaries, numbers cross-fade); the owner picked the glide over a refill loop and over none. Size: I first moved the six rings to the sides to gain size and was asked "whyd you change the layout design?", so the stacked layout is back and the box got the page's spare height instead (rings about 14% bigger: 112 / 62 pt). Bigger than that needs something else on the page to shrink; not done, not asked yet.
  - **Simulator**: the owner asked to "reset my thing as if i havent taken it". Nothing was stored (the 112 result was the `-sample 1` launch argument), so the app was only relaunched without it.
  - **Full report**: owner asked where it is. It is beside Done on the result screen whenever the measurement has a stored report (every real one does; the sample does not). OPEN: a direct link on the Measure page was offered, no answer.
  - Checked in the simulator (dark): Shop with a balance and with the goal reached, the start page, the glide on a recording. Not checked: light appearance, the coin on the exercise result screen and in My brain, small phones.
- 2026-12-28 (iOS, token rate 3 to 2 per minute trained). The owner asked for a study of rates in earn-your-screen-time apps, then said "change it whatever makes most sense". Published rates (from the apps' own pages, not tested): a pushup is about 1 min, walking 100 steps about 1 min, study 1 to 1.5 min per minute; BrainWin sells 1 min for 1 coin on easy. Now 20 minutes of training = 40 + 20 bonus = 60 tokens = the 60-minute unlock. Prices and bonus unchanged. Balances are derived from saved runs, so past training is revalued at the new rate too. A 2-minute game now earns 4, one short of the 5-minute unlock.
- 2026-12-28 (iOS, unlock cards on the Shop). The 5 / 15 / 60 price rows are now three cards with growing piles of the gold coin, after a picture from the owner (`unlockCard` in ShopView, `TokenPile` in Token.swift; rules in the playbook). Buying works as before. Checked in the simulator (dark): too few tokens, and with a balance. Not checked: tapping a card, "+15 min" while unlocked, light appearance, small phones, large text.
- 2026-12-28 (iOS, exercise tiles). Owner: "lowk redesign of these boxes". Three designs shown in the app; picked tiles, two to a row (`ExerciseCard` in ExercisesView; rules in the playbook). Playlist cards still have the old look: not asked yet. Checked in the simulator (dark): the top of the list. Not checked: tapping a tile, the lower tiles, light appearance, large text (the strip has a fixed height).
- 2026-12-28 (iOS, unlock cards fixed). Owner: "why is the middle one always selected and the pop up appears on the middle even though i clicked on the right". The three cards are now equal, the tapped one turns white, and the question is attached to that card. New launch arg `-buy 5|15|60` (with `-screenTimeDemo 1 -sampleSessions 1`) opens the question for screenshots.
- 2026-12-29 (iOS, Shop balance). Owner, of the coin beside a thin number over the word "tokens": "this looks a bit akward". Now the coin sits over a bold, centred number and the word is gone (VoiceOver still says it).
- 2026-12-29 (iOS, training arc). Owner: "on the curve add like a gradient effect like as it reaches the end". The fill now goes grey, white, gold and the empty track fades to a faint gold by the +20 coin. Gold was my reading. Checked in the simulator (dark) at 2 minutes and with the goal reached. Not checked: light appearance.
- 2026-12-29 (My brain stats, brainstorm only, nothing built). Owner sent health-app cards (big number, small graph, change in the corner; a "22 optimal, 6 borderline, 3 out of range" bar). Proposed: brain age, a strong / average / weak bar over the six abilities, memory span, speed, training this week; later focus stamina and consistency. Awaiting their pick.
- 2026-12-29 (iOS, locked app icons on the Shop). Owner sent a "frozen apps" screen: "like a blocked apps visibility thing even maybe". The locked-apps box now shows the chosen apps' icons (`LockedApps` in ShopView). NOT SEEN WITH REAL ICONS: the simulator has no Screen Time, so it shows two stand-ins; the size of the system-drawn icons (`scaleEffect`) needs a look on a real iPhone.
- 2026-12-29 (iOS, unlock cards). Owner: "these could be shorter in height and more down". Cards are about 30 pt shorter; the page's spare height is now shared above, between and below the two blocks.
- 2026-12-29 (iOS, pick then buy). The owner sent the coin-card picture again showing its "Buy Screentime" button. A tap on a card now picks it (default 15) and one white Buy button buys it at once; the question pop-up is gone; Train became a quiet button. `-buy 5|15|60` now sets the picked card. Not checked: tapping Buy for real, picking by touch.
- 2026-12-29 (iOS, arc gradient corrected). Owner: "i meant on the bar that fills up have the gradient". The empty track is plain grey again; the filled bar goes grey to gold over its own length.
- 2026-12-29 (iOS, all token amounts times 20). Owner: "300 coins for 15 minutes is much more satisfying than 15 for 15". 1 minute trained = 40, daily bonus = 400, prices 100 / 300 / 1,200; relative worth unchanged. Spent tokens are now worked out from the minutes bought, so old purchases revalue along with old training. This replaces the "2 per minute, +20" entry.
- 2026-12-29 (iOS, no unlock picked by default). Owner: "have it so you can have like none of the 3 selected". Nothing is picked at first, tapping the picked card lets go, buying clears it.
- 2026-12-29 (iOS, Shop). "Unlock your apps" above the cards removed (owner: "useless").
- 2026-12-29 (iOS, pay per trial, % in the arc). Owner: training done in % instead of the balance; tokens "counted per trial"; "the daily detox will amount to 100%"; balance top left, streak top right, tap on nothing to unpick. `TrialPay` holds the rates (my numbers). The Daily detox runs set trial counts (60/10/50/50/10/10/8/25). Checked by letting each block play itself: all eight ended on their count and paid 180+150+100+100+70+70+80+50 = 800. New launch args: `-play daily-detox -block N`. Old runs are revalued by their trials. OPEN: unanswered N-Back, CCT, ICT and Patience trials pay too, so leaving the phone alone earns tokens.
- 2026-12-29 (iOS, a batch from the owner's screenshots; rules in the playbook, "In play and results"). Arc bar grey to white; difficulty words instead of the tier bars (levels are my call: hard = N-Back, RRT, CCT; easy = Grid Memory, Word Memory, Patience); bigger answer trail; progress line off the close button; result screen with the label over a bold number, one "Session complete", no icon, a larger animated badge; N-Back's centre brain removed. Checked in the simulator: Shop, tiles, CCT in play and its result, N-Back board. Not checked: the badge's motion, the gold personal-best badge, the trail in RRT, light appearance.
- 2026-12-29 (Figma). Owner asked for the app as an organised Figma file. No Figma connector here, so a local plugin that generates the file is being written in `design/figma/`.
- 2026-12-29 (Figma plugin written). `design/figma/` holds a local Figma plugin that generates the design file (8 pages, variables, styles, components, 36 screens); steps in its README. Passed against a mock of the Figma API only; NOT yet run in real Figma. Not drawn: setup screens, games other than N-Back and CCT, full report, Studies, surveys, paywall, playlist builder.
- 2026-12-29 (iOS). Playlists moved from their own page to a row at the top of Exercises (owner); difficulty is a coloured dial icon (picked from three by dialog); the lit streak flame is red ("more red"). Checked in the simulator: the page with only the Daily detox, its sheet, the flame. Not checked: the row with own playlists in it. The Figma plugin still draws the difficulty word, the two-page Exercises and a gold flame.
- 2026-12-29 (iOS icons, by dialog). Difficulty is one to three coloured arrows (the dial lasted minutes). Playlists get a cover of four of their exercises instead of a symbol. Not checked: covers of playlists with one to three exercises. The Figma plugin does not have these yet.
- 2026-12-29 (iOS, sun rays). Owner asked for the reference's ray effect in the coin cards: `SunRays` in Token.swift, soft gold, still.
- 2026-12-29 (iOS). Sun rays are white and faint, 11% at most (owner: "wayy to strong, make it white and subtle").
- 2026-12-29 (iOS). Tab order is now Shop · Exercises · My brain (owner: "exercises in the middle tab").
- 2026-12-29 (iOS, training and screen time split). Owner: "lets separate the screen time area ... have the curve and the % ring the exercises thing and instead of train have straight up daily detox". The arc moved from the Shop to the top of Exercises, the Train button became Daily detox and starts it at once; the Daily detox card left the playlist row and "Explore exercises" left the page. The Shop is bare around its one block; what else belongs there is open. Checked in the simulator: both pages. Not checked: tapping Daily detox, the celebration at 100% in its new place, a row with own playlists. `-routine daily-detox` still opens its sheet.
- 2026-12-29 (iOS, Exercises). Owner: "too crammed at the top". Coins and streak have their own line; more space around the arc and the Daily detox button.
- 2026-12-29 (iOS). Difficulty arrows off the tiles and the sheet "for now" (owner). `DifficultyIcon` stays in ExercisesView, unused.
- 2026-12-29 (iOS, categories). Owner: 3-4 main categories plus All. Now All / Memory (N-Back, Sequence Memory, Grid Memory, Number Recall, Word Memory) / Focus (CCT, ICT, Patience) / Logic (RRT, Mental Math, Spot the Fallacy). The grouping is mine. `-category Logic` for screenshots. The site keeps its seven.
- 2026-12-29 (iOS, exercise tiles lit). Owner, after sending a brand board they like: "these boxes dont feel premium". Three looks shown, picked soft white light (`ExerciseCard`; rules in the playbook). The Shop's coin cards, the New playlist row and other cards still have the flat look: offered, not asked yet. A Cogni brand board was offered too, no answer. Not checked: light appearance, large text.
- 2026-12-29 (iOS, exercise tiles, the light is off again). Owner of the lit tiles: "doesnt look bad but its too different now, but the text and icon placement is really good". Placement kept, surface back to the plain card. This replaces the entry above.
- 2026-12-29 (roles). Owner: "make astra 6.3 agent ... give him like the lead in UI design". GPT-6.3-Astra (Codex in Orca, workspace `astra-design`) leads the iPhone app's UI design; see AGENTS.md, "Who does what". Its first job is a direction for the whole app plus the My brain page. OPEN when it started: the exercise tile's surface (Plain is on `main`; soft white light, light coloured by category and a huge cropped icon were shown, no pick yet).
- 2026-12-29 (NEW VISUAL DIRECTION, owner). The owner approved `Mindbuilding.html` as the source of truth for the whole iPhone app ("I absolutely love this design"): near-black, plum / burgundy / peach light with film grain, large light type, a minute ruler instead of the 5 / 15 / 60 cards, no coin illustrations, "credits". It replaces black and white with gold coins. GPT-6.3-Astra is building it on branch `spdeyluk/astra-design` (reference and DESIGN.md live there until merged); `main` still has the old look. Do not restyle iPhone screens on `main` meanwhile. The product is still named Cogni.
- 2026-12-29 (saved version). Owner of Astra's Exercises page: "save this cuz it has all information in a clean way", then asked for a cleaner, less cluttered one. Kept as local git tag `saved/exercises-full` (on Astra's branch) and `design/saved/exercises-full-2026-12-29.png`.
- 2026-12-29 (tab name). Owner: "i want shop to be home again"; by dialog: same page, new name. The first tab becomes Home (house icon), still the screen time page. Being done on Astra's branch; `main` still says Shop.
- 2026-12-29 (saved, and a change). The minute ruler on Home: "this looks clean so save it", but packs of 5 / 15 / 30 / 60 minutes "seem to be the move with these apps". Ruler kept as local git tag `saved/home-minute-ruler` (Astra's branch) and `design/saved/home-minute-ruler-2026-12-29.png`. Astra replaces it with four packs; same price, 20 per minute.
- 2026-12-29 (idea being tried, not decided). Owner: "maybe this thing [the training arc with Daily detox] should be on the home page then still. idk". Astra builds it as lead candidate: Home = arc and Daily detox, then four time packs; Exercises = only the exercises.
- 2026-12-29 (more tests beside the IQ one). Owner: "for the measurement i want to have like neurodivergence things, personality and what not", as a start page that swipes endlessly between example results; the IQ page is "literally perfect as is" (local tag `saved/measure-iq-example` on Astra's branch, image in `design/saved/`). Astra designs the swiping, behind `-moreTests 1` until the tests exist.
  - **Personality**: questions, scoring and storage written (`Assessment/PersonalityTest.swift`, the 20-item Mini-IPIP; public domain, commercial use allowed per ipip.ori.org). Not on any screen yet. No norms: never show a percentile.
  - **ADHD screener**: the ASRS v1.1 6-question screener may be used commercially and electronically, unmodified and with attribution (NYU licence page). BLOCKED on the exact wording and scoring: Harvard's pages answered 503 / 403. Do not write it from memory. The page also says it is not a standalone diagnostic tool.
  - **Autism**: AQ-10 is free for non-profit use only; a commercial app needs a licence (Mapi Research Trust, ePROVIDE). RAADS-R appears to be non-commercial (not confirmed at the source). Nothing to build until the owner has a licence.
  - Apple looks harder at anything medical (guideline 1.4.1): say "screening" and "signs", never "diagnosis", and point to a doctor.
- 2026-12-29 (iOS, voices). Owner: "all the voice things are very bad rn". The iPhone N-Back used Apple's synthetic voice; the good recordings were always in `public/assets/audio/nback-letters` (site only). N-Back now plays those: six letters (B K M R S T) in `ios/Cogni/Cogni/Resources/letter-*.wav`, leading silence trimmed, loudness matched to about -21 LUFS. Built; not listened to by the agent.
  - TODO, still synthetic because no recordings exist: Cognitive Control digits 1 to 9, and "stop" in Inhibitory Control. Generate them in the same voice as the letters. Ask the owner which tool and voice made the letters.
  - The site: letters recorded; digits and other words use the browser's voice.
- **2026-12-30** Onboarding storyboard (Claude, proposal only, nothing in the app yet): `design/onboarding/index.html`, open it
  in a browser. Eight screens: welcome, one question, days a year, one Grid Memory round, +100 credits, choose apps, locked, Home.
  Reminder, brain age and Pro come later. Open for the owner: the flow itself and the first-round gift of 100 credits (a new rule;
  a normal round pays far less). After approval Astra designs the final screens and Claude does the logic.
- **2026-12-31** Color comparison for the owner (mockups, no decision yet): `design/onboarding/colors.html` shows black and white,
  subtle blue and the current Cobalt on four screens. Cobalt stays until the owner picks.
- **2026-12-31** Owner on the flat black version: "no but black and white like as in mono, same as the blue with the gradients".
  `design/onboarding/colors.html` now shows Mono, Subtle mono, Subtle blue and current Cobalt. No pick yet.
- **2026-12-31** DECIDED, color: owner picked **Subtle mono** ("subtle mono looks good") over Cobalt: near-black, neutral greys,
  one faint grey light at the top, gold coins the only strong color. Astra builds it on its branch; Cobalt kept as local tag
  `saved/cobalt-default`. The onboarding storyboard is recolored to match; its flow is not approved yet.
- **2026-12-31** Onboarding storyboard, owner: "why is the text so high on these?" Headings now sit lower, grouped with their
  content instead of pinned to the top edge, and the main button is at the same height on every onboarding screen. Keep this in the real build.
- **2026-12-31** iPhone color: Mono is built on Astra's branch (3cde7b6), not merged yet.
- **2026-12-31** Look reference from the owner ("i love this UI so clean and professional"): an achievements screen with metal medals.
  What works in it: near-black page, cards only a shade lighter with no outlines, one big 3D metal object as the hero of a sheet,
  large centered title, one small grey line, one small pill, lots of air; medals not earned yet are only a faint outline.
  Mood only, never copy the medal shapes. Nothing asked for yet: medals page, sheets, or both is the owner's call.
- **2026-12-31** Owner: Easy / Medium / Hard are for normal people; "hardcore mindbuilders" need an advanced settings page. Sent to Astra:
  setup sheets of RRT, N-Back, CCT and ICT become a simple page (difficulty in plain words, length, Start) plus a separate Advanced
  page with every existing setting; custom setups are remembered. Open: credits are paid per trial, so very fast custom settings earn
  faster (Claude, scoring).
- **2026-12-31** iPhone setup pages: simple page + Advanced built on Astra's branch (d833c28), not merged. Owner asked to see the whole
  design before the merge ("show me first"); a gallery of 15 real screenshots was shown, no answer yet.
- **2026-12-31** Onboarding, second version. Owner gave a screen recording of another app as the style he wants (pure black, thin white line
  drawings, centered text that fades in line by line, falling lines, one outlined question per screen, "life in weeks", big years, offer
  at the end) plus "training the brain to earn points to earn screen time" and "a little brain measurement". `design/onboarding/index.html`
  is that version: 16 screens, own drawings and words. The first version is `first-idea.html`. Still a drawing, not approved.
  - Left out on purpose: reviews and user counts (we have none that are real) and a fake "building your experience" wait.
  - Life in weeks is arithmetic: hours a day times the years left until 80. "Cut that in half" is half of it, not a promised result.
  - The short test shows a rough start for memory, logic and speed only; brain age stays with the full test.
  - Open: the 100 credit gift, whether the offer belongs in onboarding, and how the short test is scored.
- **2026-12-31** Onboarding, owner: "i want the thing more in cogni UI, just a bit". Same 16 screens, now with the mono ground and light,
  filled soft boxes, medium-weight titles, thin big numbers, white buttons and the app's score rings on the first look. Line drawings,
  falling lines, centered text and life in weeks stay. The flat black version is commit 9e30338. Not approved yet.
- **2026-12-31** Onboarding, owner: "why is the 'how old are you' so misaligned". Titles now end at one fixed line and answers start at one
  fixed line on every question, with equal box heights, however many answers there are. Never center a question by its own height. Keep
  this in the real build.
- **2026-12-31** Onboarding, owner: only two test examples were shown, swap the reward and the starting point, and show the blurred full IQ
  screen after the starting point. Now 18 screens; the end runs memory, logic, speed (same or different, timed), +100 credits,
  starting point, blurred IQ test, choose apps, Cogni Pro. Not approved yet.
- **2026-12-31** Onboarding, owner: "i didnt want you to copy the raining effect". The falling lines are gone for good; do not bring them
  back in the real build. The reference is for mood and flow, not for its signature effects.
- **2026-12-31** Onboarding, owner: "the exercises are a bit too easy imo" (read as the three onboarding tests). Memory is now three rounds of
  5, 6 and 7 random tiles; logic is two 3x3 matrices (shape plus hand angle, then exclusive-or dots); speed is 4x4 patterns that differ in
  one tile, as many as possible in 15 s, wrong answers cost one. A miss moves on, never blocks. The starting point follows how you play;
  the cut-offs are placeholders, not norms.
- **2026-12-31** Onboarding, owner: "remove the speed exercise". The onboarding tests are now memory and logic only, 17 screens, and the
  starting point shows those two rings. Speed stays in the full IQ test and in the app.
- **2026-12-31** Wording, owner: "i like the language 'unrot' or 'reverse brainrot'". Used in the onboarding storyboard. A direct competitor is
  named "Unrot: Earn your Screen Time" (App Store id 6746537171: lock apps, earn credits, unlock), so "reverse brainrot" leads and
  "unrot" is only a verb inside the app, never a name, store title or headline next to "earn your screen time". Say "helps you reverse",
  never promise a medical result.

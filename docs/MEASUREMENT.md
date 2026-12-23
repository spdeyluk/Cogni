# Measurement spec: what Cogni records about every user

Owner brief (2026-12-23): "quant out" the Data section. Measure every user the
same way on the site and the app, in as much detail as a social platform's
ranking system knows its users, down to the small things.

This file is the target. It says what to record, what to compute from it, and
in what order to build it. `docs/DATA_COLLECTION.md` (assessment trials) and
`docs/PSYCHOMETRICS.md` (norms, reliability) stay valid; this file is the
wider frame around them.

Status: **spec only, nothing here is built yet** except where "today" says so.

## 0. Where we are today

| | Site | iOS app |
|---|---|---|
| Session summary (duration, trials, correct, accuracy, speed) | yes | yes (`ExerciseRecord`) |
| Settings snapshot per session | yes | no |
| Raw trials | 6 classics (N-Back, RRT, CCT, ICT, MOT, UFOV) | no |
| Derived per-session metrics | some (`deriveMicroMetrics`: d′, SSRT, RT SD, breakdown trial, 95% CI) | no |
| App behaviour (opens, views, taps, abandons) | no | no |
| Where it lives | one JSON blob per account (`user_state.state`) | on the phone only |
| Cross-user analysis possible | no (blobs, no tables) | no |

So the two platforms measure different things, the eight small games record
no trials anywhere, nothing about behaviour is kept, and nothing can be compared
across users. Everything below fixes that.

## 1. Rules

1. **Raw first.** Record what happened (events), never only the summary.
   Every number on the Data tab must be recomputable from the raw log, so a
   better formula later improves old data too.
2. **One schema, two clients.** Site and app emit the same records with the
   same field names. A session played on the phone and one played on the web
   are indistinguishable except for the context fields.
3. **Append-only and versioned.** Every record carries `schema` (integer) and
   `app_build`. Records are never edited; corrections are new records.
4. **Timing is sacred.** Reaction times come from a monotonic clock
   (`performance.now()` on the web, `ContinuousClock` / `CACurrentMediaTime`
   on iOS), measured from the frame the stimulus appeared on, in whole
   milliseconds. Wall-clock time is only for "when".
5. **Context on everything.** Each record can be joined to the device, input
   method, local hour and settings it happened under, because all of those
   move the numbers.
6. **Validity is data.** A session that looks wrong (random tapping, phone put
   down, app backgrounded) is kept and flagged, not dropped.
7. **Only what happens inside Cogni.** No contacts, location, ad ids, other
   apps' content, or anything a user would be surprised by. See section 9.

## 2. The three record kinds

Everything is one of three records. All share an envelope.

**Envelope (every record)**

| Field | Meaning |
|---|---|
| `id` | UUID made on the device (makes re-uploads harmless) |
| `schema` | spec version, starts at 1 |
| `kind` | `session` · `trial` · `event` |
| `user_id` / `device_id` | account if signed in; a random per-install id always |
| `t` | UTC epoch ms when it happened |
| `tz_min` | minutes from UTC at that moment (local hour and weekday derive from it) |
| `platform` | `web` · `ios` |
| `app_build` | site commit or app build number |
| `ctx` | context id, see 2.1 |

### 2.1 Context (recorded once per app launch, referenced by id)

- Device class (phone / tablet / desktop), model family, OS and version.
- Screen size in points, pixel ratio, **refresh rate** (60 / 120 Hz changes
  reaction times by several ms).
- Input method actually used: touch, mouse, trackpad, keyboard.
- Browser (web). Standalone / installed PWA or tab.
- Audio route: speaker, headphones, muted (matters for audio N-Back).
- Reduce Motion, text size, light or dark.
- Low Power Mode, battery state (iOS). Network: offline / wifi / cellular.
- Locale and language.

### 2.2 `session`: one run of one exercise (or one subtest)

Written when the run ends, however it ends.

- `session_id`, `exercise_id`, `exercise_version`, `mode`
  (`training` · `measurement` · `playlist` · `practice`).
- `started_at`, `ended_at`, `active_ms` (time actually playing, pauses out).
- `status`: `completed` · `quit` · `timed_out` · `backgrounded` · `crashed`.
  For a quit: `quit_trial` and `quit_phase` (intro, setup, play, result).
- `settings`: the full settings snapshot, plus `settings_source`
  (`default` · `last_used` · `changed_now`) and which fields were changed.
- `difficulty`: the single 0–1 difficulty weight of those settings (the
  site's `calculateExerciseWeight`), so sessions at different settings compare.
- **Entry:** where it was started from (home, exercises tab, playlist,
  notification, "play again", deep link), position in playlist.
- **Run-up:** `setup_ms` (time on the setup screen), `intro_shown`,
  `intro_ms`, `ms_since_prev_session`, `session_no_today`,
  `session_no_lifetime` for this exercise.
- **Interruptions:** pauses (count, each duration), times the app lost focus,
  longest idle gap, incoming-call or lock-screen interruptions when knowable.
- `result`: the headline numbers shown to the user (so we know what they saw).
- `points_awarded`, `ring_minutes_after`, `ring_closed_by_this`.
- `validity`: the validity flags listed at the end of section 3.
- Optional self-report (section 2.5).

### 2.3 `trial`: one stimulus and one response

Universal fields, every exercise:

- `session_id`, `i` (index), `block`, `phase` (practice / scored).
- `stim`: what was shown, compact but complete enough to redraw it
  (or the generator seed plus index).
- `expected`: the right answer. `response`: what they did. `correct`.
- `outcome`: `hit` · `miss` · `false_alarm` · `correct_reject` · `timeout` ·
  `skip` · `wrong` (whichever apply to the task).
- `rt_ms`: stimulus onset to committed response.
- `first_input_ms`: onset to first touch / keypress (hesitation shows as the
  gap between this and `rt_ms`).
- `changes`: times the answer was changed before committing.
- `level`: the adaptive level or difficulty parameters in force on this trial.
- `stim_ms`, `isi_ms`: how long it was shown, the gap before it.
- `t_in_session_ms`: time since the run began (for fatigue curves).
- `prev_correct`: whether the trial before was right (post-error analysis).
- `input`: touch / key / mouse, and for touch the tap point relative to the
  target centre (`dx`, `dy`) where a target exists.

Exercise-specific fields (the "small things"):

| Exercise | Extra per-trial fields |
|---|---|
| **N-Back** | n; per modality (position, colour, shape, audio): is-match, responded, outcome; **lure** flags (n−1, n+1 matches); number of modalities matching at once |
| **Relational Reasoning** | relation type (linear, distinction, 2D, 3D, …); premise count; negation / inverse wording; real words or nonsense; whether the conclusion needs an inference chain and its length; **per-premise reading time** when premises are stepped; conclusion truth |
| **Cognitive Control (CCT)** | the two addends and the sum; carry or not; interval in force; whether the previous answer was needed (running-sum load); late vs wrong |
| **Inhibitory Control (ICT)** | go or stop; stop-signal delay; go RT; stop outcome; soft-deadline miss; direction / stimulus; trials since last stop |
| **Mental Math** | operation; operand sizes; carries / borrows; estimation or exact; **keystroke timeline** (each digit's time, backspaces); typed-then-corrected answers |
| **Grid Memory** | grid size; cells shown; order required or not; cells picked in order with times; **distance of each wrong pick from the nearest right cell**; study time |
| **Sequence Memory** | span length; presentation rate; recalled order; error type per position (**order** error vs **item** error); serial position of each error |
| **Number Recall** | digits; presentation rate; typed digits with inter-key gaps (**chunking** shows as pauses); transposition vs substitution errors; forward or backward |
| **Word Memory** | word list with frequency band and length; study time; recalled or recognised; **false memories** (related words never shown); serial position; delay before recall |
| **Spot the Fallacy** | fallacy type; passage length; time to first scroll and to answer (**reading time per word**); options picked then changed; confidence if asked |
| **Reaction Time** | foreperiod (wait before the signal); RT; **false starts** with how early; stimulus kind (simple / choice) |
| **Patience** | target duration; how long held; touches, lifts and their times; app-switch attempts; whether the screen was watched (foreground) |
| **Measurement subtests** | everything in `docs/DATA_COLLECTION.md`, plus: item id and calibrated difficulty; time on item; answer changes; skipped and returned; time left when answered (pressure); items seen but unanswered at timeout |

### 2.4 `event`: behaviour in the app (the "algorithm" layer)

A small fixed vocabulary, each with a few properties. This is what a feed
ranker has and we do not: what people looked at, hesitated over and walked
away from.

- **App life:** `app_open` (cold / warm, source: icon, notification, link),
  `app_background`, `app_close`, with foreground duration.
- **Screens:** `screen_view` (name, came-from) and its dwell time; tab
  switches; sub-tab switches (Overview / Measure / Data).
- **Browsing exercises:** chip filter chosen; cards scrolled into view
  (impression); card opened (brief sheet); **brief opened but not started**;
  started; time from open to start.
- **Setup:** each setting touched, old and new value; Advanced opened;
  difficulty preset chosen; setup abandoned.
- **Playlists:** opened, started, block skipped, finished, created, edited.
- **Results:** result screen dwell; "Play again", "Done", "How to play"; share.
- **Home:** ring seen with its fill; "Find out yours" tapped; goal closed.
- **Points and screen time:** points earned (source); shop viewed; buy tapped,
  confirmed or cancelled; minutes bought; **unlock used fully or re-locked
  early**; count of apps locked (never which apps; iOS does not tell us
  anyway); balance after; daily cap hit.
- **Measurement:** started, part order chosen (lifestyle first or test first),
  subtest started / finished / abandoned, result viewed, result revisited.
- **Money:** paywall shown (where from), dismissed, plan tapped, purchased,
  restored, cancelled.
- **Notifications:** permission asked / granted / denied; delivered; opened;
  time from delivery to open; opened-then-trained or not.
- **Account:** signed up, signed in (method), profile edited, reset.
- **Extension (web):** installed, each blocker toggled, per site.
- **Friction:** errors shown, dead taps (taps on nothing), rage taps (3+ fast
  taps in one place), back-outs within 2 s of opening a screen.

### 2.5 Self-report (optional, one tap, never blocking)

- Before the first session of the day, at most once: sleep last night
  (hours band), energy now (1–5), caffeine today (yes / no).
- After a session, sampled about 1 in 4: how hard did that feel (1–5).
  Perceived effort against measured difficulty is one of the best signals for
  setting difficulty.
- The lifestyle questions in the measurement (already built).

## 3. Per-session numbers computed from trials

Computed the same way on both platforms and server-side, from section 2.

**Accuracy**
- Raw accuracy and its 95% interval (Wilson).
- Accuracy by block and by third of the session.
- Signal detection where there are targets and non-targets: hits, misses,
  false alarms, correct rejections, **d′** (sensitivity), **criterion c**
  (cautious vs trigger-happy), per modality for N-Back.
- Error taxonomy counts per exercise (lures fallen for, order vs item errors,
  carry errors, false memories, false starts).

**Speed**
- Median RT, IQR, mean, SD, for correct and for wrong answers separately.
- **Coefficient of variation** (SD ÷ mean): steadiness of attention.
- **Lapses:** share of RTs over 2.5 × the session median.
- **Anticipations:** share under 150 ms (guessing).
- Ex-Gaussian fit (μ, σ, **τ**): τ is the slow tail, the cleanest single
  number for attention drifting.
- Hesitation: `rt_ms − first_input_ms`. Answer changes per trial.

**Speed against accuracy**
- Inverse efficiency (RT ÷ accuracy) and a balanced score, so "fast and
  sloppy" and "slow and right" land on one scale.
- **Post-error slowing** (RT after an error minus RT after a hit) and
  post-error accuracy: how a person reacts to their own mistakes.

**Within-session shape**
- **Warm-up cost:** first 10% of trials vs the middle.
- **Fatigue slope:** trend of accuracy and of RT across the session; minute at
  which accuracy first drops a set amount below the session's best stretch.
- **Breakdown trial / level:** where performance collapses as load rises.
- Level reached, time spent at each level, level changes (adaptive tasks).
- Within-session learning: slope over the first N trials at a fixed level.

**Task-specific headline estimates**
- N-Back: d′ at each n; **capacity estimate** (highest n held above a d′ bar).
- ICT: **SSRT** by the integration method (not mean go RT minus mean SSD,
  which is what the site computes today and is biased when stopping is not
  50%); go-omission rate; proactive slowing (go RT after a stop trial).
- CCT: fastest sustained interval; processing rate (items per minute right).
- Memory spans: span by a psychometric fit (the length recalled 50% of the
  time), not just "longest correct".
- RRT: accuracy and time by relation type and premise count; cost per extra
  premise (ms and accuracy).
- Mental Math: time per operation type; carry cost; typing time separated from
  thinking time (first keystroke vs the rest).
- Reaction Time: median, variability, false-start rate, foreperiod effect.

**Validity flags**
- Too fast to be real (many sub-150 ms answers).
- One-key or alternating-key patterns; accuracy at chance.
- Idle gap over a threshold; app backgrounded mid-run; pauses.
- Device frame drops during stimulus display.
- Session far outside the person's own range (possible different player).

## 4. The per-user profile: what Cogni "knows" about a person

Recomputed after every session and nightly. Each value is kept for three
windows (last 7 days, last 28 days, lifetime) with its uncertainty and the
number of sessions behind it.

### 4.1 Ability
- A latent level per domain (working memory, reasoning, attention and
  inhibition, processing speed, verbal, math, spatial), each with an error
  bar, updated like a chess rating from every session, weighted by settings
  difficulty and validity.
- Per-exercise skill level on the same scale.
- IQ and index scores from measurements, with dates; brain age.
- **Profile shape:** each domain relative to the person's own mean
  (strengths and weak spots, independent of overall level).

### 4.2 Learning
- **Learning curve per exercise:** a power-law fit giving start level, rate
  and ceiling; sessions to reach 80% of ceiling.
- **Plateau detection:** no real gain over the last N sessions, and for how long.
- Personal bests, dates, days since the last one.
- **Forgetting:** how much performance drops after a gap of 2, 7, 30 days, and
  how many sessions to recover (per person; this differs a lot).
- **Transfer:** do gains on one exercise show up on others in the same domain,
  and on measurement retests. The "is training working for you" number.

### 4.3 Stability and state
- Day-to-day variability of level (some people swing, some do not).
- Within-session attention steadiness (trend of CV and τ over weeks).
- **Time-of-day curve:** performance by local hour, the person's best and
  worst windows, weekday vs weekend.
- Sleep, energy and caffeine effects on their numbers (from 2.5), per person.
- **Fatigue profile:** the session length after which their accuracy falls;
  their best number of sessions per day.

### 4.4 Style
- Speed-accuracy position: cautious or impulsive (criterion, false-start
  rate, anticipation rate).
- Reaction to errors: slows down and recovers, or spirals (post-error
  slowing and accuracy).
- Error fingerprint: the mistakes they characteristically make per exercise.
- Difficulty appetite: settings chosen against what their level suggests
  (sandbagging, or reaching too far); perceived effort against real difficulty.
- **Time in the productive zone:** share of training at roughly 70–85%
  success, where training does the most.

### 4.5 Habit and engagement
- Active days per week; sessions and minutes per day; streak (current,
  longest, how streaks end).
- **Regularity:** how predictable their training time is (same hour every day
  vs scattered), a strong predictor of sticking with it.
- Ring-closing rate; minutes short on days they miss.
- Hour and weekday they usually train; time from app open to first exercise.
- **Preferences:** share of time per exercise and domain; exercises viewed
  but never started; exercises quit most; novelty-seeking (how often they try
  something new) against repetition.
- Quit profile: quit rate by exercise, by difficulty, by minute into the run.
- Notification response: open rate, delay, and whether an open leads to training.
- **Points economy:** earned per day, spent per day, balance trend (hoarder or
  spender), usual purchase size, share of unlocks ended early, days at the cap.
- Funnel position: signed up, first exercise, first measurement, day-2,
  day-7 and day-30 return, paid.
- **Churn risk:** a score from recency, falling frequency, shrinking sessions
  and rising quit rate. **Momentum:** the same signals pointing up.

### 4.6 Data quality
- Share of valid sessions; devices used; typical input method (touch RTs and
  mouse RTs are not comparable without a correction).
- **Device timing offset:** estimated per device model from the Reaction Time
  exercise across users, subtracted before comparing people.

## 5. Across users (needs volume)

- Percentile of every ability and per-exercise level, overall and within
  age band; norms per exercise at each settings difficulty.
- Item statistics for the measurement: difficulty, discrimination, guessing;
  reliability (split-half, test-retest); drift over time.
- Cohorts: by signup week, platform, age band, goal; retention curves.
- What predicts sticking with it and what predicts improvement (the inputs to
  better defaults and recommendations).
- Experiments: every user carries the variants they are in, so any change to
  defaults, copy or rewards can be read against all of the above.

## 6. What the Data tab shows

The tab is the user's window onto sections 3 and 4, not all of it at once.

1. **Now:** ability by domain with error bars and percentile; profile shape.
2. **Progress:** learning curve per exercise with plateau and best marks;
   level over time; transfer to measurements.
3. **How you train:** time-of-day curve; best session length; fatigue;
   regularity; productive-zone share.
4. **How you think:** speed-accuracy style; reaction to errors; attention
   steadiness; error fingerprint per exercise.
5. **Every session:** the full log, each run openable down to trial level.
6. **Export:** everything as a file.

Churn risk, funnel position and experiment variants are internal and never shown.

## 7. Storage

- New Supabase tables, all row-level-secured to the owner of the row:
  `contexts`, `sessions`, `trials`, `events`, and computed `session_features`,
  `user_features_daily`, `user_profile`.
- `trials` and `events` carry the envelope as columns and the rest as `jsonb`
  so exercises can add fields without a migration.
- Clients queue records locally and upload in batches (on session end, on
  backgrounding, on next open); the device-made `id` makes retries harmless.
- Rough size: a 5-minute run is 60–150 trial rows; a daily user makes about
  500–1,500 rows a day including events. Partition `trials` and `events` by
  month; keep raw trials indefinitely, raw events 13 months, features forever.
- Features are computed by SQL / a scheduled function from raw rows, so the
  formulas in section 3 exist once, server-side, for both platforms. The
  clients compute the same per-session numbers locally only to show the
  result screen instantly.
- The current `user_state` blob stays as the app-state sync; it stops being
  the record.

Creating these tables is additive, but per `docs/OPERATIONS.md` it still
waits for the owner's OK. iOS accounts and sync are not built yet and are a
prerequisite for cross-device data.

## 8. Build order

1. **Shared schema** as code on both platforms (this file turned into types),
   with a local queue. No upload yet.
2. **Trial capture everywhere:** iOS for all 12 exercises (today: none); web
   for the eight small games (today: none); bring existing web trials to the
   universal fields. Fix SSRT to the integration method.
3. **Session context:** settings snapshot, entry point, interruptions,
   validity flags, on both.
4. **Behaviour events** (2.4) on both.
5. **Upload:** tables, batching, iOS sign-in.
6. **Features:** per-session (section 3), then the profile (section 4).
7. **Data tab** rebuilt on those, same on site and app.
8. **Across users** (section 5) once there are enough people.

## 9. Privacy and consent (must ship with step 5, not after)

Not legal advice; these are the known obligations to check with someone
qualified before launch.

- The privacy policy must describe behaviour tracking inside the product in
  plain words, and the App Store privacy label must declare usage data,
  product interaction and identifiers linked to the user.
- **Sleep, energy, caffeine and lifestyle answers, and arguably cognitive
  scores, can count as health data** (a special category under GDPR). They
  need explicit opt-in, separate from the general terms, and must be
  deletable on their own.
- The age question has an "under 18" band: minors (the cut-off is 13 to 16
  depending on country) need a parent's consent for this kind of processing,
  or must be excluded from it.
- Users get export and delete of everything in section 2. Deleting an account
  deletes or anonymises its rows.
- Nothing here is sold or shared, no ad identifiers, no cross-app tracking, so
  no tracking-permission prompt is needed on iOS.
- Screen Time: Apple gives the app opaque tokens, not app names, and usage
  totals cannot leave the device. We record only counts and our own unlocks.
- Analytics on signed-out visitors uses the random per-install id only.

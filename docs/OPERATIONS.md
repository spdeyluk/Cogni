# Cogni — operations

How the product is hosted, built, deployed and checked. Nothing here is secret; secrets live in
Railway variables, Supabase secrets and the owner's Stripe dashboard only.

## Hosting

| Piece | Where | Notes |
|---|---|---|
| Web app | Railway, auto-deploys `main` | start command `npm start` = `node scripts/build-web.js && node server.js`; listens on `PORT` |
| Domain | getcogni.app, DNS on **Cloudflare** | apex CNAME (DNS-only) → the Railway service host; `www` 301 → apex via a Cloudflare redirect rule. Registrar is CheapNames but DNS changes go in Cloudflare |
| Auth, DB, edge functions | Supabase project `vuydvhvlcagelwbztewx` | Site URL `https://getcogni.app`; redirect URLs cover `getcogni.app/**` and `www.getcogni.app/**`; iOS deep link `cogni://auth-callback` |
| Payments | Stripe live account, Payment Link | see `supabase/STRIPE_SETUP.md`; dormant while everything is free |
| Source | GitHub `spdeyluk/Cogni`, public | origin uses SSH |

## Local development

```bash
npm ci
node scripts/build-web.js      # bundle src/app -> public/build/app.js (gitignored)
node server.js                 # http://localhost:4283
```

- Changes under `public/` (CSS, HTML, `landing-dots.js`, `ascii-brain.js`) show on reload.
  Changes under `src/` need the build step first.
- The server answers 403 for `/src/*` and `/node_modules/*` on purpose.
- New-visitor check: `http://localhost:4283/<path>?tester=1`. To get past the landing in an
  automated check, click `#landing-skip` or the "Skip" / "Look around first" / "Not now" controls.
- If a `node server.js` is already running on 4283 it is probably the owner's long-running dev
  server. Leave it; it serves `public/` live.

## Deploy and verify

1. Commit, `git push origin main`.
2. Railway builds and restarts (about one to two minutes). Poll for a marker string you know is in
   the new build, for example:
   ```bash
   until curl -s -A generic-client https://getcogni.app/lab.css?v=<new-version> | grep -q '<marker>'; do sleep 10; done
   ```
   For bundle changes fetch `https://getcogni.app/build/app.js` and grep for a new identifier.
3. Open the page in a real browser and look at it. The owner checks as a new visitor through
   `https://getcogni.app/?tester=1`; put that link at the end of the update message.

Cache busting: `public/index.html` references `lab.css?v=...`, `landing-dots.js?v=...`,
`ascii-brain.js?v=...`. Bump the value whenever the file changes (format `YYYYMMDD-<name><n>`).

## Supabase CLI

```bash
npm i -g supabase            # no Homebrew on the owner's machine
supabase login               # interactive; needs a TTY (device-code flow)
supabase link --project-ref vuydvhvlcagelwbztewx
```

- Reads: `supabase db query --remote --read-only --output-format json "select ..."` runs without
  confirmation.
- Mutations (`db query --remote -f file`, `functions deploy`, `secrets set`) need `--yes`. In agent
  shells the CLI refuses otherwise. Get the owner's explicit OK first for anything destructive and
  back the affected tables up.
- Edge functions: `supabase functions deploy stripe-webhook --no-verify-jwt`,
  `supabase functions deploy create-checkout`. `SUPABASE_URL`, `SUPABASE_ANON_KEY`,
  `SUPABASE_SERVICE_ROLE_KEY` are injected automatically; never set them by hand.
- Never run SQL against production through the dashboard SQL editor.
- Useful tables: `profiles`, `user_state` (one JSON snapshot per user; an empty snapshot with a
  fresh `updated_at` wipes a device on its next load), `entitlements` (written only by the
  webhook), `survey_responses` + view `survey_latest`, `friend_requests`.
- Full account reset recipe (used 2026-11-27, confirm with the owner and back up first): set every
  `user_state` snapshot to `{}` with a new `updated_at`, insert empty rows for users without one,
  delete `friend_requests`, `survey_responses`, `entitlements`, null the IQ fields on `profiles`;
  rating columns are guarded by trigger `protect_profile_rating` and need
  `set local cogni.allow_rating_write = 'on'` in the same transaction.

## Stripe

- The web button opens the Payment Link with `client_reference_id=<supabase uid>` and
  `prefilled_email`; `stripe-webhook` grants tier `pro` in `entitlements` on
  `checkout.session.completed` and follows subscription updates and deletions.
- Agents may **read** live Stripe (`stripe ... list --live`). Creating or changing live objects is
  done by the owner through the scripts in `supabase/scripts/`:
  `stripe-webhook-setup.sh` (creates or rotates the webhook endpoint and stores its secret without
  printing it) and `stripe-test-code.sh` (`setup` makes a one-use 100%-off code for an end-to-end
  check; `cleanup <sub_id>` cancels the test subscription and restores the link).
- Never ask for, print or store the secret key or the webhook signing secret. The owner sets them
  with `supabase secrets set STRIPE_SECRET_KEY=... --yes` from their clipboard.

## iOS build and screenshots

No xcodegen: the project file is hand-written (`ios/Cogni/Cogni.xcodeproj`, objectVersion 77, one
file-system-synchronised group). Xcode 26.x, iOS 26.1 minimum, bundle `com.spidey.cogni`.

```bash
xcodebuild -project ios/Cogni/Cogni.xcodeproj -scheme Cogni \
  -destination 'platform=iOS Simulator,name=iPhone 17 Pro' \
  -derivedDataPath <scratch>/dd CODE_SIGNING_ALLOWED=NO build
xcrun simctl boot <udid>            # xcrun simctl list devices | grep "iPhone 17 Pro"
xcrun simctl install <udid> <scratch>/dd/Build/Products/Debug-iphonesimulator/Cogni.app
xcrun simctl launch <udid> com.spidey.cogni -onboarded 1 -brain measure
xcrun simctl io <udid> screenshot shot.png
```

Launch arguments for screenshots and debugging: `-tab brain|exercises` (default Shop, the first tab; it was Home until 2026-12-28),
`-ageBand 25-34` (answers the age question, not saved; with `-sample 1` shows a brain age),
`-goalDone 1` (adds a 21-minute run today, not saved, and plays Home's ring-closed celebration),
`-screenTimeDemo 1|2` (Home's screen-time card as if two apps are locked; `2` = unlocked,
23 min left; Screen Time itself is never touched),
`-settings about|studies|profile` (with `-tab brain`; opens Settings, or Studies / Edit profile inside it; add `-scroll library` to open Studies at its filter chips),
`-play <exercise id>` (opens the exercise player), `-introSeen 1` (skip how to play),
`-autobegin 1` (skip setup), `-autoplay 1` (the game plays itself to its result),
`-noSessions 1` / `-sampleSessions 1` (empty / sample training record), `-exercise <id>`
(that exercise's sheet), `-builder 1` (playlist builder),
`-brain overview|measure`, `-scroll bottom` (My brain opens scrolled to the end), `-attempt 1|0` (a sample measurement half done / none), `-result 1|2` (with `-brain measure`: opens the result rings for the latest or sample measurement; 2 adds a sample report so the Full report button shows), `-noSitting 1`, `-sample 1`,
`-section routines` (Playlists), `-routine daily-detox` (that playlist's sheet),
`-paywall 1`, `-test 1` (opens My brain › Measure), `-subtest <id>`, `-autobegin 1`, `-autoplay 1`
(a robot answers inside a running subtest).

Re-export the Studies list after a change on the web: `node scripts/export-studies.mjs`.

Re-export the item bank after any change to the web bank: `node scripts/export-item-bank.mjs`.

Re-export the Spot the Fallacy bank after any change to `public/data/fallacy-*.json`:
`node scripts/export-fallacy.mjs` (copies both files to `ios/Cogni/Cogni/Resources/`).

## Tests

`npm test` (`node --test`). As of 2026-12-11: 118 tests, 116 pass, 2 fail in
`test/catItemBank.test.js` (see `docs/STATUS.md`).

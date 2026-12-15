# Cogni extension (Chrome, Helium and other Chromium browsers)

Version 0.1, built 2026-12-15. A site shield: shielded sites land on a Cogni page
before they load ("reddit.com can wait"). From there you either train on Cogni or,
after a 5-second pause, open the site for 5, 15 or 30 minutes. When the window
ends, open tabs of that site go back to the shield ("Time's up").

- `background.js`: declarativeNetRequest redirect rules (one per site, subdomains
  included), the open windows (`allow` in storage) and the alarm that ends them.
- `shield.html` / `shield.js`: the page a shielded site lands on. The original URL
  rides in the hash.
- `popup.html` / `popup.js`: toolbar popup. Shield on/off, today's counts, the site
  list, "Shield <current site>", add by typing. `popup.html?tab=1` is the same UI in a tab.
- `common.js`: shared helpers and defaults (sites, open lengths, wait).
- `ui.css`: the web app's kled dark spec. Inter is bundled from `public/assets/fonts`.

Everything is stored locally in `chrome.storage.local`. Nothing is sent anywhere and
nothing syncs to Cogni yet.

Defaults: tiktok.com, instagram.com, x.com, twitter.com, reddit.com, facebook.com.
YouTube is left off on purpose (often needed for work); one tap adds it.

## Install (development)

`chrome://extensions` (in Helium the same page) → turn on Developer mode → Load
unpacked → pick this `extension` folder. After editing files, press the reload
arrow on the extension's card.

## Test without touching your browser

Start a throwaway headless instance with its own profile and drive it over the
DevTools protocol:

    /Applications/Helium.app/Contents/MacOS/Helium --user-data-dir=<temp dir> \
      --headless=new --remote-debugging-port=9333 --no-first-run \
      --load-extension=$PWD/extension --disable-extensions-except=$PWD/extension about:blank

## Not built yet

Syncing held-back counts to My brain (needs sign-in in the extension), focus
schedules, Chrome Web Store listing (needs the owner's developer account).

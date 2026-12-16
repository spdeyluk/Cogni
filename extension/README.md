# Cogni extension (Chrome, Helium and other Chromium browsers)

Version 0.2.5, 2026-12-16. Distraction tools for YouTube, X, TikTok and Instagram, one
switch each, from a NordVPN-style toolbar popup (icon rail per site, search, hero card
with "Hide every distraction", quick switches, grouped tool list with "Turn all on/off"
per group, pause button). The site rail shows the real YouTube, X, TikTok and Instagram
logos in colour (Simple Icons paths, CC0).

| Site | Tools |
| --- | --- |
| YouTube | Shorts (and Shorts links open as normal videos), home feed, detours in search, recommended videos, end screens, comments, live chat, thumbnails, black and white thumbnails, view counts, likes and subscribers, notification badge |
| X | Home timeline, trends and suggestions, Explore/Grok/Premium links, images and videos, black and white media, likes/reposts/views, follower counts, notification badges |
| TikTok | For You feed, Explore and LIVE, comments, black and white videos, counts |
| Instagram | Reels, Explore, suggested posts, stories, black and white photos, likes and comment previews |

On by default: YouTube Shorts, X trends, TikTok For You, Instagram Reels.

## How it works

- `sites.js`: every site and tool (id, name, description, group, default). Shared by
  the popup and the content script. Add a tool here, then its rule in `content.css`.
- `content.js`: runs at document_start on the five domains. Writes the switched-on
  tools to `<html data-cogni="youtube.shorts youtube.views ...">` and the section to
  `data-cogni-path` (home, explore, reels...), puts them back if the site rewrites
  `<html>`, redirects `/shorts/<id>` to `/watch?v=<id>`, and marks the few things CSS
  cannot match (text such as the YouTube "Shorts" chip, view-count spans, Instagram
  "Suggested for you" posts) with `data-cogni-mark`.
- `content.css`: every rule is scoped to a `data-cogni` token, so nothing applies until
  a tool is on. Hidden feeds leave a short grey note ("Home feed hidden by Cogni").
- `popup.html` / `popup.css` / `popup.js`: the popup, kled dark palette. Opens on the
  site of the current tab.
- Storage: `chrome.storage.local` `{ settings: { <site>: { <tool>: bool } }, paused, lastSite }`.
  Nothing leaves the browser.

Verified on live YouTube (logged out, 2026-12-16): Shorts shelves/sidebar/chip, Shorts
redirect, home feed, thumbnails, views, likes, subscribers, comments, related, end screens.
TikTok For You verified logged out. X verified logged in (2026-12-16, every tool): X
rebuilt its web app in December 2026 and dropped almost every data-testid, so the X rules
now key off `<main>`, `<aside>`, `nav[aria-label="Primary"]`, `[data-engagement-action]`,
`.x-animated-count-visual`, `a[href$="/analytics"]` and profile link targets; the old
test ids stay as a fallback. Photos and videos are hidden by `content.js`, which climbs
from each picture to the whole media box (skipping overlays such as ALT) so no empty
frame is left. X re-adds "(1)" to the tab title as soon as it is removed, so the title is
left alone. Instagram and the logged-in parts of TikTok still need checking in a
logged-in browser; sites change their markup, so expect to retune selectors.

## Install (development)

`chrome://extensions` (Helium: same page) → Developer mode → Load unpacked → this
`extension` folder.

Self-update (0.2.2+): when loaded unpacked, `background.js` checks the extension's own
files every 3 seconds. Once a change has held still for one more check, it reloads the
extension and every open YouTube / X / TikTok / Instagram tab that isn't playing sound,
so edits in this folder reach the browser with no clicks. It needs Developer mode left
on (Chromium disables unpacked extensions on reload otherwise) and never runs for a
store install (`management.getSelf().installType !== "development"`). Versions before
0.2.2 have no worker: press the reload arrow on the Cogni card once.

X notification badges (side menu numbers and dots, the chat button, the account button
dot) are on by default since 0.2.2 and are one of the three X quick switches. They are
found by `content.js` as small absolutely placed bubbles holding a number or nothing.

## Test without touching your browser

    /Applications/Helium.app/Contents/MacOS/Helium --user-data-dir=<temp dir> \
      --headless=new --remote-debugging-port=9333 --no-first-run --lang=en-US \
      --load-extension=$PWD/extension --disable-extensions-except=$PWD/extension about:blank

Then drive it over the DevTools protocol (open `chrome-extension://<id>/popup.html`,
set storage there, load a site and check computed styles). Fresh profiles get the
sites' cookie banners first.

## Not built yet

Sync with a Cogni account, per-site schedules, Chrome Web Store listing (needs the
owner's developer account).

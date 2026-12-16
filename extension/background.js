// Development installs only (loaded unpacked from the repo): check the extension's own
// files every few seconds and, when one changes, reload the extension and the open
// YouTube / X / TikTok / Instagram tabs, so a pushed fix lands without anyone pressing
// the reload arrow on chrome://extensions. Store installs never run any of this.
const WATCHED = ["manifest.json", "sites.js", "content.js", "content.css", "background.js", "popup.html", "popup.css", "popup.js"];
const SITE_TABS = ["*://*.youtube.com/*", "*://*.x.com/*", "*://*.twitter.com/*", "*://*.tiktok.com/*", "*://*.instagram.com/*"];
const ALARM = "cogni-dev-watch";

async function isDevelopment() {
  const self = await chrome.management.getSelf();
  return self.installType === "development";
}

async function fingerprint() {
  const texts = await Promise.all(WATCHED.map((file) =>
    fetch(chrome.runtime.getURL(file), { cache: "no-store" }).then((r) => r.text()).catch(() => "")
  ));
  let hash = 5381;
  for (const char of texts.join("\u0000")) hash = ((hash * 33) ^ char.charCodeAt(0)) >>> 0;
  return String(hash);
}

async function check() {
  const now = await fingerprint();
  const { devFingerprint, devPending } = await chrome.storage.session.get(["devFingerprint", "devPending"]);
  if (!devFingerprint) {
    await chrome.storage.session.set({ devFingerprint: now });
    return;
  }
  if (now === devFingerprint) return;
  // Wait until the files hold still for one more check, so a batch of edits
  // causes one reload rather than several.
  if (now !== devPending) {
    await chrome.storage.session.set({ devPending: now });
    return;
  }
  await chrome.storage.local.set({ devReloadTabs: true });
  chrome.runtime.reload();
}

async function start() {
  if (!(await isDevelopment())) return;
  // Unpacked extensions may fire alarms more often than the 30 s store minimum.
  chrome.alarms.create(ALARM, { periodInMinutes: 0.05 });
  const { devReloadTabs } = await chrome.storage.local.get("devReloadTabs");
  if (devReloadTabs) {
    await chrome.storage.local.remove("devReloadTabs");
    // Leave tabs that are playing sound alone (a video mid-play); they pick up the
    // change on their next reload.
    for (const tab of await chrome.tabs.query({ url: SITE_TABS })) if (!tab.audible) chrome.tabs.reload(tab.id);
  }
  // Remember the files as they are now, so the next change is measured from here.
  await chrome.storage.session.set({ devFingerprint: await fingerprint() });
}

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM) check();
});
chrome.runtime.onInstalled.addListener(start);
chrome.runtime.onStartup.addListener(start);

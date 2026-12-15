// Shared by the background worker, the shield page and the popup.
const COGNI_URL = "https://getcogni.app";
const TRAIN_URL = `${COGNI_URL}/exercises`;
// Shielded on install. YouTube is left off: people often need it for work,
// and one tap in the popup adds it.
const DEFAULT_SITES = ["tiktok.com", "instagram.com", "x.com", "twitter.com", "reddit.com", "facebook.com"];
const OPEN_MINUTES = [5, 15, 30];
const OPEN_WAIT_SECONDS = 5;

function todayKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

// "https://www.Reddit.com/r/x" or "reddit.com" -> "reddit.com"; null when it is not a site.
function cleanSite(input) {
  let value = String(input ?? "").trim().toLowerCase();
  if (!value) return null;
  if (!/^[a-z][a-z0-9+.-]*:\/\//.test(value)) value = `https://${value}`;
  let host;
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    host = url.hostname;
  } catch {
    return null;
  }
  host = host.replace(/^www\./, "").replace(/\.$/, "");
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) ? host : null;
}

// The shielded site a URL belongs to (subdomains included), or null.
function siteFor(url, sites) {
  let host;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
  return sites.find((site) => host === site || host.endsWith(`.${site}`)) ?? null;
}

async function loadState() {
  const saved = await chrome.storage.local.get(["sites", "enabled", "allow", "stats"]);
  const day = todayKey();
  const stats = saved.stats && saved.stats.day === day ? saved.stats : { day, held: 0, opened: 0, visits: {} };
  return {
    sites: Array.isArray(saved.sites) ? saved.sites : DEFAULT_SITES.slice(),
    enabled: saved.enabled !== false,
    allow: saved.allow && typeof saved.allow === "object" ? saved.allow : {},
    stats
  };
}

function minutesLeft(until, now = Date.now()) {
  return Math.max(1, Math.ceil((until - now) / 60000));
}

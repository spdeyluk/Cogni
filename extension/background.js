// Cogni extension worker. Shielded sites are redirected to shield.html by
// declarativeNetRequest before the page loads; "Open anyway" lifts the rule for
// that site for a few minutes and an alarm puts it back.
importScripts("common.js");

const SHIELD_URL = chrome.runtime.getURL("shield.html");
const RULE_BASE = 1000;
const OPEN_ENDS_ALARM = "cogni-open-ends";

function shieldRule(site, id) {
  const host = site.replace(/\./g, "\\.");
  return {
    id,
    priority: 1,
    action: { type: "redirect", redirect: { regexSubstitution: `${SHIELD_URL}#\\0` } },
    condition: { regexFilter: `^https?://([^/?#]*\\.)?${host}([:/?#].*)?$`, resourceTypes: ["main_frame"] }
  };
}

// Rebuild the rules from storage. Calls are queued so two never interleave.
let queue = Promise.resolve();
function syncRules() {
  queue = queue.then(applyRules, applyRules);
  return queue;
}

async function applyRules() {
  const state = await loadState();
  const now = Date.now();
  const allow = Object.fromEntries(Object.entries(state.allow).filter(([site, until]) => until > now && state.sites.includes(site)));
  if (JSON.stringify(allow) !== JSON.stringify(state.allow)) await chrome.storage.local.set({ allow });
  const addRules = state.enabled
    ? state.sites.filter((site) => !allow[site]).map((site, i) => shieldRule(site, RULE_BASE + i))
    : [];
  const current = await chrome.declarativeNetRequest.getDynamicRules();
  await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: current.map((rule) => rule.id), addRules });
  await chrome.alarms.clear(OPEN_ENDS_ALARM);
  const ends = Object.values(allow);
  if (ends.length) await chrome.alarms.create(OPEN_ENDS_ALARM, { when: Math.min(...ends) + 250 });
}

chrome.runtime.onInstalled.addListener(async () => {
  const saved = await chrome.storage.local.get(["sites", "enabled"]);
  if (!Array.isArray(saved.sites)) await chrome.storage.local.set({ sites: DEFAULT_SITES.slice() });
  if (typeof saved.enabled !== "boolean") await chrome.storage.local.set({ enabled: true });
  await syncRules();
});
chrome.runtime.onStartup.addListener(() => syncRules());

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && (changes.sites || changes.enabled)) syncRules();
});

// An open window ended: shield the site again and send its open tabs back to the shield.
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== OPEN_ENDS_ALARM) return;
  const state = await loadState();
  const now = Date.now();
  const ended = Object.entries(state.allow).filter(([, until]) => until <= now).map(([site]) => site);
  await syncRules();
  if (!state.enabled) return;
  for (const site of ended) {
    const tabs = await chrome.tabs.query({ url: [`*://${site}/*`, `*://*.${site}/*`] });
    for (const tab of tabs) {
      if (tab.id != null && tab.url) chrome.tabs.update(tab.id, { url: `${SHIELD_URL}?ended=1#${tab.url}` });
    }
  }
});

async function handle(message) {
  if (message?.type === "held") {
    const state = await loadState();
    const site = String(message.site ?? "");
    state.stats.held += 1;
    state.stats.visits[site] = (state.stats.visits[site] ?? 0) + 1;
    await chrome.storage.local.set({ stats: state.stats });
    return { ok: true, visits: state.stats.visits[site] };
  }
  if (message?.type === "open") {
    const state = await loadState();
    const site = String(message.site ?? "");
    if (!state.sites.includes(site)) return { ok: true };
    const minutes = OPEN_MINUTES.includes(message.minutes) ? message.minutes : OPEN_MINUTES[0];
    state.allow[site] = Date.now() + minutes * 60000;
    state.stats.opened += 1;
    await chrome.storage.local.set({ allow: state.allow, stats: state.stats });
    await syncRules();
    return { ok: true };
  }
  return { ok: false };
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== chrome.runtime.id) return false;
  handle(message).then(reply, (error) => reply({ ok: false, error: String(error) }));
  return true;
});

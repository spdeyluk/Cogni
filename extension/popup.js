// Toolbar popup. Built once per site; switches update in place so keyboard
// focus survives a toggle.
const $ = (id) => document.getElementById(id);
const SVG_NS = "http://www.w3.org/2000/svg";
const CHECK = '<path d="M5.5 12.5l4 4L18.5 7.5"/>';

let settings = {};
let paused = false;
let siteId = COGNI_SITES[0].id;
let query = "";

const siteById = (id) => COGNI_SITES.find((s) => s.id === id) ?? COGNI_SITES[0];
const isOn = (site, tool) => cogniToolOn(settings, site.id, tool);
const countOn = (site) => site.tools.filter((tool) => isOn(site, tool)).length;

function svg(inner, className) {
  const el = document.createElementNS(SVG_NS, "svg");
  el.setAttribute("viewBox", "0 0 24 24");
  el.setAttribute("aria-hidden", "true");
  if (className) el.setAttribute("class", className);
  el.innerHTML = inner; // static markup from sites.js / this file only
  return el;
}
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

async function setTools(site, ids, value) {
  const next = { ...settings, [site.id]: { ...(settings[site.id] ?? {}) } };
  for (const id of ids) next[site.id][id] = value;
  settings = next;
  sync();
  await chrome.storage.local.set({ settings: next });
}
async function setPaused(value) {
  paused = value;
  sync();
  await chrome.storage.local.set({ paused: value });
}

// ----- Building -------------------------------------------------------------
function switchFor(site, tool) {
  const wrap = el("span", "switch");
  const input = document.createElement("input");
  input.type = "checkbox";
  input.setAttribute("role", "switch");
  input.setAttribute("aria-label", tool.name);
  input.dataset.site = site.id;
  input.dataset.tool = tool.id;
  input.addEventListener("change", () => setTools(site, [tool.id], input.checked));
  const track = el("span", "switch-track");
  track.append(el("span", "switch-thumb"));
  wrap.append(input, track);
  return wrap;
}

function rowFor(site, tool, showSite) {
  const row = el("div", "row");
  const text = el("div", "row-text");
  const name = el("span", "row-name");
  if (showSite) name.append(el("span", "row-site", site.name));
  name.append(document.createTextNode(tool.name));
  text.append(name, el("span", "row-desc", tool.desc));
  row.append(text, switchFor(site, tool));
  row.addEventListener("click", (event) => {
    if (event.target instanceof HTMLInputElement) return;
    const input = row.querySelector("input");
    input.checked = !input.checked;
    input.dispatchEvent(new Event("change"));
  });
  return row;
}

function buildRail() {
  const rail = $("rail");
  rail.replaceChildren(...COGNI_SITES.map((site) => {
    const tab = el("button", "rail-tab");
    tab.type = "button";
    tab.setAttribute("role", "tab");
    tab.setAttribute("aria-label", site.name);
    tab.title = site.name;
    tab.dataset.site = site.id;
    tab.append(svg(site.logo || site.glyph), el("span", "dot"));
    tab.addEventListener("click", () => {
      siteId = site.id;
      chrome.storage.local.set({ lastSite: site.id });
      if (query) {
        query = "";
        $("search").value = "";
      }
      buildSite();
    });
    return tab;
  }));
}

function buildSite() {
  const site = siteById(siteId);
  $("results").hidden = true;
  $("site-view").hidden = false;
  $("hero-title").textContent = site.name;
  $("hero-glyph").innerHTML = site.glyph;
  $("hero-mark").innerHTML = site.glyph;

  const quick = site.tools.filter((tool) => tool.quick).slice(0, 3);
  $("tiles").replaceChildren(...quick.map((tool) => {
    const tile = el("button", "tile");
    tile.type = "button";
    tile.dataset.site = site.id;
    tile.dataset.tool = tool.id;
    const state = el("span", "tile-state");
    state.append(svg(CHECK));
    const name = el("span", "tile-name", tool.short);
    tile.append(state, name, el("span", "tile-sub"));
    tile.addEventListener("click", () => setTools(site, [tool.id], !isOn(site, tool)));
    return tile;
  }));

  const groups = [...new Set(site.tools.map((tool) => tool.group))];
  $("groups").replaceChildren(...groups.map((group) => {
    const tools = site.tools.filter((tool) => tool.group === group);
    const block = el("section", "block");
    const head = el("div", "block-head");
    const link = el("button", "block-link");
    link.type = "button";
    link.dataset.group = group;
    link.addEventListener("click", () => setTools(site, tools.map((t) => t.id), !tools.every((t) => isOn(site, t))));
    head.append(el("h2", null, group), link);
    const card = el("div", "card");
    card.append(...tools.map((tool) => rowFor(site, tool, false)));
    block.append(head, card);
    return block;
  }));
  $("scroll").scrollTop = 0;
  sync();
}

function buildResults() {
  const q = query.toLowerCase();
  const matches = COGNI_SITES.flatMap((site) => site.tools
    .filter((tool) => `${site.name} ${tool.name} ${tool.short} ${tool.desc} ${tool.group}`.toLowerCase().includes(q))
    .map((tool) => [site, tool]));
  $("site-view").hidden = true;
  const results = $("results");
  results.hidden = false;
  if (!matches.length) {
    results.replaceChildren(el("p", "empty", `No tools match "${query}".`));
    return;
  }
  const card = el("div", "card");
  card.append(...matches.map(([site, tool]) => rowFor(site, tool, true)));
  results.replaceChildren(card);
  sync();
}

// ----- Syncing state into the built UI --------------------------------------
function sync() {
  const site = siteById(siteId);
  document.body.classList.toggle("is-paused", paused);
  $("pause").setAttribute("aria-pressed", String(paused));
  $("pause").title = paused ? "Resume on every site" : "Pause on every site";

  for (const tab of document.querySelectorAll(".rail-tab")) {
    const tabSite = siteById(tab.dataset.site);
    tab.setAttribute("aria-selected", String(tabSite.id === siteId));
    tab.querySelector(".dot").hidden = paused || countOn(tabSite) === 0;
  }

  const on = countOn(site);
  const total = site.tools.length;
  const status = $("hero-status");
  status.textContent = paused
    ? "Paused on every site"
    : on === 0 ? "Nothing hidden yet" : on === total ? "Every distraction hidden" : `${on} of ${total} distractions hidden`;
  status.classList.toggle("is-on", !paused && on > 0);
  $("hero-badge").classList.toggle("is-on", !paused && on > 0);
  const cta = $("hero-cta");
  cta.classList.toggle("is-secondary", !paused && on === total);
  cta.textContent = paused ? "Resume Cogni" : on === total ? "Show everything again" : "Hide every distraction";

  for (const input of document.querySelectorAll(".switch input")) {
    const s = siteById(input.dataset.site);
    const tool = s.tools.find((t) => t.id === input.dataset.tool);
    input.checked = isOn(s, tool);
  }
  for (const tile of document.querySelectorAll(".tile")) {
    const s = siteById(tile.dataset.site);
    const tool = s.tools.find((t) => t.id === tile.dataset.tool);
    const value = isOn(s, tool);
    tile.setAttribute("aria-pressed", String(value));
    tile.querySelector(".tile-sub").textContent = value ? "Hidden" : "Showing";
  }
  for (const link of document.querySelectorAll(".block-link[data-group]")) {
    const tools = site.tools.filter((t) => t.group === link.dataset.group);
    link.textContent = tools.every((t) => isOn(site, t)) ? "Turn all off" : "Turn all on";
  }
}

// ----- Events -------------------------------------------------------------
$("hero-cta").addEventListener("click", () => {
  if (paused) return setPaused(false);
  const site = siteById(siteId);
  setTools(site, site.tools.map((t) => t.id), countOn(site) !== site.tools.length);
});
$("pause").addEventListener("click", () => setPaused(!paused));
$("jump-all").addEventListener("click", () => $("groups").scrollIntoView({ behavior: "smooth", block: "start" }));
$("search").addEventListener("input", (event) => {
  query = event.target.value.trim();
  if (query) buildResults();
  else buildSite();
});
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (changes.settings) settings = changes.settings.newValue ?? {};
  if (changes.paused) paused = Boolean(changes.paused.newValue);
  if (changes.settings || changes.paused) sync();
});

(async () => {
  const saved = await chrome.storage.local.get(["settings", "paused", "lastSite"]);
  settings = saved.settings ?? {};
  paused = Boolean(saved.paused);
  siteId = siteById(saved.lastSite).id;
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const fromTab = tab?.url ? cogniSiteForHost(new URL(tab.url).hostname) : null;
    if (fromTab) siteId = fromTab.id;
  } catch {
    // No tab access (opened as a page): keep the last site.
  }
  buildRail();
  buildSite();
})();

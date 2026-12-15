// Toolbar popup (also opened as a tab from the shield page with ?tab=1).
const $ = (id) => document.getElementById(id);
if (new URLSearchParams(location.search).has("tab")) document.body.classList.add("is-tab");
$("train").href = TRAIN_URL;

let currentSite = null;

function removeIcon() {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", "M6 6l12 12M18 6L6 18");
  svg.append(path);
  return svg;
}

async function saveSites(sites) {
  await chrome.storage.local.set({ sites });
}

async function render() {
  const state = await loadState();
  const now = Date.now();
  $("enabled").checked = state.enabled;
  $("switch-label").textContent = state.enabled ? "Shield on" : "Shield off";
  document.body.classList.toggle("is-off", !state.enabled);
  $("held").textContent = String(state.stats.held);
  $("opened").textContent = String(state.stats.opened);
  $("count").textContent = String(state.sites.length);

  const rows = state.sites.map((site) => {
    const li = document.createElement("li");
    li.className = "pop-site";
    const name = document.createElement("span");
    name.className = "pop-site-name";
    name.textContent = site;
    li.append(name);
    const until = state.allow[site];
    if (until > now) {
      const tag = document.createElement("span");
      tag.className = "pop-site-tag";
      tag.textContent = `Open · ${minutesLeft(until, now)} min left`;
      li.append(tag);
    }
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "pop-remove";
    remove.setAttribute("aria-label", `Stop shielding ${site}`);
    remove.append(removeIcon());
    remove.addEventListener("click", () => saveSites(state.sites.filter((s) => s !== site)));
    li.append(remove);
    return li;
  });
  if (!rows.length) {
    const empty = document.createElement("li");
    empty.className = "pop-empty";
    empty.textContent = "No sites shielded yet.";
    rows.push(empty);
  }
  $("sites").replaceChildren(...rows);

  const canAdd = currentSite && !siteFor(`https://${currentSite}/`, state.sites);
  $("add-current").hidden = !canAdd;
  if (canAdd) $("current-site").textContent = currentSite;
}

async function addSite(input) {
  const site = cleanSite(input);
  const error = $("add-error");
  if (!site) {
    error.textContent = "That doesn't look like a site. Try something like youtube.com.";
    error.hidden = false;
    return false;
  }
  error.hidden = true;
  const state = await loadState();
  if (!siteFor(`https://${site}/`, state.sites)) await saveSites([site, ...state.sites]);
  return true;
}

$("enabled").addEventListener("change", (event) => chrome.storage.local.set({ enabled: event.target.checked }));
$("add-current").addEventListener("click", () => currentSite && addSite(currentSite));
$("add-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (await addSite($("add-input").value)) $("add-input").value = "";
});
$("add-input").addEventListener("input", () => ($("add-error").hidden = true));
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local") render();
});

(async () => {
  if (!document.body.classList.contains("is-tab")) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.url && /^https?:/.test(tab.url)) currentSite = cleanSite(tab.url);
  }
  await render();
  setInterval(render, 30000);
})();

// The page a shielded site lands on. The original URL rides in the hash.
(async () => {
  const target = location.hash.slice(1);
  const ended = new URLSearchParams(location.search).has("ended");
  const state = await loadState();
  const site = /^https?:\/\//.test(target) ? siteFor(target, state.sites) ?? cleanSite(target) : null;
  const $ = (id) => document.getElementById(id);
  $("train").href = TRAIN_URL;

  const ordinal = (n) => {
    const tail = n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" }[n % 10] ?? "th");
    return `${n}${tail}`;
  };

  // Count a visit once per landing, not on every reload of this page.
  let visits = state.stats.visits[site] ?? 0;
  const seenKey = `held:${target}`;
  if (site && !sessionStorage.getItem(seenKey)) {
    sessionStorage.setItem(seenKey, "1");
    const reply = await chrome.runtime.sendMessage({ type: "held", site });
    if (reply?.visits) visits = reply.visits;
  }

  if (site) {
    document.title = `${site} · Cogni`;
    $("title").textContent = ended ? `Time's up on ${site}` : `${site} can wait`;
    $("eyebrow").textContent = ended ? "Your open window ended" : visits > 1 ? `${ordinal(visits)} visit today` : "First visit today";
    $("copy").textContent = ended
      ? "Train for a few minutes, or open it again after a short pause."
      : "Train for a few minutes first, or open it anyway after a short pause.";
  }

  // "Open anyway" unlocks after a short wait; the pause is the point.
  const open = $("open");
  if (!site) {
    open.hidden = true;
  } else {
    // Timed against the clock, so a throttled background tab doesn't stretch it.
    const readyAt = Date.now() + OPEN_WAIT_SECONDS * 1000;
    const tick = () => {
      const left = Math.ceil((readyAt - Date.now()) / 1000);
      if (left > 0) {
        open.textContent = `Open anyway in ${left}`;
        setTimeout(tick, 200);
      } else {
        open.textContent = "Open anyway";
        open.disabled = false;
      }
    };
    tick();
  }

  open.addEventListener("click", () => {
    const row = document.createElement("div");
    row.className = "shield-open-for";
    const label = document.createElement("span");
    label.textContent = "Open for";
    row.append(label);
    for (const minutes of OPEN_MINUTES) {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "btn-chip";
      chip.textContent = `${minutes} min`;
      chip.addEventListener("click", async () => {
        row.querySelectorAll("button").forEach((b) => (b.disabled = true));
        await chrome.runtime.sendMessage({ type: "open", site, minutes });
        location.replace(target);
      });
      row.append(chip);
    }
    $("actions").replaceWith(row);
    row.querySelector("button")?.focus();
  });

  $("close").addEventListener("click", async () => {
    const tab = await chrome.tabs.getCurrent();
    if (tab?.id != null) chrome.tabs.remove(tab.id);
  });
  $("edit").addEventListener("click", () => {
    chrome.tabs.create({ url: chrome.runtime.getURL("popup.html?tab=1") });
  });
})();

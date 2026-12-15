// Runs at document_start on the supported sites. Writes the switched-on tools to
// <html data-cogni="site.tool ...">, the current section to data-cogni-path, and
// marks the few things CSS cannot find on its own (text-only matches).
(() => {
  const site = cogniSiteForHost(location.hostname);
  if (!site) return;
  const root = document.documentElement;
  let tools = new Set();
  let tokens = "";
  let path = "";

  function sectionOf(pathname) {
    const p = pathname.toLowerCase();
    if (site.id === "x") return p === "/home" ? "home" : p.startsWith("/explore") ? "explore" : "other";
    if (site.id === "tiktok") return p === "/" || p.startsWith("/foryou") ? "foryou" : p.startsWith("/explore") ? "explore" : p.startsWith("/live") ? "live" : "other";
    if (site.id === "instagram") return p === "/" ? "home" : p.startsWith("/reels") ? "reels" : p.startsWith("/explore") ? "explore" : "other";
    return "other";
  }

  // Sites re-render <html> attributes now and then; put ours back.
  function writeAttributes() {
    if (root.getAttribute("data-cogni") !== tokens) root.setAttribute("data-cogni", tokens);
    if (root.getAttribute("data-cogni-path") !== path) root.setAttribute("data-cogni-path", path);
  }

  function checkLocation() {
    if (site.id === "youtube" && tools.has("shorts")) {
      const match = location.pathname.match(/^\/shorts\/([\w-]{6,})/);
      if (match) {
        location.replace(`/watch?v=${match[1]}`);
        return;
      }
    }
    const next = sectionOf(location.pathname);
    if (next !== path) {
      path = next;
      writeAttributes();
    }
  }

  // ----- Text matches CSS cannot do --------------------------------------
  const VIEWS = /\b(views?|watching)\b/i;
  const BARE_COUNT = /^[\d.,\s]+[KMB]?$/i;
  function mark(el, name) {
    const marks = (el.getAttribute("data-cogni-mark") || "").split(" ").filter(Boolean);
    if (!marks.includes(name)) el.setAttribute("data-cogni-mark", [...marks, name].join(" "));
  }
  function unmark(el, name) {
    const marks = (el.getAttribute("data-cogni-mark") || "").split(" ").filter((m) => m && m !== name);
    if (marks.length) el.setAttribute("data-cogni-mark", marks.join(" "));
    else el.removeAttribute("data-cogni-mark");
  }
  const markers = {
    youtube: () => {
      if (tools.has("shorts")) {
        for (const chip of document.querySelectorAll("yt-chip-cloud-chip-renderer, chip-shape")) {
          if (chip.textContent.trim() === "Shorts") mark(chip, "shorts");
        }
      }
      if (tools.has("views")) {
        // Under the video ("1.2B views") and in classic result rows ("59M", "11K watching").
        for (const span of document.querySelectorAll("ytd-watch-info-text #info span, ytd-video-meta-block #metadata-line > span")) {
          const text = span.textContent.trim();
          if (VIEWS.test(text) || BARE_COUNT.test(text)) mark(span, "views");
          else unmark(span, "views");
        }
      }
    },
    instagram: () => {
      if (tools.has("suggested")) {
        for (const article of document.querySelectorAll("article:not([data-cogni-checked])")) {
          if (/Suggested for you|Suggested posts/i.test(article.textContent.slice(0, 400))) mark(article, "suggested");
          if (article.querySelector("header")) article.setAttribute("data-cogni-checked", "");
        }
      }
    }
  };
  const marker = markers[site.id];
  let scanTimer = 0;
  const observer = marker ? new MutationObserver(() => {
    if (!scanTimer) scanTimer = setTimeout(() => { scanTimer = 0; marker(); }, 250);
  }) : null;
  function updateObserver() {
    if (!observer) return;
    observer.disconnect();
    if (tokens) {
      observer.observe(root, { childList: true, subtree: true, characterData: true });
      marker();
    }
  }

  async function load() {
    const { settings = {}, paused = false } = await chrome.storage.local.get(["settings", "paused"]);
    tools = new Set(paused ? [] : site.tools.filter((tool) => cogniToolOn(settings, site.id, tool)).map((tool) => tool.id));
    tokens = [...tools].map((id) => `${site.id}.${id}`).join(" ");
    path = sectionOf(location.pathname);
    writeAttributes();
    checkLocation();
    updateObserver();
  }

  new MutationObserver(writeAttributes).observe(root, { attributes: true, attributeFilter: ["data-cogni", "data-cogni-path"] });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && (changes.settings || changes.paused)) load();
  });
  // Single-page sites change the URL without a page load.
  setInterval(checkLocation, 400);
  window.addEventListener("yt-navigate-finish", checkLocation);
  load();
})();

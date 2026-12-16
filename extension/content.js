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
    if (site.id === "tiktok") {
      if (p === "/" || p.startsWith("/foryou")) return "foryou";
      for (const [prefix, section] of [["/explore", "explore"], ["/live", "live"], ["/shortdrama", "dramas"], ["/friends", "friends"]]) {
        if (p.startsWith(prefix)) return section;
      }
      return "other";
    }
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
  const X_MEDIA = 'article :is(a[data-engagement-action="media"], [aria-label="Video"], video, img[src*="/media/"], img[src*="video_thumb"], img[src*="card_img"]):not([data-cogni-mark~="media"], [data-cogni-mark~="media"] *)';
  const X_BADGE_HOSTS = 'nav[aria-label="Primary"] a, [data-slot="xds-dock-launcher"], button[aria-label="Account menu"], a[data-testid^="AppTabBar_"]';
  // True when everything else in the parent is either already-hidden media or an
  // overlay (absolutely placed badges like ALT, 0:15 or a card's title strip).
  function aloneExceptMedia(node) {
    const parent = node.parentElement;
    for (const child of parent.childNodes) {
      if (child === node) continue;
      if (child.nodeType === 3) {
        if (child.textContent.trim()) return false;
        continue;
      }
      if (child.nodeType !== 1) continue;
      if ((child.getAttribute("data-cogni-mark") || "").split(" ").includes("media")) continue;
      const style = getComputedStyle(child);
      if (style.position === "absolute" || style.position === "fixed" || style.display === "none") continue;
      return false;
    }
    return true;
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
    x: () => {
      if (tools.has("media")) {
        // Hide the whole media box, not just the picture: climb from each photo or
        // video while it is the only thing in its wrapper (or its siblings are
        // already hidden media), so no empty rounded frame is left behind.
        for (const found of document.querySelectorAll(X_MEDIA)) {
          const article = found.closest("article");
          if (!article) continue;
          // Link previews: hide the whole card, not just its picture.
          let node = found.closest('[aria-label="Video"], a[data-engagement-action="media"]') || (found.matches('img[src*="card_img"]') && found.closest("a")) || found;
          while (node.parentElement && node.parentElement !== article && aloneExceptMedia(node)) node = node.parentElement;
          mark(node, "media");
        }
      }
      if (tools.has("badge")) {
        // Unread badges are small absolutely placed bubbles on the menu icons, the
        // chat button and the account button: a number ("4", "20+") or a bare dot.
        for (const host of document.querySelectorAll(X_BADGE_HOSTS)) {
          for (const el of host.querySelectorAll("span, div")) {
            if (el.closest('[data-cogni-mark~="badge"]')) continue;
            if (getComputedStyle(el).position !== "absolute") continue;
            const text = el.textContent.trim();
            if (text && !/^\d+\+?$/.test(text)) continue;
            mark(el, "badge");
          }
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

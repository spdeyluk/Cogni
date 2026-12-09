// The landing hero texture, after kled.ai: tiny 2px squares on a 6px grid whose
// brightness drifts through a slow 3D noise field, like a halftone map breathing.
// The dots never move — only their intensity changes — so there is no moiré and
// nothing to re-sample on scroll. Clear where the headline sits, gone before
// the content. One still frame under reduced motion.
(() => {
  const canvas = document.getElementById("landing-dots");
  if (!canvas || !canvas.getContext) return;
  const landing = canvas.parentElement;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return;

  const PITCH = 6;      // grid pitch, CSS px
  const DOT = 2;        // square size, CSS px
  const HEIGHT = 760;   // texture height, CSS px (matches the old ::before)
  const LATTICE = 3;    // noise is sampled every 3 cells and interpolated
  const FPS = 30;
  const MAX_ALPHA = 0.7;

  // Seeded permutation for a repeatable 3D value noise.
  const PERM = new Uint8Array(512);
  {
    const p = Array.from({ length: 256 }, (_, i) => i);
    let seed = 1337;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 255; i > 0; i -= 1) { const j = Math.floor(rnd() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
    for (let i = 0; i < 512; i += 1) PERM[i] = p[i & 255];
  }
  const hash = (x, y, z) => PERM[(PERM[(PERM[x & 255] + y) & 255] + z) & 255] / 255;
  const fade = (t) => t * t * (3 - 2 * t);
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  function noise3(x, y, z) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const u = fade(x - xi), v = fade(y - yi), w = fade(z - zi);
    const x00 = hash(xi, yi, zi) + (hash(xi + 1, yi, zi) - hash(xi, yi, zi)) * u;
    const x10 = hash(xi, yi + 1, zi) + (hash(xi + 1, yi + 1, zi) - hash(xi, yi + 1, zi)) * u;
    const x01 = hash(xi, yi, zi + 1) + (hash(xi + 1, yi, zi + 1) - hash(xi, yi, zi + 1)) * u;
    const x11 = hash(xi, yi + 1, zi + 1) + (hash(xi + 1, yi + 1, zi + 1) - hash(xi, yi + 1, zi + 1)) * u;
    const y0 = x00 + (x10 - x00) * v, y1 = x01 + (x11 - x01) * v;
    return y0 + (y1 - y0) * w;
  }

  // Colours come from the page so a theme change never leaves a wrong block.
  const parseRgb = (s) => { const m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)/.exec(s || ""); return m ? [+m[1], +m[2], +m[3]] : [22, 22, 22]; };
  let bg = [22, 22, 22], ink = [154, 159, 171];
  function readColours() {
    bg = parseRgb(getComputedStyle(landing).backgroundColor);
    const lum = (0.2126 * bg[0] + 0.7152 * bg[1] + 0.0722 * bg[2]) / 255;
    ink = lum < 0.5 ? [154, 159, 171] : [185, 190, 202];
  }

  let dpr = 1, W = 0, H = HEIGHT, cols = 0, rows = 0, lcols = 0, lrows = 0;
  let img = null, px = null, mask = null, lattice = null, bgPacked = 0;
  const little = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
  const pack = (r, g, b) => little ? ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0 : ((r << 24) | (g << 16) | (b << 8) | 255) >>> 0;

  function layout() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = Math.max(1, Math.round(landing.clientWidth));
    H = HEIGHT;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    cols = Math.ceil(W / PITCH);
    rows = Math.ceil(H / PITCH);
    lcols = Math.ceil(cols / LATTICE) + 2;
    lrows = Math.ceil(rows / LATTICE) + 2;
    img = ctx.createImageData(canvas.width, canvas.height);
    px = new Uint32Array(img.data.buffer);
    readColours();
    bgPacked = pack(bg[0], bg[1], bg[2]);
    px.fill(bgPacked);
    lattice = new Float32Array(lcols * lrows);
    // The mask is fixed per layout: clear around the headline, fading toward the
    // bottom of the hero, a touch stronger at the sides.
    mask = new Float32Array(cols * rows);
    const cx = W * 0.5, cy = H * 0.44, rx = W * 0.36, ry = H * 0.32;
    for (let r = 0; r < rows; r += 1) {
      const y = r * PITCH + PITCH / 2;
      const fy = y / H;
      const vertical = fy < 0.46 ? 1 : fy < 0.72 ? 1 - 0.45 * ((fy - 0.46) / 0.26) : 0.55 * (1 - (fy - 0.72) / 0.28);
      for (let c = 0; c < cols; c += 1) {
        const x = c * PITCH + PITCH / 2;
        const dx = (x - cx) / rx, dy = (y - cy) / ry;
        const d = Math.sqrt(dx * dx + dy * dy);
        const hole = smooth(0.58, 1.08, d);
        const side = 0.78 + 0.22 * Math.min(1, Math.abs(x - cx) / (W * 0.5));
        mask[r * cols + c] = hole * Math.max(0, vertical) * side;
      }
    }
  }

  function render(t) {
    // Three octaves on the coarse lattice: broad regions of density (the
    // halftone "map"), mid-size clumps, and a fine grain inside them.
    const s0 = 1 / 9.5, s1 = 1 / 3.4, s2 = 1 / 1.5; // lattice units: ~170px, ~61px, ~27px
    for (let lr = 0; lr < lrows; lr += 1) {
      for (let lc = 0; lc < lcols; lc += 1) {
        const broad = noise3(lc * s0 + t * 0.03, lr * s0 + 20.5, t * 0.04 + 9.7);
        const n = 0.42 * broad
                + 0.38 * noise3(lc * s1 + t * 0.09, lr * s1 + t * 0.02, t * 0.07)
                + 0.20 * noise3(lc * s2 + 11.7 - t * 0.05, lr * s2 + 4.2, t * 0.11 + 3.1);
        lattice[lr * lcols + lc] = smooth(0.44, 0.76, n);
      }
    }
    const dot = Math.max(1, Math.round(DOT * dpr));
    const step = PITCH * dpr;
    const stride = canvas.width;
    const inv = 1 / LATTICE;
    for (let r = 0; r < rows; r += 1) {
      const ly = r * inv, l0 = Math.floor(ly), fy = ly - l0;
      const py0 = Math.round(r * step);
      if (py0 + dot > canvas.height) break;
      for (let c = 0; c < cols; c += 1) {
        const lx = c * inv, k0 = Math.floor(lx), fx = lx - k0;
        const i00 = l0 * lcols + k0;
        const v = (lattice[i00] * (1 - fx) + lattice[i00 + 1] * fx) * (1 - fy)
                + (lattice[i00 + lcols] * (1 - fx) + lattice[i00 + lcols + 1] * fx) * fy;
        const a = v * mask[r * cols + c] * MAX_ALPHA;
        let packed = bgPacked;
        if (a > 0.015) {
          packed = pack(
            Math.round(bg[0] + (ink[0] - bg[0]) * a),
            Math.round(bg[1] + (ink[1] - bg[1]) * a),
            Math.round(bg[2] + (ink[2] - bg[2]) * a)
          );
        }
        const px0 = Math.round(c * step);
        if (px0 + dot > stride) break;
        for (let yy = 0; yy < dot; yy += 1) {
          const base = (py0 + yy) * stride + px0;
          for (let xx = 0; xx < dot; xx += 1) px[base + xx] = packed;
        }
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  let visible = true, running = false, last = 0, raf = 0;
  const t0 = performance.now() - 40000;
  const active = () => document.documentElement.classList.contains("landing-active") && !document.hidden && visible;
  function frame(now) {
    raf = 0;
    if (!active()) { running = false; return; }
    if (now - last >= 1000 / FPS) { last = now; render((now - t0) / 1000); }
    raf = requestAnimationFrame(frame);
  }
  function start() {
    if (reduce.matches) { render((performance.now() - t0) / 1000); return; }
    if (running || !active()) return;
    running = true;
    raf = requestAnimationFrame(frame);
  }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; running = false; }

  layout();
  landing.classList.add("has-dots");
  render((performance.now() - t0) / 1000);
  start();

  let resizeTimer = 0;
  new ResizeObserver(() => { window.clearTimeout(resizeTimer); resizeTimer = window.setTimeout(() => { layout(); render((performance.now() - t0) / 1000); start(); }, 120); }).observe(landing);
  new IntersectionObserver((entries) => { visible = entries.some((e) => e.isIntersecting); if (visible) start(); }, { rootMargin: "80px" }).observe(canvas);
  new MutationObserver(() => { if (active()) start(); else stop(); }).observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme"] });
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); else start(); });
  reduce.addEventListener?.("change", () => { stop(); render((performance.now() - t0) / 1000); start(); });

  // Debug hook: time one frame.
  window.__landingDots = { renderOnce() { const a = performance.now(); render((performance.now() - t0) / 1000); return performance.now() - a; }, cells: () => cols * rows };
})();

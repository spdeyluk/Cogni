// The landing hero texture, after kled.ai: a halftone skyline. Small squares
// on a 6px grid, their size following the intensity of crisp vertical lanes
// stacked from blocks that fade in and out, each lane rising and settling
// over tens of seconds like a quiet equaliser. Clear where the headline sits,
// gone before the content. The dots never move, only their size and tone, so
// there is no moiré and nothing to re-sample on scroll. One still frame under
// reduced motion.
(() => {
  const canvas = document.getElementById("landing-field");
  if (!canvas || !canvas.getContext) return;
  const landing = canvas.parentElement;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return;

  const PITCH = 6;        // grid pitch, CSS px
  const DOT_MAX = 4;      // largest square, CSS px
  const HEIGHT = 760;     // texture height, CSS px
  const FPS = 30;
  const MAX_ALPHA = 0.38;

  // Seeded permutation for a repeatable 3D value noise.
  const PERM = new Uint8Array(512);
  {
    const p = Array.from({ length: 256 }, (_, i) => i);
    let seed = 2024;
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

  let dpr = 1, W = 0, H = HEIGHT, cols = 0, rows = 0;
  let img = null, px = null, mask = null, bgPacked = 0;
  let lanes = [];           // { c0, c1, base, blockRows, seed }
  let laneOfCol = null;     // Int16Array: lane index per column, -1 in a gap
  let twinkle = null;       // Float32Array: per-cell fixed grain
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
    wave = new Float32Array(cols);
    img = ctx.createImageData(canvas.width, canvas.height);
    px = new Uint32Array(img.data.buffer);
    readColours();
    bgPacked = pack(bg[0], bg[1], bg[2]);
    px.fill(bgPacked);

    // Lanes: crisp vertical bands 3–18 cells wide with narrow gaps between
    // some of them, laid out the same way for a given width.
    let seed = 7 + W;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
    lanes = [];
    laneOfCol = new Int16Array(cols).fill(-1);
    let c = 0;
    while (c < cols) {
      if (rnd() < 0.3) c += ri(1, 2);
      const w = ri(2, 11);
      const lane = { c0: c, c1: Math.min(cols, c + w), base: 0.6 + 0.4 * rnd(), blockRows: ri(3, 9), seed: lanes.length * 13.7 + rnd() * 5 };
      for (let k = lane.c0; k < lane.c1; k += 1) laneOfCol[k] = lanes.length;
      lanes.push(lane);
      c = lane.c1;
    }

    // Grain: each cell keeps its own small bias so blocks read as halftone,
    // not as flat tiles.
    twinkle = new Float32Array(cols * rows);
    for (let i = 0; i < twinkle.length; i += 1) twinkle[i] = rnd();

    // The mask is fixed per layout: clear around the headline, fading toward
    // the bottom of the hero, a touch lighter right under the header.
    mask = new Float32Array(cols * rows);
    const cx = W * 0.5, cy = H * 0.44, rx = Math.max(380, W * 0.42), ry = H * 0.42;
    for (let r = 0; r < rows; r += 1) {
      const y = r * PITCH + PITCH / 2;
      const fy = y / H;
      const vertical = fy < 0.62 ? 1 : fy < 0.84 ? 1 - 0.55 * ((fy - 0.62) / 0.22) : 0.45 * Math.max(0, 1 - (fy - 0.84) / 0.16);
      const top = 0.3 + 0.7 * smooth(0, 0.22, fy);
      for (let k = 0; k < cols; k += 1) {
        const x = k * PITCH + PITCH / 2;
        const dx = (x - cx) / rx, dy = (y - cy) / ry;
        // The vignette sits out at the edges: clear through the middle, the
        // dots only come up in the outer third.
        const hole = smooth(0.55, 1.4, Math.sqrt(dx * dx + dy * dy));
        const side = 0.6 + 0.4 * Math.min(1, Math.abs(x - cx) / (W * 0.5));
        mask[r * cols + k] = hole * vertical * top * side;
      }
    }
  }

  let wave = new Float32Array(0);
  function render(t) {
    const dotMax = Math.max(1, Math.round(DOT_MAX * dpr));
    const step = PITCH * dpr;
    const stride = canvas.width;
    px.fill(bgPacked);
    for (let k = 0; k < cols; k += 1) wave[k] = 0.82 + 0.18 * Math.sin(k * 0.05 - t * 0.9);
    for (let li = 0; li < lanes.length; li += 1) {
      const lane = lanes[li];
      // Each lane rises and settles over ~12 s; above its level only sparse
      // grain remains, so the lanes read as a skyline.
      const level = 0.25 + 0.75 * noise3(lane.seed, 3.3, t * 0.085 + li * 0.17);
      const topRow = rows * (1 - level);
      let blockIdx = -1, blockVal = 0;
      for (let r = 0; r < rows; r += 1) {
        const bi = Math.floor(r / lane.blockRows);
        if (bi !== blockIdx) {
          blockIdx = bi;
          // Blocks fade in and out on their own slow clocks.
          const n = noise3(lane.seed + 9.1, bi * 1.37, t * 0.18 + bi * 0.05);
          blockVal = 0.35 + 0.65 * smooth(0.28, 0.74, n);
        }
        const above = r < topRow ? 0.45 + 0.25 * smooth(topRow - 14, topRow, r) : 1;
        const rowBase = lane.base * blockVal * above;
        if (rowBase < 0.02) continue;
        const py0 = Math.round(r * step);
        for (let k = lane.c0; k < lane.c1; k += 1) {
          const i = r * cols + k;
          const m = mask[i];
          if (m < 0.02) continue;
          // The grain decides the dot size inside a block: a few large squares,
          // many small ones, the way a halftone reads.
          const g = twinkle[i];
          // Shimmer in the grain, and a slow wave sweeping across the lanes.
          const v = rowBase * m * (0.55 + 0.45 * g) * (0.72 + 0.28 * noise3(k * 0.35, r * 0.35, t * 0.9)) * wave[k];
          if (v < 0.03) continue;
          const size = Math.max(1, Math.min(dotMax, Math.round(dpr * (1 + v * 3.2))));
          const a = Math.min(MAX_ALPHA, 0.14 + v * 0.3);
          const packed = pack(
            Math.round(bg[0] + (ink[0] - bg[0]) * a),
            Math.round(bg[1] + (ink[1] - bg[1]) * a),
            Math.round(bg[2] + (ink[2] - bg[2]) * a)
          );
          // Squares grow from the centre of their cell.
          const off = Math.floor((step - size) / 2);
          const px0 = Math.round(k * step) + off, py = py0 + off;
          if (px0 + size > stride || py + size > canvas.height) continue;
          for (let yy = 0; yy < size; yy += 1) {
            const base = (py + yy) * stride + px0;
            for (let xx = 0; xx < size; xx += 1) px[base + xx] = packed;
          }
        }
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  let visible = true, running = false, last = 0, raf = 0;
  const t0 = performance.now() - 90000;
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
  landing.classList.add("has-field");
  render((performance.now() - t0) / 1000);
  start();

  let resizeTimer = 0;
  new ResizeObserver(() => { window.clearTimeout(resizeTimer); resizeTimer = window.setTimeout(() => { layout(); render((performance.now() - t0) / 1000); start(); }, 120); }).observe(landing);
  new IntersectionObserver((entries) => { visible = entries.some((e) => e.isIntersecting); if (visible) start(); }, { rootMargin: "80px" }).observe(canvas);
  new MutationObserver(() => { if (active()) start(); else stop(); }).observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme"] });
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); else start(); });
  reduce.addEventListener?.("change", () => { stop(); render((performance.now() - t0) / 1000); start(); });

  // Debug hook: time one frame.
  window.__landingDots = { renderOnce() { const a = performance.now(); render((performance.now() - t0) / 1000); return performance.now() - a; }, cells: () => cols * rows, lanes: () => lanes.length };
})();

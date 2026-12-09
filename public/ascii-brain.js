// A brain drawn in ASCII, turning slowly on the My brain page.
//
// The shape is a flattened ellipsoid with a groove down the top (the
// longitudinal fissure) and winding ridges from a warped noise field (gyri).
// Surface points and their normals are computed once in brain space; each
// frame only rotates them, projects onto the character grid with a depth test
// and shades by a fixed light. Brightness picks the character.
(() => {
  const COLS = 72;
  const ROWS = 24;
  const RAMP = " .:-=+*#%@";
  const TILT = 0.32;                    // tip the top towards the viewer
  const TURN = (Math.PI * 2) / 14000;   // one revolution every 14 s
  const FPS = 20;
  const SX = 0.86, SY = 0.60, SZ = 1.0; // width, height, length
  const LIGHT = normalize([-0.45, 0.8, 0.6]);

  function normalize(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }

  // --- seeded value noise -------------------------------------------------
  const PERM = new Uint8Array(512);
  {
    let seed = 2024;
    for (let i = 0; i < 256; i += 1) PERM[i] = i;
    for (let i = 255; i > 0; i -= 1) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const j = seed % (i + 1);
      const t = PERM[i]; PERM[i] = PERM[j]; PERM[j] = t;
    }
    for (let i = 0; i < 256; i += 1) PERM[256 + i] = PERM[i];
  }
  const hash = (x, y, z) => PERM[(PERM[(PERM[x & 255] + y) & 255] + z) & 255] / 255;
  const fade = (t) => t * t * (3 - 2 * t);
  const lerp = (a, b, t) => a + (b - a) * t;
  function noise3(x, y, z) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const u = fade(x - xi), v = fade(y - yi), w = fade(z - zi);
    const x0 = lerp(lerp(hash(xi, yi, zi), hash(xi + 1, yi, zi), u), lerp(hash(xi, yi + 1, zi), hash(xi + 1, yi + 1, zi), u), v);
    const x1 = lerp(lerp(hash(xi, yi, zi + 1), hash(xi + 1, yi, zi + 1), u), lerp(hash(xi, yi + 1, zi + 1), hash(xi + 1, yi + 1, zi + 1), u), v);
    return lerp(x0, x1, w);
  }
  const fbm = (x, y, z) => 0.62 * noise3(x, y, z) + 0.26 * noise3(x * 2.1 + 5.2, y * 2.1 + 1.7, z * 2.1 + 3.9) + 0.12 * noise3(x * 4.3 + 9.1, y * 4.3 + 2.3, z * 4.3 + 6.4);

  // --- the brain surface, in its own space --------------------------------
  // A smooth field over the sphere; its contour lines are the sulci, the
  // ground between them the gyri. Contours of a bumpy field wind and close on
  // themselves the way the real folds do.
  const K = 42;
  const field = (px, py, pz) => 0.78 * noise3(px * 1.6 + 11.3, py * 1.6 + 4.1, pz * 1.6 + 7.7) + 0.22 * noise3(px * 3.1 + 5.2, py * 3.1 + 1.7, pz * 3.1 + 3.9);
  const smooth = (a, b, t) => { const x = Math.max(0, Math.min(1, (t - a) / (b - a))); return x * x * (3 - 2 * x); };
  function fissure(px, py) {
    const top = Math.max(0, Math.min(1, py * 2.6 + 0.1));
    return Math.exp(-((px / 0.13) ** 2)) * top;
  }
  // Radius multiplier for a direction on the unit sphere.
  function radius(px, py, pz) {
    let r = 1;
    r -= 0.16 * fissure(px, py);                 // the groove along the top
    r -= 0.05 * Math.max(0, -py) ** 1.5;         // flatter underside
    r += 0.03 * Math.max(0, pz);                 // fuller back
    r += 0.015 * Math.cos(field(px, py, pz) * K); // gentle ridges
    return r;
  }
  // How much a point sits in a sulcus (0 = in the fold, 1 = on a ridge).
  function ridge(px, py, pz) {
    const line = 0.5 + 0.5 * Math.cos(field(px, py, pz) * K);
    let s = 1 - smooth(0.58, 0.86, line);
    s *= 1 - 0.9 * fissure(px, py);
    // The underside is smoother: folds fade out below the equator.
    return 1 - (1 - s) * (0.35 + 0.65 * smooth(-0.45, 0.1, py));
  }
  function point(u, v) {
    const cv = Math.cos(v), sv = Math.sin(v);
    const px = cv * Math.cos(u), py = sv, pz = cv * Math.sin(u);
    const r = radius(px, py, pz);
    return [SX * px * r, SY * py * r, SZ * pz * r];
  }
  const NU = 260, NV = 130;
  const COUNT = NU * NV;
  const P = new Float32Array(COUNT * 3);
  const N = new Float32Array(COUNT * 3);
  const R = new Float32Array(COUNT);
  {
    const du = 0.03, dv = 0.03;
    let k = 0, i2 = 0;
    for (let j = 0; j < NV; j += 1) {
      const v = -Math.PI / 2 + (j + 0.5) * (Math.PI / NV);
      for (let i = 0; i < NU; i += 1) {
        const u = i * (Math.PI * 2 / NU);
        const p = point(u, v);
        const pu = point(u + du, v), pv = point(u, v + dv);
        const tu = [pu[0] - p[0], pu[1] - p[1], pu[2] - p[2]];
        const tv = [pv[0] - p[0], pv[1] - p[1], pv[2] - p[2]];
        // dv × du points outward.
        const n = normalize([tv[1] * tu[2] - tv[2] * tu[1], tv[2] * tu[0] - tv[0] * tu[2], tv[0] * tu[1] - tv[1] * tu[0]]);
        P[k] = p[0]; P[k + 1] = p[1]; P[k + 2] = p[2];
        N[k] = n[0]; N[k + 1] = n[1]; N[k + 2] = n[2];
        const cv = Math.cos(v);
        R[i2] = ridge(cv * Math.cos(u), Math.sin(v), cv * Math.sin(u));
        k += 3; i2 += 1;
      }
    }
  }

  // --- frame ----------------------------------------------------------------
  const depth = new Float32Array(COLS * ROWS);
  const lum = new Float32Array(COLS * ROWS);
  const ct = Math.cos(TILT), st = Math.sin(TILT);
  function frame(theta, aspect) {
    // Fit the turning brain inside the grid with a little air around it.
    const scaleY = (ROWS / 2 - 0.6) / 0.72;
    const scaleX = Math.min(scaleY * aspect, (COLS / 2 - 1) / 1.08);
    const cx = COLS / 2, cy = ROWS / 2 - 0.2;
    depth.fill(-1e9); lum.fill(0);
    const c = Math.cos(theta), s = Math.sin(theta);
    for (let i = 0, k = 0; i < COUNT; i += 1, k += 3) {
      // Turn about the vertical axis, then tilt the top towards the viewer.
      const x = P[k] * c + P[k + 2] * s;
      const z0 = -P[k] * s + P[k + 2] * c;
      const y = P[k + 1] * ct - z0 * st;
      const z = P[k + 1] * st + z0 * ct;
      const col = Math.round(cx + x * scaleX);
      const row = Math.round(cy - y * scaleY);
      if (col < 0 || col >= COLS || row < 0 || row >= ROWS) continue;
      const idx = row * COLS + col;
      if (z <= depth[idx]) continue;
      depth[idx] = z;
      const nx = N[k] * c + N[k + 2] * s;
      const nz0 = -N[k] * s + N[k + 2] * c;
      const ny = N[k + 1] * ct - nz0 * st;
      const nz = N[k + 1] * st + nz0 * ct;
      const d = nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2];
      lum[idx] = (0.2 + 0.8 * Math.max(0, d)) * (0.12 + 0.88 * R[i]);
    }
    const lines = new Array(ROWS);
    const last = RAMP.length - 1;
    for (let r = 0; r < ROWS; r += 1) {
      let line = "";
      for (let col = 0; col < COLS; col += 1) {
        const idx = r * COLS + col;
        if (depth[idx] < -1e8) { line += " "; continue; }
        line += RAMP[Math.min(last, Math.floor(Math.pow(lum[idx], 1.1) * last + 0.5))];
      }
      lines[r] = line;
    }
    return lines.join("\n");
  }

  if (typeof module !== "undefined" && module.exports) { module.exports = { frame, COLS, ROWS }; return; }

  // --- DOM ------------------------------------------------------------------
  let el = null, raf = 0, last = 0, theta = 0.7, aspect = 1.667, visible = true, io = null, measured = false;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  function measure() {
    if (!el) return;
    el.textContent = "M".repeat(COLS);
    const w = el.getBoundingClientRect().width / COLS;
    const h = parseFloat(getComputedStyle(el).lineHeight) || 8;
    if (w > 0) { aspect = h / w; measured = true; }
  }
  function active() { return Boolean(el && el.isConnected && visible && !document.hidden); }
  function tick(now) {
    raf = 0;
    if (!active()) return;
    if (now - last >= 1000 / FPS) {
      theta += TURN * Math.min(100, now - (last || now));
      last = now;
      el.textContent = frame(theta, aspect);
    }
    if (!reduced.matches) raf = requestAnimationFrame(tick);
  }
  function start() { if (!raf && active()) { last = 0; raf = requestAnimationFrame(tick); } }
  function stop() { if (raf) { cancelAnimationFrame(raf); raf = 0; } }
  function mount(next) {
    stop();
    if (io) { io.disconnect(); io = null; }
    el = next || null;
    if (!el) return;
    visible = true; measured = false;
    measure();
    el.textContent = frame(theta, aspect);
    io = new IntersectionObserver((entries) => {
      visible = entries.some((entry) => entry.isIntersecting);
      // Hidden at mount time means the width read as zero; measure once seen.
      if (visible && !measured) { measure(); el.textContent = frame(theta, aspect); }
      if (visible) start(); else stop();
    }, { rootMargin: "40px" });
    io.observe(el);
    start();
  }
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); else start(); });
  reduced.addEventListener?.("change", () => { if (reduced.matches) stop(); else start(); });
  window.asciiBrain = { mount, frame };
})();

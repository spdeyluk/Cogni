// The landing hero texture: a topographic map of a slowly shifting surface,
// drawn as thin contour lines (the same gyri-style isolines as the ASCII brain)
// on the page's dark ground. The terrain drifts, the contour levels creep so
// the lines flow across it, and the pointer presses a soft hill into the
// surface that the lines wrap around. Clear where the headline sits, gone
// before the content. One still frame under reduced motion.
(() => {
  const canvas = document.getElementById("landing-field");
  if (!canvas || !canvas.getContext) return;
  const landing = canvas.parentElement;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return;

  const PITCH = 5;        // sample grid, CSS px
  const HEIGHT = 760;     // texture height, CSS px
  const FPS = 30;
  const LEVELS = 16;      // contour lines per unit of height
  const MAJOR = 4;        // every 4th line is drawn stronger
  const S0 = 1 / 260, S1 = 1 / 110, S2 = 1 / 46; // octave scales, px
  const HILL_R = 110;     // pointer hill radius, CSS px
  const HILL_TOP = 0.9;   // the dome's summit, in units of the field

  // Seeded permutation for a repeatable 3D value noise.
  const PERM = new Uint8Array(512);
  {
    const p = Array.from({ length: 256 }, (_, i) => i);
    let seed = 4242;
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
  let bg = [22, 22, 22], ink = "239, 240, 243";
  function readColours() {
    bg = parseRgb(getComputedStyle(landing).backgroundColor);
    const lum = (0.2126 * bg[0] + 0.7152 * bg[1] + 0.0722 * bg[2]) / 255;
    ink = lum < 0.5 ? "239, 240, 243" : "21, 37, 78";
  }

  let dpr = 1, W = 0, H = HEIGHT, cols = 0, rows = 0;
  let field = null, mask = null;
  const BUCKETS = 24;
  const buckets = Array.from({ length: BUCKETS + 1 }, () => []);

  function layout() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = Math.max(1, Math.round(landing.clientWidth));
    H = HEIGHT;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    cols = Math.ceil(W / PITCH) + 1;
    rows = Math.ceil(H / PITCH) + 1;
    field = new Float32Array(cols * rows);
    readColours();
    // The mask is fixed per layout: clear around the headline, fading toward
    // the bottom of the hero, a touch stronger at the sides.
    mask = new Float32Array(cols * rows);
    const cx = W * 0.5, cy = H * 0.42, rx = Math.max(300, W * 0.34), ry = H * 0.30;
    for (let r = 0; r < rows; r += 1) {
      const y = r * PITCH;
      const fy = y / H;
      const vertical = fy < 0.5 ? 1 : fy < 0.78 ? 1 - 0.5 * ((fy - 0.5) / 0.28) : 0.5 * Math.max(0, 1 - (fy - 0.78) / 0.22);
      const top = smooth(-0.02, 0.06, fy);
      for (let c = 0; c < cols; c += 1) {
        const x = c * PITCH;
        const dx = (x - cx) / rx, dy = (y - cy) / ry;
        const hole = smooth(0.5, 1.12, Math.sqrt(dx * dx + dy * dy));
        const side = 0.8 + 0.2 * Math.min(1, Math.abs(x - cx) / (W * 0.5));
        mask[r * cols + c] = hole * vertical * top * side;
      }
    }
  }

  // Pointer: a hill that rises where the cursor rests and sinks when it leaves.
  let px = -1e4, py = -1e4, tx = -1e4, ty = -1e4, hill = 0, hillTarget = 0;
  function pointerMove(e) {
    const rect = canvas.getBoundingClientRect();
    tx = e.clientX - rect.left; ty = e.clientY - rect.top;
    hillTarget = ty >= 0 && ty <= H ? 1 : 0;
    if (px < -1e3) { px = tx; py = ty; }
  }
  function pointerLeave() { hillTarget = 0; }

  function sample(t) {
    const z0 = t * 0.03, z1 = t * 0.045 + 7.3, z2 = t * 0.07 + 3.1;
    const dx0 = t * 0.02, dx1 = -t * 0.015;
    const inv2 = 1 / (2 * HILL_R * HILL_R);
    const h = hill;
    for (let r = 0; r < rows; r += 1) {
      const y = r * PITCH;
      for (let c = 0; c < cols; c += 1) {
        const x = c * PITCH;
        let n = 0.56 * noise3(x * S0 + dx0, y * S0 + 11.2, z0)
              + 0.32 * noise3(x * S1 + dx1, y * S1 + 4.7, z1)
              + 0.12 * noise3(x * S2 + 2.2, y * S2 + 9.9, z2);
        if (h > 0.001) {
          const ddx = x - px, ddy = y - py;
          const d2 = ddx * ddx + ddy * ddy;
          // Blend the terrain toward a dome centred on the pointer, so the
          // rings close exactly around the cursor instead of a summit the
          // slope would push downhill.
          if (d2 < 9 * HILL_R * HILL_R) { const g = h * Math.exp(-d2 * inv2); n += g * (HILL_TOP - n); }
        }
        field[r * cols + c] = n;
      }
    }
  }

  function render(t) {
    sample(t);
    for (let b = 0; b <= BUCKETS; b += 1) buckets[b].length = 0;
    const phase = (t * 0.05) % 1; // the levels creep: one line spacing every 20 s
    const hillGlow = hill * 0.22, inv2 = 1 / (2 * HILL_R * HILL_R);
    for (let r = 0; r < rows - 1; r += 1) {
      const y0 = r * PITCH, y1 = y0 + PITCH;
      for (let c = 0; c < cols - 1; c += 1) {
        const i = r * cols + c;
        const a = field[i], b = field[i + 1], d = field[i + cols], e = field[i + cols + 1];
        let lo = a, hi = a;
        if (b < lo) lo = b; else if (b > hi) hi = b;
        if (d < lo) lo = d; else if (d > hi) hi = d;
        if (e < lo) lo = e; else if (e > hi) hi = e;
        const kmin = Math.ceil(lo * LEVELS - phase), kmax = Math.floor(hi * LEVELS - phase);
        if (kmax < kmin) continue;
        const m = (mask[i] + mask[i + 1] + mask[i + cols] + mask[i + cols + 1]) * 0.25;
        if (m < 0.01) continue;
        const x0 = c * PITCH, x1 = x0 + PITCH;
        let glow = 0;
        if (hillGlow > 0.001) { const ddx = x0 - px, ddy = y0 - py; glow = hillGlow * Math.exp(-(ddx * ddx + ddy * ddy) * inv2); }
        for (let k = kmin; k <= kmax; k += 1) {
          const L = (k + phase) / LEVELS;
          const major = ((k % MAJOR) + MAJOR) % MAJOR === 0;
          const alpha = Math.min(1, m * ((major ? 0.26 : 0.12) + glow));
          const bucket = buckets[Math.min(BUCKETS, Math.round(alpha * BUCKETS))];
          if (!bucket) continue;
          // Marching squares, corners a (x0,y0) b (x1,y0) d (x0,y1) e (x1,y1).
          const code = (a > L ? 8 : 0) | (b > L ? 4 : 0) | (e > L ? 2 : 0) | (d > L ? 1 : 0);
          if (code === 0 || code === 15) continue;
          // Edge crossings: top (a-b), right (b-e), bottom (d-e), left (a-d).
          const top = x0 + PITCH * ((L - a) / (b - a || 1e-6));
          const right = y0 + PITCH * ((L - b) / (e - b || 1e-6));
          const bottom = x0 + PITCH * ((L - d) / (e - d || 1e-6));
          const left = y0 + PITCH * ((L - a) / (d - a || 1e-6));
          switch (code) {
            case 1: case 14: bucket.push(x0, left, bottom, y1); break;
            case 2: case 13: bucket.push(bottom, y1, x1, right); break;
            case 3: case 12: bucket.push(x0, left, x1, right); break;
            case 4: case 11: bucket.push(top, y0, x1, right); break;
            case 5: bucket.push(x0, left, top, y0, bottom, y1, x1, right); break;
            case 6: case 9: bucket.push(top, y0, bottom, y1); break;
            case 7: case 8: bucket.push(x0, left, top, y0); break;
            case 10: bucket.push(top, y0, x1, right, x0, left, bottom, y1); break;
            default: break;
          }
        }
      }
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = `rgb(${bg[0]}, ${bg[1]}, ${bg[2]})`;
    ctx.fillRect(0, 0, W, H);
    ctx.lineWidth = 1;
    ctx.lineCap = "round";
    for (let b = 1; b <= BUCKETS; b += 1) {
      const seg = buckets[b];
      if (!seg.length) continue;
      ctx.strokeStyle = `rgba(${ink}, ${(b / BUCKETS).toFixed(3)})`;
      ctx.beginPath();
      for (let s = 0; s < seg.length; s += 4) { ctx.moveTo(seg[s], seg[s + 1]); ctx.lineTo(seg[s + 2], seg[s + 3]); }
      ctx.stroke();
    }
  }

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  let visible = true, running = false, last = 0, raf = 0;
  const t0 = performance.now() - 60000;
  const active = () => document.documentElement.classList.contains("landing-active") && !document.hidden && visible;
  function frame(now) {
    raf = 0;
    if (!active()) { running = false; return; }
    if (now - last >= 1000 / FPS) {
      last = now;
      // Ease the hill toward the pointer, and up or down as it arrives or leaves.
      hill += (hillTarget - hill) * (hillTarget ? 0.08 : 0.05);
      px += (tx - px) * 0.14; py += (ty - py) * 0.14;
      render((now - t0) / 1000);
    }
    raf = requestAnimationFrame(frame);
  }
  function start() {
    if (reduce.matches) { hill = 0; render((performance.now() - t0) / 1000); return; }
    if (running || !active()) return;
    running = true;
    raf = requestAnimationFrame(frame);
  }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; running = false; }

  layout();
  landing.classList.add("has-field");
  render((performance.now() - t0) / 1000);
  start();

  if (!reduce.matches && window.matchMedia("(hover: hover)").matches) {
    landing.addEventListener("pointermove", pointerMove, { passive: true });
    landing.addEventListener("pointerleave", pointerLeave, { passive: true });
  }
  let resizeTimer = 0;
  new ResizeObserver(() => { window.clearTimeout(resizeTimer); resizeTimer = window.setTimeout(() => { layout(); render((performance.now() - t0) / 1000); start(); }, 120); }).observe(landing);
  new IntersectionObserver((entries) => { visible = entries.some((e) => e.isIntersecting); if (visible) start(); }, { rootMargin: "80px" }).observe(canvas);
  new MutationObserver(() => { if (active()) start(); else stop(); }).observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme"] });
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); else start(); });
  reduce.addEventListener?.("change", () => { stop(); render((performance.now() - t0) / 1000); start(); });

  // Debug hook: time one frame.
  window.__landingTopo = { renderOnce() { const a = performance.now(); render((performance.now() - t0) / 1000); return performance.now() - a; }, cells: () => cols * rows };
})();

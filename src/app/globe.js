// The dotted globe on My brain › Overview (owner, 2026-12-16: "copy the globe
// design from kled"). Kled's look, measured on kled.ai/opportunities: a dark
// sphere the colour of the page rising out of a card, land as small grey dots
// on rows of latitude, the sea as fainter dots, a 1px rim, slow rotation, and
// light label pills (flag, name, divider, code) with a white cursor arrow whose
// tip sits on the place. Our own renderer and data (scripts/build-geo.mjs).
import { GEO_STEP, GEO_LAT_MAX, GEO_LAND_BITS } from "./geo-data.js";

const RAD = Math.PI / 180;
const SPEED = 3 * RAD;        // radians per second (kled turns ~5°/s; calmer here)
const LABEL_SLOTS = 3;
const LABEL_HOLD_MS = 4200;
const HALO_DEG = 3.2;         // dots this close to a pin light up

let dots = null;
function buildDots() {
  if (dots) return dots;
  const bytes = Uint8Array.from(atob(GEO_LAND_BITS), (c) => c.charCodeAt(0));
  const list = [];
  let index = 0;
  for (let lat = -GEO_LAT_MAX + GEO_STEP / 2; lat < GEO_LAT_MAX; lat += GEO_STEP) {
    const count = Math.max(1, Math.round((360 * Math.cos(lat * RAD)) / GEO_STEP));
    for (let i = 0; i < count; i += 1) {
      const lon = -180 + ((i + 0.5) * 360) / count;
      const land = (bytes[index >> 3] >> (index & 7)) & 1;
      list.push({ lat, lon, land, sinLat: Math.sin(lat * RAD), cosLat: Math.cos(lat * RAD), sinLon: Math.sin(lon * RAD), cosLon: Math.cos(lon * RAD) });
      index += 1;
    }
  }
  dots = list;
  return dots;
}

const angularDistance = (aLat, aLon, bLat, bLon) => {
  const s = Math.sin(aLat * RAD) * Math.sin(bLat * RAD) + Math.cos(aLat * RAD) * Math.cos(bLat * RAD) * Math.cos((aLon - bLon) * RAD);
  return Math.acos(Math.max(-1, Math.min(1, s))) / RAD;
};

// A pointer whose tip is the SVG's top-left corner, so it lands on the place.
const CURSOR = '<svg class="globe-cursor" viewBox="0 0 14 14" aria-hidden="true"><path d="M1.2 1.2 12.6 5.9 7.5 7.5 5.9 12.6Z" stroke="rgba(0,0,0,.35)" stroke-width=".8" stroke-linejoin="round"/></svg>';

// pins: [{ code, lat, lon, name, flag, value, you }] with name, flag and value
// already safe HTML. tilt: degrees the view looks down on the north.
export function mountGlobe(host, { pins = [], center = null, tilt = 22, rotation: startRotation = null } = {}) {
  const TILT = tilt * RAD;
  const all = buildDots();
  const canvas = document.createElement("canvas");
  canvas.className = "globe-canvas";
  canvas.setAttribute("aria-hidden", "true");
  const layer = document.createElement("div");
  layer.className = "globe-labels";
  host.replaceChildren(canvas, layer);
  const ctx = canvas.getContext("2d");
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  let width = 0; let height = 0; let radius = 0; let cx = 0; let cy = 0; let dpr = 1;
  function resize() {
    const box = host.getBoundingClientRect();
    width = Math.max(1, Math.round(box.width)); height = Math.max(1, Math.round(box.height));
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = width * dpr; canvas.height = height * dpr;
    canvas.style.width = `${width}px`; canvas.style.height = `${height}px`;
    // The sphere's centre sits on the bottom edge, so the frame shows its top
    // half, the way kled's rises out of its card.
    radius = Math.min(width * 0.36, height * 0.98);
    cx = width / 2; cy = height + radius * 0.02;
  }

  // Your country starts a little right of centre and drifts across the face.
  let rotation = startRotation ?? (center ? -center.lon * RAD + 24 * RAD : 0);
  let activePins = [];
  function setPins(next) {
    activePins = next.map((pin) => ({
      ...pin,
      halo: all.map((dot, i) => (Math.abs(dot.lat - pin.lat) < HALO_DEG && angularDistance(dot.lat, dot.lon, pin.lat, pin.lon) < HALO_DEG ? i : -1)).filter((i) => i >= 0),
      el: null, shownAt: 0
    }));
    layer.replaceChildren();
    slots = [];
  }

  // Project a point: returns screen x, y and depth (1 = facing us, 0 = limb).
  function project(sinLat, cosLat, sinLon, cosLon, sinRot, cosRot) {
    const sinDl = sinLon * cosRot + cosLon * sinRot;   // sin(lon + rotation)
    const cosDl = cosLon * cosRot - sinLon * sinRot;   // cos(lon + rotation)
    const depth = Math.sin(TILT) * sinLat + Math.cos(TILT) * cosLat * cosDl;
    const x = cx + radius * cosLat * sinDl;
    const y = cy - radius * (Math.cos(TILT) * sinLat - Math.sin(TILT) * cosLat * cosDl);
    return { x, y, depth };
  }

  const LEVELS = 10;
  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    // The sphere: page colour with a hairline rim.
    ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = "#161616"; ctx.fill();
    ctx.lineWidth = 1; ctx.strokeStyle = "rgba(255, 255, 255, 0.08)"; ctx.stroke();

    const sinRot = Math.sin(rotation); const cosRot = Math.cos(rotation);
    const dotR = Math.max(0.8, radius / 260);
    const buckets = Array.from({ length: LEVELS }, () => []);
    const lit = new Set();
    for (const pin of activePins) for (const i of pin.halo) lit.add(i);
    for (let i = 0; i < all.length; i += 1) {
      const d = all[i];
      const p = project(d.sinLat, d.cosLat, d.sinLon, d.cosLon, sinRot, cosRot);
      if (p.depth <= 0.02 || p.y > height + 2) continue;
      // Land about a fifth white on the sphere, the sea a quarter of that, both
      // fading toward the rim; dots near a pin brighten.
      const base = lit.has(i) ? 0.5 : d.land ? 0.2 : 0.045;
      const alpha = base * (0.3 + 0.7 * p.depth);
      buckets[Math.min(LEVELS - 1, Math.floor((alpha / 0.5) * LEVELS))].push(p);
    }
    buckets.forEach((points, level) => {
      if (!points.length) return;
      ctx.beginPath();
      for (const p of points) { ctx.moveTo(p.x + dotR, p.y); ctx.arc(p.x, p.y, dotR, 0, Math.PI * 2); }
      ctx.fillStyle = `rgba(255, 255, 255, ${((level + 0.5) / LEVELS) * 0.5})`;
      ctx.fill();
    });
    // Pins: a white dot in a thin ring.
    for (const pin of activePins) {
      const p = project(Math.sin(pin.lat * RAD), Math.cos(pin.lat * RAD), Math.sin(pin.lon * RAD), Math.cos(pin.lon * RAD), sinRot, cosRot);
      pin.screen = p;
      if (p.depth < 0.12 || p.y > height - 4) continue;
      ctx.globalAlpha = Math.min(1, (p.depth - 0.12) * 4);
      ctx.beginPath(); ctx.arc(p.x, p.y, 9, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.22)"; ctx.stroke();
      ctx.beginPath(); ctx.arc(p.x, p.y, 2.4, 0, Math.PI * 2);
      ctx.fillStyle = "#eff0f3"; ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  // Labels: up to three at a time, your own country first. Each holds for a
  // few seconds, then hands its slot to the next visible pin.
  let slots = [];
  const visible = (pin) => pin.screen && pin.screen.depth > 0.3 && pin.screen.y < height - 40 && pin.screen.x > 40 && pin.screen.x < width - 180;
  function labelFor(pin) {
    const el = document.createElement("div");
    el.className = "globe-label";
    el.innerHTML = `${CURSOR}<span class="globe-pill">${pin.flag ? `<span class="globe-flag">${pin.flag}</span>` : ""}<span class="globe-name">${pin.name}</span><i></i><span class="globe-code">${pin.value}</span></span>`;
    layer.appendChild(el);
    requestAnimationFrame(() => el.classList.add("is-in"));
    return el;
  }
  function retire(slot) {
    // Fading labels are out of the running, so a pin can come back later.
    slot.pin.lastShown = performance.now();
    slot.el.classList.remove("is-in");
    const el = slot.el;
    setTimeout(() => el.remove(), 320);
  }
  // A label's box in the layer: the pill hangs 11px right, 13px down from the
  // pointer tip. Before a label exists its width is estimated from its text.
  const PILL_X = 11; const PILL_Y = 13; const PILL_H = 28; const GAP = 6;
  const textOf = (html) => html.replace(/<[^>]*>/g, "").replace(/&[a-z#0-9]+;/gi, "x");
  const boxOf = (pin, width) => {
    const { x, y } = pin.screen;
    return [x - 2, y - 2, x + PILL_X + width, y + PILL_Y + PILL_H];
  };
  const estimate = (pin) => 21 + 8 + textOf(pin.name).length * 8 + 18 + textOf(pin.value).length * 7.4 + 14;
  const overlaps = (a, b) => a[0] < b[2] + GAP && a[2] + GAP > b[0] && a[1] < b[3] + GAP && a[3] + GAP > b[1];
  function updateLabels(now) {
    slots = slots.filter((slot) => {
      const expired = !slot.pin.you && now - slot.since > LABEL_HOLD_MS;
      if (expired || !visible(slot.pin)) { retire(slot); return false; }
      return true;
    });
    // Labels drift as the globe turns: when two meet, your own country stays
    // and otherwise the older one does.
    slots.sort((a, b) => Number(b.pin.you) - Number(a.pin.you) || a.since - b.since);
    const kept = [];
    for (const slot of slots) {
      slot.box = boxOf(slot.pin, slot.el.offsetWidth || estimate(slot.pin));
      if (kept.some((other) => overlaps(slot.box, other.box))) { retire(slot); continue; }
      kept.push(slot);
    }
    slots = kept;
    if (slots.length < LABEL_SLOTS) {
      const taken = new Set(slots.map((slot) => slot.pin));
      const candidates = activePins.filter((pin) => !taken.has(pin) && visible(pin) && (pin.you || now - (pin.lastShown ?? -1e9) > LABEL_HOLD_MS * 2));
      candidates.sort((a, b) => Number(b.you) - Number(a.you) || (a.lastShown ?? 0) - (b.lastShown ?? 0));
      for (const pin of candidates) {
        if (slots.length >= LABEL_SLOTS) break;
        const box = boxOf(pin, estimate(pin));
        if (slots.some((slot) => overlaps(box, slot.box))) continue;
        pin.lastShown = now;
        slots.push({ pin, since: now, el: labelFor(pin), box });
      }
    }
    for (const slot of slots) {
      const { x, y } = slot.pin.screen;
      slot.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    }
  }

  let raf = 0; let last = 0; let running = false; let onScreen = true;
  function frame(now) {
    raf = 0;
    if (!canvas.isConnected) { destroy(); return; }
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
    last = now;
    if (!reduced) rotation -= SPEED * dt;
    draw();
    updateLabels(now);
    if (running && !reduced) raf = requestAnimationFrame(frame);
  }
  function start() {
    if (running || !onScreen || document.hidden) return;
    running = true; last = 0;
    raf = requestAnimationFrame(frame);
  }
  function stop() {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }
  const observer = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    if (onScreen) start(); else stop();
  });
  observer.observe(host);
  const onVisibility = () => (document.hidden ? stop() : start());
  document.addEventListener("visibilitychange", onVisibility);
  const onResize = () => { resize(); if (!running) requestAnimationFrame(frame); };
  window.addEventListener("resize", onResize);

  function destroy() {
    stop(); observer.disconnect();
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("resize", onResize);
  }

  resize();
  setPins(pins);
  requestAnimationFrame(frame);
  start();

  return {
    setPins(next) { setPins(next); if (!running) requestAnimationFrame(frame); },
    rotation: () => rotation,
    destroy
  };
}

// "You and your country" on My brain › Overview (owner, 2026-12-16). How your
// latest IQ compares with Cogni users in your country, on a dotted globe.
//
// Honest by design: only Cogni's own results on Cogni's own test, no published
// national-IQ tables and no ethnicity. A country shows an average only once
// MIN_PEOPLE have measured there (the database enforces the same floor, see
// supabase/country-scores.sql), so no single score can be read back.
//
// The country is guessed from the browser's time zone and can be changed or
// switched off ("Leave me out" deletes your row). Tester mode never uploads.
import { supabase } from "./supabase.js";
import { GEO_PINS, GEO_ZONES } from "./geo-data.js";
import { mountGlobe } from "./globe.js";

const COUNTRY_KEY = "cogni-country";
const SYNCED_KEY = "cogni-country-synced";
const MIN_PEOPLE = 20;
const STATS_TTL_MS = 60_000;

let deps = {};
let stats = null;
let statsAt = 0;
let statsLoading = null;
let rank = null;
let globe = null;
let lastRotation = null;

export function initWorld(options) { deps = options; }

const regionNames = (() => { try { return new Intl.DisplayNames(["en"], { type: "region" }); } catch { return null; } })();
const countryName = (code) => { try { return regionNames?.of(code) ?? code; } catch { return code; } };
const esc = (text) => String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const read = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key, value) => { try { if (value == null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch { /* private mode */ } };

function guessCountry() {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return GEO_PINS[GEO_ZONES[zone]] ? GEO_ZONES[zone] : null;
  } catch { return null; }
}
const leftOut = () => read(COUNTRY_KEY) === "none";
function myCountry() {
  const saved = read(COUNTRY_KEY);
  if (saved === "none") return null;
  if (saved && GEO_PINS[saved]) return saved;
  return guessCountry();
}

function signedInUser() {
  const user = deps.getUser?.();
  return user && user.provider !== "guest" ? user : null;
}
function latestSitting() {
  const latest = deps.getSessions?.()[0];
  return latest && Number.isFinite(latest.score) ? latest : null;
}

// Keep your row in step with your latest sitting and country. Cheap when
// nothing changed: the last upload is remembered per account.
export async function syncCountryScore() {
  const user = signedInUser();
  if (!supabase || !user || deps.isTester?.()) return;
  const synced = read(SYNCED_KEY);
  if (leftOut()) {
    if (synced === `none|${user.id}`) return;
    const { error } = await supabase.from("country_scores").delete().eq("user_id", user.id);
    if (!error) { write(SYNCED_KEY, `none|${user.id}`); statsAt = 0; }
    return;
  }
  const country = myCountry();
  const latest = latestSitting();
  if (!country || !latest) return;
  const score = Math.max(40, Math.min(200, Math.round(latest.score)));
  const takenAt = latest.completedAt ?? new Date().toISOString();
  const key = `${user.id}|${country}|${score}|${takenAt}`;
  if (synced === key) return;
  const { error } = await supabase.from("country_scores").upsert({
    user_id: user.id, country, score, taken_at: takenAt, updated_at: new Date().toISOString()
  });
  if (!error) { write(SYNCED_KEY, key); statsAt = 0; }
}

// Owner reset and account wipes: forget the row and the upload marker.
export async function forgetCountryScore() {
  write(SYNCED_KEY, null);
  const user = signedInUser();
  if (supabase && user) await supabase.from("country_scores").delete().eq("user_id", user.id);
  statsAt = 0;
}

function loadStats() {
  if (stats && Date.now() - statsAt < STATS_TTL_MS) return Promise.resolve(stats);
  if (!supabase) return Promise.resolve((stats = new Map()));
  statsLoading ??= supabase.rpc("country_score_stats").then(({ data, error }) => {
    statsLoading = null;
    if (error) return stats ?? new Map();
    stats = new Map((data ?? []).map((row) => [row.country, { people: row.people, average: row.average == null ? null : Number(row.average) }]));
    statsAt = Date.now();
    return stats;
  }, () => { statsLoading = null; return stats ?? new Map(); });
  return statsLoading;
}

async function loadRank(country, score) {
  if (!supabase || !signedInUser()) return null;
  const key = `${country}|${score}`;
  if (rank?.key === key && Date.now() - rank.at < STATS_TTL_MS) return rank.value;
  const { data, error } = await supabase.rpc("country_score_rank", { p_country: country, p_score: score });
  if (error) return null;
  rank = { key, value: data == null ? null : Number(data), at: Date.now() };
  return rank.value;
}

const ICONS = {
  you: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5"/>',
  country: '<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>',
  place: '<path d="M4 19h16"/><path d="M7 15v-3M12 15V7M17 15v-6"/>',
  world: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.4 2.4 3.5 5.2 3.5 8.5s-1.1 6.1-3.5 8.5c-2.4-2.4-3.5-5.2-3.5-8.5s1.1-6.1 3.5-8.5z"/>'
};
const stat = (icon, title, desc) => `<div class="world-stat">
    <span class="world-stat-icon" aria-hidden="true"><svg viewBox="0 0 24 24">${ICONS[icon]}</svg></span>
    <b>${title}</b><span>${desc}</span>
  </div>`;

function statsHtml(country, rankValue) {
  const latest = latestSitting();
  const you = latest && deps.scoreVisible?.() ? Math.round(latest.score) : null;
  const name = country ? esc(countryName(country)) : "";
  const here = country ? stats?.get(country) : null;
  const people = here?.people ?? 0;
  const average = here?.average ?? null;
  const everyone = stats?.get("ALL");
  const countries = stats ? [...stats.keys()].filter((code) => code !== "ALL").length : 0;
  const loading = !stats;

  const yourStat = you != null
    ? stat("you", `IQ ${you}`, "Your latest sitting")
    : latest
      ? stat("you", "Measured", "Your report shows the number")
      : stat("you", "Not measured", '<button class="world-link" type="button" data-profile-take-test>Take the test</button>');
  const countryStat = !country
    ? stat("country", leftOut() ? "Left out" : "No country", "Pick a country above to compare")
    : loading
      ? stat("country", "…", `Cogni users in ${name}`)
      : average != null
        ? stat("country", `${name} ${Math.round(average)}`, `Average of ${people} people`)
        : stat("country", `${people} of ${MIN_PEOPLE}`, `People needed for the ${name} average`);
  const diff = you != null && average != null ? Math.round(you - average) : null;
  const placeStat = diff != null
    ? stat("place", `${diff >= 0 ? "+" : "−"}${Math.abs(diff)} points`, rankValue != null ? `Higher than ${rankValue}% in ${name}` : `Against the ${name} average`)
    : stat("place", "Not yet", country ? `Shows once ${name} has ${MIN_PEOPLE} people` : "Pick a country to see your place");
  const worldStat = loading
    ? stat("world", "…", "Measured on Cogni")
    : !everyone?.people
      ? stat("world", "No one yet", "Be the first to measure")
      : stat("world", `${everyone.people.toLocaleString("en")} ${everyone.people === 1 ? "person" : "people"}`, `Measured in ${countries} ${countries === 1 ? "country" : "countries"}`);
  return yourStat + countryStat + placeStat + worldStat;
}

function countryOptions(selected) {
  const codes = Object.keys(GEO_PINS).sort((a, b) => countryName(a).localeCompare(countryName(b)));
  return `<option value="none"${selected ? "" : " selected"}>Leave me out</option>`
    + codes.map((code) => `<option value="${code}"${code === selected ? " selected" : ""}>${esc(countryName(code))}</option>`).join("");
}

export function worldCardHtml() {
  const country = myCountry();
  return `<section class="profile-world-card" aria-label="You and your country">
    <div class="profile-section-heading">
      <div><p class="exercise-type">Around the world</p><h2>You and your country</h2></div>
      <select class="world-country" data-world-country aria-label="Your country">${countryOptions(country)}</select>
    </div>
    <div class="world-globe" data-world-globe></div>
    <div class="world-stats" data-world-stats>${statsHtml(country, null)}</div>
  </section>`;
}

function pinsFor(country) {
  const flag = (code) => `<img src="/flags/${code.toLowerCase()}.svg" alt="" decoding="async">`;
  const pins = [];
  for (const [code, row] of stats ?? []) {
    if (code === "ALL" || code === country || !GEO_PINS[code] || row.people < 1) continue;
    pins.push({
      code, lat: GEO_PINS[code][0], lon: GEO_PINS[code][1], name: esc(countryName(code)), flag: flag(code),
      value: row.average != null ? `avg ${Math.round(row.average)}` : `${row.people} measured`, you: false
    });
  }
  if (country) {
    pins.push({ code: country, lat: GEO_PINS[country][0], lon: GEO_PINS[country][1], name: esc(countryName(country)), flag: flag(country), value: "You", you: true });
  }
  return pins;
}

function startGlobe(root, country) {
  const host = root.querySelector("[data-world-globe]");
  if (!host) return;
  if (globe) { lastRotation = globe.rotation(); globe.destroy(); }
  const [lat, lon] = country ? GEO_PINS[country] : [30, 10];
  // Tip the globe so your country sits about a third of the way up the frame.
  // Capped so far-north countries still show the populated world, not the Arctic.
  const tilt = Math.max(-30, Math.min(20, lat - 28));
  globe = mountGlobe(host, { pins: pinsFor(country), center: { lat, lon }, tilt, rotation: lastRotation });
}

async function refresh(root) {
  await syncCountryScore().catch(() => {});
  await loadStats();
  const country = myCountry();
  const latest = latestSitting();
  const here = country ? stats.get(country) : null;
  const rankValue = country && latest && deps.scoreVisible?.() && here?.average != null
    ? await loadRank(country, Math.round(latest.score)).catch(() => null)
    : null;
  if (!root.isConnected) return;
  const box = root.querySelector("[data-world-stats]");
  if (box) box.innerHTML = statsHtml(country, rankValue);
  globe?.setPins(pinsFor(country));
}

export function mountWorldCard(root) {
  const card = root.querySelector(".profile-world-card");
  if (!card) return;
  startGlobe(card, myCountry());
  card.querySelector("[data-world-country]")?.addEventListener("change", (event) => {
    write(COUNTRY_KEY, event.target.value);
    lastRotation = null;
    if (globe) { globe.destroy(); globe = null; }
    startGlobe(card, myCountry());
    refresh(card);
  });
  refresh(card);
}

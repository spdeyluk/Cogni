// Daily check-in and lifestyle insights (owner, 2026-12-17, from a pasted
// "lifestyle metrics -> cognitive insights" blueprint). Trimmed on purpose:
// - four taps, not twelve fields: sleep, how rested, exercise, short videos;
// - insights come only from the member's own training numbers, with the
//   session counts shown, and only once there is enough data on both sides;
// - no supplement or diet prescriptions, no invented percentages.
//
// Check-ins live in localStorage under a "cogni." key, so they follow the
// account through the user_state snapshot like the rest of the progress.

export const LIFESTYLE_KEY = "cogni.lifestyle.v1";

export const CHECKIN_QUESTIONS = [
  { id: "sleep", label: "Sleep last night", options: [["5.5", "Under 6h"], ["6.5", "6–7h"], ["7.5", "7–8h"], ["8.5", "8h+"]] },
  { id: "rested", label: "How rested", options: [["1", "Wrecked"], ["2", "Tired"], ["3", "OK"], ["4", "Good"], ["5", "Sharp"]] },
  { id: "exercise", label: "Exercise today", options: [["0", "None"], ["1", "Light"], ["2", "Hard"]] },
  { id: "shorts", label: "Short videos today", options: [["0", "None"], ["15", "Under 30m"], ["45", "30–60m"], ["90", "Over 1h"]] }
];

// Each comparison splits days into two groups. Its copy is plain about what
// was compared; nothing claims a cause.
const FACTORS = [
  { id: "sleep", yes: (v) => v >= 7, yesLabel: "After 7+ hours of sleep", yesShort: "7h+", noShort: "Under 7h" },
  { id: "rested", yes: (v) => v >= 4, yesLabel: "When you felt rested", yesShort: "Rested", noShort: "OK or worse" },
  { id: "exercise", yes: (v) => v >= 1, yesLabel: "On days you exercised", yesShort: "Exercised", noShort: "No exercise" },
  { id: "shorts", yes: (v) => v >= 45, yesLabel: "On days with 30+ min of short videos", yesShort: "30m+ videos", noShort: "Less" }
];

const MIN_SESSIONS_EACH = 5;
const MIN_DAYS = 10;

export function loadCheckins() {
  try {
    const saved = JSON.parse(localStorage.getItem(LIFESTYLE_KEY));
    return saved && typeof saved === "object" && !Array.isArray(saved) ? saved : {};
  } catch { return {}; }
}
function saveCheckins(all) {
  try { localStorage.setItem(LIFESTYLE_KEY, JSON.stringify(all)); } catch { /* private mode */ }
}
export function todayKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

// --- The check-in card (My brain › Overview) -------------------------------
// Once all four are answered the card folds to one line; Edit reopens it.
let checkinEditing = false;
export function checkinCardHtml() {
  const today = loadCheckins()[todayKey()] ?? {};
  const answered = CHECKIN_QUESTIONS.filter((q) => today[q.id] != null).length;
  const done = answered === CHECKIN_QUESTIONS.length;
  if (done && !checkinEditing) {
    const summary = CHECKIN_QUESTIONS.map((q) => q.options.find(([value]) => Number(value) === today[q.id])?.[1]).join(" · ");
    return `<section class="checkin is-done" aria-label="Today's check-in">
      <span class="checkin-tick" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m6 12.5 4 4 8-9"/></svg></span>
      <p><b>Checked in</b><span>${summary}</span></p>
      <button class="checkin-edit" type="button" data-checkin-edit>Edit</button>
    </section>`;
  }
  const rows = CHECKIN_QUESTIONS.map((q) => `<div class="checkin-row" role="group" aria-label="${q.label}">
      <span class="checkin-label">${q.label}</span>
      <div class="checkin-chips">${q.options.map(([value, text]) => `<button type="button" class="checkin-chip${today[q.id] === Number(value) ? " is-on" : ""}" data-checkin="${q.id}" data-value="${value}" aria-pressed="${today[q.id] === Number(value)}">${text}</button>`).join("")}</div>
    </div>`).join("");
  return `<section class="checkin" aria-label="Today's check-in">
    <div class="checkin-head">
      <div><p class="exercise-type">Daily check-in · ${answered}/${CHECKIN_QUESTIONS.length}</p><h2>How's today?</h2></div>
      <p class="checkin-why">Four taps. After ten days, My brain › Data shows how these line up with your training scores.</p>
    </div>
    ${rows}
  </section>`;
}

// All four answered for today. Drives the daily dot on the My brain tab.
export function checkinDoneToday() {
  const today = loadCheckins()[todayKey()] ?? {};
  return CHECKIN_QUESTIONS.every((q) => today[q.id] != null);
}

export function wireCheckin(host, { onSaved } = {}) {
  if (!host || host.dataset.checkinWired) return;
  host.dataset.checkinWired = "1";
  host.addEventListener("click", (event) => {
    if (event.target.closest("[data-checkin-edit]")) {
      checkinEditing = true;
      host.innerHTML = checkinCardHtml();
      return;
    }
    const chip = event.target.closest("[data-checkin]");
    if (!chip) return;
    const all = loadCheckins();
    const key = todayKey();
    const entry = { ...(all[key] ?? {}) };
    const value = Number(chip.dataset.value);
    if (entry[chip.dataset.checkin] === value) delete entry[chip.dataset.checkin];
    else entry[chip.dataset.checkin] = value;
    entry.updatedAt = new Date().toISOString();
    all[key] = entry;
    saveCheckins(all);
    const complete = CHECKIN_QUESTIONS.every((q) => entry[q.id] != null);
    if (complete) checkinEditing = false;
    host.innerHTML = checkinCardHtml();
    onSaved?.();
  });
}

// --- Insights (My brain › Data) --------------------------------------------
// Training scores rise with practice, so a raw before/after would credit sleep
// for what was really learning. Each session is compared with its own
// exercise's nearby sessions instead (the median of up to 6 on each side),
// and only that deviation is grouped by day.
function deviations(sessions) {
  const byExercise = new Map();
  for (const session of sessions) {
    const value = Number(session.weightedScore ?? session.rawAccuracy);
    if (!Number.isFinite(value) || value <= 0 || !session.endedAt || session.status === "quit") continue;
    if (!byExercise.has(session.exerciseId)) byExercise.set(session.exerciseId, []);
    byExercise.get(session.exerciseId).push({ value, day: todayKey(new Date(session.endedAt)), at: session.endedAt });
  }
  const out = [];
  for (const list of byExercise.values()) {
    list.sort((a, b) => a.at.localeCompare(b.at));
    list.forEach((item, i) => {
      const near = list.slice(Math.max(0, i - 6), i).concat(list.slice(i + 1, i + 7)).map((n) => n.value).sort((a, b) => a - b);
      if (near.length < 4) return;
      const median = near.length % 2 ? near[(near.length - 1) / 2] : (near[near.length / 2 - 1] + near[near.length / 2]) / 2;
      if (median <= 0) return;
      out.push({ day: item.day, dev: Math.max(-0.5, Math.min(0.5, item.value / median - 1)) });
    });
  }
  return out;
}

const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
const variance = (xs) => { const m = mean(xs); return xs.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, xs.length - 1); };

export function lifestyleInsights(sessions) {
  const checkins = loadCheckins();
  const days = Object.keys(checkins).filter((day) => CHECKIN_QUESTIONS.some((q) => checkins[day][q.id] != null));
  const devs = deviations(sessions).filter((d) => checkins[d.day]);
  const results = FACTORS.map((factor) => {
    const yes = []; const no = [];
    for (const d of devs) {
      const v = checkins[d.day][factor.id];
      if (v == null) continue;
      (factor.yes(v) ? yes : no).push(d.dev);
    }
    if (yes.length < MIN_SESSIONS_EACH || no.length < MIN_SESSIONS_EACH || days.length < MIN_DAYS) {
      return { factor, ready: false, yes: yes.length, no: no.length };
    }
    const diff = mean(yes) - mean(no);
    const t = diff / Math.sqrt(variance(yes) / yes.length + variance(no) / no.length || 1e-9);
    // Welch t as a plain-language strength, not a p-value on the page.
    const strength = Math.abs(t) >= 2.5 ? "clear" : Math.abs(t) >= 1.5 ? "leaning" : "none";
    return { factor, ready: true, yes: yes.length, no: no.length, yesPct: mean(yes) * 100, noPct: mean(no) * 100, strength };
  });
  return { days: days.length, results };
}

const pct = (v) => (Math.round(Math.abs(v)) === 0 ? "0%" : `${v > 0 ? "+" : "−"}${Math.abs(v).toFixed(0)}%`);

export function insightsHtml(sessions) {
  const { days, results } = lifestyleInsights(sessions);
  // One scale for every row (at least ±5%), so a 1% gap never draws as long
  // as a 9% one.
  const span = Math.max(5, ...results.filter((r) => r.ready).flatMap((r) => [Math.abs(r.yesPct), Math.abs(r.noPct)]));
  const rows = results.map(({ factor, ready, yes, no, yesPct, noPct, strength }) => {
    if (!ready) {
      return `<div class="life-row is-waiting"><span class="life-name">${factor.yesLabel}</span>
        <span class="life-note">Needs ${MIN_SESSIONS_EACH} sessions on each side (${yes} and ${no} so far)${days < MIN_DAYS ? ` and ${MIN_DAYS} check-in days` : ""}</span></div>`;
    }
    const verdict = strength === "clear" ? "A clear difference" : strength === "leaning" ? "Leaning, not settled" : "No real difference yet";
    const bar = (v) => `<i class="life-bar${v < 0 ? " is-neg" : ""}" style="--w:${(Math.abs(v) / span * 50).toFixed(1)}%"></i>`;
    return `<div class="life-row is-${strength}">
      <span class="life-name">${factor.yesLabel}</span>
      <div class="life-pair">
        <span class="life-side"><b>${pct(yesPct)}</b> ${bar(yesPct)}<small>${factor.yesShort} · ${yes} sessions</small></span>
        <span class="life-side"><b>${pct(noPct)}</b> ${bar(noPct)}<small>${factor.noShort} · ${no} sessions</small></span>
      </div>
      <span class="life-verdict">${verdict}</span>
    </div>`;
  }).join("");
  return `<section class="profile-board life-insights" aria-label="Lifestyle and training">
    <div class="profile-board-header"><div><p class="exercise-type">Lifestyle · ${days} check-in day${days === 1 ? "" : "s"}</p><h2>What lines up with your best sessions</h2></div></div>
    <p class="life-intro">Each number is how a session scored against your usual level on that exercise at the time, so practice gains don't count as luck. These are patterns in your own data, not proof of cause.</p>
    <div class="life-rows">${rows}</div>
  </section>`;
}

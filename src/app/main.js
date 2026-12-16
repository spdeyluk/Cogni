import { createQuadNBackConfig, generateQuadNBackTrials, scoreQuadNBackSession } from "../core/exercises/quadNBack.js";
import {
  createMotTrial,
  createMultipleObjectTrackingConfig,
  nextMotConfig,
  scoreMotTrial
} from "../core/exercises/multipleObjectTracking.js";
import {
  createRelationalReasoningConfig,
  generateRrtTrial,
  nextRrtConfig,
  scoreRrtAnswer
} from "../core/exercises/relationalReasoning.js";
import {
  createCctConfig,
  createCctDigit,
  nextCctInterval,
  scoreCctAnswer
} from "../core/exercises/cognitiveControlTraining.js";
import {
  UFOV_SECTORS,
  createUfovConfig,
  createUfovTrial,
  nextUfovConfig,
  scoreUfovTrial
} from "../core/exercises/usefulFieldOfView.js";
import {
  createIctConfig,
  createIctTrials,
  nextIctStopSignalDelay,
  scoreIctTrial
} from "../core/exercises/inhibitoryControlTraining.js";
import { scoreAdhdScreening } from "../core/assessments/adhdScreening.js";
import {
  CAT_MAX_DURATION_MS,
  eapEstimate,
  scoreConfidenceInterval,
  scorePercentile,
  selectNextItem,
  shouldStop,
  thetaToScore
} from "../core/assessments/irt.js";
import { catItemBank, CAT_DOMAIN_LABELS, CAT_DOMAIN_TIME_LIMITS_MS } from "../core/assessments/catItemBank.js";
import { resolveGeneratedItem, generatedItemId } from "../core/assessments/catGenerator.js";
import { buildLanrt, buildDomino, LANRT_FAMILIES } from "../core/assessments/lanrtGenerator.js";
import { initBattle, showBattle, renderRanksPage, syncPublicStatus, myStatus as battleStatus, resetBattleState, captureLobbyCode, claimPendingLobby } from "./battle.js";
import { initReferral, captureReferralCode, claimPendingReferral, referralUnlocked, referralPanelHtml, refreshReferralPanels, openReferralDialog } from "./referral.js";
import { initPlan, showPlan, renderPlan, notifyIqSitting, setPlanPrefs, loadPlanPrefs } from "./plan.js";
import { initSurvey, loadSurvey, runProfileSurvey, profileSurveyDone, runPlanSurvey, planSurveyDone, runLifestyleSurvey, lifestyleSnapshot, lifestyleLabel } from "./survey.js";
import { OCD_QUESTIONS, OCD_RATING_LABELS, OCD_SUBSCALE_LABELS, scoreOcdScreening } from "../core/assessments/ocdScreening.js";
import {
  createSustainedAttentionAssessmentConfig,
  generateSustainedAttentionTrials,
  scoreSustainedAttentionAssessment
} from "../core/assessments/sustainedAttention.js";
import {
  createSpatialSpanAssessmentConfig,
  generateSpatialSpanTrials,
  scoreSpatialSpanAssessment
} from "../core/assessments/spatialSpan.js";
import { calculateExerciseWeight } from "../core/exerciseWeight.js";
import { pickFreshRound, rememberServed, shuffleIndices } from "../core/itemRotation.js";
import {
  MEASUREMENT_INDICES, MEASUREMENT_INDEX_ORDER,
  MEASUREMENT_BATTERIES, MEASUREMENT_BATTERY_ORDER, batteryById, batterySubtests, batteryMinutes,
  scoreComposites, reliabilityFromStandardError, INDEX_REFERENCE_RELIABILITY,
  subtestById, subtestsForIndex, subtestMinutes, indexForItem, thetaToIndexScore,
  rarityFromPercentile, INTERPRETATION_BANDS, interpretationBand, rankedIndices,
  profileShape, scoreTrackOffset,
  scoreWorkingMemoryIndex, scoreProcessingSpeedIndex, scoreComposite,
  compositeStandardError, indexConfidenceInterval, scoreToPercentile, scoreDescriptor
} from "../core/assessments/measurement.js";
import { archetypeForIndices } from "../core/assessments/archetype.js";
// three.js (634 kB) is only used by the 3D MOT exercise. A static import here
// put it in front of first paint on every page, landing included, which is the
// single biggest thing making the site feel slow to arrive. It is now fetched
// the first time MOT actually opens.
let THREE = null;
async function loadThree() {
  if (!THREE) THREE = await import("../../node_modules/three/build/three.module.js");
  return THREE;
}
import { supabase, supabaseEnabled } from "./supabase.js";
import { initWorld, worldCardHtml, mountWorldCard, syncCountryScore, forgetCountryScore } from "./world.js";
import { checkinCardHtml, wireCheckin, insightsHtml, checkinDoneToday } from "./lifestyle.js";

console.info("[Cogni] main.js loaded");

// Carry any device data left under the temporary "mindcare." key prefix
// back to "cogni." before the first storage read below.
try {
  for (let i = localStorage.length - 1; i >= 0; i -= 1) {
    const oldKey = localStorage.key(i);
    if (oldKey?.startsWith("mindcare.")) {
      const newKey = `cogni.${oldKey.slice(9)}`;
      if (localStorage.getItem(newKey) === null) {
        localStorage.setItem(newKey, localStorage.getItem(oldKey));
      }
      localStorage.removeItem(oldKey);
    }
  }
} catch {
  // Storage unavailable; nothing to migrate.
}

const modalityKeys = {
  KeyA: "position",
  KeyF: "color",
  KeyJ: "shape",
  KeyL: "audio"
};

const letterAudioBasePath = "assets/audio/nback-letters";
const audioCache = new Map();
const exerciseProgressStorageKey = "brainer.exerciseProgress.v1";
const routineStorageKey = "cogni.routines.v1";
const adhdHistoryStorageKey = "cogni.adhdAssessmentHistory.v1";
const userProfileStorageKey = "cogni.userProfile.v1";
const xpProgressStorageKey = "cogni.xpProgress.v1";
const screenTimeWalletStorageKey = "cogni.screenTimeWallet.v1";
const screenTimeLocalStateStorageKey = "cogni.screenTimeState.v1";
// Economy calibration. Earning 10 coins/training-minute (plus the daily detox and
// quests) against 5 coins per screen-time-minute means a committed ~1 h day of training
// reaches the full 3 h allowance — accessible, but real work, and hard-capped below.
const screenTimePointsPerMinute = 5;
// Direct earning: coins are paid per finished session rather than per minute, so
// the incentive is to sit down for a real block of training instead of dipping in
// and out. Timed exercises earn on a curve — the first 5 minutes pay 12/min and
// everything past that pays 14/min, so one 10-minute sit beats two 5-minute ones.
const sessionCoinBaseMinutes = 5;
const sessionCoinBaseRate = 12;
const sessionCoinExtraRate = 14;
function sessionCoinReward(minutes) {
  const m = Math.max(0, minutes || 0);
  if (m <= sessionCoinBaseMinutes) return Math.round(m * sessionCoinBaseRate);
  return Math.round(sessionCoinBaseMinutes * sessionCoinBaseRate + (m - sessionCoinBaseMinutes) * sessionCoinExtraRate);
}

// The training catalogue drives both the Train hub and the payout, so a card can
// never advertise a reward the session doesn't actually pay. `minutes` is the
// default session length; timed protocols recompute their reward from the clock,
// games pay their flat `coins` on completion.
const trainingCatalog = [
  { id: "nback", kind: "classic", open: "exercise", domain: "Memory", name: "N-Back", minutes: 5, icon: "layers" },
  { id: "rrt", kind: "classic", open: "exercise", domain: "Logic", name: "Relational Reasoning", minutes: 5, icon: "branch" },
  { id: "cct", kind: "classic", open: "exercise", domain: "Focus", name: "Cognitive Control", minutes: 5, icon: "gauge" },
  { id: "ict", kind: "classic", open: "exercise", domain: "Focus", name: "Inhibitory Control", minutes: 5, icon: "block" },
  { id: "gridmemory", kind: "game", open: "mini", domain: "Memory", name: "Grid Memory", minutes: 5, coins: 60, icon: "grid" },
  { id: "seqrecall", kind: "game", open: "mini", domain: "Memory", name: "Sequence Memory", minutes: 5, coins: 60, icon: "list" },
  { id: "numrecall", kind: "game", open: "mini", domain: "Memory", name: "Number Recall", minutes: 5, coins: 60, icon: "hash" },
  { id: "verbal", kind: "game", open: "mini", domain: "Language", name: "Word Memory", minutes: 5, coins: 60, icon: "book" },
  { id: "fallacy", kind: "game", open: "mini", domain: "Logic", name: "Spot the Fallacy", minutes: 5, coins: 60, icon: "scales" },
  { id: "mentalmath", kind: "game", open: "mini", domain: "Math", name: "Mental Math", minutes: 5, coins: 60, icon: "sigma" },
  { id: "reaction", kind: "game", open: "mini", domain: "Focus", name: "Reaction Time", minutes: 5, coins: 0, icon: "bolt" },
  { id: "patience", kind: "game", open: "mini", domain: "Focus", name: "Patience", minutes: 20, coins: 120, icon: "hourglass" }
];
// Section order for the hub; anything tagged outside this list falls in after.
const trainingDomainOrder = ["Memory", "Focus", "Logic", "Language", "Math"];
// Home's shortlist — see homeRecommendations(). Declared here because Home
// renders during module init, before the function-level declarations below.
const homeRecommendedIds = ["nback", "rrt", "mentalmath", "fallacy"];

// Which tab is showing, and the one before it. Opening You on the free tier
// throws up the paywall; dismissing it should put the user back where they
// were rather than stranding them on the locked page behind it.
let activeTabId = null;
let previousTabId = null;
let paywallReturnTab = null;


const trainIconPaths = {
  layers: `<path d="m12 3.5 8.5 4.2-8.5 4.3L3.5 7.7 12 3.5Z"/><path d="m3.5 12 8.5 4.3 8.5-4.3"/><path d="m3.5 16.3 8.5 4.2 8.5-4.2"/>`,
  branch: `<circle cx="6" cy="5.5" r="2.2"/><circle cx="18" cy="5.5" r="2.2"/><circle cx="12" cy="18.5" r="2.2"/><path d="M6 7.7v1.8a3 3 0 0 0 3 3h1M18 7.7v1.8a3 3 0 0 1-3 3h-1M12 12.5v3.8"/>`,
  gauge: `<path d="M4 18a8 8 0 1 1 16 0"/><circle cx="12" cy="18" r="1.6"/><path d="m13.4 16.6 3.1-3.1"/>`,
  block: `<circle cx="12" cy="12" r="8.5"/><path d="M6.4 6.4 17.6 17.6"/>`,
  grid: `<rect x="3.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.6"/>`,
  list: `<path d="M9.5 6.5h11M9.5 12h11M9.5 17.5h11"/><circle cx="4.6" cy="6.5" r="1.3"/><circle cx="4.6" cy="12" r="1.3"/><circle cx="4.6" cy="17.5" r="1.3"/>`,
  hash: `<path d="M9.5 3.5 7.5 20.5M16.5 3.5l-2 17M4 8.5h16M3.2 15.5h16"/>`,
  book: `<path d="M4.5 5.5A2.5 2.5 0 0 1 7 3h12.5v14.5H7a2.5 2.5 0 0 0-2.5 2.5V5.5Z"/><path d="M4.5 20A2.5 2.5 0 0 1 7 17.5h12.5V21H7a2.5 2.5 0 0 1-2.5-1Z"/>`,
  scales: `<path d="M12 4.5v15M7.5 19.5h9M4.5 8.5h15"/><path d="M4.5 8.5 2 14.5a2.8 2.8 0 0 0 5 0l-2.5-6ZM19.5 8.5 17 14.5a2.8 2.8 0 0 0 5 0l-2.5-6Z"/><circle cx="12" cy="4.6" r="1.2"/>`,
  sigma: `<path d="M17.5 5.5H7l6 6.5-6 6.5h10.5"/>`,
  bolt: `<path d="M13.5 2.5 5 13.5h6l-1 8 8.5-11h-6l1-8Z"/>`,
  hourglass: `<path d="M6 3.5h12M6 20.5h12M7.5 3.5v3.2a4.5 4.5 0 0 0 2 3.7l2.5 1.6 2.5-1.6a4.5 4.5 0 0 0 2-3.7V3.5M7.5 20.5v-3.2a4.5 4.5 0 0 1 2-3.7l2.5-1.6 2.5 1.6a4.5 4.5 0 0 1 2 3.7v3.2"/>`
};
const trainDomainIcons = {
  Memory: `<path d="M12 4.5a3.5 3.5 0 0 0-3.4 4.3A3 3 0 0 0 7.5 14v2.2a3 3 0 0 0 4.5 2.6 3 3 0 0 0 4.5-2.6V14a3 3 0 0 0-1.1-5.2A3.5 3.5 0 0 0 12 4.5Z"/><path d="M12 5v13.5"/>`,
  Focus: `<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1"/>`,
  Logic: `<circle cx="9.2" cy="12" r="5.8"/><circle cx="14.8" cy="12" r="5.8"/>`,
  Language: `<path d="M20.5 12.5a8 8 0 0 1-8 8H4l2.2-3.2a8 8 0 1 1 14.3-4.8Z"/>`,
  Math: `<path d="M17.5 5.5H7l6 6.5-6 6.5h10.5"/>`
};
function trainSvg(paths) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
}

let trainFocus = "__all__";


function catalogEntry(id) {
  return trainingCatalog.find((entry) => entry.id === id) ?? null;
}
// What a card advertises: the flat payout for a game, the default-length payout
// for a timed protocol (which pays more if you dial the session up).
function catalogCoins(entry) {
  return entry.kind === "classic" ? sessionCoinReward(entry.minutes) : entry.coins;
}
// Games pay a pro-rated share when abandoned so an early quit still banks the
// work already done — it just forfeits the completion payout.
function sessionCoinAward(exerciseId, durationMs, status) {
  const minutes = durationMs / 60000;
  const entry = catalogEntry(exerciseId);
  if (!entry || entry.kind === "classic") return sessionCoinReward(minutes);
  if (status === "completed") return entry.coins;
  return Math.min(entry.coins, Math.round(entry.coins * (minutes / entry.minutes)));
}
// Every user can unlock up to this much screen time per day (a hard ceiling, so the
// system can never hand out unlimited time no matter how much is banked).
const screenTimeDailyCapMinutes = 180;

// Two experiences from one codebase: the native mobile app is the friendly,
// gamified coach (coins, quests, screen time); the web build is the plain
// training tool for hardcore mind builders. Override with
// localStorage "cogni.uiMode.v1" = "play" | "pro" for testing.
const cogniUiMode = detectCogniUiMode();

// ---------------------------------------------------------------------------
// Preview access codes.
//
// THIS IS NOT ACCESS CONTROL. The codes are in the client bundle, so anyone who
// opens devtools can read one — or just set the storage key by hand. It exists
// so the paid experience can be walked through, demoed and comped without a
// live subscription. Anything that actually costs money, or exposes data worth
// protecting, still has to check the real entitlement server-side.
//
// Defined here, above everything that reads it, because a `const` in the
// temporal dead zone throws — and a throw inside one of the try/catch gates
// below would be swallowed, leaving the whole site silently locked.
// ---------------------------------------------------------------------------
const ACCESS_CODE_KEY = "cogni.accessCode.v1";
const ACCESS_CODES = ["COGNI-FULL"];

function accessCodeActive() {
  try {
    return ACCESS_CODES.includes((localStorage.getItem(ACCESS_CODE_KEY) || "").toUpperCase());
  } catch {
    return false;
  }
}

function applyAccessCode(raw) {
  const code = String(raw ?? "").trim().toUpperCase();
  if (!ACCESS_CODES.includes(code)) return false;
  try { localStorage.setItem(ACCESS_CODE_KEY, code); } catch { /* private mode */ }
  return true;
}

function clearAccessCode() {
  try { localStorage.removeItem(ACCESS_CODE_KEY); } catch { /* private mode */ }
}

// ?code=COGNI-FULL unlocks, ?code=off goes back to the free view. Handled at
// boot so the very first paint is already in the right state.
{
  const param = new URLSearchParams(window.location.search).get("code");
  if (param) {
    if (/^(off|clear|free)$/i.test(param)) clearAccessCode();
    else applyAccessCode(param);
  }
}

// Session coins waiting to float once the player exits the summary.
let pendingSessionCoinFloat = 0;
// When true, an N-Back session runs indefinitely (trials generated on the fly) until
// the user quits — the "No limit" duration option.
let nbackNoLimit = false;

// Auth state lives here (not in the auth section below) because boot-time
// calls like renderProfileOnboarding() read authUser before that section runs.
let authUser = null;
// Dev-only "Skip for now": enters as a local guest with no Supabase session so the
// app + onboarding can be tested quickly. Cloud sync is suppressed while set.
let guestMode = false;
// Hoisted for the same reason: needsOnboarding() runs during boot.
const onboardingSeenKey = "cogni.onboardingSeen.v1";
const onboardingAnswersKey = "cogni.onboardingAnswers.v1";
// Tester mode (?tester=1): per-tab flags, declared early because the capture
// runs at module top level, before the helpers further down.
const TESTER_FLAG_KEY = "cogni.tester";
const TESTER_SESSION_KEY = "cogni.testerSession";

// Auth, cloud sync, social and feedback all run through Supabase now, which
// manages its own tokens and refresh — the app no longer talks to server.js.
function detectCogniUiMode() {
  // The native app is ALWAYS the gamified "play" experience and must never render
  // the browsable "pro" web version — not via a URL param and not via a synced or
  // stored uiMode value (which can arrive from a web session through cloud sync).
  if (window.Capacitor?.isNativePlatform?.()) return "play";
  const paramMode = new URLSearchParams(window.location.search).get("mode");
  if (paramMode === "play" || paramMode === "pro") return paramMode;
  try {
    const stored = localStorage.getItem("cogni.uiMode.v1");
    if (stored === "play" || stored === "pro") return stored;
  } catch {
    // Fall through to platform detection.
  }
  return "pro";
}

// ---------------------------------------------------------------------------
// Web path routing (pro/web only). Each top-level section maps to a clean URL
// so the address bar reflects where you are and browser back/forward + deep
// links work. Native (play) is a webview with no meaningful URL, so every hook
// here is a no-op there.
// ---------------------------------------------------------------------------
// Cogni Measurement is the front door on web — there is no separate home page.
// "My brain" (2026-12-09) is one page: the profile overview, the IQ test as a
// small tab inside it, and the training record. Three paths, one nav tab.
// The paths stay one segment deep: index.html loads its assets by relative
// URL, so a direct load of /brain/measure would look for /brain/lab.css.
const routeTabToPath = {
  battle: "/battle",
  assessments: "/measure",
  exercises: "/exercises",
  community: "/community",
  statistics: "/brain",
  progress: "/data",
  studies: "/studies"
};
// Paths that used to exist, kept so old links and bookmarks still land somewhere.
// The plan is parked (2026-12-09): its tab is gone and its path lands on the test.
const legacyRoutePaths = {
  "/plan": "assessments",
  "/assessments": "assessments",
  "/measurement": "assessments",
  "/profile": "statistics",
  "/brain/measure": "assessments",
  "/brain/progress": "progress",
  "/progress": "progress",
  "/screen-time": "exercises"
};
const routePathToTab = {
  ...legacyRoutePaths,
  ...Object.fromEntries(Object.entries(routeTabToPath).map(([tab, path]) => [path, tab]))
};
function routeTabHandler(tab) {
  const handlers = {
    battle: showBattle,
    plan: showPlan,
    exercises: showExerciseHub,
    assessments: showAssessments,
    statistics: showStatistics,
    // The top bar's "My brain" tab: the page opens on its Overview.
    brain: () => showStatistics("overview"),
    progress: () => showStatistics("progress"),
    community: showCommunity,
    studies: showStudies,
    home: showHome,
    friends: showFriendsPage
  };
  return handlers[tab] || null;
}
// The path the page was opened with, captured before the router mutates it.
const routeBootPath = cogniUiMode === "pro" ? window.location.pathname : "/";
// ?landing=1: show the marketing landing even to a signed-in visitor.
const landingRequested = new URLSearchParams(window.location.search).get("landing") === "1";
// Stripe Checkout returns to /home?checkout=success|cancelled; capture it now,
// before the router replaceStates the query away.
const bootCheckoutParam = new URLSearchParams(window.location.search).get("checkout");
// True once boot routing has settled — until then, section changes must not
// push history (the page is still deciding what to show).
let routerReady = false;
// True while a route is applied programmatically (boot/popstate) so the section
// change doesn't push a duplicate entry back onto the history stack.
let applyingRoute = false;

// Called at the end of setActiveTab: reflect the active section in the URL.
function syncRouteForTab(tab) {
  if (cogniUiMode !== "pro" || !routerReady || applyingRoute) return;
  // The profile tab carries two sub-views; the URL says which one is open.
  const path = routeTabToPath[tab === "statistics" && brainView === "progress" ? "progress" : tab];
  if (!path || window.location.pathname === path) return;
  history.pushState({ tab }, "", path);
}

// Called when the marketing landing is revealed from inside the app.
function syncRouteLanding() {
  if (cogniUiMode !== "pro" || !routerReady || applyingRoute) return;
  if (window.location.pathname !== "/") history.pushState({ landing: true }, "", "/");
}

// Browser back/forward: re-show whatever section the URL now points at.
if (cogniUiMode === "pro") {
  window.addEventListener("popstate", () => {
    const path = window.location.pathname;
    const tab = routePathToTab[path];
    applyingRoute = true;
    if (authUser && tab && routeTabHandler(tab)) {
      // Coming back from the landing (e.g. See Pricing) must dismiss it first,
      // since the section handlers assume the app is already visible.
      enterApp();
      routeTabHandler(tab)();
      // A legacy path (e.g. /profile on the web) shows its new home; the URL
      // follows so the bar never names a page that no longer exists.
      const canonical = routeTabToPath[tab];
      if (canonical && canonical !== path) history.replaceState({ tab }, "", canonical);
    } else {
      showLanding();
      if (path !== "/") history.replaceState({ landing: true }, "", "/");
    }
    applyingRoute = false;
  });
}

const screenTimeUnlockOptions = [15, 30, 60];
const dailyQuestsStorageKey = "cogni.dailyQuests.v1";
const customTasksStorageKey = "cogni.customTasks.v1";
let homeQuestsExpanded = false;
const cognitionHealthStart = 58;
const cognitionHealthFloor = 18;
const dailyQuestDefs = [
  // Balanced so ten minutes of training (session + 5 min + 10 min quests)
  // pays 200 coins = 20 minutes of screen time at 10 coins/minute.
  { id: "detox", label: "Daily detox", reward: 120, kind: "detox" },
  { id: "firstSession", label: "Complete a session", reward: 40, kind: "session" },
  { id: "train5", label: "Train 5 minutes", reward: 60, kind: "minutes", target: 5 },
  { id: "train10", label: "Train 10 minutes", reward: 100, kind: "minutes", target: 10 }
];
// Home's daily training target, one rung above the 10-minute quest ladder.
const dailyTrainingGoalMinutes = 20;
const dailyDetoxDoneStorageKey = "cogni.dailyDetoxDone.v1";
const screenTimeStatus = {
  available: false,
  authorized: false,
  selectionCount: 0,
  shieldActive: false,
  unlockUntil: 0
};
let screenTimeExpiryTimer = null;
const profileOnboardingId = "profile-onboarding";
const leaderboardExerciseIds = ["nback", "rrt", "cct", "ict"];
const leaderboardTimeframeLabels = { all: "All time", monthly: "Monthly" };
const adhdRatingLabels = ["Never", "Rarely", "Sometimes", "Often", "Very often"];
const adhdQuestions = [
  ["Inattention", "I overlook details in work, school, or daily activities."],
  ["Inattention", "I struggle to maintain attention during long tasks."],
  ["Inattention", "My mind wanders during conversations."],
  ["Inattention", "People tell me I seem not to listen."],
  ["Inattention", "I have trouble following multi-step instructions."],
  ["Inattention", "I procrastinate on mentally demanding tasks."],
  ["Inattention", "I leave projects unfinished."],
  ["Inattention", "I struggle to organize tasks or schedules."],
  ["Inattention", "I often misjudge how long tasks will take."],
  ["Inattention", "I avoid tasks requiring sustained mental effort."],
  ["Inattention", "I lose important objects."],
  ["Inattention", "I forget where I put things."],
  ["Inattention", "Small distractions pull me away from tasks."],
  ["Inattention", "I switch tasks without finishing the first one."],
  ["Inattention", "I forget appointments or obligations."],
  ["Inattention", "I rely heavily on reminders."],
  ["Inattention", "I forget parts of conversations."],
  ["Inattention", "I forget playlist responsibilities."],
  ["Hyperactivity", "I feel restless when sitting for long periods."],
  ["Hyperactivity", "I fidget with my hands or feet."],
  ["Hyperactivity", "I frequently change position while sitting."],
  ["Hyperactivity", "I feel uncomfortable being inactive."],
  ["Hyperactivity", "I prefer constant activity."],
  ["Hyperactivity", "My thoughts race."],
  ["Hyperactivity", "I talk more than others around me."],
  ["Hyperactivity", "I struggle to unwind."],
  ["Hyperactivity", "I feel driven by an internal motor."],
  ["Hyperactivity", "I find waiting frustrating."],
  ["Hyperactivity", "I seek stimulation when bored."],
  ["Hyperactivity", "I become impatient quickly."],
  ["Impulsivity", "I interrupt conversations."],
  ["Impulsivity", "I answer before questions are finished."],
  ["Impulsivity", "I make purchases without thinking."],
  ["Impulsivity", "I act on impulses I later regret."],
  ["Impulsivity", "I speak without considering consequences."],
  ["Impulsivity", "I make quick decisions without enough information."],
  ["Impulsivity", "I struggle with self-control in emotionally charged situations."],
  ["Impulsivity", "I find it difficult to resist temptations."],
  ["Impulsivity", "I engage in risky behavior without fully considering outcomes."],
  ["Functional impact", "My symptoms affect work or school performance."],
  ["Functional impact", "My symptoms affect relationships."],
  ["Functional impact", "My symptoms affect time management."],
  ["Functional impact", "My symptoms affect finances."],
  ["Functional impact", "My symptoms cause significant stress."],
  ["Functional impact", "My symptoms interfere with achieving my goals."]
];
const adhdContextQuestions = [
  ["Clinical context", "Have these symptoms been present for at least 6 months?", ["No", "Yes"]],
  ["Clinical context", "Did these symptoms begin before age 12?", ["No", "Yes", "Not sure"]]
];

const routineExerciseMeta = {
  nback: { label: "N-Back", defaultMinutes: 2, secondsPerTrial: 2.5 },
  rrt: { label: "Relational Reasoning", defaultMinutes: 5, secondsPerTrial: 30 },
  cct: { label: "Cognitive Control Training", defaultMinutes: 5, secondsPerTrial: 5 },
  ict: { label: "Inhibitory Control Training", defaultMinutes: 4, secondsPerTrial: 1.8 },
  mot: { label: "3D MOT", defaultMinutes: 4, secondsPerTrial: 10 },
  ufov: { label: "UFOV", defaultMinutes: 3, secondsPerTrial: 1.2 },
  // Mini games run one full round per block (no time/trial settings).
  gridmemory: { label: "Grid Memory", defaultMinutes: 5, mini: true },
  seqrecall: { label: "Sequence Memory", defaultMinutes: 5, mini: true },
  numrecall: { label: "Number Recall", defaultMinutes: 5, mini: true },
  verbal: { label: "Word Memory", defaultMinutes: 5, mini: true },
  reaction: { label: "Reaction Time", defaultMinutes: 5, mini: true },
  fallacy: { label: "Spot the Fallacy", defaultMinutes: 5, mini: true },
  patience: { label: "Patience", defaultMinutes: 20, mini: true }
};

const nBackTrialTimeLimits = {
  min: 1500,
  max: 5000,
  defaultValue: 3000
};

// Easiest settings per exercise, so the daily detox is always approachable.
const dailyDetoxEasySettings = {
  nback: { n: 1, modalities: ["position"], trialTimeMs: nBackTrialTimeLimits.max, matchChance: 35, interference: 0, autoProgression: false },
  rrt: { premiseCount: 2, timerEnabled: false, vocabulary: "meaningful", visualNoise: 0, scrambleFactor: 0 },
  cct: { startingIntervalSeconds: 4, minimumIntervalSeconds: 2, adaptive: false },
  ict: { stopProbability: 15, softDeadlineMs: 1600, stopSignalDelayMs: 350 }
};

// The one preset routine. Fifteen minutes: a bit of every exercise at the
// easiest settings. The content is a first cut, to be finished properly.
const DAILY_DETOX_MINUTES = 15;

const rrtStackPriorities = {
  distinction: 150,
  linear: 120,
  space2d: 180,
  space3d: 180
};

const shapeLabels = {
  circle: "",
  square: "",
  triangle: "",
  diamond: "",
  cross: "",
  ring: "",
  tee: "T",
  ell: "L",
  zig: "Z",
  bar: "I",
  block: "",
  corner: "C",
  bolt: "bolt",
  moon: "moon",
  plus: "",
  target: "target",
  wave: "wave",
  spark: "spark",
  leaf: "leaf",
  drop: "drop",
  shield: "shield",
  pin: "pin",
  gear: "gear",
  flag: "flag"
};

const topActionIcons = {
  notifications: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 9a6 6 0 1 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9zM10 21h4"/></svg>`,
  settings: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM19.4 15a1.8 1.8 0 0 0 .36 1.98l.04.04a2.1 2.1 0 1 1-2.98 2.98l-.04-.04A1.8 1.8 0 0 0 14.8 19.6a1.8 1.8 0 0 0-1.05 1.65V21.4a2.1 2.1 0 1 1-4.2 0v-.06A1.8 1.8 0 0 0 8.5 19.7a1.8 1.8 0 0 0-1.98.36l-.04.04A2.1 2.1 0 1 1 3.5 17.1l.04-.04A1.8 1.8 0 0 0 3.9 15.1a1.8 1.8 0 0 0-1.65-1.05H2.1a2.1 2.1 0 1 1 0-4.2h.06A1.8 1.8 0 0 0 3.8 8.8a1.8 1.8 0 0 0-.36-1.98l-.04-.04A2.1 2.1 0 1 1 6.38 3.8l.04.04A1.8 1.8 0 0 0 8.4 4.2a1.8 1.8 0 0 0 1.05-1.65V2.4a2.1 2.1 0 1 1 4.2 0v.06A1.8 1.8 0 0 0 14.7 4.1a1.8 1.8 0 0 0 1.98-.36l.04-.04A2.1 2.1 0 1 1 19.7 6.7l-.04.04a1.8 1.8 0 0 0-.36 1.98 1.8 1.8 0 0 0 1.65 1.05h.15a2.1 2.1 0 1 1 0 4.2h-.06A1.8 1.8 0 0 0 19.4 15z"/></svg>`
};

const elements = {
  appShell: document.querySelector("#app-shell"),
  pageTitle: document.querySelector("#page-title"),
  pageLede: document.querySelector("#page-lede"),
  sideNav: document.querySelector(".side-nav"),
  sideNavButtons: [...document.querySelectorAll("[data-section]")],
  // Static markup only — the native hub renders its own cards at runtime.
  exerciseCards: [...document.querySelectorAll("[data-open-exercise]")],
  homePage: document.querySelector(".home-page"),
  friendsPage: document.querySelector(".friends-page"),
  tabExercises: document.querySelector("#tab-exercises"),
  tabStatistics: document.querySelector("#tab-statistics"),
  tabFriends: document.querySelector("#tab-friends"),
  topStreakCount: document.querySelector("#top-streak-count"),
  topNotificationButton: document.querySelector("#top-notification-button"),
  topNotificationCount: document.querySelector("#top-notification-count"),
  createRoutine: document.querySelector("#create-routine"),
  loadRoutine: document.querySelector("#load-routine"),
  routineList: document.querySelector("#routine-list"),
  routineEmpty: document.querySelector(".routine-empty"),
  routineLoadDialog: document.querySelector("#routine-load-dialog"),
  closeRoutineLoadDialog: document.querySelector("#close-routine-load-dialog"),
  exerciseSheet: document.querySelector("#exercise-sheet"),
  exerciseSheetType: document.querySelector("#exercise-sheet-type"),
  exerciseSheetTitle: document.querySelector("#exercise-sheet-title"),
  exerciseSheetContent: document.querySelector("#exercise-sheet-content"),
  closeExerciseSheet: document.querySelector("#close-exercise-sheet"),
  routineDialog: document.querySelector("#routine-dialog"),
  routineDialogTitle: document.querySelector("#routine-dialog-title"),
  closeRoutineDialog: document.querySelector("#close-routine-dialog"),
  friendDialog: document.querySelector("#friend-dialog"),
  screenTimeDialog: document.querySelector("#screen-time-dialog"),
  screenTimeDialogContent: document.querySelector("#screen-time-content"),
  closeScreenTimeDialog: document.querySelector("#close-screen-time-dialog"),
  tasksDialog: document.querySelector("#tasks-dialog"),
  tasksDialogContent: document.querySelector("#tasks-content"),
  closeTasksDialog: document.querySelector("#close-tasks-dialog"),
  closeFriendDialog: document.querySelector("#close-friend-dialog"),
  friendRequestForm: document.querySelector("#friend-request-form"),
  friendHandleInput: document.querySelector("#friend-handle-input"),
  friendStatus: document.querySelector("#friend-status"),
  friendFriendsList: document.querySelector("#friend-friends-list"),
  friendIncomingList: document.querySelector("#friend-incoming-list"),
  friendOutgoingList: document.querySelector("#friend-outgoing-list"),
  socialLeaderboardDialog: document.querySelector("#social-leaderboard-dialog"),
  closeSocialLeaderboard: document.querySelector("#close-social-leaderboard"),
  socialLeaderboardContent: document.querySelector("#social-leaderboard-content"),
  routineName: document.querySelector("#routine-name"),
  routineEstimatedTotal: document.querySelector("#routine-estimated-total"),
  routineExerciseSelect: document.querySelector("#routine-exercise-select"),
  addRoutineBlock: document.querySelector("#add-routine-block"),
  routineBlockList: document.querySelector("#routine-block-list"),
  saveRoutine: document.querySelector("#save-routine"),
  deleteRoutine: document.querySelector("#delete-routine"),
  placeholderEyebrow: document.querySelector("#placeholder-eyebrow"),
  placeholderTitle: document.querySelector("#placeholder-title"),
  placeholderCopy: document.querySelector("#placeholder-copy"),
  statsTotalMinutes: document.querySelector("#stats-total-minutes"),
  statsTotalSessions: document.querySelector("#stats-total-sessions"),
  statsTotalTrials: document.querySelector("#stats-total-trials"),
  statsTotalAccuracy: document.querySelector("#stats-total-accuracy"),
  statsTimeframeLabel: document.querySelector("#stats-timeframe-label"),
  statsGrid: document.querySelector("#stats-grid"),
  profileDataPanels: document.querySelector("#profile-data-panels"),
  profileTestsToggle: document.querySelector("#profile-tests-toggle"),
  profileExercisesToggle: document.querySelector("#profile-exercises-toggle"),
  profileTestsPanel: document.querySelector("#profile-tests-panel"),
  profileExercisesPanel: document.querySelector("#profile-exercises-panel"),
  profilePage: document.querySelector(".profile-page"),
  catIntro: document.querySelector("#cat-intro"),
  catDetail: document.querySelector("#cat-detail"),
  catRun: document.querySelector("#cat-run"),
  catResult: document.querySelector("#cat-result"),
  catHistory: document.querySelector("#cat-history"),
  catOpenHistory: document.querySelector("#cat-open-history"),
  catQuit: document.querySelector("#cat-quit"),
  catProgress: document.querySelector("#cat-progress"),
  catTimerBar: document.querySelector("#cat-timer-bar"),
  catDomainLabel: document.querySelector("#cat-domain-label"),
  catPrompt: document.querySelector("#cat-prompt"),
  catStage: document.querySelector("#cat-stage"),
  catOptions: document.querySelector("#cat-options"),
  catScore: document.querySelector("#cat-score"),
  catScoreCi: document.querySelector("#cat-score-ci"),
  catCurve: document.querySelector("#cat-curve"),
  catResultSummary: document.querySelector("#cat-result-summary"),
  catResultBack: document.querySelector("#cat-result-back"),
  catHistoryBack: document.querySelector("#cat-history-back"),
  catHistoryList: document.querySelector("#cat-history-list"),
  adhdAssessmentIntro: document.querySelector("#adhd-assessment-intro"),
  adhdAssessmentDetail: document.querySelector("#adhd-assessment-detail"),
  adhdAssessmentRun: document.querySelector("#adhd-assessment-run"),
  adhdAssessmentResult: document.querySelector("#adhd-assessment-result"),
  adhdAssessmentHistory: document.querySelector("#adhd-assessment-history"),
  startAdhdAssessment: document.querySelector("#start-adhd-assessment"),
  restartAdhdAssessment: document.querySelector("#restart-adhd-assessment"),
  openAdhdHistory: document.querySelector("#open-adhd-history"),
  backToAssessmentList: document.querySelector("#back-to-assessment-list"),
  backToAssessmentListDetail: document.querySelector("#back-to-assessment-list-detail"),
  backToAssessmentListResult: document.querySelector("#back-to-assessment-list-result"),
  adhdHistoryList: document.querySelector("#adhd-history-list"),
  backAdhdQuestion: document.querySelector("#back-adhd-question"),
  adhdProgress: document.querySelector("#adhd-progress"),
  adhdProgressBar: document.querySelector("#adhd-progress-bar"),
  adhdSectionLabel: document.querySelector("#adhd-section-label"),
  adhdQuestionText: document.querySelector("#adhd-question-text"),
  adhdRatingButtons: document.querySelector("#adhd-rating-buttons"),
  adhdResultTitle: document.querySelector("#adhd-result-title"),
  adhdResultSummary: document.querySelector("#adhd-result-summary"),
  adhdInattentionScore: document.querySelector("#adhd-inattention-score"),
  adhdHyperactiveScore: document.querySelector("#adhd-hyperactive-score"),
  adhdImpactScore: document.querySelector("#adhd-impact-score"),
  adhdSimpleScore: document.querySelector("#adhd-simple-score"),
  adhdSimpleConclusion: document.querySelector("#adhd-simple-conclusion"),
  statsExercisePicker: document.querySelector("#exercise-stat-picker"),
  statsExercisePickerButton: document.querySelector("#exercise-stat-trigger"),
  statsExercisePickerLabel: document.querySelector("#exercise-stat-current"),
  statsExerciseTabs: [...document.querySelectorAll("[data-stats-exercise]")],
  statsTimeframeTabs: [...document.querySelectorAll("[data-stats-timeframe]")],
  openNback: document.querySelector("#open-nback"),
  openMot: document.querySelector("#open-mot"),
  openRrt: document.querySelector("#open-rrt"),
  openCct: document.querySelector("#open-cct"),
  openUfov: document.querySelector("#open-ufov"),
  openIct: document.querySelector("#open-ict"),
  backToExercises: document.querySelector("#back-to-exercises"),
  backToExercisesMot: document.querySelector("#back-to-exercises-mot"),
  backToExercisesRrt: document.querySelector("#back-to-exercises-rrt"),
  backToExercisesCct: document.querySelector("#back-to-exercises-cct"),
  backToExercisesUfov: document.querySelector("#back-to-exercises-ufov"),
  backToExercisesIct: document.querySelector("#back-to-exercises-ict"),
  modalityInputs: [...document.querySelectorAll("[data-modality]")],
  nbackLevelPresets: [...document.querySelectorAll("[data-nback-level-preset]")],
  nbackModalityPresets: [...document.querySelectorAll("[data-nback-modality-preset]")],
  nbackModalityToggles: [...document.querySelectorAll("[data-nback-modality-toggle]")],
  nbackDurationPresets: [...document.querySelectorAll("[data-nback-duration-preset]")],
  nLevel: document.querySelector("#n-level"),
  nLevelValue: document.querySelector("#n-level-value"),
  sessionTimer: document.querySelector("#session-timer"),
  sessionTimerValue: document.querySelector("#session-timer-value"),
  trialCount: document.querySelector("#trial-count"),
  trialTime: document.querySelector("#trial-time"),
  trialTimeValue: document.querySelector("#trial-time-value"),
  sessionDuration: document.querySelector("#session-duration"),
  matchChance: document.querySelector("#match-chance"),
  matchChanceValue: document.querySelector("#match-chance-value"),
  interference: document.querySelector("#interference"),
  interferenceValue: document.querySelector("#interference-value"),
  feedbackMode: document.querySelector("#feedback-mode"),
  autoProgression: document.querySelector("#auto-progression"),
  advanceThreshold: document.querySelector("#advance-threshold"),
  advanceThresholdValue: document.querySelector("#advance-threshold-value"),
  advanceStreak: document.querySelector("#advance-streak"),
  advanceStreakValue: document.querySelector("#advance-streak-value"),
  dropThreshold: document.querySelector("#drop-threshold"),
  dropThresholdValue: document.querySelector("#drop-threshold-value"),
  dropStreak: document.querySelector("#drop-streak"),
  dropStreakValue: document.querySelector("#drop-streak-value"),
  start: document.querySelector("#start-session"),
  quit: document.querySelector("#quit-session"),
  quitDialog: document.querySelector("#quit-dialog"),
  cancelQuit: document.querySelector("#cancel-quit"),
  confirmQuit: document.querySelector("#confirm-quit"),
  sessionSummaryDialog: document.querySelector("#session-summary-dialog"),
  summaryTest: document.querySelector("#summary-test"),
  summaryTime: document.querySelector("#summary-time"),
  summaryCorrect: document.querySelector("#summary-correct"),
  summaryMisses: document.querySelector("#summary-misses"),
  summaryFalseAlarms: document.querySelector("#summary-false-alarms"),
  summarySpeed: document.querySelector("#summary-speed"),
  responseButtons: [...document.querySelectorAll("[data-response]")],
  stage: document.querySelector("#stage"),
  board: document.querySelector("#grid-board"),
  countdown: document.querySelector("#countdown"),
  audioCue: document.querySelector("#audio-cue"),
  state: document.querySelector("#session-state"),
  progress: document.querySelector("#session-progress"),
  hits: document.querySelector("#hits"),
  misses: document.querySelector("#misses"),
  falseAlarms: document.querySelector("#false-alarms"),
  dPrime: document.querySelector("#d-prime"),
  feedback: document.querySelector("#feedback-line"),
  output: document.querySelector("#session-output"),
  motTargetCount: document.querySelector("#mot-target-count"),
  motBlueDistractors: document.querySelector("#mot-blue-distractors"),
  motColoredDistractors: document.querySelector("#mot-colored-distractors"),
  motBallSpeed: document.querySelector("#mot-ball-speed"),
  motBallSpeedValue: document.querySelector("#mot-ball-speed-value"),
  motBallSize: document.querySelector("#mot-ball-size"),
  motBallSizeValue: document.querySelector("#mot-ball-size-value"),
  motTrialCount: document.querySelector("#mot-trial-count"),
  motTrackingDuration: document.querySelector("#mot-tracking-duration"),
  motTrackingDurationValue: document.querySelector("#mot-tracking-duration-value"),
  motHighlightDuration: document.querySelector("#mot-highlight-duration"),
  motHighlightDurationValue: document.querySelector("#mot-highlight-duration-value"),
  motAutoContinue: document.querySelector("#mot-auto-continue"),
  motStageFullscreen: document.querySelector("#mot-stage-fullscreen"),
  motBoxWidth: document.querySelector("#mot-box-width"),
  motBoxHeight: document.querySelector("#mot-box-height"),
  motBoxDepth: document.querySelector("#mot-box-depth"),
  motFov: document.querySelector("#mot-fov"),
  motGraphics: document.querySelector("#mot-graphics"),
  motBallOpacity: document.querySelector("#mot-ball-opacity"),
  motBallOpacityValue: document.querySelector("#mot-ball-opacity-value"),
  motDurationPresets: [...document.querySelectorAll("[data-mot-duration-preset]")],
  motSessionMinutes: document.querySelector("#mot-session-minutes"),
  motCameraRotation: document.querySelector("#mot-camera-rotation"),
  motCameraRotationSpeed: document.querySelector("#mot-camera-rotation-speed"),
  motCameraRotationSpeedValue: document.querySelector("#mot-camera-rotation-speed-value"),
  motCameraDistance: document.querySelector("#mot-camera-distance"),
  motCameraDistanceValue: document.querySelector("#mot-camera-distance-value"),
  motDivider: document.querySelector("#mot-divider"),
  motFeedbackMode: document.querySelector("#mot-feedback-mode"),
  motAutoProgression: document.querySelector("#mot-auto-progression"),
  motSpeedStepCorrect: document.querySelector("#mot-speed-step-correct"),
  motSpeedStepIncorrect: document.querySelector("#mot-speed-step-incorrect"),
  startMot: document.querySelector("#start-mot-session"),
  quitMot: document.querySelector("#quit-mot-session"),
  nextMotTrial: document.querySelector("#next-mot-trial"),
  motState: document.querySelector("#mot-session-state"),
  motProgress: document.querySelector("#mot-session-progress"),
  motCanvasWrap: document.querySelector("#mot-canvas-wrap"),
  motOverlay: document.querySelector("#mot-overlay"),
  motCorrect: document.querySelector("#mot-correct"),
  motMisses: document.querySelector("#mot-misses"),
  motFalseAlarms: document.querySelector("#mot-false-alarms"),
  motSpeedStat: document.querySelector("#mot-speed-stat"),
  motFeedback: document.querySelector("#mot-feedback-line"),
  motOutput: document.querySelector("#mot-session-output"),
  rrtProfile: document.querySelector("#rrt-profile"),
  rrtPremiseCount: document.querySelector("#rrt-premise-count"),
  rrtPremiseCountValue: document.querySelector("#rrt-premise-count-value"),
  rrtTrialCount: document.querySelector("#rrt-trial-count"),
  rrtTimerSeconds: document.querySelector("#rrt-timer-seconds"),
  rrtTimerSecondsValue: document.querySelector("#rrt-timer-seconds-value"),
  rrtTimerEnabled: document.querySelector("#rrt-timer-enabled"),
  rrtDurationPresets: [...document.querySelectorAll("[data-rrt-duration-preset]")],
  rrtSessionMinutes: document.querySelector("#rrt-session-minutes"),
  rrtObjectButtons: [...document.querySelectorAll("[data-rrt-object]")],
  rrtModeButtons: [...document.querySelectorAll("[data-rrt-mode]")],
  rrtAutoProgression: document.querySelector("#rrt-auto-progression"),
  rrtDailyTarget: document.querySelector("#rrt-daily-target"),
  rrtWeeklyTarget: document.querySelector("#rrt-weekly-target"),
  rrtVocabularyChoices: [...document.querySelectorAll("[name='rrt-vocabulary-choice']")],
  rrtNonsenseLength: document.querySelector("#rrt-nonsense-length"),
  rrtNonsenseLengthValue: document.querySelector("#rrt-nonsense-length-value"),
  rrtGarbageLength: document.querySelector("#rrt-garbage-length"),
  rrtGarbageLengthValue: document.querySelector("#rrt-garbage-length-value"),
  rrtUseNouns: document.querySelector("#rrt-use-nouns"),
  rrtUseAdjectives: document.querySelector("#rrt-use-adjectives"),
  rrtUseVoronoiEmoji: document.querySelector("#rrt-use-voronoi-emoji"),
  rrtVisualNoise: document.querySelector("#rrt-visual-noise"),
  rrtScrambleFactor: document.querySelector("#rrt-scramble-factor"),
  rrtConnectionBranching: document.querySelector("#rrt-connection-branching"),
  rrtSpoilerConclusion: document.querySelector("#rrt-spoiler-conclusion"),
  rrtEnableDistinction: document.querySelector("#rrt-enable-distinction"),
  rrtDistinctionPremises: document.querySelector("#rrt-distinction-premises"),
  rrtDistinctionTime: document.querySelector("#rrt-distinction-time"),
  rrtDistinctionPriority: document.querySelector("#rrt-distinction-priority"),
  rrtEnableLinear: document.querySelector("#rrt-enable-linear"),
  rrtLinearPremises: document.querySelector("#rrt-linear-premises"),
  rrtLinearTime: document.querySelector("#rrt-linear-time"),
  rrtLinearPriority: document.querySelector("#rrt-linear-priority"),
  rrtLinear180: document.querySelector("#rrt-linear-180"),
  rrtEnableSpace2d: document.querySelector("#rrt-enable-space2d"),
  rrtSpace2dPremises: document.querySelector("#rrt-space2d-premises"),
  rrtSpace2dTime: document.querySelector("#rrt-space2d-time"),
  rrtSpace2dPriority: document.querySelector("#rrt-space2d-priority"),
  rrtEnableSpace3d: document.querySelector("#rrt-enable-space3d"),
  rrtSpace3dPremises: document.querySelector("#rrt-space3d-premises"),
  rrtSpace3dTime: document.querySelector("#rrt-space3d-time"),
  rrtSpace3dPriority: document.querySelector("#rrt-space3d-priority"),
  startRrt: document.querySelector("#start-rrt-session"),
  quitRrt: document.querySelector("#quit-rrt-session"),
  rrtState: document.querySelector("#rrt-session-state"),
  rrtProgress: document.querySelector("#rrt-session-progress"),
  rrtModeLabel: document.querySelector("#rrt-mode-label"),
  rrtHeading: document.querySelector("#rrt-heading"),
  rrtPremises: document.querySelector("#rrt-premises"),
  rrtConclusion: document.querySelector("#rrt-conclusion"),
  rrtTrue: document.querySelector("#rrt-true"),
  rrtFalse: document.querySelector("#rrt-false"),
  rrtCorrect: document.querySelector("#rrt-correct"),
  rrtWrong: document.querySelector("#rrt-wrong"),
  rrtSessionTotal: document.querySelector("#rrt-session-total"),
  rrtPremiseStat: document.querySelector("#rrt-premise-stat"),
  rrtTimeLeft: document.querySelector("#rrt-time-left"),
  rrtTimerUnit: document.querySelector("#rrt-timer-unit"),
  rrtResultStrip: document.querySelector("#rrt-result-strip"),
  rrtFeedback: document.querySelector("#rrt-feedback-line"),
  rrtOutput: document.querySelector("#rrt-session-output"),
  rrtStageCard: document.querySelector(".rrt-stage-card"),
  cctDurationPresets: [...document.querySelectorAll("[data-cct-duration]")],
  cctCueModeButtons: [...document.querySelectorAll("[data-cct-cue-mode]")],
  cctStartIntervalPresets: [...document.querySelectorAll("[data-cct-start-preset]")],
  cctMinIntervalPresets: [...document.querySelectorAll("[data-cct-min-preset]")],
  cctDuration: document.querySelector("#cct-duration"),
  cctDurationValue: document.querySelector("#cct-duration-value"),
  cctStartInterval: document.querySelector("#cct-start-interval"),
  cctStartIntervalValue: document.querySelector("#cct-start-interval-value"),
  cctMinInterval: document.querySelector("#cct-min-interval"),
  cctMinIntervalValue: document.querySelector("#cct-min-interval-value"),
  cctAdaptive: document.querySelector("#cct-adaptive"),
  cctCorrectStep: document.querySelector("#cct-correct-step"),
  cctWrongStep: document.querySelector("#cct-wrong-step"),
  startCct: document.querySelector("#start-cct-session"),
  quitCct: document.querySelector("#quit-cct-session"),
  cctState: document.querySelector("#cct-session-state"),
  cctProgress: document.querySelector("#cct-session-progress"),
  cctDigit: document.querySelector("#cct-digit"),
  cctInstruction: document.querySelector("#cct-instruction"),
  cctAnswerInput: document.querySelector("#cct-answer-input"),
  cctSubmitAnswer: document.querySelector("#cct-submit-answer"),
  cctKeypadButtons: [...document.querySelectorAll("[data-cct-answer]")],
  cctResultStrip: document.querySelector("#cct-result-strip"),
  cctCorrect: document.querySelector("#cct-correct"),
  cctWrong: document.querySelector("#cct-wrong"),
  cctIntervalStat: document.querySelector("#cct-interval-stat"),
  cctTimeLeft: document.querySelector("#cct-time-left"),
  cctFeedback: document.querySelector("#cct-feedback-line"),
  cctOutput: document.querySelector("#cct-session-output"),
  cctStageCard: document.querySelector(".cct-stage-card"),
  ufovTrialCount: document.querySelector("#ufov-trial-count"),
  ufovDurationPresets: [...document.querySelectorAll("[data-ufov-duration-preset]")],
  ufovSessionMinutes: document.querySelector("#ufov-session-minutes"),
  ufovDuration: document.querySelector("#ufov-duration"),
  ufovDurationValue: document.querySelector("#ufov-duration-value"),
  ufovDistractors: document.querySelector("#ufov-distractors"),
  ufovAutoProgression: document.querySelector("#ufov-auto-progression"),
  ufovMinDuration: document.querySelector("#ufov-min-duration"),
  ufovAdvanceStreak: document.querySelector("#ufov-advance-streak"),
  ufovRegressStreak: document.querySelector("#ufov-regress-streak"),
  startUfov: document.querySelector("#start-ufov-session"),
  quitUfov: document.querySelector("#quit-ufov-session"),
  ufovState: document.querySelector("#ufov-session-state"),
  ufovProgress: document.querySelector("#ufov-session-progress"),
  ufovStageCard: document.querySelector(".ufov-stage-card"),
  ufovStage: document.querySelector("#ufov-stage"),
  ufovCenter: document.querySelector("#ufov-center"),
  ufovCenterChoices: document.querySelector("#ufov-center-choices"),
  ufovSectorGrid: document.querySelector("#ufov-sector-grid"),
  ufovCorrect: document.querySelector("#ufov-correct"),
  ufovWrong: document.querySelector("#ufov-wrong"),
  ufovDurationStat: document.querySelector("#ufov-duration-stat"),
  ufovAccuracy: document.querySelector("#ufov-accuracy"),
  ufovFeedback: document.querySelector("#ufov-feedback-line"),
  ufovOutput: document.querySelector("#ufov-session-output"),
  ictBlocks: document.querySelector("#ict-blocks"),
  ictTrialsPerBlock: document.querySelector("#ict-trials-per-block"),
  ictDurationPresets: [...document.querySelectorAll("[data-ict-duration-preset]")],
  ictSessionMinutes: document.querySelector("#ict-session-minutes"),
  ictStopProbability: document.querySelector("#ict-stop-probability"),
  ictStopProbabilityValue: document.querySelector("#ict-stop-probability-value"),
  ictCueType: document.querySelector("#ict-cue-type"),
  ictCalibrationTrials: document.querySelector("#ict-calibration-trials"),
  ictFixationMs: document.querySelector("#ict-fixation-ms"),
  ictSsd: document.querySelector("#ict-ssd"),
  ictSsdValue: document.querySelector("#ict-ssd-value"),
  ictSsdStep: document.querySelector("#ict-ssd-step"),
  ictStopSignalMode: document.querySelector("#ict-stop-signal-mode"),
  ictSoftDeadlineEnabled: document.querySelector("#ict-soft-deadline-enabled"),
  ictSoftDeadline: document.querySelector("#ict-soft-deadline"),
  startIct: document.querySelector("#start-ict-session"),
  quitIct: document.querySelector("#quit-ict-session"),
  ictState: document.querySelector("#ict-session-state"),
  ictProgress: document.querySelector("#ict-session-progress"),
  ictStageCard: document.querySelector(".ict-stage-card"),
  ictStage: document.querySelector("#ict-stage"),
  ictFixation: document.querySelector("#ict-fixation"),
  ictCue: document.querySelector("#ict-cue"),
  ictStopSignal: document.querySelector("#ict-stop-signal"),
  ictResponseButtons: [...document.querySelectorAll("[data-ict-response]")],
  ictGoCorrect: document.querySelector("#ict-go-correct"),
  ictStopCorrect: document.querySelector("#ict-stop-correct"),
  ictStopFail: document.querySelector("#ict-stop-fail"),
  ictSsdStat: document.querySelector("#ict-ssd-stat"),
  ictFeedback: document.querySelector("#ict-feedback-line"),
  ictOutput: document.querySelector("#ict-session-output")
};

const session = {
  running: false,
  timers: [],
  config: null,
  trials: [],
  results: [],
  trialIndex: 0,
  trialStartedAt: 0,
  startedAt: 0,
  countingDown: false,
  responses: {},
  reactionTimesMs: {},
  winStreak: 0,
  loseStreak: 0
};

const mot = {
  running: false,
  phase: "idle",
  timers: [],
  config: null,
  balls: [],
  selectedIds: new Set(),
  selectionStartedAt: 0,
  selectionReactionTimesMs: [],
  results: [],
  trialIndex: 0,
  startedAt: 0,
  scene: null,
  camera: null,
  renderer: null,
  raycaster: null,
  pointer: null,
  group: null,
  box: null,
  divider: null,
  animationFrame: null,
  lastFrameAt: 0
};

const rrt = {
  running: false,
  timers: [],
  config: null,
  trial: null,
  results: [],
  trialIndex: 0,
  trialStartedAt: 0,
  startedAt: 0,
  timeLeft: 0
};

const cct = {
  running: false,
  timers: [],
  config: null,
  results: [],
  currentDigit: null,
  previousDigit: null,
  currentIntervalMs: 5000,
  digitStartedAt: 0,
  startedAt: 0,
  endsAt: 0,
  answeredCurrent: true,
  digitsShown: 0
};

const ufov = {
  running: false,
  timers: [],
  config: null,
  trial: null,
  results: [],
  trialIndex: 0,
  trialStartedAt: 0,
  startedAt: 0,
  selectedCenter: null,
  selectedSector: null,
  acceptingAnswers: false
};

const ict = {
  running: false,
  timers: [],
  config: null,
  trials: [],
  results: [],
  trialIndex: 0,
  currentTrial: null,
  currentSsdMs: 250,
  startedAt: 0,
  trialStartedAt: 0,
  acceptingResponse: false,
  stopSignalShown: false
};

let selectedStatsExercise = "nback";
let selectedStatsTimeframe = "daily";
let selectedNBackStatsLevel = "all";
let selectedNBackStatsMode = "all";
let routineDraft = createEmptyRoutine();
let activeRoutineRun = null;
const adhdAssessment = { index: 0, answers: [], context: [] };
let selectedProfileTimeframe = "daily";
let selectedProfileExercise = "nback";
let selectedProfileView = "profile";
// Which "My brain" sub-view the profile page shows on web: the overview
// (identity, activity, training balance) or the training record ("progress").
// The third sub-view, Measure, is the assessment page itself.
let brainView = "overview";
let selectedLeaderboardTimeframe = "all";
let socialFriendData = { friends: [], incoming: [], outgoing: [] };
let socialFriendStatus = "";
let socialFriendStatusState = "";
let socialIncomingRequestCount = 0;
let profileEditorOpen = false;
let exerciseTransitionTimer = null;
const brainScoreAnimationCooldownMs = 5 * 60 * 1000;

installMobileInteractionGuards();
renderBoard();
syncSettingLabels();
updateTrialCountFromSessionTimer();
syncMotSettingLabels();
syncRrtSettingLabels();
syncCctSettingLabels();
syncUfovSettingLabels();
syncIctSettingLabels();
applyRrtStackDefaults();
updateFeedbackVisibility();
updateResponseButtons();
resetOutput();
resetMotOutput();
resetRrtOutput();
resetCctOutput();
resetUfovOutput();
resetIctOutput();
renderRoutineList();
elements.appShell?.classList.add(cogniUiMode === "pro" ? "pro-mode" : "play-mode");
document.documentElement.classList.add(cogniUiMode === "pro" ? "mode-pro" : "mode-play");
renderHomePage();
renderTopStatus();
if (cogniUiMode === "pro") {
  document.querySelector("#cat-share")?.removeAttribute("hidden");
  document.querySelector("#cat-discord")?.removeAttribute("hidden");
}
renderProfileOnboarding();
syncSocialProfileQuietly();
installNativeNavigationBridge();
// Sign-in is required up front on mobile (native): show the Apple/Google wall
// immediately so nothing flashes underneath. On web the app is browsable — show
// the marketing landing and only ask for sign-in when the user starts something.
// Native shows the sign-in wall up front. On the web the inline head script has
// already picked landing-vs-app for first paint; initAuth() finalizes it once
// the session is known (which also drives boot-time URL routing).
if (cogniUiMode === "play") {
  showSignInFirst();
} else if (cogniUiMode === "pro") {
  // Pre-paint the wall for a likely-signed-out web visitor so the app never
  // flashes behind it; initAuth() hides it the moment a real session resolves.
  let likelySignedIn = false;
  try { likelySignedIn = !!localStorage.getItem("cogni.supabaseAuth.v1"); } catch { /* private mode */ }
  if (!likelySignedIn) showLanding();
}
// Deferred so the auth/sign-in module-level bindings below are initialized.
window.setTimeout(initAuth, 0);
window.addEventListener("load", () => window.requestAnimationFrame(updateSegmentedControls));
window.addEventListener("resize", () => window.requestAnimationFrame(updateSegmentedControls));

[
  elements.nLevel,
  elements.matchChance,
  elements.interference,
  elements.advanceThreshold,
  elements.advanceStreak,
  elements.dropThreshold,
  elements.dropStreak
].forEach((input) => input.addEventListener("input", syncSettingLabels));
elements.sessionTimer.addEventListener("input", updateTrialCountFromSessionTimer);
elements.trialTime.addEventListener("input", updateTrialCountFromSessionTimer);
elements.trialCount.addEventListener("input", updateSessionTimerFromTrialCount);
[
  elements.rrtPremiseCount,
  elements.rrtTimerSeconds,
  elements.rrtNonsenseLength,
  elements.rrtGarbageLength
].forEach((input) => input.addEventListener("input", syncRrtSettingLabels));
elements.rrtTimerEnabled.addEventListener("change", syncRrtSettingLabels);
[
  ...elements.rrtVocabularyChoices,
  elements.rrtUseVoronoiEmoji,
  elements.rrtEnableDistinction,
  elements.rrtEnableLinear,
  elements.rrtEnableSpace2d,
  elements.rrtEnableSpace3d
].forEach((input) => input.addEventListener("change", () => {
  ensureRrtHasActiveObject();
  ensureRrtHasActiveMode();
  syncRrtSettingLabels();
}));
elements.rrtObjectButtons.forEach((button) => {
  if (button.disabled) return;
  button.addEventListener("click", () => setRrtObject(button.dataset.rrtObject));
});
elements.rrtModeButtons.forEach((button) => {
  button.addEventListener("click", () => toggleRrtModeOption(button.dataset.rrtMode));
});
elements.rrtDurationPresets.forEach((button) => {
  button.addEventListener("click", () => {
    elements.rrtSessionMinutes.value = button.dataset.rrtDurationPreset;
    updateRrtTrialCountFromSessionTime();
  });
});
elements.rrtSessionMinutes.addEventListener("input", updateRrtTrialCountFromSessionTime);
[
  elements.cctDuration,
  elements.cctStartInterval,
  elements.cctMinInterval
].forEach((input) => input.addEventListener("input", syncCctSettingLabels));
[
  elements.ufovDuration,
  elements.ufovTrialCount,
  elements.ufovDistractors,
  elements.ufovMinDuration,
  elements.ufovAdvanceStreak,
  elements.ufovRegressStreak
].forEach((input) => input.addEventListener("input", syncUfovSettingLabels));
[
  elements.ictBlocks,
  elements.ictTrialsPerBlock,
  elements.ictStopProbability,
  elements.ictCalibrationTrials,
  elements.ictFixationMs,
  elements.ictSsd,
  elements.ictSsdStep,
  elements.ictSoftDeadline
].forEach((input) => input.addEventListener("input", syncIctSettingLabels));
elements.cctDurationPresets.forEach((button) => {
  button.addEventListener("click", () => {
    elements.cctDuration.value = button.dataset.cctDuration;
    syncCctSettingLabels();
  });
});
elements.cctCueModeButtons.forEach((button) => {
  button.addEventListener("click", () => {
    elements.cctCueModeButtons.forEach((item) => item.classList.toggle("active", item === button));
    syncCctSettingLabels();
  });
});
elements.motDurationPresets.forEach((button) => {
  button.addEventListener("click", () => {
    elements.motSessionMinutes.value = button.dataset.motDurationPreset;
    updateMotTrialCountFromSessionTime();
  });
});
elements.motSessionMinutes.addEventListener("input", updateMotTrialCountFromSessionTime);
elements.ufovDurationPresets.forEach((button) => {
  button.addEventListener("click", () => {
    elements.ufovSessionMinutes.value = button.dataset.ufovDurationPreset;
    updateUfovTrialCountFromSessionTime();
  });
});
elements.ufovSessionMinutes.addEventListener("input", updateUfovTrialCountFromSessionTime);
elements.ictDurationPresets.forEach((button) => {
  button.addEventListener("click", () => {
    elements.ictSessionMinutes.value = button.dataset.ictDurationPreset;
    updateIctTrialCountFromSessionTime();
  });
});
elements.ictSessionMinutes.addEventListener("input", updateIctTrialCountFromSessionTime);
elements.cctStartIntervalPresets.forEach((button) => {
  button.addEventListener("click", () => {
    elements.cctStartInterval.value = button.dataset.cctStartPreset;
    syncCctSettingLabels();
  });
});
elements.cctMinIntervalPresets.forEach((button) => {
  button.addEventListener("click", () => {
    elements.cctMinInterval.value = button.dataset.cctMinPreset;
    syncCctSettingLabels();
  });
});
[
  elements.motBallSpeed,
  elements.motBallSize,
  elements.motTrackingDuration,
  elements.motHighlightDuration,
  elements.motBallOpacity,
  elements.motCameraRotationSpeed,
  elements.motCameraDistance
].forEach((input) => input.addEventListener("input", syncMotSettingLabels));
elements.feedbackMode.addEventListener("change", updateFeedbackVisibility);
elements.modalityInputs.forEach((input) => input.addEventListener("change", () => {
  syncNBackPresetButtons();
  updateResponseButtons();
}));
elements.nbackLevelPresets.forEach((button) => {
  button.addEventListener("click", () => {
    elements.nLevel.value = button.dataset.nbackLevelPreset;
    syncSettingLabels();
  });
});
elements.nbackModalityPresets.forEach((button) => {
  button.addEventListener("click", () => {
    applyNBackModalityPreset(button.dataset.nbackModalityPreset);
  });
});
elements.nbackModalityToggles.forEach((button) => {
  button.addEventListener("click", () => {
    toggleNBackModality(button.dataset.nbackModalityToggle);
  });
});
elements.nbackDurationPresets.forEach((button) => {
  button.addEventListener("click", () => {
    nbackNoLimit = false;
    document.querySelector("[data-nback-no-limit]")?.classList.remove("active");
    elements.sessionTimer.value = button.dataset.nbackDurationPreset;
    updateTrialCountFromSessionTimer();
  });
});
// "No limit": the session runs until the user quits (more trials are generated on
// the fly). Quitting still shows the results summary with coins earned.
document.querySelector("[data-nback-no-limit]")?.addEventListener("click", (event) => {
  nbackNoLimit = true;
  event.currentTarget.classList.add("active");
  elements.nbackDurationPresets.forEach((b) => b.classList.remove("active"));
});

// Easy / Medium / Hard presets: one tap sets the whole config. The manual controls
// still live under Advanced for anyone who wants to fine-tune.
const nbackDifficultyPresets = {
  easy: { n: 1, modalities: ["position"], minutes: 5, feedback: "show", interference: 0,
          text: "1-back, one cue, feedback on. A gentle warm-up." },
  medium: { n: 2, modalities: ["position", "audio"], minutes: 10, feedback: "show", interference: 20,
            text: "2-back, position + sound. The standard challenge." },
  hard: { n: 3, modalities: ["position", "audio", "color"], minutes: 10, feedback: "hide", interference: 40,
          text: "3-back, three cues, no feedback. Serious cognitive load." }
};

function applyNBackDifficulty(level) {
  const preset = nbackDifficultyPresets[level];
  if (!preset) return;
  nbackNoLimit = false;
  document.querySelector("[data-nback-no-limit]")?.classList.remove("active");
  elements.nLevel.value = preset.n;
  elements.modalityInputs.forEach((input) => {
    input.checked = preset.modalities.includes(input.dataset.modality);
  });
  elements.sessionTimer.value = preset.minutes;
  if (elements.feedbackMode) elements.feedbackMode.value = preset.feedback;
  if (elements.interference) elements.interference.value = preset.interference;
  updateTrialCountFromSessionTimer();
  syncNBackPresetButtons();
  syncSettingLabels();
  updateFeedbackVisibility();
  document.querySelectorAll("[data-nback-difficulty]").forEach((button) => {
    button.classList.toggle("active", button.dataset.nbackDifficulty === level);
  });
  const explainer = document.querySelector("#nback-difficulty-explainer");
  if (explainer) explainer.textContent = preset.text;
}
document.querySelectorAll("[data-nback-difficulty]").forEach((button) => {
  button.addEventListener("click", () => applyNBackDifficulty(button.dataset.nbackDifficulty));
});

// RRT difficulty presets. Nonsense/garbage words are harder (no semantic scaffolding),
// spatial modes and more premises push it up, a tighter timer too.
const rrtDifficultyPresets = {
  easy: { object: "emoji", modes: ["distinction"], premises: 2, timerSeconds: 45,
          text: "Emojis, distinction only, generous timer. A gentle intro." },
  medium: { object: "meaningful", modes: ["distinction", "linear"], premises: 2, timerSeconds: 30,
            text: "Real words, distinction + linear. The standard challenge." },
  hard: { object: "garbage", modes: ["distinction", "linear", "space2d"], premises: 3, timerSeconds: 20,
          text: "Nonsense words, spatial modes, tight timer. Serious load." }
};

function applyRrtDifficulty(level) {
  const preset = rrtDifficultyPresets[level];
  if (!preset) return;
  ["garbage", "meaningful", "emoji"].forEach((vocab) => setRrtVocabularyEnabled(vocab, preset.object === vocab));
  ensureRrtHasActiveObject();
  ["distinction", "linear", "space2d", "space3d"].forEach((mode) => setRrtMode(mode, preset.modes.includes(mode)));
  ensureRrtHasActiveMode();
  elements.rrtPremiseCount.value = preset.premises;
  elements.rrtTimerEnabled.checked = true;
  elements.rrtTimerSeconds.value = preset.timerSeconds;
  syncRrtSettingLabels();
  document.querySelectorAll("[data-rrt-difficulty]").forEach((button) => {
    button.classList.toggle("active", button.dataset.rrtDifficulty === level);
  });
  const explainer = document.querySelector("#rrt-difficulty-explainer");
  if (explainer) explainer.textContent = preset.text;
}
document.querySelectorAll("[data-rrt-difficulty]").forEach((button) => {
  button.addEventListener("click", () => applyRrtDifficulty(button.dataset.rrtDifficulty));
});

// ICT difficulty presets. Rarer stop signals are harder (stronger prepotent response
// to inhibit), more trials per block and conflicting cues push it up.
const ictDifficultyPresets = {
  easy: { trials: 24, stopProb: 30, cue: "arrows",
          text: "24 trials, frequent stops, arrow cues. Easier to inhibit." },
  medium: { trials: 36, stopProb: 25, cue: "arrows",
            text: "36 trials, a standard stop rate. The standard challenge." },
  hard: { trials: 48, stopProb: 15, cue: "food",
          text: "48 trials, rare stops, conflicting cues. Serious load." }
};

function applyIctDifficulty(level) {
  const preset = ictDifficultyPresets[level];
  if (!preset) return;
  elements.ictTrialsPerBlock.value = preset.trials;
  elements.ictStopProbability.value = preset.stopProb;
  elements.ictCueType.value = preset.cue;
  // Fire input/change so the value labels and any dependent state refresh.
  elements.ictTrialsPerBlock.dispatchEvent(new Event("input", { bubbles: true }));
  elements.ictStopProbability.dispatchEvent(new Event("input", { bubbles: true }));
  elements.ictCueType.dispatchEvent(new Event("change", { bubbles: true }));
  document.querySelectorAll("[data-ict-difficulty]").forEach((button) => {
    button.classList.toggle("active", button.dataset.ictDifficulty === level);
  });
  const explainer = document.querySelector("#ict-difficulty-explainer");
  if (explainer) explainer.textContent = preset.text;
}
document.querySelectorAll("[data-ict-difficulty]").forEach((button) => {
  button.addEventListener("click", () => applyIctDifficulty(button.dataset.ictDifficulty));
});

// Shared helper: set an input's value and fire input+change so labels/state refresh.
function setInputValue(el, value) {
  if (!el) return;
  el.value = value;
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

function wireDifficultyGroup(attr, presets, explainerId, apply) {
  document.querySelectorAll(`[data-${attr}]`).forEach((button) => {
    button.addEventListener("click", () => {
      const level = button.dataset[attr.replace(/-([a-z])/g, (_, c) => c.toUpperCase())];
      const preset = presets[level];
      if (!preset) return;
      apply(preset);
      document.querySelectorAll(`[data-${attr}]`).forEach((b) => b.classList.toggle("active", b === button));
      const explainer = document.querySelector(`#${explainerId}`);
      if (explainer) explainer.textContent = preset.text;
    });
  });
}

// CCT: faster interval = harder.
wireDifficultyGroup("cct-difficulty", {
  easy: { start: 3, min: 2, text: "Slower pace (3s → 2s). A gentle warm-up." },
  medium: { start: 2.5, min: 1, text: "Standard pace (2.5s → 1s). The standard challenge." },
  hard: { start: 1.5, min: 0.5, text: "Fast pace (1.5s → 0.5s). Serious load." }
}, "cct-difficulty-explainer", (p) => {
  setInputValue(elements.cctStartInterval, p.start);
  setInputValue(elements.cctMinInterval, p.min);
});

// UFOV: shorter flash + more distractors = harder.
wireDifficultyGroup("ufov-difficulty", {
  easy: { duration: 1100, distractors: 8, text: "Longer flash (1100ms), few distractors. A gentle intro." },
  medium: { duration: 900, distractors: 20, text: "Standard flash (900ms), 20 distractors. The standard challenge." },
  hard: { duration: 500, distractors: 40, text: "Brief flash (500ms), heavy clutter. Serious load." }
}, "ufov-difficulty-explainer", (p) => {
  setInputValue(document.querySelector("#ufov-duration"), p.duration);
  setInputValue(elements.ufovDistractors, p.distractors);
});

// MOT: more targets + clutter + speed = harder.
wireDifficultyGroup("mot-difficulty", {
  easy: { targets: 3, blue: 3, colored: 0, speed: 0.18, text: "3 targets, few distractors, slow. A gentle intro." },
  medium: { targets: 4, blue: 4, colored: 0, speed: 0.25, text: "4 targets, standard clutter and speed. The standard challenge." },
  hard: { targets: 6, blue: 6, colored: 2, speed: 0.45, text: "6 targets, heavy clutter, fast. Serious load." }
}, "mot-difficulty-explainer", (p) => {
  setInputValue(elements.motTargetCount, p.targets);
  setInputValue(document.querySelector("#mot-blue-distractors"), p.blue);
  setInputValue(document.querySelector("#mot-colored-distractors"), p.colored);
  setInputValue(elements.motBallSpeed, p.speed);
});
// The per-card "Open" buttons are gone (the whole card opens the exercise via
// data-open-exercise); these guarded binds remain only for any that survive.
elements.openNback?.addEventListener("click", openNBackSettings);
elements.openMot?.addEventListener("click", openMotSettings);
elements.openRrt?.addEventListener("click", openRrtSettings);
elements.openCct?.addEventListener("click", openCctSettings);
elements.openUfov?.addEventListener("click", openUfovSettings);
elements.openIct?.addEventListener("click", openIctSettings);
document.querySelector("#mini-ex-back")?.addEventListener("click", closeMiniExercise);
// The native app gets the browse-by-domain hub; the web keeps its original
// flat list. Only one is ever wired, so the other's markup stays inert.
function initExerciseHub() {
  if (cogniUiMode === "play") { initTrainHub(); return; }
  elements.exerciseCards.forEach((card) => {
    card.addEventListener("click", (event) => {
      if (event.target.closest("button")) return;
      openExerciseById(card.dataset.openExercise);
    });
    card.addEventListener("keydown", (event) => {
      if (!["Enter", " "].includes(event.key)) return;
      event.preventDefault();
      openExerciseById(card.dataset.openExercise);
    });
  });
  document.querySelectorAll("[data-open-mini]").forEach((card) => {
    const open = () => openMiniExercise(card.dataset.openMini);
    card.addEventListener("click", (event) => {
      if (event.target.closest("button") && !event.target.closest("[data-open-mini] button")) return;
      open();
    });
    card.addEventListener("keydown", (event) => {
      if (!["Enter", " "].includes(event.key)) return;
      event.preventDefault();
      open();
    });
  });
  initExerciseTagFilter();
}
initExerciseHub();
elements.tabExercises.addEventListener("click", showExerciseHub);
elements.tabStatistics?.addEventListener("click", showStatistics);
elements.friendsPage?.addEventListener("click", handleFriendsPageClick);
elements.friendsPage?.addEventListener("keydown", handleFriendsPageKeydown);
elements.topNotificationButton?.addEventListener("click", handleTopActionClick);
// Settings is reachable from Home's top-right gear, not just the Profile page.
document.querySelector("#top-settings-button")?.addEventListener("click", openSettingsDrawer);
// Home renders its own action row, so both live buttons delegate from the page.
elements.homePage?.addEventListener("click", (event) => {
  if (event.target.closest("#home-settings-button")) { openSettingsDrawer(); return; }
  if (event.target.closest("[data-home-social]")) { showToast("Friends are coming soon."); return; }
  // Recommendation cards reuse the hub's markup, so they need its opener too —
  // the hub's own delegation only covers the exercise page.
  const card = event.target.closest(".train-card");
  if (card) openTrainCard(card);
});
elements.homePage?.addEventListener("keydown", (event) => {
  if (!["Enter", " "].includes(event.key)) return;
  const card = event.target.closest(".train-card");
  if (!card) return;
  event.preventDefault();
  openTrainCard(card);
});
document.querySelector("#close-settings-drawer")?.addEventListener("click", () => document.querySelector("#settings-drawer")?.close());
document.querySelector("#settings-drawer")?.addEventListener("click", (event) => {
  if (event.target === event.currentTarget) event.currentTarget.close();
});
elements.startAdhdAssessment?.addEventListener("click", startAdhdAssessment);
elements.restartAdhdAssessment?.addEventListener("click", startAdhdAssessment);
elements.backAdhdQuestion?.addEventListener("click", goBackAdhdQuestion);
elements.catOpenHistory?.addEventListener("click", () => {
  renderCatHistory();
  showCatSection("history");
});
elements.catHistoryBack?.addEventListener("click", () => showAssessmentList());
elements.catResultBack?.addEventListener("click", showAssessmentList);
document.querySelector("[data-cat-upgrade]")?.addEventListener("click", openPricingModal);
// Advanced settings open and close with a height tween instead of a jump: the
// <details> keeps its open state until the fold has finished moving.
function toggleAdvancedSettings(details) {
  const summary = details.querySelector(":scope > summary");
  if (!summary || details.dataset.animating === "1") return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || typeof details.animate !== "function") {
    details.open = !details.open;
    return;
  }
  const from = details.getBoundingClientRect().height;
  const finish = () => {
    details.style.height = "";
    details.style.overflow = "";
    details.classList.remove("is-closing");
    delete details.dataset.animating;
  };
  details.dataset.animating = "1";
  details.style.overflow = "hidden";
  if (!details.open) {
    details.open = true;
    const to = details.getBoundingClientRect().height;
    const anim = details.animate([{ height: `${from}px` }, { height: `${to}px` }], { duration: 260, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)" });
    anim.onfinish = finish;
    anim.oncancel = finish;
  } else {
    details.classList.add("is-closing");
    const to = summary.getBoundingClientRect().height;
    const anim = details.animate([{ height: `${from}px` }, { height: `${to}px` }], { duration: 220, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)" });
    anim.onfinish = () => { details.open = false; finish(); };
    anim.oncancel = () => { details.open = false; finish(); };
  }
}
// Any upgrade CTA rendered into a paywalled page opens the pricing modal.
document.addEventListener("click", (event) => {
  // Advanced exercise settings come with any paid plan: block the <details> from
  // opening and send free-tier users to the pricing modal instead.
  const advancedSummary = event.target.closest(".advanced-settings > summary");
  if (advancedSummary && !hasPaidPlan()) {
    event.preventDefault();
    openPricingModal();
    return;
  }
  if (advancedSummary) {
    event.preventDefault();
    toggleAdvancedSettings(advancedSummary.parentElement);
    return;
  }
  if (event.target.closest("[data-open-pricing]")) openPricingModal();
  else if (event.target.closest("[data-open-iq]")) {
    showAssessments();
  }
});
// Reflect the entitlement on <html> so CSS can lock plan-gated affordances.
document.documentElement.classList.toggle("is-free", !hasPaidPlan());

// The coin-earning promise, shown on whatever screen follows tapping an
// exercise. One source of truth so the difficulty menus and the mini games can
// never quote a reward the session won't pay. Empty on the web — play mode only.
function coinRewardBannerHtml(text, extraClass = "") {
  if (cogniUiMode !== "play" || !text) return "";
  const cls = extraClass ? `difficulty-reward ${extraClass}` : "difficulty-reward";
  return `<p class="${cls}"><img src="assets/cogni-coin-23.png" alt="" aria-hidden="true"><span>${text}</span></p>`;
}
// Timed protocols quote both anchors, since the payout follows the session
// length the user picks rather than a flat per-exercise figure.
function classicCoinBannerText() {
  return `Earn <strong>${sessionCoinReward(5)} coins</strong> for a 5-minute session, <strong>${sessionCoinReward(10)}</strong> for 10 — finish it to bank them.`;
}
function miniCoinBannerText(id) {
  const entry = catalogEntry(id);
  const coins = entry ? entry.coins : sessionCoinReward(2);
  // Exercises that pay nothing promise nothing — the banner is dropped.
  if (!coins) return "";
  return `Finish this session to earn <strong>${coins} coins</strong>.`;
}

// Classic exercises: the banner sits at the foot of the difficulty menu.
// Injected once at boot so every workbench stays in sync.
document.querySelectorAll(".difficulty-group").forEach((group) => {
  if (group.querySelector(".difficulty-reward")) return;
  group.insertAdjacentHTML("beforeend", coinRewardBannerHtml(classicCoinBannerText()));
});

// --- Pricing modal ---------------------------------------------------------
function openPricingModal() {
  // Web sells one thing: the Cogni Measurement report. Exercises stay free, so
  // this is only reachable from the locked report, never from the training side.
  wirePricingModal();
  renderPaywallProof();
  renderPaywallTimeline();
  renderPaywallFeatures();
  if (cogniUiMode === "pro") {
    const dialog = document.querySelector("#pricing-dialog");
    const h2 = dialog?.querySelector("h2");
    const sub = dialog?.querySelector(".paywall-sub");
    const title = dialog?.querySelector(".paywall-includes-title");
    const cta = dialog?.querySelector("#pricing-upgrade");
    if (h2) h2.textContent = "Cogni Pro";
    if (sub) sub.textContent = "Training and the measurement stay free. Pro unlocks:";
    if (title) title.textContent = "What Pro includes";
    if (cta && !cta.disabled) cta.textContent = "Get Cogni Pro";
  }
  if (cogniUiMode === "play") loadApplePaywallPrices();
  renderPaywallCta();
  wirePaywallPlans();
  wireAccessCodeField();
  syncAccessCodeField();
  const dialog = document.querySelector("#pricing-dialog");
  if (dialog && typeof dialog.showModal === "function" && !dialog.open) dialog.showModal();
}

// True when the person asked for less motion (OS setting or the in-app switch).
function uiReduceMotion() {
  return document.documentElement.classList.contains("reduce-motion")
    || !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

// Blur a whole page and lay an upgrade card over it for free-tier users, reusing
// the same treatment as the IQ result. Call at the end of a page's render(); it is
// a no-op for anyone on a paid plan (these are Basic-level data pages).
function applyPagePaywall(page, { title, body } = {}) {
  if (!page || webPlanUnlocked()) return;
  const inner = page.innerHTML;
  page.classList.add("page-locked");
  page.innerHTML = `
    <div class="page-locked-content" aria-hidden="true" inert>${inner}</div>
    <div class="page-paywall">
      <div class="page-paywall-card">
        <div class="page-paywall-lock" aria-hidden="true">🔒</div>
        <h2>${escapeHtml(title || "Cogni Pro")}</h2>
        <p>${escapeHtml(body || "Your stats and history are saved and shown with Cogni Pro.")}</p>
        <button class="page-paywall-btn" type="button" data-open-pricing>Get Cogni Pro</button>
      </div>
    </div>`;
}
// The access-code field inside the pricing modal. A full reload after a change
// is deliberate: entitlement is read in a dozen render paths, and re-running
// only the ones I remembered is how you end up with half an unlocked page.
function wireAccessCodeField() {
  const field = document.querySelector("#pricing-code");
  const input = document.querySelector("#pricing-code-input");
  const apply = document.querySelector("#pricing-code-apply");
  const note = document.querySelector("#pricing-code-note");
  if (!field || !input || !apply || field.dataset.wired === "1") return;
  field.dataset.wired = "1";
  // On the web the field sits behind "Have a code?" in the footer row.
  document.querySelector("#pricing-code-toggle")?.addEventListener("click", () => {
    const open = field.classList.toggle("is-open");
    if (open && !input.hidden) input.focus();
  });

  const submit = () => {
    if (accessCodeActive()) { clearAccessCode(); window.location.reload(); return; }
    if (applyAccessCode(input.value)) { window.location.reload(); return; }
    if (note) note.textContent = "That code isn't recognised.";
    input.focus();
    input.select();
  };
  apply.addEventListener("click", submit);
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") { event.preventDefault(); submit(); }
  });
}

function syncAccessCodeField() {
  const field = document.querySelector("#pricing-code");
  const toggle = document.querySelector("#pricing-code-toggle");
  const input = document.querySelector("#pricing-code-input");
  const apply = document.querySelector("#pricing-code-apply");
  const note = document.querySelector("#pricing-code-note");
  const active = accessCodeActive();
  if (field) field.classList.toggle("is-active", active);
  if (toggle) toggle.textContent = active ? "Access code active" : "Have a code?";
  if (input) { input.hidden = active; input.value = ""; }
  if (apply) apply.textContent = active ? "Remove code" : "Apply";
  if (note) note.textContent = active ? "An access code is active — paid features are unlocked." : "";
}

function closePricingModal() {
  document.querySelector("#pricing-dialog")?.close();
  returnFromPaywall();
}

// The paywall raised by opening You on the free tier came from somewhere;
// dismissing it should go back there rather than leaving the user on the
// locked page behind it.
function returnFromPaywall() {
  const target = paywallReturnTab;
  paywallReturnTab = null;
  if (!target) return;
  const back = { home: showHome, coach: showAssessments, exercises: showExerciseHub,
                 assessments: showAssessments, screentime: showScreenTime };
  // "statistics" is the locked page that raised this, so returning there would
  // just reopen the paywall — fall back to Home.
  (back[target] ?? showAssessments)();
}

let pricingModalWired = false;
// --- Apple In-App Purchase -------------------------------------------------
// Apple requires IAP for anything that unlocks features in the app, so the
// native build cannot use the Stripe flow the web uses. The plugin returns
// localized prices (a US user must see dollars, not euros) and a signed
// transaction, which apple-verify re-checks with Apple before granting a tier.
function purchasesNativePlugin() {
  return window.Capacitor?.Plugins?.Purchases ?? null;
}

let applePaywallProducts = null;

// Fill the plan cards from StoreKit rather than the hardcoded euro markup, and
// switch the trial copy on only if the product really carries an intro offer.
async function loadApplePaywallPrices() {
  const plugin = purchasesNativePlugin();
  if (!plugin) return;
  let result;
  try {
    result = await plugin.getProducts();
  } catch {
    return; // leave the fallback markup in place
  }
  if (!result?.available || !Array.isArray(result.products) || !result.products.length) {
    // Nothing came back: products missing from App Store Connect, the Paid Apps
    // agreement unsigned, or a bundle-id mismatch. Leave the fallback markup up
    // but record why, so the purchase error can be specific.
    applePaywallProducts = [];
    console.warn("[iap] StoreKit returned no products", result?.error ?? "(no error given)");
    return;
  }
  applePaywallProducts = result.products;

  const byId = new Map(result.products.map((p) => [p.id, p]));
  const perWeek = (product) => {
    if (!product || !product.price) return null;
    const weeks = product.periodUnit === "year" ? 52
      : product.periodUnit === "month" ? 4.345
      : product.periodUnit === "week" ? 1
      : null;
    if (!weeks) return null;
    return product.price / (weeks * (product.periodValue || 1));
  };
  const money = (amount, product) => {
    try {
      return new Intl.NumberFormat(undefined, { style: "currency", currency: product.currencyCode })
        .format(amount);
    } catch {
      return `${amount.toFixed(2)}`;
    }
  };

  document.querySelectorAll("[data-apple-product]").forEach((card) => {
    const product = byId.get(card.dataset.appleProduct);
    if (!product) return;
    const unit = product.periodUnit === "year" ? "/year"
      : product.periodUnit === "month" ? "/month"
      : product.periodUnit === "week" ? "/week" : "";
    const price = card.querySelector(".paywall-plan-price");
    if (price) price.innerHTML = `<b>${escapeHtml(product.displayPrice)}</b><i>${unit}</i>`;
    const sub = card.querySelector(".paywall-plan-sub");
    if (sub) {
      const weekly = perWeek(product);
      sub.textContent = product.periodUnit === "week"
        ? `${product.displayPrice} billed weekly`
        : weekly ? `${money(weekly, product)}/week` : "";
    }
  });

  // "Save X%" has to come from the real prices, not a fixed number.
  const yearly = byId.get("com.spidey.cogni.pro.yearly");
  const weekly = byId.get("com.spidey.cogni.pro.weekly");
  // The visible badge on native is the flag on the yearly card; #pricing-save
  // belongs to the web billing toggle, which is hidden here.
  const badge = document.querySelector('[data-apple-product="com.spidey.cogni.pro.yearly"] .paywall-plan-flag');
  if (badge && yearly && weekly) {
    const yearlyPerWeek = perWeek(yearly);
    const weeklyPerWeek = perWeek(weekly);
    if (yearlyPerWeek && weeklyPerWeek && weeklyPerWeek > 0) {
      const save = Math.round((1 - yearlyPerWeek / weeklyPerWeek) * 100);
      badge.textContent = save > 0 ? `SAVE ${save}%` : "";
      badge.hidden = save <= 0;
    }
  }

  // Only promise a free trial when a product actually carries one.
  const trial = result.products.find((p) => p.introIsFreeTrial && p.introPeriodValue);
  if (trial) {
    const unit = trial.introPeriodUnit === "day" ? "day"
      : trial.introPeriodUnit === "week" ? "week"
      : trial.introPeriodUnit === "month" ? "month" : "day";
    const n = trial.introPeriodValue;
    const button = document.querySelector("#pricing-upgrade");
    const renew = document.querySelector(".paywall-renew");
    if (button) button.textContent = "Try for free";
    if (renew) renew.textContent = `${n} ${unit}${n === 1 ? "" : "s"} free, then ${trial.displayPrice} · Cancel anytime`;
  }

  const restore = document.querySelector("#paywall-restore");
  if (restore) {
    restore.hidden = false;
    document.querySelector(".paywall-restore-sep")?.removeAttribute("hidden");
  }
}

// Hand the signed transaction to the server, which asks Apple what it's worth.
async function applyAppleTransaction(jws) {
  if (!supabase || !jws) return false;
  try {
    const { data, error } = await supabase.functions.invoke("apple-verify", { body: { jws } });
    if (error) throw error;
    await refreshEntitlement();
    return data?.tier === "pro" || data?.tier === "basic";
  } catch (err) {
    console.error("[iap] verification failed", err);
    return false;
  }
}

async function startApplePurchase() {
  const plugin = purchasesNativePlugin();
  const note = document.querySelector("#pricing-note");
  const button = document.querySelector("#pricing-upgrade");
  if (!plugin) {
    if (note) note.textContent = "Purchases aren't available on this device.";
    return;
  }
  if (!authUser) {
    closePricingModal();
    requireAuth("Sign in first so your subscription follows your account.");
    return;
  }
  const card = document.querySelector(".paywall-plan.is-selected") ?? document.querySelector("[data-apple-product]");
  const productId = card?.dataset.appleProduct;
  if (!productId) return;

  if (Array.isArray(applePaywallProducts) && applePaywallProducts.length === 0) {
    if (note) note.textContent = "No subscriptions came back from the App Store. Check the products exist and are Ready to Submit, the Paid Apps agreement is active, and you're signed into a Sandbox account.";
    return;
  }
  const label = button?.textContent;
  if (button) { button.disabled = true; button.textContent = "Contacting App Store…"; }
  if (note) note.textContent = "";
  try {
    const result = await plugin.purchase({ productId });
    if (result?.status === "cancelled") return;
    if (result?.status === "pending") {
      if (note) note.textContent = "Waiting for approval — this unlocks once it's confirmed.";
      return;
    }
    const ok = await applyAppleTransaction(result?.jws);
    if (ok) { closePricingModal(); showToast("You're on Cogni Pro."); }
    else if (note) note.textContent = "Purchase went through but we couldn't confirm it — try Restore.";
  } catch (err) {
    // A blanket "try again" hides the usual cause, which is configuration
    // rather than a transient failure. Show what StoreKit actually said.
    const detail = String(err?.message ?? err ?? "").trim();
    if (note) {
      note.textContent = /not available|unknown product|no products/i.test(detail)
        ? "This subscription isn't available from the App Store yet — check the product is Ready to Submit in App Store Connect and that you're signed into a Sandbox account."
        : detail ? `Purchase failed: ${detail}` : "Couldn't complete the purchase — please try again.";
    }
    console.error("[iap] purchase failed", err);
  } finally {
    if (button) { button.disabled = false; if (label) button.textContent = label; }
  }
}

async function restoreApplePurchases() {
  const plugin = purchasesNativePlugin();
  const note = document.querySelector("#pricing-note");
  if (!plugin) return;
  if (!authUser) { closePricingModal(); requireAuth("Sign in to restore your subscription."); return; }
  if (note) note.textContent = "Restoring…";
  try {
    const state = await plugin.restore();
    if (!state?.active) { if (note) note.textContent = "No active subscription found on this Apple ID."; return; }
    const ok = await applyAppleTransaction(state.jws);
    if (ok) { closePricingModal(); showToast("Subscription restored."); }
    else if (note) note.textContent = "Couldn't confirm the subscription.";
  } catch {
    if (note) note.textContent = "Restore failed — please try again.";
  }
}

// --- Paywall social proof ---------------------------------------------------
// Deliberately empty. These are public claims about a shipping product, so they
// must come from real data — the App Store listing, or actual reviews with the
// reviewer's permission. Both sections stay hidden while their array is empty
// rather than shipping invented numbers or testimonials.
// Shape: paywallStats     -> [{ value: "4.8", label: "Average rating" }]
//        paywallTestimonials -> [{ name: "…", region: "🇺🇸", stars: 5, quote: "…" }]
const paywallStats = [];
const paywallTestimonials = [];

// Trial length actually configured in Stripe. create-checkout sets no
// trial_period_days today, so this stays 0 and the paywall promises nothing it
// can't honour. Set it to the real number once the price carries a trial and
// the "Try for free" copy turns itself on.
const paywallTrialDays = 0;

// What the subscription actually unlocks. Each line maps to a real gate. Web
// (2026-12-15): the only locked surface is My brain › Data (dataTabUnlocked);
// native: the Profile page and its history (applyPagePaywall), the IQ test and
// custom routines (isProUser), and the advanced settings <details> (hasPaidPlan).
const paywallProFeatures = cogniUiMode === "pro" ? [
  "My brain › Data: your full training record",
  "Time trained, sessions and accuracy by day, week, month or all time",
  "How hard each session was, setting by setting"
] : [
  "All stats and history",
  "Full Cogni Measurement report",
  "Advanced training settings",
  "Screen-time control"
];

function renderPaywallFeatures() {
  const host = document.querySelector("#paywall-features");
  if (!host) return;
  host.innerHTML = paywallProFeatures.map((feature) => `
    <li class="paywall-feature">
      <span class="paywall-feature-tick" aria-hidden="true">${trainSvg(`<path d="m5 12.5 4.5 4.5L19 7"/>`)}</span>
      <span>${escapeHtml(feature)}</span>
    </li>`).join("");
}

// The first four weeks, stated as outcomes rather than process. These are
// efficacy claims about training — keep them defensible if the copy grows.
const paywallTimeline = [
  {
    icon: `<circle cx="12" cy="12" r="8.6"/><path d="m8.6 12.2 2.4 2.4 4.6-5"/>`,
    title: "Day 1 — Your baseline",
    body: "A short test sets your starting focus, memory and speed."
  },
  {
    icon: `<path d="M7.6 3h8.8M7.6 21h8.8"/><path d="M8.6 3v3.1c0 2 3.4 3.4 3.4 5.9s-3.4 3.9-3.4 5.9V21"/><path d="M15.4 3v3.1c0 2-3.4 3.4-3.4 5.9s3.4 3.9 3.4 5.9V21"/>`,
    title: "Day 3 — Training buys time",
    body: "Every minute you train adds to a screen-time balance you control."
  },
  {
    icon: `<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.4"/><path d="M12 1.8v2.6M12 19.6v2.6M22.2 12h-2.6M4.4 12H1.8"/>`,
    title: "Week 2 — Better focus, easier learning",
    body: "Attention holds longer and new material sticks in fewer passes."
  },
  {
    icon: `<path d="M4.5 19.5h15"/><path d="M7.4 19.5v-5.2M12 19.5V7.8M16.6 19.5v-8.4"/><path d="m5.2 9.6 4.4-4 3.6 2.6 5.6-4.8"/>`,
    title: "Week 4 — Your first report",
    body: "See what improved, how much time you took back, and what to train next."
  }
];

function renderPaywallTimeline() {
  const host = document.querySelector("#paywall-timeline");
  if (!host) return;
  host.innerHTML = paywallTimeline.map((step) => `
    <li class="paywall-step">
      <span class="paywall-step-icon" aria-hidden="true">${trainSvg(step.icon)}</span>
      <span class="paywall-step-copy">
        <strong>${escapeHtml(step.title)}</strong>
        <span>${escapeHtml(step.body)}</span>
      </span>
    </li>`).join("");
}

// The CTA only advertises a free trial when one exists.
function renderPaywallCta() {
  const button = document.querySelector("#pricing-upgrade");
  const renew = document.querySelector(".paywall-renew");
  if (cogniUiMode !== "play") return;
  if (button) button.textContent = paywallTrialDays > 0 ? "Try for free" : "Continue";
  if (renew) {
    renew.textContent = paywallTrialDays > 0
      ? `${paywallTrialDays}-day free trial · No payment right now`
      : "Renews automatically, Cancel anytime";
  }
}

// Native sells one plan at two billing periods; keep the shared dialog state in
// sync so startCheckout still sees a plan + billing pair it understands.
let paywallPlansWired = false;
function wirePaywallPlans() {
  const dialog = document.querySelector("#pricing-dialog");
  const group = document.querySelector("#paywall-plans");
  if (!dialog || !group) return;
  // Reset selection on every open, but only bind the handler once.
  if (paywallPlansWired) { dialog.dataset.billing = dialog.dataset.billing || "annual"; return; }
  paywallPlansWired = true;
  group.addEventListener("click", (event) => {
    const card = event.target.closest("[data-paywall-billing]");
    if (!card) return;
    group.querySelectorAll("[data-paywall-billing]").forEach((item) => {
      const on = item === card;
      item.classList.toggle("is-selected", on);
      item.setAttribute("aria-checked", String(on));
    });
    dialog.dataset.billing = card.dataset.paywallBilling;
  });
  // Full access is the only thing the native screen sells.
  dialog.querySelectorAll("[data-pricing-plan]").forEach((plan) => {
    plan.classList.toggle("is-selected", plan.dataset.pricingPlan === "pro");
  });
  dialog.dataset.billing = "annual";
}

function renderPaywallProof() {
  const stats = document.querySelector("#paywall-stats");
  if (stats) {
    stats.hidden = paywallStats.length === 0;
    stats.innerHTML = paywallStats.map((stat) => `
      <div class="paywall-stat">
        <strong>${escapeHtml(String(stat.value))}</strong>
        <span>${escapeHtml(stat.label)}</span>
      </div>`).join("");
  }
  const quotes = document.querySelector("#paywall-quotes");
  if (quotes) {
    quotes.hidden = paywallTestimonials.length === 0;
    quotes.innerHTML = paywallTestimonials.map((item) => `
      <figure class="paywall-quote">
        <div class="paywall-quote-stars" aria-label="${Number(item.stars) || 5} out of 5">${"★".repeat(Math.max(1, Math.min(5, Number(item.stars) || 5)))}</div>
        <figcaption>${escapeHtml(item.name)}${item.region ? ` <span aria-hidden="true">${escapeHtml(item.region)}</span>` : ""}</figcaption>
        <blockquote>${escapeHtml(item.quote)}</blockquote>
      </figure>`).join("");
  }
}

function wirePricingModal() {
  if (pricingModalWired) return;
  const dialog = document.querySelector("#pricing-dialog");
  if (!dialog) return;
  pricingModalWired = true;
  document.querySelector("#pricing-close")?.addEventListener("click", closePricingModal);
  // Escape dismisses without going through closePricingModal, so cover it here.
  // returnFromPaywall clears its own target, making the double-call harmless.
  dialog.addEventListener("close", returnFromPaywall);
  dialog.addEventListener("click", (event) => { if (event.target === dialog) closePricingModal(); });
  dialog.querySelectorAll("[data-pricing-billing]").forEach((button) => {
    button.addEventListener("click", () => {
      const mode = button.dataset.pricingBilling;
      dialog.dataset.billing = mode;
      dialog.querySelectorAll("[data-pricing-billing]").forEach((b) => b.classList.toggle("is-active", b === button));
      dialog.querySelectorAll(".pricing-plan-price").forEach((price) => {
        const amount = price.querySelector(".pricing-plan-amount");
        const per = price.querySelector(".pricing-plan-per");
        if (amount) amount.textContent = price.dataset[mode === "annual" ? "annualAmount" : "monthlyAmount"];
        if (per) per.textContent = price.dataset[mode === "annual" ? "annualPer" : "monthlyPer"];
      });
      dialog.querySelectorAll(".pricing-plan-was").forEach((was) => {
        const value = was.dataset[mode === "annual" ? "annualWas" : "monthlyWas"] || "";
        was.textContent = value;
        was.hidden = !value;
      });
    });
  });
  dialog.querySelectorAll("[data-pricing-plan]").forEach((plan) => {
    plan.addEventListener("click", () => {
      dialog.querySelectorAll("[data-pricing-plan]").forEach((p) => p.classList.toggle("is-selected", p === plan));
    });
  });
  document.querySelector("#pricing-upgrade")?.addEventListener("click", startCheckout);
  document.querySelector("#paywall-restore")?.addEventListener("click", restoreApplePurchases);
}

// The web sells Cogni Pro through a Stripe Payment Link (live account, price
// price_1UfdP09XSnaDI8InrSkyK8Hu, USD 15.99 a month). client_reference_id carries
// the Supabase user id so stripe-webhook can grant the entitlement on
// checkout.session.completed; the create-checkout function is off the web path.
const PASS_PAYMENT_LINK = "https://buy.stripe.com/dRm4gta8V1jR3Wm58W7ok00";

// Kick off Stripe Checkout for the selected plan + billing period. The heavy
// lifting is in the create-checkout Edge Function; here we just collect the
// choice, hand it the user's session, and redirect to Stripe's hosted page.
async function startCheckout() {
  const dialog = document.querySelector("#pricing-dialog");
  const note = document.querySelector("#pricing-note");
  const button = document.querySelector("#pricing-upgrade");
  if (!dialog) return;
  // The native app can't use Stripe (Apple requires in-app purchase), so point
  // to the web until StoreKit IAP is wired.
  if (cogniUiMode === "play") {
    await startApplePurchase();
    return;
  }
  if (cogniUiMode === "pro") {
    // A purchase has to attach to an account. Tester mode is the owner's
    // walk-through, so it may go on to Stripe without one.
    const member = authUser && !guestMode && authUser.provider !== "guest" ? authUser : null;
    if (!member && !testerMode()) {
      closePricingModal();
      wireAuthGate();
      showAuthGate("login", "Sign in to get Cogni Pro.");
      return;
    }
    const url = new URL(PASS_PAYMENT_LINK);
    if (member) {
      url.searchParams.set("client_reference_id", member.id);
      if (member.email) url.searchParams.set("prefilled_email", member.email);
    }
    if (note) note.textContent = "";
    if (button) { button.disabled = true; button.textContent = "Opening Stripe…"; }
    window.location.assign(url.toString());
    return;
  }
  // A purchase has to attach to an account, so require sign-in first.
  if (!authUser) {
    closePricingModal();
    requireAuth("Sign in to upgrade to Pro.");
    return;
  }
  if (!supabase) {
    if (note) note.textContent = "Payments aren't available right now.";
    return;
  }
  // The web sells exactly one thing, Cogni Pro, billed monthly. The dialog
  // also holds the native Basic/Pro cards and a billing toggle (hidden on web),
  // and whichever of those carries is-selected must not pick the product: that
  // sent pro:annual, or measurement:annual, both wrong for the web.
  const web = cogniUiMode === "pro";
  const plan = web ? "measurement" : (dialog.querySelector(".pricing-plan.is-selected")?.dataset.pricingPlan || "basic");
  const billing = web ? "monthly" : (dialog.dataset.billing === "monthly" ? "monthly" : "annual");
  if (note) note.textContent = "";
  if (button) { button.disabled = true; button.textContent = "Redirecting…"; }
  try {
    const { data, error } = await supabase.functions.invoke("create-checkout", { body: { plan, billing } });
    if (error || !data?.url) throw error || new Error("no checkout url");
    window.location.href = data.url;
  } catch (err) {
    if (button) { button.disabled = false; button.textContent = "Upgrade"; }
    if (note) note.textContent = "Couldn't start checkout — please try again.";
  }
}
document.querySelector("#cat-share")?.addEventListener("click", async (event) => {
  const button = event.currentTarget;
  const shareUrl = window.location.origin;
  try {
    if (navigator.share) await navigator.share({ title: "Cogni Measurement", url: shareUrl });
    else {
      await navigator.clipboard.writeText(shareUrl);
      button.textContent = "Link copied!";
      window.setTimeout(() => { button.textContent = "Share this test"; }, 1800);
    }
  } catch {
    // Share sheet dismissed; nothing to do.
  }
});
elements.catOptions?.addEventListener("click", (event) => {
  const button = event.target.closest("[data-cat-answer]");
  if (button) answerCatQuestion(Number(button.dataset.catAnswer));
});
function wireAssessmentIntro(id, open) {
  const card = document.querySelector(`#${id}`);
  card?.addEventListener("click", open);
  card?.addEventListener("keydown", (event) => {
    if (!["Enter", " "].includes(event.key)) return;
    event.preventDefault();
    open();
  });
}
wireAssessmentIntro("ocd-intro", () => showAssessmentSection("ocd-detail"));
wireAssessmentIntro("focus-intro", () => showAssessmentSection("focus-detail"));
wireAssessmentIntro("memory-intro", () => showAssessmentSection("memory-detail"));
document.querySelector("#ocd-back-to-list")?.addEventListener("click", showAssessmentList);
document.querySelector("#ocd-start")?.addEventListener("click", startOcdTest);
document.querySelector("#ocd-back-question")?.addEventListener("click", () => {
  if (ocdAssessment.index === 0) {
    showAssessmentSection("ocd-detail");
    return;
  }
  ocdAssessment.index -= 1;
  renderOcdQuestion();
});
document.querySelector("#ocd-rating-buttons")?.addEventListener("click", (event) => {
  const button = event.target.closest("[data-ocd-rating]");
  if (button) answerOcdQuestion(Number(button.dataset.ocdRating));
});
document.querySelector("#ocd-result-back")?.addEventListener("click", showAssessmentList);
document.querySelector("#ocd-restart")?.addEventListener("click", startOcdTest);
document.querySelector("#focus-back-to-list")?.addEventListener("click", showAssessmentList);
document.querySelector("#focus-start")?.addEventListener("click", startFocusTest);
document.querySelector("#focus-quit")?.addEventListener("click", () => {
  stopFocusTimer();
  focusRun = null;
  showAssessmentList();
});
document.querySelector("#focus-tap")?.addEventListener("click", handleFocusTap);
document.querySelector("#focus-result-back")?.addEventListener("click", showAssessmentList);
document.querySelector("#focus-restart")?.addEventListener("click", startFocusTest);
document.querySelector("#memory-back-to-list")?.addEventListener("click", showAssessmentList);
document.querySelector("#memory-start")?.addEventListener("click", startMemoryTest);
document.querySelector("#memory-quit")?.addEventListener("click", () => {
  stopMemoryTimers();
  memoryRun = null;
  showAssessmentList();
});
document.querySelector("#memory-grid")?.addEventListener("click", (event) => {
  const cell = event.target.closest("[data-memory-cell]");
  if (cell) handleMemoryCellTap(Number(cell.dataset.memoryCell));
});
document.querySelector("#memory-result-back")?.addEventListener("click", showAssessmentList);
document.querySelector("#memory-restart")?.addEventListener("click", startMemoryTest);
elements.adhdAssessmentIntro?.addEventListener("click", showAdhdDetail);
elements.adhdAssessmentIntro?.addEventListener("keydown", (event) => {
  if (!["Enter", " "].includes(event.key)) return;
  event.preventDefault();
  showAdhdDetail();
});
elements.openAdhdHistory?.addEventListener("click", showAdhdHistory);
elements.backToAssessmentList?.addEventListener("click", showAssessmentList);
elements.backToAssessmentListDetail?.addEventListener("click", showAssessmentList);
elements.backToAssessmentListResult?.addEventListener("click", showAssessmentList);
elements.adhdRatingButtons?.addEventListener("click", (event) => {
  const button = event.target.closest("[data-adhd-rating]");
  if (!button) return;
  answerAdhdQuestion(Number(button.dataset.adhdRating));
});
elements.profileTestsToggle?.addEventListener("click", () => toggleProfileDataPanel("tests"));
elements.profileExercisesToggle?.addEventListener("click", () => toggleProfileDataPanel("exercises"));
elements.profilePage?.addEventListener("click", handleProfilePageClick);
elements.profilePage?.addEventListener("submit", handleProfilePageSubmit);
elements.profilePage?.addEventListener("change", handleProfilePageChange);
// The overview's ASCII brain lives in ascii-brain.js; every re-render makes a
// fresh <pre>, so hand it over whenever the page's children change. The year
// grid scrolls to its newest weeks at the same time.
if (elements.profilePage) {
  let mountedBrain = null;
  new MutationObserver(() => {
    const brain = elements.profilePage.querySelector("#ascii-brain");
    if (brain !== mountedBrain) {
      mountedBrain = brain;
      window.asciiBrain?.mount(brain);
    }
    elements.profilePage.querySelectorAll("[data-ygrid-scroll]").forEach((el) => { el.scrollLeft = el.scrollWidth; });
  }).observe(elements.profilePage, { childList: true });
}
elements.homePage?.addEventListener("click", handleHomePageClick);
elements.friendRequestForm?.addEventListener("submit", handleFriendRequestSubmit);
elements.closeFriendDialog?.addEventListener("click", closeFriendDialog);
elements.closeScreenTimeDialog?.addEventListener("click", closeScreenTimeDialog);
elements.screenTimeDialogContent?.addEventListener("click", handleScreenTimeDialogClick);
elements.closeTasksDialog?.addEventListener("click", closeTasksDialog);
elements.tasksDialogContent?.addEventListener("click", handleTasksDialogClick);
elements.tasksDialogContent?.addEventListener("submit", handleTasksDialogSubmit);
elements.tasksDialog?.addEventListener("close", renderHomePage);
refreshScreenTimeStatus({ rerender: true });
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) refreshScreenTimeStatus();
});
elements.friendIncomingList?.addEventListener("click", handleFriendResponseClick);
elements.closeSocialLeaderboard?.addEventListener("click", closeSocialLeaderboard);
elements.socialLeaderboardContent?.addEventListener("click", handleSocialLeaderboardClick);
document.addEventListener("submit", handleProfileOnboardingSubmit);
document.querySelector("#start-daily-detox")?.addEventListener("click", () => startRoutine(buildDailyDetoxRoutine()));
function openRoutinesOrUpsell() {
  // Custom routines are a Pro feature.
  if (!isProUser()) { openPricingModal(); return; }
  openRoutineLoader();
}
document.querySelector("#open-routines")?.addEventListener("click", openRoutinesOrUpsell);
document.querySelector("#train-open-routines")?.addEventListener("click", openRoutinesOrUpsell);
document.querySelector("#routine-load-create")?.addEventListener("click", () => {
  closeRoutineLoadDialog();
  openRoutineBuilder();
});
elements.closeRoutineDialog.addEventListener("click", closeRoutineDialog);
elements.closeRoutineLoadDialog?.addEventListener("click", closeRoutineLoadDialog);
elements.closeExerciseSheet?.addEventListener("click", () => elements.exerciseSheet?.close());
document.querySelector("#exercise-sheet-howto")?.addEventListener("click", () => {
  if (exerciseSheetCurrentId) showExerciseIntro(exerciseSheetCurrentId);
});
elements.exerciseSheet?.addEventListener("close", () => {
  restoreExerciseSheetControls();
  if (!exerciseSheetStarting) showExerciseHub();
  exerciseSheetStarting = false;
});
// Capture phase: put the controls back in their workbench before the start
// button's own handler runs, so the session starts against the normal layout.
elements.exerciseSheet?.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button || !exerciseSheetStartButtons.includes(button.id)) return;
  exerciseSheetStarting = true;
  restoreExerciseSheetControls();
  elements.exerciseSheet.close();
}, true);
elements.addRoutineBlock.addEventListener("click", () => {
  addRoutineBlock(elements.routineExerciseSelect.value);
});
elements.saveRoutine.addEventListener("click", saveRoutineDraft);
elements.deleteRoutine.addEventListener("click", deleteRoutineDraft);
elements.sessionSummaryDialog?.addEventListener("close", handleSessionSummaryClose);
elements.routineName.addEventListener("input", () => {
  routineDraft.name = elements.routineName.value;
  renderRoutineDraft();
});
elements.routineBlockList.addEventListener("input", handleRoutineBlockInput);
elements.routineBlockList.addEventListener("change", handleRoutineBlockInput);
elements.routineBlockList.addEventListener("click", handleRoutineBlockClick);
elements.routineBlockList.addEventListener("dragstart", handleRoutineBlockDragStart);
elements.routineBlockList.addEventListener("dragover", handleRoutineBlockDragOver);
elements.routineBlockList.addEventListener("drop", handleRoutineBlockDrop);
elements.routineBlockList.addEventListener("dragend", handleRoutineBlockDragEnd);
elements.routineList?.addEventListener("click", handleSavedRoutineClick);
elements.routineList?.addEventListener("keydown", (event) => {
  if ((event.key === "Enter" || event.key === " ") && event.target.matches?.(".routine-card[role=\"button\"]")) { event.preventDefault(); handleSavedRoutineClick(event); }
});
elements.statsExerciseTabs.forEach((button) => {
  button.addEventListener("click", () => {
    closeStatsExercisePicker();
    if (selectedStatsExercise === button.dataset.statsExercise) return;
    selectedStatsExercise = button.dataset.statsExercise;
    renderStatistics();
  });
});
elements.statsExercisePickerButton?.addEventListener("click", () => {
  const isOpen = elements.statsExercisePicker.classList.toggle("open");
  elements.statsExercisePickerButton.setAttribute("aria-expanded", String(isOpen));
});
elements.statsTimeframeTabs.forEach((button) => {
  button.addEventListener("click", () => {
    if (selectedStatsTimeframe === button.dataset.statsTimeframe) return;
    selectedStatsTimeframe = button.dataset.statsTimeframe;
    renderStatistics();
  });
});
elements.statsGrid?.addEventListener("click", (event) => {
  const levelButton = event.target.closest("[data-nback-stats-level]");
  const modeButton = event.target.closest("[data-nback-stats-mode]");
  if (!levelButton && !modeButton) return;
  if (levelButton) selectedNBackStatsLevel = levelButton.dataset.nbackStatsLevel;
  if (modeButton) selectedNBackStatsMode = modeButton.dataset.nbackStatsMode;
  renderStatistics();
});
document.addEventListener("click", (event) => {
  if (elements.statsExercisePicker && !elements.statsExercisePicker.contains(event.target)) closeStatsExercisePicker();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeStatsExercisePicker();
});
window.addEventListener("resize", updateSegmentedControls);
elements.sideNavButtons.forEach((button) => {
  const section = button.dataset.section;
  if (["home", "friends", "exercises", "statistics", "assessments"].includes(section)) return;
  button.addEventListener("click", () => showPlaceholderSection(section));
});
document.querySelector('[data-section="home"]')?.addEventListener("click", showHome);
document.querySelector('[data-section="assessments"]')?.addEventListener("click", showAssessments);
document.querySelector(".screentime-page")?.addEventListener("click", handleScreenTimePageClick);
elements.backToExercises.addEventListener("click", showExerciseHub);
elements.backToExercisesMot.addEventListener("click", showExerciseHub);
elements.backToExercisesRrt.addEventListener("click", showExerciseHub);
elements.backToExercisesCct.addEventListener("click", showExerciseHub);
elements.backToExercisesUfov.addEventListener("click", showExerciseHub);
elements.backToExercisesIct.addEventListener("click", showExerciseHub);
elements.start.addEventListener("click", startSession);
elements.quit.addEventListener("click", requestQuitSession);
elements.startRrt.addEventListener("click", startRrtSession);
elements.quitRrt.addEventListener("click", requestQuitRrtSession);
elements.rrtTrue.addEventListener("click", () => answerRrt(true));
elements.rrtFalse.addEventListener("click", () => answerRrt(false));
elements.startCct.addEventListener("click", startCctSession);
elements.quitCct.addEventListener("click", requestQuitCctSession);
elements.cctSubmitAnswer.addEventListener("click", submitCctAnswer);
elements.cctAnswerInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") submitCctAnswer();
});
elements.cctAnswerInput.addEventListener("input", () => {
  elements.cctAnswerInput.value = elements.cctAnswerInput.value.replace(/\D/g, "").slice(0, 2);
});
elements.cctKeypadButtons.forEach((button) => {
  button.addEventListener("click", () => answerCctChoice(button.dataset.cctAnswer));
});
elements.startUfov.addEventListener("click", startUfovSession);
elements.quitUfov.addEventListener("click", requestQuitUfovSession);
elements.startIct.addEventListener("click", startIctSession);
elements.quitIct.addEventListener("click", requestQuitIctSession);
elements.ictResponseButtons.forEach((button) => {
  button.addEventListener("click", () => answerIct(button.dataset.ictResponse));
});
elements.startMot.addEventListener("click", startMotSession);
elements.quitMot.addEventListener("click", requestQuitMotSession);
elements.nextMotTrial.addEventListener("click", startMotTrial);
elements.motStageFullscreen.addEventListener("click", toggleMotFullscreen);
elements.cancelQuit.addEventListener("click", closeQuitDialog);
elements.confirmQuit.addEventListener("click", () => {
  if (mot.running) {
    quitMotSession();
    return;
  }
  if (rrt.running) {
    quitRrtSession();
    return;
  }
  if (cct.running) {
    quitCctSession();
    return;
  }
  if (ufov.running) {
    quitUfovSession();
    return;
  }
  if (ict.running) {
    quitIctSession();
    return;
  }
  quitSession();
});
elements.responseButtons.forEach((button) => {
  button.addEventListener("click", () => markModality(button.dataset.response));
});

function installMobileInteractionGuards() {
  const isEditableTarget = (target) => Boolean(target?.closest?.("input, textarea, select, [contenteditable='true']"));

  ["gesturestart", "gesturechange", "gestureend"].forEach((eventName) => {
    document.addEventListener(eventName, (event) => event.preventDefault(), { passive: false });
  });

  document.addEventListener("touchmove", (event) => {
    if (event.touches.length > 1) event.preventDefault();
  }, { passive: false });

  document.addEventListener("selectstart", (event) => {
    if (!isEditableTarget(event.target)) event.preventDefault();
  });

  document.addEventListener("contextmenu", (event) => {
    if (!isEditableTarget(event.target)) event.preventDefault();
  });
}

document.addEventListener("keydown", (event) => {
  if (ict.running && ["ArrowLeft", "ArrowRight", "KeyF", "KeyJ"].includes(event.code)) {
    event.preventDefault();
    answerIct(["ArrowLeft", "KeyF"].includes(event.code) ? "left" : "right");
    return;
  }
  // RRT: J answers TRUE, F answers FALSE (only while the buttons are live).
  if (rrt.running && ["KeyJ", "KeyF"].includes(event.code) && !elements.rrtTrue.disabled) {
    event.preventDefault();
    answerRrt(event.code === "KeyF"); // F = TRUE (left button), J = FALSE (right button)
    return;
  }
  const modality = modalityKeys[event.code];
  if (!modality) return;
  if (!session.running) return;
  event.preventDefault();
  markModality(modality);
});

function syncSettingLabels() {
  const trialTimeMs = nBackTrialTimeMs();
  const trialCount = clampNumber(elements.trialCount.value, 12, 2400);
  const sessionTimerMinutes = clampNumber(elements.sessionTimer.value, 0.5, 60);
  elements.nLevelValue.textContent = `${elements.nLevel.value}-back`;
  elements.sessionTimerValue.textContent = formatDuration(sessionTimerMinutes * 60 * 1000);
  elements.trialTimeValue.textContent = `${trialTimeMs} ms`;
  elements.sessionDuration.textContent = formatDuration(
    trialCount * trialTimeMs
  );
  elements.matchChanceValue.textContent = `${elements.matchChance.value}%`;
  elements.interferenceValue.textContent = `${elements.interference.value}%`;
  elements.advanceThresholdValue.textContent = `${elements.advanceThreshold.value}%`;
  elements.advanceStreakValue.textContent = elements.advanceStreak.value;
  elements.dropThresholdValue.textContent = `${elements.dropThreshold.value}%`;
  elements.dropStreakValue.textContent = elements.dropStreak.value;
  syncNBackPresetButtons();
}

function applyNBackModalityPreset(preset) {
  const modalityPresets = {
    single: ["position"],
    dual: ["position", "audio"],
    triple: ["position", "color", "audio"],
    quad: ["position", "color", "shape", "audio"]
  };
  const selected = new Set(modalityPresets[preset] ?? modalityPresets.quad);
  elements.modalityInputs.forEach((input) => {
    input.checked = selected.has(input.dataset.modality);
  });
  syncNBackPresetButtons();
  updateResponseButtons();
}

function toggleNBackModality(modality) {
  const input = elements.modalityInputs.find((item) => item.dataset.modality === modality);
  if (!input) return;
  const activeCount = elements.modalityInputs.filter((item) => item.checked).length;
  if (input.checked && activeCount <= 1) return;
  input.checked = !input.checked;
  syncNBackPresetButtons();
  updateResponseButtons();
}

function syncNBackPresetButtons() {
  const nValue = String(elements.nLevel.value);
  const selected = elements.modalityInputs
    .filter((input) => input.checked)
    .map((input) => input.dataset.modality);
  elements.nbackLevelPresets.forEach((button) => {
    button.classList.toggle("active", button.dataset.nbackLevelPreset === nValue);
  });

  const presetBySignature = {
    position: "single",
    "audio,position": "dual",
    "audio,color,position": "triple",
    "audio,color,position,shape": "quad"
  };
  const signature = [...selected].sort().join(",");
  const activePreset = presetBySignature[signature] ?? "";
  elements.nbackModalityPresets.forEach((button) => {
    button.classList.toggle("active", button.dataset.nbackModalityPreset === activePreset);
  });
  elements.nbackModalityToggles.forEach((button) => {
    button.classList.toggle("active", selected.includes(button.dataset.nbackModalityToggle));
  });
  const sessionMinutes = Number(elements.sessionTimer.value);
  elements.nbackDurationPresets.forEach((button) => {
    button.classList.toggle("active", !nbackNoLimit && Number(button.dataset.nbackDurationPreset) === sessionMinutes);
  });
  document.querySelector("[data-nback-no-limit]")?.classList.toggle("active", nbackNoLimit);
}

function updateTrialCountFromSessionTimer() {
  const sessionTimerMs = clampNumber(elements.sessionTimer.value, 0.5, 60) * 60 * 1000;
  const trialTimeMs = nBackTrialTimeMs();
  elements.trialCount.value = clampNumber(Math.round(sessionTimerMs / trialTimeMs), 12, 2400);
  syncSettingLabels();
}

function updateSessionTimerFromTrialCount() {
  const durationSeconds = Math.round(
    clampNumber(elements.trialCount.value, 12, 2400) * nBackTrialTimeMs() / 1000
  );
  elements.sessionTimer.value = clampNumber(durationSeconds / 60, 0.5, 60);
  syncSettingLabels();
}

function updateRrtTrialCountFromSessionTime() {
  const minutes = clampNumber(elements.rrtSessionMinutes.value, 0.5, 60);
  const secondsPerTrial = elements.rrtTimerEnabled.checked
    ? clampNumber(elements.rrtTimerSeconds.value, 5, 90)
    : 30;
  elements.rrtSessionMinutes.value = minutes;
  elements.rrtTrialCount.value = clampNumber(Math.round(minutes * 60 / secondsPerTrial), 1, 60);
  syncRrtSettingLabels();
}

function updateMotTrialCountFromSessionTime() {
  const minutes = clampNumber(elements.motSessionMinutes.value, 0.5, 60);
  const secondsPerTrial = motSecondsPerTrial();
  elements.motSessionMinutes.value = minutes;
  elements.motTrialCount.value = clampNumber(Math.round(minutes * 60 / secondsPerTrial), 1, 120);
  syncMotSettingLabels();
}

function updateUfovTrialCountFromSessionTime() {
  const minutes = clampNumber(elements.ufovSessionMinutes.value, 0.5, 60);
  const secondsPerTrial = Number(elements.ufovDuration.value) / 1000 + 0.4;
  elements.ufovSessionMinutes.value = minutes;
  elements.ufovTrialCount.value = clampNumber(Math.round(minutes * 60 / secondsPerTrial), 4, 300);
  syncUfovSettingLabels();
}

function updateIctTrialCountFromSessionTime() {
  const minutes = clampNumber(elements.ictSessionMinutes.value, 0.5, 60);
  const totalTrials = clampNumber(Math.round(minutes * 60 / 1.8), 8, 640);
  const blocks = clampNumber(Math.ceil(totalTrials / 80), 1, 8);
  elements.ictSessionMinutes.value = minutes;
  elements.ictBlocks.value = blocks;
  elements.ictTrialsPerBlock.value = clampNumber(Math.ceil(totalTrials / blocks), 8, 80);
  syncIctSettingLabels();
}

function motSecondsPerTrial() {
  return Math.max(2, (
    Number(elements.motHighlightDuration.value)
    + Number(elements.motTrackingDuration.value)
    + 1200
  ) / 1000);
}

function syncDurationPresetButtons(buttons, minutes) {
  buttons.forEach((button) => {
    const presetValue = Number(
      button.dataset.nbackDurationPreset
      ?? button.dataset.cctDuration
      ?? button.dataset.rrtDurationPreset
      ?? button.dataset.motDurationPreset
      ?? button.dataset.ufovDurationPreset
      ?? button.dataset.ictDurationPreset
    );
    button.classList.toggle("active", Number.isFinite(minutes) && Math.abs(presetValue - minutes) < 0.001);
  });
}

function syncMotSettingLabels() {
  elements.motBallSpeedValue.textContent = Number(elements.motBallSpeed.value).toFixed(2);
  elements.motBallSizeValue.textContent = Number(elements.motBallSize.value).toFixed(1);
  elements.motTrackingDurationValue.textContent = `${elements.motTrackingDuration.value} ms`;
  elements.motHighlightDurationValue.textContent = `${elements.motHighlightDuration.value} ms`;
  elements.motBallOpacityValue.textContent = Number(elements.motBallOpacity.value).toFixed(2);
  elements.motCameraRotationSpeedValue.textContent = Number(elements.motCameraRotationSpeed.value).toFixed(3);
  elements.motCameraDistanceValue.textContent = elements.motCameraDistance.value;
  elements.motSpeedStat.textContent = Number(elements.motBallSpeed.value).toFixed(2);
  syncDurationPresetButtons(elements.motDurationPresets, Number(elements.motSessionMinutes.value));
}

function syncRrtSettingLabels() {
  const timerEnabled = elements.rrtTimerEnabled.checked;
  elements.rrtPremiseCountValue.textContent = `${elements.rrtPremiseCount.value} qty`;
  elements.rrtTimerSecondsValue.textContent = timerEnabled ? `${elements.rrtTimerSeconds.value} sec` : "Off";
  elements.rrtNonsenseLengthValue.textContent = `${elements.rrtNonsenseLength.value} letters`;
  elements.rrtGarbageLengthValue.textContent = `${elements.rrtGarbageLength.value} letters`;
  elements.rrtPremiseStat.textContent = "";
  elements.rrtTimeLeft.textContent = timerEnabled ? elements.rrtTimerSeconds.value : "--";
  elements.rrtTimerUnit.textContent = timerEnabled ? "sec" : "off";
  [
    elements.rrtTimerSeconds,
    elements.rrtDistinctionTime,
    elements.rrtLinearTime,
    elements.rrtSpace2dTime,
    elements.rrtSpace3dTime
  ].forEach((input) => {
    input.disabled = !timerEnabled;
  });
  elements.appShell.classList.toggle("rrt-timer-off", !timerEnabled);
  syncDurationPresetButtons(elements.rrtDurationPresets, Number(elements.rrtSessionMinutes.value));
  syncRrtDifficultyButtons();
}

function syncCctSettingLabels() {
  const durationMinutes = clampNumber(elements.cctDuration.value, 0.5, 60);
  elements.cctDuration.value = durationMinutes;
  elements.cctDurationValue.textContent = formatDuration(durationMinutes * 60 * 1000);
  elements.cctStartIntervalValue.textContent = `${Number(elements.cctStartInterval.value).toFixed(1)} sec`;
  elements.cctMinIntervalValue.textContent = `${Number(elements.cctMinInterval.value).toFixed(1)} sec`;
  elements.cctCueModeButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.cctCueMode === selectedCctCueMode());
  });
  elements.cctDurationPresets.forEach((button) => {
    button.classList.toggle("active", Number(button.dataset.cctDuration) === durationMinutes);
  });
  elements.cctStartIntervalPresets.forEach((button) => {
    button.classList.toggle("active", Number(button.dataset.cctStartPreset) === Number(elements.cctStartInterval.value));
  });
  elements.cctMinIntervalPresets.forEach((button) => {
    button.classList.toggle("active", Number(button.dataset.cctMinPreset) === Number(elements.cctMinInterval.value));
  });
}

function syncUfovSettingLabels() {
  elements.ufovDurationValue.textContent = `${elements.ufovDuration.value} ms`;
  elements.ufovDurationStat.textContent = elements.ufovDuration.value;
  syncDurationPresetButtons(elements.ufovDurationPresets, Number(elements.ufovSessionMinutes.value));
}

function syncIctSettingLabels() {
  elements.ictStopProbabilityValue.textContent = `${elements.ictStopProbability.value}%`;
  elements.ictSsdValue.textContent = `${elements.ictSsd.value} ms`;
  elements.ictSsdStat.textContent = Math.round(Number(elements.ictSsd.value));
  syncDurationPresetButtons(elements.ictDurationPresets, Number(elements.ictSessionMinutes.value));
}

function applyRrtStackDefaults() {
  elements.rrtVocabularyChoices.forEach((choice) => {
    choice.checked = choice.value === "emoji";
  });
  elements.rrtUseVoronoiEmoji.checked = false;
  elements.rrtPremiseCount.value = 2;
  setRrtMode("distinction", true);
  setRrtMode("linear", true);
  setRrtMode("space2d", false);
  setRrtMode("space3d", false);
  syncRrtSettingLabels();
}

function setRrtObject(object) {
  if (object === "voronoi") return;
  const active = !rrtObjectActive(object);
  if (object === "garbage") {
    setRrtVocabularyEnabled("garbage", active);
  }
  if (object === "meaningful") {
    setRrtVocabularyEnabled("meaningful", active);
  }
  if (object === "emoji") {
    setRrtVocabularyEnabled("emoji", active);
  }
  ensureRrtHasActiveObject();
  syncRrtSettingLabels();
}

function toggleRrtModeOption(mode) {
  const enabledElement = rrtModeEnabledElement(mode);
  if (!enabledElement) return;
  setRrtMode(mode, !enabledElement.checked);
  ensureRrtHasActiveMode();
  syncRrtSettingLabels();
}

function setRrtVocabulary(vocabulary) {
  elements.rrtVocabularyChoices.forEach((choice) => {
    choice.checked = choice.value === vocabulary;
  });
}

function setRrtVocabularyEnabled(vocabulary, enabled) {
  elements.rrtVocabularyChoices.forEach((choice) => {
    if (choice.value === vocabulary) choice.checked = enabled;
  });
}

function rrtObjectActive(object) {
  if (object === "voronoi") return false;
  if (object === "meaningful") return selectedRrtVocabularies().includes("meaningful");
  if (object === "emoji") return selectedRrtVocabularies().includes("emoji");
  if (object === "garbage") return selectedRrtVocabularies().includes("garbage");
  return false;
}

function setRrtMode(mode, enabled) {
  const enabledElement = rrtModeEnabledElement(mode);
  const priorityElement = rrtModePriorityElement(mode);
  if (enabledElement) enabledElement.checked = enabled;
  if (enabled && priorityElement) priorityElement.value = rrtStackPriorities[mode];
}

function rrtModeElementName(mode) {
  return {
    distinction: "Distinction",
    linear: "Linear",
    space2d: "Space2d",
    space3d: "Space3d"
  }[mode];
}

function rrtModeEnabledElement(mode) {
  const name = rrtModeElementName(mode);
  return name ? elements[`rrtEnable${name}`] : null;
}

function rrtModePriorityElement(mode) {
  const name = rrtModeElementName(mode);
  return name ? elements[`rrt${name}Priority`] : null;
}

function ensureRrtHasActiveMode() {
  const hasMode = elements.rrtEnableDistinction.checked
    || elements.rrtEnableLinear.checked
    || elements.rrtEnableSpace2d.checked
    || elements.rrtEnableSpace3d.checked;
  if (hasMode) return;
  // Never snap back to two — keep a single mode so the toggles stay predictable.
  setRrtMode("distinction", true);
}

function ensureRrtHasActiveObject() {
  elements.rrtUseVoronoiEmoji.checked = false;
  if (selectedRrtVocabularies().length) return;
  setRrtVocabularyEnabled("emoji", true);
}

function syncRrtDifficultyButtons() {
  const modeStates = {
    distinction: elements.rrtEnableDistinction.checked,
    linear: elements.rrtEnableLinear.checked,
    space2d: elements.rrtEnableSpace2d.checked,
    space3d: elements.rrtEnableSpace3d.checked
  };
  elements.rrtObjectButtons.forEach((button) => {
    const active = rrtObjectActive(button.dataset.rrtObject);
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
    if (button.dataset.rrtObject === "voronoi") button.disabled = true;
  });
  elements.rrtModeButtons.forEach((button) => {
    const active = Boolean(modeStates[button.dataset.rrtMode]);
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
}

function openNBackSettings() {
  elements.appShell.classList.remove(...sectionOpenClasses);
  setActiveTab("exercises");
  elements.appShell.classList.add("nback-open");
  elements.pageTitle.textContent = "N-back";
  elements.pageLede.textContent = "Track position, color, shape, and audio. Press the matching modality when the current cue matches N steps back.";
}

function openMotSettings() {
  elements.appShell.classList.remove(...sectionOpenClasses);
  setActiveTab("exercises");
  elements.appShell.classList.add("mot-open");
  elements.pageTitle.textContent = "3D MOT";
  elements.pageLede.textContent = "Track highlighted targets in a 3D field. The targets are shown while everything is still, then all balls move and become identical.";
  initMotScene().then(renderMotStatic);
}

function openRrtSettings() {
  elements.appShell.classList.remove(...sectionOpenClasses);
  setActiveTab("exercises");
  elements.appShell.classList.add("rrt-open");
  elements.pageTitle.textContent = "Relational Reasoning";
  elements.pageLede.textContent = "Read the premises, build the relation mentally, then judge whether the conclusion is true or false.";
}

function openCctSettings() {
  elements.appShell.classList.remove(...sectionOpenClasses);
  setActiveTab("exercises");
  elements.appShell.classList.add("cct-open");
  elements.pageTitle.textContent = "Cognitive Control Training";
  elements.pageLede.textContent = "Hear or see each digit, then enter the sum of that digit and the one immediately before it.";
}

function openUfovSettings() {
  elements.appShell.classList.remove(...sectionOpenClasses);
  setActiveTab("exercises");
  elements.appShell.classList.add("ufov-open");
  elements.pageTitle.textContent = "UFOV";
  elements.pageLede.textContent = "Identify the center symbol and locate a brief peripheral target among distractors.";
  renderUfovPreview();
}

function openIctSettings() {
  elements.appShell.classList.remove(...sectionOpenClasses);
  setActiveTab("exercises");
  elements.appShell.classList.add("ict-open");
  elements.pageTitle.textContent = "Inhibitory Control Training";
  elements.pageLede.textContent = "Respond quickly to go cues, but withhold your response when the stop signal appears.";
  renderIctPreview();
}

function openExerciseById(exerciseId) {
  if (!requireAuth("Create a free account to start training.")) return;
  const openers = {
    nback: openNBackSettings,
    mot: openMotSettings,
    rrt: openRrtSettings,
    cct: openCctSettings,
    ufov: openUfovSettings,
    ict: openIctSettings
  };
  openers[exerciseId]?.();
  // Routines drive sessions programmatically. Everyone else — web and mobile —
  // gets the settings as a centered modal; closing it returns to the hub, and
  // Start restores the controls to their workbench before launching.
  if (!activeRoutineRun) {
    // First time on one of the complex classic exercises: show a tutorial
    // before the settings modal.
    if (exerciseIntros[exerciseId] && !exerciseIntroSeen(exerciseId)) {
      showExerciseIntro(exerciseId, () => openExerciseSheet(exerciseId));
      return;
    }
    openExerciseSheet(exerciseId);
  }
}

// First-run tutorials for the complex classic exercises. The five mini games
// have their own intro flow; these mirror it for N-Back/RRT/CCT/ICT, which
// need it most.
const exerciseIntroSeenKey = "cogni.exerciseIntroSeen.v1";
const exerciseIntros = {
  nback: {
    tag: "Working memory",
    title: "N-Back",
    steps: [
      "A stream of cues plays one at a time — a square lights up, a color, a shape, a sound.",
      "Your job: is the current cue the same as the one N steps back? At 2-back, compare to two cues ago.",
      "Tap the matching buttons when a cue repeats from N back. Say nothing if it doesn't.",
      "It's meant to feel hard — that mental strain is the training."
    ]
  },
  rrt: {
    tag: "Fluid reasoning",
    title: "Relational Reasoning (RRT)",
    steps: [
      "You get a few premises about how items relate — bigger, smaller, left of, and so on.",
      "Hold them in your head and build the relationship in your mind.",
      "Then answer whether a new statement follows from them.",
      "The words are often nonsense on purpose, so you reason from logic, not memory."
    ]
  },
  cct: {
    tag: "Cognitive control",
    title: "Cognitive Control Training (CCT)",
    steps: [
      "Numbers appear one after another with a short gap.",
      "Add each new number to the one just before it and give that sum.",
      "As you keep up, the pace speeds up — stay focused and don't lose the last number.",
      "It trains sustained attention and mental stamina under pressure."
    ]
  },
  ict: {
    tag: "Inhibition",
    title: "Inhibitory Control Training (ICT)",
    steps: [
      "Respond fast to the 'go' cue every time it appears.",
      "But when a stop signal shows up right after, withhold your response — don't tap.",
      "The stop signal gets trickier as you improve, training your brakes.",
      "It's the self-control muscle behind resisting impulses."
    ]
  }
};

function exerciseIntroSeen(id) {
  try {
    return (JSON.parse(localStorage.getItem(exerciseIntroSeenKey)) || []).includes(id);
  } catch {
    return false;
  }
}

function markExerciseIntroSeen(id) {
  try {
    const set = new Set(JSON.parse(localStorage.getItem(exerciseIntroSeenKey)) || []);
    set.add(id);
    localStorage.setItem(exerciseIntroSeenKey, JSON.stringify([...set]));
  } catch {
    // Best effort; the tutorial just shows again next time.
  }
}

// Shows the tutorial dialog. onDone runs after "Got it" (used to chain into
// the settings sheet on first open); omitted when re-viewed via "How it works".
function showExerciseIntro(id, onDone) {
  const info = exerciseIntros[id];
  const dialog = document.querySelector("#exercise-intro-dialog");
  const body = document.querySelector("#exercise-intro-body");
  if (!info || !dialog || !body || typeof dialog.showModal !== "function") {
    onDone?.();
    return;
  }
  body.innerHTML = `
    <p class="exercise-type">${escapeHtml(info.tag)}</p>
    <h2>${escapeHtml(info.title)}</h2>
    <ol class="mini-intro-steps">${info.steps.map((s) => `<li>${escapeHtml(s)}</li>`).join("")}</ol>
    <button class="mini-primary" type="button" data-exercise-intro-done>Got it</button>`;
  body.querySelector("[data-exercise-intro-done]").addEventListener("click", () => {
    markExerciseIntroSeen(id);
    dialog.close();
    onDone?.();
  });
  if (!dialog.open) dialog.showModal();
}

// ---------------------------------------------------------------------------
// Mini exercises: five self-contained quick games that share one runner
// overlay (#mini-ex). Each game's start(ctx) drives #mini-ex-stage and calls
// ctx.finish(result) when done; results record through recordExerciseProgress
// so they count toward stats, streak, coins, and the calendar — same as the
// full exercises. The mobile app runs this same bundle, so both platforms get
// them from one implementation.
// ---------------------------------------------------------------------------
let miniActive = null;

function miniTimers() {
  const handles = [];
  return {
    after: (fn, ms) => { const t = window.setTimeout(fn, ms); handles.push(t); return t; },
    clearAll: () => { handles.forEach(window.clearTimeout); handles.length = 0; }
  };
}

const miniSeenKey = "cogni.miniSeen.v1";

const miniIntros = {
  gridmemory: {
    tag: "Spatial memory",
    title: "Grid Memory",
    steps: [
      "A pattern of tiles lights up on the grid.",
      "When it fades, tap the tiles that were lit — in any order.",
      "Clear it and the pattern grows by one tile. Three misses ends the run."
    ]
  },
  seqrecall: {
    tag: "Spatial memory",
    title: "Sequence Memory",
    steps: [
      "Numbers appear in squares across the board.",
      "Tap the squares in order, starting from 1.",
      "After your first tap the numbers vanish — recall their spots from memory. It grows each level."
    ]
  },
  numrecall: {
    tag: "Working memory",
    title: "Number Recall",
    steps: [
      "A number flashes on the screen, then disappears.",
      "Type it back on the keypad and press ✓.",
      "Every correct answer adds one more digit."
    ]
  },
  verbal: {
    tag: "Verbal memory",
    title: "Word Memory",
    steps: [
      "A word appears — decide whether you've already seen it this session.",
      "Tap SEEN if it's a repeat, NEW if it's the first time.",
      "The word list keeps growing. Three mistakes ends the run."
    ]
  },
  reaction: {
    tag: "Processing speed",
    title: "Reaction Time",
    steps: [
      "The screen starts red — wait for it.",
      "The instant it turns green, tap as fast as you can.",
      "Tap too early and the trial restarts. Five trials, then your average."
    ]
  },
  mentalmath: {
    tag: "Numerical reasoning",
    title: "Mental Math",
    steps: [
      "Ten quick questions: arithmetic, estimation, and odd-one-out.",
      "Type your answer or tap a choice — no calculator.",
      "It gets harder as you go. You're scored on how many you get right and how fast."
    ]
  },
  fallacy: {
    tag: "Verbal reasoning",
    title: "Spot the Fallacy",
    steps: [
      "Read a short everyday argument, then pick what's wrong with it.",
      "Answer fast — the score bonus fades over ~15 seconds, but it never runs out.",
      "Some arguments are actually fine: pick \"Nothing — the argument is valid\" when nothing's wrong.",
      "Keep it up and harder arguments unlock; slip and it eases off."
    ]
  },
  patience: {
    tag: "Focus & impulse control",
    title: "Patience",
    steps: [
      "You're given one word to hold in mind — memorise it.",
      "Then words drift by slowly, one at a time. Most are not yours.",
      "When your word reappears — and only then — press the button.",
      "A long, calm session. The reward is patience: catch your word, and don't twitch at the rest."
    ]
  }
};

function miniSeen(id) {
  try {
    return (JSON.parse(localStorage.getItem(miniSeenKey)) || []).includes(id);
  } catch {
    return false;
  }
}

function markMiniSeen(id) {
  try {
    const set = new Set(JSON.parse(localStorage.getItem(miniSeenKey)) || []);
    set.add(id);
    localStorage.setItem(miniSeenKey, JSON.stringify([...set]));
  } catch {
    // Best effort; the tutorial just shows again next time.
  }
}

function openMiniExercise(id) {
  if (!requireAuth("Create a free account to start training.")) return;
  if (!miniGames[id]) return;
  const overlay = document.querySelector("#mini-ex");
  if (overlay) overlay.hidden = false;
  miniActive = null;
  // First time on this game (or via the "How to play" replay) shows a tutorial.
  if (!miniSeen(id)) renderMiniIntro(id);
  else runMiniGame(id);
}

function renderMiniIntro(id) {
  const info = miniIntros[id];
  const stage = document.querySelector("#mini-ex-stage");
  document.querySelector("#mini-ex-status").textContent = "How to play";
  stage.innerHTML = `
    <div class="mini-intro">
      <p class="exercise-type">${escapeHtml(info.tag)}</p>
      <h2>${escapeHtml(info.title)}</h2>
      <ol class="mini-intro-steps">${info.steps.map((s) => `<li>${escapeHtml(s)}</li>`).join("")}</ol>
      ${coinRewardBannerHtml(miniCoinBannerText(id), "difficulty-reward-mini")}
      <button class="mini-primary" type="button" data-mini-begin>Start</button>
    </div>`;
  stage.querySelector("[data-mini-begin]").addEventListener("click", () => {
    markMiniSeen(id);
    runMiniGame(id);
  });
}

function runMiniGame(id) {
  const game = miniGames[id];
  if (miniActive?.cleanup) { try { miniActive.cleanup(); } catch { /* ignore */ } }
  const overlay = document.querySelector("#mini-ex");
  if (overlay) overlay.hidden = false;
  const stage = document.querySelector("#mini-ex-stage");
  const statusEl = document.querySelector("#mini-ex-status");
  stage.innerHTML = "";
  statusEl.textContent = game.label;
  miniActive = { id, startedAt: Date.now(), cleanup: null, ended: false, countdownTimers: [] };
  const ctx = {
    stage,
    setStatus: (text) => { statusEl.textContent = text; },
    // Games register a function returning their current result, so quitting
    // mid-session can still surface a partial results screen.
    setSnapshot: (fn) => { if (miniActive) miniActive.snapshot = typeof fn === "function" ? fn : null; },
    finish: (result) => {
      if (!miniActive || miniActive.ended) return;
      miniActive.ended = true;
      finishMiniExercise(id, result);
    }
  };
  // Spot the Fallacy is the one game with a real difficulty split, so it asks
  // before each run rather than remembering a choice made once.
  if (id === "fallacy") {
    renderFallacyDifficultyPicker(ctx, () => beginMiniCountdown(id, stage, game, ctx));
    return;
  }
  if (id === "patience") {
    renderPatienceDurationPicker(ctx, () => beginMiniCountdown(id, stage, game, ctx));
    return;
  }
  beginMiniCountdown(id, stage, game, ctx);
}

function renderFallacyDifficultyPicker(ctx, onChosen) {
  const current = fallacyDifficulty();
  ctx.setStatus("Choose difficulty");
  ctx.stage.innerHTML = `
    <div class="mini-intro fallacy-difficulty">
      <p class="exercise-type">Difficulty</p>
      <h2>Spot the Fallacy</h2>
      <div class="fallacy-difficulty-options">
        <button class="fallacy-difficulty-option${current === "easy" ? " is-selected" : ""}" type="button" data-fallacy-difficulty="easy">
          <strong>Easy</strong>
          <span>Everyday arguments — ad hominem, false dilemma, hasty generalisation.</span>
        </button>
        <button class="fallacy-difficulty-option${current === "hard" ? " is-selected" : ""}" type="button" data-fallacy-difficulty="hard">
          <strong>Hard</strong>
          <span>Formal and statistical traps — affirming the consequent, base rates, confounding, regression to the mean.</span>
        </button>
      </div>
    </div>`;
  ctx.stage.querySelectorAll("[data-fallacy-difficulty]").forEach((button) => {
    button.addEventListener("click", () => {
      setFallacyDifficulty(button.dataset.fallacyDifficulty);
      onChosen();
    });
  });
}

function beginMiniCountdown(id, stage, game, ctx) {
  // A clean 3-2-1 countdown before every game, then start (and reset the clock so
  // the countdown isn't counted as play time).
  runMiniCountdown(stage, id, () => {
    if (!miniActive || miniActive.id !== id) return;
    miniActive.startedAt = Date.now();
    const cleanup = game.start(ctx);
    if (miniActive) miniActive.cleanup = typeof cleanup === "function" ? cleanup : null;
  });
}

function runMiniCountdown(stage, id, onComplete) {
  const steps = ["3", "2", "1"];
  let index = 0;
  // The coin banner rides along with the countdown so returning players — who
  // skip the tutorial — still see the reward on the way into every session.
  stage.innerHTML = `<div class="mini-countdown" id="mini-countdown" aria-live="assertive"></div>${coinRewardBannerHtml(miniCoinBannerText(id), "difficulty-reward-mini")}`;
  const el = stage.querySelector("#mini-countdown");
  const tick = () => {
    if (!miniActive || !el.isConnected) return;
    if (index >= steps.length) { onComplete(); return; }
    el.textContent = steps[index];
    el.classList.remove("countdown-pop");
    void el.offsetWidth;
    el.classList.add("countdown-pop");
    index += 1;
    const timer = window.setTimeout(tick, 750);
    miniActive.countdownTimers.push(timer);
  };
  tick();
}

function closeMiniExercise() {
  // Cancel any in-flight 3-2-1 countdown.
  miniActive?.countdownTimers?.forEach((timer) => window.clearTimeout(timer));
  // Quitting a game in progress still surfaces a results screen for the work
  // done so far, instead of silently discarding it.
  if (miniActive && !miniActive.ended && typeof miniActive.snapshot === "function") {
    let partial = null;
    try { partial = miniActive.snapshot(); } catch { partial = null; }
    if (partial && (partial.completedTrials ?? 0) > 0) {
      if (miniActive.cleanup) { try { miniActive.cleanup(); } catch { /* ignore */ } }
      miniActive.ended = true;
      // An early quit ends any routine run rather than continuing it.
      activeRoutineRun = null;
      finishMiniExercise(miniActive.id, { ...partial, headline: "Ended early", endedEarly: true });
      return;
    }
  }
  if (miniActive?.cleanup) { try { miniActive.cleanup(); } catch { /* ignore */ } }
  miniActive = null;
  // Backing out of a mini mid-routine abandons the routine run.
  activeRoutineRun = null;
  const overlay = document.querySelector("#mini-ex");
  if (overlay) overlay.hidden = true;
  showExerciseHub();
}

function finishMiniExercise(id, result) {
  if (miniActive?.cleanup) { try { miniActive.cleanup(); } catch { /* ignore */ } }
  const durationMs = Date.now() - (miniActive?.startedAt ?? Date.now());
  const correct = result.correct ?? 0;
  const incorrect = result.incorrect ?? 0;
  const accuracy = result.accuracy != null
    ? result.accuracy
    : (correct + incorrect > 0 ? correct / (correct + incorrect) : 0);
  let coinsEarned = 0;
  try {
    const recorded = recordExerciseProgress(id, {
      status: result.endedEarly ? "quit" : "completed",
      durationMs,
      completedTrials: result.completedTrials ?? (correct + incorrect),
      correct,
      incorrect,
      accuracy,
      avgAnswerSpeedMs: result.avgAnswerSpeedMs ?? null,
      difficultyScore: result.difficultyScore ?? 1,
      settings: {},
      trialData: []
    });
    coinsEarned = recorded?.coinAward ?? 0;
  } catch (error) {
    console.error("[mini] failed to record session", error);
  }
  renderMiniResult(id, { ...result, coinsEarned });
}

function renderMiniResult(id, result) {
  const game = miniGames[id];
  const stage = document.querySelector("#mini-ex-stage");
  document.querySelector("#mini-ex-status").textContent = result.endedEarly ? "Ended early" : "Session complete";
  // Inside a routine run: one Continue button instead of replay/done.
  const actions = activeRoutineRun
    ? `<div class="mini-result-actions"><button class="mini-primary" type="button" data-mini-routine-next>Continue playlist</button></div>`
    : `<div class="mini-result-actions">
        <button class="mini-primary" type="button" data-mini-replay>Play again</button>
        <button class="mini-secondary" type="button" data-mini-done>Done</button>
      </div>
      <button class="mini-howto" type="button" data-mini-howto>How to play</button>`;
  const statCells = [];
  if (Number.isFinite(result.accuracy)) {
    statCells.push(`<div><strong>${Math.round(result.accuracy * 100)}%</strong><span>accuracy</span></div>`);
  }
  if (Number.isFinite(result.avgAnswerSpeedMs) && result.avgAnswerSpeedMs > 0) {
    statCells.push(`<div><strong>${Math.round(result.avgAnswerSpeedMs)} ms</strong><span>avg speed</span></div>`);
  }
  const statsRow = statCells.length ? `<div class="mini-result-stats">${statCells.join("")}</div>` : "";
  stage.innerHTML = `
    <div class="mini-result">
      <p class="exercise-type">${game.label}</p>
      <h2>${escapeHtml(result.headline ?? "Session complete")}</h2>
      <div class="mini-result-metric"><strong>${escapeHtml(String(result.metricValue))}</strong><span>${escapeHtml(result.metricLabel ?? "")}</span></div>
      ${statsRow}
      ${result.sub ? `<p class="mini-result-sub">${escapeHtml(result.sub)}</p>` : ""}
      ${result.coinsEarned > 0 ? `<p class="mini-result-coins">+${result.coinsEarned} <img src="assets/cogni-coin-23.png" alt="coins"> earned</p>` : ""}
      ${actions}
    </div>`;
  stage.querySelector("[data-mini-routine-next]")?.addEventListener("click", () => {
    miniActive = null;
    const overlay = document.querySelector("#mini-ex");
    if (overlay) overlay.hidden = true;
    startNextRoutineBlock();
  });
  stage.querySelector("[data-mini-replay]")?.addEventListener("click", () => runMiniGame(id));
  stage.querySelector("[data-mini-done]")?.addEventListener("click", closeMiniExercise);
  stage.querySelector("[data-mini-howto]")?.addEventListener("click", () => renderMiniIntro(id));
}

function miniShuffle(arr) {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// Big enough that a strong run cannot drain it: once the unseen words run out
// every remaining trial is necessarily SEEN, which is trivially gameable.
const miniWordPool = [
  "river", "candle", "planet", "garden", "pencil", "silver", "market", "window", "forest", "castle",
  "bridge", "pocket", "lemon", "shadow", "anchor", "velvet", "meadow", "copper", "ribbon", "harbor",
  "cactus", "pillow", "signal", "walnut", "puzzle", "marble", "cabin", "orbit", "thread", "glacier",
  "ember", "quartz", "saddle", "tunnel", "beacon", "cricket", "lantern", "pebble", "compass", "maple",
  "canyon", "feather", "kettle", "meteor", "nectar", "prairie", "raven", "sable", "timber", "violet",
  "willow", "zephyr", "acorn", "basket", "clover", "dagger", "engine", "fabric", "gravel", "hollow",
  "iceberg", "jasmine", "kernel", "ladder", "magnet", "nutmeg", "oyster", "parcel", "quiver", "rocket",
  "sandal", "tavern", "umbrella", "vessel", "wagon", "yarn", "zebra", "almond", "bamboo", "cavern",
  "domino", "eagle", "falcon", "gallery", "hammer", "island", "jacket", "kayak", "lagoon", "mantle",
  "needle", "oasis", "parlor", "quarry", "ripple", "satchel", "temple", "valley", "whistle", "yogurt",
  "abbey", "blossom", "cinder", "drifter", "echo", "fossil", "granite", "hazel", "indigo", "jungle",
  "kitten", "lattice", "mosaic", "nozzle", "otter", "petal", "quilt", "rooster", "silo", "trellis",
  "urchin", "vulture", "wharf", "yeoman", "anvil", "bugle", "cobalt", "dune", "elm", "fennel",
  "gable", "heron", "ivory", "jade", "knoll", "lilac", "moth", "nectarine", "opal", "pewter",
  "quail", "reef", "sparrow", "thistle", "umber", "vine", "walrus", "yew", "acre", "bison",
  "crater", "dahlia", "eddy", "fjord", "grotto", "hedge", "inlet", "juniper", "kelp", "lichen",
  "mesa", "nomad", "orchard", "plume", "quiche", "rapids", "sage", "tundra", "urn", "vapor",
  "wicker", "yucca", "amber", "bramble", "cedar", "delta", "ferry", "gorge", "heather", "iris",
  "jetty", "knapsack", "lodge", "marsh", "nest", "oar", "quartzite", "ridge", "summit", "terrace",
  "uplands", "vault", "willowherb", "yard", "alcove", "barley", "cistern", "dogwood", "elder", "fern",
  "glade", "harbour", "inkwell", "jar", "kiln", "loft", "mill", "nook", "orchid", "pantry",
  "quill", "rafter", "stable", "turret", "upland", "vestry", "warren", "yeast", "anthem", "brooch",
  "chisel", "drum", "easel", "flute", "goblet", "harp", "icon", "jug", "kazoo", "lyre",
  "mandolin", "oboe", "piano", "quintet", "rattle", "sitar", "tuba", "ukulele", "viola"
];

// --- Spot the Fallacy: local item-bank exercise (content in public/data/*.json) ---
const FALLACY_STATE_KEY = "cogni.fallacyState.v1";
const FALLACY_SEEN_KEY = "cogni.fallacySeen.v1";
const FALLACY_MAX_TIER = 4;
const FALLACY_ROUND_SIZE = 16;
const FALLACY_SOFT_TIMER_MS = 15000;
let fallacyBank = null; // { items, meta, fallacyIds } once loaded from JSON

async function ensureFallacyBank() {
  if (fallacyBank) return fallacyBank;
  const [itemsRes, metaRes] = await Promise.all([
    fetch("data/fallacy-items.json"),
    fetch("data/fallacy-fallacies.json")
  ]);
  const itemsJson = await itemsRes.json();
  const metaJson = await metaRes.json();
  const meta = metaJson.fallacies || {};
  const fallacyIds = Object.keys(meta).filter((id) => id !== "valid"); // real fallacies only
  fallacyBank = { items: itemsJson.items || [], meta, fallacyIds };
  return fallacyBank;
}

function loadFallacyState() {
  try {
    const s = JSON.parse(localStorage.getItem(FALLACY_STATE_KEY));
    if (s && Number.isFinite(s.tier)) {
      return { tier: Math.min(FALLACY_MAX_TIER, Math.max(1, s.tier)), recent: Array.isArray(s.recent) ? s.recent.slice(-20) : [] };
    }
  } catch { /* default below */ }
  return { tier: 1, recent: [] };
}
function saveFallacyState(state) {
  try { localStorage.setItem(FALLACY_STATE_KEY, JSON.stringify({ tier: state.tier, recent: state.recent.slice(-20) })); } catch { /* best effort */ }
}

// Rolling accuracy over the last 20 answers gates the tier: >=80% up, <50% down.
function updateFallacyTier(state, wasCorrect) {
  state.recent.push(wasCorrect ? 1 : 0);
  state.recent = state.recent.slice(-20);
  if (state.recent.length >= 20) {
    const acc = state.recent.reduce((a, b) => a + b, 0) / state.recent.length;
    if (acc >= 0.8 && state.tier < FALLACY_MAX_TIER) { state.tier += 1; state.recent = []; }
    else if (acc < 0.5 && state.tier > 1) { state.tier -= 1; state.recent = []; }
  }
  saveFallacyState(state);
}

function fallacySeen(id) {
  try { return (JSON.parse(localStorage.getItem(FALLACY_SEEN_KEY)) || []).includes(id); } catch { return false; }
}
function markFallacySeen(id) {
  try {
    const set = new Set(JSON.parse(localStorage.getItem(FALLACY_SEEN_KEY)) || []);
    set.add(id);
    localStorage.setItem(FALLACY_SEEN_KEY, JSON.stringify([...set]));
  } catch { /* best effort */ }
}

// Options = correct + 2 confusable (from the item's pool) + 1 wildcard fallacy +
// the "valid" option; for a genuinely valid argument, "valid" + 4 fallacies.
function buildFallacyOptions(item) {
  const bank = fallacyBank;
  const chosen = [];
  const add = (id) => { if (id && !chosen.includes(id)) chosen.push(id); };
  if (item.is_valid_argument) {
    add("valid");
    for (const id of miniShuffle([...bank.fallacyIds])) { if (chosen.length >= 5) break; add(id); }
  } else {
    add(item.answer);
    for (const id of (item.distractor_pool || [])) { if (chosen.length >= 3) break; add(id); }
    for (const id of miniShuffle([...bank.fallacyIds])) { if (chosen.length >= 4) break; add(id); }
    add("valid");
    for (const id of miniShuffle([...bank.fallacyIds, "valid"])) { if (chosen.length >= 5) break; add(id); }
  }
  return miniShuffle(chosen.slice(0, 5)).map((id) => ({ id, label: bank.meta[id]?.name || id }));
}

// A round of items at (or below) the user's tier, no repeats.
// Easy draws the everyday informal fallacies, Hard the formal, statistical and
// subtle ones. Items without a difficulty predate the split and count as easy.
const FALLACY_DIFFICULTY_KEY = "cogni.fallacyDifficulty.v1";

function fallacyDifficulty() {
  try {
    const v = localStorage.getItem(FALLACY_DIFFICULTY_KEY);
    return v === "hard" ? "hard" : "easy";
  } catch { return "easy"; }
}
function setFallacyDifficulty(value) {
  try { localStorage.setItem(FALLACY_DIFFICULTY_KEY, value === "hard" ? "hard" : "easy"); } catch { /* private mode */ }
}

// Items served recently, per difficulty, so consecutive rounds don't resample the
// same questions. Without this a round is an independent draw: on a 30-item bank a
// 16-item round would repeat about half its questions every single time.
const FALLACY_RECENT_KEY = "cogni.fallacyRecent.v1";

function loadFallacyRecent() {
  try {
    const saved = JSON.parse(localStorage.getItem(FALLACY_RECENT_KEY));
    if (!saved || typeof saved !== "object") return {};
    return saved;
  } catch { return {}; }
}

function rememberFallacyServed(difficulty, ids, poolSize) {
  try {
    const all = loadFallacyRecent();
    all[difficulty] = rememberServed({
      recent: Array.isArray(all[difficulty]) ? all[difficulty] : [],
      servedIds: ids,
      poolSize,
      roundSize: FALLACY_ROUND_SIZE
    });
    localStorage.setItem(FALLACY_RECENT_KEY, JSON.stringify(all));
  } catch { /* private mode: fall back to plain random rounds */ }
}

function buildFallacyRound(state) {
  const want = fallacyDifficulty();
  const atDifficulty = fallacyBank.items.filter((it) => (it.difficulty || "easy") === want);
  const base = atDifficulty.length ? atDifficulty : fallacyBank.items;
  // The adaptive tier still narrows within the chosen difficulty.
  const eligible = base.filter((it) => (it.tier || 1) <= state.tier);
  const pool = eligible.length ? eligible : base;
  const round = pickFreshRound({
    pool,
    size: FALLACY_ROUND_SIZE,
    recent: loadFallacyRecent()[want] || []
  });
  rememberFallacyServed(want, round.map((it) => it.id), pool.length);
  return round;
}

// --- Patience: a slow vigilance / impulse-control task ----------------------
// Remember one word. Words drift by, calmly, one at a time. Every so often the
// one you're holding reappears — and only then do you press. Reward is for the
// long, quiet hold: catching your word, and NOT twitching at the others.
const PATIENCE_DURATION_KEY = "cogni.patienceMinutes.v1";
const PATIENCE_DURATIONS = [15, 20, 25, 30]; // minutes the user can pick
const PATIENCE_SHOW_MS = 2200;   // a word is on screen this long
const PATIENCE_REST_MS = 1300;   // calm gap between words
const PATIENCE_TARGET_MIN_GAP = 5;   // stimuli that must pass between targets
const PATIENCE_TARGET_CHANCE = 0.15; // per eligible stimulus, once the gap clears

function patienceMinutes() {
  try {
    const v = Number(localStorage.getItem(PATIENCE_DURATION_KEY));
    return PATIENCE_DURATIONS.includes(v) ? v : 20;
  } catch { return 20; }
}
function setPatienceMinutes(min) {
  try { localStorage.setItem(PATIENCE_DURATION_KEY, String(min)); } catch { /* private mode */ }
}

// Plain, concrete, calm words — easy to read at a glance and hold in mind.
const PATIENCE_WORDS = [
  "river", "stone", "candle", "meadow", "harbor", "lantern", "willow", "pebble",
  "cloud", "ember", "acorn", "feather", "cabin", "orchard", "anchor", "cotton",
  "maple", "kettle", "garden", "pillow", "marble", "beacon", "cedar", "petal",
  "clover", "hollow", "sparrow", "birch", "linen", "compass", "harvest", "meadow",
  "thunder", "amber", "ivory", "velvet", "coral", "quartz", "copper", "willow",
  "island", "meadow", "lantern", "pinecone", "seashell", "driftwood", "moss", "fern",
  "brook", "boulder", "canyon", "dune", "glacier", "prairie", "summit", "valley",
  "bison", "otter", "heron", "badger", "falcon", "beaver", "lizard", "minnow",
  "biscuit", "walnut", "honey", "cinnamon", "pepper", "barley", "clover", "basil",
  "mitten", "satchel", "kettle", "teapot", "saucer", "ladle", "thimble", "spindle",
  "attic", "cellar", "porch", "hearth", "cottage", "meadow", "windmill", "bridge",
  "comet", "planet", "meteor", "eclipse", "aurora", "twilight", "horizon", "dawn"
];

// Pick a target duration, then start. Its own screen (like the fallacy split)
// so the choice is deliberate every time.
function renderPatienceDurationPicker(ctx, onChosen) {
  const current = patienceMinutes();
  ctx.setStatus("Choose a length");
  ctx.stage.innerHTML = `
    <div class="mini-intro patience-picker">
      <p class="exercise-type">Session length</p>
      <h2>Patience</h2>
      <p class="patience-picker-lede">A slow, calm session. Hold your word, wait for it to return, and only then press.</p>
      <div class="patience-picker-options">
        ${PATIENCE_DURATIONS.map((min) => `
          <button class="patience-picker-option${min === current ? " is-selected" : ""}" type="button" data-patience-min="${min}">
            <strong>${min}</strong><span>minutes</span>
          </button>`).join("")}
      </div>
    </div>`;
  ctx.stage.querySelectorAll("[data-patience-min]").forEach((button) => {
    button.addEventListener("click", () => {
      setPatienceMinutes(Number(button.dataset.patienceMin));
      onChosen();
    });
  });
}

const miniGames = {
  patience: {
    label: "Patience",
    start(ctx) {
      const timers = miniTimers();
      const durationMs = patienceMinutes() * 60000;
      const startedAt = Date.now();
      const bank = [...new Set(PATIENCE_WORDS)];
      const target = miniShuffle([...bank])[0];
      const distractors = bank.filter((w) => w !== target);

      let stimuli = 0;      // words shown (after the reminder)
      let targets = 0;      // times the target appeared
      let hits = 0;         // target pressed in time
      let misses = 0;       // target passed without a press
      let falseAlarms = 0;  // pressed on a non-target
      let sinceTarget = 0;  // stimuli since the last target
      let currentIsTarget = false;
      let active = false;   // a word is on screen and awaiting a decision
      let responded = false;

      function result() {
        const detection = targets > 0 ? hits / targets : 1;
        const headline = falseAlarms === 0 && misses === 0 && targets > 0 ? "Unshakeable"
          : falseAlarms === 0 ? "Calm and steady"
          : falseAlarms <= 2 ? "Nicely held"
          : "A little jumpy";
        return {
          metricValue: `${hits}/${targets}`,
          metricLabel: "caught",
          headline,
          sub: `${falseAlarms} early press${falseAlarms === 1 ? "" : "es"} · your word was “${target}”.`,
          correct: hits,
          incorrect: misses + falseAlarms,
          accuracy: targets > 0 ? detection : (falseAlarms === 0 ? 1 : 0),
          completedTrials: stimuli,
          difficultyScore: patienceMinutes() / 15
        };
      }
      ctx.setSnapshot(result);

      const timeLeft = () => Math.max(0, durationMs - (Date.now() - startedAt));
      function tickStatus() {
        const s = Math.round(timeLeft() / 1000);
        ctx.setStatus(`${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")} left · ${hits} caught`);
      }

      // A single calm surface: the word, and one press.
      ctx.stage.innerHTML = `
        <div class="patience-stage">
          <div class="patience-slot"><span class="patience-word" id="patience-word"></span></div>
          <button class="patience-press" id="patience-press" type="button">I see it</button>
        </div>`;
      const wordEl = ctx.stage.querySelector("#patience-word");
      const pressEl = ctx.stage.querySelector("#patience-press");

      function flash(kind) {
        pressEl.classList.remove("is-hit", "is-early");
        void pressEl.offsetWidth;
        pressEl.classList.add(kind === "hit" ? "is-hit" : "is-early");
      }
      function onPress() {
        if (!active || responded) return; // one decision per word; ignore the quiet gaps
        responded = true;
        if (currentIsTarget) { hits += 1; flash("hit"); }
        else { falseAlarms += 1; flash("early"); }
        tickStatus();
      }
      pressEl.addEventListener("click", onPress);

      function showNext() {
        if (timeLeft() <= 0) { ctx.finish(result()); return; }
        const eligible = sinceTarget >= PATIENCE_TARGET_MIN_GAP;
        const isTarget = eligible && Math.random() < PATIENCE_TARGET_CHANCE;
        const word = isTarget ? target : distractors[Math.floor(Math.random() * distractors.length)];
        currentIsTarget = isTarget;
        responded = false;
        active = true;
        stimuli += 1;
        if (isTarget) { targets += 1; sinceTarget = 0; } else { sinceTarget += 1; }
        tickStatus();
        wordEl.textContent = word;
        wordEl.classList.remove("is-out");
        void wordEl.offsetWidth;
        wordEl.classList.add("is-in");

        timers.after(() => {
          active = false;
          if (currentIsTarget && !responded) misses += 1;
          wordEl.classList.remove("is-in");
          wordEl.classList.add("is-out");
          timers.after(showNext, PATIENCE_REST_MS);
        }, PATIENCE_SHOW_MS);
      }

      // Show the word to remember first (same element, no DOM swapping), then
      // begin the calm stream.
      ctx.setStatus("Remember this word");
      wordEl.textContent = target;
      wordEl.classList.add("patience-target", "is-in");
      pressEl.textContent = "Hold it in mind…";
      pressEl.disabled = true;
      timers.after(() => {
        wordEl.classList.remove("patience-target", "is-in");
        pressEl.disabled = false;
        pressEl.textContent = "I see it";
        showNext();
      }, 4200);

      return () => timers.clearAll();
    }
  },
  gridmemory: {
    label: "Grid Memory",
    start(ctx) {
      const timers = miniTimers();
      const size = 5;
      let level = 1;
      let lives = 5;
      let accepting = false;
      let pattern = new Set();
      let picked = new Set();

      const status = () => ctx.setStatus(`Level ${level} · ${"●".repeat(Math.max(0, lives))}${"○".repeat(Math.max(0, 5 - lives))}`);

      function board(hint) {
        status();
        ctx.stage.innerHTML = `
          <div class="mini-grid" style="--n:${size}">
            ${Array.from({ length: size * size }, (_, i) => `<button class="mini-cell" data-i="${i}" type="button"></button>`).join("")}
          </div>
          <p class="mini-hint" id="mini-hint">${hint}</p>`;
        ctx.stage.querySelectorAll(".mini-cell").forEach((cell) => {
          cell.addEventListener("click", () => onPick(Number(cell.dataset.i), cell));
        });
      }

      function flash() {
        accepting = false;
        picked = new Set();
        const count = Math.min(size * size - 1, level + 2);
        pattern = new Set();
        while (pattern.size < count) pattern.add(Math.floor(Math.random() * size * size));
        board("Watch the pattern…");
        const cells = ctx.stage.querySelectorAll(".mini-cell");
        pattern.forEach((i) => cells[i].classList.add("flash"));
        timers.after(() => {
          cells.forEach((c) => c.classList.remove("flash"));
          accepting = true;
          const hint = ctx.stage.querySelector("#mini-hint");
          if (hint) hint.textContent = "Your turn — tap the tiles.";
        }, 800 + count * 280);
      }

      function onPick(i, cell) {
        if (!accepting || picked.has(i)) return;
        if (pattern.has(i)) {
          picked.add(i);
          cell.classList.add("correct");
          if (picked.size === pattern.size) {
            accepting = false;
            level += 1;
            timers.after(flash, 600);
          }
        } else {
          cell.classList.add("wrong");
          lives -= 1;
          accepting = false;
          if (lives <= 0) timers.after(() => ctx.finish(result()), 700);
          else timers.after(flash, 850);
        }
      }

      function result() {
        return {
          metricValue: `Level ${level}`,
          metricLabel: "reached",
          headline: level >= 6 ? "Sharp memory!" : "Session complete",
          correct: level - 1,
          incorrect: 3 - lives,
          accuracy: (level - 1) / Math.max(1, (level - 1) + (3 - lives)),
          difficultyScore: Math.min(1, level / 7),
          completedTrials: (level - 1) + (3 - lives)
        };
      }

      ctx.setSnapshot(result);
      timers.after(flash, 400);
      return timers.clearAll;
    }
  },

  seqrecall: {
    label: "Sequence Memory",
    start(ctx) {
      const timers = miniTimers();
      const size = 5;
      let level = 1;
      let lives = 5;
      let order = [];
      let next = 0;
      let accepting = false;

      const status = () => ctx.setStatus(`Level ${level} · ${"●".repeat(Math.max(0, lives))}${"○".repeat(Math.max(0, 5 - lives))}`);

      function board(showNumbers) {
        status();
        ctx.stage.innerHTML = `
          <div class="mini-grid" style="--n:${size}">
            ${Array.from({ length: size * size }, (_, i) => {
              const pos = order.indexOf(i);
              const label = (showNumbers && pos >= 0) ? String(pos + 1) : "";
              return `<button class="mini-cell${pos >= 0 ? " has-num" : ""}" data-i="${i}" type="button">${label}</button>`;
            }).join("")}
          </div>
          <p class="mini-hint">Tap the squares in order — 1, 2, 3…</p>`;
        ctx.stage.querySelectorAll(".mini-cell").forEach((cell) => {
          cell.addEventListener("click", () => onPick(Number(cell.dataset.i), cell));
        });
      }

      function setup() {
        const count = Math.min(size * size, level + 2);
        const set = new Set();
        while (set.size < count) set.add(Math.floor(Math.random() * size * size));
        order = [...set];
        next = 0;
        accepting = true;
        board(true);
      }

      function onPick(i, cell) {
        if (!accepting) return;
        if (i === order[next]) {
          if (next === 0) {
            // First tap hides the rest — recall the positions from memory.
            ctx.stage.querySelectorAll(".mini-cell").forEach((c) => {
              if (Number(c.dataset.i) !== i) c.textContent = "";
            });
          }
          cell.classList.add("correct");
          cell.textContent = String(next + 1);
          next += 1;
          if (next === order.length) {
            accepting = false;
            level += 1;
            timers.after(setup, 600);
          }
        } else {
          cell.classList.add("wrong");
          lives -= 1;
          accepting = false;
          if (lives <= 0) timers.after(() => ctx.finish(result()), 700);
          else timers.after(setup, 850);
        }
      }

      function result() {
        return {
          metricValue: `Level ${level}`,
          metricLabel: "reached",
          headline: level >= 6 ? "Great recall!" : "Session complete",
          correct: level - 1,
          incorrect: 3 - lives,
          accuracy: (level - 1) / Math.max(1, (level - 1) + (3 - lives)),
          difficultyScore: Math.min(1, level / 7),
          completedTrials: (level - 1) + (3 - lives)
        };
      }

      ctx.setSnapshot(result);
      setup();
      return timers.clearAll;
    }
  },

  numrecall: {
    label: "Number Recall",
    start(ctx) {
      const timers = miniTimers();
      let level = 1;
      let lives = 5;
      let number = "";
      let entry = "";

      const status = () => ctx.setStatus(`Level ${level} · ${"●".repeat(Math.max(0, lives))}${"○".repeat(Math.max(0, 5 - lives))}`);

      function newNumber() {
        const len = level + 2;
        number = Array.from({ length: len }, () => Math.floor(Math.random() * 10)).join("");
        entry = "";
        show();
      }

      function show() {
        status();
        ctx.stage.innerHTML = `<div class="mini-number">${number}</div><p class="mini-hint">Memorize it…</p>`;
        timers.after(prompt, 1100 + number.length * 350);
      }

      function prompt() {
        entry = "";
        ctx.stage.innerHTML = `
          <div class="mini-number entry" id="mini-entry">–</div>
          <div class="mini-keypad">
            ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button data-k="${n}" type="button">${n}</button>`).join("")}
            <button data-k="del" type="button">⌫</button>
            <button data-k="0" type="button">0</button>
            <button data-k="ok" class="ok" type="button">✓</button>
          </div>`;
        const entryEl = ctx.stage.querySelector("#mini-entry");
        ctx.stage.querySelectorAll(".mini-keypad button").forEach((b) => {
          b.addEventListener("click", () => {
            const k = b.dataset.k;
            if (k === "del") entry = entry.slice(0, -1);
            else if (k === "ok") { submit(); return; }
            else if (entry.length < number.length) entry += k;
            entryEl.textContent = entry || "–";
          });
        });
      }

      function submit() {
        if (entry === number) {
          level += 1;
          ctx.stage.querySelectorAll(".mini-keypad button").forEach((b) => { b.disabled = true; });
          ctx.stage.innerHTML = `<div class="mini-number ok">${number}</div><p class="mini-hint mini-feedback ok">Correct — next one's longer</p>`;
          timers.after(newNumber, 650);
        } else {
          lives -= 1;
          if (lives <= 0) { ctx.finish(result()); return; }
          ctx.stage.innerHTML = `<div class="mini-number wrong">${number}</div><p class="mini-hint mini-feedback wrong">It was ${number}</p>`;
          timers.after(newNumber, 1200);
        }
      }

      function result() {
        return {
          metricValue: `${level + 1} digits`,
          metricLabel: "remembered",
          headline: level >= 6 ? "Impressive span!" : "Session complete",
          correct: level - 1,
          incorrect: 3 - lives,
          accuracy: (level - 1) / Math.max(1, (level - 1) + (3 - lives)),
          difficultyScore: Math.min(1, level / 8),
          completedTrials: (level - 1) + (3 - lives)
        };
      }

      ctx.setSnapshot(result);
      newNumber();
      return timers.clearAll;
    }
  },

  verbal: {
    label: "Word Memory",
    start(ctx) {
      const timers = miniTimers();
      const available = miniShuffle([...miniWordPool]);
      const seen = [];
      const seenSet = new Set();
      let lives = 5;
      let score = 0;

      const status = () => ctx.setStatus(`Score ${score} · ${"●".repeat(Math.max(0, lives))}${"○".repeat(Math.max(0, 5 - lives))}`);

      function nextWord() {
        const canNew = available.length > 0;
        const canSeen = seen.length > 0;
        let word;
        let isSeen;
        if (canNew && (!canSeen || Math.random() < 0.55)) {
          word = available.pop();
          isSeen = false;
        } else {
          word = seen[Math.floor(Math.random() * seen.length)];
          isSeen = true;
        }
        show(word, isSeen);
      }

      function show(word, isSeen) {
        status();
        ctx.stage.innerHTML = `
          <div class="mini-word">${escapeHtml(word)}</div>
          <div class="mini-word-actions">
            <button data-a="seen" type="button">SEEN</button>
            <button data-a="new" type="button">NEW</button>
          </div>
          <p class="mini-feedback" aria-live="polite">&nbsp;</p>`;
        ctx.stage.querySelectorAll(".mini-word-actions button").forEach((b) => {
          b.addEventListener("click", () => answer(b.dataset.a === "seen", word, isSeen, b));
        });
      }

      function answer(saidSeen, word, isSeen, btn) {
        const correct = saidSeen === isSeen;
        if (!isSeen && !seenSet.has(word)) { seen.push(word); seenSet.add(word); }
        // Lock the buttons and show a clear right/wrong beat before advancing.
        const buttons = ctx.stage.querySelectorAll(".mini-word-actions button");
        buttons.forEach((b) => { b.disabled = true; });
        const wordEl = ctx.stage.querySelector(".mini-word");
        const feedback = ctx.stage.querySelector(".mini-feedback");
        if (correct) {
          score += 1;
          btn.classList.add("picked-ok");
          if (wordEl) wordEl.classList.add("ok");
          if (feedback) { feedback.textContent = "Correct"; feedback.classList.add("ok"); }
          status();
          timers.after(nextWord, 480);
        } else {
          lives -= 1;
          btn.classList.add("picked-wrong");
          if (wordEl) wordEl.classList.add("wrong");
          if (feedback) { feedback.textContent = isSeen ? "You'd seen this word" : "This was a new word"; feedback.classList.add("wrong"); }
          status();
          if (lives <= 0) { timers.after(() => ctx.finish(result()), 750); return; }
          timers.after(nextWord, 850);
        }
      }

      function result() {
        return {
          metricValue: `${score}`,
          metricLabel: "words correct",
          headline: score >= 20 ? "Great memory!" : "Session complete",
          correct: score,
          incorrect: 3 - lives,
          accuracy: score / Math.max(1, score + (3 - lives)),
          difficultyScore: 0.5,
          completedTrials: score + (3 - lives)
        };
      }

      ctx.setSnapshot(result);
      nextWord();
      return timers.clearAll;
    }
  },

  reaction: {
    label: "Reaction Time",
    start(ctx) {
      const timers = miniTimers();
      const trials = 25;
      let done = 0;
      const times = [];
      let state = "idle";
      let greenAt = 0;

      function waitTrial() {
        state = "waiting";
        ctx.setStatus(`Trial ${done + 1} of ${trials}`);
        ctx.stage.innerHTML = `<button class="mini-react waiting" id="mini-react" type="button"><span>Wait for green…</span></button>`;
        const el = ctx.stage.querySelector("#mini-react");
        el.addEventListener("click", () => onClick(el));
        timers.after(() => {
          if (state !== "waiting") return;
          state = "go";
          greenAt = performance.now();
          el.classList.remove("waiting");
          el.classList.add("go");
          el.querySelector("span").textContent = "Tap!";
        }, 1200 + Math.random() * 2800);
      }

      function onClick(el) {
        if (state === "waiting") {
          state = "early";
          el.className = "mini-react early";
          el.querySelector("span").textContent = "Too soon — tap to retry";
          return;
        }
        if (state === "early") { waitTrial(); return; }
        if (state === "go") {
          const ms = Math.round(performance.now() - greenAt);
          times.push(ms);
          done += 1;
          state = "result";
          el.className = "mini-react result";
          el.querySelector("span").textContent = `${ms} ms`;
          if (done >= trials) timers.after(finish, 900);
          else timers.after(waitTrial, 900);
        }
      }

      function finish() {
        const avg = Math.round(times.reduce((a, b) => a + b, 0) / times.length);
        ctx.finish({
          metricValue: `${avg} ms`,
          metricLabel: "average reaction",
          headline: avg < 300 ? "Lightning fast!" : "Session complete",
          sub: `Trials: ${times.join(", ")} ms`,
          correct: trials,
          incorrect: 0,
          accuracy: 1,
          avgAnswerSpeedMs: avg,
          difficultyScore: 0.5,
          completedTrials: trials
        });
      }

      ctx.setSnapshot(() => {
        if (!times.length) return null;
        const avg = Math.round(times.reduce((a, b) => a + b, 0) / times.length);
        return {
          metricValue: `${avg} ms`,
          metricLabel: "average reaction",
          sub: `Trials: ${times.join(", ")} ms`,
          correct: times.length,
          incorrect: 0,
          accuracy: 1,
          avgAnswerSpeedMs: avg,
          difficultyScore: 0.5,
          completedTrials: times.length
        };
      });
      waitTrial();
      return timers.clearAll;
    }
  },

  mentalmath: {
    label: "Mental Math",
    start(ctx) {
      const timers = miniTimers();
      const total = 20;
      let index = 0;
      let correct = 0;
      const times = [];
      let current = null;
      let shownAt = 0;
      let accepting = false;
      let entry = "";

      // --- item generators (validity rules ported from the Swift math engine) ---
      const rInt = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1));
      const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
      const digitSum = (n) => String(Math.abs(n)).split("").reduce((s, d) => s + Number(d), 0);
      const isPrime = (n) => { if (n < 2) return false; for (let i = 2; i * i <= n; i += 1) if (n % i === 0) return false; return true; };
      const isSquare = (n) => { const r = Math.round(Math.sqrt(n)); return r * r === n; };
      // Full property set for the odd-one-out ambiguity check.
      const props = [
        (n) => isPrime(n), (n) => isSquare(n), (n) => n >= 1 && (n & (n - 1)) === 0,
        (n) => n >= 10 && String(n) === String(n).split("").reverse().join(""),
        ...[3, 4, 5, 6, 7, 9].map((k) => (n) => n % k === 0),
        ...Array.from({ length: 27 }, (_, i) => (n) => digitSum(n) === i + 1)
      ];

      function arithmetic(level) {
        const op = level < 3 ? pick(["+", "−"]) : pick(["+", "−", "×"]);
        let a, b, answer;
        if (op === "×") { a = rInt(level < 5 ? 2 : 6, level < 5 ? 9 : 19); b = rInt(2, 9); answer = a * b; }
        else {
          const hi = level < 2 ? 9 : level < 4 ? 99 : 999;
          const lo = level < 2 ? 1 : 10;
          a = rInt(lo, hi); b = rInt(lo, hi);
          if (op === "−" && b > a) { const t = a; a = b; b = t; }
          answer = op === "+" ? a + b : a - b;
        }
        return { format: "typed", prompt: `${a} ${op} ${b}`, answer: String(answer) };
      }

      function verify(level) {
        const base = arithmetic(level);
        const truth = Number(base.answer);
        let shown = truth;
        if (Math.random() >= 0.5) {
          // A plausible slip, not a random number.
          const deltas = [1, -1, 2, -2, 10, -10].filter((d) => truth + d >= 0 && d !== 0);
          shown = truth + pick(deltas);
        }
        return { format: "truefalse", prompt: `${base.prompt} = ${shown}`, answer: shown === truth ? "true" : "false" };
      }

      function estimation(level) {
        for (let outer = 0; outer < 30; outer += 1) {
          const target = rInt(200, 800 + level * 700);
          const factorHi = 20 + level * 8;
          const sep = Math.max(80, 150 - (level - 1) * 8); // 15% → 8% floor, per-mille
          let correctOpt = null;
          for (let t = 0; t < 200 && !correctOpt; t += 1) {
            const a = rInt(5, factorHi);
            const b = Math.max(2, Math.round(target / a) + rInt(-2, 2));
            const v = a * b;
            if (Math.abs(v - target) * 1000 <= target * 50) correctOpt = { a, b, v }; // within 5%
          }
          if (!correctOpt) continue;
          const opts = [correctOpt];
          const want = level >= 6 ? 4 : 3;
          let tries = 0;
          while (opts.length < want && tries < 400) {
            tries += 1;
            const a = rInt(5, factorHi), b = rInt(5, factorHi), v = a * b;
            const dev = Math.abs(v - target) * 1000;
            if (dev >= target * sep && dev <= target * 600 && !opts.some((o) => o.v === v)) opts.push({ a, b, v });
          }
          if (opts.length < want) continue;
          miniShuffle(opts);
          return { format: "choice", prompt: `Closest to ${target.toLocaleString()}`, options: opts.map((o) => `${o.a} × ${o.b}`), correctIndex: opts.findIndex((o) => o === correctOpt) };
        }
        return arithmetic(level);
      }

      function unambiguous(nums, oddIndex) {
        // Exactly one number can be the odd one via some property the other four share.
        const valid = new Set();
        for (let j = 0; j < nums.length; j += 1) {
          for (const p of props) {
            let othersShare = true;
            for (let i = 0; i < nums.length; i += 1) { if (i !== j && !p(nums[i])) { othersShare = false; break; } }
            if (othersShare && !p(nums[j])) { valid.add(j); break; }
          }
        }
        return valid.size === 1 && valid.has(oddIndex);
      }

      function oddOneOut(level) {
        const hi = 60 + level * 60;
        const targetable = level < 3
          ? [(n) => n % 5 === 0, (n) => n % 3 === 0, isSquare]
          : [isPrime, isSquare, (n) => n >= 1 && (n & (n - 1)) === 0, (n) => n % 7 === 0];
        for (let attempt = 0; attempt < 80; attempt += 1) {
          const P = pick(targetable);
          const pool = [], others = [];
          for (let n = 10; n <= hi; n += 1) (P(n) ? pool : others).push(n);
          if (pool.length < 4 || others.length < 1) continue;
          const group = miniShuffle(pool.slice()).slice(0, 4);
          const odd = pick(others);
          const nums = miniShuffle([...group, odd]);
          const oddIndex = nums.indexOf(odd);
          if (unambiguous(nums, oddIndex)) return { format: "choice", prompt: "Which is the odd one out?", options: nums.map(String), correctIndex: oddIndex };
        }
        return arithmetic(level);
      }

      function makeItemRaw(level) {
        const r = Math.random();
        if (r < 0.4) return Math.random() < 0.7 ? arithmetic(level) : verify(level);
        if (r < 0.7) return estimation(level);
        return oddOneOut(level);
      }

      // At the opening levels the operand space is small (single digits), so 20
      // independent draws repeat a prompt more often than not. Re-roll a prompt
      // that has already appeared this session; give up after a bounded number
      // of tries so a narrow level can never hang the game.
      const usedPrompts = new Set();
      function makeItem(level) {
        let item = makeItemRaw(level);
        for (let tries = 0; tries < 24 && usedPrompts.has(item.prompt); tries += 1) {
          item = makeItemRaw(level);
        }
        usedPrompts.add(item.prompt);
        return item;
      }

      // --- flow + rendering ---
      function status() { ctx.setStatus(`Question ${Math.min(index + 1, total)} of ${total} · ${correct} correct`); }

      function nextQuestion() {
        if (index >= total) { finish(); return; }
        current = makeItem(1 + Math.floor(index / 2)); // level ramps 1 → 5
        entry = "";
        status();
        if (current.format === "typed") renderTyped();
        else if (current.format === "truefalse") renderChoices(["True", "False"], ["true", "false"]);
        else renderChoices(current.options, current.options.map((_, i) => i));
        shownAt = performance.now();
        accepting = true;
      }

      function renderTyped() {
        ctx.stage.innerHTML = `
          <div class="mm-stage">
            <div class="mm-prompt">${escapeHtml(current.prompt)} =</div>
            <div class="mm-entry" id="mm-entry">–</div>
            <div class="mini-keypad">
              ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button data-k="${n}" type="button">${n}</button>`).join("")}
              <button data-k="del" type="button">⌫</button>
              <button data-k="0" type="button">0</button>
              <button data-k="ok" class="ok" type="button">✓</button>
            </div>
          </div>`;
        const entryEl = ctx.stage.querySelector("#mm-entry");
        ctx.stage.querySelectorAll(".mini-keypad button").forEach((b) => {
          b.addEventListener("click", () => {
            if (!accepting) return;
            const k = b.dataset.k;
            if (k === "del") entry = entry.slice(0, -1);
            else if (k === "ok") { submitTyped(); return; }
            else if (entry.length < 6) entry += k;
            entryEl.textContent = entry || "–";
          });
        });
      }

      function submitTyped() {
        const ok = entry.length > 0 && entry === current.answer;
        if (entry.length === 0) return;
        judge(ok, () => {
          const el = ctx.stage.querySelector("#mm-entry");
          if (el) { el.textContent = entry; el.classList.add(ok ? "ok" : "wrong"); }
        });
      }

      function renderChoices(labels, values) {
        ctx.stage.innerHTML = `
          <div class="mm-stage">
            <div class="mm-prompt">${escapeHtml(current.prompt)}</div>
            <div class="mm-options">
              ${labels.map((label, i) => `<button class="mm-option" data-i="${i}" type="button">${escapeHtml(String(label))}</button>`).join("")}
            </div>
          </div>`;
        ctx.stage.querySelectorAll(".mm-option").forEach((btn, i) => {
          btn.addEventListener("click", () => {
            if (!accepting) return;
            const value = values[i];
            const ok = current.format === "truefalse" ? value === current.answer : value === current.correctIndex;
            judge(ok, () => {
              btn.classList.add(ok ? "ok" : "wrong");
              if (!ok) {
                const correctI = current.format === "truefalse" ? values.indexOf(current.answer) : current.correctIndex;
                ctx.stage.querySelector(`.mm-option[data-i="${correctI}"]`)?.classList.add("reveal");
              }
            });
          });
        });
      }

      function judge(ok, decorate) {
        if (!accepting) return;
        accepting = false;
        times.push(performance.now() - shownAt);
        if (ok) correct += 1;
        decorate();
        ctx.stage.querySelectorAll("button").forEach((b) => { b.disabled = true; });
        status();
        timers.after(() => { index += 1; nextQuestion(); }, 720);
      }

      function summary(answered) {
        const avg = times.length ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) : 0;
        return {
          metricValue: `${correct}/${answered}`,
          metricLabel: "correct",
          headline: correct >= 9 ? "Sharp!" : "Session complete",
          sub: avg ? `Avg ${avg} ms per answer` : "",
          correct,
          incorrect: answered - correct,
          accuracy: answered ? correct / answered : 0,
          avgAnswerSpeedMs: avg,
          difficultyScore: 0.5,
          completedTrials: answered
        };
      }

      function finish() { ctx.finish(summary(total)); }

      ctx.setSnapshot(() => (index > 0 ? summary(index) : null));
      nextQuestion();
      return timers.clearAll;
    }
  },
  fallacy: {
    label: "Spot the Fallacy",
    start(ctx) {
      const timers = miniTimers();
      let cancelled = false;
      const state = loadFallacyState();
      const stats = { correct: 0, incorrect: 0, times: [], score: 0, index: 0, items: [] };
      let itemShownAt = 0;
      let answered = false;

      ctx.setSnapshot(() => ({
        completedTrials: stats.correct + stats.incorrect,
        correct: stats.correct,
        incorrect: stats.incorrect,
        accuracy: (stats.correct + stats.incorrect) ? stats.correct / (stats.correct + stats.incorrect) : 0,
        avgAnswerSpeedMs: stats.times.length ? stats.times.reduce((a, b) => a + b, 0) / stats.times.length : null,
        metricValue: stats.score,
        metricLabel: "points",
        headline: "Ended early"
      }));

      ctx.stage.innerHTML = `<div class="fallacy-loading">Loading…</div>`;
      ensureFallacyBank().then(() => {
        if (cancelled || !miniActive || miniActive.id !== "fallacy") return;
        stats.items = buildFallacyRound(state);
        advance();
      }).catch(() => {
        if (!cancelled) ctx.stage.innerHTML = `<div class="mini-intro"><h2>Couldn't load</h2><p>Please try again.</p></div>`;
      });

      function advance() {
        if (cancelled) return;
        if (stats.index >= stats.items.length) return finish();
        renderItem(stats.items[stats.index]);
      }

      function renderItem(item) {
        if (cancelled) return;
        answered = false;
        itemShownAt = performance.now();
        ctx.setStatus(`Question ${stats.index + 1} of ${stats.items.length}`);
        const options = buildFallacyOptions(item);
        ctx.stage.innerHTML = `
          <div class="fallacy-item">
            <div class="fallacy-timer" aria-hidden="true"><span class="fallacy-timer-fill"></span></div>
            <p class="fallacy-question">What's wrong with this argument?</p>
            <blockquote class="fallacy-arg">${escapeHtml(item.text)}</blockquote>
            <div class="fallacy-options">
              ${options.map((o) => `<button class="fallacy-option" type="button" data-fallacy-answer="${escapeHtml(o.id)}">${escapeHtml(o.label)}</button>`).join("")}
            </div>
            <p class="fallacy-explain" hidden></p>
            <button class="mini-primary fallacy-next" type="button" hidden data-fallacy-next>Next</button>
          </div>`;
        // Start the soft timer bar (visual only; scoring uses the real elapsed time).
        const fill = ctx.stage.querySelector(".fallacy-timer-fill");
        requestAnimationFrame(() => { if (fill && !cancelled) fill.style.width = "100%"; });
        ctx.stage.querySelectorAll("[data-fallacy-answer]").forEach((btn) => {
          btn.addEventListener("click", () => onAnswer(item, btn.dataset.fallacyAnswer));
        });
      }

      function onAnswer(item, chosenId) {
        if (answered || cancelled) return;
        answered = true;
        const elapsed = performance.now() - itemShownAt;
        stats.times.push(elapsed);
        const correctId = item.is_valid_argument ? "valid" : item.answer;
        const isCorrect = chosenId === correctId;
        if (isCorrect) stats.correct += 1; else stats.incorrect += 1;
        // Score = base × time-decay (1 → 0.4 over 15 s) × tier multiplier.
        const decay = Math.max(0.4, 1 - (Math.min(elapsed, FALLACY_SOFT_TIMER_MS) / FALLACY_SOFT_TIMER_MS) * 0.6);
        const tierMult = 1 + (state.tier - 1) * 0.25;
        if (isCorrect) stats.score += Math.round(100 * decay * tierMult);
        updateFallacyTier(state, isCorrect);
        // Freeze the timer bar at its current width.
        const fill = ctx.stage.querySelector(".fallacy-timer-fill");
        if (fill) { const w = getComputedStyle(fill).width; fill.style.transition = "none"; fill.style.width = w; }
        ctx.stage.querySelectorAll(".fallacy-option").forEach((btn) => {
          btn.disabled = true;
          const id = btn.dataset.fallacyAnswer;
          if (id === correctId) btn.classList.add("is-correct");
          else if (id === chosenId) btn.classList.add("is-wrong");
        });
        // First time this fallacy has come up, name and define it here — doing
        // that before the question announced the answer, and even the "New
        // fallacy" heading gave away that the argument wasn't a valid one.
        const teachId = item.is_valid_argument ? null : item.answer;
        const teach = teachId && !fallacySeen(teachId) ? fallacyBank.meta[teachId] : null;
        if (teach) markFallacySeen(teachId);
        const explain = ctx.stage.querySelector(".fallacy-explain");
        if (explain) {
          explain.innerHTML = `<strong>${isCorrect ? "Correct." : "Not quite."}</strong> ${escapeHtml(item.explanation)}`
            + (teach ? `<span class="fallacy-teach-inline"><b>${escapeHtml(teach.name)}</b> — ${escapeHtml(teach.description)}</span>` : "");
          explain.classList.add(isCorrect ? "is-correct" : "is-wrong");
          explain.hidden = false;
        }
        const next = ctx.stage.querySelector("[data-fallacy-next]");
        if (next) {
          next.hidden = false;
          next.textContent = stats.index + 1 >= stats.items.length ? "Finish" : "Next";
          next.addEventListener("click", () => { stats.index += 1; advance(); });
        }
      }

      function finish() {
        const total = stats.correct + stats.incorrect;
        const accuracy = total ? stats.correct / total : 0;
        const avg = stats.times.length ? stats.times.reduce((a, b) => a + b, 0) / stats.times.length : null;
        ctx.finish({
          correct: stats.correct,
          incorrect: stats.incorrect,
          completedTrials: total,
          accuracy,
          avgAnswerSpeedMs: avg,
          difficultyScore: state.tier,
          metricValue: stats.score,
          metricLabel: "points",
          headline: accuracy >= 0.75 ? "Sharp thinking" : "Round complete",
          sub: `Tier ${state.tier} · ${stats.correct}/${Math.max(1, total)} correct`
        });
      }

      return () => { cancelled = true; timers.clearAll(); };
    }
  }
};

const exerciseSheetInfo = {
  nback: { type: "Working Memory", label: "N-Back", controls: ".nback-workbench > .controls" },
  mot: { type: "Attention", label: "3D MOT", controls: ".mot-controls" },
  rrt: { type: "Fluid Reasoning", label: "Relational Reasoning (RRT)", controls: ".rrt-controls" },
  cct: { type: "Cognitive Control", label: "Cognitive Control Training (CCT)", controls: ".cct-controls" },
  ufov: { type: "Processing Speed", label: "Useful Field of View (UFOV)", controls: ".ufov-controls" },
  ict: { type: "Inhibition", label: "Inhibitory Control (ICT)", controls: ".ict-controls" }
};
const exerciseSheetStartButtons = ["start-session", "start-mot-session", "start-rrt-session", "start-cct-session", "start-ufov-session", "start-ict-session"];
let exerciseSheetHome = null;
let exerciseSheetStarting = false;
let exerciseSheetCurrentId = null;

function openExerciseSheet(exerciseId) {
  const info = exerciseSheetInfo[exerciseId];
  const sheet = elements.exerciseSheet;
  if (!info || !sheet || typeof sheet.showModal !== "function") return;
  exerciseSheetCurrentId = exerciseId;
  const howto = document.querySelector("#exercise-sheet-howto");
  // "How it works" only shows for exercises that have a tutorial.
  if (howto) howto.hidden = !exerciseIntros[exerciseId];
  const controls = document.querySelector(info.controls);
  if (!controls) return;
  restoreExerciseSheetControls();
  exerciseSheetHome = { controls, parent: controls.parentElement, nextSibling: controls.nextElementSibling };
  elements.exerciseSheetType.textContent = info.type;
  elements.exerciseSheetTitle.textContent = info.label;
  elements.exerciseSheetContent.appendChild(controls);
  exerciseSheetStarting = false;
  sheet.scrollTop = 0;
  if (!sheet.open) sheet.showModal();
}

function restoreExerciseSheetControls() {
  if (!exerciseSheetHome) return;
  const { controls, parent, nextSibling } = exerciseSheetHome;
  exerciseSheetHome = null;
  if (nextSibling) parent.insertBefore(controls, nextSibling);
  else parent.appendChild(controls);
}

function showHome() {
  if (session.running || session.countingDown || mot.running || rrt.running || cct.running || ufov.running || ict.running) return;
  elements.appShell.classList.remove(...sectionResetClasses);
  elements.appShell.classList.add("home-open");
  setActiveTab("home");
  elements.pageTitle.textContent = "Home";
  elements.pageLede.textContent = "Your daily streak and training pulse.";
  renderHomePage();
}

function showFriendsPage() {
  if (session.running || session.countingDown || mot.running || rrt.running || cct.running || ufov.running || ict.running) return;
  elements.appShell.classList.remove(...sectionResetClasses);
  elements.appShell.classList.add("friends-open");
  setActiveTab("friends");
  elements.pageTitle.textContent = "Friends";
  elements.pageLede.textContent = "";
  renderFriendsPage();
  refreshSocialHubFriends();
}

// Category chips under the Routines box that filter the standalone exercises
// to a single tag. Built from the cards' own "exercise-type" labels so it stays
// in sync as exercises are added or removed.
// Legacy hub (web only): the original flat card list with tag chips. Kept
// verbatim so the web build behaves exactly as it did before the native
// redesign — see the mode gate in initExerciseHub().
function initExerciseTagFilter() {
  const page = document.querySelector(".exercise-page");
  if (!page) return;
  if (page.querySelector("#lib-grid")) return; // the library has its own filters
  if (page.querySelector(".exercise-tag-filter")) return; // already built — keep it
  const heading = page.querySelector(".exercise-heading");
  const cards = [...page.querySelectorAll(".exercise-card")];
  if (!heading || cards.length === 0) return;
  const cardTag = (card) => card.querySelector(".exercise-type")?.textContent.trim() || "";

  const tags = [];
  cards.forEach((card) => {
    const tag = cardTag(card);
    if (tag && !tags.includes(tag)) tags.push(tag);
  });
  if (tags.length < 2) return; // nothing to filter by

  const bar = document.createElement("div");
  bar.className = "exercise-tag-filter";
  bar.setAttribute("aria-label", "Filter exercises by category");

  const makeChip = (label, value) => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "exercise-tag-chip";
    chip.dataset.tag = value;
    chip.textContent = label;
    return chip;
  };
  bar.append(makeChip("All", "__all__"));
  tags.forEach((tag) => bar.append(makeChip(tag, tag)));
  heading.insertAdjacentElement("afterend", bar);

  let active = "__all__";
  const apply = () => {
    cards.forEach((card) => {
      card.classList.toggle("tag-hidden", active !== "__all__" && cardTag(card) !== active);
    });
    bar.querySelectorAll(".exercise-tag-chip").forEach((chip) => {
      const on = chip.dataset.tag === active;
      chip.classList.toggle("active", on);
      chip.setAttribute("aria-pressed", String(on));
    });
  };

  bar.addEventListener("click", (event) => {
    const chip = event.target.closest(".exercise-tag-chip");
    if (!chip) return;
    // Tapping the already-active tag clears the filter back to All.
    active = (active === chip.dataset.tag && chip.dataset.tag !== "__all__") ? "__all__" : chip.dataset.tag;
    apply();
  });
  apply();
}

// --- Train hub -------------------------------------------------------------
// Cards render from the catalogue rather than hand-written markup, so the minutes
// and coins on a tile can't drift away from what the session actually pays.
// Every exercise is browsable in one pass now; the domain sections do the
// sorting and Routines has its own tile above them.
function trainModePool() {
  return trainingCatalog;
}
function trainDomainsFor(entries) {
  const domains = trainingDomainOrder.filter((domain) => entries.some((entry) => entry.domain === domain));
  entries.forEach((entry) => { if (!domains.includes(entry.domain)) domains.push(entry.domain); });
  return domains;
}

function trainCardHtml(entry) {
  const coins = catalogCoins(entry);
  const openAttr = entry.open === "mini" ? `data-open-mini="${entry.id}"` : `data-open-exercise="${entry.id}"`;
  // Coins are a play-mode feature; the web build shows duration only.
  const paysCoins = cogniUiMode === "play" && coins > 0;
  const coinPill = paysCoins
    ? `<span class="train-card-coins"><img src="assets/cogni-coin-23.png" alt="" aria-hidden="true">${coins}</span>`
    : "";
  const spoken = `${entry.minutes} minute${entry.minutes === 1 ? "" : "s"}`;
  const label = paysCoins ? `${entry.name}, ${spoken}, ${coins} coins` : `${entry.name}, ${spoken}`;
  // data-domain drives the icon tint, so a card carries its domain colour
  // wherever it renders — the hub rails and Home's recommendations alike.
  return `<article class="train-card" data-domain="${escapeHtml(entry.domain)}" ${openAttr} tabindex="0" role="button" aria-label="${escapeHtml(label)}">
      <span class="train-card-icon" aria-hidden="true">${trainSvg(trainIconPaths[entry.icon] ?? trainIconPaths.grid)}</span>
      <span class="train-card-body">
        <span class="train-card-name">${escapeHtml(entry.name)}</span>
        <span class="train-card-meta">
          <span class="train-card-time">${trainSvg(`<circle cx="12" cy="13" r="7.6"/><path d="M12 9.4V13l2.6 1.6M9.6 2.5h4.8"/>`)}${entry.minutes} min</span>
          ${coinPill}
        </span>
      </span>
      <span class="train-card-chevron" aria-hidden="true">${trainSvg(`<path d="m9.5 6 6 6-6 6"/>`)}</span>
    </article>`;
}

function renderTrainSections() {
  const host = document.querySelector("#train-sections");
  const empty = document.querySelector("#train-empty");
  if (!host) return;
  const entries = trainModePool()
    .filter((entry) => trainFocus === "__all__" || entry.domain === trainFocus);
  const html = trainDomainsFor(entries).map((domain) => {
    const items = entries.filter((entry) => entry.domain === domain);
    if (items.length === 0) return "";
    return `<section class="train-section" data-domain="${escapeHtml(domain)}">
        <h3 class="train-section-head">
          <span class="train-section-icon" aria-hidden="true">${trainSvg(trainDomainIcons[domain] ?? trainDomainIcons.Focus)}</span>
          ${escapeHtml(domain)}
        </h3>
        <div class="train-rail">${items.map(trainCardHtml).join("")}</div>
      </section>`;
  }).join("");
  host.innerHTML = html;
  if (empty) empty.hidden = html !== "";
}

function renderTrainFocusOptions() {
  const select = document.querySelector("#train-focus-select");
  if (!select) return;
  const domains = trainDomainsFor(trainModePool());
  // Switching modes can strand a focus that no longer exists — fall back to All.
  if (trainFocus !== "__all__" && !domains.includes(trainFocus)) trainFocus = "__all__";
  select.innerHTML = [`<option value="__all__">All</option>`]
    .concat(domains.map((domain) => `<option value="${escapeHtml(domain)}">${escapeHtml(domain)}</option>`))
    .join("");
  select.value = trainFocus;
}

function openTrainCard(card) {
  if (card.dataset.openMini) openMiniExercise(card.dataset.openMini);
  else if (card.dataset.openExercise) openExerciseById(card.dataset.openExercise);
}

function initTrainHub() {
  const page = document.querySelector(".exercise-page");
  if (!page) return;
  renderTrainFocusOptions();
  renderTrainSections();
  // Delegated so re-rendering a rail never drops its handlers.
  page.addEventListener("click", (event) => {
    const card = event.target.closest(".train-card");
    if (card) openTrainCard(card);
  });
  page.addEventListener("keydown", (event) => {
    if (!["Enter", " "].includes(event.key)) return;
    const card = event.target.closest(".train-card");
    if (!card) return;
    event.preventDefault();
    openTrainCard(card);
  });
  document.querySelector("#train-focus-select")?.addEventListener("change", (event) => {
    trainFocus = event.target.value;
    renderTrainSections();
  });
}

function showExerciseHub() {
  if (session.running || session.countingDown || mot.running || rrt.running || cct.running || ufov.running || ict.running) return;
  showPendingSessionCoinFloat();
  elements.appShell.classList.remove(...sectionResetClasses);
  elements.appShell.classList.add("exercises-open");
  // Keep whichever hub this build uses populated.
  if (cogniUiMode === "play") renderTrainSections(); else initExerciseTagFilter();
  setActiveTab("exercises");
  elements.pageTitle.textContent = "Exercises";
  elements.pageLede.textContent = "Every exercise is open, at every difficulty, as often as you like.";
  elements.start.disabled = false;
  elements.quit.disabled = true;
  elements.startMot.disabled = false;
  elements.quitMot.disabled = true;
  elements.startRrt.disabled = false;
  elements.quitRrt.disabled = true;
  elements.startCct.disabled = false;
  elements.quitCct.disabled = true;
  elements.startUfov.disabled = false;
  elements.quitUfov.disabled = true;
  elements.startIct.disabled = false;
  elements.quitIct.disabled = true;
  updateResponseButtons();
}

function showStatistics(view = "overview") {
  if (!requireAuth("Sign in to see your stats and progress.")) return;
  if (session.running || session.countingDown || mot.running || rrt.running || cct.running || ufov.running || ict.running) return;
  brainView = view === "progress" ? "progress" : "overview";
  elements.appShell.classList.remove(...sectionResetClasses);
  elements.appShell.classList.add("profile-open");
  setActiveTab("statistics");
  elements.pageTitle.textContent = "My brain";
  elements.pageLede.textContent = "";
  selectedProfileView = "profile";
  profileEditorOpen = false;
  renderProfile();
}

// Every section class the shell can carry, in one place. This list used to be
// copy-pasted into a dozen show* functions, and adding Community and About to
// only some of the copies meant navigating away from Community left its panels
// on screen over the next page. Derive, never duplicate.
const sectionOpenClasses = [
  "community-open", "battle-open", "plan-open", "home-open", "friends-open", "dashboard-open",
  "exercises-open", "nback-open", "mot-open", "rrt-open", "cct-open", "ufov-open",
  "ict-open", "assessments-open", "stats-open", "profile-open", "placeholder-open",
  "leaderboard-open", "coach-open", "screentime-open", "studies-open"
];
// Cleared when moving between pages, but not when opening an exercise's own
// settings screen — that is a step within the exercise, not a page change.
const gameActiveClasses = [
  "game-active", "nback-game-active", "mot-game-active", "rrt-game-active",
  "cct-game-active", "ufov-game-active", "ict-game-active"
];
const sectionResetClasses = [...sectionOpenClasses, ...gameActiveClasses];

function showScreenTime() {
  if (!requireAuth("Sign in to see your screen time.")) return;
  if (session.running || session.countingDown || mot.running || rrt.running || cct.running || ufov.running || ict.running) return;
  elements.appShell.classList.remove(...sectionResetClasses);
  elements.appShell.classList.add("screentime-open");
  setActiveTab("screentime");
  elements.pageTitle.textContent = "Screen Time";
  elements.pageLede.textContent = "Trade a few scrolling minutes for focused ones.";
  renderScreenTime();
}

// --- Screen Time: minutes reclaimed into focused training ----------------
function renderScreenTime() {
  const page = document.querySelector(".screentime-page");
  if (!page) return;
  page.classList.remove("page-locked");
  page.innerHTML = `<div class="screentime-unavailable"><p>Feature not available currently.</p></div>`;
  // Nothing to sell while the feature is switched off — an upgrade card over a
  // notice saying it doesn't work would be selling something undeliverable.
  // The native build still gates it, since Screen Time is a paid feature there
  // once renderScreenTimeLegacy is switched back on.
  if (cogniUiMode === "play") {
    applyPagePaywall(page, {
      title: "Upgrade to unlock Screen Time",
      body: "Turn focused training into real screen-time budget — included with Basic and Pro."
    });
  }
}

function renderScreenTimeLegacy() {
  const page = document.querySelector(".screentime-page");
  if (!page) return;
  const progress = loadExerciseProgress();
  const ids = ["nback", "rrt", "cct", "ict", "mot", "ufov"];
  const today = new Date();
  const todayMin = trainingMinutesForDate(progress, ids, localDateKey(today));
  let weekMin = 0;
  for (let i = 0; i < 7; i += 1) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    weekMin += trainingMinutesForDate(progress, ids, localDateKey(d));
  }
  const goal = 15;
  const pct = Math.min(100, Math.round((todayMin / goal) * 100));

  page.innerHTML = `
    <div class="screentime-ring-card">
      <div class="screentime-ring" style="--pct: ${pct}">
        <div class="screentime-ring-inner">
          <strong>${todayMin}<span>min</span></strong>
          <span>focused today</span>
        </div>
      </div>
      <div class="screentime-ring-copy">
        <h2>${todayMin >= goal ? "Goal reached" : `${goal - todayMin} min to your goal`}</h2>
        <p>Every focused minute here is a minute not lost to a feed. Aim for ${goal} minutes a day.</p>
        <button class="screentime-train-cta" type="button" data-screentime-train>Train now</button>
      </div>
    </div>

    <div class="screentime-stats">
      <div class="screentime-stat"><strong>${weekMin}<span>min</span></strong><span>this week</span></div>
      <div class="screentime-stat"><strong>${Math.round(weekMin / 7)}<span>min</span></strong><span>daily average</span></div>
      <div class="screentime-stat"><strong>${Math.max(0, Math.round(calculateDailyTrainingStreak(progress, ids)))}</strong><span>day streak</span></div>
    </div>
  `;
}

function handleScreenTimePageClick(event) {
  if (event.target.closest("[data-screentime-train]")) showExerciseHub();
}

function handleProfilePageClick(event) {
  const viewButton = event.target.closest("[data-profile-view]");
  const timeframeButton = event.target.closest("[data-profile-timeframe]");
  const exerciseButton = event.target.closest("[data-profile-exercise]");
  const editButton = event.target.closest("[data-profile-edit]");
  const cancelEditButton = event.target.closest("[data-profile-edit-cancel]");
  if (event.target.closest("[data-profile-take-test]")) { showAssessments(); return; }
  if (event.target.closest("[data-data-unlock]")) { openPricingModal(); return; }
  if (event.target.closest("[data-profile-avatar-pick]")) { elements.profilePage.querySelector("[data-profile-avatar-file]")?.click(); return; }
  if (event.target.closest("[data-profile-avatar-remove]")) {
    const existing = loadUserProfile();
    saveUserProfile({ ...existing, avatarImage: "", avatarCleared: true });
    syncSocialProfileQuietly();
    syncRailAccount();
    renderProfile();
    return;
  }
  if (editButton) {
    if (cogniUiMode === "pro") { openProfileEditDialog(); return; }
    profileEditorOpen = true;
    renderProfile();
    return;
  }
  if (cancelEditButton) {
    profileEditorOpen = false;
    renderProfile();
    return;
  }
  if (viewButton) {
    selectedProfileView = viewButton.dataset.profileView;
    if (selectedProfileView !== "profile") profileEditorOpen = false;
    keepScroll(renderProfile);
    return;
  }
  const calNav = event.target.closest("[data-cal-nav]");
  if (calNav) {
    const today = new Date();
    if (!profileCalendarMonth) profileCalendarMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    const delta = calNav.dataset.calNav === "next" ? 1 : -1;
    const next = new Date(profileCalendarMonth.getFullYear(), profileCalendarMonth.getMonth() + delta, 1);
    // Don't page past the current month.
    if (!(next.getFullYear() > today.getFullYear() || (next.getFullYear() === today.getFullYear() && next.getMonth() > today.getMonth()))) {
      profileCalendarMonth = next;
      renderProfile();
    }
    return;
  }
  if (timeframeButton) {
    selectedProfileTimeframe = timeframeButton.dataset.profileTimeframe;
    keepScroll(renderProfile);
    return;
  }
  if (exerciseButton) {
    selectedProfileExercise = exerciseButton.dataset.profileExercise;
    keepScroll(renderProfile);
  }
}

function handleProfilePageSubmit(event) {
  const form = event.target.closest("[data-profile-edit-form]");
  if (!form) return;
  event.preventDefault();
  saveProfileName(form.querySelector("[name='profileName']")?.value);
  profileEditorOpen = false;
  renderProfile();
}

function saveProfileName(value) {
  const existing = loadUserProfile();
  const name = String(value ?? "").trim().slice(0, 30) || profileDisplayName(existing);
  // Keep the social handle stable; only the display name is user-editable.
  const handle = normalizeProfileHandle(existing.handle);
  const avatarInitial = normalizeProfileAvatar(name, handle);
  saveUserProfile({ ...existing, handle, name, avatarInitial });
  syncSocialProfileQuietly();
  renderAccountMenu();
  syncRailAccount();
}

// Web: Edit profile is a dialog (owner, 2026-12-15: the inline swap of the hero
// was ugly and jumped). Photo, display name, the handle shown as fixed; it fades
// and lifts in, and fades out on Cancel, Esc, a backdrop click or Save.
function profileEditDialogHtml(userProfile, name) {
  const handle = normalizeProfileHandle(userProfile.handle);
  const initial = normalizeProfileAvatar(userProfile.avatarInitial, handle);
  const image = normalizeProfileAvatarImage(userProfile.avatarImage);
  const close = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
  return `
    <form class="pe-card" data-pe-form novalidate>
      <header class="pe-head">
        <h2 id="profile-edit-title">Edit profile</h2>
        <button class="pe-close" data-pe-cancel type="button" aria-label="Close">${close}</button>
      </header>
      <div class="pe-photo">
        <span class="pe-avatar">${renderProfileAvatarContent({ avatarImage: image, initial })}</span>
        <div class="pe-photo-actions">
          <button class="pe-ghost" data-pe-photo type="button">${image ? "Change photo" : "Upload photo"}</button>
          ${image ? '<button class="pe-link" data-pe-remove type="button">Remove</button>' : ""}
        </div>
        <input type="file" accept="image/*" data-pe-file hidden>
      </div>
      <label class="pe-field">
        <span>Display name</span>
        <input name="profileName" type="text" value="${escapeHtml(name)}" autocomplete="name" spellcheck="false" maxlength="30">
      </label>
      <p class="pe-hint">Your handle ${escapeHtml(handle)} stays the same.</p>
      <div class="pe-actions">
        <button class="pe-ghost" data-pe-cancel type="button">Cancel</button>
        <button class="pe-save" type="submit">Save</button>
      </div>
    </form>`;
}

function fillProfileEditDialog(dialog, { keepName = false } = {}) {
  const typed = keepName ? dialog.querySelector("[name='profileName']")?.value : null;
  const profile = loadUserProfile();
  dialog.innerHTML = profileEditDialogHtml(profile, typed ?? profileDisplayName(profile));
}

function closeProfileEditDialog() {
  const dialog = document.querySelector("#profile-edit-dialog");
  if (!dialog?.open || dialog.classList.contains("is-closing")) return;
  if (uiReduceMotion()) { dialog.close(); return; }
  dialog.classList.add("is-closing");
  window.setTimeout(() => { dialog.classList.remove("is-closing"); dialog.close(); }, 150);
}

function openProfileEditDialog() {
  let dialog = document.querySelector("#profile-edit-dialog");
  if (!dialog) {
    dialog = document.createElement("dialog");
    dialog.id = "profile-edit-dialog";
    dialog.className = "profile-edit-dialog";
    dialog.setAttribute("aria-labelledby", "profile-edit-title");
    document.body.appendChild(dialog);
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog || event.target.closest("[data-pe-cancel]")) { closeProfileEditDialog(); return; }
      if (event.target.closest("[data-pe-photo]")) { dialog.querySelector("[data-pe-file]")?.click(); return; }
      if (event.target.closest("[data-pe-remove]")) {
        saveUserProfile({ ...loadUserProfile(), avatarImage: "", avatarCleared: true });
        syncSocialProfileQuietly();
        syncRailAccount();
        renderProfile();
        fillProfileEditDialog(dialog, { keepName: true });
      }
    });
    dialog.addEventListener("change", (event) => {
      const input = event.target.closest("[data-pe-file]");
      if (!input) return;
      const file = input.files?.[0];
      input.value = "";
      handleProfileAvatarFile(file).then(() => { if (dialog.open) fillProfileEditDialog(dialog, { keepName: true }); });
    });
    dialog.addEventListener("submit", (event) => {
      event.preventDefault();
      saveProfileName(dialog.querySelector("[name='profileName']")?.value);
      renderProfile();
      closeProfileEditDialog();
    });
    dialog.addEventListener("cancel", (event) => { event.preventDefault(); closeProfileEditDialog(); });
  }
  fillProfileEditDialog(dialog);
  dialog.classList.remove("is-closing");
  if (!dialog.open) dialog.showModal();
  const input = dialog.querySelector("[name='profileName']");
  input?.focus();
  input?.select();
}

function renderProfile() {
  if (!elements.profilePage) return;
  elements.profilePage.classList.remove("page-locked");
  const exerciseIds = ["nback", "rrt", "cct", "ict"];
  const labels = {
    nback: "N-Back",
    rrt: "Relational Reasoning (RRT)",
    cct: "Cognitive Control (CCT)",
    ict: "Inhibitory Control (ICT)"
  };
  // Compact abbreviations for the 4-up picker cards; full names go in the header.
  const shortLabels = { nback: "N-Back", rrt: "RRT", cct: "CCT", ict: "ICT" };
  if (!exerciseIds.includes(selectedProfileExercise)) selectedProfileExercise = "nback";
  if (!["daily", "weekly", "monthly", "all"].includes(selectedProfileTimeframe)) selectedProfileTimeframe = "daily";
  if (!["profile", "data"].includes(selectedProfileView)) selectedProfileView = "profile";

  const progress = loadExerciseProgress();
  const userProfile = loadUserProfile();
  const allSessions = progress.sessions ?? [];
  const allOverview = formatExerciseProgress(progressFromSessions(allSessions));
  const profileStats = {
    currentStreak: calculateDailyTrainingStreak(progress, exerciseIds),
    cogniXp: Math.max(0, Math.round(loadXpProgress().totalXp))
  };
  const sessions = filteredProgressSessions(progress, null, selectedProfileTimeframe);
  const overview = formatExerciseProgress(progressFromSessions(sessions));
  const exerciseStats = exerciseIds.map((exerciseId) => {
    const exerciseSessions = filteredProgressSessions(progress, exerciseId, selectedProfileTimeframe);
    return {
      id: exerciseId,
      label: shortLabels[exerciseId],
      sessions: exerciseSessions,
      progress: formatExerciseProgress(progressFromSessions(exerciseSessions)),
      averageWeight: averageSessionWeight(exerciseSessions)
    };
  });
  const selectedSessions = filteredProgressSessions(progress, selectedProfileExercise, selectedProfileTimeframe);
  const selectedProgress = formatExerciseProgress(progressFromSessions(selectedSessions));
  const latestSession = selectedSessions.at(-1) ?? null;
  const latestWeight = latestSession ? sessionDifficultyWeight(latestSession) : { overall: 0, factors: [] };
  const timeframeTitle = "Review";

  // Web: one page — identity, then activity beside training shape, then the
  // record. The data-view styles apply to the whole page. Native keeps its switch.
  const combined = cogniUiMode === "pro";
  elements.profilePage.dataset.selectedProfileView = combined ? "data" : selectedProfileView;
  elements.profilePage.classList.toggle("is-combined", combined);
  const brainOverview = combined && brainView !== "progress";
  const brainProgress = combined && brainView === "progress";
  elements.profilePage.innerHTML = `
    ${brainProgress ? "" : combined ? `
      <section class="profile-simple-panel brain-overview" aria-label="Profile overview">
        ${renderBrainHero(userProfile, profileStats)}
        <div class="checkin-host" id="checkin-host">${checkinCardHtml()}</div>
        ${renderBrainPromo()}
        ${renderProfileYearGrid(progress)}
        ${renderProfileHexagon(allSessions)}
        ${worldCardHtml()}
      </section>
    ` : `<div class="profile-view-switch" aria-label="Profile pages">
      ${["profile", "data"].map((view) => `
        <button class="${view === selectedProfileView ? "active" : ""}" data-profile-view="${view}" type="button" aria-pressed="${view === selectedProfileView ? "true" : "false"}">${view === "profile" ? "Profile" : `Data <span class="cogni-tag is-pro">Pro</span>`}</button>
      `).join("")}
    </div>`}

    ${brainOverview ? "" : !combined && selectedProfileView === "profile" ? `
      <section class="profile-simple-panel" aria-label="Profile overview">
        ${renderProfileIdentity(userProfile, profileStats)}
        ${cogniUiMode === "pro" ? "" : renderProfileHexagon(allSessions)}
        ${renderProfileCompletionCalendar(progress, exerciseIds)}
        ${renderProfileImprovementSection(allSessions)}
      </section>
    ` : `
      ${combined ? insightsHtml(allSessions) : ""}
      <section class="profile-board" aria-label="${escapeHtml(timeframeTitle)} stats">
        <div class="profile-board-header">
          <div>
            <p class="exercise-type">${combined ? "Exercises" : "Training overview"}</p>
            <h2>${combined ? "Training record" : escapeHtml(timeframeTitle)}</h2>
          </div>
          <div class="profile-timeframe-control" aria-label="Profile timeframe">
            ${["daily", "weekly", "monthly", "all"].map((timeframe) => `
              <button class="${timeframe === selectedProfileTimeframe ? "active" : ""}" data-profile-timeframe="${timeframe}" type="button" aria-pressed="${timeframe === selectedProfileTimeframe ? "true" : "false"}">${({ daily: "Day", weekly: "Week", monthly: "Month", all: "All time" })[timeframe]}</button>
            `).join("")}
          </div>
        </div>
        <div class="profile-overview">
          ${profileOverviewMetric("Training time", `${overview.durationMinutes} min`, `${overview.completedTrials} completed trials`)}
          ${profileOverviewMetric("Sessions", overview.sessions, overview.sessions === 1 ? "one saved session" : "saved sessions")}
          ${profileOverviewMetric("Accuracy", `${Math.round(overview.accuracy * 100)}%`, "across all exercises")}
          ${profileOverviewMetric("Avg settings weight", formatWeight(averageSessionWeight(sessions).overall), "difficulty from saved settings")}
        </div>
      </section>

      <section class="profile-exercise-section" aria-label="Exercise progress">
        <div class="profile-section-heading">
          <div><p class="exercise-type">Exercises</p><h2>Progress by exercise</h2></div>
          <span>${formatTimeframeLabel(selectedProfileTimeframe)}</span>
        </div>
        <div class="profile-exercise-list">
          ${exerciseStats.map((item) => `
            <button class="profile-exercise-card ${item.id === selectedProfileExercise ? "active" : ""}" data-profile-exercise="${item.id}" type="button">
              <span>${escapeHtml(item.label)}</span>
              <strong>${Math.round(item.progress.accuracy * 100)}%</strong>
              <small>${item.progress.sessions} sessions · ${formatWeight(item.averageWeight.overall)} weight</small>
            </button>
          `).join("")}
        </div>
      </section>

      <section class="profile-detail-section" aria-label="${escapeHtml(labels[selectedProfileExercise])} detail">
        <div class="profile-section-heading">
          <div><p class="exercise-type">${escapeHtml(labels[selectedProfileExercise])}</p><h2>Improvement and difficulty</h2></div>
        </div>
        <div class="profile-detail-summary">
          ${profileDetailMetric("Performance", `${Math.round(selectedProgress.accuracy * 100)}%`, profileAccuracyChange(selectedSessions))}
          ${profileDetailMetric("Settings weight", formatWeight(averageSessionWeight(selectedSessions).overall), profileWeightChange(selectedSessions))}
          ${profileDetailMetric("Answer speed", formatSpeed(selectedProgress.avgAnswerSpeedMs), `${selectedProgress.sessions} recorded sessions`)}
        </div>
        ${renderProfileTrend(selectedSessions)}
        <div class="profile-weight-breakdown">
          <div><span>Latest settings weight</span><strong>${formatWeight(latestWeight.overall)}</strong></div>
          ${latestSession
            ? `<p>Each bar shows how much that setting contributed to this session's difficulty.</p>
               <div class="profile-factor-list">${latestWeight.factors.map((item) => `
                 <div><span>${escapeHtml(item.label)}</span><i><b style="width: ${Math.round(item.value * 100)}%"></b></i><strong>${Math.round(item.value * 100)}</strong></div>
               `).join("")}</div>`
            : `<p>Complete a session to see the settings weight and its breakdown here.</p>`}
        </div>
      </section>
    `}
  `;
  // Web: Data is locked for free members (owner, 2026-12-15); the record sits
  // blurred and inert behind the Cogni Pro card.
  if (brainOverview) { mountCheckin(elements.profilePage); mountWorldCard(elements.profilePage); }
  if (brainProgress && !dataTabUnlocked()) {
    elements.profilePage.innerHTML = `<div class="data-locked"><div class="data-locked-preview" aria-hidden="true" inert>${elements.profilePage.innerHTML}</div>${dataLockCardHtml()}</div>`;
  }
  // Web: the profile itself (identity, shape, friends) is free and social; the
  // Data view is the saved record, which is what Pro buys.
  if (cogniUiMode === "pro") { /* the whole profile is free on web */ } else
  applyPagePaywall(elements.profilePage, {
    title: cogniUiMode === "pro" ? "Your record, kept" : "Upgrade to access your statistics",
    body: cogniUiMode === "pro"
      ? "Every session saved, trends by ability and per-exercise breakdowns in one place. Included with Cogni Pro."
      : "Your full cognition profile, trends and per-exercise breakdowns — included with Basic and Pro."
  });
  if (elements.profilePage.classList.contains("page-locked")) {
    // Native goes straight to the offer rather than making you tap "See plans".
    if (cogniUiMode === "play") {
      paywallReturnTab = previousTabId;
      openPricingModal();
    }
    return;
  }
  updateSegmentedControls();
  window.requestAnimationFrame(updateSegmentedControls);
}

// My brain › Overview (web): the ASCII brain turning above the name, the
// numbers under it, then the year of training. Edit profile opens a dialog.
function renderBrainHero(userProfile, stats) {
  const handle = normalizeProfileHandle(userProfile.handle);
  return `
    <div class="brain-hero">
      <pre class="ascii-brain" id="ascii-brain" aria-hidden="true"></pre>
      <h2 class="brain-name">${escapeHtml(profileDisplayName(userProfile))}</h2>
      <p class="brain-handle">${escapeHtml(handle)}</p>
      ${renderBrainStats(stats)}
      <button class="brain-edit" data-profile-edit type="button">Edit profile</button>
    </div>
  `;
}

function brainIqSummary() {
  const latest = loadCatSessions()[0] ?? null;
  const status = battleStatus();
  return {
    iq: status?.iq_score ?? latest?.score ?? null,
    pct: status?.iq_percentile ?? latest?.percentile ?? null
  };
}

function renderBrainStats(stats) {
  const { iq, pct } = brainIqSummary();
  const unlocked = measurementReportUnlocked();
  const cells = [];
  if (iq) cells.push(`<div><strong>${lockedValue(Math.round(iq), unlocked)}</strong><span>${pct && unlocked ? `IQ · top ${Math.max(1, Math.round(100 - pct))}%` : "IQ"}</span></div>`);
  cells.push(`<div><strong>${Math.max(0, Math.round(stats.currentStreak ?? 0))}</strong><span>Day streak</span></div>`);
  cells.push(`<div><strong>${Math.max(0, Math.round(stats.cogniXp ?? 0)).toLocaleString()}</strong><span>Cogni XP</span></div>`);
  return `<div class="brain-stats" aria-label="Profile stats">${cells.join("")}</div>`;
}

// Brain age: an estimate shown on My brain once a measurement and the age band
// from the about-you survey both exist. Product choice, not a clinical scale:
// the age-sensitive indices (fluid reasoning, visual-spatial, working memory,
// speed) are read as an IQ-scale score where 100 is typical for the person's
// age band, and every 15 points (one SD) moves the estimate 6 years, capped at
// 10 years either way. Falls back to the full-scale score when no index exists.
const BRAIN_AGE_BAND_MID = { u18: 16, "18-24": 21, "25-34": 30, "35-44": 40, "45-54": 50, "55-64": 60, "65+": 70 };
const BRAIN_AGE_BAND_LABEL = { u18: "under 18", "18-24": "18–24", "25-34": "25–34", "35-44": "35–44", "45-54": "45–54", "55-64": "55–64", "65+": "65+" };
function brainAgeEstimate() {
  const latest = loadCatSessions()[0] ?? null;
  const band = loadSurvey()?.age ?? null;
  const mid = BRAIN_AGE_BAND_MID[band];
  if (!latest || !mid) return null;
  const fluid = ["fri", "vsi", "wmi", "psi"]
    .map((key) => latest.indices?.[key]?.score)
    .filter((score) => Number.isFinite(score));
  const score = fluid.length ? fluid.reduce((sum, value) => sum + value, 0) / fluid.length : Number(latest.score);
  if (!Number.isFinite(score)) return null;
  const shift = Math.max(-10, Math.min(10, -((score - 100) / 15) * 6));
  return { age: Math.max(10, Math.round(mid + shift)), band, mid, takenAt: latest.completedAt ?? null };
}

// Between Edit profile and Activity: the measurement, sold by one number. The
// brain age stays blurred (digits rolling under the blur) until a sitting and
// an age band exist; after that it shows the estimate and offers a retake.
// The measurement box's floating sibling (owner, 2026-12-15): on every page but
// My brain, a card in the bottom-right corner with the same travelling-light
// ring. The brain age sits blurred with rolling digits until a sitting and the
// age band reveal it; then it shows the number and opens My brain. CSS hides it
// on the landing, in exercises and during the test.
const BRAIN_PROMO_HIDDEN_KEY = "cogni-brain-promo-hidden";
function brainPromoHidden() {
  try { return localStorage.getItem(BRAIN_PROMO_HIDDEN_KEY) === "1"; } catch { return false; }
}
// The card is a box holding two buttons (open, and the x that hides it for
// good on this browser; owner 2026-12-16: "have a X on both of the boxes").
function syncBrainChip(railTab) {
  let chip = document.querySelector(".bm-float");
  const show = cogniUiMode === "pro" && !!authUser && iqTestAvailable() && railTab !== "brain" && !brainPromoHidden();
  if (!show) { chip?.remove(); return; }
  const estimate = loadCatSessions().length ? brainAgeEstimate() : null;
  const state = estimate ? `age-${estimate.age}` : "locked";
  if (chip?.dataset.state === state) return;
  if (!chip) {
    chip = document.createElement("div");
    chip.className = "bm-float";
    document.body.appendChild(chip);
  }
  const arrow = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6"/></svg>';
  chip.dataset.state = state;
  const age = estimate
    ? `<strong class="bm-float-age">${estimate.age}</strong>`
    : `<strong class="bm-float-age is-blurred" aria-hidden="true">${teaserReels(TEASER_AGE, -3.5)}</strong>`;
  chip.innerHTML = `
    <span class="bm-float-glow" aria-hidden="true"></span>
    <button class="bm-float-body" type="button" aria-label="${estimate ? `Brain age ${estimate.age}. Open My brain` : "Find out your brain age: take the measurement"}">
      <span class="bm-float-tile">${age}</span>
      <span class="bm-float-text">
        <span class="bm-float-label">Brain age</span>
        <span class="bm-float-cta">${estimate ? "Open My brain" : "Find out yours"}${arrow}</span>
      </span>
    </button>
    <button class="bm-float-close" type="button" aria-label="Hide this">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
    </button>`;
  chip.querySelector(".bm-float-body").addEventListener("click", () => {
    if (chip.dataset.state === "locked") showAssessments();
    else document.querySelector('[data-site-tab="brain"]')?.click();
  });
  chip.querySelector(".bm-float-close").addEventListener("click", () => {
    try { localStorage.setItem(BRAIN_PROMO_HIDDEN_KEY, "1"); } catch { /* private mode: hide for this visit */ }
    chip.remove();
  });
}

// The extension's promo (owner, 2026-12-16): the brain-age card's quieter
// sibling, stacked above it in the corner. Plain hairline, no travelling ring:
// the ring belongs to the measurement. Chromium only (the extension runs
// nowhere else); the x hides it for good on this browser. It opens a short
// sheet, because the extension is not on the Chrome Web Store yet.
const EXT_PROMO_HIDDEN_KEY = "cogni-ext-promo-hidden";
// The generic extensions mark (a puzzle piece), drawn here rather than any
// browser's logo (owner: "instead of chrome just have like a extension icon").
const EXT_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4.5a2 2 0 0 1 4 0V6h3.5a1 1 0 0 1 1 1v3.5H19a2 2 0 0 1 0 4h-1.5V18a1 1 0 0 1-1 1H13v-1.5a2 2 0 0 0-4 0V19H5.5a1 1 0 0 1-1-1v-3.5H6a2 2 0 0 0 0-4H4.5V7a1 1 0 0 1 1-1H9z"/></svg>';
function extensionPromoHidden() {
  try { return localStorage.getItem(EXT_PROMO_HIDDEN_KEY) === "1"; } catch { return false; }
}
// The daily check-in lives on My brain › Overview under the profile (owner,
// 2026-12-17: "i dont want daily check in there, maybe in mybrain? and a
// notification bubble there daily"). Until today's four answers are in, a dot
// sits on the My brain tab and on Overview. Saving to a "cogni." key flags the
// account sync by itself.
function syncCheckin() {
  const due = cogniUiMode === "pro" && !!authUser && !checkinDoneToday();
  for (const tab of document.querySelectorAll('[data-site-tab="brain"], [data-brain-view="overview"]')) {
    let dot = tab.querySelector(".tab-dot");
    if (!dot) {
      dot = document.createElement("i");
      dot.className = "tab-dot";
      dot.setAttribute("aria-hidden", "true");
      tab.appendChild(dot);
    }
    dot.hidden = !due;
    if (due) tab.setAttribute("aria-description", "Today's check-in is waiting");
    else tab.removeAttribute("aria-description");
  }
}
function mountCheckin(root) {
  const host = root.querySelector("#checkin-host");
  if (!host) return;
  wireCheckin(host, { onSaved: syncCheckin });
}
// A new day brings the dot back without a reload.
window.addEventListener("focus", () => syncCheckin());

// Like the brain-age card it stays off My brain, where it would sit on the
// test board's buttons.
function syncExtensionChip(railTab) {
  let chip = document.querySelector(".ext-float");
  const chromium = Boolean(navigator.userAgentData?.brands?.length);
  const show = cogniUiMode === "pro" && !!authUser && chromium && railTab !== "brain" && !extensionPromoHidden();
  if (!show) { chip?.remove(); return; }
  if (chip) return;
  chip = document.createElement("div");
  chip.className = "ext-float";
  chip.innerHTML = `
    <button class="ext-float-open" type="button" aria-label="Cogni for Chrome: focus better on YouTube, X, TikTok and Instagram">
      <span class="ext-float-tile">${EXT_ICON}</span>
      <span class="ext-float-text">
        <span class="ext-float-label">Cogni for Chrome</span>
        <span class="ext-float-cta">Focus better<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg></span>
      </span>
    </button>
    <button class="ext-float-close" type="button" aria-label="Hide this">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
    </button>`;
  chip.querySelector(".ext-float-open").addEventListener("click", openExtensionDialog);
  chip.querySelector(".ext-float-close").addEventListener("click", () => {
    try { localStorage.setItem(EXT_PROMO_HIDDEN_KEY, "1"); } catch { /* private mode: hide for this visit */ }
    chip.remove();
  });
  document.body.appendChild(chip);
}
function openExtensionDialog() {
  let dialog = document.querySelector("#ext-dialog");
  if (!dialog) {
    dialog = document.createElement("dialog");
    dialog.id = "ext-dialog";
    dialog.className = "measure-quit-dialog ext-dialog";
    dialog.innerHTML = `
      <form method="dialog">
        <span class="ext-dialog-tile">${EXT_ICON}</span>
        <h2>Cogni for Chrome</h2>
        <p>Focus better: switch off the parts of these sites built to keep you scrolling. Nothing leaves your browser.</p>
        <ul class="ext-dialog-list">
          <li><b>YouTube</b><span>Shorts, recommendations, view counts</span></li>
          <li><b>X</b><span>The feed, trends, badges</span></li>
          <li><b>TikTok</b><span>The For You feed, counts</span></li>
          <li><b>Instagram</b><span>Reels, Explore, suggested posts</span></li>
        </ul>
        <p class="ext-dialog-note">Coming to the Chrome Web Store soon.</p>
        <div class="measure-quit-actions"><button type="submit">Got it</button></div>
      </form>`;
    document.body.appendChild(dialog);
  }
  if (!dialog.open) dialog.showModal();
}

// Blurred teaser numbers: odometer columns that roll together through
// believable values (owner 2026-12-16: free-spinning digits reached IQ 900 and
// brain age 99; keep IQ in a normal range and brain age between 14 and 65).
const TEASER_IQ = [112, 97, 124, 105, 119, 101, 128, 92, 116, 108];
const TEASER_AGE = [27, 41, 19, 56, 33, 48, 22, 61, 36, 15];
function teaserReels(values, offset = 0) {
  const width = Math.max(...values.map((value) => String(value).length));
  const rows = values.concat(values[0]).map((value) => String(value).padStart(width, "\u2007"));
  // Columns move in lockstep, so even mid-roll the number is never a mix of two.
  return Array.from({ length: width }, (_, col) => `<span class="bm-reel" style="--bm-delay:${offset}s"><span>${rows.map((row) => `<i>${row[col]}</i>`).join("")}</span></span>`).join("");
}

function renderBrainPromo() {
  if (!iqTestAvailable()) return "";
  const tested = Boolean(brainIqSummary().iq);
  const estimate = tested ? brainAgeEstimate() : null;
  let title;
  let copy;
  let age;
  let cta;
  if (estimate) {
    const diff = estimate.age - estimate.mid;
    const versus = Math.abs(diff) < 1 ? "In line with your age group" : `${Math.abs(diff)} year${Math.abs(diff) === 1 ? "" : "s"} ${diff < 0 ? "younger" : "older"} than your age group`;
    const when = estimate.takenAt ? new Date(estimate.takenAt).toLocaleDateString(undefined, { day: "numeric", month: "short" }) : "";
    title = `Your brain age is ${estimate.age}`;
    copy = `${versus} (${escapeHtml(BRAIN_AGE_BAND_LABEL[estimate.band] ?? "")}).${when ? ` Measured ${escapeHtml(when)}.` : ""}`;
    age = `<strong class="bm-age">${estimate.age}</strong>`;
    cta = "Measure again";
  } else {
    title = tested ? "Unlock your brain age" : "Find out your brain age";
    copy = tested
      ? "Your next measurement asks your age once, then reveals it."
      : "An adaptive test of reasoning, memory and speed.";
    age = `<strong class="bm-age is-blurred" aria-hidden="true">${teaserReels(TEASER_AGE, -3.5)}</strong>`;
    cta = "Reveal my brain age";
  }
  return `
    <section class="brain-measure" aria-label="Cognitive measurement">
      <div class="bm-glow" aria-hidden="true"></div>
      <div class="bm-body">
        <div class="bm-figure"${estimate ? "" : ` aria-label="Brain age, revealed after the test"`}>
          <span class="bm-label">Brain age</span>
          ${age}
        </div>
        <div class="bm-text">
          <p class="exercise-type">Cognitive measurement</p>
          <h2>${title}</h2>
          <p class="bm-copy">${copy}</p>
        </div>
        <button class="bm-cta" data-profile-take-test type="button">${cta}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6"/></svg></button>
      </div>
    </section>
  `;
}

// A year of training the way GitHub draws a year of commits: 53 Monday-first
// weeks ending today, one cell per day, greener with more sessions.
function renderProfileYearGrid(progress) {
  const days = progress.days ?? {};
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayKey = localDateKey(today);
  const weekStart = new Date(today);
  weekStart.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  const start = new Date(weekStart);
  start.setDate(weekStart.getDate() - 52 * 7);
  const weeks = 53;
  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const cells = [];
  const months = [];
  let totalSessions = 0;
  let activeDays = 0;
  let lastMonth = -1;
  let lastLabelCol = -10;
  const cursor = new Date(start);
  for (let col = 0; col < weeks; col += 1) {
    for (let row = 0; row < 7; row += 1) {
      const key = localDateKey(cursor);
      if (row === 0) {
        const month = cursor.getMonth();
        if (month !== lastMonth) {
          // A label where a month starts, unless it would crowd the last one.
          if (col - lastLabelCol >= 3 && col <= weeks - 2) {
            months.push(`<span style="grid-column:${col + 1}">${monthNames[month]}</span>`);
            lastLabelCol = col;
          }
          lastMonth = month;
        }
      }
      if (key > todayKey) {
        cells.push(`<span class="ygrid-cell is-blank"></span>`);
      } else {
        const entries = Object.values(days[key] ?? {});
        const sessions = entries.reduce((sum, entry) => sum + Number(entry?.sessions ?? 0), 0);
        const minutes = Math.floor(entries.reduce((sum, entry) => sum + Number(entry?.durationMs ?? 0), 0) / 60000);
        totalSessions += sessions;
        if (sessions > 0) activeDays += 1;
        const level = sessions >= 5 ? 4 : sessions >= 3 ? 3 : sessions >= 2 ? 2 : sessions >= 1 ? 1 : 0;
        const when = cursor.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
        const what = sessions ? `${sessions} session${sessions === 1 ? "" : "s"} · ${minutes} min` : "No training";
        cells.push(`<span class="ygrid-cell l${level}${key === todayKey ? " is-today" : ""}" title="${escapeHtml(`${what} — ${when}`)}"></span>`);
      }
      cursor.setDate(cursor.getDate() + 1);
    }
  }
  return `
    <section class="profile-year-card" aria-label="Training activity">
      <div class="profile-section-heading">
        <div><p class="exercise-type">Activity</p><h2>${totalSessions.toLocaleString()} session${totalSessions === 1 ? "" : "s"} in the last year</h2></div>
      </div>
      <div class="ygrid-scroll" data-ygrid-scroll>
        <div class="ygrid" style="--weeks:${weeks}">
          <div class="ygrid-months">${months.join("")}</div>
          <div class="ygrid-days">${["Mon", "", "Wed", "", "Fri", "", ""].map((d) => `<span>${d}</span>`).join("")}</div>
          <div class="ygrid-cells">${cells.join("")}</div>
        </div>
      </div>
      <div class="ygrid-foot">
        <span>${activeDays} active day${activeDays === 1 ? "" : "s"}</span>
        <span class="ygrid-legend">Less <i class="ygrid-cell l0"></i><i class="ygrid-cell l1"></i><i class="ygrid-cell l2"></i><i class="ygrid-cell l3"></i><i class="ygrid-cell l4"></i> More</span>
      </div>
    </section>
  `;
}

function renderProfileIdentity(userProfile, stats = { currentStreak: 0, cogniXp: 0 }) {
  const handle = normalizeProfileHandle(userProfile.handle);
  const initial = normalizeProfileAvatar(userProfile.avatarInitial, handle);
  if (profileEditorOpen) {
    return `
      <form class="profile-identity-card profile-identity-edit-card" data-profile-edit-form>
        <div class="profile-edit-actions">
          ${cogniUiMode === "pro" && normalizeProfileAvatarImage(userProfile.avatarImage) ? `<button class="secondary-button" data-profile-avatar-remove type="button">Remove photo</button>` : ""}
          <button class="secondary-button" data-profile-edit-cancel type="button">Cancel</button>
          <button type="submit">Save</button>
        </div>
        ${profileAvatarHtml(userProfile, initial)}
        <div class="profile-identity-main">
          <label class="profile-handle-edit">
            <span>Display name</span>
            <div><input name="profileName" type="text" value="${escapeHtml(profileDisplayName(userProfile))}" autocomplete="name" spellcheck="false" maxlength="30" aria-label="Display name"></div>
          </label>
          ${renderProfileIdentityStats(stats)}
        </div>
      </form>
    `;
  }
  return `
    <article class="profile-identity-card">
      <button class="profile-edit-button" data-profile-edit type="button">Edit</button>
      ${profileAvatarHtml(userProfile, initial)}
      <div class="profile-identity-main">
        <strong>${escapeHtml(profileDisplayName(userProfile))}</strong>
        ${cogniUiMode === "pro" ? `<span class="profile-handle">${escapeHtml(handle)}</span>` : ""}
        ${renderProfileIdentityStats(stats)}
      </div>
    </article>
  `;
}

function renderProfileAvatarContent({ avatarImage, initial }) {
  const image = normalizeProfileAvatarImage(avatarImage);
  if (image) return `<img class="profile-avatar-img" src="${escapeHtml(image)}" alt="" referrerpolicy="no-referrer" draggable="false">`;
  return `<span class="profile-avatar-initial">${escapeHtml(initial)}</span>`;
}

// Web: the avatar is a button that opens the file picker; a camera glyph shows
// on hover. Native keeps the plain circle.
function profileAvatarHtml(userProfile, initial) {
  const avatarImage = normalizeProfileAvatarImage(userProfile.avatarImage);
  if (cogniUiMode !== "pro") return `<div class="profile-avatar" aria-hidden="true">${renderProfileAvatarContent({ avatarImage, initial })}</div>`;
  return `
    <button class="profile-avatar profile-avatar-pick" data-profile-avatar-pick type="button" aria-label="Change photo" title="Change photo">
      ${renderProfileAvatarContent({ avatarImage, initial })}
      <span class="profile-avatar-cam" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 8h3l2-2.5h6L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.2"/></svg></span>
    </button>
    <input class="profile-avatar-file" data-profile-avatar-file type="file" accept="image/*" hidden>`;
}

// Square-crop and shrink a chosen image so it stays small enough to store and
// sync. Returns both a JPEG blob (for storage) and a data URL (local fallback).
function squareAvatar(file, size = 256) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const side = Math.min(img.naturalWidth, img.naturalHeight);
        const canvas = document.createElement("canvas");
        canvas.width = size; canvas.height = size;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
        URL.revokeObjectURL(url);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.86);
        canvas.toBlob((blob) => (blob ? resolve({ blob, dataUrl }) : reject(new Error("blob"))), "image/jpeg", 0.86);
      } catch (error) { reject(error); }
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("decode")); };
    img.src = url;
  });
}

// A new photo: uploaded to the account's folder in the avatars bucket when
// signed in (public URL saved), kept as a data URL for guests or if the upload
// fails. Either way the profile, rail and social profile pick it up.
async function handleProfileAvatarFile(file) {
  if (!file || !String(file.type).startsWith("image/")) return;
  let picked;
  try { picked = await squareAvatar(file, 256); } catch { showToast("That image couldn't be read."); return; }
  let avatarImage = picked.dataUrl;
  if (supabaseEnabled && authUser && !guestMode && authUser.provider !== "guest") {
    try {
      const path = `${authUser.id}/avatar.jpg`;
      const { error } = await supabase.storage.from("avatars").upload(path, picked.blob, { upsert: true, contentType: "image/jpeg", cacheControl: "3600" });
      if (!error) {
        const { data } = supabase.storage.from("avatars").getPublicUrl(path);
        if (data?.publicUrl) avatarImage = `${data.publicUrl}?v=${Date.now()}`;
      }
    } catch { /* the local copy stands */ }
  }
  const existing = loadUserProfile();
  saveUserProfile({ ...existing, avatarImage, avatarCleared: false });
  syncSocialProfileQuietly();
  syncRailAccount();
  renderProfile();
  showToast("Photo updated.");
}

function handleProfilePageChange(event) {
  const input = event.target.closest("[data-profile-avatar-file]");
  if (!input) return;
  const file = input.files?.[0];
  input.value = "";
  handleProfileAvatarFile(file);
}

function renderProfileIdentityStats(stats) {
  const latest = loadCatSessions()[0] ?? null;
  const status = battleStatus();
  const iq = status?.iq_score ?? latest?.score ?? null;
  const pct = status?.iq_percentile ?? latest?.percentile ?? null;
  const rating = status?.battle_rating ?? null;
  // No score yet: a blurred placeholder number where the score will be.
  const statusCells = cogniUiMode === "pro" ? `
      <div class="is-iq is-big${iq ? "" : " is-empty"}">
        <strong aria-hidden="${iq ? "false" : "true"}">${iq ? lockedValue(Math.round(iq), measurementReportUnlocked()) : "—"}</strong>
        <span>${iq && pct && measurementReportUnlocked() ? `IQ · top ${Math.max(1, Math.round(100 - pct))}%` : iq ? "IQ" : `IQ <button class="battle-link" data-profile-take-test type="button">· Take the test</button>`}</span>
      </div>` : "";
  return `
    <div class="profile-social-stats" aria-label="Profile stats">${statusCells}
      <div>
        <strong>${Math.max(0, Math.round(stats.currentStreak ?? 0))}</strong>
        <span>Day streak</span>
      </div>
      <div>
        <strong>${Math.max(0, Math.round(stats.cogniXp ?? 0)).toLocaleString()}</strong>
        <span>Cogni XP</span>
      </div>
    </div>
  `;
}

function profileHexagonStats(sessions) {
  const byExercise = (ids) => sessions.filter((sessionRecord) => ids.includes(sessionRecord.exerciseId));
  // Accuracy carries most of an axis score; recent volume (up to 10 sessions)
  // fills the rest so an axis only maxes out with steady training.
  const axisScore = (list) => {
    if (!list.length) return 0;
    const accuracy = mean(list.map((sessionRecord) => clamp01(Number(sessionRecord.rawAccuracy) || 0))) ?? 0;
    const volume = Math.min(1, list.length / 10);
    return Math.round(100 * (0.7 * accuracy + 0.3 * volume));
  };
  const speeds = sessions
    .map((sessionRecord) => Number(sessionRecord.avgAnswerSpeedMs))
    .filter((value) => Number.isFinite(value) && value > 0);
  // 600 ms average answers score 100; 2500 ms score 0.
  const speedScore = speeds.length ? Math.round(100 * clamp01((2500 - mean(speeds)) / 1900)) : 0;
  return [
    { label: "Focus", value: axisScore(byExercise(["ict", "ufov", "mot", "patience"])) },
    { label: "Memory", value: axisScore(byExercise(["nback"])) },
    { label: "Speed", value: speedScore },
    { label: "Logic", value: axisScore(byExercise(["rrt"])) },
    { label: "Verbal", value: axisScore(byExercise(["verbal", "fallacy"])) },
    { label: "Math", value: axisScore(byExercise(["cct"])) }
  ];
}

function renderProfileHexagon(sessions) {
  // A plain horizontal bar chart — one bar per ability, sorted strongest first —
  // reads far more easily than the old radar/hexagon.
  const stats = profileHexagonStats(sessions).slice().sort((a, b) => b.value - a.value);
  const hasData = stats.some((stat) => stat.value > 0);
  const bars = stats.map((stat) => {
    const value = Math.max(0, Math.min(100, Math.round(stat.value)));
    return `
      <div class="ability-bar">
        <span class="ability-bar-label">${escapeHtml(stat.label)}</span>
        <span class="ability-bar-track"><span class="ability-bar-fill" style="width:${value}%"></span></span>
        <span class="ability-bar-value">${value}</span>
      </div>
    `;
  }).join("");
  return `
    <section class="profile-hexagon-card profile-abilities-card" aria-label="Training balance">
      <div class="profile-section-heading">
        <div><p class="exercise-type">Training</p><h2>Where your practice goes</h2></div>
      </div>
      <div class="ability-bars">${bars}</div>
      <p class="ability-note">Built from how much you train and how accurately — not a measure of ability. Your measured profile is under Measure.</p>
      ${hasData ? "" : `<p class="ability-empty">Train a few sessions to fill this in.</p>`}
    </section>
  `;
}

const profileCalendarFullMinutes = 20;
// A day counts as "goal reached" at this many training minutes — matches the
// daily-streak target so the calendar and the streak agree.
const profileDailyGoalMinutes = 5;

// Accent-blue contribution ramp: the whole color ramps (not just opacity), so
// neighbouring cells read as distinct steps. Blue not green — the Profile page
// stays on the brand accent; green is reserved for "correct" in exercises.
function activityShade(level) {
  return `color-mix(in srgb, var(--accent) ${Math.round(28 + level * 72)}%, var(--surface-2))`;
}

// Displayed month for the activity calendar (1st of the month). Null = current.
let profileCalendarMonth = null;

function renderProfileCompletionCalendar(progress, exerciseIds) {
  const today = new Date();
  if (!profileCalendarMonth) profileCalendarMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  const year = profileCalendarMonth.getFullYear();
  const month = profileCalendarMonth.getMonth();
  const monthLabel = profileCalendarMonth.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstWeekday = (new Date(year, month, 1).getDay() + 6) % 7; // Monday = 0
  const todayKey = localDateKey(today);
  const isCurrentMonth = year === today.getFullYear() && month === today.getMonth();

  const cells = [];
  for (let i = 0; i < firstWeekday; i += 1) cells.push('<span class="cal-day cal-day-blank" aria-hidden="true"></span>');
  let trainedDays = 0;
  let goalDays = 0;
  let totalMinutes = 0;
  for (let d = 1; d <= daysInMonth; d += 1) {
    const date = new Date(year, month, d);
    const dateKey = localDateKey(date);
    const future = dateKey > todayKey;
    const minutes = future ? 0 : trainingMinutesForDate(progress, exerciseIds, dateKey);
    if (minutes > 0) { trainedDays += 1; totalMinutes += minutes; }
    const goalMet = minutes >= profileDailyGoalMinutes;
    if (goalMet) goalDays += 1;
    const classes = ["cal-day"];
    if (dateKey === todayKey) classes.push("is-today");
    if (future) classes.push("is-future");
    // Goal-met days get the solid accent; days with some training but under the
    // goal get a faint tint so partial effort still shows without reading as "done".
    let style = "";
    if (goalMet) {
      classes.push("is-active", "is-goal");
      style = ` style="--cal-fill: var(--accent)"`;
    } else if (minutes > 0) {
      classes.push("is-active", "is-partial");
      style = ` style="--cal-fill: color-mix(in srgb, var(--accent) 20%, var(--surface-2))"`;
    }
    const label = goalMet ? "goal reached" : (minutes > 0 ? "under goal" : "no training");
    cells.push(`<span class="${classes.join(" ")}"${style} title="${escapeHtml(dateKey)}: ${minutes} min — ${label}"><b>${d}</b></span>`);
  }

  return `
    <section class="profile-calendar-card" aria-label="Training calendar">
      <div class="cal-head">
        <div><p class="exercise-type">Activity</p><h2>${escapeHtml(monthLabel)}</h2></div>
        <div class="cal-nav">
          <button class="cal-nav-btn" data-cal-nav="prev" type="button" aria-label="Previous month">‹</button>
          <button class="cal-nav-btn" data-cal-nav="next" type="button" aria-label="Next month"${isCurrentMonth ? " disabled" : ""}>›</button>
        </div>
      </div>
      <div class="cal-weekdays" aria-hidden="true">${["M", "T", "W", "T", "F", "S", "S"].map((d) => `<span>${d}</span>`).join("")}</div>
      <div class="cal-grid">${cells.join("")}</div>
      <p class="cal-summary">${goalDays} day${goalDays === 1 ? "" : "s"} on goal · ${trainedDays} trained · ${totalMinutes} min this month</p>
    </section>
  `;
}

function renderProfileImprovementSection(sessions) {
  const recent = sessions.slice(-20);
  if (recent.length < 2) {
    return `
      <section class="profile-graph-card" aria-label="Improvement">
        <div class="profile-section-heading">
          <div><p class="exercise-type">All exercises</p><h2>Improvement</h2></div>
        </div>
        <p class="profile-graph-empty">Complete a couple of sessions to see your improvement and settings-weight graphs here.</p>
      </section>
    `;
  }
  const accuracyValues = recent.map((sessionRecord) => Math.round(clamp01(sessionRecord.rawAccuracy) * 100));
  const speeds = recent.map((sessionRecord) => {
    const value = Number(sessionRecord.avgAnswerSpeedMs);
    return Number.isFinite(value) && value > 0 ? value : null;
  });
  const speedNumbers = speeds.filter((value) => value != null);
  const minMs = Math.min(...speedNumbers);
  const maxMs = Math.max(...speedNumbers);
  // Fastest answer in the window scores 100, slowest 0, so the line shows relative speed gains.
  const speedValues = speeds.map((value) => {
    if (value == null) return null;
    if (maxMs === minMs) return 50;
    return Math.round(((maxMs - value) / (maxMs - minMs)) * 100);
  });
  // One improvement line: accuracy and relative answer speed averaged into a
  // single 0-100 score (accuracy alone when a session has no speed metric).
  const improvementValues = recent.map((_, index) => {
    const speed = speedValues[index];
    if (speed == null) return accuracyValues[index];
    return Math.round((accuracyValues[index] + speed) / 2);
  });
  const weightValues = recent.map((sessionRecord) => Math.round(clamp01(sessionDifficultyWeight(sessionRecord).overall) * 100));
  return `
    <section class="profile-graph-card" aria-label="Improvement and settings weight across all exercises">
      <div class="profile-section-heading">
        <div><p class="exercise-type">All exercises · last ${recent.length} sessions</p><h2>Improvement</h2></div>
      </div>
      <div class="profile-graph-legend">
        <span><i style="background: var(--accent)"></i>Improvement <b>${improvementValues.at(-1)}</b></span>
        <span><i style="background: var(--muted)"></i>Settings weight <b>${weightValues.at(-1)} / 100</b></span>
      </div>
      ${profileGraphSvg([
        { values: improvementValues, color: "var(--accent)" },
        { values: weightValues, color: "var(--muted)" }
      ], recent.length)}
    </section>
  `;
}

// Bars for the per-session score, a thin line for the settings weight, both on
// one 0-100 scale. HTML bars (not a stretched SVG) so nothing distorts with the
// card width; the line uses a non-scaling stroke for the same reason.
function profileGraphSvg(seriesList, pointCount) {
  const bars = seriesList[0]?.values ?? [];
  const line = seriesList[1]?.values ?? [];
  const n = Math.max(1, pointCount);
  const barHtml = bars.map((value, index) => `<b style="height: ${Math.max(2, clamp01((value ?? 0) / 100) * 100).toFixed(1)}%" title="Session ${index + 1}: ${value ?? "—"}"></b>`).join("");
  const points = line.map((value, index) => value == null ? null : `${(((index + 0.5) / n) * 100).toFixed(2)},${(100 - clamp01(value / 100) * 100).toFixed(2)}`).filter(Boolean);
  const last = line.length ? { x: ((line.length - 0.5) / n) * 100, y: 100 - clamp01((line.at(-1) ?? 0) / 100) * 100 } : null;
  return `
    <div class="profile-bars" style="--n: ${n}" aria-hidden="true">
      <div class="profile-bars-grid"><i></i><i></i><i></i></div>
      <div class="profile-bars-row">${barHtml}</div>
      ${points.length > 1 ? `<svg class="profile-bars-line" viewBox="0 0 100 100" preserveAspectRatio="none"><polyline points="${points.join(" ")}" vector-effect="non-scaling-stroke"></polyline></svg>` : ""}
      ${last ? `<span class="profile-bars-dot" style="left: ${last.x.toFixed(2)}%; top: ${last.y.toFixed(2)}%"></span>` : ""}
    </div>`;
}

function loadUserProfile() {
  try {
    return JSON.parse(localStorage.getItem(userProfileStorageKey)) || { handle: "@cogni", avatarInitial: "C" };
  } catch {
    return { handle: "@cogni", avatarInitial: "C" };
  }
}

// The product shows a plain display name, never an @handle. The handle still
// exists under the hood as the social lookup key, but users see a name.
function displayNameFromEmail(email) {
  const local = String(email || "").split("@")[0];
  const words = local.split(/[._+-]+/).filter(Boolean);
  const name = words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ").trim();
  return name || "You";
}

function profileDisplayName(profile) {
  if (profile?.name) return profile.name;
  const handle = String(profile?.handle || "").replace(/^@/, "");
  if (!handle) return "You";
  return handle.charAt(0).toUpperCase() + handle.slice(1);
}

function saveUserProfile(profile) {
  try {
    localStorage.setItem(userProfileStorageKey, JSON.stringify(profile));
  } catch {
    // Local profile details are best-effort until accounts exist.
  }
}

function hasUserProfile() {
  try {
    return Boolean(localStorage.getItem(userProfileStorageKey));
  } catch {
    return true;
  }
}

// The old "Create your profile" prompt is gone. A profile is provisioned
// silently from the account (handle derived from the email) so nothing stands
// between signing in and using the app; the username stays editable on the
// Profile page.
function renderProfileOnboarding() {
  document.querySelector(`#${profileOnboardingId}`)?.remove();
  if (needsOnboarding() || (authIsGated() && !authUser)) return;
  if (hasUserProfile()) return;
  const base = String(authUser?.email || "").split("@")[0];
  const handle = normalizeProfileHandle(base || "cogni");
  const name = displayNameFromEmail(authUser?.email);
  saveUserProfile({ handle, name, avatarInitial: normalizeProfileAvatar(name, handle) });
  syncSocialProfileQuietly();
  renderAccountMenu();
}

// Accounts created before handles were derived from the email still carry the
// shared "@cogni" placeholder. Now that handles are public (leaderboards, friend
// search) give those accounts their own, once, from the sign-in email.
function repairPlaceholderProfile() {
  if (!authUser?.email || guestMode) return;
  const profile = loadUserProfile();
  const placeholder = normalizeProfileHandle(profile.handle) === "@cogni" || !profile.handle;
  const unnamed = !profile.name || profile.name === "Cogni";
  const wantsPhoto = !profile.avatarCleared && !normalizeProfileAvatarImage(profile.avatarImage) && !!authUser.avatarUrl;
  if (!placeholder && !unnamed && !wantsPhoto) return;
  const base = String(authUser.email).split("@")[0];
  const next = { ...profile };
  if (placeholder) next.handle = normalizeProfileHandle(base || "cogni");
  if (unnamed) next.name = displayNameFromEmail(authUser.email);
  if (wantsPhoto) next.avatarImage = authUser.avatarUrl;
  next.avatarInitial = normalizeProfileAvatar(next.name, next.handle);
  saveUserProfile(next);
  syncSocialProfileQuietly();
}

function handleProfileOnboardingSubmit(event) {
  const form = event.target.closest("[data-profile-onboarding-form]");
  if (!form) return;
  event.preventDefault();
  const handleInput = form.querySelector("[name='profileHandle']");
  const handle = normalizeProfileHandle(handleInput?.value);
  const avatarInitial = normalizeProfileAvatar("", handle);
  saveUserProfile({ handle, avatarInitial });
  syncSocialProfileQuietly();
  document.querySelector(`#${profileOnboardingId}`)?.remove();
  syncNativeNavigationChrome();
  if (elements.appShell.classList.contains("profile-open")) renderProfile();
}

function normalizeProfileHandle(value) {
  const raw = String(value ?? "").trim().replace(/^@+/, "").toLowerCase();
  const cleaned = raw.replace(/[^a-z0-9_.]/g, "").slice(0, 24);
  return `@${cleaned || "cogni"}`;
}

function normalizeProfileAvatar(value, handle = "@cogni") {
  const fallback = normalizeProfileHandle(handle).replace(/^@/, "").charAt(0).toUpperCase() || "C";
  return String(value ?? "").trim().replace(/[^a-z0-9]/gi, "").charAt(0).toUpperCase() || fallback;
}

function normalizeProfileAvatarImage(value) {
  const image = String(value ?? "").trim();
  return image.startsWith("data:image/") || /^https:\/\//.test(image) ? image : "";
}

function animateBrainHealthScore() {
  const scoreNode = elements.profilePage?.querySelector("[data-brain-score]");
  const arcNode = elements.profilePage?.querySelector(".brain-gauge-progress");
  if (!scoreNode || !arcNode) return;
  const targetScore = clampNumber(scoreNode.dataset.brainScore, 0, 200);
  const targetPercent = clampNumber(arcNode.dataset.brainProgress, 0, 100);
  const now = Date.now();
  const lastAnimatedAt = Number(sessionStorage.getItem("cogni.brainScoreAnimatedAt") ?? 0);
  const shouldAnimate = !lastAnimatedAt || now - lastAnimatedAt > brainScoreAnimationCooldownMs;
  if (!shouldAnimate) {
    scoreNode.textContent = String(Math.round(targetScore));
    arcNode.style.strokeDasharray = `${targetPercent} 100`;
    return;
  }
  sessionStorage.setItem("cogni.brainScoreAnimatedAt", String(now));
  scoreNode.textContent = "0";
  arcNode.style.strokeDasharray = "0 100";
  const durationMs = 850;
  const startedAt = performance.now();
  const tick = (now) => {
    const progress = clamp01((now - startedAt) / durationMs);
    const eased = 1 - Math.pow(1 - progress, 3);
    scoreNode.textContent = String(Math.round(targetScore * eased));
    arcNode.style.strokeDasharray = `${targetPercent * eased} 100`;
    if (progress < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

function calculateBrainHealthScore(sessions, overview, exerciseCount) {
  if (!sessions.length) {
    return {
      score: 0,
      label: "No data yet",
      copy: "Complete a session to start building this local activity score."
    };
  }

  const targets = { minutes: 360, sessions: 16, activeDays: 14 };
  const activeDays = new Set(sessions.map((sessionRecord) => localDateKey(new Date(sessionRecord.endedAt ?? sessionRecord.startedAt)))).size;
  const activeExercises = new Set(sessions.map((sessionRecord) => sessionRecord.exerciseId).filter(Boolean)).size;
  const averageWeight = averageSessionWeight(sessions).overall;
  const activityScore = clamp01((overview.durationMinutes / targets.minutes) * 0.65 + (overview.sessions / targets.sessions) * 0.35);
  const consistencyScore = clamp01(activeDays / targets.activeDays);
  const varietyScore = clamp01(activeExercises / Math.max(1, exerciseCount));
  const score = Math.round(100 * (
    clamp01(overview.accuracy) * 0.35 +
    activityScore * 0.25 +
    consistencyScore * 0.2 +
    averageWeight * 0.1 +
    varietyScore * 0.1
  ));

  return {
    score,
    label: brainHealthLabel(score),
    copy: `Overall score from ${overview.sessions} saved session${overview.sessions === 1 ? "" : "s"}, accuracy, variety, activity, and settings difficulty.`
  };
}

function brainHealthLabel(score) {
  if (score >= 85) return "Strong";
  if (score >= 70) return "Good";
  if (score >= 50) return "Building";
  if (score >= 25) return "Light";
  return "Starting";
}

function renderBrainHealthScore({ score }) {
  const normalizedScore = Math.round(clampNumber(score, 0, 100));
  const displayScore = normalizedScore * 2;
  return `
    <article class="profile-brain-score-card" aria-label="Brain health score">
      <span class="profile-brain-context">Overall brain stats</span>
      <div class="profile-brain-gauge" aria-hidden="true">
        <svg viewBox="0 0 280 150" role="img">
          <defs>
            <linearGradient id="brain-score-gradient" x1="28" y1="126" x2="252" y2="126" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stop-color="#f5f5f7"></stop>
              <stop offset="100%" stop-color="#f5f5f7"></stop>
            </linearGradient>
          </defs>
          <path class="brain-gauge-track" pathLength="100" d="M 28 126 A 112 112 0 0 1 252 126"></path>
          <path class="brain-gauge-progress" pathLength="100" data-brain-progress="${normalizedScore}" style="stroke-dasharray: 0 100" d="M 28 126 A 112 112 0 0 1 252 126"></path>
        </svg>
      </div>
      <strong data-brain-score="${displayScore}">0</strong>
    </article>
  `;
}

function profileOverviewMetric(label, value, copy) {
  return `<article><span>${escapeHtml(label)}</span><strong>${escapeHtml(String(value))}</strong><p>${escapeHtml(copy)}</p></article>`;
}

function profileDetailMetric(label, value, copy) {
  return `<article><span>${escapeHtml(label)}</span><strong>${escapeHtml(String(value))}</strong><p>${escapeHtml(copy)}</p></article>`;
}

function sessionDifficultyWeight(sessionRecord) {
  const stored = sessionRecord?.difficultyWeight;
  if (stored && Number.isFinite(stored.overall) && Array.isArray(stored.factors)) return stored;
  return calculateExerciseWeight(sessionRecord?.exerciseId, sessionRecord?.settingsSnapshot ?? {});
}

function averageSessionWeight(sessions) {
  const values = sessions.map((sessionRecord) => sessionDifficultyWeight(sessionRecord).overall);
  return { overall: mean(values) ?? 0 };
}

function formatWeight(value) {
  return `${Math.round(clamp01(value) * 100)} / 100`;
}

function profileAccuracyChange(sessions) {
  if (sessions.length < 2) return "More sessions reveal a trend";
  const change = Math.round((Number(sessions.at(-1).rawAccuracy) - Number(sessions[0].rawAccuracy)) * 100);
  return `${change >= 0 ? "+" : ""}${change}% from first to latest`;
}

function profileWeightChange(sessions) {
  if (sessions.length < 2) return "Settings difficulty is tracked separately";
  const change = Math.round((sessionDifficultyWeight(sessions.at(-1)).overall - sessionDifficultyWeight(sessions[0]).overall) * 100);
  return `${change >= 0 ? "+" : ""}${change} points from first to latest`;
}

function renderProfileTrend(sessions) {
  if (!sessions.length) return `<div class="profile-trend-empty">Complete a session to start your performance and settings-weight trend.</div>`;
  const points = sessions.slice(-12);
  return `
    <div class="profile-trend-legend"><span><i class="profile-legend-accuracy"></i>Accuracy</span><span><i class="profile-legend-weight"></i>Settings weight</span></div>
    <div class="profile-trend-chart" aria-label="Accuracy and settings weight across recent sessions">
      ${points.map((sessionRecord) => {
        const accuracy = Math.round(clamp01(sessionRecord.rawAccuracy) * 100);
        const weight = Math.round(sessionDifficultyWeight(sessionRecord).overall * 100);
        return `<div class="profile-trend-point" title="${accuracy}% accuracy, ${weight} settings weight"><i class="profile-accuracy-bar" style="height: ${Math.max(3, accuracy)}%"></i><b class="profile-weight-marker" style="bottom: ${weight}%"></b></div>`;
      }).join("")}
    </div>
  `;
}

function renderHomePage() {
  if (!elements.homePage) return;
  elements.homePage.innerHTML = cogniUiMode === "play" ? renderPlayHome() : "";
  renderTopStatus();
}

// Minutes trained today across everything in the catalogue — games included,
// since they earn coins the same way the timed protocols do.
function trainedMinutesToday(progress) {
  return trainingMinutesForDate(progress, trainingCatalog.map((entry) => entry.id), localDateKey());
}

// Home is a shortlist, not a catalogue: the four adaptive protocols that carry
// the strongest training evidence, plus mental math. The full set lives on the
// Exercises tab. Anything already trained today sinks to the bottom rather than
// disappearing, so the list stays a stable five.

function homeRecommendations(progress, limit = 5) {
  const today = progress.days?.[localDateKey()] ?? {};
  return homeRecommendedIds
    .map((id) => catalogEntry(id))
    .filter(Boolean)
    .map((entry) => ({ entry, doneToday: today[entry.id] ? 1 : 0 }))
    .sort((a, b) => a.doneToday - b.doneToday)
    .slice(0, limit)
    .map((item) => item.entry);
}

function renderPlayHome() {
  const progress = loadExerciseProgress();
  const streak = daysTrainedStreak(progress);
  const minutes = trainedMinutesToday(progress);
  const goalPct = Math.min(100, Math.round((minutes / dailyTrainingGoalMinutes) * 100));
  const recommendations = homeRecommendations(progress);
  return `
    <header class="home-top">
      <img class="home-brand" src="assets/brand/logo-brain.png" alt="Cogni">
      <span class="home-streak" aria-label="${streak} day training streak">
        ${trainSvg(`<path d="M12 3.2s.6 2.6-1.1 4.4c-1.6 1.7-3.6 2.7-3.6 5.6a4.7 4.7 0 0 0 9.4 0c0-1.5-.6-2.6-1.3-3.4 0 1.2-.9 1.9-1.6 1.9-1 0-1.5-.8-1.2-2 .5-2.2 1-4.5-.6-6.5Z"/>`)}
        <b>${streak}</b>
      </span>
    </header>

    ${renderHomePointsCard(minutes, goalPct)}

    <div class="home-actions">
      <button class="home-action" type="button" data-home-social aria-label="Friends — coming soon">
        ${trainSvg(`<circle cx="9" cy="8" r="3.4"/><path d="M2.8 20a6.2 6.2 0 0 1 12.4 0"/><path d="M16.5 5.3a3.4 3.4 0 0 1 0 5.4M18.4 20a6.2 6.2 0 0 0-2.2-4.8"/>`)}
      </button>
      <button class="home-action" type="button" id="home-settings-button" aria-label="Settings">
        ${trainSvg(`<circle cx="12" cy="12" r="3.1"/><path d="M19.1 14.4a1.5 1.5 0 0 0 .3 1.7l.1.1a1.9 1.9 0 1 1-2.7 2.7l-.1-.1a1.5 1.5 0 0 0-2.6 1.1v.2a1.9 1.9 0 1 1-3.8 0v-.1a1.5 1.5 0 0 0-2.6-1.1l-.1.1a1.9 1.9 0 1 1-2.7-2.7l.1-.1a1.5 1.5 0 0 0-1.1-2.6h-.2a1.9 1.9 0 1 1 0-3.8h.1a1.5 1.5 0 0 0 1.1-2.6l-.1-.1a1.9 1.9 0 1 1 2.7-2.7l.1.1a1.5 1.5 0 0 0 2.6-1.1V3.3a1.9 1.9 0 1 1 3.8 0v.1a1.5 1.5 0 0 0 2.6 1.1l.1-.1a1.9 1.9 0 1 1 2.7 2.7l-.1.1a1.5 1.5 0 0 0 1.1 2.6h.2a1.9 1.9 0 1 1 0 3.8h-.1a1.5 1.5 0 0 0-1.4.9Z"/>`)}
      </button>
    </div>

    ${recommendations.length ? `
      <section class="home-recs" aria-label="Recommended exercises">
        <h2 class="home-recs-title">Recommended</h2>
        <div class="home-recs-list">${recommendations.map(trainCardHtml).join("")}</div>
      </section>` : ""}
  `;
}

function renderHomeQuests() {
  const quests = dailyQuestViews(loadExerciseProgress());
  const visible = homeQuestsExpanded ? quests : quests.slice(0, 3);
  const rows = visible.map((quest) => {
    let pill;
    if (quest.claimed) {
      pill = '<span class="quest-pill quest-pill-claimed">Claimed</span>';
    } else if (quest.claimable) {
      pill = `<button class="quest-pill quest-pill-claimable" data-quest-claim="${quest.id}" type="button">+${quest.reward} <img src="assets/cogni-coin-23.png" alt="coins"></button>`;
    } else {
      pill = `<span class="quest-pill quest-pill-progress" style="--quest-progress: ${Math.round(quest.progressPct * 100)}%">+${quest.reward} <img src="assets/cogni-coin-23.png" alt="coins"></span>`;
    }
    return `
      <div class="home-quest-row">
        <span>${escapeHtml(quest.label)}</span>
        ${pill}
      </div>
    `;
  }).join("");
  // Custom "set task" is gone — only our preset daily quests (which reset each day).
  const newTaskRow = "";
  const hiddenClaimable = homeQuestsExpanded ? 0 : quests.slice(3).filter((quest) => quest.claimable).length;
  const moreButton = quests.length > 3
    ? `<button class="home-quests-more" data-quests-more type="button">${homeQuestsExpanded ? "less" : "more"}${hiddenClaimable ? `<b class="quests-more-badge">${hiddenClaimable}</b>` : ""}</button>`
    : "";
  return `
    <section class="home-quests" aria-label="Daily rewards">
      ${rows}
      ${newTaskRow}
      ${moreButton}
    </section>
  `;
}

// The starting % comes from the onboarding brain-health quiz (20..45) so a
// new user always has room to train; 58 is the fallback when no quiz ran.
function cognitionBaseHealth() {
  try {
    const stored = Number(localStorage.getItem("cogni.brainHealth.v1"));
    if (Number.isFinite(stored) && stored >= cognitionHealthFloor && stored <= 65) return stored;
  } catch {
    // Fall through to the default.
  }
  return cognitionHealthStart;
}

function cognitionHealth(progress) {
  // A week of skipped days erodes the base day by day toward the 18% floor.
  const base = cognitionBaseHealth();
  const hasHistory = Object.keys(progress.days ?? {}).length > 0;
  if (!hasHistory) return base;
  const missedDays = consecutiveMissedTrainingDays(progress, leaderboardExerciseIds);
  const trainedToday = trainingMinutesForDate(progress, leaderboardExerciseIds, localDateKey()) > 0;
  const fullDaysMissed = Math.max(0, missedDays - (trainedToday ? 0 : 1));
  const dailyDecay = Math.max(1, (base - cognitionHealthFloor) / 7);
  return Math.max(cognitionHealthFloor, Math.round(base - fullDaysMissed * dailyDecay));
}

function homeHealthHeadLayers(health) {
  // Red brain at 0%, crossfading through yellow at 50% to green at 100%,
  // on the same scale as homeHealthColor.
  const t = clamp01(health / 100);
  const yellowOpacity = clamp01(t * 2);
  const greenOpacity = clamp01(t * 2 - 1);
  return `
    <img class="home-health-head" src="assets/head.png" alt="">
    <img class="home-health-brain" src="assets/head-brain-red.png" alt="">
    <img class="home-health-brain" src="assets/head-brain-yellow.png" alt="" style="opacity: ${yellowOpacity}">
    <img class="home-health-brain" src="assets/head-brain-green.png" alt="" style="opacity: ${greenOpacity}">
  `;
}

function homeHealthColor(health) {
  // Bright ring that tracks the brain art: vivid red (hue 0) at 0% through
  // yellow at 50% to bright green (hue 120) at 100%.
  return `hsl(${Math.round(clamp01(health / 100) * 120)}, 80%, 54%)`;
}

function homeHealthGaugeSvg(health) {
  const radius = 88;
  const circumference = 2 * Math.PI * radius;
  const arcSpan = 0.75;
  const track = circumference * arcSpan;
  const fill = track * clamp01(health / 100);
  return `
    <svg viewBox="0 0 200 200" aria-hidden="true">
      <circle class="home-health-track" cx="100" cy="100" r="${radius}"
        stroke-dasharray="${track} ${circumference}" transform="rotate(135 100 100)"></circle>
      <circle class="home-health-fill" cx="100" cy="100" r="${radius}" style="stroke: ${homeHealthColor(health)}"
        stroke-dasharray="${fill} ${circumference}" transform="rotate(135 100 100)"></circle>
    </svg>
  `;
}

function screenTimeMinutesLabel(points) {
  const minutes = Math.floor(Math.max(0, points) / screenTimePointsPerMinute);
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours && rest) return `${hours}h and ${rest}m`;
  if (hours) return `${hours}h`;
  return `${rest}m`;
}

// Home leads with the coin balance and nothing else — the rotating app strip
// and its Unlock button moved out, so the number is the whole card. Unlocking
// still lives on the Screen Time tab.
function renderHomePointsCard(minutesToday = 0, goalPct = 0) {
  const wallet = loadScreenTimeWallet();
  return `
    <article class="home-points-card" aria-label="Cogni coins">
      <p class="home-points-label">Balance</p>
      <div class="home-points-balance">
        <strong>${wallet.balance.toLocaleString()}</strong>
        <img src="assets/cogni-coin-45.png" alt="coins">
      </div>
      <p class="home-points-sub">${screenTimeMinutesLabel(wallet.balance)} of screen time</p>
      <div class="home-goal">
        <div class="home-goal-head">
          <span class="home-goal-label">Daily Goal</span>
          <span class="home-goal-count"><b>${minutesToday}</b> / ${dailyTrainingGoalMinutes} min</span>
        </div>
        <div class="home-goal-track" role="progressbar" aria-valuenow="${minutesToday}" aria-valuemin="0" aria-valuemax="${dailyTrainingGoalMinutes}">
          <i style="width: ${goalPct}%"></i>
        </div>
      </div>
    </article>
  `;
}

function openTasksDialog() {
  if (!elements.tasksDialog) return;
  renderTasksDialog();
  if (typeof elements.tasksDialog.showModal === "function" && !elements.tasksDialog.open) {
    elements.tasksDialog.showModal();
  }
}

function closeTasksDialog() {
  elements.tasksDialog?.close();
}

function renderTasksDialog() {
  if (!elements.tasksDialogContent) return;
  const quests = dailyQuestViews(loadExerciseProgress());
  const rows = quests.map((quest) => {
    let pill;
    if (quest.claimed) {
      pill = '<span class="quest-pill quest-pill-claimed">Claimed</span>';
    } else if (quest.claimable) {
      pill = `<button class="quest-pill quest-pill-claimable" data-quest-claim="${quest.id}" type="button">+${quest.reward} <img src="assets/cogni-coin-23.png" alt="coins"></button>`;
    } else {
      pill = `<span class="quest-pill quest-pill-progress" style="--quest-progress: ${Math.round(quest.progressPct * 100)}%">+${quest.reward} <img src="assets/cogni-coin-23.png" alt="coins"></span>`;
    }
    const remove = quest.id.startsWith("custom-")
      ? `<button class="task-remove" data-task-remove="${quest.id}" type="button" aria-label="Remove task">&times;</button>`
      : "";
    return `
      <div class="home-quest-row">
        <span>${escapeHtml(quest.label)}</span>
        <div class="task-row-actions">${pill}${remove}</div>
      </div>
    `;
  }).join("");
  elements.tasksDialogContent.innerHTML = `
    <div class="home-quests">${rows}</div>
    <form class="task-add-row" data-task-add-form>
      <select name="taskExercise" aria-label="Exercise">
        ${Object.entries(customTaskExerciseLabels).map(([id, label]) => `<option value="${id}">${escapeHtml(label)}</option>`).join("")}
      </select>
      <select name="taskMinutes" aria-label="Minutes">
        ${customTaskMinuteChoices.map((minutes) => `<option value="${minutes}"${minutes === 10 ? " selected" : ""}>${minutes} min</option>`).join("")}
      </select>
      <button type="submit">Add</button>
    </form>
    <p class="task-add-hint">Your task pays 10 coins per minute — e.g. 15 min = +150.</p>
  `;
}

function renderTopStatus() {
  const progress = loadExerciseProgress();
  const streak = calculateDailyTrainingStreak(progress, leaderboardExerciseIds);
  if (elements.topStreakCount) elements.topStreakCount.textContent = streak;
  renderTopActionButton();
  updateTopNotificationBadge(socialIncomingRequestCount);
}

function renderTopActionButton() {
  if (!elements.topNotificationButton) return;
  const isProfilePage = elements.appShell.classList.contains("profile-open");
  elements.topNotificationButton.hidden = !isProfilePage;
  elements.topNotificationButton.dataset.topAction = isProfilePage ? "settings" : "none";
  elements.topNotificationButton.setAttribute("aria-label", isProfilePage ? "Profile settings" : "Notifications");
  elements.topNotificationButton.innerHTML = `${isProfilePage ? topActionIcons.settings : topActionIcons.notifications}<span id="top-notification-count" hidden>0</span>`;
  elements.topNotificationCount = elements.topNotificationButton.querySelector("#top-notification-count");
}

function handleTopActionClick() {
  if (elements.appShell.classList.contains("profile-open")) {
    openSettingsDrawer();
  }
}

function openSettingsDrawer() {
  const drawer = document.querySelector("#settings-drawer");
  if (!drawer || typeof drawer.showModal !== "function") return;
  wireSettings();
  renderSettings();
  if (!drawer.open) drawer.showModal();
}

// Fill the account panel from the live session.
function renderSettings() {
  const emailNode = document.querySelector("#settings-account-email");
  const methodNode = document.querySelector("#settings-account-method");
  if (emailNode) emailNode.textContent = authUser?.email || "—";
  if (methodNode) methodNode.textContent = signInMethodLabel(authUser?.provider);
  const nameInput = document.querySelector("#settings-name-input");
  if (nameInput && document.activeElement !== nameInput) nameInput.value = profileDisplayName(loadUserProfile());
}

let settingsWired = false;
function wireSettings() {
  if (settingsWired) return;
  settingsWired = true;

  const items = [...document.querySelectorAll("[data-settings-tab]")];
  const panels = [...document.querySelectorAll("[data-settings-panel]")];
  for (const item of items) {
    item.addEventListener("click", () => {
      const tab = item.dataset.settingsTab;
      items.forEach((i) => i.classList.toggle("is-active", i === item));
      panels.forEach((p) => {
        const on = p.dataset.settingsPanel === tab;
        p.classList.toggle("is-active", on);
        p.hidden = !on;
      });
    });
  }

  const closeDrawer = () => document.querySelector("#settings-drawer")?.close();

  // Display name: what the leaderboard and battles show. The social handle
  // stays stable underneath; only the name is user-editable.
  document.querySelector("#settings-name-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const input = document.querySelector("#settings-name-input");
    const existing = loadUserProfile();
    const name = String(input?.value ?? "").trim().slice(0, 30);
    if (!name) { if (input) input.value = profileDisplayName(existing); return; }
    const handle = normalizeProfileHandle(existing.handle);
    saveUserProfile({ ...existing, handle, name, avatarInitial: normalizeProfileAvatar(name, handle) });
    syncSocialProfileQuietly();
    renderAccountMenu();
    syncRailAccount();
    input?.blur();
    showToast("Display name saved.");
  });

  document.querySelector("#settings-upgrade")?.addEventListener("click", () => {
    closeDrawer();
    openPricingModal();
  });

  document.querySelector("#settings-signout")?.addEventListener("click", async () => {
    if (authSyncDirty) await pushSyncState();
    clearTesterSession();
    try { await supabase.auth.signOut(); } catch { /* reload clears session regardless */ }
    window.location.reload();
  });

  document.querySelector("#settings-reset-local")?.addEventListener("click", () => {
    if (!window.confirm("Reset saved progress on this device? Synced progress returns when you sign back in.")) return;
    for (let i = localStorage.length - 1; i >= 0; i -= 1) {
      const key = localStorage.key(i);
      if (key && (key.startsWith("cogni.") || key.startsWith("brainer.")) && key !== "cogni.supabaseAuth.v1") {
        localStorage.removeItem(key);
      }
    }
    window.location.reload();
  });

  // Permanent account deletion (required by App Store guideline 5.1.1(v)). The
  // actual delete happens server-side in the delete-account Edge Function, which
  // removes the auth user and their data with the service_role key.
  document.querySelector("#settings-delete-account")?.addEventListener("click", async () => {
    if (!supabase || !authUser) return;
    if (!window.confirm("Permanently delete your account and all training data? This cannot be undone.")) return;
    const btn = document.querySelector("#settings-delete-account");
    if (btn) { btn.disabled = true; btn.textContent = "Deleting…"; }
    try {
      const { error } = await supabase.functions.invoke("delete-account", { body: {} });
      if (error) throw error;
      try { await supabase.auth.signOut(); } catch { /* clearing below regardless */ }
      for (let i = localStorage.length - 1; i >= 0; i -= 1) {
        const key = localStorage.key(i);
        if (key && (key.startsWith("cogni.") || key.startsWith("brainer."))) localStorage.removeItem(key);
      }
      window.location.href = "/";
    } catch {
      if (btn) { btn.disabled = false; btn.textContent = "Delete"; }
      showToast("Couldn't delete your account. Please try again or email support.");
    }
  });

  // Reduce motion: reflect + persist as a root class the CSS already keys off.
  const motionKey = "cogni.pref.reduceMotion.v1";
  const motion = document.querySelector("#pref-reduce-motion");
  if (motion) {
    motion.checked = localStorage.getItem(motionKey) === "1";
    document.documentElement.classList.toggle("reduce-motion", motion.checked);
    motion.addEventListener("change", () => {
      localStorage.setItem(motionKey, motion.checked ? "1" : "0");
      document.documentElement.classList.toggle("reduce-motion", motion.checked);
    });
  }

  const hapticsKey = "cogni.pref.haptics.v1";
  const haptics = document.querySelector("#pref-haptics");
  if (haptics) {
    haptics.checked = localStorage.getItem(hapticsKey) !== "0";
    haptics.addEventListener("change", () => {
      localStorage.setItem(hapticsKey, haptics.checked ? "1" : "0");
    });
  }
}

// ---------------------------------------------------------------------------
// Accounts: the web training app (not mobile) is gated behind sign-in. A
// signed-in user's cogni.* localStorage is mirrored to the server so progress
// follows the account across devices.
// ---------------------------------------------------------------------------
let authMode = "login";
let authSyncDirty = false;
let authSyncing = false;
const authSyncedAtKey = "cogni.__syncedAt";
const authSyncExclude = new Set([
  // The Supabase session belongs to the device: never uploaded, never wiped by a pull.
  "cogni.supabaseAuth.v1",
  "cogni.supabaseAuth.v1-code-verifier",
  "cogni.tester",
  "cogni.testerSession",
  "cogni.localDataResetToken",
  "cogni.demoDataSeedToken",
  "cogni.uiMode.v1",
  "cogni.lead.v1",
  authSyncedAtKey
]);

// Sign-in is required on every platform now (Apple/Google first).
function authIsGated() {
  return true;
}

// Landing page <-> app visibility. The marketing landing is the only public
// surface on the web; entering the app itself requires an account.
function showLanding() {
  // The marketing landing is part of the browsable web version — it must never
  // appear inside the native app, which is gated by the sign-in wall instead.
  if (cogniUiMode === "play") return;
  const landing = document.querySelector("#landing");
  if (!landing) return;
  // Visibility is driven by the landing-active class (see styles.css), set
  // pre-paint by the inline head script so the app shell never flashes first.
  document.documentElement.classList.add("landing-active");
  // A signed-in visitor sees "Open the app" in the header instead of sign-in.
  const signedIn = !!authUser && !guestMode && authUser.provider !== "guest";
  document.documentElement.classList.toggle("landing-signed-in", signedIn);
  syncRouteLanding();
}

function enterApp() {
  document.documentElement.classList.remove("landing-active");
}

// Set when the gate is opened from a landing-page button, so onAuthenticated
// can land the user where they were headed instead of the default hub.
let pendingLandingDestination = null;

// Pricing toggle + plan CTAs. Free starts the app through the auth gate; the
// paid plans open the same gate today (billing isn't wired yet), so signing up
// is never blocked — the plan choice is remembered for when checkout exists.
let pricingWired = false;
function wirePricing() {
  if (pricingWired) return;
  const section = document.querySelector("#landing-pricing");
  if (!section) return;
  pricingWired = true;

  const setBilling = (mode) => {
    section.dataset.billing = mode;
    for (const opt of section.querySelectorAll("[data-billing-set]")) {
      opt.classList.toggle("is-active", opt.dataset.billingSet === mode);
      opt.setAttribute("aria-selected", opt.dataset.billingSet === mode ? "true" : "false");
    }
    for (const price of section.querySelectorAll(".landing-plan-price[data-price-annual]")) {
      const amount = price.querySelector(".landing-plan-amount");
      const per = price.querySelector(".landing-plan-per");
      if (amount) amount.textContent = price.dataset[mode === "annual" ? "priceAnnual" : "priceMonthly"];
      if (per) per.textContent = price.dataset[mode === "annual" ? "perAnnual" : "perMonthly"];
    }
  };
  for (const opt of section.querySelectorAll("[data-billing-set]")) {
    opt.addEventListener("click", () => setBilling(opt.dataset.billingSet));
  }

  for (const cta of section.querySelectorAll("[data-plan-cta]")) {
    cta.addEventListener("click", () => {
      selectedPlan = cta.dataset.planCta;
      const start = () => { enterApp(); showExerciseHub(); };
      if (!requireAuth("Create a free account to start training.")) return;
      start();
    });
  }
}
let selectedPlan = "free";

// The exercise library (web): kled-style search, filters, sort, view and count
// over the static cards. "/" focuses the search; the scope select opens playlists.
function wireLibrary() {
  const page = document.querySelector(".exercise-page");
  const grid = page?.querySelector("#lib-grid");
  if (!grid) return;
  const cards = [...grid.querySelectorAll(".exercise-card")];
  const chips = [...page.querySelectorAll("[data-opp]")];
  const tierRank = { strongest: 0, solid: 1, light: 2 };
  // Fixed order: strongest evidence first, then the hand-set order.
  cards
    .sort((a, b) => (tierRank[a.dataset.tier] - tierRank[b.dataset.tier]) || (Number(a.dataset.order) - Number(b.dataset.order)))
    .forEach((card) => grid.append(card));
  // One row of chips filters by domain; a card can carry two domains.
  const apply = (domain) => {
    chips.forEach((chip) => chip.classList.toggle("is-active", chip.dataset.opp === domain));
    cards.forEach((card) => {
      const match = domain === "all" || String(card.dataset.domain ?? "").split(" ").includes(domain);
      card.classList.toggle("lib-hidden", !match);
    });
  };
  chips.forEach((chip) => chip.addEventListener("click", () => apply(chip.dataset.opp)));
  apply("all");
}

let landingWired = false;
function wireLanding() {
  if (landingWired) return;
  landingWired = true;
  const start = () => {
    if (!requireAuth("Create a free account to start training.")) return;
    enterApp();
    showExerciseHub();
  };
  // "Take the measurement" is a promise about the IQ test, so it lands there —
  // whether the visitor is already signed in (go now) or has to sign in first
  // (pendingLandingDestination survives the gate so onAuthenticated lands there).
  const startMeasurement = () => {
    pendingLandingDestination = "assessments";
    if (!requireAuth("Sign in to take the IQ test.")) return;
    pendingLandingDestination = null;
    enterApp();
    showAssessments();
  };
  // Every landing CTA is "Continue with Google". A visitor who is already signed
  // in goes straight to the test; everyone else starts the OAuth round trip.
  const continueWithGoogle = () => {
    pendingLandingDestination = "assessments";
    if (authUser && !guestMode && authUser.provider !== "guest") { startMeasurement(); return; }
    if (!supabaseEnabled) { startMeasurement(); return; }
    startWebGoogleSignIn();
  };
  document.querySelector("#landing-start")?.addEventListener("click", continueWithGoogle);
  document.querySelector("#landing-start-2")?.addEventListener("click", continueWithGoogle);
  document.querySelector("#site-google")?.addEventListener("click", continueWithGoogle);
  document.querySelector("#landing-start-top")?.addEventListener("click", start);
  // "Explore exercises": the training section, no sign-in in the way.
  document.querySelector("#landing-how")?.addEventListener("click", () => {
    document.querySelector("#landing-train")?.scrollIntoView({ behavior: "smooth", block: "start" });
  });
  const preview = document.querySelector("#landing-preview");
  if (preview && !preview.childElementCount) preview.innerHTML = iqPreviewHtml();
  // Local development only: a way into the app without an account, the same
  // guest path the sign-in wall offers on localhost. Never rendered in production.
  const skipHost = document.querySelector("#landing-skip-host");
  if (skipHost && skipSignInAllowed()) {
    skipHost.innerHTML = `<button class="landing-skip" id="landing-skip" type="button">Skip for now (test mode)</button>`;
    skipHost.querySelector("#landing-skip")?.addEventListener("click", enterAsGuest);
  }
  wirePricing();
  // The marquee loops by translating one full copy of its items off-screen,
  // so the track needs exactly two copies.
  const marquee = document.querySelector("#landing-marquee-track");
  if (marquee) {
    for (const item of [...marquee.children]) {
      const copy = item.cloneNode(true);
      copy.setAttribute("aria-hidden", "true");
      marquee.append(copy);
    }
  }
  document.querySelector("#landing-testiq")?.addEventListener("click", () => {
    // Remembered across the gate so signing in lands on the test, not the hub.
    pendingLandingDestination = "assessments";
    if (!requireAuth("Sign in to take the IQ test.")) return;
    pendingLandingDestination = null;
    enterApp();
    showAssessments();
  });
  document.querySelector("#landing-signin")?.addEventListener("click", () => {
    wireAuthGate();
    showAuthGate("login");
  });
  // Back into the app from a signed-in look at the landing.
  document.querySelector("#site-open-app")?.addEventListener("click", () => {
    enterApp();
    showAssessments();
  });
  wireAccountMenu();
  wireSidebarToggle();
}

// Lightweight transient toast (bottom-center).
let toastTimer = null;
function showToast(message) {
  document.querySelector(".cogni-toast")?.remove();
  window.clearTimeout(toastTimer);
  const toast = document.createElement("div");
  toast.className = "cogni-toast";
  toast.setAttribute("role", "status");
  toast.textContent = message;
  document.body.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add("is-visible"));
  toastTimer = window.setTimeout(() => {
    toast.classList.remove("is-visible");
    window.setTimeout(() => toast.remove(), 250);
  }, 2200);
}

// Collapsible sidebar: a desktop collapse toggle, and a mobile hamburger
// drawer (ChatGPT-style) sharing the same nav.
const sidebarCollapsedKey = "cogni.sidebarCollapsed.v1";
let sidebarToggleWired = false;
function wireSidebarToggle() {
  if (sidebarToggleWired) return;
  const hamburger = document.querySelector("#nav-hamburger");
  const collapse = document.querySelector("#sidebar-collapse");
  const backdrop = document.querySelector("#sidebar-backdrop");
  if (!hamburger || !collapse) return;
  sidebarToggleWired = true;

  const isMobile = () => window.matchMedia("(max-width: 820px)").matches;
  const root = document.documentElement;

  const openDrawer = () => {
    root.classList.add("sidebar-open");
    hamburger.setAttribute("aria-expanded", "true");
  };
  const closeDrawer = () => {
    root.classList.remove("sidebar-open");
    hamburger.setAttribute("aria-expanded", "false");
  };
  const setCollapsed = (collapsed) => {
    root.classList.toggle("sidebar-collapsed", collapsed);
    try { localStorage.setItem(sidebarCollapsedKey, collapsed ? "1" : "0"); } catch {}
  };

  // Restore the desktop collapsed preference.
  try { if (localStorage.getItem(sidebarCollapsedKey) === "1") root.classList.add("sidebar-collapsed"); } catch {}

  hamburger.addEventListener("click", () => {
    if (isMobile()) {
      root.classList.contains("sidebar-open") ? closeDrawer() : openDrawer();
    } else {
      setCollapsed(false);
    }
  });

  collapse.addEventListener("click", () => {
    if (isMobile()) closeDrawer();
    else setCollapsed(true);
  });

  backdrop?.addEventListener("click", closeDrawer);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && root.classList.contains("sidebar-open")) closeDrawer();
  });

  // Sidebar footer: See Pricing hands off to the landing pricing, Web
  // Extension opens the extension sheet, Help opens the docs. Tutorials has no
  // content yet, so it surfaces a toast instead of doing nothing.
  document.querySelector("#sidebar-see-pricing")?.addEventListener("click", () => {
    if (isMobile()) closeDrawer();
    openPricingModal();
  });
  // Help opens the docs site.
  document.querySelector("#link-help")?.addEventListener("click", () => {
    if (isMobile()) closeDrawer();
    window.open("/docs", "_blank", "noopener");
  });
  document.querySelector("#link-web-extension")?.addEventListener("click", () => {
    if (isMobile()) closeDrawer();
    openExtensionDialog();
  });
  for (const id of ["#link-tutorials"]) {
    document.querySelector(id)?.addEventListener("click", () => {
      if (isMobile()) closeDrawer();
      showToast("Page not available currently");
    });
  }
  // A nav choice on mobile closes the drawer.
  document.querySelector(".side-nav")?.addEventListener("click", (event) => {
    if (isMobile() && event.target.closest(".side-nav-button")) closeDrawer();
  });
  // Leaving mobile width clears the drawer state so desktop isn't stuck open.
  window.matchMedia("(max-width: 820px)").addEventListener("change", (e) => {
    if (!e.matches) closeDrawer();
  });
}

// Sidebar account menu: avatar + handle that opens Settings / Logout / plan.
let accountMenuWired = false;
function wireAccountMenu() {
  if (accountMenuWired) return;
  const root = document.querySelector("#sidebar-account");
  const button = document.querySelector("#sidebar-account-button");
  const menu = document.querySelector("#sidebar-account-menu");
  if (!root || !button || !menu) return;
  accountMenuWired = true;

  const close = () => {
    menu.hidden = true;
    root.removeAttribute("data-open");
    button.setAttribute("aria-expanded", "false");
  };
  const open = () => {
    renderAccountMenu();
    menu.hidden = false;
    root.setAttribute("data-open", "");
    button.setAttribute("aria-expanded", "true");
  };
  button.addEventListener("click", (event) => {
    event.stopPropagation();
    menu.hidden ? open() : close();
  });
  document.addEventListener("click", (event) => {
    if (!menu.hidden && !root.contains(event.target)) close();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !menu.hidden) close();
  });

  document.querySelector("#account-settings")?.addEventListener("click", () => {
    close();
    openSettingsDrawer();
  });
  // The marketing landing, viewable while signed in; browser back returns to the app.
  document.querySelector("#account-landing")?.addEventListener("click", () => {
    close();
    document.documentElement.classList.remove("sidebar-open");
    document.querySelector("#app-shell")?.classList.remove("sidebar-open");
    showLanding();
    window.scrollTo({ top: 0 });
  });
  document.querySelector("#account-logout")?.addEventListener("click", async () => {
    close();
    if (authSyncDirty) await pushSyncState();
    clearTesterSession();
    try { await supabase.auth.signOut(); } catch { /* reload clears session regardless */ }
    window.location.reload();
  });
  document.querySelector("#account-upgrade")?.addEventListener("click", () => {
    close();
    openPricingModal();
  });

  renderAccountMenu();
}

// Fill the account button + menu from the stored profile. Plan is Free until
// billing exists.
function renderAccountMenu() {
  const profile = loadUserProfile();
  const nameNode = document.querySelector("#sidebar-account-name");
  const avatarNode = document.querySelector("#sidebar-account-avatar");
  if (nameNode) nameNode.textContent = profileDisplayName(profile);
  if (avatarNode) avatarNode.textContent = profile.avatarInitial || "C";
}

// Gate an action behind sign-in. In ungated contexts (the /iq funnel, the
// mobile app) or when already signed in, the action just runs.
function requireAuth(message) {
  if (!authIsGated() || authUser) return true;
  wireAuthGate();
  showAuthGate("login", message);
  return false;
}

// Account-synced keys: the app's own data lives under both "cogni." and the
// legacy "brainer." prefix (exercise progress). Both must follow the account.
function isSyncKey(key) {
  return typeof key === "string"
    && (key.startsWith("cogni.") || key.startsWith("brainer."))
    && !authSyncExclude.has(key);
}

function collectSyncState() {
  const out = {};
  for (let i = 0; i < localStorage.length; i += 1) {
    const key = localStorage.key(i);
    if (isSyncKey(key)) out[key] = localStorage.getItem(key);
  }
  return out;
}

function applySyncState(state) {
  const stale = [];
  for (let i = 0; i < localStorage.length; i += 1) {
    const key = localStorage.key(i);
    if (isSyncKey(key)) stale.push(key);
  }
  stale.forEach((key) => localStorage.removeItem(key));
  for (const [key, value] of Object.entries(state || {})) {
    // Older snapshots carried another device's session; only sync keys are applied.
    if (typeof value === "string" && isSyncKey(key)) localStorage.setItem(key, value);
  }
}

// Cloud sync lives in the Supabase `user_state` table: one private row per
// account, guarded by RLS so a user can only ever touch their own.
async function pushSyncState() {
  if (guestMode || !authUser || authSyncing) return;
  authSyncing = true;
  authSyncDirty = false;
  try {
    const updatedAt = new Date().toISOString();
    const { error } = await supabase
      .from("user_state")
      .upsert({ user_id: authUser.id, state: collectSyncState(), updated_at: updatedAt }, { onConflict: "user_id" });
    if (error) authSyncDirty = true; // retry on the next tick
    else localStorage.setItem(authSyncedAtKey, updatedAt);
  } catch {
    authSyncDirty = true;
  } finally {
    authSyncing = false;
  }
}

// Pull the account's snapshot when another device wrote a newer one. Returns
// true when it triggered a reload, so callers stop what they were doing.
async function pullSyncState() {
  if (guestMode || !authUser) return false;
  try {
    const { data, error } = await supabase
      .from("user_state")
      .select("state, updated_at")
      .eq("user_id", authUser.id)
      .maybeSingle();
    if (error || !data?.state) return false;
    const localSyncedAt = localStorage.getItem(authSyncedAtKey);
    if (data.updated_at && data.updated_at !== localSyncedAt) {
      applySyncState(data.state);
      localStorage.setItem(authSyncedAtKey, data.updated_at);
      window.location.reload();
      return true;
    }
  } catch {
    // Keep local state if the pull fails.
  }
  return false;
}

// Flag a sync whenever app state changes, by wrapping localStorage writes.
const nativeSetItem = Storage.prototype.setItem;
Storage.prototype.setItem = function setItemWithSyncFlag(key, value) {
  nativeSetItem.call(this, key, value);
  if (authUser && isSyncKey(key)) authSyncDirty = true;
};

function startSyncLoop() {
  window.setInterval(() => { if (authSyncDirty) pushSyncState(); }, 6000);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { if (authSyncDirty) pushSyncState(); return; }
    // A tab left open (a phone browser resumes without reloading) would otherwise
    // push its old snapshot over a newer one written elsewhere, e.g. an account
    // reset. Coming back into view with nothing unsynced, it pulls first; never
    // in the middle of an exercise or a test.
    const shell = elements.appShell;
    if (!authSyncDirty && !authSyncing && !shell?.classList.contains("game-active") && !shell?.classList.contains("cat-immersive")) pullSyncState();
  });
  // Best-effort final flush. sendBeacon can't carry the Supabase auth header,
  // so this is a normal request that may not finish; the 6s interval and the
  // visibilitychange flush above are what actually keep state current.
  window.addEventListener("pagehide", () => {
    if (authUser && authSyncDirty) pushSyncState();
  });
}

// The app's own view of the signed-in account, mapped off the Supabase session.
function supabaseAuthUser(user) {
  if (!user) return null;
  const provider = user.app_metadata?.provider ?? "email";
  const avatarUrl = String(user.user_metadata?.avatar_url || user.user_metadata?.picture || "");
  return { id: user.id, email: user.email ?? "", provider, avatarUrl: /^https:\/\//.test(avatarUrl) ? avatarUrl : "" };
}

// "google" -> "Google", "email" -> "Email & password".
function signInMethodLabel(provider) {
  if (provider === "google") return "Google";
  if (provider === "apple") return "Apple";
  return "Email & password";
}

// Supabase returns technical messages; keep the UI copy human.
function friendlyAuthError(error, fallback = "Something went wrong. Try again.") {
  const message = String(error?.message ?? "");
  if (/invalid login credentials/i.test(message)) return "Wrong email or password.";
  if (/already registered|already exists/i.test(message)) return "An account with that email already exists.";
  if (/password/i.test(message) && /short|least|weak/i.test(message)) return "Password must be at least 6 characters.";
  if (/invalid.*email|email.*invalid/i.test(message)) return "Enter a valid email address.";
  if (/rate limit|too many/i.test(message)) return "Too many attempts. Please wait a moment.";
  return message || fallback;
}

async function initAuth() {
  wireLanding();
  wireLibrary();
  wireAuthGate();
  wireSignInFirst();
  const nativeWall = cogniUiMode === "play";
  let session = null;
  try {
    const { data } = await supabase.auth.getSession();
    session = data?.session ?? null;
  } catch {
    // Auth unreachable. Native keeps the wall (nothing loads without it);
    // web opens the app as a guest.
    if (cogniUiMode === "pro") { bootWebIntoApp(); return; }
    showLanding();
    finalizeBootAsLanding();
    return;
  }
  if (!session?.user) {
    // Not signed in. Both native and web open on the sign-in wall now — a new
    // web visitor signs in with Google first, then onboarding, then the test;
    // there is no guest dashboard any more.
    const authError = new URLSearchParams(window.location.search).get("autherror");
    if (authError) setSignInError("Sign-in didn't complete. Please try again.");
    if (testerSessionActive()) { enterAsTester({ resume: true }); return; }
    if (cogniUiMode === "pro") { bootWebIntoSignIn(); return; }
    showLanding();
    finalizeBootAsLanding();
    return;
  }
  authUser = supabaseAuthUser(session.user);
  // Pull the account's state if another device wrote a newer snapshot.
  if (await pullSyncState()) return; // reloading
  onAuthenticated();
}

// A signed-out (or auth-unreachable) boot ends on the landing: normalize a
// deep-linked app path back to "/" and open the router for later navigation.
function finalizeBootAsLanding() {
  if (cogniUiMode === "pro" && window.location.pathname !== "/") {
    history.replaceState({ landing: true }, "", "/");
  }
  routerReady = true;
}

// Web opens straight on the app — the dashboard is the front door, there is no
// marketing landing. A deep link routes to its tab; anything else lands on Cogni
// Measurement. Works signed in or as a guest (sign-in is prompted when needed).
function bootWebIntoApp() {
  enterApp();
  const bootTab = routePathToTab[routeBootPath];
  applyingRoute = true;
  let landedPath = routeTabToPath.assessments;
  if (bootTab && routeTabHandler(bootTab)) {
    routeTabHandler(bootTab)();
    landedPath = routeTabToPath[bootTab] ?? landedPath;
  } else {
    landFrontDoor();
    landedPath = iqTestAvailable() ? routeTabToPath.assessments : routeTabToPath.exercises;
  }
  applyingRoute = false;
  if (window.location.pathname !== landedPath) {
    history.replaceState({ tab: routePathToTab[landedPath] }, "", landedPath);
  }
  routerReady = true;
  renderProfileOnboarding();
}

// Web first-run gate: no session yet, so the sign-in wall is the whole screen.
// Nothing behind it renders until Google (or email) sign-in succeeds — a new
// visitor has no way into the app without an account.
function bootWebIntoSignIn() {
  // The marketing landing is the front door for a signed-out visitor; Google
  // sign-in starts from its buttons, and "Log in" opens the email gate.
  hideSignInFirst();
  showLanding();
  finalizeBootAsLanding();
}

function onAuthenticated() {
  hideAuthGate();
  hideSignInFirst();
  resolveIqOwner();
  const emailNode = document.querySelector("#settings-account-email");
  const accountBlock = document.querySelector("#settings-account");
  if (emailNode) emailNode.textContent = authUser.email;
  if (accountBlock) accountBlock.hidden = false;
  startSyncLoop();
  // Load the real Pro entitlement (paywall unlocks reflect it once it resolves).
  refreshEntitlement();
  // Publish display name + latest IQ to the social profile; pull ratings back.
  repairPlaceholderProfile();
  resetBattleState();
  syncPublicStatus().then(() => { if (elements.appShell.classList.contains("profile-open")) renderProfile(); refreshReferralPanels(); });
  // A new account that arrived through an invite link credits its referrer.
  claimPendingReferral().then((claimed) => { if (claimed) syncPublicStatus().then(refreshReferralPanels); });
  // An invite to a friend's lobby joins it once the account is in.
  claimPendingLobby().catch(() => {});
  // First launch on mobile: the story onboarding runs before the app.
  if (needsOnboarding()) {
    showOnboarding();
    return;
  }
  renderAccountMenu();
  const isBoot = !routerReady;
  const bootTab = (isBoot && cogniUiMode === "pro") ? routePathToTab[routeBootPath] : null;
  // Set the moment a sign-in is initiated (see the auth handlers). It survives an
  // OAuth redirect / sync reload, so a fresh login always lands IN the app even
  // when it bounces back through the root URL.
  let justSignedIn = false;
  try {
    justSignedIn = sessionStorage.getItem("cogni.enterAfterAuth") === "1";
    if (justSignedIn) sessionStorage.removeItem("cogni.enterAfterAuth");
  } catch { /* sessionStorage unavailable */ }
  // The root URL is the landing for everyone (kled-style: the app lives at its
  // own paths), and ?landing=1 asks for it anywhere. A sign-in bouncing back
  // through the root still lands in the app.
  if (isBoot && cogniUiMode === "pro" && (landingRequested || (routeBootPath === "/" && !justSignedIn))) {
    routerReady = true;
    showLanding();
    history.replaceState({ landing: true }, "", "/");
    return;
  }

  // No marketing landing any more: a returning, signed-in visitor on the root
  // opens straight on the dashboard, same as a deep link or a fresh sign-in.
  enterApp();
  // Pick the initial section. On the first (boot) auth, honor a deep-linked
  // path like /profile; otherwise default to Home (the AI Chat page).
  // applyingRoute suppresses the automatic pushState so we can replaceState the
  // final URL (no phantom history entry).
  applyingRoute = true;
  let landedPath = cogniUiMode === "pro" ? routeTabToPath.assessments : routeTabToPath.exercises;
  if (justSignedIn && cogniUiMode === "pro") {
    // A brand-new sign-in / sign-up always lands on Home, which surfaces the
    // big "take the IQ test" nudge, rather than dropping into a deep-linked tab.
    pendingLandingDestination = null;
    landFrontDoor();
    landedPath = iqTestAvailable() ? routeTabToPath.assessments : routeTabToPath.exercises;
  } else if (pendingLandingDestination === "assessments") {
    pendingLandingDestination = null;
    showAssessments();
    landedPath = routeTabToPath.assessments;
  } else if (bootTab && routeTabHandler(bootTab)) {
    routeTabHandler(bootTab)();
    landedPath = routeTabToPath[bootTab];
  } else if (cogniUiMode === "pro") {
    landFrontDoor(); // web default: the IQ test is the front door
    landedPath = iqTestAvailable() ? routeTabToPath.assessments : routeTabToPath.exercises;
  } else {
    showExerciseHub(); // native keeps its Exercises default
  }
  applyingRoute = false;
  if (cogniUiMode === "pro" && window.location.pathname !== landedPath) {
    history.replaceState({ tab: routePathToTab[landedPath] }, "", landedPath);
  }
  routerReady = true;
  renderProfileOnboarding();
  handleCheckoutReturn();
}

// ---------------------------------------------------------------------------
// Sign-in-first wall: Apple + Google are the very first thing in the app, on
// every platform. Nothing else is reachable until a session exists.
// ---------------------------------------------------------------------------
function showSignInFirst() {
  const wall = document.querySelector("#signin-first");
  if (wall) wall.hidden = false;
  updateOverlayScrollLock();
  syncNativeNavigationChrome();
}

function hideSignInFirst() {
  const wall = document.querySelector("#signin-first");
  if (wall) wall.hidden = true;
  updateOverlayScrollLock();
  syncNativeNavigationChrome();
}

// Lock the page behind a full-screen auth overlay so scrolling the overlay on
// iOS can't chain through to the landing underneath (which left the landing
// scrolled down, hiding the "Get sharper" CTA after closing the overlay).
function updateOverlayScrollLock() {
  const gate = document.querySelector("#auth-gate");
  const wall = document.querySelector("#signin-first");
  const open = (gate && !gate.hidden) || (wall && !wall.hidden);
  document.documentElement.classList.toggle("overlay-open", !!open);
}

function setSignInError(message) {
  const node = document.querySelector("#signin-first-error");
  if (!node) return;
  node.textContent = message || "";
  node.hidden = !message;
}

// After any successful sign-in (email, Apple or Google), pull the account's
// cloud state — reloading if the server copy is newer — otherwise seed it from
// whatever is on this device.
async function completeSignIn(user) {
  authUser = supabaseAuthUser(user);
  if (!authUser) return;
  if (await pullSyncState()) return; // reloading with the pulled state
  await pushSyncState();
  onAuthenticated();
}

async function handleAppleSignIn() {
  setSignInError("");
  markEnterAfterAuth();
  const plugin = window.Capacitor?.Plugins?.SignInWithApple;
  if (!plugin?.authorize) {
    setSignInError("Apple sign-in isn't available here — use Google or email.");
    return;
  }
  try {
    const result = await plugin.authorize({ requestedScopes: [0, 1] }); // 0=email, 1=fullName
    const identityToken = result?.response?.identityToken;
    if (!identityToken) {
      setSignInError("Apple sign-in was cancelled.");
      return;
    }
    // Supabase verifies the identity token against Apple directly.
    const { data, error } = await supabase.auth.signInWithIdToken({
      provider: "apple",
      token: identityToken
    });
    if (error || !data?.user) {
      setSignInError(friendlyAuthError(error, "Apple sign-in failed. Try again."));
      return;
    }
    await completeSignIn(data.user);
  } catch (err) {
    const msg = (err && (err.message || err.errorMessage)) ? String(err.message || err.errorMessage) : "";
    // Apple rejects both on user-cancel and on misconfiguration; only the former is a cancel.
    if (/cancel/i.test(msg) || err?.code === "1001" || err?.code === 1001) {
      setSignInError("Apple sign-in was cancelled.");
    } else {
      setSignInError("Apple sign-in couldn't start. Make sure Sign in with Apple is enabled for this app, then try again.");
    }
  }
}

// Google sign-in. On the web this is a plain redirect Supabase completes for us.
// On native the redirect can't return into the bundled webview, so we open
// Google in an in-app browser and come back through the `cogni://auth-callback`
// deep link, which carries a PKCE code we exchange for a session.
const GOOGLE_NATIVE_REDIRECT = "cogni://auth-callback";

// Remember that the user is actively signing in, so onAuthenticated lands them
// in the app even when the flow bounces back through the root URL (OAuth
// redirect / sync reload). Cleared as soon as it's consumed.
function markEnterAfterAuth() {
  try { sessionStorage.setItem("cogni.enterAfterAuth", "1"); } catch { /* no sessionStorage */ }
}

function startWebGoogleSignIn() {
  if (testerMode()) { enterAsTester(); return Promise.resolve(); }
  markEnterAfterAuth();
  return supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: window.location.origin }
  });
}

async function startNativeGoogleSignIn() {
  setSignInError("");
  const Browser = window.Capacitor?.Plugins?.Browser;
  if (!Browser?.open) {
    setSignInError("Google sign-in isn't available here — use Apple or email.");
    return;
  }
  try {
    // skipBrowserRedirect: we open the URL ourselves so the app stays put.
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: GOOGLE_NATIVE_REDIRECT, skipBrowserRedirect: true }
    });
    if (error || !data?.url) {
      setSignInError(friendlyAuthError(error, "Couldn't start Google sign-in. Try again."));
      return;
    }
    await Browser.open({ url: data.url, presentationStyle: "popover" });
  } catch {
    setSignInError("Couldn't open Google sign-in. Try again.");
  }
}

let googleDeepLinkWired = false;
function wireGoogleDeepLink() {
  if (googleDeepLinkWired) return;
  const App = window.Capacitor?.Plugins?.App;
  if (!App?.addListener) return;
  googleDeepLinkWired = true;
  App.addListener("appUrlOpen", (event) => {
    const raw = event?.url || "";
    if (!raw.startsWith("cogni://auth")) return;
    handleGoogleDeepLink(raw);
  });
}

async function handleGoogleDeepLink(rawUrl) {
  try { window.Capacitor?.Plugins?.Browser?.close?.(); } catch {}
  let params;
  try {
    const url = new URL(rawUrl);
    // PKCE returns ?code=…; implicit style returns the values in the fragment.
    params = url.searchParams.get("code") || url.searchParams.get("error")
      ? url.searchParams
      : new URLSearchParams(url.hash.replace(/^#/, ""));
  } catch {
    params = new URLSearchParams(rawUrl.split(/[?#]/)[1] || "");
  }
  if (params.get("error") || params.get("error_description")) {
    setSignInError("Google sign-in didn't complete. Please try again.");
    return;
  }
  try {
    const code = params.get("code");
    let result;
    if (code) {
      result = await supabase.auth.exchangeCodeForSession(code);
    } else if (params.get("access_token")) {
      result = await supabase.auth.setSession({
        access_token: params.get("access_token"),
        refresh_token: params.get("refresh_token") ?? ""
      });
    } else {
      setSignInError("Google sign-in didn't complete. Please try again.");
      return;
    }
    if (result.error || !result.data?.user) {
      setSignInError(friendlyAuthError(result.error, "Google sign-in didn't complete. Please try again."));
      return;
    }
    await completeSignIn(result.data.user);
  } catch {
    setSignInError("Couldn't finish Google sign-in. Try again.");
  }
}

let signInFirstWired = false;
function wireSignInFirst() {
  if (signInFirstWired) return;
  signInFirstWired = true;
  wireGoogleDeepLink();
  // Apple sign-in needs the native plugin, so on the web it would only ever fail
  // — hide it there and let Google (and email) be the path.
  if (!window.Capacitor?.isNativePlatform?.()) {
    const apple = document.querySelector("#signin-apple");
    if (apple) apple.hidden = true;
  }
  document.querySelector("#signin-apple")?.addEventListener("click", handleAppleSignIn);
  document.querySelector("#signin-google")?.addEventListener("click", () => {
    if (window.Capacitor?.isNativePlatform?.()) {
      startNativeGoogleSignIn();
      return;
    }
    startWebGoogleSignIn();
  });
  document.querySelector("#signin-email")?.addEventListener("click", () => {
    wireAuthGate();
    showAuthGate("login");
  });
  // Dev-only skip, so the app + onboarding can be tested without a real account.
  const skip = document.querySelector("#signin-skip");
  if (skip && skipSignInAllowed()) {
    skip.hidden = false;
    skip.addEventListener("click", enterAsGuest);
  }
}

// The skip is a mobile-only convenience — it appears only in the native app, never on
// the web. Remove or tighten this before an App Store release.
function skipSignInAllowed() {
  if (window.Capacitor?.isNativePlatform?.() === true) return true;
  // Local development only: lets a dev server preview the app without a session.
  return ["localhost", "127.0.0.1"].includes(window.location.hostname);
}

// Enters the app as a local guest — no Supabase session, sync suppressed. Goes
// through the normal post-auth path so onboarding still runs.
function enterAsGuest() {
  setSignInError("");
  guestMode = true;
  authUser = { id: "guest-local", email: "guest@local", provider: "guest" };
  markEnterAfterAuth();
  onAuthenticated();
}

function showAuthGate(mode, message) {
  authMode = mode;
  const gate = document.querySelector("#auth-gate");
  if (!gate) return;
  gate.hidden = false;
  const isSignup = mode === "signup";
  const subtitleOverride = typeof message === "string" ? message : null;
  document.querySelector("#auth-title").textContent = isSignup ? "Create your account" : "Welcome back";
  document.querySelector("#auth-subtitle").textContent = subtitleOverride
    || (isSignup ? "Start training and save your progress" : "Sign in to continue your training");
  document.querySelector("#auth-submit").textContent = isSignup ? "Create account" : "Sign in";
  document.querySelector("#auth-switch-text").textContent = isSignup
    ? "Already have an account?"
    : "Don't have an account?";
  document.querySelector("#auth-switch").textContent = isSignup ? "Sign in" : "Sign up";
  document.querySelector("#auth-forgot").hidden = isSignup;
  const pw = document.querySelector("#auth-form")?.password;
  if (pw) pw.autocomplete = isSignup ? "new-password" : "current-password";
  setAuthError("");
  updateOverlayScrollLock();
}

function hideAuthGate() {
  const gate = document.querySelector("#auth-gate");
  if (gate) gate.hidden = true;
  updateOverlayScrollLock();
}

function setAuthError(message) {
  const node = document.querySelector("#auth-error");
  if (!node) return;
  node.textContent = message;
  node.hidden = !message;
}

let authGateWired = false;
function wireAuthGate() {
  if (authGateWired) return;
  authGateWired = true;

  // The gate is an overlay; closing it reveals the landing or app underneath.
  document.querySelector("#auth-back")?.addEventListener("click", hideAuthGate);

  // This is a plain <a href="/api/auth/google"> in the markup; auth now goes
  // through Supabase, so intercept it on both platforms.
  document.querySelector("#auth-google")?.addEventListener("click", (event) => {
    event.preventDefault();
    if (window.Capacitor?.isNativePlatform?.()) startNativeGoogleSignIn();
    else startWebGoogleSignIn();
  });

  document.querySelector("#auth-switch")?.addEventListener("click", () => {
    showAuthGate(authMode === "login" ? "signup" : "login");
  });

  document.querySelector("#auth-eye")?.addEventListener("click", () => {
    const input = document.querySelector("#auth-form")?.password;
    if (input) input.type = input.type === "password" ? "text" : "password";
  });

  document.querySelector("#auth-forgot")?.addEventListener("click", () => {
    setAuthError("Password reset by email is coming soon — reach out on Discord for now.");
  });

  document.querySelector("#auth-form")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (testerMode()) { enterAsTester(); return; }
    const form = event.target;
    const email = form.email.value.trim();
    const password = form.password.value;
    if (!email || !password) {
      setAuthError("Enter your email and password.");
      return;
    }
    const submit = document.querySelector("#auth-submit");
    submit.disabled = true;
    setAuthError("");
    markEnterAfterAuth();
    try {
      const { data, error } = authMode === "signup"
        ? await supabase.auth.signUp({ email, password })
        : await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        setAuthError(friendlyAuthError(error));
        submit.disabled = false;
        return;
      }
      if (!data?.session) {
        // Only happens if email confirmation gets switched back on.
        setAuthError("Check your inbox to confirm your email, then sign in.");
        submit.disabled = false;
        return;
      }
      hideAuthGate();
      hideSignInFirst();
      await completeSignIn(data.user);
    } catch {
      setAuthError("Couldn't reach the server. Check your connection.");
      submit.disabled = false;
    }
  });
  // Sign-out lives in the settings panel now (wireSettings).
}

function renderFriendsPage() {
  if (!elements.friendsPage) return;
  const friends = socialFriendData.friends ?? [];
  elements.friendsPage.innerHTML = `
    <button class="friends-leaderboard-button" type="button" data-open-leaderboard>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 21h8M12 17v4M7 4h10v4a5 5 0 0 1-10 0zM7 6H4v2a4 4 0 0 0 4 4M17 6h3v2a4 4 0 0 1-4 4"/></svg>
      <span>Leaderboards</span>
    </button>

    <section class="friends-add-search" aria-label="Add friends">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m21 21-4.3-4.3M10.8 18a7.2 7.2 0 1 1 0-14.4 7.2 7.2 0 0 1 0 14.4z"/></svg>
      <input data-social-friend-input type="text" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="Add friends...">
    </section>
    <p class="friend-status friends-page-status" data-state="${escapeHtml(socialFriendStatusState)}" data-social-friend-status>${escapeHtml(socialFriendStatus)}</p>

    <section class="friends-main-list" aria-label="Friends list">
      <div class="friend-list">${renderSocialFriends(friends, true)}</div>
    </section>

    <button class="friends-invite-button" type="button" data-social-send-friend>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2.5 20a5.5 5.5 0 0 1 11 0M12.5 19a4.5 4.5 0 0 1 9 0M19 14v5M16.5 16.5h5"/></svg>
      <span>Invite Friends</span>
    </button>
  `;
}

function handleHomePageClick(_event) {
  if (_event.target.closest("[data-home-train]")) showExerciseHub();
  if (_event.target.closest("[data-screentime-buy-time]")) openScreenTimeDialog();
  if (_event.target.closest("[data-tasks-open]")) openTasksDialog();
  const questButton = _event.target.closest("[data-quest-claim]");
  if (questButton) {
    spawnCoinClaimBurst(questButton);
    claimDailyQuest(questButton.dataset.questClaim);
    pulseHomeBalance();
  }
  const lockedPill = _event.target.closest(".quest-pill-progress");
  if (lockedPill) nudgeLockedQuestPill(lockedPill);
  if (_event.target.closest("[data-quests-more]")) {
    homeQuestsExpanded = !homeQuestsExpanded;
    renderHomePage();
  }
}

// Claim feedback: a "+N coins" float that rises from the tapped pill (added to
// the enclosing dialog when there is one, so it paints above the top layer).
function spawnCoinClaimBurst(button) {
  const rect = button.getBoundingClientRect();
  const float = document.createElement("div");
  float.className = "coin-claim-float";
  float.innerHTML = `<span>${escapeHtml(button.textContent.trim())}</span><img src="assets/cogni-coin-23.png" alt="">`;
  float.style.left = `${rect.left + rect.width / 2}px`;
  float.style.top = `${rect.top - 6}px`;
  (button.closest("dialog") ?? document.body).appendChild(float);
  window.setTimeout(() => float.remove(), 1200);
}

function pulseHomeBalance() {
  const balance = document.querySelector(".home-points-balance");
  if (!balance) return;
  balance.classList.add("balance-pop");
  window.setTimeout(() => balance.classList.remove("balance-pop"), 650);
}

function nudgeLockedQuestPill(pill) {
  if (pill.classList.contains("quest-pill-shake")) return;
  pill.classList.add("quest-pill-shake");
  window.setTimeout(() => pill.classList.remove("quest-pill-shake"), 450);
}

function handleTasksDialogClick(event) {
  const questButton = event.target.closest("[data-quest-claim]");
  if (questButton) {
    spawnCoinClaimBurst(questButton);
    claimDailyQuest(questButton.dataset.questClaim);
    renderTasksDialog();
    return;
  }
  const lockedPill = event.target.closest(".quest-pill-progress");
  if (lockedPill) nudgeLockedQuestPill(lockedPill);
  const removeButton = event.target.closest("[data-task-remove]");
  if (removeButton) {
    removeCustomTask(removeButton.dataset.taskRemove);
    renderTasksDialog();
    renderHomePage();
  }
}

function handleTasksDialogSubmit(event) {
  const form = event.target.closest("[data-task-add-form]");
  if (!form) return;
  event.preventDefault();
  if (addExerciseTask(form.taskExercise.value, form.taskMinutes.value)) {
    renderTasksDialog();
    renderHomePage();
  }
}

function handleFriendsPageClick(event) {
  if (event.target.closest("[data-open-leaderboard]")) {
    openSocialLeaderboard();
    return;
  }

  const sendButton = event.target.closest("[data-social-send-friend]");
  if (sendButton) {
    shareCogniInvite();
    return;
  }

  const responseButton = event.target.closest("[data-social-friend-response]");
  if (responseButton) {
    handleSocialFriendResponse(responseButton);
  }
}

function handleFriendsPageKeydown(event) {
  const input = event.target.closest("[data-social-friend-input]");
  if (!input || event.key !== "Enter") return;
  event.preventDefault();
  handleSocialFriendRequestSubmit(input);
}

function handleSocialLeaderboardClick(event) {
  const timeframeButton = event.target.closest("[data-leaderboard-timeframe]");
  if (timeframeButton) {
    selectedLeaderboardTimeframe = timeframeButton.dataset.leaderboardTimeframe;
    renderSocialLeaderboard();
    return;
  }

  const sendButton = event.target.closest("[data-social-send-friend]");
  if (sendButton) {
    handleSocialFriendRequestSubmit(sendButton);
    return;
  }

  const responseButton = event.target.closest("[data-social-friend-response]");
  if (responseButton) {
    handleSocialFriendResponse(responseButton);
  }
}

async function openFriendDialog() {
  if (!elements.friendDialog) return;
  elements.friendStatus.textContent = "";
  elements.friendHandleInput.value = "";
  if (typeof elements.friendDialog.showModal === "function" && !elements.friendDialog.open) {
    elements.friendDialog.showModal();
  }
  await refreshFriendRequests();
  elements.friendHandleInput.focus();
}

function closeFriendDialog() {
  elements.friendDialog?.close();
}

async function handleFriendRequestSubmit(event) {
  event.preventDefault();
  const userProfile = loadUserProfile();
  const fromHandle = normalizeProfileHandle(userProfile.handle);
  const friendHandleValue = String(elements.friendHandleInput.value ?? "").trim();
  if (!friendHandleValue) {
    setFriendStatus("Enter a valid @ username.", "error");
    return;
  }
  const toHandle = normalizeProfileHandle(friendHandleValue);
  if (fromHandle === toHandle) {
    setFriendStatus("You cannot add yourself.", "error");
    return;
  }
  setFriendStatus("Sending request...", "loading");
  try {
    await upsertSocialProfile(userProfile);
    const result = await socialApiRequest("/api/friend-requests", {
      method: "POST",
      body: {
        fromHandle,
        toHandle
      }
    });
    elements.friendHandleInput.value = "";
    if (!result.duplicate) {
      awardXpEvent("friend_invite", 50, "Friend invite", { sourceId: `friend-invite-${toHandle}`, handle: toHandle });
      if (elements.appShell.classList.contains("profile-open")) renderProfile();
      if (elements.socialLeaderboardDialog?.open) renderSocialLeaderboard();
    }
    setFriendStatus(result.duplicate ? `Request already exists for ${toHandle}.` : `Friend request sent to ${toHandle}.`, "success");
    await refreshFriendRequests();
    await refreshHomeSocialBadge();
    if (elements.socialLeaderboardDialog?.open) await refreshSocialHubFriends();
  } catch (error) {
    setFriendStatus(friendApiErrorMessage(error), "error");
  }
}

async function handleFriendResponseClick(event) {
  const button = event.target.closest("[data-friend-response]");
  if (!button) return;
  setFriendStatus("Updating request...", "loading");
  try {
    await socialApiRequest("/api/friend-requests/respond", {
      method: "POST",
      body: {
        handle: normalizeProfileHandle(loadUserProfile().handle),
        requestId: button.dataset.friendRequestId,
        action: button.dataset.friendResponse
      }
    });
    setFriendStatus(button.dataset.friendResponse === "accept" ? "Friend request accepted." : "Friend request declined.", "success");
    await refreshFriendRequests();
    await refreshHomeSocialBadge();
    if (elements.socialLeaderboardDialog?.open) await refreshSocialHubFriends();
  } catch (error) {
    setFriendStatus(friendApiErrorMessage(error), "error");
  }
}

async function refreshFriendRequests() {
  if (!elements.friendFriendsList || !elements.friendIncomingList || !elements.friendOutgoingList) return;
  const handle = normalizeProfileHandle(loadUserProfile().handle);
  elements.friendFriendsList.innerHTML = `<p class="friend-empty">Loading...</p>`;
  elements.friendIncomingList.innerHTML = `<p class="friend-empty">Loading...</p>`;
  elements.friendOutgoingList.innerHTML = `<p class="friend-empty">Loading...</p>`;
  try {
    await upsertSocialProfile(loadUserProfile());
    const data = await socialApiRequest(`/api/friend-requests?handle=${encodeURIComponent(handle)}`);
    renderFriendLists(data);
  } catch (error) {
    elements.friendFriendsList.innerHTML = `<p class="friend-empty">Could not reach the social server.</p>`;
    elements.friendIncomingList.innerHTML = `<p class="friend-empty">Could not reach the social server.</p>`;
    elements.friendOutgoingList.innerHTML = "";
    setFriendStatus(friendApiErrorMessage(error), "error");
  }
}

function renderFriendLists(data) {
  const handle = normalizeProfileHandle(loadUserProfile().handle);
  elements.friendFriendsList.innerHTML = (data.friends ?? []).length
    ? data.friends.map((request) => {
      const friendHandle = request.fromHandle === handle ? request.toHandle : request.fromHandle;
      return `
        <article class="friend-list-item">
          <strong>${escapeHtml(friendHandle)}</strong>
          <span>Friend</span>
        </article>
      `;
    }).join("")
    : `<p class="friend-empty">No friends yet.</p>`;

  elements.friendIncomingList.innerHTML = (data.incoming ?? []).length
    ? data.incoming.map((request) => `
      <article class="friend-list-item">
        <strong>${escapeHtml(request.fromHandle)}</strong>
        <div>
          <button type="button" data-friend-response="accept" data-friend-request-id="${escapeHtml(request.id)}">Accept</button>
          <button type="button" data-friend-response="decline" data-friend-request-id="${escapeHtml(request.id)}">Decline</button>
        </div>
      </article>
    `).join("")
    : `<p class="friend-empty">No incoming requests.</p>`;

  elements.friendOutgoingList.innerHTML = (data.outgoing ?? []).length
    ? data.outgoing.map((request) => `
      <article class="friend-list-item">
        <strong>${escapeHtml(request.toHandle)}</strong>
        <span>Pending</span>
      </article>
    `).join("")
    : `<p class="friend-empty">No sent requests.</p>`;
}

async function upsertSocialProfile(userProfile) {
  return socialApiRequest("/api/social/profile", {
    method: "POST",
    body: {
      handle: normalizeProfileHandle(userProfile.handle),
      avatarInitial: normalizeProfileAvatar(userProfile.avatarInitial, userProfile.handle),
      avatarImage: normalizeProfileAvatarImage(userProfile.avatarImage)
    }
  });
}

function syncSocialProfileQuietly() {
  upsertSocialProfile(loadUserProfile()).catch(() => {});
}

// ---------------------------------------------------------------------------
// Social layer, backed by Supabase (`profiles` + `friend_requests`). This keeps
// the original path/response shapes so the existing UI code is unchanged, but
// identity now comes from the session and RLS enforces who may read or write.
// ---------------------------------------------------------------------------
async function socialProfileByHandle(handle) {
  const { data } = await supabase.from("profiles").select("id, handle").eq("handle", handle).maybeSingle();
  return data ?? null;
}

async function socialHandlesByIds(ids) {
  const unique = [...new Set(ids)].filter(Boolean);
  if (!unique.length) return new Map();
  const { data } = await supabase.from("profiles").select("id, handle").in("id", unique);
  return new Map((data ?? []).map((row) => [row.id, row.handle]));
}

function socialRequestShape(row, handles) {
  return {
    id: row.id,
    fromHandle: handles.get(row.from_user) ?? "",
    toHandle: handles.get(row.to_user) ?? "",
    status: row.status,
    createdAt: row.created_at
  };
}

async function socialApiRequest(path, options = {}) {
  if (!authUser) throw new Error("Sign in to use friends.");
  const method = options.method ?? "GET";
  const body = options.body ?? {};

  // Claim / update this account's @handle. The unique index is what stops two
  // accounts holding the same one.
  if (path.startsWith("/api/social/profile")) {
    const handle = normalizeProfileHandle(body.handle);
    const { data, error } = await supabase
      .from("profiles")
      .update({ handle, avatar_initial: body.avatarInitial ?? null, avatar_url: /^https:\/\//.test(String(body.avatarImage ?? "")) ? String(body.avatarImage) : null, updated_at: new Date().toISOString() })
      .eq("id", authUser.id)
      .select("id, handle, avatar_initial")
      .maybeSingle();
    if (error) {
      if (/duplicate|unique/i.test(error.message)) throw new Error("That @ username is already taken.");
      throw new Error(error.message);
    }
    return { user: { handle: data?.handle ?? handle, avatarInitial: data?.avatar_initial ?? "" } };
  }

  if (path.startsWith("/api/friend-requests/respond")) {
    const status = body.action === "accept" ? "accepted" : "declined";
    // RLS also restricts this to the recipient.
    const { data, error } = await supabase
      .from("friend_requests")
      .update({ status, responded_at: new Date().toISOString() })
      .eq("id", body.requestId)
      .eq("to_user", authUser.id)
      .select("*")
      .maybeSingle();
    if (error || !data) throw new Error("Friend request not found.");
    return { request: socialRequestShape(data, await socialHandlesByIds([data.from_user, data.to_user])) };
  }

  if (path.startsWith("/api/friend-requests")) {
    if (method === "POST") {
      const toHandle = normalizeProfileHandle(body.toHandle);
      const target = await socialProfileByHandle(toHandle);
      if (!target) throw new Error("That @ username is not registered yet.");
      if (target.id === authUser.id) throw new Error("You cannot add yourself.");
      const pair = `and(from_user.eq.${authUser.id},to_user.eq.${target.id}),and(from_user.eq.${target.id},to_user.eq.${authUser.id})`;
      const { data: existing } = await supabase
        .from("friend_requests").select("*").or(pair).neq("status", "declined").maybeSingle();
      if (existing) {
        return {
          request: socialRequestShape(existing, await socialHandlesByIds([existing.from_user, existing.to_user])),
          duplicate: true
        };
      }
      const { data, error } = await supabase
        .from("friend_requests")
        .insert({ from_user: authUser.id, to_user: target.id })
        .select("*")
        .maybeSingle();
      if (error) throw new Error(error.message);
      return { request: socialRequestShape(data, await socialHandlesByIds([data.from_user, data.to_user])) };
    }

    // GET: everything this account is a party to. RLS already scopes it.
    const { data, error } = await supabase
      .from("friend_requests").select("*")
      .or(`from_user.eq.${authUser.id},to_user.eq.${authUser.id}`);
    if (error) throw new Error(error.message);
    const rows = data ?? [];
    const handles = await socialHandlesByIds(rows.flatMap((row) => [row.from_user, row.to_user]));
    return {
      incoming: rows.filter((r) => r.to_user === authUser.id && r.status === "pending").map((r) => socialRequestShape(r, handles)),
      outgoing: rows.filter((r) => r.from_user === authUser.id && r.status === "pending").map((r) => socialRequestShape(r, handles)),
      friends: rows.filter((r) => r.status === "accepted").map((r) => socialRequestShape(r, handles))
    };
  }

  throw new Error("Unsupported social request.");
}

function setFriendStatus(message, state = "") {
  if (!elements.friendStatus) return;
  elements.friendStatus.textContent = message;
  elements.friendStatus.dataset.state = state;
}

function setSocialFriendStatus(message, state = "") {
  socialFriendStatus = message;
  socialFriendStatusState = state;
  [
    elements.socialLeaderboardContent?.querySelector("[data-social-friend-status]"),
    elements.friendsPage?.querySelector("[data-social-friend-status]")
  ].filter(Boolean).forEach((status) => {
    status.textContent = message;
    status.dataset.state = state;
  });
}

function setHomeSocialBadge(count) {
  socialIncomingRequestCount = Math.max(0, Number(count) || 0);
  const badge = elements.homePage?.querySelector("[data-social-request-badge]");
  if (badge) {
    badge.textContent = socialIncomingRequestCount > 9 ? "9+" : String(socialIncomingRequestCount);
    badge.hidden = socialIncomingRequestCount <= 0;
  }
  updateTopNotificationBadge(socialIncomingRequestCount);
}

function updateTopNotificationBadge(count) {
  if (!elements.topNotificationCount) return;
  if (elements.topNotificationButton?.dataset.topAction === "settings") {
    elements.topNotificationCount.hidden = true;
    return;
  }
  const normalizedCount = Math.max(0, Number(count) || 0);
  elements.topNotificationCount.textContent = normalizedCount > 9 ? "9+" : String(normalizedCount);
  elements.topNotificationCount.hidden = normalizedCount <= 0;
}

async function refreshHomeSocialBadge() {
  const handle = normalizeProfileHandle(loadUserProfile().handle);
  try {
    await upsertSocialProfile(loadUserProfile());
    const data = await socialApiRequest(`/api/friend-requests?handle=${encodeURIComponent(handle)}`);
    setHomeSocialBadge((data.incoming ?? []).length);
  } catch {
    setHomeSocialBadge(0);
  }
}

async function shareCogniInvite() {
  const handle = normalizeProfileHandle(loadUserProfile().handle);
  const inviteUrl = buildCogniInviteUrl(handle);
  const shareData = {
    title: "Join me on Cogni",
    text: `Add me on Cogni: ${handle}`,
    url: inviteUrl
  };

  try {
    if (navigator.share) {
      await navigator.share(shareData);
      socialFriendStatus = "Invite ready to send.";
      socialFriendStatusState = "success";
      renderFriendsPage();
      return;
    }

    if (!navigator.clipboard?.writeText) throw new Error("Sharing is unavailable.");
    await navigator.clipboard.writeText(`${shareData.text}\n${shareData.url}`);
    socialFriendStatus = "Invite link copied.";
    socialFriendStatusState = "success";
    renderFriendsPage();
  } catch (error) {
    if (error?.name === "AbortError") return;
    socialFriendStatus = "Could not open sharing. Try again from your phone.";
    socialFriendStatusState = "error";
    renderFriendsPage();
  }
}

function buildCogniInviteUrl(handle) {
  const cleanHandle = normalizeProfileHandle(handle).replace(/^@/, "");
  return `https://getcogni.app/invite?from=${encodeURIComponent(cleanHandle)}`;
}

async function handleSocialFriendRequestSubmit(sourceButton = null) {
  const userProfile = loadUserProfile();
  const fromHandle = normalizeProfileHandle(userProfile.handle);
  const input = currentSocialFriendInput(sourceButton);
  const friendHandleValue = String(input?.value ?? "").trim();
  if (!friendHandleValue) {
    setSocialFriendStatus("Enter a valid @ username.", "error");
    return;
  }
  const toHandle = normalizeProfileHandle(friendHandleValue);
  if (fromHandle === toHandle) {
    setSocialFriendStatus("You cannot add yourself.", "error");
    return;
  }

  setSocialFriendStatus("Sending request...", "loading");
  try {
    await upsertSocialProfile(userProfile);
    const result = await socialApiRequest("/api/friend-requests", {
      method: "POST",
      body: { fromHandle, toHandle }
    });
    if (!result.duplicate) {
      awardXpEvent("friend_invite", 50, "Friend invite", { sourceId: `friend-invite-${toHandle}`, handle: toHandle });
      if (elements.appShell.classList.contains("profile-open")) renderProfile();
    }
    if (input) input.value = "";
    socialFriendStatus = result.duplicate ? `Request already exists for ${toHandle}.` : `Friend request sent to ${toHandle}.`;
    socialFriendStatusState = "success";
    await refreshSocialHubFriends();
  } catch (error) {
    setSocialFriendStatus(friendApiErrorMessage(error), "error");
  }
}

function currentSocialFriendInput(sourceButton = null) {
  const scopedRoot = sourceButton?.closest?.(".friends-page, #social-leaderboard-content");
  return scopedRoot?.querySelector("[data-social-friend-input]")
    ?? elements.friendsPage?.querySelector("[data-social-friend-input]")
    ?? elements.socialLeaderboardContent?.querySelector("[data-social-friend-input]");
}

async function handleSocialFriendResponse(button) {
  setSocialFriendStatus("Updating request...", "loading");
  try {
    await socialApiRequest("/api/friend-requests/respond", {
      method: "POST",
      body: {
        handle: normalizeProfileHandle(loadUserProfile().handle),
        requestId: button.dataset.friendRequestId,
        action: button.dataset.socialFriendResponse
      }
    });
    socialFriendStatus = button.dataset.socialFriendResponse === "accept"
      ? "Friend request accepted."
      : "Friend request declined.";
    socialFriendStatusState = "success";
    await refreshSocialHubFriends();
  } catch (error) {
    setSocialFriendStatus(friendApiErrorMessage(error), "error");
  }
}

async function refreshSocialHubFriends() {
  const handle = normalizeProfileHandle(loadUserProfile().handle);
  try {
    await upsertSocialProfile(loadUserProfile());
    socialFriendData = await socialApiRequest(`/api/friend-requests?handle=${encodeURIComponent(handle)}`);
    setHomeSocialBadge((socialFriendData.incoming ?? []).length);
  } catch (error) {
    socialFriendData = { friends: [], incoming: [], outgoing: [] };
    socialFriendStatus = friendApiErrorMessage(error);
    socialFriendStatusState = "error";
  }
  renderSocialLeaderboard();
  if (elements.appShell.classList.contains("friends-open")) renderFriendsPage();
}

function friendApiErrorMessage(error) {
  const detail = error?.message || "Friend request failed.";
  return `${detail} Online friend requests need the Cogni social server. Invite links still work.`;
}

function calculateDailyTrainingStreak(progress, exerciseIds, targetMinutes = 5) {
  let streak = 0;
  const cursor = new Date();
  for (let index = 0; index < 365; index += 1) {
    const dateKey = localDateKey(cursor);
    if (trainingMinutesForDate(progress, exerciseIds, dateKey) < targetMinutes) break;
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

// Days-trained streak: consecutive days (ending today) with at least one
// completed exercise of any kind. Drives the "first exercise of the day"
// streak notification; counts up each day the user trains.
function daysTrainedStreak(progress) {
  const days = progress.days ?? {};
  let streak = 0;
  const cursor = new Date();
  for (let index = 0; index < 400; index += 1) {
    const dateKey = localDateKey(cursor);
    const day = days[dateKey];
    const trained = day && Object.values(day).some((entry) => Number(entry?.sessions ?? 0) > 0);
    if (!trained) break;
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

const streakNotifiedDateKey = "cogni.streakNotifiedDate.v1";

// Fires once on the first completed exercise of the day, celebrating the
// running streak. Idempotent per calendar day via a stored marker.
function maybeNotifyStreak() {
  // Streak notifications removed from the product. Streak counts still show on
  // the Profile/Screen Time pages; we just don't interrupt with a toast.
}

function showStreakNotification(days) {
  hapticSuccess();
  document.querySelector(".streak-toast")?.remove();
  const toast = document.createElement("div");
  toast.className = "streak-toast";
  toast.setAttribute("role", "status");
  const dayWord = days === 1 ? "day" : "days";
  const headline = days === 1 ? "Streak started!" : `${days}-day streak!`;
  const sub = days === 1
    ? "First session done — come back tomorrow to keep it alive."
    : `${days} ${dayWord} in a row. Keep it locked in.`;
  toast.innerHTML = `
    <span class="streak-toast-flame" aria-hidden="true">🔥</span>
    <div class="streak-toast-copy">
      <strong>${escapeHtml(headline)}</strong>
      <span>${escapeHtml(sub)}</span>
    </div>`;
  document.body.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add("show"));
  const dismiss = () => {
    toast.classList.remove("show");
    window.setTimeout(() => toast.remove(), 400);
  };
  toast.addEventListener("click", dismiss);
  window.setTimeout(dismiss, 4200);
}

function consecutiveMissedTrainingDays(progress, exerciseIds, targetMinutes = 5) {
  let missed = 0;
  const cursor = new Date();
  for (let index = 0; index < 30; index += 1) {
    const dateKey = localDateKey(cursor);
    if (trainingMinutesForDate(progress, exerciseIds, dateKey) >= targetMinutes) break;
    missed += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return missed;
}

function homeStreakDays(progress, exerciseIds, targetMinutes = 5) {
  const labels = ["Su", "M", "Tu", "W", "Th", "F", "S"];
  return Array.from({ length: 5 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() + index);
    const dateKey = localDateKey(date);
    return {
      label: labels[date.getDay()],
      today: index === 0,
      complete: trainingMinutesForDate(progress, exerciseIds, dateKey) >= targetMinutes
    };
  });
}

function trainingMinutesForDate(progress, exerciseIds, dateKey) {
  const day = progress.days?.[dateKey] ?? {};
  const durationMs = exerciseIds.reduce((sum, exerciseId) => sum + Number(day[exerciseId]?.durationMs ?? 0), 0);
  return Math.floor(durationMs / 60000);
}

// ---------------------------------------------------------------------------
// Web site chrome: a top navigation bar instead of a sidebar. The app is dark
// only (the light theme and its switch went on 2026-12-09); the marketing
// landing keeps its own paper colours and does not read the theme at all.
// ---------------------------------------------------------------------------
function applyTheme() {
  document.documentElement.dataset.theme = "dark";
  // Forget the old preference so nothing downstream can read it back.
  try { localStorage.removeItem("cogni.theme.v2"); } catch { /* private mode */ }
}

// ---------------------------------------------------------------------------
// Studies: the published research behind the lab. Independent, peer-reviewed
// work on the paradigms the exercises and the test draw on. Static content,
// rendered once per visit; the chips filter by domain. No sign-in needed.
// ---------------------------------------------------------------------------
const STUDY_DOMAINS = {
  memory: { label: "Working memory", icon: "memory" },
  intelligence: { label: "Fluid intelligence", icon: "strongest" },
  training: { label: "Training & transfer", icon: "solid" },
  attention: { label: "Attention & control", icon: "focus" },
  speed: { label: "Processing speed", icon: "speed" },
  reasoning: { label: "Reasoning", icon: "reasoning" },
  tech: { label: "Technology & mind", icon: "adaptive" }
};
const STUDIES = [
  // Working memory & n-back
  { d: "memory", design: "Experiment", n: "N = 70", title: "Improving fluid intelligence with training on working memory", authors: "Jaeggi, Buschkuehl, Jonides & Perrig", year: 2008, journal: "PNAS", doi: "10.1073/pnas.0801268105" },
  { d: "memory", design: "Randomised trial", n: "N = 62", title: "Short- and long-term benefits of cognitive training", authors: "Jaeggi, Buschkuehl, Jonides & Shah", year: 2011, journal: "PNAS", doi: "10.1073/pnas.1103228108" },
  { d: "memory", design: "Experiment", n: "Two samples", title: "The concurrent validity of the N-back task as a working memory measure", authors: "Jaeggi, Buschkuehl, Perrig & Meier", year: 2010, journal: "Memory", doi: "10.1080/09658211003702171" },
  { d: "memory", design: "Experiment", n: "N = 132", title: "Working memory, attention control, and the N-back task: a question of construct validity", authors: "Kane, Conway, Miura & Colflesh", year: 2007, journal: "Journal of Experimental Psychology: Learning, Memory, and Cognition", doi: "10.1037/0278-7393.33.3.615" },
  { d: "memory", design: "Experiment", n: "Origin of the n-back", title: "Age differences in short-term retention of rapidly changing information", authors: "Kirchner", year: 1958, journal: "Journal of Experimental Psychology", doi: "10.1037/h0043688" },
  { d: "memory", design: "Meta-analysis", n: "20 studies", title: "Improving fluid intelligence with training on working memory: a meta-analysis", authors: "Au, Sheehan, Tsai, Duncan, Buschkuehl & Jaeggi", year: 2015, journal: "Psychonomic Bulletin & Review", doi: "10.3758/s13423-014-0699-x" },
  { d: "memory", design: "Meta-analysis", n: "33 studies", title: "Working memory training revisited: a multi-level meta-analysis of n-back training studies", authors: "Soveri, Antfolk, Karlsson, Salo & Laine", year: 2017, journal: "Psychonomic Bulletin & Review", doi: "10.3758/s13423-016-1217-0" },
  { d: "memory", design: "Review", n: "Narrative review", title: "Training and plasticity of working memory", authors: "Klingberg", year: 2010, journal: "Trends in Cognitive Sciences", doi: "10.1016/j.tics.2010.05.002" },
  { d: "memory", design: "Experiment", n: "Young and older adults", title: "Transfer of learning after updating training mediated by the striatum", authors: "Dahlin, Neely, Larsson, Bäckman & Nyberg", year: 2008, journal: "Science", doi: "10.1126/science.1155466" },
  { d: "memory", design: "Theory", n: "Target article", title: "The magical number 4 in short-term memory: a reconsideration of mental storage capacity", authors: "Cowan", year: 2001, journal: "Behavioral and Brain Sciences", doi: "10.1017/S0140525X01003922" },
  { d: "memory", design: "Theory", n: "Classic paper", title: "The magical number seven, plus or minus two: some limits on our capacity for processing information", authors: "Miller", year: 1956, journal: "Psychological Review", doi: "10.1037/h0043158" },
  { d: "memory", design: "Latent-variable study", n: "N = 133", title: "Working memory, short-term memory, and general fluid intelligence: a latent-variable approach", authors: "Engle, Tuholski, Laughlin & Conway", year: 1999, journal: "Journal of Experimental Psychology: General", doi: "10.1037/0096-3445.128.3.309" },
  { d: "memory", design: "Review", n: "Narrative review", title: "Effects and mechanisms of working memory training: a review", authors: "von Bastian & Oberauer", year: 2014, journal: "Psychological Research", doi: "10.1007/s00426-013-0524-6" },
  { d: "memory", design: "Randomised trial", n: "N = 100", title: "Working-memory training in younger and older adults: training gains, transfer, and maintenance", authors: "Brehmer, Westerberg & Bäckman", year: 2012, journal: "Frontiers in Human Neuroscience", doi: "10.3389/fnhum.2012.00063" },
  { d: "memory", design: "Longitudinal", n: "N = 204 · 100 sessions", title: "Hundred days of cognitive training enhance broad cognitive abilities in adulthood: findings from the COGITO study", authors: "Schmiedek, Lövdén & Lindenberger", year: 2010, journal: "Frontiers in Aging Neuroscience", doi: "10.3389/fnagi.2010.00027" },
  { d: "memory", design: "Longitudinal", n: "2-year follow-up", title: "Younger adults show long-term effects of cognitive training on broad cognitive abilities over 2 years", authors: "Schmiedek, Lövdén & Lindenberger", year: 2014, journal: "Developmental Psychology", doi: "10.1037/a0037388" },
  // Fluid intelligence & measurement
  { d: "intelligence", design: "Theory", n: "Classic paper", title: "Theory of fluid and crystallized intelligence: a critical experiment", authors: "Cattell", year: 1963, journal: "Journal of Educational Psychology", doi: "10.1037/h0046743" },
  { d: "intelligence", design: "Theory", n: "Process model", title: "What one intelligence test measures: a theoretical account of the processing in the Raven Progressive Matrices Test", authors: "Carpenter, Just & Shell", year: 1990, journal: "Psychological Review", doi: "10.1037/0033-295X.97.3.404" },
  { d: "intelligence", design: "Review", n: "Normative data", title: "The Raven's Progressive Matrices: change and stability over culture and time", authors: "Raven", year: 2000, journal: "Cognitive Psychology", doi: "10.1006/cogp.1999.0735" },
  { d: "intelligence", design: "Review", n: "Narrative review", title: "The neuroscience of human intelligence differences", authors: "Deary, Penke & Johnson", year: 2010, journal: "Nature Reviews Neuroscience", doi: "10.1038/nrn2793" },
  { d: "intelligence", design: "Experiment", n: "N = 48 · fMRI", title: "Neural mechanisms of general fluid intelligence", authors: "Gray, Chabris & Braver", year: 2003, journal: "Nature Neuroscience", doi: "10.1038/nn1014" },
  { d: "intelligence", design: "Review", n: "Narrative review", title: "Intelligence: new findings and theoretical developments", authors: "Nisbett, Aronson, Blair, Dickens, Flynn, Halpern & Turkheimer", year: 2012, journal: "American Psychologist", doi: "10.1037/a0026699" },
  { d: "intelligence", design: "Review", n: "Narrative review", title: "Why g matters: the complexity of everyday life", authors: "Gottfredson", year: 1997, journal: "Intelligence", doi: "10.1016/S0160-2896(97)90014-3" },
  { d: "intelligence", design: "Longitudinal", n: "N ≈ 70,000", title: "Intelligence and educational achievement", authors: "Deary, Strand, Smith & Fernandes", year: 2007, journal: "Intelligence", doi: "10.1016/j.intell.2006.02.001" },
  { d: "intelligence", design: "Meta-analysis", n: "Longitudinal studies", title: "Intelligence and socioeconomic success: a meta-analytic review of longitudinal research", authors: "Strenze", year: 2007, journal: "Intelligence", doi: "10.1016/j.intell.2006.09.004" },
  { d: "intelligence", design: "Meta-analysis", n: "85 years of findings", title: "The validity and utility of selection methods in personnel psychology", authors: "Schmidt & Hunter", year: 1998, journal: "Psychological Bulletin", doi: "10.1037/0033-2909.124.2.262" },
  { d: "intelligence", design: "Meta-analysis", n: "N > 600,000", title: "How much does education improve intelligence? A meta-analysis", authors: "Ritchie & Tucker-Drob", year: 2018, journal: "Psychological Science", doi: "10.1177/0956797618774253" },
  { d: "intelligence", design: "Review", n: "Narrative review", title: "The role of prefrontal cortex in working-memory capacity, executive attention, and general fluid intelligence", authors: "Kane & Engle", year: 2002, journal: "Psychonomic Bulletin & Review", doi: "10.3758/BF03196323" },
  { d: "intelligence", design: "Re-analysis", n: "N = 149 · 3 years", title: "We can boost IQ: revisiting Kvashchev's experiment", authors: "Stankov & Lee", year: 2020, journal: "Journal of Intelligence", doi: "10.3390/jintelligence8040041" },
  // Training & transfer
  { d: "training", design: "Randomised trial", n: "N = 11,430", title: "Putting brain training to the test", authors: "Owen, Hampshire, Grahn, Stenton, Dajani, Burns, Howard & Ballard", year: 2010, journal: "Nature", doi: "10.1038/nature09042" },
  { d: "training", design: "Review", n: "Evidence review", title: "Do \"brain-training\" programs work?", authors: "Simons, Boot, Charness, Gathercole, Chabris, Hambrick & Stine-Morrow", year: 2016, journal: "Psychological Science in the Public Interest", doi: "10.1177/1529100616661983" },
  { d: "training", design: "Meta-analysis", n: "23 studies", title: "Is working memory training effective? A meta-analytic review", authors: "Melby-Lervåg & Hulme", year: 2013, journal: "Developmental Psychology", doi: "10.1037/a0028228" },
  { d: "training", design: "Review", n: "Critical review", title: "Is working memory training effective?", authors: "Shipstead, Redick & Engle", year: 2012, journal: "Psychological Bulletin", doi: "10.1037/a0027473" },
  { d: "training", design: "Randomised trial", n: "N = 73 · placebo-controlled", title: "No evidence of intelligence improvement after working memory training: a randomized, placebo-controlled study", authors: "Redick, Shipstead, Harrison, Hicks, Fried, Hambrick, Kane & Engle", year: 2013, journal: "Journal of Experimental Psychology: General", doi: "10.1037/a0029082" },
  { d: "training", design: "Randomised trial", n: "Three training groups", title: "Working memory training may increase working memory capacity but not fluid intelligence", authors: "Harrison, Shipstead, Hicks, Hambrick, Redick & Engle", year: 2013, journal: "Psychological Science", doi: "10.1177/0956797613492984" },
  { d: "training", design: "Review", n: "Three meta-analyses", title: "Does far transfer exist? Negative evidence from chess, music, and working memory training", authors: "Sala & Gobet", year: 2017, journal: "Current Directions in Psychological Science", doi: "10.1177/0963721417712760" },
  { d: "training", design: "Review", n: "Evidence review", title: "Education and cognitive functioning across the life span", authors: "Lövdén, Fratiglioni, Glymour, Lindenberger & Tucker-Drob", year: 2020, journal: "Psychological Science in the Public Interest", doi: "10.1177/1529100620920576" },
  { d: "training", design: "Randomised trial", n: "N = 2,832", title: "Effects of cognitive training interventions with older adults: a randomized controlled trial (ACTIVE)", authors: "Ball, Berch, Helmers, Jobe, Leveck, Marsiske, Morris, Rebok, Smith, Tennstedt, Unverzagt & Willis", year: 2002, journal: "JAMA", doi: "10.1001/jama.288.18.2271" },
  { d: "training", design: "Longitudinal", n: "N = 2,832 · 10 years", title: "Ten-year effects of the ACTIVE cognitive training trial on cognition and everyday functioning in older adults", authors: "Rebok, Ball, Guey, Jones, Kim, King, Marsiske, Morris, Tennstedt, Unverzagt & Willis", year: 2014, journal: "Journal of the American Geriatrics Society", doi: "10.1111/jgs.12607" },
  { d: "training", design: "Randomised trial", n: "N = 46", title: "Video game training enhances cognitive control in older adults", authors: "Anguera, Boccanfuso, Rintoul, Al-Hashimi, Faraji, Janowich, Kong, Larraburo, Rolle, Johnston & Gazzaley", year: 2013, journal: "Nature", doi: "10.1038/nature12486" },
  { d: "training", design: "Experiment", n: "Five experiments", title: "Action video game modifies visual selective attention", authors: "Green & Bavelier", year: 2003, journal: "Nature", doi: "10.1038/nature01647" },
  { d: "training", design: "Meta-analysis", n: "Cross-sectional and intervention studies", title: "Meta-analysis of action video game impact on perceptual, attentional, and cognitive skills", authors: "Bediou, Adams, Mayer, Tipton, Green & Bavelier", year: 2018, journal: "Psychological Bulletin", doi: "10.1037/bul0000130" },
  { d: "training", design: "Theory", n: "Classic paper", title: "The role of deliberate practice in the acquisition of expert performance", authors: "Ericsson, Krampe & Tesch-Römer", year: 1993, journal: "Psychological Review", doi: "10.1037/0033-295X.100.3.363" },
  { d: "training", design: "Experiment", n: "Individual differences", title: "The role of individual differences in cognitive training and transfer", authors: "Jaeggi, Buschkuehl, Shah & Jonides", year: 2014, journal: "Memory & Cognition", doi: "10.3758/s13421-013-0364-z" },
  { d: "training", design: "Randomised trial", n: "N = 93", title: "Working memory training does not improve intelligence in healthy young adults", authors: "Chooi & Thompson", year: 2012, journal: "Intelligence", doi: "10.1016/j.intell.2012.07.004" },
  { d: "training", design: "Randomised trial", n: "N = 32", title: "Brain training game improves executive functions and processing speed in the elderly: a randomized controlled trial", authors: "Nouchi, Taki, Takeuchi, Hashizume, Akitsuki, Shigemune, Sekiguchi, Kotozaki, Tsukiura, Yomogida & Kawashima", year: 2012, journal: "PLoS ONE", doi: "10.1371/journal.pone.0029676" },
  { d: "training", design: "Randomised trial", n: "Older adults · serum BDNF", title: "BDNF mediates improvement in cognitive performance after computerized cognitive training in healthy older adults", authors: "Nicastri, McFeeley, Simon, Ledreux, Håkansson, Granholm, Mohammed & Daffner", year: 2022, journal: "Alzheimer's & Dementia: Translational Research & Clinical Interventions", doi: "10.1002/trc2.12337" },
  { d: "training", design: "Randomised trial", n: "Older adults · serum BDNF", title: "Differential effects of physical exercise, cognitive training, and mindfulness practice on serum BDNF levels in healthy older adults: a randomized controlled intervention study", authors: "Ledreux, Håkansson, Carlsson, Kidane, Columbo, Terjestam, Ryan, Tusch, Winblad, Daffner, Granholm & Mohammed", year: 2019, journal: "Journal of Alzheimer's Disease", doi: "10.3233/jad-190756" },
  // Attention & inhibition
  { d: "attention", design: "Review", n: "Annual review", title: "Executive functions", authors: "Diamond", year: 2013, journal: "Annual Review of Psychology", doi: "10.1146/annurev-psych-113011-143750" },
  { d: "attention", design: "Theory", n: "Stop-signal model", title: "On the ability to inhibit thought and action: a theory of an act of control", authors: "Logan & Cowan", year: 1984, journal: "Psychological Review", doi: "10.1037/0033-295X.91.3.295" },
  { d: "attention", design: "Review", n: "Narrative review", title: "Response inhibition in the stop-signal paradigm", authors: "Verbruggen & Logan", year: 2008, journal: "Trends in Cognitive Sciences", doi: "10.1016/j.tics.2008.07.005" },
  { d: "attention", design: "Experiment", n: "Classic paper", title: "Studies of interference in serial verbal reactions", authors: "Stroop", year: 1935, journal: "Journal of Experimental Psychology", doi: "10.1037/h0054651" },
  { d: "attention", design: "Experiment", n: "Origin of multiple-object tracking", title: "Tracking multiple independent targets: evidence for a parallel tracking mechanism", authors: "Pylyshyn & Storm", year: 1988, journal: "Spatial Vision", doi: "10.1163/156856888X00122" },
  { d: "attention", design: "Experiment", n: "Origin of the PASAT", title: "Paced auditory serial-addition task: a measure of recovery from concussion", authors: "Gronwall", year: 1977, journal: "Perceptual and Motor Skills", doi: "10.2466/pms.1977.44.2.367" },
  { d: "attention", design: "Review", n: "Comprehensive review", title: "A comprehensive review of the Paced Auditory Serial Addition Test (PASAT)", authors: "Tombaugh", year: 2006, journal: "Archives of Clinical Neuropsychology", doi: "10.1016/j.acn.2005.07.006" },
  { d: "attention", design: "Experiment", n: "Media multitaskers", title: "Cognitive control in media multitaskers", authors: "Ophir, Nass & Wagner", year: 2009, journal: "PNAS", doi: "10.1073/pnas.0903620106" },
  { d: "attention", design: "Randomised trial", n: "N = 47", title: "The influence of cognitive control training on stress reactivity and rumination in response to a lab stressor and naturalistic stress", authors: "Hoorelbeke, Koster, Vanderhasselt, Callewaert & Demeyer", year: 2015, journal: "Behaviour Research and Therapy", doi: "10.1016/j.brat.2015.03.010" },
  { d: "attention", design: "Randomised trial", n: "Emotion-related impulsivity", title: "Cognitive control training for emotion-related impulsivity", authors: "Peckham & Johnson", year: 2018, journal: "Behaviour Research and Therapy", doi: "10.1016/j.brat.2018.03.009" },
  { d: "attention", design: "Experiment", n: "Young and older adults", title: "Healthy older observers show equivalent perceptual-cognitive training benefits to young adults for multiple object tracking", authors: "Legault, Allard & Faubert", year: 2013, journal: "Frontiers in Psychology", doi: "10.3389/fpsyg.2013.00323" },
  { d: "attention", design: "Experiment", n: "Expertise study", title: "Examining the roles of working memory and visual attention in multiple object tracking expertise", authors: "Harris, Wilson, Crowe & Vine", year: 2020, journal: "Cognitive Processing", doi: "10.1007/s10339-020-00954-y" },
  { d: "attention", design: "Randomised trial", n: "Basketball players", title: "Multiple object tracking training affects the executive function in basketball players: the role of instant feedback", authors: "Xiao & Jiang", year: 2024, journal: "BMC Psychology", doi: "10.1186/s40359-024-01931-2" },
  // Processing speed & ageing
  { d: "speed", design: "Theory", n: "Classic paper", title: "The processing-speed theory of adult age differences in cognition", authors: "Salthouse", year: 1996, journal: "Psychological Review", doi: "10.1037/0033-295X.103.3.403" },
  { d: "speed", design: "Experiment", n: "Origin of the UFOV", title: "Age and visual search: expanding the useful field of view", authors: "Ball, Beard, Roenker, Miller & Griggs", year: 1988, journal: "Journal of the Optical Society of America A", doi: "10.1364/JOSAA.5.002210" },
  { d: "speed", design: "Review", n: "Narrative review", title: "Insights into the ageing mind: a view from cognitive neuroscience", authors: "Hedden & Gabrieli", year: 2004, journal: "Nature Reviews Neuroscience", doi: "10.1038/nrn1323" },
  { d: "speed", design: "Review", n: "Narrative review", title: "Be smart, exercise your heart: exercise effects on brain and cognition", authors: "Hillman, Erickson & Kramer", year: 2008, journal: "Nature Reviews Neuroscience", doi: "10.1038/nrn2298" },
  { d: "speed", design: "Longitudinal", n: "N = 2,802 · 10 years", title: "Speed of processing training results in lower risk of dementia", authors: "Edwards, Xu, Clark, Guey, Ross & Unverzagt", year: 2017, journal: "Alzheimer's & Dementia: Translational Research & Clinical Interventions", doi: "10.1016/j.trci.2017.09.002" },
  { d: "speed", design: "Randomised trial", n: "ACTIVE sample · 5 years", title: "The ACTIVE cognitive training interventions and the onset of and recovery from suspected clinical depression", authors: "Wolinsky, Mahncke, Vander Weg, Martin, Unverzagt, Ball, Jones & Tennstedt", year: 2009, journal: "The Journals of Gerontology Series B: Psychological Sciences and Social Sciences", doi: "10.1093/geronb/gbp061" },
  { d: "speed", design: "Longitudinal", n: "ACTIVE sample · 6 years", title: "Cognitive training decreases motor vehicle collision involvement of older drivers", authors: "Ball, Edwards, Ross & McGwin", year: 2010, journal: "Journal of the American Geriatrics Society", doi: "10.1111/j.1532-5415.2010.03138.x" },
  // Reasoning
  { d: "reasoning", design: "Theory", n: "Target article", title: "Processing capacity defined by relational complexity: implications for comparative, developmental, and cognitive psychology", authors: "Halford, Wilson & Phillips", year: 1998, journal: "Behavioral and Brain Sciences", doi: "10.1017/S0140525X98001769" },
  { d: "reasoning", design: "Review", n: "Narrative review", title: "The cognition and neuroscience of relational reasoning", authors: "Krawczyk", year: 2012, journal: "Brain Research", doi: "10.1016/j.brainres.2010.11.080" },
  { d: "reasoning", design: "Randomised trial", n: "High-school students", title: "Can SMART training really increase intelligence? A replication study", authors: "Colbert, Tyndall, Roche & Cassidy", year: 2018, journal: "Journal of Behavioral Education", doi: "10.1007/s10864-018-9302-2" },
  { d: "reasoning", design: "Experiment", n: "School students", title: "A relational frame skills training intervention to increase general intelligence and scholastic aptitude", authors: "Cassidy, Roche, Colbert, Stewart & Grey", year: 2016, journal: "Learning and Individual Differences", doi: "10.1016/j.lindif.2016.03.001" },
  { d: "reasoning", design: "Randomised trial", n: "N = 125 · ages 12–15", title: "Relational operant skills training increases standardized matrices scores in adolescents: a stratified active-controlled trial", authors: "McLoughlin, Tyndall & Pereira", year: 2020, journal: "Journal of Behavioral Education", doi: "10.1007/s10864-020-09399-x" },
  { d: "reasoning", design: "Randomised trial", n: "School children", title: "A failure to find effects of relational operant training on relational abilities or scholastic aptitude of school children: a randomised controlled trial", authors: "Cummins, Meijer, Cassidy & De Houwer", year: 2026, journal: "Journal of Contextual Behavioral Science", doi: "10.1016/j.jcbs.2026.101032" },
  { d: "reasoning", design: "Validation study", n: "Relation monitoring", title: "Validating the relation-monitoring task as a measure of relational integration and predictor of fluid intelligence", authors: "Bateman, Thompson & Birney", year: 2019, journal: "Memory & Cognition", doi: "10.3758/s13421-019-00952-2" },
  // Technology & the mind
  { d: "tech", design: "Experiment", n: "Four experiments", title: "Google effects on memory: cognitive consequences of having information at our fingertips", authors: "Sparrow, Liu & Wegner", year: 2011, journal: "Science", doi: "10.1126/science.1207745" },
  { d: "tech", design: "Review", n: "Narrative review", title: "Cognitive offloading", authors: "Risko & Gilbert", year: 2016, journal: "Trends in Cognitive Sciences", doi: "10.1016/j.tics.2016.07.002" },
  { d: "tech", design: "Experiment", n: "N ≈ 800", title: "Brain drain: the mere presence of one's own smartphone reduces available cognitive capacity", authors: "Ward, Duke, Gneezy & Bos", year: 2017, journal: "Journal of the Association for Consumer Research", doi: "10.1086/691462" },
  { d: "tech", design: "Survey", n: "N = 666", title: "AI tools in society: impacts on cognitive offloading and the future of critical thinking", authors: "Gerlich", year: 2025, journal: "Societies", doi: "10.3390/soc15010006" }
];
// The three the hero leads with: the paper that started the n-back wave, the
// largest trial, and the review that set the bar for evidence.
const STUDY_FEATURED = [
  { doi: "10.1073/pnas.0801268105", thumb: "t1", blurb: "The dual n-back paper. Four groups trained for 8 to 19 days; gains on matrix reasoning rose with the number of sessions." },
  { doi: "10.1038/nature09042", thumb: "t2", blurb: "11,430 people trained online for six weeks. Trained tasks improved; untrained ones did not. The baseline every training claim is held to." },
  { doi: "10.1177/1529100616661983", thumb: "t3", blurb: "Seven labs reviewed every study cited by the industry. What counts as evidence, what does not, and how to tell the two apart." }
];
let studiesDomain = "all";

function studyLink(study) {
  return study.doi ? `https://doi.org/${study.doi}` : `https://scholar.google.com/scholar?q=${encodeURIComponent(study.title)}`;
}
function studyCardHtml(study) {
  const domain = STUDY_DOMAINS[study.d];
  return `
    <article class="study-card" data-domain="${escapeHtml(study.d)}">
      <div class="opp-body">
        <div class="opp-tags">
          <span class="opp-tag"><i class="lib-ic lib-ic-${domain.icon}"></i>${escapeHtml(domain.label)}</span>
          <span class="opp-sep"></span>
          <span class="opp-tag"><i class="lib-ic lib-ic-levels"></i>${escapeHtml(study.design)}</span>
        </div>
        <h2>${escapeHtml(study.title)}</h2>
        <p>${escapeHtml(study.authors)} · ${study.year} · ${escapeHtml(study.journal)}</p>
      </div>
      <div class="opp-foot">
        <span class="opp-foot-label">${escapeHtml(study.n)}</span>
        <a class="opp-act" href="${escapeHtml(studyLink(study))}" target="_blank" rel="noopener">Read</a>
      </div>
    </article>`;
}
function renderStudies() {
  const page = document.querySelector(".studies-page");
  if (!page) return;
  const featured = STUDY_FEATURED.map((f) => ({ ...STUDIES.find((s) => s.doi === f.doi), ...f })).filter((s) => s.title);
  page.innerHTML = `
    <section class="studies-hero">
      <h1>The research behind the lab.</h1>
      <div class="studies-hero-actions">
        <button class="studies-cta" type="button" data-studies-go="assessments">Take the test</button>
        <button class="studies-cta-quiet" type="button" data-studies-go="exercises">Explore exercises</button>
      </div>
      <p class="studies-hero-copy">Peer-reviewed work on working memory, fluid intelligence, attention, processing speed and the transfer of training. The paradigms Cogni's test and exercises draw on, with the evidence for and against them.</p>
    </section>
    <div class="studies-featured">
      ${featured.map((s) => `
        <a class="study-feature" href="${escapeHtml(studyLink(s))}" target="_blank" rel="noopener">
          <span class="study-thumb ${escapeHtml(s.thumb)}" aria-hidden="true"></span>
          <span class="study-feature-body">
            <h3>${escapeHtml(s.authors.split(",")[0].split(" &")[0])} et al. (${s.year})</h3>
            <p>${escapeHtml(s.blurb)}</p>
            <span class="opp-tags">
              <span class="opp-tag"><i class="lib-ic lib-ic-${STUDY_DOMAINS[s.d].icon}"></i>${escapeHtml(STUDY_DOMAINS[s.d].label)}</span>
              <span class="opp-sep"></span>
              <span class="opp-tag"><i class="lib-ic lib-ic-levels"></i>${escapeHtml(s.design)}</span>
            </span>
          </span>
        </a>`).join("")}
    </div>
    <div class="studies-head">
      <h2>Explore the library</h2>
      <div class="opp-chips" role="group" aria-label="Filter by domain">
        <button class="opp-chip${studiesDomain === "all" ? " is-active" : ""}" data-study-domain="all" type="button">All studies</button>
        ${Object.entries(STUDY_DOMAINS).map(([key, info]) => `<button class="opp-chip${studiesDomain === key ? " is-active" : ""}" data-study-domain="${key}" type="button">${escapeHtml(info.label)}</button>`).join("")}
      </div>
    </div>
    <p class="studies-count" data-studies-count></p>
    <div class="opp-grid studies-grid">${STUDIES.map(studyCardHtml).join("")}</div>
    <p class="studies-note">Independent, peer-reviewed studies of the paradigms Cogni's exercises and test draw on. None of them tested Cogni itself, and their results are not predictions of what Cogni will do for you. Cogni is not a medical device and does not diagnose, treat or prevent any condition.</p>`;
  const cards = [...page.querySelectorAll(".study-card")];
  const chips = [...page.querySelectorAll("[data-study-domain]")];
  const apply = () => {
    chips.forEach((chip) => chip.classList.toggle("is-active", chip.dataset.studyDomain === studiesDomain));
    let shown = 0;
    cards.forEach((card) => { const match = studiesDomain === "all" || card.dataset.domain === studiesDomain; card.classList.toggle("lib-hidden", !match); if (match) shown += 1; });
    const count = page.querySelector("[data-studies-count]");
    if (count) count.textContent = `${shown} ${shown === 1 ? "study" : "studies"}`;
  };
  chips.forEach((chip) => chip.addEventListener("click", () => { studiesDomain = chip.dataset.studyDomain; apply(); }));
  page.querySelectorAll("[data-studies-go]").forEach((button) => button.addEventListener("click", () => {
    if (button.dataset.studiesGo === "assessments") showAssessments(); else showExerciseHub();
  }));
  apply();
}
function showStudies() {
  if (session.running || session.countingDown || mot.running || rrt.running || cct.running || ufov.running || ict.running) return;
  elements.appShell.classList.remove(...sectionResetClasses);
  elements.appShell.classList.add("studies-open");
  setActiveTab("studies");
  elements.pageTitle.textContent = "Studies";
  elements.pageLede.textContent = "";
  renderStudies();
  window.scrollTo({ top: 0 });
}

function showCommunity() {
  elements.appShell.classList.remove(...sectionResetClasses);
  elements.appShell.classList.add("community-open");
  setActiveTab("community");
  elements.pageTitle.textContent = "Ranks";
  elements.pageLede.textContent = "Where you stand, and who to duel next.";
  renderCommunity();
}


function renderCommunity() {
  const page = document.querySelector(".community-page");
  if (!page) return;
  if (cogniUiMode === "pro") { renderRanksPage(page); return; }
  page.innerHTML = `
    <div class="page-narrow">
      <section class="panel">
        <h2>Discord</h2>
        <p>The fastest place to ask about a score, argue about an item, or find people training the same index.</p>
        <a class="panel-cta" href="https://discord.gg/gfaG74mgU8" target="_blank" rel="noopener">Open the Discord</a>
      </section>
      <section class="panel">
        <h2>Leaderboards</h2>
        <p>Training leaderboards are built from exercise sessions, not measurement scores — a score you can climb by retesting isn't a score worth ranking.</p>
        <p class="panel-note">Coming soon.</p>
      </section>
      <section class="panel">
        <h2>Item feedback</h2>
        <p>Every item is provisional until it has been answered enough times to calibrate. If one looks wrong, ambiguous or unfair, say so in the Discord — that feedback is what turns author estimates into real parameters.</p>
      </section>
    </div>`;
}


function showAssessments() {
  if (session.running || session.countingDown || mot.running || rrt.running || cct.running || ufov.running || ict.running) return;
  elements.appShell.classList.remove(...sectionResetClasses);
  elements.appShell.classList.add("assessments-open");
  setActiveTab("assessments");
  elements.pageTitle.textContent = "My brain";
  elements.pageLede.textContent = `Your IQ, six abilities and your brain age in one measurement, about ${batteryMinutes(measureBatteryChoice)} minutes.`;
  showAssessmentList();
}

function showAssessmentList() {
  // A subtest can be stopped but never continued, so anything left in flight —
  // a refresh, a closed tab, navigating away — is committed with whatever was
  // answered. Discarding it instead would make a refresh strictly better than
  // the quit button: lose nothing, and get the subtest back to retry.
  if (catActive?.subtestId) {
    finishSubtest({ abandoned: true });
  } else if (catActive) {
    catActive = null;
    saveCatActive();
  }
  clearCatSubtestTimers();
  // Landing on the IQ page: the side list collapsed and the subtest picker closed.
  // On the web there's no "previous scores" strip to open a report from, so the
  // report IS the dashboard — a returning visitor with results and no attempt
  // underway lands straight on their latest sitting (Back steps out to the hub).
  // Native (and mid-attempt, and anyone with no results) starts folded.
  measurementReportOpen = cogniUiMode === "pro"
    && !measureAttemptStarted()
    && loadCatSessions().length > 0;
  measureReportsExpanded = false;
  measureSubtestsOpen = false;
  renderMeasurePicker();
  showCatSection("intro");
}

// ---------------------------------------------------------------------------
// Adaptive cognitive assessment (CAT over the 2PL IRT engine)
// ---------------------------------------------------------------------------

const catStateStorageKey = "cogni.catActiveSession.v1";
const catSessionsStorageKey = "cogni.catSessions.v1";
const catItemsById = new Map(catItemBank.map((item) => [item.id, item]));
// Bank items by id, or a procedurally generated item rebuilt from its id.
function catItem(id) {
  return catItemsById.get(id) ?? resolveGeneratedItem(id) ?? null;
}
let catActive = loadCatActive();
let catTimerHandle = null;
let catItemStartedAt = 0;

function loadCatActive() {
  try {
    const saved = JSON.parse(localStorage.getItem(catStateStorageKey));
    if (!saved || !Array.isArray(saved.responses)) return null;
    return saved;
  } catch {
    return null;
  }
}

function saveCatActive() {
  try {
    if (catActive) localStorage.setItem(catStateStorageKey, JSON.stringify(catActive));
    else localStorage.removeItem(catStateStorageKey);
  } catch {
    // Refresh-resume is best effort.
  }
}

function loadCatSessions() {
  try {
    const saved = JSON.parse(localStorage.getItem(catSessionsStorageKey));
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function saveCatSessions(sessions) {
  try {
    localStorage.setItem(catSessionsStorageKey, JSON.stringify(sessions));
  } catch {
    // History is best effort.
  }
}

// The assessments tab is the Cogni IQ Test only; the other screens were removed.
const assessmentIntroIds = ["cat-intro"];
const assessmentSectionIds = ["cat-detail", "cat-run", "cat-computing", "cat-result", "cat-history"];

// One active screen at a time: null shows the list of test cards.
function showAssessmentSection(sectionId) {
  for (const id of assessmentIntroIds) {
    const node = document.querySelector(`#${id}`);
    if (node) node.hidden = sectionId !== null;
  }
  for (const id of assessmentSectionIds) {
    const node = document.querySelector(`#${id}`);
    if (node) node.hidden = id !== sectionId;
  }
  if (sectionId !== "cat-run") stopCatTimer();
  if (sectionId !== "cat-computing") {
    catComputingTimers.forEach((t) => window.clearTimeout(t));
    catComputingTimers = [];
  }
  if (sectionId !== "focus-run") stopFocusTimer();
  if (sectionId !== "memory-run") stopMemoryTimers();
  // The report's tab bar belongs to the report, not to a subtest in progress.
  document.documentElement.classList.toggle("report-chrome", sectionId === null);
  // While a question is showing, go full-screen immersive like the exercises.
  elements.appShell?.classList.toggle("cat-immersive", sectionId === "cat-run");
}

function showCatSection(section) {
  showAssessmentSection(section === "intro" ? null : `cat-${section}`);
}

function catResponsesWithItems() {
  return catActive.responses
    .map((response) => ({ item: catItem(response.itemId), correct: response.correct }))
    .filter((response) => response.item);
}

// ---------------------------------------------------------------------------
// The measurement attempt: eight subtests, each completed in one sitting.
//
// Results accumulate per subtest until every one is done, at which point the
// composite is computed and the attempt becomes a session record. A subtest
// that has been completed cannot be retaken within the attempt — otherwise the
// score is just the best of however many tries you felt like having.
// ---------------------------------------------------------------------------
const MEASURE_ATTEMPT_KEY = "cogni.measurementAttempt.v1";

// One measurement, no Mini / Full choice (owner, 2026-12-15): the IQ part is
// the six-subtest battery (all six abilities). The cognitive measurement is the
// about-you questions plus this test; more parts join it later. Full-length
// attempts already underway keep their own battery until they finish.
const measureBatteryChoice = "mini";

function loadMeasureAttempt() {
  try {
    const saved = JSON.parse(localStorage.getItem(MEASURE_ATTEMPT_KEY));
    // Attempts saved before the Mini existed are full-length ones; one with
    // nothing banked yet simply becomes the single measurement.
    if (saved && typeof saved === "object" && saved.subtests) {
      const attempt = { battery: "full", ...saved };
      if (!Object.keys(attempt.subtests).length) attempt.battery = measureBatteryChoice;
      return attempt;
    }
  } catch { /* fall through */ }
  return { startedAt: Date.now(), battery: measureBatteryChoice, subtests: {} };
}

function attemptBattery(attempt = loadMeasureAttempt()) {
  return batteryById(attempt?.battery);
}

function attemptSubtests(attempt = loadMeasureAttempt()) {
  return attemptBattery(attempt).subtests;
}

function saveMeasureAttempt(attempt) {
  try { localStorage.setItem(MEASURE_ATTEMPT_KEY, JSON.stringify(attempt)); }
  catch { /* private mode */ }
}

function clearMeasureAttempt() {
  try { localStorage.removeItem(MEASURE_ATTEMPT_KEY); } catch { /* private mode */ }
}

function measureCompletedCount(attempt = loadMeasureAttempt()) {
  return attemptSubtests(attempt).filter((subtest) => attempt.subtests[subtest.id]).length;
}

// An attempt is underway only if one was explicitly started or answered — the
// key is written when a subtest banks a result and removed when the attempt is
// scored, so its presence survives a reload without any extra state.
function measureAttemptStarted() {
  try { return localStorage.getItem(MEASURE_ATTEMPT_KEY) !== null; } catch { return false; }
}

function startNewMeasureAttempt(batteryId = measureBatteryChoice) {
  saveMeasureAttempt({ startedAt: Date.now(), battery: batteryById(batteryId).id, subtests: {} });
  renderMeasurePicker();
  document.querySelector("#cat-intro")?.scrollIntoView({ behavior: "smooth", block: "start" });
}

document.querySelector("#cat-quit")?.addEventListener("click", requestQuitSubtest);
document.querySelector("#measure-confirm-quit")?.addEventListener("click", confirmQuitSubtest);
document.querySelector("#measure-cancel-quit")?.addEventListener("click", () => {
  document.querySelector("#measure-quit-dialog")?.close();
});

// Web is monochrome: the six index hues stay in the model (native still uses
// them) but every web surface draws in the single brand accent.
function indexAccent(key) {
  return cogniUiMode === "pro" ? "var(--accent)" : MEASUREMENT_INDICES[key].accent;
}

// The Measurement dashboard.
//
// Layout follows FaceIQ: a history rail on the left, tabs across the top, and
// the headline broken into pillar cards. The content follows RIOT: a score with
// its margin, where it sits on the curve, an ability-by-ability breakdown, and
// a plain reading of the profile's shape.
//
// Everything shown is derived from the scores. Nothing here is illustrative.
let measurementTab = "overview";
let measurementSessionIndex = 0;
// Which index the Overview's big panel is reading: "overall", or one of the six.
let measurementFocus = "overall";
// Default folded; showAssessmentList() decides per visit (see there — on the web
// a returning visitor with results lands straight on their latest report).
let measurementReportOpen = false;
// Whether the side "Previous scores" list is showing all sittings (scrollable)
// or just the most recent few.
let measureReportsExpanded = false;
// The card is the landing; "Start the test" opens the subtest picker screen
// (pick any subtest, any order). This tracks which of the two is showing.
let measureSubtestsOpen = false;

function setMeasurementTab(tab) {
  measurementTab = tab;
  renderMeasurementDashboard();
}

function setMeasurementFocus(key) {
  measurementFocus = key;
  renderMeasurementDashboard();
  document.querySelector(".mdash-overall")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function selectMeasurementSession(index) {
  measurementSessionIndex = index;
  measurementReportOpen = true;
  renderMeasurementDashboard();
}

// Site chrome: theme, brand, account, banner and the landing header's scroll
// state. Grouped in one place so it cannot be half-wired again.
applyTheme();

document.querySelector("#site-brand")?.addEventListener("click", () => {
  if (document.documentElement.classList.contains("landing-active")) return;
  showAssessments();
});
// Collapsed, the logo is the only thing left in the rail header — so it is the
// way back out. Expanded, it goes home like the header brand does.
document.querySelector("#site-rail-brand")?.addEventListener("click", () => {
  if (document.documentElement.classList.contains("rail-collapsed")) {
    applyRailCollapsed(false);
    return;
  }
  showAssessments();
});
document.querySelector("#site-rail-upgrade")?.addEventListener("click", openPricingModal);

document.querySelectorAll("#site-login, #site-login-rail").forEach((button) => {
  button.addEventListener("click", () => {
    if (authUser) { openSettingsDrawer(); return; }
    wireAuthGate();
    showAuthGate("login");
  });
});

// Sidebar collapse. Closed by default; an explicit open is remembered (the
// boot script in index.html reads the same key before first paint).
const RAIL_KEY = "cogni.rail.v2";
function applyRailCollapsed(collapsed) {
  document.documentElement.classList.toggle("rail-collapsed", collapsed);
  const button = document.querySelector("#site-rail-collapse");
  if (button) {
    button.setAttribute("aria-expanded", String(!collapsed));
    button.setAttribute("aria-label", collapsed ? "Expand sidebar" : "Collapse sidebar");
  }
  try { localStorage.setItem(RAIL_KEY, collapsed ? "closed" : "open"); } catch { /* private mode */ }
}
try { applyRailCollapsed(localStorage.getItem(RAIL_KEY) !== "open"); } catch { applyRailCollapsed(true); }
document.querySelector("#site-rail-collapse")?.addEventListener("click", () => {
  applyRailCollapsed(!document.documentElement.classList.contains("rail-collapsed"));
});
// Collapsed, the rail is gone entirely; the panel icon top-left is the way back.
document.querySelector("#site-rail-expand")?.addEventListener("click", () => applyRailCollapsed(false));
// The rail's account card opens Settings (display name, plan, sign out) — the
// web has no Profile page.
document.querySelector("#site-rail-user")?.addEventListener("click", () => {
  if (authUser) { openSettingsDrawer(); return; }
  wireAuthGate();
  showAuthGate("login");
});

// FaceIQ-style shell on the web: the section tabs live in a fixed top bar with
// the theme switch beside them; the rail keeps the account card, the IQ history
// and the explore links. Moving the nodes keeps every handler already bound.
if (cogniUiMode === "pro") {
  const topnav = document.querySelector("#site-topnav");
  const nav = document.querySelector(".site-rail-nav");
  if (topnav && nav) topnav.append(nav);
  document.querySelector("#site-rail-new")?.addEventListener("click", () => {
    if (!iqTestAvailable()) return;
    enterApp();
    showAssessments();
    if (loadCatSessions().length || measureAttemptStarted()) openMeasureSubtests();
  });
  document.querySelector("[data-explore='community']")?.addEventListener("click", () => { enterApp(); showCommunity(); });
  document.querySelector("#site-rail-reset")?.addEventListener("click", () => {
    if (!window.confirm("Delete all your IQ sittings and the attempt in progress? This also clears the IQ on your profile.")) return;
    resetIqData();
  });
  syncRailAccount();
}

// The rail's history: every IQ sitting, newest first. Picking one opens that
// report. Rendered again whenever sessions or the open report change.
function railTimeAgo(date) {
  const diff = Math.max(0, Date.now() - date.getTime());
  const day = 86400000;
  if (diff < day) return "today";
  if (diff < 30 * day) return `${Math.max(1, Math.round(diff / day))}d`;
  if (diff < 365 * day) return `${Math.max(1, Math.round(diff / (30 * day)))}mo`;
  return `${Math.max(1, Math.round(diff / (365 * day)))}y`;
}
// A locked score blurs a fake, rolling number rather than the real one — the UI
// stays usable, the decoys leak nothing, and under the blur you can tell it's a
// score (a colour-graded number whose digits roll, like the teaser reels on
// FaceIQ-style pages). The value is graded by band — green good, amber mid, red
// low — and every roll can jump far enough to flip the colour. Three reels
// throughout (low values pad with a leading zero) so the colour can change
// without the digit count changing.
const MDASH_DECOY_MIN = 68;
const MDASH_DECOY_MAX = 141;
const MDASH_DIGIT_STRIP = "0123456789".split("").map((d) => `<b>${d}</b>`).join("");
let mdashDecoyCounter = 0;

function mdashBandColor(v) {
  return v >= 116 ? "#5C986D" : v >= 96 ? "#C2904D" : "#BB6A54"; // green / amber / red, FaceIQ's muted grades
}

function decoyScore() {
  return MDASH_DECOY_MIN + Math.floor(Math.random() * (MDASH_DECOY_MAX - MDASH_DECOY_MIN + 1));
}

// Text that must not leak (a verdict, a percentile, a name) becomes Greek-letter
// gibberish of a fixed shape under the blur — FaceIQ's treatment — because
// blurred real words stay half legible.
const MDASH_GIB = "αβγδεζηθικλμνξοπρστυφχψω";
function gibberish(sample) {
  const s = String(sample ?? "");
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  let out = "";
  for (let i = 0; i < s.length; i += 1) {
    if (s[i] === " ") { out += " "; continue; }
    h = (Math.imul(h, 1103515245) + 12345) >>> 0;
    out += MDASH_GIB[(h >>> 16) % MDASH_GIB.length];
  }
  return `<span class="mdash-gib" aria-hidden="true">${out}</span>`;
}

// opts: { min, max, reels, plain } — a plain decoy (e.g. "1 in N people") keeps
// the surrounding text colour instead of the green/amber/red grade.
function lockedValue(value, unlocked, opts = {}) {
  if (unlocked) return String(value);
  const min = opts.min ?? MDASH_DECOY_MIN;
  const max = opts.max ?? MDASH_DECOY_MAX;
  const count = opts.reels ?? 3;
  mdashDecoyCounter += 1;
  window.setTimeout(ensureMdashRoll, 0); // whatever rendered this gets the roll loop
  const v = min + Math.floor(Math.random() * (max - min + 1));
  const reels = String(v).padStart(count, "0").split("").map((d) =>
    `<span class="mdash-reel"><span class="mdash-reel-strip" style="transform:translateY(-${d}em)">${MDASH_DIGIT_STRIP}</span></span>`
  ).join("");
  return `<span class="mdash-score${opts.plain ? " is-plain" : ""}" aria-hidden="true" data-roll data-v="${v}" data-min="${min}" data-max="${max}"
    ${opts.plain ? "" : `style="--roll-color:${mdashBandColor(v)}"`}>${reels}</span>`;
}

function renderRailHistory() {
  const host = document.querySelector("#site-rail-history");
  if (!host) return;
  const sessions = loadCatSessions();
  if (!sessions.length) {
    host.innerHTML = `<p class="site-rail-empty">Your IQ sittings will show up here.</p>`;
    return;
  }
  const reportOpen = measurementReportOpen && elements.appShell?.classList.contains("assessments-open");
  const unlocked = measurementReportUnlocked();
  host.innerHTML = sessions.slice(0, 6).map((record, index) => {
    const when = new Date(record.completedAt ?? Date.now());
    const score = Number.isFinite(record.score) ? Math.round(record.score) : null;
    const measured = record.indices ? Object.keys(record.indices).length : 0;
    const active = reportOpen && index === Math.min(measurementSessionIndex, sessions.length - 1);
    // Without Pass the score is a blurred decoy here too, like in the report.
    const shown = score == null ? null : lockedValue(score, unlocked);
    return `<button class="site-rail-hist${active ? " is-active" : ""}" type="button" data-rail-session="${index}">
      <span class="site-rail-hist-tile">${shown ?? "·"}</span>
      <span class="site-rail-hist-body">
        <span class="site-rail-hist-name">IQ ${shown ?? "—"}</span>
        <span class="site-rail-hist-sub">${measured ? `${measured} of ${MEASUREMENT_INDEX_ORDER.length} abilities` : "Sitting"}</span>
      </span>
      <span class="site-rail-hist-when">${railTimeAgo(when)}</span>
    </button>`;
  }).join("");
  host.querySelectorAll("[data-rail-session]").forEach((button) => {
    button.addEventListener("click", () => {
      enterApp();
      showAssessments();
      measurementSessionIndex = Number(button.dataset.railSession) || 0;
      measurementReportOpen = true;
      measurementTab = "overview";
      renderMeasurePicker();
    });
  });
}
renderRailHistory();

// The landing starfield. Painted as individual stars rather than three tiling
// gradient layers, because a layer can only fade as one — every star in it
// blinks on the same beat, which reads as the page flickering. Each star here
// gets its own size, position, rhythm and starting phase, so the sky shimmers
// instead.
function paintStarfield() {
  const field = document.querySelector(".landing-stars");
  if (!field || field.childElementCount) return;
  const stars = [];
  for (let index = 0; index < 150; index += 1) {
    const size = (0.9 + Math.random() * 1.8).toFixed(2);
    stars.push(
      `<i style="left:${(Math.random() * 100).toFixed(2)}%;top:${(Math.random() * 100).toFixed(2)}%;`
      + `width:${size}px;height:${size}px;`
      + `--peak:${(0.35 + Math.random() * 0.6).toFixed(2)};`
      + `animation-duration:${(3.4 + Math.random() * 7).toFixed(2)}s;`
      // A negative delay starts each star mid-cycle, so they are already out of
      // phase on the first frame rather than fading in together.
      + `animation-delay:-${(Math.random() * 10).toFixed(2)}s"></i>`
    );
  }
  field.innerHTML = stars.join("");
}
paintStarfield();

// The landing header sits on the blue gradient at the top and turns solid once
// you scroll past the hero, so it stays readable over the light sections below.
{
  const header = document.querySelector("#site-header");
  const onScroll = () => header?.classList.toggle("is-scrolled", window.scrollY > 40);
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();
}

// Navigation wiring. Every tab leaves the marketing landing behind first —
// changing the route while the landing is still painted over the app was a real
// bug, not a hypothetical one.
document.querySelectorAll("[data-site-tab]").forEach((tab) => {
  tab.addEventListener("click", () => {
    enterApp();
    routeTabHandler(tab.dataset.siteTab)?.();
  });
});

initBattle({
  supabase,
  supabaseEnabled,
  lockedValue,
  reportUnlocked: measurementReportUnlocked,
  getAuthUser: () => authUser,
  isGuest: () => guestMode || authUser?.provider === "guest",
  requireAuth,
  catItemBank,
  catItem,
  generatedItemId,
  catOptionOrder,
  catCellSvg,
  catMatrixSvg,
  catWeightsSvg,
  catFigureSvg,
  catLanrtSvg,
  catDominoSvg,
  catDominoTileSvg,
  domainLabel: (domain) => CAT_DOMAIN_LABELS[domain] ?? domain,
  escapeHtml,
  appShell: elements.appShell,
  sectionResetClasses,
  setActiveTab,
  setPageHeader: (title, lede) => { elements.pageTitle.textContent = title; elements.pageLede.textContent = lede; },
  isGameRunning: () => session.running || session.countingDown || mot.running || rrt.running || cct.running || ufov.running || ict.running,
  loadUserProfile,
  profileDisplayName,
  loadCatSessions,
  socialApiRequest,
  upsertSocialProfile,
  showAssessments,
  showCommunity,
  onStatusChange: () => { if (elements.appShell.classList.contains("profile-open")) renderProfile(); refreshReferralPanels(); }
});
initPlan({
  appShell: elements.appShell,
  sectionResetClasses,
  setActiveTab,
  setPageHeader: (title, lede) => { elements.pageTitle.textContent = title; elements.pageLede.textContent = lede; },
  isGameRunning: () => session.running || session.countingDown || mot.running || rrt.running || cct.running || ufov.running || ict.running,
  escapeHtml,
  showToast,
  loadCatSessions,
  planUnlocked: webPlanUnlocked,
  openPricingModal,
  startIqTest: () => { showAssessments(); if (loadCatSessions().length || measureAttemptStarted()) openMeasureSubtests(); },
  createRoutineBlock,
  easySettings: dailyDetoxEasySettings,
  startRoutine,
  trainingStreak: () => daysTrainedStreak(loadExerciseProgress()),
  exerciseIcon: (id) => trainSvg(trainIconPaths[catalogEntry(id)?.icon ?? "grid"]),
  iqIcon: () => trainSvg(trainDomainIcons.Memory)
});
// --- Survey answers → Supabase ----------------------------------------------
// Besides the synced local record, every answer from the two question runs is
// appended to public.survey_responses (supabase/survey.sql) so it can be
// browsed and exported in the dashboard; survey_latest keeps the newest row per
// browser id. The id is an ordinary synced key, so a member's devices share
// one id and a tester Restart (which wipes synced keys) starts a fresh one.
const SURVEY_CLIENT_KEY = "cogni.surveyClient.v1";
function surveyClientId() {
  try {
    let id = localStorage.getItem(SURVEY_CLIENT_KEY);
    if (!id) {
      id = typeof crypto?.randomUUID === "function" ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      localStorage.setItem(SURVEY_CLIENT_KEY, id);
    }
    return id;
  } catch { return null; }
}
// Only a real ISO stamp goes into a timestamptz column; older local records
// (and seeded test data) have carried booleans and numbers there.
function isoOrNull(value) {
  return typeof value === "string" && !Number.isNaN(Date.parse(value)) ? value : null;
}
async function persistSurveyResponse(answers, run) {
  if (!supabaseEnabled || !supabase || !answers) return;
  const clientId = surveyClientId();
  if (!clientId) return;
  const member = authUser && !guestMode && authUser.provider !== "guest" ? authUser : null;
  // Append-only (see supabase/survey.sql): the local record already holds every
  // answer so far, so each row is the complete picture at that moment.
  const row = {
    client_id: clientId,
    run: run === "plan" ? "plan" : run === "lifestyle" ? "lifestyle" : "profile",
    user_id: member?.id ?? null,
    email: answers.email || member?.email || null,
    age: answers.age ?? null,
    gender: answers.gender ?? null,
    education: answers.education ?? null,
    goals: Array.isArray(answers.goals) ? answers.goals : [],
    minutes: answers.minutes == null ? null : (Number(answers.minutes) || null),
    screen_time: answers.screenTime ?? null,
    games: Array.isArray(answers.games) ? answers.games : [],
    ranks: answers.ranks && typeof answers.ranks === "object" ? answers.ranks : {},
    interests: Array.isArray(answers.interests) ? answers.interests : [],
    skipped: Array.isArray(answers.skipped) ? answers.skipped : [],
    profile_done_at: isoOrNull(answers.completedAt),
    plan_done_at: isoOrNull(answers.planAt),
    lifestyle: answers.lifestyle && Object.keys(answers.lifestyle).length ? answers.lifestyle : null,
    lifestyle_done_at: isoOrNull(answers.lifestyleAt),
    source: testerMode() ? "tester" : "web"
  };
  try {
    await supabase.from("survey_responses").insert(row);
  } catch { /* best effort: the local record stays the source of truth */ }
}

// "You and your country" on My brain › Overview (src/app/world.js).
initWorld({
  getUser: () => (guestMode ? null : authUser),
  getSessions: () => loadCatSessions(),
  scoreVisible: () => measurementReportUnlocked(),
  isTester: () => testerMode()
});
initSurvey({
  escapeHtml,
  reduceMotion: uiReduceMotion,
  persist: persistSurveyResponse,
  // The email field is prefilled from the account; a guest tester types one.
  accountEmail: () => (guestMode || authUser?.provider === "guest") ? "" : (authUser?.email || ""),
  setPlanPrefs,
  planPrefsExist: () => Boolean(loadPlanPrefs())
});
initReferral({
  supabase,
  supabaseEnabled,
  getAuthUser: () => authUser,
  isGuest: () => guestMode || authUser?.provider === "guest",
  myStatus: battleStatus,
  syncPublicStatus,
  openPricingModal,
  escapeHtml
});
captureReferralCode();
captureLobbyCode();
captureTesterFlag();
syncTesterBadge();

// Dashboard top switch: Performance (exercise stats) ↔ Test results (IQ test).
// "My brain" sub-tabs: Overview and Progress are the profile page's two views,
// Measure is the assessment page.
document.querySelectorAll("[data-brain-view]").forEach((button) => {
  button.addEventListener("click", () => {
    const view = button.dataset.brainView;
    if (view === "measure") showAssessments();
    else showStatistics(view);
  });
});

// Light the sub-tab that matches what the shell has open; the head hides on
// every other page.
function syncBrainHead() {
  const head = document.querySelector("#brain-head");
  if (!head) return;
  const shell = elements.appShell;
  const view = shell?.classList.contains("profile-open") ? brainView
    : shell?.classList.contains("assessments-open") ? "measure" : null;
  head.hidden = !view;
  head.querySelectorAll("[data-brain-view]").forEach((button) => {
    const active = button.dataset.brainView === view;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-selected", String(active));
  });
}

// The rail's account block: who you are and what you're on. The upgrade button
// disappears once there is nothing left to sell you.
function syncRailAccount() {
  const name = document.querySelector("#site-rail-name");
  const plan = document.querySelector("#site-rail-plan");
  const avatar = document.querySelector("#site-rail-avatar");
  const upgrade = document.querySelector("#site-rail-upgrade");
  const login = document.querySelector("#site-login-rail");
  // The rail badge reflects the subscription, not the (now free) IQ report.
  const unlocked = cogniUiMode === "pro" ? webPlanUnlocked() : measurementReportUnlocked();
  const profile = loadUserProfile();
  const label = !authUser ? "Guest" : (profile.name || displayNameFromEmail(authUser.email));
  if (name) name.textContent = label;
  const handle = document.querySelector("#site-rail-handle");
  if (handle) {
    const text = authUser ? String(profile.handle || "").trim() : "Not signed in";
    handle.textContent = text;
    handle.hidden = !text;
  }
  if (avatar) {
    const image = authUser ? normalizeProfileAvatarImage(profile.avatarImage) : "";
    if (image) avatar.innerHTML = `<img src="${escapeHtml(image)}" alt="" referrerpolicy="no-referrer" draggable="false">`;
    else avatar.textContent = label.slice(0, 1).toUpperCase();
  }
  if (plan) { plan.textContent = unlocked ? "PRO" : "FREE"; plan.classList.toggle("is-pass", unlocked); }
  // Guests get a Log in button and no upgrade CTA (sign in first); signed-in
  // free users get the upgrade CTA.
  const guest = (guestMode || authUser?.provider === "guest") && !testerMode();
  if (login) { login.hidden = Boolean(authUser) && !guest; login.textContent = "Log in"; }
  if (upgrade) upgrade.hidden = unlocked || !authUser || guest;
}

function renderMeasurementDashboard() {
  const host = document.querySelector("#measure-dashboard");
  if (!host) return;
  const sessions = loadCatSessions();
  // The report carries its own top bar and title, so the page header steps
  // aside for it — but only when there is a report to show.
  document.documentElement.classList.toggle("mdash-on", sessions.length > 0);
  if (!sessions.length) { host.hidden = true; host.innerHTML = ""; return; }

  const record = sessions[Math.min(measurementSessionIndex, sessions.length - 1)] ?? sessions[0];
  const unlocked = measurementReportUnlocked();
  const ranked = rankedIndices(record.indices);
  const shape = profileShape(record.indices);
  const margin = record.ci ? Math.round((record.ci.high - record.ci.low) / 2) : null;
  const percentile = record.percentile ?? scoreToPercentile(record.score);
  const rarity = rarityFromPercentile(percentile);

  const tabs = [
    ["overview", "Overview"],
    ["score", "Score"],
    ["abilities", "Abilities"],
    ["insights", "Insights"]
  ];

  // The focused index has to exist in this sitting, or the panel would read a
  // score that was never measured.
  if (measurementFocus !== "overall" && !ranked.some((entry) => entry.key === measurementFocus)) {
    measurementFocus = "overall";
  }

  // The tab bar is rendered into the shell, not into the page, so it can pin
  // to the top of the window — see the note on #mdash-topbar in index.html.
  const topbar = document.querySelector("#mdash-topbar");
  if (topbar) {
    topbar.innerHTML = `
      <div class="mdash-topbar-inner">
        <button class="mdash-back" type="button" data-mdash-back aria-label="Back to the IQ test">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg><span>Back</span>
        </button>
        ${tabs.map(([key, label]) => `
          <button class="mdash-tab${measurementTab === key ? " is-active" : ""}"
                  data-measure-tab="${key}" type="button">${label}</button>`).join("")}
      </div>`;
    topbar.querySelector("[data-mdash-back]")?.addEventListener("click", closeMeasureReport);
  }

  host.hidden = false;
  // Locked reports stay fully usable — only the scores are blurred, each with
  // its own unlock button (wired below). Decoy counter resets so the blurred
  // numbers are stable across re-renders.
  host.classList.toggle("mdash-locked", !unlocked);
  mdashDecoyCounter = 0;
  host.innerHTML = `
    <div class="mdash mdash-single">
      <div class="mdash-main">
        ${measurementTab === "overview" ? measureOverview(record, ranked, shape, margin, percentile, rarity, unlocked)
          : measurementTab === "score" ? measureScoreTab(record, margin, percentile, unlocked)
          : measurementTab === "abilities" ? measureAbilitiesTab(record, ranked, unlocked)
          : measureInsightsTab(record, ranked, shape, unlocked)}
      </div>
    </div>`;

  for (const scope of [topbar, host]) {
    scope?.querySelectorAll("[data-measure-tab]").forEach((tab) => {
      tab.addEventListener("click", () => setMeasurementTab(tab.dataset.measureTab));
    });
  }
  host.querySelectorAll("[data-measure-focus]").forEach((card) => {
    card.addEventListener("click", () => setMeasurementFocus(card.dataset.measureFocus));
  });
  host.querySelectorAll("[data-measure-session]").forEach((item) => {
    item.addEventListener("click", () => selectMeasurementSession(Number(item.dataset.measureSession)));
  });
  // Every per-box unlock button opens the same pricing/checkout flow. Wired
  // explicitly rather than via [data-open-pricing], which pro mode hides globally.
  host.querySelectorAll("[data-mdash-unlock]").forEach((btn) => {
    btn.addEventListener("click", openPricingModal);
  });
  host.querySelectorAll("[data-mdash-more]").forEach((button) => {
    button.addEventListener("click", () => {
      if (button.dataset.mdashMore === "strong") mdashStrengthsOpen = !mdashStrengthsOpen;
      else mdashRoomOpen = !mdashRoomOpen;
      renderMeasurementDashboard();
    });
  });
  host.querySelectorAll("[data-kfocus]").forEach((button) => {
    button.addEventListener("click", () => {
      const [kind, key] = button.dataset.kfocus.split(":");
      if (kind === "strong") mdashStrongFocus = key; else mdashRoomFocus = key;
      renderMeasurementDashboard();
    });
  });
  host.querySelectorAll("[data-krow]").forEach((button) => {
    button.addEventListener("click", () => {
      const key = button.dataset.krow;
      const row = button.closest(".mdash-krow");
      const open = !mdashOpenRows.has(key);
      if (open) mdashOpenRows.add(key); else mdashOpenRows.delete(key);
      row?.classList.toggle("is-open", open);
      button.setAttribute("aria-expanded", String(open));
      const detail = row?.querySelector(".mdash-kdetail");
      if (detail) detail.hidden = !open;
    });
  });
  renderRailHistory();
  // Keep the fake scores rolling under the blur (locked only).
  if (!unlocked) ensureMdashRoll();
}

// Roll every locked score on the page (report, rail, profile, battle) to a
// fresh in-tier value on one staggered loop, so the fake numbers keep changing
// under the blur (digits cascade left to right). The loop re-collects the reels
// on every tick, so a re-render never freezes them, and stops itself once none
// are left. lockedValue() starts it whenever a decoy is rendered.
let mdashRollTimer = null;
let mdashCurveRoll = null;
let mdashCurveSvg = null;
function stopMdashRoll() {
  if (mdashRollTimer) { clearInterval(mdashRollTimer); mdashRollTimer = null; }
  mdashCurveRoll = null; mdashCurveSvg = null;
}
function rollOneDecoy(el) {
  const reels = el.querySelectorAll(".mdash-reel-strip");
  const min = Number(el.dataset.min) || MDASH_DECOY_MIN;
  const max = Number(el.dataset.max) || MDASH_DECOY_MAX;
  const cur = Number(el.dataset.v) || Math.round((min + max) / 2);
  // Half the time jump anywhere in range (the colour usually flips); otherwise
  // a smaller drift that stays roughly the same.
  let v;
  if (Math.random() < 0.5) {
    v = min + Math.floor(Math.random() * (max - min + 1));
  } else {
    const step = Math.max(2, Math.round((max - min) / 6));
    v = Math.max(min, Math.min(max, cur + (Math.floor(Math.random() * (2 * step + 1)) - step)));
  }
  el.dataset.v = v;
  const digits = String(v).padStart(reels.length, "0");
  reels.forEach((strip, i) => { strip.style.transform = `translateY(-${digits[i]}em)`; });
  if (!el.classList.contains("is-plain")) el.style.setProperty("--roll-color", mdashBandColor(v));
}
function mdashRollTick() {
  const scores = [...document.querySelectorAll("[data-roll]")];
  const svg = document.querySelector("[data-mcurve-roll]");
  if (!scores.length && !svg) { stopMdashRoll(); return; }
  if (svg !== mdashCurveSvg) { mdashCurveSvg = svg; mdashCurveRoll = svg ? setupMcurveRoll(document) : null; }
  scores.forEach((el, i) => window.setTimeout(() => rollOneDecoy(el), i * 90));
  if (mdashCurveRoll) mdashCurveRoll();
}
function ensureMdashRoll() {
  if (mdashRollTimer) return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return; // held still
  window.setTimeout(mdashRollTick, 600); // first movement soon after the render
  mdashRollTimer = window.setInterval(mdashRollTick, 1400);
}

// The locked chart's marker (line + dot) drifts to random realistic scores,
// riding the bell curve — the graph's version of the rolling numbers.
function setupMcurveRoll(host) {
  const svg = host.querySelector("[data-mcurve-roll]");
  if (!svg) return null;
  const d = svg.dataset;
  const pl = +d.pl, pw = +d.pw, min = +d.min, max = +d.max, by = +d.by, pt = +d.pt;
  const baseX = +d.mx, baseY = +d.my;
  const line = svg.querySelector(".mcurve-marker");
  const dot = svg.querySelector(".mcurve-dot");
  if (!line || !dot) return null;
  const xf = (v) => pl + ((Math.max(min, Math.min(max, v)) - min) / (max - min)) * pw;
  const yf = (v) => by - Math.exp(-0.5 * ((v - 100) / 15) ** 2) * (by - pt);
  return () => {
    const v = 84 + Math.random() * 48; // 84–132: a believable spread, off the extremes
    const dx = (xf(v) - baseX).toFixed(1);
    line.style.transform = `translateX(${dx}px)`;
    dot.style.transform = `translate(${dx}px, ${(yf(v) - baseY).toFixed(1)}px)`;
  };
}

// A small, self-contained unlock button for a locked score box. Every box gets
// its own — they all open the same checkout, but pressing one feels direct.
// FaceIQ's pill: compact, charcoal, closed padlock (lucide "lock"), 12px/600.
function mdashUnlockButton(extraClass = "", label = "Unlock your score") {
  return `<button class="mdash-unlock-chip${extraClass ? " " + extraClass : ""}" type="button" data-mdash-unlock>
    <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
    <span>${escapeHtml(label)}</span></button>`;
}

// "Top 8.1%" / "Bottom 47.3%" — how a percentile reads out loud.
function standingLabel(percentile) {
  const rarity = rarityFromPercentile(percentile);
  return `${rarity.direction === "top" ? "Top" : "Bottom"} ${rarity.share}%`;
}

// Six ticks, one lit: which of the six indices this card is. Purely a marker,
// it encodes position rather than value so it can never misreport a score.
// The six-axis figure: one vertex per index, scores 55–145 mapped onto the
// radius, thin monochrome rings and one accent polygon. The hexagon is the
// brand's instrument, so the report wears it where the headline number is.
function measureHexSvg(indices) {
  const order = MEASUREMENT_INDEX_ORDER;
  const n = order.length;
  const size = 224;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 72;
  const angle = (i) => ((-90 + (360 / n) * i) * Math.PI) / 180;
  const pt = (i, r) => [cx + Math.cos(angle(i)) * r, cy + Math.sin(angle(i)) * r];
  const fmt = ([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`;
  const scale = (score) => Math.max(0, Math.min(1, (score - 55) / 90));
  const values = order.map((key) => (Number.isFinite(indices?.[key]?.score) ? indices[key].score : null));
  const rings = [70, 85, 100, 115, 130].map((s) => `<polygon class="mdash-hex-ring${s === 100 ? " is-mean" : ""}" points="${order.map((_, i) => fmt(pt(i, radius * scale(s)))).join(" ")}"></polygon>`).join("");
  const spokes = order.map((_, i) => { const [x, y] = pt(i, radius); return `<line class="mdash-hex-spoke" x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"></line>`; }).join("");
  const area = values.map((score, i) => fmt(pt(i, radius * scale(score ?? 55)))).join(" ");
  const dots = values.map((score, i) => (score == null ? "" : `<circle class="mdash-hex-dot" cx="${pt(i, radius * scale(score))[0].toFixed(1)}" cy="${pt(i, radius * scale(score))[1].toFixed(1)}" r="3"></circle>`)).join("");
  const labels = order.map((key, i) => {
    const [x, y] = pt(i, radius + 24);
    const value = values[i];
    return `<text class="mdash-hex-label${value == null ? " is-missing" : ""}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle"><tspan x="${x.toFixed(1)}" dy="-0.2em">${MEASUREMENT_INDICES[key].short}</tspan><tspan x="${x.toFixed(1)}" dy="1.25em">${value == null ? "–" : value}</tspan></text>`;
  }).join("");
  return `<svg class="mdash-hex-svg" viewBox="0 0 ${size} ${size}" role="img" aria-label="Index profile">${rings}${spokes}<polygon class="mdash-hex-area" points="${area}"></polygon>${dots}${labels}</svg>`;
}

function indexGlyph(position) {
  // Six little pillars; the card's own one is lit. A negative position lights
  // them all (the overall panel).
  const n = MEASUREMENT_INDEX_ORDER.length;
  return `<svg class="mdash-glyph" viewBox="0 0 ${n * 13 - 5} 24" aria-hidden="true">
    ${MEASUREMENT_INDEX_ORDER.map((_, slot) => {
      const x = slot * 13;
      const on = position < 0 || slot === position;
      return `<g class="${on ? "is-on" : ""}"><rect x="${x}" y="2" width="8" height="1.5" rx="0.5"/><rect x="${x + 1}" y="4" width="6" height="16" rx="0.5"/><rect x="${x}" y="20" width="8" height="1.5" rx="0.5"/></g>`;
    }).join("")}
  </svg>`;
}

// The six cards across the top. Each is a control: it points the panel below at
// that index, which is what the arrow promises.
function measurePillars(ranked, unlocked) {
  return `<div class="mdash-pillars">
    ${MEASUREMENT_INDEX_ORDER.map((key, position) => {
      const meta = MEASUREMENT_INDICES[key];
      const entry = ranked.find((item) => item.key === key);
      if (!entry) {
        return `<article class="mdash-pillar is-empty">
          <span class="mdash-pillar-head">${indexGlyph(position)}
            <span class="mdash-pillar-name">${escapeHtml(meta.short)}</span></span>
          <span class="mdash-pillar-score">—</span>
          <span class="mdash-pillar-title">${escapeHtml(meta.name)}</span>
          <span class="mdash-pillar-desc">Not measured yet</span>
          <span class="mdash-pillar-foot"><span class="mdash-chip is-quiet">No data</span></span>
        </article>`;
      }
      const rarity = rarityFromPercentile(entry.percentile);
      const focused = measurementFocus === key;
      const head = `<span class="mdash-pillar-head">${indexGlyph(position)}
          <span class="mdash-pillar-name">${escapeHtml(meta.short)}</span>
          ${unlocked ? `<svg class="mdash-pillar-go" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 12h13M13 6l6 6-6 6"/></svg>` : ""}
        </span>
        <span class="mdash-pillar-score"${unlocked ? ` data-tone="${scoreTone(entry.score)}"` : ""}>${lockedValue(entry.score, unlocked)}</span>
        <span class="mdash-pillar-title">${escapeHtml(meta.name)}</span>`;
      // Unlocked, each pillar is a control that focuses the panel below. Locked,
      // it's a static box with its own unlock button — nothing to focus yet, and
      // a button can't nest inside a button.
      if (!unlocked) {
        return `<article class="mdash-pillar mdash-pillar-locked">
          ${head}
          ${mdashUnlockButton("mdash-pillar-unlock")}
        </article>`;
      }
      return `<button class="mdash-pillar${focused ? " is-focused" : ""}" type="button"
                      data-measure-focus="${key}" aria-pressed="${focused}"
                      title="${escapeHtml(meta.name)} (${escapeHtml(meta.chc)})">
        ${head}
        <span class="mdash-pillar-desc">${escapeHtml(interpretationBand(entry.score).label)}</span>
        <span class="mdash-pillar-foot">
          <span class="mdash-chip">${standingLabel(entry.percentile)}</span>
          <span class="mdash-rarity">1 in ${rarity.one_in}</span>
        </span>
        <span class="mdash-pillar-view"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6"/></svg>View ${escapeHtml(meta.short)} breakdown</span>
      </button>`;
    }).join("")}
  </div>`;
}

function measureOverview(record, ranked, shape, margin, percentile, rarity, unlocked) {
  return `
    ${measurePillars(ranked, unlocked)}
    <div class="mdash-connect" aria-hidden="true">
      ${MEASUREMENT_INDEX_ORDER.map(() => "<i></i>").join("")}
    </div>
    ${measureOverallPanel(record, ranked, margin, percentile, rarity, unlocked)}
    ${measureHighlights(record, unlocked)}
  `;
}

// Under the overall panel: the subtests above the sitting's own median and the
// ones below it, filterable by ability, each row opening to its details. Every
// number is a measured subtest score; nothing here is projected.
let mdashStrengthsOpen = false;
let mdashRoomOpen = false;
let mdashStrongFocus = "all";
let mdashRoomFocus = "all";
const mdashOpenRows = new Set();
function measureHighlights(record, unlocked) {
  const subtests = batterySubtests(record.battery);
  const parts = subtests.map((subtest) => {
    const result = record.subtests?.[subtest.id];
    if (!result || !Number.isFinite(result.score)) return null;
    return {
      id: subtest.id, name: subtest.name, index: subtest.index,
      short: MEASUREMENT_INDICES[subtest.index].short,
      score: result.score, answered: result.answered ?? result.count ?? null, summary: subtest.summary
    };
  }).filter(Boolean);
  if (parts.length < 2) return "";
  const sorted = [...parts].sort((a, b) => b.score - a.score);
  const split = Math.ceil(sorted.length / 2);
  const strong = sorted.slice(0, split);
  const room = sorted.slice(split).reverse();

  const section = (kind, title, items, focus, open, action) => {
    const indices = MEASUREMENT_INDEX_ORDER.filter((key) => items.some((p) => p.index === key));
    const visible = focus === "all" ? items : items.filter((p) => p.index === focus);
    const shown = open ? visible : visible.slice(0, 3);
    const more = visible.length - 3;
    const tag = (score) => kind === "strong"
      ? (score >= 120 ? "Exceptional" : score >= 110 ? "Strong" : "Solid")
      : (score < 85 ? "Low" : score < 95 ? "Below avg" : "Room");
    const rows = shown.map((p, i) => {
      const delta = p.score - 100;
      const key = `${kind}:${p.id}`;
      const isOpen = unlocked && mdashOpenRows.has(key);
      // Locked: every row but the last shown is a blurred decoy (a different
      // subtest's name, a made-up delta) so nothing about the sitting leaks; the
      // last one is real, as the taste of what the report holds.
      const locked = !unlocked && i < shown.length - 1;
      const decoyName = subtests[(i * 4 + 1) % subtests.length].name;
      const decoyDelta = kind === "strong" ? 9 + ((i * 7) % 15) : -(4 + ((i * 5) % 13));
      const shownDelta = locked ? decoyDelta : delta;
      const sign = shownDelta > 0 ? "+" : shownDelta < 0 ? "−" : "±";
      return `
        <div class="mdash-krow is-${kind}${isOpen ? " is-open" : ""}${locked ? " is-locked" : ""}">
          <button class="mdash-krow-main" type="button" ${locked ? "data-mdash-unlock" : `data-krow="${key}"`} aria-expanded="${isOpen}">
            <span class="mdash-ktag">${tag(locked ? 100 + decoyDelta : p.score)}</span>
            <span class="mdash-kname"${locked ? ' aria-hidden="true"' : ""}>${escapeHtml(locked ? decoyName : p.name)}<em>${escapeHtml(locked ? "···" : p.short)}</em></span>
            ${locked ? (i === 0
              ? `<span class="mdash-krow-unlock"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>Unlock</span>`
              : `<span class="mdash-klock" aria-label="Locked"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg></span>`) : ""}
            <span class="mdash-kscore"${locked ? ' aria-hidden="true"' : ""}>${sign}${Math.abs(shownDelta)}</span>
            ${locked ? "" : `<svg class="mdash-kchev" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>`}
          </button>
          <div class="mdash-kdetail"${isOpen ? "" : " hidden"}>
            <span><b>${p.score}</b> score</span>
            <span><b>${standingLabel(scoreToPercentile(p.score))}</b></span>
            <span><b>${escapeHtml(interpretationBand(p.score).label)}</b></span>
            ${p.answered != null ? `<span><b>${p.answered}</b> answered</span>` : ""}
            <p>${escapeHtml(p.summary)}</p>
          </div>
        </div>`;
    }).join("");
    return `
      <section class="mdash-card mdash-ksection is-${kind}">
        <header class="mdash-khead"><h3>${title}</h3>${action}</header>
        <div class="mdash-ktabs" role="tablist" aria-label="Filter by ability">
          <button class="mdash-ktab${focus === "all" ? " is-active" : ""}" type="button" data-kfocus="${kind}:all">All</button>
          ${indices.map((key) => `<button class="mdash-ktab${focus === key ? " is-active" : ""}" type="button" data-kfocus="${kind}:${key}">${MEASUREMENT_INDICES[key].short}</button>`).join("")}
        </div>
        ${visible.length ? `<div class="mdash-klist">${rows}</div>` : `<p class="mdash-body mdash-kempty">Nothing from this ability on this side of your median.</p>`}
        ${more > 0 ? `<button class="mdash-kmore is-${kind}" type="button" data-mdash-more="${kind}">${open ? "Show fewer" : `Show ${more} more`}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button>` : ""}
      </section>`;
  };
  const unlockPill = (label) => `<button class="mdash-dark-pill" type="button" data-mdash-unlock><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>${label}</button>`;
  return section("strong", "Key strengths", strong, mdashStrongFocus, mdashStrengthsOpen,
      unlocked ? `<button class="mdash-dark-pill" type="button" data-measure-tab="abilities">See all ${parts.length} subtests</button>` : unlockPill(`See your ${strong.length} best subtests`))
    + section("room", "Areas of improvement", room, mdashRoomFocus, mdashRoomOpen,
      unlocked ? `<button class="mdash-dark-pill" type="button" data-measure-tab="insights">What to train</button>` : unlockPill(`See ${room.length} areas to improve`));
}

// The panel every card funnels into. It reads either the composite or a single
// index, and the curve beside it always charts whatever the panel is reading.
function measureOverallPanel(record, ranked, margin, percentile, rarity, unlocked) {
  const focus = measurementFocus === "overall"
    ? null
    : ranked.find((entry) => entry.key === measurementFocus) ?? null;
  const best = ranked[0];
  const worst = ranked.at(-1);
  const minutes = Math.max(1, Math.round(record.durationMs / 60000));
  const battery = batteryById(record.battery);
  const taken = Object.keys(record.subtests ?? {}).length || battery.subtests.length;

  const score = focus ? focus.score : record.score;
  const pct = focus ? focus.percentile : percentile;
  const spread = focus?.ci ? Math.round((focus.ci.high - focus.ci.low) / 2) : margin;

  // Headroom: the distance between what this panel is reading and the best
  // result underneath it. For the composite that is your strongest index; for a
  // single index it is the strongest subtest feeding it. Both are measured
  // numbers — nothing here is a projection of what training would do.
  const ceilingSource = focus
    ? subtestsForIndex(focus.key, battery.id)
        .map((subtest) => ({ name: subtest.name, ...(record.subtests?.[subtest.id] ?? {}) }))
        .filter((part) => Number.isFinite(part.score))
        .sort((a, b) => b.score - a.score)[0]
    : best;
  const ceiling = ceilingSource && ceilingSource.score > score ? ceilingSource : null;

  // Canonical order, not rank order — these have to line up with the cards above.
  const subtabs = [
    ["overall", "Overall"],
    ...MEASUREMENT_INDEX_ORDER
      .filter((key) => ranked.some((entry) => entry.key === key))
      .map((key) => [key, MEASUREMENT_INDICES[key].short])
  ];

  return `
    <section class="mdash-overall">
      <header class="mdash-overall-head">
        ${indexGlyph(focus ? MEASUREMENT_INDEX_ORDER.indexOf(focus.key) : -1)}
        <h3>${focus ? escapeHtml(focus.name) : "Overall score"}</h3>
        <span class="mdash-overall-meta">${ranked.length} of ${MEASUREMENT_INDEX_ORDER.length} indices
          · ${taken} of ${battery.subtests.length} subtests · ${minutes} min</span>
      </header>

      <div class="mdash-overall-lead${unlocked && !focus ? " has-hex" : ""}">
        <div class="mdash-lead-text">
        <p class="mdash-overall-score"${unlocked ? ` data-tone="${scoreTone(score)}"` : ""}>${lockedValue(score, unlocked)}${
          spread != null ? `<span>±${spread}</span>` : ""}${unlocked ? "" : mdashUnlockButton("mdash-overall-unlock")}</p>
        ${unlocked ? `<p class="mdash-overall-band">${escapeHtml(interpretationBand(score).label)}</p>` : ""}
        <p class="mdash-overall-sub">${unlocked
          ? `${focus ? escapeHtml(focus.blurb) + " " : "Your composite across all six abilities. "}
             Higher than about ${pct}% of a typical population — roughly 1 in
             ${rarityFromPercentile(pct).one_in} people.`
          : "Unlock to see your percentile, index scores and the breakdown behind them."}</p>
        ${unlocked && !focus && record.composites?.fsiq ? `
          <dl class="mdash-method" aria-label="How the score was built">
            <div><dt>g-loading</dt><dd>${record.composites.fsiq.gLoading.toFixed(2)}</dd></div>
            <div><dt>Reliability</dt><dd>${record.composites.fsiq.reliability.toFixed(2)}</dd></div>
            <div><dt>SEM</dt><dd>${record.composites.fsiq.sem.toFixed(1)}</dd></div>
            <div><dt>95% CI</dt><dd>${record.composites.fsiq.ci.low}–${record.composites.fsiq.ci.high}</dd></div>
            ${record.composites.gai ? `<div><dt>GAI</dt><dd>${record.composites.gai.score}</dd></div>` : ""}
            ${record.composites.cpi ? `<div><dt>CPI</dt><dd>${record.composites.cpi.score}</dd></div>` : ""}
          </dl>` : ""}
        </div>
        ${unlocked && !focus ? `<figure class="mdash-hex">${measureHexSvg(record.indices)}</figure>` : ""}
      </div>

      <div class="mdash-subtabs" role="tablist" aria-label="Which score to read">
        ${subtabs.map(([key, label]) => `
          <button class="mdash-subtab${measurementFocus === key ? " is-active" : ""}"
                  data-measure-focus="${key}" type="button">${escapeHtml(label)}</button>`).join("")}
      </div>

      <div class="mdash-overall-body">
        <div class="mdash-overall-detail">
          <div class="mdash-focusrow">
            <div>
              <p class="mdash-focusrow-name">${escapeHtml(focus ? focus.short : "Composite")}</p>
              <p class="mdash-focusrow-sub">${unlocked ? standingLabel(pct) : "Locked"}</p>
            </div>
            <p class="mdash-focusrow-score">${lockedValue(score, unlocked)}</p>
          </div>
          ${unlocked ? measureFacts(record, focus, best, worst) : `
            <p class="mdash-body">Unlock the report to see the breakdown behind this score.</p>`}
        </div>
        <figure class="mdash-chart${unlocked ? "" : " is-locked"}">
          ${measureCurveSvg({
            score, percentile: pct,
            ceilingScore: ceiling?.score ?? null,
            ceilingPercentile: ceiling ? scoreToPercentile(ceiling.score) : null,
            axisTitle: focus ? `${focus.short} score` : "Composite score",
            unlocked
          })}
          ${unlocked ? "" : `<div class="mdash-chart-veil">${mdashUnlockButton("mdash-chart-unlock", "Unlock to see where you stand")}</div>`}
          <figcaption>${unlocked && ceiling
            ? `Your ${focus ? "strongest subtest" : "strongest index"},
               ${escapeHtml(ceiling.name ?? ceiling.short ?? "")}, sits ${ceiling.score - score} points higher.
               That gap is the headroom the rest is leaving on the table.`
            : `Where you sit on the curve the scale is defined against. The percentages come from
               that curve, not from a Cogni sample.`}</figcaption>
        </figure>
      </div>

      <p class="mdash-caveat">
        Scores are provisional: the item parameters are author-estimated and not yet calibrated on a
        norming sample.${unlocked && margin !== null && record.ci ? ` A retest would usually land between
        ${record.ci.low} and ${record.ci.high}.` : ""}
      </p>
    </section>`;
}

// The small cards under the highlighted row: for the composite, the two ends of
// the profile; for an index, the subtests that actually produced it.
function measureFacts(record, focus, best, worst) {
  const cards = focus
    ? subtestsForIndex(focus.key, record.battery).map((subtest) => {
        const result = record.subtests?.[subtest.id];
        return {
          name: subtest.name,
          score: result && Number.isFinite(result.score) ? result.score : null,
          note: result
            ? (result.partial || result.abandoned ? "Stopped early" : `${result.answered ?? result.count ?? 0} answered`)
            : "Not taken"
        };
      })
    : [
        { name: best.name, score: best.score, note: `Strongest · ${standingLabel(best.percentile)}` },
        { name: worst.name, score: worst.score, note: `Most room · ${standingLabel(worst.percentile)}` }
      ];

  return `<div class="mdash-facts">
    ${cards.map((card) => `
      <article class="mdash-fact">
        <p class="mdash-fact-name">${escapeHtml(card.name)}</p>
        <p class="mdash-fact-note">${escapeHtml(card.note)}</p>
        <p class="mdash-fact-score">${card.score ?? "—"}</p>
      </article>`).join("")}
  </div>`;
}

function measureScoreTab(record, margin, percentile, unlocked) {
  const band = interpretationBand(record.score);
  return `
    <section class="mdash-card">
      <p class="mdash-eyebrow">Your composite</p>
      <p class="mdash-hero-score">${lockedValue(record.score, unlocked)}${margin !== null ? `<span>±${margin}</span>` : ""}${unlocked ? "" : mdashUnlockButton("mdash-overall-unlock")}</p>
      <p class="mdash-body">
        ${unlocked
          ? `In a room of 100 people, you would score higher than about ${Math.round(percentile)} of them —
             you are 1 in ${rarityFromPercentile(percentile).one_in} people.
             The margin is not decoration: a retest would usually land anywhere between
             ${record.ci?.low} and ${record.ci?.high}, and a single point of difference between two
             sittings means nothing on its own.`
          : `You are 1 in ${lockedValue(rarityFromPercentile(percentile).one_in, false, { min: 2, max: 60, reels: 2, plain: true })} people. Unlock the report to see where this sits.`}
      </p>
    </section>

    <section class="mdash-card">
      <h3>How this score is read</h3>
      <div class="mdash-bands">
        ${INTERPRETATION_BANDS.map((entry, index) => {
          const low = index === 0 ? "<75" : `${(INTERPRETATION_BANDS[index - 1].max) + 1}${entry.max === Infinity ? "+" : `–${entry.max}`}`;
          const isYou = unlocked && entry === band;
          return `<div class="mdash-band${isYou ? " is-you" : ""}">
            ${isYou ? '<span class="mdash-band-you">You</span>' : ""}
            <span class="mdash-band-range">${low}</span>
            <span class="mdash-band-share">${entry.share}</span>
            <span class="mdash-band-label">${escapeHtml(entry.label)}</span>
          </div>`;
        }).join("")}
      </div>
      <p class="mdash-caveat">
        The percentages are those of the normal curve the scale is defined against, not counts from a
        Cogni sample. These scores are provisional until the item parameters are calibrated on real data.
      </p>
    </section>`;
}

function measureAbilitiesTab(record, ranked, unlocked) {
  const subtests = record.subtests ?? {};
  // Locked: the same cards, every number a rolling decoy and every verdict
  // gibberish under the blur, in canonical order so the ranking leaks nothing.
  const rows = unlocked ? ranked : MEASUREMENT_INDEX_ORDER.map((key) => ranked.find((entry) => entry.key === key)).filter(Boolean);
  return `
    <section class="mdash-card">
      <div class="mdash-cardhead"><h3>Every ability, with its margin</h3>${unlocked ? "" : mdashUnlockButton("", "Unlock the breakdown")}</div>
      <div class="mdash-rows">
        ${rows.map((entry) => `
          <div class="mdash-row">
            <span class="mdash-row-name">${escapeHtml(entry.name)}</span>
            <span class="mdash-row-track" aria-hidden="true">
              <i style="left:${scoreTrackOffset(unlocked ? entry.score : decoyScore()).toFixed(1)}%"></i>
            </span>
            <span class="mdash-row-score">${lockedValue(entry.score, unlocked)}</span>
            <span class="mdash-row-pct">${unlocked ? `${entry.percentile}th` : gibberish("61th")}</span>
            <span class="mdash-row-desc">${unlocked ? escapeHtml(interpretationBand(entry.score).label) : gibberish("High average")}</span>
          </div>`).join("")}
      </div>
    </section>

    <section class="mdash-card">
      <h3>Subtests behind them</h3>
      <div class="mdash-rows">
        ${MEASUREMENT_INDEX_ORDER.flatMap((key) => {
          const meta = MEASUREMENT_INDICES[key];
          return subtestsForIndex(key, record.battery).map((subtest) => {
            const result = subtests[subtest.id];
            return `<div class="mdash-row mdash-row-sub">
              <span class="mdash-row-name">${escapeHtml(subtest.name)}<em>${escapeHtml(meta.short)}</em></span>
              <span class="mdash-row-track" aria-hidden="true">
                ${result && Number.isFinite(result.score)
                  ? `<i style="left:${scoreTrackOffset(unlocked ? result.score : decoyScore()).toFixed(1)}%"></i>` : ""}
              </span>
              <span class="mdash-row-score">${result && Number.isFinite(result.score) ? lockedValue(result.score, unlocked) : "—"}</span>
              <span class="mdash-row-pct">${result?.answered != null ? `${result.answered} answered` : ""}</span>
              <span class="mdash-row-desc">${result
                ? (result.partial || result.abandoned ? "Stopped early" : "Complete")
                : "Not taken"}</span>
            </div>`;
          });
        }).join("")}
      </div>
    </section>`;
}

function measureInsightsTab(record, ranked, shape, unlocked) {
  if (!shape) {
    return `<section class="mdash-card"><h3>Not enough measured yet</h3>
      <p class="mdash-body">Profile insights need more than one ability measured.</p></section>`;
  }
  const shapeCopy = {
    even: "Your six abilities sit close together. An even profile means the composite is a fair summary of you, and no single ability is carrying or dragging the rest.",
    uneven: "Your abilities differ enough that the composite hides something. The spread below is worth more attention than the single number above it.",
    spiky: "Your abilities differ sharply. When the gap is this wide the composite is a poor description of you — read the indices separately, because averaging them describes nobody."
  }[shape.shape];

  return `
    <section class="mdash-card">
      <div class="mdash-cardhead"><p class="mdash-eyebrow">Profile shape</p>${unlocked ? "" : mdashUnlockButton("", "Unlock your insights")}</div>
      <h3>${unlocked
        ? `${shape.shape === "even" ? "Even" : shape.shape === "uneven" ? "Uneven" : "Spiky"} — ${shape.spread} points between highest and lowest`
        : gibberish("Uneven — 21 points between highest and lowest")}</h3>
      <p class="mdash-body">${unlocked ? escapeHtml(shapeCopy) : gibberish(shapeCopy)}</p>
    </section>

    <div class="mdash-duo">
      <section class="mdash-card">
        <p class="mdash-eyebrow">Biggest strength</p>
        <h3>${unlocked ? escapeHtml(shape.strongest.name) : gibberish("Fluid Reasoning")}</h3>
        <p class="mdash-body">${unlocked ? escapeHtml(shape.strongest.blurb) : gibberish(shape.strongest.blurb)}</p>
      </section>
      <section class="mdash-card">
        <p class="mdash-eyebrow">Biggest weakness</p>
        <h3>${unlocked ? escapeHtml(shape.weakest.name) : gibberish("Working Memory")}</h3>
        <p class="mdash-body">${unlocked ? escapeHtml(shape.weakest.blurb) : gibberish(shape.weakest.blurb)}</p>
      </section>
    </div>

    <section class="mdash-card">
      <h3>What this does and doesn't tell you</h3>
      <p class="mdash-body">
        A profile describes how you performed on these tasks today. It is not a ceiling, not a diagnosis,
        and not a prediction of what you can learn. Where it is genuinely useful is in choosing method:
        a low working-memory span is a reason to write more down, not a reason to expect less of yourself.
      </p>
      <p class="mdash-caveat">
        Scores are provisional — the item parameters are author estimates rather than values fitted to a
        standardisation sample.
      </p>
    </section>`;
}

// The IQ Test page has two faces. A visitor who has never measured sees a sales
// page and exactly one button; someone with results or an attempt in progress
// sees their dashboard and the subtest picker.
//
// The price is not shown here — it is revealed after the test, which is what was
// asked for. What IS stated is that the detailed report is a paid upgrade. That
// line is the difference between a surprise and an ambush: nobody should spend
// three quarters of an hour and only then discover money is involved, and in the
// EU withholding that entirely is the kind of drip pricing regulators act on.
// Hands straight into the test: the brief for the next unsat subtest of the
// chosen battery opens over the IQ page — what it asks, how long, the
// one-sitting rule — and Begin starts it.
function beginFirstMeasurement() {
  if (!iqTestAvailable()) return;
  if (cogniUiMode === "pro") {
    // Land on the board with the next subtest already selected (the first,
    // on a fresh sitting), so the test is taken in order unless you choose
    // otherwise. Starting is one more press, on the detail panel.
    measureBoardSelection = null;
    measureSubtestsOpen = true;
    if (!measureAttemptStarted()) { startNewMeasureAttempt(measureBatteryChoice); return; }
    openMeasureSubtests();
    return;
  }
  const attempt = loadMeasureAttempt();
  const next = attemptSubtests(attempt).find((subtest) => !attempt.subtests[subtest.id])
    ?? attemptSubtests(attempt)[0];
  if (next) openMeasureStartDialog(next.id);
}

// The curve with company on it: a few well-known figures placed on the IQ
// scale, and you. The public figures are reported estimates (none of them sat
// this test), so the caption says so; the only measured point is yours.
const IQ_COMPARE_MARKS = [
  { label: "Average adult", iq: 100, kind: "fact" },
  // No published score; guesses online mostly sit between 95 and 119.
  { label: "Kim Kardashian", iq: 105, kind: "estimate" },
  { label: "Elon Musk", iq: 155, kind: "estimate" }
];

function iqCompareSvg(youScore, { live = false } = {}) {
  const W = 680; const left = 26; const right = 26; const base = 136; const top = 40;
  const lo = 55; const hi = 178;
  const x = (iq) => left + ((iq - lo) / (hi - lo)) * (W - left - right);
  const pdf = (iq) => Math.exp(-0.5 * ((iq - 100) / 15) ** 2);
  const y = (iq) => base - pdf(iq) * (base - top);
  const pts = [];
  for (let iq = lo; iq <= hi; iq += 1) pts.push(`${x(iq).toFixed(1)},${y(iq).toFixed(1)}`);
  const area = `M ${x(lo).toFixed(1)},${base} L ${pts.join(" L ")} L ${x(hi).toFixed(1)},${base} Z`;
  const line = `M ${pts.join(" L ")}`;
  const known = Number.isFinite(youScore);
  const marks = IQ_COMPARE_MARKS.map((m) => ({ ...m }));
  if (known) marks.push({ label: "You", iq: Math.round(youScore), kind: "you" });
  marks.sort((a, b) => a.iq - b.iq);
  // Labels hang under the baseline, one row if at all possible (owner,
  // 2026-12-16: "why does the text have to stack"). Each label may sit centred
  // on its line or read off to the left or right of it; every arrangement is
  // tried and the one with the fewest dropped rows, then the fewest off-centre
  // labels, wins. A lower row is only used when nothing fits, and its line may
  // not cut through a label above it.
  // "You" is labelled at its own dot above the curve instead, so it never
  // competes with the public figures for room under the axis.
  const rowGap = 19;
  const you = marks.find((m) => m.kind === "you");
  if (you) marks.splice(marks.indexOf(you), 1);
  for (const m of marks) {
    m.value = `${m.kind === "estimate" ? "~" : ""}${m.iq}`;
    m.width = m.label.length * 6.3 + m.value.length * 7.2 + 12;
    m.mx = x(m.iq);
  }
  const spanOf = (m, anchor) => anchor === "start" ? [m.mx, m.mx + m.width]
    : anchor === "end" ? [m.mx - m.width, m.mx] : [m.mx - m.width / 2, m.mx + m.width / 2];
  const options = [];
  for (let row = 0; row < 3; row += 1) for (const anchor of ["middle", "end", "start"]) options.push({ row, anchor });
  let best = null;
  const pick = (i, chosen, cost) => {
    if (best && cost >= best.cost) return;
    if (i === marks.length) { best = { cost, chosen: chosen.slice() }; return; }
    const m = marks[i];
    for (const option of options) {
      const span = spanOf(m, option.anchor);
      if (span[0] < 4 || span[1] > W - 4) continue;
      const clash = chosen.some((other, j) => {
        if (other.row === option.row) return span[1] + 10 > other.span[0] && span[0] - 10 < other.span[1];
        // A line dropping past a higher row must miss that row's labels.
        const [low, high] = other.row < option.row ? [m, other] : [marks[j], { span }];
        return low.mx > high.span[0] - 6 && low.mx < high.span[1] + 6;
      });
      if (clash) continue;
      chosen.push({ ...option, span });
      pick(i + 1, chosen, cost + option.row * 10 + (option.anchor === "middle" ? 0 : 1));
      chosen.pop();
    }
  };
  pick(0, [], 0);
  marks.forEach((m, i) => {
    const slot = best?.chosen[i] ?? { row: Math.min(i, 2), anchor: "middle" };
    m.row = slot.row; m.anchor = slot.anchor;
  });
  const rowsUsed = Math.max(0, ...marks.map((m) => m.row)) + 1;
  const markSvg = marks.map((m) => {
    const mx = x(m.iq); const my = y(m.iq);
    const isYou = m.kind === "you";
    const stem = base + 8 + m.row * rowGap;
    return `<g class="iq-cmp-mark${isYou ? " is-you" : ""}">
      <line x1="${mx.toFixed(1)}" y1="${my.toFixed(1)}" x2="${mx.toFixed(1)}" y2="${stem}"></line>
      <circle cx="${mx.toFixed(1)}" cy="${my.toFixed(1)}" r="${isYou ? 5 : 3.5}"></circle>
      <text x="${mx.toFixed(1)}" y="${stem + 12}" text-anchor="${m.anchor}"><tspan class="iq-cmp-name">${escapeHtml(m.label)}</tspan><tspan class="iq-cmp-val" dx="5">${m.value}</tspan></text>
    </g>`;
  }).join("") + (you ? youMarkSvg(you) : "");
  // Your point: the line runs down to the axis; the label sits beside the dot
  // on the open side of the curve (up-left on the low side, up-right on the
  // high side, straight up at the peak), turned inward at the chart's edges.
  function youMarkSvg(m) {
    const mx = x(m.iq); const my = y(m.iq);
    const width = 3 * 6.3 + String(m.iq).length * 7.2 + 12;
    let anchor = m.iq > 102 ? "start" : m.iq < 98 ? "end" : "middle";
    if (anchor === "start" && mx + 9 + width > W - 4) anchor = "end";
    if (anchor === "end" && mx - 9 - width < 4) anchor = "start";
    const tx = anchor === "start" ? mx + 9 : anchor === "end" ? mx - 9 : mx;
    const ty = anchor === "middle" ? my - 13 : my - 7;
    return `<g class="iq-cmp-mark is-you">
      <line x1="${mx.toFixed(1)}" y1="${my.toFixed(1)}" x2="${mx.toFixed(1)}" y2="${base}"></line>
      <circle cx="${mx.toFixed(1)}" cy="${my.toFixed(1)}" r="5"></circle>
      <text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="${anchor}"><tspan class="iq-cmp-name">You</tspan><tspan class="iq-cmp-val" dx="5">${m.iq}</tspan></text>
    </g>`;
  }
  // Nothing measured yet: a ghost hovers over the peak, waiting to land.
  const ghost = known ? "" : `<g class="iq-cmp-mark is-you is-pending">
      <text x="${x(100).toFixed(1)}" y="${top - 24}" text-anchor="middle"><tspan class="iq-cmp-name">You</tspan><tspan class="iq-cmp-val" dx="5">?</tspan></text>
      <circle cx="${x(100).toFixed(1)}" cy="${top - 10}" r="5.5"></circle>
    </g>`;
  const H = base + 8 + (rowsUsed - 1) * rowGap + 20;
  // Live (Measure page): the line draws itself in and one soft light travels
  // along it, looking for where you land. CSS stops both under reduced motion.
  const scan = live ? `<g class="iq-cmp-scan" aria-hidden="true"><circle class="iq-cmp-scan-halo" r="9"></circle><circle class="iq-cmp-scan-dot" r="3"></circle>
      <animateMotion dur="9s" repeatCount="indefinite" calcMode="spline" keyPoints="0.12;0.88;0.12" keyTimes="0;0.5;1" keySplines="0.45 0 0.55 1;0.45 0 0.55 1"><mpath href="#iq-cmp-path"></mpath></animateMotion></g>` : "";
  return `<svg class="iq-cmp-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Where scores sit on the IQ curve">
    <path class="iq-cmp-area" d="${area}"></path>
    <path class="iq-cmp-line" d="${line}"${live ? ' id="iq-cmp-path" pathLength="1"' : ""}></path>${scan}
    <line class="iq-cmp-base" x1="${left}" y1="${base}" x2="${W - right}" y2="${base}"></line>
    ${markSvg}${ghost}
  </svg>`;
}

function iqCompareHtml({ live = false } = {}) {
  const latest = loadCatSessions()[0] ?? null;
  const measured = Number.isFinite(latest?.score);
  const score = measured && measurementReportUnlocked() ? latest.score : null;
  const caption = score != null
    ? "Public figures are reported estimates, not Cogni results. Your point is the measured one."
    : measured
      ? "Public figures are reported estimates, not Cogni results. Cogni Pro puts your point on the curve."
      : "Public figures are reported estimates, not Cogni results. Take the test to put yourself on the curve.";
  return `<figure class="iq-compare">${iqCompareSvg(score, { live })}<figcaption>${caption}</figcaption></figure>`;
}

function renderMeasurementSales() {
  const host = document.querySelector("#measure-offers");
  if (!host) return;
  const battery = batteryById(measureBatteryChoice);
  const minutes = batteryMinutes(battery.id);
  const available = iqTestAvailable();
  const locked = cogniUiMode === "pro" && available && !iqTestUnlocked();

  const title = "The cognitive<br>measurement.";
  const lede = `One sitting that measures how your mind works today. You get your IQ, the score behind every ability and your brain age, and every retest shows how it changes.`;
  const aboutDone = profileSurveyDone();
  const parts = [
    ["About you", aboutDone ? "Done" : "4 questions · 1 min"],
    ["Lifestyle", "Sleep, food, exercise · 1 min"],
    ["IQ test", `${battery.subtests.length} subtests · ~${minutes} min`]
  ];
  const partsHtml = parts.map(([name, meta], i) => `<div class="iq-part"><span class="iq-part-n">${i + 1}</span><b>${name}</b><span>${meta}</span></div>`).join("");
  const ctaLabel = !available ? "Not open yet" : locked ? "Unlock the measurement" : "Start the measurement";
  const note = !available
    ? "The IQ test is being calibrated and opens to everyone soon."
    : cogniUiMode === "pro"
      ? "Free to take. Not a clinical or diagnostic assessment."
      : "Free to start. The detailed report is a paid upgrade — you'll see the price when your results are ready.";

  // One screen, no scrolling (owner, 2026-12-16): the copy and the Start button
  // on the left; on the right the IQ curve in a card with the brain age box's
  // travelling-light edge, and blurred tiles for what the report gives you.
  const bars = [0.55, 0.8, 0.45, 0.7, 0.9, 0.6].map((h, i) => `<i style="--h:${h};--d:${(-i * 0.7).toFixed(1)}s"></i>`).join("");
  host.innerHTML = `
    <div class="sales-hero iq-hero mz">
      <div class="mz-copy">
        <h2 class="sales-title iq-title">${title}</h2>
        <p class="sales-lede">${lede}</p>
        <div class="iq-parts" aria-label="Parts of the measurement">${partsHtml}</div>
        <div class="iq-hero-actions">
          <button class="sales-cta" id="sales-start" type="button" ${available ? "" : "disabled"}>${ctaLabel}</button>
          <p class="sales-note">${note}</p>
        </div>
        ${locked ? `<div data-referral-host="compact">${referralPanelHtml({ compact: true })}</div>` : ""}
      </div>
      <div class="mz-stage">
        <span class="mz-glow" aria-hidden="true"></span>
        <div class="mz-stage-body">
          <div class="mz-stage-head"><span>Where will you land?</span><span class="mz-stage-meta">IQ scale · average 100</span></div>
          ${iqCompareHtml({ live: true })}
          <div class="mz-results" aria-label="What the measurement gives you">
            <div class="mz-result"><small>IQ</small><strong class="is-blurred" aria-hidden="true">${teaserReels(TEASER_IQ, -1.2)}</strong></div>
            <div class="mz-result"><small>Brain age</small><strong class="is-blurred" aria-hidden="true">${teaserReels(TEASER_AGE, -6.4)}</strong></div>
            <div class="mz-result"><small>Abilities</small><span class="mz-bars is-blurred" aria-hidden="true">${bars}</span></div>
          </div>
        </div>
      </div>
    </div>`;

  host.querySelector("#sales-start")?.addEventListener("click", () => {
    if (!requireAuth("Sign in to take the IQ test.")) return;
    beginFirstMeasurement();
  });
}

// Scores read by tone: clearly above the mean, clearly below, or in the middle.
function scoreTone(score) {
  return score >= 115 ? "high" : score < 85 ? "low" : "mid";
}

// The hero's product shot: a browser window with an example report, so a
// visitor sees what they are getting before the first question. The numbers are
// a fixed example and the caption says so.
function iqPreviewHtml() {
  const sample = [["Verbal", 112], ["Reasoning", 127], ["Spatial", 119], ["Numerical", 108], ["Memory", 115], ["Speed", 104]];
  const pos = (v) => Math.max(4, Math.min(96, ((v - 55) / 90) * 100)); // the 55–145 track
  return `
    <figure class="iq-preview" aria-label="Example of the report">
      <div class="iq-preview-window">
        <div class="iq-preview-bar"><i></i><i></i><i></i><span>getcogni.app · example report</span></div>
        <div class="iq-preview-body">
          <nav class="iq-preview-nav" aria-hidden="true"><b>Overview</b><span>Score</span><span>Abilities</span><span>Insights</span></nav>
          <div class="iq-preview-top">
            <div class="iq-preview-overall">
              <small>Overall IQ</small>
              <strong data-tone="high">118</strong>
              <em>Above average · Top 12%</em>
            </div>
            <div class="iq-preview-cards">
              ${sample.map(([name, v]) => `<div class="iq-preview-card"><small>${name}</small><strong data-tone="${scoreTone(v)}">${v}</strong></div>`).join("")}
            </div>
          </div>
          <div class="iq-preview-rows">
            <p class="iq-preview-rows-title">Your abilities</p>
            ${sample.map(([name, v]) => `<div class="iq-preview-row"><span>${name}</span><span class="iq-track" aria-hidden="true"><i style="left:${pos(v).toFixed(1)}%"></i></span><b>${v}</b></div>`).join("")}
          </div>
        </div>
      </div>
      <figcaption>Example numbers. Your report is built from your own sitting.</figcaption>
    </figure>`;
}

// Short, friendly names for the six abilities — the full CHC titles are too long
// to read as a colour-chip row.
const MEASURE_CAT_LABELS = {
  vci: "Verbal", fri: "Reasoning", vsi: "Spatial",
  qri: "Numerical", wmi: "Memory", psi: "Speed"
};

// --- Cognitive archetype ("what type of intelligence you are") ---------------
// Content lives in public/data/archetypes.json; the derivation is in
// src/core/assessments/archetype.js. The card teases it with a cycling word; the
// results screen shows the sitting's actual one.
let archetypeBank = null; // { byKey, words } once loaded
async function ensureArchetypeBank() {
  if (archetypeBank) return archetypeBank;
  const json = await (await fetch("data/archetypes.json")).json();
  const entries = Object.entries(json).filter(([key, val]) => !key.startsWith("_") && val && val.word);
  archetypeBank = { byKey: Object.fromEntries(entries), words: entries.map(([, val]) => val.word) };
  return archetypeBank;
}

// The six category tints, in order — the same hues the pills use. Words cycle
// through them so the teaser stays on-palette.
const ARCHETYPE_TINTS = MEASUREMENT_INDEX_ORDER.map((key) => MEASUREMENT_INDICES[key].accent);
let resultsTeaserTimer = null;

// Cycling teaser on the card: "Find out if you read as <word>", the word rolling
// slowly through every archetype. Calm (3s a word), and static under
// prefers-reduced-motion.
function renderResultsTeaser() {
  if (cogniUiMode === "pro") { const host = document.querySelector("#results-teaser"); if (host) { host.hidden = true; host.innerHTML = ""; } return; }
  const host = document.querySelector("#results-teaser");
  if (!host) return;
  if (resultsTeaserTimer) { clearInterval(resultsTeaserTimer); resultsTeaserTimer = null; }
  ensureArchetypeBank().then((bank) => {
    if (!host.isConnected) return;
    const words = bank.words;
    if (!words.length) { host.hidden = true; host.innerHTML = ""; return; }
    host.hidden = false;
    host.innerHTML = `
      <p class="teaser-lead">Find out if you read as<br>
        <span class="teaser-cycle"><span class="teaser-cycle-word"></span></span></p>
      <p class="teaser-note">Results include your six-axis strength map, fields that fit how you think,
        and your cognitive style in plain words.</p>`;
    const wordEl = host.querySelector(".teaser-cycle-word");
    let i = 0;
    const paint = (idx) => {
      wordEl.textContent = words[idx];
      wordEl.style.color = ARCHETYPE_TINTS[idx % ARCHETYPE_TINTS.length];
    };
    paint(0);
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce || words.length < 2) return; // one word, held still
    resultsTeaserTimer = window.setInterval(() => {
      if (!wordEl.isConnected) { clearInterval(resultsTeaserTimer); resultsTeaserTimer = null; return; }
      // Slide the current word up and out.
      wordEl.style.opacity = "0";
      wordEl.style.transform = "translateY(-0.45em)";
      window.setTimeout(() => {
        if (!wordEl.isConnected) return;
        i = (i + 1) % words.length;
        paint(i);
        // Jump below (no transition), then ease it up into place.
        wordEl.style.transition = "none";
        wordEl.style.opacity = "0";
        wordEl.style.transform = "translateY(0.45em)";
        void wordEl.offsetWidth; // commit the jump before re-enabling transitions
        wordEl.style.transition = "";
        wordEl.style.opacity = "1";
        wordEl.style.transform = "translateY(0)";
      }, 460);
    }, 3000);
  }).catch(() => { host.hidden = true; });
}

// The sitting's archetype content, or null if too little was measured.
function sessionArchetype(record) {
  const key = record?.archetypeKey ?? (record?.indices ? archetypeForIndices(record.indices) : null);
  if (!key || !archetypeBank) return null;
  return { key, ...(archetypeBank.byKey[key] ?? null) };
}

// The colourful "what it measures" strip on the card: one chip per ability, each
// carrying that index's accent so the card has colour and says what the test
// touches at a glance.
function renderMeasureCats() {
  if (cogniUiMode === "pro") { const host = document.querySelector("#measure-hub-cats"); if (host) host.innerHTML = ""; return; }
  const host = document.querySelector("#measure-hub-cats");
  if (!host) return;
  host.innerHTML = MEASUREMENT_INDEX_ORDER.map((key) => {
    const meta = MEASUREMENT_INDICES[key];
    const label = MEASURE_CAT_LABELS[key] ?? meta.short;
    return `<span class="measure-cat" style="--cat:${meta.accent}"
                  title="${escapeHtml(meta.name)} · ${escapeHtml(meta.chc)}">
      <i class="measure-cat-dot" aria-hidden="true"></i>${escapeHtml(label)}</span>`;
  }).join("");
}

function renderMeasurePicker(selectedId) {
  const attempt = loadMeasureAttempt();
  // A visitor with nothing measured and nothing started gets the sales page.
  // Pressing "Take the IQ test" starts the attempt, and from then on the
  // board shows, with the first subtest waiting on the detail panel.
  const isNewVisitor = !loadCatSessions().length && measureCompletedCount(attempt) === 0 && !measureAttemptStarted();
  document.querySelector("#cat-intro")?.classList.toggle("is-selling", isNewVisitor);
  if (isNewVisitor) {
    // Nothing measured yet: no report, so no report chrome either. This has to
    // be undone here as well as in the dashboard, because the sales page
    // returns before the dashboard ever runs.
    document.documentElement.classList.remove("mdash-on");
    measureSubtestsOpen = false;
    measureBoardSelection = null;
    document.querySelector("#cat-intro")?.classList.remove("is-subtests");
    const topbar = document.querySelector("#mdash-topbar");
    if (topbar) topbar.innerHTML = "";
    renderMeasurementSales();
    return;
  }
  const offers = document.querySelector("#measure-offers");
  if (offers) offers.innerHTML = "";
  // The full report only unfolds on demand — opening one from the side list.
  // Otherwise the page reads like the pre-test state.
  if (measurementReportOpen) {
    renderMeasurementDashboard();
  } else {
    document.documentElement.classList.remove("mdash-on");
    const topbar = document.querySelector("#mdash-topbar");
    if (topbar) topbar.innerHTML = "";
    const dash = document.querySelector("#measure-dashboard");
    if (dash) { dash.hidden = true; dash.innerHTML = ""; }
  }
  const host = document.querySelector("#measure-sections");
  const progress = document.querySelector("#measure-progress");
  if (!host) return;

  const done = measureCompletedCount(attempt);
  const battery = attemptBattery(attempt);
  const total = battery.subtests.length;
  if (progress) {
    progress.innerHTML = `
      <span class="measure-progress-value"><strong>${done}</strong> of ${total} complete</span>
      <span class="measure-progress-track" aria-hidden="true"><i style="width:${(done / total) * 100}%"></i></span>`;
  }

  // Once there is a report and no attempt underway, this page is the report —
  // the subtest picker belongs to taking the test, not to reading the result.
  const takingTest = !loadCatSessions().length || measureAttemptStarted();
  document.querySelector("#cat-intro")?.classList.toggle("is-report-only", !takingTest);
  // The subtest picker is a distinct screen the card's CTA opens; the two never
  // show at once.
  // On the web an attempt underway is always shown as the board (subtest list
  // plus a detail panel), never as the overview card.
  if (cogniUiMode === "pro" && takingTest && measureAttemptStarted()) measureSubtestsOpen = true;
  document.querySelector("#cat-intro")?.classList.toggle("is-subtests", measureSubtestsOpen);
  // Reading a report is its own area — the card, side list and subtest grid all
  // step aside so the dashboard stands alone.
  document.querySelector("#cat-intro")?.classList.toggle("is-report-open", measurementReportOpen);
  renderMeasureHub(attempt, done, total, takingTest);

  const nextUndone = attemptSubtests(attempt).find((subtest) => !attempt.subtests[subtest.id]) ?? null;
  const lifeDone = Boolean(attempt.lifestyleAt);
  const boardHead = cogniUiMode !== "pro" ? "" : `
    <header class="measure-board-head">
      <p class="measure-board-eyebrow">Cognitive measurement</p>
      <h2 class="measure-board-title">${done === 0 && !lifeDone ? "Pick where to start." : done >= total ? "Every subtest done." : `${done} of ${total} subtests done.`}</h2>
      <p class="measure-board-sub">${done >= total ? "Your score is ready on the right." : "The lifestyle questions or any subtest, in any order. Each subtest is one sitting: you can stop early, but you can't come back to it."}</p>
    </header>`;
  // The lifestyle part sits first on the board; a tap opens its questions
  // (reopening them once answered, to change something).
  const lifestyleSection = cogniUiMode !== "pro" ? "" : `
      <section class="measure-section is-lifestyle" style="--index-accent:#dcdee4">
        <div class="measure-section-head">
          <span class="measure-section-dot" aria-hidden="true"></span>
          <h3 class="measure-section-title">Lifestyle</h3>
          <span class="measure-section-chc">Sleep · food · exercise</span>
        </div>
        <div class="measure-section-rows">
          <button class="measure-subtest${lifeDone ? " is-done" : ""}" data-lifestyle-part type="button">
            <span class="measure-subtest-name">Lifestyle questions</span>
            ${lifeDone ? '<span class="measure-subtest-done" aria-label="Answered">✓</span>' : '<span class="measure-subtest-time">~1 min</span>'}
          </button>
        </div>
      </section>`;
  host.innerHTML = boardHead + lifestyleSection + MEASUREMENT_INDEX_ORDER.map((key) => {
    const meta = MEASUREMENT_INDICES[key];
    const rows = subtestsForIndex(key, battery.id).map((subtest) => {
      const result = attempt.subtests[subtest.id];
      return `
        <button class="measure-subtest${result ? " is-done" : ""}${subtest.id === selectedId ? " is-selected" : ""}"
                data-subtest="${escapeHtml(subtest.id)}" type="button">
          <span class="measure-subtest-name">${escapeHtml(subtest.name)}</span>
          ${result
            ? `<span class="measure-subtest-done" aria-label="${result.partial || result.abandoned ? "Stopped early" : "Completed"}">${result.partial || result.abandoned ? "◑" : "✓"}</span>`
            : `<span class="measure-subtest-time">~${subtestMinutes(subtest)} min</span>`}
        </button>`;
    }).join("");
    return `
      <section class="measure-section" style="--index-accent:${indexAccent(key)}">
        <div class="measure-section-head">
          <span class="measure-section-dot" aria-hidden="true"></span>
          <h3 class="measure-section-title">${escapeHtml(meta.name)}</h3>
          <span class="measure-section-chc">${escapeHtml(meta.chc)}</span>
        </div>
        <div class="measure-section-rows">${rows}</div>
      </section>`;
  }).join("");

  // Pick any subtest, in any order. On the web a tap on a row that is still to
  // take goes straight into it (no brief in between; the board's own line says
  // each is one sitting). A finished row only selects, so the detail panel
  // shows its result. Native opens the brief.
  host.querySelector("[data-lifestyle-part]")?.addEventListener("click", openLifestylePart);
  host.querySelectorAll("[data-subtest]").forEach((button) => {
    button.addEventListener("click", () => {
      const id = button.dataset.subtest;
      if (cogniUiMode === "pro") {
        measureBoardSelection = id;
        renderSubtestDetail(id);
        if (!loadMeasureAttempt().subtests[id]) startSubtest(id);
        return;
      }
      openMeasureStartDialog(id);
    });
  });
  if (cogniUiMode === "pro" && measureSubtestsOpen) {
    // A row the person clicked wins; otherwise the next subtest still to take.
    const clicked = measureBoardSelection && attemptSubtests(attempt).some((subtest) => subtest.id === measureBoardSelection) ? measureBoardSelection : null;
    renderSubtestDetail(clicked ?? nextUndone?.id ?? selectedId ?? attemptSubtests(attempt)[0]?.id);
  }
}
let measureBoardSelection = null;
// Below this width iq.css stacks the board into one column (list, then the
// detail panel). Keep the two in step.
const MEASURE_BOARD_STACK_QUERY = "(max-width: 960px)";
function measureBoardStacked() { return Boolean(window.matchMedia?.(MEASURE_BOARD_STACK_QUERY).matches); }

// The test hub — now the whole page. It always presents as one card: what the
// test measures, the state of your current attempt, the way in, and the scores
// already earned down the side. The only real difference between "still taking
// it" and "already finished a sitting" is what the button does.
function renderMeasureHub(attempt, done, total, takingTest = true) {
  const hub = document.querySelector("#measure-hub");
  if (!hub) return;
  hub.dataset.mode = takingTest ? "testing" : "report";
  renderMeasureCats();
  renderResultsTeaser();

  const battery = attemptBattery(attempt);
  const remaining = battery.subtests.filter((subtest) => !attempt.subtests[subtest.id]);
  const next = takingTest ? (remaining[0] ?? null) : null;
  const minutesLeft = remaining.reduce((sum, subtest) => sum + subtestMinutes(subtest), 0);

  const title = document.querySelector("#measure-hub-title");
  if (title) {
    title.textContent = !takingTest
      ? "Take the test again"
      : done === 0 ? "Take the test"
      : next ? `${done} of ${total} subtests done` : "Every subtest done";
  }
  const sub = hub.querySelector(".measure-hub-sub");
  if (sub) {
    sub.textContent = !takingTest
      ? `Start a fresh measurement whenever you want to see what has changed. It takes about ${batteryMinutes(measureBatteryChoice)} minutes.`
      : next
        ? `${done === 0 ? `${battery.countWord} short subtests across six abilities, taken` : "The rest can be taken"} in any order — about `
          + `${minutesLeft} minutes${done === 0 ? "" : " left"}. Each is a single sitting: you can stop early, but you can't return to it.`
        : `Your score is built from all ${battery.countWord.toLowerCase()}. Start a new test whenever you want to measure again.`;
  }

  const cta = document.querySelector("#measure-continue");
  if (cta) {
    if (!takingTest) {
      cta.hidden = false;
      cta.textContent = "Start new test";
      cta.dataset.subtest = "";
      cta.dataset.action = "new-test";
    } else {
      // Opens the picker screen rather than any one subtest, so it doesn't name
      // one.
      cta.hidden = !next;
      cta.textContent = done === 0 ? "Take the IQ test" : "Continue test";
      cta.dataset.subtest = next?.id ?? "";
      cta.dataset.action = "";
    }
  }

  // "Get results" rides alongside the start button while an attempt is underway,
  // greyed out until every subtest is done — then it's the way to the report.
  const results = document.querySelector("#measure-results");
  if (results) {
    results.hidden = !takingTest;
    results.disabled = done < total;
  }

  // Nothing to discard until something has been answered in the current attempt.
  const restart = document.querySelector("#measure-restart");
  if (restart) restart.hidden = !takingTest || done === 0;

  // Not open yet (owner-only while calibrated): one note, nothing to start.
  let off = hub.querySelector(".measure-hub-off");
  if (!iqTestAvailable()) {
    if (!off) { off = document.createElement("p"); off.className = "measure-hub-off"; hub.querySelector(".measure-hub-actions")?.after(off); }
    off.textContent = "The IQ test isn't open yet. It is being calibrated and opens to everyone soon.";
  } else if (off) {
    off.remove();
  }

  // Locked on web until three referrals or Pass: the invite panel sits under the actions.
  let lock = hub.querySelector("[data-referral-host]");
  const locked = cogniUiMode === "pro" && iqTestAvailable() && !iqTestUnlocked();
  if (locked) {
    if (!lock) { lock = document.createElement("div"); lock.dataset.referralHost = "compact"; hub.querySelector(".measure-hub-actions")?.after(lock); }
    lock.innerHTML = referralPanelHtml({ compact: true });
    if (cta) cta.textContent = "Unlock the IQ test";
  } else if (lock) {
    lock.remove();
  }

  renderMeasureReports(total);
}

// The side list stays short so the whole page is one card. Past this many, it
// collapses behind a "See all" toggle that opens a scrollable full list.
const MEASURE_REPORTS_VISIBLE = 5;

// Reports already earned. Picking one points the dashboard above at it.
function renderMeasureReports(total) {
  renderRailHistory();
  const sessions = loadCatSessions();
  const reports = document.querySelector("#measure-hub-reports");
  const list = document.querySelector("#measure-history");
  const more = document.querySelector("#measure-reports-more");
  if (reports) reports.hidden = sessions.length === 0;
  if (!list) return;

  const overflowing = sessions.length > MEASURE_REPORTS_VISIBLE;
  const expanded = overflowing && measureReportsExpanded;
  const shown = expanded ? sessions : sessions.slice(0, MEASURE_REPORTS_VISIBLE);
  list.classList.toggle("is-scroll", expanded);

  const unlocked = measurementReportUnlocked();
  list.innerHTML = shown.map((session, index) => {
    const when = new Date(session.completedAt);
    const battery = batteryById(session.battery);
    const taken = Object.keys(session.subtests ?? {}).length || battery.subtests.length;
    return `
      <button class="measure-report${index === measurementSessionIndex ? " is-active" : ""}"
              data-measure-session="${index}" type="button">
        <span class="measure-report-score">${lockedValue(session.score, unlocked)}</span>
        <span class="measure-report-meta">
          <em>${when.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}</em>
          ${taken} of ${battery.subtests.length} subtests
        </span>
      </button>`;
  }).join("");
  list.querySelectorAll("[data-measure-session]").forEach((button) => {
    button.addEventListener("click", () => {
      selectMeasurementSession(Number(button.dataset.measureSession));
      renderMeasurePicker();
      document.querySelector("#measure-dashboard")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });

  if (more) {
    more.hidden = !overflowing;
    if (overflowing) {
      more.textContent = expanded ? "Show fewer" : `See all ${sessions.length}`;
      more.onclick = () => { measureReportsExpanded = !measureReportsExpanded; renderMeasureReports(total); };
    }
  }
}

document.querySelector("#measure-continue")?.addEventListener("click", (event) => {
  // Both "Start the test" and "Start a new test" go to the picker screen, where
  // you choose which subtest to sit, in whatever order you like.
  if (!requireAuth("Sign in to take the IQ test.")) return;
  if (!iqTestAvailable()) return;
  if (!iqTestUnlocked()) { openReferralDialog(); return; }
  measureSubtestsOpen = true;
  // A fresh sitting (or one not yet begun) is pinned to the chosen test first.
  if (event.currentTarget.dataset.action === "new-test" || !measureAttemptStarted()) { startNewMeasureAttempt(measureBatteryChoice); return; }
  openMeasureSubtests();
});

// Reveal the subtest picker screen (the card steps aside for it).
function openMeasureSubtests() {
  measureSubtestsOpen = true;
  renderMeasurePicker();
  document.querySelector("#cat-intro")?.scrollIntoView({ behavior: "smooth", block: "start" });
}

// Back from the picker to the overview card.
function closeMeasureSubtests() {
  measureSubtestsOpen = false;
  renderMeasurePicker();
  document.querySelector("#cat-intro")?.scrollIntoView({ behavior: "smooth", block: "start" });
}

// Leave the report area and return to the IQ test card.
function closeMeasureReport() {
  measurementReportOpen = false;
  renderMeasurePicker();
  document.querySelector("#cat-intro")?.scrollIntoView({ behavior: "smooth", block: "start" });
}

document.querySelector("#measure-subtests-back")?.addEventListener("click", closeMeasureSubtests);

// "Get results": only live once every subtest is done. Computes the sitting and
// opens the report dashboard (blurred + unlockable), not the checkout.
document.querySelector("#measure-results")?.addEventListener("click", () => {
  const attempt = loadMeasureAttempt();
  if (measureCompletedCount(attempt) < attemptSubtests(attempt).length) return;
  finishMeasurement(attempt, { destination: "dashboard" });
});

// TODO(dev): temporary. Fills every not-yet-taken subtest with a plausible dummy
// result so the results/checkout flow can be reached without sitting the test.
// Remove this handler and #measure-dev-complete before release.
document.querySelector("#measure-dev-complete")?.addEventListener("click", () => {
  const attempt = loadMeasureAttempt();
  if (!attempt.startedAt) attempt.startedAt = Date.now();
  const thetas = [1.5, 1.2, 0.9, 0.6, 0.4, 0.2, 1.1, 0.8, 0.5];
  attemptSubtests(attempt).forEach((subtest, i) => {
    if (attempt.subtests[subtest.id]) return; // keep anything real
    const theta = thetas[i % thetas.length];
    const answered = subtest.questions ?? 10;
    attempt.subtests[subtest.id] = {
      subtestId: subtest.id,
      index: subtest.index,
      completedAt: new Date().toISOString(),
      theta,
      se: 0.3,
      score: thetaToIndexScore(theta),
      ci: indexConfidenceInterval(theta, 0.3),
      answered,
      count: answered,
      itemIds: [],
      provisional: true,
      partial: false
    };
  });
  saveMeasureAttempt(attempt);
  measureSubtestsOpen = false; // land on the card, where "Get results" is now live
  renderMeasurePicker();
  showCatSection("intro");
});

// The pre-subtest brief, now a modal so the page can stay a single card. Shows
// what the sitting involves, then hands off to startSubtest on "Begin".
function openMeasureStartDialog(subtestId) {
  const subtest = subtestById(subtestId);
  const dialog = document.querySelector("#measure-start-dialog");
  if (!subtest || !dialog) return;
  const meta = MEASUREMENT_INDICES[subtest.index];

  const eyebrow = dialog.querySelector("#measure-start-eyebrow");
  if (eyebrow) {
    eyebrow.style.setProperty("--index-accent", indexAccent(subtest.index));
    eyebrow.querySelector("span").textContent = meta.name;
  }
  const titleNode = dialog.querySelector("#measure-start-title");
  if (titleNode) titleNode.textContent = subtest.name;
  const facts = dialog.querySelector("#measure-start-facts");
  if (facts) {
    facts.innerHTML = `
      <div><dt>Questions</dt><dd>${subtest.engine === "span" ? "Adaptive" : subtest.questions}</dd></div>
      <div><dt>Timing</dt><dd>${subtest.engine ? (subtest.engine === "speed" ? "Speeded" : "Untimed") : `${subtest.secondsPerQuestion}s each`}</dd></div>
      <div><dt>Length</dt><dd>~${subtestMinutes(subtest)} min</dd></div>`;
  }
  // A subtest already sat in this attempt can't be retaken — the brief says so
  // and drops the Begin button instead of pretending to start it.
  const alreadyDone = Boolean(loadMeasureAttempt().subtests[subtest.id]);
  const body = dialog.querySelector("#measure-start-body");
  if (body) body.textContent = alreadyDone
    ? "You've already completed this subtest in the current attempt. Start a new test to sit it again."
    : subtest.summary;
  const terms = dialog.querySelector(".measure-terms");
  const aids = dialog.querySelector(".measure-aids");
  if (terms) terms.hidden = alreadyDone;
  if (aids) aids.hidden = alreadyDone;

  const go = dialog.querySelector("#measure-start-go");
  if (go) {
    go.hidden = alreadyDone;
    go.onclick = () => { dialog.close(); startSubtest(subtest.id); };
  }
  const cancel = dialog.querySelector("#measure-start-cancel");
  if (cancel) cancel.textContent = alreadyDone ? "Close" : "Not yet";

  if (typeof dialog.showModal === "function" && !dialog.open) dialog.showModal();
}

document.querySelector("#measure-start-cancel")?.addEventListener("click", () => {
  document.querySelector("#measure-start-dialog")?.close();
});

// Starting over throws away answered subtests, so it asks first.
document.querySelector("#measure-restart")?.addEventListener("click", () => {
  document.querySelector("#measure-restart-dialog")?.showModal();
});
document.querySelector("#measure-restart-cancel")?.addEventListener("click", () => {
  document.querySelector("#measure-restart-dialog")?.close();
});
document.querySelector("#measure-restart-confirm")?.addEventListener("click", () => {
  document.querySelector("#measure-restart-dialog")?.close();
  clearMeasureAttempt();
  measureSubtestsOpen = false;
  measureBoardSelection = null;
  renderMeasurePicker();
  document.querySelector("#measure-hub")?.scrollIntoView({ behavior: "smooth", block: "start" });
});

function renderSubtestDetail(subtestId) {
  const panel = document.querySelector("#measure-detail");
  const subtest = subtestById(subtestId);
  if (!panel || !subtest) return;
  const attempt = loadMeasureAttempt();
  const result = attempt.subtests[subtest.id];
  const meta = MEASUREMENT_INDICES[subtest.index];
  const unlocked = measurementReportUnlocked();

  document.querySelectorAll("[data-subtest]").forEach((button) => {
    button.classList.toggle("is-selected", button.dataset.subtest === subtest.id);
  });

  const length = subtest.engine === "span"
    ? "Adaptive length — it grows until you miss twice."
    : `This subtest contains ${subtest.questions} questions.`;
  const cardHtml = `
    <div class="measure-detail-card" style="--index-accent:${indexAccent(subtest.index)}">
      <span class="measure-detail-eyebrow"><i aria-hidden="true"></i>${escapeHtml(meta.name)}</span>
      <h3 class="measure-detail-title">${escapeHtml(subtest.name)}</h3>
      <dl class="measure-facts">
        <div><dt>Questions</dt><dd>${subtest.engine === "span" ? "Adaptive" : subtest.questions}</dd></div>
        <div><dt>Timing</dt><dd>${subtest.engine ? (subtest.engine === "speed" ? "Speeded" : "Untimed") : `${subtest.secondsPerQuestion}s each`}</dd></div>
        <div><dt>Length</dt><dd>~${subtestMinutes(subtest)} min</dd></div>
      </dl>
      <p class="measure-detail-body">${escapeHtml(subtest.summary)}</p>
      <p class="measure-detail-body">${escapeHtml(subtest.instructions)}</p>
      ${subtest.engine === "span" ? `<p class="measure-detail-body">${escapeHtml(length)}</p>` : ""}
      <p class="measure-terms"><strong>One sitting.</strong> You can stop early and whatever you've answered will be scored — but you can't pause it, come back to it, or take it again in this attempt.</p>
      <p class="measure-aids">No external aids — no calculator, notes, search or AI.</p>
      ${result
        ? `<div class="measure-detail-done">
             <span class="measure-detail-done-tick" aria-hidden="true">${result.partial || result.abandoned ? "◑" : "✓"}</span>
             <span>${result.partial || result.abandoned
               ? `Stopped early — scored on ${result.answered ?? 0} answer${(result.answered ?? 0) === 1 ? "" : "s"}`
               : "Completed"}${unlocked && Number.isFinite(result.score) ? ` · ${meta.short} ${result.score}` : ""}</span>
           </div>`
        : `<button class="measure-start" data-start-subtest="${escapeHtml(subtest.id)}" type="button">${cogniUiMode === "pro" ? "Start this subtest" : 'Start <span aria-hidden="true">→</span>'}</button>`}
    </div>`;

  if (cogniUiMode !== "pro") {
    panel.innerHTML = cardHtml;
    panel.querySelector("[data-start-subtest]")?.addEventListener("click", () => startSubtest(subtest.id));
    return;
  }
  // Web: the panel is the right column of the board. Progress on top, the
  // explanation and Start in the middle, End test underneath. Once every
  // subtest is done, Get results takes the primary spot.
  panel.hidden = false;
  const done = measureCompletedCount(attempt);
  const total = attemptSubtests(attempt).length;
  const allDone = total > 0 && done >= total;
  const radius = 20;
  const circumference = 2 * Math.PI * radius;
  panel.innerHTML = `
    <div class="measure-board-progress${allDone ? " is-done" : ""}">
      <div class="measure-board-progress-text">
        <span>Total progress</span>
        <strong>${done} / ${total} subtests</strong>
      </div>
      <svg class="measure-board-ring" viewBox="0 0 48 48" aria-hidden="true">
        <circle cx="24" cy="24" r="${radius}"/>
        <circle cx="24" cy="24" r="${radius}" style="stroke-dasharray:${circumference.toFixed(2)};stroke-dashoffset:${(circumference * (1 - (total ? done / total : 0))).toFixed(2)}"/>
        <text x="24" y="24">${Math.round(total ? done / total * 100 : 0)}%</text>
      </svg>
    </div>
    ${allDone ? `<button class="measure-board-results" data-board-results type="button">Get results</button>` : ""}
    ${cardHtml}
    ${(testerMode() || iqOwner) || !allDone ? `<div class="measure-board-more">
      ${testerMode() || iqOwner ? `<button class="measure-board-browse" data-board-browse type="button">Browse the questions</button>` : ""}
      ${allDone ? "" : `<button class="measure-board-end" data-board-end type="button">End test</button>`}
    </div>` : ""}`;
  panel.querySelector("[data-start-subtest]")?.addEventListener("click", () => startSubtest(subtest.id));
  panel.querySelector("[data-board-browse]")?.addEventListener("click", () => openQuestionBrowser(subtest.id));
  panel.querySelector("[data-board-results]")?.addEventListener("click", () => {
    const current = loadMeasureAttempt();
    if (measureCompletedCount(current) < attemptSubtests(current).length) return;
    finishMeasurement(current, { destination: "dashboard" });
  });
  panel.querySelector("[data-board-end]")?.addEventListener("click", () => {
    const dialog = document.querySelector("#measure-restart-dialog");
    if (!dialog) return;
    const finished = measureCompletedCount(loadMeasureAttempt());
    const title = dialog.querySelector("h2");
    if (title) title.textContent = "End this test?";
    const copy = dialog.querySelector("#measure-restart-copy");
    if (copy) copy.textContent = finished === 0
      ? "Nothing has been answered yet, so nothing is lost. You can start again whenever you like."
      : `The ${finished} subtest${finished === 1 ? "" : "s"} you finished in this attempt ${finished === 1 ? "is" : "are"} discarded. Reports you already earned are kept.`;
    const confirm = dialog.querySelector("#measure-restart-confirm");
    if (confirm) confirm.textContent = "End test";
    dialog.showModal();
  });
}

// Building the fixed-length item run for a subtest: drawn from that subtest's
// kinds only, avoiding what the previous attempt served.
function subtestItemPool(subtest) {
  return catItemBank.filter((item) => subtest.kinds?.includes(item.kind));
}

function startSubtest(subtestId) {
  if (!requireAuth("Sign in to take the IQ test.")) return;
  if (!iqTestAvailable()) return;
  if (!iqTestUnlocked()) { openReferralDialog(); return; }
  const subtest = subtestById(subtestId);
  if (!subtest) return;
  const attempt = loadMeasureAttempt();
  // The subtest has to belong to the test being sat — a Mini can't borrow a
  // full-length section, nor the other way round.
  if (!attemptSubtests(attempt).some((entry) => entry.id === subtest.id)) return;
  // One go, once. A completed subtest is closed for this attempt.
  if (attempt.subtests[subtest.id]) return;
  // The first time a test is started: a short about-you survey (age, gender,
  // education, then optional screen time, games and ranks, interests), once.
  if (cogniUiMode === "pro" && !profileSurveyDone()) { runProfileSurvey(() => startSubtest(subtestId)); return; }
  // Starting a subtest starts the attempt: pin which test this is before the
  // first answer, so a reload mid-sitting still knows.
  if (!measureAttemptStarted()) saveMeasureAttempt(attempt);

  clearCatSubtestTimers();
  catActive = {
    subtestId: subtest.id,
    startedAt: Date.now(),
    responses: [],
    currentItemId: null,
    seed: Math.random().toString(36).slice(2, 10),
    avoidIds: [...catRecentlyServedIds()]
  };

  if (subtest.engine === "span") { saveCatActive(); showCatSection("run"); catSpanIntro(); return; }
  if (subtest.engine === "speed") { saveCatActive(); showCatSection("run"); startCatSpeedSubtest(); return; }

  pickNextCatItem();
  showCatSection("run");
  renderCatQuestion();
}

// Stopping early is allowed and final. The confirm exists because it cannot be
// undone, not to talk anyone out of it.
function requestQuitSubtest() {
  if (!catActive?.subtestId) return;
  const dialog = document.querySelector("#measure-quit-dialog");
  if (dialog && typeof dialog.showModal === "function" && !dialog.open) { dialog.showModal(); return; }
  finishSubtest({ abandoned: true });
}

function confirmQuitSubtest() {
  document.querySelector("#measure-quit-dialog")?.close();
  finishSubtest({ abandoned: true });
}

function activeSubtest() {
  return subtestById(catActive?.subtestId);
}

// A finished subtest writes its own index contribution, then hands back to the
// picker — or, when it was the last one, to the composite.
// Ends the running subtest and banks whatever was answered. Called both when a
// subtest runs to its natural end and when the taker stops early — stopping is
// allowed, continuing afterwards is not, so either way this is the last word.
//
// Scoring an empty run would be worse than scoring nothing: eapEstimate with no
// responses returns the N(0,1) prior, i.e. exactly 100, so quitting instantly
// would look like a perfectly average performance. A subtest with no data
// therefore records no theta and drops out of its index.
function finishSubtest({ abandoned = false } = {}) {
  const subtest = activeSubtest();
  if (!subtest || !catActive) return;
  stopCatTimer();
  clearCatSubtestTimers();

  const attempt = loadMeasureAttempt();
  const result = {
    subtestId: subtest.id,
    index: subtest.index,
    completedAt: new Date().toISOString(),
    abandoned,
    provisional: true
  };

  if (subtest.engine === "span") {
    const span = catActive.span ?? {};
    const bests = span.bests ?? {};
    // Backward and sequencing are harder than forward at the same length, so
    // they are compared against a lower reference by adding one before scoring.
    const wm = scoreWorkingMemoryIndex({
      digit: bests.forward,
      spatial: [bests.backward, bests.sequencing]
        .filter(Number.isFinite)
        .reduce((sum, value, _i, arr) => sum + (value + 1) / arr.length, 0) || undefined
    });
    Object.assign(result, {
      theta: wm ? wm.theta : undefined,
      score: wm ? wm.score : null,
      answered: Object.values(bests).filter(Number.isFinite).length,
      detail: {
        forward: bests.forward ?? null,
        backward: bests.backward ?? null,
        sequencing: bests.sequencing ?? null
      }
    });
  } else if (subtest.engine === "speed") {
    const speed = catActive.speed ?? {};
    const windowMs = speed.startedAt ? Date.now() - speed.startedAt : undefined;
    const ps = scoreProcessingSpeedIndex({
      correct: speed.correct ?? 0,
      incorrect: speed.incorrect ?? 0,
      windowMs
    });
    Object.assign(result, {
      theta: ps ? ps.theta : undefined,
      score: ps ? ps.score : null,
      answered: speed.index ?? 0,
      detail: ps
        ? { correct: speed.correct, incorrect: speed.incorrect, net: ps.corrected, accuracy: Math.round(ps.accuracy * 100) }
        : null
    });
  } else if (catActive.responses.length) {
    const estimate = eapEstimate(catResponsesWithItems());
    Object.assign(result, {
      theta: estimate.theta,
      se: estimate.se,
      score: thetaToIndexScore(estimate.theta),
      ci: indexConfidenceInterval(estimate.theta, estimate.se),
      answered: catActive.responses.length,
      count: catActive.responses.length,
      itemIds: catActive.responses.map((response) => response.itemId),
      responses: catActive.responses.map(({ itemId, answerIndex, correct, ms }) => ({ itemId, answerIndex, correct, ms }))
    });
  } else {
    Object.assign(result, { theta: undefined, score: null, answered: 0, count: 0, itemIds: [] });
  }
  // Fewer answers than the subtest asks for is not an error, but the report
  // should be able to say so rather than presenting it as a full sitting.
  result.partial = Boolean(subtest.questions) && (result.answered ?? 0) < subtest.questions;

  attempt.subtests[subtest.id] = result;
  saveMeasureAttempt(attempt);
  catActive = null;
  saveCatActive();

  // Completing the last subtest scores the sitting and opens the report at
  // once — nothing to click. Otherwise stay in the picker to sit the next one.
  if (measureCompletedCount(attempt) >= attemptSubtests(attempt).length) {
    measureSubtestsOpen = false;
    finishMeasurement(attempt, { destination: "dashboard" });
    return;
  }
  renderMeasurePicker(subtest.id);
  showCatSection("intro");
}

// Below this the bank is too thin to keep measuring well, so exposure control
// yields to accuracy and previously-seen items come back into play.
const CAT_MIN_FRESH_POOL = 60;

// Items served by the most recent completed test. Selection is deterministic
// given ability, so without this a retake walks almost exactly the same path.
function catRecentlyServedIds() {
  const [previous] = loadCatSessions();
  if (!previous?.responses) return new Set();
  return new Set(previous.responses.map((response) => response.itemId));
}

function pickNextCatItem() {
  const { theta } = catActive.responses.length ? eapEstimate(catResponsesWithItems()) : { theta: 0 };
  const administered = new Set(catActive.responses.map((response) => response.itemId));
  // Only this subtest's own item kinds are eligible — a subtest measures one thing.
  const subtest = activeSubtest();
  const scope = subtest?.kinds ? subtestItemPool(subtest) : catItemBank;
  const unadministered = scope.filter((item) => !administered.has(item.id));
  // Prefer items the last test didn't use, but only while that leaves enough
  // bank to still measure against — precision wins over novelty at the margin.
  const fresh = unadministered.filter((item) => !catActive.avoidIds?.includes(item.id));
  const banked = fresh.length >= CAT_MIN_FRESH_POOL ? fresh : unadministered;
  // The IQ test draws only on the curated bank: every item is hand-built with
  // a deliberate place on the difficulty ladder. The procedural generator
  // (catGenerator.js) serves battles, where novelty matters more than a
  // curated ladder and the same puzzle must never come round twice.
  const pool = banked;
  // A subtest that mixes kinds samples them evenly: the next item comes from
  // whichever of its kinds has been served least so far, as long as that still
  // leaves something to choose between. Otherwise a strongly informative kind
  // (the generated visual formats) would crowd the others out of a short run.
  let available = pool;
  if ((subtest?.kinds?.length ?? 0) > 1) {
    const served = {};
    for (const response of catActive.responses) {
      const kind = catItem(response.itemId)?.kind;
      if (kind) served[kind] = (served[kind] ?? 0) + 1;
    }
    const fewest = Math.min(...subtest.kinds.map((kind) => served[kind] ?? 0));
    const wanted = new Set(subtest.kinds.filter((kind) => (served[kind] ?? 0) === fewest));
    const balanced = pool.filter((item) => wanted.has(item.kind));
    if (balanced.length >= 3) available = balanced;
  }
  // Randomesque exposure control: pick among the most informative items rather
  // than always the single best, so two people of the same ability — or one
  // person retaking — don't walk the same path through the bank.
  const item = selectNextItem(theta, available, { topCandidates: 5 });
  catActive.currentItemId = item?.id ?? null;
  // Option order is decided per presentation, never by the bank. The bank's
  // stored positions follow a fixed cycle (rotateAnswer shifts by item index),
  // which would otherwise be both learnable and identical on every retake.
  catActive.currentOrder = item ? shuffleIndices(item.options.length) : null;
  saveCatActive();
}

// Display order → bank order. Falls back to identity so a session saved before
// this existed, or any malformed order, still resolves correctly.
function catOptionOrder(item) {
  const order = catActive?.currentOrder;
  const valid = Array.isArray(order)
    && order.length === item.options.length
    && new Set(order).size === item.options.length
    && order.every((index) => Number.isInteger(index) && index >= 0 && index < item.options.length);
  return valid ? order : item.options.map((_, index) => index);
}

function renderCatQuestion() {
  const item = catItem(catActive?.currentItemId);
  if (!item) {
    finishSubtest();
    return;
  }
  const subtest = activeSubtest();
  const total = subtest?.questions;
  elements.catProgress.textContent = total
    ? `Question ${catActive.responses.length + 1} of ${total}`
    : `Question ${catActive.responses.length + 1}`;
  elements.catDomainLabel.textContent = subtest?.name ?? CAT_DOMAIN_LABELS[item.domain];
  elements.catPrompt.textContent = item.prompt;
  // A lone word is a vocabulary item. The brief said what to do with it, but
  // the question itself has to say it too.
  const loneWord = item.domain === "verbal" && /^[A-Za-z][A-Za-z-]*$/.test(String(item.prompt ?? "").trim());
  elements.catStage.innerHTML = item.matrix
    ? catMatrixSvg(item.matrix)
    : item.figure
      ? `<div class="cat-figure-target">${catCellSvg(item.figure.target)}</div>`
      : item.weights
        ? catWeightsSvg(item.weights)
        : loneWord
          ? `<p class="cat-instruction">Which option is closest in meaning?</p>`
          : "";
  const order = catOptionOrder(item);
  if (item.weights) {
    elements.catOptions.className = "cat-options cat-options-matrix";
    elements.catOptions.innerHTML = order.map((source, index) => `
      <button type="button" data-cat-answer="${index}" aria-label="Option ${index + 1}">${catCellSvg(item.weights.optionCells[source])}</button>
    `).join("");
  } else if (item.figure) {
    // Mental rotation: the target sits on the stage, the candidates below it.
    elements.catOptions.className = "cat-options cat-options-matrix";
    elements.catOptions.innerHTML = order.map((source, index) => `
      <button type="button" data-cat-answer="${index}" aria-label="Option ${index + 1}">${catCellSvg(item.figure.optionCells[source])}</button>
    `).join("");
  } else if (item.matrix) {
    elements.catOptions.className = "cat-options cat-options-matrix";
    elements.catOptions.innerHTML = order.map((source, index) => `
      <button type="button" data-cat-answer="${index}" aria-label="Option ${index + 1}">${catCellSvg(item.matrix.optionCells[source])}</button>
    `).join("");
  } else {
    elements.catOptions.className = "cat-options";
    elements.catOptions.innerHTML = order.map((source, index) => `
      <button type="button" data-cat-answer="${index}">${escapeHtml(item.options[source])}</button>
    `).join("");
  }
  startCatTimer(item);
}

function startCatTimer(item) {
  stopCatTimer();
  // Mixed-kind subtests (the Mini's) carry their own limit; the rest inherit
  // the bank domain's.
  const limit = activeSubtest()?.timeLimitMs ?? CAT_DOMAIN_TIME_LIMITS_MS[item.domain] ?? 60000;
  catItemStartedAt = Date.now();
  elements.catTimerBar.style.width = "100%";
  catTimerHandle = window.setInterval(() => {
    const remaining = limit - (Date.now() - catItemStartedAt);
    if (remaining <= 0) {
      answerCatQuestion(null);
      return;
    }
    elements.catTimerBar.style.width = `${Math.max(0, (remaining / limit) * 100)}%`;
  }, 250);
}

function stopCatTimer() {
  if (catTimerHandle) window.clearInterval(catTimerHandle);
  catTimerHandle = null;
}

function answerCatQuestion(answerIndex) {
  stopCatTimer();
  const item = catItem(catActive?.currentItemId);
  if (!item) return;
  // The click reports a display position; translate it back to the bank's own
  // index so scoring and the stored response stay in bank space. null = timeout.
  const chosen = answerIndex === null || answerIndex === undefined
    ? null
    : catOptionOrder(item)[answerIndex] ?? null;
  catActive.responses.push({
    itemId: item.id,
    answerIndex: chosen,
    correct: chosen === item.answerIndex,
    ms: Date.now() - catItemStartedAt,
    at: new Date().toISOString()
  });
  // Fixed length: every taker answers the same number of questions in a subtest,
  // so results are comparable and the section has a knowable end.
  const target = activeSubtest()?.questions ?? CAT_MIN_ITEMS;
  if (catActive.responses.length >= target) { finishSubtest(); return; }
  pickNextCatItem();
  if (!catActive.currentItemId) { finishSubtest(); return; }
  renderCatQuestion();
}

// ---------------------------------------------------------------------------
// Working Memory and Processing Speed subtests.
//
// The adaptive items cover the three reasoning indices. These two indices can't
// be measured with multiple-choice items at all — they need timed performance —
// so they run as short subtests after the item phase, using the same run screen.
// ---------------------------------------------------------------------------

const CAT_SPAN_START = 3;
const CAT_SPAN_MAX = 10;
const CAT_SPAN_LIVES = 2;         // two failures at a length ends the subtest
const CAT_SPEED_WINDOW_MS = 120000;
const CAT_SPEED_SYMBOLS = ["▲", "■", "●", "◆", "★", "✦"];

let catSubtestTimers = [];

function clearCatSubtestTimers() {
  catSubtestTimers.forEach((timer) => window.clearTimeout(timer));
  catSubtestTimers = [];
}

function catSubtestAfter(callback, delayMs) {
  const timer = window.setTimeout(() => {
    catSubtestTimers = catSubtestTimers.filter((item) => item !== timer);
    callback();
  }, delayMs);
  catSubtestTimers.push(timer);
}

function catSubtestChrome({ label, progress, prompt }) {
  stopCatTimer();
  elements.catTimerBar.style.width = "100%";
  elements.catDomainLabel.textContent = label;
  elements.catProgress.textContent = progress;
  elements.catPrompt.textContent = prompt;
  elements.catOptions.className = "cat-options";
  elements.catOptions.innerHTML = "";
}

// --- Digit span (Working Memory) ------------------------------------------
function catSpanIntro() {
  catActive.span = { length: CAT_SPAN_START, best: 0, misses: 0, condition: "forward", bests: {} };
  saveCatActive();
  catSubtestChrome({
    label: "Working memory",
    progress: activeSubtest()?.name ?? "Digit Span",
    prompt: "Remember the digits"
  });
  elements.catStage.innerHTML = `
    <div class="cat-subtest-intro">
      <p>A row of digits appears for a few seconds. When it disappears, type it back in the same order.</p>
      <p class="cat-subtest-note">It gets longer each time you get it right.</p>
    </div>`;
  elements.catOptions.innerHTML = `<button type="button" id="cat-span-begin">Begin</button>`;
  elements.catOptions.querySelector("#cat-span-begin").addEventListener("click", () => catSpanShow());
}

// Digit span runs three conditions, as the Wechsler-style subtest does:
// forward, backward, then sequencing (recall in ascending order). Sequencing
// loads manipulation rather than storage, which is why it earns its place —
// forward span alone is closer to attention than to working memory.
const CAT_SPAN_CONDITIONS = ["forward", "backward", "sequencing"];

function catSpanExpected(state) {
  const digits = state.current ?? [];
  if (state.condition === "backward") return [...digits].reverse();
  if (state.condition === "sequencing") return [...digits].sort((a, b) => a - b);
  return digits;
}

function catSpanLabel(condition) {
  if (condition === "backward") return "Digits — backward";
  if (condition === "sequencing") return "Digits — in order";
  return "Digits — forward";
}

function catSpanPromptText(condition) {
  if (condition === "backward") return "Type them in reverse";
  if (condition === "sequencing") return "Type them from smallest to largest";
  return "Remember the digits";
}

function catSpanShow() {
  const state = catActive.span;
  // Sequencing needs distinct digits, or "ascending order" is ambiguous to score.
  const pool = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
  const digits = state.condition === "sequencing"
    ? miniShuffle([...pool]).slice(0, Math.min(state.length, 10))
    : Array.from({ length: state.length }, () => Math.floor(Math.random() * 10));
  state.current = digits;
  state.entry = "";
  // Persist before showing: without this a refresh mid-span leaves a span state
  // with no digits in it, and the next submit compares against nothing.
  saveCatActive();
  catSubtestChrome({
    label: "Working memory",
    progress: catSpanLabel(state.condition),
    prompt: catSpanPromptText(state.condition)
  });
  elements.catStage.innerHTML = `<div class="cat-span-digits">${digits.join(" ")}</div>`;
  catSubtestAfter(() => catSpanPrompt(), 800 + state.length * 420);
}

function catSpanPrompt() {
  const state = catActive.span;
  elements.catStage.innerHTML = `<div class="cat-span-entry" id="cat-span-entry">–</div>`;
  elements.catOptions.className = "cat-options cat-options-keypad";
  elements.catOptions.innerHTML = `
    ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button type="button" data-k="${n}">${n}</button>`).join("")}
    <button type="button" data-k="del">⌫</button>
    <button type="button" data-k="0">0</button>
    <button type="button" data-k="ok" class="ok">✓</button>`;
  const entryNode = elements.catStage.querySelector("#cat-span-entry");
  elements.catOptions.querySelectorAll("button").forEach((button) => {
    button.addEventListener("click", () => {
      const key = button.dataset.k;
      if (key === "del") state.entry = state.entry.slice(0, -1);
      else if (key === "ok") { catSpanSubmit(); return; }
      else if (state.entry.length < state.current.length) state.entry += key;
      entryNode.textContent = state.entry || "–";
    });
  });
}

function catSpanSubmit() {
  const state = catActive.span;
  const expected = catSpanExpected(state);
  const correct = state.entry === expected.join("");
  if (correct) {
    state.best = Math.max(state.best, state.length);
    state.misses = 0;
    // Reaching the ceiling ends the run. Clamping the length instead would make
    // the exit condition unreachable, leaving a strong performer looping at the
    // longest span until they finally slipped twice.
    if (state.length >= CAT_SPAN_MAX) state.ceiling = true;
    else state.length += 1;
  } else {
    state.misses += 1;
  }
  saveCatActive();

  const done = state.misses >= CAT_SPAN_LIVES || state.ceiling;
  elements.catStage.innerHTML = `<div class="cat-span-verdict ${correct ? "ok" : "wrong"}">${correct ? "Correct" : expected.join(" ")}</div>`;
  elements.catOptions.innerHTML = "";
  if (!done) { catSubtestAfter(() => catSpanShow(), 750); return; }
  // Bank this condition's best and move to the next, if there is one.
  state.bests = state.bests ?? {};
  state.bests[state.condition] = state.best;
  const conditions = activeSubtest()?.spanConditions ?? CAT_SPAN_CONDITIONS;
  const nextCondition = conditions[conditions.indexOf(state.condition) + 1];
  if (nextCondition) {
    state.condition = nextCondition;
    state.best = 0;
    state.length = CAT_SPAN_START;
    state.misses = 0;
    state.ceiling = false;
    saveCatActive();
    catSubtestAfter(() => catSpanShow(), 900);
    return;
  }
  saveCatActive();
  catSubtestAfter(() => finishSubtest(), 750);
}

// --- Symbol match (Processing Speed) --------------------------------------
// The Mini runs the speed subtest for one minute, the full test for two.
function catSpeedWindowMs() {
  return activeSubtest()?.windowMs ?? CAT_SPEED_WINDOW_MS;
}

function startCatSpeedSubtest() {
  clearCatSubtestTimers();
  catActive.speed = { index: 0, correct: 0, incorrect: 0, startedAt: 0, accepting: false };
  saveCatActive();
  catSubtestChrome({
    label: "Processing speed",
    progress: activeSubtest()?.name ?? "Symbol Match",
    prompt: "Same or different?"
  });
  elements.catStage.innerHTML = `
    <div class="cat-subtest-intro">
      <p>Two symbols appear. Say whether they are the same as fast as you can without making mistakes.</p>
      <p class="cat-subtest-note">${catSpeedWindowMs() <= 60000 ? "One minute" : "Two minutes"}. Get through as many as you can.</p>
    </div>`;
  elements.catOptions.innerHTML = `<button type="button" id="cat-speed-begin">Begin</button>`;
  elements.catOptions.querySelector("#cat-speed-begin").addEventListener("click", () => catSpeedTrial());
}

function catSpeedTrial() {
  const state = catActive.speed;
  if (!state.startedAt) state.startedAt = Date.now();
  const elapsed = Date.now() - state.startedAt;
  const windowMs = catSpeedWindowMs();
  if (elapsed >= windowMs) { finishSubtest(); return; }
  const same = Math.random() < 0.5;
  const left = CAT_SPEED_SYMBOLS[Math.floor(Math.random() * CAT_SPEED_SYMBOLS.length)];
  const others = CAT_SPEED_SYMBOLS.filter((symbol) => symbol !== left);
  const right = same ? left : others[Math.floor(Math.random() * others.length)];
  state.expected = same;
  const remaining = Math.max(0, windowMs - elapsed);
  catSubtestChrome({
    label: "Processing speed",
    progress: `${Math.ceil(remaining / 1000)}s left · ${state.correct} correct`,
    prompt: "Same or different?"
  });
  elements.catTimerBar.style.width = `${(remaining / windowMs) * 100}%`;
  elements.catStage.innerHTML = `<div class="cat-speed-pair"><span>${left}</span><span>${right}</span></div>`;
  elements.catOptions.innerHTML = `
    <button type="button" data-same="1">Same</button>
    <button type="button" data-same="0">Different</button>`;
  elements.catOptions.querySelectorAll("button").forEach((button) => {
    button.addEventListener("click", () => catSpeedAnswer(button.dataset.same === "1"));
  });
  state.accepting = true;
}

function catSpeedAnswer(saidSame) {
  const state = catActive.speed;
  if (!state.accepting) return;
  state.accepting = false;
  const correct = saidSame === state.expected;
  if (correct) state.correct += 1; else state.incorrect += 1;
  state.index += 1;
  saveCatActive();
  catSubtestAfter(() => catSpeedTrial(), 140);
}




// Every subtest is in: fold them into six indices and a composite.
// The lifestyle questions are a part of the board, taken whenever the person
// likes (owner, 2026-12-17: "choose which one to answer first"). Answering them
// marks the attempt, which also starts it.
function openLifestylePart() {
  if (!requireAuth("Sign in to take the measurement.")) return;
  // About you comes before whichever part is picked first.
  if (!profileSurveyDone()) { runProfileSurvey(openLifestylePart); return; }
  runLifestyleSurvey(() => {
    const attempt = loadMeasureAttempt();
    attempt.lifestyleAt = loadSurvey()?.lifestyleAt ?? new Date().toISOString();
    saveMeasureAttempt(attempt);
    renderMeasurePicker();
  }, { force: true });
}

function finishMeasurement(attempt, options = {}) {
  // Every subtest done but the lifestyle part skipped: ask it now, once, so the
  // sitting still records its habits. Answers from earlier today count.
  if (cogniUiMode === "pro" && !attempt.lifestyleAt && !options.lifestyleAsked) {
    runLifestyleSurvey(() => {
      const current = loadMeasureAttempt();
      current.lifestyleAt = loadSurvey()?.lifestyleAt ?? new Date().toISOString();
      saveMeasureAttempt(current);
      finishMeasurement(current, { ...options, lifestyleAsked: true });
    });
    return;
  }
  const { destination = "result" } = options;
  const indices = {};
  const thetas = {};
  const errors = [];

  for (const key of MEASUREMENT_INDEX_ORDER) {
    // An index can be fed by more than one subtest (Verbal has two, Fluid has
    // two), so average their thetas rather than letting the last one win.
    const parts = subtestsForIndex(key, attempt.battery)
      .map((subtest) => attempt.subtests[subtest.id])
      .filter((result) => result && Number.isFinite(result.theta));
    if (!parts.length) { indices[key] = null; continue; }
    const theta = parts.reduce((sum, part) => sum + part.theta, 0) / parts.length;
    const se = compositeStandardError(parts.map((part) => part.se).filter(Number.isFinite));
    thetas[key] = theta;
    if (Number.isFinite(se)) errors.push(se);
    const score = thetaToIndexScore(theta);
    indices[key] = {
      score,
      percentile: scoreToPercentile(score),
      ci: Number.isFinite(se) ? indexConfidenceInterval(theta, se) : null,
      se: Number.isFinite(se) ? Math.round(se * 1000) / 1000 : null,
      reliability: reliabilityFromStandardError(se) ?? INDEX_REFERENCE_RELIABILITY[key],
      count: parts.reduce((sum, part) => sum + (part.count ?? 0), 0) || undefined,
      detail: parts.find((part) => part.detail)?.detail,
      subtests: parts.map((part) => part.subtestId),
      // A score built from a stopped-early sitting is still a score, but the
      // report should not present it as a full one.
      partial: parts.some((part) => part.partial || part.abandoned),
      provisional: true
    };
  }

  // FSIQ (and GAI / CPI when their indices are all present) the Compositator
  // way: g-weighted, with the composite's own g-loading, reliability, SEM and a
  // true-score 95% interval. See scoreWeightedComposite.
  const composites = scoreComposites(indices);
  const fsiq = composites.fsiq;
  const compositeSe = compositeStandardError(errors) ?? 0.3;
  const score = fsiq ? fsiq.score : 100;
  const compositeTheta = fsiq ? fsiq.theta : 0;
  // Every answer, with its timing: the record a later calibration pass needs.
  const responses = Object.values(attempt.subtests)
    .flatMap((result) => result.responses?.length
      ? result.responses.map((response) => ({ subtestId: result.subtestId, ...response }))
      : (result.itemIds ?? []).map((itemId) => ({ subtestId: result.subtestId, itemId })));

  const sessionRecord = {
    id: `cat-${Date.now()}`,
    battery: attemptBattery(attempt).id,
    completedAt: new Date().toISOString(),
    durationMs: Date.now() - (attempt.startedAt ?? Date.now()),
    theta: Math.round(compositeTheta * 1000) / 1000,
    se: Math.round(compositeSe * 1000) / 1000,
    score,
    percentile: scoreToPercentile(score),
    descriptor: scoreDescriptor(score),
    ci: fsiq ? fsiq.ci : indexConfidenceInterval(compositeTheta, compositeSe),
    composites,
    method: "g-weighted composite; r_ij = g_i·g_j; true-score 95% CI",
    indices,
    // The archetype is derived once and stored, so past sittings can show their
    // word without recomputing (nullable when too little was measured).
    archetypeKey: archetypeForIndices(indices),
    subtests: attempt.subtests,
    provisional: true,
    // The habits answered at the start of this measurement (null before 2026-12-17).
    lifestyle: lifestyleSnapshot(),
    responses
  };

  const sessions = loadCatSessions();
  sessions.unshift(sessionRecord);
  saveCatSessions(sessions.slice(0, 50));
  clearMeasureAttempt();
  notifyIqSitting(sessionRecord);
  syncCountryScore().catch(() => {});
  syncUntakenIqTestNudge();
  syncPublicStatus().catch(() => {});
  catActive = null;
  saveCatActive();

  // "Get results" opens the report dashboard for the new sitting (locked +
  // blurred until unlocked); the default path is the animated score reveal.
  if (destination === "dashboard") {
    const openReport = () => {
      measurementReportOpen = true;
      measurementSessionIndex = 0;
      measureSubtestsOpen = false;
      renderMeasurePicker();
      showCatSection("intro");
      document.querySelector("#measure-dashboard")?.scrollIntoView({ behavior: "smooth", block: "start" });
    };
    // Web: the first thing after the test is what to improve on. The plan is
    // rebuilt from the answers, then the report opens.
    if (false && cogniUiMode === "pro" && !planSurveyDone()) { // the plan is parked; no survey after the test
      measureSubtestsOpen = false;
      renderMeasurePicker();
      showCatSection("intro");
      runPlanSurvey(openReport);
      return;
    }
    openReport();
    return;
  }
  renderCatResult(sessionRecord);
  runCatComputing(sessionRecord, () => showCatSection("result"));
}

// The reveal between the last answer and the score: each domain's bar fills and
// its subscore counts up in turn, then the composite number takes the stage.
// Values match exactly what renderCatResult will show, so nothing is revealed
// here that the result screen would withhold.
const CAT_COMPUTING_STEP_MS = 620;
let catComputingTimers = [];

function runCatComputing(sessionRecord, onDone) {
  const list = document.querySelector("#cat-computing-list");
  const status = document.querySelector("#cat-computing-status");
  if (!list) { onDone(); return; }

  // The reveal walks the five indices. Scores only count up if the report is
  // unlocked — otherwise the bars fill but the numbers stay withheld, matching
  // exactly what the result screen will show.
  const unlocked = measurementReportUnlocked();
  const domains = MEASUREMENT_INDEX_ORDER
    .map((key) => ({ key, label: MEASUREMENT_INDICES[key].name, entry: sessionRecord.indices?.[key] }))
    .filter((d) => d.entry);
  if (!domains.length) { onDone(); return; }

  list.innerHTML = domains.map((d) => `
    <li class="cat-computing-row" data-domain="${escapeHtml(d.key)}">
      <span class="cat-computing-label">${escapeHtml(d.label)}</span>
      <span class="cat-computing-track"><i></i></span>
      <span class="cat-computing-score">${unlocked ? "" : "—"}</span>
      <span class="cat-computing-tick" aria-hidden="true">✓</span>
    </li>`).join("");
  if (status) status.textContent = "Analysing responses…";
  showCatSection("computing");

  const rows = [...list.querySelectorAll(".cat-computing-row")];
  const timers = [];
  rows.forEach((row, index) => {
    timers.push(window.setTimeout(() => {
      row.classList.add("is-active");
      const fill = row.querySelector("i");
      // Bar length reads as confidence in that domain: more items, fuller bar.
      const items = domains[index].entry.count ?? 6;
      if (fill) fill.style.width = `${Math.max(35, Math.min(100, items * 12))}%`;
      if (unlocked) countUpTo(row.querySelector(".cat-computing-score"), domains[index].entry.score, 460);
      timers.push(window.setTimeout(() => row.classList.add("is-done"), 460));
    }, index * CAT_COMPUTING_STEP_MS));
  });

  timers.push(window.setTimeout(() => {
    if (status) status.textContent = "Building your profile…";
  }, rows.length * CAT_COMPUTING_STEP_MS));

  timers.push(window.setTimeout(() => {
    // Guarantee every row is ticked before we leave: under timer throttling the
    // last row's own callback can lose the race with this transition.
    rows.forEach((row) => { row.classList.add("is-active", "is-done"); });
    onDone();
    // The composite number is the payoff, so it counts up once the score screen
    // is actually on stage.
    countUpTo(elements.catScore, sessionRecord.score, 900);
    elements.catResult?.classList.add("cat-score-landing");
    window.setTimeout(() => elements.catResult?.classList.remove("cat-score-landing"), 1200);
  }, rows.length * CAT_COMPUTING_STEP_MS + 520));

  // Leaving the screen early must not fire the rest of the sequence.
  catComputingTimers.forEach((t) => window.clearTimeout(t));
  catComputingTimers = timers;
}


// Ease-out count so the last digits settle rather than snapping.
function countUpTo(node, target, durationMs) {
  if (!node) return;
  const end = Number(target) || 0;
  const start = performance.now();
  node.textContent = "0";
  function tick(now) {
    const t = Math.min(1, (now - start) / durationMs);
    const eased = 1 - Math.pow(1 - t, 3);
    node.textContent = String(Math.round(end * eased));
    if (t < 1) requestAnimationFrame(tick);
    else node.textContent = String(end);
  }
  requestAnimationFrame(tick);
}


// Entitlement tiers. Two paid tiers:
//   basic → all exercises + data (unlocks Profile, Screen Time, Advanced settings)
//   pro   → everything Basic has, plus routines, AI coach and the IQ test
// These stay synchronous (the paywall calls them everywhere) by reading a local
// cache. refreshEntitlement() keeps that cache honest against Supabase, which is
// itself only ever written by the verified Stripe webhook.
const entitlementCacheKey = "cogni.tier.v1";
function currentTier() {
  try {
    const t = localStorage.getItem(entitlementCacheKey);
    // Migrate the old boolean Pro flag if it's still around.
    if (!t && localStorage.getItem("cogni.pro.v1") === "1") return "pro";
    return (t === "basic" || t === "pro") ? t : "free";
  } catch { return "free"; }
}
// Pro-only features: routines, AI coach, IQ test.
// The web build is free: every feature is open to everyone, so both gates
// short-circuit there. Only the native app sells a subscription.
function isProUser() { return cogniUiMode === "pro" || currentTier() === "pro"; }
// Any paid plan: unlocks exercises' advanced settings + data (Profile, Screen Time).
function hasPaidPlan() {
  if (cogniUiMode === "pro") return true;
  const t = currentTier();
  return t === "basic" || t === "pro";
}

// Pull the account's real entitlement and mirror it into the local cache, then
// re-render whatever paywalled surface is on screen. Called after sign-in and
// after returning from Stripe Checkout.
async function refreshEntitlement() {
  if (!supabase || !authUser) return;
  try {
    const { data } = await supabase
      .from("entitlements")
      .select("tier, status")
      .eq("user_id", authUser.id)
      .maybeSingle();
    const active = !!data && ["active", "trialing", "grace_period"].includes(data.status);
    // Treat a legacy "plus" tier as "basic".
    let tier = active ? (data.tier === "plus" ? "basic" : data.tier) : "free";
    if (tier !== "basic" && tier !== "pro") tier = "free";
    try {
      localStorage.setItem(entitlementCacheKey, tier);
      localStorage.removeItem("cogni.pro.v1"); // superseded by the tier key
    } catch { /* private mode */ }
    document.documentElement.classList.toggle("is-free", !hasPaidPlan());
    // Refresh the visible paywalled surface so the unlock (or lock) shows now.
    const shell = elements.appShell;
    if (shell?.classList.contains("profile-open")) renderProfile();
    if (shell?.classList.contains("screentime-open")) renderScreenTime();
    if (shell?.classList.contains("plan-open")) renderPlan();
    if (elements.catResult && !elements.catResult.hidden) {
      const last = loadCatSessions().at(-1);
      if (last) renderCatResult(last);
    }
    return tier;
  } catch { /* keep the cached value if the lookup fails */ }
  return currentTier();
}

// Handle the redirect back from Stripe Checkout (success_url / cancel_url).
function handleCheckoutReturn() {
  if (!bootCheckoutParam) return;
  if (bootCheckoutParam === "success") {
    showToast("Payment received — unlocking your account…");
    // The webhook can land a beat after the redirect, so keep polling for a
    // while. The moment the entitlement flips, reload so every locked surface
    // (report, plan, rail, battles) re-renders unlocked.
    let tries = 0;
    const tick = async () => {
      const tier = await refreshEntitlement();
      if (tier === "basic" || tier === "pro") {
        showToast("Cogni Pro is active.");
        window.setTimeout(() => window.location.replace("/"), 900);
        return;
      }
      if (++tries < 20) window.setTimeout(tick, 1500);
    };
    tick();
  } else if (bootCheckoutParam === "cancelled") {
    showToast("Checkout cancelled — no charge was made.");
  }
}

// A plausible teaser score shown (blurred) to free users — deliberately NOT the real
// score, so a de-blurred screenshot can't leak it.
function buildCatReport(sessionRecord) {
  const score = sessionRecord.score;
  const percentile = sessionRecord.percentile ?? scoreToPercentile(score);
  const band = sessionRecord.descriptor ?? scoreDescriptor(score);
  const entries = MEASUREMENT_INDEX_ORDER
    .map((key) => [key, sessionRecord.indices?.[key]])
    .filter(([, entry]) => entry && Number.isFinite(entry.score));

  let spread = "";
  if (entries.length >= 2) {
    const sorted = [...entries].sort((a, b) => b[1].score - a[1].score);
    const [topKey, top] = sorted[0];
    const [lowKey, low] = sorted[sorted.length - 1];
    const gap = top.score - low.score;
    spread = `
      <li>Strongest index: <strong>${escapeHtml(MEASUREMENT_INDICES[topKey].name)}</strong> (${top.score}, ${top.percentile}th percentile).</li>
      <li>Most room to grow: <strong>${escapeHtml(MEASUREMENT_INDICES[lowKey].name)}</strong> (${low.score}, ${low.percentile}th percentile).</li>
      ${gap >= 23
        ? `<li>Your indices differ by ${gap} points. A spread that wide means the single composite describes you less well than the individual indices do — read them separately.</li>`
        : `<li>Your indices sit within ${gap} points of each other, so the composite is a fair summary of them.</li>`}`;
  }

  const perIndex = entries.map(([key, entry]) => {
    const meta = MEASUREMENT_INDICES[key];
    const detail = entry.detail?.forward !== undefined
      ? ` Digit span ${entry.detail.forward} forward, ${entry.detail.backward} backward.`
      : entry.detail?.medianMs !== undefined
        ? ` Median ${entry.detail.medianMs} ms at ${entry.detail.accuracy}% accuracy.`
        : entry.count ? ` From ${entry.count} adaptive items.` : "";
    const partial = entry.partial ? " Scored on a subtest you stopped early, so this estimate rests on fewer answers than a full sitting." : "";
    return `<li><strong>${escapeHtml(meta.short)} ${entry.score}</strong> — ${escapeHtml(meta.blurb)}${escapeHtml(detail)}${escapeHtml(partial)}</li>`;
  }).join("");

  return `
    <h3 class="cat-report-title">Your full report</h3>
    <ul class="cat-report-list">
      <li>Composite: <strong>${score}</strong> — ${escapeHtml(band)}, higher than about <strong>${percentile}%</strong> of a typical population.</li>
      <li>95% confidence interval ${sessionRecord.ci.low}–${sessionRecord.ci.high}. A retest would usually land somewhere in that band, not exactly on ${score}.</li>
      ${spread}
    </ul>
    <h3 class="cat-report-title">Index by index</h3>
    <ul class="cat-report-list">${perIndex}</ul>
    ${lifestyleReportHtml(sessionRecord)}
    <p class="cat-report-caveat">
      These scores come from provisional item parameters and reference values, not from a
      calibrated norming sample. They are consistent enough to track your own change over
      time, but they are not a clinical or diagnostic assessment.
    </p>`;
}

// The habits behind a sitting, read back plainly. Guidance is quoted only where
// a real consensus exists (sleep: Watson et al. 2015, doi 10.5664/jcsm.4758;
// activity: Bull et al. 2020, doi 10.1136/bjsports-2020-102955); nothing here
// prescribes diets or supplements. A retest lists what changed since the last.
function lifestyleReportHtml(record) {
  const life = record.lifestyle;
  if (!life) return "";
  const label = (key) => (life[key] == null || (Array.isArray(life[key]) && !life[key].length) ? "" : lifestyleLabel(key, life[key]));
  // Labels are written as buttons ("Berries"); in a sentence each item starts
  // lower case, except acronyms ("HIIT or sprints").
  const lower = (text) => text.split(", ").map((part) => (/^[A-Z]{2}/.test(part) ? part : part.charAt(0).toLowerCase() + part.slice(1))).join(", ");
  const items = [];
  if (label("sleepHours")) {
    const extra = [label("sleepLatency") && `fall asleep in ${lower(label("sleepLatency"))}`, label("rested") && `wake up feeling ${lower(label("rested"))}`].filter(Boolean);
    const short = life.sleepHours === "lt6" || life.sleepHours === "6-7";
    items.push(`Sleep: <strong>${escapeHtml(lower(label("sleepHours")))}</strong> a night${extra.length ? `; you ${escapeHtml(extra.join(" and "))}` : ""}.${short ? " Adults are advised at least 7 hours (AASM and Sleep Research Society, 2015)." : ""}`);
  }
  const food = [label("diet"), label("heavyMeals") && `heavy meals ${lower(label("heavyMeals"))}`, label("lastMeal") && `last meal ${lower(label("lastMeal"))} before bed`, label("water") && `${lower(label("water"))} of water a day`].filter(Boolean);
  if (food.length) items.push(`Food: ${escapeHtml(food.join(", "))}.${label("brainFoods") && life.brainFoods?.[0] !== "none" ? ` Most weeks: ${escapeHtml(lower(label("brainFoods")))}.` : ""}`);
  if (label("exerciseFreq")) {
    const low = life.exerciseFreq === "rarely" || life.exerciseFreq === "1-2";
    items.push(`Exercise: <strong>${escapeHtml(lower(label("exerciseFreq")))}</strong>${label("exerciseKind") ? ` (${escapeHtml(lower(label("exerciseKind")))})` : ""}.${low ? " The WHO advises adults 150–300 minutes of moderate activity a week (2020 guidelines)." : ""}`);
  }
  if (label("shorts")) items.push(`Short-form video: <strong>${escapeHtml(lower(label("shorts")))}</strong> a day.`);
  // What changed since the previous sitting that recorded habits.
  const previous = loadCatSessions().find((s) => s.id !== record.id && s.lifestyle && s.completedAt < record.completedAt);
  if (previous) {
    const changed = ["sleepHours", "exerciseFreq", "shorts", "diet"]
      .filter((key) => previous.lifestyle[key] && life[key] && previous.lifestyle[key] !== life[key])
      .map((key) => `${({ sleepHours: "sleep", exerciseFreq: "exercise", shorts: "short videos", diet: "food" })[key]} ${lower(lifestyleLabel(key, previous.lifestyle[key]))} → ${lower(lifestyleLabel(key, life[key]))}`);
    const when = new Date(previous.completedAt).toLocaleDateString("en", { day: "numeric", month: "short" });
    items.push(`Since your sitting on ${escapeHtml(when)} (${previous.score} → ${record.score}): ${changed.length ? escapeHtml(changed.join("; ")) : "your habits answers are the same"}.`);
  }
  if (!items.length) return "";
  return `
    <h3 class="cat-report-title">Your lifestyle at this sitting</h3>
    <ul class="cat-report-list">${items.map((item) => `<li>${item}</li>`).join("")}</ul>
    <p class="cat-report-caveat">One sitting can't show what drives a score. Each retest asks again, so these line up
      with your results over time; My brain › Data compares your daily check-ins with your training.</p>`;
}

function renderCatResult(sessionRecord) {
  const unlocked = measurementReportUnlocked();
  // The headline score is always the real one. Anyone who sat the test gets the
  // number they earned — what a subscription buys is the breakdown behind it,
  // not a different answer.
  const score = sessionRecord.score;
  const percentile = sessionRecord.percentile ?? scoreToPercentile(score);
  elements.catScore.textContent = String(score);
  elements.catScoreCi.textContent = sessionRecord.ci
    ? `95% CI ${sessionRecord.ci.low}–${sessionRecord.ci.high}`
    : "";
  elements.catCurve.innerHTML = catBellCurveSvg(score);
  const minutes = Math.max(1, Math.round(sessionRecord.durationMs / 60000));
  elements.catResultSummary.textContent =
    `${sessionRecord.descriptor ?? scoreDescriptor(score)} — higher than about ${percentile}% of a typical population, `
    + `from ${sessionRecord.responses.length} questions and 2 timed subtests in ${minutes} min.`;

  renderResultArchetype(sessionRecord);
  renderCatIndices(sessionRecord, unlocked);
  const report = document.querySelector("#cat-report");
  if (report) report.innerHTML = unlocked ? buildCatReport(sessionRecord) : "";

  // Only the breakdown is gated now, so the blur sits on the report region
  // rather than over the whole result.
  document.querySelector("#cat-report-region")?.classList.toggle("cat-report-locked", !unlocked);
  const paywall = document.querySelector("#cat-paywall");
  if (paywall) paywall.hidden = unlocked;
}

// The settled ("locked") archetype on the results screen: the sitting's actual
// word, its definition line, the fields that fit and the plain-words style.
function renderResultArchetype(record) {
  const host = document.querySelector("#cat-archetype");
  if (!host) return;
  ensureArchetypeBank().then(() => {
    const arch = sessionArchetype(record);
    if (!host.isConnected || !arch?.word) { host.hidden = true; host.innerHTML = ""; return; }
    host.hidden = false;
    host.innerHTML = `
      <p class="cat-archetype-eyebrow">You read as</p>
      <h3 class="cat-archetype-word">${escapeHtml(arch.word)}</h3>
      <p class="cat-archetype-line">${escapeHtml(arch.line ?? "")}</p>
      <dl class="cat-archetype-detail">
        <div><dt>Fields that fit</dt><dd>${(arch.fields ?? []).map(escapeHtml).join(" · ")}</dd></div>
        <div><dt>How you think</dt><dd>${escapeHtml(arch.style ?? "")}</dd></div>
      </dl>`;
  }).catch(() => { host.hidden = true; });
}

// The five index cards. When locked the scores are withheld rather than faked —
// the shapes stay so the user can see what they'd get, but no invented numbers.
function renderCatIndices(sessionRecord, unlocked) {
  const host = document.querySelector("#cat-indices");
  if (!host) return;
  host.innerHTML = MEASUREMENT_INDEX_ORDER.map((key) => {
    const meta = MEASUREMENT_INDICES[key];
    const entry = sessionRecord.indices?.[key];
    if (!entry) {
      return `<div class="cat-index cat-index-empty">
        <span class="cat-index-short">${meta.short}</span>
        <span class="cat-index-name">${escapeHtml(meta.name)}</span>
        <span class="cat-index-score">Not measured</span>
      </div>`;
    }
    const value = unlocked ? String(entry.score) : "•••";
    const sub = unlocked
      ? `${entry.percentile}th percentile${entry.ci ? ` · CI ${entry.ci.low}–${entry.ci.high}` : ""}`
      : "Locked";
    const offset = unlocked ? Math.max(2, Math.min(98, ((entry.score - 55) / 90) * 100)) : 50;
    return `<div class="cat-index">
      <span class="cat-index-short">${meta.short}</span>
      <span class="cat-index-name">${escapeHtml(meta.name)}</span>
      <span class="cat-index-score">${value}</span>
      <span class="cat-index-bar" aria-hidden="true"><i style="left:${offset.toFixed(1)}%"></i></span>
      <span class="cat-index-sub">${escapeHtml(sub)}</span>
      <span class="cat-index-blurb">${escapeHtml(meta.blurb)}</span>
    </div>`;
  }).join("");
}

// TEMPORARY — everything unlocked so the report can be tested end to end.
// Flip this one constant back to false to restore the paywall; nothing else
// needs editing, and no other code path was changed to make this work.
// ---------------------------------------------------------------------------
// What the web plan sells.
//
// Exactly two things: the Cogni Measurement report and the Profile data screen.
// Exercises, their advanced settings, and taking the test itself all stay free,
// so this is deliberately narrower than hasPaidPlan() — pointing the general
// gate at web would lock training features that are meant to be open.
// ---------------------------------------------------------------------------
// My brain › Data is the one locked surface (owner, 2026-12-15): free members
// see it blurred behind a Cogni Pro card. A tester walk is a brand-new free
// member; the owner's own accounts always see it.
function dataTabUnlocked() {
  if (cogniUiMode !== "pro") return hasPaidPlan();
  if (testerSessionActive()) return false;
  if (iqOwner) return true;
  return accessCodeActive() || currentTier() === "basic" || currentTier() === "pro";
}
function dataLockCardHtml() {
  const lock = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
  return `
    <div class="data-lock-card" role="region" aria-label="Data is part of Cogni Pro">
      <span class="data-lock-icon">${lock}</span>
      <p class="exercise-type">Data</p>
      <h2>Every number behind your training</h2>
      <p class="data-lock-copy">Your full record: every session, time trained, accuracy and difficulty, plus how your sleep, exercise and screen time line up with your scores. Part of Cogni Pro.</p>
      <button class="data-lock-cta" data-data-unlock type="button">Unlock with Cogni Pro</button>
    </div>`;
}

function webPlanUnlocked() {
  if (cogniUiMode !== "pro") return hasPaidPlan();
  // Everything is free for now (2026-12-09): the plan and every report are open.
  return true;
  // A tester session is a brand-new free member. The tier cached for the real
  // account in this browser (and any access code typed into it) must not leak
  // into the walk, or the plan and the report look unlocked to "a new user".
  if (testerSessionActive()) return false;
  return accessCodeActive() || currentTier() === "basic" || currentTier() === "pro";
}

// On web the IQ test is free to sit; the numbers in its report are Cogni Pro
// (blurred, rolling decoys without it — see lockedValue), the same Pass that
// opens the plan. Native keeps its own Pro tier.
// Preview hook: ?onboarding=1 replays the post-sign-in walk once on the next
// authenticated boot, without touching the seen flag — for checking copy and
// visuals on a real account.
// Tester hook: ?tester=1 makes the sign-in buttons work without an account.
// Kept in localStorage, so it holds for every tab of the window (a private
// window forgets it when it closes); a chip shows while it is on. "Continue with Google" and the email form enter as a local guest who
// is treated as a brand-new member — the walk runs, the test is open, nothing
// syncs — so the new-user path can be walked in a private window without
// creating accounts. ?tester=0 switches it off again.
function captureTesterFlag() {
  const want = new URLSearchParams(window.location.search).get("tester");
  if (want === null) return;
  setTesterFlag(want === "1");
}
function setTesterFlag(on) {
  try {
    if (on) localStorage.setItem(TESTER_FLAG_KEY, "1");
    else { localStorage.removeItem(TESTER_FLAG_KEY); localStorage.removeItem(TESTER_SESSION_KEY); }
  } catch { /* private mode */ }
  syncTesterBadge();
}
function testerMode() {
  try { return cogniUiMode === "pro" && localStorage.getItem(TESTER_FLAG_KEY) === "1"; } catch { return false; }
}
function testerSessionActive() {
  try { return testerMode() && localStorage.getItem(TESTER_SESSION_KEY) === "1"; } catch { return false; }
}
function clearTesterSession() {
  try { localStorage.removeItem(TESTER_SESSION_KEY); } catch { /* private mode */ }
}
// A small fixed chip while tester mode is on, so it is obvious which window has
// it and how to leave it. Turning it off mid-session returns to the landing.
function syncTesterBadge() {
  const on = testerMode();
  let badge = document.querySelector("#tester-badge");
  if (!on) { badge?.remove(); return; }
  if (badge) return;
  badge = document.createElement("div");
  badge.id = "tester-badge";
  badge.className = "tester-badge";
  badge.innerHTML = `<span>Tester mode</span><button type="button" data-tester-questions title="Every subtest's questions, answers marked">Questions</button><button type="button" data-tester-restart title="Back to the landing as a brand-new visitor">Restart</button><button type="button" data-tester-off>Turn off</button>`;
  badge.querySelector("[data-tester-questions]").addEventListener("click", () => openQuestionBrowser());
  // Restart: forget this tester and return to the landing, so the next sign-in
  // click runs the intro again from the top. A real account signed in on this
  // browser would skip the landing on the reload, so it is saved and signed out
  // first; its local copy goes too once the server has it (signing back in
  // pulls it down again). Local data is otherwise kept only when a real account
  // has synced here and could not be flushed.
  badge.querySelector("[data-tester-restart]").addEventListener("click", async () => {
    const button = badge.querySelector("[data-tester-restart]");
    if (button) button.disabled = true;
    clearTesterSession();
    let realSession = false;
    try {
      const { data } = await supabase.auth.getSession();
      realSession = Boolean(data?.session?.user);
    } catch { /* auth unreachable: nothing to sign out */ }
    let wipe = true;
    if (realSession) {
      if (authSyncDirty) { try { await pushSyncState(); } catch { /* retried below */ } }
      wipe = !authSyncDirty;
      try { await supabase.auth.signOut({ scope: "local" }); } catch { /* removed below regardless */ }
      // The SDK keeps the session when its sign-out request fails (offline); the
      // landing needs it gone either way.
      try { localStorage.removeItem("cogni.supabaseAuth.v1"); } catch { /* private mode */ }
    } else {
      let synced = false;
      try { synced = Boolean(localStorage.getItem(authSyncedAtKey)); } catch { /* private mode */ }
      wipe = !synced;
    }
    if (wipe) {
      try {
        for (let i = localStorage.length - 1; i >= 0; i -= 1) {
          const key = localStorage.key(i);
          if ((isSyncKey(key) || key === authSyncedAtKey) && key !== "cogni.supabaseAuth.v1") localStorage.removeItem(key);
        }
      } catch { /* private mode */ }
    }
    window.location.replace("/");
  });
  badge.querySelector("[data-tester-off]").addEventListener("click", () => {
    const inSession = testerSessionActive();
    setTesterFlag(false);
    if (inSession) window.location.replace("/");
  });
  document.body.appendChild(badge);
}
// A click on a sign-in button is a brand-new member: local app state starts
// clean and the page reloads (the OAuth round trip, minus Google), then the boot
// resumes the tester as a guest. A browser profile where a real account has
// synced keeps its local copy; the walk is replayed there instead.
// Tester tool: the question bank, subtest by subtest, rendered the way the
// test shows it, with the correct option marked. Engines (span, speed) have no
// fixed items, so they get their brief instead.
let questionBrowserSubtest = null;
let questionBrowserSeed = 1;
function questionBrowserSubtests() {
  const seen = new Set();
  const list = [];
  for (const id of MEASUREMENT_BATTERY_ORDER) {
    for (const subtest of batteryById(id).subtests) {
      if (seen.has(subtest.id)) continue;
      seen.add(subtest.id);
      list.push({ subtest, battery: id });
    }
  }
  // The battle generator is not a subtest, but it is the other place questions
  // come from, so the browser shows a fresh sample of every family.
  list.push({ battery: "battle", subtest: { id: "battle-gen", name: "Battle generator", generator: true, kinds: [], instructions: "LANRT-style figural series and domino series, generated fresh from a seed for every duel. Each card names its family and the level it was built at." } });
  return list;
}
function questionBrowserItemHtml(item, number) {
  const correct = item.answerIndex ?? 0;
  const cells = item.weights?.optionCells ?? item.figure?.optionCells ?? item.matrix?.optionCells ?? null;
  const stage = item.matrix ? catMatrixSvg(item.matrix)
    : item.figure ? `<div class="cat-figure-target">${catCellSvg(item.figure.target)}</div>`
    : item.weights ? catWeightsSvg(item.weights)
    : item.lanrt ? catLanrtSvg(item.lanrt)
    : item.domino ? catDominoSvg(item.domino)
    : "";
  const visualOption = (index) => item.lanrt ? catFigureSvg(item.lanrt.optionFigs[index])
    : item.domino ? catDominoTileSvg(item.domino.optionTiles[index])
    : catCellSvg(cells[index]);
  const visualCount = item.lanrt ? item.lanrt.optionFigs.length : item.domino ? item.domino.optionTiles.length : cells ? cells.length : 0;
  const options = visualCount
    ? `<div class="cat-options cat-options-matrix qb-options">${Array.from({ length: visualCount }, (_, index) => `<button type="button" tabindex="-1" class="${index === correct ? "is-correct" : ""}" aria-label="Option ${index + 1}${index === correct ? ", correct" : ""}">${visualOption(index)}</button>`).join("")}</div>`
    : `<div class="cat-options qb-options">${(item.options ?? []).map((option, index) => `<button type="button" tabindex="-1" class="${index === correct ? "is-correct" : ""}">${escapeHtml(String(option))}${index === correct ? '<i aria-hidden="true">✓</i>' : ""}</button>`).join("")}</div>`;
  return `
    <article class="qb-item">
      <p class="qb-meta"><span>#${number}</span><span>${escapeHtml(item.kind)}</span><span>b ${Number.isFinite(item.b) ? (item.b > 0 ? "+" : "") + item.b.toFixed(1) : "–"}</span>${item.tag ? `<span class="qb-tag">${escapeHtml(item.tag)}</span>` : ""}</p>
      <p class="qb-prompt">${escapeHtml(String(item.prompt ?? ""))}</p>
      ${stage ? `<div class="cat-stage qb-stage">${stage}</div>` : ""}
      ${options}
    </article>`;
}
function renderQuestionBrowser() {
  const dialog = document.querySelector("#question-browser");
  if (!dialog) return;
  const entries = questionBrowserSubtests();
  if (!entries.some((entry) => entry.subtest.id === questionBrowserSubtest)) questionBrowserSubtest = entries[0]?.subtest.id ?? null;
  const current = entries.find((entry) => entry.subtest.id === questionBrowserSubtest);
  const tabs = entries.map(({ subtest, battery }) => `<button type="button" class="qb-tab${subtest.id === questionBrowserSubtest ? " is-active" : ""}" data-qb-subtest="${escapeHtml(subtest.id)}">${escapeHtml(subtest.name)}<small>${battery === "mini" ? "Mini" : MEASUREMENT_INDICES[subtest.index]?.short ?? ""}</small></button>`).join("");
  let body = "";
  if (current) {
    const { subtest } = current;
    if (subtest.generator) {
      const levels = [4, 6];
      const samples = [];
      for (const family of LANRT_FAMILIES) {
        for (const level of levels) {
          const item = buildLanrt(`qb-${questionBrowserSeed}-${family}`, level, { family });
          if (item) samples.push({ ...item, b: level, tag: `${family} · level ${level}` });
        }
      }
      for (const level of [3, 5, 6, 8]) {
        const item = buildDomino(`qb-${questionBrowserSeed}-${level}`, level);
        if (item) samples.push({ ...item, b: level, tag: `${item.tag} · level ${level}` });
      }
      body = `<p class="qb-count">${samples.length} fresh samples · ${escapeHtml(subtest.instructions ?? "")} <button type="button" class="qb-reseed" data-qb-reseed>New set</button></p>
        <div class="qb-grid">${samples.map((item, index) => questionBrowserItemHtml(item, index + 1)).join("")}</div>`;
    } else if (subtest.engine) {
      body = `<div class="qb-engine"><p class="qb-prompt">${escapeHtml(subtest.name)} is an adaptive ${subtest.engine === "span" ? "span" : "speed"} engine, so it has no fixed question list.</p><p>${escapeHtml(subtest.summary ?? "")}</p><p>${escapeHtml(subtest.instructions ?? "")}</p></div>`;
    } else {
      const pool = subtestItemPool(subtest).slice().sort((a, b) => (a.dRank ?? 0) - (b.dRank ?? 0));
      body = `<p class="qb-count">${pool.length} questions in the pool · ${subtest.questions ?? "?"} asked per sitting · ${escapeHtml(subtest.instructions ?? "")}</p>
        <div class="qb-grid">${pool.map((item, index) => questionBrowserItemHtml(item, index + 1)).join("")}</div>`;
    }
  }
  dialog.innerHTML = `
    <header class="qb-head">
      <div><p class="qb-eyebrow">Tester · question bank</p><h2>${escapeHtml(current?.subtest.name ?? "Questions")}</h2></div>
      <button type="button" class="qb-close" data-qb-close aria-label="Close">✕</button>
    </header>
    <nav class="qb-tabs" aria-label="Subtests">${tabs}</nav>
    <div class="qb-body">${body}</div>`;
  dialog.querySelector(".qb-body").scrollTop = 0;
}
function openQuestionBrowser(subtestId) {
  if (!testerMode() && !iqOwner) return;
  let dialog = document.querySelector("#question-browser");
  if (!dialog) {
    dialog = document.createElement("dialog");
    dialog.id = "question-browser";
    dialog.className = "qb-dialog";
    dialog.addEventListener("click", (event) => {
      if (event.target.closest("[data-qb-close]")) { dialog.close(); return; }
      const tab = event.target.closest("[data-qb-subtest]");
      if (tab) { questionBrowserSubtest = tab.dataset.qbSubtest; renderQuestionBrowser(); return; }
      if (event.target.closest("[data-qb-reseed]")) { questionBrowserSeed += 1; renderQuestionBrowser(); }
    });
    document.body.appendChild(dialog);
  }
  if (subtestId) questionBrowserSubtest = subtestId;
  renderQuestionBrowser();
  if (!dialog.open) dialog.showModal();
}

function enterAsTester({ resume = false } = {}) {
  try { localStorage.setItem(TESTER_SESSION_KEY, "1"); } catch { /* private mode */ }
  if (resume) { enterAsGuest(); return; }
  let synced = false;
  try { synced = Boolean(localStorage.getItem(authSyncedAtKey)); } catch { /* private mode */ }
  if (!synced) {
    try {
      // Only the account-synced keys: the one-time reset marker and the other
      // device-local tokens stay, or reset-local-data.js would clear the tab
      // (sessionStorage included, tester flags with it) on the reload.
      for (let i = localStorage.length - 1; i >= 0; i -= 1) {
        const key = localStorage.key(i);
        if (isSyncKey(key) && key !== "cogni.supabaseAuth.v1") localStorage.removeItem(key);
      }
    } catch { /* private mode */ }
  }
  markEnterAfterAuth();
  window.location.reload();
}
function measurementReportUnlocked() {
  if (cogniUiMode === "pro") return webPlanUnlocked();
  return isProUser();
}

// Owner tool: wipe every IQ sitting and the attempt underway, clear the IQ from
// the public profile, and push the clean snapshot so no device restores it.
async function resetIqData() {
  for (const key of [catSessionsStorageKey, catStateStorageKey, MEASURE_ATTEMPT_KEY]) {
    try { localStorage.removeItem(key); } catch { /* private mode */ }
  }
  catActive = null;
  if (supabaseEnabled && authUser && !guestMode && authUser.provider !== "guest") {
    try {
      await supabase.from("profiles").update({ iq_score: null, iq_percentile: null, iq_taken_at: null }).eq("id", authUser.id);
      await forgetCountryScore().catch(() => {});
    } catch { /* best effort */ }
    authSyncDirty = true;
    await pushSyncState();
  }
  window.location.reload();
}

// Sitting the test is the one gated thing on web: three referred sign-ups or
// Cogni Pro. Reports already earned stay readable either way.
function iqTestUnlocked() {
  if (cogniUiMode !== "pro") return isProUser();
  // Web: taking the test is free. Referrals and Pass no longer gate it.
  return true;
}

// Owner accounts, as hashes of the allowed addresses rather than the addresses.
// Owners only get the dev tools: Browse the questions, the rail reset and the
// dev-complete shortcut. The test itself is open to everyone (iqTestAvailable).
const IQ_OWNER_HASHES = new Set([
  "15be1241dadf1ee8c519fc63ad796cb41bb8b3ea9af1cfc107e3846e48d21493",
  "9916f43945dcf9810c646f77a7f3becc2a62a6cb5402f7907a0cf17478a875e1"
]);
let iqOwner = false;
let iqOwnerResolving = false;
let frontDoorPending = false;
// The default page after sign-in: the IQ test. (If the test were ever gated
// again while the owner check is still running, the choice is revisited the
// moment it lands; see resolveIqOwner.)
function landFrontDoor() {
  frontDoorPending = iqOwnerResolving;
  if (iqTestAvailable()) showAssessments(); else showExerciseHub();
}
async function sha256Hex(text) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function resolveIqOwner() {
  iqOwnerResolving = true;
  const email = String(authUser?.email ?? "").trim().toLowerCase();
  let next = false;
  if (email && authUser?.provider !== "guest" && globalThis.crypto?.subtle) {
    try { next = IQ_OWNER_HASHES.has(await sha256Hex(email)); } catch { next = false; }
  }
  iqOwner = next;
  iqOwnerResolving = false;
  applyIqAvailability();
  if (frontDoorPending) {
    frontDoorPending = false;
    const shell = elements.appShell;
    if (iqTestAvailable() && shell?.classList.contains("exercises-open")) showAssessments();
    else if (!iqTestAvailable() && shell?.classList.contains("assessments-open")) showExerciseHub();
  }
}
// A sitting completed in the current calendar month.
function iqSittingThisMonth() {
  const now = new Date();
  return loadCatSessions().some((session) => {
    const when = new Date(session.completedAt);
    return when.getFullYear() === now.getFullYear() && when.getMonth() === now.getMonth();
  });
}
// The IQ tab carries a light sweep while the month has no sitting yet; CSS hides
// it on the IQ page itself.
function syncIqDue() {
  const due = cogniUiMode === "pro" && !!authUser && iqTestAvailable() && loadCatSessions().length > 0 && !iqSittingThisMonth();
  document.documentElement.classList.toggle("iq-due", due);
}

// The due-test card (2026-11-27). A member with a sitting on record but none
// this month, anywhere but the IQ page, gets one card a day in the test's own
// teal-to-blue: "Take the test" opens the IQ page, "Not now" waits for
// tomorrow. A member with no sitting at all never gets it (owner, 2026-12-15:
// the My brain measurement box invites the first test). ?iqdue=1 previews it.
const IQ_DUE_NUDGE_KEY = "cogni.iqDueNudge.v1";
let iqDueTimer = 0;
function scheduleIqDueOverlay(delay = 1400) {
  window.clearTimeout(iqDueTimer);
  iqDueTimer = window.setTimeout(maybeShowIqDueOverlay, delay);
}
function iqDuePreview() {
  try { return new URLSearchParams(window.location.search).get("iqdue") === "1"; } catch { return false; }
}
function iqDueOverlayAllowed() {
  const shell = elements.appShell;
  const html = document.documentElement;
  if (!shell || !authUser || cogniUiMode !== "pro" || html.classList.contains("landing-active")) return false;
  if (shell.classList.contains("game-active") || shell.classList.contains("cat-immersive")) return false;
  if (document.querySelector("dialog[open]") || document.querySelector("#web-onboarding") || document.querySelector(`#${profileOnboardingId}`)) return false;
  const wall = document.querySelector("#signin-first");
  if (wall && !wall.hidden) return false;
  if (iqDuePreview()) return true;
  if (!html.classList.contains("iq-due") || shell.classList.contains("assessments-open")) return false;
  let last = "";
  try { last = localStorage.getItem(IQ_DUE_NUDGE_KEY) || ""; } catch { /* private mode */ }
  return last !== new Date().toISOString().slice(0, 10);
}
function maybeShowIqDueOverlay() {
  if (!iqDueOverlayAllowed()) return;
  const dialog = ensureIqDueDialog();
  const month = new Date().toLocaleString("en", { month: "long" });
  const minutes = batteryMinutes("mini");
  dialog.querySelector(".iq-due-eyebrow").textContent = `${month} sitting`;
  dialog.querySelector("#iq-due-title").textContent = `Your ${month} IQ test is due`;
  dialog.querySelector(".iq-due-sub").textContent = `One sitting a month keeps your score and your plan honest. It takes about ${minutes} minutes.`;
  if (!iqDuePreview()) {
    try { localStorage.setItem(IQ_DUE_NUDGE_KEY, new Date().toISOString().slice(0, 10)); } catch { /* private mode */ }
  }
  if (typeof dialog.showModal === "function" && !dialog.open) dialog.showModal();
}
function ensureIqDueDialog() {
  let dialog = document.querySelector("#iq-due-dialog");
  if (dialog) return dialog;
  dialog = document.createElement("dialog");
  dialog.className = "iq-due-dialog";
  dialog.id = "iq-due-dialog";
  dialog.setAttribute("aria-labelledby", "iq-due-title");
  dialog.innerHTML = `
    <div class="iq-due-card">
      <span class="iq-due-orb" aria-hidden="true"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5a3 3 0 1 0-5.997.125 4 4 0 0 0-2.526 5.77 4 4 0 0 0 .556 6.588A4 4 0 1 0 12 18Z"/><path d="M12 5a3 3 0 1 1 5.997.125 4 4 0 0 1 2.526 5.77 4 4 0 0 1-.556 6.588A4 4 0 1 1 12 18Z"/><path d="M15 13a4.5 4.5 0 0 1-3-4 4.5 4.5 0 0 1-3 4"/><path d="M17.599 6.5a3 3 0 0 0 .399-1.375"/><path d="M6.003 5.125A3 3 0 0 0 6.401 6.5"/><path d="M3.477 10.896a4 4 0 0 1 .585-.396"/><path d="M19.938 10.5a4 4 0 0 1 .585.396"/><path d="M6 18a4 4 0 0 1-1.967-.516"/><path d="M19.967 17.484A4 4 0 0 1 18 18"/></svg></span>
      <p class="iq-due-eyebrow"></p>
      <h2 id="iq-due-title"></h2>
      <p class="iq-due-sub"></p>
      <button class="iq-due-go" id="iq-due-go" type="button">Take the test</button>
      <button class="iq-due-later" id="iq-due-later" type="button">Not now</button>
    </div>`;
  document.body.appendChild(dialog);
  dialog.querySelector("#iq-due-go").addEventListener("click", () => { dialog.close(); showAssessments(); });
  dialog.querySelector("#iq-due-later").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener("close", () => syncNativeNavigationChrome());
  enableSheetDragDismiss(dialog);
  return dialog;
}
function iqTestAvailable() {
  // Open to everyone since 2026-11-26. The calibration gate (owner or tester
  // only) hid the tab from real members mid-sitting; the tab is always shown.
  return true;
}
function applyIqAvailability() {
  const off = !iqTestAvailable();
  document.documentElement.classList.toggle("iq-off", off);
  document.documentElement.classList.toggle("iq-owner", iqOwner);
  // While the test is owner-only, the IQ page cannot be anyone else's front
  // door: a non-owner who landed there is moved to Train.
  if (off && cogniUiMode === "pro" && elements.appShell?.classList.contains("assessments-open")
      && !elements.appShell.classList.contains("cat-immersive") && typeof showExerciseHub === "function") {
    showExerciseHub();
  }
  const tab = document.querySelector('[data-brain-view="measure"]');
  if (tab) tab.hidden = off;
  syncIqDue();
  scheduleIqDueOverlay();
  if (elements.appShell?.classList.contains("assessments-open")) renderMeasurePicker();
}

// Figure weights: each scale is two pans over a fulcrum. The last pan is the
// unknown, drawn as an empty tray so it reads as "what goes here?".
function catWeightsSvg(weights) {
  return `<div class="cat-weights">${weights.scales.map((scale, index) => `
    <div class="cat-scale${scale.right === null ? " is-question" : ""}">
      <div class="cat-scale-pan">${catCellSvg(scale.left)}</div>
      <div class="cat-scale-fulcrum" aria-hidden="true">
        <svg viewBox="0 0 40 34">
          <line x1="4" y1="9" x2="36" y2="9"></line>
          <path d="M20 9 L20 22 M9 30 L20 22 L31 30"></path>
        </svg>
      </div>
      <div class="cat-scale-pan">${scale.right === null ? '<span class="cat-scale-unknown">?</span>' : catCellSvg(scale.right)}</div>
    </div>`).join("")}</div>`;
}

// The report's bell curve: the normal distribution the scale is defined
// against, with your standing marked on it and — when there is one — the
// headroom band running out to your best result underneath.
//
// The y axis is deliberately unlabelled. A density axis in arbitrary units
// would be numbers that mean nothing; the shape is the whole point.
function measureCurveSvg({ score, percentile, ceilingScore, ceilingPercentile, axisTitle, unlocked }) {
  const width = 660;
  const height = 320;
  const padLeft = 40;
  const padRight = 22;
  const padTop = 74;
  const padBottom = 52;
  const minScore = 55;
  const maxScore = 145;

  const plotWidth = width - padLeft - padRight;
  const baseY = height - padBottom;
  const x = (value) => padLeft + ((clampNumber(value, minScore, maxScore) - minScore) / (maxScore - minScore)) * plotWidth;
  const density = (value) => Math.exp(-0.5 * ((value - 100) / 15) ** 2);
  const y = (value) => baseY - density(value) * (baseY - padTop);

  const steps = 120;
  const curve = Array.from({ length: steps + 1 }, (_, step) => {
    const value = minScore + ((maxScore - minScore) * step) / steps;
    return `${x(value).toFixed(1)},${y(value).toFixed(1)}`;
  });
  const area = `M ${padLeft},${baseY} L ${curve.join(" L ")} L ${width - padRight},${baseY} Z`;

  const ticks = [55, 70, 85, 100, 115, 130, 145];
  const grid = [0.25, 0.5, 0.75, 1].map((fraction) => {
    const lineY = baseY - fraction * (baseY - padTop);
    return `<line class="mcurve-grid" x1="${padLeft}" y1="${lineY.toFixed(1)}"
                  x2="${width - padRight}" y2="${lineY.toFixed(1)}"></line>`;
  }).join("");

  // Pill labels are sized from the text length; SVG has no shrink-to-fit.
  const pill = (text, centerX, topY, variant) => {
    const boxWidth = text.length * 6.9 + 20;
    const left = clampNumber(centerX - boxWidth / 2, padLeft, width - padRight - boxWidth);
    return `<g class="mcurve-pill ${variant}">
      <rect x="${left.toFixed(1)}" y="${topY}" width="${boxWidth.toFixed(1)}" height="26" rx="13"></rect>
      <text x="${(left + boxWidth / 2).toFixed(1)}" y="${topY + 17.5}" text-anchor="middle">${escapeHtml(text)}</text>
    </g>`;
  };

  // Locked: the marker must not sit at the real score (it would read straight off
  // the axis). It starts near the centre and rolls to random realistic positions.
  const markerScore = unlocked ? score : 105;
  const markerX = x(markerScore);
  const markerDotY = y(markerScore);
  const hasHeadroom = unlocked && Number.isFinite(ceilingScore) && ceilingScore > score;
  const ceilingX = hasHeadroom ? x(ceilingScore) : null;
  const bandWidth = hasHeadroom ? Math.max(ceilingX - markerX, 2) : 0;
  // Geometry the JS roller needs to move the marker along the curve.
  const rollData = unlocked ? "" : ` data-mcurve-roll data-pl="${padLeft}" data-pw="${plotWidth}"`
    + ` data-min="${minScore}" data-max="${maxScore}" data-by="${baseY}" data-pt="${padTop}"`
    + ` data-mx="${markerX.toFixed(1)}" data-my="${markerDotY.toFixed(1)}"`;

  return `
    <svg class="mcurve${unlocked ? "" : " mcurve-locked"}" viewBox="0 0 ${width} ${height}" role="img"${rollData}
         aria-label="${escapeHtml(axisTitle)} of ${unlocked ? score : "hidden"} on the population curve">
      ${grid}
      <path class="mcurve-area" d="${area}"></path>
      <polyline class="mcurve-line" points="${curve.join(" ")}"></polyline>

      ${hasHeadroom ? `
        <rect class="mcurve-band" x="${markerX.toFixed(1)}" y="${padTop - 12}"
              width="${bandWidth.toFixed(1)}" height="${(baseY - padTop + 12).toFixed(1)}"></rect>
        <text class="mcurve-bandlabel" x="${(markerX + bandWidth / 2).toFixed(1)}" y="${(padTop + 8).toFixed(1)}"
              transform="rotate(90 ${(markerX + bandWidth / 2).toFixed(1)} ${(padTop + 8).toFixed(1)})">HEADROOM</text>
        <line class="mcurve-ceiling" x1="${ceilingX.toFixed(1)}" y1="${padTop - 12}"
              x2="${ceilingX.toFixed(1)}" y2="${baseY}"></line>
        ${pill(`${ceilingScore} · ${standingLabel(ceilingPercentile)}`, ceilingX, 8, "is-ceiling")}
      ` : ""}

      <line class="mcurve-marker" x1="${markerX.toFixed(1)}" y1="${padTop - 12}"
            x2="${markerX.toFixed(1)}" y2="${baseY}"></line>
      <circle class="mcurve-dot" cx="${markerX.toFixed(1)}" cy="${markerDotY.toFixed(1)}" r="5"></circle>
      ${unlocked ? pill(`${score} · ${standingLabel(percentile)}`, markerX, hasHeadroom ? 40 : 20, "is-you") : ""}

      <line class="mcurve-axis" x1="${padLeft}" y1="${baseY}" x2="${width - padRight}" y2="${baseY}"></line>
      ${ticks.map((tick) => `<text class="mcurve-tick" x="${x(tick).toFixed(1)}" y="${baseY + 20}"
        text-anchor="middle">${tick}</text>`).join("")}
      <text class="mcurve-axistitle" x="${(padLeft + plotWidth / 2).toFixed(1)}" y="${height - 8}"
            text-anchor="middle">${escapeHtml(axisTitle.toUpperCase())}</text>
      <text class="mcurve-axistitle" x="14" y="${((padTop + baseY) / 2).toFixed(1)}" text-anchor="middle"
            transform="rotate(-90 14 ${((padTop + baseY) / 2).toFixed(1)})">POPULATION DENSITY</text>
    </svg>`;
}

function catBellCurveSvg(score) {
  const width = 320;
  const height = 110;
  const minScore = 50;
  const maxScore = 150;
  const points = [];
  for (let index = 0; index <= 80; index += 1) {
    const value = minScore + ((maxScore - minScore) * index) / 80;
    const z = (value - 100) / 15;
    const y = Math.exp(-0.5 * z * z);
    const px = (index / 80) * (width - 16) + 8;
    const py = height - 14 - y * (height - 30);
    points.push(`${px.toFixed(1)},${py.toFixed(1)}`);
  }
  const clamped = Math.max(minScore, Math.min(maxScore, score));
  const markerX = ((clamped - minScore) / (maxScore - minScore)) * (width - 16) + 8;
  return `
    <svg viewBox="0 0 ${width} ${height}" aria-hidden="true">
      <polyline class="cat-curve-line" points="${points.join(" ")}"></polyline>
      <line class="cat-curve-marker" x1="${markerX.toFixed(1)}" y1="12" x2="${markerX.toFixed(1)}" y2="${height - 14}"></line>
      <circle class="cat-curve-dot" cx="${markerX.toFixed(1)}" cy="12" r="4"></circle>
      <text class="cat-curve-label" x="8" y="${height - 2}">50</text>
      <text class="cat-curve-label" x="${width / 2}" y="${height - 2}" text-anchor="middle">100</text>
      <text class="cat-curve-label" x="${width - 8}" y="${height - 2}" text-anchor="end">150</text>
    </svg>
  `;
}

function renderCatHistory() {
  const sessions = loadCatSessions();
  if (!sessions.length) {
    elements.catHistoryList.innerHTML = "<article><p>No completed assessments yet.</p></article>";
    return;
  }
  elements.catHistoryList.innerHTML = sessions.map((sessionRecord) => `
    <article>
      <strong>${sessionRecord.score}</strong>
      <span>${new Date(sessionRecord.completedAt).toLocaleDateString()} · ${sessionRecord.responses.length} questions · CI ${sessionRecord.ci.low}–${sessionRecord.ci.high}</span>
    </article>
  `).join("");
}

function catPolygonPath(sides, size, startDeg = -90) {
  const radius = size / 2;
  const points = [];
  for (let i = 0; i < sides; i += 1) {
    const angle = ((startDeg + (360 / sides) * i) * Math.PI) / 180;
    points.push(`${(Math.cos(angle) * radius).toFixed(1)} ${(Math.sin(angle) * radius).toFixed(1)}`);
  }
  return `M ${points.join(" L ")} Z`;
}

const catShapePaths = {
  triangle: (size) => `M 0 ${-size / 2} L ${size * 0.42} ${size * 0.36} L ${-size * 0.42} ${size * 0.36} Z`,
  diamond: (size) => `M 0 ${-size / 2} L ${size / 2} 0 L 0 ${size / 2} L ${-size / 2} 0 Z`,
  pentagon: (size) => catPolygonPath(5, size),
  hexagon: (size) => catPolygonPath(6, size, 0),
  star: (size) => {
    const outer = size / 2;
    const inner = outer * 0.45;
    const points = [];
    for (let i = 0; i < 10; i += 1) {
      const radius = i % 2 === 0 ? outer : inner;
      const angle = ((-90 + 36 * i) * Math.PI) / 180;
      points.push(`${(Math.cos(angle) * radius).toFixed(1)} ${(Math.sin(angle) * radius).toFixed(1)}`);
    }
    return `M ${points.join(" L ")} Z`;
  },
  arrow: (size) => {
    const h = size / 2;
    const w = size * 0.22;
    return `M 0 ${-h} L ${h * 0.7} ${-h * 0.1} L ${w} ${-h * 0.1} L ${w} ${h} L ${-w} ${h} L ${-w} ${-h * 0.1} L ${-h * 0.7} ${-h * 0.1} Z`;
  },
  ell: (size) => {
    const h = size / 2;
    const t = size * 0.3;
    return `M ${-h} ${-h} H ${-h + t} V ${h - t} H ${h} V ${h} H ${-h} Z`;
  },
  tee: (size) => {
    const h = size / 2;
    const t = size * 0.3;
    return `M ${-h} ${-h} H ${h} V ${-h + t} H ${t / 2} V ${h} H ${-t / 2} V ${-h + t} H ${-h} Z`;
  },
  cross: (size) => {
    const arm = size / 6;
    const half = size / 2;
    return `M ${-arm} ${-half} H ${arm} V ${-arm} H ${half} V ${arm} H ${arm} V ${half} H ${-arm} V ${arm} H ${-half} V ${-arm} H ${-arm} Z`;
  }
};

function catGlyphSvg(glyph, cellSize) {
  const size = (glyph.sz ?? 0.55) * cellSize;
  const paint = glyph.f
    ? 'fill="var(--text)"'
    : 'fill="none" stroke="var(--text)" stroke-width="2"';
  let shapeMarkup;
  if (glyph.s === "circle") shapeMarkup = `<circle r="${(size / 2).toFixed(1)}" ${paint}></circle>`;
  else if (glyph.s === "ring") shapeMarkup = `<circle r="${(size / 2).toFixed(1)}" fill="none" stroke="var(--text)" stroke-width="${Math.max(2, size * 0.22).toFixed(1)}"></circle>`;
  else if (glyph.s === "square") shapeMarkup = `<rect x="${(-size / 2).toFixed(1)}" y="${(-size / 2).toFixed(1)}" width="${size.toFixed(1)}" height="${size.toFixed(1)}" ${paint}></rect>`;
  else if (glyph.s === "bar") shapeMarkup = `<rect x="${(-size / 2).toFixed(1)}" y="${(-size / 8).toFixed(1)}" width="${size.toFixed(1)}" height="${(size / 4).toFixed(1)}" rx="2" ${paint}></rect>`;
  else shapeMarkup = `<path d="${catShapePaths[glyph.s]?.(size) ?? catShapePaths.diamond(size)}" ${paint}></path>`;
  const x = ((glyph.x ?? 0.5) * cellSize).toFixed(1);
  const y = ((glyph.y ?? 0.5) * cellSize).toFixed(1);
  return `<g transform="translate(${x} ${y}) rotate(${glyph.r ?? 0})">${shapeMarkup}</g>`;
}

function catCellSvg(cell, cellSize = 64) {
  const glyphs = (cell ?? []).map((glyph) => catGlyphSvg(glyph, cellSize)).join("");
  return `<svg class="cat-cell" viewBox="0 0 ${cellSize} ${cellSize}" aria-hidden="true">${glyphs}</svg>`;
}

function catMatrixSvg(matrix, cellSize = 64, gap = 8) {
  const total = cellSize * 3 + gap * 2;
  const cells = matrix.cells.map((cell, index) => {
    const cx = (index % 3) * (cellSize + gap);
    const cy = Math.floor(index / 3) * (cellSize + gap);
    const frame = `<rect x="0" y="0" width="${cellSize}" height="${cellSize}" rx="6" class="cat-matrix-frame"></rect>`;
    const content = cell === null
      ? `<text x="${cellSize / 2}" y="${cellSize / 2 + 8}" text-anchor="middle" class="cat-matrix-question">?</text>`
      : cell.map((glyph) => catGlyphSvg(glyph, cellSize)).join("");
    return `<g transform="translate(${cx} ${cy})">${frame}${content}</g>`;
  }).join("");
  return `<svg class="cat-matrix" viewBox="0 0 ${total} ${total}" aria-hidden="true">${cells}</svg>`;
}

// ---------------------------------------------------------------------------
// LANRT-style figures and domino series (lanrtGenerator.js). A figure is a
// list of primitives in a unit square; everything draws in var(--text) on
// whatever surface it sits on, so the same item reads on white and on the
// charcoal panel.
// ---------------------------------------------------------------------------
function catFigureInner(fig, size, ox = 0, oy = 0) {
  const S = (v) => (v * size).toFixed(2);
  const X = (v) => (ox + v * size).toFixed(2);
  const Y = (v) => (oy + v * size).toFixed(2);
  const stroke = 'stroke="var(--text)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"';
  const polar = (cx, cy, r, deg) => [ox + (cx + Math.cos((deg * Math.PI) / 180) * r) * size, oy + (cy + Math.sin((deg * Math.PI) / 180) * r) * size];
  return (fig ?? []).map((p) => {
    if (p.t === "line") return `<line x1="${X(p.x1)}" y1="${Y(p.y1)}" x2="${X(p.x2)}" y2="${Y(p.y2)}" ${stroke}></line>`;
    if (p.t === "poly") return `<polygon points="${p.pts.map(([x, y]) => `${X(x)},${Y(y)}`).join(" ")}" ${p.f ? 'fill="var(--text)" stroke="var(--text)" stroke-width="0.6" stroke-linejoin="round"' : `fill="none" ${stroke}`}></polygon>`;
    if (p.t === "circle") return `<circle cx="${X(p.cx)}" cy="${Y(p.cy)}" r="${S(p.r)}" ${p.f ? 'fill="var(--text)"' : `fill="none" ${stroke}`}></circle>`;
    if (p.t === "dot") return `<circle cx="${X(p.cx)}" cy="${Y(p.cy)}" r="${S(p.r)}" ${p.f ? 'fill="var(--text)"' : `fill="var(--surface)" ${stroke}`}></circle>`;
    if (p.t === "sector") {
      const [sx, sy] = polar(p.cx, p.cy, p.r, p.a0);
      const [ex, ey] = polar(p.cx, p.cy, p.r, p.a1);
      const large = Math.abs(p.a1 - p.a0) > 180 ? 1 : 0;
      return `<path d="M ${X(p.cx)} ${Y(p.cy)} L ${sx.toFixed(2)} ${sy.toFixed(2)} A ${S(p.r)} ${S(p.r)} 0 ${large} 1 ${ex.toFixed(2)} ${ey.toFixed(2)} Z" fill="var(--text)"></path>`;
    }
    if (p.t === "arc") {
      const [sx, sy] = polar(p.cx, p.cy, p.r, p.a0);
      const [ex, ey] = polar(p.cx, p.cy, p.r, p.a1);
      const large = Math.abs(p.a1 - p.a0) > 180 ? 1 : 0;
      return `<path d="M ${sx.toFixed(2)} ${sy.toFixed(2)} A ${S(p.r)} ${S(p.r)} 0 ${large} 1 ${ex.toFixed(2)} ${ey.toFixed(2)}" fill="none" ${stroke}></path>`;
    }
    if (p.t === "hatch") {
      const l = 0.08; const h = 0.92;
      const lines = [];
      for (let k = l * 2 + 0.1; k < h * 2; k += 0.11) {
        const x0 = Math.max(l, k - h); const x1 = Math.min(h, k - l);
        if (x1 > x0) lines.push(`<line x1="${X(x0)}" y1="${Y(k - x0)}" x2="${X(x1)}" y2="${Y(k - x1)}" stroke="var(--text)" stroke-width="0.9" opacity="0.7"></line>`);
      }
      return `<rect x="${X(l)}" y="${Y(l)}" width="${S(h - l)}" height="${S(h - l)}" fill="none" ${stroke}></rect>${lines.join("")}`;
    }
    if (p.t === "text") return `<text x="${X(p.x)}" y="${Y(p.y)}" text-anchor="middle" dominant-baseline="central" font-size="${S(p.s ?? 0.3)}" fill="var(--muted)">${escapeHtml(p.v ?? "?")}</text>`;
    return "";
  }).join("");
}

function catFigureSvg(fig, size = 64, className = "cat-cell cat-fig") {
  return `<svg class="${className}" viewBox="0 0 ${size} ${size}" aria-hidden="true">${catFigureInner(fig, size)}</svg>`;
}

// The series or matrix: figures without frames, the missing one a dashed
// square, an optional larger header figure above (the mosaic's picture).
function catLanrtSvg(lanrt, cell = 64, gap = 12) {
  const cols = Math.max(1, lanrt.cols ?? 3);
  const rows = Math.ceil(lanrt.cells.length / cols);
  const gridW = cols * cell + (cols - 1) * gap;
  const headerSize = lanrt.header ? cell * (lanrt.header.scale ?? 2) : 0;
  const headerGap = lanrt.header ? gap * 1.5 : 0;
  const width = Math.max(gridW, headerSize);
  const height = headerSize + headerGap + rows * cell + (rows - 1) * gap;
  const parts = [];
  if (lanrt.header) parts.push(catFigureInner(lanrt.header.fig, headerSize, (width - headerSize) / 2, 0));
  const gridX = (width - gridW) / 2;
  lanrt.cells.forEach((fig, index) => {
    const x = gridX + (index % cols) * (cell + gap);
    const y = headerSize + headerGap + Math.floor(index / cols) * (cell + gap);
    if (fig === null) {
      parts.push(`<rect x="${(x + 2).toFixed(1)}" y="${(y + 2).toFixed(1)}" width="${cell - 4}" height="${cell - 4}" rx="3" fill="none" stroke="var(--muted)" stroke-width="1.4" stroke-dasharray="4 4"></rect>`);
      parts.push(`<text x="${x + cell / 2}" y="${y + cell / 2 + 8}" text-anchor="middle" class="cat-matrix-question">?</text>`);
    } else {
      parts.push(catFigureInner(fig, cell, x, y));
    }
  });
  return `<svg class="cat-lanrt" data-cols="${cols}" viewBox="0 0 ${width.toFixed(1)} ${height.toFixed(1)}" aria-hidden="true">${parts.join("")}</svg>`;
}

const DOMINO_PIPS = {
  0: [], 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]],
  4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
  6: [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]],
  7: [[-1, -1], [-1, 0], [-1, 1], [0, 0], [1, -1], [1, 0], [1, 1]],
  8: [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]],
  9: [[-1, -1], [0, -1], [1, -1], [-1, 0], [0, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]
};

// One tile at (x, y) in units of U; o is "v" (a over b) or "h" (a left of b).
function catDominoTile(tile, U, px, py) {
  const vertical = tile.o !== "h";
  const w = vertical ? U : 2 * U;
  const h = vertical ? 2 * U : U;
  const parts = [];
  if (tile.blank) {
    parts.push(`<rect x="${px + 0.6}" y="${py + 0.6}" width="${w - 1.2}" height="${h - 1.2}" rx="${U * 0.12}" fill="none" stroke="var(--muted)" stroke-width="1.2" stroke-dasharray="3 3"></rect>`);
    parts.push(`<text x="${px + w / 2}" y="${py + h / 2}" text-anchor="middle" dominant-baseline="central" font-size="${U * 0.7}" fill="var(--muted)">?</text>`);
    return parts.join("");
  }
  parts.push(`<rect x="${px + 0.6}" y="${py + 0.6}" width="${w - 1.2}" height="${h - 1.2}" rx="${U * 0.12}" fill="none" stroke="var(--text)" stroke-width="1.3"></rect>`);
  parts.push(vertical
    ? `<line x1="${px + 0.6}" y1="${py + U}" x2="${px + w - 0.6}" y2="${py + U}" stroke="var(--text)" stroke-width="1.1"></line>`
    : `<line x1="${px + U}" y1="${py + 0.6}" x2="${px + U}" y2="${py + h - 0.6}" stroke="var(--text)" stroke-width="1.1"></line>`);
  const halves = vertical ? [[px + U / 2, py + U / 2, tile.a], [px + U / 2, py + 1.5 * U, tile.b]] : [[px + U / 2, py + U / 2, tile.a], [px + 1.5 * U, py + U / 2, tile.b]];
  for (const [cx, cy, value] of halves) {
    for (const [dx, dy] of DOMINO_PIPS[Math.max(0, Math.min(9, value))] ?? []) {
      const [ux, uy] = vertical ? [dx, dy] : [dy, dx];
      parts.push(`<circle cx="${(cx + ux * U * 0.27).toFixed(2)}" cy="${(cy + uy * U * 0.27).toFixed(2)}" r="${(U * 0.085).toFixed(2)}" fill="var(--text)"></circle>`);
    }
  }
  return parts.join("");
}

function catDominoSvg(domino, U = 26) {
  const ox = domino.ox ?? 0;
  const width = domino.w * U;
  const height = domino.h * U;
  const parts = domino.tiles.map((tile) => catDominoTile(tile, U, (tile.x + ox) * U, tile.y * U));
  return `<svg class="cat-domino" data-layout="${escapeHtml(domino.layout ?? "")}" viewBox="0 0 ${width} ${height}" aria-hidden="true">${parts.join("")}</svg>`;
}

function catDominoTileSvg(tile, U = 26) {
  return `<svg class="cat-domino-tile" viewBox="0 0 ${U} ${2 * U}" aria-hidden="true">${catDominoTile({ ...tile, o: "v" }, U, 0, 0)}</svg>`;
}

// ---------------------------------------------------------------------------
// OCD screening (self-report questionnaire)
// ---------------------------------------------------------------------------

let ocdAssessment = { index: 0, answers: [] };

function startOcdTest() {
  if (!requireAuth("Sign in to take this test.")) return;
  ocdAssessment = { index: 0, answers: Array(OCD_QUESTIONS.length).fill(undefined) };
  showAssessmentSection("ocd-run");
  renderOcdQuestion();
}

function renderOcdQuestion() {
  const [subscale, text] = OCD_QUESTIONS[ocdAssessment.index];
  const total = OCD_QUESTIONS.length;
  document.querySelector("#ocd-progress").textContent = `${ocdAssessment.index + 1} of ${total}`;
  document.querySelector("#ocd-progress-bar").style.width = `${((ocdAssessment.index + 1) / total) * 100}%`;
  document.querySelector("#ocd-section-label").textContent = OCD_SUBSCALE_LABELS[subscale] ?? "Daily impact";
  document.querySelector("#ocd-question-text").textContent = text;
  document.querySelector("#ocd-back-question").textContent = ocdAssessment.index === 0 ? "Cancel" : "Back";
  const container = document.querySelector("#ocd-rating-buttons");
  container.replaceChildren();
  OCD_RATING_LABELS.forEach((label, value) => {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.ocdRating = String(value);
    button.className = "adhd-rating-button";
    button.classList.toggle("selected", ocdAssessment.answers[ocdAssessment.index] === value);
    button.innerHTML = `<strong>${value}</strong><span>${label}</span>`;
    container.append(button);
  });
}

function answerOcdQuestion(value) {
  ocdAssessment.answers[ocdAssessment.index] = value;
  if (ocdAssessment.index === OCD_QUESTIONS.length - 1) {
    showOcdResult();
    return;
  }
  ocdAssessment.index += 1;
  renderOcdQuestion();
}

function showOcdResult() {
  const result = scoreOcdScreening({ answers: ocdAssessment.answers.map((value) => value ?? 0) });
  document.querySelector("#ocd-simple-score").textContent = String(result.simpleScore);
  document.querySelector("#ocd-simple-conclusion").textContent = result.simpleConclusion;
  document.querySelector("#ocd-subscale-grid").innerHTML = Object.entries(OCD_SUBSCALE_LABELS).map(([key, label]) => `
    <div><dt>${escapeHtml(label)}</dt><dd>${result.subscales[key]} / 12</dd></div>
  `).join("");
  showAssessmentSection("ocd-result");
}

// ---------------------------------------------------------------------------
// Focus test (sustained attention / go-no-go over digits)
// ---------------------------------------------------------------------------

let focusRun = null;
let focusTimerHandle = null;

function startFocusTest() {
  if (!requireAuth("Sign in to take this test.")) return;
  const config = createSustainedAttentionAssessmentConfig({ trialCount: 45, symbolMs: 1250, mistakePauseMs: 0 });
  focusRun = { config, trials: generateSustainedAttentionTrials(config), index: -1, results: [], responded: false, reactionMs: undefined };
  showAssessmentSection("focus-run");
  advanceFocusTrial();
}

function advanceFocusTrial() {
  stopFocusTimer();
  if (!focusRun) return;
  if (focusRun.index >= 0) {
    const trial = focusRun.trials[focusRun.index];
    focusRun.results.push({ ...trial, responded: focusRun.responded, reactionTimeMs: focusRun.reactionMs });
  }
  focusRun.index += 1;
  if (focusRun.index >= focusRun.trials.length) {
    finishFocusTest();
    return;
  }
  const trial = focusRun.trials[focusRun.index];
  focusRun.responded = false;
  focusRun.reactionMs = undefined;
  focusRun.shownAt = Date.now();
  document.querySelector("#focus-progress").textContent = `${focusRun.index + 1} / ${focusRun.trials.length}`;
  const stimulus = document.querySelector("#focus-stimulus");
  stimulus.textContent = trial.stimulus;
  stimulus.classList.toggle("focus-nogo-seen", false);
  focusTimerHandle = window.setTimeout(advanceFocusTrial, focusRun.config.symbolMs);
}

function stopFocusTimer() {
  if (focusTimerHandle) window.clearTimeout(focusTimerHandle);
  focusTimerHandle = null;
}

function handleFocusTap() {
  if (!focusRun || focusRun.index < 0 || focusRun.responded) return;
  focusRun.responded = true;
  focusRun.reactionMs = Date.now() - focusRun.shownAt;
  const stimulus = document.querySelector("#focus-stimulus");
  stimulus.classList.add("focus-tapped");
  window.setTimeout(() => stimulus.classList.remove("focus-tapped"), 140);
}

function finishFocusTest() {
  stopFocusTimer();
  if (!focusRun) return;
  const { config, results } = focusRun;
  focusRun = null;
  const score = scoreSustainedAttentionAssessment(config, results);
  const misses = results.filter((trial) => trial.isTarget && !trial.responded).length;
  const falseAlarms = results.filter((trial) => !trial.isTarget && trial.responded).length;
  document.querySelector("#focus-score").textContent = String(score.score ?? 0);
  document.querySelector("#focus-score-copy").textContent = "Sustained attention, out of 100";
  document.querySelector("#focus-accuracy").textContent = `${Math.round((score.components?.accuracy ?? 0) * 100)}%`;
  document.querySelector("#focus-misses").textContent = String(misses);
  document.querySelector("#focus-false-alarms").textContent = String(falseAlarms);
  const medianRt = score.components?.medianReactionTimeMs ?? 0;
  document.querySelector("#focus-median-rt").textContent = medianRt ? `${medianRt} ms` : "–";
  showAssessmentSection("focus-result");
}

// ---------------------------------------------------------------------------
// Memory test (spatial span on a 3x3 grid)
// ---------------------------------------------------------------------------

let memoryRun = null;
let memoryTimeouts = [];

function stopMemoryTimers() {
  for (const handle of memoryTimeouts) window.clearTimeout(handle);
  memoryTimeouts = [];
}

function memoryDelay(callback, ms) {
  memoryTimeouts.push(window.setTimeout(callback, ms));
}

function startMemoryTest() {
  if (!requireAuth("Sign in to take this test.")) return;
  const config = createSpatialSpanAssessmentConfig();
  memoryRun = {
    config,
    trials: generateSpatialSpanTrials(config),
    trialIndex: 0,
    results: [],
    consecutiveFailures: 0,
    phase: "idle",
    input: []
  };
  const grid = document.querySelector("#memory-grid");
  grid.innerHTML = Array.from({ length: config.gridSize * config.gridSize }, (_, index) => `
    <button type="button" class="memory-cell" data-memory-cell="${index}" aria-label="Tile ${index + 1}"></button>
  `).join("");
  showAssessmentSection("memory-run");
  playMemoryTrial();
}

function currentMemoryTrial() {
  return memoryRun?.trials[memoryRun.trialIndex] ?? null;
}

function playMemoryTrial() {
  stopMemoryTimers();
  const trial = currentMemoryTrial();
  if (!trial || memoryRun.consecutiveFailures >= memoryRun.config.consecutiveFailureLimit) {
    finishMemoryTest();
    return;
  }
  memoryRun.phase = "playback";
  memoryRun.input = [];
  document.querySelector("#memory-progress").textContent = `Span ${trial.span}`;
  document.querySelector("#memory-status").textContent = "Watch the sequence…";
  const { displayMs, gapMs } = memoryRun.config;
  trial.sequence.forEach((cellIndex, step) => {
    const startAt = 600 + step * (displayMs + gapMs);
    memoryDelay(() => litMemoryCell(cellIndex, true), startAt);
    memoryDelay(() => litMemoryCell(cellIndex, false), startAt + displayMs);
  });
  const playbackEnds = 600 + trial.sequence.length * (displayMs + gapMs) + 100;
  memoryDelay(() => {
    memoryRun.phase = "input";
    memoryRun.inputStartedAt = Date.now();
    document.querySelector("#memory-status").textContent = "Your turn — repeat the sequence.";
  }, playbackEnds);
}

function litMemoryCell(cellIndex, lit) {
  document.querySelector(`[data-memory-cell="${cellIndex}"]`)?.classList.toggle("lit", lit);
}

function handleMemoryCellTap(cellIndex) {
  if (!memoryRun || memoryRun.phase !== "input") return;
  const trial = currentMemoryTrial();
  litMemoryCell(cellIndex, true);
  memoryDelay(() => litMemoryCell(cellIndex, false), 180);
  memoryRun.input.push(cellIndex);
  const position = memoryRun.input.length - 1;
  const failed = trial.sequence[position] !== cellIndex;
  const complete = memoryRun.input.length === trial.sequence.length;
  if (!failed && !complete) return;
  memoryRun.phase = "between";
  const correct = !failed;
  memoryRun.results.push({
    ...trial,
    correct,
    reactionTimeMs: Date.now() - memoryRun.inputStartedAt
  });
  memoryRun.consecutiveFailures = correct ? 0 : memoryRun.consecutiveFailures + 1;
  document.querySelector("#memory-status").textContent = correct ? "Correct!" : "Not quite.";
  memoryRun.trialIndex += 1;
  memoryDelay(playMemoryTrial, 900);
}

function finishMemoryTest() {
  stopMemoryTimers();
  if (!memoryRun) return;
  const { config, results } = memoryRun;
  memoryRun = null;
  const score = scoreSpatialSpanAssessment(config, results);
  const longestAttempted = results.reduce((max, trial) => Math.max(max, trial.span), 0);
  document.querySelector("#memory-span").textContent = String(score.highestCorrectSpan ?? 0);
  document.querySelector("#memory-span-copy").textContent = "Longest sequence repeated correctly";
  document.querySelector("#memory-correct").textContent = `${score.correctTrials} of ${results.length}`;
  document.querySelector("#memory-longest").textContent = longestAttempted ? `Span ${longestAttempted}` : "–";
  showAssessmentSection("memory-result");
}

function showAdhdDetail() {
  showAssessmentSection(null);
  for (const id of assessmentIntroIds) {
    const node = document.querySelector(`#${id}`);
    if (node) node.hidden = true;
  }
  elements.adhdAssessmentIntro.hidden = true;
  elements.adhdAssessmentDetail.hidden = false;
  elements.adhdAssessmentRun.hidden = true;
  elements.adhdAssessmentResult.hidden = true;
  elements.adhdAssessmentHistory.hidden = true;
}

function showAdhdHistory() {
  elements.adhdAssessmentIntro.hidden = true;
  elements.adhdAssessmentDetail.hidden = true;
  elements.adhdAssessmentRun.hidden = true;
  elements.adhdAssessmentResult.hidden = true;
  elements.adhdAssessmentHistory.hidden = false;
  renderAdhdHistory();
}

function startAdhdAssessment() {
  adhdAssessment.index = 0;
  adhdAssessment.answers = [];
  adhdAssessment.context = [];
  elements.adhdAssessmentIntro.hidden = true;
  elements.adhdAssessmentDetail.hidden = true;
  elements.adhdAssessmentResult.hidden = true;
  elements.adhdAssessmentHistory.hidden = true;
  elements.adhdAssessmentRun.hidden = false;
  renderAdhdQuestion();
}

function goBackAdhdQuestion() {
  if (adhdAssessment.index === 0) {
    elements.adhdAssessmentRun.hidden = true;
    elements.adhdAssessmentDetail.hidden = false;
    return;
  }
  adhdAssessment.index -= 1;
  renderAdhdQuestion();
}

function renderAdhdQuestion() {
  const total = adhdQuestions.length + adhdContextQuestions.length;
  const isContextQuestion = adhdAssessment.index >= adhdQuestions.length;
  const questionIndex = isContextQuestion ? adhdAssessment.index - adhdQuestions.length : adhdAssessment.index;
  const [section, question, choices] = isContextQuestion ? adhdContextQuestions[questionIndex] : adhdQuestions[questionIndex];
  const currentAnswer = isContextQuestion ? adhdAssessment.context[questionIndex] : adhdAssessment.answers[questionIndex];

  elements.adhdProgress.textContent = `${adhdAssessment.index + 1} of ${total}`;
  elements.adhdProgressBar.style.width = `${((adhdAssessment.index + 1) / total) * 100}%`;
  elements.adhdSectionLabel.textContent = section;
  elements.adhdQuestionText.textContent = question;
  elements.backAdhdQuestion.textContent = adhdAssessment.index === 0 ? "Cancel" : "Back";
  elements.adhdRatingButtons.replaceChildren();

  (choices ?? adhdRatingLabels).forEach((label, value) => {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.adhdRating = String(value);
    button.className = "adhd-rating-button";
    button.classList.toggle("selected", currentAnswer === value);
    button.innerHTML = choices ? `<span>${label}</span>` : `<strong>${value}</strong><span>${label}</span>`;
    elements.adhdRatingButtons.append(button);
  });
}

function answerAdhdQuestion(value) {
  const isContextQuestion = adhdAssessment.index >= adhdQuestions.length;
  const answerIndex = isContextQuestion ? adhdAssessment.index - adhdQuestions.length : adhdAssessment.index;
  if (isContextQuestion) adhdAssessment.context[answerIndex] = value;
  else adhdAssessment.answers[answerIndex] = value;

  if (adhdAssessment.index === adhdQuestions.length + adhdContextQuestions.length - 1) {
    showAdhdResult();
    return;
  }
  adhdAssessment.index += 1;
  renderAdhdQuestion();
}

function showAdhdResult() {
  const result = scoreAdhdScreening({
    answers: adhdAssessment.answers,
    symptomsPresentSixMonths: adhdAssessment.context[0] === 1,
    symptomsBeforeAgeTwelve: adhdAssessment.context[1] === 1
  });
  saveAdhdAssessmentResult(result);
  renderAdhdResult(result);
  elements.adhdAssessmentRun.hidden = true;
  elements.adhdAssessmentResult.hidden = false;
}

function renderAdhdResult(result) {
  const profileLabels = {
    combined: "Combined symptom profile",
    inattentive: "Predominantly inattentive symptom profile",
    "hyperactive-impulsive": "Predominantly hyperactive-impulsive symptom profile",
    none: "No ADHD symptom profile flagged"
  };

  elements.adhdResultTitle.textContent = profileLabels[result.profile];
  elements.adhdResultSummary.textContent = result.meetsClinicalStyleScreen
    ? "Your responses meet this screen's symptom, impact, duration, and childhood-onset flags. A clinician can help determine what these symptoms mean for you."
    : "This screen did not meet every follow-up flag for a clinical-style result. Your answers can still be useful to discuss with a qualified clinician.";
  elements.adhdInattentionScore.textContent = `${result.inattentivePositive} / 18 positive`;
  elements.adhdHyperactiveScore.textContent = `${result.hyperactiveImpulsivePositive} / 21 positive`;
  elements.adhdImpactScore.textContent = `${result.functionalImpactAverage.toFixed(1)} / 4 average`;
  elements.adhdSimpleScore.textContent = `${result.simpleScore} / 100`;
  elements.adhdSimpleConclusion.textContent = result.simpleConclusion;
}

function loadAdhdAssessmentHistory() {
  try {
    const history = JSON.parse(localStorage.getItem(adhdHistoryStorageKey));
    return Array.isArray(history) ? history : [];
  } catch {
    return [];
  }
}

function saveAdhdAssessmentResult(result) {
  const history = loadAdhdAssessmentHistory();
  history.unshift({ id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`, completedAt: Date.now(), result });
  try {
    localStorage.setItem(adhdHistoryStorageKey, JSON.stringify(history.slice(0, 25)));
  } catch {
    // Keep the current result visible even when device storage is unavailable.
  }
}

function renderAdhdHistory() {
  const history = loadAdhdAssessmentHistory();
  elements.adhdHistoryList.replaceChildren();
  if (!history.length) {
    const empty = document.createElement("p");
    empty.className = "assessment-history-empty";
    empty.textContent = "No completed assessments yet.";
    elements.adhdHistoryList.append(empty);
    return;
  }

  history.forEach((entry) => {
    const item = document.createElement("article");
    item.className = "assessment-history-item";
    const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(entry.completedAt));
    item.innerHTML = `
      <div><span>${date}</span><strong>${escapeHtml(entry.result.simpleConclusion)} signal</strong></div>
      <b>${entry.result.simpleScore} / 100</b>
      <p>${entry.result.inattentivePositive} inattentive - ${entry.result.hyperactiveImpulsivePositive} hyperactive / impulsive</p>
    `;
    elements.adhdHistoryList.append(item);
  });
}

function toggleProfileDataPanel(panel) {
  const isTests = panel === "tests";
  const targetPanel = isTests ? elements.profileTestsPanel : elements.profileExercisesPanel;
  const targetButton = isTests ? elements.profileTestsToggle : elements.profileExercisesToggle;
  const otherPanel = isTests ? elements.profileExercisesPanel : elements.profileTestsPanel;
  const otherButton = isTests ? elements.profileExercisesToggle : elements.profileTestsToggle;
  const shouldOpen = targetPanel.hidden;

  targetPanel.hidden = !shouldOpen;
  otherPanel.hidden = true;
  elements.profileDataPanels.hidden = !shouldOpen;
  targetButton.classList.toggle("active", shouldOpen);
  otherButton.classList.remove("active");
  targetButton.setAttribute("aria-expanded", String(shouldOpen));
  otherButton.setAttribute("aria-expanded", "false");
  if (shouldOpen) renderStatistics();
  updateSegmentedControls();
}

let enterTimer = null;
// Marks the content area as freshly entered for one beat, so its cards can
// play their entrance once per page change — not on every re-render after.
function markPageEnter() {
  const content = document.querySelector(".app-content");
  if (!content) return;
  content.classList.remove("is-entering");
  void content.offsetWidth;
  content.classList.add("is-entering");
  if (enterTimer) window.clearTimeout(enterTimer);
  enterTimer = window.setTimeout(() => content.classList.remove("is-entering"), 900);
}

function setActiveTab(tab) {
  // Track the previous tab so a paywall bounce can return the user there.
  if (tab !== activeTabId) { previousTabId = activeTabId; activeTabId = tab; }
  markPageEnter();
  elements.sideNavButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.section === tab);
  });
  // "My brain" owns both the IQ test (assessments) and the profile (statistics),
  // so the one nav tab stays lit for either.
  const railTab = tab === "assessments" || tab === "statistics" ? "brain" : tab;
  document.querySelectorAll("[data-site-tab]").forEach((siteTab) => {
    siteTab.classList.toggle("active", siteTab.dataset.siteTab === railTab);
  });
  syncIqDue();
  const loginButton = document.querySelector("#site-login");
  if (loginButton) loginButton.textContent = authUser ? "Account" : "Log in";
  syncRailAccount();
  syncBrainHead();
  syncBrainChip(railTab);
  syncExtensionChip(railTab);
  syncCheckin();
  const mobileTabOrder = ["home", "exercises", "assessments", "statistics"];
  const activeIndex = Math.max(0, mobileTabOrder.indexOf(tab));
  elements.sideNav?.style.setProperty("--active-nav-shift", `${activeIndex * 100}%`);
  elements.sideNav?.style.setProperty("--active-nav-gap-shift", `${activeIndex * 5}px`);
  renderTopStatus();
  postNativeNavigationMessage({ type: "tab", tab });
  syncNativeNavigationChrome();
  // Cheap self-heal: the native bar may not have been listening at boot, so
  // re-assert badge state on every navigation rather than only once.
  syncUntakenIqTestNudge();
  syncRouteForTab(tab);
}

function installNativeNavigationBridge() {
  window.CogniNativeNav = {
    selectTab(tab) {
      const handlers = {
        home: showHome,
        assessments: showAssessments,
        exercises: showExerciseHub,
        statistics: showStatistics
      };
      handlers[tab]?.();
    }
  };

  window.addEventListener("cogni-native-nav-ready", () => {
    syncNativeNavigationChrome();
    syncUntakenIqTestNudge();
  });
  if (elements.appShell) {
    new MutationObserver(syncNativeNavigationChrome).observe(elements.appShell, {
      attributes: true,
      attributeFilter: ["class"]
    });
  }
  syncNativeNavigationChrome();
  syncUntakenIqTestNudge();
}

// Until the IQ test has been taken once it is nudged in two places: an attention
// dot on the Tests tab (so it is visible from anywhere), and a pulse on the test
// card itself (so it is obvious what to tap once you get there). Both are derived
// from the session history rather than a dismissed flag, so neither can get stuck.
// Taking the test clears them for good — this is a nudge, not a recurring alert.
function syncUntakenIqTestNudge() {
  const untaken = loadCatSessions().length === 0;
  postNativeNavigationMessage({ type: "badge", tab: "assessments", show: untaken });
  document.querySelector("#cat-intro")?.classList.toggle("needs-attention", untaken);
}

function syncNativeNavigationChrome() {
  const gameActive = elements.appShell?.classList.contains("game-active") ?? false;
  const sheetOpen = Boolean(document.querySelector("dialog[open]"));
  // Full-screen first-run flows: the native tab bar has no business there.
  const storyOnboarding = document.querySelector("#onboarding");
  const onboardingActive = Boolean(storyOnboarding && !storyOnboarding.hidden)
    || Boolean(document.querySelector(`#${profileOnboardingId}`));
  // The sign-in wall is a full-screen gate — the native tab bar must not sit over it.
  const signInWall = document.querySelector("#signin-first");
  const wallActive = Boolean(signInWall && !signInWall.hidden);
  postNativeNavigationMessage({ type: "chrome", hidden: gameActive || sheetOpen || onboardingActive || wallActive });
}

// Sheets cover the tab bar like native iOS modals: hide the glass nav while any dialog is open.
{
  const originalShowModal = HTMLDialogElement.prototype.showModal;
  HTMLDialogElement.prototype.showModal = function showModalWithNavSync(...args) {
    const result = originalShowModal.apply(this, args);
    syncNativeNavigationChrome();
    return result;
  };
  document.querySelectorAll("dialog").forEach((dialog) => {
    dialog.addEventListener("close", () => syncNativeNavigationChrome());
    if (!dialog.classList.contains("quit-dialog") && !dialog.classList.contains("settings-drawer")) enableSheetDragDismiss(dialog);
  });
}

function enableSheetDragDismiss(sheet) {
  let startY = 0;
  let dragY = 0;
  let dragging = false;

  sheet.addEventListener("touchstart", (event) => {
    if (sheet.scrollTop > 0) return;
    startY = event.touches[0].clientY;
    dragY = 0;
    dragging = true;
    sheet.style.transition = "none";
  }, { passive: true });

  sheet.addEventListener("touchmove", (event) => {
    if (!dragging) return;
    dragY = Math.max(0, event.touches[0].clientY - startY);
    sheet.style.transform = dragY ? `translateY(${dragY}px)` : "";
  }, { passive: true });

  const settle = () => {
    if (!dragging) return;
    dragging = false;
    sheet.style.transition = "transform 0.28s cubic-bezier(0.32, 0.72, 0.35, 1)";
    if (dragY > 110) {
      sheet.style.transform = "translateY(120%)";
      window.setTimeout(() => {
        sheet.close();
        sheet.style.transform = "";
        sheet.style.transition = "";
      }, 240);
    } else {
      sheet.style.transform = "";
      window.setTimeout(() => {
        sheet.style.transition = "";
      }, 300);
    }
  };
  sheet.addEventListener("touchend", settle);
  sheet.addEventListener("touchcancel", settle);
}

function postNativeNavigationMessage(payload) {
  try {
    window.webkit?.messageHandlers?.cogniNav?.postMessage(payload);
  } catch {
    // The native bridge only exists inside the iOS Capacitor shell.
  }
}

function openSocialLeaderboard() {
  if (!elements.socialLeaderboardDialog) return;
  renderSocialLeaderboard();
  refreshSocialHubFriends();
  if (typeof elements.socialLeaderboardDialog.showModal === "function" && !elements.socialLeaderboardDialog.open) {
    elements.socialLeaderboardDialog.showModal();
  }
}

function closeSocialLeaderboard() {
  elements.socialLeaderboardDialog?.close();
}

function renderSocialLeaderboard() {
  if (!elements.socialLeaderboardContent) return;
  if (!["all", "monthly"].includes(selectedLeaderboardTimeframe)) selectedLeaderboardTimeframe = "all";
  const userProfile = loadUserProfile();
  const xpProgress = loadXpProgress();
  const entries = buildLeaderboardEntries(userProfile, xpProgress, selectedLeaderboardTimeframe);
  const topThree = entries.slice(0, 3);

  elements.socialLeaderboardContent.innerHTML = `
    <section class="social-leaderboard-hero">
      <p class="exercise-type">Top 100</p>
      <h2>Leaderboards</h2>
      <p>Compare Cogni points across friends and global trainers.</p>
    </section>
    <div class="leaderboard-timeframe-switch" aria-label="Leaderboard timeframe">
      ${Object.entries(leaderboardTimeframeLabels).map(([key, label]) => `
        <button class="${selectedLeaderboardTimeframe === key ? "active" : ""}" data-leaderboard-timeframe="${key}" type="button">${label}</button>
      `).join("")}
    </div>
    <section class="leaderboard-podium" aria-label="Top 3">
      ${[topThree[1], topThree[0], topThree[2]].filter(Boolean).map((entry) => `
        <article class="${entry.rank === 1 ? "first" : ""} ${entry.isCurrentUser ? "current" : ""}">
          <span>#${entry.rank}</span>
          <strong>${escapeHtml(entry.handle)}</strong>
          <b>${Math.max(0, Math.round(entry.xp))} Cogni points</b>
        </article>
      `).join("")}
    </section>
    <section class="leaderboard-top100" aria-label="Top 100 leaderboard">
      ${entries.map((entry) => `
        <article class="leaderboard-row ${entry.isCurrentUser ? "current" : ""}">
          <span>${entry.rank}</span>
          <strong>${escapeHtml(entry.handle)}</strong>
          <em>${Math.max(0, Math.round(entry.xp))} Cogni points</em>
        </article>
      `).join("")}
    </section>
  `;
}

function renderSocialFriends(friends = [], expanded = false) {
  const handle = normalizeProfileHandle(loadUserProfile().handle);
  return friends.length
    ? friends.map((request) => {
      const friendHandle = request.fromHandle === handle ? request.toHandle : request.fromHandle;
      return `
        <article class="friend-list-item">
          <strong>${escapeHtml(friendHandle)}</strong>
          <span>Friend</span>
        </article>
      `;
    }).join("")
    : expanded
      ? `<article class="friends-empty-state">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2.5 20a5.5 5.5 0 0 1 11 0M12.5 19a4.5 4.5 0 0 1 9 0M4 4l16 16"/></svg>
          <strong>No friends yet</strong>
          <p>Add friends to compete and motivate each other.</p>
        </article>`
      : `<p class="friend-empty">No friends yet.</p>`;
}

function renderSocialIncomingRequests(incoming = []) {
  return incoming.length
    ? incoming.map((request) => `
      <article class="friend-list-item">
        <strong>${escapeHtml(request.fromHandle)}</strong>
        <div>
          <button type="button" data-social-friend-response="accept" data-friend-request-id="${escapeHtml(request.id)}">Accept</button>
          <button type="button" data-social-friend-response="decline" data-friend-request-id="${escapeHtml(request.id)}">Ignore</button>
        </div>
      </article>
    `).join("")
    : `<p class="friend-empty">No incoming requests.</p>`;
}

function renderSocialOutgoingRequests(outgoing = []) {
  return outgoing.length
    ? outgoing.map((request) => `
      <article class="friend-list-item">
        <strong>${escapeHtml(request.toHandle)}</strong>
        <span>Pending</span>
      </article>
    `).join("")
    : `<p class="friend-empty">No sent requests.</p>`;
}

function buildLeaderboardEntries(userProfile, xpProgress, timeframe = "all") {
  const handles = [
    "@neuroforge", "@synapse", "@mindstack", "@focuspilot", "@cortexclub", "@logicloop", "@patternist", "@fastsignal",
    "@memorylane", "@sharpbench", "@brainwave", "@reasonrush", "@streaksmith", "@quietfocus", "@mentalmodel", "@gridmind",
    "@recallpro", "@deepwork", "@speedcue", "@attention", "@clearpath", "@trialmaster", "@puzzleflow", "@nbacker"
  ];
  const generated = Array.from({ length: 100 }, (_, index) => ({
    handle: handles[index] ?? `@trainer${String(index + 1).padStart(2, "0")}`,
    xp: Math.max(120, leaderboardPreviewPoints(index, timeframe)),
    isCurrentUser: false
  }));
  const currentHandle = normalizeProfileHandle(userProfile.handle);
  const currentXp = timeframe === "monthly"
    ? xpForCurrentMonth(xpProgress)
    : Math.max(0, Math.round(xpProgress.totalXp));
  const withoutDuplicate = generated.filter((entry) => entry.handle !== currentHandle);
  withoutDuplicate.push({ handle: currentHandle, xp: currentXp, isCurrentUser: true });
  const ranked = withoutDuplicate
    .sort((a, b) => b.xp - a.xp || a.handle.localeCompare(b.handle))
    .slice(0, 100)
    .map((entry, index) => ({ ...entry, rank: index + 1 }));
  if (!ranked.some((entry) => entry.isCurrentUser)) {
    ranked[ranked.length - 1] = { handle: currentHandle, xp: currentXp, isCurrentUser: true, rank: 100 };
  }
  return ranked;
}

function leaderboardPreviewPoints(index, timeframe) {
  const allTime = 9800 - index * 88 - (index % 7) * 17;
  if (timeframe !== "monthly") return allTime;
  return Math.round(allTime * 0.28 + ((index * 37) % 190));
}

function showPlaceholderSection(section) {
  if (session.running || session.countingDown || mot.running || rrt.running || cct.running || ufov.running || ict.running) return;
  const copy = {
    daily: ["Daily", "Daily tasks, puzzles, and streak work will live here."],
    leaderboard: ["Leaderboard", "Progress rankings and competition systems will live here."],
    assessments: ["Assessments", "Formal cognitive tests and cooldown rules will live here."]
  };
  const [title, description] = copy[section] ?? ["Section", "This area is reserved for the next production system."];
  elements.appShell.classList.remove(...sectionResetClasses);
  elements.appShell.classList.add("placeholder-open");
  setActiveTab(section);
  elements.pageTitle.textContent = title;
  elements.pageLede.textContent = description;
  elements.placeholderTitle.textContent = title;
  elements.placeholderCopy.textContent = description;
}

function showRoutineNotice(message) {
  const emptyState = document.querySelector(".routine-empty");
  if (!emptyState) return;
  emptyState.querySelector("p").textContent = message;
}

function createEmptyRoutine() {
  return {
    id: `routine-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    name: "Focus stack",
    blocks: []
  };
}

function createRoutineBlock(exerciseId = "nback") {
  return {
    id: `block-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    exerciseId,
    timeMinutes: routineExerciseMeta[exerciseId]?.defaultMinutes ?? 3,
    trialCount: "",
    settings: defaultRoutineSettings(exerciseId)
  };
}

function defaultRoutineSettings(exerciseId) {
  const defaults = {
    nback: { n: 2, modalities: ["position", "color", "shape", "audio"], trialTimeMs: nBackTrialTimeLimits.defaultValue, matchChance: 25, interference: 20, feedback: "show", autoProgression: true },
    rrt: { premiseCount: 2, timerSeconds: 30, timerEnabled: true, vocabulary: "nonsense", useNouns: true, useAdjectives: false, visualNoise: 5, scrambleFactor: 80 },
    cct: { durationMinutes: 5, startingIntervalSeconds: 3, minimumIntervalSeconds: 0.5, adaptive: true, correctStepMs: 120, wrongStepMs: 220 },
    ict: { cueType: "arrows", stopProbability: 25, calibrationTrials: 8, fixationMs: 1000, stopSignalDelayMs: 0, stopSignalStepMs: 50, stopSignalMode: "triangle", softDeadlineMs: 1200 },
    mot: { targetCount: 4, blueDistractors: 4, coloredDistractors: 0, ballSpeed: 0.25, ballSize: 1.8, trackingDurationMs: 7500, highlightDurationMs: 1800, autoContinue: true },
    ufov: { trialCount: 16, stimulusDurationMs: 900, minStimulusDurationMs: 180, distractors: 20, autoProgression: true }
  };
  return structuredClone(defaults[exerciseId] ?? {});
}

function openRoutineBuilder(routine = null) {
  routineDraft = routine ? structuredClone(routine) : createEmptyRoutine();
  if (!routineDraft.blocks.length) routineDraft.blocks.push(createRoutineBlock("nback"));
  elements.routineDialogTitle.textContent = routine ? "Edit playlist" : "Create playlist";
  elements.deleteRoutine.hidden = !routine;
  resetRoutineSaveButton();
  renderRoutineDraft();
  if (typeof elements.routineDialog.showModal === "function") {
    elements.routineDialog.showModal();
  }
}

function openRoutineLoader() {
  renderRoutineList();
  if (typeof elements.routineLoadDialog?.showModal === "function") {
    elements.routineLoadDialog.showModal();
    return;
  }
  showRoutineNotice(loadRoutines().length ? "Choose a saved playlist below." : "No playlists created yet.");
}

function closeRoutineLoadDialog() {
  elements.routineLoadDialog?.close();
}

function closeRoutineDialog() {
  elements.routineDialog.close();
  resetRoutineSaveButton();
}

function addRoutineBlock(exerciseId) {
  routineDraft.blocks.push(createRoutineBlock(exerciseId));
  renderRoutineDraft();
}

function renderRoutineDraft() {
  elements.routineName.value = routineDraft.name ?? "";
  elements.routineEstimatedTotal.textContent = formatRoutineDuration(estimateRoutineSeconds(routineDraft));
  elements.routineBlockList.innerHTML = routineDraft.blocks.length
    ? routineDraft.blocks.map((block, index) => routineBlockTemplate(block, index)).join("")
    : `<div class="routine-block-empty">Add an exercise to start building the playlist.</div>`;
}

function routineBlockTemplate(block, index) {
  const meta = routineExerciseMeta[block.exerciseId] ?? routineExerciseMeta.nback;
  return `
    <article class="routine-block" data-block-id="${escapeHtml(block.id)}" draggable="true">
      <div class="routine-block-header">
        <div class="routine-block-title">
          <button class="routine-drag-handle" type="button" aria-label="Drag ${escapeHtml(meta.label)} block" title="Drag to reorder">::</button>
          <div>
            <strong>${index + 1}. ${escapeHtml(meta.label)}</strong>
            <span data-routine-block-estimate>${formatRoutineDuration(estimateRoutineBlockSeconds(block))}</span>
          </div>
        </div>
        <div class="routine-block-actions">
          <button class="routine-icon-button" type="button" data-routine-action="toggle-settings" aria-label="Edit ${escapeHtml(meta.label)} settings">${routineIcon("edit")}</button>
          <button class="routine-icon-button" type="button" data-routine-action="duplicate" aria-label="Duplicate ${escapeHtml(meta.label)} block">${routineIcon("duplicate")}</button>
          <button class="routine-icon-button" type="button" data-routine-action="remove" aria-label="Remove ${escapeHtml(meta.label)} block">${routineIcon("trash")}</button>
        </div>
      </div>
      <details class="routine-settings">
        <summary>Edit block</summary>
        <div class="routine-settings-grid">
          ${routineSettingsTemplate(block)}
        </div>
      </details>
    </article>
  `;
}

function routineIcon(name) {
  const icons = {
    edit: `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>`,
    duplicate: `<svg aria-hidden="true" viewBox="0 0 24 24"><rect width="13" height="13" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V5c0-1.1.9-2 2-2h9c1.1 0 2 .9 2 2"/></svg>`,
    trash: `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v5"/><path d="M14 11v5"/></svg>`
  };
  return icons[name] ?? "";
}

function routineSettingsTemplate(block) {
  const settings = block.settings ?? {};
  const baseControls = routineBaseSettingsTemplate(block);
  if (routineExerciseMeta[block.exerciseId]?.mini) return baseControls;
  if (block.exerciseId === "nback") {
    const modalities = settings.modalities ?? [];
    return `
      ${baseControls}
      <label><span>N level</span><input data-setting-field="n" type="number" min="1" max="8" value="${settings.n ?? 2}"></label>
      <label><span>Trial time</span><input data-setting-field="trialTimeMs" type="number" min="${nBackTrialTimeLimits.min}" max="${nBackTrialTimeLimits.max}" step="100" value="${settings.trialTimeMs ?? nBackTrialTimeLimits.defaultValue}"></label>
      <label><span>Match chance</span><input data-setting-field="matchChance" type="number" min="5" max="60" step="5" value="${settings.matchChance ?? 25}"></label>
      <label><span>Interference</span><input data-setting-field="interference" type="number" min="0" max="60" step="5" value="${settings.interference ?? 20}"></label>
      <label><span>Feedback</span><select data-setting-field="feedback"><option value="show" ${settings.feedback !== "hide" ? "selected" : ""}>Show</option><option value="hide" ${settings.feedback === "hide" ? "selected" : ""}>Hide</option></select></label>
      <label><span>Progression</span><select data-setting-field="autoProgression"><option value="true" ${settings.autoProgression !== false ? "selected" : ""}>On</option><option value="false" ${settings.autoProgression === false ? "selected" : ""}>Off</option></select></label>
      <div class="routine-setting-checks">
        ${["position", "color", "shape", "audio"].map((item) => (
          `<label><input data-setting-modality="${item}" type="checkbox" ${modalities.includes(item) ? "checked" : ""}> ${item}</label>`
        )).join("")}
      </div>
    `;
  }
  if (block.exerciseId === "rrt") {
    return `
      ${baseControls}
      <label><span>Premises</span><input data-setting-field="premiseCount" type="number" min="2" max="6" value="${settings.premiseCount ?? 2}"></label>
      <label><span>Timer sec</span><input data-setting-field="timerSeconds" type="number" min="5" max="120" value="${settings.timerSeconds ?? 30}"></label>
      <label><span>Timer</span><select data-setting-field="timerEnabled"><option value="true" ${settings.timerEnabled !== false ? "selected" : ""}>On</option><option value="false" ${settings.timerEnabled === false ? "selected" : ""}>Off</option></select></label>
      <label><span>Vocabulary</span><select data-setting-field="vocabulary"><option value="nonsense" ${settings.vocabulary === "nonsense" ? "selected" : ""}>Nonsense</option><option value="meaningful" ${settings.vocabulary === "meaningful" ? "selected" : ""}>Meaningful</option><option value="emoji" ${settings.vocabulary === "emoji" ? "selected" : ""}>Emoji</option></select></label>
      <label><span>Visual noise</span><input data-setting-field="visualNoise" type="number" min="0" max="20" value="${settings.visualNoise ?? 5}"></label>
      <label><span>Scramble</span><input data-setting-field="scrambleFactor" type="number" min="0" max="100" value="${settings.scrambleFactor ?? 80}"></label>
    `;
  }
  if (block.exerciseId === "cct") {
    return `
      ${baseControls}
      <label><span>Duration</span><input data-setting-field="durationMinutes" type="number" min="0.5" max="60" step="0.5" value="${settings.durationMinutes ?? 5}"></label>
      <label><span>Start interval</span><input data-setting-field="startingIntervalSeconds" type="number" min="0.5" max="10" step="0.5" value="${settings.startingIntervalSeconds ?? 3}"></label>
      <label><span>Min interval</span><input data-setting-field="minimumIntervalSeconds" type="number" min="0.5" max="10" step="0.5" value="${settings.minimumIntervalSeconds ?? 0.5}"></label>
      <label><span>Adaptive</span><select data-setting-field="adaptive"><option value="true" ${settings.adaptive !== false ? "selected" : ""}>On</option><option value="false" ${settings.adaptive === false ? "selected" : ""}>Off</option></select></label>
      <label><span>Correct step</span><input data-setting-field="correctStepMs" type="number" min="0" max="1000" step="20" value="${settings.correctStepMs ?? 120}"></label>
      <label><span>Wrong step</span><input data-setting-field="wrongStepMs" type="number" min="0" max="1500" step="20" value="${settings.wrongStepMs ?? 220}"></label>
    `;
  }
  if (block.exerciseId === "ict") {
    return `
      ${baseControls}
      <label><span>Cue type</span><select data-setting-field="cueType"><option value="arrows" ${settings.cueType !== "food" ? "selected" : ""}>Arrows</option><option value="food" ${settings.cueType === "food" ? "selected" : ""}>Food cues</option></select></label>
      <label><span>Stop %</span><input data-setting-field="stopProbability" type="number" min="5" max="50" step="5" value="${settings.stopProbability ?? 25}"></label>
      <label><span>Calibration</span><input data-setting-field="calibrationTrials" type="number" min="0" max="40" value="${settings.calibrationTrials ?? 8}"></label>
      <label><span>Fixation</span><input data-setting-field="fixationMs" type="number" min="100" max="2000" step="50" value="${settings.fixationMs ?? 500}"></label>
      <label><span>Initial SSD</span><input data-setting-field="stopSignalDelayMs" type="number" min="80" max="900" step="10" value="${settings.stopSignalDelayMs ?? 250}"></label>
      <label><span>SSD step</span><input data-setting-field="stopSignalStepMs" type="number" min="10" max="150" step="10" value="${settings.stopSignalStepMs ?? 50}"></label>
      <label><span>Stop signal</span><select data-setting-field="stopSignalMode"><option value="triangle" ${settings.stopSignalMode !== "text" && settings.stopSignalMode !== "sound" ? "selected" : ""}>Triangle</option><option value="text" ${settings.stopSignalMode === "text" ? "selected" : ""}>STOP text</option><option value="sound" ${settings.stopSignalMode === "sound" ? "selected" : ""}>Sound</option></select></label>
      <label><span>Deadline</span><input data-setting-field="softDeadlineMs" type="number" min="350" max="3000" step="50" value="${settings.softDeadlineMs ?? 1200}"></label>
    `;
  }
  if (block.exerciseId === "mot") {
    return `
      ${baseControls}
      <label><span>Targets</span><input data-setting-field="targetCount" type="number" min="1" max="12" value="${settings.targetCount ?? 4}"></label>
      <label><span>Blue distractors</span><input data-setting-field="blueDistractors" type="number" min="0" max="30" value="${settings.blueDistractors ?? 4}"></label>
      <label><span>Color distractors</span><input data-setting-field="coloredDistractors" type="number" min="0" max="30" value="${settings.coloredDistractors ?? 0}"></label>
      <label><span>Speed</span><input data-setting-field="ballSpeed" type="number" min="0.05" max="1.5" step="0.01" value="${settings.ballSpeed ?? 0.25}"></label>
      <label><span>Ball size</span><input data-setting-field="ballSize" type="number" min="0.6" max="4" step="0.1" value="${settings.ballSize ?? 1.8}"></label>
      <label><span>Track ms</span><input data-setting-field="trackingDurationMs" type="number" min="2500" max="20000" step="500" value="${settings.trackingDurationMs ?? 7500}"></label>
      <label><span>Highlight ms</span><input data-setting-field="highlightDurationMs" type="number" min="500" max="5000" step="100" value="${settings.highlightDurationMs ?? 1800}"></label>
      <label><span>Flow</span><select data-setting-field="autoContinue"><option value="true" ${settings.autoContinue !== false ? "selected" : ""}>Auto</option><option value="false" ${settings.autoContinue === false ? "selected" : ""}>Manual</option></select></label>
    `;
  }
  return `
    ${baseControls}
    <label><span>Trials</span><input data-setting-field="trialCount" type="number" min="4" max="80" value="${settings.trialCount ?? 16}"></label>
    <label><span>Duration ms</span><input data-setting-field="stimulusDurationMs" type="number" min="120" max="1600" step="20" value="${settings.stimulusDurationMs ?? 900}"></label>
    <label><span>Min duration</span><input data-setting-field="minStimulusDurationMs" type="number" min="80" max="1000" step="20" value="${settings.minStimulusDurationMs ?? 180}"></label>
    <label><span>Distractors</span><input data-setting-field="distractors" type="number" min="0" max="80" value="${settings.distractors ?? 20}"></label>
    <label><span>Progression</span><select data-setting-field="autoProgression"><option value="true" ${settings.autoProgression !== false ? "selected" : ""}>On</option><option value="false" ${settings.autoProgression === false ? "selected" : ""}>Off</option></select></label>
  `;
}

function routineBaseSettingsTemplate(block) {
  const exercisePicker = `
    <label>
      <span>Exercise</span>
      <select data-routine-field="exerciseId">
        ${Object.entries(routineExerciseMeta).map(([id, item]) => (
          `<option value="${id}" ${id === block.exerciseId ? "selected" : ""}>${escapeHtml(item.label)}</option>`
        )).join("")}
      </select>
    </label>
  `;
  // Mini games run a fixed full round; time and trial counts don't apply.
  if (routineExerciseMeta[block.exerciseId]?.mini) {
    return `${exercisePicker}<p class="routine-mini-note">Runs one full round.</p>`;
  }
  return `
    ${exercisePicker}
    <label>
      <span>Time amount</span>
      <input data-routine-field="timeMinutes" type="number" min="0" max="180" step="0.5" value="${escapeHtml(block.timeMinutes)}" placeholder="minutes">
    </label>
    <label>
      <span>Trial amount</span>
      <input data-routine-field="trialCount" type="number" min="0" max="300" step="1" value="${escapeHtml(block.trialCount)}" placeholder="optional">
    </label>
  `;
}

function handleRoutineBlockInput(event) {
  const blockElement = event.target.closest("[data-block-id]");
  if (!blockElement) return;
  const block = routineDraft.blocks.find((item) => item.id === blockElement.dataset.blockId);
  if (!block) return;
  if (event.target.dataset.routineField) {
    const field = event.target.dataset.routineField;
    if (field === "exerciseId") {
      block.exerciseId = event.target.value;
      block.settings = defaultRoutineSettings(block.exerciseId);
      renderRoutineDraft();
      return;
    } else {
      block[field] = event.target.value;
    }
    refreshRoutineEstimateOnly();
    return;
  }
  if (event.target.dataset.settingField) {
    block.settings[event.target.dataset.settingField] = parseRoutineSettingValue(event.target.value);
    refreshRoutineEstimateOnly();
    return;
  }
  if (event.target.dataset.settingModality) {
    const selected = new Set(block.settings.modalities ?? []);
    if (event.target.checked) selected.add(event.target.dataset.settingModality);
    else selected.delete(event.target.dataset.settingModality);
    block.settings.modalities = [...selected];
    refreshRoutineEstimateOnly();
  }
}

function handleRoutineBlockClick(event) {
  const action = event.target.closest("[data-routine-action]")?.dataset.routineAction;
  if (!action) return;
  const blockElement = event.target.closest("[data-block-id]");
  const index = routineDraft.blocks.findIndex((item) => item.id === blockElement?.dataset.blockId);
  if (index < 0) return;
  if (action === "toggle-settings") {
    const details = blockElement.querySelector(".routine-settings");
    if (details) details.open = !details.open;
    return;
  }
  if (action === "remove") routineDraft.blocks.splice(index, 1);
  if (action === "duplicate") routineDraft.blocks.splice(index + 1, 0, structuredClone({ ...routineDraft.blocks[index], id: `block-${Date.now()}-${Math.random().toString(16).slice(2)}` }));
  renderRoutineDraft();
}

function refreshRoutineEstimateOnly() {
  elements.routineEstimatedTotal.textContent = formatRoutineDuration(estimateRoutineSeconds(routineDraft));
  elements.routineBlockList.querySelectorAll("[data-block-id]").forEach((blockElement) => {
    const block = routineDraft.blocks.find((item) => item.id === blockElement.dataset.blockId);
    const estimate = blockElement.querySelector("[data-routine-block-estimate]");
    if (block && estimate) estimate.textContent = formatRoutineDuration(estimateRoutineBlockSeconds(block));
  });
}

function handleRoutineBlockDragStart(event) {
  const blockElement = event.target.closest("[data-block-id]");
  if (!blockElement) return;
  event.dataTransfer.effectAllowed = "move";
  event.dataTransfer.setData("text/plain", blockElement.dataset.blockId);
  blockElement.classList.add("dragging");
}

function handleRoutineBlockDragOver(event) {
  const target = event.target.closest("[data-block-id]");
  if (!target) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = "move";
  elements.routineBlockList.querySelectorAll(".routine-block").forEach((block) => {
    block.classList.toggle("drag-over", block === target);
  });
}

function handleRoutineBlockDrop(event) {
  const target = event.target.closest("[data-block-id]");
  const sourceId = event.dataTransfer.getData("text/plain");
  if (!target || !sourceId || target.dataset.blockId === sourceId) return;
  event.preventDefault();
  const fromIndex = routineDraft.blocks.findIndex((item) => item.id === sourceId);
  const toIndex = routineDraft.blocks.findIndex((item) => item.id === target.dataset.blockId);
  if (fromIndex < 0 || toIndex < 0) return;
  const [moved] = routineDraft.blocks.splice(fromIndex, 1);
  routineDraft.blocks.splice(toIndex, 0, moved);
  renderRoutineDraft();
}

function handleRoutineBlockDragEnd() {
  elements.routineBlockList.querySelectorAll(".routine-block").forEach((block) => {
    block.classList.remove("dragging", "drag-over");
  });
}

function handleSavedRoutineClick(event) {
  const action = event.target.closest("[data-routine-action]")?.dataset.routineAction;
  if (action === "create") { document.querySelector("#routine-load-create")?.click(); return; }
  const id = event.target.closest("[data-routine-id]")?.dataset.routineId;
  if (!action || !id) return;
  const routine = routinePresets().find((item) => item.id === id) ?? loadRoutines().find((item) => item.id === id);
  if (!routine) return;
  if (routine.preset && action !== "play") return;
  if (action === "play") {
    closeRoutineLoadDialog();
    startRoutine(routine);
    return;
  }
  if (action === "edit") {
    closeRoutineLoadDialog();
    openRoutineBuilder(routine);
  }
}

function saveRoutineDraft() {
  elements.saveRoutine.disabled = true;
  elements.saveRoutine.classList.add("routine-save-confirmed");
  elements.saveRoutine.textContent = "Saved";
  const routines = loadRoutines();
  const normalized = {
    ...routineDraft,
    name: elements.routineName.value.trim() || "Untitled playlist",
    updatedAt: new Date().toISOString()
  };
  const existingIndex = routines.findIndex((item) => item.id === normalized.id);
  if (existingIndex >= 0) routines[existingIndex] = normalized;
  else routines.unshift(normalized);
  saveRoutines(routines);
  routineDraft = structuredClone(normalized);
  renderRoutineList();
  renderRoutineDraft();
  window.setTimeout(() => {
    closeRoutineDialog();
  }, 220);
}

function resetRoutineSaveButton() {
  elements.saveRoutine.disabled = false;
  elements.saveRoutine.classList.remove("routine-save-confirmed");
  elements.saveRoutine.textContent = "Save Playlist";
}

function deleteRoutineDraft() {
  saveRoutines(loadRoutines().filter((item) => item.id !== routineDraft.id));
  closeRoutineDialog();
  renderRoutineList();
}

function renderRoutineList() {
  if (!elements.routineList || !elements.routineEmpty) return;
  const routines = loadRoutines();
  const presets = routinePresets();
  elements.routineEmpty.hidden = true;
  // Cards in the Exercises page's grammar: tags, title, one dim line, a footer
  // strip. The whole card plays; own playlists keep an Edit in the footer.
  const blockNames = (routine) => (routine.blocks ?? []).map((block) => routineExerciseMeta[block.exerciseId]?.label ?? block.exerciseId);
  const card = (routine) => {
    const count = (routine.blocks ?? []).length;
    const minutes = routine.preset ? `${routine.durationMinutes} min` : formatRoutineDuration(estimateRoutineSeconds(routine));
    const copy = routine.preset ? (routine.blurb ?? "") : (count ? blockNames(routine).join(" · ") : "Nothing in this playlist yet.");
    return `
    <article class="routine-card opp-card${routine.preset ? " is-preset" : ""}" data-routine-id="${escapeHtml(routine.id)}" data-routine-action="play" role="button" tabindex="0" aria-label="${routine.preset ? "Start" : "Play"} ${escapeHtml(routine.name)}">
      <div class="opp-body">
        <div class="opp-tags">
          <span class="opp-tag"><i class="lib-ic ${routine.preset ? "lib-ic-preset" : "lib-ic-yours"}"></i>${routine.preset ? "Preset" : "Yours"}</span>
          <span class="opp-sep"></span>
          <span class="opp-tag"><i class="lib-ic lib-ic-stack"></i>${count} exercise${count === 1 ? "" : "s"}</span>
        </div>
        <h2>${escapeHtml(routine.name)}</h2>
        <p>${escapeHtml(copy)}</p>
      </div>
      <div class="opp-foot">
        <span class="opp-foot-label"><i class="lib-ic lib-ic-time"></i>${escapeHtml(minutes)}</span>
        ${routine.preset ? "" : '<button class="opp-act opp-act-quiet" type="button" data-routine-action="edit">Edit</button>'}
        <span class="opp-act">${routine.preset ? "Start" : "Play"}</span>
      </div>
    </article>`;
  };
  const createCard = `
    <article class="routine-card opp-card opp-card-create" role="button" tabindex="0" data-routine-action="create" aria-label="Create new playlist">
      <div class="opp-body">
        <div class="opp-tags"><span class="opp-tag"><i class="lib-ic lib-ic-yours"></i>Yours</span></div>
        <h2>+ Create new playlist</h2>
        <p>Stack exercises into a repeatable training block.</p>
      </div>
      <div class="opp-foot"><span class="opp-foot-label">Pick exercises, set the time, save it</span></div>
    </article>`;
  elements.routineList.innerHTML = `
    <div class="routine-group">
      <p class="routine-group-label">Presets</p>
      <div class="opp-grid">${presets.map(card).join("")}</div>
    </div>
    <div class="routine-group">
      <p class="routine-group-label">Yours</p>
      <div class="opp-grid">${routines.map(card).join("")}${createCard}</div>
    </div>`;
}

function isDailyDetoxDoneToday() {
  try {
    return localStorage.getItem(dailyDetoxDoneStorageKey) === localDateKey();
  } catch {
    return false;
  }
}

function markDailyDetoxDone() {
  try {
    localStorage.setItem(dailyDetoxDoneStorageKey, localDateKey());
  } catch {
    // Detox completion is local-first until account sync exists.
  }
}

function buildDailyDetoxRoutine() {
  // Four short classic blocks (ten minutes) plus one round of each mini
  // game (about five), always at the easiest settings.
  const minutesByExercise = { nback: 3, rrt: 3, cct: 2, ict: 2 };
  const blocks = ["nback", "rrt", "cct", "ict", "gridmemory", "seqrecall", "numrecall", "verbal", "reaction"].map((exerciseId) => {
    const block = createRoutineBlock(exerciseId);
    if (minutesByExercise[exerciseId]) block.timeMinutes = minutesByExercise[exerciseId];
    if (dailyDetoxEasySettings[exerciseId]) {
      block.settings = { ...block.settings, ...dailyDetoxEasySettings[exerciseId] };
    }
    return block;
  });
  return { id: "daily-detox", name: "Daily detox", preset: true, durationMinutes: DAILY_DETOX_MINUTES, blurb: "Every exercise once, easiest settings. A short reset for the day.", blocks };
}

function routinePresets() {
  return [buildDailyDetoxRoutine()];
}

function startRoutine(routine) {
  if (!requireAuth("Create a free account to start training.")) return;
  if (session.running || session.countingDown || mot.running || rrt.running || cct.running || ufov.running || ict.running) return;
  const blocks = (routine.blocks ?? [])
    .filter((block) => ["nback", "rrt", "cct", "ict"].includes(block.exerciseId) || routineExerciseMeta[block.exerciseId]?.mini)
    .map((block) => ({
      ...block,
      settings: {
        ...defaultRoutineSettings(block.exerciseId),
        ...(block.settings ?? {})
      }
    }));
  if (!blocks.length) {
    showRoutineNotice("Add a playable exercise to this playlist first.");
    return;
  }
  if (elements.routineDialog.open) closeRoutineDialog();
  activeRoutineRun = {
    id: routine.id,
    name: routine.name || "Playlist",
    blocks,
    index: 0,
    waitingForSummary: false,
    // Plan steps pass one: it runs instead of landing on the Exercises hub.
    onComplete: typeof routine.onComplete === "function" ? routine.onComplete : null
  };
  startNextRoutineBlock();
}

function startNextRoutineBlock() {
  if (!activeRoutineRun) return;
  if (activeRoutineRun.index >= activeRoutineRun.blocks.length) {
    const finished = activeRoutineRun;
    activeRoutineRun = null;
    if (finished.id === "daily-detox") markDailyDetoxDone();
    if (finished.onComplete) { finished.onComplete(finished); return; }
    showExerciseHub();
    elements.pageLede.textContent = `${finished.name} complete.`;
    return;
  }

  const block = activeRoutineRun.blocks[activeRoutineRun.index];
  activeRoutineRun.index += 1;
  // Mini blocks run one full round in the mini overlay, then continue.
  if (routineExerciseMeta[block.exerciseId]?.mini) {
    const overlay = document.querySelector("#mini-ex");
    if (overlay) overlay.hidden = false;
    runMiniGame(block.exerciseId);
    return;
  }
  openExerciseById(block.exerciseId);
  applyRoutineBlockSettings(block);
  if (block.exerciseId === "nback") startSession();
  if (block.exerciseId === "rrt") startRrtSession();
  if (block.exerciseId === "cct") startCctSession();
  if (block.exerciseId === "ict") startIctSession();
}

function handleRoutineExerciseFinished({ waitForSummary = false } = {}) {
  if (!activeRoutineRun) return;
  if (waitForSummary) {
    activeRoutineRun.waitingForSummary = true;
    return;
  }
  window.setTimeout(startNextRoutineBlock, 650);
}

function handleSessionSummaryClose() {
  showPendingSessionCoinFloat();
  if (!activeRoutineRun?.waitingForSummary) return;
  activeRoutineRun.waitingForSummary = false;
  startNextRoutineBlock();
}

// Coins earned by the just-finished session float up when the player exits
// the summary (or lands back on the hub after quitting mid-session).
function showPendingSessionCoinFloat() {
  // Coin system removed from the product; just clear any pending amount.
  pendingSessionCoinFloat = 0;
}

function stopRoutineRun() {
  activeRoutineRun = null;
}

function applyRoutineBlockSettings(block) {
  const settings = {
    ...defaultRoutineSettings(block.exerciseId),
    ...(block.settings ?? {})
  };
  if (block.exerciseId === "nback") applyRoutineNBackSettings(block, settings);
  if (block.exerciseId === "rrt") applyRoutineRrtSettings(block, settings);
  if (block.exerciseId === "cct") applyRoutineCctSettings(block, settings);
  if (block.exerciseId === "ict") applyRoutineIctSettings(block, settings);
}

function routineTrialCount(block, secondsPerTrial, min, max) {
  const explicitTrials = Number(block.trialCount);
  if (Number.isFinite(explicitTrials) && explicitTrials > 0) return clampNumber(explicitTrials, min, max);
  const minutes = Number(block.timeMinutes);
  if (Number.isFinite(minutes) && minutes > 0) return clampNumber(Math.round((minutes * 60) / secondsPerTrial), min, max);
  return min;
}

function applyRoutineNBackSettings(block, settings) {
  const trialTimeMs = clampNumber(settings.trialTimeMs ?? nBackTrialTimeLimits.defaultValue, nBackTrialTimeLimits.min, nBackTrialTimeLimits.max);
  elements.nLevel.value = clampNumber(settings.n ?? 2, 1, 8);
  elements.trialTime.value = trialTimeMs;
  elements.sessionTimer.value = clampNumber(block.timeMinutes || routineExerciseMeta.nback.defaultMinutes, 0.5, 60);
  elements.trialCount.value = routineTrialCount(block, trialTimeMs / 1000, 12, 2400);
  elements.matchChance.value = clampNumber(settings.matchChance ?? 25, 5, 60);
  elements.interference.value = clampNumber(settings.interference ?? 20, 0, 60);
  elements.feedbackMode.value = settings.feedback === "hide" ? "hide" : "show";
  elements.autoProgression.checked = settings.autoProgression !== false;
  const modalities = new Set(settings.modalities?.length ? settings.modalities : ["position"]);
  elements.modalityInputs.forEach((input) => {
    input.checked = modalities.has(input.dataset.modality);
  });
  syncSettingLabels();
  updateFeedbackVisibility();
  updateResponseButtons();
}

function applyRoutineRrtSettings(block, settings) {
  elements.rrtPremiseCount.value = clampNumber(settings.premiseCount ?? 2, 2, 6);
  elements.rrtTimerEnabled.checked = settings.timerEnabled !== false;
  elements.rrtTimerSeconds.value = clampNumber(settings.timerSeconds ?? 30, 5, 90);
  elements.rrtSessionMinutes.value = clampNumber(block.timeMinutes || routineExerciseMeta.rrt.defaultMinutes, 0.5, 60);
  elements.rrtTrialCount.value = routineTrialCount(block, Number(elements.rrtTimerSeconds.value), 1, 60);
  elements.rrtAutoProgression.checked = settings.autoProgression !== false;
  elements.rrtVisualNoise.value = clampNumber(settings.visualNoise ?? settings.visualNoiseSplits ?? 5, 0, 20);
  elements.rrtScrambleFactor.value = clampNumber(settings.scrambleFactor ?? 80, 0, 100);
  setRrtVocabularyEnabled("garbage", false);
  setRrtVocabularyEnabled("meaningful", false);
  setRrtVocabularyEnabled("emoji", false);
  setRrtVocabularyEnabled(settings.vocabulary === "meaningful" ? "meaningful" : settings.vocabulary === "emoji" ? "emoji" : "garbage", true);
  elements.rrtUseVoronoiEmoji.checked = Boolean(settings.voronoiEmoji);
  ensureRrtHasActiveObject();
  ensureRrtHasActiveMode();
  syncRrtSettingLabels();
}

function applyRoutineCctSettings(block, settings) {
  elements.cctDuration.value = clampNumber(block.timeMinutes || settings.durationMinutes || routineExerciseMeta.cct.defaultMinutes, 0.5, 60);
  elements.cctStartInterval.value = clampNumber(settings.startingIntervalSeconds ?? 3, 0.5, 10);
  elements.cctMinInterval.value = clampNumber(settings.minimumIntervalSeconds ?? 0.5, 0.5, 10);
  elements.cctAdaptive.checked = settings.adaptive !== false;
  elements.cctCorrectStep.value = clampNumber(settings.correctStepMs ?? 120, 0, 1000);
  elements.cctWrongStep.value = clampNumber(settings.wrongStepMs ?? 220, 0, 1500);
  const cueMode = settings.cueMode ?? "voice";
  elements.cctCueModeButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.cctCueMode === cueMode);
  });
  syncCctSettingLabels();
}

function applyRoutineIctSettings(block, settings) {
  const totalTrials = routineTrialCount(block, routineSecondsPerTrial({ exerciseId: "ict", settings }), 8, 320);
  elements.ictBlocks.value = 1;
  elements.ictTrialsPerBlock.value = totalTrials;
  elements.ictSessionMinutes.value = clampNumber(block.timeMinutes || routineExerciseMeta.ict.defaultMinutes, 0.5, 60);
  elements.ictCueType.value = settings.cueType ?? "arrows";
  elements.ictStopProbability.value = clampNumber(settings.stopProbability ?? 25, 5, 50);
  elements.ictCalibrationTrials.value = clampNumber(settings.calibrationTrials ?? 8, 0, 40);
  elements.ictFixationMs.value = clampNumber(settings.fixationMs ?? 500, 100, 2000);
  elements.ictSsd.value = clampNumber(settings.stopSignalDelayMs ?? 250, 80, 900);
  elements.ictSsdStep.value = clampNumber(settings.stopSignalStepMs ?? 50, 10, 150);
  elements.ictStopSignalMode.value = settings.stopSignalMode ?? "triangle";
  elements.ictSoftDeadlineEnabled.checked = settings.softDeadlineEnabled ?? true;
  elements.ictSoftDeadline.value = clampNumber(settings.softDeadlineMs ?? 1200, 350, 3000);
  syncIctSettingLabels();
}

function loadRoutines() {
  try {
    return JSON.parse(localStorage.getItem(routineStorageKey)) ?? [];
  } catch {
    return [];
  }
}

function saveRoutines(routines) {
  localStorage.setItem(routineStorageKey, JSON.stringify(routines));
}

function estimateRoutineSeconds(routine) {
  return routine.blocks.reduce((sum, block) => sum + estimateRoutineBlockSeconds(block), 0);
}

function estimateRoutineBlockSeconds(block) {
  const meta = routineExerciseMeta[block.exerciseId] ?? routineExerciseMeta.nback;
  const timeSeconds = Number(block.timeMinutes) > 0 ? Number(block.timeMinutes) * 60 : 0;
  const trialSeconds = Number(block.trialCount) > 0 ? Number(block.trialCount) * routineSecondsPerTrial(block) : 0;
  return Math.max(timeSeconds, trialSeconds, meta.defaultMinutes * 60);
}

function routineSecondsPerTrial(block) {
  const settings = block.settings ?? {};
  if (block.exerciseId === "nback") return Math.max(nBackTrialTimeLimits.min / 1000, Number(settings.trialTimeMs ?? nBackTrialTimeLimits.defaultValue) / 1000);
  if (block.exerciseId === "rrt") return Math.max(5, Number(settings.timerSeconds ?? 30));
  if (block.exerciseId === "cct") return Math.max(0.5, Number(settings.startingIntervalSeconds ?? 3));
  if (block.exerciseId === "ict") return Math.max(0.45, (Number(settings.fixationMs ?? 500) + Number(settings.softDeadlineMs ?? 1200)) / 1000);
  if (block.exerciseId === "mot") {
    return Math.max(2, (Number(settings.highlightDurationMs ?? 1800) + Number(settings.trackingDurationMs ?? 7500) + 1200) / 1000);
  }
  if (block.exerciseId === "ufov") return Math.max(0.3, Number(settings.stimulusDurationMs ?? 900) / 1000 + 0.4);
  return routineExerciseMeta[block.exerciseId]?.secondsPerTrial ?? 2;
}

function formatRoutineDuration(seconds) {
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

function parseRoutineSettingValue(value) {
  if (value === "true") return true;
  if (value === "false") return false;
  const number = Number(value);
  return Number.isFinite(number) && value.trim() !== "" ? number : value;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function beginExerciseTransition() {
  if (!elements.appShell) return;
  clearTimeout(exerciseTransitionTimer);
  elements.appShell.classList.remove("exercise-entering");
  void elements.appShell.offsetWidth;
  elements.appShell.classList.add("exercise-entering");
  exerciseTransitionTimer = setTimeout(() => {
    elements.appShell.classList.remove("exercise-entering");
  }, 760);
}

function startSession() {
  if (!requireAuth("Create a free account to start training.")) return;
  clearTimers();
  renderBoard();
  const n = clampNumber(elements.nLevel.value, 1, 8);
  const trialCount = clampNumber(elements.trialCount.value, 12, 2400);
  session.config = createQuadNBackConfig({
    n,
    trialCount,
    activeModalities: activeModalities(),
    matchChance: clampNumber(elements.matchChance.value, 5, 60) / 100,
    interferenceChance: clampNumber(elements.interference.value, 0, 60) / 100
  });
  session.trials = generateQuadNBackTrials(session.config);
  session.noLimit = nbackNoLimit;
  session.results = [];
  session.trialIndex = 0;
  session.startedAt = Date.now();
  session.responses = {};
  session.reactionTimesMs = {};
  session.running = false;
  session.countingDown = true;
  beginExerciseTransition();
  elements.appShell.classList.add("nback-open", "game-active", "nback-game-active");
  elements.start.disabled = true;
  elements.quit.disabled = false;
  updateResponseButtons();
  elements.output.textContent = "";
  elements.feedback.textContent = feedbackEnabled() ? "Get ready." : "";
  elements.state.textContent = `${session.config.activeModalities.length}-modality ${n}-back`;
  elements.progress.textContent = `0 / ${session.trials.length}`;
  updateLiveStats();
  startCountdown();
}

function requestQuitSession() {
  if (!session.running && !session.countingDown) return;
  if (typeof elements.quitDialog.showModal === "function") {
    elements.quitDialog.showModal();
    return;
  }
  quitSession();
}

function closeQuitDialog() {
  elements.quitDialog.close();
}

function quitSession() {
  clearTimers();
  stopRoutineRun();
  const savedProgress = saveNBackProgress("quit");
  session.running = false;
  session.countingDown = false;
  elements.quitDialog.close();
  elements.appShell.classList.remove("game-active", "nback-game-active");
  elements.start.disabled = false;
  elements.quit.disabled = true;
  updateResponseButtons();
  elements.state.textContent = "Ready";
  elements.progress.textContent = "0 / 0";
  elements.countdown.textContent = "";
  elements.countdown.hidden = true;
  elements.stage.classList.remove("countdown-active");
  clearBoard();
  clearResponseFeedback();
  elements.output.textContent = JSON.stringify(savedProgress, null, 2);
  // Quitting after answering some trials still surfaces the results summary
  // for what was completed, rather than ending silently.
  if (session.results.length > 0) {
    const score = scoreQuadNBackSession(session.results, session.config.activeModalities);
    maybeShowExerciseSummary("nback", savedProgress, {
      test: `${session.config.n}-back · ${session.config.activeModalities.map(formatModalityName).join(", ")} (ended early)`,
      misses: score.misses,
      falseAlarms: score.falseAlarms
    });
  }
}

function startCountdown() {
  const steps = ["3", "2", "1"];
  let index = 0;
  elements.stage.classList.add("countdown-active");
  elements.countdown.hidden = false;
  clearBoard();
  showCountdownStep();

  function showCountdownStep() {
    if (index >= steps.length) {
      elements.countdown.textContent = "";
      elements.countdown.hidden = true;
      elements.stage.classList.remove("countdown-active");
      // Show the empty grid (base mode) for a beat before stimuli start.
      clearBoard();
      schedule(() => {
        session.countingDown = false;
        session.running = true;
        updateResponseButtons();
        showTrial();
      }, 1000);
      return;
    }

    let digit = elements.countdown.querySelector(".countdown-digit");
    if (!digit) {
      elements.countdown.textContent = "";
      digit = document.createElement("span");
      digit.className = "countdown-digit";
      elements.countdown.append(digit);
    }
    digit.textContent = steps[index];
    digit.classList.remove("countdown-pop");
    void digit.offsetWidth;
    digit.classList.add("countdown-pop");
    index += 1;
    schedule(showCountdownStep, 850);
  }
}

function startExerciseCountdown(stageElement, scheduleFn, isActive, onComplete) {
  const steps = ["3", "2", "1"];
  let index = 0;
  const countdown = document.createElement("div");
  countdown.className = "exercise-countdown-overlay";
  // The digit lives in its own element: the pop animation fades opacity to 0,
  // and running that on the overlay took its opaque backdrop with it, showing
  // the exercise underneath for most of each step.
  const digit = document.createElement("span");
  digit.className = "countdown-digit";
  countdown.append(digit);
  stageElement.append(countdown);
  showStep();

  function showStep() {
    if (!isActive()) {
      countdown.remove();
      return;
    }

    if (index >= steps.length) {
      countdown.remove();
      onComplete();
      return;
    }

    digit.textContent = steps[index];
    digit.classList.remove("countdown-pop");
    void digit.offsetWidth;
    digit.classList.add("countdown-pop");
    index += 1;
    scheduleFn(showStep, 850);
  }
}

function clearExerciseCountdown(stageElement) {
  stageElement?.querySelector(".exercise-countdown-overlay")?.remove();
}

function showTrial() {
  if (!session.running) return;
  if (session.trialIndex >= session.trials.length) {
    if (session.noLimit) {
      // Keep going forever: generate another batch and continue.
      session.trials = session.trials.concat(generateQuadNBackTrials(session.config));
    } else {
      finishSession();
      return;
    }
  }

  const trial = session.trials[session.trialIndex];
  session.responses = {};
  session.reactionTimesMs = {};
  session.trialStartedAt = performance.now();
  clearResponseFeedback();
  elements.progress.textContent = session.noLimit
    ? `${session.trialIndex + 1} / ∞`
    : `${session.trialIndex + 1} / ${session.trials.length}`;
  elements.state.textContent = trial.trialIndex < session.config.n
    ? "Load sequence"
    : "Watch for matches";
  updateResponseButtons();
  showCues(trial);

  schedule(() => {
    finishTrial();
  }, nBackTrialTimeMs());
}

function markModality(modality) {
  if (!session.running || !session.config.activeModalities.includes(modality)) return;
  if (session.responses[modality]) return;
  const trial = session.trials[session.trialIndex];
  session.responses[modality] = true;
  session.reactionTimesMs[modality] = Math.round(performance.now() - session.trialStartedAt);
  const button = elements.responseButtons.find((item) => item.dataset.response === modality);
  if (button) {
    // Press flash — so keyboard answers get the same visible feedback a click
    // gets from :active (you can tell the key registered).
    button.classList.add("pressed");
    setTimeout(() => button.classList.remove("pressed"), 160);
    // Right/wrong colour only when the setting is on.
    if (feedbackEnabled()) button.classList.add(trial.targets[modality] ? "correct" : "wrong");
  }
}

function finishTrial() {
  if (!session.running) return;
  const trial = session.trials[session.trialIndex];
  if (!trial || session.results.some((result) => result.trialIndex === trial.trialIndex)) return;

  const feedback = trialFeedback(trial, session.responses);
  session.results.push({
    ...trial,
    responses: { ...session.responses },
    reactionTimesMs: { ...session.reactionTimesMs }
  });
  session.trialIndex += 1;
  updateLiveStats();
  showFeedback(feedback);
  clearBoard();
  schedule(showTrial, feedbackEnabled() ? 360 : 80);
}

function finishSession() {
  clearTimers();
  session.running = false;
  session.countingDown = false;
  elements.start.disabled = false;
  elements.quit.disabled = true;
  updateResponseButtons();
  clearBoard();
  elements.stage.classList.remove("countdown-active");

  if (session.results.length === 0) {
    elements.output.textContent = JSON.stringify(saveNBackProgress("complete"), null, 2);
    return;
  }

  const score = scoreQuadNBackSession(session.results, session.config.activeModalities);
  const nextLevel = progressionResult(score.accuracy);
  if (nextLevel !== session.config.n) {
    elements.nLevel.value = nextLevel;
    syncSettingLabels();
  }

  elements.state.textContent = "Complete";
  elements.progress.textContent = `${session.results.length} / ${session.trials.length}`;
  elements.feedback.textContent = "";
  const savedProgress = saveNBackProgress("complete", score);
  elements.appShell.classList.remove("game-active", "nback-game-active");
  const shown = maybeShowExerciseSummary("nback", savedProgress, {
    test: `${session.config.n}-back · ${session.config.activeModalities.map(formatModalityName).join(", ")}`,
    misses: score.misses,
    falseAlarms: score.falseAlarms
  });
  handleRoutineExerciseFinished({ waitForSummary: shown });
}

function updateLiveStats() {
  const score = scoreQuadNBackSession(session.results, session.config?.activeModalities ?? activeModalities());
  elements.hits.textContent = score.hits;
  elements.misses.textContent = score.misses;
  elements.falseAlarms.textContent = score.falseAlarms;
  elements.dPrime.textContent = score.dPrime;
}

function saveNBackProgress(status, score = null) {
  const activeScore = score ?? scoreQuadNBackSession(session.results, session.config?.activeModalities ?? activeModalities());
  const settings = settingsSummary();
  const difficultyScore = calculateNBackDifficulty(settings);
  return recordExerciseProgress("nback", {
    status,
    durationMs: elapsedSessionMs(session.startedAt),
    completedTrials: session.results.length,
    correct: activeScore.hits,
    incorrect: activeScore.misses + activeScore.falseAlarms,
    accuracy: activeScore.accuracy,
    avgAnswerSpeedMs: averageNBackReactionTime(),
    difficultyScore,
    weightedScore: calculateWeightedScore(activeScore.accuracy, difficultyScore),
    settings,
    trialData: session.results
  });
}

function saveRrtProgress(status) {
  const correct = rrt.results.filter((result) => result.correct).length;
  const incorrect = rrt.results.length - correct;
  const settings = rrtSettingsSummary();
  const difficultyScore = calculateRrtDifficulty(settings, rrt.results);
  return recordExerciseProgress("rrt", {
    status,
    durationMs: elapsedSessionMs(rrt.startedAt),
    completedTrials: rrt.results.length,
    correct,
    incorrect,
    accuracy: rrt.results.length ? correct / rrt.results.length : 0,
    avgAnswerSpeedMs: meanRrtReactionTime(),
    difficultyScore,
    weightedScore: calculateWeightedScore(rrt.results.length ? correct / rrt.results.length : 0, difficultyScore),
    settings,
    trialData: rrt.results
  });
}

function saveMotProgress(status) {
  const correct = mot.results.filter((result) => result.correct).length;
  const incorrect = mot.results.length - correct;
  const settings = motSettingsSummary();
  const difficultyScore = calculateMotDifficulty(settings);
  return recordExerciseProgress("mot", {
    status,
    durationMs: elapsedSessionMs(mot.startedAt),
    completedTrials: mot.results.length,
    correct,
    incorrect,
    accuracy: mot.results.length ? correct / mot.results.length : 0,
    avgAnswerSpeedMs: mean(mot.selectionReactionTimesMs),
    difficultyScore,
    weightedScore: calculateWeightedScore(mot.results.length ? correct / mot.results.length : 0, difficultyScore),
    settings,
    trialData: mot.results
  });
}

function saveCctProgress(status) {
  const correct = cct.results.filter((result) => result.correct).length;
  const incorrect = cct.results.length - correct;
  const settings = cctSettingsSummary();
  const difficultyScore = calculateCctDifficulty(settings, cct.results);
  const accuracy = cct.results.length ? correct / cct.results.length : 0;
  return recordExerciseProgress("cct", {
    status,
    durationMs: elapsedSessionMs(cct.startedAt),
    completedTrials: cct.results.length,
    correct,
    incorrect,
    accuracy,
    avgAnswerSpeedMs: mean(cct.results.map((result) => result.reactionTimeMs)),
    difficultyScore,
    weightedScore: calculateWeightedScore(accuracy, difficultyScore),
    settings,
    trialData: cct.results
  });
}

function saveUfovProgress(status) {
  const correct = ufov.results.filter((result) => result.correct).length;
  const incorrect = ufov.results.length - correct;
  const settings = ufovSettingsSummary();
  const difficultyScore = calculateUfovDifficulty(settings);
  const accuracy = ufov.results.length ? correct / ufov.results.length : 0;
  return recordExerciseProgress("ufov", {
    status,
    durationMs: elapsedSessionMs(ufov.startedAt),
    completedTrials: ufov.results.length,
    correct,
    incorrect,
    accuracy,
    avgAnswerSpeedMs: mean(ufov.results.map((result) => result.reactionTimeMs)),
    difficultyScore,
    weightedScore: calculateWeightedScore(accuracy, difficultyScore),
    settings,
    trialData: ufov.results
  });
}

function saveIctProgress(status) {
  const correct = ict.results.filter((result) => result.correct).length;
  const incorrect = ict.results.length - correct;
  const settings = ictSettingsSummary();
  const difficultyScore = calculateIctDifficulty(settings, ict.results);
  const accuracy = ict.results.length ? correct / ict.results.length : 0;
  return recordExerciseProgress("ict", {
    status,
    durationMs: elapsedSessionMs(ict.startedAt),
    completedTrials: ict.results.length,
    correct,
    incorrect,
    accuracy,
    avgAnswerSpeedMs: mean(ict.results.filter((result) => !result.stopTrial).map((result) => result.reactionTimeMs)),
    difficultyScore,
    weightedScore: calculateWeightedScore(accuracy, difficultyScore),
    settings,
    trialData: ict.results
  });
}

function startRrtSession() {
  if (!requireAuth("Create a free account to start training.")) return;
  clearRrtTimers();
  clearExerciseCountdown(elements.rrtStageCard);
  rrt.config = readRrtConfig();
  rrt.running = true;
  rrt.results = [];
  rrt.trialIndex = 0;
  rrt.startedAt = Date.now();
  beginExerciseTransition();
  elements.appShell.classList.add("rrt-open", "game-active", "rrt-game-active");
  elements.startRrt.disabled = true;
  elements.quitRrt.disabled = false;
  elements.rrtTrue.disabled = true;
  elements.rrtFalse.disabled = true;
  elements.rrtOutput.textContent = "";
  elements.rrtSessionTotal.textContent = rrt.config.trialCount;
  elements.rrtState.textContent = "Get ready";
  elements.rrtProgress.textContent = `0 / ${rrt.config.trialCount}`;
  renderRrtResultStrip();
  setRrtTimerProgress(0);
  elements.rrtHeading.textContent = "Get ready.";
  elements.rrtPremises.innerHTML = "";
  elements.rrtConclusion.textContent = "First trial starts after the countdown.";
  elements.rrtFeedback.textContent = "Get ready.";
  startExerciseCountdown(elements.rrtStageCard, scheduleRrt, () => rrt.running, showRrtTrial);
}

function requestQuitRrtSession() {
  if (!rrt.running) return;
  if (typeof elements.quitDialog.showModal === "function") {
    elements.quitDialog.showModal();
    return;
  }
  quitRrtSession();
}

function quitRrtSession() {
  clearRrtTimers();
  clearExerciseCountdown(elements.rrtStageCard);
  stopRoutineRun();
  const savedProgress = saveRrtProgress("quit");
  rrt.running = false;
  elements.quitDialog.close();
  elements.appShell.classList.remove("game-active", "rrt-game-active");
  elements.startRrt.disabled = false;
  elements.quitRrt.disabled = true;
  elements.rrtTrue.disabled = true;
  elements.rrtFalse.disabled = true;
  elements.rrtState.textContent = "Ready";
  elements.rrtProgress.textContent = "0 / 0";
  elements.rrtSessionTotal.textContent = "0";
  setRrtTimerProgress(0);
  elements.rrtOutput.textContent = JSON.stringify(savedProgress, null, 2);
}

function showRrtTrial() {
  if (!rrt.running) return;
  if (rrt.trialIndex >= rrt.config.trialCount) {
    finishRrtSession();
    return;
  }
  rrt.trial = generateRrtTrial(rrt.config);
  rrt.trialStartedAt = performance.now();
  elements.rrtState.textContent = "Judge conclusion";
  elements.rrtProgress.textContent = `${rrt.trialIndex + 1} / ${rrt.config.trialCount}`;
  elements.rrtModeLabel.textContent = rrt.trial.mode;
  elements.rrtHeading.textContent = `${rrt.trial.premiseCount} premise ${rrt.trial.mode}`;
  elements.rrtPremiseStat.textContent = "";
  elements.rrtPremises.innerHTML = rrt.trial.premises.map((premise) => `<li>${premise}</li>`).join("");
  elements.rrtConclusion.textContent = rrt.trial.conclusion;
  elements.rrtFeedback.textContent = "";
  renderRrtResultStrip();
  elements.rrtTrue.classList.remove("correct-answer", "wrong-answer");
  elements.rrtFalse.classList.remove("correct-answer", "wrong-answer");
  elements.rrtTrue.disabled = false;
  elements.rrtFalse.disabled = false;
  startRrtTimer();
}

function answerRrt(answer) {
  if (!rrt.running || !rrt.trial) return;
  clearRrtTimers();
  const result = scoreRrtAnswer(rrt.trial, answer, Math.round(performance.now() - rrt.trialStartedAt));
  rrt.results.push(result);
  rrt.trialIndex += 1;
  rrt.config = nextRrtConfig(rrt.config, rrt.results);
  elements.rrtPremiseCount.value = rrt.config.premiseCount;
  syncRrtSettingLabels();
  updateRrtStats();
  renderRrtResultStrip();
  elements.rrtFeedback.textContent = "";
  const correctButton = result.expected ? elements.rrtTrue : elements.rrtFalse;
  const wrongButton = result.expected ? elements.rrtFalse : elements.rrtTrue;
  correctButton.classList.add("correct-answer");
  wrongButton.classList.add("wrong-answer");
  elements.rrtTrue.disabled = true;
  elements.rrtFalse.disabled = true;
  scheduleRrt(showRrtTrial, 700);
}

function finishRrtSession() {
  clearRrtTimers();
  clearExerciseCountdown(elements.rrtStageCard);
  rrt.running = false;
  elements.startRrt.disabled = false;
  elements.quitRrt.disabled = true;
  elements.rrtTrue.disabled = true;
  elements.rrtFalse.disabled = true;
  elements.appShell.classList.remove("game-active", "rrt-game-active");
  elements.rrtState.textContent = "Complete";
  elements.rrtProgress.textContent = `${rrt.results.length} / ${rrt.config.trialCount}`;
  elements.rrtSessionTotal.textContent = rrt.config.trialCount;
  setRrtTimerProgress(0);
  elements.rrtFeedback.textContent = "Session complete.";
  const savedProgress = saveRrtProgress("complete");
  elements.rrtOutput.textContent = JSON.stringify({
    completedTrials: rrt.results.length,
    correct: rrt.results.filter((result) => result.correct).length,
    meanReactionTimeMs: meanRrtReactionTime(),
    settings: rrtSettingsSummary(),
    today: savedProgress.today
  }, null, 2);
  const shown = maybeShowExerciseSummary("rrt", savedProgress);
  handleRoutineExerciseFinished({ waitForSummary: shown });
}

function startRrtTimer() {
  if (!rrt.config.timerEnabled) {
    rrt.timeLeft = null;
    elements.rrtTimeLeft.textContent = "--";
    elements.rrtTimerUnit.textContent = "off";
    setRrtTimerProgress(0);
    return;
  }
  rrt.timeLeft = rrt.trial.timerSeconds ?? rrt.config.timerSeconds;
  elements.rrtTimeLeft.textContent = rrt.timeLeft;
  elements.rrtTimerUnit.textContent = "sec";
  setRrtTimerProgress(1, 0);
  requestAnimationFrame(() => {
    if (!rrt.running || !rrt.trial) return;
    setRrtTimerProgress(0, rrt.timeLeft * 1000);
  });
  scheduleRrt(tickRrtTimer, 1000);
}

function tickRrtTimer() {
  if (!rrt.running) return;
  rrt.timeLeft -= 1;
  elements.rrtTimeLeft.textContent = rrt.timeLeft;
  if (rrt.timeLeft <= 0) {
    answerRrt(!rrt.trial.isTrue);
    return;
  }
  scheduleRrt(tickRrtTimer, 1000);
}

function updateRrtStats() {
  elements.rrtCorrect.textContent = rrt.results.filter((result) => result.correct).length;
  elements.rrtWrong.textContent = rrt.results.filter((result) => !result.correct).length;
  elements.rrtPremiseStat.textContent = "";
}

function setRrtTimerProgress(progress, transitionMs = 0) {
  elements.rrtStageCard.style.setProperty("--rrt-timer-transition", `${Math.max(0, transitionMs)}ms`);
  elements.rrtStageCard.style.setProperty("--rrt-timer-progress", clampNumber(progress, 0, 1));
}

function renderRrtResultStrip() {
  const total = rrt.config?.trialCount ?? Number(elements.rrtTrialCount.value) ?? 12;
  elements.rrtStageCard.style.setProperty("--rrt-trial-count", total);
  elements.rrtResultStrip.innerHTML = Array.from({ length: total }, (_, index) => {
    const result = rrt.results[index];
    const className = result
      ? result.correct ? "correct" : "wrong"
      : index === rrt.trialIndex && rrt.running ? "current" : "pending";
    return `<span class="${className}" aria-label="${className}"></span>`;
  }).join("");
}

function readRrtConfig() {
  return createRelationalReasoningConfig({
    mode: "mixed",
    premiseCount: clampNumber(elements.rrtPremiseCount.value, 2, 6),
    trialCount: clampNumber(elements.rrtTrialCount.value, 1, 60),
    timerEnabled: elements.rrtTimerEnabled.checked,
    timerSeconds: clampNumber(elements.rrtTimerSeconds.value, 5, 90),
    vocabulary: selectedRrtVocabulary(),
    vocabularies: selectedRrtVocabulariesForConfig(),
    nonsenseLength: clampNumber(elements.rrtNonsenseLength.value, 2, 8),
    garbageLength: clampNumber(elements.rrtGarbageLength.value, 2, 12),
    autoProgression: elements.rrtAutoProgression.checked,
    dailyTargetMinutes: clampNumber(elements.rrtDailyTarget.value, 0, 240),
    weeklyTargetMinutes: clampNumber(elements.rrtWeeklyTarget.value, 0, 1200),
    visualNoiseSplits: clampNumber(elements.rrtVisualNoise.value, 0, 20),
    scrambleFactor: clampNumber(elements.rrtScrambleFactor.value, 0, 100),
    connectionBranching: elements.rrtConnectionBranching.checked,
    spoilerConclusion: elements.rrtSpoilerConclusion.checked,
    modeSettings: readRrtModeSettings()
  });
}

function rrtSettingsSummary() {
  return {
    profile: elements.rrtProfile.value,
    mode: "mixed",
    premiseCount: Number(elements.rrtPremiseCount.value),
    trialCount: Number(elements.rrtTrialCount.value),
    timerEnabled: elements.rrtTimerEnabled.checked,
    timerSeconds: Number(elements.rrtTimerSeconds.value),
    vocabulary: selectedRrtVocabulary(),
    vocabularies: selectedRrtVocabulariesForConfig(),
    nonsenseLength: Number(elements.rrtNonsenseLength.value),
    garbageLength: Number(elements.rrtGarbageLength.value),
    autoProgression: elements.rrtAutoProgression.checked,
    progressTargets: {
      dailyMinutes: Number(elements.rrtDailyTarget.value),
      weeklyMinutes: Number(elements.rrtWeeklyTarget.value)
    },
    visualNoiseSplits: Number(elements.rrtVisualNoise.value),
    scrambleFactor: Number(elements.rrtScrambleFactor.value),
    connectionBranching: elements.rrtConnectionBranching.checked,
    spoilerConclusion: elements.rrtSpoilerConclusion.checked,
    meaningfulWords: {
      nouns: elements.rrtUseNouns.checked,
      adjectives: elements.rrtUseAdjectives.checked
    },
    voronoiEmoji: elements.rrtUseVoronoiEmoji.checked,
    modeSettings: readRrtModeSettings()
  };
}

function selectedRrtVocabulary() {
  return selectedRrtVocabularies()[0] ?? "emoji";
}

function selectedRrtVocabularies() {
  return elements.rrtVocabularyChoices
    .filter((choice) => choice.checked)
    .map((choice) => choice.value);
}

function selectedRrtVocabulariesForConfig() {
  const vocabularies = selectedRrtVocabularies();
  if (elements.rrtUseVoronoiEmoji.checked && !vocabularies.includes("emoji")) vocabularies.push("emoji");
  return vocabularies.length ? vocabularies : ["emoji"];
}

function readRrtModeSettings() {
  return {
    distinction: readRrtModeSetting("Distinction", true),
    linear: {
      ...readRrtModeSetting("Linear", true),
      rotate180: elements.rrtLinear180.checked
    },
    space2d: readRrtModeSetting("Space2d", true),
    space3d: readRrtModeSetting("Space3d", false)
  };
}

function readRrtModeSetting(name, defaultEnabled) {
  const key = `rrt${name}`;
  const enabledElement = elements[`rrtEnable${name}`];
  const premiseElement = elements[`${key}Premises`];
  const timeElement = elements[`${key}Time`];
  const priorityElement = elements[`${key}Priority`];
  return {
    enabled: enabledElement ? enabledElement.checked : defaultEnabled,
    premiseCount: readOptionalNumber(premiseElement, 2, 6),
    timerSeconds: readOptionalNumber(timeElement, 5, 90),
    priority: clampNumber(priorityElement?.value ?? 100, 1, 300)
  };
}

function readOptionalNumber(input, min, max) {
  if (!input || input.value === "") return null;
  const value = Number(input.value);
  if (!Number.isFinite(value) || value <= 0) return null;
  return clampNumber(value, min, max);
}

function resetRrtOutput() {
  elements.rrtOutput.textContent = JSON.stringify({
    input: "Press Start Session. Read the premises, infer the relation, then answer TRUE or FALSE.",
    settings: rrtSettingsSummary(),
    score: { correct: 0, wrong: 0 }
  }, null, 2);
}

function scheduleRrt(callback, delayMs) {
  const timer = setTimeout(() => {
    rrt.timers = rrt.timers.filter((item) => item !== timer);
    callback();
  }, delayMs);
  rrt.timers.push(timer);
}

function clearRrtTimers() {
  rrt.timers.forEach((timer) => clearTimeout(timer));
  rrt.timers = [];
}

function meanRrtReactionTime() {
  const times = rrt.results.map((result) => result.reactionTimeMs).filter(Number.isFinite);
  if (!times.length) return null;
  return Math.round(times.reduce((sum, time) => sum + time, 0) / times.length);
}

function startCctSession() {
  if (!requireAuth("Create a free account to start training.")) return;
  clearCctTimers();
  clearExerciseCountdown(elements.cctStageCard);
  cct.config = readCctConfig();
  cct.running = true;
  cct.results = [];
  cct.currentDigit = null;
  cct.previousDigit = null;
  cct.currentIntervalMs = cct.config.startingIntervalMs;
  cct.digitStartedAt = 0;
  cct.startedAt = Date.now();
  cct.endsAt = cct.startedAt + cct.config.durationSeconds * 1000;
  cct.answeredCurrent = true;
  cct.digitsShown = 0;
  beginExerciseTransition();
  elements.appShell.classList.add("cct-open", "game-active", "cct-game-active");
  elements.appShell.classList.toggle("cct-voice-mode", cct.config.speakDigits && !cct.config.showDigits);
  elements.appShell.classList.toggle("cct-text-mode", cct.config.showDigits);
  elements.startCct.disabled = true;
  elements.quitCct.disabled = false;
  elements.cctSubmitAnswer.disabled = true;
  elements.cctAnswerInput.disabled = true;
  elements.cctAnswerInput.value = "";
  setCctAnswerButtonsDisabled(true);
  elements.cctDigit.textContent = "-";
  elements.cctState.textContent = "Get ready";
  elements.cctProgress.textContent = "0 answered";
  elements.cctFeedback.textContent = "";
  elements.cctOutput.textContent = "";
  updateCctStats();
  startExerciseCountdown(elements.cctStageCard, scheduleCct, () => cct.running, () => {
    cct.startedAt = Date.now();
    cct.endsAt = cct.startedAt + cct.config.durationSeconds * 1000;
    elements.cctSubmitAnswer.disabled = false;
    elements.cctAnswerInput.disabled = false;
    showCctDigit();
  });
}

function requestQuitCctSession() {
  if (!cct.running) return;
  if (typeof elements.quitDialog.showModal === "function") {
    elements.quitDialog.showModal();
    return;
  }
  quitCctSession();
}

function quitCctSession() {
  clearCctTimers();
  clearExerciseCountdown(elements.cctStageCard);
  stopRoutineRun();
  const savedProgress = saveCctProgress("quit");
  cct.running = false;
  elements.quitDialog.close();
  elements.appShell.classList.remove("game-active", "cct-game-active");
  elements.appShell.classList.remove("cct-voice-mode", "cct-text-mode");
  elements.startCct.disabled = false;
  elements.quitCct.disabled = true;
  elements.cctSubmitAnswer.disabled = true;
  elements.cctAnswerInput.disabled = true;
  setCctAnswerButtonsDisabled(true);
  elements.cctState.textContent = "Ready";
  elements.cctProgress.textContent = "0 / 0";
  elements.cctDigit.textContent = "-";
  elements.cctFeedback.textContent = "";
  elements.cctOutput.textContent = JSON.stringify(savedProgress, null, 2);
}

function showCctDigit() {
  if (!cct.running) return;
  if (Date.now() >= cct.endsAt) {
    finishCctSession();
    return;
  }
  if (cct.previousDigit !== null && !cct.answeredCurrent) {
    const result = scoreCctAnswer(cct.previousDigit, cct.currentDigit, null, null);
    cct.results.push({ ...result, timedOut: true, intervalMs: cct.currentIntervalMs });
    cct.currentIntervalMs = nextCctInterval(cct.config, cct.currentIntervalMs, result);
  }

  cct.previousDigit = cct.currentDigit;
  cct.currentDigit = createCctDigit();
  cct.digitsShown += 1;
  cct.answeredCurrent = cct.previousDigit === null;
  cct.digitStartedAt = performance.now();
  elements.cctDigit.textContent = cct.config.showDigits ? cct.currentDigit : "•";
  elements.cctAnswerInput.value = "";
  elements.cctState.textContent = cct.previousDigit === null ? "Listen" : "Add previous + current";
  elements.cctProgress.textContent = `${cct.results.length} answered`;
  elements.cctFeedback.textContent = "";
  setCctAnswerButtonsDisabled(cct.previousDigit === null);
  updateCctStats();
  scheduleCct(showCctDigit, cct.currentIntervalMs);
  if (cct.config.speakDigits) requestAnimationFrame(() => speakCue(String(cct.currentDigit)));
}

function submitCctAnswer() {
  if (!cct.running || cct.previousDigit === null || cct.answeredCurrent) return;
  const value = elements.cctAnswerInput.value;
  if (!value) return;
  const result = scoreCctAnswer(cct.previousDigit, cct.currentDigit, value, Math.round(performance.now() - cct.digitStartedAt));
  cct.results.push({ ...result, intervalMs: cct.currentIntervalMs });
  cct.answeredCurrent = true;
  cct.currentIntervalMs = nextCctInterval(cct.config, cct.currentIntervalMs, result);
  setCctAnswerButtonsDisabled(true);
  elements.cctFeedback.textContent = "";
  updateCctStats();
}

function answerCctChoice(answer) {
  if (!cct.running || cct.previousDigit === null || cct.answeredCurrent) return;
  elements.cctAnswerInput.value = answer;
  submitCctAnswer();
}

function setCctAnswerButtonsDisabled(disabled) {
  elements.cctKeypadButtons.forEach((button) => {
    button.disabled = disabled;
  });
}

function finishCctSession() {
  clearCctTimers();
  clearExerciseCountdown(elements.cctStageCard);
  cct.running = false;
  elements.startCct.disabled = false;
  elements.quitCct.disabled = true;
  elements.cctSubmitAnswer.disabled = true;
  elements.cctAnswerInput.disabled = true;
  setCctAnswerButtonsDisabled(true);
  elements.appShell.classList.remove("game-active", "cct-game-active");
  elements.appShell.classList.remove("cct-voice-mode", "cct-text-mode");
  elements.cctState.textContent = "Complete";
  elements.cctFeedback.textContent = "";
  const savedProgress = saveCctProgress("complete");
  elements.cctOutput.textContent = JSON.stringify({
    completedTrials: cct.results.length,
    correct: cct.results.filter((result) => result.correct).length,
    meanReactionTimeMs: mean(cct.results.map((result) => result.reactionTimeMs)),
    finalIntervalMs: cct.currentIntervalMs,
    settings: cctSettingsSummary(),
    today: savedProgress.today
  }, null, 2);
  updateCctStats();
  const shown = maybeShowExerciseSummary("cct", savedProgress);
  handleRoutineExerciseFinished({ waitForSummary: shown });
}

function updateCctStats() {
  const correct = cct.results.filter((result) => result.correct).length;
  elements.cctCorrect.textContent = correct;
  elements.cctWrong.textContent = cct.results.length - correct;
  elements.cctIntervalStat.textContent = (cct.currentIntervalMs / 1000).toFixed(1);
  elements.cctTimeLeft.textContent = cct.running ? formatClock(Math.max(0, cct.endsAt - Date.now())) : formatClock(Number(elements.cctDuration.value) * 60 * 1000);
  renderCctResultStrip();
}

function renderCctResultStrip() {
  if (!elements.cctResultStrip) return;
  const slotCount = 24;
  const hasCurrent = cct.running && cct.previousDigit !== null && !cct.answeredCurrent;
  const items = cct.results.slice(-(slotCount - (hasCurrent ? 1 : 0)));
  const pendingCount = Math.max(0, slotCount - items.length - (hasCurrent ? 1 : 0));
  const html = [
    ...Array.from({ length: pendingCount }, () => `<span class="pending" aria-label="pending"></span>`),
    ...items.map((result) => `<span class="${result.correct ? "correct" : "wrong"}" aria-label="${result.correct ? "correct" : "incorrect"}"></span>`),
    ...(hasCurrent ? [`<span class="current" aria-label="current"></span>`] : [])
  ].join("");
  elements.cctResultStrip.style.setProperty("--cct-result-count", slotCount);
  elements.cctResultStrip.innerHTML = html;
}

function readCctConfig() {
  const cueMode = selectedCctCueMode();
  return createCctConfig({
    durationSeconds: clampNumber(elements.cctDuration.value, 0.5, 60) * 60,
    startingIntervalMs: clampNumber(elements.cctStartInterval.value, 0.5, 10) * 1000,
    minimumIntervalMs: clampNumber(elements.cctMinInterval.value, 0.5, 10) * 1000,
    speakDigits: cueMode === "voice",
    showDigits: cueMode === "text",
    adaptive: elements.cctAdaptive.checked,
    correctStepMs: clampNumber(elements.cctCorrectStep.value, 0, 1000),
    wrongStepMs: clampNumber(elements.cctWrongStep.value, 0, 1500)
  });
}

function cctSettingsSummary() {
  const cueMode = selectedCctCueMode();
  return {
    durationSeconds: Number(elements.cctDuration.value) * 60,
    startingIntervalMs: Number(elements.cctStartInterval.value) * 1000,
    minimumIntervalMs: Number(elements.cctMinInterval.value) * 1000,
    cueMode,
    speakDigits: cueMode === "voice",
    showDigits: cueMode === "text",
    adaptive: elements.cctAdaptive.checked,
    correctStepMs: Number(elements.cctCorrectStep.value),
    wrongStepMs: Number(elements.cctWrongStep.value)
  };
}

function selectedCctCueMode() {
  return elements.cctCueModeButtons.find((button) => button.classList.contains("active"))?.dataset.cctCueMode ?? "voice";
}

function resetCctOutput() {
  elements.cctOutput.textContent = JSON.stringify({
    input: "Press Start Session. Add each new digit to the digit immediately before it.",
    settings: cctSettingsSummary(),
    score: { correct: 0, wrong: 0 }
  }, null, 2);
}

function scheduleCct(callback, delayMs) {
  const timer = setTimeout(() => {
    cct.timers = cct.timers.filter((item) => item !== timer);
    callback();
  }, delayMs);
  cct.timers.push(timer);
}

function clearCctTimers() {
  cct.timers.forEach((timer) => clearTimeout(timer));
  cct.timers = [];
}

function startUfovSession() {
  if (!requireAuth("Create a free account to start training.")) return;
  clearUfovTimers();
  clearExerciseCountdown(elements.ufovStageCard);
  ufov.config = readUfovConfig();
  ufov.running = true;
  ufov.results = [];
  ufov.trialIndex = 0;
  ufov.startedAt = Date.now();
  ufov.selectedCenter = null;
  ufov.selectedSector = null;
  ufov.acceptingAnswers = false;
  beginExerciseTransition();
  elements.appShell.classList.add("ufov-open", "game-active", "ufov-game-active");
  elements.startUfov.disabled = true;
  elements.quitUfov.disabled = false;
  elements.ufovOutput.textContent = "";
  elements.ufovState.textContent = "Get ready";
  elements.ufovProgress.textContent = `0 / ${ufov.config.trialCount}`;
  elements.ufovFeedback.textContent = "First trial starts after the countdown.";
  updateUfovStats();
  startExerciseCountdown(elements.ufovStageCard, scheduleUfov, () => ufov.running, showUfovTrial);
}

function requestQuitUfovSession() {
  if (!ufov.running) return;
  if (typeof elements.quitDialog.showModal === "function") {
    elements.quitDialog.showModal();
    return;
  }
  quitUfovSession();
}

function quitUfovSession() {
  clearUfovTimers();
  clearExerciseCountdown(elements.ufovStageCard);
  const savedProgress = saveUfovProgress("quit");
  ufov.running = false;
  ufov.acceptingAnswers = false;
  elements.quitDialog.close();
  elements.appShell.classList.remove("game-active", "ufov-game-active");
  elements.startUfov.disabled = false;
  elements.quitUfov.disabled = true;
  elements.ufovState.textContent = "Ready";
  elements.ufovProgress.textContent = "0 / 0";
  elements.ufovFeedback.textContent = "Session saved.";
  elements.ufovOutput.textContent = JSON.stringify(savedProgress, null, 2);
  renderUfovPreview();
}

function showUfovTrial() {
  if (!ufov.running) return;
  if (ufov.trialIndex >= ufov.config.trialCount) {
    finishUfovSession();
    return;
  }

  clearUfovTimers();
  ufov.trial = createUfovTrial(ufov.config);
  ufov.selectedCenter = null;
  ufov.selectedSector = null;
  ufov.acceptingAnswers = false;
  ufov.trialStartedAt = performance.now();
  elements.ufovState.textContent = "Stimulus";
  elements.ufovProgress.textContent = `${ufov.trialIndex + 1} / ${ufov.config.trialCount}`;
  elements.ufovFeedback.textContent = "Identify the center and locate the peripheral X.";
  renderUfovStimulus(ufov.trial);
  renderUfovAnswerChoices(ufov.trial);
  setUfovAnswerDisabled(true);

  scheduleUfov(() => {
    if (!ufov.running) return;
    clearUfovStimulus();
    ufov.acceptingAnswers = true;
    elements.ufovState.textContent = "Answer";
    elements.ufovFeedback.textContent = "Choose the center symbol and target direction.";
    setUfovAnswerDisabled(false);
  }, ufov.config.stimulusDurationMs);
}

function renderUfovPreview() {
  renderUfovStimulus(createUfovTrial(readUfovConfig(), () => 0.33));
  elements.ufovState.textContent = "Ready";
  elements.ufovProgress.textContent = "0 / 0";
  elements.ufovFeedback.textContent = "Press Start Session.";
  renderUfovAnswerChoices({ centerChoices: UFOV_CENTER_SYMBOLS, targetSector: "N" });
  setUfovAnswerDisabled(true);
  updateUfovStats();
}

function renderUfovStimulus(trial) {
  elements.ufovStage.querySelectorAll(".ufov-target, .ufov-distractor").forEach((item) => item.remove());
  elements.ufovCenter.textContent = trial.centerSymbol;
  trial.distractors.forEach((distractor) => {
    const marker = document.createElement("div");
    marker.className = "ufov-distractor";
    marker.textContent = distractor.symbol;
    marker.style.left = `${distractor.x}%`;
    marker.style.top = `${distractor.y}%`;
    elements.ufovStage.append(marker);
  });
  const target = document.createElement("div");
  target.className = "ufov-target";
  target.textContent = "X";
  const position = ufovSectorPosition(trial.targetSector);
  target.style.left = `${position.x}%`;
  target.style.top = `${position.y}%`;
  elements.ufovStage.append(target);
}

function clearUfovStimulus() {
  elements.ufovStage.querySelectorAll(".ufov-target, .ufov-distractor").forEach((item) => item.remove());
  elements.ufovCenter.textContent = "?";
}

function renderUfovAnswerChoices(trial) {
  elements.ufovCenterChoices.innerHTML = trial.centerChoices.map((choice) => (
    `<button type="button" data-ufov-center="${choice}">${choice}</button>`
  )).join("");
  elements.ufovSectorGrid.innerHTML = UFOV_SECTORS.map((sector) => (
    `<button type="button" data-ufov-sector="${sector}">${sector}</button>`
  )).join("");
  elements.ufovCenterChoices.querySelectorAll("[data-ufov-center]").forEach((button) => {
    button.addEventListener("click", () => selectUfovCenter(button.dataset.ufovCenter));
  });
  elements.ufovSectorGrid.querySelectorAll("[data-ufov-sector]").forEach((button) => {
    button.addEventListener("click", () => selectUfovSector(button.dataset.ufovSector));
  });
}

function selectUfovCenter(centerSymbol) {
  if (!ufov.acceptingAnswers) return;
  ufov.selectedCenter = centerSymbol;
  elements.ufovCenterChoices.querySelectorAll("button").forEach((button) => {
    button.classList.toggle("selected", button.dataset.ufovCenter === centerSymbol);
  });
  maybeSubmitUfovAnswer();
}

function selectUfovSector(targetSector) {
  if (!ufov.acceptingAnswers) return;
  ufov.selectedSector = targetSector;
  elements.ufovSectorGrid.querySelectorAll("button").forEach((button) => {
    button.classList.toggle("selected", button.dataset.ufovSector === targetSector);
  });
  maybeSubmitUfovAnswer();
}

function maybeSubmitUfovAnswer() {
  if (!ufov.selectedCenter || !ufov.selectedSector) return;
  const result = scoreUfovTrial(
    ufov.trial,
    { centerSymbol: ufov.selectedCenter, targetSector: ufov.selectedSector },
    Math.round(performance.now() - ufov.trialStartedAt)
  );
  ufov.results.push(result);
  ufov.trialIndex += 1;
  ufov.config = nextUfovConfig(ufov.config, ufov.results);
  elements.ufovDuration.value = ufov.config.stimulusDurationMs;
  syncUfovSettingLabels();
  ufov.acceptingAnswers = false;
  setUfovAnswerDisabled(true);
  updateUfovStats();
  elements.ufovFeedback.textContent = result.correct
    ? "Correct."
    : `Wrong. Center ${result.expectedCenter}, target ${result.expectedSector}.`;
  scheduleUfov(showUfovTrial, 650);
}

function finishUfovSession() {
  clearUfovTimers();
  clearExerciseCountdown(elements.ufovStageCard);
  ufov.running = false;
  ufov.acceptingAnswers = false;
  elements.startUfov.disabled = false;
  elements.quitUfov.disabled = true;
  elements.appShell.classList.remove("game-active", "ufov-game-active");
  elements.ufovState.textContent = "Complete";
  elements.ufovFeedback.textContent = "Session complete.";
  const savedProgress = saveUfovProgress("complete");
  elements.ufovOutput.textContent = JSON.stringify({
    completedTrials: ufov.results.length,
    correct: ufov.results.filter((result) => result.correct).length,
    meanReactionTimeMs: mean(ufov.results.map((result) => result.reactionTimeMs)),
    finalDurationMs: ufov.config.stimulusDurationMs,
    settings: ufovSettingsSummary(),
    today: savedProgress.today
  }, null, 2);
  updateUfovStats();
  const shown = maybeShowExerciseSummary("ufov", savedProgress);
  handleRoutineExerciseFinished({ waitForSummary: shown });
}

function updateUfovStats() {
  const correct = ufov.results.filter((result) => result.correct).length;
  elements.ufovCorrect.textContent = correct;
  elements.ufovWrong.textContent = ufov.results.length - correct;
  elements.ufovDurationStat.textContent = Math.round(Number(elements.ufovDuration.value));
  elements.ufovAccuracy.textContent = `${Math.round((ufov.results.length ? correct / ufov.results.length : 0) * 100)}%`;
}

function setUfovAnswerDisabled(disabled) {
  elements.ufovCenterChoices.querySelectorAll("button").forEach((button) => {
    button.disabled = disabled;
  });
  elements.ufovSectorGrid.querySelectorAll("button").forEach((button) => {
    button.disabled = disabled;
  });
}

function readUfovConfig() {
  return createUfovConfig({
    trialCount: clampNumber(elements.ufovTrialCount.value, 4, 300),
    stimulusDurationMs: clampNumber(elements.ufovDuration.value, 120, 1600),
    minStimulusDurationMs: clampNumber(elements.ufovMinDuration.value, 80, 1000),
    distractorCount: clampNumber(elements.ufovDistractors.value, 0, 80),
    autoProgression: elements.ufovAutoProgression.checked,
    advanceStreak: clampNumber(elements.ufovAdvanceStreak.value, 1, 12),
    regressStreak: clampNumber(elements.ufovRegressStreak.value, 1, 12)
  });
}

function ufovSettingsSummary() {
  return {
    trialCount: Number(elements.ufovTrialCount.value),
    stimulusDurationMs: Number(elements.ufovDuration.value),
    minStimulusDurationMs: Number(elements.ufovMinDuration.value),
    distractorCount: Number(elements.ufovDistractors.value),
    autoProgression: elements.ufovAutoProgression.checked,
    advanceStreak: Number(elements.ufovAdvanceStreak.value),
    regressStreak: Number(elements.ufovRegressStreak.value)
  };
}

function scheduleUfov(callback, delayMs) {
  const timer = setTimeout(() => {
    ufov.timers = ufov.timers.filter((item) => item !== timer);
    callback();
  }, delayMs);
  ufov.timers.push(timer);
}

function clearUfovTimers() {
  ufov.timers.forEach((timer) => clearTimeout(timer));
  ufov.timers = [];
}

function startIctSession() {
  if (!requireAuth("Create a free account to start training.")) return;
  clearIctTimers();
  clearExerciseCountdown(elements.ictStageCard);
  ict.config = readIctConfig();
  ict.trials = createIctTrials(ict.config);
  ict.results = [];
  ict.trialIndex = 0;
  ict.currentSsdMs = ict.config.stopSignalDelayMs;
  ict.running = true;
  ict.acceptingResponse = false;
  ict.stopSignalShown = false;
  ict.startedAt = Date.now();
  beginExerciseTransition();
  elements.appShell.classList.add("ict-open", "game-active", "ict-game-active");
  elements.startIct.disabled = true;
  elements.quitIct.disabled = false;
  elements.ictOutput.textContent = "";
  elements.ictState.textContent = "Get ready";
  elements.ictProgress.textContent = `0 / ${ict.trials.length}`;
  elements.ictFeedback.textContent = "First trial starts after the countdown.";
  updateIctStats();
  setIctResponseDisabled(true);
  startExerciseCountdown(elements.ictStageCard, scheduleIct, () => ict.running, showIctTrial);
}

function requestQuitIctSession() {
  if (!ict.running) return;
  if (typeof elements.quitDialog.showModal === "function") {
    elements.quitDialog.showModal();
    return;
  }
  quitIctSession();
}

function quitIctSession() {
  clearIctTimers();
  clearExerciseCountdown(elements.ictStageCard);
  stopRoutineRun();
  const savedProgress = saveIctProgress("quit");
  ict.running = false;
  ict.acceptingResponse = false;
  elements.quitDialog.close();
  elements.appShell.classList.remove("game-active", "ict-game-active");
  elements.startIct.disabled = false;
  elements.quitIct.disabled = true;
  elements.ictState.textContent = "Ready";
  elements.ictProgress.textContent = "0 / 0";
  elements.ictFeedback.textContent = "Session saved.";
  setIctResponseDisabled(true);
  renderIctPreview();
  elements.ictOutput.textContent = JSON.stringify(savedProgress, null, 2);
}

function showIctTrial() {
  if (!ict.running) return;
  if (ict.trialIndex >= ict.trials.length) {
    finishIctSession();
    return;
  }

  clearIctTimers();
  ict.currentTrial = ict.trials[ict.trialIndex];
  ict.acceptingResponse = false;
  ict.stopSignalShown = false;
  elements.ictState.textContent = ict.currentTrial.calibration ? "Calibration" : ict.currentTrial.stopTrial ? "Stop possible" : "Go";
  elements.ictProgress.textContent = `${ict.trialIndex + 1} / ${ict.trials.length}`;
  elements.ictFeedback.textContent = ict.currentTrial.calibration ? "Calibration trial. Respond quickly." : "Respond quickly, but stop if signaled.";
  elements.ictFixation.hidden = false;
  elements.ictCue.hidden = true;
  elements.ictStopSignal.hidden = true;
  setIctResponseDisabled(true);

  scheduleIct(() => {
    if (!ict.running) return;
    ict.trialStartedAt = performance.now();
    ict.acceptingResponse = true;
    elements.ictFixation.hidden = true;
    elements.ictCue.hidden = false;
    renderIctCue(ict.currentTrial);
    setIctResponseDisabled(false);

    if (ict.currentTrial.stopTrial) {
      showIctStopSignal();
    }

    const responseWindow = Math.max(
      ict.config.softDeadlineEnabled ? ict.config.softDeadlineMs : 1600,
      ict.currentTrial.stopTrial ? ict.currentSsdMs + 850 : 600
    );
    scheduleIct(() => finishIctTrial(null), responseWindow);
  }, ict.config.fixationMs);
}

function showIctStopSignal() {
  if (!ict.running || !ict.acceptingResponse || !ict.currentTrial?.stopTrial) return;
  ict.stopSignalShown = true;
  elements.ictStopSignal.hidden = false;
  elements.ictStopSignal.className = `ict-stop-signal ${ict.config.stopSignalMode === "triangle" ? "triangle-signal" : ""}`;
  elements.ictStopSignal.textContent = ict.config.stopSignalMode === "text" ? "STOP" : "";
  if (ict.config.stopSignalMode === "sound") speakCueWithBrowserVoice("stop");
}

function answerIct(response) {
  if (!ict.running || !ict.acceptingResponse) return;
  finishIctTrial(response);
}

function finishIctTrial(response) {
  if (!ict.running || !ict.acceptingResponse) return;
  clearIctTimers();
  ict.acceptingResponse = false;
  setIctResponseDisabled(true);
  const reactionTimeMs = response ? Math.round(performance.now() - ict.trialStartedAt) : null;
  const result = scoreIctTrial(ict.currentTrial, response, reactionTimeMs, {
    ...ict.config,
    stopSignalDelayMs: ict.currentSsdMs
  });
  result.stopSignalDelayMs = ict.currentTrial.stopTrial ? ict.currentSsdMs : null;
  result.calibration = ict.currentTrial.calibration;
  result.direction = ict.currentTrial.direction;
  ict.results.push(result);
  if (ict.currentTrial.stopTrial) {
    ict.currentSsdMs = nextIctStopSignalDelay(ict.config, ict.currentSsdMs, result);
    elements.ictSsd.value = ict.currentSsdMs;
    syncIctSettingLabels();
  }
  ict.trialIndex += 1;
  elements.ictStopSignal.hidden = true;
  elements.ictCue.hidden = false;
  elements.ictFeedback.textContent = ictFeedbackText(result);
  updateIctStats();
  scheduleIct(showIctTrial, result.correct ? 520 : 820);
}

function finishIctSession() {
  clearIctTimers();
  clearExerciseCountdown(elements.ictStageCard);
  ict.running = false;
  ict.acceptingResponse = false;
  elements.startIct.disabled = false;
  elements.quitIct.disabled = true;
  elements.appShell.classList.remove("game-active", "ict-game-active");
  elements.ictState.textContent = "Complete";
  elements.ictFeedback.textContent = "Session complete.";
  setIctResponseDisabled(true);
  const savedProgress = saveIctProgress("complete");
  elements.ictOutput.textContent = JSON.stringify({
    completedTrials: ict.results.length,
    correct: ict.results.filter((result) => result.correct).length,
    stopSuccessRate: ictStopSuccessRate(),
    meanGoReactionTimeMs: mean(ict.results.filter((result) => !result.stopTrial).map((result) => result.reactionTimeMs)),
    finalStopSignalDelayMs: ict.currentSsdMs,
    settings: ictSettingsSummary(),
    today: savedProgress.today
  }, null, 2);
  updateIctStats();
  const shown = maybeShowExerciseSummary("ict", savedProgress);
  handleRoutineExerciseFinished({ waitForSummary: shown });
}

function renderIctPreview() {
  elements.ictState.textContent = "Ready";
  elements.ictProgress.textContent = "0 / 0";
  elements.ictFixation.hidden = true;
  elements.ictCue.hidden = false;
  elements.ictCue.textContent = elements.ictCueType.value === "food" ? "Junk food" : "←";
  elements.ictCue.classList.toggle("food-cue", elements.ictCueType.value === "food");
  elements.ictStopSignal.hidden = true;
  elements.ictFeedback.textContent = "Press Start Session.";
  setIctResponseDisabled(true);
  updateIctStats();
}

function renderIctCue(trial) {
  elements.ictCue.textContent = trial.cue;
  elements.ictCue.classList.toggle("food-cue", ict.config.cueType === "food");
}

function setIctResponseDisabled(disabled) {
  elements.ictResponseButtons.forEach((button) => {
    button.disabled = false;
    button.setAttribute("aria-disabled", String(disabled));
  });
}

function updateIctStats() {
  const goCorrect = ict.results.filter((result) => !result.stopTrial && result.correct).length;
  const stopCorrect = ict.results.filter((result) => result.stopTrial && result.correct).length;
  const stopFail = ict.results.filter((result) => result.stopTrial && !result.correct).length;
  elements.ictGoCorrect.textContent = goCorrect;
  elements.ictStopCorrect.textContent = stopCorrect;
  elements.ictStopFail.textContent = stopFail;
  elements.ictSsdStat.textContent = Math.round(ict.currentSsdMs || Number(elements.ictSsd.value));
}

function readIctConfig() {
  const ssd = clampNumber(elements.ictSsd.value, 0, 900);
  return createIctConfig({
    blocks: clampNumber(elements.ictBlocks.value, 1, 8),
    trialsPerBlock: clampNumber(elements.ictTrialsPerBlock.value, 8, 80),
    calibrationTrials: clampNumber(elements.ictCalibrationTrials.value, 0, 40),
    cueType: elements.ictCueType.value,
    fixationMs: clampNumber(elements.ictFixationMs.value, 100, 2000),
    stopProbability: clampNumber(elements.ictStopProbability.value, 5, 50) / 100,
    stopSignalDelayMs: ssd,
    minStopSignalDelayMs: 0,
    maxStopSignalDelayMs: 900,
    stopSignalStepMs: clampNumber(elements.ictSsdStep.value, 10, 150),
    stopSignalMode: elements.ictStopSignalMode.value,
    softDeadlineEnabled: elements.ictSoftDeadlineEnabled.checked,
    softDeadlineMs: clampNumber(elements.ictSoftDeadline.value, 350, 3000)
  });
}

function ictSettingsSummary() {
  return {
    blocks: Number(elements.ictBlocks.value),
    trialsPerBlock: Number(elements.ictTrialsPerBlock.value),
    calibrationTrials: Number(elements.ictCalibrationTrials.value),
    cueType: elements.ictCueType.value,
    fixationMs: Number(elements.ictFixationMs.value),
    stopProbability: Number(elements.ictStopProbability.value) / 100,
    stopSignalDelayMs: Number(elements.ictSsd.value),
    stopSignalStepMs: Number(elements.ictSsdStep.value),
    stopSignalMode: elements.ictStopSignalMode.value,
    softDeadlineEnabled: elements.ictSoftDeadlineEnabled.checked,
    softDeadlineMs: Number(elements.ictSoftDeadline.value)
  };
}

function ictFeedbackText(result) {
  if (result.stopTrial) return result.correct ? "Stopped successfully." : "Failed stop. Try to withhold when signaled.";
  if (!result.response) return "Too slow. Respond on go trials.";
  if (result.deadlineMiss) return "Correct key, but too slow.";
  return result.correct ? "Correct go response." : `Wrong key. Expected ${result.expected}.`;
}

function ictStopSuccessRate() {
  const stopTrials = ict.results.filter((result) => result.stopTrial);
  if (!stopTrials.length) return 0;
  return roundMetric(stopTrials.filter((result) => result.correct).length / stopTrials.length);
}

function scheduleIct(callback, delayMs) {
  const timer = setTimeout(() => {
    ict.timers = ict.timers.filter((item) => item !== timer);
    callback();
  }, delayMs);
  ict.timers.push(timer);
}

function clearIctTimers() {
  ict.timers.forEach((timer) => clearTimeout(timer));
  ict.timers = [];
}

function resetIctOutput() {
  elements.ictOutput.textContent = JSON.stringify({
    input: "Press F/Left for left cues and J/Right for right cues. Withhold response when the stop signal appears.",
    settings: ictSettingsSummary(),
    score: { goCorrect: 0, stopCorrect: 0, failedStops: 0 }
  }, null, 2);
}

function resetUfovOutput() {
  elements.ufovOutput.textContent = JSON.stringify({
    input: "Press Start Session. Identify the center symbol, then choose the peripheral target direction.",
    settings: ufovSettingsSummary(),
    score: { correct: 0, wrong: 0 }
  }, null, 2);
}

function ufovSectorPosition(sector) {
  const positions = {
    N: { x: 50, y: 16 },
    NE: { x: 76, y: 24 },
    E: { x: 84, y: 50 },
    SE: { x: 76, y: 76 },
    S: { x: 50, y: 84 },
    SW: { x: 24, y: 76 },
    W: { x: 16, y: 50 },
    NW: { x: 24, y: 24 }
  };
  return positions[sector] ?? positions.N;
}

function recordExerciseProgress(exerciseId, sessionData) {
  selectedStatsExercise = exerciseId;
  const progress = loadExerciseProgress();
  const dateKey = localDateKey();
  progress.days ??= {};
  progress.days[dateKey] ??= {};
  progress.days[dateKey][exerciseId] ??= emptyExerciseProgress();

  const exercise = progress.days[dateKey][exerciseId];
  const durationMs = Math.max(0, Math.round(sessionData.durationMs ?? 0));
  const completedTrials = Math.max(0, Math.round(sessionData.completedTrials ?? 0));
  const correct = Math.max(0, Math.round(sessionData.correct ?? 0));
  const incorrect = Math.max(0, Math.round(sessionData.incorrect ?? 0));
  const avgAnswerSpeedMs = roundMetric(sessionData.avgAnswerSpeedMs);
  const difficultyScore = roundMetric(sessionData.difficultyScore ?? 1);
  const difficultyWeight = calculateExerciseWeight(exerciseId, sessionData.settings ?? {});
  const weightedScore = roundMetric(sessionData.weightedScore ?? calculateWeightedScore(sessionData.accuracy, difficultyScore));
  const microMetrics = deriveMicroMetrics(exerciseId, sessionData);
  const sessionRecord = {
    id: `${exerciseId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    exerciseId,
    status: sessionData.status,
    startedAt: new Date(Date.now() - durationMs).toISOString(),
    endedAt: new Date().toISOString(),
    durationMs,
    completedTrials,
    correct,
    incorrect,
    rawAccuracy: roundMetric(sessionData.accuracy),
    avgAnswerSpeedMs,
    difficultyScore,
    difficultyWeight,
    weightedScore,
    microMetrics,
    settingsSnapshot: sessionData.settings,
    trialData: sessionData.trialData ?? []
  };
  const xpAward = awardSessionXp(progress, sessionRecord);
  sessionRecord.xpAward = xpAward;
  const coinAward = cogniUiMode === "play" ? sessionCoinAward(exerciseId, durationMs, sessionData.status) : 0;
  if (coinAward > 0) {
    creditScreenTimeWallet(coinAward, `${exerciseId.toUpperCase()} training`, { session: sessionRecord.id });
    pendingSessionCoinFloat += coinAward;
  }
  sessionRecord.coinAward = coinAward;

  exercise.sessions += 1;
  exercise.durationMs += durationMs;
  exercise.completedTrials += completedTrials;
  exercise.correct += correct;
  exercise.incorrect += incorrect;
  exercise.weightedScoreTotal = (exercise.weightedScoreTotal ?? 0) + (weightedScore ?? 0);
  exercise.difficultyScoreTotal = (exercise.difficultyScoreTotal ?? 0) + (difficultyScore ?? 0);
  exercise.answerSpeedTotalMs = (exercise.answerSpeedTotalMs ?? 0) + (avgAnswerSpeedMs ?? 0);
  exercise.answerSpeedSessions = (exercise.answerSpeedSessions ?? 0) + (avgAnswerSpeedMs == null ? 0 : 1);
  exercise.lastStatus = sessionData.status;
  exercise.lastUpdatedAt = sessionRecord.endedAt;

  progress.sessions ??= [];
  progress.sessions.push(sessionRecord);
  progress.sessions = progress.sessions.slice(-1000);

  exercise.history.push(sessionRecord);
  exercise.history = exercise.history.slice(-30);

  saveExerciseProgress(progress);
  // First completed exercise of the day: celebrate the running streak.
  maybeNotifyStreak(progress);
  renderStatistics();
  renderHomePage();
  if (elements.appShell.classList.contains("profile-open")) renderProfile();
  if (elements.socialLeaderboardDialog?.open) renderSocialLeaderboard();
  return {
    coinAward,
    session: {
      status: sessionData.status,
      durationMinutes: roundMetric(durationMs / 60000),
      completedTrials,
      correct,
      incorrect,
      accuracy: roundMetric(sessionData.accuracy),
      avgAnswerSpeedMs,
      difficultyScore,
      difficultyWeight,
      weightedScore
    },
    today: formatExerciseProgress(exercise)
  };
}

function deriveMicroMetrics(exerciseId, sessionData) {
  const trialData = sessionData.trialData ?? [];
  const settings = sessionData.settings ?? {};
  const reactionTimes = extractReactionTimes(trialData);
  const base = {
    rtMedianMs: medianMetric(reactionTimes),
    rtSdMs: standardDeviationMetric(reactionTimes),
    breakdownTrial: detectBreakdownTrial(trialData),
    confidence95: confidenceInterval95(sessionData.accuracy, sessionData.completedTrials)
  };

  if (exerciseId === "nback") {
    const score = scoreQuadNBackSession(trialData, settings.activeModalities ?? ["position"]);
    return {
      ...base,
      hits: score.hits,
      misses: score.misses,
      falseAlarms: score.falseAlarms,
      correctRejections: score.correctRejections,
      dPrime: score.dPrime,
      fidelity: score.dPrime,
      cognitiveLoad: (settings.n ?? 1) * (settings.activeModalities?.length ?? 1)
    };
  }

  if (exerciseId === "ict") {
    const goTrials = trialData.filter((trial) => !trial.stopTrial);
    const stopTrials = trialData.filter((trial) => trial.stopTrial);
    const meanGoRt = mean(goTrials.map((trial) => trial.reactionTimeMs));
    const meanSsd = mean(stopTrials.map((trial) => trial.stopSignalDelayMs)) ?? settings.stopSignalDelayMs;
    const stopSuccess = stopTrials.length ? stopTrials.filter((trial) => trial.correct).length / stopTrials.length : 0;
    return {
      ...base,
      ssrtMs: Number.isFinite(meanGoRt) && Number.isFinite(meanSsd) ? Math.max(0, Math.round(meanGoRt - meanSsd)) : null,
      noGoAccuracy: roundMetric(stopSuccess),
      postErrorRecoveryTrials: postErrorRecoveryTrials(trialData),
      failedStops: stopTrials.filter((trial) => !trial.correct).length
    };
  }

  if (exerciseId === "cct") {
    return {
      ...base,
      neuralStabilityRtSdMs: standardDeviationMetric(reactionTimes),
      postErrorRecoveryTrials: postErrorRecoveryTrials(trialData),
      minIntervalMs: Math.min(...trialData.map((trial) => trial.intervalMs).filter(Number.isFinite), settings.minimumIntervalMs ?? Infinity)
    };
  }

  if (exerciseId === "rrt") {
    const neighborSlips = trialData.filter((trial) => !trial.correct && ["space2d", "space3d", "linear"].includes(trial.mode)).length;
    return {
      ...base,
      inferenceLatencyMs: medianMetric(reactionTimes),
      neighborSlips,
      relationalPremiseLoad: mean(trialData.map((trial) => trial.premiseCount).filter(Number.isFinite)) ?? settings.premiseCount
    };
  }

  if (exerciseId === "mot") {
    return {
      ...base,
      speedThreshold: sessionData.accuracy >= 0.5 ? settings.ballSpeed : roundMetric((settings.ballSpeed ?? 0) * Math.max(0.25, sessionData.accuracy ?? 0)),
      occlusionRecovery: roundMetric(sessionData.accuracy),
      targetLoad: settings.targetCount
    };
  }

  if (exerciseId === "ufov") {
    return {
      ...base,
      msThreshold: sessionData.accuracy >= 0.5 ? settings.stimulusDurationMs : null,
      peripheralDepth: estimatePeripheralDepth(trialData),
      distractorLoad: settings.distractorCount
    };
  }

  return base;
}

function renderStatistics() {
  if (!elements.statsGrid) {
    if (elements.appShell.classList.contains("profile-open")) renderProfile();
    return;
  }
  const storedProgress = loadExerciseProgress();
  const exerciseIds = ["nback", "rrt", "cct", "ict", "mot", "ufov"];
  const labels = {
    nback: "N-Back",
    rrt: "Relational Reasoning",
    cct: "Cognitive Control Training",
    ict: "Inhibitory Control Training",
    mot: "3D MOT",
    ufov: "UFOV"
  };

  if (!exerciseIds.includes(selectedStatsExercise)) selectedStatsExercise = "nback";
  if (!["daily", "weekly", "monthly", "all"].includes(selectedStatsTimeframe)) selectedStatsTimeframe = "daily";
  const allExercises = formatExerciseProgress(aggregateAllExerciseProgress(storedProgress, exerciseIds, selectedStatsTimeframe));
  const rawSelectedSessions = filteredProgressSessions(storedProgress, selectedStatsExercise, selectedStatsTimeframe);
  const nbackLevelOptions = selectedStatsExercise === "nback" ? nBackLevelOptions(rawSelectedSessions) : [];
  const nbackModeOptions = selectedStatsExercise === "nback" ? nBackModeOptions(rawSelectedSessions) : [];
  if (selectedStatsExercise !== "nback") {
    selectedNBackStatsLevel = "all";
    selectedNBackStatsMode = "all";
  }
  if (selectedStatsExercise === "nback" && !nbackLevelOptions.some((option) => option.key === selectedNBackStatsLevel)) {
    selectedNBackStatsLevel = "all";
  }
  if (selectedStatsExercise === "nback" && !nbackModeOptions.some((option) => option.key === selectedNBackStatsMode)) {
    selectedNBackStatsMode = "all";
  }
  const selectedSessions = selectedStatsExercise === "nback"
    ? filterNBackSessions(rawSelectedSessions, selectedNBackStatsLevel, selectedNBackStatsMode)
    : rawSelectedSessions;
  const item = selectedStatsExercise === "nback"
    ? formatExerciseProgress(progressFromSessions(selectedSessions))
    : formatExerciseProgress(aggregateExerciseProgress(storedProgress, selectedStatsExercise, selectedStatsTimeframe));
  const allSessions = filteredProgressSessions(storedProgress, null, selectedStatsTimeframe);
  const labSummary = summarizeLabSessions(selectedSessions, selectedStatsExercise);
  const cognitiveMap = summarizeCognitiveMap(allSessions);
  elements.statsExerciseTabs.forEach((button) => {
    button.classList.toggle("active", button.dataset.statsExercise === selectedStatsExercise);
  });
  elements.statsExercisePickerLabel.textContent = labels[selectedStatsExercise];
  elements.statsTimeframeTabs.forEach((button) => {
    button.classList.toggle("active", button.dataset.statsTimeframe === selectedStatsTimeframe);
  });

  elements.statsTimeframeLabel.textContent = formatTimeframeLabel(selectedStatsTimeframe);
  elements.statsTotalMinutes.textContent = `${allExercises.durationMinutes ?? 0} min`;
  elements.statsTotalSessions.textContent = allExercises.sessions;
  elements.statsTotalTrials.textContent = allExercises.completedTrials;
  elements.statsTotalAccuracy.textContent = `${Math.round(allExercises.accuracy * 100)}%`;

  elements.statsGrid.innerHTML = `
    ${selectedStatsExercise === "nback" ? renderNBackSettingsFilter(nbackLevelOptions, nbackModeOptions) : ""}
    <article class="stat-card selected-stat-card">
      <div>
        <span>Selected Exercise</span>
        <h2>${labels[selectedStatsExercise]}${selectedStatsExercise === "nback" ? ` · ${escapeHtml(nBackFilterLabel(selectedNBackStatsLevel, selectedNBackStatsMode))}` : ""}</h2>
        <p>${item.sessions ? `Last saved ${formatStatTime(item.lastUpdatedAt)}.` : `No sessions recorded for ${formatTimeframeLabel(selectedStatsTimeframe).toLowerCase()}.`}</p>
      </div>
      <dl class="stat-metrics">
        <div><dt>Time</dt><dd>${item.durationMinutes} min</dd></div>
        <div><dt>Sessions</dt><dd>${item.sessions}</dd></div>
        <div><dt>Trials</dt><dd>${item.completedTrials}</dd></div>
        <div><dt>Accuracy</dt><dd>${Math.round(item.accuracy * 100)}%</dd></div>
        <div><dt>Speed</dt><dd>${formatSpeed(item.avgAnswerSpeedMs)}</dd></div>
        <div><dt>Difficulty</dt><dd>${item.avgDifficultyScore}</dd></div>
        ${selectedStatsExercise === "nback" ? "" : `<div><dt>Weighted</dt><dd>${item.avgWeightedScore}</dd></div>`}
      </dl>
    </article>
    <article class="stat-card level-progress-card">
      <div>
        <span>Level Progress</span>
        <h2>${formatLevelProgressLabel(selectedStatsExercise, item.avgDifficultyScore)}</h2>
        <p>Simple progress view based on recent accuracy and task difficulty.</p>
      </div>
      <div class="level-progress-track"><span style="width: ${Math.round(clamp01(item.accuracy) * 100)}%"></span></div>
    </article>
  `;
  updateSegmentedControls();
  window.requestAnimationFrame(updateSegmentedControls);
  animateStatisticsRefresh();
}

function closeStatsExercisePicker() {
  if (!elements.statsExercisePicker || !elements.statsExercisePickerButton) return;
  elements.statsExercisePicker.classList.remove("open");
  elements.statsExercisePickerButton.setAttribute("aria-expanded", "false");
}

function updateSegmentedControls() {
  document.querySelectorAll(".segmented-control").forEach((control) => {
    const active = control.querySelector("button.active");
    if (!active) {
      control.style.setProperty("--active-opacity", "0");
      return;
    }
    control.style.setProperty("--active-left", `${active.offsetLeft}px`);
    control.style.setProperty("--active-width", `${active.offsetWidth}px`);
    control.style.setProperty("--active-opacity", "1");
  });

  if (cogniUiMode === "pro") { queueSegSync(); return; }
  document.querySelectorAll(".profile-view-switch, .profile-timeframe-control").forEach((control) => {
    control.classList.remove("seg-sliding");
    control.style.removeProperty("--seg-x");
    control.style.removeProperty("--seg-y");
    control.style.removeProperty("--seg-w");
    control.style.removeProperty("--seg-h");
  });
}

// ---------------------------------------------------------------------------
// Sliding thumbs for segmented controls (web skin). The black pill is one
// element that slides between the options instead of each button repainting.
// It survives a re-render: a control that comes back under the same key
// starts its thumb where the old one was and slides from there.
// ---------------------------------------------------------------------------
const segThumbMemory = new Map();
let segSyncQueued = false;

function segControlKey(control) {
  return control.id || control.dataset.segKey || `${control.className}|${control.getAttribute("aria-label") ?? ""}`;
}

function syncSegThumbs() {
  if (cogniUiMode !== "pro") return;
  document.querySelectorAll(".seg-sliding:not(.ob-battery)").forEach((control) => {
    if (control.closest("[hidden]")) return;
    let thumb = control.querySelector(":scope > .seg-thumb-pro");
    if (!thumb) {
      thumb = document.createElement("i");
      thumb.className = "seg-thumb-pro";
      thumb.setAttribute("aria-hidden", "true");
      control.prepend(thumb);
    }
    const active = control.querySelector(':scope > button.active, :scope > button[aria-pressed="true"], :scope > button[aria-selected="true"]');
    if (!active) { control.classList.remove("has-thumb"); return; }
    // A control on a page that is not showing has no geometry yet; leave it
    // for the sync that runs when the page appears.
    if (!active.offsetWidth) return;
    const target = { x: active.offsetLeft, y: active.offsetTop, w: active.offsetWidth, h: active.offsetHeight, r: getComputedStyle(active).borderRadius };
    const key = segControlKey(control);
    const apply = (g) => {
      thumb.style.setProperty("--seg-x", `${g.x}px`);
      thumb.style.setProperty("--seg-y", `${g.y}px`);
      thumb.style.setProperty("--seg-w", `${g.w}px`);
      thumb.style.setProperty("--seg-h", `${g.h}px`);
      thumb.style.setProperty("--seg-r", g.r);
    };
    if (!control.dataset.segReady) {
      const previous = segThumbMemory.get(key);
      thumb.style.transition = "none";
      apply(previous ?? target);
      control.classList.add("has-thumb");
      void thumb.offsetWidth;
      thumb.style.transition = "";
      control.dataset.segReady = "1";
      if (previous) window.requestAnimationFrame(() => apply(target));
    } else {
      apply(target);
      control.classList.add("has-thumb");
    }
    segThumbMemory.set(key, target);
  });
}

function queueSegSync() {
  if (segSyncQueued) return;
  segSyncQueued = true;
  window.requestAnimationFrame(() => { segSyncQueued = false; syncSegThumbs(); });
}

// Re-render a page while keeping the viewport where it was, so switching a
// segmented control reads as changing the data, not reloading the page.
function keepScroll(fn) {
  const content = document.querySelector(".app-content");
  const y = window.scrollY;
  const cy = content?.scrollTop ?? 0;
  fn();
  window.scrollTo(0, y);
  if (content) content.scrollTop = cy;
}

if (cogniUiMode === "pro") {
  new MutationObserver(queueSegSync).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "aria-pressed", "aria-selected", "hidden"] });
  window.addEventListener("resize", queueSegSync);
  queueSegSync();
}

function animateStatisticsRefresh() {
  [document.querySelector(".stats-summary"), elements.statsGrid].forEach((node) => {
    if (!node) return;
    node.classList.remove("stats-refreshing");
    void node.offsetWidth;
    node.classList.add("stats-refreshing");
    window.setTimeout(() => node.classList.remove("stats-refreshing"), 170);
  });
}

function aggregateExerciseProgress(progress, exerciseId, timeframe) {
  const days = progress.days ?? {};
  return Object.entries(days).reduce((summary, [dateKey, day]) => {
    if (!isDateInStatsTimeframe(dateKey, timeframe)) return summary;
    return mergeExerciseProgress(summary, day[exerciseId] ?? emptyExerciseProgress());
  }, emptyExerciseProgress());
}

function aggregateAllExerciseProgress(progress, exerciseIds, timeframe) {
  return exerciseIds.reduce((summary, exerciseId) => {
    return mergeExerciseProgress(summary, aggregateExerciseProgress(progress, exerciseId, timeframe));
  }, emptyExerciseProgress());
}

function mergeExerciseProgress(summary, item) {
  summary.sessions += item.sessions ?? 0;
  summary.durationMs += item.durationMs ?? 0;
  summary.completedTrials += item.completedTrials ?? 0;
  summary.correct += item.correct ?? 0;
  summary.incorrect += item.incorrect ?? 0;
  summary.weightedScoreTotal += item.weightedScoreTotal ?? 0;
  summary.difficultyScoreTotal += item.difficultyScoreTotal ?? 0;
  summary.answerSpeedTotalMs += item.answerSpeedTotalMs ?? 0;
  summary.answerSpeedSessions += item.answerSpeedSessions ?? 0;
  summary.history.push(...(item.history ?? []));
  if (item.lastUpdatedAt && (!summary.lastUpdatedAt || new Date(item.lastUpdatedAt) > new Date(summary.lastUpdatedAt))) {
    summary.lastUpdatedAt = item.lastUpdatedAt;
    summary.lastStatus = item.lastStatus;
  }
  return summary;
}

function isDateInStatsTimeframe(dateKey, timeframe) {
  if (timeframe === "all") return true;
  const today = new Date(localDateKey());
  const date = new Date(dateKey);
  if (Number.isNaN(date.getTime())) return false;
  const diffDays = Math.floor((today - date) / 86400000);
  if (timeframe === "daily") return diffDays === 0;
  if (timeframe === "weekly") return diffDays >= 0 && diffDays < 7;
  if (timeframe === "monthly") return diffDays >= 0 && diffDays < 30;
  return false;
}

function formatTimeframeLabel(timeframe) {
  const labels = {
    daily: "Daily",
    weekly: "Weekly",
    monthly: "Monthly",
    all: "All time"
  };
  return labels[timeframe] ?? "Daily";
}

function formatSpeed(value) {
  return value == null ? "--" : `${Math.round(value)} ms`;
}

function formatStatTime(value) {
  if (!value) return "never";
  return new Date(value).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function emptyExerciseProgress() {
  return {
    sessions: 0,
    durationMs: 0,
    completedTrials: 0,
    correct: 0,
    incorrect: 0,
    weightedScoreTotal: 0,
    difficultyScoreTotal: 0,
    answerSpeedTotalMs: 0,
    answerSpeedSessions: 0,
    lastStatus: null,
    lastUpdatedAt: null,
    history: []
  };
}

function formatExerciseProgress(progress) {
  const attempts = progress.correct + progress.incorrect;
  return {
    sessions: progress.sessions,
    durationMinutes: roundMetric(progress.durationMs / 60000),
    completedTrials: progress.completedTrials,
    correct: progress.correct,
    incorrect: progress.incorrect,
    accuracy: attempts ? roundMetric(progress.correct / attempts) : 0,
    avgAnswerSpeedMs: progress.answerSpeedSessions ? Math.round(progress.answerSpeedTotalMs / progress.answerSpeedSessions) : null,
    avgDifficultyScore: progress.sessions ? roundMetric((progress.difficultyScoreTotal ?? 0) / progress.sessions) : 0,
    avgWeightedScore: progress.sessions ? roundMetric((progress.weightedScoreTotal ?? 0) / progress.sessions) : 0,
    lastStatus: progress.lastStatus,
    lastUpdatedAt: progress.lastUpdatedAt
  };
}

function progressFromSessions(sessions) {
  return sessions.reduce((summary, sessionRecord) => {
    const completedTrials = Math.max(0, Number(sessionRecord.completedTrials) || 0);
    const accuracy = clamp01(Number(sessionRecord.rawAccuracy) || 0);
    const correct = Math.round(completedTrials * accuracy);
    summary.sessions += 1;
    summary.durationMs += Math.max(0, Number(sessionRecord.durationMs) || 0);
    summary.completedTrials += completedTrials;
    summary.correct += correct;
    summary.incorrect += Math.max(0, completedTrials - correct);
    summary.weightedScoreTotal += Number(sessionRecord.weightedScore) || 0;
    summary.difficultyScoreTotal += Number(sessionRecord.difficultyScore) || 0;
    if (Number.isFinite(sessionRecord.avgAnswerSpeedMs)) {
      summary.answerSpeedTotalMs += Number(sessionRecord.avgAnswerSpeedMs);
      summary.answerSpeedSessions += 1;
    }
    summary.history.push(sessionRecord);
    if (sessionRecord.endedAt && (!summary.lastUpdatedAt || new Date(sessionRecord.endedAt) > new Date(summary.lastUpdatedAt))) {
      summary.lastUpdatedAt = sessionRecord.endedAt;
      summary.lastStatus = sessionRecord.status;
    }
    return summary;
  }, emptyExerciseProgress());
}

function nBackLevelOptions(sessions) {
  const options = new Map([
    ["all", { key: "all", label: "All levels", sessions: sessions.length }],
    ["1", { key: "1", label: "1-back", sessions: 0 }],
    ["2", { key: "2", label: "2-back", sessions: 0 }],
    ["3", { key: "3", label: "3-back", sessions: 0 }],
    ["4", { key: "4", label: "4-back", sessions: 0 }]
  ]);
  sessions.forEach((sessionRecord) => {
    const key = nBackLevelKey(sessionRecord);
    const current = options.get(key) ?? { key, label: nBackLevelLabel(key), sessions: 0 };
    current.sessions += 1;
    options.set(key, current);
  });
  return [...options.values()];
}

function nBackModeOptions(sessions) {
  const options = new Map([
    ["all", { key: "all", label: "All modes", sessions: sessions.length }],
    ["1", { key: "1", label: "Single", sessions: 0 }],
    ["2", { key: "2", label: "Dual", sessions: 0 }],
    ["3", { key: "3", label: "Triple", sessions: 0 }],
    ["4", { key: "4", label: "Quad", sessions: 0 }]
  ]);
  sessions.forEach((sessionRecord) => {
    const key = nBackModeKey(sessionRecord);
    const current = options.get(key) ?? { key, label: nBackModeLabel(key), sessions: 0 };
    current.sessions += 1;
    options.set(key, current);
  });
  return [...options.values()];
}

function filterNBackSessions(sessions, levelKey, modeKey) {
  return sessions.filter((sessionRecord) => {
    const levelMatch = levelKey === "all" || nBackLevelKey(sessionRecord) === levelKey;
    const modeMatch = modeKey === "all" || nBackModeKey(sessionRecord) === modeKey;
    return levelMatch && modeMatch;
  });
}

function nBackLevelKey(sessionRecord) {
  const n = Math.round(Number(sessionRecord.settingsSnapshot?.n ?? 0));
  return n > 0 ? String(n) : "unknown";
}

function nBackLevelLabel(levelKey) {
  if (levelKey === "all") return "All levels";
  if (levelKey === "unknown") return "Unknown";
  return `${levelKey}-back`;
}

function nBackModeKey(sessionRecord) {
  const count = Math.max(1, Math.min(4, (sessionRecord.settingsSnapshot?.activeModalities ?? []).length || 1));
  return String(count);
}

function nBackModeLabel(modeKey) {
  const labels = {
    all: "All modes",
    "1": "Single",
    "2": "Dual",
    "3": "Triple",
    "4": "Quad"
  };
  return labels[modeKey] ?? "Custom";
}

function nBackFilterLabel(levelKey, modeKey) {
  return `${nBackLevelLabel(levelKey)} · ${nBackModeLabel(modeKey)}`;
}

function renderNBackSettingsFilter(levelOptions, modeOptions) {
  return `
    <article class="nback-mode-filter" aria-label="N-back settings dashboard selector">
      <div>
        <span>N-Back Dashboard</span>
        <strong>Specific settings</strong>
      </div>
      <div class="nback-filter-stack">
        <div class="nback-filter-row" aria-label="N-back level stats">
          ${levelOptions.map((option) => `
            <button class="${option.key === selectedNBackStatsLevel ? "active" : ""}" data-nback-stats-level="${escapeHtml(option.key)}" type="button">
              ${escapeHtml(option.label)}
              <small>${option.sessions}</small>
            </button>
          `).join("")}
        </div>
        <div class="nback-filter-row" aria-label="N-back mode stats">
          ${modeOptions.map((option) => `
            <button class="${option.key === selectedNBackStatsMode ? "active" : ""}" data-nback-stats-mode="${escapeHtml(option.key)}" type="button">
              ${escapeHtml(option.label)}
              <small>${option.sessions}</small>
            </button>
          `).join("")}
        </div>
      </div>
    </article>
  `;
}

function filteredProgressSessions(progress, exerciseId, timeframe) {
  return (progress.sessions ?? []).filter((sessionRecord) => {
    if (exerciseId && sessionRecord.exerciseId !== exerciseId) return false;
    return isDateInStatsTimeframe(localDateKey(new Date(sessionRecord.endedAt ?? sessionRecord.startedAt)), timeframe);
  });
}

function summarizeLabSessions(sessions, exerciseId) {
  const metrics = sessions.map((sessionRecord) => sessionRecord.microMetrics ?? deriveMicroMetrics(sessionRecord.exerciseId, {
    ...sessionRecord,
    accuracy: sessionRecord.rawAccuracy,
    settings: sessionRecord.settingsSnapshot,
    trialData: sessionRecord.trialData ?? []
  }));
  const rtValues = sessions.flatMap((sessionRecord) => extractReactionTimes(sessionRecord.trialData ?? []));
  const accuracySeries = sessions.map((sessionRecord, index) => ({
    index: index + 1,
    accuracy: sessionRecord.rawAccuracy ?? 0,
    difficulty: sessionRecord.difficultyScore ?? 0,
    endedAt: sessionRecord.endedAt
  }));
  return {
    exerciseId,
    sessions,
    metrics,
    rtValues,
    accuracySeries,
    rtSdMs: standardDeviationMetric(rtValues),
    rtMedianMs: medianMetric(rtValues),
    dPrime: mean(metrics.map((metric) => metric.dPrime ?? metric.fidelity).filter(Number.isFinite)),
    breakdownTrial: firstFinite(metrics.map((metric) => metric.breakdownTrial)),
    confidence95: confidenceInterval95(mean(sessions.map((sessionRecord) => sessionRecord.rawAccuracy).filter(Number.isFinite)) ?? 0, sessions.reduce((sum, sessionRecord) => sum + (sessionRecord.completedTrials ?? 0), 0)),
    primary: summarizePrimaryLabMetric(exerciseId, metrics)
  };
}

function summarizePrimaryLabMetric(exerciseId, metrics) {
  const specs = {
    nback: ["d-Prime Fidelity", "dPrime", "Signal/noise separation"],
    rrt: ["Inference Latency", "inferenceLatencyMs", "Thinking time after premises"],
    cct: ["Neural Stability", "neuralStabilityRtSdMs", "Reaction-time standard deviation"],
    ict: ["SSRT", "ssrtMs", "Mental brake speed"],
    mot: ["Speed Threshold", "speedThreshold", "Estimated 50% tracking speed"],
    ufov: ["ms Threshold", "msThreshold", "Minimum useful exposure"]
  };
  const [label, key, caption] = specs[exerciseId] ?? specs.nback;
  const value = mean(metrics.map((metric) => metric[key]).filter(Number.isFinite));
  return { label, key, caption, value: roundMetric(value) };
}

function summarizeCognitiveMap(sessions) {
  const byExercise = Object.groupBy ? Object.groupBy(sessions, (item) => item.exerciseId) : groupByExercise(sessions);
  return {
    "Fluid Reasoning": cognitiveAxisScore(byExercise.rrt ?? []),
    "Working Memory": cognitiveAxisScore(byExercise.nback ?? []),
    "Processing Speed": cognitiveAxisScore([...(byExercise.cct ?? []), ...(byExercise.ufov ?? [])]),
    "Relational Fluency": cognitiveAxisScore([...(byExercise.rrt ?? []), ...(byExercise.mot ?? [])])
  };
}

function groupByExercise(sessions) {
  return sessions.reduce((groups, sessionRecord) => {
    groups[sessionRecord.exerciseId] ??= [];
    groups[sessionRecord.exerciseId].push(sessionRecord);
    return groups;
  }, {});
}

function cognitiveAxisScore(sessions) {
  if (!sessions.length) return 0;
  const weighted = mean(sessions.map((sessionRecord) => sessionRecord.weightedScore).filter(Number.isFinite)) ?? 0;
  return Math.round(clamp01(weighted / 160) * 100);
}

function renderLabStats({ item, labSummary, cognitiveMap, exerciseLabel, exerciseId, timeframeLabel }) {
  const metric = labSummary.primary;
  const ci = labSummary.confidence95;
  return `
    <article class="stat-card selected-stat-card lab-selected-card">
      <div>
        <span>Pro Lab</span>
        <h2>${escapeHtml(exerciseLabel)}</h2>
        <p>${labSummary.sessions.length ? `${labSummary.sessions.length} lab sessions in ${timeframeLabel.toLowerCase()}.` : `No lab records yet for ${timeframeLabel.toLowerCase()}.`}</p>
      </div>
      <dl class="stat-metrics">
        <div><dt>${escapeHtml(metric.label)}</dt><dd>${formatLabMetric(metric)}</dd></div>
        <div><dt>RTSD</dt><dd>${formatSpeed(labSummary.rtSdMs)}</dd></div>
        <div><dt>RT Median</dt><dd>${formatSpeed(labSummary.rtMedianMs)}</dd></div>
        <div><dt>95% CI</dt><dd>${ci ? `${Math.round(ci.low * 100)}-${Math.round(ci.high * 100)}%` : "--"}</dd></div>
        <div><dt>Breakdown</dt><dd>${labSummary.breakdownTrial ? `Trial ${labSummary.breakdownTrial}` : "--"}</dd></div>
        ${exerciseId === "nback" ? "" : `<div><dt>Weighted</dt><dd>${item.avgWeightedScore}</dd></div>`}
      </dl>
    </article>
    <article class="stat-card lab-chart-card">
      <div>
        <span>Neural Stability Histogram</span>
        <h2>Reaction-Time Distribution</h2>
        <p>A narrower curve means responses are becoming more consistent under load.</p>
      </div>
      ${renderRtHistogram(labSummary.rtValues)}
    </article>
    <article class="stat-card lab-chart-card">
      <div>
        <span>d-Prime Fidelity</span>
        <h2>Signal vs Noise</h2>
        <p>Tracks filtering quality separately from simple accuracy.</p>
      </div>
      ${renderFidelityGraph(labSummary.accuracySeries)}
    </article>
    <article class="stat-card lab-chart-card">
      <div>
        <span>Cognitive Map</span>
        <h2>Training Profile</h2>
        <p>Radar-style profile of current cognitive bottlenecks.</p>
      </div>
      ${renderCognitiveMap(cognitiveMap)}
    </article>
    <article class="stat-card lab-chart-card">
      <div>
        <span>P-FIT Activation Proxy</span>
        <h2>Frontoparietal Load</h2>
        <p>Visual proxy based on task difficulty and progress, not a medical brain scan.</p>
      </div>
      ${renderPfitHeatmap(exerciseId, item.avgDifficultyScore, item.accuracy)}
    </article>
    <article class="stat-card lab-chart-card">
      <div>
        <span>Breakdown Point Detection</span>
        <h2>Neural Fatigue Marker</h2>
        <p>${labSummary.breakdownTrial ? `Accuracy first dropped around trial ${labSummary.breakdownTrial}.` : "No clear fatigue drop detected in the selected window."}</p>
      </div>
      ${renderBreakdownGraph(labSummary.accuracySeries, labSummary.breakdownTrial)}
    </article>
  `;
}

function renderRtHistogram(values) {
  const clean = values.filter(Number.isFinite);
  if (!clean.length) return `<div class="lab-empty">No reaction-time samples yet.</div>`;
  const min = Math.min(...clean);
  const max = Math.max(...clean);
  const bucketCount = 8;
  const buckets = Array.from({ length: bucketCount }, () => 0);
  clean.forEach((value) => {
    const index = max === min ? 0 : Math.min(bucketCount - 1, Math.floor(((value - min) / (max - min)) * bucketCount));
    buckets[index] += 1;
  });
  const peak = Math.max(...buckets, 1);
  return `<div class="rt-histogram">${buckets.map((count, index) => `<span style="height:${Math.max(8, (count / peak) * 100)}%" title="${Math.round(min + ((max - min) * index / bucketCount))} ms"></span>`).join("")}</div>`;
}

function renderFidelityGraph(series) {
  if (!series.length) return `<div class="lab-empty">No learning curve yet.</div>`;
  return `<div class="dual-axis-graph">${series.slice(-16).map((point) => {
    const accuracyHeight = Math.max(4, clamp01(point.accuracy) * 100);
    const difficultyHeight = Math.max(4, clamp01((point.difficulty ?? 0) / 12) * 100);
    return `<span><i style="height:${accuracyHeight}%"></i><b style="height:${difficultyHeight}%"></b></span>`;
  }).join("")}</div>`;
}

function renderCognitiveMap(map) {
  return `<div class="cognitive-map">${Object.entries(map).map(([label, value]) => `
    <div>
      <span>${escapeHtml(label)}</span>
      <b>${value}</b>
      <i style="--axis-value:${value}%"></i>
    </div>
  `).join("")}</div>`;
}

function renderPfitHeatmap(exerciseId, difficulty, accuracy) {
  const activation = Math.round(clamp01(((difficulty ?? 0) / 10 + (accuracy ?? 0)) / 2) * 100);
  const frontal = ["nback", "cct", "ict"].includes(exerciseId) ? activation : Math.round(activation * 0.72);
  const parietal = ["nback", "rrt", "mot", "ufov"].includes(exerciseId) ? activation : Math.round(activation * 0.68);
  return `
    <div class="pfit-map" style="--frontal:${frontal}%;--parietal:${parietal}%;--frontal-alpha:${frontal / 280};--parietal-alpha:${parietal / 270};--frontal-blur:${Math.max(8, frontal * 0.18)}px;--parietal-blur:${Math.max(8, parietal * 0.18)}px">
      <span class="pfit-node frontal">dlPFC</span>
      <span class="pfit-node parietal">Precuneus</span>
      <span class="pfit-link"></span>
    </div>
  `;
}

function renderBreakdownGraph(series, breakdownTrial) {
  if (!series.length) return `<div class="lab-empty">No session curve yet.</div>`;
  return `<div class="breakdown-graph">${series.slice(-20).map((point, index) => `
    <span class="${breakdownTrial && index + 1 >= breakdownTrial ? "fatigue" : ""}" style="height:${Math.max(4, clamp01(point.accuracy) * 100)}%"></span>
  `).join("")}</div>`;
}

function formatLabMetric(metric) {
  if (metric.value == null) return "--";
  if (/ms|Latency|SSRT|Threshold|Stability/i.test(metric.label)) return `${Math.round(metric.value)} ms`;
  return String(metric.value);
}

function formatLevelProgressLabel(exerciseId, difficulty) {
  const labels = {
    nback: "Next N-back Level",
    rrt: "Next Premise Load",
    cct: "Tighter Interval",
    ict: "Faster Stop Control",
    mot: "Higher Tracking Speed",
    ufov: "Shorter Exposure"
  };
  return `${labels[exerciseId] ?? "Next Level"} · ${roundMetric(difficulty ?? 0)}`;
}

function loadExerciseProgress() {
  try {
    return JSON.parse(localStorage.getItem(exerciseProgressStorageKey)) || { days: {} };
  } catch {
    return { days: {} };
  }
}

function saveExerciseProgress(progress) {
  try {
    localStorage.setItem(exerciseProgressStorageKey, JSON.stringify(progress));
  } catch {
    // Local progress is best-effort until the backend exists.
  }
}

function loadXpProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem(xpProgressStorageKey));
    return {
      totalXp: Math.max(0, Math.round(Number(saved?.totalXp) || 0)),
      events: Array.isArray(saved?.events) ? saved.events : []
    };
  } catch {
    return { totalXp: 0, events: [] };
  }
}

function saveXpProgress(progress) {
  try {
    localStorage.setItem(xpProgressStorageKey, JSON.stringify({
      totalXp: Math.max(0, Math.round(Number(progress.totalXp) || 0)),
      events: (progress.events ?? []).slice(0, 500)
    }));
  } catch {
    // Cogni points are local-first until account sync exists.
  }
}

function awardXpEvent(type, amount, label, meta = {}) {
  const xp = Math.max(0, Math.round(Number(amount) || 0));
  if (!xp) return null;
  const progress = loadXpProgress();
  if (meta.sourceId && progress.events?.some((event) => event.sourceId === meta.sourceId)) {
    return null;
  }
  const event = {
    id: `xp-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    type,
    label,
    amount: xp,
    sourceId: meta.sourceId ?? "",
    meta,
    createdAt: new Date().toISOString()
  };
  progress.totalXp = Math.max(0, Math.round(Number(progress.totalXp) || 0)) + xp;
  progress.events = [event, ...(progress.events ?? [])].slice(0, 500);
  saveXpProgress(progress);
  // XP feeds ranks only; coins come from the per-minute training rate and
  // daily quests so the earning rate shown in the app stays truthful.
  return event;
}

function loadScreenTimeWallet() {
  try {
    const saved = JSON.parse(localStorage.getItem(screenTimeWalletStorageKey));
    return {
      balance: Math.max(0, Math.round(Number(saved?.balance) || 0)),
      ledger: Array.isArray(saved?.ledger) ? saved.ledger : []
    };
  } catch {
    return { balance: 0, ledger: [] };
  }
}

function saveScreenTimeWallet(wallet) {
  try {
    localStorage.setItem(screenTimeWalletStorageKey, JSON.stringify({
      balance: Math.max(0, Math.round(Number(wallet.balance) || 0)),
      ledger: (wallet.ledger ?? []).slice(0, 300)
    }));
  } catch {
    // Wallet is local-first until account sync exists.
  }
}

function creditScreenTimeWallet(amount, label, meta = {}) {
  const points = Math.max(0, Math.round(Number(amount) || 0));
  if (!points) return;
  const wallet = loadScreenTimeWallet();
  wallet.balance += points;
  wallet.ledger = [{
    id: `wallet-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    kind: "earn",
    label,
    amount: points,
    meta,
    createdAt: new Date().toISOString()
  }, ...(wallet.ledger ?? [])].slice(0, 300);
  saveScreenTimeWallet(wallet);
}

// Minutes of screen time already unlocked today, summed from the wallet ledger, so
// the daily 3 h cap is enforced without a separate counter.
function unlockedScreenMinutesToday() {
  const today = localDateKey();
  const wallet = loadScreenTimeWallet();
  return (wallet.ledger ?? []).reduce((total, entry) => {
    if (entry.kind !== "spend" || !entry.meta?.minutes || !entry.createdAt) return total;
    if (localDateKey(new Date(entry.createdAt)) !== today) return total;
    return total + Number(entry.meta.minutes || 0);
  }, 0);
}

// Screen time still unlockable today, after the daily cap.
function remainingScreenMinutesToday() {
  return Math.max(0, screenTimeDailyCapMinutes - unlockedScreenMinutesToday());
}

function spendScreenTimeWallet(amount, label, meta = {}) {
  const points = Math.max(0, Math.round(Number(amount) || 0));
  const wallet = loadScreenTimeWallet();
  if (!points || wallet.balance < points) return false;
  wallet.balance -= points;
  wallet.ledger = [{
    id: `wallet-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    kind: "spend",
    label,
    amount: -points,
    meta,
    createdAt: new Date().toISOString()
  }, ...(wallet.ledger ?? [])].slice(0, 300);
  saveScreenTimeWallet(wallet);
  return true;
}

function loadDailyQuests() {
  const today = localDateKey();
  try {
    const saved = JSON.parse(localStorage.getItem(dailyQuestsStorageKey));
    if (saved?.dateKey === today && saved.quests) return saved;
  } catch {
    // Fall through to a fresh day.
  }
  return { dateKey: today, quests: {} };
}

function saveDailyQuests(state) {
  try {
    localStorage.setItem(dailyQuestsStorageKey, JSON.stringify(state));
  } catch {
    // Quest state is local-first until account sync exists.
  }
}

function loadCustomTasks() {
  try {
    const saved = JSON.parse(localStorage.getItem(customTasksStorageKey));
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function saveCustomTasks(tasks) {
  try {
    localStorage.setItem(customTasksStorageKey, JSON.stringify(tasks.slice(0, 30)));
  } catch {
    // Task list is local-first until account sync exists.
  }
}

function addCustomTask(label, reward) {
  const cleanLabel = String(label ?? "").trim().slice(0, 48);
  if (!cleanLabel) return false;
  const tasks = loadCustomTasks();
  tasks.push({
    id: `custom-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    label: cleanLabel,
    reward: Math.max(5, Math.min(100, Math.round(Number(reward) || 25))),
    kind: "honor"
  });
  saveCustomTasks(tasks);
  return true;
}

const customTaskExerciseLabels = {
  any: "Any exercise",
  nback: "N-Back",
  rrt: "Relational Reasoning (RRT)",
  cct: "Cognitive Control (CCT)",
  ict: "Inhibitory Control (ICT)",
  gridmemory: "Grid Memory",
  seqrecall: "Sequence Memory",
  numrecall: "Number Recall",
  verbal: "Word Memory",
  reaction: "Reaction Time",
  fallacy: "Spot the Fallacy",
  patience: "Patience"
};
// Every trainable exercise (classic + minis); "Any exercise" tasks count all.
const allTrainableExerciseIds = Object.keys(customTaskExerciseLabels).filter((id) => id !== "any");
const customTaskMinuteChoices = [5, 10, 15, 20, 30];

// User-built daily task: train a chosen exercise for a chosen number of
// minutes; pays the same 10 coins per minute as the preset train quests.
function addExerciseTask(exerciseId, minutes) {
  const cleanExercise = customTaskExerciseLabels[exerciseId] ? exerciseId : "any";
  const cleanMinutes = customTaskMinuteChoices.includes(Number(minutes)) ? Number(minutes) : 10;
  const tasks = loadCustomTasks();
  const duplicate = tasks.some((task) => task.kind === "exercise-minutes" && task.exerciseId === cleanExercise && task.target === cleanMinutes);
  if (duplicate) return false;
  tasks.push({
    id: `custom-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    label: `${customTaskExerciseLabels[cleanExercise]} · ${cleanMinutes} min`,
    reward: cleanMinutes * 10,
    kind: "exercise-minutes",
    exerciseId: cleanExercise,
    target: cleanMinutes
  });
  saveCustomTasks(tasks);
  return true;
}

function removeCustomTask(id) {
  saveCustomTasks(loadCustomTasks().filter((task) => task.id !== id));
}

function dailyQuestViews(progress) {
  const state = loadDailyQuests();
  const minutesToday = trainingMinutesForDate(progress, leaderboardExerciseIds, localDateKey());
  return [...dailyQuestDefs, ...loadCustomTasks()].map((def) => {
    let progressPct = 0;
    if (def.kind === "honor") progressPct = 1;
    if (def.kind === "session") progressPct = minutesToday > 0 ? 1 : 0;
    if (def.kind === "minutes") progressPct = clamp01(minutesToday / def.target);
    if (def.kind === "exercise-minutes") {
      const ids = def.exerciseId === "any" ? allTrainableExerciseIds : [def.exerciseId];
      progressPct = clamp01(trainingMinutesForDate(progress, ids, localDateKey()) / def.target);
    }
    if (def.kind === "detox") progressPct = isDailyDetoxDoneToday() ? 1 : 0;
    const claimed = Boolean(state.quests[def.id]?.claimed);
    return {
      ...def,
      progressPct,
      claimed,
      claimable: progressPct >= 1 && !claimed
    };
  });
}

function claimDailyQuest(id) {
  const quest = dailyQuestViews(loadExerciseProgress()).find((entry) => entry.id === id);
  if (!quest || !quest.claimable) return;
  const state = loadDailyQuests();
  state.quests[id] = { claimed: true, claimedAt: new Date().toISOString() };
  saveDailyQuests(state);
  creditScreenTimeWallet(quest.reward, quest.label, { quest: id });
  renderHomePage();
}

function screenTimeNativePlugin() {
  return window.Capacitor?.Plugins?.ScreenTime ?? null;
}

function loadScreenTimeLocalState() {
  try {
    const saved = JSON.parse(localStorage.getItem(screenTimeLocalStateStorageKey));
    return {
      selectionCount: Math.max(0, Math.round(Number(saved?.selectionCount) || 0)),
      unlockUntil: Math.max(0, Number(saved?.unlockUntil) || 0)
    };
  } catch {
    return { selectionCount: 0, unlockUntil: 0 };
  }
}

function saveScreenTimeLocalState(state) {
  try {
    localStorage.setItem(screenTimeLocalStateStorageKey, JSON.stringify(state));
  } catch {
    // Preview state is best-effort in the browser.
  }
}

async function refreshScreenTimeStatus({ rerender = true } = {}) {
  const before = JSON.stringify(screenTimeStatus);
  const native = screenTimeNativePlugin();
  if (native) {
    try {
      const status = await native.getStatus();
      screenTimeStatus.available = Boolean(status?.available);
      screenTimeStatus.authorized = Boolean(status?.authorized);
      screenTimeStatus.selectionCount = Math.max(0, Math.round(Number(status?.selectionCount) || 0));
      screenTimeStatus.shieldActive = Boolean(status?.shieldActive);
      screenTimeStatus.unlockUntil = Math.max(0, Number(status?.unlockUntil) || 0);
    } catch {
      screenTimeStatus.available = false;
    }
  } else {
    const local = loadScreenTimeLocalState();
    screenTimeStatus.available = false;
    screenTimeStatus.authorized = true;
    screenTimeStatus.selectionCount = local.selectionCount;
    screenTimeStatus.unlockUntil = local.unlockUntil > Date.now() ? local.unlockUntil : 0;
    screenTimeStatus.shieldActive = local.selectionCount > 0 && !screenTimeStatus.unlockUntil;
  }
  scheduleScreenTimeExpiryRefresh();
  if (rerender && before !== JSON.stringify(screenTimeStatus)) {
    renderHomePage();
    if (elements.screenTimeDialog?.open) renderScreenTimeDialog();
  }
}

function scheduleScreenTimeExpiryRefresh() {
  if (screenTimeExpiryTimer) {
    clearTimeout(screenTimeExpiryTimer);
    screenTimeExpiryTimer = null;
  }
  const remaining = screenTimeStatus.unlockUntil - Date.now();
  if (remaining > 0) {
    screenTimeExpiryTimer = setTimeout(() => refreshScreenTimeStatus(), remaining + 500);
  }
}

let screenTimeAuthDenied = false;

async function handleScreenTimeChooseApps() {
  const native = screenTimeNativePlugin();
  if (!native) {
    const local = loadScreenTimeLocalState();
    saveScreenTimeLocalState({ ...local, selectionCount: local.selectionCount ? 0 : 3 });
    await refreshScreenTimeStatus();
    return;
  }
  try {
    const auth = await native.requestAuthorization();
    if (!auth?.authorized) {
      // iOS won't re-prompt after a denial, so surface the Settings path.
      screenTimeAuthDenied = true;
      await refreshScreenTimeStatus();
      return;
    }
    screenTimeAuthDenied = false;
    await native.presentAppPicker();
  } catch {
    // User cancelled the picker or authorization.
  }
  await refreshScreenTimeStatus();
}

async function handleScreenTimeOpenSettings() {
  try {
    await screenTimeNativePlugin()?.openSettings?.();
  } catch {
    // No native settings bridge available.
  }
}

async function handleScreenTimeUnlock(minutes) {
  // Enforce the 3 h/day ceiling before spending anything.
  if (minutes > remainingScreenMinutesToday()) {
    renderScreenTimeDialog();
    return;
  }
  const cost = minutes * screenTimePointsPerMinute;
  if (!spendScreenTimeWallet(cost, `${minutes} min screen time`, { minutes })) return;
  const native = screenTimeNativePlugin();
  if (native) {
    try {
      await native.unlock({ minutes });
    } catch {
      creditScreenTimeWallet(cost, "Unlock refund", { minutes });
    }
  } else {
    const local = loadScreenTimeLocalState();
    saveScreenTimeLocalState({ ...local, unlockUntil: Date.now() + minutes * 60000 });
  }
  closeScreenTimeDialog();
  await refreshScreenTimeStatus();
  renderHomePage();
}

async function handleScreenTimeLockNow() {
  const native = screenTimeNativePlugin();
  if (native) {
    try {
      await native.lockNow();
    } catch {
      // Shield reapplication failed; status refresh below reflects reality.
    }
  } else {
    const local = loadScreenTimeLocalState();
    saveScreenTimeLocalState({ ...local, unlockUntil: 0 });
  }
  await refreshScreenTimeStatus();
  renderHomePage();
}

function openScreenTimeDialog() {
  if (!elements.screenTimeDialog) return;
  renderScreenTimeDialog();
  if (typeof elements.screenTimeDialog.showModal === "function" && !elements.screenTimeDialog.open) {
    elements.screenTimeDialog.showModal();
  }
}

function closeScreenTimeDialog() {
  elements.screenTimeDialog?.close();
}

function renderScreenTimeDialog() {
  if (!elements.screenTimeDialogContent) return;
  const wallet = loadScreenTimeWallet();
  const hasSelection = screenTimeStatus.selectionCount > 0;
  const alreadyUnlocked = screenTimeStatus.unlockUntil > Date.now();
  const remainingToday = remainingScreenMinutesToday();
  const capReached = remainingToday <= 0;
  const purchasable = hasSelection && !alreadyUnlocked && !capReached;
  let note = `Every ${screenTimePointsPerMinute} points buys 1 minute. ${remainingToday} of ${screenTimeDailyCapMinutes} min left today.`;
  if (!hasSelection) {
    note = "Choose apps to block first — then buy time back here.";
  } else if (alreadyUnlocked) {
    const until = new Date(screenTimeStatus.unlockUntil).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    note = `Already unlocked until ${until}.`;
  } else if (capReached) {
    note = `Daily limit reached — you've unlocked your ${screenTimeDailyCapMinutes / 60} h for today. Resets tomorrow.`;
  }
  // Access was denied (in onboarding or the system prompt): iOS won't ask
  // again, so point the user to Settings to grant it.
  const needsAccess = Boolean(screenTimeNativePlugin()) && screenTimeStatus.available && !screenTimeStatus.authorized;
  let appsLine;
  if (needsAccess) {
    appsLine = `<span>Screen Time access is off</span><button data-screentime-settings type="button">Enable in Settings</button>`;
    note = "Cogni needs Screen Time access to lock your apps. Turn it on in Settings, then come back.";
  } else if (alreadyUnlocked) {
    const until = new Date(screenTimeStatus.unlockUntil).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    appsLine = `<span>Unlocked until ${until}</span><button data-screentime-lock type="button">Lock now</button>`;
  } else if (hasSelection) {
    appsLine = `<span>${screenTimeStatus.selectionCount} app${screenTimeStatus.selectionCount === 1 ? "" : "s"} blocked</span><button data-screentime-apps type="button">Edit</button>`;
  } else {
    appsLine = `<span>No apps blocked${screenTimeNativePlugin() ? "" : " (preview)"}</span><button data-screentime-apps type="button">Choose apps</button>`;
  }
  elements.screenTimeDialogContent.innerHTML = `
    <div class="screen-time-apps-row">${appsLine}</div>
    <div class="screen-time-balance">
      <span>Available</span>
      <strong>${wallet.balance.toLocaleString()} <img src="assets/cogni-coin-23.png" alt="coins"></strong>
    </div>
    <p class="screen-time-rate">${note}</p>
    <div class="screen-time-options">
      ${screenTimeUnlockOptions.map((minutes) => {
        const cost = minutes * screenTimePointsPerMinute;
        const buyable = purchasable && wallet.balance >= cost && minutes <= remainingToday;
        return `
          <button data-screentime-buy="${minutes}" type="button" ${buyable ? "" : "disabled"}>
            <strong>${minutes} min</strong>
            <span>${cost.toLocaleString()} pts</span>
          </button>
        `;
      }).join("")}
    </div>
  `;
}

function handleScreenTimeDialogClick(event) {
  if (event.target.closest("[data-screentime-settings]")) {
    handleScreenTimeOpenSettings();
    return;
  }
  if (event.target.closest("[data-screentime-apps]")) {
    handleScreenTimeChooseApps().then(() => renderScreenTimeDialog());
    return;
  }
  if (event.target.closest("[data-screentime-lock]")) {
    handleScreenTimeLockNow().then(() => renderScreenTimeDialog());
    return;
  }
  const buyButton = event.target.closest("[data-screentime-buy]");
  if (!buyButton || buyButton.disabled) return;
  const minutes = Math.max(1, Math.round(Number(buyButton.dataset.screentimeBuy) || 0));
  handleScreenTimeUnlock(minutes);
}

function awardSessionXp(progress, sessionRecord) {
  const exerciseLabels = { nback: "N-Back", rrt: "RRT", cct: "CCT", ict: "ICT" };
  const minutes = Math.max(0, Number(sessionRecord.durationMs) || 0) / 60000;
  const trialXp = Math.min(90, Math.round((sessionRecord.completedTrials ?? 0) * 1.8));
  const timeXp = Math.min(90, Math.round(minutes * 10));
  const accuracyXp = Math.round(clamp01(Number(sessionRecord.rawAccuracy) || 0) * 35);
  const difficultyXp = Math.round(clamp01(sessionRecord.difficultyWeight?.overall ?? 0) * 45);
  const baseXp = 15 + trialXp + timeXp + accuracyXp + difficultyXp;
  const streak = calculateDailyTrainingStreak(progress, leaderboardExerciseIds);
  const multiplier = xpMultiplierForStreak(streak);
  return awardXpEvent("exercise_session", Math.round(baseXp * multiplier), `${exerciseLabels[sessionRecord.exerciseId] ?? "Exercise"} session`, {
    sourceId: sessionRecord.id,
    exerciseId: sessionRecord.exerciseId,
    multiplier,
    streak
  });
}

function currentXpMultiplier() {
  return xpMultiplierForStreak(calculateDailyTrainingStreak(loadExerciseProgress(), leaderboardExerciseIds));
}

function xpMultiplierForStreak(streak) {
  return Math.min(2, 1 + Math.max(0, Math.round(streak)) * 0.05);
}

function formatXpMultiplier(value) {
  return `${roundMetric(value)}x`;
}

function xpForDate(progress, dateKey) {
  return (progress.events ?? []).reduce((sum, event) => (
    localDateKey(new Date(event.createdAt)) === dateKey ? sum + Math.max(0, Math.round(event.amount) || 0) : sum
  ), 0);
}

function xpForCurrentMonth(progress) {
  const now = new Date();
  const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  return (progress.events ?? []).reduce((sum, event) => {
    const date = new Date(event.createdAt);
    if (Number.isNaN(date.getTime())) return sum;
    const eventMonth = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    return eventMonth === monthKey ? sum + Math.max(0, Math.round(event.amount) || 0) : sum;
  }, 0);
}

function formatEventDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Recently";
  if (localDateKey(date) === localDateKey()) return "Today";
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function localDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function elapsedSessionMs(startedAt) {
  return startedAt ? Date.now() - startedAt : 0;
}

function roundMetric(value) {
  return Number.isFinite(value) ? Math.round(value * 100) / 100 : null;
}

function calculateWeightedScore(accuracy, difficultyScore) {
  if (!Number.isFinite(accuracy)) return 0;
  return roundMetric(accuracy * 100 * Math.max(0.25, difficultyScore || 1));
}

function averageNBackReactionTime() {
  return mean(session.results.flatMap((result) => Object.values(result.reactionTimesMs ?? {})));
}

function nBackTrialTimeMs() {
  const value = clampNumber(elements.trialTime.value, nBackTrialTimeLimits.min, nBackTrialTimeLimits.max);
  if (String(elements.trialTime.value) !== String(value)) elements.trialTime.value = value;
  return value;
}

// A round's score is the weighted score the exercise already computes
// (accuracy scaled by how hard the settings were). It is the one number a
// player can compare with others, so it headlines the summary, with their own
// personal best underneath. Bests are kept per exercise on the device.
const EXERCISE_SUMMARY_LABELS = {
  nback: "N-Back",
  rrt: "Relational Reasoning",
  cct: "Cognitive Control",
  ict: "Inhibitory Control",
  mot: "Multiple Object Tracking",
  ufov: "Useful Field of View"
};
const EXERCISE_BESTS_KEY = "cogni.exerciseBests.v1";
function loadExerciseBests() {
  try { return JSON.parse(localStorage.getItem(EXERCISE_BESTS_KEY)) || {}; } catch { return {}; }
}
function recordExerciseBest(exerciseId, score) {
  const bests = loadExerciseBests();
  const previous = Number(bests[exerciseId]) || 0;
  const isBest = score > previous;
  if (isBest) {
    bests[exerciseId] = score;
    try { localStorage.setItem(EXERCISE_BESTS_KEY, JSON.stringify(bests)); } catch { /* best effort */ }
  }
  return { best: Math.max(previous, score), isBest };
}

// Show the end-of-round summary from an exercise's saved progress. Returns true
// when a dialog was shown (a round with trials), so the caller knows whether a
// routine should wait on it. nback passes its signal-detection cells through.
function maybeShowExerciseSummary(exerciseId, savedProgress, extras = {}) {
  const session = savedProgress?.session;
  if (!session || !(session.completedTrials > 0)) return false;
  const score = Math.round(Number(session.weightedScore) || 0);
  const { best, isBest } = recordExerciseBest(exerciseId, score);
  showSessionSummary({
    test: extras.test ?? EXERCISE_SUMMARY_LABELS[exerciseId] ?? "Session",
    durationMs: Math.round((session.durationMinutes ?? 0) * 60000),
    correct: session.correct ?? 0,
    misses: extras.misses ?? null,
    falseAlarms: extras.falseAlarms ?? null,
    answerSpeedMs: session.avgAnswerSpeedMs,
    accuracy: session.accuracy,
    score,
    best,
    isBest,
    coinsEarned: savedProgress?.coinAward ?? 0
  });
  return true;
}

// Fill a summary cell, hiding its whole row when the value is absent (so the
// signal-detection cells only appear for the exercise that reports them).
function setSummaryCell(selector, value, format = (v) => v) {
  const dd = document.querySelector(selector);
  if (!dd) return;
  const cell = dd.closest("div");
  const show = value !== null && value !== undefined && value !== "";
  if (cell) cell.hidden = !show;
  if (show) dd.textContent = format(value);
}

function showSessionSummary(summary) {
  const title = document.querySelector("#summary-title");
  if (title) title.textContent = summary.test ? `${summary.test} complete` : "Round complete";
  const scoreEl = document.querySelector("#summary-score");
  if (scoreEl) scoreEl.textContent = Number.isFinite(summary.score) ? String(summary.score) : "–";
  const badge = document.querySelector("#summary-best-badge");
  if (badge) badge.hidden = !summary.isBest;
  const bestEl = document.querySelector("#summary-best");
  if (bestEl) {
    bestEl.textContent = summary.isBest
      ? "A new personal best"
      : (Number.isFinite(summary.best) && summary.best > 0 ? `Your best: ${summary.best}` : "");
  }

  elements.summaryTest.textContent = summary.test;
  elements.summaryTime.textContent = formatDuration(summary.durationMs);
  elements.summaryCorrect.textContent = summary.correct;
  setSummaryCell("#summary-misses", summary.misses);
  setSummaryCell("#summary-false-alarms", summary.falseAlarms);
  elements.summarySpeed.textContent = Number.isFinite(summary.answerSpeedMs)
    ? `${Math.round(summary.answerSpeedMs)} ms`
    : "-";
  const accuracyCell = document.querySelector("#summary-accuracy");
  if (accuracyCell) {
    accuracyCell.textContent = Number.isFinite(summary.accuracy)
      ? `${Math.round(summary.accuracy * 100)}%`
      : "-";
  }
  // Coins earned this session (play mode only).
  const coinsCell = document.querySelector("#summary-coins-cell");
  const coinsValue = document.querySelector("#summary-coins");
  if (coinsCell && coinsValue) {
    const coins = Number(summary.coinsEarned) || 0;
    coinsValue.textContent = `+${coins}`;
    coinsCell.hidden = coins <= 0;
  }
  // Web: the free recap is the score and three numbers for this session. The
  // full breakdown and the saved history are what Cogni Pro buys.
  const passLocked = cogniUiMode === "pro" && !webPlanUnlocked();
  elements.sessionSummaryDialog.classList.toggle("is-free", passLocked);
  const passCard = document.querySelector("#summary-pass");
  if (passCard) passCard.hidden = !passLocked;
  if (typeof elements.sessionSummaryDialog.showModal === "function") {
    elements.sessionSummaryDialog.showModal();
  }
}
document.querySelector("#summary-pass-cta")?.addEventListener("click", () => {
  elements.sessionSummaryDialog?.close();
  openPricingModal();
});

function formatModalityName(modality) {
  const labels = {
    position: "Position",
    audio: "Sound",
    color: "Color",
    shape: "Shape"
  };
  return labels[modality] ?? modality;
}

function calculateNBackDifficulty(settings) {
  const modalities = settings.activeModalities?.length || 1;
  const speedFactor = 3000 / Math.max(500, settings.trialTimeMs || 3000);
  const interferenceFactor = 1 + Number(settings.interference ?? 0);
  const matchFactor = 1 + Math.abs(Number(settings.matchChance ?? 0.25) - 0.25);
  return roundMetric((settings.n || 1) * modalities * speedFactor * interferenceFactor * matchFactor);
}

function calculateRrtDifficulty(settings, results) {
  const modeWeights = { distinction: 1, linear: 1.15, space2d: 1.35, space3d: 1.65 };
  const avgPremises = mean(results.map((result) => result.premiseCount).filter(Number.isFinite))
    ?? settings.premiseCount
    ?? 2;
  const modes = results.map((result) => result.mode).filter(Boolean);
  const avgModeWeight = modes.length
    ? mean(modes.map((mode) => modeWeights[mode] ?? 1)) ?? 1
    : 1;
  const timerFactor = settings.timerEnabled ? 30 / Math.max(5, settings.timerSeconds || 30) : 0.85;
  const vocabFactor = settings.vocabulary === "garbage" ? 1.15 : settings.vocabulary === "emoji" ? 1.08 : 1;
  const visualFactor = 1 + (Number(settings.visualNoiseSplits ?? 0) / 100) + (Number(settings.scrambleFactor ?? 0) / 500);
  return roundMetric(avgPremises * avgModeWeight * timerFactor * vocabFactor * visualFactor);
}

function calculateMotDifficulty(settings) {
  const totalBalls = (settings.targetCount || 0) + (settings.blueDistractors || 0) + (settings.coloredDistractors || 0);
  const distractorFactor = 1 + totalBalls / 12;
  const speedFactor = Math.max(0.1, settings.ballSpeed || 0.1) * 5;
  const trackingFactor = Math.max(0.5, (settings.trackingDurationMs || 8000) / 8000);
  const targetFactor = Math.max(1, settings.targetCount || 1);
  return roundMetric(targetFactor * distractorFactor * speedFactor * trackingFactor);
}

function calculateCctDifficulty(settings, results) {
  const avgInterval = mean(results.map((result) => result.intervalMs).filter(Number.isFinite))
    ?? settings.startingIntervalMs
    ?? 3000;
  const speedFactor = 3000 / Math.max(500, avgInterval);
  const durationFactor = Math.sqrt(Math.max(30, settings.durationSeconds || 300) / 300);
  const adaptiveFactor = settings.adaptive ? 1.12 : 1;
  return roundMetric(speedFactor * durationFactor * adaptiveFactor);
}

function calculateUfovDifficulty(settings) {
  const speedFactor = 900 / Math.max(80, settings.stimulusDurationMs || 900);
  const distractorFactor = 1 + (settings.distractorCount || 0) / 30;
  const adaptiveFactor = settings.autoProgression ? 1.1 : 1;
  return roundMetric(speedFactor * distractorFactor * adaptiveFactor);
}

function calculateIctDifficulty(settings, results) {
  const avgSsd = mean(results.filter((result) => result.stopTrial).map((result) => result.stopSignalDelayMs))
    ?? settings.stopSignalDelayMs
    ?? 250;
  const stopFactor = 1 + Number(settings.stopProbability ?? 0.25);
  const ssdFactor = Math.max(0.4, avgSsd / 250);
  const deadlineFactor = settings.softDeadlineEnabled ? 1200 / Math.max(350, settings.softDeadlineMs || 1200) : 0.9;
  const cueFactor = settings.cueType === "food" ? 1.08 : 1;
  return roundMetric(stopFactor * ssdFactor * deadlineFactor * cueFactor);
}

function mean(values) {
  const clean = values.filter(Number.isFinite);
  if (!clean.length) return null;
  return clean.reduce((sum, value) => sum + value, 0) / clean.length;
}

function medianMetric(values) {
  const clean = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!clean.length) return null;
  const middle = Math.floor(clean.length / 2);
  return clean.length % 2 ? clean[middle] : Math.round((clean[middle - 1] + clean[middle]) / 2);
}

function standardDeviationMetric(values) {
  const clean = values.filter(Number.isFinite);
  if (clean.length < 2) return null;
  const avg = mean(clean);
  const variance = mean(clean.map((value) => (value - avg) ** 2));
  return Math.round(Math.sqrt(variance));
}

function extractReactionTimes(trials) {
  return trials.flatMap((trial) => {
    if (Number.isFinite(trial.reactionTimeMs)) return [trial.reactionTimeMs];
    if (trial.reactionTimesMs && typeof trial.reactionTimesMs === "object") return Object.values(trial.reactionTimesMs);
    return [];
  }).filter(Number.isFinite);
}

function detectBreakdownTrial(trials) {
  if (trials.length < 8) return null;
  const windowSize = Math.max(4, Math.min(8, Math.floor(trials.length / 4)));
  for (let index = windowSize; index <= trials.length - windowSize; index += 1) {
    const before = trialAccuracy(trials.slice(index - windowSize, index));
    const after = trialAccuracy(trials.slice(index, index + windowSize));
    if (before >= 0.72 && after <= before - 0.25) return index + 1;
  }
  return null;
}

function trialAccuracy(trials) {
  const scored = trials.map((trial) => {
    if (typeof trial.correct === "boolean") return trial.correct;
    if (trial.targets && trial.responses) {
      const modalities = Object.keys(trial.targets);
      return modalities.every((modality) => Boolean(trial.targets[modality]) === Boolean(trial.responses[modality]));
    }
    return null;
  }).filter((value) => value != null);
  return scored.length ? scored.filter(Boolean).length / scored.length : 0;
}

function postErrorRecoveryTrials(trials) {
  const correctFlags = trials.map((trial) => typeof trial.correct === "boolean" ? trial.correct : null);
  const recovery = [];
  for (let index = 0; index < correctFlags.length; index += 1) {
    if (correctFlags[index] !== false) continue;
    let distance = 0;
    for (let next = index + 1; next < correctFlags.length; next += 1) {
      distance += 1;
      if (correctFlags[next] === true) {
        recovery.push(distance);
        break;
      }
    }
  }
  return recovery.length ? roundMetric(mean(recovery)) : null;
}

function confidenceInterval95(accuracy, trials) {
  if (!Number.isFinite(accuracy) || !Number.isFinite(trials) || trials <= 0) return null;
  const margin = 1.96 * Math.sqrt((accuracy * (1 - accuracy)) / trials);
  return {
    low: clamp01(accuracy - margin),
    high: clamp01(accuracy + margin)
  };
}

function estimatePeripheralDepth(trials) {
  const correctSectors = trials.filter((trial) => trial.correct && (trial.expectedSector || trial.trial?.sector));
  if (!correctSectors.length) return null;
  return roundMetric(correctSectors.length / Math.max(1, trials.length));
}

function firstFinite(values) {
  return values.find(Number.isFinite) ?? null;
}

function clamp01(value) {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

function formatSecondsDuration(seconds) {
  if (seconds < 60) return `${seconds} sec`;
  return `${roundMetric(seconds / 60)} min`;
}

function formatClock(ms) {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = String(totalSeconds % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
}

async function startMotSession() {
  if (!requireAuth("Create a free account to start training.")) return;
  clearMotTimers();
  await initMotScene();
  mot.config = readMotConfig();
  applyMotAdaptiveStartSpeed();
  mot.running = true;
  mot.phase = "countdown";
  mot.results = [];
  mot.selectionReactionTimesMs = [];
  mot.trialIndex = 0;
  mot.startedAt = Date.now();
  beginExerciseTransition();
  elements.appShell.classList.add("mot-open", "game-active", "mot-game-active");
  elements.startMot.disabled = true;
  elements.quitMot.disabled = false;
  elements.nextMotTrial.disabled = true;
  elements.motState.textContent = "Get ready";
  elements.motProgress.textContent = `0 / ${mot.config.trialCount}`;
  prepareMotCountdownScene();
  updateMotStats();
  startMotCountdown();
}

function applyMotAdaptiveStartSpeed() {
  if (!mot.config.autoProgression) return;
  mot.config.ballSpeed = Math.min(mot.config.ballSpeed, mot.config.adaptiveStartSpeed);
  elements.motBallSpeed.value = mot.config.ballSpeed.toFixed(2);
  syncMotSettingLabels();
}

function requestQuitMotSession() {
  if (!mot.running) return;
  if (typeof elements.quitDialog.showModal === "function") {
    elements.quitDialog.showModal();
    return;
  }
  quitMotSession();
}

function quitMotSession() {
  clearMotTimers();
  cancelAnimationFrame(mot.animationFrame);
  const savedProgress = saveMotProgress("quit");
  mot.running = false;
  mot.phase = "idle";
  elements.quitDialog.close();
  elements.appShell.classList.remove("game-active", "mot-game-active");
  elements.startMot.disabled = false;
  elements.quitMot.disabled = true;
  elements.nextMotTrial.disabled = true;
  elements.motState.textContent = "Ready";
  elements.motProgress.textContent = "0 / 0";
  elements.motOverlay.textContent = "Press Start Session.";
  elements.motOutput.textContent = JSON.stringify(savedProgress, null, 2);
  renderMotStatic();
}

function startMotTrial() {
  if (!mot.running) return;
  if (mot.trialIndex >= mot.config.trialCount) {
    finishMotSession();
    return;
  }

  clearMotTimers();
  mot.selectedIds = new Set();
  mot.balls = createMotTrial(mot.config);
  mot.phase = "highlight";
  elements.nextMotTrial.disabled = true;
  elements.motOverlay.classList.remove("countdown-mode");
  elements.motState.textContent = "Memorize targets";
  elements.motProgress.textContent = `${mot.trialIndex + 1} / ${mot.config.trialCount}`;
  elements.motOverlay.textContent = "Targets are highlighted. The scene is still.";
  buildMotObjects();
  setMotBallAppearance("highlight");
  startMotAnimation();

  scheduleMot(() => {
    mot.phase = "tracking";
    elements.motState.textContent = "Tracking";
    elements.motOverlay.textContent = "Track the target balls.";
    setMotBallAppearance("tracking");
  }, mot.config.startDelayMs + mot.config.highlightDurationMs);

  scheduleMot(() => {
    mot.phase = "answer";
    mot.selectionStartedAt = performance.now();
    elements.motState.textContent = "Select targets";
    elements.motOverlay.textContent = `Select ${mot.config.targetCount} target balls.`;
    setMotBallAppearance("answer");
  }, mot.config.startDelayMs + mot.config.highlightDurationMs + mot.config.trackingDurationMs);
}

function startMotCountdown() {
  const steps = ["3", "2", "1"];
  let index = 0;
  elements.motOverlay.classList.add("countdown-mode");
  showMotCountdownStep();

  function showMotCountdownStep() {
    if (!mot.running) return;
    if (index >= steps.length) {
      elements.motOverlay.classList.remove("countdown-mode");
      startMotTrial();
      return;
    }

    elements.motOverlay.textContent = steps[index];
    elements.motOverlay.classList.remove("countdown-mode");
    void elements.motOverlay.offsetWidth;
    elements.motOverlay.classList.add("countdown-mode");
    index += 1;
    scheduleMot(showMotCountdownStep, 850);
  }
}

function prepareMotCountdownScene() {
  if (!mot.group) return;
  mot.group.clear();
  resizeMotRenderer();
  mot.renderer.render(mot.scene, mot.camera);
}

function finishMotSelection() {
  if (mot.phase !== "answer") return;
  const score = scoreMotTrial(mot.balls, [...mot.selectedIds]);
  mot.results.push(score);
  mot.phase = "feedback";
  mot.trialIndex += 1;
  elements.motState.textContent = score.correct ? "Correct" : "Missed";
  elements.motOverlay.textContent = score.correct
    ? "Correct. Nice tracking."
    : `Missed ${score.misses}, false alarms ${score.falseAlarms}.`;
  elements.motFeedback.textContent = elements.motOverlay.textContent;
  colorMotFeedback();
  mot.config = nextMotConfig(mot.config, score);
  elements.motBallSpeed.value = mot.config.ballSpeed.toFixed(2);
  syncMotSettingLabels();
  updateMotStats();
  elements.nextMotTrial.disabled = mot.trialIndex >= mot.config.trialCount;
  if (mot.trialIndex >= mot.config.trialCount) {
    scheduleMot(finishMotSession, mot.config.trialEndDelayMs);
    return;
  }
  if (mot.config.autoContinue) {
    elements.nextMotTrial.disabled = true;
    scheduleMot(startMotTrial, mot.config.trialEndDelayMs);
  }
}

function finishMotSession() {
  clearMotTimers();
  cancelAnimationFrame(mot.animationFrame);
  mot.running = false;
  mot.phase = "complete";
  elements.startMot.disabled = false;
  elements.quitMot.disabled = true;
  elements.nextMotTrial.disabled = true;
  elements.appShell.classList.remove("game-active", "mot-game-active");
  elements.motState.textContent = "Complete";
  elements.motProgress.textContent = `${mot.results.length} / ${mot.config.trialCount}`;
  const correct = mot.results.filter((result) => result.correct).length;
  const total = mot.results.length || 1;
  elements.motOverlay.textContent = `Session complete: ${correct} / ${total} correct.`;
  const savedProgress = saveMotProgress("complete");
  elements.motOutput.textContent = JSON.stringify({
    completedTrials: mot.results.length,
    correct,
    accuracy: Math.round((correct / total) * 100) / 100,
    finalSpeed: mot.config.ballSpeed,
    settings: motSettingsSummary(),
    today: savedProgress.today
  }, null, 2);
  updateMotStats();
  const shown = maybeShowExerciseSummary("mot", savedProgress);
  handleRoutineExerciseFinished({ waitForSummary: shown });
}

async function initMotScene() {
  await loadThree();
  if (mot.renderer) {
    resizeMotRenderer();
    return;
  }

  mot.scene = new THREE.Scene();
  mot.scene.background = new THREE.Color(0x000000);
  mot.camera = new THREE.PerspectiveCamera(75, 1, 0.1, 1000);
  mot.camera.position.set(0, 0, 60);
  mot.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  mot.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  elements.motCanvasWrap.appendChild(mot.renderer.domElement);
  mot.raycaster = new THREE.Raycaster();
  mot.pointer = new THREE.Vector2();
  mot.group = new THREE.Group();
  mot.scene.add(mot.group);
  const light = new THREE.DirectionalLight(0xffffff, 2.4);
  light.position.set(20, 30, 40);
  mot.scene.add(light);
  mot.scene.add(new THREE.AmbientLight(0xffffff, 0.45));
  mot.renderer.domElement.addEventListener("pointerdown", handleMotPointerDown);
  window.addEventListener("resize", resizeMotRenderer);
  document.addEventListener("fullscreenchange", handleMotFullscreenChange);
  resizeMotRenderer();
}

function renderMotStatic() {
  if (!mot.renderer) return;
  mot.config = readMotConfig();
  mot.balls = createMotTrial(mot.config, () => 0.5);
  mot.phase = "idle";
  buildMotObjects();
  setMotBallAppearance("idle");
  mot.renderer.render(mot.scene, mot.camera);
}

function buildMotObjects() {
  if (!mot.group) return;
  mot.group.clear();
  mot.camera.fov = mot.config.fov;
  mot.camera.position.set(0, 0, mot.config.cameraDistance);
  mot.camera.updateProjectionMatrix();

  const boxGeometry = new THREE.BoxGeometry(mot.config.boxWidth, mot.config.boxHeight, mot.config.boxDepth);
  const edges = new THREE.EdgesGeometry(boxGeometry);
  mot.box = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: 0x555555 }));
  mot.group.add(mot.box);

  if (mot.config.divider === "vertical") {
    const dividerGeometry = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, -mot.config.boxHeight / 2, -mot.config.boxDepth / 2),
      new THREE.Vector3(0, mot.config.boxHeight / 2, -mot.config.boxDepth / 2),
      new THREE.Vector3(0, mot.config.boxHeight / 2, mot.config.boxDepth / 2),
      new THREE.Vector3(0, -mot.config.boxHeight / 2, mot.config.boxDepth / 2),
      new THREE.Vector3(0, -mot.config.boxHeight / 2, -mot.config.boxDepth / 2)
    ]);
    mot.divider = new THREE.Line(dividerGeometry, new THREE.LineBasicMaterial({ color: 0x777777 }));
    mot.group.add(mot.divider);
  }

  const segments = mot.config.graphics === "potato" ? 12 : mot.config.graphics === "low" ? 18 : 32;
  const geometry = new THREE.SphereGeometry(mot.config.ballSize, segments, segments);
  mot.balls.forEach((ball) => {
    const material = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      transparent: mot.config.ballOpacity < 1,
      opacity: mot.config.ballOpacity,
      roughness: mot.config.ballRoughness,
      metalness: mot.config.ballMetalness
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(ball.position.x, ball.position.y, ball.position.z);
    mesh.userData.ballId = ball.id;
    ball.mesh = mesh;
    mot.group.add(mesh);
  });
}

function startMotAnimation() {
  cancelAnimationFrame(mot.animationFrame);
  mot.lastFrameAt = performance.now();
  animateMot();
}

function animateMot(now = performance.now()) {
  const delta = Math.min((now - mot.lastFrameAt) / 16.67, 3);
  mot.lastFrameAt = now;
  if (mot.phase === "tracking") moveMotBalls(delta);
  if (mot.config?.cameraRotation) mot.group.rotation.y += mot.config.cameraRotationSpeed * delta * 16.67;
  resizeMotRenderer();
  mot.renderer.render(mot.scene, mot.camera);
  if (mot.running) mot.animationFrame = requestAnimationFrame(animateMot);
}

function moveMotBalls(delta) {
  const bounds = {
    x: mot.config.boxWidth / 2 - mot.config.ballSize,
    y: mot.config.boxHeight / 2 - mot.config.ballSize,
    z: mot.config.boxDepth / 2 - mot.config.ballSize
  };
  mot.balls.forEach((ball) => {
    ball.position.x += ball.velocity.x * delta;
    ball.position.y += ball.velocity.y * delta;
    ball.position.z += ball.velocity.z * delta;
    for (const axis of ["x", "y", "z"]) {
      if (Math.abs(ball.position[axis]) > bounds[axis]) {
        ball.position[axis] = Math.sign(ball.position[axis]) * bounds[axis];
        ball.velocity[axis] *= -1;
      }
    }
  });
  resolveMotBallCollisions(bounds);
  mot.balls.forEach((ball) => {
    ball.mesh.position.set(ball.position.x, ball.position.y, ball.position.z);
  });
}

function resolveMotBallCollisions(bounds) {
  const minDistance = mot.config.ballSize * 2.05;
  for (let i = 0; i < mot.balls.length; i += 1) {
    for (let j = i + 1; j < mot.balls.length; j += 1) {
      const a = mot.balls[i];
      const b = mot.balls[j];
      const dx = b.position.x - a.position.x;
      const dy = b.position.y - a.position.y;
      const dz = b.position.z - a.position.z;
      const distance = Math.sqrt(dx * dx + dy * dy + dz * dz) || 0.0001;
      if (distance >= minDistance) continue;

      const nx = dx / distance;
      const ny = dy / distance;
      const nz = dz / distance;
      const overlap = (minDistance - distance) / 2;
      a.position.x -= nx * overlap;
      a.position.y -= ny * overlap;
      a.position.z -= nz * overlap;
      b.position.x += nx * overlap;
      b.position.y += ny * overlap;
      b.position.z += nz * overlap;

      const aNormalVelocity = dotVelocity(a.velocity, nx, ny, nz);
      const bNormalVelocity = dotVelocity(b.velocity, nx, ny, nz);
      const exchange = bNormalVelocity - aNormalVelocity;
      a.velocity.x += exchange * nx;
      a.velocity.y += exchange * ny;
      a.velocity.z += exchange * nz;
      b.velocity.x -= exchange * nx;
      b.velocity.y -= exchange * ny;
      b.velocity.z -= exchange * nz;

      clampMotPosition(a.position, bounds);
      clampMotPosition(b.position, bounds);
    }
  }
}

function dotVelocity(velocity, nx, ny, nz) {
  return velocity.x * nx + velocity.y * ny + velocity.z * nz;
}

function clampMotPosition(position, bounds) {
  position.x = Math.min(Math.max(position.x, -bounds.x), bounds.x);
  position.y = Math.min(Math.max(position.y, -bounds.y), bounds.y);
  position.z = Math.min(Math.max(position.z, -bounds.z), bounds.z);
}

function handleMotPointerDown(event) {
  if (mot.phase !== "answer") return;
  const rect = mot.renderer.domElement.getBoundingClientRect();
  mot.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  mot.pointer.y = -(((event.clientY - rect.top) / rect.height) * 2 - 1);
  mot.raycaster.setFromCamera(mot.pointer, mot.camera);
  const hits = mot.raycaster.intersectObjects(mot.balls.map((ball) => ball.mesh), false);
  const hit = hits[0]?.object;
  if (!hit) return;
  const id = hit.userData.ballId;
  if (mot.selectedIds.has(id)) mot.selectedIds.delete(id);
  else if (mot.selectedIds.size < mot.config.targetCount) {
    mot.selectedIds.add(id);
    mot.selectionReactionTimesMs.push(Math.round(performance.now() - mot.selectionStartedAt));
  }
  setMotBallAppearance("answer");
  if (mot.selectedIds.size === mot.config.targetCount) finishMotSelection();
}

function setMotBallAppearance(phase) {
  const colors = [0xff595e, 0xffca3a, 0x8ac926, 0x1982c4, 0x6a4c93, 0xf7f7f7];
  mot.balls.forEach((ball, index) => {
    const selected = mot.selectedIds.has(ball.id);
    let color = 0xd8d8d8;
    if (phase === "highlight") {
      color = ball.isTarget ? 0x45e083 : ball.distractorType === "colored" ? colors[index % colors.length] : 0x9a9a9a;
    } else if (phase === "idle") {
      color = 0xd8d8d8;
    } else if (phase === "answer") {
      color = selected ? 0xffffff : 0x9a9a9a;
    }
    ball.mesh.material.color.setHex(color);
    ball.mesh.scale.setScalar(selected ? 1.18 : 1);
  });
}

function colorMotFeedback() {
  const selected = mot.selectedIds;
  mot.balls.forEach((ball) => {
    const wasSelected = selected.has(ball.id);
    const color = ball.isTarget && wasSelected
      ? 0x45e083
      : !ball.isTarget && wasSelected
        ? 0xff5c5c
        : ball.isTarget
          ? 0xffca3a
          : 0x777777;
    ball.mesh.material.color.setHex(color);
  });
}

function resizeMotRenderer() {
  if (!mot.renderer) return;
  const rect = elements.motCanvasWrap.getBoundingClientRect();
  const width = Math.max(1, Math.floor(rect.width));
  const height = Math.max(1, Math.floor(rect.height));
  if (mot.renderer.domElement.width !== width || mot.renderer.domElement.height !== height) {
    mot.renderer.setSize(width, height, false);
    mot.camera.aspect = width / height;
    mot.camera.updateProjectionMatrix();
  }
}

function updateMotStats() {
  const correct = mot.results.filter((result) => result.correct).length;
  const misses = mot.results.reduce((sum, result) => sum + result.misses, 0);
  const falseAlarms = mot.results.reduce((sum, result) => sum + result.falseAlarms, 0);
  elements.motCorrect.textContent = correct;
  elements.motMisses.textContent = misses;
  elements.motFalseAlarms.textContent = falseAlarms;
  elements.motSpeedStat.textContent = Number(mot.config?.ballSpeed ?? elements.motBallSpeed.value).toFixed(2);
}

function readMotConfig() {
  return createMultipleObjectTrackingConfig({
    targetCount: clampNumber(elements.motTargetCount.value, 1, 12),
    blueDistractors: clampNumber(elements.motBlueDistractors.value, 0, 30),
    coloredDistractors: clampNumber(elements.motColoredDistractors.value, 0, 30),
    ballSpeed: clampNumber(elements.motBallSpeed.value, 0.05, 1.5),
    ballSize: clampNumber(elements.motBallSize.value, 0.6, 4),
    trialCount: clampNumber(elements.motTrialCount.value, 1, 120),
    trackingDurationMs: clampNumber(elements.motTrackingDuration.value, 2500, 20000),
    highlightDurationMs: clampNumber(elements.motHighlightDuration.value, 500, 5000),
    boxWidth: clampNumber(elements.motBoxWidth.value, 12, 120),
    boxHeight: clampNumber(elements.motBoxHeight.value, 12, 90),
    boxDepth: clampNumber(elements.motBoxDepth.value, 12, 90),
    fov: clampNumber(elements.motFov.value, 35, 110),
    graphics: elements.motGraphics.value,
    ballOpacity: clampNumber(elements.motBallOpacity.value, 0.35, 1),
    cameraRotation: elements.motCameraRotation.checked,
    cameraRotationSpeed: clampNumber(elements.motCameraRotationSpeed.value, 0, 0.01),
    cameraDistance: clampNumber(elements.motCameraDistance.value, 24, 100),
    divider: elements.motDivider.value,
    feedback: elements.motFeedbackMode.value,
    autoContinue: elements.motAutoContinue.checked,
    autoProgression: elements.motAutoProgression.checked,
    speedStepCorrect: clampNumber(elements.motSpeedStepCorrect.value, 0, 0.25),
    speedStepIncorrect: clampNumber(elements.motSpeedStepIncorrect.value, -0.25, 0)
  });
}

function motSettingsSummary() {
  return {
    targetCount: Number(elements.motTargetCount.value),
    blueDistractors: Number(elements.motBlueDistractors.value),
    coloredDistractors: Number(elements.motColoredDistractors.value),
    ballSpeed: Number(elements.motBallSpeed.value),
    ballSize: Number(elements.motBallSize.value),
    trialCount: Number(elements.motTrialCount.value),
    trackingDurationMs: Number(elements.motTrackingDuration.value),
    highlightDurationMs: Number(elements.motHighlightDuration.value),
    box: {
      width: Number(elements.motBoxWidth.value),
      height: Number(elements.motBoxHeight.value),
      depth: Number(elements.motBoxDepth.value)
    },
    fov: Number(elements.motFov.value),
    graphics: elements.motGraphics.value,
    divider: elements.motDivider.value,
    autoContinue: elements.motAutoContinue.checked,
    autoProgression: elements.motAutoProgression.checked
  };
}

function toggleMotFullscreen() {
  const stage = elements.motCanvasWrap.closest(".mot-stage");
  if (!stage) return;
  if (document.fullscreenElement) {
    document.exitFullscreen?.();
    return;
  }
  stage.requestFullscreen?.().then(resizeMotRenderer).catch(() => {});
}

function handleMotFullscreenChange() {
  elements.motStageFullscreen.textContent = document.fullscreenElement ? "Exit fullscreen" : "Fullscreen";
  requestAnimationFrame(resizeMotRenderer);
}

function resetMotOutput() {
  elements.motOutput.textContent = JSON.stringify({
    input: "Press Start Session. Memorize highlighted targets while the scene is still, track them while all balls move, then click the target balls.",
    settings: motSettingsSummary(),
    score: {
      correct: 0,
      misses: 0,
      falseAlarms: 0
    }
  }, null, 2);
}

function scheduleMot(callback, delayMs) {
  const timer = setTimeout(() => {
    mot.timers = mot.timers.filter((item) => item !== timer);
    callback();
  }, delayMs);
  mot.timers.push(timer);
}

function clearMotTimers() {
  mot.timers.forEach((timer) => clearTimeout(timer));
  mot.timers = [];
}

function renderBoard() {
  const cells = Array.from({ length: 9 }, (_, index) => String(index));
  elements.board.innerHTML = cells
    .map((position) => `
      <span class="grid-cell" data-position="${position}">
        ${position === "4" ? '<img class="center-mark" src="assets/brand/logo-brain.png" alt="">' : ""}
      </span>
    `)
    .join("");
}

function showCues(trial) {
  clearBoard();
  const active = new Set(session.config.activeModalities);
  const cuePosition = active.has("position") ? trial.cues.position : "4";
  const cell = elements.board.querySelector(`[data-position="${cuePosition}"]`);
  if (cell) {
    cell.classList.add("active");
    const usesColor = active.has("color");
    const usesShape = active.has("shape");
    if (!usesColor && !usesShape) cell.classList.add("position-only");
    if (usesColor) cell.style.setProperty("--shape-color", trial.cues.color);
    if (usesColor || usesShape) {
      const shape = usesShape ? trial.cues.shape : "circle";
      const label = usesShape ? shapeLabels[shape] ?? "" : "";
      cell.innerHTML = `<span class="shape shape-${shape}">${label}</span>`;
    }
  }
  if (active.has("audio")) speakCue(trial.cues.audio);
}

function clearBoard() {
  elements.board.querySelectorAll(".grid-cell").forEach((cell) => {
    cell.classList.remove("active", "position-only");
    cell.style.removeProperty("--shape-color");
    cell.innerHTML = cell.dataset.position === "4" ? '<img class="center-mark" src="assets/brand/logo-brain.png" alt="">' : "";
  });
}

function clearResponseFeedback() {
  elements.responseButtons.forEach((button) => button.classList.remove("pressed", "correct", "wrong"));
  if (elements.feedback) delete elements.feedback.dataset.verdict;
}

function schedule(callback, delayMs) {
  const timer = setTimeout(() => {
    session.timers = session.timers.filter((item) => item !== timer);
    callback();
  }, delayMs);
  session.timers.push(timer);
}

function clearTimers() {
  session.timers.forEach((timer) => clearTimeout(timer));
  session.timers = [];
}

function resetOutput() {
  elements.feedback.textContent = "";
  elements.output.textContent = JSON.stringify({
    input: "Press Start. Use A for position, F for color, J for shape, and L for audio when that cue matches N steps back.",
    settings: settingsSummary(),
    score: {
      hits: 0,
      misses: 0,
      falseAlarms: 0,
      correctRejections: 0,
      accuracy: 0,
      dPrime: 0
    }
  }, null, 2);
}

function activeModalities() {
  const selected = elements.modalityInputs
    .filter((input) => input.checked)
    .map((input) => input.dataset.modality);
  return selected.length ? selected : ["position"];
}

function updateResponseButtons() {
  const active = session.config?.activeModalities ?? activeModalities();
  elements.responseButtons.forEach((button) => {
    const enabled = session.running && active.includes(button.dataset.response);
    button.disabled = !enabled;
    button.classList.toggle("inactive", !active.includes(button.dataset.response));
  });
}

function updateFeedbackVisibility() {
  const mode = elements.feedbackMode.value;
  document.body.classList.toggle("hide-feedback", mode === "hide");
  document.body.classList.toggle("hide-counter", mode === "hide-counter");
  if (mode === "hide") elements.feedback.textContent = "";
  if (mode !== "hide" && !session.running) elements.feedback.textContent = "";
}

function trialFeedback(trial, responses) {
  return session.config.activeModalities.map((modality) => {
    const correct = Boolean(trial.targets[modality]) === Boolean(responses[modality]);
    return { modality, correct, target: Boolean(trial.targets[modality]), responded: Boolean(responses[modality]) };
  });
}

function showFeedback(items) {
  if (!feedbackEnabled()) return;
  elements.responseButtons.forEach((button) => {
    const item = items.find((entry) => entry.modality === button.dataset.response);
    if (!item) return;
    if (item.responded || item.target) button.classList.add(item.correct ? "correct" : "wrong");
  });
  // A clear, plain-language verdict per trial instead of a technical breakdown.
  const mistakes = items.filter((item) => !item.correct && (item.responded || item.target));
  if (mistakes.length === 0) {
    elements.feedback.textContent = "✓ Correct";
    elements.feedback.dataset.verdict = "correct";
  } else {
    const parts = mistakes.map((item) => item.target && !item.responded
      ? `missed ${formatModalityName(item.modality)}`
      : `${formatModalityName(item.modality)} wasn't a match`);
    elements.feedback.textContent = `✗ ${parts.join(", ")}`;
    elements.feedback.dataset.verdict = "wrong";
  }
}

function feedbackEnabled() {
  return elements.feedbackMode.value !== "hide";
}

function progressionResult(accuracy) {
  if (!elements.autoProgression.checked) return session.config.n;
  const percent = accuracy * 100;
  if (percent >= Number(elements.advanceThreshold.value)) {
    session.winStreak += 1;
    session.loseStreak = 0;
  } else if (percent < Number(elements.dropThreshold.value)) {
    session.loseStreak += 1;
    session.winStreak = 0;
  } else {
    session.winStreak = 0;
    session.loseStreak = 0;
  }

  if (session.winStreak >= Number(elements.advanceStreak.value)) {
    session.winStreak = 0;
    return Math.min(session.config.n + 1, Number(elements.nLevel.max));
  }
  if (session.loseStreak >= Number(elements.dropStreak.value)) {
    session.loseStreak = 0;
    return Math.max(session.config.n - 1, Number(elements.nLevel.min));
  }
  return session.config.n;
}

function settingsSummary() {
  return {
    n: Number(elements.nLevel.value),
    sessionTimerSeconds: Number(elements.sessionTimer.value) * 60,
    trialTimeMs: nBackTrialTimeMs(),
    trialCount: Number(elements.trialCount.value),
    matchChance: Number(elements.matchChance.value) / 100,
    interference: Number(elements.interference.value) / 100,
    grid: "2d",
    activeModalities: activeModalities(),
    feedback: elements.feedbackMode.value,
    autoProgression: elements.autoProgression.checked
  };
}

function speakCue(text) {
  const cue = String(text).toLowerCase();
  if (/^[a-z]$/.test(cue)) {
    const audio = audioForCue(cue);
    audio.currentTime = 0;
    audio.play().catch(() => speakCueWithBrowserVoice(text));
    return;
  }
  speakCueWithBrowserVoice(text);
}

function audioForCue(cue) {
  if (!audioCache.has(cue)) {
    audioCache.set(cue, new Audio(`${letterAudioBasePath}/audio-${cue}.mp3`));
  }
  return audioCache.get(cue);
}

function speakCueWithBrowserVoice(text) {
  if (!("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = 1.15;
  utterance.volume = 0.85;
  window.speechSynthesis.speak(utterance);
}

function clampNumber(value, min, max) {
  const number = Number(value);
  if (Number.isNaN(number)) return min;
  return Math.min(Math.max(number, min), max);
}

function formatDuration(milliseconds) {
  const seconds = Math.round(milliseconds / 1000);
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return minutes > 0 ? `${minutes}m ${remainingSeconds}s` : `${remainingSeconds}s`;
}

// ---------------------------------------------------------------------------
// First-run onboarding (mobile "play" mode): a short story that frames the
// problem (scrolling rewires your brain) and the promise (training moves you
// along the IQ curve), ending in the interactive bell-curve slide.
// ---------------------------------------------------------------------------
function needsOnboarding() {
  if (cogniUiMode !== "play") return false;
  try {
    return !localStorage.getItem(onboardingSeenKey);
  } catch {
    return false;
  }
}

// Slide order. Question slides store their answer under their data-q key;
// "name" is a free-text slide; "curve" is the interactive bell curve.
const onboardingSlides = [
  "welcome", "game", "name", "age", "education", "reason", "promise",
  "doomscroll", "hour", "often", "screentimeq", "scrollday", "scrollyear", "scrolldecade",
  "qforget", "qlearner", "qfocus", "qfog",
  "analyzing", "health", "compare", "potential",
  "engineered", "notdoing", "feel", "loop", "cost",
  "aidecay", "aicost",
  "plastic", "flip", "methods", "how", "proof", "minutes",
  "notify", "screentime", "curve", "pledge", "ready"
];
const onboardingCtaLabels = {
  welcome: "Get started",
  game: "Alright, I'm in",
  analyzing: "Analyzing…",
  health: "Am I really that bad?",
  compare: "Show me my potential",
  potential: "I'm ready to lock in",
  notify: "Allow notifications",
  screentime: "Connect Screen Time",
  pledge: "Hold to promise",
  curve: "Train brain",
  ready: "Start training"
};
// Slides that need an answer before Continue unlocks.
const onboardingRequired = {
  name: "name",
  age: "age",
  education: "education",
  reason: "reason",
  often: "often",
  screentimeq: "screentime",
  qforget: "qforget",
  qlearner: "qlearner",
  qfocus: "qfocus",
  qfog: "qfog",
  notdoing: "notdoing",
  feel: "feel",
  minutes: "minutes"
};
const onboardingPromiseLines = {
  academic: "Cogni trains the working memory and reasoning that grades are built on.",
  memory: "Cogni's memory exercises directly train recall, span and retention.",
  focus: "Cogni's control training rebuilds the focus that feeds keep stealing.",
  iq: "Cogni trains the exact abilities IQ tests measure — and tracks your score over time.",
  sports: "Cogni sharpens reaction time and processing speed — the mental half of sport.",
  mental: "A trained, steadier mind recovers faster from stress and rumination.",
  adhd: "Cogni's inhibition and attention drills are built around the control ADHD makes hard."
};
let onboardingIndex = 0;
const onboardingAnswers = {};
// Bell-curve stages: score + color stage class index.
const onboardingCurveStages = [90, 110, 130];
let onboardingCurveStage = 0;
let onboardingCurveAnimating = false;

function onboardingCurveSvg(score) {
  const width = 340;
  const height = 130;
  const minScore = 55;
  const maxScore = 145;
  const baseline = height - 18;
  const toX = (value) => ((value - minScore) / (maxScore - minScore)) * (width - 16) + 8;
  const toY = (value) => {
    const z = (value - 100) / 15;
    return baseline - Math.exp(-0.5 * z * z) * (height - 40);
  };
  const clamped = Math.max(minScore, Math.min(maxScore, score));
  const curvePoints = [];
  const fillPoints = [`${toX(minScore).toFixed(1)},${baseline}`];
  for (let index = 0; index <= 90; index += 1) {
    const value = minScore + ((maxScore - minScore) * index) / 90;
    const point = `${toX(value).toFixed(1)},${toY(value).toFixed(1)}`;
    curvePoints.push(point);
    if (value <= clamped) fillPoints.push(point);
  }
  fillPoints.push(`${toX(clamped).toFixed(1)},${toY(clamped).toFixed(1)}`);
  fillPoints.push(`${toX(clamped).toFixed(1)},${baseline}`);
  const markerX = toX(clamped).toFixed(1);
  const markerY = toY(clamped).toFixed(1);
  return `
    <svg viewBox="0 0 ${width} ${height}" aria-hidden="true">
      <polygon class="ob-curve-fill" points="${fillPoints.join(" ")}"></polygon>
      <polyline class="ob-curve-line" points="${curvePoints.join(" ")}"></polyline>
      <line class="ob-curve-marker" x1="${markerX}" y1="${markerY}" x2="${markerX}" y2="${baseline}"></line>
      <circle class="ob-curve-dot" cx="${markerX}" cy="${markerY}" r="5"></circle>
      <text class="ob-curve-label" x="${toX(70)}" y="${height - 4}" text-anchor="middle">70</text>
      <text class="ob-curve-label" x="${toX(100)}" y="${height - 4}" text-anchor="middle">100</text>
      <text class="ob-curve-label" x="${toX(130)}" y="${height - 4}" text-anchor="middle">130</text>
    </svg>
  `;
}

function setOnboardingCurveStageClass(stage) {
  for (const node of [document.querySelector("#onboarding-iq"), document.querySelector("#onboarding-curve")]) {
    node?.classList.remove("stage-0", "stage-1", "stage-2");
    node?.classList.add(`stage-${stage}`);
  }
}

function renderOnboardingCurve(score) {
  const holder = document.querySelector("#onboarding-curve");
  if (holder) holder.innerHTML = onboardingCurveSvg(score);
  const num = document.querySelector("#onboarding-iq-num");
  if (num) num.textContent = String(Math.round(score));
}

// Animate the marker gliding up the curve to the next stage.
function advanceOnboardingCurve() {
  if (onboardingCurveAnimating || onboardingCurveStage >= onboardingCurveStages.length - 1) return;
  const from = onboardingCurveStages[onboardingCurveStage];
  onboardingCurveStage += 1;
  const to = onboardingCurveStages[onboardingCurveStage];
  setOnboardingCurveStageClass(onboardingCurveStage);
  onboardingCurveAnimating = true;
  hapticImpact("HEAVY");
  const startedAt = performance.now();
  const durationMs = 750;
  let lastTickBucket = 0;
  const tick = (now) => {
    const t = Math.min(1, (now - startedAt) / durationMs);
    const eased = 1 - Math.pow(1 - t, 3);
    renderOnboardingCurve(from + (to - from) * eased);
    // Light ticks while the number climbs, like a dial winding up.
    const bucket = Math.floor(t * 4);
    if (bucket > lastTickBucket && t < 1) {
      lastTickBucket = bucket;
      hapticImpact("LIGHT");
    }
    if (t < 1) {
      window.requestAnimationFrame(tick);
      return;
    }
    onboardingCurveAnimating = false;
    if (onboardingCurveStage >= onboardingCurveStages.length - 1) {
      hapticSuccess();
      const cta = document.querySelector("#onboarding-next");
      if (cta) cta.textContent = "Continue";
    } else {
      hapticImpact("MEDIUM");
    }
  };
  window.requestAnimationFrame(tick);
}

// --- Brain-health quiz -> score. Six inputs, 0..2 points each (12 max).
// The result is deliberately capped low (20..45%) so there's always
// something to train, even on a perfect quiz.
const onboardingScoreTables = {
  often: { daily: 0, most: 1, weekly: 2 },
  screentime: { lt2: 2, "2-4": 1.5, "4-6": 0.5, "6plus": 0 }
};
const obRadarAxes = ["Memory", "Focus", "Speed", "Clarity", "Control", "Balance"];

function onboardingQuizScores() {
  const numeric = (key) => {
    const value = Number(onboardingAnswers[key]);
    return Number.isFinite(value) ? Math.max(0, Math.min(2, value)) : 1;
  };
  const mapped = (key) => onboardingScoreTables[key]?.[onboardingAnswers[key]] ?? 1;
  // Axis order matches obRadarAxes.
  return [numeric("qforget"), numeric("qfocus"), numeric("qlearner"), numeric("qfog"), mapped("often"), mapped("screentime")];
}

function onboardingBrainHealth() {
  const total = onboardingQuizScores().reduce((sum, value) => sum + value, 0);
  return Math.max(20, Math.min(45, Math.round(20 + total * (25 / 12))));
}

function obRadarSvg(values, labels = obRadarAxes) {
  const width = 320;
  const height = 250;
  const cx = width / 2;
  const cy = height / 2 + 4;
  const radius = 82;
  const point = (index, frac) => {
    const angle = ((index * 60 - 90) * Math.PI) / 180;
    return [cx + Math.cos(angle) * radius * frac, cy + Math.sin(angle) * radius * frac];
  };
  const ring = (frac) => values.map((_, i) => point(i, frac).map((v) => v.toFixed(1)).join(",")).join(" ");
  const shape = values.map((value, i) => point(i, Math.max(0.08, value / 100)).map((v) => v.toFixed(1)).join(",")).join(" ");
  const spokes = values.map((_, i) => {
    const [x, y] = point(i, 1);
    return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"></line>`;
  }).join("");
  const texts = values.map((value, i) => {
    const [x, y] = point(i, 1.3);
    const anchor = x > cx + 6 ? "start" : x < cx - 6 ? "end" : "middle";
    return `<text x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="${anchor}"><tspan class="ob-radar-value">${Math.round(value)}</tspan> ${labels[i]}</text>`;
  }).join("");
  return `
    <svg viewBox="0 0 ${width} ${height}" aria-hidden="true">
      <g class="ob-radar-grid">
        <polygon points="${ring(1)}"></polygon>
        <polygon points="${ring(0.5)}"></polygon>
        ${spokes}
      </g>
      <polygon class="ob-radar-shape" points="${shape}"></polygon>
      ${texts}
    </svg>
  `;
}

// Turns the daily-screen-time bucket into a representative hours/day figure,
// then dramatizes it as waking time lost (16 waking hours/day = 8h sleep).
const onboardingScrollHoursByBucket = { lt2: 1.5, "2-4": 3, "4-6": 5, "6plus": 7 };

function renderOnboardingScroll() {
  const hpd = onboardingScrollHoursByBucket[onboardingAnswers.screentime] ?? 3;
  const setText = (attr, value) => {
    document.querySelectorAll(`[${attr}]`).forEach((node) => { node.textContent = value; });
  };
  setText("data-scroll-hours", hpd % 1 === 0 ? String(hpd) : hpd.toFixed(1));
  // Weekly hours.
  setText("data-scroll-week", Math.round(hpd * 7));
  // Yearly, expressed as full *waking* days (16h each) to hit harder.
  const wakingDaysYear = Math.round((hpd * 365) / 16);
  setText("data-scroll-year-days", wakingDaysYear);
  // Over ten years, as years-of-waking-life plus a months figure.
  const wakingDaysDecade = (hpd * 365 * 10) / 16;
  const wakingYearsDecade = wakingDaysDecade / 365;
  setText("data-scroll-decade", wakingYearsDecade.toFixed(1));
  setText("data-scroll-decade-months", Math.round(wakingDaysDecade / 30));
}

function renderOnboardingHealth() {
  const scores = onboardingQuizScores();
  const health = onboardingBrainHealth();
  try {
    localStorage.setItem("cogni.brainHealth.v1", String(health));
  } catch { /* best effort */ }
  const radar = document.querySelector("#ob-health-radar");
  if (radar) radar.innerHTML = obRadarSvg(scores.map((score) => 13 + score * 14));
  const num = document.querySelector("#ob-health-num");
  if (num) num.textContent = String(health);
  const youBar = document.querySelector("#ob-bar-you");
  const youLabel = document.querySelector("#ob-bar-you-label");
  if (youBar) youBar.style.height = `${Math.round(health * 1.8)}px`;
  if (youLabel) youLabel.textContent = `${health}%`;
}

function renderOnboardingPotential() {
  const total = onboardingQuizScores().reduce((sum, value) => sum + value, 0);
  const potential = 84 + Math.round(total / 4);
  const radar = document.querySelector("#ob-potential-radar");
  if (radar) radar.innerHTML = obRadarSvg(obRadarAxes.map((_, i) => 88 + ((i * 37 + Math.round(total)) % 12)));
  const num = document.querySelector("#ob-potential-num");
  if (num) num.textContent = String(potential);
}

// Fake "analyzing" beat between the quiz and the reveal; auto-advances.
const obAnalyzeSteps = [[0, "Scoring your answers"], [40, "Weighing your habits"], [75, "Building your baseline"]];
let obAnalyzeToken = 0;
function startOnboardingAnalyzing() {
  const token = ++obAnalyzeToken;
  const bar = document.querySelector("#ob-analyze-bar");
  const step = document.querySelector("#ob-analyze-step");
  const startedAt = performance.now();
  const durationMs = 2800;
  const tick = (now) => {
    if (token !== obAnalyzeToken) return;
    if (onboardingSlides[onboardingIndex] !== "analyzing") return;
    const t = Math.min(1, (now - startedAt) / durationMs);
    const pct = Math.round(t * 100);
    if (bar) bar.style.width = `${pct}%`;
    const current = obAnalyzeSteps.filter(([at]) => at <= pct).at(-1);
    if (step && current) step.textContent = current[1];
    if (t < 1) {
      window.requestAnimationFrame(tick);
      return;
    }
    hapticImpact("MEDIUM");
    showOnboardingSlide(onboardingIndex + 1);
  };
  window.requestAnimationFrame(tick);
}

async function onboardingRequestNotifications() {
  try {
    const plugin = window.Capacitor?.Plugins?.LocalNotifications;
    if (plugin?.requestPermissions) {
      await plugin.requestPermissions();
      return;
    }
    if (window.Notification?.requestPermission) await window.Notification.requestPermission();
  } catch { /* denied or unavailable */ }
}

async function onboardingRequestScreenTime() {
  try {
    await handleScreenTimeChooseApps();
  } catch { /* cancelled */ }
}

// "Hold to promise": the pledge CTA fills while held for 3 s, with haptic
// ticks, then advances. Releasing early resets.
let obHoldRaf = 0;
let obHoldStart = 0;
let obHoldLastTick = 0;
function obHoldReset(cta) {
  window.cancelAnimationFrame(obHoldRaf);
  obHoldStart = 0;
  cta?.classList.remove("holding");
  cta?.style.setProperty("--hold", "0%");
}
function wireOnboardingPledgeHold(cta) {
  const holdMs = 3000;
  const start = (event) => {
    if (onboardingSlides[onboardingIndex] !== "pledge") return;
    event.preventDefault();
    obHoldStart = performance.now();
    obHoldLastTick = 0;
    cta.classList.add("holding");
    hapticImpact("MEDIUM");
    const tick = (now) => {
      if (!obHoldStart) return;
      const t = Math.min(1, (now - obHoldStart) / holdMs);
      cta.style.setProperty("--hold", `${Math.round(t * 100)}%`);
      const bucket = Math.floor(t * 6);
      if (bucket > obHoldLastTick && t < 1) {
        obHoldLastTick = bucket;
        hapticImpact("LIGHT");
      }
      if (t >= 1) {
        obHoldReset(cta);
        hapticSuccess();
        showOnboardingSlide(onboardingIndex + 1);
        return;
      }
      obHoldRaf = window.requestAnimationFrame(tick);
    };
    obHoldRaf = window.requestAnimationFrame(tick);
  };
  const cancel = () => obHoldReset(cta);
  cta.addEventListener("pointerdown", start);
  cta.addEventListener("pointerup", cancel);
  cta.addEventListener("pointerleave", cancel);
  cta.addEventListener("pointercancel", cancel);
}

function onboardingAnswerSatisfied(slideId) {
  const key = onboardingRequired[slideId];
  if (!key) return true;
  const value = onboardingAnswers[key];
  if (Array.isArray(value)) return value.length > 0;
  return Boolean(value && String(value).trim());
}

function applyOnboardingName() {
  const name = String(onboardingAnswers.name ?? "").trim();
  document.querySelectorAll("[data-ob-name]").forEach((node) => {
    node.textContent = name || "friend";
  });
}

function showOnboardingSlide(index) {
  onboardingIndex = index;
  const id = onboardingSlides[index];
  document.querySelectorAll(".onboarding-slide").forEach((slide) => {
    slide.hidden = slide.dataset.slide !== id;
    if (!slide.hidden) {
      // Retrigger the entry animation.
      slide.style.animation = "none";
      void slide.offsetWidth;
      slide.style.animation = "";
    }
  });
  const dots = document.querySelector("#onboarding-dots");
  if (dots) {
    // One dot per slide would be noise at 20 slides: show progress as a bar.
    const pct = Math.round(((index + 1) / onboardingSlides.length) * 100);
    dots.innerHTML = `<span class="onboarding-progress"><i style="width:${pct}%"></i></span>`;
  }
  const back = document.querySelector("#onboarding-back");
  if (back) back.hidden = index === 0;
  const cta = document.querySelector("#onboarding-next");
  if (cta) {
    cta.textContent = onboardingCtaLabels[id] ?? "Continue";
    cta.disabled = id === "analyzing" || !onboardingAnswerSatisfied(id);
    obHoldReset(cta);
  }
  if (id === "scrollday" || id === "scrollyear" || id === "scrolldecade") renderOnboardingScroll();
  if (id === "analyzing") startOnboardingAnalyzing();
  if (id === "health") renderOnboardingHealth();
  if (id === "compare") renderOnboardingHealth();
  if (id === "potential") renderOnboardingPotential();
  if (id === "promise") {
    applyOnboardingName();
    const firstReason = (onboardingAnswers.reason ?? [])[0];
    const line = document.querySelector("#onboarding-promise-line");
    if (line && onboardingPromiseLines[firstReason]) line.textContent = onboardingPromiseLines[firstReason];
  }
  if (id === "age" || id === "ready") applyOnboardingName();
  if (id === "name") {
    window.setTimeout(() => document.querySelector("#onboarding-name")?.focus(), 250);
  }
  if (id === "curve") {
    onboardingCurveStage = 0;
    setOnboardingCurveStageClass(0);
    renderOnboardingCurve(onboardingCurveStages[0]);
    if (cta) cta.textContent = onboardingCtaLabels.curve;
  }
}

function finishOnboarding() {
  try {
    localStorage.setItem(onboardingSeenKey, new Date().toISOString());
    localStorage.setItem(onboardingAnswersKey, JSON.stringify(onboardingAnswers));
  } catch {
    // Best effort; worst case the flow replays next launch.
  }
  const overlay = document.querySelector("#onboarding");
  if (overlay) overlay.hidden = true;
  renderProfileOnboarding();
  syncNativeNavigationChrome();
}

let onboardingWired = false;
function showOnboarding() {
  const overlay = document.querySelector("#onboarding");
  if (!overlay) return;
  if (!onboardingWired) {
    onboardingWired = true;
    const nextCta = document.querySelector("#onboarding-next");
    if (nextCta) wireOnboardingPledgeHold(nextCta);
    nextCta?.addEventListener("click", () => {
      const id = onboardingSlides[onboardingIndex];
      // Slides with their own advance mechanics.
      if (id === "analyzing" || id === "pledge") return;
      if (id === "curve" && onboardingCurveStage < onboardingCurveStages.length - 1) {
        advanceOnboardingCurve();
        return;
      }
      if (onboardingCurveAnimating || !onboardingAnswerSatisfied(id)) return;
      const advance = () => {
        if (onboardingIndex < onboardingSlides.length - 1) showOnboardingSlide(onboardingIndex + 1);
        else finishOnboarding();
      };
      // Permission slides: ask the system, then move on either way.
      if (id === "notify") {
        onboardingRequestNotifications().finally(advance);
        return;
      }
      if (id === "screentime") {
        onboardingRequestScreenTime().finally(advance);
        return;
      }
      advance();
    });
    // No "skip" on the permission slides — the CTA forces the system prompt and then
    // advances whether the user grants or declines it (see onboardingRequest*).
    document.querySelector("#onboarding-back")?.addEventListener("click", () => {
      if (onboardingIndex > 0) showOnboardingSlide(onboardingIndex - 1);
    });
    // Free-text name slide.
    const nameInput = document.querySelector("#onboarding-name");
    nameInput?.addEventListener("input", () => {
      onboardingAnswers.name = nameInput.value;
      const cta = document.querySelector("#onboarding-next");
      if (cta) cta.disabled = !onboardingAnswerSatisfied("name");
    });
    nameInput?.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && onboardingAnswerSatisfied("name")) {
        document.querySelector("#onboarding-next")?.click();
      }
    });
    // Question slides: single-select replaces the answer, multi toggles.
    document.querySelectorAll(".onboarding-options[data-q]").forEach((group) => {
      const key = group.dataset.q;
      const multi = group.hasAttribute("data-multi");
      group.querySelectorAll("button").forEach((button) => {
        button.addEventListener("click", () => {
          hapticImpact("LIGHT");
          if (multi) {
            const current = new Set(onboardingAnswers[key] ?? []);
            if (current.has(button.dataset.value)) current.delete(button.dataset.value);
            else current.add(button.dataset.value);
            onboardingAnswers[key] = [...current];
            button.classList.toggle("selected");
          } else {
            onboardingAnswers[key] = button.dataset.value;
            group.querySelectorAll("button").forEach((other) => {
              other.classList.toggle("selected", other === button);
            });
          }
          const cta = document.querySelector("#onboarding-next");
          if (cta) cta.disabled = !onboardingAnswerSatisfied(onboardingSlides[onboardingIndex]);
        });
      });
    });
  }
  overlay.hidden = false;
  showOnboardingSlide(0);
  syncNativeNavigationChrome();
}

// ---------------------------------------------------------------------------
// Feedback ask: after ~7 minutes of cumulative active use, ask once for a
// line of feedback. "Send" and "Not now" both retire the prompt for good.
// ---------------------------------------------------------------------------
const feedbackUsageKey = "cogni.usageSeconds.v1";
const feedbackStateKey = "cogni.feedbackAsked.v1";
const feedbackAskAfterSeconds = 7 * 60;

function initFeedbackAsk() {
  let asked = null;
  try {
    asked = localStorage.getItem(feedbackStateKey);
  } catch {
    return;
  }
  if (asked) return;
  window.setInterval(() => {
    if (document.hidden) return;
    if (needsOnboarding()) return;
    let used = 0;
    try {
      used = Number(localStorage.getItem(feedbackUsageKey)) || 0;
      used += 15;
      localStorage.setItem(feedbackUsageKey, String(used));
      if (localStorage.getItem(feedbackStateKey)) return;
    } catch {
      return;
    }
    // Never interrupt a session, test, or dialog.
    const busy = elements.appShell?.classList.contains("game-active")
      || Boolean(document.querySelector("dialog[open]"))
      || Boolean(miniActive)
      || Boolean(activeRoutineRun)
      || Boolean(catActive?.currentItemId);
    if (used >= feedbackAskAfterSeconds && !busy) showFeedbackDialog();
  }, 15000);
}

let feedbackWired = false;
function showFeedbackDialog() {
  // App-only: the web version never interrupts with this prompt.
  if (cogniUiMode !== "play") return;
  const dialog = document.querySelector("#feedback-dialog");
  if (!dialog || typeof dialog.showModal !== "function") return;
  if (!feedbackWired) {
    feedbackWired = true;
    document.querySelector("#feedback-skip")?.addEventListener("click", () => {
      try { localStorage.setItem(feedbackStateKey, "skipped"); } catch { /* ignore */ }
      dialog.close();
    });
    document.querySelector("#feedback-form")?.addEventListener("submit", () => {
      const message = document.querySelector("#feedback-text")?.value.trim();
      try { localStorage.setItem(feedbackStateKey, message ? "sent" : "skipped"); } catch { /* ignore */ }
      if (!message) return;
      supabase.from("feedback").insert({
        user_id: authUser?.id ?? null,
        message,
        mode: cogniUiMode,
        answers: (() => { try { return JSON.parse(localStorage.getItem(onboardingAnswersKey)) ?? null; } catch { return null; } })()
      }).then(() => {}, () => {});
    });
  }
  try { localStorage.setItem(feedbackStateKey, "shown"); } catch { /* ignore */ }
  dialog.showModal();
}

window.setTimeout(initFeedbackAsk, 0);

// ---------------------------------------------------------------------------
// Haptics (iOS shell only; silently a no-op in the browser).
// ---------------------------------------------------------------------------
function hapticImpact(style = "MEDIUM") {
  try {
    window.Capacitor?.Plugins?.Haptics?.impact?.({ style });
  } catch { /* no haptics available */ }
}

function hapticSuccess() {
  try {
    window.Capacitor?.Plugins?.Haptics?.notification?.({ type: "SUCCESS" });
  } catch { /* no haptics available */ }
}

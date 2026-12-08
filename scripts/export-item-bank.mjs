// Writes the IQ test's item bank + battery definitions as one JSON file for the
// native iOS app, so the Swift port serves exactly the items the web serves.
// Run: node scripts/export-item-bank.mjs
import { writeFileSync } from "node:fs";
import { catItemBank, CAT_DOMAIN_TIME_LIMITS_MS } from "../src/core/assessments/catItemBank.js";
import { MEASUREMENT_SUBTESTS, MINI_SUBTESTS } from "../src/core/assessments/measurement.js";

const strip = (subtest) => ({
  id: subtest.id, index: subtest.index, name: subtest.name,
  kinds: subtest.kinds ?? null, questions: subtest.questions ?? null,
  secondsPerQuestion: subtest.secondsPerQuestion ?? null, timeLimitMs: subtest.timeLimitMs ?? null,
  engine: subtest.engine ?? null, spanConditions: subtest.spanConditions ?? null, windowMs: subtest.windowMs ?? null,
  summary: subtest.summary, instructions: subtest.instructions
});

const out = {
  exportedAt: new Date().toISOString(),
  domainTimeLimitsMs: CAT_DOMAIN_TIME_LIMITS_MS,
  batteries: { full: MEASUREMENT_SUBTESTS.map(strip), mini: MINI_SUBTESTS.map(strip) },
  items: catItemBank.map(({ provisional, dRank, ...item }) => item)
};
const path = new URL("../ios/Cogni/Cogni/Resources/assessment.json", import.meta.url);
writeFileSync(path, JSON.stringify(out));
const kinds = {};
for (const item of out.items) kinds[item.kind] = (kinds[item.kind] ?? 0) + 1;
console.log(`wrote ${out.items.length} items`, kinds);

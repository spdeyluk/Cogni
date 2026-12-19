// Copies the Spot the Fallacy bank (public/data/fallacy-items.json and
// fallacy-fallacies.json) into the iOS app's resources, so the native game
// deals from exactly the items the site deals from. Both files are parsed
// first, so a broken edit fails here instead of shipping an empty bank.
// Run: node scripts/export-fallacy.mjs
import { readFileSync, writeFileSync } from "node:fs";

const files = ["fallacy-items.json", "fallacy-fallacies.json"];

for (const name of files) {
  const from = new URL(`../public/data/${name}`, import.meta.url);
  const to = new URL(`../ios/Cogni/Cogni/Resources/${name}`, import.meta.url);
  const text = readFileSync(from, "utf8");
  const json = JSON.parse(text);
  writeFileSync(to, text);
  const count = json.items?.length ?? Object.keys(json.fallacies ?? {}).length;
  console.log(`${name}: ${count} ${json.items ? "items" : "fallacies"} -> ios/Cogni/Cogni/Resources/${name}`);
}

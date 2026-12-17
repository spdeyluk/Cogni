// Writes the globe's land mask and country pins as one JSON file for the
// native iOS app, so the SwiftUI globe draws the same dots the web draws.
// Time zones are skipped: iOS guesses the country from Locale.current.region.
// Run: node scripts/export-geo.mjs
import { writeFileSync } from "node:fs";
import { GEO_STEP, GEO_LAT_MAX, GEO_LAND_BITS, GEO_PINS } from "../src/app/geo-data.js";

const out = { step: GEO_STEP, latMax: GEO_LAT_MAX, landBits: GEO_LAND_BITS, pins: GEO_PINS };
const path = new URL("../ios/Cogni/Cogni/Resources/geo.json", import.meta.url);
writeFileSync(path, JSON.stringify(out));
console.log(`wrote geo.json: step ${GEO_STEP}, latMax ${GEO_LAT_MAX}, ${Object.keys(GEO_PINS).length} pins, ${GEO_LAND_BITS.length} base64 chars`);

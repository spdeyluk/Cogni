// Builds src/app/geo-data.js: the dotted land map for the "around the world"
// globe, a pin position per country and a time zone -> country table.
//
//   node scripts/build-geo.mjs <land-50m.json> [zone.tab]
//
// Inputs (not committed, regenerate only when the grid changes):
// - land-50m.json from the world-atlas npm package (ISC; the shapes are Natural
//   Earth, public domain). `npm pack world-atlas@2` and untar it anywhere.
// - zone.tab from the IANA time zone database (public domain); macOS ships it
//   at /usr/share/zoneinfo/zone.tab.
//
// The dots sit on rows of latitude STEP degrees apart, each row evenly filled
// so dots stay STEP apart along it. One bit per dot says land or sea; the
// browser rebuilds the same grid and reads the bits.
import { readFileSync, writeFileSync } from "node:fs";

const [landPath, zonePath = "/usr/share/zoneinfo/zone.tab"] = process.argv.slice(2);
if (!landPath) { console.error("usage: node scripts/build-geo.mjs <land-50m.json> [zone.tab]"); process.exit(1); }

export const STEP = 1.2;
export const LAT_MAX = 84;

// --- TopoJSON land -> rings of [lon, lat] ------------------------------------
const topo = JSON.parse(readFileSync(landPath, "utf8"));
const { scale, translate } = topo.transform;
const arcs = topo.arcs.map((arc) => {
  let x = 0; let y = 0;
  return arc.map(([dx, dy]) => { x += dx; y += dy; return [x * scale[0] + translate[0], y * scale[1] + translate[1]]; });
});
const arcPoints = (index) => index >= 0 ? arcs[index] : arcs[~index].slice().reverse();
const ringOf = (indices) => indices.flatMap((index, n) => (n ? arcPoints(index).slice(1) : arcPoints(index)));
const rings = [];
for (const geometry of topo.objects.land.geometries) {
  const polygons = geometry.type === "Polygon" ? [geometry.arcs] : geometry.type === "MultiPolygon" ? geometry.arcs : [];
  for (const polygon of polygons) for (const ring of polygon) rings.push(ringOf(ring));
}
// Bounding boxes make the point tests cheap.
const boxed = rings.map((ring) => {
  let minX = 180; let maxX = -180; let minY = 90; let maxY = -90;
  for (const [x, y] of ring) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  return { ring, minX, maxX, minY, maxY };
});
// Even-odd over every ring, so holes (lakes) count as sea.
function isLand(lon, lat) {
  let inside = false;
  for (const { ring, minX, maxX, minY, maxY } of boxed) {
    if (lon < minX || lon > maxX || lat < minY || lat > maxY) continue;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i]; const [xj, yj] = ring[j];
      if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
    }
  }
  return inside;
}

const bits = [];
let landCount = 0;
for (let lat = -LAT_MAX + STEP / 2; lat < LAT_MAX; lat += STEP) {
  const count = Math.max(1, Math.round((360 * Math.cos((lat * Math.PI) / 180)) / STEP));
  for (let i = 0; i < count; i += 1) {
    const lon = -180 + ((i + 0.5) * 360) / count;
    const land = isLand(lon, lat);
    bits.push(land ? 1 : 0);
    if (land) landCount += 1;
  }
}
const bytes = Buffer.alloc(Math.ceil(bits.length / 8));
bits.forEach((bit, i) => { if (bit) bytes[i >> 3] |= 1 << (i & 7); });

// --- zone.tab -> time zones and pins ----------------------------------------
const toDegrees = (text) => {
  const sign = text[0] === "-" ? -1 : 1;
  const body = text.slice(1);
  const degreeDigits = body.length === 4 || body.length === 6 ? 2 : 3;
  const d = Number(body.slice(0, degreeDigits));
  const m = Number(body.slice(degreeDigits, degreeDigits + 2));
  const s = Number(body.slice(degreeDigits + 2) || 0);
  return sign * (d + m / 60 + s / 3600);
};
const zones = {};
const sums = {};
for (const line of readFileSync(zonePath, "utf8").split("\n")) {
  if (!line || line.startsWith("#")) continue;
  const [code, coords, zone] = line.split("\t");
  const match = coords.match(/^([+-]\d+)([+-]\d+)$/);
  if (!match) continue;
  zones[zone] = code;
  const entry = (sums[code] ??= { lat: 0, lon: 0, n: 0 });
  entry.lat += toDegrees(match[1]); entry.lon += toDegrees(match[2]); entry.n += 1;
}
// Old names some browsers still report.
Object.assign(zones, {
  "Asia/Calcutta": "IN", "Asia/Saigon": "VN", "Asia/Katmandu": "NP", "Asia/Rangoon": "MM",
  "Europe/Kiev": "UA", "America/Buenos_Aires": "AR", "Atlantic/Faeroe": "FO", "Asia/Dacca": "BD",
  "Asia/Ulan_Bator": "MN", "America/Indianapolis": "US", "America/Louisville": "US", "Pacific/Truk": "FM",
  "Pacific/Ponape": "FM", "Asia/Thimbu": "BT", "Asia/Macao": "MO", "America/Godthab": "GL",
  "Asia/Chongqing": "CN", "Asia/Harbin": "CN", "Australia/ACT": "AU", "Australia/NSW": "AU",
  "Canada/Eastern": "CA", "US/Eastern": "US", "US/Central": "US", "US/Mountain": "US", "US/Pacific": "US"
});
// Countries spread over several zones: one pin near the middle of the land.
const OVERRIDES = {
  US: [39.5, -98.4], CA: [56.5, -101], RU: [60, 90], BR: [-10, -52], AU: [-25.5, 134], CN: [35, 104],
  MX: [23.5, -102], ID: [-2.5, 118], KZ: [48, 67], AR: [-35, -65], CL: [-33.5, -70.7], EC: [-1.5, -78.5],
  ES: [40.2, -3.7], PT: [39.5, -8.2], NZ: [-41, 174], MN: [46.8, 103], IN: [21, 78], MY: [3.1, 101.7],
  GL: [72, -40], CD: [-3, 23.5], PG: [-6.5, 145], KI: [1.9, -157.4], FM: [6.9, 158.2], PF: [-17.6, -149.4],
  UZ: [41.4, 64.6], UA: [49, 31.5], DE: [51.2, 10.4]
};
const pins = {};
for (const [code, { lat, lon, n }] of Object.entries(sums)) {
  if (code === "AQ" || code === "UM") continue;
  const [pinLat, pinLon] = OVERRIDES[code] ?? [lat / n, lon / n];
  pins[code] = [Math.round(pinLat * 10) / 10, Math.round(pinLon * 10) / 10];
}

const out = `// Generated by scripts/build-geo.mjs. Do not edit by hand.
// Land: Natural Earth 1:50m via world-atlas (public domain / ISC).
// Pins and time zones: IANA zone.tab (public domain).
export const GEO_STEP = ${STEP};
export const GEO_LAT_MAX = ${LAT_MAX};
export const GEO_LAND_BITS = "${bytes.toString("base64")}";
export const GEO_PINS = ${JSON.stringify(pins)};
export const GEO_ZONES = ${JSON.stringify(zones)};
`;
writeFileSync(new URL("../src/app/geo-data.js", import.meta.url), out);
console.log(`dots ${bits.length}, land ${landCount}, pins ${Object.keys(pins).length}, zones ${Object.keys(zones).length}, ${(out.length / 1024).toFixed(1)} KB`);

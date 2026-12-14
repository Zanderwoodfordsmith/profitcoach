/**
 * Builds the maps and place lookup behind the Connected owners dashboard.
 * Rerun only if the boundaries or places need refreshing:
 *   node scripts/build-owner-maps.mjs <folder>
 * The folder holds (mapshaper run with npx):
 *   cer.geojson  github.com/evansd/uk-ceremonial-counties (ONS and OpenStreetMap)
 *   out.geojson  mapshaper cer.geojson -clean -simplify visvalingam weighted 1.6% keep-shapes
 *                -filter-islands min-area=12km2 -proj EPSG:27700 -o out.geojson precision=1
 *   us.geojson   us-atlas states-albers-10m.json, -simplify visvalingam weighted 12% keep-shapes
 *                -filter-islands min-vertices=5 -o us.geojson format=geojson precision=0.1 target=states
 *   world.out.geojson  Natural Earth ne_110m_admin_0_countries, -filter 'ISO_A2_EH != "AQ"'
 *                -filter-fields ISO_A2_EH,NAME,ADM0_A3 -proj robin -o world.out.geojson precision=1000
 *   gb/GB.txt and c15/cities15000.txt  download.geonames.org/export/dump (CC BY)
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2];
const read = (f) => readFileSync(join(dir, f), "utf8");
const polys = (g) => (g.type === "MultiPolygon" ? g.coordinates : [g.coordinates]);
// The one unnamed shape is the Republic of Ireland.
const named = (f) => Boolean(f.properties.county);

// 1. Shapes: each map drawn at its own size, y running down the page.
const region = new Intl.DisplayNames(["en"], { type: "region" });
function writeMap({ file, name, source, features, label, width, flip }) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const f of features) for (const p of polys(f.geometry)) for (const [x, y] of p[0]) {
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  const k = width / (x1 - x0);
  const pt = ([x, y]) => [Math.round((x - x0) * k * 10) / 10, Math.round((flip ? y1 - y : y - y0) * k * 10) / 10];
  const areas = features
    .map((f) => ({
      name: label(f.properties),
      d: polys(f.geometry).map((p) => p.map((r) => "M" + r.slice(0, -1).map((c) => pt(c).join(",")).join("L") + "Z").join("")).join(""),
    }))
    .filter((a) => a.name)
    .sort((a, b) => a.name.localeCompare(b.name));
  writeFileSync(`src/lib/geo/${file}.ts`, `import type { MapShapes } from "./mapShapes";

/**
 * Built by scripts/build-owner-maps.mjs: regenerate rather than hand-edit.
 * ${source}
 */
export const ${name}: MapShapes = {
  width: ${width},
  height: ${Math.ceil((y1 - y0) * k)},
  areas: ${JSON.stringify(areas)},
};
`);
}
writeMap({
  file: "ukCounties", name: "UK_COUNTIES", width: 543, flip: true,
  source: "Boundaries: Office for National Statistics (Open Government Licence) and OpenStreetMap contributors.",
  features: JSON.parse(read("out.geojson")).features.filter(named), label: (p) => p.county,
});
writeMap({
  file: "usStates", name: "US_STATES", width: 960, flip: false,
  source: "Boundaries: US Census Bureau, from us-atlas (public domain).",
  features: JSON.parse(read("us.geojson")).features, label: (p) => p.name,
});
writeMap({
  file: "worldCountries", name: "WORLD_COUNTRIES", width: 960, flip: true,
  source: "Boundaries: Natural Earth (public domain).",
  features: JSON.parse(read("world.out.geojson")).features,
  label: (p) => (/^[A-Z]{2}$/.test(p.ISO_A2_EH) ? region.of(p.ISO_A2_EH) : p.NAME),
});

// 2. Places: which county each town or village sits in.
const full = JSON.parse(read("cer.geojson")).features.filter(named).map((f) => ({
  name: f.properties.county,
  polys: polys(f.geometry).map((p) => {
    const xs = p[0].map((c) => c[0]), ys = p[0].map((c) => c[1]);
    const m = (fn, a) => a.reduce((s, v) => fn(s, v));
    return { ring: p[0], box: [m(Math.min, xs), m(Math.max, xs), m(Math.min, ys), m(Math.max, ys)] };
  }),
}));
const inside = (ring, x, y) => {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = ring[i], [c, d] = ring[j];
    if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) hit = !hit;
  }
  return hit;
};
const countyAt = (x, y) => {
  for (const c of full) for (const p of c.polys)
    if (x >= p.box[0] && x <= p.box[1] && y >= p.box[2] && y <= p.box[3] && inside(p.ring, x, y)) return c.name;
  // Harbours and piers fall just off the coast: take the nearest within about 3km.
  let best = null, near = 0.0009;
  for (const c of full) for (const p of c.polys) {
    if (x < p.box[0] - 0.05 || x > p.box[1] + 0.05 || y < p.box[2] - 0.05 || y > p.box[3] + 0.05) continue;
    for (const [a, b] of p.ring) { const dd = ((a - x) * 0.6) ** 2 + (b - y) ** 2; if (dd < near) { near = dd; best = c.name; } }
  }
  return best;
};
const key = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const rows = read("gb/GB.txt").split("\n").map((l) => l.split("\t")).filter((r) => r[6] === "P" || (r[6] === "A" && /^ADM[23]$/.test(r[7])));
const NATION = { ENG: "england", SCT: "scotland", WLS: "wales", NIR: "northern ireland" };
const found = new Map();
const put = (k2, county, pop) => {
  if (!k2 || !county) return;
  const was = found.get(k2);
  if (!was) found.set(k2, { county, pop, clash: false });
  else if (pop > was.pop) found.set(k2, { county, pop, clash: false });
  else if (pop === was.pop && was.county !== county) was.clash = true;
};
for (const r of rows) {
  const county = countyAt(Number(r[5]), Number(r[4]));
  const pop = r[6] === "P" ? Number(r[14]) || 0 : 1;
  const nation = NATION[r[10]] ?? "";
  for (const n of new Set([key(r[1]), key(r[2])])) { put(n, county, pop); if (nation) put(`${n}|${nation}`, county, pop); }
  if (pop >= 20000 || r[6] === "A") for (const a of r[3].split(",")) if (/^[A-Za-z' -]+$/.test(a) && a.length > 3) put(key(a), county, Math.min(pop, 2));
}
for (const c of full) { put(key(c.name), c.name, 1e9); }
const byCounty = {};
for (const [n, v] of found) {
  if (v.clash) continue;
  // The nation is only worth keeping where it changes the answer.
  const [plain, nation] = n.split("|");
  if (nation && found.get(plain) && !found.get(plain).clash && found.get(plain).county === v.county) continue;
  (byCounty[v.county] ??= []).push(n);
}
// US towns to states: LinkedIn's city areas ("Greater Chicago Area") leave the state out.
const STATES = { AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado", CT: "Connecticut", DE: "Delaware", DC: "District of Columbia", FL: "Florida", GA: "Georgia", HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa", KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland", MA: "Massachusetts", MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri", MT: "Montana", NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico", NY: "New York", NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont", VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming" };
const usCities = {};
for (const r of read("c15/cities15000.txt").split("\n").map((l) => l.split("\t"))) {
  const state = r[8] === "US" ? STATES[r[10]] : null;
  const pop = Number(r[14]) || 0;
  if (!state || pop < 50000) continue;
  const n = key(r[2]).replace(/ city$/, "");
  if (!usCities[n] || pop > usCities[n][1]) usCities[n] = [state, pop];
}
for (const state of Object.values(STATES)) usCities[key(state)] ??= [state, 0];
const byState = {};
for (const [n, [state]] of Object.entries(usCities)) (byState[state] ??= []).push(n);
const cities = {};
for (const r of read("c15/cities15000.txt").split("\n").map((l) => l.split("\t"))) {
  const pop = Number(r[14]) || 0;
  if (r[8] === "GB" || pop < 150000) continue;
  const n = key(r[2]);
  if (!cities[n] || pop > cities[n][1]) cities[n] = [r[8], pop];
}
const byCountry = {};
for (const [n, [c]] of Object.entries(cities)) (byCountry[c] ??= []).push(n);
const squash = (o) => Object.fromEntries(Object.entries(o).sort().map(([a, b]) => [a, b.sort().join(";")]));
writeFileSync("src/lib/geo/places.json", JSON.stringify({ uk: squash(byCounty), us: squash(byState), world: squash(byCountry) }));
console.log(found.size, "UK places,", Object.keys(usCities).length, "US places");

import places from "./places.json";

/**
 * Turns a LinkedIn location ("Hessle, England, United Kingdom", "Greater Leeds
 * Area") into a UK county, a US state or a country. Server only: the lookup is half a megabyte.
 */

export type Located =
  | { kind: "uk"; county: string | null }
  /** `state` only for the United States. */
  | { kind: "abroad"; country: string | null; state?: string | null }
  | { kind: "unknown" };

const clean = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

function index(groups: Record<string, string>): Map<string, string> {
  const map = new Map<string, string>();
  for (const [value, names] of Object.entries(groups)) for (const name of names.split(";")) map.set(name, value);
  return map;
}

let ukPlaces: Map<string, string> | null = null;
let worldCities: Map<string, string> | null = null;
let usPlaces: Map<string, string> | null = null;

const NATIONS = new Set(["england", "scotland", "wales", "northern ireland"]);
const UK_NAMES = new Set(["united kingdom", "uk", "great britain", ...NATIONS]);
const regionName = new Intl.DisplayNames(["en"], { type: "region" });

/** "Greater Leeds Area" and "Hull, England Metropolitan Area" → the place itself. */
function withoutArea(text: string): string {
  return text.replace(/\b(metropolitan area|metroplex|metro area|area|region)$/, "").trim();
}

export function locatePlace(location: string | null | undefined): Located {
  const parts = (location ?? "").split(",").map(clean).filter(Boolean);
  if (!parts.length) return { kind: "unknown" };
  ukPlaces ??= index(places.uk);
  worldCities ??= index(places.world);
  usPlaces ??= index(places.us);

  const last = withoutArea(parts[parts.length - 1]!);
  const nation = parts.map(withoutArea).find((p) => NATIONS.has(p)) ?? null;
  const saysUk = UK_NAMES.has(last) || Boolean(nation && parts.length <= 2 && NATIONS.has(last));
  const first = withoutArea(parts[0]!);
  const names = [...new Set([first, first.replace(/^(greater|city of) /, "")])].filter((n) => !UK_NAMES.has(n));

  const county = (): string | null => {
    for (const name of names) {
      const hit = (nation && ukPlaces!.get(`${name}|${nation}`)) || ukPlaces!.get(name);
      if (hit) return hit;
    }
    return null;
  };

  if (saysUk) return { kind: "uk", county: county() };
  // More than one part and not the UK: the last one is the country.
  if (parts.length > 1) return inCountry(countryByName().get(last) ?? countryByName().get(last.replace(" and ", " & ")) ?? titleCase(location!.split(",").pop()!.trim()), [parts[1]!, ...names]);
  // One part on its own: an area ("Greater Boston"), or a country ("Spain").
  const country = countryByName().get(first);
  if (country) return inCountry(country, []);
  const abroad = names.map((n) => worldCities!.get(n)).find(Boolean) ?? null;
  const here = county();
  // A big city abroad beats a UK village of the same name, unless LinkedIn uses its UK wording.
  if (abroad && !(here && UK_AREAS.has(names[names.length - 1]!))) return inCountry(regionName.of(abroad) ?? null, names);
  if (here) return { kind: "uk", county: here };
  if (names.some((n) => usPlaces!.has(n))) return inCountry("United States", names);
  // "Dallas-Fort Worth Metroplex": two cities in one, so go by the first.
  const firstCity = clean(location!.split("-")[0]!);
  if (usPlaces.has(firstCity)) return inCountry("United States", [firstCity]);
  return { kind: "abroad", country: null };
}

/** Adds the state for someone in the United States, from the first name that gives one. */
function inCountry(country: string | null, names: string[]): Located {
  if (country !== "United States") return { kind: "abroad", country };
  const tries = names.flatMap((n) => [n, ...n.split(" ").slice(0, -1).map((_, i, all) => all.slice(0, all.length - i).join(" "))]);
  return { kind: "abroad", country, state: tries.map((n) => usPlaces!.get(n)).find(Boolean) ?? null };
}

/** UK cities that share a name with a big city abroad. */
const UK_AREAS = new Set(["birmingham", "manchester", "newcastle", "cambridge", "london", "plymouth", "portsmouth", "newport", "worcester", "york", "lincoln", "liverpool", "bristol", "brighton"]);

function titleCase(text: string): string {
  return text.replace(/\b(metropolitan area|area)\b/gi, "").trim().replace(/\S+/g, (w) => w[0]!.toUpperCase() + w.slice(1));
}

let countries: Map<string, string> | null = null;
function countryByName(): Map<string, string> {
  if (countries) return countries;
  countries = new Map();
  for (let a = 65; a <= 90; a++) {
    for (let b = 65; b <= 90; b++) {
      const code = String.fromCharCode(a, b);
      const name = regionName.of(code);
      if (name && name !== code && code !== "GB" && code !== "UK") countries.set(clean(name), name);
    }
  }
  // Names LinkedIn uses that differ from the standard ones.
  for (const [name, code] of Object.entries({ turkey: "TR", "hong kong": "HK", "czech republic": "CZ", "south korea": "KR", "isle of man": "IM", macedonia: "MK", usa: "US" })) {
    countries.set(name, regionName.of(code)!);
  }
  return countries;
}

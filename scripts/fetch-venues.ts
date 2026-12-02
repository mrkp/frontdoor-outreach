// Downloads meeting places in Jamaica from OpenStreetMap (community centres, markets, places of worship,
// town halls) with any public phone number, and writes public/venues.json (GeoJSON). Run: node scripts/fetch-venues.ts
// Data © OpenStreetMap contributors, ODbL. These are venues, not people.
import { writeFileSync } from "node:fs";

const KINDS: Record<string, string> = { community_centre: "Community centre", marketplace: "Market", place_of_worship: "Church or place of worship", townhall: "Town hall" };
const query = `[out:json][timeout:90];area["ISO3166-1"="JM"][admin_level=2]->.a;
nwr["amenity"~"^(${Object.keys(KINDS).join("|")})$"]["name"](area.a);out center tags;`;

const res = await fetch("https://overpass-api.de/api/interpreter", {
  method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": "outreach-map-builder" },
  body: new URLSearchParams({ data: query }),
});
if (!res.ok) throw new Error(`Overpass refused (${res.status})`);
const { elements } = await res.json();

type El = { lat?: number; lon?: number; center?: { lat: number; lon: number }; tags: Record<string, string> };
const features = (elements as El[]).map((e) => {
  const lat = e.lat ?? e.center?.lat, lng = e.lon ?? e.center?.lon, t = e.tags;
  return lat && lng ? {
    type: "Feature", geometry: { type: "Point", coordinates: [+lng.toFixed(5), +lat.toFixed(5)] },
    properties: { name: t.name, kind: KINDS[t.amenity], phone: t.phone ?? t["contact:phone"] ?? t["contact:mobile"] ?? "" },
  } : null;
}).filter(Boolean);

writeFileSync("public/venues.json", JSON.stringify({ type: "FeatureCollection", features }));
const count = (k: string) => features.filter((f) => f!.properties.kind === k).length;
console.log(`${features.length} venues: ${Object.values(KINDS).map((k) => `${count(k)} ${k}`).join(", ")}. With a phone number: ${features.filter((f) => f!.properties.phone).length}.`);

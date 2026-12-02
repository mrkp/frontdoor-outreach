// Fills the database with SYNTHETIC people so the map has something to show.
// No real person is in here: names are random combinations and phone numbers
// use 876-555-01xx, a range reserved for fiction. Run: pnpm seed
import { readFileSync } from "node:fs";
import { db } from "../lib/data.ts";
import { PARISHES } from "../lib/rules.ts";
import { newIdentity } from "../lib/did.ts";

let seed = 20261202; // fixed, so every run draws the same island
const rnd = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const one = <T>(xs: T[]): T => xs[Math.floor(rnd() * xs.length)];

const FIRST = ["Marcia", "Devon", "Shanice", "Andre", "Paulette", "Omar", "Keisha", "Winston", "Tanya", "Delroy", "Nadine",
  "Ricardo", "Sophia", "Courtney", "Latoya", "Garfield", "Simone", "Junior", "Althea", "Kemar", "Yvonne", "Dwayne", "Petrona", "Errol"];
const LAST = ["Campbell", "Brown", "Williams", "Reid", "Morgan", "Clarke", "Gordon", "Bennett", "Stewart", "Francis", "Grant",
  "Thompson", "Wright", "Powell", "Samuels", "Lewis", "Forbes", "Ellis", "Dixon", "Salmon", "Myrie", "Blake"];
const TRADE: Record<string, string[]> = {
  food: ["Bakery", "Cook Shop", "Jerk Centre", "Pastries"], retail: ["Variety Store", "Wholesale", "Grocery"],
  farming: ["Farm", "Fishing", "Produce"], beauty: ["Salon", "Barber Shop"], trades: ["Welding", "Auto Repairs", "Carpentry"],
  creative: ["Craft", "Sound System"], transport: ["Taxi Service", "Haulage"],
};
const TOWNS: Record<string, string[]> = {
  "Westmoreland": ["Savanna-la-Mar", "New Hope", "Whitehouse", "Negril"], "St. Elizabeth": ["Black River", "Santa Cruz", "Junction", "Treasure Beach"],
  "Hanover": ["Lucea", "Green Island"], "St. James": ["Montego Bay", "Cambridge"], "Trelawny": ["Falmouth", "Clark's Town"],
  "Manchester": ["Mandeville", "Porus"], "St. Ann": ["Ocho Rios", "Brown's Town"], "Clarendon": ["May Pen", "Lionel Town"],
  "St. Mary": ["Port Maria", "Annotto Bay"], "St. Catherine": ["Spanish Town", "Old Harbour"], "Portland": ["Port Antonio", "Buff Bay"],
  "St. Thomas": ["Morant Bay", "Yallahs"], "St. Andrew": ["Half Way Tree", "Gordon Town"], "Kingston": ["Downtown", "Rae Town"],
};

type Ring = number[][];
const geo = JSON.parse(readFileSync("public/parishes.geojson", "utf8"));
const rings: Record<string, Ring> = {};
for (const f of geo.features) // largest outer ring of each parish is plenty for scattering points
  rings[f.properties.name] = (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates)
    .map((poly: Ring[]) => poly[0]).sort((a: Ring, b: Ring) => b.length - a.length)[0];
const inside = ([x, y]: number[], ring: Ring) => {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
};
const pointIn = (parish: string) => {
  const ring = rings[parish], xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]);
  for (;;) {
    const p = [Math.min(...xs) + rnd() * (Math.max(...xs) - Math.min(...xs)), Math.min(...ys) + rnd() * (Math.max(...ys) - Math.min(...ys))];
    if (inside(p, ring)) return p;
  }
};

const s = db();
const must = async <T>(q: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<NonNullable<T>> => {
  const { data, error } = await q; if (error) throw new Error(error.message); return data!;
};
await must(s.from("people").delete().eq("synthetic", true)); // only ever removes earlier seed rows

// More dots where the hurricane hit hardest.
const people = [];
let phone = 100;
for (const [parish, layer] of Object.entries(PARISHES)) {
  for (let i = 0, n = Math.round(8 + layer.impact * 30); i < n; i++) {
    const business = rnd() < 0.6, sector = one(Object.keys(TRADE)), last = one(LAST), [lng, lat] = pointIn(parish);
    const reached = rnd() < 0.2 + layer.impact * 0.35; // already answered an outreach call
    people.push({
      kind: business ? "business" : "individual", full_name: `${one(FIRST)} ${last}`,
      business_name: business ? `${last}'s ${one(TRADE[sector])}` : null,
      phone: `+1876555${String(phone++ % 100 + 100).padStart(4, "0")}`, parish, community: one(TOWNS[parish]), lat, lng,
      source: "registry", synthetic: true,
      profile: reached ? {
        sector: business ? sector : undefined, team: business ? one([1, 1, 1, 3, 5, 12]) : undefined,
        damage: rnd() < layer.impact ? one([["building"], ["building", "tools"], ["tools", "stock"], ["building", "tools", "stock"]]) : ["none"],
        need: one(["grant", "loan", "unsure"]), bank: one(["bank", "cu", "cu", "mfi", "none"]), id: one(["nid", "dl", "passport", "none", "none"]),
      } : (business ? { sector } : {}),
    });
  }
}
// The baker from the brief: on record, not yet reached, and already named by two neighbours.
const [bakerLng, bakerLat] = [-77.8485, 18.0262]; // Black River
people.push({ kind: "business", full_name: "Paulette Reid", business_name: "Black River Bakehouse", phone: "+18765550199",
  parish: "St. Elizabeth", community: "Black River", lat: bakerLat, lng: bakerLng, source: "registry", synthetic: true, profile: { sector: "food" } });
const rows = await must(s.from("people").insert(people).select("id, parish, community, lat, lng, profile, full_name"));
const reached = rows.filter((r) => r.profile.need);

// Identity checks: everyone we reached has a verified phone; some went further.
const checks = [], attempts = [], wallets = [];
const verified = new Set<string>();
for (const r of reached) {
  checks.push({ person_id: r.id, kind: "phone" });
  const idKind = { nid: "national_id", dl: "drivers_licence", passport: "passport" }[r.profile.id as string];
  if (idKind && rnd() < 0.7) {
    checks.push({ person_id: r.id, kind: "liveness" }, { person_id: r.id, kind: idKind });
    verified.add(r.id);
    if (rnd() < 0.5) checks.push({ person_id: r.id, kind: one(["utility_bill", "bank_statement"]) });
  }
  attempts.push({ person_id: r.id, channel: "call", status: "completed",
    summary: `Reached ${r.full_name} in ${r.community}. Reported damage: ${r.profile.damage.join(", ")}. Wants: ${r.profile.need}.` });
  wallets.push(r.id);
}
for (const r of rows.filter((r) => !r.profile.need)) {
  const roll = rnd();
  if (roll < 0.15) attempts.push({ person_id: r.id, channel: "call", status: "no_answer" },
    { person_id: r.id, channel: "whatsapp", status: "sent", summary: "No answer. WhatsApp follow-up sent with the Front Door link." });
}
await must(s.from("kyc_checks").insert(checks));
await must(s.from("outreach_attempts").insert(attempts));
for (const id of wallets) { const { did, wallet } = newIdentity(); await must(s.from("people").update({ did, wallet_address: wallet }).eq("id", id)); }

// Community vouches. A few people nobody has on record get named again and again:
// they are the ones the registry missed, and the reason to ask "do you know anyone who needs help?".
const NEEDS = ["Lost the whole roof and is sleeping at the church.", "Her stall washed away, she has three children.",
  "Elderly, lives alone, the shop is flooded out.", "Fishing boat and engine gone.", "Lost all the goats and the pen.",
  "Cannot walk well, no light or water since the storm."];
const unseen = [], referrals: { from_person: string; to_person: string; described_need: string }[] = [];
const hardHit = reached.filter((r) => PARISHES[r.parish].impact >= 0.7);
for (let i = 0; i < 9; i++) {
  const voucher = one(hardHit);
  unseen.push({ kind: "individual", full_name: `${one(FIRST)} ${one(LAST)}`, parish: voucher.parish, community: voucher.community,
    lat: voucher.lat + (rnd() - 0.5) * 0.03, lng: voucher.lng + (rnd() - 0.5) * 0.03, source: "referral", synthetic: true, _near: voucher });
}
const added = await must(s.from("people").insert(unseen.map(({ _near, ...p }) => p)).select("id, parish"));
added.forEach((p, i) => {
  const neighbours = hardHit.filter((r) => r.parish === p.parish);
  const count = Math.min(neighbours.length, i < 3 ? 5 : 1 + Math.floor(rnd() * 3));
  for (const from of [...neighbours].sort(() => rnd() - 0.5).slice(0, count))
    referrals.push({ from_person: from.id, to_person: p.id, described_need: one(NEEDS) });
});
for (let i = 0; i < 40; i++) { // and ordinary neighbour-to-neighbour vouches between people on record
  const from = one(reached), to = one(rows.filter((r) => r.parish === from.parish && r.id !== from.id));
  if (to && !referrals.some((x) => x.from_person === from.id && x.to_person === to.id))
    referrals.push({ from_person: from.id, to_person: to.id, described_need: one(NEEDS) });
}
const baker = rows.find((r) => r.full_name === "Paulette Reid" && r.community === "Black River")!;
for (const from of reached.filter((r) => r.parish === "St. Elizabeth" && r.id !== baker.id && verified.has(r.id)).slice(0, 2))
  if (!referrals.some((x) => x.from_person === from.id && x.to_person === baker.id))
    referrals.push({ from_person: from.id, to_person: baker.id, described_need: "Her roof and the big oven gone. She cannot bake." });
await must(s.from("referrals").insert(referrals));

console.log(`Seeded ${rows.length + added.length} synthetic people, ${reached.length} reached, ${referrals.length} vouches.`);

import { db } from "./data.ts";
import type { Profile } from "./score.ts";

const SECTORS = ["food", "retail", "farming", "beauty", "trades", "creative", "transport", "other"];
const DAMAGE = ["building", "tools", "stock", "none"];
const pick = (v: unknown, allowed: string[]) => (allowed.includes(String(v)) ? String(v) : undefined);

// Turn loose answers (from a call, WhatsApp or the web form) into a clean profile.
export function cleanProfile(a: Record<string, unknown>): Profile {
  const damage = (Array.isArray(a.damage) ? a.damage : String(a.damage ?? "").split(","))
    .map((d) => String(d).trim().toLowerCase()).filter((d) => DAMAGE.includes(d));
  const team = Number(a.team);
  const out: Profile = {
    sector: pick(a.sector, SECTORS), need: pick(a.need, ["grant", "loan", "unsure"]),
    bank: pick(a.bank, ["bank", "cu", "mfi", "none"]), id: pick(a.id, ["nid", "passport", "dl", "none"]),
    damage: damage.length ? damage : undefined, team: team > 0 ? team : undefined,
  };
  return JSON.parse(JSON.stringify(out)); // drops the undefined keys
}

// Save what one person told us, and the neighbour they named, if any.
export async function recordSurvey(personId: string, attemptId: string | null, answers: Record<string, unknown>) {
  const s = db();
  const { data: person } = await s.from("people").select("*").eq("id", personId).single();
  if (!person) return;
  await s.from("people").update({ profile: { ...person.profile, ...cleanProfile(answers) } }).eq("id", personId);

  const name = String(answers.referral_name ?? "").trim();
  if (name.length < 3) return;
  // Match a neighbour we already know by name within the same parish, else add them to the map.
  // shortcut: exact name match only. Upgrade to fuzzy matching (pg_trgm) plus an officer review queue.
  const { data: known } = await s.from("people").select("id").eq("parish", person.parish)
    .ilike("full_name", name.replace(/[%_]/g, "")).neq("id", personId).limit(1);
  let toId = known?.[0]?.id;
  if (!toId) {
    const jitter = () => (Math.random() - 0.5) * 0.02; // about a kilometre from the person who named them
    const { data: added } = await s.from("people").insert({
      kind: "individual", full_name: name, parish: person.parish, source: "referral",
      community: String(answers.referral_where ?? "").trim() || person.community,
      lat: person.lat && person.lat + jitter(), lng: person.lng && person.lng + jitter(),
      synthetic: person.synthetic,
    }).select("id").single();
    toId = added?.id;
  }
  if (toId) await s.from("referrals").upsert(
    { from_person: personId, to_person: toId, attempt_id: attemptId, described_need: String(answers.referral_need ?? "").trim() || null },
    { onConflict: "from_person,to_person", ignoreDuplicates: true });
}

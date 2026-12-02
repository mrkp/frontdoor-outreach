import { createClient } from "@supabase/supabase-js";
import { idTier, needScore, reliefCeiling, type Profile } from "./score.ts";

// Server only: the secret key bypasses RLS. Never import this from a client component.
export const db = () =>
  createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });

export type Vouch = { id: string; name: string; verified: boolean; need: string | null };
export type Person = {
  id: string; kind: "individual" | "business"; full_name: string; business_name: string | null;
  phone: string | null; parish: string; community: string | null; lat: number | null; lng: number | null;
  source: "registry" | "referral" | "frontdoor"; did: string | null; wallet_address: string | null;
  profile: Profile; synthetic: boolean;
  checks: string[]; tier: number; need: ReturnType<typeof needScore>; ceiling: number; paid: number;
  vouchedBy: Vouch[]; vouchedFor: Vouch[]; lastAttempt: { channel: string; status: string } | null;
};

async function all<T>(q: PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data ?? [];
}

// Everyone, with tier, need score and vouches worked out. Fine for a few thousand rows.
// shortcut: scores are computed on read; move to a SQL view when the registry is country-sized.
export async function loadPeople(): Promise<Person[]> {
  const s = db();
  const [people, checks, refs, attempts, payouts] = await Promise.all([
    all<Person>(s.from("people").select("*").limit(5000)),
    all<{ person_id: string; kind: string }>(s.from("kyc_checks").select("person_id, kind").limit(20000)),
    all<{ from_person: string; to_person: string; described_need: string | null }>(
      s.from("referrals").select("from_person, to_person, described_need").limit(20000)),
    all<{ person_id: string; channel: string; status: string }>(
      s.from("outreach_attempts").select("person_id, channel, status").order("created_at").limit(20000)),
    all<{ person_id: string; amount_jmd: number }>(s.from("payouts").select("person_id, amount_jmd").limit(20000)),
  ]);

  const byId = new Map(people.map((p) => [p.id, p]));
  for (const p of people) Object.assign(p, { checks: [], vouchedBy: [], vouchedFor: [], lastAttempt: null, paid: 0 });
  for (const c of checks) byId.get(c.person_id)?.checks.push(c.kind);
  for (const a of attempts) { const p = byId.get(a.person_id); if (p) p.lastAttempt = a; }
  for (const x of payouts) { const p = byId.get(x.person_id); if (p) p.paid += x.amount_jmd; }

  // A voucher counts as verified when their own identity is verified (tier 2 or above).
  for (const r of refs) {
    const from = byId.get(r.from_person), to = byId.get(r.to_person);
    if (!from || !to) continue;
    const verified = idTier(from.checks) >= 2;
    to.vouchedBy.push({ id: from.id, name: from.full_name, verified, need: r.described_need });
    from.vouchedFor.push({ id: to.id, name: to.full_name, verified, need: r.described_need });
  }
  for (const p of people) {
    p.tier = idTier(p.checks, p.vouchedBy.filter((v) => v.verified).length);
    p.need = needScore(p.parish, p.profile, p.vouchedBy);
    p.ceiling = reliefCeiling(p.need.total, p.tier);
  }
  return people.sort((a, b) => b.need.total - a.need.total);
}

export const money = (n: number) => "J$" + n.toLocaleString("en-JM");

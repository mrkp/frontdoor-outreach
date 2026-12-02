import { PARISHES, WEIGHTS, VOUCH_POINTS, RELIEF_BANDS, RELIEF_SHARE_BY_TIER, COMMUNITY_VOUCHES_FOR_TIER_1, PROGRAMMES } from "./rules.ts";

export type Profile = { sector?: string; damage?: string[]; team?: number; need?: string; bank?: string; id?: string };

const GOV_ID = ["national_id", "passport", "drivers_licence"];

// Identity tier from the checks a person has passed. See ID_TIERS in rules.ts.
export function idTier(checks: string[], verifiedVouches = 0): number {
  const has = (k: string) => checks.includes(k);
  if (has("liveness") && GOV_ID.some(has)) return has("utility_bill") || has("bank_statement") ? 3 : 2;
  return has("phone") || verifiedVouches >= COMMUNITY_VOUCHES_FOR_TIER_1 ? 1 : 0;
}

// Need score 0 to 100, with the parts shown so an officer can see why.
export function needScore(parish: string, profile: Profile, vouches: { verified: boolean }[]) {
  const p = PARISHES[parish] ?? { impact: 0, hazard: 0, poverty: 0 };
  const damaged = (profile.damage ?? []).filter((d) => d !== "none").length;
  const parts = {
    impact: Math.round(p.impact * WEIGHTS.impact),
    hazard: Math.round(p.hazard * WEIGHTS.hazard),
    poverty: Math.round(p.poverty * WEIGHTS.poverty),
    damage: Math.min(WEIGHTS.damage, damaged * 10),
    community: Math.min(WEIGHTS.community,
      vouches.reduce((n, v) => n + (v.verified ? VOUCH_POINTS.verified : VOUCH_POINTS.unverified), 0)),
  };
  return { total: Object.values(parts).reduce((a, b) => a + b, 0), parts };
}

export function reliefCeiling(need: number, tier: number): number {
  const band = RELIEF_BANDS.find((b) => need >= b.minNeed);
  return band ? Math.round(band.amount * RELIEF_SHARE_BY_TIER[tier]) : 0;
}

// Same matching rules as the Recovery Front Door web app.
export function matchProgrammes(a: Profile) {
  const damage = a.damage ?? [];
  const damaged = damage.length > 0 && !damage.includes("none");
  return PROGRAMMES.filter(({ rules: r }) =>
    !(r.needsDamage && !damaged) &&
    !(r.damageAny && !r.damageAny.some((d) => damage.includes(d))) &&
    !(r.teamMax && (a.team ?? 0) > r.teamMax) &&
    !(r.need && !r.need.includes(a.need ?? "unsure")) &&
    !(r.sectors && !r.sectors.includes(a.sector ?? "")));
}

// RULES AS SETTINGS, NOT CODE. Another country swaps this file, nothing else.
// Every number here is a demo value until DBJ replaces it.

export const COUNTRY = {
  name: "Jamaica",
  currency: "J$",
  disaster: "Hurricane Melissa",
  bank: "Development Bank of Jamaica",
  center: [-77.55, 18.15] as [number, number],
  zoom: 8.3,
};

// Map layers, 0 to 1 per parish.
// ILLUSTRATIVE VALUES for the build-day demo. Replace with the real sources named below.
export const LAYERS = {
  impact: { label: "Hurricane Melissa impact", source: "Demo values. Replace with the ODPEM / PIOJ damage assessment." },
  hazard: { label: "Disaster-prone areas", source: "Demo values. Replace with ODPEM multi-hazard maps (flood, landslide, storm surge)." },
  poverty: { label: "Socio-economic need", source: "Demo values. Replace with the PIOJ / STATIN Survey of Living Conditions." },
} as const;
export type LayerId = keyof typeof LAYERS;

export const PARISHES: Record<string, Record<LayerId, number>> = {
  "Westmoreland": { impact: 1.0, hazard: 0.7, poverty: 0.6 },
  "St. Elizabeth": { impact: 1.0, hazard: 0.7, poverty: 0.7 },
  "Hanover": { impact: 0.8, hazard: 0.5, poverty: 0.5 },
  "St. James": { impact: 0.8, hazard: 0.6, poverty: 0.4 },
  "Trelawny": { impact: 0.7, hazard: 0.5, poverty: 0.6 },
  "Manchester": { impact: 0.6, hazard: 0.4, poverty: 0.5 },
  "St. Ann": { impact: 0.4, hazard: 0.5, poverty: 0.6 },
  "Clarendon": { impact: 0.4, hazard: 0.7, poverty: 0.6 },
  "St. Mary": { impact: 0.2, hazard: 0.7, poverty: 0.7 },
  "St. Catherine": { impact: 0.2, hazard: 0.7, poverty: 0.4 },
  "Portland": { impact: 0.15, hazard: 0.8, poverty: 0.7 },
  "St. Thomas": { impact: 0.1, hazard: 0.8, poverty: 0.8 },
  "St. Andrew": { impact: 0.1, hazard: 0.6, poverty: 0.3 },
  "Kingston": { impact: 0.1, hazard: 0.6, poverty: 0.5 },
};

// Need score: the most points each signal can add. They sum to 100.
export const WEIGHTS = {
  impact: 30, // lives where the hurricane hit
  hazard: 10, // lives where the next one will hit
  poverty: 15, // socio-economic need of the area
  damage: 20, // what they told us was damaged (10 per item)
  community: 25, // neighbours who vouched: 6 per verified voucher, 3 per unverified
};
export const VOUCH_POINTS = { verified: 6, unverified: 3 };

// Identity tiers. A person climbs by adding checks; nobody starts locked out.
export const ID_TIERS = [
  { tier: 0, name: "Not yet identified", how: "No checks yet" },
  { tier: 1, name: "Known to the community", how: "Phone verified, or two verified neighbours vouch" },
  { tier: 2, name: "Identity verified", how: "Liveness check plus a government ID" },
  { tier: 3, name: "Fully verified", how: "Plus proof of address or a bank statement" },
];
export const COMMUNITY_VOUCHES_FOR_TIER_1 = 2;

// Instant relief ceiling = need band amount x identity tier share.
export const RELIEF_BANDS = [
  { minNeed: 70, amount: 50000 },
  { minNeed: 50, amount: 25000 },
  { minNeed: 30, amount: 10000 },
];
export const RELIEF_SHARE_BY_TIER = [0, 0.25, 0.75, 1];

// Outreach only dials numbers on this list (OUTREACH_ALLOWED_NUMBERS, comma separated)
// until DBJ signs off on live calling. Seeded phone numbers are fictional (876-555-01xx).
export const allowedNumbers = () =>
  (process.env.OUTREACH_ALLOWED_NUMBERS ?? "").split(",").map((s) => s.trim()).filter(Boolean);

// What the caller, the WhatsApp agent and the web Front Door all collect.
// Same ids and values as the Recovery Front Door profile (frontdoor.profile.v1).
export const SURVEY = {
  sector: { type: "string", description: "What the business does. One of: food, retail, farming, beauty, trades, creative, transport, other. Empty if not a business owner." },
  damage: { type: "string", description: "What the hurricane damaged, comma separated. Any of: building, tools, stock. Use 'none' if nothing was damaged." },
  team: { type: "integer", description: "How many people work in the business including the owner. 0 if unknown." },
  need: { type: "string", description: "What would help most. One of: grant, loan, unsure." },
  bank: { type: "string", description: "Where they bank. One of: bank, cu (credit union), mfi (microfinance), none." },
  id: { type: "string", description: "Which ID they have. One of: nid, passport, dl, none." },
  consent: { type: "boolean", description: "True only if the person clearly agreed to answer questions and have the answers recorded." },
  referral_name: { type: "string", description: "Full name of a person they said needs help. Empty if none." },
  referral_where: { type: "string", description: "Community or district where that person lives or works. Empty if none." },
  referral_need: { type: "string", description: "In their words, what happened to that person and what they need. Empty if none." },
} as const;

// Programmes: taken from the Recovery Front Door settings, checked 2026-12-02.
type Rules = { needsDamage?: boolean; damageAny?: string[]; teamMax?: number; need?: string[]; sectors?: string[] };
export const PROGRAMMES: { id: string; name: string; kind: string; status: "open" | "check" | "closed"; how: string; rules: Rules }[] = [
  { id: "m5", name: "DBJ M5 Business Recovery Programme", kind: "loan", status: "open",
    how: "Apply through an approved lender (JN Bank and JMMB confirmed so far).",
    rules: { needsDamage: true, need: ["loan", "unsure"] } },
  { id: "dbj_guarantee", name: "DBJ loan guarantee", kind: "guarantee", status: "check",
    how: "Ask the lender whether the loan can use a DBJ guarantee (up to 80%).",
    rules: { need: ["loan", "unsure"] } },
  { id: "tools_of_trade", name: "MIIC Tools of Trade Grant", kind: "grant", status: "closed",
    how: "Round closed 2026-11-16. Watch for the next round.",
    rules: { needsDamage: true, damageAny: ["tools", "stock"], teamMax: 1, need: ["grant", "unsure"] } },
  { id: "fasst_biz", name: "MIIC FASST Biz Grant", kind: "grant", status: "closed",
    how: "Round closed 2026-11-16. Watch for the next round.",
    rules: { needsDamage: true, teamMax: 20, need: ["grant", "unsure"] } },
];

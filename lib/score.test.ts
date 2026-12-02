import test from "node:test";
import assert from "node:assert/strict";
import { idTier, needScore, reliefCeiling, matchProgrammes } from "./score.ts";
import { WEIGHTS } from "./rules.ts";

test("identity tiers climb with checks, and neighbours can open tier 1", () => {
  assert.equal(idTier([]), 0);
  assert.equal(idTier(["phone"]), 1);
  assert.equal(idTier([], 2), 1);
  assert.equal(idTier(["liveness"]), 0);
  assert.equal(idTier(["liveness", "passport"]), 2);
  assert.equal(idTier(["liveness", "national_id", "utility_bill"]), 3);
});

test("the St. Elizabeth baker with five verified vouches scores high", () => {
  const baker = needScore("St. Elizabeth", { damage: ["building", "tools"] },
    Array(5).fill({ verified: true }));
  assert.deepEqual(baker.parts, { impact: 30, hazard: 7, poverty: 11, damage: 20, community: 25 });
  assert.equal(baker.total, 93);
});

test("need score never passes 100 and unknown parishes do not crash", () => {
  const max = needScore("Westmoreland", { damage: ["building", "tools", "stock"] }, Array(20).fill({ verified: true }));
  assert.ok(max.total <= 100);
  assert.equal(Object.values(WEIGHTS).reduce((a, b) => a + b, 0), 100);
  assert.equal(needScore("Nowhere", {}, []).total, 0);
});

test("relief ceiling needs both need and identity", () => {
  assert.equal(reliefCeiling(93, 0), 0);
  assert.equal(reliefCeiling(93, 1), 12500);
  assert.equal(reliefCeiling(93, 3), 50000);
  assert.equal(reliefCeiling(55, 2), 18750);
  assert.equal(reliefCeiling(20, 3), 0);
});

test("the baker matches the same programmes as the web Front Door", () => {
  const ids = matchProgrammes({ sector: "food", damage: ["building", "tools"], team: 1, need: "unsure" }).map((p) => p.id);
  assert.deepEqual(ids, ["m5", "dbj_guarantee", "tools_of_trade", "fasst_biz"]);
  assert.deepEqual(matchProgrammes({ damage: ["none"], need: "grant" }).map((p) => p.id), []);
});

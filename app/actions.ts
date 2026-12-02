"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db, loadPeople } from "@/lib/data";
import { newIdentity } from "@/lib/did";
import { startCall, sendWhatsApp, followUpText } from "@/lib/outreach";

const back = (id: string, msg: string): never => redirect(`/people/${id}?msg=${encodeURIComponent(msg)}`);

async function person(id: string) {
  const { data } = await db().from("people").select("id, full_name, phone, parish, community, did").eq("id", id).single();
  if (!data) throw new Error("No such person");
  const { count } = await db().from("referrals").select("id", { count: "exact", head: true }).eq("to_person", id);
  return { ...data, vouches: count ?? 0 };
}

export async function frontDoorLink(id: string) {
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}/frontdoor.html?p=${id}`;
}

export async function call(id: string) {
  const p = await person(id);
  const r = await startCall(p);
  await db().from("outreach_attempts").insert({
    person_id: id, channel: "call", status: r.ok ? "in_progress" : "failed",
    conversation_id: r.conversationId ?? null, summary: r.ok ? null : r.message,
  });
  back(id, r.message);
}

export async function whatsapp(id: string) {
  const p = await person(id);
  const r = await sendWhatsApp(p, followUpText(p, await frontDoorLink(id)));
  await db().from("outreach_attempts").insert({
    person_id: id, channel: "whatsapp", status: r.ok ? "sent" : "failed",
    conversation_id: r.conversationId ?? null, summary: r.ok ? "Follow-up sent with the Front Door link." : r.message,
  });
  back(id, r.message);
}

export async function issueId(id: string) {
  const p = await person(id);
  if (p.did) back(id, "This person already has an ID.");
  const { did, wallet } = newIdentity();
  await db().from("people").update({ did, wallet_address: wallet }).eq("id", id);
  back(id, "ID and payment address created.");
}

// Simulated: writes a ledger row, moves no money. The ceiling is worked out here, never taken from the page.
export async function sendRelief(id: string, rail: "stablecoin" | "bank") {
  const p = (await loadPeople()).find((x) => x.id === id);
  if (!p) throw new Error("No such person");
  const amount = p.ceiling - p.paid;
  if (amount <= 0) back(id, "Nothing more can be sent until need or identity changes.");
  if (rail === "stablecoin" && !p.wallet_address) back(id, "Create an ID first so there is an address to pay.");
  await db().from("payouts").insert({ person_id: id, amount_jmd: amount, rail });
  back(id, `Simulated relief of J$${amount.toLocaleString("en-JM")} recorded. No money moved.`);
}

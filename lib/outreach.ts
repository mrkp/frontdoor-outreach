import { createHmac, timingSafeEqual } from "node:crypto";
import { allowedNumbers } from "./rules.ts";

export type Target = { id: string; full_name: string; phone: string | null; parish: string; community: string | null; vouches?: number };
type Result = { ok: boolean; message: string; conversationId?: string };

const XI = "https://api.elevenlabs.io/v1/convai";

// The number we will really contact. Only numbers on the allow-list are ever dialled or messaged;
// any other record reaches the first allow-listed phone (the presenter's) instead.
export function dialNumber(phone: string | null): string | null {
  const allowed = allowedNumbers();
  return phone && allowed.includes(phone) ? phone : allowed[0] ?? null;
}

async function elevenlabs(path: string, body: unknown): Promise<Result & { data?: Record<string, unknown> }> {
  if (!process.env.ELEVENLABS_API_KEY || !process.env.ELEVENLABS_AGENT_ID)
    return { ok: false, message: "ElevenLabs is not set up yet. Add ELEVENLABS_API_KEY and ELEVENLABS_AGENT_ID." };
  const res = await fetch(XI + path, {
    method: "POST",
    headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.success === false)
    return { ok: false, message: `ElevenLabs refused (${res.status}): ${JSON.stringify(data).slice(0, 200)}` };
  return { ok: true, message: "ok", data };
}

// Everything the agent's script refers to. The widget on the profile page passes the same set.
export const agentVariables = (p: Target) => ({
  person_id: p.id, person_name: p.full_name, parish: p.parish, community: p.community ?? p.parish, vouch_count: p.vouches ?? 0,
});

export async function startCall(p: Target): Promise<Result> {
  const to = dialNumber(p.phone);
  if (!to) return { ok: false, message: "No number on the allow-list. Set OUTREACH_ALLOWED_NUMBERS." };
  if (process.env.ELEVENLABS_AGENT_ID && !process.env.ELEVENLABS_PHONE_NUMBER_ID)
    return { ok: false, message: "No phone number is connected in ElevenLabs yet. Use the voice button at the bottom right to talk in the browser." };
  const r = await elevenlabs("/twilio/outbound-call", {
    agent_id: process.env.ELEVENLABS_AGENT_ID,
    agent_phone_number_id: process.env.ELEVENLABS_PHONE_NUMBER_ID,
    to_number: to,
    conversation_initiation_client_data: { dynamic_variables: agentVariables(p) },
  });
  return r.ok ? { ok: true, message: `Calling ${to}`, conversationId: r.data?.conversation_id as string } : r;
}

// WhatsApp through the Twilio sender. WhatsApp only delivers free text to someone who has messaged
// the number in the last 24 hours; anything else needs a template approved by Meta.
export async function sendWhatsApp(p: Target, text: string): Promise<Result> {
  const to = dialNumber(p.phone);
  if (!to) return { ok: false, message: "No number on the allow-list. Set OUTREACH_ALLOWED_NUMBERS." };
  const { TWILIO_ACCOUNT_SID: account, TWILIO_API_KEY_SID: key, TWILIO_API_KEY_SECRET: secret, TWILIO_WHATSAPP_FROM: from } = process.env;
  if (!account || !key || !secret || !from) return { ok: false, message: "WhatsApp is not connected yet. Add the TWILIO_ settings." };
  const authorization = "Basic " + Buffer.from(`${key}:${secret}`).toString("base64");
  const messages = `https://api.twilio.com/2010-04-01/Accounts/${account}/Messages`;
  const res = await fetch(messages + ".json", {
    method: "POST",
    headers: { authorization, "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ From: `whatsapp:${from}`, To: `whatsapp:${to}`, Body: text }),
  });
  const sent = await res.json().catch(() => ({}));
  if (!res.ok) return { ok: false, message: `Twilio refused (${res.status}): ${String(sent.message).slice(0, 160)}` };
  // WhatsApp turns a message down a moment after Twilio accepts it, so look once more before saying it went.
  await new Promise((r) => setTimeout(r, 3000));
  const now = await fetch(`${messages}/${sent.sid}.json`, { headers: { authorization } }).then((r) => r.json()).catch(() => ({}));
  if (now.status === "failed" || now.status === "undelivered")
    return { ok: false, message: now.error_code === 63016
      ? "WhatsApp refused it: the person must message this number first (24-hour rule), or we need an approved template."
      : `WhatsApp message failed (Twilio error ${now.error_code}).` };
  return { ok: true, message: `WhatsApp sent to ${to}` };
}

export const followUpText = (p: Target, link: string) =>
  `Hi ${p.full_name}, this is Paulette, the automated recovery outreach assistant for the Development Bank of Jamaica. ` +
  `We tried to call you about Hurricane Melissa recovery support. You can answer our questions in two minutes here: ${link} ` +
  `We will never ask you for a PIN, a password or money.`;

export const offerText = (p: Target, amount: string, link: string) =>
  `Hi ${p.full_name}, this is Paulette, the automated assistant from the Development Bank of Jamaica recovery outreach. Thank you for speaking with me. ` +
  `Based on your answers, you qualify for up to ${amount} in recovery relief. ` +
  `Complete your profile to receive it on a virtual card here: ${link} or meet our outreach team in your community and we will set it up with you. ` +
  `We will never ask you for a PIN, a password or money.`;

// ElevenLabs signs webhooks as "t=<unix>,v0=<hex hmac-sha256 of `${t}.${rawBody}`>".
export function verifyWebhook(rawBody: string, header: string | null, secret: string, now = Date.now()): boolean {
  const parts = Object.fromEntries((header ?? "").split(",").map((kv) => kv.split("=") as [string, string]));
  if (!parts.t || !parts.v0 || Math.abs(now / 1000 - Number(parts.t)) > 1800) return false;
  const want = Buffer.from(createHmac("sha256", secret).update(`${parts.t}.${rawBody}`).digest("hex"));
  const got = Buffer.from(parts.v0);
  return want.length === got.length && timingSafeEqual(want, got);
}

export const sign = (rawBody: string, secret: string, t = Math.floor(Date.now() / 1000)) =>
  `t=${t},v0=${createHmac("sha256", secret).update(`${t}.${rawBody}`).digest("hex")}`;

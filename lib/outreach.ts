import { createHmac, timingSafeEqual } from "node:crypto";
import { allowedNumbers } from "./rules.ts";

type Target = { id: string; full_name: string; phone: string | null; parish: string; community: string | null };
type Result = { ok: boolean; message: string; conversationId?: string };

const XI = "https://api.elevenlabs.io/v1/convai";

// The number we will really dial. Only numbers on the allow-list are ever contacted;
// any other record rings the first allow-listed phone (the presenter's) instead.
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

const variables = (p: Target) => ({
  dynamic_variables: { person_id: p.id, person_name: p.full_name, parish: p.parish, community: p.community ?? p.parish },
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
    conversation_initiation_client_data: variables(p),
  });
  return r.ok ? { ok: true, message: `Calling ${to}`, conversationId: r.data?.conversation_id as string } : r;
}

// Business-initiated WhatsApp needs a Meta-approved template. See README for the template text.
export async function sendWhatsApp(p: Target, frontDoorUrl: string): Promise<Result> {
  const to = dialNumber(p.phone);
  if (!to) return { ok: false, message: "No number on the allow-list. Set OUTREACH_ALLOWED_NUMBERS." };
  if (!process.env.ELEVENLABS_WHATSAPP_NUMBER_ID)
    return { ok: false, message: "WhatsApp is not connected yet. Add ELEVENLABS_WHATSAPP_NUMBER_ID." };
  const text = (name: string, value: string) => ({ type: "text", parameter_name: name, text: value });
  const r = await elevenlabs("/whatsapp/outbound-message", {
    whatsapp_phone_number_id: process.env.ELEVENLABS_WHATSAPP_NUMBER_ID,
    whatsapp_user_id: to.replace(/\D/g, ""),
    template_name: process.env.WHATSAPP_TEMPLATE ?? "recovery_outreach",
    template_language_code: "en",
    template_params: [{ type: "body", parameters: [text("name", p.full_name), text("link", frontDoorUrl)] }],
    agent_id: process.env.ELEVENLABS_AGENT_ID,
    conversation_initiation_client_data: variables(p),
  });
  return r.ok ? { ok: true, message: `WhatsApp sent to ${to}`, conversationId: r.data?.conversation_id as string } : r;
}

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

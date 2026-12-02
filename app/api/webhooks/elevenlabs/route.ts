import { db, loadPeople, money } from "@/lib/data";
import { recordSurvey } from "@/lib/intake";
import { sendWhatsApp, followUpText, offerText, verifyWebhook } from "@/lib/outreach";

// ElevenLabs calls this when a call or WhatsApp conversation ends, or when a call was not answered.
export async function POST(req: Request) {
  const raw = await req.text();
  const secret = process.env.ELEVENLABS_WEBHOOK_SECRET;
  if (!secret || !verifyWebhook(raw, req.headers.get("elevenlabs-signature"), secret))
    return new Response("bad signature", { status: 401 });

  const { type, data } = JSON.parse(raw);
  const s = db();
  // We know who it is from the id we sent with the call, or, on a call-back, from their number.
  // shortcut: first record with that number. Seeded numbers repeat; real ones need one owner each.
  const caller = data?.metadata?.phone_call?.external_number;
  const personId = data?.conversation_initiation_client_data?.dynamic_variables?.person_id
    ?? (caller ? (await s.from("people").select("id").eq("phone", caller).limit(1).maybeSingle()).data?.id : undefined);
  const { data: found } = await s.from("outreach_attempts").select("id, person_id").eq("conversation_id", data?.conversation_id ?? "").maybeSingle();
  let attempt = found;
  const link = `${new URL(req.url).origin}/frontdoor.html?p=`;
  if (!attempt && personId) { // a call-back or WhatsApp reply we did not start ourselves
    const { data: person } = await s.from("people").select("id").eq("id", personId).maybeSingle();
    if (!person) return new Response("unknown person", { status: 200 });
    const channel = data?.metadata?.whatsapp ? "whatsapp" : "call"; // phone or in-browser voice
    const { data: made } = await s.from("outreach_attempts")
      .insert({ person_id: personId, channel, status: "in_progress", conversation_id: data.conversation_id }).select("id, person_id").single();
    attempt = made;
  }
  if (!attempt) return new Response("no matching person", { status: 200 });

  if (type === "call_initiation_failure") {
    await s.from("outreach_attempts").update({ status: "no_answer", summary: `No answer (${data.failure_reason}).` }).eq("id", attempt.id);
    // They did not pick up, so follow up on WhatsApp with a link to answer in their own time.
    const { data: p } = await s.from("people").select("id, full_name, phone, parish, community").eq("id", attempt.person_id).single();
    if (p) {
      const r = await sendWhatsApp(p, followUpText(p, link + p.id));
      await s.from("outreach_attempts").insert({ person_id: p.id, channel: "whatsapp", status: r.ok ? "sent" : "failed",
        conversation_id: r.conversationId ?? null, summary: r.ok ? "No answer. WhatsApp follow-up sent with the Front Door link." : r.message });
    }
  }

  if (type === "post_call_transcription") {
    const results = data.analysis?.data_collection_results ?? {};
    const answers = Object.fromEntries(Object.entries(results).map(([k, v]) => [k, (v as { value: unknown }).value]));
    // No agreement to talk means nobody was really reached: voicemail, a hang-up, or a refusal.
    const agreed = answers.consent === true || answers.consent === "true";
    await s.from("outreach_attempts").update({
      status: agreed ? "completed" : "no_answer", summary: data.analysis?.transcript_summary ?? null,
      transcript: (data.transcript ?? []).map((t: { role: string; message: string }) => ({ role: t.role, message: t.message })),
    }).eq("id", attempt.id);
    // Only keep answers the person agreed to give. Reaching them on their phone counts as a phone check;
    // a conversation in the browser does not.
    if (agreed) {
      if (data.metadata?.phone_call) await s.from("kyc_checks")
        .upsert({ person_id: attempt.person_id, kind: "phone", provider_ref: data.conversation_id }, { ignoreDuplicates: true });
      await recordSurvey(attempt.person_id, attempt.id, answers);
      // With their answers in, work out what they qualify for and tell them on WhatsApp straight away.
      const p = (await loadPeople()).find((x) => x.id === attempt.person_id);
      if (p && p.ceiling > p.paid) {
        const r = await sendWhatsApp(p, offerText(p, money(p.ceiling - p.paid), link + p.id));
        await s.from("outreach_attempts").insert({ person_id: p.id, channel: "whatsapp", status: r.ok ? "sent" : "failed",
          summary: r.ok ? `Told them they qualify for up to ${money(p.ceiling - p.paid)}, with the link to complete their profile.` : r.message });
      }
    } else if (data.metadata?.phone_call) {
      // Voicemail or no real conversation on a phone call: follow up on WhatsApp so they can answer in their own time.
      const { data: p } = await s.from("people").select("id, full_name, phone, parish, community").eq("id", attempt.person_id).single();
      if (p) {
        const r = await sendWhatsApp(p, followUpText(p, link + p.id));
        await s.from("outreach_attempts").insert({ person_id: p.id, channel: "whatsapp", status: r.ok ? "sent" : "failed",
          summary: r.ok ? "No answer. WhatsApp follow-up sent with the Front Door link." : r.message });
      }
    }
  }
  return new Response("ok");
}

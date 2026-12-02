import { db } from "@/lib/data";
import { recordSurvey } from "@/lib/intake";

// The web Front Door posts a person's answers here when they arrived from a WhatsApp link (?p=<id>).
// shortcut: the id in the link is the only proof of who is answering. Upgrade to a signed, expiring link.
export async function POST(req: Request) {
  const { p, answers } = await req.json().catch(() => ({}));
  if (!/^[0-9a-f-]{36}$/i.test(p ?? "") || typeof answers !== "object" || !answers)
    return Response.json({ ok: false }, { status: 400 });
  const s = db();
  const { data: person } = await s.from("people").select("id").eq("id", p).maybeSingle();
  if (!person) return Response.json({ ok: false }, { status: 404 });
  const { data: attempt } = await s.from("outreach_attempts")
    .insert({ person_id: p, channel: "web", status: "completed", summary: answers.referral_name ? "Named a neighbour on the web Front Door." : "Answered the questions on the web Front Door." })
    .select("id").single();
  await recordSurvey(p, attempt?.id ?? null, answers); // cleanProfile keeps only known fields and values
  return Response.json({ ok: true });
}

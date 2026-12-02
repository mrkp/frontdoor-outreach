// Plays back a finished call without phoning anyone: posts a signed, ElevenLabs-shaped
// webhook to the app. A stage fallback if the live call fails, and the end-to-end check.
// Run: pnpm simulate [person-id] [base-url]
import { db } from "../lib/data.ts";
import { sign } from "../lib/outreach.ts";

const [, , idArg, base = "http://localhost:3000"] = process.argv;
const s = db();
const { data: person } = idArg
  ? await s.from("people").select("*").eq("id", idArg).single()
  : await s.from("people").select("*").eq("business_name", "Hilda's Bakery").limit(1).single();
if (!person) throw new Error("No such person. Run pnpm seed first.");

const value = (v: unknown) => ({ value: v });
const body = JSON.stringify({
  type: "post_call_transcription",
  event_timestamp: Math.floor(Date.now() / 1000),
  data: {
    conversation_id: `sim_${Date.now()}`,
    status: "done",
    conversation_initiation_client_data: { dynamic_variables: { person_id: person.id } },
    metadata: { phone_call: { direction: "outbound", type: "twilio" } },
    transcript: [
      { role: "agent", message: `Good day, may I speak with ${person.full_name}? This is an automated assistant calling on behalf of the Development Bank of Jamaica recovery outreach.` },
      { role: "user", message: "Yes, this is me. Go ahead." },
      { role: "agent", message: "Did the hurricane affect your business? What was damaged?" },
      { role: "user", message: "The whole roof gone, and mi biggest oven mash up. Me and mi two workers can't bake since." },
      { role: "agent", message: "I am sorry to hear that. What would help most right now?" },
      { role: "user", message: "Mi nuh sure. Mi just want to bake again. Mi have the credit union, but no ID right now." },
      { role: "agent", message: "Do you know anyone near you who needs help and may not be on any list?" },
      { role: "user", message: "Miss Icilda Rowe down by the seaside in Treasure Beach. She old, she live alone, and her shop wash weh." },
    ],
    analysis: {
      call_successful: "success",
      transcript_summary: "Baker with two workers lost her roof and biggest oven and cannot work. Unsure whether a grant or loan fits. Banks with a credit union, no ID in hand. Named a neighbour, Icilda Rowe, an elderly shopkeeper living alone whose shop was washed away.",
      data_collection_results: {
        consent: value(true), sector: value("food"), damage: value("building, tools"), team: value(3), need: value("unsure"),
        bank: value("cu"), id: value("none"), referral_name: value("Icilda Rowe"), referral_where: value("Seaside, Treasure Beach"),
        referral_need: value("Elderly, lives alone, her shop washed away."),
      },
    },
  },
});

const res = await fetch(`${base}/api/webhooks/elevenlabs`, {
  method: "POST",
  headers: { "content-type": "application/json", "elevenlabs-signature": sign(body, process.env.ELEVENLABS_WEBHOOK_SECRET!) },
  body,
});
console.log(res.status, await res.text(), `\n${base}/people/${person.id}`);

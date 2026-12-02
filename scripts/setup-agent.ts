// Creates the ElevenLabs outreach agent from lib/agent-script.ts, or updates it when ELEVENLABS_AGENT_ID is set. Run: pnpm agent
// Needs ELEVENLABS_API_KEY and ELEVENLABS_VOICE_ID (pick a Jamaican voice in the ElevenLabs voice library).
import { FIRST_MESSAGE, PROMPT, DATA_COLLECTION } from "../lib/agent-script.ts";

const { ELEVENLABS_API_KEY: key, ELEVENLABS_VOICE_ID: voice, ELEVENLABS_AGENT_ID: existing } = process.env;
if (!key || !voice) throw new Error("Set ELEVENLABS_API_KEY and ELEVENLABS_VOICE_ID in .env.local first.");

const res = await fetch(`https://api.elevenlabs.io/v1/convai/agents/${existing ?? "create"}`, {
  method: existing ? "PATCH" : "POST",
  headers: { "xi-api-key": key, "content-type": "application/json" },
  body: JSON.stringify({
    name: "Front Door Outreach",
    conversation_config: {
      agent: { first_message: FIRST_MESSAGE, language: "en", prompt: { prompt: PROMPT, llm: "claude-haiku-5-5" } },
      tts: { voice_id: voice },
    },
    platform_settings: { data_collection: DATA_COLLECTION },
  }),
});
const body = await res.json();
if (!res.ok) throw new Error(`ElevenLabs refused (${res.status}): ${JSON.stringify(body)}`);
console.log(existing ? `Agent ${existing} updated.` : `Agent created. Add this to .env.local and Vercel:\nELEVENLABS_AGENT_ID=${body.agent_id}`);

# Front Door Outreach

**The door that comes to her.** Proactive recovery outreach for development finance, built for St. Elizabeth, designed for the Caribbean.

Claude Community Caribbean x Tech Beach Retreat x Development Bank of Jamaica (DBJ) build day, December 2, 2026.

> Prototype. Every person in the demo is synthetic. This is not a DBJ system and it moves no money.

## The problem

The baker in St. Elizabeth has never heard of the programme built for her. A financing finder helps once she finds it. Most people never look, and the ones who need help most are on no list at all.

## One door: the outreach officer

One workflow, one user, one outcome. A DBJ outreach officer opens a map, sees who to call first, and the bank reaches the baker before she has to find the bank.

1. **See it.** A map of people and businesses over three area layers: hurricane impact, disaster-prone areas, and socio-economic need.
2. **Call them.** A voice agent with a Jamaican voice phones each person, says plainly that it is an automated assistant calling for DBJ, asks permission, and asks six short questions.
3. **No answer? WhatsApp.** They get a message with a link to answer the same questions on the web Front Door, in their own time.
4. **"Do you know anyone who needs help?"** Every call ends with this. People on no list appear on the map because neighbours named them. Five neighbours naming the same person is a strong signal, and a community guarantee.
5. **Know who they are.** Each person gets an ID (a decentralised identifier) and climbs identity tiers: phone, face liveness, government ID, proof of address. No ID is not a dead end: two verified neighbours open the first tier.
6. **Help now.** A need score and an identity tier set an instant relief ceiling, and matching DBJ programmes are listed for the follow-up.

## Two-minute demo

1. Open the map and switch between the three layers. The ringed dots are people found only through neighbours.
2. Open **Hilda's Bakery** (Treasure Beach) from the call list: on record, not yet reached, already named by two neighbours.
3. Press **Start a call** at the bottom right of her profile and talk to the assistant in the browser. It is the same agent and questions as the phone call. With a phone number connected in ElevenLabs, **Call now** rings the presenter's phone instead. With neither, `pnpm simulate` plays back the same conversation.
4. Her profile fills in: the damage, the programmes to walk her into, her relief ceiling, and the neighbour she named. It reloads by itself during a phone call. After a browser or simulated call, reload the page.
5. Press **Send relief**. It records a simulated payment. No money moves.

## How it answers the brief

| Deck breakpoint | What this does |
|---|---|
| 1. Discover: "the right one is easy to miss" | The bank calls first. Nobody has to find anything. |
| 2. Apply: "the same story retold on paper" | One profile (`frontdoor.profile.v1`) filled by voice, WhatsApp or web. |
| 4. Decide: "no collateral, no credit history" | Community vouches and identity tiers stand in until records exist. |
| 6. Measure: "dollars out, not businesses" | The map shows who was reached, who was missed, and who got help. |

| Design rule | How we meet it |
|---|---|
| Rules as settings, not code | Layers, weights, tiers, relief amounts, programmes and the call script live in `lib/rules.ts` and `lib/agent-script.ts`. |
| Phone-first, weak signal | The person needs only a phone call. The map draws from one 50 KB file, with no map tiles. |
| Open data formats | Same profile shape as the Recovery Front Door financing finder. |
| Many languages | The agent understands Patois. The script is one file to translate. |
| Open source | MIT. |

## Run it

```bash
pnpm install
supabase start          # local database (needs Docker)
cp .env.example .env.local   # fill SUPABASE_URL and SUPABASE_SECRET_KEY from `supabase status`
pnpm seed               # synthetic people, vouches and call history
pnpm dev                # http://localhost:3000
pnpm simulate           # plays back a finished call with no phone: the St. Elizabeth baker
pnpm test
```

To place real calls: set the ElevenLabs keys in `.env.local`, run `pnpm agent` to create the agent, connect a phone number to it in ElevenLabs, and point the ElevenLabs post-call webhook at `/api/webhooks/elevenlabs`. WhatsApp goes out through a Twilio WhatsApp sender (the `TWILIO_` settings). After every completed call the person gets a message saying what they qualify for and where to complete their profile; an unanswered call gets a follow-up with the link to answer online. WhatsApp only delivers free text to someone who has messaged the number in the last 24 hours. Messaging anyone else first needs a template approved by Meta.

## Stack

- **Next.js on Vercel**: the console, the webhook, and the public web Front Door (`public/frontdoor.html`).
- **Supabase (Postgres)**: people, identity checks, outreach attempts, vouches, payouts. Row level security on, server-side access only.
- **ElevenLabs Agents**: the voice agent, on the phone or in the browser. It returns structured answers, so no separate transcript parsing.
- **Twilio**: the phone line and the WhatsApp sender.
- **MapLibre**: the map, with open parish boundaries from geoBoundaries.
- Next: **Sumsub** for liveness and documents, a custodial wallet provider for stablecoin relief, and bank transfer for everyone else.

## Safety rules built in

- **Only allow-listed numbers are ever contacted.** Seeded phone numbers are fictional (876-555-01xx). Any call from the demo rings the presenter's phone.
- The agent says it is automated, asks permission, never asks for a PIN, password or payment, and tells doubters to call DBJ's public number.
- Answers are saved only when the person agreed.
- Relief is simulated: a ledger row, no money. Demo payment addresses have no key and cannot receive funds.
- The console is behind a password. Webhooks are signature-checked.

## What is real and what is not

- **Synthetic:** every person, business, phone number, call and vouch in the seed.
- **Demo values:** the three map layers and the relief amounts. `lib/rules.ts` names the source that should replace each one.
- **Real:** 600 meeting places (churches, markets, community centres, town halls) from OpenStreetMap, 37 of them with a public phone number, © OpenStreetMap contributors (ODbL). Also parish boundaries, and the programme list, taken from the Recovery Front Door settings (checked December 2, 2026).
- **Needs DBJ:** permission to call in its name, a lawful source for contact details under the Data Protection Act (lender, credit union and agency lists shared by agreement; public business records alone do not carry phone numbers), and the real layer data.

## Credits

Builds on Recovery Front Door (the financing finder, MIT), included here as `public/frontdoor.html` so both doors fill one profile.

## License

MIT

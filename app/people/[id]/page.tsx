import Link from "next/link";
import Script from "next/script";
import { createElement } from "react";
import { notFound } from "next/navigation";
import { db, loadPeople, money, type Vouch } from "@/lib/data";
import { matchProgrammes } from "@/lib/score";
import { ID_TIERS, WEIGHTS } from "@/lib/rules";
import { dialNumber } from "@/lib/outreach";
import { call, whatsapp, issueId, sendRelief } from "@/app/actions";

export const dynamic = "force-dynamic";

const PART = { impact: "Hurricane impact in the area", hazard: "Disaster-prone area", poverty: "Socio-economic need",
  damage: "Damage they reported", community: "Neighbours who vouched" } as const;
const CHECKS = { phone: "Phone", liveness: "Face liveness check", national_id: "National ID", passport: "Passport",
  drivers_licence: "Driver's licence", utility_bill: "Utility bill", bank_statement: "Bank statement" } as const;
const SAID: Record<string, string> = { food: "Food or baking", retail: "Shop or retail", farming: "Farming or fishing", beauty: "Beauty or barbering",
  trades: "Trades or repairs", creative: "Creative", transport: "Transport", other: "Other", building: "roof or building", tools: "tools or equipment",
  stock: "stock or supplies", none: "none", grant: "A grant", loan: "A loan", unsure: "Not sure", bank: "A bank", cu: "A credit union",
  mfi: "A microfinance lender", nid: "National ID", dl: "Driver's licence", passport: "Passport" };

export default async function PersonPage({ params, searchParams }: PageProps<"/people/[id]">) {
  const { id } = await params;
  const { msg } = await searchParams;
  const p = (await loadPeople()).find((x) => x.id === id);
  if (!p) notFound();
  const { data: attempts } = await db().from("outreach_attempts").select("*").eq("person_id", id).order("created_at", { ascending: false });
  const programmes = matchProgrammes(p.profile).filter((x) => x.status !== "closed");
  const dial = dialNumber(p.phone);
  const owed = p.ceiling - p.paid;
  // While a call is under way, reload every few seconds so the answers appear on their own.
  const live = attempts?.some((a) => a.status === "in_progress" && Date.now() - +new Date(a.created_at) < 10 * 60_000);

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 p-5">
      {live && <meta httpEquiv="refresh" content="4" />}
      <Link href="/" className="text-sm font-semibold underline">← Map</Link>
      {msg && <p role="status" className="mt-3 rounded-lg border border-amber bg-amber/15 px-3 py-2 text-sm font-medium">{msg}</p>}

      <div className="mt-3 flex flex-wrap items-start gap-4">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold tracking-tight">{p.business_name ?? p.full_name}</h1>
          <p className="text-sm text-ink/70">
            {p.business_name && `${p.full_name} · `}{p.community}, {p.parish}{p.phone && ` · ${p.phone}`}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <span className="chip">{p.kind}</span>
            <span className={`chip ${p.source === "referral" ? "!border-hot !text-hot" : ""}`}>
              {p.source === "registry" ? "From public records" : p.source === "referral" ? "Found only through neighbours" : "Came through the web Front Door"}
            </span>
            {p.synthetic && <span className="chip">Synthetic record</span>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <form action={call.bind(null, id)}><button className="btn">Call now</button></form>
          <form action={whatsapp.bind(null, id)}><button className="btn-quiet">Send WhatsApp</button></form>
        </div>
      </div>
      <p className="mt-1 text-right text-xs text-ink/55">
        {dial ? (dial === p.phone ? `Will dial ${dial}.` : `Demo mode: rings ${dial}, never the number on the record.`) : "No phone line yet: use the voice button at the bottom right to talk in the browser, then reload."}
      </p>

      <div className="mt-4 grid gap-4 md:grid-cols-3">
        <section className="card">
          <div className="label">Need score</div>
          <div className="text-4xl font-bold tabular-nums">{p.need.total}<span className="text-base font-medium text-ink/50"> / 100</span></div>
          <ul className="mt-3 space-y-2">
            {(Object.keys(PART) as (keyof typeof PART)[]).map((k) => (
              <li key={k}>
                <div className="flex justify-between text-xs"><span>{PART[k]}</span><span className="tabular-nums">{p.need.parts[k]} / {WEIGHTS[k]}</span></div>
                <div className="mt-0.5 h-1.5 rounded-full bg-paper">
                  <div className="h-1.5 rounded-full bg-hot" style={{ width: `${(p.need.parts[k] / WEIGHTS[k]) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="card">
          <div className="label">Identity</div>
          <div className="text-xl font-bold">Tier {p.tier} · {ID_TIERS[p.tier].name}</div>
          <ul className="mt-3 space-y-1 text-sm">
            {(Object.keys(CHECKS) as (keyof typeof CHECKS)[]).map((k) => (
              <li key={k} className={p.checks.includes(k) ? "font-medium" : "text-ink/45"}>
                <span aria-hidden className={p.checks.includes(k) ? "text-ok" : ""}>{p.checks.includes(k) ? "✓" : "○"}</span> {CHECKS[k]}
                <span className="sr-only">{p.checks.includes(k) ? " verified" : " not yet"}</span>
              </li>
            ))}
          </ul>
          {p.tier < 3 && <p className="mt-3 text-xs text-ink/60">To reach the next tier: {ID_TIERS[p.tier + 1].how}.</p>}
        </section>

        <section className="card">
          <div className="label">Instant relief ceiling</div>
          <div className="text-4xl font-bold tabular-nums text-ok">{money(p.ceiling)}</div>
          <p className="mt-1 text-xs text-ink/60">Set by need and identity tier. Already sent: {money(p.paid)}.</p>
          {p.did ? (
            <dl className="mt-3 space-y-1 text-xs">
              <dt className="label">Decentralised ID</dt><dd className="break-all font-mono">{p.did}</dd>
              <dt className="label mt-2">Payment address (demo)</dt><dd className="break-all font-mono">{p.wallet_address}</dd>
            </dl>
          ) : (
            <form action={issueId.bind(null, id)} className="mt-3"><button className="btn-quiet">Create ID and payment address</button></form>
          )}
          {owed > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              <form action={sendRelief.bind(null, id, "stablecoin")}><button className="btn">Send {money(owed)} (simulated)</button></form>
              <form action={sendRelief.bind(null, id, "bank")}><button className="btn-quiet">To bank account</button></form>
            </div>
          )}
        </section>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <section className="card">
          <div className="label mb-2">Neighbours who say this person needs help ({p.vouchedBy.length})</div>
          <Vouches list={p.vouchedBy} empty="Nobody has named them yet." />
          <div className="label mb-2 mt-4">People they told us about ({p.vouchedFor.length})</div>
          <Vouches list={p.vouchedFor} empty="They have not named anyone yet." chip={false} />
        </section>

        <section className="card">
          <div className="label mb-2">What they told us</div>
          {p.profile.need ? (
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              {p.profile.sector && <><dt className="text-ink/60">Business</dt><dd>{SAID[p.profile.sector]}{p.profile.team ? `, ${p.profile.team} working` : ""}</dd></>}
              <dt className="text-ink/60">Damage</dt><dd>{(p.profile.damage ?? []).map((d) => SAID[d]).join(", ") || "not said"}</dd>
              <dt className="text-ink/60">Wants</dt><dd>{SAID[p.profile.need]}</dd>
              <dt className="text-ink/60">Banks with</dt><dd>{SAID[p.profile.bank ?? ""] ?? "nobody"}</dd>
              <dt className="text-ink/60">ID in hand</dt><dd>{SAID[p.profile.id ?? ""] ?? "none"}</dd>
            </dl>
          ) : <p className="text-sm text-ink/60">Not reached yet. Call them, or send the WhatsApp follow-up.</p>}
          <div className="label mb-2 mt-4">Programmes to walk them into</div>
          {programmes.length ? (
            <ul className="space-y-2 text-sm">
              {programmes.map((x) => (
                <li key={x.id}><b>{x.name}</b> <span className="chip">{x.status === "open" ? "open" : "ask DBJ"}</span><br /><span className="text-ink/65">{x.how}</span></li>
              ))}
            </ul>
          ) : <p className="text-sm text-ink/60">No open programme matches yet.</p>}
        </section>
      </div>

      <section className="card mt-4">
        <div className="label mb-2">Outreach history</div>
        {attempts?.length ? (
          <ul className="divide-y divide-line">
            {attempts.map((a) => (
              <li key={a.id} className="py-2 text-sm">
                <span className="chip mr-2">{a.channel}</span><b>{a.status.replace("_", " ")}</b>
                <span className="ml-2 text-xs text-ink/50">{new Date(a.created_at).toLocaleString("en-JM", { dateStyle: "medium", timeStyle: "short" })}</span>
                {a.summary && <p className="mt-1 text-ink/75">{a.summary}</p>}
                {Array.isArray(a.transcript) && (
                  <details className="mt-1">
                    <summary className="cursor-pointer text-xs font-semibold underline">Transcript</summary>
                    <ol className="mt-1 space-y-1 text-xs">
                      {a.transcript.map((t: { role: string; message: string }, i: number) => (
                        <li key={i}><b>{t.role === "agent" ? "Agent" : p.full_name}:</b> {t.message}</li>
                      ))}
                    </ol>
                  </details>
                )}
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-ink/60">No contact yet.</p>}
      </section>
      {/* Talk to the outreach agent in the browser: the same agent and questions as the phone call. */}
      {process.env.ELEVENLABS_AGENT_ID && (
        <>
          {createElement("elevenlabs-convai", {
            "agent-id": process.env.ELEVENLABS_AGENT_ID,
            "dynamic-variables": JSON.stringify({ person_id: p.id, person_name: p.full_name, parish: p.parish, community: p.community ?? p.parish }),
          })}
          <Script src="https://unpkg.com/@elevenlabs/convai-widget-embed" strategy="afterInteractive" />
        </>
      )}
    </main>
  );
}

function Vouches({ list, empty, chip = true }: { list: Vouch[]; empty: string; chip?: boolean }) {
  if (!list.length) return <p className="text-sm text-ink/60">{empty}</p>;
  return (
    <ul className="space-y-2 text-sm">
      {list.map((v) => (
        <li key={v.id}>
          <Link href={`/people/${v.id}`} className="font-semibold underline">{v.name}</Link>{" "}
          {chip && <span className={`chip ${v.verified ? "!border-ok !text-ok" : ""}`}>{v.verified ? "verified voucher" : "voucher not yet verified"}</span>}
          {v.need && <p className="text-ink/70">&ldquo;{v.need}&rdquo;</p>}
        </li>
      ))}
    </ul>
  );
}

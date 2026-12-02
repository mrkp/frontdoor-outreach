import Link from "next/link";
import IslandMap, { type Dot, type Stop } from "./island-map";
import { loadPeople, money } from "@/lib/data";
import venues from "@/public/venues.json";

export const dynamic = "force-dynamic";

export default async function Home() {
  const people = await loadPeople();
  const byId = new Map(people.map((p) => [p.id, p]));
  const placed = people.filter((p) => p.lat != null && p.lng != null);

  const dots: Dot[] = placed.map((p) => ({
    id: p.id, name: p.business_name ?? p.full_name, where: p.community ?? p.parish,
    lng: p.lng!, lat: p.lat!, need: p.need.total, vouches: p.vouchedBy.length, unseen: p.source === "referral",
  }));
  const links = placed.flatMap((p) => p.vouchedBy.map((v) => byId.get(v.id)).filter((v) => v?.lat != null)
    .map((v) => [[v!.lng!, v!.lat!], [p.lng!, p.lat!]] as [number, number][]));

  const reached = people.filter((p) => p.lastAttempt?.status === "completed").length;
  const unseen = people.filter((p) => p.source === "referral").length;
  const ready = people.filter((p) => p.ceiling > p.paid);
  const paid = people.filter((p) => p.paid > 0);
  // Outreach stops: group people who can receive relief by community, biggest groups first.
  // A field team sets up there (a market, a community centre, with a community leader) to issue cards and show people how to use them.
  const waiting = new Map<string, typeof placed>();
  for (const p of placed) if (p.ceiling > p.paid) waiting.set(`${p.community}, ${p.parish}`, [...(waiting.get(`${p.community}, ${p.parish}`) ?? []), p]);
  const stops: (Stop & { amount: number })[] = [...waiting].map(([name, ps]) => ({
    name, people: ps.length, amount: ps.reduce((n, p) => n + p.ceiling - p.paid, 0),
    lng: ps.reduce((n, p) => n + p.lng!, 0) / ps.length, lat: ps.reduce((n, p) => n + p.lat!, 0) / ps.length,
  })).sort((a, b) => b.people - a.people).slice(0, 5);
  // The nearest real meeting places to each stop, so a team knows where to set up and who to ring first.
  const near = (s: Stop) => venues.features
    .map((v) => ({ ...v.properties, km: Math.hypot((v.geometry.coordinates[0] - s.lng) * 106, (v.geometry.coordinates[1] - s.lat) * 111) }))
    .sort((a, b) => a.km - b.km);
  const first = people.filter((p) => p.lastAttempt?.status !== "completed").slice(0, 8);

  return (
    <main className="grid flex-1 lg:grid-cols-[1fr_380px]">
      <IslandMap dots={dots} links={links} stops={stops} />
      <aside className="flex flex-col gap-4 border-l border-line p-4">
        <div className="grid grid-cols-2 gap-3">
          <Stat n={people.length} label="people and businesses on the map" />
          <Stat n={reached} label="reached by outreach" />
          <Stat n={unseen} label="found only through neighbours" tone="text-hot" />
          <Stat n={ready.length} label="can receive relief today" tone="text-ok" />
        </div>
        <div className="card">
          <div className="label">Relief ready to send</div>
          <div className="mt-1 text-2xl font-bold">{money(ready.reduce((n, p) => n + p.ceiling - p.paid, 0))}</div>
          <p className="mt-1 text-xs text-ink/60">Sum of each person&apos;s ceiling, set by need and by how well we know who they are.</p>
          <p className="mt-2 text-sm font-semibold text-ok">Sent so far: {money(paid.reduce((n, p) => n + p.paid, 0))} to {paid.length} {paid.length === 1 ? "person" : "people"}</p>
        </div>
        <div className="card">
          <div className="label">Send outreach teams here</div>
          <p className="mt-1 text-xs text-ink/60">Where a team can issue relief cards and show people how to use them. Under each stop: the nearest meeting place, and the nearest one with a phone number.</p>
          <ul className="mt-2 divide-y divide-line">
            {stops.map((s) => (
              <li key={s.name} className="flex items-start gap-3 py-1.5 text-sm">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md border-2 border-ink bg-amber text-xs font-bold">{s.people}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex justify-between gap-2 font-semibold"><span className="truncate">{s.name}</span><span className="tabular-nums font-normal text-ink/70">{money(s.amount)}</span></span>
                  {[near(s)[0], near(s).find((v) => v.phone && v !== near(s)[0])].filter((v) => v != null).map((v) => (
                    <span key={v.name + v.km} className="block text-xs leading-snug text-ink/65">
                      {v.name} · {v.km.toFixed(1)} km{v.phone && <> · <span className="whitespace-nowrap font-semibold text-ink">{v.phone}</span></>}
                    </span>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div className="card">
          <div className="mb-2 flex items-baseline justify-between">
            <div className="label">Call these people first</div>
            <Link href="/outreach" className="text-xs font-semibold underline">Full call list</Link>
          </div>
          <ul className="divide-y divide-line">
            {first.map((p) => (
              <li key={p.id}>
                <Link href={`/people/${p.id}`} className="flex items-center gap-3 py-2 hover:bg-paper">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-ink text-sm font-bold text-white">{p.need.total}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{p.business_name ?? p.full_name}</span>
                    <span className="block truncate text-xs text-ink/60">{p.community}, {p.parish}</span>
                  </span>
                  {p.vouchedBy.length > 0 && <span className="chip">{p.vouchedBy.length} vouched</span>}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </main>
  );
}

function Stat({ n, label, tone = "" }: { n: number; label: string; tone?: string }) {
  return (
    <div className="card">
      <div className={`text-3xl font-bold tabular-nums ${tone}`}>{n}</div>
      <div className="mt-0.5 text-xs leading-snug text-ink/65">{label}</div>
    </div>
  );
}

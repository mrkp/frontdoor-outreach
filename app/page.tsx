import Link from "next/link";
import IslandMap, { type Dot } from "./island-map";
import { loadPeople, money } from "@/lib/data";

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
  const first = people.filter((p) => p.lastAttempt?.status !== "completed").slice(0, 8);

  return (
    <main className="grid flex-1 lg:grid-cols-[1fr_380px]">
      <IslandMap dots={dots} links={links} />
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

import Link from "next/link";
import { loadPeople, money } from "@/lib/data";
import { ID_TIERS } from "@/lib/rules";
import { call } from "@/app/actions";

export const dynamic = "force-dynamic";

export default async function Outreach() {
  const people = await loadPeople();
  // Not yet reached first, then by need. The list is already sorted by need.
  const reached = (s?: string) => (s === "completed" ? 1 : 0);
  const list = [...people].sort((a, b) => reached(a.lastAttempt?.status) - reached(b.lastAttempt?.status)).slice(0, 150);

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 p-5">
      <h1 className="text-2xl font-bold tracking-tight">Call list</h1>
      <p className="text-sm text-ink/65">People we have not reached come first, highest need at the top. Showing {list.length} of {people.length}.</p>
      <div className="card mt-4 overflow-x-auto !p-0">
        <table className="w-full text-left text-sm">
          <thead className="label border-b border-line">
            <tr><th className="p-3">Need</th><th>Person</th><th>Where</th><th>Vouched by</th><th>Identity</th><th>Relief ceiling</th><th>Last contact</th><th /></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {list.map((p) => (
              <tr key={p.id} className="hover:bg-paper">
                <td className="p-3 font-bold tabular-nums">{p.need.total}</td>
                <td>
                  <Link href={`/people/${p.id}`} className="font-semibold underline">{p.business_name ?? p.full_name}</Link>
                  {p.source === "referral" && <span className="chip ml-2 !border-hot !text-hot">neighbours only</span>}
                </td>
                <td>{p.community}, {p.parish}</td>
                <td className="tabular-nums">{p.vouchedBy.length || "–"}</td>
                <td>Tier {p.tier} <span className="text-ink/50">· {ID_TIERS[p.tier].name}</span></td>
                <td className="tabular-nums">{money(p.ceiling)}</td>
                <td>{p.lastAttempt ? `${p.lastAttempt.channel}: ${p.lastAttempt.status.replace("_", " ")}` : "never"}</td>
                <td className="p-2 text-right"><form action={call.bind(null, p.id)}><button className="btn-quiet !py-1">Call</button></form></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}

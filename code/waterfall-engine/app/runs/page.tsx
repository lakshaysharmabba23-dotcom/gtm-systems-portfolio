import Link from "next/link";
import { getRepository } from "@/lib/db";
import { PlayCircle, ArrowRight, Clock, DollarSign, ShieldCheck } from "lucide-react";

export const revalidate = 0;

export default async function RunsListPage() {
  const repo = getRepository();
  const runs = await repo.getEnrichmentRuns(100);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-white tracking-tight">Run History</h1>
          <p className="text-sm text-slate-400">All historical waterfall enrichment runs and batch executions</p>
        </div>
        <Link
          href="/import"
          className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-sm shadow-md transition-colors"
        >
          New Enrichment Run
        </Link>
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 overflow-hidden">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-800 text-slate-400 text-xs font-medium uppercase tracking-wider bg-slate-950/40">
              <th className="py-3.5 pl-4">Run Name & ID</th>
              <th className="py-3.5">Status</th>
              <th className="py-3.5 text-right">Contacts</th>
              <th className="py-3.5 text-right">Success</th>
              <th className="py-3.5 text-right">Partial</th>
              <th className="py-3.5 text-right">Failed</th>
              <th className="py-3.5 text-right">Cache Hits</th>
              <th className="py-3.5 text-right">Total Cost</th>
              <th className="py-3.5 text-right pr-4">Created</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60 text-sm">
            {runs.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-12 text-center text-slate-400">
                  No enrichment runs found.
                </td>
              </tr>
            ) : (
              runs.map((r) => (
                <tr key={r.id} className="hover:bg-slate-800/40 transition-colors group">
                  <td className="py-4 pl-4 font-semibold text-white">
                    <Link href={`/runs/${r.id}`} className="hover:text-cyan-400 flex items-center space-x-2">
                      <PlayCircle className="w-4 h-4 text-cyan-400" />
                      <span>{r.name}</span>
                    </Link>
                    <span className="block text-[11px] font-mono text-slate-500">{r.id}</span>
                  </td>
                  <td className="py-4">
                    <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                      r.status === "completed"
                        ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                        : r.status === "processing"
                        ? "bg-cyan-500/10 text-cyan-400 border border-cyan-500/20"
                        : "bg-rose-500/10 text-rose-400 border border-rose-500/20"
                    }`}>
                      {r.status.toUpperCase()}
                    </span>
                  </td>
                  <td className="py-4 text-right font-mono text-slate-300">{r.total_contacts}</td>
                  <td className="py-4 text-right font-mono text-emerald-400">{r.successful_contacts}</td>
                  <td className="py-4 text-right font-mono text-amber-400">{r.partial_contacts}</td>
                  <td className="py-4 text-right font-mono text-rose-400">{r.failed_contacts}</td>
                  <td className="py-4 text-right font-mono text-indigo-400">{r.cache_hits}</td>
                  <td className="py-4 text-right font-mono font-medium text-cyan-300">
                    ${Number(r.total_cost).toFixed(3)}
                  </td>
                  <td className="py-4 text-right pr-4 text-xs text-slate-400">
                    <Link
                      href={`/runs/${r.id}`}
                      className="inline-flex items-center space-x-1 text-cyan-400 hover:text-cyan-300"
                    >
                      <span>View</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

import Link from "next/link";
import { getRepository } from "@/lib/db";
import {
  ArrowLeft,
  DollarSign,
  Users,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  Clock,
  Sparkles,
  ArrowUpRight
} from "lucide-react";

export const dynamic = "force-dynamic";

export default async function RunDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: rawId } = await params;
  const id = decodeURIComponent(rawId);
  const repo = getRepository();
  const run = await repo.getEnrichmentRunById(id);

  if (!run) {
    return (
      <div className="max-w-2xl mx-auto py-16 text-center space-y-4">
        <div className="w-12 h-12 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 mx-auto flex items-center justify-center">
          <AlertCircle className="w-6 h-6" />
        </div>
        <h1 className="text-xl font-bold text-white">Run Not Found</h1>
        <p className="text-sm text-slate-400">
          The requested enrichment run <code className="font-mono text-cyan-400">{id}</code> could not be located.
        </p>
        <div className="pt-4 flex items-center justify-center space-x-3">
          <Link
            href="/runs"
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-semibold text-slate-200"
          >
            ← View All Runs
          </Link>
          <Link
            href="/import"
            className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-sm font-semibold text-slate-950"
          >
            Start New Run
          </Link>
        </div>
      </div>
    );
  }

  const items = await repo.getEnrichmentRunItems(id);
  const contactsWithItems = await Promise.all(
    items.map(async (item) => {
      const contact = await repo.getContactById(item.contact_id);
      return {
        ...item,
        contact,
      };
    })
  );

  const avgCost = run.total_contacts > 0 ? (run.total_cost / run.total_contacts).toFixed(4) : "0.0000";

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-center space-x-3 text-sm text-slate-400">
        <Link href="/runs" className="hover:text-cyan-400 flex items-center space-x-1">
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Runs</span>
        </Link>
        <span>/</span>
        <span className="text-slate-200">{run.name}</span>
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center space-x-3">
              <h1 className="text-2xl font-bold text-white tracking-tight">{run.name}</h1>
              <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                run.status === "completed"
                  ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                  : "bg-cyan-500/10 text-cyan-400 border border-cyan-500/20"
              }`}>
                {run.status.toUpperCase()}
              </span>
            </div>
            <p className="mt-1 font-mono text-xs text-slate-400">Run ID: {run.id}</p>
          </div>

          <div className="flex items-center space-x-4 text-xs text-slate-400">
            <div>
              <span className="block text-slate-400">Started</span>
              <span className="font-mono text-slate-200">
                {run.started_at ? new Date(run.started_at).toLocaleTimeString() : "N/A"}
              </span>
            </div>
            <div>
              <span className="block text-slate-400">Completed</span>
              <span className="font-mono text-slate-200">
                {run.completed_at ? new Date(run.completed_at).toLocaleTimeString() : "N/A"}
              </span>
            </div>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 mt-6 pt-6 border-t border-slate-800">
          <div>
            <span className="block text-[11px] font-medium uppercase text-slate-400">Total Contacts</span>
            <span className="text-xl font-bold text-white">{run.total_contacts}</span>
          </div>
          <div>
            <span className="block text-[11px] font-medium uppercase text-slate-400">Success</span>
            <span className="text-xl font-bold text-emerald-400">{run.successful_contacts}</span>
          </div>
          <div>
            <span className="block text-[11px] font-medium uppercase text-slate-400">Partial</span>
            <span className="text-xl font-bold text-amber-400">{run.partial_contacts}</span>
          </div>
          <div>
            <span className="block text-[11px] font-medium uppercase text-slate-400">Failed</span>
            <span className="text-xl font-bold text-rose-400">{run.failed_contacts}</span>
          </div>
          <div>
            <span className="block text-[11px] font-medium uppercase text-slate-400">Cache Hits</span>
            <span className="text-xl font-bold text-indigo-400">{run.cache_hits}</span>
          </div>
          <div>
            <span className="block text-[11px] font-medium uppercase text-slate-400">Provider Calls</span>
            <span className="text-xl font-bold text-slate-200">{run.provider_calls}</span>
          </div>
          <div>
            <span className="block text-[11px] font-medium uppercase text-slate-400">Total Spend</span>
            <span className="text-xl font-bold text-cyan-300">${Number(run.total_cost).toFixed(3)}</span>
          </div>
          <div>
            <span className="block text-[11px] font-medium uppercase text-slate-400">Avg / Contact</span>
            <span className="text-xl font-bold text-emerald-400">${avgCost}</span>
          </div>
        </div>
      </div>

      {/* Contacts In This Run */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 overflow-hidden">
        <div className="p-4 border-b border-slate-800 flex items-center justify-between">
          <h2 className="text-base font-bold text-white">Contacts Enriched in this Run ({contactsWithItems.length})</h2>
          <span className="text-xs text-slate-400">Click any contact to view full provenance and audit log</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 text-xs font-medium uppercase tracking-wider bg-slate-950/40">
                <th className="py-3.5 pl-4">Contact</th>
                <th className="py-3.5">Company & Domain</th>
                <th className="py-3.5">Status</th>
                <th className="py-3.5">Enriched Fields</th>
                <th className="py-3.5 text-center">Cache Hit</th>
                <th className="py-3.5 text-right">Cost</th>
                <th className="py-3.5 text-right pr-4">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 text-sm">
              {contactsWithItems.map((item) => {
                const c = item.contact;
                return (
                  <tr key={item.id} className="hover:bg-slate-800/40 transition-colors">
                    <td className="py-3.5 pl-4 font-medium text-white">
                      <div className="flex items-center space-x-2">
                        <Link href={`/contacts/${item.contact_id}`} className="hover:text-cyan-400 font-semibold text-white">
                          {c?.first_name} {c?.last_name}
                        </Link>
                        {c?.linkedin_url && (
                          <a
                            href={c.linkedin_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[11px] px-1.5 py-0.5 rounded bg-cyan-950/80 border border-cyan-800/40 text-cyan-300 hover:bg-cyan-900/80 flex items-center space-x-1"
                            title="Open LinkedIn"
                          >
                            <span>in</span>
                            <span>↗</span>
                          </a>
                        )}
                      </div>
                      <span className="block text-xs font-medium text-slate-300 mt-0.5">{c?.title || "No Title"}</span>
                      {c?.email && (
                        <span className="block text-[11px] font-mono text-cyan-400/90 mt-0.5">{c.email}</span>
                      )}
                    </td>
                    <td className="py-3.5">
                      <span className="text-slate-200 block">{c?.company || "Unknown Company"}</span>
                      <span className="text-xs font-mono text-cyan-400">{c?.company_domain || "N/A"}</span>
                    </td>
                    <td className="py-3.5">
                      <span className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                        item.status === "success"
                          ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                          : item.status === "cached"
                          ? "bg-indigo-500/10 text-indigo-400 border border-indigo-500/20"
                          : item.status === "partial"
                          ? "bg-amber-500/10 text-amber-400 border border-amber-500/20"
                          : "bg-rose-500/10 text-rose-400 border border-rose-500/20"
                      }`}>
                        {item.status.toUpperCase()}
                      </span>
                    </td>
                    <td className="py-3.5">
                      <div className="flex flex-wrap gap-1">
                        {item.fields_enriched.map((f) => (
                          <span key={f} className="px-1.5 py-0.5 rounded bg-slate-800 text-[11px] font-mono text-cyan-300">
                            {f}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-3.5 text-center">
                      {item.cache_hit ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                          HIT
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400 font-mono">MISS</span>
                      )}
                    </td>
                    <td className="py-3.5 text-right font-mono text-slate-200">
                      ${Number(item.total_cost).toFixed(3)}
                    </td>
                    <td className="py-3.5 text-right pr-4">
                      <Link
                        href={`/contacts/${item.contact_id}`}
                        className="text-xs text-cyan-400 hover:text-cyan-300 inline-flex items-center space-x-1"
                      >
                        <span>Audit</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

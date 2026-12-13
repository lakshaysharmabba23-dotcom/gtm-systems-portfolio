import Link from "next/link";
import { getRepository } from "@/lib/db";
import {
  Users,
  CheckCircle2,
  AlertCircle,
  Zap,
  TrendingDown,
  DollarSign,
  Cpu,
  ArrowUpRight,
  ShieldCheck,
  Clock,
  Sparkles,
  BarChart3,
  Layers
} from "lucide-react";

export const revalidate = 0; // Dynamic server render

export default async function DashboardPage() {
  const repo = getRepository();
  const metrics = await repo.getDashboardMetrics();
  const recentRuns = await repo.getEnrichmentRuns(8);

  const successRate = metrics.totalContacts > 0
    ? Math.round((metrics.successfullyEnriched / metrics.totalContacts) * 100)
    : 0;

  const cacheHitRate = (metrics.providerCalls + metrics.apiCallsAvoided) > 0
    ? Math.round((metrics.apiCallsAvoided / (metrics.providerCalls + metrics.apiCallsAvoided)) * 100)
    : 0;

  return (
    <div className="space-y-8">
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-slate-800 bg-gradient-to-r from-slate-900 via-slate-900/90 to-indigo-950/40 p-8 shadow-xl">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 text-xs font-semibold uppercase tracking-wider mb-3">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Multi-Provider Orchestration Engine</span>
            </div>
            <h1 className="text-3xl font-extrabold text-white tracking-tight sm:text-4xl">
              Waterfall Enrichment Intelligence
            </h1>
            <p className="mt-2 text-slate-400 text-sm max-w-2xl leading-relaxed">
              Field-level cascade routing across mock & real providers with zero-cost cache resolution,
              provenance tracking, email deliverability verification, and budget caps.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/import"
              className="inline-flex items-center space-x-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 text-white font-medium text-sm shadow-lg shadow-cyan-500/25 transition-all transform hover:-translate-y-0.5"
            >
              <Zap className="w-4 h-4" />
              <span>Launch Batch Run</span>
            </Link>
            <Link
              href="/policies"
              className="inline-flex items-center space-x-2 px-4 py-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700 text-slate-200 font-medium text-sm transition-all"
            >
              <Layers className="w-4 h-4" />
              <span>Inspect Policies</span>
            </Link>
          </div>
        </div>
        <div className="absolute right-0 top-0 -mt-12 -mr-12 w-96 h-96 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />
      </div>

      {/* Top 6 KPI Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {/* Total Contacts */}
        <div className="bg-slate-900/70 border border-slate-800/80 rounded-xl p-5 hover:border-slate-700 transition-colors">
          <div className="flex items-center justify-between text-slate-400 text-xs font-medium uppercase tracking-wider">
            <span>Contacts Processed</span>
            <Users className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="mt-3 text-2xl font-bold text-white tracking-tight">
            {metrics.totalContacts.toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-slate-400 flex items-center space-x-1">
            <span className="text-emerald-400 font-medium">{successRate}%</span>
            <span>success rate</span>
          </div>
        </div>

        {/* Successfully Enriched */}
        <div className="bg-slate-900/70 border border-slate-800/80 rounded-xl p-5 hover:border-slate-700 transition-colors">
          <div className="flex items-center justify-between text-slate-400 text-xs font-medium uppercase tracking-wider">
            <span>Enriched Fully</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="mt-3 text-2xl font-bold text-emerald-400 tracking-tight">
            {metrics.successfullyEnriched.toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            {metrics.partialEnriched} partial, {metrics.failedContacts} failed
          </div>
        </div>

        {/* Cache Hits */}
        <div className="bg-slate-900/70 border border-slate-800/80 rounded-xl p-5 hover:border-slate-700 transition-colors">
          <div className="flex items-center justify-between text-slate-400 text-xs font-medium uppercase tracking-wider">
            <span>Cache Hits</span>
            <ShieldCheck className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="mt-3 text-2xl font-bold text-indigo-400 tracking-tight">
            {metrics.cacheHits.toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            {cacheHitRate}% calls from cache
          </div>
        </div>

        {/* API Calls Avoided */}
        <div className="bg-slate-900/70 border border-slate-800/80 rounded-xl p-5 hover:border-slate-700 transition-colors">
          <div className="flex items-center justify-between text-slate-400 text-xs font-medium uppercase tracking-wider">
            <span>API Calls Avoided</span>
            <TrendingDown className="w-4 h-4 text-amber-400" />
          </div>
          <div className="mt-3 text-2xl font-bold text-amber-400 tracking-tight">
            {metrics.apiCallsAvoided.toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            {metrics.providerCalls} live vendor calls
          </div>
        </div>

        {/* Total Cost */}
        <div className="bg-slate-900/70 border border-slate-800/80 rounded-xl p-5 hover:border-slate-700 transition-colors">
          <div className="flex items-center justify-between text-slate-400 text-xs font-medium uppercase tracking-wider">
            <span>Total Vendor Cost</span>
            <DollarSign className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="mt-3 text-2xl font-bold text-white tracking-tight">
            ${metrics.totalCost.toFixed(3)}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            avg ${metrics.averageCostPerContact.toFixed(3)} / contact
          </div>
        </div>

        {/* Cost Avoided */}
        <div className="bg-slate-900/70 border border-slate-800/80 rounded-xl p-5 hover:border-slate-700 transition-colors">
          <div className="flex items-center justify-between text-slate-400 text-xs font-medium uppercase tracking-wider">
            <span>Cost Avoided</span>
            <TrendingDown className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="mt-3 text-2xl font-bold text-emerald-400 tracking-tight">
            ${metrics.costAvoided.toFixed(3)}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            saved through caching
          </div>
        </div>
      </div>

      {/* Provider Observability & Analytics */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 rounded-lg bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center">
              <BarChart3 className="w-4 h-4 text-indigo-400" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">Provider Performance & Cost Analytics</h2>
              <p className="text-xs text-slate-400">Telemetry, latency, and success attribution across active adapters</p>
            </div>
          </div>
          <span className="text-xs text-slate-400 px-3 py-1 rounded-md bg-slate-800/60 border border-slate-700/60">
            Real-time Telemetry
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 text-xs font-medium uppercase tracking-wider">
                <th className="pb-3 pl-2">Provider</th>
                <th className="pb-3">Type</th>
                <th className="pb-3 text-right">Requests</th>
                <th className="pb-3 text-right">Success Rate</th>
                <th className="pb-3 text-right">Avg Latency</th>
                <th className="pb-3 text-right">Fields Found</th>
                <th className="pb-3 text-right pr-2">Total Spend</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 text-sm">
              {metrics.providerStats.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-slate-400 text-xs">
                    No provider requests logged yet. Launch an enrichment run or seed the database.
                  </td>
                </tr>
              ) : (
                metrics.providerStats.map((p) => {
                  const isMock = p.provider.startsWith("mock");
                  return (
                    <tr key={p.provider} className="hover:bg-slate-800/40 transition-colors">
                      <td className="py-3.5 pl-2 font-semibold text-white flex items-center space-x-2">
                        <span className="w-2 h-2 rounded-full bg-cyan-400" />
                        <span>{p.provider}</span>
                      </td>
                      <td className="py-3.5">
                        <span className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                          isMock
                            ? "bg-slate-800 text-cyan-300 border border-cyan-500/20"
                            : "bg-indigo-950 text-indigo-300 border border-indigo-500/20"
                        }`}>
                          {isMock ? "Mock Deterministic" : "Live Adapter"}
                        </span>
                      </td>
                      <td className="py-3.5 text-right font-mono text-slate-300">
                        {p.totalRequests.toLocaleString()}
                      </td>
                      <td className="py-3.5 text-right">
                        <span className={`font-mono text-xs px-2 py-0.5 rounded ${
                          p.successRate >= 0.9 ? "text-emerald-400 bg-emerald-500/10" : "text-amber-400 bg-amber-500/10"
                        }`}>
                          {(p.successRate * 100).toFixed(0)}%
                        </span>
                      </td>
                      <td className="py-3.5 text-right font-mono text-slate-300">
                        {p.avgLatencyMs}ms
                      </td>
                      <td className="py-3.5 text-right font-mono text-slate-300">
                        {p.fieldsFoundCount}
                      </td>
                      <td className="py-3.5 text-right pr-2 font-mono font-medium text-cyan-300">
                        ${p.totalCost.toFixed(4)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Runs Table */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 rounded-lg bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center">
              <Clock className="w-4 h-4 text-cyan-400" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">Recent Enrichment Runs</h2>
              <p className="text-xs text-slate-400">Execution history, status rollups, and contact drilldowns</p>
            </div>
          </div>
          <Link
            href="/runs"
            className="text-xs font-semibold text-cyan-400 hover:text-cyan-300 flex items-center space-x-1"
          >
            <span>View All Runs</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 text-xs font-medium uppercase tracking-wider">
                <th className="pb-3 pl-2">Run Name</th>
                <th className="pb-3">Status</th>
                <th className="pb-3 text-right">Contacts</th>
                <th className="pb-3 text-right">Success</th>
                <th className="pb-3 text-right">Cache Hits</th>
                <th className="pb-3 text-right">Cost</th>
                <th className="pb-3 text-right">Saved</th>
                <th className="pb-3 text-right pr-2">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 text-sm">
              {recentRuns.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400 text-sm">
                    No runs recorded yet. Click "Launch Batch Run" to start.
                  </td>
                </tr>
              ) : (
                recentRuns.map((run) => {
                  return (
                    <tr key={run.id} className="hover:bg-slate-800/40 transition-colors">
                      <td className="py-3.5 pl-2 font-medium text-white">
                        <Link href={`/runs/${run.id}`} className="hover:text-cyan-400 transition-colors">
                          {run.name}
                        </Link>
                        <span className="block text-[11px] font-mono text-slate-500">{run.id}</span>
                      </td>
                      <td className="py-3.5">
                        <span className={`px-2.5 py-1 rounded-full text-xs font-medium inline-flex items-center space-x-1 ${
                          run.status === "completed"
                            ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                            : run.status === "processing"
                            ? "bg-cyan-500/10 text-cyan-400 border border-cyan-500/20"
                            : run.status === "budget_exceeded"
                            ? "bg-amber-500/10 text-amber-400 border border-amber-500/20"
                            : "bg-rose-500/10 text-rose-400 border border-rose-500/20"
                        }`}>
                          <span>{run.status.toUpperCase()}</span>
                        </span>
                      </td>
                      <td className="py-3.5 text-right font-mono text-slate-300">
                        {run.total_contacts}
                      </td>
                      <td className="py-3.5 text-right font-mono text-emerald-400">
                        {run.successful_contacts}
                      </td>
                      <td className="py-3.5 text-right font-mono text-indigo-400">
                        {run.cache_hits}
                      </td>
                      <td className="py-3.5 text-right font-mono font-medium text-slate-200">
                        ${Number(run.total_cost).toFixed(3)}
                      </td>
                      <td className="py-3.5 text-right font-mono text-emerald-400">
                        ${Number(run.cost_avoided).toFixed(3)}
                      </td>
                      <td className="py-3.5 text-right pr-2">
                        <Link
                          href={`/runs/${run.id}`}
                          className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-cyan-400 hover:text-cyan-300 transition-colors"
                        >
                          Inspect
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

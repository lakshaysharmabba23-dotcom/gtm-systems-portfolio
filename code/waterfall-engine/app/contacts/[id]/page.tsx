import Link from "next/link";
import { notFound } from "next/navigation";
import { getRepository } from "@/lib/db";
import {
  ArrowLeft,
  User,
  Building2,
  Mail,
  Phone,
  Briefcase,
  Linkedin,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  HelpCircle,
  Clock,
  DollarSign,
  Activity,
  Layers,
  ExternalLink,
  ArrowUpRight
} from "lucide-react";

export const revalidate = 0;


function formatSourceLabel(source: string): string {
  switch (source) {
    case "input":
      return "Provided on Input";
    case "cache":
      return "Local Cache (Avoided Call)";
    case "mock_a":
      return "DataScout (mock_a)";
    case "mock_b":
      return "FirmographicPulse (mock_b)";
    case "mock_c":
      return "ExecutiveGraph (mock_c)";
    case "apollo":
      return "Apollo.io (Live)";
    case "prospeo":
      return "Prospeo (Live)";
    case "leadmagic":
      return "LeadMagic (Live)";
    default:
      return source;
  }
}

export default async function ContactDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const repo = getRepository();
  const contact = await repo.getContactById(id);

  if (!contact) {
    notFound();
  }

  const attributes = await repo.getContactAttributes(id);
  const verificationResults = await repo.getVerificationResults(id);
  const providerRequests = await repo.getProviderRequests({ contactId: id });

  const totalCost = providerRequests.reduce((sum, req) => sum + Number(req.cost), 0);
  const allFieldsAreGuesses =
    attributes.length > 0 && attributes.every((a) => Number(a.confidence) < 0.5 && !a.verified);

  return (
    <div className="space-y-8">
      {/* Back button */}
      <div className="flex items-center space-x-3 text-sm text-slate-400">
        <Link href="/runs" className="hover:text-cyan-400 flex items-center space-x-1">
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </Link>
        <span>/</span>
        <span className="text-slate-200">{contact.first_name} {contact.last_name}</span>
      </div>

      {/* Header Profile Card */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-start space-x-4">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-cyan-500 to-indigo-600 flex items-center justify-center text-white text-xl font-bold shadow-lg shadow-cyan-500/20">
              {contact.first_name?.[0] || ""}{contact.last_name?.[0] || ""}
            </div>
            <div>
              <div className="flex items-center space-x-3">
                <h1 className="text-2xl font-bold text-white tracking-tight">
                  {contact.first_name} {contact.last_name}
                </h1>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                    allFieldsAreGuesses
                      ? "bg-amber-500/10 text-amber-400 border-amber-500/20"
                      : "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                  }`}
                >
                  {allFieldsAreGuesses ? "Best-Effort — Not Verified" : "Enriched"}
                </span>
              </div>
              <p className="text-slate-300 font-medium text-sm mt-0.5">{contact.title || "Target Prospect"}</p>
              <div className="flex flex-wrap items-center gap-3 mt-2 text-xs text-slate-400">
                <span className="flex items-center space-x-1">
                  <Building2 className="w-3.5 h-3.5 text-slate-400" />
                  <span className="text-slate-200">{contact.company || "Unknown Company"}</span>
                </span>
                <span>•</span>
                <span className="font-mono text-cyan-400">{contact.company_domain}</span>
                <span>•</span>
                <span className="font-mono text-slate-400">{contact.id}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center space-x-6 border-t md:border-t-0 md:border-l border-slate-800 pt-4 md:pt-0 md:pl-6">
            <div>
              <span className="block text-[11px] font-medium uppercase text-slate-400">Total Sourcing Cost</span>
              <span className="text-xl font-bold text-cyan-300 font-mono">${totalCost.toFixed(3)}</span>
            </div>
            <div>
              <span className="block text-[11px] font-medium uppercase text-slate-400">Provider Calls</span>
              <span className="text-xl font-bold text-white font-mono">{providerRequests.length}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Field Provenance Breakdown */}
      <div className="space-y-4">
        <div>
          <h2 className="text-lg font-bold text-white tracking-tight">Field Provenance & Verification Matrix</h2>
          <p className="text-xs text-slate-400">
            Deterministic attribute confidence, lineage metadata, and deliverability verification status.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {attributes.length === 0 ? (
            <div className="col-span-2 p-8 text-center bg-slate-900/40 rounded-xl border border-slate-800 text-slate-400 text-sm">
              No attributes cached or enriched yet for this contact.
            </div>
          ) : (
            attributes.map((attr) => {
              const confPct = Math.round(Number(attr.confidence) * 100);
              const verification = verificationResults.find((v) => v.email === attr.value);
              const isLowConfidenceGuess = Number(attr.confidence) < 0.5 && !attr.verified;
              const isLinkedInSearch = attr.field === "linkedin_url" && attr.value.includes("/search/results/");

              return (
                <div
                  key={attr.id}
                  className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 hover:border-slate-700 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono font-bold uppercase tracking-wider text-cyan-400 flex items-center space-x-1.5">
                      <Layers className="w-3.5 h-3.5" />
                      <span>{attr.field}</span>
                    </span>

                    <div className="flex items-center gap-1.5">
                      {isLowConfidenceGuess && (
                        <span className="inline-flex items-center space-x-1 text-[11px] font-semibold px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20">
                          <AlertTriangle className="w-3 h-3" />
                          <span>Unverified Guess</span>
                        </span>
                      )}
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-300">
                        Source: {formatSourceLabel(attr.source)}
                      </span>
                    </div>
                  </div>

                  <div className="mt-3">
                    {attr.field === "linkedin_url" ? (
                      <a
                        href={attr.value}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center space-x-2 text-cyan-400 hover:text-cyan-300 font-semibold text-sm group bg-cyan-950/40 px-3 py-2 rounded-lg border border-cyan-800/40 hover:border-cyan-500/50 transition-all"
                      >
                        <Linkedin className="w-4 h-4 text-cyan-400 flex-shrink-0" />
                        <span className="truncate max-w-[340px]">
                          {isLinkedInSearch ? "Search LinkedIn (no confirmed profile found)" : "View Profile on LinkedIn"}
                        </span>
                        <ExternalLink className="w-3.5 h-3.5 opacity-70 group-hover:opacity-100 flex-shrink-0 ml-auto" />
                      </a>
                    ) : attr.field === "email" ? (
                      <a
                        href={`mailto:${attr.value}`}
                        className="inline-flex items-center space-x-2 text-white hover:text-cyan-300 font-semibold break-all text-base group"
                      >
                        <Mail className="w-4 h-4 text-cyan-400 flex-shrink-0" />
                        <span>{attr.value}</span>
                      </a>
                    ) : attr.field === "phone" ? (
                      <a
                        href={`tel:${attr.value}`}
                        className="inline-flex items-center space-x-2 text-white hover:text-cyan-300 font-semibold break-all text-base group"
                      >
                        <Phone className="w-4 h-4 text-cyan-400 flex-shrink-0" />
                        <span>{attr.value}</span>
                      </a>
                    ) : (
                      <div className="text-base font-semibold text-white break-all">
                        {attr.value}
                      </div>
                    )}
                  </div>

                  {/* Confidence Bar */}
                  <div className="mt-4 pt-3 border-t border-slate-800/80 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400">Confidence Score</span>
                      <span className="font-mono font-semibold text-cyan-300">{confPct}%</span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          isLowConfidenceGuess
                            ? "bg-gradient-to-r from-amber-500 to-rose-500"
                            : "bg-gradient-to-r from-cyan-500 to-indigo-500"
                        }`}
                        style={{ width: `${confPct}%` }}
                      />
                    </div>
                  </div>

                  {/* Verification Status if Email */}
                  {attr.field === "email" && (
                    <div className="mt-3 flex items-center justify-between text-xs pt-2">
                      <span className="text-slate-400">Deliverability</span>
                      {verification ? (
                        <span className={`inline-flex items-center space-x-1 px-2 py-0.5 rounded text-[11px] font-semibold ${
                          verification.status === "deliverable"
                            ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                            : verification.status === "risky"
                            ? "bg-amber-500/10 text-amber-400 border border-amber-500/20"
                            : "bg-rose-500/10 text-rose-400 border border-rose-500/20"
                        }`}>
                          {verification.status === "deliverable" && <CheckCircle2 className="w-3 h-3" />}
                          {verification.status === "risky" && <AlertTriangle className="w-3 h-3" />}
                          {verification.status === "undeliverable" && <XCircle className="w-3 h-3" />}
                          <span className="capitalize">{verification.status}</span>
                        </span>
                      ) : (
                        <span className="text-slate-400 text-[11px]">Unverified</span>
                      )}
                    </div>
                  )}

                  {attr.expires_at && (
                    <div className="mt-2 text-[11px] text-slate-400 flex items-center space-x-1">
                      <Clock className="w-3 h-3" />
                      <span>Cache Expires: {new Date(attr.expires_at).toLocaleDateString()}</span>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Provider Request Audit Log Timeline */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
        <div className="flex items-center space-x-3 mb-6">
          <div className="w-8 h-8 rounded-lg bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center">
            <Activity className="w-4 h-4 text-cyan-400" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-white tracking-tight">Provider Request Audit Log</h2>
            <p className="text-xs text-slate-400">Step-by-step telemetry of all vendor calls for this contact</p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 text-xs font-medium uppercase tracking-wider bg-slate-950/40">
                <th className="py-3 pl-3">Provider</th>
                <th className="py-3">Operation</th>
                <th className="py-3">Fields Requested</th>
                <th className="py-3">Fields Returned</th>
                <th className="py-3">Status</th>
                <th className="py-3 text-right">Latency</th>
                <th className="py-3 text-right pr-3">Cost</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 text-sm">
              {providerRequests.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400 text-sm">
                    No vendor calls were made for this contact (resolved entirely via cache).
                  </td>
                </tr>
              ) : (
                providerRequests.map((req) => (
                  <tr key={req.id} className="hover:bg-slate-800/40 transition-colors">
                    <td className="py-3.5 pl-3 font-semibold text-white">
                      {req.provider}
                    </td>
                    <td className="py-3.5 font-mono text-xs text-slate-300">
                      {req.operation}
                    </td>
                    <td className="py-3.5">
                      <div className="flex flex-wrap gap-1">
                        {req.fields_requested.map((f) => (
                          <span key={f} className="px-1.5 py-0.5 rounded bg-slate-800 text-[11px] font-mono text-slate-300">
                            {f}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-3.5">
                      <div className="flex flex-wrap gap-1">
                        {req.fields_returned.length > 0 ? (
                          req.fields_returned.map((f) => (
                            <span key={f} className="px-1.5 py-0.5 rounded bg-cyan-950 border border-cyan-800/50 text-[11px] font-mono text-cyan-300">
                              {f}
                            </span>
                          ))
                        ) : (
                          <span className="text-slate-400 text-xs italic">none</span>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5">
                      <span className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                        req.status === "success"
                          ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                          : req.status === "no_data"
                          ? "bg-slate-800 text-slate-400"
                          : "bg-rose-500/10 text-rose-400 border border-rose-500/20"
                      }`}>
                        {req.status.toUpperCase()}
                      </span>
                    </td>
                    <td className="py-3.5 text-right font-mono text-slate-300">
                      {req.latency_ms}ms
                    </td>
                    <td className="py-3.5 text-right pr-3 font-mono text-cyan-300 font-semibold">
                      ${Number(req.cost).toFixed(3)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

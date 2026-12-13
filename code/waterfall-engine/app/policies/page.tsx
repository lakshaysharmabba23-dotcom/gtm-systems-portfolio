"use client";

import { withBase } from "@/lib/base-path";
import { useState, useEffect } from "react";
import {
  Sliders,
  Play,
  Layers,
  ArrowRight,
  ShieldCheck,
  Zap,
  DollarSign,
  Activity,
  CheckCircle2
} from "lucide-react";
import { WaterfallPolicy } from "@/lib/types";

export default function PoliciesPage() {
  const [policies, setPolicies] = useState<WaterfallPolicy[]>([]);
  const [activePolicy, setActivePolicy] = useState<WaterfallPolicy | null>(null);

  // Simulator State
  const [simFirstName, setSimFirstName] = useState("David");
  const [simLastName, setSimLastName] = useState("Sterling");
  const [simCompany, setSimCompany] = useState("Vertexflow Labs");
  const [simDomain, setSimDomain] = useState("vertexflow.co");
  const [simSkipCache, setSimSkipCache] = useState(false);

  const [isSimulating, setIsSimulating] = useState(false);
  const [simResult, setSimResult] = useState<any>(null);

  useEffect(() => {
    fetch(withBase("/api/policies"))
      .then((res) => res.json())
      .then((data) => {
        if (data.policies && data.policies.length > 0) {
          setPolicies(data.policies);
          setActivePolicy(data.policies[0]);
        }
      })
      .catch(console.error);
  }, []);

  const runSimulation = async () => {
    setIsSimulating(true);
    setSimResult(null);

    try {
      const res = await fetch(withBase("/api/simulate"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contact: {
            first_name: simFirstName,
            last_name: simLastName,
            company: simCompany,
            company_domain: simDomain,
          },
          requiredFields: ["email", "phone", "title", "linkedin_url"],
          policyId: activePolicy?.id,
          skipCache: simSkipCache,
        }),
      });

      const data = await res.json();
      setSimResult(data.result);
    } catch (err) {
      console.error(err);
    } finally {
      setIsSimulating(false);
    }
  };

  return (
    <div className="space-y-8 max-w-6xl mx-auto">
      <div>
        <h1 className="text-3xl font-extrabold text-white tracking-tight">Waterfall Policy Rules & Simulator</h1>
        <p className="mt-1 text-slate-400 text-sm">
          Field-level provider priority graphs, early-stop rules, and live sandbox simulator.
        </p>
      </div>

      {/* Policy Rules Overview */}
      {activePolicy && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center space-x-3">
              <div className="w-9 h-9 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center">
                <Sliders className="w-5 h-5 text-cyan-400" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-white">{activePolicy.name}</h2>
                <p className="text-xs text-slate-400">{activePolicy.description || "Active routing matrix"}</p>
              </div>
            </div>

            <span className="px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold">
              Default System Policy
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {Object.entries(activePolicy.rules).map(([field, providerList]) => (
              <div key={field} className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono font-bold uppercase text-cyan-400 tracking-wider">
                    {field}
                  </span>
                  <span className="text-[10px] text-slate-500 font-mono">
                    {providerList.length} Tiers
                  </span>
                </div>

                <div className="space-y-1.5">
                  {providerList.map((p, idx) => (
                    <div
                      key={p}
                      className="flex items-center space-x-2 text-xs p-2 rounded-lg bg-slate-900/80 border border-slate-800/80 font-mono text-slate-200"
                    >
                      <span className="w-4 h-4 rounded-full bg-slate-800 text-[10px] flex items-center justify-center text-slate-400 font-bold">
                        {idx + 1}
                      </span>
                      <span className="flex-1 font-semibold text-white">{p}</span>
                      <span className="text-[10px] text-cyan-400">
                        {p === "mock_a" ? "$0.01" : p === "mock_b" ? "$0.02" : "$0.04"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Live Waterfall Simulator */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 space-y-6">
        <div className="flex items-center space-x-3">
          <div className="w-9 h-9 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center">
            <Zap className="w-5 h-5 text-indigo-400" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-white">Interactive Sandbox Simulator</h2>
            <p className="text-xs text-slate-400">
              Trace execution steps, cache queries, vendor invocations, and cost accumulation in real-time.
            </p>
          </div>
        </div>

        {/* Input Form */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="text-xs font-semibold text-slate-300 block mb-1">First Name</label>
            <input
              type="text"
              value={simFirstName}
              onChange={(e) => setSimFirstName(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-300 block mb-1">Last Name</label>
            <input
              type="text"
              value={simLastName}
              onChange={(e) => setSimLastName(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-300 block mb-1">Company</label>
            <input
              type="text"
              value={simCompany}
              onChange={(e) => setSimCompany(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-300 block mb-1">Company Domain</label>
            <input
              type="text"
              value={simDomain}
              onChange={(e) => setSimDomain(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
            />
          </div>
        </div>

        <div className="flex items-center justify-between pt-2">
          <label className="flex items-center space-x-2 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={simSkipCache}
              onChange={(e) => setSimSkipCache(e.target.checked)}
              className="rounded bg-slate-950 border-slate-700 text-cyan-500 focus:ring-0"
            />
            <span>Force Bypass Cache (Simulate Cold Run)</span>
          </label>

          <button
            type="button"
            disabled={isSimulating}
            onClick={runSimulation}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 text-white font-semibold text-xs flex items-center space-x-2 shadow-md transition-all"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>{isSimulating ? "Simulating Cascade..." : "Simulate Waterfall Run"}</span>
          </button>
        </div>

        {/* Simulation Output */}
        {simResult && (
          <div className="mt-6 pt-6 border-t border-slate-800 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Cascade Execution Trace
              </span>
              <div className="flex items-center space-x-3 text-xs">
                <span className="text-slate-400">Status: <strong className="text-emerald-400 uppercase">{simResult.status}</strong></span>
                <span className="text-slate-400">Total Spend: <strong className="text-cyan-300 font-mono">${simResult.totalCost.toFixed(3)}</strong></span>
                <span className="text-slate-400">Avoided: <strong className="text-emerald-400 font-mono">${simResult.costAvoided.toFixed(3)}</strong></span>
              </div>
            </div>

            {/* Provider Calls Trace */}
            <div className="space-y-2">
              <span className="text-[11px] text-slate-500 font-mono uppercase">Vendor Invocations ({simResult.providerRequests.length})</span>
              {simResult.providerRequests.length === 0 ? (
                <div className="p-3 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 text-xs flex items-center space-x-2">
                  <ShieldCheck className="w-4 h-4" />
                  <span>All requested fields were satisfied from cache. Zero vendor API calls executed ($0.00 spend).</span>
                </div>
              ) : (
                simResult.providerRequests.map((req: any, idx: number) => (
                  <div key={idx} className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between text-xs">
                    <div className="flex items-center space-x-3">
                      <span className="w-5 h-5 rounded-full bg-slate-800 text-[10px] font-mono flex items-center justify-center text-slate-300">
                        {idx + 1}
                      </span>
                      <span className="font-semibold text-white">{req.provider}</span>
                      <span className="text-slate-400 font-mono">[{req.fields_requested.join(", ")}]</span>
                      <ArrowRight className="w-3 h-3 text-slate-600" />
                      <span className="text-cyan-400 font-mono">found [{req.fields_returned.join(", ")}]</span>
                    </div>

                    <div className="flex items-center space-x-4 font-mono text-slate-400">
                      <span>{req.latency_ms}ms</span>
                      <span className="text-cyan-300 font-semibold">${Number(req.cost).toFixed(3)}</span>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Enriched Attributes Result */}
            <div className="space-y-2 pt-2">
              <span className="text-[11px] text-slate-500 font-mono uppercase">Final Normalized Profile</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {simResult.attributes.map((attr: any) => (
                  <div key={attr.id} className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs">
                    <span className="text-[10px] font-mono uppercase text-slate-500 block">{attr.field}</span>
                    <span className="text-sm font-semibold text-white block truncate mt-0.5">{attr.value}</span>
                    <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-900 text-[10px] text-slate-400">
                      <span>{attr.source}</span>
                      <span className="text-cyan-400 font-mono">{(Number(attr.confidence) * 100).toFixed(0)}% conf</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

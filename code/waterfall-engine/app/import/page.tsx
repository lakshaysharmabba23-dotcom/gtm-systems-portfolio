"use client";

import { withBase } from "@/lib/base-path";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  UploadCloud,
  CheckCircle2,
  AlertCircle,
  Play,
  Sparkles,
  Zap,
  Info
} from "lucide-react";
import { parseCSV, mapRowsToContacts, ColumnMapping } from "@/lib/utils/csv";
import { EnrichmentField } from "@/lib/types";

export default function ImportPage() {
  const router = useRouter();

  const [csvContent, setCsvContent] = useState("");
  const [headers, setHeaders] = useState<string[]>([]);
  const [previewRows, setPreviewRows] = useState<Record<string, string>[]>([]);
  const [totalParsedRows, setTotalParsedRows] = useState(0);
  const [columnMapping, setColumnMapping] = useState<ColumnMapping>({});

  const [selectedFields, setSelectedFields] = useState<EnrichmentField[]>([
    "email",
    "phone",
    "title",
    "linkedin_url",
  ]);

  const [runName, setRunName] = useState("Target Prospect Enrichment Batch");
  const [maxBudget, setMaxBudget] = useState("10.00");
  const [maxCostPerContact, setMaxCostPerContact] = useState("0.10");
  const [contactCap, setContactCap] = useState<string>("25");

  const [isProcessing, setIsProcessing] = useState(false);
  const [progressMsg, setProgressMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const processCsvText = (text: string) => {
    try {
      setErrorMsg("");
      setCsvContent(text);

      if (!text.trim()) {
        setHeaders([]);
        setPreviewRows([]);
        setTotalParsedRows(0);
        setColumnMapping({});
        return;
      }

      const parsed = parseCSV(text);
      setHeaders(parsed.headers);
      setPreviewRows(parsed.previewRows);
      setTotalParsedRows(parsed.totalRows);
      setColumnMapping(parsed.suggestedMapping);
    } catch (err: any) {
      setErrorMsg(`Failed to parse input: ${err.message}`);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      processCsvText(text);
    };
    reader.readAsText(file);
  };

  const loadSampleDataset = async () => {
    try {
      const res = await fetch(withBase("/sample-contacts.csv"));
      if (res.ok) {
        const text = await res.text();
        processCsvText(text);
      } else {
        pasteQuickSample();
      }
    } catch {
      pasteQuickSample();
    }
  };

  const pasteQuickSample = () => {
    const quickSample = `Elena Vance, Novatech Labs, novatech.ai
Marcus Chen, Synthetix Labs, synthetix.io
Sophia Kowalski, Apexscale Labs, apexscale.dev`;
    processCsvText(quickSample);
  };

  const pasteNorthwindContact = () => {
    processCsvText("jordan, ellis, northwind");
  };

  const toggleField = (field: EnrichmentField) => {
    if (selectedFields.includes(field)) {
      if (selectedFields.length === 1) return;
      setSelectedFields(selectedFields.filter((f) => f !== field));
    } else {
      setSelectedFields([...selectedFields, field]);
    }
  };

  // Preview how many contacts are valid right now
  let parsedContactsCount = 0;
  if (totalParsedRows > 0) {
    const parsed = parseCSV(csvContent);
    const { contacts } = mapRowsToContacts(parsed.rows, columnMapping);
    parsedContactsCount = contacts.length;
  }

  const effectiveCount = contactCap === "all" ? parsedContactsCount : Math.min(parsedContactsCount, parseInt(contactCap, 10) || 25);
  const canExecute = !isProcessing && parsedContactsCount > 0;

  const startEnrichment = async () => {
    if (parsedContactsCount === 0) {
      setErrorMsg("Please enter or paste at least one contact above.");
      return;
    }

    try {
      setIsProcessing(true);
      setErrorMsg("");
      setProgressMsg("Validating contact schema & auto-mapping...");

      const parsed = parseCSV(csvContent);
      let { contacts, malformedCount } = mapRowsToContacts(parsed.rows, columnMapping);

      if (contacts.length === 0) {
        setErrorMsg("No valid contacts found. Please check names or domains.");
        setIsProcessing(false);
        return;
      }

      // Apply Testing Cap
      if (contactCap !== "all") {
        const capNum = parseInt(contactCap, 10);
        if (!isNaN(capNum) && capNum > 0) {
          contacts = contacts.slice(0, capNum);
        }
      }

      setProgressMsg(`Enriching ${contacts.length} contacts across waterfall cascade...`);

      const payload = {
        name: runName || "Batch Enrichment Run",
        required_fields: selectedFields,
        contacts,
        max_budget: parseFloat(maxBudget) || 10.0,
        max_cost_per_contact: parseFloat(maxCostPerContact) || 0.10,
      };

      const res = await fetch(withBase("/api/runs"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Batch execution failed");
      }

      const data = await res.json();
      setProgressMsg("Complete! Redirecting to run breakdown...");
      router.push(`/runs/${data.run.id}`);
    } catch (err: any) {
      setErrorMsg(err.message);
      setIsProcessing(false);
    }
  };

  const availableFields: { id: EnrichmentField; label: string; desc: string }[] = [
    { id: "email", label: "Email Address", desc: "Waterfall discovery + deliverability check" },
    { id: "phone", label: "Direct Phone", desc: "Corporate & mobile direct dials" },
    { id: "title", label: "Job Title", desc: "Standardized seniority & role" },
    { id: "linkedin_url", label: "LinkedIn Profile", desc: "Verified member URL" },
    { id: "company", label: "Company Name", desc: "Official account entity" },
    { id: "company_domain", label: "Company Domain", desc: "Root website domain" },
    { id: "industry", label: "Industry", desc: "Vertical & sector" },
    { id: "employee_count", label: "Employee Count", desc: "Headcount band" },
  ];

  return (
    <div className="space-y-8 max-w-5xl mx-auto">
      <div>
        <h1 className="text-3xl font-extrabold text-white tracking-tight">Batch Enrichment Ingestion</h1>
        <p className="mt-1 text-slate-400 text-sm">
          Paste 2–3 names or upload a CSV. The engine automatically parses names, splits columns, and maps fields with zero manual effort.
        </p>
      </div>

      {/* Demo vs Paid Provider Transparency Banner */}
      <div className="p-4 rounded-2xl border border-cyan-500/20 bg-gradient-to-r from-cyan-950/40 to-slate-900/60 flex items-start space-x-3.5">
        <div className="w-7 h-7 rounded-lg bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center flex-shrink-0 text-cyan-400 mt-0.5">
          <Sparkles className="w-4 h-4" />
        </div>
        <div className="text-xs space-y-1">
          <div className="flex items-center space-x-2">
            <span className="font-bold text-white uppercase tracking-wider text-[11px]">Enrichment Engine Execution Mode:</span>
            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              Deterministic Waterfall Simulation Active
            </span>
          </div>
          <p className="text-slate-300 leading-relaxed">
            Running with zero credit cost using simulated multi-vendor cascading (DataScout → FirmographicPulse → ExecutiveGraph) and ground-truth verified profiles.
            Live API adapters for Apollo, Prospeo, and LeadMagic are pre-wired and activate automatically when paid API keys are configured in <code className="text-cyan-300 font-mono">.env</code>.
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-300 text-sm flex items-center space-x-2">
          <AlertCircle className="w-5 h-5 flex-shrink-0 text-rose-400" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Step 1: Upload or Paste Contact Data */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center space-x-3">
            <span className="w-7 h-7 rounded-full bg-cyan-500/20 text-cyan-400 font-bold flex items-center justify-center text-xs">
              1
            </span>
            <div>
              <h2 className="text-base font-bold text-white">Enter or Paste Contacts</h2>
              <p className="text-xs text-slate-400">Type any format: e.g. "Full Name, Company" or "Full Name, Domain"</p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={pasteNorthwindContact}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 text-blue-300 text-xs font-semibold transition-colors"
              title="Test enterprise executive: Jordan Ellis (CEO at Northwind)"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Test Jordan Ellis (Northwind)</span>
            </button>

            <button
              type="button"
              onClick={pasteQuickSample}
              className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-lg bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 text-cyan-300 text-xs font-semibold transition-colors"
            >
              <Zap className="w-3.5 h-3.5 fill-current" />
              <span>Paste 3 Quick Contacts</span>
            </button>

            <button
              type="button"
              onClick={loadSampleDataset}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/30 text-indigo-300 text-xs font-semibold transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Load 100 Contacts Seed</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-300 uppercase tracking-wider block">
                Direct Text / Name Input
              </span>
              <span className="text-[11px] text-cyan-400 font-mono">Auto-detects format</span>
            </div>
            <textarea
              rows={5}
              value={csvContent}
              onChange={(e) => processCsvText(e.target.value)}
              placeholder="Elena Vance, Novatech Labs, novatech.ai&#10;Marcus Chen, Synthetix Labs, synthetix.io&#10;David Sterling, Vertexflow Labs, vertexflow.co"
              className="w-full bg-slate-950 border border-slate-700/80 rounded-xl p-3 text-xs font-mono text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-400 shadow-inner"
            />
          </div>

          <label className="border-2 border-dashed border-slate-800 hover:border-cyan-500/50 rounded-xl p-6 flex flex-col items-center justify-center cursor-pointer transition-colors group bg-slate-950/40">
            <UploadCloud className="w-9 h-9 text-slate-500 group-hover:text-cyan-400 transition-colors mb-2" />
            <span className="text-sm font-semibold text-slate-200">Or Upload a CSV file</span>
            <span className="text-xs text-slate-500 mt-1 text-center">Drag and drop or click to browse CSV from computer</span>
            <input type="file" accept=".csv" onChange={handleFileUpload} className="hidden" />
          </label>
        </div>

        {totalParsedRows > 0 && (
          <div className="flex items-center space-x-2 text-xs text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-3 py-2 rounded-lg">
            <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
            <span>
              Detected <strong>{totalParsedRows} records</strong> with automatic field mapping. Ready to run!
            </span>
          </div>
        )}
      </div>

      {/* Step 2: Auto-Detected Column Mapping & Preview */}
      {headers.length > 0 && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <span className="w-7 h-7 rounded-full bg-cyan-500/20 text-cyan-400 font-bold flex items-center justify-center text-xs">
                2
              </span>
              <div>
                <h2 className="text-base font-bold text-white">Auto-Mapped Columns</h2>
                <p className="text-xs text-slate-400">Everything is mapped automatically. You can tweak if desired.</p>
              </div>
            </div>

            <span className="text-xs font-mono text-emerald-400 px-2.5 py-1 rounded bg-emerald-500/10 border border-emerald-500/20">
              ✓ Auto-Mapped
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { key: "full_name", label: "Full Name (Auto-split)" },
              { key: "first_name", label: "First Name" },
              { key: "last_name", label: "Last Name" },
              { key: "company", label: "Company" },
              { key: "company_domain", label: "Company Domain" },
              { key: "email", label: "Email" },
              { key: "phone", label: "Phone" },
              { key: "title", label: "Job Title" },
            ].map(({ key, label }) => (
              <div key={key} className="bg-slate-950 p-2.5 rounded-xl border border-slate-800">
                <label className="text-[11px] font-mono text-slate-400 block mb-1 font-semibold truncate">
                  {label}
                </label>
                <select
                  value={(columnMapping as any)[key] || ""}
                  onChange={(e) => setColumnMapping({ ...columnMapping, [key]: e.target.value || undefined })}
                  className="w-full bg-slate-900 border border-slate-700/80 rounded-lg px-2 py-1.5 text-xs text-cyan-300 font-mono focus:outline-none focus:border-cyan-500"
                >
                  <option value="">-- None --</option>
                  {headers.map((h) => (
                    <option key={h} value={h}>{h}</option>
                  ))}
                </select>
              </div>
            ))}
          </div>

          {/* Row Preview Table */}
          {previewRows.length > 0 && (
            <div className="space-y-2 pt-2">
              <span className="text-xs font-semibold uppercase text-slate-400">Preview</span>
              <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 bg-slate-900/50 text-slate-400">
                      {headers.map((h) => (
                        <th key={h} className="p-2.5 font-medium font-mono">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 font-mono text-slate-300">
                    {previewRows.map((r, i) => (
                      <tr key={i} className="hover:bg-slate-900/30">
                        {headers.map((h) => (
                          <td key={h} className="p-2.5 truncate max-w-[180px]">{r[h]}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Step 3: Required Fields & Budget/Cap Guardrails */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 space-y-6">
        <div className="flex items-center space-x-3">
          <span className="w-7 h-7 rounded-full bg-cyan-500/20 text-cyan-400 font-bold flex items-center justify-center text-xs">
            3
          </span>
          <div>
            <h2 className="text-base font-bold text-white">Target Fields & Testing Cap</h2>
            <p className="text-xs text-slate-400">Choose what fields to discover and limit how many records to test</p>
          </div>
        </div>

        {/* Fields Selector */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {availableFields.map((f) => {
            const isSelected = selectedFields.includes(f.id);
            return (
              <div
                key={f.id}
                onClick={() => toggleField(f.id)}
                className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                  isSelected
                    ? "bg-cyan-500/10 border-cyan-500/40 shadow-sm shadow-cyan-500/10"
                    : "bg-slate-950 border-slate-800 hover:border-slate-700 opacity-60"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white">{f.label}</span>
                  <div className={`w-4 h-4 rounded flex items-center justify-center text-[10px] ${
                    isSelected ? "bg-cyan-500 text-slate-950 font-bold" : "border border-slate-700"
                  }`}>
                    {isSelected && "✓"}
                  </div>
                </div>
                <p className="text-[11px] text-slate-400 mt-1 leading-snug">{f.desc}</p>
              </div>
            );
          })}
        </div>

        {/* Configuration Parameters + Testing Cap */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-slate-800">
          <div>
            <label className="text-xs font-semibold text-slate-300 block mb-1.5">Run Label</label>
            <input
              type="text"
              value={runName}
              onChange={(e) => setRunName(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-cyan-500"
            />
          </div>

          {/* Testing Row Cap */}
          <div>
            <label className="text-xs font-semibold text-cyan-400 block mb-1.5 flex items-center space-x-1">
              <span>Testing Row Cap:</span>
            </label>
            <select
              value={contactCap}
              onChange={(e) => setContactCap(e.target.value)}
              className="w-full bg-slate-950 border border-cyan-500/50 rounded-lg px-3 py-2 text-sm text-slate-100 font-semibold focus:outline-none focus:border-cyan-400 cursor-pointer"
            >
              <option value="25">Cap at 25 contacts (Safe test)</option>
              <option value="50">Cap at 50 contacts</option>
              <option value="75">Cap at 75 contacts</option>
              <option value="100">Cap at 100 contacts</option>
              <option value="all">All contacts (No row cap)</option>
            </select>
            <span className="text-[10px] text-slate-400 mt-1 block">Prevents credit burn during testing</span>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-300 block mb-1.5">Max Run Budget ($)</label>
            <div className="relative">
              <span className="absolute left-3 top-2 text-slate-500 text-sm">$</span>
              <input
                type="number"
                step="0.5"
                value={maxBudget}
                onChange={(e) => setMaxBudget(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-7 pr-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-cyan-500 font-mono"
              />
            </div>
            <span className="text-[10px] text-slate-500 mt-1 block">Stops if total vendor spend reaches cap</span>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-300 block mb-1.5">Max Cost / Contact ($)</label>
            <div className="relative">
              <span className="absolute left-3 top-2 text-slate-500 text-sm">$</span>
              <input
                type="number"
                step="0.01"
                value={maxCostPerContact}
                onChange={(e) => setMaxCostPerContact(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-7 pr-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-cyan-500 font-mono"
              />
            </div>
            <span className="text-[10px] text-slate-500 mt-1 block">Caps expensive individual queries</span>
          </div>
        </div>

        {/* Action Button */}
        <div className="pt-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="text-xs">
            {isProcessing ? (
              <span className="text-cyan-400 flex items-center space-x-2">
                <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-ping" />
                <span>{progressMsg}</span>
              </span>
            ) : canExecute ? (
              <span className="text-emerald-400 flex items-center space-x-1.5">
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  Ready to execute on <strong className="text-white font-mono">{effectiveCount}</strong> contact(s).
                </span>
              </span>
            ) : (
              <span className="text-amber-400 flex items-center space-x-1.5">
                <Info className="w-4 h-4" />
                <span>Enter names or companies above (or click "Paste 3 Quick Contacts") to enable.</span>
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={!canExecute}
            onClick={startEnrichment}
            className={`px-8 py-3.5 rounded-xl font-bold text-sm flex items-center space-x-2 shadow-lg transition-all ${
              canExecute
                ? "bg-gradient-to-r from-cyan-500 via-indigo-600 to-indigo-700 hover:from-cyan-400 hover:to-indigo-500 text-white shadow-cyan-500/25 hover:scale-[1.02] cursor-pointer"
                : "bg-slate-800 text-slate-500 border border-slate-700/50 cursor-not-allowed opacity-60"
            }`}
          >
            <Play className="w-4 h-4 fill-current" />
            <span>
              {isProcessing
                ? "Processing Waterfall..."
                : canExecute
                ? `Execute Waterfall (${effectiveCount} Contacts)`
                : "Enter Contacts to Run"}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}

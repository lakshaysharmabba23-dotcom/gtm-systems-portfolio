"use client";

import { withBase } from "@/lib/base-path";
import { useState } from "react";
import type { ICPDraft, ICPResearchSource } from "@/lib/icp-research";
import { Spinner } from "@/components/Spinner";

const FIELD_IDS: Record<keyof ICPDraft, string> = {
  target_industries: "field-target_industries",
  excluded_industries: "field-excluded_industries",
  min_employees: "field-min_employees",
  max_employees: "field-max_employees",
  target_geographies: "field-target_geographies",
  min_funding_usd: "field-min_funding_usd",
  target_job_titles: "field-target_job_titles",
  required_technologies: "field-required_technologies",
};

/** Writes the draft into the form below so the owner can edit it. Uses the
 * native value setter so React's controlled inputs notice the change. */
function applyDraftToForm(draft: ICPDraft) {
  for (const [key, id] of Object.entries(FIELD_IDS) as Array<[keyof ICPDraft, string]>) {
    const el = document.getElementById(id) as HTMLInputElement | null;
    if (!el) continue;
    const value = draft[key];
    el.value = Array.isArray(value) ? value.join(", ") : value === null ? "" : String(value);
  }
}

export default function ResearchPanel() {
  const [companyName, setCompanyName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<string | null>(null);
  const [mode, setMode] = useState<"ai" | "heuristic" | null>(null);
  const [sources, setSources] = useState<ICPResearchSource[]>([]);

  async function run(e: React.FormEvent) {
    e.preventDefault();
    if (!companyName.trim()) return;
    setLoading(true);
    setError(null);
    setSummary(null);
    try {
      const res = await fetch(withBase("/api/icp-research"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ company_name: companyName.trim() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Research failed");
      applyDraftToForm(json.draft);
      setSummary(json.summary);
      setMode(json.mode);
      setSources(json.sources ?? []);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={run} className="card p-6 md:p-8">
      <label htmlFor="research-company" className="font-display text-2xl">
        Start from a company you already sell to
      </label>
      <p className="mt-1 text-sm leading-relaxed text-muted">
        Enter one of your best customers. We read their public customer and pricing pages and draft the fields below for you to edit. Nothing is saved until
        you press Save.
      </p>
      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
        <input
          id="research-company"
          value={companyName}
          onChange={(e) => setCompanyName(e.target.value)}
          placeholder="e.g. Stripe"
          className="input"
          autoComplete="off"
        />
        <button type="submit" disabled={loading || !companyName.trim()} className="btn-quiet sm:w-40">
          {loading && <Spinner />}
          {loading ? "Reading…" : "Draft criteria"}
        </button>
      </div>
      {error && <p className="mt-3 text-sm text-danger">{error}</p>}
      {summary && (
        <div className="mt-5 border-t border-line pt-4 text-sm leading-relaxed text-muted">
          <span className={mode === "ai" ? "font-medium text-accent" : "font-medium text-warn"}>
            {mode === "ai" ? "AI draft" : "Keyword draft"}
          </span>{" "}
          — {summary}
          {sources.length > 0 && (
            <p className="mt-2 text-faint">
              Read {sources.length} pages, including{" "}
              {sources.slice(0, 3).map((s, i) => (
                <a key={i} href={s.url} target="_blank" rel="noopener noreferrer" className="link mr-2">
                  {new URL(s.url).hostname}
                </a>
              ))}
            </p>
          )}
        </div>
      )}
    </form>
  );
}

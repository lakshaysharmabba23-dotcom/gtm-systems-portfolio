"use client";

import { useActionState, useState } from "react";
import { saveICPConfig, type SaveState } from "@/lib/icp-actions";
import type { ICPConfig } from "@/lib/types";
import { Spinner } from "@/components/Spinner";

function Field({ label, name, defaultValue, hint, inputMode }: { label: string; name: string; defaultValue: string; hint?: string; inputMode?: "numeric" }) {
  return (
    <div>
      <label htmlFor={`field-${name}`} className="text-sm font-medium">
        {label}
      </label>
      <input id={`field-${name}`} name={name} defaultValue={defaultValue} inputMode={inputMode} className="input mt-1.5" autoComplete="off" />
      {hint && <p className="mt-1.5 text-[13px] text-faint">{hint}</p>}
    </div>
  );
}

const WEIGHTS = [
  ["industry", "Industry"],
  ["employee", "Company size"],
  ["geography", "Location"],
  ["funding", "Funding"],
  ["technology", "Tech stack"],
  ["signal_strength", "Signal strength"],
  ["signal_recency", "Recency"],
] as const;

export function IcpForm({ icp, canSave }: { icp: ICPConfig; canSave: boolean }) {
  const [state, action, pending] = useActionState<SaveState | null, FormData>(saveICPConfig, null);
  const [weights, setWeights] = useState<Record<string, number>>({ ...icp.weights });
  const total = Object.values(weights).reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0);
  const list = (v: string[]) => v.join(", ");

  return (
    <form action={action} className="flex flex-col gap-10">
      <section className="card grid gap-x-8 gap-y-6 p-6 md:grid-cols-2 md:p-8">
        <div className="md:col-span-2">
          <h2 className="font-display text-2xl">Who you sell to</h2>
          <p className="mt-1 text-sm text-muted">Leave a field empty to accept anything. Separate several values with commas.</p>
        </div>
        <Field label="Target industries" name="target_industries" defaultValue={list(icp.target_industries)} hint="e.g. SaaS, Fintech" />
        <Field label="Industries to exclude" name="excluded_industries" defaultValue={list(icp.excluded_industries)} />
        <Field label="Fewest employees" name="min_employees" defaultValue={icp.min_employees?.toString() ?? ""} inputMode="numeric" />
        <Field label="Most employees" name="max_employees" defaultValue={icp.max_employees?.toString() ?? ""} inputMode="numeric" />
        <Field label="Target countries or regions" name="target_geographies" defaultValue={list(icp.target_geographies)} />
        <Field label="Minimum funding raised (USD)" name="min_funding_usd" defaultValue={icp.min_funding_usd?.toString() ?? ""} inputMode="numeric" />
        <div className="md:col-span-2">
          <Field
            label="Technologies they should use"
            name="required_technologies"
            defaultValue={list(icp.required_technologies)}
            hint="Checked against the tools detected on each company's own website."
          />
        </div>
      </section>

      <section className="card p-6 md:p-8">
        <h2 className="font-display text-2xl">How much each thing counts</h2>
        <p className="mt-1 text-sm text-muted">
          The score is plain arithmetic on these weights — no AI involved — so you can always see why an account ranked where it did.
        </p>
        <div className="mt-6 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4">
          {WEIGHTS.map(([key, label]) => (
            <div key={key}>
              <label htmlFor={`w_${key}`} className="text-sm font-medium">
                {label}
              </label>
              <input
                id={`w_${key}`}
                name={`w_${key}`}
                type="number"
                min={0}
                max={100}
                value={Number.isFinite(weights[key]) ? weights[key] : ""}
                onChange={(e) => setWeights({ ...weights, [key]: e.target.value === "" ? NaN : Number(e.target.value) })}
                className="input tnum mt-1.5 font-mono"
              />
            </div>
          ))}
          <div className="flex flex-col justify-end">
            <div className={`tnum rounded-xl px-3.5 py-2.5 text-sm ${total === 100 ? "bg-accent-soft text-accent" : "bg-danger-soft text-danger"}`}>
              Total <span className="font-mono font-medium">{total}</span> / 100
            </div>
          </div>
        </div>
        <div className="mt-6 max-w-xs">
          <Field label="Qualify at this score or higher" name="qualification_threshold" defaultValue={String(icp.qualification_threshold)} inputMode="numeric" />
        </div>
        <input type="hidden" name="name" value={icp.name} />
      </section>

      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" disabled={!canSave || pending || total !== 100} className="btn-primary">
          {pending && <Spinner />}
          Save changes
        </button>
        <p role="status" aria-live="polite" className={`text-sm ${state?.ok ? "text-accent" : "text-danger"}`}>
          {state?.message}
        </p>
        {!canSave && <p className="text-sm text-muted">Connect a database to save changes. This is the sample profile.</p>}
      </div>
    </form>
  );
}

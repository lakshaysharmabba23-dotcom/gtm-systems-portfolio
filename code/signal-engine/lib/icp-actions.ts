"use server";

import { revalidatePath } from "next/cache";
import type { ICPConfig } from "@/lib/types";
import { isSupabaseConfigured, supabaseAdmin } from "@/lib/supabase";
import { isAdmin } from "@/lib/auth-server";

function splitList(value: FormDataEntryValue | null): string[] {
  return String(value ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function numOrNull(value: FormDataEntryValue | null): number | null {
  const n = Number(value);
  return value === null || value === "" || Number.isNaN(n) ? null : n;
}

export interface SaveState {
  ok: boolean;
  message: string;
}

const WEIGHT_FIELDS = [
  ["industry", "w_industry"],
  ["employee", "w_employee"],
  ["geography", "w_geography"],
  ["funding", "w_funding"],
  ["technology", "w_technology"],
  ["signal_strength", "w_signal_strength"],
  ["signal_recency", "w_signal_recency"],
] as const;

export async function saveICPConfig(_prev: SaveState | null, formData: FormData): Promise<SaveState> {
  if (!(await isAdmin())) return { ok: false, message: "Sign in as the owner to change the ICP." };
  if (!isSupabaseConfigured()) {
    return { ok: false, message: "No database is connected, so this can't be saved. Add the Supabase keys first." };
  }

  const weights = {} as ICPConfig["weights"];
  for (const [key, field] of WEIGHT_FIELDS) {
    const n = Number(formData.get(field));
    if (!Number.isFinite(n) || n < 0 || n > 100) {
      return { ok: false, message: `The ${key.replace("_", " ")} weight must be a number from 0 to 100.` };
    }
    weights[key] = n;
  }
  const total = Object.values(weights).reduce((a, b) => a + b, 0);
  if (Math.abs(total - 100) > 0.01) {
    return { ok: false, message: `The weights add up to ${total}. They need to total exactly 100.` };
  }

  const threshold = Number(formData.get("qualification_threshold"));
  if (!Number.isFinite(threshold) || threshold < 0 || threshold > 100) {
    return { ok: false, message: "The qualification threshold must be a number from 0 to 100." };
  }
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return { ok: false, message: "Give the profile a name." };

  const config = {
    name,
    target_industries: splitList(formData.get("target_industries")),
    excluded_industries: splitList(formData.get("excluded_industries")),
    min_employees: numOrNull(formData.get("min_employees")),
    max_employees: numOrNull(formData.get("max_employees")),
    target_geographies: splitList(formData.get("target_geographies")),
    min_funding_usd: numOrNull(formData.get("min_funding_usd")),
    target_job_titles: splitList(formData.get("target_job_titles")),
    required_technologies: splitList(formData.get("required_technologies")),
    weights,
    qualification_threshold: threshold,
    updated_at: new Date().toISOString(),
  };

  const { error } = await supabaseAdmin().from("icp_configs").upsert(config, { onConflict: "name" });
  revalidatePath("/icp");
  return error ? { ok: false, message: error.message } : { ok: true, message: "Saved. The next run will score against this." };
}

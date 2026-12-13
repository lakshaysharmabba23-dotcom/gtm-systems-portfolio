import { randomUUID } from "node:crypto";
import type { JobRun, JobStatus } from "@/lib/types";
import { isSupabaseConfigured, supabaseAdmin } from "@/lib/supabase";

/** In-memory fallback for observability when Supabase isn't configured —
 * lets `npm run pipeline` still print a run summary in pure dry-run mode. */
const memoryRuns: JobRun[] = [];

export async function startJobRun(job: string): Promise<string> {
  const run_id = randomUUID();
  const run: JobRun = {
    run_id,
    job,
    started_at: new Date().toISOString(),
    finished_at: null,
    status: "running",
    records_processed: 0,
    records_created: 0,
    records_skipped: 0,
    errors: [],
  };

  if (isSupabaseConfigured()) {
    await supabaseAdmin().from("job_runs").insert({
      run_id,
      job,
      started_at: run.started_at,
      status: run.status,
    });
  } else {
    memoryRuns.unshift(run);
  }
  return run_id;
}

export interface JobRunFinish {
  status: JobStatus;
  records_processed: number;
  records_created: number;
  records_skipped: number;
  errors: Array<{ message: string; context?: string }>;
}

export async function finishJobRun(run_id: string, finish: JobRunFinish): Promise<void> {
  const finished_at = new Date().toISOString();

  if (isSupabaseConfigured()) {
    await supabaseAdmin()
      .from("job_runs")
      .update({ finished_at, ...finish })
      .eq("run_id", run_id);
  } else {
    const run = memoryRuns.find((r) => r.run_id === run_id);
    if (run) Object.assign(run, { finished_at, ...finish });
  }
}

export async function listRecentJobRuns(limit = 20): Promise<JobRun[]> {
  if (isSupabaseConfigured()) {
    const { data, error } = await supabaseAdmin()
      .from("job_runs")
      .select("*")
      .order("started_at", { ascending: false })
      .limit(limit);
    if (error) throw error;
    return (data ?? []) as JobRun[];
  }
  return memoryRuns.slice(0, limit);
}

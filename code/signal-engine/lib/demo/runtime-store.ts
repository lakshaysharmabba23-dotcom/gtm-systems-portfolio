import type { DemoAccount } from "@/lib/demo/seed-data";

/** In-memory store for companies the pipeline actually ingests in this
 * process when Supabase isn't configured — same "good enough for one dev
 * process, not durable across restarts" pattern as run-tracker's
 * memoryRuns. Without this, a direct-ingestion run in demo mode computed
 * a real score and why-now and then threw both away: the UI said
 * "success" and nothing ever appeared on /accounts. */
const runtimeAccounts: DemoAccount[] = [];

export function upsertRuntimeAccount(account: DemoAccount): void {
  const idx = runtimeAccounts.findIndex((a) => a.company.id === account.company.id);
  if (idx >= 0) runtimeAccounts[idx] = account;
  else runtimeAccounts.unshift(account);
}

export function getRuntimeAccounts(): DemoAccount[] {
  return runtimeAccounts;
}

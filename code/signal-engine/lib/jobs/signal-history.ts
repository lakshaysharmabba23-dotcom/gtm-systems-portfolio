import type { NormalizedSignal } from "@/lib/types";
import { isSupabaseConfigured, supabaseAdmin } from "@/lib/supabase";
import { getRuntimeAccounts } from "@/lib/demo/runtime-store";

const HISTORY_LIMIT = 60;

const keyOf = (s: Pick<NormalizedSignal, "source_url" | "company_name">) => `${s.source_url}|${s.company_name.toLowerCase()}`;
const freshness = (s: NormalizedSignal) => new Date(s.published_at ?? s.detected_at).getTime();

export interface MergedSignals {
  /** This run's signals, with the original first-seen time restored for ones we'd already stored. */
  incoming: NormalizedSignal[];
  /** Signals in this run we had never stored before — the actual news. */
  added: NormalizedSignal[];
  /** Everything known about the company — history plus this run — newest first. */
  all: NormalizedSignal[];
}

/** A run only finds what is visible right now. Scoring on that alone would
 * forget last week's funding round the moment a later run happens to find
 * only a page change, and re-stamping every re-found signal as "detected
 * now" would keep old news looking fresh forever. So: restore the original
 * detected_at for signals we've seen before, and score on the union. */
export function mergeSignals(history: NormalizedSignal[], incoming: NormalizedSignal[]): MergedSignals {
  const seen = new Map(history.map((s) => [keyOf(s), s]));
  // The same article can come back from two queries or two sources. Postgres
  // refuses an upsert that names the same row twice, which would fail the
  // whole company, so repeats are dropped here (first one wins).
  const unique = [...new Map(incoming.map((s) => [keyOf(s), s])).values()];
  const added = unique.filter((s) => !seen.has(keyOf(s)));
  const restamped = unique.map((s) => {
    const prior = seen.get(keyOf(s));
    return prior ? { ...s, detected_at: prior.detected_at } : s;
  });

  const byKey = new Map(history.map((s) => [keyOf(s), s]));
  for (const s of restamped) byKey.set(keyOf(s), s);

  const all = [...byKey.values()].sort((a, b) => freshness(b) - freshness(a)).slice(0, HISTORY_LIMIT);
  return { incoming: restamped, added, all };
}

export async function loadSignalHistory(companyId: string): Promise<NormalizedSignal[]> {
  if (isSupabaseConfigured()) {
    const { data, error } = await supabaseAdmin()
      .from("signals")
      .select("*")
      .eq("company_id", companyId)
      .order("detected_at", { ascending: false })
      .limit(HISTORY_LIMIT);
    if (error) throw error;
    return (data ?? []) as NormalizedSignal[];
  }
  return getRuntimeAccounts().find((a) => a.company.id === companyId)?.signals ?? [];
}

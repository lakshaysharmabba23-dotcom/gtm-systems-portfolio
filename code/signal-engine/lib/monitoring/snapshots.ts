import { isSupabaseConfigured, supabaseAdmin } from "@/lib/supabase";

export interface PageSnapshot {
  url: string;
  lines: string[];
  fetched_at: string;
}

/** In-process fallback when Supabase isn't configured — same pattern as
 * the enrichment cache and run tracker. Doesn't survive a restart, so
 * change-watching only becomes meaningful over time with Supabase. */
const memory = new Map<string, PageSnapshot>();

const key = (domain: string, pageKey: string) => `${domain.toLowerCase()}|${pageKey}`;

export async function getSnapshot(domain: string, pageKey: string): Promise<PageSnapshot | null> {
  if (!isSupabaseConfigured()) return memory.get(key(domain, pageKey)) ?? null;

  const { data, error } = await supabaseAdmin()
    .from("page_snapshots")
    .select("url, content_lines, fetched_at")
    .eq("domain", domain.toLowerCase())
    .eq("page_key", pageKey)
    .maybeSingle();
  if (error || !data) return null;
  return {
    url: data.url as string,
    lines: (data.content_lines as string).split("\n"),
    fetched_at: data.fetched_at as string,
  };
}

export async function saveSnapshot(domain: string, pageKey: string, snapshot: PageSnapshot): Promise<void> {
  if (!isSupabaseConfigured()) {
    memory.set(key(domain, pageKey), snapshot);
    return;
  }
  const { error } = await supabaseAdmin()
    .from("page_snapshots")
    .upsert(
      {
        domain: domain.toLowerCase(),
        page_key: pageKey,
        url: snapshot.url,
        content_lines: snapshot.lines.join("\n"),
        fetched_at: snapshot.fetched_at,
      },
      { onConflict: "domain,page_key" }
    );
  if (error) {
    // Usually migration 0003 hasn't been run: without it nothing is remembered between scans.
    console.warn(`[page-watch] couldn't save snapshot for ${domain}/${pageKey}: ${error.message}`);
  }
}

export function _clearSnapshotsForTests(): void {
  memory.clear();
}

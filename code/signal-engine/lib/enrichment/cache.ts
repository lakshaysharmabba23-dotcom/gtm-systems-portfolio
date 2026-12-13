import type { CompanyEnrichment } from "@/lib/types";
import { isSupabaseConfigured, supabaseAdmin } from "@/lib/supabase";

const DEFAULT_TTL_DAYS = 30;

interface CacheRow {
  payload: CompanyEnrichment;
  expires_at: string;
}

/** In-memory fallback used whenever Supabase isn't configured (DEMO_MODE
 * or local testing) — same interface, so callers never branch on it. */
const memoryCache = new Map<string, CacheRow>();

function cacheKey(domain: string, provider: string): string {
  return `${provider}:${domain.toLowerCase()}`;
}

export async function getCachedEnrichment(
  domain: string,
  provider: string
): Promise<CompanyEnrichment | null> {
  const key = cacheKey(domain, provider);

  if (!isSupabaseConfigured()) {
    const hit = memoryCache.get(key);
    if (!hit) return null;
    if (new Date(hit.expires_at) < new Date()) {
      memoryCache.delete(key);
      return null;
    }
    return hit.payload;
  }

  const { data, error } = await supabaseAdmin()
    .from("enrichment_cache")
    .select("payload, expires_at")
    .eq("domain", domain.toLowerCase())
    .eq("provider", provider)
    .maybeSingle();
  if (error || !data) return null;
  if (new Date(data.expires_at as string) < new Date()) return null;
  return data.payload as CompanyEnrichment;
}

export async function saveEnrichmentCache(
  domain: string,
  provider: string,
  payload: CompanyEnrichment,
  ttlDays = DEFAULT_TTL_DAYS
): Promise<void> {
  const expiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000).toISOString();
  const key = cacheKey(domain, provider);

  if (!isSupabaseConfigured()) {
    memoryCache.set(key, { payload, expires_at: expiresAt });
    return;
  }

  await supabaseAdmin().from("enrichment_cache").upsert(
    {
      domain: domain.toLowerCase(),
      provider,
      payload,
      cost_usd: payload.cost_usd,
      expires_at: expiresAt,
    },
    { onConflict: "domain,provider" }
  );
}

/** Test-only: clears the in-memory cache between test cases. */
export function _clearMemoryCacheForTests(): void {
  memoryCache.clear();
}

import type { CompanyEnrichment, EnrichmentProvider } from "@/lib/types";
import { MockEnrichmentProvider } from "@/lib/enrichment/mock";
import { offlineEnrichmentProvider } from "@/lib/enrichment/none";
import { ApolloEnrichmentProvider } from "@/lib/enrichment/apollo";
import { getCachedEnrichment, saveEnrichmentCache } from "@/lib/enrichment/cache";

const PROVIDERS: Record<string, () => EnrichmentProvider> = {
  mock: () => offlineEnrichmentProvider(),
  apollo: () => new ApolloEnrichmentProvider(),
};

export function getEnrichmentProvider(): EnrichmentProvider {
  const name = process.env.ENRICHMENT_PROVIDER || "mock";
  const factory = PROVIDERS[name];
  if (!factory) {
    console.warn(`[enrichment] unknown ENRICHMENT_PROVIDER "${name}", falling back to mock`);
    return PROVIDERS.mock!();
  }
  return factory();
}

export interface EnrichmentOutcome {
  enrichment: CompanyEnrichment;
  from_cache: boolean;
}

/** Cache-first enrichment: checks Supabase (or the in-memory fallback) for
 * a valid cached result before calling the provider; saves the result
 * with provider + cost metadata afterward. */
export async function enrichCompanyCached(input: {
  company_name: string;
  domain: string | null;
}): Promise<EnrichmentOutcome> {
  const provider = getEnrichmentProvider();
  const domain = input.domain ?? `${input.company_name.toLowerCase().replace(/\s+/g, "")}.com`;

  const cached = await getCachedEnrichment(domain, provider.name);
  if (cached) {
    return { enrichment: cached, from_cache: true };
  }

  const enrichment = await provider.enrichCompany({ ...input, domain });
  await saveEnrichmentCache(domain, provider.name, enrichment);
  return { enrichment, from_cache: false };
}

export { MockEnrichmentProvider, ApolloEnrichmentProvider };

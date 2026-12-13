import type { CompanyEnrichment, EnrichmentProvider } from "@/lib/types";
import { DEMO_MODE } from "@/lib/supabase";
import { MockEnrichmentProvider } from "@/lib/enrichment/mock";

/** Says "unknown" for every firmographic field. Used instead of the mock
 * provider whenever the app is live (DEMO_MODE=false): the mock invents
 * a deterministic-but-fictional industry, headcount and funding for any
 * company, which is fine for the fictional demo dataset and misleading
 * next to real companies. Scoring already gives partial credit for
 * unknown fields, so an honest "unknown" just ranks on signals. */
export class NoneEnrichmentProvider implements EnrichmentProvider {
  name = "none";

  async enrichCompany(input: { company_name: string; domain: string | null }): Promise<CompanyEnrichment> {
    return {
      domain: input.domain ?? `${input.company_name.toLowerCase().replace(/[^a-z0-9]+/g, "")}.com`,
      employee_count: null,
      industry: null,
      country: null,
      region: null,
      funding_stage: null,
      total_funding_usd: null,
      technologies: [],
      provider: this.name,
      cost_usd: 0,
      fetched_at: new Date().toISOString(),
    };
  }
}

/** The free, offline provider: fictional-but-stable data in demo mode,
 * honest "unknown" everywhere else. */
export function offlineEnrichmentProvider(): EnrichmentProvider {
  return DEMO_MODE ? new MockEnrichmentProvider() : new NoneEnrichmentProvider();
}

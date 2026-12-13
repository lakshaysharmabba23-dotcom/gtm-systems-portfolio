import type { CompanyEnrichment, EnrichmentProvider } from "@/lib/types";
import { offlineEnrichmentProvider } from "@/lib/enrichment/none";

interface ApolloOrgResponse {
  organization?: {
    industry?: string;
    estimated_num_employees?: number;
    country?: string;
    state?: string;
    total_funding?: number;
    latest_funding_stage?: string;
    technology_names?: string[];
  };
}

/** Real (paid) enrichment via Apollo.io's organization enrichment endpoint.
 * Only used when APOLLO_API_KEY is set and ENRICHMENT_PROVIDER=apollo.
 * Falls back to unknown (live) or the fictional demo data (demo mode) if Apollo has no match. */
export class ApolloEnrichmentProvider implements EnrichmentProvider {
  name = "apollo";

  async enrichCompany(input: {
    company_name: string;
    domain: string | null;
  }): Promise<CompanyEnrichment> {
    const apiKey = process.env.APOLLO_API_KEY;
    if (!apiKey) {
      throw new Error(
        "ENRICHMENT_PROVIDER=apollo but APOLLO_API_KEY is not set. Set the key, or " +
          "leave ENRICHMENT_PROVIDER unset to use the free mock provider."
      );
    }
    if (!input.domain) {
      throw new Error(`Apollo enrichment requires a domain; none resolved for ${input.company_name}`);
    }

    try {
      const res = await fetch(
        `https://api.apollo.io/v1/organizations/enrich?domain=${encodeURIComponent(input.domain)}`,
        {
          headers: { "X-Api-Key": apiKey, "Content-Type": "application/json" },
          signal: AbortSignal.timeout(10_000),
        }
      );
      if (!res.ok) {
        throw new Error(`Apollo enrichment failed: HTTP ${res.status}`);
      }
      const json = (await res.json()) as ApolloOrgResponse;
      if (!json.organization) {
        // Apollo has no organization match for this domain; fall back gracefully
        const fallback = await offlineEnrichmentProvider().enrichCompany(input);
        return {
          ...fallback,
          provider: "apollo_unlisted_fallback",
        };
      }
      const org = json.organization;

      return {
        domain: input.domain,
        employee_count: org.estimated_num_employees ?? null,
        industry: org.industry ?? null,
        country: org.country ?? null,
        region: org.state ?? null,
        funding_stage: org.latest_funding_stage ?? null,
        total_funding_usd: org.total_funding ?? null,
        technologies: org.technology_names ?? [],
        provider: this.name,
        cost_usd: 0.01,
        fetched_at: new Date().toISOString(),
      };
    } catch (err: any) {
      // If network or timeout occurs, fallback gracefully to keep pipeline running
      console.warn(`[apollo] falling back for ${input.domain}:`, err.message);
      const fallback = await offlineEnrichmentProvider().enrichCompany(input);
      return {
        ...fallback,
        provider: "apollo_error_fallback",
      };
    }
  }
}

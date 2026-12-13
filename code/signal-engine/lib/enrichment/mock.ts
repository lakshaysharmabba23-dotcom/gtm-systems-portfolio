import type { CompanyEnrichment, EnrichmentProvider } from "@/lib/types";

const INDUSTRIES = ["SaaS", "Fintech", "HR Tech", "MarTech", "DevTools", "E-commerce"];
const COUNTRIES = ["United States", "United Kingdom", "Canada", "Germany", "India"];
const FUNDING_STAGES = ["Seed", "Series A", "Series B", "Series C", "Bootstrapped"];
const TECH_POOL = ["Salesforce", "HubSpot", "Segment", "Snowflake", "Stripe", "AWS", "Vercel"];

/** Deterministic hash so the same company always gets the same mock
 * enrichment — important for reproducible demos and cache tests. */
function hash(input: string): number {
  let h = 0;
  for (let i = 0; i < input.length; i++) {
    h = (h << 5) - h + input.charCodeAt(i);
    h |= 0;
  }
  return Math.abs(h);
}

function pick<T>(pool: T[], seed: number, offset: number): T {
  const idx = (seed + offset) % pool.length;
  return pool[idx] as T;
}

/** Free, deterministic, offline enrichment provider used whenever
 * ENRICHMENT_PROVIDER is unset or "mock" (the default). Clearly a
 * development-only stand-in — never presented as real company data. */
export class MockEnrichmentProvider implements EnrichmentProvider {
  name = "mock";

  async enrichCompany(input: {
    company_name: string;
    domain: string | null;
  }): Promise<CompanyEnrichment> {
    const seed = hash(input.domain ?? input.company_name);
    const techCount = 2 + (seed % 3);
    const technologies = Array.from(
      new Set(Array.from({ length: techCount }, (_, i) => pick(TECH_POOL, seed, i * 3)))
    );

    return {
      domain: input.domain ?? `${input.company_name.toLowerCase().replace(/\s+/g, "")}.com`,
      employee_count: 10 + (seed % 990),
      industry: pick(INDUSTRIES, seed, 0),
      country: pick(COUNTRIES, seed, 1),
      region: null,
      funding_stage: pick(FUNDING_STAGES, seed, 2),
      total_funding_usd: (seed % 50) * 1_000_000,
      technologies,
      provider: this.name,
      cost_usd: 0,
      fetched_at: new Date().toISOString(),
    };
  }
}

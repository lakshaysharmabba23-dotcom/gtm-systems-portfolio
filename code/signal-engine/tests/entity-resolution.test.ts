import { describe, expect, it } from "vitest";
import { resolveCompany, jaroWinkler } from "@/lib/ingestion/entity-resolution";
import type { Company, NormalizedSignal } from "@/lib/types";

function company(overrides: Partial<Company>): Company {
  return {
    id: "c1",
    name: "Acme Corp",
    domain: "acme.com",
    industry: null,
    employee_count: null,
    country: null,
    region: null,
    funding_stage: null,
    total_funding_usd: null,
    technologies: [],
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function signal(overrides: Partial<NormalizedSignal>): NormalizedSignal {
  return {
    company_name: "Acme Corp",
    domain: "acme.com",
    signal_type: "funding",
    signal_title: "Acme Corp raises $20M",
    signal_description: "",
    source_url: "https://example.com/a",
    source_name: "TechCrunch",
    detected_at: "2026-09-01T00:00:00.000Z",
    published_at: null,
    raw_data: {},
    ...overrides,
  };
}

describe("resolveCompany", () => {
  it("matches by exact domain first, highest confidence", () => {
    const known = [company({})];
    const result = resolveCompany(signal({ domain: "acme.com", company_name: "totally different name" }), known);
    expect(result.method).toBe("domain");
    expect(result.confidence).toBe(1);
    expect(result.company?.id).toBe("c1");
  });

  it("matches by exact normalized name when domains differ", () => {
    const known = [company({ domain: "different-domain.com" })];
    const result = resolveCompany(signal({ domain: "unrelated.com", company_name: "Acme" }), known);
    expect(result.method).toBe("exact_name");
    expect(result.company?.id).toBe("c1");
  });

  it("matches by fuzzy name for close misspelled variants", () => {
    const known = [company({ name: "Acmee Corp", domain: "different.com" })];
    const result = resolveCompany(signal({ domain: "unrelated.com", company_name: "Acme Corp" }), known);
    expect(result.method).toBe("fuzzy_name");
    expect(result.company?.id).toBe("c1");
  });

  it("treats 'Corporation' as the same suffix as 'Corp' (exact match, not fuzzy)", () => {
    const known = [company({ name: "Acme Corporation", domain: "different.com" })];
    const result = resolveCompany(signal({ domain: "unrelated.com", company_name: "Acme Corp" }), known);
    expect(result.method).toBe("exact_name");
    expect(result.company?.id).toBe("c1");
  });

  it("returns no match ('new') for an unrelated company", () => {
    const known = [company({})];
    const result = resolveCompany(
      signal({ domain: "globex.com", company_name: "Globex Industries" }),
      known
    );
    expect(result.method).toBe("new");
    expect(result.company).toBeNull();
  });

  it("prevents duplicate companies: two signals for the same company resolve to one record", () => {
    const known = [company({})];
    const s1 = resolveCompany(signal({ company_name: "Acme Corp", domain: "acme.com" }), known);
    const s2 = resolveCompany(signal({ company_name: "ACME CORP", domain: "acme.com" }), known);
    expect(s1.company?.id).toBe(s2.company?.id);
  });
});

describe("jaroWinkler", () => {
  it("returns 1 for identical strings", () => {
    expect(jaroWinkler("acme", "acme")).toBe(1);
  });

  it("returns a low score for unrelated strings", () => {
    expect(jaroWinkler("acme", "globex")).toBeLessThan(0.6);
  });
});

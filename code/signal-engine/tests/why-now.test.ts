import { describe, expect, it } from "vitest";
import { generateWhyNowDemo, type WhyNowEvidenceInput } from "@/lib/ai/why-now";
import type { Company, ScoreResult } from "@/lib/types";

function company(): Company {
  return {
    id: "c1",
    name: "Acme Corp",
    domain: "acme.com",
    industry: "SaaS",
    employee_count: 120,
    country: "United States",
    region: null,
    funding_stage: "Series A",
    total_funding_usd: 5_000_000,
    technologies: ["Salesforce"],
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
  };
}

function score(): ScoreResult {
  return {
    fit_score: 55,
    intent_score: 20,
    recency_score: 15,
    total_score: 90,
    qualified: true,
    reasons: [],
  };
}

const evidence: WhyNowEvidenceInput[] = [
  {
    claim: "Acme Corp raised a $20M Series B",
    source_url: "https://techcrunch.com/acme-raises-20m",
    source_name: "TechCrunch",
  },
  {
    claim: "Acme Corp is hiring 5 SDRs",
    source_url: "https://acme.com/careers",
    source_name: "Acme Careers",
  },
];

describe("generateWhyNowDemo", () => {
  it("produces a non-empty why_now grounded in the given evidence", async () => {
    const result = await generateWhyNowDemo(company(), score(), evidence);
    expect(result.why_now.length).toBeGreaterThan(0);
    expect(result.provider).toBe("demo");
    expect(result.cost_usd).toBe(0);
  });

  it("every returned evidence source_url is one of the input source_urls (no fabrication)", async () => {
    const result = await generateWhyNowDemo(company(), score(), evidence);
    const allowed = new Set(evidence.map((e) => e.source_url));
    expect(result.evidence.length).toBeGreaterThan(0);
    for (const e of result.evidence) {
      expect(allowed.has(e.source_url)).toBe(true);
    }
  });

  it("references the strongest (first) evidence claim in the why_now text", async () => {
    const result = await generateWhyNowDemo(company(), score(), evidence);
    expect(result.why_now).toContain("Series B");
  });
});

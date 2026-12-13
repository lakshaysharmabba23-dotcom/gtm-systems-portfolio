import { describe, expect, it } from "vitest";
import { normalizeSignal } from "@/lib/ingestion/normalize";
import type { NormalizedSignal, RawSignal } from "@/lib/types";

function raw(overrides: Partial<RawSignal>): RawSignal {
  return {
    source_name: "TechCrunch",
    title: "Acme Corp raises $20M Series B",
    description: "Acme Corp announced today it raised $20M.",
    url: "https://techcrunch.com/acme-raises-20m",
    published_at: "2026-09-01T00:00:00.000Z",
    raw_data: {},
    ...overrides,
  };
}

function expectNormalized(input: RawSignal): NormalizedSignal {
  const result = normalizeSignal(input);
  expect(result).not.toBeNull();
  return result as NormalizedSignal;
}

describe("normalizeSignal", () => {
  it("classifies a funding headline as signal_type funding", () => {
    const result = expectNormalized(raw({}));
    expect(result.signal_type).toBe("funding");
  });

  it("classifies a hiring headline as signal_type hiring", () => {
    const result = expectNormalized(
      raw({ title: "Globex is hiring SDRs", description: "We're hiring across the org." })
    );
    expect(result.signal_type).toBe("hiring");
  });

  it("classifies a leadership headline as signal_type leadership_change", () => {
    const result = expectNormalized(raw({ title: "Jane Doe joins as new CRO of Initech", description: "" }));
    expect(result.signal_type).toBe("leadership_change");
  });

  it("falls back to news_mention when nothing matches", () => {
    const result = expectNormalized(raw({ title: "Weekly roundup of startup news", description: "Various items." }));
    expect(result.signal_type).toBe("news_mention");
  });

  it("classifies an 'expands operations to' headline as signal_type expansion", () => {
    const result = expectNormalized(raw({ title: "Acme Corp Expands Operations to Germany", description: "" }));
    expect(result.signal_type).toBe("expansion");
  });

  it("classifies an 'announces partnership with' headline as signal_type tech_adoption", () => {
    const result = expectNormalized(raw({ title: "Acme Corp Announces Partnership With Stripe", description: "" }));
    expect(result.signal_type).toBe("tech_adoption");
  });

  it("extracts a company name and never returns empty", () => {
    const result = expectNormalized(raw({}));
    expect(result.company_name.length).toBeGreaterThan(0);
    expect(result.company_name).toContain("Acme");
  });

  it("uses watched_company from raw_data when present (scrape source)", () => {
    const result = expectNormalized(raw({ title: "New pricing page live", raw_data: { watched_company: "Linear" } }));
    expect(result.company_name).toBe("Linear");
  });

  it("never leaves signal_title or source_url empty", () => {
    const result = expectNormalized(raw({}));
    expect(result.signal_title).not.toBe("");
    expect(result.source_url).not.toBe("");
  });

  it("strips a capitalized trailing verb the headline regex can't tell from the name", () => {
    const result = expectNormalized(
      raw({ title: "Mintlify Raises Series B to Drive AI-Powered Growth", description: "" })
    );
    expect(result.company_name).toBe("Mintlify");
  });

  it("strips a multi-word capitalized verb phrase", () => {
    const result = expectNormalized(raw({ title: "Fifth Dimension Raises New Round", description: "" }));
    expect(result.company_name).toBe("Fifth Dimension");
  });

  it("rejects a headline that is pure generic filler with no real company (returns null)", () => {
    expect(normalizeSignal(raw({ title: "Series A Funding: 5 Ways to Get It", description: "" }))).toBeNull();
    expect(normalizeSignal(raw({ title: "What Is Series A Funding?", description: "" }))).toBeNull();
    expect(normalizeSignal(raw({ title: "Series B", description: "" }))).toBeNull();
  });

  it("does not reject a real single-word company name that happens to be short", () => {
    const result = expectNormalized(raw({ title: "Leap raises Series A led by USV", description: "" }));
    expect(result.company_name).toBe("Leap");
  });

  it("rejects known non-company phrases found live in production (places, people, events)", () => {
    expect(normalizeSignal(raw({ title: "Singapore opens new office in fintech hub", description: "" }))).toBeNull();
    expect(normalizeSignal(raw({ title: "Bill Gates appoints new VP of Sales at his foundation", description: "" }))).toBeNull();
    expect(normalizeSignal(raw({ title: "TechCrunch Disrupt announces $ million in funding for attendees", description: "" }))).toBeNull();
    expect(normalizeSignal(raw({ title: "Everyone is hiring SDRs this quarter", description: "" }))).toBeNull();
  });
});

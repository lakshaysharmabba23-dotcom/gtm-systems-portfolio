import { describe, expect, it } from "vitest";
import { scoreCompany, type ScoringSignalInput } from "@/lib/scoring/engine";
import type { Company, ICPConfig } from "@/lib/types";

function icp(overrides: Partial<ICPConfig> = {}): ICPConfig {
  return {
    id: "icp1",
    name: "default",
    target_industries: ["SaaS"],
    excluded_industries: ["Gambling"],
    min_employees: 10,
    max_employees: 500,
    target_geographies: ["United States"],
    min_funding_usd: 1_000_000,
    target_job_titles: [],
    required_technologies: ["Salesforce"],
    weights: {
      industry: 20,
      employee: 15,
      geography: 10,
      funding: 10,
      technology: 10,
      signal_strength: 20,
      signal_recency: 15,
    },
    qualification_threshold: 60,
    updated_at: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function company(overrides: Partial<Company> = {}): Company {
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
    technologies: ["Salesforce", "HubSpot"],
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function recentSignal(overrides: Partial<ScoringSignalInput> = {}): ScoringSignalInput[] {
  return [
    {
      signal_type: "funding",
      detected_at: new Date().toISOString(),
      published_at: new Date().toISOString(),
      ...overrides,
    },
  ];
}

describe("scoreCompany", () => {
  it("gives a strong-fit, recent-funding-signal company a high total score", () => {
    const result = scoreCompany(company(), recentSignal(), icp());
    expect(result.total_score).toBeGreaterThan(80);
    expect(result.qualified).toBe(true);
  });

  it("total_score is the sum of fit_score, intent_score, and recency_score", () => {
    const result = scoreCompany(company(), recentSignal(), icp());
    const sum = Number((result.fit_score + result.intent_score + result.recency_score).toFixed(2));
    expect(result.total_score).toBe(sum);
  });

  it("scores 0 for signal_strength and signal_recency when there are no signals", () => {
    const result = scoreCompany(company(), [], icp());
    const strength = result.reasons.find((r) => r.factor === "signal_strength")!;
    const recency = result.reasons.find((r) => r.factor === "signal_recency")!;
    expect(strength.points).toBe(0);
    expect(recency.points).toBe(0);
  });

  it("penalizes an excluded industry to zero industry points", () => {
    const result = scoreCompany(company({ industry: "Gambling" }), recentSignal(), icp());
    const industry = result.reasons.find((r) => r.factor === "industry")!;
    expect(industry.points).toBe(0);
  });

  it("gives partial credit (not zero) for unknown employee count", () => {
    const result = scoreCompany(company({ employee_count: null }), recentSignal(), icp());
    const employee = result.reasons.find((r) => r.factor === "employee")!;
    expect(employee.points).toBeGreaterThan(0);
    expect(employee.points).toBeLessThan(employee.max_points);
  });

  it("decays recency score for an old signal", () => {
    const oldDate = new Date(Date.now() - 120 * 24 * 60 * 60 * 1000).toISOString();
    const result = scoreCompany(
      company(),
      [{ signal_type: "funding", detected_at: oldDate, published_at: oldDate }],
      icp()
    );
    const recency = result.reasons.find((r) => r.factor === "signal_recency")!;
    expect(recency.points).toBeLessThan(icp().weights.signal_recency);
  });

  it("marks a company below the qualification_threshold as not qualified", () => {
    const result = scoreCompany(
      company({ industry: "Retail", employee_count: 5, country: "France", total_funding_usd: 0, technologies: [] }),
      [],
      icp()
    );
    expect(result.qualified).toBe(false);
  });

  it("every reason has an explanation and points within [0, max_points]", () => {
    const result = scoreCompany(company(), recentSignal(), icp());
    for (const reason of result.reasons) {
      expect(reason.explanation.length).toBeGreaterThan(0);
      expect(reason.points).toBeGreaterThanOrEqual(0);
      expect(reason.points).toBeLessThanOrEqual(reason.max_points);
    }
  });
});

describe("convergence bonus", () => {
  const sig = (signal_type: ScoringSignalInput["signal_type"], daysAgo: number): ScoringSignalInput => {
    const at = new Date(Date.now() - daysAgo * 86_400_000).toISOString();
    return { signal_type, detected_at: at, published_at: at };
  };
  const strength = (signals: ScoringSignalInput[]) =>
    scoreCompany(company(), signals, icp()).reasons.find((r) => r.factor === "signal_strength")!;

  it("adds nothing for a single signal", () => {
    expect(strength([sig("hiring", 3)]).explanation).not.toContain("different kinds");
  });
  it("adds 10 points per extra distinct recent kind, in the explanation too", () => {
    const one = strength([sig("hiring", 3)]);
    const two = strength([sig("hiring", 3), sig("product_launch", 5)]);
    expect(two.points).toBeGreaterThan(one.points);
    expect(two.explanation).toContain("+10");
  });
  it("does not count repeated signals of the same kind", () => {
    const repeated = strength([sig("hiring", 3), sig("hiring", 4), sig("hiring", 6)]);
    expect(repeated.points).toBe(strength([sig("hiring", 3)]).points);
  });
  it("does not count old signals or plain news mentions as convergence", () => {
    const stale = strength([sig("hiring", 3), sig("product_launch", 200), sig("news_mention", 2)]);
    expect(stale.points).toBe(strength([sig("hiring", 3)]).points);
  });
});

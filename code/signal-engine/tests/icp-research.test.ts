import { describe, expect, it } from "vitest";
import { heuristicDraft, hostnameOf, keywordScan } from "@/lib/icp-research";

describe("hostnameOf", () => {
  it("strips www and returns the bare host", () => {
    expect(hostnameOf("https://www.acme.com/about")).toBe("acme.com");
  });

  it("returns null for an unparseable URL", () => {
    expect(hostnameOf("not a url")).toBeNull();
  });
});

describe("keywordScan", () => {
  it("returns only the candidates actually present in the text", () => {
    const text = "We help SaaS companies integrate with Salesforce and HubSpot.";
    expect(keywordScan(text, ["SaaS", "Fintech", "Healthcare"])).toEqual(["SaaS"]);
    expect(keywordScan(text, ["Salesforce", "HubSpot", "Snowflake"])).toEqual(["Salesforce", "HubSpot"]);
  });

  it("is case-insensitive", () => {
    expect(keywordScan("we serve saas and fintech companies", ["SaaS", "Fintech"])).toEqual(["SaaS", "Fintech"]);
  });
});

describe("heuristicDraft", () => {
  it("fills industries and technologies from keyword matches, leaves the rest empty", () => {
    const { draft, summary } = heuristicDraft("Our customers are SaaS and Fintech companies using Salesforce.");
    expect(draft.target_industries).toEqual(["SaaS", "Fintech"]);
    expect(draft.required_technologies).toEqual(["Salesforce"]);
    expect(draft.min_employees).toBeNull();
    expect(draft.target_geographies).toEqual([]);
    expect(summary.length).toBeGreaterThan(0);
  });

  it("returns empty arrays rather than fabricating when nothing matches", () => {
    const { draft } = heuristicDraft("Generic text with no relevant keywords at all.");
    expect(draft.target_industries).toEqual([]);
    expect(draft.required_technologies).toEqual([]);
  });

  it("excludes the researched company's own name from matches (avoids circular results)", () => {
    const { draft } = heuristicDraft("HubSpot helps SaaS companies grow better with HubSpot.", "HubSpot");
    expect(draft.required_technologies).not.toContain("HubSpot");
    expect(draft.target_industries).toEqual(["SaaS"]);
  });
});

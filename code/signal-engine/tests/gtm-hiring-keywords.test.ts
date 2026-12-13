import { describe, expect, it } from "vitest";
import { matchesGtmHiringTitle } from "@/lib/ingestion/gtm-hiring-keywords";

describe("matchesGtmHiringTitle", () => {
  it("matches real GTM/outbound titles seen on live ATS boards", () => {
    expect(matchesGtmHiringTitle("Business Development Representative, New York")).toBe(true);
    expect(matchesGtmHiringTitle("Sales Development Representative | Inbound")).toBe(true);
    expect(matchesGtmHiringTitle("Account Executive, Commercial")).toBe(true);
    expect(matchesGtmHiringTitle("Enterprise Manager, Sales Development")).toBe(true);
  });

  it("matches short acronyms only at word boundaries", () => {
    expect(matchesGtmHiringTitle("SDR Team Lead")).toBe(true);
    expect(matchesGtmHiringTitle("Senior CRO Partner")).toBe(true);
  });

  it("does not match unrelated engineering/design titles", () => {
    expect(matchesGtmHiringTitle("Software Engineer, Frontend")).toBe(false);
    expect(matchesGtmHiringTitle("Product Designer, Marketplace")).toBe(false);
    expect(matchesGtmHiringTitle("Security Engineer, Cloud")).toBe(false);
  });

  it("does not false-positive on acronym substrings inside other words", () => {
    // "acronym" contains no GTM acronym, but this guards the word-boundary regex specifically.
    expect(matchesGtmHiringTitle("Microservices Developer")).toBe(false);
  });
});

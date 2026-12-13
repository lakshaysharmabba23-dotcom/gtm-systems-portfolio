import { describe, it, expect } from "vitest";
import { ResultMerger } from "@/lib/engine/merger";
import { ContactAttribute } from "@/lib/types";

describe("5. Deterministic Field Merging", () => {
  it("never overwrites verified values with unverified values", () => {
    const existing: ContactAttribute = {
      id: "attr-1",
      contact_id: "c-1",
      field: "email",
      value: "verified@domain.com",
      source: "provider_a",
      confidence: 0.85,
      verified: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const incoming = {
      field: "email",
      value: "unverified@domain.com",
      source: "provider_b",
      confidence: 0.99, // Even with higher confidence!
      verified: false,
    };

    const decision = ResultMerger.evaluate(existing, incoming);
    expect(decision.accepted).toBe(false);
    expect(decision.winner.value).toBe("verified@domain.com");
  });

  it("prefers higher-confidence results when verification status is equal", () => {
    const existing: ContactAttribute = {
      id: "attr-2",
      contact_id: "c-1",
      field: "title",
      value: "Manager",
      source: "provider_a",
      confidence: 0.70,
      verified: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const incoming = {
      field: "title",
      value: "VP of Engineering",
      source: "provider_b",
      confidence: 0.95,
      verified: false,
    };

    const decision = ResultMerger.evaluate(existing, incoming);
    expect(decision.accepted).toBe(true);
    expect(decision.winner.value).toBe("VP of Engineering");
  });

  it("prefers newer values when confidence is equal", () => {
    const past = new Date(Date.now() - 100000).toISOString();
    const existing: ContactAttribute = {
      id: "attr-3",
      contact_id: "c-1",
      field: "phone",
      value: "111-111-1111",
      source: "provider_a",
      confidence: 0.90,
      verified: false,
      created_at: past,
      updated_at: past,
    };

    const incoming = {
      field: "phone",
      value: "222-222-2222",
      source: "provider_b",
      confidence: 0.90,
      verified: false,
      updatedAt: new Date().toISOString(),
    };

    const decision = ResultMerger.evaluate(existing, incoming);
    expect(decision.accepted).toBe(true);
    expect(decision.winner.value).toBe("222-222-2222");
  });
});

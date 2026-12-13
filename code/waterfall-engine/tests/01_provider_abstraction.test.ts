import { describe, it, expect } from "vitest";
import { MockProviderA, MockProviderB, MockProviderC } from "@/lib/providers/mock-providers";
import { ProviderRegistry } from "@/lib/providers/registry";

describe("1. Provider Abstraction", () => {
  it("normalizes provider output according to EnrichmentResult interface", async () => {
    const providerA = new MockProviderA();
    const result = await providerA.enrich({
      firstName: "Alex",
      lastName: "Smith",
      companyDomain: "acme.io",
      requestedFields: ["email", "title"],
    });

    expect(result.provider).toBe("mock_a");
    expect(result.status).toBe("success");
    expect(result.cost).toBe(0.01);
    expect(result.latencyMs).toBeGreaterThan(0);
    expect(result.fieldsFound.length).toBeGreaterThan(0);
    expect(result.fieldsFound.map((f) => f.field)).toContain("email");
  });

  it("exposes supported fields and query capabilities across providers", () => {
    const registry = new ProviderRegistry();
    const emailProviders = registry.getProvidersForField("email");
    const phoneProviders = registry.getProvidersForField("phone");

    expect(emailProviders.some((p) => p.id === "mock_a")).toBe(true);
    expect(phoneProviders.some((p) => p.id === "mock_b")).toBe(true);
  });
});

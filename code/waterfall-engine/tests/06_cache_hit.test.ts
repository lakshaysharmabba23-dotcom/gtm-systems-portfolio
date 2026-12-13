import { describe, it, expect } from "vitest";
import { MemoryEnrichmentRepository } from "@/lib/db/memory";
import { WaterfallEngine } from "@/lib/engine/waterfall";
import { ProviderRegistry } from "@/lib/providers/registry";
import { BaseEnrichmentProvider } from "@/lib/providers/base";
import { EnrichmentField, EnrichmentQuery, EnrichmentResult } from "@/lib/types";

describe("6. Cache Hit & Zero-Call Resolution", () => {
  it("satisfies requested fields directly from cache without calling any providers", async () => {
    let providerCalled = false;

    class TestProvider extends BaseEnrichmentProvider {
      readonly id = "p_test";
      readonly name = "P Test";
      readonly supportedFields: EnrichmentField[] = ["email", "title"];
      readonly costPerCall = 0.05;
      async enrich(q: EnrichmentQuery): Promise<EnrichmentResult> {
        providerCalled = true;
        return this.createResult("success", [], this.costPerCall, 10);
      }
    }

    const repo = new MemoryEnrichmentRepository();
    const registry = new ProviderRegistry();
    registry.register(new TestProvider());

    const engine = new WaterfallEngine(repo, registry);
    const contact = await repo.saveContact({ first_name: "Sarah", company_domain: "cached.io" });

    // Pre-populate active cached attributes
    const future = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    await repo.saveContactAttributes([
      {
        contact_id: contact.id,
        field: "email",
        value: "sarah@cached.io",
        source: "preload",
        confidence: 0.95,
        verified: true,
        expires_at: future,
      },
      {
        contact_id: contact.id,
        field: "title",
        value: "Head of Marketing",
        source: "preload",
        confidence: 0.90,
        verified: true,
        expires_at: future,
      },
    ]);

    const policy = {
      id: "policy-cache",
      name: "Policy Cache",
      rules: { email: ["p_test"], title: ["p_test"] },
      is_default: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const result = await engine.processContact(contact, ["email", "title"], policy, { skipCache: false });

    expect(result.status).toBe("cached");
    expect(result.cacheHit).toBe(true);
    expect(result.totalCost).toBe(0.00);
    expect(providerCalled).toBe(false); // No provider called!
    expect(result.apiCallsAvoided).toBe(2);
  });
});

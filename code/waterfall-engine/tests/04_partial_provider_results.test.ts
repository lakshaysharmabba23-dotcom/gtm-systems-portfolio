import { describe, it, expect } from "vitest";
import { MemoryEnrichmentRepository } from "@/lib/db/memory";
import { WaterfallEngine } from "@/lib/engine/waterfall";
import { ProviderRegistry } from "@/lib/providers/registry";
import { BaseEnrichmentProvider } from "@/lib/providers/base";
import { EnrichmentField, EnrichmentQuery, EnrichmentResult } from "@/lib/types";

describe("4. Partial Provider Results", () => {
  it("never discards partial results and queries subsequent providers only for remaining missing fields", async () => {
    let providerBRequestedFields: EnrichmentField[] = [];

    class ProviderPartial extends BaseEnrichmentProvider {
      readonly id = "p_partial";
      readonly name = "Partial Provider";
      readonly supportedFields: EnrichmentField[] = ["email", "title", "phone"];
      readonly costPerCall = 0.01;
      async enrich(q: EnrichmentQuery): Promise<EnrichmentResult> {
        // Only returns email, missing phone & title
        return this.createResult("success", [{ field: "email", value: "partial@test.com", confidence: 0.9 }], this.costPerCall, 10);
      }
    }

    class ProviderFallback extends BaseEnrichmentProvider {
      readonly id = "p_fallback";
      readonly name = "Fallback Provider";
      readonly supportedFields: EnrichmentField[] = ["title", "phone"];
      readonly costPerCall = 0.02;
      async enrich(q: EnrichmentQuery): Promise<EnrichmentResult> {
        providerBRequestedFields = [...q.requestedFields];
        return this.createResult("success", [
          { field: "title", value: "Director", confidence: 0.85 },
          { field: "phone", value: "+1 800 123", confidence: 0.85 },
        ], this.costPerCall, 10);
      }
    }

    const registry = new ProviderRegistry();
    registry.register(new ProviderPartial());
    registry.register(new ProviderFallback());

    const repo = new MemoryEnrichmentRepository();
    const engine = new WaterfallEngine(repo, registry);
    const contact = await repo.saveContact({ first_name: "Partial", company_domain: "test.com" });

    const policy = {
      id: "policy-partial",
      name: "Policy Partial",
      rules: {
        email: ["p_partial"],
        title: ["p_partial", "p_fallback"],
        phone: ["p_partial", "p_fallback"],
      },
      is_default: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const res = await engine.processContact(contact, ["email", "title", "phone"], policy, { skipCache: true });

    expect(res.fieldsEnriched).toContain("email");
    expect(res.fieldsEnriched).toContain("title");
    expect(res.fieldsEnriched).toContain("phone");
    // Fallback provider was only requested for title & phone, NOT email!
    expect(providerBRequestedFields).not.toContain("email");
    expect(providerBRequestedFields).toContain("title");
    expect(providerBRequestedFields).toContain("phone");
  });
});

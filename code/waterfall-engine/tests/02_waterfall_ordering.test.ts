import { describe, it, expect } from "vitest";
import { MemoryEnrichmentRepository } from "@/lib/db/memory";
import { WaterfallEngine } from "@/lib/engine/waterfall";
import { ProviderRegistry } from "@/lib/providers/registry";
import { BaseEnrichmentProvider } from "@/lib/providers/base";
import { EnrichmentField, EnrichmentQuery, EnrichmentResult } from "@/lib/types";

describe("2. Waterfall Ordering", () => {
  it("queries providers in the strict priority order defined in waterfall policy", async () => {
    const executionOrder: string[] = [];

    class TestProvider1 extends BaseEnrichmentProvider {
      readonly id = "p1";
      readonly name = "P1";
      readonly supportedFields: EnrichmentField[] = ["email"];
      readonly costPerCall = 0.01;
      async enrich(query: EnrichmentQuery): Promise<EnrichmentResult> {
        executionOrder.push(this.id);
        return this.createResult("no_data", [], this.costPerCall, 10);
      }
    }

    class TestProvider2 extends BaseEnrichmentProvider {
      readonly id = "p2";
      readonly name = "P2";
      readonly supportedFields: EnrichmentField[] = ["email"];
      readonly costPerCall = 0.02;
      async enrich(query: EnrichmentQuery): Promise<EnrichmentResult> {
        executionOrder.push(this.id);
        return this.createResult("success", [{ field: "email", value: "test@domain.com", confidence: 0.9 }], this.costPerCall, 10);
      }
    }

    const registry = new ProviderRegistry();
    registry.register(new TestProvider1());
    registry.register(new TestProvider2());

    const repo = new MemoryEnrichmentRepository();
    const engine = new WaterfallEngine(repo, registry);

    const contact = await repo.saveContact({ first_name: "Jane", last_name: "Doe", company_domain: "domain.com" });

    const policy = {
      id: "custom-order",
      name: "Custom Order",
      rules: { email: ["p1", "p2"] },
      is_default: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    await engine.processContact(contact, ["email"], policy, { skipCache: true });

    expect(executionOrder).toEqual(["p1", "p2"]);
  });
});

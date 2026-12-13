import { describe, it, expect } from "vitest";
import { MemoryEnrichmentRepository } from "@/lib/db/memory";
import { WaterfallEngine } from "@/lib/engine/waterfall";
import { ProviderRegistry } from "@/lib/providers/registry";
import { BaseEnrichmentProvider } from "@/lib/providers/base";
import { EnrichmentField, EnrichmentQuery, EnrichmentResult } from "@/lib/types";

describe("11. Cost Limits & Budget Caps", () => {
  it("stops enrichment safely when max_cost_per_contact is exceeded", async () => {
    let expensiveCalled = false;

    class CheapProvider extends BaseEnrichmentProvider {
      readonly id = "cheap";
      readonly name = "Cheap Provider";
      readonly supportedFields: EnrichmentField[] = ["email"];
      readonly costPerCall = 0.02;
      async enrich(q: EnrichmentQuery): Promise<EnrichmentResult> {
        return this.createResult("no_data", [], this.costPerCall, 10);
      }
    }

    class ExpensiveProvider extends BaseEnrichmentProvider {
      readonly id = "expensive";
      readonly name = "Expensive Provider";
      readonly supportedFields: EnrichmentField[] = ["email"];
      readonly costPerCall = 0.05;
      async enrich(q: EnrichmentQuery): Promise<EnrichmentResult> {
        expensiveCalled = true;
        return this.createResult("success", [{ field: "email", value: "costly@corp.com", confidence: 0.9 }], this.costPerCall, 10);
      }
    }

    const registry = new ProviderRegistry();
    registry.register(new CheapProvider());
    registry.register(new ExpensiveProvider());

    const repo = new MemoryEnrichmentRepository();
    const engine = new WaterfallEngine(repo, registry);
    const contact = await repo.saveContact({ first_name: "Budget", company_domain: "budget.io" });

    const policy = {
      id: "policy-budget",
      name: "Policy Budget",
      rules: { email: ["cheap", "expensive"] },
      is_default: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    // Max cost per contact is $0.03. Cheap costs $0.02, Expensive would push to $0.07.
    const res = await engine.processContact(contact, ["email"], policy, {
      skipCache: true,
      maxCostPerContact: 0.03,
    });

    expect(res.status).toBe("budget_exceeded");
    expect(expensiveCalled).toBe(false);
    expect(res.totalCost).toBe(0.02);
  });
});

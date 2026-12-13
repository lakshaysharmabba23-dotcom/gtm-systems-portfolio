import { describe, it, expect } from "vitest";
import { MemoryEnrichmentRepository } from "@/lib/db/memory";
import { WaterfallEngine } from "@/lib/engine/waterfall";
import { ProviderRegistry } from "@/lib/providers/registry";
import { BaseEnrichmentProvider } from "@/lib/providers/base";
import { EnrichmentField, EnrichmentQuery, EnrichmentResult } from "@/lib/types";

describe("3. Field-Level Waterfall & Early Termination", () => {
  it("stops immediately when all required fields have been satisfied and does not call subsequent providers", async () => {
    let p3Called = false;

    class ProviderA extends BaseEnrichmentProvider {
      readonly id = "prov_a";
      readonly name = "Prov A";
      readonly supportedFields: EnrichmentField[] = ["email", "title"];
      readonly costPerCall = 0.01;
      async enrich(q: EnrichmentQuery): Promise<EnrichmentResult> {
        return this.createResult("success", [
          { field: "email", value: "alice@acme.com", confidence: 0.9 },
          { field: "title", value: "VP Product", confidence: 0.9 },
        ], this.costPerCall, 10);
      }
    }

    class ProviderB extends BaseEnrichmentProvider {
      readonly id = "prov_b";
      readonly name = "Prov B";
      readonly supportedFields: EnrichmentField[] = ["phone"];
      readonly costPerCall = 0.02;
      async enrich(q: EnrichmentQuery): Promise<EnrichmentResult> {
        return this.createResult("success", [
          { field: "phone", value: "+1 555 1234", confidence: 0.9 },
        ], this.costPerCall, 10);
      }
    }

    class ProviderC extends BaseEnrichmentProvider {
      readonly id = "prov_c";
      readonly name = "Prov C (Expensive)";
      readonly supportedFields: EnrichmentField[] = ["email", "phone", "title"];
      readonly costPerCall = 0.10;
      async enrich(q: EnrichmentQuery): Promise<EnrichmentResult> {
        p3Called = true;
        return this.createResult("success", [], this.costPerCall, 10);
      }
    }

    const registry = new ProviderRegistry();
    registry.register(new ProviderA());
    registry.register(new ProviderB());
    registry.register(new ProviderC());

    const repo = new MemoryEnrichmentRepository();
    const engine = new WaterfallEngine(repo, registry);
    const contact = await repo.saveContact({ first_name: "Alice", company_domain: "acme.com" });

    const policy = {
      id: "policy-test",
      name: "Policy Test",
      rules: {
        email: ["prov_a", "prov_c"],
        title: ["prov_a", "prov_c"],
        phone: ["prov_b", "prov_c"],
      },
      is_default: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const res = await engine.processContact(contact, ["email", "title", "phone"], policy, { skipCache: true });

    expect(res.status).toBe("success");
    expect(res.fieldsEnriched).toContain("email");
    expect(res.fieldsEnriched).toContain("title");
    expect(res.fieldsEnriched).toContain("phone");
    expect(p3Called).toBe(false); // Provider C was never called!
  });
});

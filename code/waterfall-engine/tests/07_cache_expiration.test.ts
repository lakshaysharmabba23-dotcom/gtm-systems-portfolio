import { describe, it, expect } from "vitest";
import { MemoryEnrichmentRepository } from "@/lib/db/memory";
import { WaterfallEngine } from "@/lib/engine/waterfall";
import { ProviderRegistry } from "@/lib/providers/registry";
import { BaseEnrichmentProvider } from "@/lib/providers/base";
import { EnrichmentField, EnrichmentQuery, EnrichmentResult } from "@/lib/types";

describe("7. Cache Expiration (TTL)", () => {
  it("ignores expired attributes and queries providers to refresh data", async () => {
    let providerCalled = false;

    class RefreshProvider extends BaseEnrichmentProvider {
      readonly id = "p_refresh";
      readonly name = "Refresh Provider";
      readonly supportedFields: EnrichmentField[] = ["email"];
      readonly costPerCall = 0.01;
      async enrich(q: EnrichmentQuery): Promise<EnrichmentResult> {
        providerCalled = true;
        return this.createResult("success", [{ field: "email", value: "refreshed@domain.com", confidence: 0.95 }], this.costPerCall, 10);
      }
    }

    const repo = new MemoryEnrichmentRepository();
    const registry = new ProviderRegistry();
    registry.register(new RefreshProvider());

    const engine = new WaterfallEngine(repo, registry);
    const contact = await repo.saveContact({ first_name: "John", company_domain: "expired.com" });

    // Seed attribute that expired yesterday
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    await repo.saveContactAttributes([
      {
        contact_id: contact.id,
        field: "email",
        value: "old_expired@domain.com",
        source: "old_provider",
        confidence: 0.8,
        verified: false,
        expires_at: yesterday, // Expired!
      },
    ]);

    const policy = {
      id: "policy-expiry",
      name: "Policy Expiry",
      rules: { email: ["p_refresh"] },
      is_default: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const res = await engine.processContact(contact, ["email"], policy);

    expect(providerCalled).toBe(true);
    expect(res.contact.email).toBe("refreshed@domain.com");

    // The expired "old_provider" row must be replaced, not left behind
    // alongside the fresh one — a contact should never show two values
    // for the same field at once.
    const storedAttributes = await repo.getContactAttributes(contact.id);
    const emailAttributes = storedAttributes.filter((a) => a.field === "email");
    expect(emailAttributes.length).toBe(1);
    expect(emailAttributes[0].value).toBe("refreshed@domain.com");
    expect(emailAttributes[0].source).toBe("p_refresh");
  });
});

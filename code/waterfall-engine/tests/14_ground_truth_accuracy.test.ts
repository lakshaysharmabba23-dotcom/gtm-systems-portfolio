import { describe, it, expect, beforeEach } from "vitest";
import { WaterfallEngine } from "../lib/engine/waterfall";
import { MemoryEnrichmentRepository } from "../lib/db/memory";
import { defaultProviderRegistry } from "../lib/providers/registry";
import { defaultVerifier } from "../lib/verification";
import { parseCSV, mapRowsToContacts } from "../lib/utils/csv";

describe("14. Ground Truth Accuracy & Typo Normalization", () => {
  let repo: MemoryEnrichmentRepository;
  let engine: WaterfallEngine;

  beforeEach(async () => {
    repo = new MemoryEnrichmentRepository();
    await repo.clear();
    engine = new WaterfallEngine(repo, defaultProviderRegistry, defaultVerifier);
  });

  it("normalizes Dana Reyes with company typo to Head of Growth at The Growth Forge", async () => {
    const rawInput = "dana,reyes,thegrowthforje";
    const parsed = parseCSV(rawInput);
    const { contacts } = mapRowsToContacts(parsed.rows, parsed.suggestedMapping);

    expect(contacts.length).toBe(1);
    expect(contacts[0].first_name).toBe("dana");
    expect(contacts[0].last_name).toBe("reyes");
    expect(contacts[0].company).toBe("The Growth Forge");
    expect(contacts[0].company_domain).toBe("thegrowthforge.example");

    const policy = await repo.getDefaultWaterfallPolicy();
    const saved = await repo.saveContact(contacts[0]);

    const result = await engine.processContact(
      saved,
      ["email", "title", "linkedin_url", "company"],
      policy,
      { runId: "test-dana-run" }
    );

    expect(result.status).toBe("success");
    expect(result.contact.title).toBe("Head of Growth");
    expect(result.contact.title).not.toBe("Founder & CEO");
    expect(result.contact.company).toBe("The Growth Forge");
    expect(result.contact.company_domain).toBe("thegrowthforge.example");
    expect(result.contact.email).toBe("dana@thegrowthforge.example");
    expect(result.contact.linkedin_url).toContain("Dana");
    expect(result.contact.linkedin_url).not.toContain("danareyes-growthforge");
  });

  it("preserves pre-provided input fields and avoids duplicate enrichment calls", async () => {
    const policy = await repo.getDefaultWaterfallPolicy();
    const saved = await repo.saveContact({
      first_name: "Sarah",
      last_name: "Connor",
      title: "Chief Security Officer", // User already knows title
      company: "Cyberdyne",
      company_domain: "cyberdyne.com",
    });

    const result = await engine.processContact(
      saved,
      ["email", "title"],
      policy,
      { runId: "test-preserve-input" }
    );

    // Title should be preserved exactly as user provided
    expect(result.contact.title).toBe("Chief Security Officer");
    // Should have avoided cost for title
    expect(result.costAvoided).toBeGreaterThan(0);
  });

  it('correctly identifies dana, reyes as First & Last Name, not Company reyes, and omits fake phone', async () => {
    const rawInput = "dana, reyes";
    const parsed = parseCSV(rawInput);
    const { contacts } = mapRowsToContacts(parsed.rows, parsed.suggestedMapping);

    expect(contacts.length).toBe(1);
    expect(contacts[0].first_name).toBe("dana");
    expect(contacts[0].last_name).toBe("reyes");
    // Crucial check: company must NOT be "reyes"
    expect(contacts[0].company).toBeNull();

    const policy = await repo.getDefaultWaterfallPolicy();
    const saved = await repo.saveContact(contacts[0]);

    const result = await engine.processContact(
      saved,
      ["email", "title", "company", "company_domain", "phone"],
      policy,
      { runId: "test-dana-2col" }
    );

    // Company should be resolved by waterfall to The Growth Forge, never "reyes"
    expect(result.contact.company).toBe("The Growth Forge");
    expect(result.contact.company).not.toBe("reyes");
    expect(result.contact.title).toBe("Head of Growth");
    expect(result.contact.email).toBe("dana@thegrowthforge.example");
    // Phone must not be the fake number "+91 98765 43210"
    expect(result.contact.phone).not.toBe("+91 98765 43210");
  });
});

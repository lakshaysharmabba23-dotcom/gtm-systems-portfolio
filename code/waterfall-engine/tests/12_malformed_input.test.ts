import { describe, it, expect } from "vitest";
import { MemoryEnrichmentRepository } from "@/lib/db/memory";
import { WaterfallEngine } from "@/lib/engine/waterfall";
import { parseCSV, mapRowsToContacts } from "@/lib/utils/csv";

describe("12. Malformed Input Handling", () => {
  it("gracefully flags contacts without any identifier as invalid_input without failing the pipeline", async () => {
    const repo = new MemoryEnrichmentRepository();
    const engine = new WaterfallEngine(repo);

    const emptyContact = await repo.saveContact({});
    const policy = await repo.getDefaultWaterfallPolicy();

    const res = await engine.processContact(emptyContact, ["email", "title"], policy);

    expect(res.status).toBe("invalid_input");
    expect(res.totalCost).toBe(0);
    expect(res.errorMessage).toBeDefined();
  });

  it("filters out completely blank rows from CSV import", () => {
    const csvData = `first_name,last_name,email\nJohn,Doe,john@test.com\n,,\n  ,  ,  \nAlice,Smith,alice@test.com`;
    const parsed = parseCSV(csvData);
    const mapped = mapRowsToContacts(parsed.rows, parsed.suggestedMapping);

    expect(mapped.contacts.length).toBe(2);
    expect(mapped.contacts[0].first_name).toBe("John");
    expect(mapped.contacts[1].first_name).toBe("Alice");
  });
});

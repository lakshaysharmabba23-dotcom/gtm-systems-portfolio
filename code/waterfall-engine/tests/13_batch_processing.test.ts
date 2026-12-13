import { describe, it, expect } from "vitest";
import { MemoryEnrichmentRepository } from "@/lib/db/memory";
import { WaterfallEngine } from "@/lib/engine/waterfall";
import { BatchEnrichmentRunner } from "@/lib/engine/batch-runner";

describe("13. Batch Processing & Run Rollups", () => {
  it("processes a multi-contact batch with concurrency and rolls up run metrics", async () => {
    const repo = new MemoryEnrichmentRepository();
    const engine = new WaterfallEngine(repo);
    const runner = new BatchEnrichmentRunner(repo, engine);

    const contacts = [
      { first_name: "User1", last_name: "Alpha", company_domain: "domain1.com" },
      { first_name: "User2", last_name: "Beta", company_domain: "domain2.com" },
      { first_name: "User3", last_name: "Gamma", company_domain: "domain3.com" },
      { first_name: "User4", last_name: "Delta", company_domain: "domain4.com" },
    ];

    const result = await runner.executeFullRun({
      name: "Test Batch Run",
      requiredFields: ["email", "title"],
      contacts,
      batchSize: 2,
      concurrency: 2,
    });

    expect(result.run.total_contacts).toBe(4);
    expect(result.run.processed_contacts).toBe(4);
    expect(result.run.status).toBe("completed");
    expect(result.run.total_cost).toBeGreaterThan(0);
    expect(result.results.length).toBe(4);
  });
});

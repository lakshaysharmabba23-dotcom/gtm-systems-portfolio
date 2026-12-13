import fs from "fs";
import path from "path";
import { getRepository } from "../lib/db";
import { parseCSV, mapRowsToContacts } from "../lib/utils/csv";
import { WaterfallEngine } from "../lib/engine/waterfall";
import { BatchEnrichmentRunner } from "../lib/engine/batch-runner";
import { defaultProviderRegistry } from "../lib/providers/registry";
import { defaultVerifier } from "../lib/verification";

async function main() {
  console.log("🌱 Seeding Waterfall Enrichment Engine...");
  const repo = getRepository();

  // 1. Ensure Default Policy Exists
  const policy = await repo.getDefaultWaterfallPolicy();
  console.log(`✓ Active Waterfall Policy: "${policy.name}" (ID: ${policy.id})`);

  // 2. Load 100 Sample Contacts from CSV
  const csvPath = path.join(process.cwd(), "data", "sample-contacts-100.csv");
  const rawCsv = fs.readFileSync(csvPath, "utf-8");
  const { headers, rows, suggestedMapping } = parseCSV(rawCsv);
  const { contacts } = mapRowsToContacts(rows, suggestedMapping);

  console.log(`✓ Loaded ${contacts.length} sample contacts from data/sample-contacts-100.csv`);

  // 3. Save Contacts Batch
  const savedContacts = await repo.saveContactsBatch(contacts);
  console.log(`✓ Stored ${savedContacts.length} contacts into repository`);

  // 4. Pre-seed cache attributes for the first 15 contacts to showcase instant cache hits
  console.log("⚡ Pre-seeding cache attributes for initial cohort...");
  const cachedAttributes = [];
  const futureExpiry = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString();

  for (let i = 0; i < 15; i++) {
    const c = savedContacts[i];
    if (c.email) {
      cachedAttributes.push({
        contact_id: c.id,
        field: "email",
        value: c.email,
        source: "mock_a",
        confidence: 0.98,
        verified: true,
        expires_at: futureExpiry,
      });
    }
    if (c.title) {
      cachedAttributes.push({
        contact_id: c.id,
        field: "title",
        value: c.title,
        source: "cache_preload",
        confidence: 0.95,
        verified: true,
        expires_at: futureExpiry,
      });
    }
  }

  await repo.saveContactAttributes(cachedAttributes);
  console.log(`✓ Pre-cached ${cachedAttributes.length} attributes with active TTL`);

  // 5. Run a demonstration batch enrichment on 25 contacts (using savedContacts with IDs)
  console.log("🚀 Executing initial demonstration enrichment run on 25 contacts...");
  const engine = new WaterfallEngine(repo, defaultProviderRegistry, defaultVerifier);
  const runner = new BatchEnrichmentRunner(repo, engine);

  const demoBatch = savedContacts.slice(0, 25);
  const runResult = await runner.executeFullRun({
    name: "Initial GTM Portfolio Demonstration Run",
    policyId: policy.id,
    requiredFields: ["email", "phone", "title", "linkedin_url"],
    contacts: demoBatch.map((c) => ({
      id: c.id, first_name: c.first_name,
      last_name: c.last_name,
      company: c.company,
      company_domain: c.company_domain,
      email: c.email,
      phone: c.phone,
      title: c.title,
      linkedin_url: c.linkedin_url,
    })),
    maxBudget: 5.0,
    maxCostPerContact: 0.10,
    batchSize: 10,
    concurrency: 4,
  });

  console.log("=================================================");
  console.log("🎉 Seed & Initial Run Completed Successfully!");
  console.log(`Run ID: ${runResult.run.id}`);
  console.log(`Status: ${runResult.run.status}`);
  console.log(`Total Contacts: ${runResult.run.total_contacts}`);
  console.log(`Successful: ${runResult.run.successful_contacts}`);
  console.log(`Partial: ${runResult.run.partial_contacts}`);
  console.log(`Cache Hits: ${runResult.run.cache_hits}`);
  console.log(`Provider Calls: ${runResult.run.provider_calls}`);
  console.log(`API Calls Avoided: ${runResult.run.api_calls_avoided}`);
  console.log(`Total Cost: $${Number(runResult.run.total_cost).toFixed(4)}`);
  console.log(`Cost Avoided by Cache: $${Number(runResult.run.cost_avoided).toFixed(4)}`);
  console.log("=================================================");
}

main().catch((err) => {
  console.error("Seed error:", err);
  process.exit(1);
});

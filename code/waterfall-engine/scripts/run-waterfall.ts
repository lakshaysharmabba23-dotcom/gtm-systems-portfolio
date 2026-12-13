import fs from "fs";
import path from "path";
import { getRepository } from "../lib/db";
import { parseCSV, mapRowsToContacts } from "../lib/utils/csv";
import { WaterfallEngine } from "../lib/engine/waterfall";
import { BatchEnrichmentRunner } from "../lib/engine/batch-runner";
import { defaultProviderRegistry } from "../lib/providers/registry";
import { defaultVerifier } from "../lib/verification";

async function main() {
  console.log("🌊 Starting Waterfall Enrichment Pipeline Runner...");
  const repo = getRepository();

  const csvPath = path.join(process.cwd(), "data", "sample-contacts-100.csv");
  if (!fs.existsSync(csvPath)) {
    console.error("No sample CSV found. Please run npm run seed first.");
    process.exit(1);
  }

  const rawCsv = fs.readFileSync(csvPath, "utf-8");
  const { rows, suggestedMapping } = parseCSV(rawCsv);
  const { contacts } = mapRowsToContacts(rows, suggestedMapping);

  console.log(`✓ Ingested ${contacts.length} contacts for pipeline processing.`);

  const policy = await repo.getDefaultWaterfallPolicy();
  const engine = new WaterfallEngine(repo, defaultProviderRegistry, defaultVerifier);
  const runner = new BatchEnrichmentRunner(repo, engine);

  console.log(`✓ Using Waterfall Policy: "${policy.name}"`);
  console.log("⚡ Processing waterfall across batches...");

  const result = await runner.executeFullRun({
    name: `Waterfall Batch - ${new Date().toLocaleDateString()}`,
    policyId: policy.id,
    requiredFields: ["email", "phone", "title", "linkedin_url"],
    contacts: contacts.slice(0, 50),
    maxBudget: 10.0,
    maxCostPerContact: 0.15,
    batchSize: 10,
    concurrency: 5,
    onProgress: ({ processed, total, currentCost }) => {
      process.stdout.write(`\r[Progress] ${processed}/${total} contacts processed | Spent: $${currentCost.toFixed(4)}`);
    },
  });

  console.log("\n\n================ PIPELINE RUN SUMMARY ================");
  console.log(`Run ID:              ${result.run.id}`);
  console.log(`Status:              ${result.run.status}`);
  console.log(`Total Contacts:      ${result.run.total_contacts}`);
  console.log(`Processed:           ${result.run.processed_contacts}`);
  console.log(`Successful:          ${result.run.successful_contacts}`);
  console.log(`Partial:             ${result.run.partial_contacts}`);
  console.log(`Failed:              ${result.run.failed_contacts}`);
  console.log(`Cache Hits:          ${result.run.cache_hits}`);
  console.log(`Provider Calls:      ${result.run.provider_calls}`);
  console.log(`API Calls Avoided:   ${result.run.api_calls_avoided}`);
  console.log(`Total Cost:          $${Number(result.run.total_cost).toFixed(4)}`);
  console.log(`Cost Avoided:        $${Number(result.run.cost_avoided).toFixed(4)}`);
  console.log("======================================================");
}

main().catch(console.error);

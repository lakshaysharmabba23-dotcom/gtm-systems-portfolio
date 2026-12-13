/** Manual, tightly-capped sanity check for a real enrichment provider —
 * `npm run test:enrichment [count]`. Hits ENRICHMENT_PROVIDER (e.g. Apollo)
 * directly for a small fixed list of real companies, independent of the
 * full pipeline, so a test run's cost is exactly `count` provider calls,
 * not whatever the live signal sources happen to turn up. */
import "dotenv/config";
import { enrichCompanyCached } from "../lib/enrichment/index";

const REAL_COMPANIES: Array<{ name: string; domain: string }> = [
  { name: "Ramp", domain: "ramp.com" },
  { name: "Vercel", domain: "vercel.com" },
  { name: "Notion", domain: "notion.so" },
  { name: "Airtable", domain: "airtable.com" },
  { name: "Linear", domain: "linear.app" },
  { name: "Retool", domain: "retool.com" },
  { name: "Mintlify", domain: "mintlify.com" },
  { name: "Anthropic", domain: "anthropic.com" },
  { name: "Beautiful.AI", domain: "beautiful.ai" },
  { name: "Arcee AI", domain: "arcee.ai" },
  { name: "Scanner", domain: "scanner.dev" },
  { name: "Leap", domain: "tryleap.ai" },
  { name: "PeakMetrics", domain: "peakmetrics.com" },
  { name: "Continuum Industries", domain: "continuum.industries" },
  { name: "Marketing Evolution", domain: "marketingevolution.com" },
  { name: "Visitt", domain: "visitt.io" },
  { name: "Parallel Web Systems", domain: "parallel.ai" },
  { name: "Capital Rx", domain: "cap-rx.com" },
  { name: "DMP", domain: "dmp.com" },
  { name: "Solstice Growth", domain: "solsticegrowth.io" },
];

async function main() {
  const cap = Number(process.argv[2] ?? 15);
  const companies = REAL_COMPANIES.slice(0, Math.min(cap, 20));
  const provider = process.env.ENRICHMENT_PROVIDER || "mock";

  console.log(`Enriching ${companies.length} real companies via provider="${provider}"...\n`);

  let totalCost = 0;
  let cacheHits = 0;
  for (const company of companies) {
    try {
      const { enrichment, from_cache } = await enrichCompanyCached({
        company_name: company.name,
        domain: company.domain,
      });
      if (from_cache) cacheHits++;
      totalCost += enrichment.cost_usd;
      console.log(
        `${company.name.padEnd(24)} | ${(enrichment.industry ?? "?").padEnd(20)} | ` +
          `${String(enrichment.employee_count ?? "?").padEnd(6)} employees | ` +
          `${enrichment.funding_stage ?? "?"} | $${enrichment.cost_usd.toFixed(4)} | ` +
          `${from_cache ? "cache hit" : "live call"}`
      );
    } catch (err) {
      console.error(`${company.name.padEnd(24)} | FAILED: ${(err as Error).message}`);
    }
  }

  console.log(`\n${companies.length - cacheHits} live calls, ${cacheHits} cache hits, total cost: $${totalCost.toFixed(4)}`);
}

main().catch((err) => {
  console.error("Enrichment test failed:", err);
  process.exit(1);
});

/** CLI entry point: `npm run pipeline [maxCompanies]`. Runs the full
 * ingestion pipeline once. Works with zero configuration (DEMO_MODE=true,
 * no Supabase) as a dry run that prints results without persisting; set
 * up Supabase env vars to persist real rows. This is also what a
 * Trigger.dev scheduled task calls under the hood (see trigger/jobs.ts).
 * An optional company cap keeps a live-mode test run's cost bounded —
 * each company can spend real money (Apollo, a metered AI provider). */
import "dotenv/config";
import { runIngestionPipeline } from "../lib/jobs/pipeline";

async function main() {
  const maxCompanies = process.argv[2] ? Number(process.argv[2]) : undefined;
  console.log(`Running GTM Signal Engine pipeline${maxCompanies ? ` (capped at ${maxCompanies} companies)` : ""}...`);
  const result = await runIngestionPipeline({ maxCompanies });
  console.log(JSON.stringify(result, null, 2));
  if (!result.persisted) {
    console.log(
      "\nNote: Supabase isn't configured, so nothing was persisted (dry run). " +
        "Set NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY in .env to persist."
    );
  }
  if (result.errors.length > 0) {
    console.warn(`\n${result.errors.length} compan(y/ies) failed and were skipped:`);
    for (const e of result.errors) console.warn(`  - ${e.context}: ${e.message}`);
  }
}

main().catch((err) => {
  console.error("Pipeline failed:", err);
  process.exit(1);
});

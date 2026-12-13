/** CLI entry point: `npm run seed`. Populates a configured Supabase
 * project with the curated demo dataset (lib/demo/seed-data.ts) so
 * /dashboard and /accounts have something to show immediately, without
 * waiting on a live pipeline run. All rows are marked is_demo=true.
 * No-op with a clear message if Supabase isn't configured — the UI
 * falls back to serving the same seed data directly in that case. */
import "dotenv/config";
import type { PostgrestError } from "@supabase/supabase-js";
import { isSupabaseConfigured, supabaseAdmin } from "../lib/supabase";
import { buildDemoDataset, buildDemoJobRuns, DEMO_ICP } from "../lib/demo/seed-data";

function check(label: string, error: PostgrestError | null): void {
  if (error) {
    throw new Error(`${label} failed: ${error.message} (code ${error.code}, details: ${error.details})`);
  }
}

async function main() {
  if (!isSupabaseConfigured()) {
    console.log(
      "Supabase isn't configured — nothing to seed. The UI already serves " +
        "lib/demo/seed-data.ts directly when Supabase env vars are unset, " +
        "so `npm run dev` works as-is. Add Supabase keys to .env to persist a real seed."
    );
    return;
  }

  const db = supabaseAdmin();
  console.log("Seeding ICP config...");
  const { name, ...icpWithoutName } = DEMO_ICP;
  const { error: icpError } = await db
    .from("icp_configs")
    .upsert({ ...icpWithoutName, name, id: undefined }, { onConflict: "name" });
  check("icp_configs upsert", icpError);

  console.log("Building demo dataset (runs the real scoring + why-now code)...");
  const accounts = await buildDemoDataset();

  for (const account of accounts) {
    console.log(`Seeding ${account.company.name}...`);
    const { error: companyError } = await db
      .from("companies")
      .upsert({ ...account.company, is_demo: true }, { onConflict: "id" });
    check(`companies upsert (${account.company.name})`, companyError);

    const { error: signalsError } = await db.from("signals").upsert(
      account.signals.map((s) => ({
        company_id: account.company.id,
        company_name: s.company_name,
        domain: s.domain,
        signal_type: s.signal_type,
        signal_title: s.signal_title,
        signal_description: s.signal_description,
        source_url: s.source_url,
        source_name: s.source_name,
        detected_at: s.detected_at,
        published_at: s.published_at,
        raw_data: s.raw_data,
        is_demo: true,
      })),
      { onConflict: "source_url,company_name" }
    );
    check(`signals upsert (${account.company.name})`, signalsError);

    const { data: scoreRow, error: scoreError } = await db
      .from("scores")
      .insert({
        company_id: account.company.id,
        fit_score: account.score.fit_score,
        intent_score: account.score.intent_score,
        recency_score: account.score.recency_score,
        total_score: account.score.total_score,
        qualified: account.score.qualified,
        reasons: account.score.reasons,
      })
      .select("id")
      .single();
    check(`scores insert (${account.company.name})`, scoreError);

    if (account.whyNow) {
      const { error: whyNowError } = await db.from("why_now_analyses").insert({
        company_id: account.company.id,
        score_id: scoreRow?.id ?? null,
        why_now: account.whyNow.why_now,
        likely_problem: account.whyNow.likely_problem,
        recommended_angle: account.whyNow.recommended_angle,
        evidence: account.whyNow.evidence,
        provider: account.whyNow.provider,
        cost_usd: account.whyNow.cost_usd,
      });
      check(`why_now_analyses insert (${account.company.name})`, whyNowError);
    }
  }

  console.log("Seeding demo job runs...");
  for (const run of buildDemoJobRuns()) {
    const { error: jobRunError } = await db.from("job_runs").upsert(run, { onConflict: "run_id" });
    check(`job_runs upsert (${run.run_id})`, jobRunError);
  }

  console.log(`Done. Seeded ${accounts.length} companies.`);
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});

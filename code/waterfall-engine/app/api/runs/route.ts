import { NextResponse } from "next/server";
import { getRepository } from "@/lib/db";
import { WaterfallEngine } from "@/lib/engine/waterfall";
import { BatchEnrichmentRunner } from "@/lib/engine/batch-runner";
import { defaultProviderRegistry } from "@/lib/providers/registry";
import { defaultVerifier } from "@/lib/verification";
import { StartRunSchema } from "@/lib/types";

export async function GET() {
  try {
    const repo = getRepository();
    const runs = await repo.getEnrichmentRuns(50);
    return NextResponse.json({ runs });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = StartRunSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid run payload", details: parsed.error.format() }, { status: 400 });
    }

    const repo = getRepository();
    const engine = new WaterfallEngine(repo, defaultProviderRegistry, defaultVerifier);
    const runner = new BatchEnrichmentRunner(repo, engine);

    const { run, results } = await runner.executeFullRun({
      name: parsed.data.name,
      policyId: parsed.data.waterfall_policy_id || undefined,
      requiredFields: parsed.data.required_fields,
      contacts: parsed.data.contacts,
      maxBudget: parsed.data.max_budget ?? undefined,
      maxCostPerContact: parsed.data.max_cost_per_contact ?? undefined,
      batchSize: 20,
      concurrency: 5,
    });

    return NextResponse.json({ run, count: results.length });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

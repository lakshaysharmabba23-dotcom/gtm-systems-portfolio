import { NextResponse } from "next/server";
import { getRepository } from "@/lib/db";

export async function GET() {
  try {
    const repo = getRepository();
    const metrics = await repo.getDashboardMetrics();
    const recentRuns = await repo.getEnrichmentRuns(10);

    return NextResponse.json({
      metrics,
      recentRuns,
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

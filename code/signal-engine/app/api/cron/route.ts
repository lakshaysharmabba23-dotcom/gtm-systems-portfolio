import { NextResponse } from "next/server";
import { isCronAuthorized } from "@/lib/auth";
import { runIngestionPipeline } from "@/lib/jobs/pipeline";
import { sendDigest } from "@/lib/notify";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

/** Called on a schedule by Vercel Cron (see vercel.json), which sends
 * `Authorization: Bearer $CRON_SECRET`. Each call works through the next
 * slice of the watchlist and re-checks the companies it has gone longest
 * without checking, so the whole list gets covered over successive runs
 * even though one run has to fit inside the function time limit. */
export async function GET(req: Request) {
  if (!isCronAuthorized(req.headers.get("authorization"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const result = await runIngestionPipeline({ maxCompanies: 40, budgetMs: 48_000 });
    const digest = await sendDigest({ newlyQualified: result.newlyQualified, changes: result.changes });
    return NextResponse.json({
      ok: true,
      companies: result.companies_touched,
      qualified: result.qualified,
      newlyQualified: result.newlyQualified.length,
      changes: result.changes.length,
      stoppedEarly: result.stoppedEarly,
      errors: result.errors.length,
      digest,
    });
  } catch (err) {
    console.error("[cron] scan failed", err);
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 500 });
  }
}

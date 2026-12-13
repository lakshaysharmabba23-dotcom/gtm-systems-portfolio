import { NextResponse } from "next/server";
import { runIngestionPipeline } from "@/lib/jobs/pipeline";
import { requireAdminResponse } from "@/lib/auth-server";
import { sendDigest } from "@/lib/notify";

// Vercel Hobby's ceiling without extra config; a full run makes many network calls.
export const maxDuration = 60;

export async function POST(req: Request) {
  const denied = await requireAdminResponse();
  if (denied) return denied;
  try {
    const body = await req.json().catch(() => ({}));
    const requested = typeof body?.maxCompanies === "number" ? body.maxCompanies : 10;
    const maxCompanies = Math.min(Math.max(Math.floor(requested), 1), 100);
    const targetCompanies = Array.isArray(body?.targetCompanies)
      ? body.targetCompanies
          .map((s: unknown) => String(s).trim().slice(0, 120))
          .filter(Boolean)
          .slice(0, 10)
      : undefined;

    const result = await runIngestionPipeline({ maxCompanies, targetCompanies, budgetMs: 48_000 });
    // Changes found by a manual scan won't be 'new' again for the next scheduled one, so announce them now.
    await sendDigest({ newlyQualified: result.newlyQualified, changes: result.changes });
    return NextResponse.json({
      success: true,
      result,
    });
  } catch (error: any) {
    console.error("Pipeline run error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to execute pipeline" },
      { status: 500 }
    );
  }
}

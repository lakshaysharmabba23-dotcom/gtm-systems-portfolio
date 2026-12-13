import { NextResponse } from "next/server";
import { researchICP } from "@/lib/icp-research";
import { requireAdminResponse } from "@/lib/auth-server";

export async function POST(request: Request): Promise<Response> {
  const denied = await requireAdminResponse();
  if (denied) return denied;
  const body = (await request.json().catch(() => null)) as { company_name?: string } | null;
  const companyName = body?.company_name?.trim();
  if (!companyName) {
    return NextResponse.json({ error: "company_name is required" }, { status: 400 });
  }

  try {
    const result = await researchICP(companyName);
    return NextResponse.json(result);
  } catch (err) {
    console.error(`[icp-research] failed for ${companyName}`, err);
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}

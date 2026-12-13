import { NextResponse } from "next/server";
import { getRepository } from "@/lib/db";
import { CreateWaterfallPolicySchema } from "@/lib/types";

export async function GET() {
  try {
    const repo = getRepository();
    const policies = await repo.getWaterfallPolicies();
    return NextResponse.json({ policies });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = CreateWaterfallPolicySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid policy", details: parsed.error.format() }, { status: 400 });
    }

    const repo = getRepository();
    const policy = await repo.saveWaterfallPolicy(parsed.data);
    return NextResponse.json({ policy });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

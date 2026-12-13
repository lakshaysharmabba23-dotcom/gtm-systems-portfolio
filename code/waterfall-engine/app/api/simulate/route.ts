import { NextResponse } from "next/server";
import { getRepository } from "@/lib/db";
import { WaterfallEngine } from "@/lib/engine/waterfall";
import { defaultProviderRegistry } from "@/lib/providers/registry";
import { defaultVerifier } from "@/lib/verification";
import { EnrichmentField } from "@/lib/types";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { contact, requiredFields, policyId, skipCache } = body;

    const repo = getRepository();
    const policy = policyId
      ? await repo.getWaterfallPolicyById(policyId)
      : await repo.getDefaultWaterfallPolicy();

    if (!policy) {
      return NextResponse.json({ error: "Policy not found" }, { status: 400 });
    }

    const tempContact = await repo.saveContact(contact);
    const engine = new WaterfallEngine(repo, defaultProviderRegistry, defaultVerifier);

    const result = await engine.processContact(
      tempContact,
      (requiredFields || ["email", "phone", "title", "linkedin_url"]) as EnrichmentField[],
      policy,
      { skipCache: Boolean(skipCache) }
    );

    return NextResponse.json({ result });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

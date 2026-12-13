import { NextResponse } from "next/server";
import { getRepository } from "@/lib/db";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const repo = getRepository();
    const contact = await repo.getContactById(id);

    if (!contact) {
      return NextResponse.json({ error: "Contact not found" }, { status: 404 });
    }

    const attributes = await repo.getContactAttributes(id);
    const verificationResults = await repo.getVerificationResults(id);
    const providerRequests = await repo.getProviderRequests({ contactId: id });

    return NextResponse.json({
      contact,
      attributes,
      verificationResults,
      providerRequests,
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

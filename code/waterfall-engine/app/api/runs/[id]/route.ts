import { NextResponse } from "next/server";
import { getRepository } from "@/lib/db";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const repo = getRepository();
    const run = await repo.getEnrichmentRunById(id);

    if (!run) {
      return NextResponse.json({ error: "Run not found" }, { status: 404 });
    }

    const items = await repo.getEnrichmentRunItems(id);

    // Fetch contact details for each run item
    const contactsWithItems = await Promise.all(
      items.map(async (item) => {
        const contact = await repo.getContactById(item.contact_id);
        return {
          ...item,
          contact,
        };
      })
    );

    return NextResponse.json({
      run,
      items: contactsWithItems,
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

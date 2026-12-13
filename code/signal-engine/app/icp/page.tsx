import { getActiveICPConfig } from "@/lib/data-access";
import { isSupabaseConfigured } from "@/lib/supabase";
import { PageHeader } from "@/components/ui";
import ResearchPanel from "@/app/icp/ResearchPanel";
import { IcpForm } from "@/app/icp/IcpForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ideal customer" };

export default async function ICPConfigPage() {
  const icp = await getActiveICPConfig();

  return (
    <div className="flex max-w-3xl flex-col gap-10">
      <PageHeader title="Ideal customer">
        Describe who you want to sell to. Every account is scored against this, and only the ones that clear the bar get an outreach brief.
        {icp.id === "default-icp" &&
          " No profile is saved yet, so accounts are currently ranked on their signals alone: how strong they are and how recent. Company size, industry and location need a data provider such as Apollo."}
      </PageHeader>
      <ResearchPanel />
      <IcpForm icp={icp} canSave={isSupabaseConfigured()} />
    </div>
  );
}

import { getAccounts } from "@/lib/data-access";
import { toCsv } from "@/lib/csv";

export const dynamic = "force-dynamic";

/** The accounts list as a spreadsheet — the same public data the Accounts
 * page shows, in a form that can be filtered, shared, or pulled into a CRM. */
export async function GET() {
  const accounts = (await getAccounts()).sort((a, b) => (b.score?.total_score ?? -1) - (a.score?.total_score ?? -1));
  const csv = toCsv(
    ["Company", "Website", "Score", "Status", "Industry", "Employees", "Country", "Funding stage", "Tools seen", "Signals", "Latest signal", "Latest signal link", "Why now"],
    accounts.map((a) => [
      a.company.name,
      a.company.domain ? `https://${a.company.domain}` : "",
      a.score?.total_score ?? "",
      a.score ? (a.score.qualified ? "Qualified" : "Needs review") : "",
      a.company.industry,
      a.company.employee_count,
      a.company.country,
      a.company.funding_stage,
      a.company.technologies.join("; "),
      a.signalCount,
      a.latestSignal?.signal_title,
      a.latestSignal?.source_url,
      a.whyNowSummary,
    ])
  );
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="signal-engine-accounts-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}

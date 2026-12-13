import { withBase } from "@/lib/base-path";
import Link from "next/link";
import { getAccounts } from "@/lib/data-access";
import { isAdmin } from "@/lib/auth-server";
import { QuickIngestBar } from "@/components/QuickIngestBar";
import { EmptyState, PageHeader, ScoreRing, SignalBadge, StatusChip } from "@/components/ui";
import { timeAgo } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Accounts" };

type Filter = "all" | "qualified" | "review";

export default async function AccountsPage({ searchParams }: { searchParams: Promise<{ filter?: string; q?: string }> }) {
  const params = await searchParams;
  const filter: Filter = params.filter === "qualified" || params.filter === "review" ? params.filter : "all";
  const q = (params.q ?? "").trim().toLowerCase();

  const [all, admin] = await Promise.all([getAccounts(), isAdmin()]);

  const accounts = all
    .filter((a) => (filter === "qualified" ? a.score?.qualified : filter === "review" ? !a.score?.qualified : true))
    .filter((a) => !q || a.company.name.toLowerCase().includes(q) || (a.company.domain ?? "").toLowerCase().includes(q))
    .sort((a, b) => (b.score?.total_score ?? -1) - (a.score?.total_score ?? -1));

  const counts = {
    all: all.length,
    qualified: all.filter((a) => a.score?.qualified).length,
    review: all.filter((a) => !a.score?.qualified).length,
  };
  const href = (f: Filter) => `/accounts?${new URLSearchParams({ ...(f !== "all" ? { filter: f } : {}), ...(q ? { q } : {}) })}`;

  return (
    <div className="flex flex-col gap-10">
      <PageHeader title="Accounts">
        Every company we&apos;ve picked up a signal for, best first. Open one to see the evidence behind its score.
      </PageHeader>

      {admin && <QuickIngestBar />}

      {all.length === 0 ? (
        <EmptyState title="No accounts yet">
          {admin ? "Use the box above to look up a company, or run a scan from the overview." : "The owner hasn't added any yet."}
        </EmptyState>
      ) : (
        <section className="flex flex-col gap-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex gap-1" role="tablist" aria-label="Filter accounts">
              {(["all", "qualified", "review"] as const).map((f) => (
                <Link
                  key={f}
                  href={href(f)}
                  role="tab"
                  aria-selected={filter === f}
                  className={`rounded-full px-3.5 py-1.5 text-sm transition ${
                    filter === f ? "bg-ink text-bg" : "text-muted hover:bg-sunken hover:text-ink"
                  }`}
                >
                  {f === "all" ? "All" : f === "qualified" ? "Qualified" : "Needs review"}
                  <span className="tnum ml-1.5 font-mono text-xs opacity-70">{counts[f]}</span>
                </Link>
              ))}
            </div>
            <div className="flex items-center gap-4">
            <a href={withBase("/api/export")} className="link whitespace-nowrap text-sm text-muted">
              Export CSV
            </a>
            <form action="/accounts" className="sm:w-64">
              {filter !== "all" && <input type="hidden" name="filter" value={filter} />}
              <input name="q" defaultValue={params.q ?? ""} placeholder="Search by name or site" className="input py-2" aria-label="Search accounts" />
            </form>
            </div>
          </div>

          {accounts.length === 0 ? (
            <p className="py-10 text-center text-muted">No accounts match that.</p>
          ) : (
            <ul className="card divide-y divide-line">
              {accounts.map((a) => (
                <li key={a.company.id}>
                  <Link
                    href={`/accounts/${a.company.id}`}
                    className="grid grid-cols-[auto_1fr] items-start gap-x-4 gap-y-3 p-5 transition hover:bg-sunken/60 md:grid-cols-[auto_15rem_1fr_auto] md:items-center md:gap-x-6"
                  >
                    <ScoreRing score={a.score?.total_score} qualified={a.score?.qualified} />

                    <div className="min-w-0">
                      <div className="truncate text-[17px] font-medium">{a.company.name}</div>
                      <div className="mt-0.5 truncate font-mono text-xs text-faint">{a.company.domain ?? "website unknown"}</div>
                    </div>

                    <div className="col-span-2 min-w-0 md:col-span-1">
                      {a.latestSignal ? (
                        <>
                          <div className="flex items-center gap-2">
                            <SignalBadge type={a.latestSignal.signal_type} />
                            <span className="text-xs text-faint">
                              {a.signalCount} {a.signalCount === 1 ? "signal" : "signals"} · {timeAgo(a.latestSignal.detected_at)}
                            </span>
                          </div>
                          <p className="mt-1.5 line-clamp-2 text-[15px] leading-relaxed text-muted">
                            {a.whyNowSummary ?? a.latestSignal.signal_title}
                          </p>
                        </>
                      ) : (
                        <span className="text-sm text-faint">No signals yet</span>
                      )}
                    </div>

                    <div className="hidden md:block">
                      <StatusChip qualified={a.score?.qualified} />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

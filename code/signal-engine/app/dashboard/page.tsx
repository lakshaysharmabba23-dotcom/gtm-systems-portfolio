import Link from "next/link";
import { getAccounts, getDashboardStats, getRecentChanges } from "@/lib/data-access";
import { isAdmin } from "@/lib/auth-server";
import { isSupabaseConfigured } from "@/lib/supabase";
import { RunPipelineButton } from "@/components/RunPipelineButton";
import { EmptyState, PageHeader, ScoreRing, SectionTitle, SignalBadge } from "@/components/ui";
import { SIGNAL_HUE, SIGNAL_LABEL, timeAgo } from "@/lib/format";
import type { SignalType } from "@/lib/types";

export const dynamic = "force-dynamic";
export const metadata = { title: "Overview" };

function Stat({ value, label }: { value: string | number; label: string }) {
  return (
    <div className="px-1 py-1 md:px-6 md:first:pl-0">
      <div className="tnum font-display text-5xl leading-none">{value}</div>
      <div className="mt-2 text-sm text-muted">{label}</div>
    </div>
  );
}

export default async function DashboardPage() {
  const [stats, accounts, admin, changes] = await Promise.all([getDashboardStats(), getAccounts(), isAdmin(), getRecentChanges(3)]);
  const live = isSupabaseConfigured();

  const top = accounts
    .filter((a) => a.score)
    .sort((a, b) => Number(b.score!.qualified) - Number(a.score!.qualified) || b.score!.total_score - a.score!.total_score)
    .slice(0, 5);

  const mix = Object.entries(stats.signalsByType) as Array<[SignalType, number]>;
  const mixMax = Math.max(1, ...mix.map(([, n]) => n));
  const newest = stats.recentSignals[0]?.detected_at;

  const subtitle =
    accounts.length === 0
      ? "Nothing has been scanned yet."
      : `${stats.uniqueCompanies} companies scored, ${stats.qualifiedAccounts} worth contacting now. Newest signal ${timeAgo(newest)}.`;

  return (
    <div className="flex flex-col gap-14">
      <PageHeader title="Who's worth a call right now." actions={admin ? <RunPipelineButton /> : undefined}>
        {subtitle}
        {!live && " This copy shows fictional sample companies."}
      </PageHeader>

      {accounts.length === 0 ? (
        <EmptyState
          title="No accounts yet"
          action={
            admin ? (
              <Link href="/accounts" className="btn-primary">
                Look up a company
              </Link>
            ) : undefined
          }
        >
          {admin
            ? "Run a scan to pull in signals from public sources, or look up a specific company."
            : "The owner hasn't run a scan yet. Check back soon."}
        </EmptyState>
      ) : (
        <>
          <section aria-label="Totals" className="grid grid-cols-2 gap-x-0 gap-y-8 md:grid-cols-4 md:divide-x md:divide-line">
            <Stat value={stats.uniqueCompanies} label="Companies tracked" />
            <Stat value={stats.qualifiedAccounts} label="Worth contacting now" />
            <Stat value={stats.totalSignals} label="Signals collected" />
            <Stat value={stats.avgScore} label="Average score" />
          </section>

          <div className="grid gap-12 lg:grid-cols-[1fr_20rem]">
            <section>
              <SectionTitle aside={<Link href="/accounts" className="link">All accounts</Link>}>Best bets</SectionTitle>
              <ul className="card divide-y divide-line">
                {top.map((a) => (
                  <li key={a.company.id}>
                    <Link href={`/accounts/${a.company.id}`} className="flex items-start gap-4 p-5 transition hover:bg-sunken/60">
                      <ScoreRing score={a.score?.total_score} qualified={a.score?.qualified} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                          <span className="text-[17px] font-medium">{a.company.name}</span>
                          {a.company.domain && <span className="font-mono text-xs text-faint">{a.company.domain}</span>}
                        </div>
                        <p className="mt-1.5 line-clamp-2 text-[15px] leading-relaxed text-muted">
                          {a.whyNowSummary ?? a.latestSignal?.signal_title ?? "Signal detected."}
                        </p>
                      </div>
                      {a.latestSignal && (
                        <div className="hidden shrink-0 sm:block">
                          <SignalBadge type={a.latestSignal.signal_type} />
                        </div>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>

            <section>
              <SectionTitle>What&apos;s driving it</SectionTitle>
              <ul className="space-y-3.5">
                {mix
                  .sort((a, b) => b[1] - a[1])
                  .map(([type, count]) => (
                    <li key={type}>
                      <div className="mb-1.5 flex justify-between text-sm">
                        <span>{SIGNAL_LABEL[type] ?? type}</span>
                        <span className="tnum font-mono text-muted">{count}</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-sunken">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${(count / mixMax) * 100}%`, background: `hsl(${SIGNAL_HUE[type] ?? 90} 45% 48%)` }}
                        />
                      </div>
                    </li>
                  ))}
              </ul>
            </section>
          </div>

          {changes.length > 0 && (
            <section>
              <SectionTitle aside={<Link href="/changes" className="link">Everything that changed</Link>}>Just noticed</SectionTitle>
              <ul className="grid gap-4 md:grid-cols-3">
                {changes.map(({ signal: s, companyId, companyName }, i) => (
                  <li key={i} className="card p-5">
                    <Link href={`/accounts/${companyId}`} className="text-sm font-medium transition hover:text-accent">
                      {companyName}
                    </Link>
                    <p className="mt-2 text-[15px] leading-snug">{s.signal_title}</p>
                    <p className="mt-3 text-xs text-faint">
                      {s.source_name} · {timeAgo(s.detected_at)}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section>
            <SectionTitle>Latest signals</SectionTitle>
            <ul className="divide-y divide-line border-y border-line">
              {stats.recentSignals.map((s, i) => (
                <li key={i} className="grid gap-1.5 py-4 sm:grid-cols-[11rem_7.5rem_1fr_auto] sm:items-center sm:gap-x-5">
                  <div className="truncate font-medium">{s.company_name}</div>
                  <div>
                    <SignalBadge type={s.signal_type} />
                  </div>
                  <a
                    href={s.source_url}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="min-w-0 flex-1 truncate text-[15px] text-muted transition hover:text-ink"
                  >
                    {s.signal_title}
                  </a>
                  <div className="text-sm text-faint">
                    {s.source_name} · {timeAgo(s.detected_at)}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}

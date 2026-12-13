import Link from "next/link";
import { getRecentChanges } from "@/lib/data-access";
import { EmptyState, PageHeader } from "@/components/ui";
import { timeAgo } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "What changed" };

const KIND: Record<string, string> = {
  "Page change monitor": "Page changed",
  "Certificate Transparency Log": "New subdomain",
  GitHub: "New repo",
};

function dayLabel(iso: string): string {
  const d = new Date(iso);
  const days = Math.floor((Date.now() - d.getTime()) / 86_400_000);
  if (days < 1) return "Today";
  if (days < 2) return "Yesterday";
  return d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
}

export default async function ChangesPage() {
  const changes = await getRecentChanges(60);

  const groups: Array<{ label: string; items: typeof changes }> = [];
  for (const c of changes) {
    const label = dayLabel(c.signal.detected_at);
    const last = groups[groups.length - 1];
    if (last?.label === label) last.items.push(c);
    else groups.push({ label, items: [c] });
  }

  return (
    <div className="flex flex-col gap-12">
      <PageHeader title="What changed">
        Pricing pages edited, subdomains stood up and repositories published at the companies we watch — noticed by comparing against what we saw last
        time. Most of this never makes the news.
      </PageHeader>

      {changes.length === 0 ? (
        <EmptyState title="Nothing has changed yet">
          The first scan of a company only records a baseline. Changes show up from the second scan onward, so this page fills in as the watchlist is
          re-checked over the next few days.
        </EmptyState>
      ) : (
        groups.map((g) => (
          <section key={g.label}>
            <h2 className="mb-4 font-display text-2xl">{g.label}</h2>
            <ul className="card divide-y divide-line">
              {g.items.map(({ signal: s, companyId, companyName }, i) => (
                <li key={`${s.source_url}-${i}`} className="p-5">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                    <span className="chip bg-accent-soft text-accent">{KIND[s.source_name] ?? "Change"}</span>
                    <Link href={`/accounts/${companyId}`} className="font-medium transition hover:text-accent">
                      {companyName}
                    </Link>
                    <span className="text-faint">{timeAgo(s.detected_at)}</span>
                  </div>
                  <a
                    href={s.source_url}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="mt-2 block text-[17px] font-medium leading-snug transition hover:text-accent"
                  >
                    {s.signal_title} ↗
                  </a>
                  {s.signal_description && <p className="mt-1.5 text-[15px] leading-relaxed text-muted">{s.signal_description}</p>}
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}

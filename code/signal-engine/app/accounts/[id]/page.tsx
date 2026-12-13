import Link from "next/link";
import { notFound } from "next/navigation";
import { getAccountDetail } from "@/lib/data-access";
import { ScoreRing, SectionTitle, SignalBadge, StatusChip } from "@/components/ui";
import { FACTOR_LABEL, formatUsd, timeAgo } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const account = await getAccountDetail((await params).id);
  return { title: account?.company.name ?? "Account" };
}

function Fact({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="flex justify-between gap-4 py-2.5 text-[15px]">
      <dt className="text-muted">{label}</dt>
      <dd className={value ? "text-right" : "text-right text-faint"}>{value ?? "Unknown"}</dd>
    </div>
  );
}

export default async function AccountDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const account = await getAccountDetail((await params).id);
  if (!account) notFound();

  const { company, signals, score, whyNow } = account;
  const evidence = Array.isArray(whyNow?.evidence) ? whyNow!.evidence : [];
  const knownFacts = [company.industry, company.employee_count, company.country, company.funding_stage].some((v) => v !== null && v !== undefined);

  return (
    <div className="flex flex-col gap-10">
      <div>
        <Link href="/accounts" className="text-sm text-muted transition hover:text-ink">
          ← All accounts
        </Link>
        <div className="mt-5 flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="font-display text-5xl leading-none">{company.name}</h1>
              <StatusChip qualified={score?.qualified} />
            </div>
            {company.domain ? (
              <a href={`https://${company.domain}`} target="_blank" rel="noopener noreferrer" className="link mt-3 inline-block font-mono text-sm text-muted">
                {company.domain} ↗
              </a>
            ) : (
              <p className="mt-3 text-sm text-faint">Website not confirmed</p>
            )}
          </div>
          {score && (
            <div className="flex items-center gap-4">
              <ScoreRing score={score.total_score} qualified={score.qualified} size={76} />
              <div className="text-sm leading-relaxed text-muted">
                <div className="text-ink">Score {score.total_score} of 100</div>
                <div className="tnum font-mono text-xs">
                  fit {score.fit_score} · intent {score.intent_score} · recency {score.recency_score}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="grid gap-12 lg:grid-cols-[1fr_22rem]">
        <div className="flex flex-col gap-12">
          {whyNow ? (
            <section>
              <SectionTitle>Why now</SectionTitle>
              <div className="card p-6 md:p-8">
                <p className="font-display text-[1.7rem] leading-snug">{whyNow.why_now}</p>
                <dl className="mt-7 grid gap-6 border-t border-line pt-6 sm:grid-cols-2">
                  <div>
                    <dt className="text-sm text-muted">Likely problem</dt>
                    <dd className="mt-1.5 text-[15px] leading-relaxed">{whyNow.likely_problem}</dd>
                  </div>
                  <div>
                    <dt className="text-sm text-muted">How to open</dt>
                    <dd className="mt-1.5 text-[15px] leading-relaxed">{whyNow.recommended_angle}</dd>
                  </div>
                </dl>
                {evidence.length > 0 && (
                  <div className="mt-7 border-t border-line pt-6">
                    <h3 className="text-sm text-muted">Sources</h3>
                    <ul className="mt-3 space-y-2">
                      {evidence.map((e, i) => (
                        <li key={i} className="text-[15px]">
                          <a href={e.source_url} target="_blank" rel="noopener noreferrer nofollow" className="link">
                            {e.claim}
                          </a>
                          <span className="text-faint"> — {e.source_name}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
              <p className="mt-3 text-sm text-faint">
                {whyNow.provider === "demo"
                  ? "Assembled from a template using only the sources above. No AI model was involved."
                  : `Written by ${whyNow.provider}, restricted to the sources above. Any citation not in the evidence list is discarded.`}
              </p>
            </section>
          ) : (
            <section className="card p-6 text-[15px] leading-relaxed text-muted">
              This account is below the qualification threshold, so no outreach brief was written. The score breakdown shows what held it back.
            </section>
          )}

          <section>
            <SectionTitle aside={`${signals.length} found`}>Signals</SectionTitle>
            <ul className="divide-y divide-line border-y border-line">
              {signals.map((s, i) => (
                <li key={i} className="py-5">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <SignalBadge type={s.signal_type} />
                    <span className="text-sm text-faint">
                      {s.source_name} · {timeAgo(s.published_at ?? s.detected_at)}
                    </span>
                  </div>
                  <a href={s.source_url} target="_blank" rel="noopener noreferrer nofollow" className="mt-2 block text-[17px] font-medium leading-snug transition hover:text-accent">
                    {s.signal_title} ↗
                  </a>
                  {s.signal_description && (
                    <p className="mt-1.5 line-clamp-3 text-[15px] leading-relaxed text-muted">{s.signal_description}</p>
                  )}
                </li>
              ))}
            </ul>
          </section>
        </div>

        <aside className="flex flex-col gap-10">
          {score && (
            <section>
              <SectionTitle>How the score adds up</SectionTitle>
              <ul className="space-y-5">
                {score.reasons.filter((r) => r.max_points > 0).map((r) => (
                  <li key={r.factor}>
                    <div className="flex items-baseline justify-between text-sm">
                      <span className="font-medium">{FACTOR_LABEL[r.factor] ?? r.factor}</span>
                      <span className="tnum font-mono text-muted">
                        {r.points} / {r.max_points}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-sunken">
                      <div
                        className="h-full rounded-full bg-accent"
                        style={{ width: `${r.max_points ? Math.min(100, (r.points / r.max_points) * 100) : 0}%` }}
                      />
                    </div>
                    <p className="mt-1.5 text-[13px] leading-snug text-faint">{r.explanation}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section>
            <SectionTitle>About the company</SectionTitle>
            <dl className="divide-y divide-line border-y border-line">
              <Fact label="Industry" value={company.industry} />
              <Fact label="Size" value={company.employee_count ? `${company.employee_count.toLocaleString()} people` : null} />
              <Fact label="Location" value={[company.region, company.country].filter(Boolean).join(", ") || null} />
              <Fact
                label="Funding"
                value={[company.funding_stage, formatUsd(company.total_funding_usd)].filter(Boolean).join(" · ") || null}
              />
            </dl>
            {!knownFacts && (
              <p className="mt-3 text-[13px] leading-snug text-faint">
                Company details need a data provider (Apollo). Until one is connected they stay unknown rather than guessed.
              </p>
            )}
            {company.technologies.length > 0 && (
              <div className="mt-6">
                <h3 className="text-sm text-muted">Tools seen on their site and DNS</h3>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {company.technologies.map((t) => (
                    <span key={t} className="chip bg-sunken text-ink">
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}

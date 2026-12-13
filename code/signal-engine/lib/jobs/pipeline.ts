import { randomUUID } from "node:crypto";
import type { Company, CompanyEnrichment, ICPConfig, NormalizedSignal, RawSignal, SignalSource, WhyNowResult } from "@/lib/types";
import { DEMO_MODE, isSupabaseConfigured, supabaseAdmin } from "@/lib/supabase";
import { RssSignalSource } from "@/lib/ingestion/sources/rss";
import { RedditSignalSource } from "@/lib/ingestion/sources/reddit";
import { ScrapeSignalSource } from "@/lib/ingestion/sources/scrape";
import { HiringAtsSignalSource } from "@/lib/ingestion/sources/hiring-ats";
import { SerpSearchSignalSource } from "@/lib/ingestion/sources/serp-search";
import { GoogleNewsSignalSource } from "@/lib/ingestion/sources/google-news";
import { HackerNewsSignalSource } from "@/lib/ingestion/sources/hackernews";
import { HackerNewsHiringSignalSource } from "@/lib/ingestion/sources/hn-hiring";
import { RemoteOkSignalSource } from "@/lib/ingestion/sources/remoteok";
import { SecEdgarSignalSource } from "@/lib/ingestion/sources/sec-edgar";
import { ProductHuntSignalSource } from "@/lib/ingestion/sources/producthunt";
import { searchSignalsForCompany, searchWatchSignals } from "@/lib/ingestion/sources/company-search";
import { normalizeSignals } from "@/lib/ingestion/normalize";
import { dedupeTargets, parseTarget } from "@/lib/ingestion/target";
import { verifyDomainOwnership } from "@/lib/enrichment/domain-verify";
import { resolveCompany } from "@/lib/ingestion/entity-resolution";
import { enrichCompanyCached } from "@/lib/enrichment";
import { scoreCompany, type ScoringSignalInput } from "@/lib/scoring/engine";
import { generateWhyNow } from "@/lib/ai/why-now";
import { startJobRun, finishJobRun } from "@/lib/jobs/run-tracker";
import { withCap, withRetry } from "@/lib/jobs/retry";
import { loadSignalHistory, mergeSignals } from "@/lib/jobs/signal-history";
import { DEMO_COMPANIES, DEMO_ICP } from "@/lib/demo/seed-data";
import { getRuntimeAccounts, upsertRuntimeAccount } from "@/lib/demo/runtime-store";
import { getWatchlist, pickWatchlistTargets } from "@/lib/watchlist";
import { SIGNALS_ONLY_ICP, isStoredIcp } from "@/lib/scoring/default-icp";
import { isChangeSource } from "@/lib/monitoring/sources";
import type { NewlyQualified, NoticedChange } from "@/lib/notify";

export interface PipelineResult {
  run_id: string;
  companies_touched: number;
  qualified: number;
  persisted: boolean;
  errors: Array<{ message: string; context?: string }>;
  /** Companies the user asked for by name that a real search turned up
   * nothing for — reported honestly rather than silently dropped. */
  noSignalCompanies: string[];
  /** Crossed the qualification line in this run (or are new and qualified). */
  newlyQualified: NewlyQualified[];
  /** New page changes, subdomains and repos found in this run. */
  changes: NoticedChange[];
  /** True if the time budget ran out before every company was processed.
   * The next run picks up where this one stopped. */
  stoppedEarly: boolean;
}

export interface PipelineOptions {
  /** Caps how many companies get enriched/scored/why-now'd this run */
  maxCompanies?: number;
  /** Companies the user typed in: "Name" or "Name (domain.com)". */
  targetCompanies?: string[];
  /** Stop starting new work after this many milliseconds, so a serverless
   * function with a hard time limit finishes cleanly instead of being
   * killed mid-write. */
  budgetMs?: number;
}

const DIRECT_CHUNK = 4;
const MONITOR_BATCH_SIZE = 5;
const DEFAULT_MONITOR_MAX = 10;
const DEFAULT_WATCHLIST_BATCH = 4;
const WHY_NOW_EVIDENCE_LIMIT = 8;

const envNumber = (name: string, fallback: number) => {
  const n = Number(process.env[name]);
  return process.env[name] !== undefined && process.env[name] !== "" && Number.isFinite(n) && n >= 0 ? n : fallback;
};

/** Keep what we already knew when this run's enrichment came back empty
 * (the "none" provider says unknown for everything, every time). */
function enrichmentFields(e: CompanyEnrichment, prior?: Company | null) {
  return {
    industry: e.industry ?? prior?.industry ?? null,
    employee_count: e.employee_count ?? prior?.employee_count ?? null,
    country: e.country ?? prior?.country ?? null,
    region: e.region ?? prior?.region ?? null,
    funding_stage: e.funding_stage ?? prior?.funding_stage ?? null,
    total_funding_usd: e.total_funding_usd ?? prior?.total_funding_usd ?? null,
    technologies: e.technologies.length > 0 ? e.technologies : (prior?.technologies ?? []),
  };
}

async function loadActiveICPConfig(): Promise<ICPConfig> {
  if (!isSupabaseConfigured()) return DEMO_ICP;
  const { data } = await supabaseAdmin()
    .from("icp_configs")
    .select("*")
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data as ICPConfig) ?? SIGNALS_ONLY_ICP;
}

async function loadKnownCompanies(): Promise<Company[]> {
  if (!isSupabaseConfigured()) {
    // Sample mode: the bundled companies count as known, so a scan updates
    // them in place instead of adding a second copy of each.
    const runtime = getRuntimeAccounts().map((a) => a.company);
    const seen = new Set(runtime.map((c) => c.id));
    const stamp = new Date().toISOString();
    const seeds = DEMO_COMPANIES.filter((d) => !seen.has(d.company.id)).map((d) => ({ ...d.company, created_at: stamp, updated_at: stamp }));
    return [...runtime, ...seeds];
  }
  const { data, error } = await supabaseAdmin().from("companies").select("*");
  if (error) throw error;
  return (data ?? []) as Company[];
}

async function previouslyQualified(companyId: string): Promise<boolean | null> {
  if (!isSupabaseConfigured()) return getRuntimeAccounts().find((a) => a.company.id === companyId)?.score.qualified ?? null;
  const { data } = await supabaseAdmin()
    .from("scores")
    .select("qualified")
    .eq("company_id", companyId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data?.qualified as boolean | undefined) ?? null;
}

async function inChunks<T, R>(items: T[], size: number, fn: (item: T) => Promise<R>, shouldStop: () => boolean): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += size) {
    if (shouldStop()) break;
    out.push(...(await Promise.all(items.slice(i, i + size).map(fn))));
  }
  return out;
}

interface DirectSignalsResult {
  signals: NormalizedSignal[];
  /** Names (as parsed) that a real search found nothing for. */
  noSignalCompanies: string[];
  /** Technologies seen on a target's site and DNS, keyed by lowercased name. */
  technologiesByCompany: Map<string, string[]>;
  /** Verified (or user-stated) website per target, keyed by lowercased
   * name; null when none could be established. */
  domainsByCompany: Map<string, string | null>;
}

/** Runs a real, targeted search for each company and reports which came
 * back empty, so the caller can say "nothing public found" honestly. */
async function gatherDirectSignals(targets: string[], shouldStop: () => boolean): Promise<DirectSignalsResult> {
  const signals: NormalizedSignal[] = [];
  const noSignalCompanies: string[] = [];
  const technologiesByCompany = new Map<string, string[]>();
  const domainsByCompany = new Map<string, string | null>();

  const parsed = dedupeTargets(targets);
  const results = await inChunks(
    parsed,
    DIRECT_CHUNK,
    async ({ name, domain: statedDomain }) => {
      try {
        const result = await withRetry(() => searchSignalsForCompany(name, statedDomain), { label: `company-search:${name}` });
        return { name, ...result };
      } catch (err) {
        console.warn(`[pipeline] direct search failed for ${name}`, (err as Error).message);
        return { name, signals: [], technologies: [], domain: statedDomain };
      }
    },
    shouldStop
  );

  for (const { name, signals: raw, technologies, domain } of results) {
    const key = name.toLowerCase();
    domainsByCompany.set(key, domain);
    if (technologies.length > 0) technologiesByCompany.set(key, technologies);
    if (raw.length === 0) {
      noSignalCompanies.push(name);
      continue;
    }
    // The signal's own domain was a guess from the name; use the verified one.
    signals.push(...normalizeSignals(raw).map((s) => ({ ...s, domain })));
  }
  return { signals, noSignalCompanies, technologiesByCompany, domainsByCompany };
}

const emptyDirect = (): DirectSignalsResult => ({
  signals: [],
  noSignalCompanies: [],
  technologiesByCompany: new Map(),
  domainsByCompany: new Map(),
});

/** Re-checks companies we already hold for the things that only show up
 * by coming back: new subdomains, new public repos, changed pricing /
 * careers / team pages. Least recently touched first, so a capped run
 * rotates through the whole list over successive runs instead of
 * re-checking the same few forever. */
async function gatherMonitoringSignals(known: Company[], skipNames: Set<string>, shouldStop: () => boolean): Promise<NormalizedSignal[]> {
  const cap = envNumber("MONITOR_MAX_COMPANIES", DEFAULT_MONITOR_MAX);
  const targets = known
    .filter((c) => c.domain && !skipNames.has(c.name.toLowerCase()))
    .sort((a, b) => new Date(a.updated_at).getTime() - new Date(b.updated_at).getTime())
    .slice(0, cap);

  const results = await inChunks(
    targets,
    MONITOR_BATCH_SIZE,
    async (c) => {
      // Stored domains can be early guesses; never watch a site we can't tie to the company.
      if (!(await verifyDomainOwnership(c.name, c.domain!))) return [] as RawSignal[];
      return searchWatchSignals(c.name, c.domain!).catch((err) => {
        console.warn(`[pipeline] monitoring failed for ${c.name}`, (err as Error).message);
        return [] as RawSignal[];
      });
    },
    shouldStop
  );
  return normalizeSignals(results.flat());
}

function demoSignals(): NormalizedSignal[] {
  // Fresh timestamps so the seed companies read as active.
  const now = new Date().toISOString();
  return DEMO_COMPANIES.flatMap((seed) => seed.signals.map((s) => ({ ...s, detected_at: now, published_at: now })));
}

const SOURCE_CAP_MS = 20_000;

/** The broad sweep: sources that aren't about any one company. They hit
 * different hosts, so they run side by side — the sweep takes as long as
 * the slowest one rather than the sum — and one that hangs is abandoned
 * after SOURCE_CAP_MS instead of eating the whole time budget. */
async function gatherSourceSignals(shouldStop: () => boolean): Promise<NormalizedSignal[]> {
  if (shouldStop()) return [];
  const sources: SignalSource[] = [
    new RssSignalSource(),
    new RedditSignalSource(),
    new ScrapeSignalSource(),
    new HiringAtsSignalSource(),
    new SerpSearchSignalSource(),
    new GoogleNewsSignalSource(),
    new HackerNewsSignalSource(),
    new HackerNewsHiringSignalSource(),
    new RemoteOkSignalSource(),
    new SecEdgarSignalSource(),
    new ProductHuntSignalSource(),
  ];
  const results = await Promise.all(
    sources.map(async (source) => {
      try {
        return await withCap(
          withRetry(() => source.fetchSignals(), { label: `source:${source.name}` }),
          SOURCE_CAP_MS,
          [] as RawSignal[],
          () => console.warn(`[pipeline] source ${source.name} timed out, skipping`)
        );
      } catch (err) {
        console.warn(`[pipeline] source ${source.name} failed, skipping`, (err as Error).message);
        return [] as RawSignal[];
      }
    })
  );
  return normalizeSignals(results.flat());
}

interface CompanyGroup {
  company: Company | null;
  isNew: boolean;
  signals: NormalizedSignal[];
}

function groupSignalsByCompany(normalized: NormalizedSignal[], knownCompanies: Company[]): Map<string, CompanyGroup> {
  const groups = new Map<string, CompanyGroup>();
  for (const signal of normalized) {
    const resolvedSoFar = [...groups.values()].map((g) => g.company).filter((c): c is Company => c !== null);
    const resolution = resolveCompany(signal, [...knownCompanies, ...resolvedSoFar]);
    const key = resolution.company?.id ?? `new:${signal.company_name.toLowerCase()}`;
    const existing = groups.get(key);
    if (existing) {
      existing.signals.push(signal);
    } else {
      groups.set(key, { company: resolution.company, isNew: resolution.method === "new", signals: [signal] });
    }
  }
  return groups;
}

/** End-to-end: gather -> normalize -> resolve -> enrich -> merge with what
 * we already knew -> score -> why-now -> persist. */
export async function runIngestionPipeline(options: PipelineOptions = {}): Promise<PipelineResult> {
  const run_id = await startJobRun("ingestion-pipeline");
  const errors: Array<{ message: string; context?: string }> = [];
  const persisted = isSupabaseConfigured();
  const deadline = options.budgetMs ? Date.now() + options.budgetMs : Infinity;
  const shouldStop = () => Date.now() > deadline;
  // Gathering stops earlier than the overall deadline: what is found is
  // worthless unless there is still time to score and save it.
  const reserve = options.budgetMs ? Math.min(20_000, options.budgetMs * 0.4) : 0;
  const shouldStopGathering = () => Date.now() > deadline - reserve;

  let companiesTouched = 0;
  let qualifiedCount = 0;
  let recordsCreated = 0;
  let recordsSkipped = 0;
  let recordsProcessed = 0;
  let stoppedEarly = false;
  let noSignalCompanies: string[] = [];
  const newlyQualified: NewlyQualified[] = [];
  const changes: NoticedChange[] = [];

  try {
    const icp = await loadActiveICPConfig();
    const knownCompanies = await loadKnownCompanies();

    // 1. Companies to look up in full: what the user typed, plus (live
    //    only) the next few watchlist companies we haven't picked up yet.
    const userTargets = (options.targetCompanies ?? []).map(parseTarget).filter((t) => t.name);
    const watchTargets = DEMO_MODE
      ? []
      : pickWatchlistTargets(knownCompanies, getWatchlist(), envNumber("WATCHLIST_BATCH", DEFAULT_WATCHLIST_BATCH));
    const direct = await gatherDirectSignals(
      [...(options.targetCompanies ?? []), ...watchTargets],
      shouldStopGathering
    ).catch((err) => {
      console.warn("[pipeline] direct lookups failed", (err as Error).message);
      return emptyDirect();
    });
    const typed = new Set(userTargets.map((t) => t.name.toLowerCase()));
    noSignalCompanies = direct.noSignalCompanies.filter((n) => typed.has(n.toLowerCase()));
    const { technologiesByCompany, domainsByCompany } = direct;

    // 2. Everything else, in priority order so a capped run keeps the
    //    most useful companies: typed/watchlist, then re-checks, then the broad sweep.
    const normalized: NormalizedSignal[] = [...direct.signals];
    if (DEMO_MODE) {
      normalized.push(...demoSignals());
    } else {
      normalized.push(...(await gatherMonitoringSignals(knownCompanies, new Set(domainsByCompany.keys()), shouldStopGathering)));
      normalized.push(...(await gatherSourceSignals(shouldStopGathering)));
    }
    recordsProcessed = normalized.length;

    const groups = [...groupSignalsByCompany(normalized, knownCompanies).values()];
    const entries = options.maxCompanies ? groups.slice(0, options.maxCompanies) : groups;

    for (const [index, group] of entries.entries()) {
      if (shouldStop()) {
        stoppedEarly = true;
        recordsSkipped += entries.length - index;
        break;
      }
      const primarySignal = group.signals[0]!;
      try {
        companiesTouched++;

        const { enrichment } = await withRetry(
          () => enrichCompanyCached({ company_name: primarySignal.company_name, domain: primarySignal.domain }),
          { label: `enrich:${primarySignal.company_name}` }
        );

        const now = new Date().toISOString();
        const company: Company = group.company
          ? { ...group.company, ...enrichmentFields(enrichment, group.company), updated_at: now }
          : {
              id: randomUUID(),
              name: primarySignal.company_name,
              domain: enrichment.domain,
              ...enrichmentFields(enrichment),
              created_at: now,
              updated_at: now,
            };
        if (group.isNew) recordsCreated++;

        // Domains: a verified or user-stated one wins; otherwise a brand-new
        // company's domain is only a guess from its name, so keep it only if
        // the homepage actually names the company — never link a wrong site.
        const key = company.name.toLowerCase();
        if (domainsByCompany.has(key)) {
          company.domain = domainsByCompany.get(key) ?? null;
        } else if (group.isNew && !DEMO_MODE && company.domain && !(await verifyDomainOwnership(company.name, company.domain))) {
          company.domain = null;
        }
        // A tech stack actually seen on their site/DNS beats a provider's guess.
        const liveTech = technologiesByCompany.get(key);
        if (liveTech && liveTech.length > 0) company.technologies = liveTech;

        // Score on everything we know about the company, not just this run.
        const history = group.company ? await loadSignalHistory(company.id) : [];
        const merged = mergeSignals(history, group.signals);

        if (persisted) {
          const { error: compErr } = await supabaseAdmin()
            .from("companies")
            .upsert({ ...company, is_demo: DEMO_MODE, updated_at: now }, { onConflict: "id" });
          if (compErr) {
            console.error("[pipeline] company upsert error:", compErr);
            throw compErr;
          }

          const { error: sigErr } = await supabaseAdmin()
            .from("signals")
            .upsert(
              merged.incoming.map((s) => ({
                company_id: company.id,
                company_name: s.company_name,
                domain: s.domain,
                signal_type: s.signal_type,
                signal_title: s.signal_title,
                signal_description: s.signal_description,
                source_url: s.source_url,
                source_name: s.source_name,
                detected_at: s.detected_at,
                published_at: s.published_at,
                raw_data: s.raw_data,
                is_demo: DEMO_MODE,
              })),
              { onConflict: "source_url,company_name" }
            );
          if (sigErr) throw sigErr;
        }

        for (const s of merged.added) {
          if (isChangeSource(s.source_name)) changes.push({ company: company.name, title: s.signal_title, url: s.source_url });
        }

        const scoringSignals: ScoringSignalInput[] = merged.all.map((s) => ({
          signal_type: s.signal_type,
          detected_at: s.detected_at,
          published_at: s.published_at,
        }));
        const score = scoreCompany(company, scoringSignals, icp);
        if (score.qualified) qualifiedCount++;

        const before = group.company ? await previouslyQualified(company.id) : null;
        if (score.qualified && before !== true) {
          newlyQualified.push({ id: company.id, name: company.name, score: score.total_score });
        }

        let scoreId: string | null = null;
        if (persisted) {
          const { data } = await supabaseAdmin()
            .from("scores")
            .insert({
              company_id: company.id,
              icp_config_id: isStoredIcp(icp) ? icp.id : null,
              fit_score: score.fit_score,
              intent_score: score.intent_score,
              recency_score: score.recency_score,
              total_score: score.total_score,
              qualified: score.qualified,
              reasons: score.reasons,
            })
            .select("id")
            .single();
          scoreId = (data?.id as string | undefined) ?? null;
        }

        let whyNow: WhyNowResult | null = null;
        if (score.qualified) {
          const evidence = merged.all.slice(0, WHY_NOW_EVIDENCE_LIMIT).map((s) => ({
            claim: s.signal_title,
            source_url: s.source_url,
            source_name: s.source_name,
          }));
          whyNow = await withRetry(() => generateWhyNow(company, score, evidence), { label: `why-now:${company.name}`, retries: 1 });
          if (persisted) {
            await supabaseAdmin().from("why_now_analyses").insert({
              company_id: company.id,
              score_id: scoreId,
              why_now: whyNow.why_now,
              likely_problem: whyNow.likely_problem,
              recommended_angle: whyNow.recommended_angle,
              evidence: whyNow.evidence,
              provider: whyNow.provider,
              cost_usd: whyNow.cost_usd,
            });
          }
        }

        if (!persisted) {
          upsertRuntimeAccount({ company, signals: merged.all, score, whyNow });
        }
      } catch (err) {
        recordsSkipped++;
        errors.push({ message: (err as Error).message, context: primarySignal.company_name });
      }
    }

    await finishJobRun(run_id, {
      // "failed" only when nothing succeeded; some errors alongside successes is a partial failure.
      status: errors.length === 0 ? "success" : errors.length >= companiesTouched ? "failed" : "partial_failure",
      records_processed: recordsProcessed,
      records_created: recordsCreated,
      records_skipped: recordsSkipped,
      errors,
    });

    return {
      run_id,
      companies_touched: companiesTouched,
      qualified: qualifiedCount,
      persisted,
      errors,
      noSignalCompanies,
      newlyQualified,
      changes,
      stoppedEarly,
    };
  } catch (err) {
    await finishJobRun(run_id, {
      status: "failed",
      records_processed: recordsProcessed,
      records_created: recordsCreated,
      records_skipped: recordsSkipped,
      errors: [...errors, { message: (err as Error).message }],
    });
    throw err;
  }
}

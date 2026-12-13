/** Unified read layer for dashboard + accounts pages. Uses Supabase if
 * configured, and falls back to the bundled demo dataset otherwise so
 * `npm run dev` renders something meaningful with zero setup. Pages
 * never talk to Supabase directly. */
import type { Company, ICPConfig, JobRun, NormalizedSignal, ScoreResult, SignalType, WhyNowResult } from "@/lib/types";
import { isSupabaseConfigured, supabaseAdmin } from "@/lib/supabase";
import { buildDemoDataset, buildDemoJobRuns, DEMO_ICP, type DemoAccount } from "@/lib/demo/seed-data";
import { getRuntimeAccounts } from "@/lib/demo/runtime-store";
import { SIGNALS_ONLY_ICP } from "@/lib/scoring/default-icp";
import { listRecentJobRuns } from "@/lib/jobs/run-tracker";
import { CHANGE_SOURCES, isChangeSource } from "@/lib/monitoring/sources";

/** Demo-mode accounts = the bundled fixtures + whatever direct ingestion
 * has actually found and scored in this process. Runtime accounts come
 * first so a company someone just searched for shows up above the seed
 * data, not buried under it. */
async function getAllDemoAccounts(): Promise<DemoAccount[]> {
  const seed = await buildDemoDataset();
  const runtime = getRuntimeAccounts();
  // A scanned copy replaces the bundled one with the same id.
  const scanned = new Set(runtime.map((a) => a.company.id));
  return [...runtime, ...seed.filter((a) => !scanned.has(a.company.id))];
}

export interface AccountRow {
  company: Company;
  latestSignal: NormalizedSignal | null;
  signalCount: number;
  score: ScoreResult | null;
  whyNowSummary: string | null;
}

export interface AccountDetail extends AccountRow {
  signals: NormalizedSignal[];
  whyNow: WhyNowResult | null;
}

export interface DashboardStats {
  totalSignals: number;
  uniqueCompanies: number;
  qualifiedAccounts: number;
  avgScore: number;
  signalsByType: Partial<Record<SignalType, number>>;
  recentSignals: NormalizedSignal[];
}

async function fromSupabaseAccounts(): Promise<AccountRow[]> {
  const db = supabaseAdmin();
  const [{ data: companies }, { data: signals }, { data: scores }, { data: whyNows }] = await Promise.all([
    db.from("companies").select("*").order("updated_at", { ascending: false }),
    db.from("signals").select("*").order("detected_at", { ascending: false }),
    db.from("scores").select("*").order("created_at", { ascending: false }),
    db.from("why_now_analyses").select("*").order("created_at", { ascending: false }),
  ]);

  return ((companies ?? []) as Company[]).map((company) => {
    const companySignals = ((signals ?? []) as (NormalizedSignal & { company_id: string })[]).filter(
      (s) => s.company_id === company.id
    );
    const score = ((scores ?? []) as (ScoreResult & { company_id: string })[]).find(
      (s) => s.company_id === company.id
    );
    const whyNow = ((whyNows ?? []) as (WhyNowResult & { company_id: string })[]).find(
      (w) => w.company_id === company.id
    );
    return {
      company,
      latestSignal: companySignals[0] ?? null,
      signalCount: companySignals.length,
      score: score ?? null,
      whyNowSummary: whyNow?.why_now ?? null,
    };
  });
}

export async function getAccounts(): Promise<AccountRow[]> {
  if (isSupabaseConfigured()) return fromSupabaseAccounts();

  const demo = await getAllDemoAccounts();
  return demo.map((d) => {
    return {
      company: d.company,
      latestSignal: d.signals[0] ?? null,
      signalCount: d.signals.length,
      score: d.score,
      whyNowSummary: d.whyNow?.why_now ?? null,
    };
  });
}

export async function getAccountDetail(companyId: string): Promise<AccountDetail | null> {
  if (isSupabaseConfigured()) {
    const db = supabaseAdmin();
    const [{ data: company }, { data: signals }, { data: score }, { data: whyNow }] = await Promise.all([
      db.from("companies").select("*").eq("id", companyId).maybeSingle(),
      db.from("signals").select("*").eq("company_id", companyId).order("detected_at", { ascending: false }),
      db.from("scores").select("*").eq("company_id", companyId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
      db.from("why_now_analyses").select("*").eq("company_id", companyId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    ]);
    if (!company) return null;

    return {
      company: company as Company,
      signals: (signals ?? []) as NormalizedSignal[],
      latestSignal: (signals ?? [])[0] ?? null,
      signalCount: (signals ?? []).length,
      score: (score as ScoreResult) ?? null,
      whyNow: (whyNow as WhyNowResult) ?? null,
      whyNowSummary: (whyNow as WhyNowResult | null)?.why_now ?? null,
    };
  }

  const demo = await getAllDemoAccounts();
  const match = demo.find((d) => d.company.id === companyId);
  if (!match) return null;
  return {
    company: match.company,
    signals: match.signals,
    latestSignal: match.signals[0] ?? null,
    signalCount: match.signals.length,
    score: match.score,
    whyNow: match.whyNow,
    whyNowSummary: match.whyNow?.why_now ?? null,
  };
}

async function getAllSignals(): Promise<NormalizedSignal[]> {
  if (isSupabaseConfigured()) {
    const { data } = await supabaseAdmin().from("signals").select("*").order("detected_at", { ascending: false });
    return (data ?? []) as NormalizedSignal[];
  }
  const demo = await getAllDemoAccounts();
  return demo
    .flatMap((d) => d.signals)
    .sort((a, b) => new Date(b.detected_at).getTime() - new Date(a.detected_at).getTime());
}

export async function getDashboardStats(): Promise<DashboardStats> {
  const [accounts, allSignals] = await Promise.all([getAccounts(), getAllSignals()]);

  const signalsByType: Partial<Record<SignalType, number>> = {};
  for (const s of allSignals) {
    signalsByType[s.signal_type] = (signalsByType[s.signal_type] ?? 0) + 1;
  }

  const scores = accounts.map((a) => a.score?.total_score).filter((s): s is number => typeof s === "number");
  const avgScore = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
  const qualifiedAccounts = accounts.filter((a) => a.score?.qualified).length;

  return {
    totalSignals: allSignals.length,
    uniqueCompanies: accounts.length,
    qualifiedAccounts,
    avgScore,
    signalsByType,
    recentSignals: allSignals.slice(0, 5),
  };
}

export interface ChangeItem {
  signal: NormalizedSignal;
  companyId: string;
  companyName: string;
}

/** What we noticed most recently: pages edited, subdomains stood up, repos
 * published. Ordered by when we first saw it, which is what "new" means. */
export async function getRecentChanges(limit = 40): Promise<ChangeItem[]> {
  if (isSupabaseConfigured()) {
    const { data } = await supabaseAdmin()
      .from("signals")
      .select("*")
      .in("source_name", [...CHANGE_SOURCES])
      .order("detected_at", { ascending: false })
      .limit(limit);
    return ((data ?? []) as Array<NormalizedSignal & { company_id: string }>).map((s) => ({
      signal: s,
      companyId: s.company_id,
      companyName: s.company_name,
    }));
  }
  const accounts = await getAllDemoAccounts();
  return accounts
    .flatMap((a) => a.signals.filter((s) => isChangeSource(s.source_name)).map((s) => ({ signal: s, companyId: a.company.id, companyName: a.company.name })))
    .sort((x, y) => new Date(y.signal.detected_at).getTime() - new Date(x.signal.detected_at).getTime())
    .slice(0, limit);
}

export async function getActiveICP(): Promise<ICPConfig> {
  if (isSupabaseConfigured()) {
    const { data } = await supabaseAdmin()
      .from("icp_configs")
      .select("*")
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    return (data as ICPConfig | null) ?? SIGNALS_ONLY_ICP;
  }
  return DEMO_ICP;
}

export async function getRecentJobRuns(limit = 10): Promise<JobRun[]> {
  if (isSupabaseConfigured()) return listRecentJobRuns(limit);

  // listRecentJobRuns already falls back to the in-process run tracker when
  // Supabase isn't configured — read it first so a real "Run Pipeline Now"
  // click actually shows up here instead of always being shadowed by the
  // two static illustrative rows below.
  const runs = await listRecentJobRuns(limit);
  return runs.length > 0 ? runs : buildDemoJobRuns();
}

export const getJobRuns = getRecentJobRuns;
export const getActiveICPConfig = getActiveICP;

/**
 * Core typed contracts shared across ingestion, enrichment, scoring, and AI.
 * Business logic (scoring, pipeline orchestration) depends only on these
 * interfaces, never on a specific provider — providers are swapped via env.
 */

// ── Signals ────────────────────────────────────────────────────────────

export type SignalType =
  | "hiring"
  | "funding"
  | "leadership_change"
  | "product_launch"
  | "expansion"
  | "news_mention"
  | "tech_adoption"
  | "other";

/** Raw output from a SignalSource, before normalization. */
export interface RawSignal {
  source_name: string;
  title: string;
  description: string;
  url: string;
  published_at: string | null; // ISO string, null if unknown
  raw_data: Record<string, unknown>;
}

/** A provider of signals. Each adapter is isolated — one failing source
 * must never take down ingestion of the others (see lib/jobs/pipeline.ts). */
export interface SignalSource {
  name: string;
  fetchSignals(): Promise<RawSignal[]>;
}

/** RawSignal after normalization: company extracted, signal typed. */
export interface NormalizedSignal {
  company_name: string;
  domain: string | null;
  signal_type: SignalType;
  signal_title: string;
  signal_description: string;
  source_url: string;
  source_name: string;
  detected_at: string; // ISO, when our pipeline saw it
  published_at: string | null; // ISO, when the source published it
  raw_data: Record<string, unknown>;
}

// ── Companies ──────────────────────────────────────────────────────────

export interface Company {
  id: string;
  name: string;
  domain: string | null;
  industry: string | null;
  employee_count: number | null;
  country: string | null;
  region: string | null;
  funding_stage: string | null;
  total_funding_usd: number | null;
  technologies: string[];
  created_at: string;
  updated_at: string;
}

// ── ICP configuration ─────────────────────────────────────────────────

export interface ScoringWeights {
  industry: number;
  employee: number;
  geography: number;
  funding: number;
  technology: number;
  signal_strength: number;
  signal_recency: number;
}

export interface ICPConfig {
  id: string;
  name: string;
  target_industries: string[];
  excluded_industries: string[];
  min_employees: number | null;
  max_employees: number | null;
  target_geographies: string[]; // countries or regions
  min_funding_usd: number | null;
  target_job_titles: string[];
  required_technologies: string[];
  weights: ScoringWeights;
  qualification_threshold: number; // total_score at/above this = "qualified"
  updated_at: string;
}

// ── Enrichment ─────────────────────────────────────────────────────────

export interface CompanyEnrichment {
  domain: string;
  employee_count: number | null;
  industry: string | null;
  country: string | null;
  region: string | null;
  funding_stage: string | null;
  total_funding_usd: number | null;
  technologies: string[];
  provider: string;
  cost_usd: number;
  fetched_at: string;
}

export interface EnrichmentProvider {
  name: string;
  enrichCompany(input: {
    company_name: string;
    domain: string | null;
  }): Promise<CompanyEnrichment>;
}

// ── Scoring ────────────────────────────────────────────────────────────

export interface ScoreReason {
  factor: keyof ScoringWeights;
  points: number;
  max_points: number;
  explanation: string;
}

export interface ScoreResult {
  fit_score: number; // industry + employee + geography + funding + technology
  intent_score: number; // signal_strength
  recency_score: number; // signal_recency
  total_score: number; // 0-100
  qualified: boolean;
  reasons: ScoreReason[];
}

// ── AI / why-now ──────────────────────────────────────────────────────

export interface Evidence {
  claim: string;
  source_url: string;
  source_name: string;
}

export interface WhyNowResult {
  why_now: string;
  likely_problem: string;
  recommended_angle: string;
  evidence: Evidence[];
  provider: string;
  cost_usd: number;
}

export interface AIProvider {
  name: string;
  /** Provider returns raw text; callers validate/parse against a zod schema.
   * Business logic never depends on a provider-specific request/response shape. */
  complete(input: {
    system: string;
    prompt: string;
    max_tokens?: number;
  }): Promise<{ text: string; cost_usd: number }>;
}

// ── Observability ──────────────────────────────────────────────────────

export type JobStatus = "running" | "success" | "partial_failure" | "failed";

export interface JobRun {
  run_id: string;
  job: string;
  started_at: string;
  finished_at: string | null;
  status: JobStatus;
  records_processed: number;
  records_created: number;
  records_skipped: number;
  errors: Array<{ message: string; context?: string }>;
}

export interface AccountStatus {
  status: "new" | "qualified" | "reviewing" | "disqualified" | "contacted";
}

import type { Company, ICPConfig, ScoreReason, ScoreResult, ScoringWeights, SignalType } from "@/lib/types";

/** Base intent strength per signal type, 0-100. Funding and hiring signals
 * are the strongest buying-intent indicators for a GTM tool; a plain news
 * mention is the weakest. Tune freely — this is the only place it lives. */
const SIGNAL_STRENGTH: Record<SignalType, number> = {
  funding: 90,
  hiring: 70,
  expansion: 65,
  leadership_change: 60,
  product_launch: 50,
  tech_adoption: 55,
  news_mention: 30,
  other: 20,
};

export interface ScoringSignalInput {
  signal_type: SignalType;
  detected_at: string;
  published_at: string | null;
}

function clamp(n: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, n));
}

function scoreIndustry(company: Company, icp: ICPConfig): { score: number; explanation: string } {
  if (company.industry && icp.excluded_industries.includes(company.industry)) {
    return { score: 0, explanation: `Industry "${company.industry}" is explicitly excluded` };
  }
  if (icp.target_industries.length === 0) {
    return { score: 100, explanation: "No target industries configured — treated as any industry" };
  }
  if (!company.industry) {
    return { score: 40, explanation: "Industry unknown — partial credit pending enrichment" };
  }
  if (icp.target_industries.includes(company.industry)) {
    return { score: 100, explanation: `Industry "${company.industry}" matches target list` };
  }
  return { score: 10, explanation: `Industry "${company.industry}" is not in the target list` };
}

function scoreEmployee(company: Company, icp: ICPConfig): { score: number; explanation: string } {
  const { min_employees, max_employees } = icp;
  if (min_employees === null && max_employees === null) {
    return { score: 100, explanation: "No employee range configured — treated as any size" };
  }
  if (company.employee_count === null) {
    return { score: 50, explanation: "Employee count unknown — partial credit pending enrichment" };
  }
  const n = company.employee_count;
  const lo = min_employees ?? 0;
  const hi = max_employees ?? Number.POSITIVE_INFINITY;
  if (n >= lo && n <= hi) {
    return { score: 100, explanation: `${n} employees is within target range ${lo}-${max_employees ?? "∞"}` };
  }
  const distance = n < lo ? lo - n : n - hi;
  const reference = hi === Number.POSITIVE_INFINITY ? lo || 1 : hi;
  const penalty = clamp((distance / Math.max(reference, 1)) * 100);
  return {
    score: clamp(100 - penalty),
    explanation: `${n} employees is outside target range ${lo}-${max_employees ?? "∞"}`,
  };
}

function scoreGeography(company: Company, icp: ICPConfig): { score: number; explanation: string } {
  if (icp.target_geographies.length === 0) {
    return { score: 100, explanation: "No target geography configured — treated as any location" };
  }
  const location = [company.country, company.region].filter(Boolean) as string[];
  if (location.length === 0) {
    return { score: 50, explanation: "Location unknown — partial credit pending enrichment" };
  }
  const matches = location.some((loc) => icp.target_geographies.includes(loc));
  return matches
    ? { score: 100, explanation: `Location (${location.join(", ")}) matches target geography` }
    : { score: 10, explanation: `Location (${location.join(", ")}) is outside target geography` };
}

function scoreFunding(company: Company, icp: ICPConfig): { score: number; explanation: string } {
  if (icp.min_funding_usd === null) {
    return { score: 100, explanation: "No minimum funding configured" };
  }
  if (company.total_funding_usd === null) {
    return { score: 40, explanation: "Funding amount unknown — partial credit pending enrichment" };
  }
  if (company.total_funding_usd >= icp.min_funding_usd) {
    return {
      score: 100,
      explanation: `$${company.total_funding_usd.toLocaleString()} funding meets the $${icp.min_funding_usd.toLocaleString()} minimum`,
    };
  }
  const ratio = company.total_funding_usd / icp.min_funding_usd;
  return {
    score: clamp(ratio * 100),
    explanation: `$${company.total_funding_usd.toLocaleString()} funding is below the $${icp.min_funding_usd.toLocaleString()} minimum`,
  };
}

function scoreTechnology(company: Company, icp: ICPConfig): { score: number; explanation: string } {
  if (icp.required_technologies.length === 0) {
    return { score: 100, explanation: "No required technologies configured" };
  }
  const matched = icp.required_technologies.filter((t) => company.technologies.includes(t));
  const score = clamp((matched.length / icp.required_technologies.length) * 100);
  return {
    score,
    explanation:
      matched.length > 0
        ? `Uses ${matched.length}/${icp.required_technologies.length} required technologies (${matched.join(", ")})`
        : "Uses none of the required technologies",
  };
}

/** A single signal is a hint; several different kinds landing close
 * together is a pattern (funding + hiring + a new pricing page is a
 * company that is actively building a sales motion). Each extra distinct
 * kind of signal inside this window adds CONVERGENCE_STEP points of
 * strength, up to CONVERGENCE_MAX. News mentions and "other" don't count
 * as independent evidence. */
const CONVERGENCE_WINDOW_DAYS = 45;
const CONVERGENCE_STEP = 10;
const CONVERGENCE_MAX = 20;
const WEAK_TYPES: SignalType[] = ["news_mention", "other"];

function scoreSignalStrength(signals: ScoringSignalInput[]): { score: number; explanation: string } {
  if (signals.length === 0) {
    return { score: 0, explanation: "No signals detected for this company" };
  }
  const strongest = signals.reduce((max, s) => Math.max(max, SIGNAL_STRENGTH[s.signal_type]), 0);
  const strongestType = signals.find((s) => SIGNAL_STRENGTH[s.signal_type] === strongest)!.signal_type;

  const recentKinds = new Set(
    signals
      .filter((s) => !WEAK_TYPES.includes(s.signal_type) && daysAgo(s.published_at ?? s.detected_at) <= CONVERGENCE_WINDOW_DAYS)
      .map((s) => s.signal_type)
  );
  const bonus = Math.min(CONVERGENCE_MAX, Math.max(0, recentKinds.size - 1) * CONVERGENCE_STEP);
  const score = Math.min(100, strongest + bonus);

  const base = `Strongest signal is "${strongestType}" (${strongest}/100 intent strength)`;
  return {
    score,
    explanation:
      bonus > 0
        ? `${base}, +${bonus} because ${recentKinds.size} different kinds of signal landed in the last ${CONVERGENCE_WINDOW_DAYS} days`
        : base,
  };
}

function daysAgo(iso: string): number {
  return (Date.now() - new Date(iso).getTime()) / (1000 * 60 * 60 * 24);
}

function scoreSignalRecency(signals: ScoringSignalInput[]): { score: number; explanation: string } {
  if (signals.length === 0) {
    return { score: 0, explanation: "No signals to date" };
  }
  const mostRecentDate = signals
    .map((s) => s.published_at ?? s.detected_at)
    .reduce((latest, d) => (new Date(d) > new Date(latest) ? d : latest));
  const age = daysAgo(mostRecentDate);
  let score: number;
  if (age <= 7) score = 100;
  else if (age <= 30) score = 70;
  else if (age <= 90) score = 40;
  else score = 15;
  return { score, explanation: `Most recent signal is ${Math.round(age)} day(s) old` };
}

/** Deterministic, explainable ICP scoring. No AI involved — every point is
 * traceable to a rule in this file, not a model's opinion. */
export function scoreCompany(
  company: Company,
  signals: ScoringSignalInput[],
  icp: ICPConfig
): ScoreResult {
  const dims: Array<{ key: keyof ScoringWeights; result: { score: number; explanation: string } }> = [
    { key: "industry", result: scoreIndustry(company, icp) },
    { key: "employee", result: scoreEmployee(company, icp) },
    { key: "geography", result: scoreGeography(company, icp) },
    { key: "funding", result: scoreFunding(company, icp) },
    { key: "technology", result: scoreTechnology(company, icp) },
    { key: "signal_strength", result: scoreSignalStrength(signals) },
    { key: "signal_recency", result: scoreSignalRecency(signals) },
  ];

  const reasons: ScoreReason[] = dims.map(({ key, result }) => ({
    factor: key,
    points: Number(((result.score / 100) * icp.weights[key]).toFixed(2)),
    max_points: icp.weights[key],
    explanation: result.explanation,
  }));

  const pointsFor = (keys: Array<keyof ScoringWeights>) =>
    reasons.filter((r) => keys.includes(r.factor)).reduce((sum, r) => sum + r.points, 0);

  const fit_score = pointsFor(["industry", "employee", "geography", "funding", "technology"]);
  const intent_score = pointsFor(["signal_strength"]);
  const recency_score = pointsFor(["signal_recency"]);
  const total_score = Number((fit_score + intent_score + recency_score).toFixed(2));

  return {
    fit_score: Number(fit_score.toFixed(2)),
    intent_score: Number(intent_score.toFixed(2)),
    recency_score: Number(recency_score.toFixed(2)),
    total_score,
    qualified: total_score >= icp.qualification_threshold,
    reasons,
  };
}

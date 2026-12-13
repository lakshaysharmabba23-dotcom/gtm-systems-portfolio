import type { Company, NormalizedSignal } from "@/lib/types";
import { normalizeCompanyName } from "@/lib/ingestion/normalize";

const FUZZY_MATCH_THRESHOLD = 0.9;

/** Jaro similarity, 0-1. Self-contained (no dependency) since this is the
 * only place it's needed. */
function jaroSimilarity(a: string, b: string): number {
  if (a === b) return 1;
  if (a.length === 0 || b.length === 0) return 0;

  const matchWindow = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1);
  const aMatches = new Array<boolean>(a.length).fill(false);
  const bMatches = new Array<boolean>(b.length).fill(false);

  let matches = 0;
  for (let i = 0; i < a.length; i++) {
    const start = Math.max(0, i - matchWindow);
    const end = Math.min(i + matchWindow + 1, b.length);
    for (let j = start; j < end; j++) {
      if (bMatches[j] || a[i] !== b[j]) continue;
      aMatches[i] = true;
      bMatches[j] = true;
      matches++;
      break;
    }
  }
  if (matches === 0) return 0;

  let transpositions = 0;
  let k = 0;
  for (let i = 0; i < a.length; i++) {
    if (!aMatches[i]) continue;
    while (!bMatches[k]) k++;
    if (a[i] !== b[k]) transpositions++;
    k++;
  }

  return (
    (matches / a.length + matches / b.length + (matches - transpositions / 2) / matches) / 3
  );
}

/** Jaro-Winkler: Jaro similarity with a bonus for a shared prefix (common
 * name variants share the start of the string, e.g. "Acme" vs "Acme Corp"). */
function jaroWinkler(a: string, b: string, prefixScale = 0.1): number {
  const jaro = jaroSimilarity(a, b);
  let prefixLen = 0;
  for (let i = 0; i < Math.min(4, a.length, b.length); i++) {
    if (a[i] !== b[i]) break;
    prefixLen++;
  }
  return jaro + prefixLen * prefixScale * (1 - jaro);
}

export type MatchMethod = "domain" | "exact_name" | "fuzzy_name" | "new";

export interface ResolutionResult {
  company: Company | null;
  method: MatchMethod;
  confidence: number;
}

/** Resolves a normalized signal's company against the known company list.
 * Order: domain match (highest confidence) -> exact normalized name ->
 * fuzzy name above threshold -> no match (caller creates a new company). */
export function resolveCompany(
  signal: NormalizedSignal,
  knownCompanies: Company[]
): ResolutionResult {
  if (signal.domain) {
    const byDomain = knownCompanies.find(
      (c) => c.domain && c.domain.toLowerCase() === signal.domain?.toLowerCase()
    );
    if (byDomain) return { company: byDomain, method: "domain", confidence: 1 };
  }

  const target = normalizeCompanyName(signal.company_name).toLowerCase();
  const byExactName = knownCompanies.find(
    (c) => normalizeCompanyName(c.name).toLowerCase() === target
  );
  if (byExactName) return { company: byExactName, method: "exact_name", confidence: 0.95 };

  let best: { company: Company; score: number } | null = null;
  for (const candidate of knownCompanies) {
    const score = jaroWinkler(target, normalizeCompanyName(candidate.name).toLowerCase());
    if (score >= FUZZY_MATCH_THRESHOLD && (!best || score > best.score)) {
      best = { company: candidate, score };
    }
  }
  if (best) return { company: best.company, method: "fuzzy_name", confidence: best.score };

  return { company: null, method: "new", confidence: 0 };
}

export { jaroWinkler };

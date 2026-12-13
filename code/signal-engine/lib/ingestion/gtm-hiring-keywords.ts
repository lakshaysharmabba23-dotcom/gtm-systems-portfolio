/** Shared across every hiring-signal source (ATS watchlist, RemoteOK, ...).
 * Broad on purpose — same philosophy as an outbound hiring-signal scraper: any of these titles means the company is staffing up its
 * outbound/GTM motion, which is the buying-intent signal we want.
 * Phrase-level or word-boundary matches only (a bare "sales" or "cro"
 * substring over-matches unrelated titles). */
const GTM_TITLE_PHRASES = [
  "sales development representative",
  "business development representative",
  "account executive",
  "revenue operations",
  "vp of sales",
  "vp sales",
  "head of sales",
  "chief revenue officer",
  "gtm engineer",
  "growth engineer",
  "sales development",
];
const GTM_TITLE_ACRONYMS = [/\bsdr\b/i, /\bbdr\b/i, /\brevops\b/i, /\bcro\b/i];

export function matchesGtmHiringTitle(title: string): boolean {
  const lower = title.toLowerCase();
  if (GTM_TITLE_PHRASES.some((p) => lower.includes(p))) return true;
  return GTM_TITLE_ACRONYMS.some((re) => re.test(title));
}

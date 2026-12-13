import type { RawSignal, SignalSource } from "@/lib/types";

interface EdgarHit {
  _id: string;
  _source: {
    ciks: string[];
    display_names: string[];
    file_date: string;
    adsh: string;
  };
}

interface EdgarResponse {
  hits: { hits: EdgarHit[] };
}

/** Form D is the SEC filing a private company (or fund) makes when it
 * raises money in an exempt offering — i.e. an actual funding round,
 * as an official regulatory record rather than a press mention. Real
 * structured company names, no extraction guessing.
 *
 * The catch, found by live-checking actual results: the clear majority
 * of Form D filers are investment SPVs and fund vehicles (a VC fund
 * filing for its OWN fund, or a real-estate syndication), not operating
 * companies raising a round — those aren't a GTM target at all. Filtered
 * out by name pattern below. Not perfect (some plausible real startups
 * still get through alongside genuine noise), but removes the majority
 * cheaply — "a Series of ... LLC" alone is close to a fund-vehicle
 * guarantee, it's the standard SPV boilerplate. */
const FUND_VEHICLE_PATTERN =
  /\b(funds?|ventures?|partners|spv|holdings?(\s+trust)?|trust|l\.?p\.?)\b|a series of/i;

function cleanCompanyName(displayName: string): string | null {
  // "Acme Inc.  (CIK 0001234567)" -> "Acme Inc."
  const withoutCik = displayName.replace(/\s*\(CIK\s+[\d]+\)\s*$/i, "").trim();
  if (FUND_VEHICLE_PATTERN.test(withoutCik)) return null;
  return withoutCik || null;
}

export class SecEdgarSignalSource implements SignalSource {
  name = "sec-edgar";

  async fetchSignals(): Promise<RawSignal[]> {
    try {
      const today = new Date();
      const weekAgo = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);
      const fmt = (d: Date) => d.toISOString().slice(0, 10);
      const url =
        `https://efts.sec.gov/LATEST/search-index?forms=D&dateRange=custom` +
        `&startdt=${fmt(weekAgo)}&enddt=${fmt(today)}`;

      const res = await fetch(url, {
        headers: { "User-Agent": "gtm-signal-engine/0.1 (portfolio project; no paid data feed)" },
        signal: AbortSignal.timeout(20_000),
      });
      if (!res.ok) {
        console.warn(`[sec-edgar] HTTP ${res.status}`);
        return [];
      }
      const json = (await res.json()) as EdgarResponse;
      const results: RawSignal[] = [];
      for (const hit of json.hits?.hits ?? []) {
        const rawName = hit._source.display_names?.[0];
        if (!rawName) continue;
        const companyName = cleanCompanyName(rawName);
        if (!companyName) continue;

        const cik = hit._source.ciks?.[0]?.replace(/^0+/, "") || hit._source.ciks?.[0];
        results.push({
          source_name: "SEC EDGAR (Form D)",
          title: `${companyName} filed Form D — new funding round`,
          description: `SEC Form D exempt-offering filing dated ${hit._source.file_date}.`,
          url: cik
            ? `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${cik}&type=D`
            : "https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&type=D",
          published_at: hit._source.file_date ?? null,
          raw_data: { watched_company: companyName, accession_number: hit._source.adsh },
        });
      }
      return results;
    } catch (err) {
      console.warn("[sec-edgar] fetch failed", (err as Error).message);
      return [];
    }
  }
}

export { cleanCompanyName };

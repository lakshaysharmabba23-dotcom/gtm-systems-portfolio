import type { RawSignal, SignalSource } from "@/lib/types";
import { SEO_PIPELINE_BASE_URL } from "@/lib/ingestion/seo-pipeline";

/** Broad intent phrases searched across the whole web (not just 3 fixed
 * outlets) via the free SEO Pipeline SERP endpoint — much wider coverage
 * than watching a handful of RSS feeds for the same information.
 *
 * No "opens new office" query on purpose — tried it, and even tightly
 * quoted it mostly surfaces small local businesses (dental practices,
 * pest control, legal aid) opening a location, not the kind of GTM
 * buying-intent signal this is meant to find. Not an extraction problem,
 * the query itself is just too generic a phrase to be useful here.
 * "expands operations to" is more specific and checked live — cleaner
 * results than the plain version.
 *
 * No G2-negative-review query — tried it too: G2's public review
 * snippets almost never reveal which company the reviewer works at
 * (that mapping is literally what G2 sells as paid "buyer intent" data),
 * so there was no reliable company_name to extract. Not built rather
 * than faked. */
const INTENT_QUERIES = [
  '"raises Series A"',
  '"raises Series B"',
  '"announces $" million in funding',
  '"appoints" "VP of Sales"',
  '"names" "Chief Revenue Officer"',
  '"expands operations to"',
  '"announces partnership with"',
];

interface SerpResponse {
  query: string;
  results: Array<{ title: string; url: string; description: string }>;
}

export class SerpSearchSignalSource implements SignalSource {
  name = "serp-search";

  async fetchSignals(): Promise<RawSignal[]> {
    const results: RawSignal[] = [];
    for (const query of INTENT_QUERIES) {
      try {
        const res = await fetch(`${SEO_PIPELINE_BASE_URL}/api/serp?q=${encodeURIComponent(query)}`, {
          signal: AbortSignal.timeout(20_000),
        });
        if (!res.ok) {
          console.warn(`[serp-search] query failed: ${query} (HTTP ${res.status})`);
          continue;
        }
        const json = (await res.json()) as SerpResponse;
        for (const r of json.results ?? []) {
          if (!r.title || !r.url) continue;
          results.push({
            source_name: "Google SERP",
            title: r.title,
            description: r.description ?? "",
            url: r.url,
            published_at: null,
            raw_data: { matched_query: query },
          });
        }
      } catch (err) {
        console.warn(`[serp-search] query failed: ${query}`, (err as Error).message);
      }
    }
    return results;
  }
}

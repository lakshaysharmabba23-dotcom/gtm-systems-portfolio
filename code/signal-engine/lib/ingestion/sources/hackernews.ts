import type { RawSignal, SignalSource } from "@/lib/types";

/** Free, no-key Algolia search over Hacker News. Good for startup/dev-tool
 * launches and hiring threads — same public API gtm-job-scraper's
 * personal-use/sources/hackernews.py uses. */
const QUERIES = ["show hn", "launch hn", "we are hiring", "raised a seed round"];

interface AlgoliaHit {
  objectID: string;
  title: string | null;
  url: string | null;
  story_text: string | null;
  author: string;
  created_at: string;
}

/** "Show HN: ProductName – description" is HN's own convention — without
 * stripping the prefix, the company-name extraction regex would grab
 * "Show HN" (both capitalized) as the "company" instead of the product
 * name that actually follows it. */
const HN_PREFIX_RE = /^(show|ask|launch|tell)\s+hn\s*[:\-–]\s*/i;

export function stripHnPrefix(title: string): string {
  return title.replace(HN_PREFIX_RE, "");
}

export class HackerNewsSignalSource implements SignalSource {
  name = "hackernews";

  async fetchSignals(): Promise<RawSignal[]> {
    const results: RawSignal[] = [];
    for (const query of QUERIES) {
      try {
        const url = `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(query)}&tags=story&hitsPerPage=15`;
        const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
        if (!res.ok) {
          console.warn(`[hackernews] query failed: ${query} (HTTP ${res.status})`);
          continue;
        }
        const json = (await res.json()) as { hits: AlgoliaHit[] };
        for (const hit of json.hits) {
          if (!hit.title) continue;
          results.push({
            source_name: "Hacker News",
            title: stripHnPrefix(hit.title),
            description: hit.story_text ?? "",
            url: hit.url ?? `https://news.ycombinator.com/item?id=${hit.objectID}`,
            published_at: hit.created_at,
            raw_data: { matched_query: query, author: hit.author },
          });
        }
      } catch (err) {
        console.warn(`[hackernews] query failed: ${query}`, (err as Error).message);
      }
    }
    return results;
  }
}

import Parser from "rss-parser";
import type { RawSignal, SignalSource } from "@/lib/types";

/** Same intent-phrase idea as the SERP source, but via Google News' own
 * free RSS search — no key, no rate-limit surprises, good redundancy if
 * the SEO Pipeline is ever down. No "opens new office" query — see the
 * comment in serp-search.ts, it's too generic a phrase to be useful
 * regardless of how tightly it's quoted. */
const QUERIES = ['"raises Series A"', '"raises Series B" funding', '"appoints" "VP of Sales"'];

const parser = new Parser({ timeout: 15_000 });

export class GoogleNewsSignalSource implements SignalSource {
  name = "google-news";

  async fetchSignals(): Promise<RawSignal[]> {
    const results: RawSignal[] = [];
    for (const query of QUERIES) {
      try {
        const url = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en-US&gl=US&ceid=US:en`;
        const feed = await parser.parseURL(url);
        for (const item of feed.items) {
          if (!item.title || !item.link) continue;
          results.push({
            source_name: "Google News",
            title: item.title,
            description: item.contentSnippet ?? "",
            url: item.link,
            published_at: item.isoDate ?? item.pubDate ?? null,
            raw_data: { matched_query: query },
          });
        }
      } catch (err) {
        console.warn(`[google-news] query failed: ${query}`, (err as Error).message);
      }
    }
    return results;
  }
}

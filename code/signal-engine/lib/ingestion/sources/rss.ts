import Parser from "rss-parser";
import type { RawSignal, SignalSource } from "@/lib/types";

/** Public feeds that regularly cover funding, hiring, and launch news —
 * no API key required. Add/remove freely; a bad feed just yields 0 items. */
const FEEDS = [
  { name: "TechCrunch", url: "https://techcrunch.com/feed/" },
  { name: "Crunchbase News", url: "https://news.crunchbase.com/feed/" },
  { name: "SaaStr", url: "https://www.saastr.com/feed/" },
];

const parser = new Parser({ timeout: 15_000 });

export class RssSignalSource implements SignalSource {
  name = "rss";

  async fetchSignals(): Promise<RawSignal[]> {
    const results: RawSignal[] = [];
    for (const feed of FEEDS) {
      try {
        const parsed = await parser.parseURL(feed.url);
        for (const item of parsed.items) {
          if (!item.title || !item.link) continue;
          results.push({
            source_name: feed.name,
            title: item.title,
            description: item.contentSnippet ?? item.content ?? "",
            url: item.link,
            published_at: item.isoDate ?? item.pubDate ?? null,
            raw_data: { guid: item.guid, categories: item.categories ?? [] },
          });
        }
      } catch (err) {
        // Isolated per-feed: a broken feed never blocks the others.
        console.warn(`[rss] feed failed: ${feed.name}`, (err as Error).message);
      }
    }
    return results;
  }
}

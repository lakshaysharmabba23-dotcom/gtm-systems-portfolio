import type { RawSignal, SignalSource } from "@/lib/types";
import { scrapeUrl } from "@/lib/ingestion/sources/scrape";

/** Today's launches, scraped from the public leaderboard page — no API
 * token needed (Product Hunt's real API requires OAuth app registration,
 * which is the kind of setup friction this project avoids by default).
 * Markdown links come back as "[N. ProductName](url)Tagline text". */
const LAUNCH_ENTRY_RE = /\[\d+\.\s+([^\]]+)\]\((https:\/\/www\.producthunt\.com\/products\/[^)]+)\)([^[]*)/g;

function todayLeaderboardUrl(): string {
  const now = new Date();
  return `https://www.producthunt.com/leaderboard/daily/${now.getUTCFullYear()}/${now.getUTCMonth() + 1}/${now.getUTCDate()}`;
}

export class ProductHuntSignalSource implements SignalSource {
  name = "producthunt";

  async fetchSignals(): Promise<RawSignal[]> {
    try {
      const scraped = await scrapeUrl(todayLeaderboardUrl());
      if (!scraped) return [];

      const results: RawSignal[] = [];
      for (const match of scraped.text.matchAll(LAUNCH_ENTRY_RE)) {
        const [, name, url, tagline] = match;
        if (!name || !url) continue;
        const productName = name.trim();
        const description = (tagline ?? "").trim().slice(0, 300);
        results.push({
          source_name: "Product Hunt",
          title: `${productName} launches on Product Hunt`,
          description,
          url,
          published_at: null,
          raw_data: { watched_company: productName },
        });
      }
      return results;
    } catch (err) {
      console.warn("[producthunt] fetch failed", (err as Error).message);
      return [];
    }
  }
}

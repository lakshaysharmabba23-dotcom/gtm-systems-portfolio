import type { RawSignal, SignalSource } from "@/lib/types";

/** Queries run against Reddit's public search JSON endpoint — no auth,
 * no API key. Rate-limited by Reddit itself, so keep this list short. */
const QUERIES = [
  { subreddit: "sales", query: "hiring SDR" },
  { subreddit: "startups", query: "closed our funding round" },
  { subreddit: "SaaS", query: "just launched" },
];

interface RedditListing {
  data: {
    children: Array<{
      data: {
        title: string;
        selftext: string;
        url: string;
        permalink: string;
        created_utc: number;
        subreddit: string;
        id: string;
      };
    }>;
  };
}

export class RedditSignalSource implements SignalSource {
  name = "reddit";

  async fetchSignals(): Promise<RawSignal[]> {
    const results: RawSignal[] = [];
    for (const q of QUERIES) {
      try {
        const url = `https://www.reddit.com/r/${q.subreddit}/search.json?q=${encodeURIComponent(
          q.query
        )}&restrict_sr=1&sort=new&limit=10`;
        const res = await fetch(url, {
          headers: { "User-Agent": "gtm-signal-engine/0.1 (portfolio project)" },
          signal: AbortSignal.timeout(15_000),
        });
        if (!res.ok) {
          console.warn(`[reddit] ${q.subreddit} search failed: HTTP ${res.status}`);
          continue;
        }
        const json = (await res.json()) as RedditListing;
        for (const child of json.data.children) {
          const post = child.data;
          results.push({
            source_name: `Reddit r/${post.subreddit}`,
            title: post.title,
            description: post.selftext.slice(0, 500),
            url: `https://reddit.com${post.permalink}`,
            published_at: new Date(post.created_utc * 1000).toISOString(),
            raw_data: { reddit_id: post.id, matched_query: q.query },
          });
        }
      } catch (err) {
        console.warn(`[reddit] query failed: ${q.subreddit}/${q.query}`, (err as Error).message);
      }
    }
    return results;
  }
}

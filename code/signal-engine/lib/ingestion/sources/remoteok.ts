import type { RawSignal, SignalSource } from "@/lib/types";
import { matchesGtmHiringTitle } from "@/lib/ingestion/gtm-hiring-keywords";

interface RemoteOkJob {
  company?: string;
  position?: string;
  description?: string;
  url?: string;
  date?: string;
  tags?: string[];
}

/** Free, no-key public job board API — real structured company names,
 * no extraction guessing needed at all. Unlike hiring-ats.ts (a fixed
 * watchlist checked against known ATS platforms), this discovers NEW
 * companies directly from whoever is currently posting a matching role —
 * a genuinely wider net, not just deeper coverage of the same list. */
export class RemoteOkSignalSource implements SignalSource {
  name = "remoteok";

  async fetchSignals(): Promise<RawSignal[]> {
    try {
      const res = await fetch("https://remoteok.com/api", {
        headers: { "User-Agent": "gtm-signal-engine/0.1 (portfolio project)" },
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) {
        console.warn(`[remoteok] HTTP ${res.status}`);
        return [];
      }
      // First element is a legend/metadata object, not a job.
      const json = (await res.json()) as RemoteOkJob[];
      const results: RawSignal[] = [];
      for (const job of json) {
        if (!job.company || !job.position || !job.url) continue;
        if (!matchesGtmHiringTitle(job.position)) continue;
        results.push({
          source_name: "RemoteOK",
          title: `${job.company} is hiring: ${job.position}`,
          description: (job.description ?? "").slice(0, 500),
          url: job.url,
          published_at: job.date ?? null,
          raw_data: { watched_company: job.company, tags: job.tags ?? [] },
        });
      }
      return results;
    } catch (err) {
      console.warn("[remoteok] fetch failed", (err as Error).message);
      return [];
    }
  }
}

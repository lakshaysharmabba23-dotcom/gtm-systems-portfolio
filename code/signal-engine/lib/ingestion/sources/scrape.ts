import type { RawSignal, SignalSource } from "@/lib/types";
import { scrapeViaSeoPipeline } from "@/lib/ingestion/seo-pipeline";

/** Company newsroom/blog pages to watch for announcements. In a real
 * deployment this list would come from the companies table; kept static
 * here since it's a portfolio project. */
const WATCHED_PAGES = [
  { company: "Vercel", url: "https://vercel.com/blog" },
  { company: "Linear", url: "https://linear.app/blog" },
  { company: "Ramp", url: "https://ramp.com/blog" },
];

async function scrapeWithFirecrawl(url: string): Promise<{ title: string; text: string } | null> {
  const apiKey = process.env.FIRECRAWL_API_KEY;
  if (!apiKey) return null;
  const res = await fetch("https://api.firecrawl.dev/v1/scrape", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ url, formats: ["markdown"] }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`Firecrawl HTTP ${res.status}`);
  const json = (await res.json()) as {
    data?: { markdown?: string; metadata?: { title?: string } };
  };
  const text = json.data?.markdown ?? "";
  const title = json.data?.metadata?.title ?? url;
  return { title, text: text.slice(0, 2000) };
}

/** Last-resort fallback: plain fetch + crude tag-stripping. Much noisier
 * than the tiers above but keeps scraping possible even if both are down. */
async function scrapePlain(url: string): Promise<{ title: string; text: string } | null> {
  const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = await res.text();
  const titleMatch = html.match(/<title[^>]*>([^<]*)<\/title>/i);
  const text = html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 2000);
  return { title: titleMatch?.[1]?.trim() ?? url, text };
}

export interface ScrapeResult {
  title: string;
  text: string;
  method: "seo-pipeline" | "firecrawl" | "plain";
}

/** Three-tier waterfall, cheapest/most-reliable first: the free SEO
 * Pipeline API (no key needed), then Firecrawl if a key is set, then a
 * crude plain-fetch fallback so scraping never fully fails. Exported for
 * reuse by lib/icp-research.ts. */
export async function scrapeUrl(url: string): Promise<ScrapeResult | null> {
  const pipeline = await scrapeViaSeoPipeline(url);
  if (pipeline) return { title: pipeline.title, text: pipeline.text, method: "seo-pipeline" };

  try {
    const firecrawl = await scrapeWithFirecrawl(url);
    if (firecrawl) return { ...firecrawl, method: "firecrawl" };
  } catch (err) {
    console.warn(`[scrape] firecrawl failed for ${url}`, (err as Error).message);
  }

  try {
    const plain = await scrapePlain(url);
    if (plain) return { ...plain, method: "plain" };
  } catch (err) {
    console.warn(`[scrape] plain fetch failed for ${url}`, (err as Error).message);
  }

  return null;
}

export class ScrapeSignalSource implements SignalSource {
  name = "scrape";

  async fetchSignals(): Promise<RawSignal[]> {
    const results: RawSignal[] = [];
    for (const page of WATCHED_PAGES) {
      try {
        const scraped = await scrapeUrl(page.url);
        if (!scraped || !scraped.text) continue;
        results.push({
          source_name: `Web scrape (${scraped.method})`,
          title: `${page.company}: ${scraped.title}`,
          description: scraped.text,
          url: page.url,
          published_at: null,
          raw_data: { watched_company: page.company, method: scraped.method },
        });
      } catch (err) {
        console.warn(`[scrape] failed for ${page.company}`, (err as Error).message);
      }
    }
    return results;
  }
}

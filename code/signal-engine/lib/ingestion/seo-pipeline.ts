/** Shared client for a self-hosted SEO Pipeline (SERP + scrape) API — free,
 * no key required on our side, CORS open. See the root CLAUDE.md for the
 * full endpoint reference. Set SEO_PIPELINE_BASE_URL to your own deployment; the placeholder
 * default fails soft and callers fall back to another tier. */
export const SEO_PIPELINE_BASE_URL =
  process.env.SEO_PIPELINE_BASE_URL || "https://seo-pipeline.example.com";

export interface ScrapedPage {
  title: string;
  text: string;
  url: string;
}

/** Scrapes one URL to clean markdown via the SEO Pipeline's free /api/scrape.
 * Returns null on any failure — callers fall back to another tier. */
export async function scrapeViaSeoPipeline(url: string): Promise<ScrapedPage | null> {
  try {
    const res = await fetch(`${SEO_PIPELINE_BASE_URL}/api/scrape?url=${encodeURIComponent(url)}`, {
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { content?: string; title?: string; url?: string };
    if (!json.content) return null;
    return { title: json.title ?? url, text: json.content.slice(0, 4000), url };
  } catch {
    return null;
  }
}

/** Searches Google via the SEO Pipeline's free /api/serp. Returns [] on
 * any failure rather than throwing — a failed research query should never
 * abort the caller's broader research pass. */
export async function searchViaSeoPipeline(
  query: string
): Promise<Array<{ title: string; url: string; description: string }>> {
  try {
    const res = await fetch(`${SEO_PIPELINE_BASE_URL}/api/serp?q=${encodeURIComponent(query)}`, {
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) return [];
    const json = (await res.json()) as { results?: Array<{ title: string; url: string; description: string }> };
    return json.results ?? [];
  } catch {
    return [];
  }
}

/** Discovers real page URLs from a domain's sitemap via the free
 * /api/scrape/sitemap. Returns [] on any failure. */
export async function discoverSitemapUrls(domain: string): Promise<string[]> {
  try {
    const res = await fetch(`${SEO_PIPELINE_BASE_URL}/api/scrape/sitemap`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ domain }),
      signal: AbortSignal.timeout(25_000),
    });
    if (!res.ok) return [];
    const json = (await res.json()) as { urls?: string[] };
    return json.urls ?? [];
  } catch {
    return [];
  }
}

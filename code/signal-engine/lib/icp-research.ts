import { z } from "zod";
import { getAIProvider } from "@/lib/ai/index";
import { searchViaSeoPipeline, discoverSitemapUrls } from "@/lib/ingestion/seo-pipeline";
import { scrapeUrl } from "@/lib/ingestion/sources/scrape";
import { withRetry } from "@/lib/jobs/retry";

export interface ICPResearchSource {
  title: string;
  url: string;
}

export interface ICPDraft {
  target_industries: string[];
  excluded_industries: string[];
  min_employees: number | null;
  max_employees: number | null;
  target_geographies: string[];
  min_funding_usd: number | null;
  target_job_titles: string[];
  required_technologies: string[];
}

export interface ICPResearchResult {
  draft: ICPDraft;
  summary: string;
  sources: ICPResearchSource[];
  mode: "ai" | "heuristic";
}

const THIRD_PARTY_HOSTS = new Set([
  "linkedin.com",
  "crunchbase.com",
  "wikipedia.org",
  "twitter.com",
  "x.com",
  "facebook.com",
  "youtube.com",
  "glassdoor.com",
  "indeed.com",
  "bloomberg.com",
  "forbes.com",
  "techcrunch.com",
  "medium.com",
  "g2.com",
  "capterra.com",
  "producthunt.com",
  "news.ycombinator.com",
  "reddit.com",
]);

function hostnameOf(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

/** Step 1 of "deep research first": general web search on the company
 * name (not yet narrowed to any specific page) to find its real domain
 * and gather broad context — competitors, press coverage, what it does. */
async function findOfficialDomain(companyName: string): Promise<{ domain: string | null; hits: ICPResearchSource[] }> {
  const results = await searchViaSeoPipeline(`"${companyName}"`);
  const hits = results.slice(0, 8).map((r) => ({ title: r.title, url: r.url }));
  const officialHit = results.find((r) => {
    const host = hostnameOf(r.url);
    return host && !THIRD_PARTY_HOSTS.has(host);
  });
  return { domain: officialHit ? hostnameOf(officialHit.url) : null, hits };
}

const RELEVANT_PAGE_RE = /(about|customers?|case-?stud|pricing|solutions?|industries|who-we-serve|use-?cases?)/i;
const FALLBACK_PATHS = ["/about", "/customers", "/case-studies", "/pricing"];

/** Step 2: narrow to specific pages — sitemap-driven discovery first (so
 * we find whatever pages the site actually has), falling back to guessing
 * common paths only if the sitemap is unavailable or has nothing relevant. */
async function discoverRelevantPages(domain: string): Promise<string[]> {
  const sitemapUrls = await discoverSitemapUrls(domain);
  const relevant = sitemapUrls.filter((u) => RELEVANT_PAGE_RE.test(u)).slice(0, 5);
  const pages = relevant.length > 0 ? relevant : FALLBACK_PATHS.map((p) => `https://${domain}${p}`);
  return Array.from(new Set([`https://${domain}`, ...pages]));
}

const INDUSTRY_KEYWORDS = [
  "SaaS", "Fintech", "HR Tech", "MarTech", "DevTools", "E-commerce", "Healthcare",
  "Retail", "Manufacturing", "Logistics", "Education", "Cybersecurity", "Insurance",
  "Real Estate", "Legal Tech", "Biotech",
];
const TECH_KEYWORDS = [
  "Salesforce", "HubSpot", "Segment", "Snowflake", "Stripe", "AWS", "Zendesk",
  "Marketo", "Intercom", "Slack", "Shopify", "NetSuite",
];

function keywordScan(text: string, candidates: string[]): string[] {
  const lower = text.toLowerCase();
  return candidates.filter((c) => lower.includes(c.toLowerCase()));
}

/** No-key fallback used when AI_PROVIDER is the default "demo": simple
 * keyword matching over the research text, not reasoning. Only fills
 * fields a keyword scan can honestly support (industries, technologies
 * explicitly mentioned) — geography, employee range, funding, and job
 * titles need actual reading comprehension, so they're left empty rather
 * than guessed. */
function heuristicDraft(
  researchText: string,
  companyName?: string,
  reason: "no_provider" | "provider_failed" = "no_provider"
): { draft: ICPDraft; summary: string } {
  const excludeSelf = (matches: string[]) =>
    companyName ? matches.filter((m) => m.toLowerCase() !== companyName.toLowerCase()) : matches;

  const lead =
    reason === "provider_failed"
      ? "Heuristic draft (the configured AI provider failed — check it's set up correctly, e.g. `claude auth login` for AI_PROVIDER=claude-code):"
      : "Heuristic draft (no AI provider configured):";

  return {
    draft: {
      target_industries: excludeSelf(keywordScan(researchText, INDUSTRY_KEYWORDS)),
      excluded_industries: [],
      min_employees: null,
      max_employees: null,
      target_geographies: [],
      min_funding_usd: null,
      target_job_titles: [],
      required_technologies: excludeSelf(keywordScan(researchText, TECH_KEYWORDS)),
    },
    summary:
      `${lead} industries and technologies were keyword-matched from the company's own site and ` +
      "customer/case-study pages. Employee size, geography, funding, and job titles need a working " +
      "AI provider or manual review to fill in reliably.",
  };
}

const DraftSchema = z.object({
  target_industries: z.array(z.string()).default([]),
  excluded_industries: z.array(z.string()).default([]),
  min_employees: z.number().nullable().default(null),
  max_employees: z.number().nullable().default(null),
  target_geographies: z.array(z.string()).default([]),
  min_funding_usd: z.number().nullable().default(null),
  target_job_titles: z.array(z.string()).default([]),
  required_technologies: z.array(z.string()).default([]),
  summary: z.string(),
});

// Kept deliberately terse — a longer, more elaborate version of this
// prompt measurably hurt success odds on small free-tier models (more
// instructions to juggle alongside an 8-field schema meant more
// truncated/invalid JSON). Every extra sentence here has a real cost.
const SYSTEM_PROMPT =
  "You are a GTM analyst. Infer a company's Ideal Customer Profile (industries, employee range, " +
  "geographies, funding stage, job titles, technologies of who it sells to) from the research given. " +
  "Leave a field empty/null if unsupported — never guess. Respond with ONLY this JSON, no other text: " +
  '{"target_industries": string[], "excluded_industries": string[], "min_employees": number|null, ' +
  '"max_employees": number|null, "target_geographies": string[], "min_funding_usd": number|null, ' +
  '"target_job_titles": string[], "required_technologies": string[], "summary": string}. summary: ONE sentence.';

/** Full flow: deep research first (broad search on the company name),
 * then narrow to specific pages (sitemap-discovered, falling back to
 * guessed common paths), then synthesize a draft ICP — via a real AI
 * provider if one is configured, or an honest keyword heuristic if not.
 * Always returns a draft for the user to review, never persists it. */
export async function researchICP(companyName: string): Promise<ICPResearchResult> {
  const sources: ICPResearchSource[] = [];
  const textChunks: string[] = [];

  // Deep research first: the general domain search and the targeted
  // customer/case-study/pricing searches don't depend on each other, so
  // they run concurrently — this is what keeps total latency to roughly
  // "one search" instead of "four searches in a row".
  const targetedQueries = [`${companyName} customers`, `${companyName} case study`, `${companyName} pricing`];
  const [{ domain, hits }, ...targetedResults] = await Promise.all([
    findOfficialDomain(companyName),
    ...targetedQueries.map((q) => searchViaSeoPipeline(q)),
  ]);

  sources.push(...hits);
  textChunks.push(...hits.map((h) => h.title).filter(Boolean));
  for (const results of targetedResults) {
    for (const r of results.slice(0, 3)) {
      sources.push({ title: r.title, url: r.url });
      textChunks.push(`${r.title} — ${r.description}`);
    }
  }

  // Narrow to specific pages next (needs the domain from the step above),
  // then scrape them all concurrently rather than one at a time.
  if (domain) {
    const pages = await discoverRelevantPages(domain);
    const scrapedPages = await Promise.all(pages.map((pageUrl) => scrapeUrl(pageUrl)));
    scrapedPages.forEach((scraped, i) => {
      if (!scraped) return;
      sources.push({ title: scraped.title, url: pages[i]! });
      textChunks.push(scraped.text);
    });
  }

  const fullResearchText = textChunks.join("\n\n");
  const provider = getAIProvider();

  if (provider.name === "demo") {
    const { draft, summary } = heuristicDraft(fullResearchText, companyName);
    return { draft, summary, sources: dedupeSources(sources), mode: "heuristic" };
  }

  // Free-tier models get noticeably less reliable as the prompt grows —
  // trimmed tighter than the heuristic path (which has no such limit)
  // specifically to keep the AI call's odds of a clean response up.
  const researchText = fullResearchText.slice(0, 6_000);

  try {
    // Retries the full call-and-parse sequence, not just the network call —
    // a free-tier model occasionally returns malformed/truncated JSON, and
    // that's just as worth a second attempt as a dropped connection.
    const parsed = await withRetry(
      async () => {
        const { text } = await provider.complete({
          system: SYSTEM_PROMPT,
          prompt: `Company: ${companyName}\n\nResearch:\n${researchText}`,
          // Reasoning models spend a chunk of the budget "thinking" before
          // the actual JSON answer — 600 was too tight and caused
          // truncated/invalid JSON under the real 8-field schema.
          max_tokens: 1500,
        });
        return DraftSchema.parse(JSON.parse(text));
      },
      { label: `icp-research:${companyName}`, retries: 1 }
    );
    const { summary, ...draft } = parsed;
    return { draft, summary, sources: dedupeSources(sources), mode: "ai" };
  } catch (err) {
    console.warn(`[icp-research] AI synthesis failed for ${companyName}, falling back to heuristic`, (err as Error).message);
    const { draft, summary } = heuristicDraft(fullResearchText, companyName, "provider_failed");
    return { draft, summary, sources: dedupeSources(sources), mode: "heuristic" };
  }
}

export { hostnameOf, keywordScan, heuristicDraft };

function dedupeSources(sources: ICPResearchSource[]): ICPResearchSource[] {
  const seen = new Set<string>();
  return sources.filter((s) => {
    if (seen.has(s.url)) return false;
    seen.add(s.url);
    return true;
  });
}

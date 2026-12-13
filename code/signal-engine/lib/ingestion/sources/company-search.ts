import Parser from "rss-parser";
import type { RawSignal, SignalType } from "@/lib/types";
import { searchViaSeoPipeline } from "@/lib/ingestion/seo-pipeline";
import { fetchAtsJobsForCompany } from "@/lib/ingestion/sources/hiring-ats";
import { matchesGtmHiringTitle } from "@/lib/ingestion/gtm-hiring-keywords";
import { guessDomain } from "@/lib/ingestion/normalize";
import { verifyDomainOwnership } from "@/lib/enrichment/domain-verify";
import { withCap } from "@/lib/jobs/retry";
import { findRecentSubdomains } from "@/lib/ingestion/sources/cert-transparency";
import { detectTechnologies } from "@/lib/enrichment/tech-detect";
import { detectDnsStack } from "@/lib/enrichment/dns-stack";
import { findRecentRepos } from "@/lib/ingestion/sources/github-activity";
import { scanPageChanges } from "@/lib/monitoring/page-watch";

const parser = new Parser({ timeout: 15_000 });
const TIMEOUT_MS = 15_000;

/** Every RawSignal produced here is tagged with the exact company name the
 * user searched for, in raw_data.watched_company. normalizeSignal() reads
 * that field and uses it directly instead of guessing a company name from
 * the headline (same mechanism the ATS watchlist source already relies
 * on) — the search was already scoped to this company, so there's nothing
 * to guess. */
function tag(name: string, raw: Omit<RawSignal, "raw_data">, signalType?: SignalType): RawSignal {
  return { ...raw, raw_data: { watched_company: name, ...(signalType ? { signal_type: signalType } : {}) } };
}

async function searchSerp(name: string): Promise<RawSignal[]> {
  const query = `"${name}" (funding OR hiring OR raises OR launches OR expansion OR appoints)`;
  const results = await searchViaSeoPipeline(query);
  return results.map((r) => tag(name, { source_name: "Google Search", title: r.title, description: r.description, url: r.url, published_at: null }));
}

async function searchGoogleNews(name: string): Promise<RawSignal[]> {
  try {
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(`"${name}"`)}&hl=en-US&gl=US&ceid=US:en`;
    const feed = await parser.parseURL(url);
    return feed.items
      .slice(0, 8)
      .filter((item) => item.title && item.link)
      .map((item) =>
        tag(name, {
          source_name: "Google News",
          title: item.title!,
          description: item.contentSnippet ?? "",
          url: item.link!,
          published_at: item.isoDate ?? item.pubDate ?? null,
        })
      );
  } catch (err) {
    console.warn(`[company-search] google-news failed for ${name}`, (err as Error).message);
    return [];
  }
}

interface AlgoliaHit {
  objectID: string;
  title: string | null;
  url: string | null;
  story_text: string | null;
  created_at: string;
}

async function searchHackerNews(name: string): Promise<RawSignal[]> {
  try {
    const url = `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(name)}&tags=story&hitsPerPage=8`;
    const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) return [];
    const json = (await res.json()) as { hits: AlgoliaHit[] };
    return json.hits
      .filter((h) => h.title)
      .map((h) =>
        tag(name, {
          source_name: "Hacker News",
          title: h.title!,
          description: h.story_text ?? "",
          url: h.url ?? `https://news.ycombinator.com/item?id=${h.objectID}`,
          published_at: h.created_at,
        })
      );
  } catch (err) {
    console.warn(`[company-search] hackernews failed for ${name}`, (err as Error).message);
    return [];
  }
}

interface RedditListing {
  data: {
    children: Array<{
      data: { title: string; selftext: string; permalink: string; created_utc: number; subreddit: string };
    }>;
  };
}

async function searchReddit(name: string): Promise<RawSignal[]> {
  try {
    const url = `https://www.reddit.com/search.json?q=${encodeURIComponent(`"${name}"`)}&sort=new&limit=8`;
    const res = await fetch(url, {
      headers: { "User-Agent": "gtm-signal-engine/0.1 (portfolio project)" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) return [];
    const json = (await res.json()) as RedditListing;
    return json.data.children.map((c) =>
      tag(name, {
        source_name: `Reddit r/${c.data.subreddit}`,
        title: c.data.title,
        description: c.data.selftext.slice(0, 500),
        url: `https://reddit.com${c.data.permalink}`,
        published_at: new Date(c.data.created_utc * 1000).toISOString(),
      })
    );
  } catch (err) {
    console.warn(`[company-search] reddit failed for ${name}`, (err as Error).message);
    return [];
  }
}

async function searchAts(name: string): Promise<RawSignal[]> {
  try {
    const jobs = await fetchAtsJobsForCompany(name);
    if (!jobs) return [];
    return jobs
      .filter((j) => matchesGtmHiringTitle(j.title))
      .map((j) =>
        tag(name, {
          source_name: "ATS job board",
          title: `${name} is hiring: ${j.title}`,
          description: [j.title, j.location].filter(Boolean).join(" — "),
          url: j.url,
          published_at: j.posted_at,
        })
      );
  } catch (err) {
    console.warn(`[company-search] ats lookup failed for ${name}`, (err as Error).message);
    return [];
  }
}

/** New TLS certificates for a subdomain of this company's domain within
 * the last few months — real infrastructure change (a new app, beta, or
 * product surface going live) that usually precedes any announcement a
 * news/search source would pick up. See cert-transparency.ts. */
async function searchCertTransparency(name: string, domain: string): Promise<RawSignal[]> {
  try {
    const found = await findRecentSubdomains(domain);
    return found.map(({ subdomain, issuedAt }) =>
      tag(name, {
        source_name: "Certificate Transparency Log",
        title: `${name} stood up a new "${subdomain.split(".")[0]}" subdomain`,
        description: `A TLS certificate was recently issued for ${subdomain}, which usually means new infrastructure or a new product surface going live — typically well before any public announcement.`,
        url: `https://${subdomain}`,
        published_at: issuedAt,
      }, "expansion")
    );
  } catch (err) {
    console.warn(`[company-search] cert-transparency failed for ${name}`, (err as Error).message);
    return [];
  }
}

/** New public repositories from the company's own verified GitHub org —
 * engineering effort going into something new before it's marketed. */
async function searchGithub(name: string, domain: string): Promise<RawSignal[]> {
  try {
    const repos = await findRecentRepos(name, domain);
    return repos.map((r) =>
      tag(name, {
        source_name: "GitHub",
        title: `${name} published a new public repo: ${r.name}`,
        description: r.description ?? `New public repository created ${r.createdAt.slice(0, 10)} (${r.stars} stars so far).`,
        url: r.url,
        published_at: r.createdAt,
      }, "product_launch")
    );
  } catch (err) {
    console.warn(`[company-search] github failed for ${name}`, (err as Error).message);
    return [];
  }
}

/** Compares the company's pricing/careers/team pages to what we saw last
 * time. See lib/monitoring/page-watch.ts. */
async function searchPageChanges(name: string, domain: string): Promise<RawSignal[]> {
  try {
    return await scanPageChanges(name, domain);
  } catch (err) {
    console.warn(`[company-search] page-watch failed for ${name}`, (err as Error).message);
    return [];
  }
}

/** The sources that only have value because we keep coming back: new
 * subdomains, new repos, changed pages. Used both by direct search and by
 * the scheduled pipeline's monitoring pass over companies we already
 * know — no news/forum search here, those add nothing on a re-check. */
export async function searchWatchSignals(name: string, domain: string): Promise<RawSignal[]> {
  const [cert, github, pages] = await Promise.allSettled([
    searchCertTransparency(name, domain),
    searchGithub(name, domain),
    searchPageChanges(name, domain),
  ]);
  return [cert, github, pages].flatMap((r) => (r.status === "fulfilled" ? r.value : []));
}

/** Which tools the company runs, from two independent public views of it:
 * its homepage (scripts, headers) and its DNS (where email is hosted, who
 * sends its mail, which services it has verified a domain with). This is
 * firmographic context for ICP matching, not a buying signal, so it fills
 * the company's `technologies` and creates no signal row. */
async function detectStack(domain: string): Promise<string[]> {
  const [site, dns] = await Promise.allSettled([detectTechnologies(domain), detectDnsStack(domain)]);
  const merged = [...(site.status === "fulfilled" ? site.value : []), ...(dns.status === "fulfilled" ? dns.value : [])];
  return Array.from(new Set(merged));
}

const PROBE_CAP_MS = 14_000;

/** One slow or hung source must not hold up a company's whole lookup. */
const capped = <T>(work: Promise<T>, fallback: T) => withCap(work, PROBE_CAP_MS, fallback);

export interface CompanySearchResult {
  signals: RawSignal[];
  /** Real, detected technologies — only set when the site or DNS scan found
   * something on the company's own public site. */
  technologies: string[];
  /** The company's website if we could establish it (given explicitly, or a
   * guess whose homepage actually names the company); null otherwise. */
  domain: string | null;
}

/** Real, targeted, keyless search for public buying-intent signals about
 * ONE specific company — what direct account ingestion (the "type a
 * company name" box) calls. Unlike the scheduled sources, which sweep
 * fixed intent phrases across the whole web, this asks each free source
 * about this exact company and returns only what it actually finds.
 *
 * Finding nothing is a valid, honest outcome. This used to be filled in
 * with two identical canned "signals" for any company name, with fake
 * source URLs — that's gone; a company with no findable public activity
 * now correctly comes back empty instead of manufacturing evidence. */
export async function searchSignalsForCompany(name: string, knownDomain?: string | null): Promise<CompanySearchResult> {
  // A guessed "name.com" is often someone else's site, so the domain-based
  // probes (certificates, repos, page changes, tech stack) only run against
  // a domain that was stated explicitly or whose homepage names the company.
  let domain: string | null = knownDomain ?? null;
  if (!domain) {
    const guess = guessDomain(name);
    domain = guess && (await verifyDomainOwnership(name, guess)) ? guess : null;
  }

  const [serp, googleNews, hackerNews, reddit, ats, watch, techStack] = await Promise.allSettled([
    capped(searchSerp(name), []),
    capped(searchGoogleNews(name), []),
    capped(searchHackerNews(name), []),
    capped(searchReddit(name), []),
    capped(searchAts(name), []),
    domain ? capped(searchWatchSignals(name, domain), []) : Promise.resolve([]),
    domain ? capped(detectStack(domain), [] as string[]) : Promise.resolve([] as string[]),
  ]);

  const fromSettled = <T,>(r: PromiseSettledResult<T[]>): T[] => (r.status === "fulfilled" ? r.value : []);
  const signals = [
    ...fromSettled(serp),
    ...fromSettled(googleNews),
    ...fromSettled(hackerNews),
    ...fromSettled(reddit),
    ...fromSettled(ats),
    ...fromSettled(watch),
  ];

  const technologies = techStack.status === "fulfilled" ? techStack.value : [];
  return { signals, technologies, domain };
}

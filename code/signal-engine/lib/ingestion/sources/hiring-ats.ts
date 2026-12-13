import type { RawSignal, SignalSource } from "@/lib/types";
import { matchesGtmHiringTitle } from "@/lib/ingestion/gtm-hiring-keywords";

/** Companies to check for open GTM/outbound roles. In production this
 * would come from a target-account list (or the companies table); kept
 * static here since this is a portfolio project. All five confirmed live
 * against their real ATS during development. */
const WATCHLIST = ["Vercel", "Notion", "Ramp", "Airtable", "Linear", "Retool"];

interface AtsJob {
  title: string;
  url: string;
  location: string;
  posted_at: string | null;
}

const ATS_TIMEOUT_MS = 10_000;

async function fetchJson(url: string): Promise<unknown | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(ATS_TIMEOUT_MS) });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

/** One fetcher per platform, each returning null on any failure — ported
 * from gtm-job-scraper's personal-use/sources/*.py, same public endpoints. */
const PLATFORM_FETCHERS: Record<string, (slug: string) => Promise<AtsJob[] | null>> = {
  greenhouse: async (slug) => {
    const data = (await fetchJson(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs`)) as
      | { jobs?: Array<{ title: string; absolute_url: string; location?: { name?: string }; updated_at?: string }> }
      | null;
    if (!data?.jobs) return null;
    return data.jobs.map((j) => ({
      title: j.title,
      url: j.absolute_url,
      location: j.location?.name ?? "",
      posted_at: j.updated_at ?? null,
    }));
  },
  ashby: async (slug) => {
    const data = (await fetchJson(`https://api.ashbyhq.com/posting-api/job-board/${slug}`)) as
      | { jobs?: Array<{ title: string; jobUrl: string; location?: string; publishedAt?: string }> }
      | null;
    if (!data?.jobs) return null;
    return data.jobs.map((j) => ({
      title: j.title,
      url: j.jobUrl,
      location: j.location ?? "",
      posted_at: j.publishedAt ?? null,
    }));
  },
  lever: async (slug) => {
    const data = (await fetchJson(`https://api.lever.co/v0/postings/${slug}?mode=json`)) as
      | Array<{ text: string; hostedUrl: string; categories?: { location?: string }; createdAt?: number }>
      | null;
    if (!Array.isArray(data)) return null;
    return data.map((j) => ({
      title: j.text,
      url: j.hostedUrl,
      location: j.categories?.location ?? "",
      posted_at: j.createdAt ? new Date(j.createdAt).toISOString() : null,
    }));
  },
  workable: async (slug) => {
    const data = (await fetchJson(`https://apply.workable.com/api/v1/widget/accounts/${slug}`)) as
      | { jobs?: Array<{ title: string; url?: string; shortlink?: string; published_on?: string }> }
      | null;
    if (!data?.jobs) return null;
    return data.jobs.map((j) => ({
      title: j.title,
      url: j.url ?? j.shortlink ?? "",
      location: "",
      posted_at: j.published_on ?? null,
    }));
  },
  smartrecruiters: async (slug) => {
    const data = (await fetchJson(`https://api.smartrecruiters.com/v1/companies/${slug}/postings`)) as
      | { content?: Array<{ name: string; postingUrl?: string; applyUrl?: string; releasedDate?: string }> }
      | null;
    if (!data?.content) return null;
    return data.content.map((j) => ({
      title: j.name,
      url: j.postingUrl ?? j.applyUrl ?? "",
      location: "",
      posted_at: j.releasedDate ?? null,
    }));
  },
};

const PLATFORM_ORDER = ["greenhouse", "ashby", "lever", "workable", "smartrecruiters"];

/** Checks one company against five ATS platforms' free public APIs (no
 * keys, no auth) and returns its real open roles, or null if no board was
 * found on any platform. Exported so direct/on-demand ingestion (a user
 * typing a company name) can reuse the exact same live lookup the
 * scheduled watchlist below uses, instead of guessing. */
export async function fetchAtsJobsForCompany(companyName: string): Promise<AtsJob[] | null> {
  for (const slug of candidateSlugs(companyName)) {
    for (const platform of PLATFORM_ORDER) {
      const jobs = await PLATFORM_FETCHERS[platform]!(slug);
      if (jobs !== null) return jobs; // found the real board, even if 0 open roles
    }
  }
  return null;
}

function candidateSlugs(companyName: string): string[] {
  const words = companyName
    .toLowerCase()
    .replace(/'/g, "")
    .replace(/[.,&]/g, " ")
    .replace(/[^a-z0-9\s-]/g, "")
    .split(/\s+/)
    .filter(Boolean);
  const nospace = words.join("");
  const hyphenated = words.join("-");
  return Array.from(new Set([nospace, hyphenated].filter((s) => s.length > 0)));
}

/** Checks each watchlist company against five ATS platforms' free public
 * APIs (no keys, no auth) for open GTM/outbound roles. Stops at the first
 * platform+slug combination that resolves to a real board for that
 * company — a company only has one ATS, so there's no reason to keep
 * guessing once one is found. */
export class HiringAtsSignalSource implements SignalSource {
  name = "hiring-ats";

  async fetchSignals(): Promise<RawSignal[]> {
    const results: RawSignal[] = [];

    for (const company of WATCHLIST) {
      try {
        const jobs = await fetchAtsJobsForCompany(company);
        if (!jobs) continue;
        for (const job of jobs) {
          if (!matchesGtmHiringTitle(job.title)) continue;
          results.push({
            source_name: "ATS job board",
            title: `${company} is hiring: ${job.title}`,
            description: [job.title, job.location].filter(Boolean).join(" — "),
            url: job.url,
            published_at: job.posted_at,
            raw_data: { watched_company: company },
          });
        }
      } catch (err) {
        console.warn(`[hiring-ats] failed for ${company}`, (err as Error).message);
      }
    }
    return results;
  }
}

export { candidateSlugs };
export type { AtsJob };

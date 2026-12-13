import { candidateSlugs } from "@/lib/ingestion/sources/hiring-ats";
import { normalizeCompanyName } from "@/lib/ingestion/normalize";

const API = "https://api.github.com";
const TIMEOUT_MS = 10_000;
const RECENT_DAYS = 90;
const MAX_RESULTS = 3;

export interface RecentRepo {
  name: string;
  url: string;
  description: string | null;
  createdAt: string;
  stars: number;
}

interface GithubOrg {
  login: string;
  name: string | null;
  blog: string | null;
}

interface GithubRepo {
  name: string;
  html_url: string;
  description: string | null;
  created_at: string;
  stargazers_count: number;
  fork: boolean;
  archived: boolean;
}

function headers(): Record<string, string> {
  const h: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "gtm-signal-engine/0.1 (portfolio project)",
  };
  // Optional: raises the limit from 60 to 5,000 requests/hour. Without it,
  // shared serverless IPs can exhaust the anonymous limit quickly.
  if (process.env.GITHUB_TOKEN) h.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  return h;
}

async function getJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { headers: headers(), signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

const hostOf = (value: string): string | null => {
  try {
    return new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return null;
  }
};

/** A GitHub org that merely shares a slug with the company is a false
 * positive waiting to happen ("linear", "ramp" are common words). Only
 * accept it if the org's listed website matches the company's domain, or
 * its display name matches the company's name. */
export function orgMatchesCompany(org: GithubOrg, companyName: string, domain: string | null): boolean {
  const blogHost = org.blog ? hostOf(org.blog) : null;
  if (domain && blogHost && (blogHost === domain.toLowerCase() || blogHost.endsWith(`.${domain.toLowerCase()}`))) {
    return true;
  }
  const norm = (s: string) => normalizeCompanyName(s).toLowerCase().replace(/[^a-z0-9]/g, "");
  return Boolean(org.name) && norm(org.name!) === norm(companyName);
}

/** New public (non-fork, non-archived) repositories a company's own
 * GitHub org created recently — engineering effort going into something
 * new, visible before it's marketed. Free and keyless. Returns [] when
 * the company has no verifiable org rather than guessing one. */
export async function findRecentRepos(companyName: string, domain: string | null): Promise<RecentRepo[]> {
  for (const slug of candidateSlugs(companyName)) {
    const org = await getJson<GithubOrg>(`${API}/orgs/${encodeURIComponent(slug)}`);
    if (!org || !orgMatchesCompany(org, companyName, domain)) continue;

    const repos = await getJson<GithubRepo[]>(
      `${API}/orgs/${encodeURIComponent(org.login)}/repos?type=public&sort=created&direction=desc&per_page=15`
    );
    if (!Array.isArray(repos)) return [];

    const cutoff = Date.now() - RECENT_DAYS * 24 * 60 * 60 * 1000;
    return repos
      .filter((r) => !r.fork && !r.archived && new Date(r.created_at).getTime() >= cutoff)
      .slice(0, MAX_RESULTS)
      .map((r) => ({
        name: r.name,
        url: r.html_url,
        description: r.description,
        createdAt: r.created_at,
        stars: r.stargazers_count,
      }));
  }
  return [];
}

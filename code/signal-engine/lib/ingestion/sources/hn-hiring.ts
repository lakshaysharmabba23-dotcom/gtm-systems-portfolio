import type { RawSignal, SignalSource } from "@/lib/types";
import { matchesGtmHiringTitle } from "@/lib/ingestion/gtm-hiring-keywords";

const API = "https://hn.algolia.com/api/v1";
const TIMEOUT_MS = 15_000;
const MAX_SIGNALS = 40;
const MAX_THREAD_AGE_DAYS = 45;

interface ThreadHit {
  objectID: string;
  title: string | null;
  created_at: string;
}
interface CommentHit {
  objectID: string;
  parent_id: number;
  comment_text: string | null;
  created_at: string;
}

export function decodeHtml(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ");
}

export function commentToLines(html: string): string[] {
  return decodeHtml(html.replace(/<p>|<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, " "))
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

/** First fields that are a location or employment type, not a company —
 * from posts that put those before the name. */
const NOT_A_COMPANY = new Set([
  "remote", "onsite", "on-site", "hybrid", "hiring", "full-time", "fulltime", "part-time", "contract", "intern",
  "internship", "visa", "us", "usa", "uk", "eu", "europe", "worldwide", "global",
]);

export interface HiringPost {
  company: string;
  role: string;
  summary: string;
}

/** Top-level comments in the monthly thread follow a convention: the first
 * line is `Company | Role | Location | ...`. Only posts that follow it are
 * read — a free-form post gives no reliable company name, so it is skipped
 * rather than guessed at. Only posts mentioning a go-to-market role count. */
export function parseHiringPost(html: string): HiringPost | null {
  const lines = commentToLines(html);
  const header = lines[0];
  if (!header || !header.includes("|")) return null;

  const parts = header.split("|").map((p) => p.trim()).filter(Boolean);
  const company = (parts[0] ?? "")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/\([^)]*\)/g, "")
    .replace(/[\s,:;–-]+$/g, "")
    .trim();
  if (company.length < 2 || company.length > 50 || company.split(/\s+/).length > 6 || !/^[A-Za-z0-9]/.test(company)) return null;
  if (NOT_A_COMPANY.has(company.toLowerCase())) return null;

  const scope = [...parts.slice(1), ...lines.slice(1, 3)];
  const role = scope.find((p) => matchesGtmHiringTitle(p));
  if (!role) return null;

  return { company, role: role.slice(0, 120), summary: lines.slice(0, 3).join(" — ").slice(0, 300) };
}

async function getJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

/** The monthly "Ask HN: Who is hiring?" thread is where startups post real
 * open roles, written by the people hiring. Reading it for go-to-market
 * roles finds companies that are building a sales team and that no
 * watchlist would have named in advance. Free, no key. */
export class HackerNewsHiringSignalSource implements SignalSource {
  name = "hackernews-hiring";

  async fetchSignals(): Promise<RawSignal[]> {
    const threads = await getJson<{ hits: ThreadHit[] }>(`${API}/search_by_date?tags=story,author_whoishiring&hitsPerPage=10`);
    const thread = threads?.hits.find((h) => /^ask hn: who is hiring\?/i.test(h.title ?? ""));
    if (!thread) return [];
    if (Date.now() - new Date(thread.created_at).getTime() > MAX_THREAD_AGE_DAYS * 86_400_000) return [];

    const results: RawSignal[] = [];
    const seen = new Set<string>();
    for (const page of [0, 1]) {
      const comments = await getJson<{ hits: CommentHit[] }>(
        `${API}/search?tags=comment,story_${thread.objectID}&hitsPerPage=1000&page=${page}`
      );
      for (const hit of comments?.hits ?? []) {
        if (hit.parent_id !== Number(thread.objectID) || !hit.comment_text || seen.has(hit.objectID)) continue;
        seen.add(hit.objectID);
        const post = parseHiringPost(hit.comment_text);
        if (!post) continue;
        results.push({
          source_name: "HN: Who is hiring",
          title: `${post.company} is hiring: ${post.role}`,
          description: post.summary,
          url: `https://news.ycombinator.com/item?id=${hit.objectID}`,
          published_at: hit.created_at,
          raw_data: { watched_company: post.company, signal_type: "hiring" },
        });
        if (results.length >= MAX_SIGNALS) return results;
      }
    }
    return results;
  }
}

import { createHash } from "node:crypto";
import type { RawSignal, SignalType } from "@/lib/types";
import { getSnapshot, saveSnapshot } from "@/lib/monitoring/snapshots";

const FETCH_TIMEOUT_MS = 5_000;
const MAX_HTML_CHARS = 400_000;
const MAX_LINES = 400;
const MIN_CHANGED_LINES = 2;

interface WatchedPage {
  key: string;
  label: string;
  paths: string[];
  signalType: SignalType;
}

/** Pages whose changes mean something for outbound timing. A pricing
 * change often precedes a push for new customers; a careers page that
 * grows means hiring is ramping; a team page that changes can mean new
 * leadership. We report *that it changed and what lines moved* — never a
 * guess at why. */
const WATCHED_PAGES: WatchedPage[] = [
  { key: "pricing", label: "pricing page", paths: ["/pricing", "/plans"], signalType: "product_launch" },
  { key: "careers", label: "careers page", paths: ["/careers", "/jobs", "/company/careers"], signalType: "hiring" },
  { key: "team", label: "team/about page", paths: ["/team", "/about", "/company"], signalType: "leadership_change" },
];

const BLOCK_BREAK = /<\/(p|div|li|ul|ol|tr|td|th|section|article|header|footer|h[1-6]|button|a)>|<br\s*\/?>/gi;

/** Turns a page's HTML into a list of visible text lines — enough to
 * tell what changed, without pulling in an HTML parser dependency. */
export function htmlToLines(html: string): string[] {
  const text = html
    .replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(BLOCK_BREAK, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");

  const lines: string[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.replace(/\s+/g, " ").trim().slice(0, 300);
    if (line.length < 3) continue;
    if (/^[\d\s.,:/\-–—$%+]+$/.test(line)) continue; // counters, dates, prices-only noise
    if (lines[lines.length - 1] === line) continue;
    lines.push(line);
    if (lines.length >= MAX_LINES) break;
  }
  return lines;
}

export interface PageDiff {
  added: string[];
  removed: string[];
  significant: boolean;
}

export function diffLines(previous: string[], current: string[]): PageDiff {
  const prevSet = new Set(previous);
  const curSet = new Set(current);
  const added = current.filter((l) => !prevSet.has(l));
  const removed = previous.filter((l) => !curSet.has(l));
  return { added, removed, significant: added.length + removed.length >= MIN_CHANGED_LINES };
}

interface FetchedPage {
  url: string;
  lines: string[];
}

async function fetchFirstPage(domain: string, paths: string[]): Promise<FetchedPage | null> {
  for (const path of paths) {
    try {
      const res = await fetch(`https://${domain}${path}`, {
        redirect: "follow",
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        headers: { "User-Agent": "Mozilla/5.0 (compatible; gtm-signal-engine/0.1; +portfolio project)" },
      });
      if (!res.ok) continue;
      // Many sites answer a missing page by redirecting to the homepage —
      // that would make a homepage edit look like a "pricing change".
      if (res.redirected && new URL(res.url).pathname === "/") continue;
      const type = res.headers.get("content-type") ?? "";
      if (type && !type.includes("html")) continue;

      const lines = htmlToLines((await res.text()).slice(0, MAX_HTML_CHARS));
      if (lines.length === 0) continue;
      return { url: res.url || `https://${domain}${path}`, lines };
    } catch {
      continue;
    }
  }
  return null;
}

const clip = (s: string) => (s.length > 90 ? `${s.slice(0, 87)}...` : s);
const quoteList = (lines: string[]) => lines.slice(0, 3).map((l) => `"${clip(l)}"`).join("; ");

async function scanOnePage(name: string, domain: string, page: WatchedPage): Promise<RawSignal | null> {
  const fetched = await fetchFirstPage(domain, page.paths);
  if (!fetched) return null; // keep the old baseline; a failed fetch isn't a change

  const previous = await getSnapshot(domain, page.key);
  const now = new Date().toISOString();
  await saveSnapshot(domain, page.key, { url: fetched.url, lines: fetched.lines, fetched_at: now });

  if (!previous) return null; // first scan only sets the baseline — nothing to compare yet

  const diff = diffLines(previous.lines, fetched.lines);
  if (!diff.significant) return null;

  const parts: string[] = [];
  if (diff.added.length) parts.push(`Added: ${quoteList(diff.added)}.`);
  if (diff.removed.length) parts.push(`Removed: ${quoteList(diff.removed)}.`);
  const changeId = createHash("sha1").update([...diff.added, ...diff.removed].join("|")).digest("hex").slice(0, 8);

  return {
    source_name: "Page change monitor",
    title: `${name}'s ${page.label} changed (${diff.added.length} lines added, ${diff.removed.length} removed since ${previous.fetched_at.slice(0, 10)})`,
    description: parts.join(" "),
    // The fragment keeps each distinct change as its own signal row
    // instead of every change overwriting the last on the same page URL.
    url: `${fetched.url}#change-${changeId}`,
    published_at: now,
    raw_data: { watched_company: name, signal_type: page.signalType, page: page.key },
  };
}

/** Compares a company's pricing, careers and team pages against the copy
 * we saw last time and reports what changed. This is the one source a
 * competitor can't match by scraping once: it only has value because
 * *we* were already watching. The first scan of a company just records a
 * baseline and reports nothing. */
export async function scanPageChanges(name: string, domain: string): Promise<RawSignal[]> {
  const results = await Promise.allSettled(WATCHED_PAGES.map((p) => scanOnePage(name, domain, p)));
  return results.flatMap((r) => (r.status === "fulfilled" && r.value ? [r.value] : []));
}

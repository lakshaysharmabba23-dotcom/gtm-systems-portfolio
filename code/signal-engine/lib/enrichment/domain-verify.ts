import { normalizeCompanyName } from "@/lib/ingestion/normalize";

const FETCH_TIMEOUT_MS = 6_000;
const MAX_HTML_CHARS = 120_000;

const normalizeText = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

function metaContent(html: string, key: string): string | null {
  const re = new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]*content=["']([^"']+)["']`, "i");
  const reversed = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["']${key}["']`, "i");
  return html.match(re)?.[1] ?? html.match(reversed)?.[1] ?? null;
}

/** Does this homepage plausibly belong to this company? Looks only at the
 * fields a site uses to name itself — <title>, og:site_name, og:title,
 * application-name — never body text, where any article could mention
 * any company. Accepts the full brand name as whole words, or (for
 * multi-word names) a distinctive first word, so "Notion Labs" matches a
 * page titled "Notion". Not airtight: a different company sharing the
 * brand word still passes, which is why the search box also accepts an
 * explicit domain, e.g. "Linear (linear.app)". */
export function pageMentionsCompany(html: string, companyName: string): boolean {
  const brand = normalizeText(normalizeCompanyName(companyName));
  if (!brand) return false;

  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "";
  const fields = [title, metaContent(html, "og:site_name"), metaContent(html, "og:title"), metaContent(html, "application-name")]
    .filter((f): f is string => Boolean(f))
    .map((f) => ` ${normalizeText(f)} `);

  const firstWord = brand.split(" ")[0]!;
  return fields.some(
    (f) => f.includes(` ${brand} `) || (brand.includes(" ") && firstWord.length >= 4 && f.includes(` ${firstWord} `))
  );
}

const cache = new Map<string, boolean>();

/** Fetches the domain's homepage and checks it actually names this
 * company. Cached per process so a watchlist pass doesn't refetch. */
export async function verifyDomainOwnership(companyName: string, domain: string): Promise<boolean> {
  const key = `${companyName.toLowerCase()}|${domain.toLowerCase()}`;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;

  let ok = false;
  try {
    const res = await fetch(`https://${domain}`, {
      redirect: "follow",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: { "User-Agent": "Mozilla/5.0 (compatible; gtm-signal-engine/0.1; +portfolio project)" },
    });
    if (res.ok) ok = pageMentionsCompany((await res.text()).slice(0, MAX_HTML_CHARS), companyName);
  } catch {
    ok = false;
  }
  cache.set(key, ok);
  return ok;
}

export function _clearDomainCacheForTests(): void {
  cache.clear();
}

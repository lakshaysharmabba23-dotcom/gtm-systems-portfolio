const FETCH_TIMEOUT_MS = 6_000;
const MAX_BODY_CHARS = 400_000;

/** A signature only counts if found in a header value or the page body.
 * Deliberately conservative strings (full script hostnames, not bare
 * product names) to keep false positives low — this is best-effort
 * fingerprinting of what a public homepage exposes, the same basic idea
 * BuiltWith/Wappalyzer use, not a guarantee of a company's full stack.
 * Anything the company runs server-side or behind a login (a CRM, a data
 * warehouse) is invisible to this and deliberately never guessed. */
const SIGNATURES: Array<{ tech: string; patterns: RegExp[] }> = [
  { tech: "Salesforce", patterns: [/salesforceliveagent\.com/i, /force\.com\/embeddedservice/i, /secure\.salesforce\.com/i] },
  { tech: "HubSpot", patterns: [/js\.hs-scripts\.com/i, /js\.hsforms\.net/i, /hs-analytics\.net/i, /hubspot\.com\/hs-fs/i] },
  { tech: "Segment", patterns: [/cdn\.segment\.com/i, /segment\.io\/analytics\.js/i] },
  { tech: "Stripe", patterns: [/js\.stripe\.com/i, /checkout\.stripe\.com/i] },
  { tech: "Intercom", patterns: [/widget\.intercom\.io/i, /js\.intercomcdn\.com/i] },
  { tech: "Drift", patterns: [/js\.driftt\.com/i] },
  { tech: "Marketo", patterns: [/munchkin\.marketo\.net/i, /marketo\.com\/munchkin/i] },
  { tech: "Zendesk", patterns: [/zdassets\.com/i, /zendesk\.com\/embeddable/i] },
  { tech: "Google Analytics", patterns: [/googletagmanager\.com\/gtm\.js/i, /www\.google-analytics\.com\/analytics\.js/i, /gtag\/js/i] },
  { tech: "Cloudflare", patterns: [/cloudflare/i] }, // checked against headers only, see below
  { tech: "AWS", patterns: [/cloudfront\.net/i] },
  { tech: "Vercel", patterns: [/vercel\.app/i] }, // checked against headers only, see below
];

function checkHeaders(headers: Headers): Set<string> {
  const found = new Set<string>();
  const server = (headers.get("server") ?? "").toLowerCase();
  const poweredBy = (headers.get("x-powered-by") ?? "").toLowerCase();
  if (server.includes("cloudflare")) found.add("Cloudflare");
  if (headers.has("x-vercel-id") || poweredBy.includes("vercel") || headers.has("x-vercel-cache")) found.add("Vercel");
  if (headers.has("x-amz-cf-id")) found.add("AWS");
  return found;
}

function checkBody(body: string): Set<string> {
  const found = new Set<string>();
  for (const { tech, patterns } of SIGNATURES) {
    if (tech === "Cloudflare" || tech === "Vercel") continue; // header-only, body substring is too generic
    if (patterns.some((p) => p.test(body))) found.add(tech);
  }
  return found;
}

/** Fetches a company's own homepage and looks for known vendor
 * fingerprints in its response headers and HTML — real, free, no key.
 * Returns [] on any failure (no domain, timeout, DNS failure, no
 * recognized signature) rather than guessing; an empty result is an
 * honest "couldn't verify anything from the public site," not "this
 * company uses nothing." */
export async function detectTechnologies(domain: string | null): Promise<string[]> {
  if (!domain) return [];

  for (const url of [`https://${domain}`, `http://${domain}`]) {
    try {
      const res = await fetch(url, {
        redirect: "follow",
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        headers: { "User-Agent": "Mozilla/5.0 (compatible; gtm-signal-engine/0.1; +portfolio project)" },
      });
      const found = checkHeaders(res.headers);
      const body = (await res.text()).slice(0, MAX_BODY_CHARS);
      for (const tech of checkBody(body)) found.add(tech);
      return Array.from(found);
    } catch {
      continue; // try the next scheme, or fall through to []
    }
  }
  return [];
}

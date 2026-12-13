import type { Company } from "@/lib/types";
import { normalizeCompanyName } from "@/lib/ingestion/normalize";
import { parseTarget } from "@/lib/ingestion/target";

export interface WatchEntry {
  name: string;
  domain: string | null;
}

/** Well-known B2B software companies, so a fresh deploy has real accounts
 * to show instead of an empty page. Domains are listed explicitly; a wrong
 * or moved one is harmless, because a domain whose homepage doesn't name
 * the company is never watched (see domain-verify.ts). Add your own with
 * WATCHLIST_EXTRA, or turn this list off with WATCHLIST_BUILTIN=false. */
export const BUILTIN_WATCHLIST: WatchEntry[] = [
  ["Vercel", "vercel.com"], ["Linear", "linear.app"], ["Notion", "notion.so"], ["Ramp", "ramp.com"],
  ["Retool", "retool.com"], ["Airtable", "airtable.com"], ["Supabase", "supabase.com"], ["PostHog", "posthog.com"],
  ["Resend", "resend.com"], ["Cal.com", "cal.com"], ["Stripe", "stripe.com"], ["Figma", "figma.com"],
  ["Datadog", "datadoghq.com"], ["Snowflake", "snowflake.com"], ["Mercury", "mercury.com"], ["Deel", "deel.com"],
  ["Rippling", "rippling.com"], ["Brex", "brex.com"], ["Plaid", "plaid.com"], ["Amplitude", "amplitude.com"],
  ["Mixpanel", "mixpanel.com"], ["Intercom", "intercom.com"], ["Zapier", "zapier.com"], ["Webflow", "webflow.com"],
  ["Framer", "framer.com"], ["Calendly", "calendly.com"], ["Miro", "miro.com"], ["Clay", "clay.com"],
  ["Apollo", "apollo.io"], ["Outreach", "outreach.io"], ["Gong", "gong.io"], ["Salesloft", "salesloft.com"],
  ["Attio", "attio.com"], ["Lemlist", "lemlist.com"], ["Hex", "hex.tech"], ["Fivetran", "fivetran.com"],
  ["Hightouch", "hightouch.com"], ["Temporal", "temporal.io"], ["Sentry", "sentry.io"], ["Neon", "neon.tech"],
  ["PlanetScale", "planetscale.com"], ["Railway", "railway.com"], ["Render", "render.com"], ["Clerk", "clerk.com"],
  ["WorkOS", "workos.com"], ["Mintlify", "mintlify.com"], ["Vanta", "vanta.com"], ["Drata", "drata.com"],
  ["ElevenLabs", "elevenlabs.io"], ["Replit", "replit.com"], ["Perplexity", "perplexity.ai"], ["Cursor", "cursor.com"],
].map(([name, domain]) => ({ name: name!, domain: domain! }));

export function getWatchlist(env: Record<string, string | undefined> = process.env): WatchEntry[] {
  const builtin = env.WATCHLIST_BUILTIN === "false" ? [] : BUILTIN_WATCHLIST;
  const extra = (env.WATCHLIST_EXTRA ?? "")
    .split(/[;\n]+|,(?![^(]*\))/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map(parseTarget)
    .filter((t) => t.name);
  return [...extra, ...builtin];
}

const norm = (name: string) => normalizeCompanyName(name).toLowerCase().replace(/[^a-z0-9]/g, "");

/** Watchlist entries we haven't picked up yet, as strings the direct-search
 * path understands ("Name (domain)"), limited to `batch` per run so a
 * single scan stays inside the time limit. Entries already in the database
 * are skipped — they get the cheaper re-check instead. */
export function pickWatchlistTargets(known: Company[], watchlist: WatchEntry[], batch: number): string[] {
  const knownNames = new Set(known.map((c) => norm(c.name)));
  const knownDomains = new Set(known.map((c) => c.domain?.toLowerCase()).filter(Boolean));
  return watchlist
    .filter((w) => !knownNames.has(norm(w.name)) && !(w.domain && knownDomains.has(w.domain.toLowerCase())))
    .slice(0, Math.max(0, batch))
    .map((w) => (w.domain ? `${w.name} (${w.domain})` : w.name));
}

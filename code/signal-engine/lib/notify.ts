export interface NewlyQualified {
  id: string;
  name: string;
  score: number;
}

export interface NoticedChange {
  company: string;
  title: string;
  url: string;
}

export interface DigestInput {
  newlyQualified: NewlyQualified[];
  changes: NoticedChange[];
  siteUrl: string | null;
}

const MAX_PER_SECTION = 8;

/** Slack's mrkdwn treats these three characters as control characters. */
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Builds the Slack message, or null when there is nothing worth a ping —
 * a digest that fires on every scan trains people to mute it. */
export function formatDigest({ newlyQualified, changes, siteUrl }: DigestInput): string | null {
  if (newlyQualified.length === 0 && changes.length === 0) return null;
  const lines: string[] = ["*Signal Engine* — new since the last scan"];

  if (newlyQualified.length > 0) {
    lines.push("", `*Newly worth contacting* (${newlyQualified.length})`);
    for (const a of newlyQualified.slice(0, MAX_PER_SECTION)) {
      const label = siteUrl ? `<${siteUrl}/accounts/${a.id}|${esc(a.name)}>` : esc(a.name);
      lines.push(`• ${label} — score ${Math.round(a.score)}`);
    }
    if (newlyQualified.length > MAX_PER_SECTION) lines.push(`…and ${newlyQualified.length - MAX_PER_SECTION} more`);
  }

  if (changes.length > 0) {
    lines.push("", `*Changes noticed* (${changes.length})`);
    for (const c of changes.slice(0, MAX_PER_SECTION)) lines.push(`• <${c.url}|${esc(c.title)}>`);
    if (changes.length > MAX_PER_SECTION) lines.push(`…and ${changes.length - MAX_PER_SECTION} more`);
  }
  return lines.join("\n");
}

export function siteUrl(): string | null {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, "");
  return process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : null;
}

/** Posts the digest to SLACK_WEBHOOK_URL if one is set. Never throws — a
 * notification failing must not fail the scan that produced it. */
export async function sendDigest(input: Omit<DigestInput, "siteUrl">): Promise<"sent" | "nothing-to-say" | "not-configured" | "failed"> {
  const webhook = process.env.SLACK_WEBHOOK_URL;
  if (!webhook) return "not-configured";
  const text = formatDigest({ ...input, siteUrl: siteUrl() });
  if (!text) return "nothing-to-say";
  try {
    const res = await fetch(webhook, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(8_000),
    });
    return res.ok ? "sent" : "failed";
  } catch {
    return "failed";
  }
}

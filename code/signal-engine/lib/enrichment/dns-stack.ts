import { Resolver } from "node:dns/promises";

const DNS_TIMEOUT_MS = 5_000;

/** Mail-exchanger hostnames that identify who hosts a company's email. */
const MX_RULES: Array<[RegExp, string]> = [
  [/(^|\.)(google|googlemail)\.com$/i, "Google Workspace"],
  [/\.mail\.protection\.outlook\.com$/i, "Microsoft 365"],
  [/(^|\.)zoho\.(com|eu|in)$/i, "Zoho Mail"],
  [/\.pphosted\.com$/i, "Proofpoint"],
  [/(^|\.)mimecast\.com$/i, "Mimecast"],
  [/\.messagingengine\.com$/i, "Fastmail"],
  [/(^|\.)protonmail\.ch$/i, "Proton Mail"],
];

/** `include:` / `ip4:`-style hostnames inside an SPF record — every service
 * allowed to send mail as the company has to be listed there, which makes
 * it an honest list of the sales, marketing and support tools they use. */
const SPF_RULES: Array<[RegExp, string]> = [
  [/_spf\.google\.com$/i, "Google Workspace"],
  [/spf\.protection\.outlook\.com$/i, "Microsoft 365"],
  [/sendgrid\.net$/i, "SendGrid"],
  [/mailgun\.org$/i, "Mailgun"],
  [/amazonses\.com$/i, "Amazon SES"],
  [/(^|\.)mcsv\.net$/i, "Mailchimp"],
  [/mandrillapp\.com$/i, "Mandrill"],
  [/(mktomail|mktdns)\.com$/i, "Marketo"],
  [/hubspotemail\.net$/i, "HubSpot"],
  [/(^|\.)salesforce\.com$/i, "Salesforce"],
  [/pardot\.com$/i, "Pardot"],
  [/zendesk\.com$/i, "Zendesk"],
  [/(^|\.)intercom\.io$/i, "Intercom"],
  [/helpscoutemail\.com$/i, "Help Scout"],
  [/postmarkapp\.com$/i, "Postmark"],
  [/sparkpostmail\.com$/i, "SparkPost"],
  [/(sendinblue|brevo)\.com$/i, "Brevo"],
  [/constantcontact\.com$/i, "Constant Contact"],
  [/freshdesk\.com$/i, "Freshworks"],
];

/** Domain-ownership tokens other tools ask a company to publish as TXT
 * records when they connect their account. */
const TXT_RULES: Array<[RegExp, string]> = [
  [/^atlassian-domain-verification=/i, "Atlassian"],
  [/^docusign=/i, "DocuSign"],
  [/^stripe-verification=/i, "Stripe"],
  [/^MS=ms\d+/i, "Microsoft 365"],
  [/^facebook-domain-verification=/i, "Meta Business"],
  [/^openai-domain-verification=/i, "OpenAI"],
  [/^onetrust-domain-verification=/i, "OneTrust"],
  [/^adobe-idp-site-verification=/i, "Adobe"],
  [/^dropbox-domain-verification=/i, "Dropbox"],
  [/^ZOOM_verify_/i, "Zoom"],
];

/** Pure: turns raw MX hosts and TXT records into a de-duplicated tool list. */
export function parseDnsStack(input: { mx: string[]; txt: string[] }): string[] {
  const found = new Set<string>();

  for (const host of input.mx) {
    for (const [re, tool] of MX_RULES) if (re.test(host.replace(/\.$/, ""))) found.add(tool);
  }

  for (const record of input.txt) {
    for (const [re, tool] of TXT_RULES) if (re.test(record)) found.add(tool);
    if (/^v=spf1\b/i.test(record)) {
      for (const term of record.split(/\s+/)) {
        const host = term.match(/^(?:include:|redirect=|a:|mx:)(.+)$/i)?.[1];
        if (!host) continue;
        for (const [re, tool] of SPF_RULES) if (re.test(host)) found.add(tool);
      }
    }
  }
  return Array.from(found);
}

async function withTimeout<T>(p: Promise<T>): Promise<T | null> {
  return Promise.race([p, new Promise<null>((resolve) => setTimeout(() => resolve(null), DNS_TIMEOUT_MS))]).catch(() => null);
}

/** Reads a domain's public DNS records and reports which tools they
 * reveal — no HTTP request to the company at all, so it works even when a
 * homepage blocks bots, and it sees tools a page never loads a script for
 * (where the email is hosted, who sends their marketing mail). Returns []
 * on any failure; never guesses. */
export async function detectDnsStack(domain: string | null): Promise<string[]> {
  if (!domain) return [];
  const resolver = new Resolver({ timeout: 3_000, tries: 2 });
  const [mx, txt] = await Promise.all([
    withTimeout(resolver.resolveMx(domain)),
    withTimeout(resolver.resolveTxt(domain)),
  ]);
  return parseDnsStack({
    mx: (mx ?? []).map((r) => r.exchange),
    txt: (txt ?? []).map((chunks) => chunks.join("")),
  });
}

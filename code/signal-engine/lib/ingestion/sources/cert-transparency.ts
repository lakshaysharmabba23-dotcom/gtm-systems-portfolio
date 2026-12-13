const CRT_SH_TIMEOUT_MS = 8_000;
const RECENT_DAYS = 120;
const MAX_RESULTS = 5;

/** Subdomains that exist on almost every domain and never indicate
 * anything new — filtered out so results are actually interesting. */
const BORING_SUBDOMAINS = new Set([
  "www", "mail", "smtp", "pop", "imap", "ftp", "ns1", "ns2", "ns3", "ns4",
  "autodiscover", "autoconfig", "webmail", "cpanel", "whm", "vpn", "mx",
  "m", "cdn", "static", "assets", "email", "remote", "owa",
]);

interface CrtShEntry {
  name_value: string;
  entry_timestamp: string;
}

export interface DiscoveredSubdomain {
  subdomain: string;
  issuedAt: string;
}

/** Certificate Transparency logs record every publicly-trusted TLS
 * certificate ever issued — crt.sh exposes a free, keyless search over
 * them. A company putting up a new subdomain (app., beta., a new
 * product area) almost always means issuing it a fresh certificate
 * first, often weeks before anything is announced. This only looks at
 * single-level subdomains of the apex domain issued within the last
 * {RECENT_DAYS} days, and drops the handful of subdomains (www, mail,
 * ns1...) that exist on literally every domain and mean nothing. */
export async function findRecentSubdomains(domain: string): Promise<DiscoveredSubdomain[]> {
  const apex = domain.toLowerCase();
  try {
    const url = `https://crt.sh/?q=${encodeURIComponent(`%.${apex}`)}&output=json`;
    const res = await fetch(url, { signal: AbortSignal.timeout(CRT_SH_TIMEOUT_MS) });
    if (!res.ok) return [];

    let entries: unknown;
    try {
      entries = JSON.parse(await res.text());
    } catch {
      return []; // crt.sh occasionally returns truncated/malformed JSON under load
    }
    if (!Array.isArray(entries)) return [];

    const cutoffMs = Date.now() - RECENT_DAYS * 24 * 60 * 60 * 1000;
    const bySubdomain = new Map<string, string>(); // subdomain -> most recent issuedAt

    for (const entry of (entries as CrtShEntry[]).slice(0, 3000)) {
      const issuedAt = entry.entry_timestamp;
      const issuedMs = issuedAt ? new Date(issuedAt).getTime() : NaN;
      if (!issuedAt || Number.isNaN(issuedMs) || issuedMs < cutoffMs) continue;

      for (const raw of (entry.name_value ?? "").split("\n")) {
        const name = raw.trim().toLowerCase();
        if (!name || name.includes("*") || !name.endsWith(`.${apex}`)) continue;
        const prefix = name.slice(0, name.length - apex.length - 1);
        if (!prefix || prefix.includes(".") || BORING_SUBDOMAINS.has(prefix)) continue;

        const existing = bySubdomain.get(name);
        if (!existing || new Date(issuedAt) > new Date(existing)) bySubdomain.set(name, issuedAt);
      }
    }

    return Array.from(bySubdomain.entries())
      .map(([subdomain, issuedAt]) => ({ subdomain, issuedAt }))
      .sort((a, b) => new Date(b.issuedAt).getTime() - new Date(a.issuedAt).getTime())
      .slice(0, MAX_RESULTS);
  } catch (err) {
    console.warn(`[cert-transparency] lookup failed for ${apex}`, (err as Error).message);
    return [];
  }
}

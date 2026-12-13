export interface TargetCompany {
  name: string;
  /** A domain the user stated explicitly — trusted without verification. */
  domain: string | null;
}

const DOMAIN = "(?:https?:\\/\\/)?(?:www\\.)?([a-z0-9-]+(?:\\.[a-z0-9-]+)+)";
const WITH_DOMAIN = new RegExp(`^(.+?)\\s*(?:\\(\\s*${DOMAIN}\\s*\\/?\\s*\\)|[|–-]\\s*${DOMAIN}\\s*\\/?)$`, "i");
const BARE_DOMAIN = new RegExp(`^${DOMAIN}\\/?$`, "i");

const titleCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Accepts "Linear", "Linear (linear.app)", "Linear | linear.app" or a
 * bare "linear.app". Guessing a website from a name is wrong often enough
 * ("Linear" -> linear.com is a different company), so a domain typed by
 * the user is the reliable path. */
export function parseTarget(raw: string): TargetCompany {
  const input = raw.trim();
  const withDomain = input.match(WITH_DOMAIN);
  if (withDomain) {
    const domain = (withDomain[2] ?? withDomain[3])!.toLowerCase();
    return { name: withDomain[1]!.trim(), domain };
  }
  const bare = input.match(BARE_DOMAIN);
  if (bare) {
    const domain = bare[1]!.toLowerCase();
    return { name: titleCase(domain.split(".")[0]!), domain };
  }
  return { name: input, domain: null };
}

/** Parses a list and drops repeats by name (first wins, but a repeat that
 * carries a domain fills in one the first lacked). A company typed in by
 * hand and also on the watchlist must be looked up once, not twice. */
export function dedupeTargets(raw: string[]): TargetCompany[] {
  const byName = new Map<string, TargetCompany>();
  for (const entry of raw.map(parseTarget)) {
    if (!entry.name) continue;
    const key = entry.name.toLowerCase();
    const existing = byName.get(key);
    if (!existing) byName.set(key, entry);
    else if (!existing.domain && entry.domain) existing.domain = entry.domain;
  }
  return [...byName.values()];
}

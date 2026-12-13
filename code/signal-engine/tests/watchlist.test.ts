import { describe, expect, it } from "vitest";
import { BUILTIN_WATCHLIST, getWatchlist, pickWatchlistTargets } from "@/lib/watchlist";
import { parseTarget } from "@/lib/ingestion/target";
import type { Company } from "@/lib/types";

const known = (name: string, domain: string | null): Company => ({
  id: name, name, domain, industry: null, employee_count: null, country: null, region: null,
  funding_stage: null, total_funding_usd: null, technologies: [], created_at: "", updated_at: "",
});

describe("watchlist", () => {
  it("every built-in entry is a name plus a bare domain that parseTarget round-trips", () => {
    for (const w of BUILTIN_WATCHLIST) {
      expect(w.domain).toMatch(/^[a-z0-9-]+(\.[a-z0-9-]+)+$/);
      expect(parseTarget(`${w.name} (${w.domain})`)).toEqual({ name: w.name, domain: w.domain });
    }
    expect(new Set(BUILTIN_WATCHLIST.map((w) => w.name)).size).toBe(BUILTIN_WATCHLIST.length);
  });

  it("puts WATCHLIST_EXTRA first and can switch the built-ins off", () => {
    const list = getWatchlist({ WATCHLIST_EXTRA: "Acme (acme.com); Foo" });
    expect(list.slice(0, 2)).toEqual([{ name: "Acme", domain: "acme.com" }, { name: "Foo", domain: null }]);
    expect(getWatchlist({ WATCHLIST_BUILTIN: "false", WATCHLIST_EXTRA: "Acme (acme.com)" })).toEqual([{ name: "Acme", domain: "acme.com" }]);
  });

  it("skips companies already known — by name or by domain — and respects the batch size", () => {
    const wl = [
      { name: "Alpha", domain: "alpha.com" },
      { name: "Beta Inc", domain: "beta.io" },
      { name: "Gamma", domain: "gamma.com" },
      { name: "Delta", domain: null },
    ];
    const picked = pickWatchlistTargets([known("Alpha", null), known("Something", "beta.io")], wl, 5);
    expect(picked).toEqual(["Gamma (gamma.com)", "Delta"]);
    expect(pickWatchlistTargets([], wl, 2)).toEqual(["Alpha (alpha.com)", "Beta Inc (beta.io)"]);
    expect(pickWatchlistTargets([], wl, 0)).toEqual([]);
  });
});

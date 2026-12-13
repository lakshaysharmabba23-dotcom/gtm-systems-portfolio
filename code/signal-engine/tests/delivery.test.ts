import { afterEach, describe, expect, it, vi } from "vitest";
import { formatDigest } from "@/lib/notify";
import { toCsv } from "@/lib/csv";
import { isCronAuthorized } from "@/lib/auth";

describe("formatDigest", () => {
  it("says nothing when nothing happened", () => {
    expect(formatDigest({ newlyQualified: [], changes: [], siteUrl: null })).toBeNull();
  });

  it("links accounts, escapes Slack control characters, and caps long lists", () => {
    const many = Array.from({ length: 11 }, (_, i) => ({ id: `id${i}`, name: `A&B <${i}>`, score: 80.4 }));
    const text = formatDigest({ newlyQualified: many, changes: [{ company: "X", title: "X's pricing page changed", url: "https://x.com/pricing" }], siteUrl: "https://site.test" })!;
    expect(text).toContain("<https://site.test/accounts/id0|A&amp;B &lt;0&gt;> — score 80");
    expect(text).toContain("…and 3 more");
    expect(text).toContain("<https://x.com/pricing|X's pricing page changed>");
  });
});

describe("toCsv", () => {
  it("quotes commas, quotes and newlines", () => {
    expect(toCsv(["a", "b"], [['x,"y"', "line1\nline2"]])).toBe('a,b\r\n"x,""y""","line1\nline2"\r\n');
  });
  it("neutralises spreadsheet formulas but leaves numbers and blanks alone", () => {
    expect(toCsv(["v"], [["=HYPERLINK(\"http://evil\")"], ["+1"], [-5], [null]])).toBe(`v\r\n"'=HYPERLINK(""http://evil"")"\r\n'+1\r\n-5\r\n\r\n`);
  });
});

describe("isCronAuthorized", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("requires the exact bearer secret when one is set", () => {
    vi.stubEnv("CRON_SECRET", "s3cret");
    expect(isCronAuthorized("Bearer s3cret")).toBe(true);
    expect(isCronAuthorized("Bearer nope")).toBe(false);
    expect(isCronAuthorized(null)).toBe(false);
  });
  it("is locked in production without a secret, open on a dev machine", () => {
    vi.stubEnv("CRON_SECRET", "");
    vi.stubEnv("NODE_ENV", "production");
    expect(isCronAuthorized(null)).toBe(false);
    vi.stubEnv("NODE_ENV", "development");
    expect(isCronAuthorized(null)).toBe(true);
  });
});

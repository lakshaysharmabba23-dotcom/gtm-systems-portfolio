import { describe, expect, it } from "vitest";
import { dedupeTargets, parseTarget } from "@/lib/ingestion/target";
import { pageMentionsCompany } from "@/lib/enrichment/domain-verify";

describe("parseTarget", () => {
  it("leaves a plain name alone", () => {
    expect(parseTarget("  Stripe ")).toEqual({ name: "Stripe", domain: null });
  });
  it("reads a domain given in parentheses", () => {
    expect(parseTarget("Linear (linear.app)")).toEqual({ name: "Linear", domain: "linear.app" });
  });
  it("reads a domain after a pipe or dash, ignoring protocol and www", () => {
    expect(parseTarget("Notion | https://www.notion.so/")).toEqual({ name: "Notion", domain: "notion.so" });
    expect(parseTarget("Ramp - ramp.com")).toEqual({ name: "Ramp", domain: "ramp.com" });
  });
  it("turns a bare domain into a name plus that domain", () => {
    expect(parseTarget("linear.app")).toEqual({ name: "Linear", domain: "linear.app" });
  });
  it("does not mistake a hyphenated name for a domain", () => {
    expect(parseTarget("Ben - Jerry")).toEqual({ name: "Ben - Jerry", domain: null });
  });
});

describe("pageMentionsCompany", () => {
  const page = (head: string) => `<html><head>${head}</head><body>Welcome</body></html>`;

  it("accepts a homepage whose title names the company", () => {
    expect(pageMentionsCompany(page("<title>Stripe | Financial Infrastructure</title>"), "Stripe")).toBe(true);
  });
  it("accepts og:site_name too", () => {
    expect(pageMentionsCompany(page('<meta property="og:site_name" content="Figma">'), "Figma Inc")).toBe(true);
  });
  it("accepts the distinctive first word of a longer name", () => {
    expect(pageMentionsCompany(page("<title>Notion – Your connected workspace</title>"), "Notion Labs")).toBe(true);
  });
  it("rejects a page that never names the company in its own title fields", () => {
    expect(pageMentionsCompany(page("<title>Buy domains cheap</title>"), "Acme")).toBe(false);
  });
  it("ignores mentions buried in body text", () => {
    expect(pageMentionsCompany("<title>Parked</title><body>Acme Acme Acme</body>", "Acme")).toBe(false);
  });
});

describe("dedupeTargets", () => {
  it("looks a company up once even if typed and on the watchlist, keeping a stated domain", () => {
    expect(dedupeTargets(["Linear", "linear (linear.app)", "Notion"])).toEqual([
      { name: "Linear", domain: "linear.app" },
      { name: "Notion", domain: null },
    ]);
  });
  it("ignores blanks", () => {
    expect(dedupeTargets(["", "  "])).toEqual([]);
  });
});

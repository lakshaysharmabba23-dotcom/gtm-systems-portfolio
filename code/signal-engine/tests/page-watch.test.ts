import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { diffLines, htmlToLines, scanPageChanges } from "@/lib/monitoring/page-watch";
import { _clearSnapshotsForTests } from "@/lib/monitoring/snapshots";

function page(html: string, url = "https://acme.com/pricing"): Response {
  return { ok: true, redirected: false, url, headers: new Headers({ "content-type": "text/html" }), text: async () => html } as Response;
}
const notFound = { ok: false, redirected: false, url: "", headers: new Headers(), text: async () => "" } as Response;

/** Serves `html` for /pricing and 404s for every other watched path. */
function serve(html: string | null) {
  vi.stubGlobal("fetch", vi.fn(async (url: string) => (url.endsWith("/pricing") && html ? page(html) : notFound)));
}

beforeEach(() => _clearSnapshotsForTests());
afterEach(() => vi.unstubAllGlobals());

describe("htmlToLines", () => {
  it("drops scripts, styles and markup but keeps visible text as separate lines", () => {
    const lines = htmlToLines("<style>.a{}</style><script>x()</script><h1>Plans</h1><p>Starter &amp; Pro</p><div>$49</div>");
    expect(lines).toEqual(["Plans", "Starter & Pro"]);
  });
});

describe("diffLines", () => {
  it("ignores a single changed line but flags two or more", () => {
    expect(diffLines(["a", "b"], ["a", "c"]).significant).toBe(true); // 1 added + 1 removed
    expect(diffLines(["a", "b"], ["a", "b", "c"]).significant).toBe(false); // 1 added only
  });
});

describe("scanPageChanges", () => {
  it("reports nothing on the first scan — it only records a baseline", async () => {
    serve("<p>Starter plan</p><p>Pro plan</p>");
    expect(await scanPageChanges("Acme", "acme.com")).toEqual([]);
  });

  it("reports what changed on the next scan", async () => {
    serve("<p>Starter plan</p><p>Pro plan</p>");
    await scanPageChanges("Acme", "acme.com");
    serve("<p>Starter plan</p><p>Pro plan</p><p>Enterprise plan</p><p>Contact sales for pricing</p>");
    const signals = await scanPageChanges("Acme", "acme.com");
    expect(signals).toHaveLength(1);
    expect(signals[0]!.title).toContain("pricing page changed");
    expect(signals[0]!.description).toContain("Enterprise plan");
    expect(signals[0]!.raw_data).toMatchObject({ watched_company: "Acme", signal_type: "product_launch" });
  });

  it("reports nothing when the page is unchanged", async () => {
    serve("<p>Starter plan</p><p>Pro plan</p>");
    await scanPageChanges("Acme", "acme.com");
    expect(await scanPageChanges("Acme", "acme.com")).toEqual([]);
  });

  it("treats a failed fetch as 'no information', not as a change", async () => {
    serve("<p>Starter plan</p><p>Pro plan</p>");
    await scanPageChanges("Acme", "acme.com");
    serve(null);
    expect(await scanPageChanges("Acme", "acme.com")).toEqual([]);
    serve("<p>Starter plan</p><p>Pro plan</p>");
    expect(await scanPageChanges("Acme", "acme.com")).toEqual([]); // baseline survived the outage
  });

  it("ignores a missing page that redirects to the homepage", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ...page("<p>Home</p><p>Welcome</p>", "https://acme.com/"), redirected: true }) as Response));
    expect(await scanPageChanges("Acme", "acme.com")).toEqual([]);
  });
});

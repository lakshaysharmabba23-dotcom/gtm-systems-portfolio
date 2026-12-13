import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeSupabase } from "./helpers/fake-supabase";

/** Runs the whole live pipeline (DEMO_MODE=false) against a database that
 * enforces the real migration files, with canned responses standing in for
 * every outside service. Three scans: first sight, nothing changed, then a
 * pricing page edit. Then reads the results back the way the dashboard does. */

const holder = vi.hoisted(() => ({ db: null as unknown as FakeSupabase }));

vi.mock("@/lib/supabase", () => ({
  DEMO_MODE: false,
  isSupabaseConfigured: () => true,
  supabaseAdmin: () => holder.db,
}));

vi.mock("rss-parser", () => ({
  default: class {
    async parseURL(url: string) {
      if (url.includes("news.google.com")) return { items: [] };
      // All three news feeds carry the same story, as real syndicated news does.
      return {
        items: [
          {
            title: "Initech raises $25M Series B to expand its sales team",
            link: "https://news.example/initech-series-b",
            isoDate: new Date().toISOString(),
            contentSnippet: "Initech announced a $25M Series B.",
          },
        ],
      };
    }
  },
}));

vi.mock("node:dns/promises", () => ({
  Resolver: class {
    async resolveMx() {
      return [{ exchange: "aspmx.l.google.com", priority: 1 }];
    }
    async resolveTxt() {
      return [["v=spf1 include:_spf.google.com include:sendgrid.net ~all"], ["atlassian-domain-verification=abc"]];
    }
  },
}));

const recent = () => new Date(Date.now() - 2 * 86_400_000).toISOString();
let pricingHtml = "<p>Starter plan</p><p>Pro plan</p><p>Contact us</p>";

function reply(body: unknown, opts: { html?: boolean; headers?: Record<string, string> } = {}): Response {
  const text = typeof body === "string" ? body : JSON.stringify(body);
  return {
    ok: true,
    status: 200,
    redirected: false,
    url: "",
    headers: new Headers({ "content-type": opts.html ? "text/html" : "application/json", ...(opts.headers ?? {}) }),
    text: async () => text,
    json: async () => (typeof body === "string" ? JSON.parse(body) : body),
  } as Response;
}
const missing = () => ({ ok: false, status: 404, redirected: false, url: "", headers: new Headers(), text: async () => "", json: async () => ({}) }) as Response;

function fakeInternet(url: string): Response {
  const u = decodeURIComponent(url);
  if (u === "https://globex.io") {
    return reply('<html><head><title>Globex | Widgets for teams</title></head><script src="https://js.stripe.com/v3/"></script></html>', {
      html: true,
      headers: { server: "cloudflare" },
    });
  }
  if (u === "https://globex.io/pricing") return reply(pricingHtml, { html: true });
  if (u.startsWith("https://crt.sh/")) return reply([{ name_value: "app.globex.io", entry_timestamp: recent() }]);
  if (u === "https://api.github.com/orgs/globex") return reply({ login: "globex", name: "Globex", blog: "https://globex.io" });
  if (u.startsWith("https://api.github.com/orgs/globex/repos")) {
    return reply([{ name: "widget-sdk", html_url: "https://github.com/globex/widget-sdk", description: "SDK", created_at: recent(), stargazers_count: 4, fork: false, archived: false }]);
  }
  if (u.includes("hn.algolia.com") && u.includes("search_by_date")) {
    return reply({ hits: [{ objectID: "999", title: "Ask HN: Who is hiring? (October 2026)", created_at: new Date().toISOString() }] });
  }
  if (u.includes("hn.algolia.com") && u.includes("tags=comment,story_999")) {
    return reply({ hits: [{ objectID: "5", parent_id: 999, created_at: new Date().toISOString(), comment_text: "Hooli | Remote | Sales Development Representative<p>Join our new outbound team" }] });
  }
  if (u.includes("hn.algolia.com") && u.includes("query=Globex")) {
    const hit = { objectID: "77", title: "Globex launches a new widget platform", url: "https://news.example/globex-launch", story_text: null, author: "a", created_at: recent() };
    return reply({ hits: [hit, hit] }); // the same story twice, as a real search can return
  }
  if (u.includes("hn.algolia.com")) return reply({ hits: [] });
  if (u.includes("reddit.com")) return reply({ data: { children: [] } });
  if (u.includes("seo-pipeline.example.com/api/serp") && u.includes("Globex")) {
    return reply({ results: [{ title: "Globex appoints new VP of Sales", url: "https://news.example/globex-vp", description: "Globex names a new VP of Sales." }] });
  }
  if (u.includes("seo-pipeline.example.com/api/serp")) return reply({ results: [] });
  if (u === "https://boards-api.greenhouse.io/v1/boards/globex/jobs") {
    return reply({ jobs: [{ title: "Account Executive", absolute_url: "https://boards.greenhouse.io/globex/jobs/1", location: { name: "Remote" }, updated_at: recent() }] });
  }
  return missing();
}

let db: FakeSupabase;
let runIngestionPipeline: typeof import("@/lib/jobs/pipeline").runIngestionPipeline;

beforeAll(async () => {
  vi.stubEnv("WATCHLIST_BUILTIN", "false");
  vi.stubEnv("WATCHLIST_EXTRA", "Globex (globex.io)");
  vi.stubEnv("MONITOR_MAX_COMPANIES", "5");
  ({ runIngestionPipeline } = await import("@/lib/jobs/pipeline"));
});

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(async (url: string) => fakeInternet(String(url))));
});

const company = (name: string) => db.rows("companies").find((c) => c.name === name) as Record<string, any> | undefined;
const signalsOf = (name: string) => db.rows("signals").filter((s) => s.company_name === name) as Array<Record<string, any>>;

describe("live pipeline against a schema-enforcing database", () => {
  it("scan 1: finds companies, saves everything, qualifies on signals alone", async () => {
    db = holder.db = new FakeSupabase();
    const r = await runIngestionPipeline({ maxCompanies: 25, budgetMs: 45_000 });

    expect(r.errors).toEqual([]);
    expect(r.stoppedEarly).toBe(false);

    const globex = company("Globex")!;
    expect(globex.domain).toBe("globex.io");
    expect(globex.technologies).toEqual(expect.arrayContaining(["Stripe", "Cloudflare", "Google Workspace", "SendGrid", "Atlassian"]));

    // Rows exist for every kind of source, and the doubled HN story was saved once.
    const kinds = signalsOf("Globex").map((s) => s.source_name);
    expect(kinds).toEqual(expect.arrayContaining(["ATS job board", "Certificate Transparency Log", "GitHub", "Hacker News", "Google Search"]));
    expect(signalsOf("Globex").filter((s) => s.source_url === "https://news.example/globex-launch")).toHaveLength(1);
    expect(kinds).not.toContain("Page change monitor"); // first sight is only a baseline
    expect(db.rows("page_snapshots")).toHaveLength(1);

    // Companies found by the broad sweep are saved too, with no guessed website.
    expect(company("Initech")?.domain).toBeNull();
    expect(signalsOf("Initech").filter((s) => s.source_url === "https://news.example/initech-series-b")).toHaveLength(1);
    expect(company("Hooli")).toBeDefined();

    // Scored and explained.
    const scores = db.rows("scores") as Array<Record<string, any>>;
    const globexScore = scores.find((s) => s.company_id === globex.id)!;
    expect(globexScore.qualified).toBe(true);
    expect(globexScore.icp_config_id).toBeNull(); // the built-in default has no database row
    expect(db.rows("why_now_analyses").some((w) => w.company_id === globex.id)).toBe(true);

    expect(r.newlyQualified.map((n) => n.name)).toEqual(expect.arrayContaining(["Globex", "Initech"]));
    expect(r.changes.map((c) => c.company)).toContain("Globex");

    const run = db.rows("job_runs")[0] as Record<string, any>;
    expect(run.status).toBe("success");
    expect(run.finished_at).not.toBeNull();
  }, 60_000);

  it("scan 2: nothing new, so nothing is announced and nothing is duplicated", async () => {
    const before = db.rows("signals").length;
    const firstSeen = signalsOf("Globex").find((s) => s.source_name === "GitHub")!.detected_at;

    const r = await runIngestionPipeline({ maxCompanies: 25, budgetMs: 45_000 });

    expect(r.errors).toEqual([]);
    expect(r.newlyQualified).toEqual([]);
    expect(r.changes).toEqual([]);
    expect(db.rows("signals")).toHaveLength(before);
    expect(signalsOf("Globex").find((s) => s.source_name === "GitHub")!.detected_at).toBe(firstSeen);
    expect(db.rows("job_runs")).toHaveLength(2);
  }, 60_000);

  it("scan 3: a pricing page edit shows up as a change, once", async () => {
    pricingHtml = "<p>Starter plan</p><p>Pro plan</p><p>Enterprise plan</p><p>Talk to sales</p>";
    const r = await runIngestionPipeline({ maxCompanies: 25, budgetMs: 45_000 });

    expect(r.errors).toEqual([]);
    const pricing = r.changes.filter((c) => c.title.includes("pricing page changed"));
    expect(pricing).toHaveLength(1);
    expect(pricing[0]!.url).toContain("#change-");
    expect(signalsOf("Globex").filter((s) => s.source_name === "Page change monitor")).toHaveLength(1);
  }, 60_000);

  it("the dashboard reads real numbers back out", async () => {
    const { getAccountDetail, getAccounts, getDashboardStats, getRecentChanges } = await import("@/lib/data-access");

    const stats = await getDashboardStats();
    expect(stats.uniqueCompanies).toBeGreaterThanOrEqual(3);
    expect(stats.qualifiedAccounts).toBeGreaterThanOrEqual(2);
    expect(stats.totalSignals).toBeGreaterThan(5);
    expect(stats.avgScore).toBeGreaterThan(60);

    const accounts = await getAccounts();
    const globex = accounts.find((a) => a.company.name === "Globex")!;
    expect(globex.score?.qualified).toBe(true);
    expect(globex.whyNowSummary).toBeTruthy();

    const detail = await getAccountDetail(globex.company.id);
    expect(detail?.signals.length).toBeGreaterThan(4);
    expect(detail?.whyNow?.evidence.length).toBeGreaterThan(0);

    const changes = await getRecentChanges();
    expect(changes.map((c) => c.signal.source_name)).toEqual(expect.arrayContaining(["Page change monitor", "Certificate Transparency Log", "GitHub"]));
  });
});

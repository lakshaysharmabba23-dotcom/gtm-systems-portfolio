import { afterEach, describe, expect, it, vi } from "vitest";
import { HackerNewsHiringSignalSource, commentToLines, parseHiringPost } from "@/lib/ingestion/sources/hn-hiring";

const post = (html: string) => parseHiringPost(html);

describe("parseHiringPost", () => {
  it("reads company and role from the conventional header", () => {
    const r = post("Acme (YC W21) | Remote (US) | Full-time | Account Executive<p>We sell widgets. Apply at <a href=\"https://acme.com\">acme.com</a>");
    expect(r).toMatchObject({ company: "Acme", role: "Account Executive" });
  });

  it("decodes HN's HTML entities", () => {
    expect(commentToLines("Ben &amp; Co | SDR &#x2F; BDR<p>Join us")[0]).toBe("Ben & Co | SDR / BDR");
  });

  it("finds a go-to-market role mentioned in the first lines, not just the header", () => {
    const r = post("Globex | NYC | Onsite<p>Hiring: Head of Sales and a Sales Development Representative");
    expect(r?.company).toBe("Globex");
  });

  it("skips posts with no go-to-market role", () => {
    expect(post("Initech | Remote | Senior Backend Engineer<p>Rust and Postgres")).toBeNull();
  });

  it("skips free-form posts with no header, rather than guessing a company", () => {
    expect(post("We are a small team building things and looking for an account executive!")).toBeNull();
  });

  it("rejects a header whose first field isn't a plausible company name", () => {
    expect(post("REMOTE | Account Executive | and we are really excited to tell you all about it today | x")).toBeNull();
  });
});

describe("HackerNewsHiringSignalSource", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("turns top-level hiring comments into signals and ignores replies", async () => {
    const created = new Date().toISOString();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => ({
        ok: true,
        json: async () =>
          url.includes("search_by_date")
            ? { hits: [{ objectID: "100", title: "Ask HN: Who is hiring? (October 2026)", created_at: created }] }
            : {
                hits: [
                  { objectID: "1", parent_id: 100, created_at: created, comment_text: "Acme | Remote | Account Executive<p>Sell things" },
                  { objectID: "2", parent_id: 1, created_at: created, comment_text: "Acme | Remote | Account Executive<p>a reply, not a post" },
                ],
              },
      }))
    );
    const signals = await new HackerNewsHiringSignalSource().fetchSignals();
    expect(signals).toHaveLength(1);
    expect(signals[0]).toMatchObject({
      title: "Acme is hiring: Account Executive",
      url: "https://news.ycombinator.com/item?id=1",
      raw_data: { watched_company: "Acme", signal_type: "hiring" },
    });
  });

  it("returns nothing if the newest thread is stale or the API fails", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false })));
    expect(await new HackerNewsHiringSignalSource().fetchSignals()).toEqual([]);
  });
});

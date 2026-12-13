import { afterEach, describe, expect, it, vi } from "vitest";
import { findRecentRepos, orgMatchesCompany } from "@/lib/ingestion/sources/github-activity";

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
const json = (body: unknown, ok = true) => ({ ok, json: async () => body }) as Response;

function stubGithub(org: unknown, repos: unknown[]) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => (url.includes("/repos") ? json(repos) : org ? json(org) : json({}, false)))
  );
}
const repo = (over: object) => ({ name: "r", html_url: "https://github.com/acme/r", description: null, created_at: daysAgo(5), stargazers_count: 1, fork: false, archived: false, ...over });

afterEach(() => vi.unstubAllGlobals());

describe("orgMatchesCompany", () => {
  it("accepts an org whose website matches the company domain", () => {
    expect(orgMatchesCompany({ login: "acme", name: null, blog: "https://www.acme.com" }, "Acme", "acme.com")).toBe(true);
  });
  it("accepts an org whose display name matches the company", () => {
    expect(orgMatchesCompany({ login: "acme", name: "Acme, Inc.", blog: null }, "Acme", "acme.com")).toBe(true);
  });
  it("rejects an unrelated org that merely shares the slug", () => {
    expect(orgMatchesCompany({ login: "acme", name: "Some Hobbyist", blog: "https://example.org" }, "Acme", "acme.com")).toBe(false);
  });
});

describe("findRecentRepos", () => {
  it("returns recent original repos and drops forks, archived and old ones", async () => {
    stubGithub({ login: "acme", name: "Acme", blog: "acme.com" }, [
      repo({ name: "new-thing" }),
      repo({ name: "a-fork", fork: true }),
      repo({ name: "dead", archived: true }),
      repo({ name: "ancient", created_at: daysAgo(400) }),
    ]);
    const result = await findRecentRepos("Acme", "acme.com");
    expect(result.map((r) => r.name)).toEqual(["new-thing"]);
  });

  it("returns nothing when the org can't be verified as this company", async () => {
    stubGithub({ login: "acme", name: "Someone Else", blog: "other.io" }, [repo({})]);
    expect(await findRecentRepos("Acme", "acme.com")).toEqual([]);
  });

  it("returns nothing when there is no org at all", async () => {
    stubGithub(null, []);
    expect(await findRecentRepos("Acme", "acme.com")).toEqual([]);
  });
});

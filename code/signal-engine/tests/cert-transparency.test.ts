import { afterEach, describe, expect, it, vi } from "vitest";
import { findRecentSubdomains } from "@/lib/ingestion/sources/cert-transparency";

function mockCrtShResponse(entries: Array<{ name_value: string; entry_timestamp: string }>): Response {
  return { ok: true, text: async () => JSON.stringify(entries) } as Response;
}

const daysAgo = (n: number) => new Date(Date.now() - n * 24 * 60 * 60 * 1000).toISOString();

describe("findRecentSubdomains", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("returns a recently-issued, non-boilerplate subdomain", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(mockCrtShResponse([{ name_value: "app.example.com", entry_timestamp: daysAgo(10) }]))
    );
    const result = await findRecentSubdomains("example.com");
    expect(result.map((r) => r.subdomain)).toEqual(["app.example.com"]);
  });

  it("filters out boilerplate subdomains like www and mail", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        mockCrtShResponse([{ name_value: "www.example.com\nmail.example.com", entry_timestamp: daysAgo(5) }])
      )
    );
    expect(await findRecentSubdomains("example.com")).toEqual([]);
  });

  it("filters out certificates older than the recency window", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(mockCrtShResponse([{ name_value: "ancient.example.com", entry_timestamp: daysAgo(400) }]))
    );
    expect(await findRecentSubdomains("example.com")).toEqual([]);
  });

  it("filters out wildcard and multi-level entries", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        mockCrtShResponse([{ name_value: "*.example.com\ndeep.nested.example.com", entry_timestamp: daysAgo(1) }])
      )
    );
    expect(await findRecentSubdomains("example.com")).toEqual([]);
  });

  it("returns nothing invented when the lookup fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network down")));
    expect(await findRecentSubdomains("example.com")).toEqual([]);
  });

  it("returns nothing when crt.sh responds with malformed JSON", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, text: async () => "not json" } as Response));
    expect(await findRecentSubdomains("example.com")).toEqual([]);
  });
});

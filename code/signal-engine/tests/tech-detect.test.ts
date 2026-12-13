import { afterEach, describe, expect, it, vi } from "vitest";
import { detectTechnologies } from "@/lib/enrichment/tech-detect";

function mockResponse(body: string, headers: Record<string, string> = {}): Response {
  return {
    headers: new Headers(headers),
    text: async () => body,
  } as Response;
}

describe("detectTechnologies", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns nothing when no domain is given", async () => {
    expect(await detectTechnologies(null)).toEqual([]);
  });

  it("detects a vendor fingerprint in the page body", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(mockResponse('<script src="https://js.stripe.com/v3/"></script>'))
    );
    expect(await detectTechnologies("example.com")).toContain("Stripe");
  });

  it("detects a provider from response headers, not just the body", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(mockResponse("<html></html>", { server: "cloudflare" })));
    expect(await detectTechnologies("example.com")).toContain("Cloudflare");
  });

  it("finds nothing on a page with no recognizable fingerprint", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(mockResponse("<html><body>Hello</body></html>")));
    expect(await detectTechnologies("example.com")).toEqual([]);
  });

  it("returns nothing invented when every fetch attempt fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network down")));
    expect(await detectTechnologies("example.com")).toEqual([]);
  });
});

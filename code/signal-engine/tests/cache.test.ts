import { beforeEach, describe, expect, it, vi } from "vitest";
import { enrichCompanyCached } from "@/lib/enrichment/index";
import { _clearMemoryCacheForTests } from "@/lib/enrichment/cache";
import { MockEnrichmentProvider } from "@/lib/enrichment/mock";

beforeEach(() => {
  _clearMemoryCacheForTests();
  vi.unstubAllEnvs();
  vi.stubEnv("ENRICHMENT_PROVIDER", "mock");
});

describe("enrichCompanyCached", () => {
  it("calls the provider on a cold cache", async () => {
    const spy = vi.spyOn(MockEnrichmentProvider.prototype, "enrichCompany");
    const result = await enrichCompanyCached({ company_name: "Acme Corp", domain: "acme.com" });
    expect(result.from_cache).toBe(false);
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });

  it("returns a cached result on the second call without invoking the provider again", async () => {
    await enrichCompanyCached({ company_name: "Acme Corp", domain: "acme.com" });
    const spy = vi.spyOn(MockEnrichmentProvider.prototype, "enrichCompany");
    const result = await enrichCompanyCached({ company_name: "Acme Corp", domain: "acme.com" });
    expect(result.from_cache).toBe(true);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it("is deterministic: repeated enrichment of the same domain returns the same data", async () => {
    const a = await enrichCompanyCached({ company_name: "Acme Corp", domain: "acme.com" });
    _clearMemoryCacheForTests();
    const b = await enrichCompanyCached({ company_name: "Acme Corp", domain: "acme.com" });
    expect(a.enrichment.industry).toBe(b.enrichment.industry);
    expect(a.enrichment.employee_count).toBe(b.enrichment.employee_count);
  });

  it("caches per-domain: a different company is a separate cache entry", async () => {
    await enrichCompanyCached({ company_name: "Acme Corp", domain: "acme.com" });
    const spy = vi.spyOn(MockEnrichmentProvider.prototype, "enrichCompany");
    const result = await enrichCompanyCached({ company_name: "Globex", domain: "globex.com" });
    expect(result.from_cache).toBe(false);
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });
});

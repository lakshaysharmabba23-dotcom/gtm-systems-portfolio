import { describe, expect, it } from "vitest";
import { stripHnPrefix } from "@/lib/ingestion/sources/hackernews";

describe("stripHnPrefix", () => {
  it("strips 'Show HN:' so extraction sees the product name, not the prefix", () => {
    expect(stripHnPrefix("Show HN: Mintlify – docs that write themselves")).toBe("Mintlify – docs that write themselves");
  });

  it("strips 'Ask HN:', 'Launch HN:', and 'Tell HN:' too, case-insensitively", () => {
    expect(stripHnPrefix("Ask HN: What's your stack?")).toBe("What's your stack?");
    expect(stripHnPrefix("launch hn: Acme - a new CRM")).toBe("Acme - a new CRM");
    expect(stripHnPrefix("Tell HN: We just hit 1M users")).toBe("We just hit 1M users");
  });

  it("leaves a title with no HN prefix unchanged", () => {
    expect(stripHnPrefix("Acme raises $10M Series A")).toBe("Acme raises $10M Series A");
  });
});

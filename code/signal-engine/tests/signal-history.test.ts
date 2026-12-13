import { describe, expect, it } from "vitest";
import { mergeSignals } from "@/lib/jobs/signal-history";
import type { NormalizedSignal } from "@/lib/types";

const day = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
function sig(over: Partial<NormalizedSignal>): NormalizedSignal {
  return {
    company_name: "Acme",
    domain: "acme.com",
    signal_type: "funding",
    signal_title: "Acme raises $10M",
    signal_description: "",
    source_url: "https://news.example/acme",
    source_name: "News",
    detected_at: day(0),
    published_at: day(0),
    raw_data: {},
    ...over,
  };
}

describe("mergeSignals", () => {
  it("keeps last week's signal when this run finds only something new", () => {
    const history = [sig({ source_url: "https://a", detected_at: day(7), published_at: day(7) })];
    const incoming = [sig({ source_url: "https://b", signal_type: "hiring" })];
    const { all } = mergeSignals(history, incoming);
    expect(all.map((s) => s.source_url)).toEqual(["https://b", "https://a"]);
  });

  it("restores the original detected_at for a signal found again", () => {
    const first = day(20);
    const history = [sig({ source_url: "https://a", detected_at: first, published_at: null })];
    const { incoming, all } = mergeSignals(history, [sig({ source_url: "https://a", published_at: null })]);
    expect(incoming[0]!.detected_at).toBe(first);
    expect(all).toHaveLength(1);
  });

  it("reports which incoming signals are actually new", () => {
    const history = [sig({ source_url: "https://a" })];
    const { added } = mergeSignals(history, [sig({ source_url: "https://a" }), sig({ source_url: "https://b" })]);
    expect(added.map((s) => s.source_url)).toEqual(["https://b"]);
  });

  it("treats the same URL for a different company as a different signal", () => {
    const { all } = mergeSignals([sig({})], [sig({ company_name: "Other" })]);
    expect(all).toHaveLength(2);
  });
});

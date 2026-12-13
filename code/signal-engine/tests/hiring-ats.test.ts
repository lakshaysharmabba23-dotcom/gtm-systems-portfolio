import { describe, expect, it } from "vitest";
import { candidateSlugs } from "@/lib/ingestion/sources/hiring-ats";

describe("candidateSlugs", () => {
  it("produces a no-space and a hyphenated variant for a single-word name", () => {
    expect(candidateSlugs("Vercel")).toEqual(["vercel"]);
  });

  it("produces both variants for a multi-word name", () => {
    expect(candidateSlugs("Acme Corp")).toEqual(["acmecorp", "acme-corp"]);
  });

  it("strips punctuation", () => {
    expect(candidateSlugs("Ben & Jerry's")).toEqual(["benjerrys", "ben-jerrys"]);
  });
});

import { describe, expect, it } from "vitest";
import { cleanCompanyName } from "@/lib/ingestion/sources/sec-edgar";

describe("cleanCompanyName", () => {
  it("strips the trailing CIK suffix", () => {
    expect(cleanCompanyName("Acme Inc.  (CIK 0001234567)")).toBe("Acme Inc.");
  });

  it("rejects VC fund vehicles filing for their own fund, not an operating company", () => {
    expect(cleanCompanyName("IV Series 35A, a Series of Ineffable Ventures Series, LLC")).toBeNull();
    expect(cleanCompanyName("Acme Growth Fund III, L.P.  (CIK 0009999999)")).toBeNull();
    expect(cleanCompanyName("Northbridge Capital Partners  (CIK 0008888888)")).toBeNull();
    expect(cleanCompanyName("Kalea Ventures Funds LLC - Series I ANTH")).toBeNull();
    expect(cleanCompanyName("Apex RosaBlue Partners LLC")).toBeNull();
  });

  it("keeps a real operating company name", () => {
    expect(cleanCompanyName("Mintlify, Inc.  (CIK 0001111111)")).toBe("Mintlify, Inc.");
  });
});

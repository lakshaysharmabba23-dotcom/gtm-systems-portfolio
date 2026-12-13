import { describe, it, expect } from "vitest";
import { MockEmailVerifier } from "@/lib/verification";

describe("8. Verification Tier", () => {
  it("accurately categorizes deliverable, risky, and undeliverable emails", async () => {
    const verifier = new MockEmailVerifier();

    const deliverable = await verifier.verify({ email: "john.doe@company.com" });
    expect(deliverable.status).toBe("deliverable");
    expect(deliverable.confidence).toBeGreaterThan(0.9);

    const undeliverable = await verifier.verify({ email: "invalid-user@test.org" });
    expect(undeliverable.status).toBe("undeliverable");

    const risky = await verifier.verify({ email: "info@company.com" });
    expect(risky.status).toBe("risky");
  });
});

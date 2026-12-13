import { describe, it, expect } from "vitest";
import { ReliabilityManager } from "@/lib/engine/reliability";
import { EnrichmentResult } from "@/lib/types";

describe("10. Rate Limits Handling", () => {
  it("backs off and retries when encountering RATE_LIMITED 429 status", async () => {
    let attempts = 0;
    const retryDelays: number[] = [];

    const op = async (): Promise<EnrichmentResult> => {
      attempts++;
      if (attempts <= 2) {
        return {
          provider: "rate_limited_prov",
          status: "rate_limited",
          fieldsFound: [],
          cost: 0.01,
          latencyMs: 20,
          errorCode: "RATE_LIMITED",
        };
      }
      return {
        provider: "rate_limited_prov",
        status: "success",
        fieldsFound: [{ field: "phone", value: "+1 555 9999", confidence: 0.9 }],
        cost: 0.01,
        latencyMs: 20,
      };
    };

    const res = await ReliabilityManager.executeWithRetry(op, {
      maxRetries: 2,
      initialDelayMs: 10,
      backoffFactor: 2,
      onRetry: (_attempt, _err, delay) => {
        retryDelays.push(delay);
      },
    });

    expect(res.status).toBe("success");
    expect(attempts).toBe(3);
    expect(retryDelays).toEqual([10, 20]);
  });
});

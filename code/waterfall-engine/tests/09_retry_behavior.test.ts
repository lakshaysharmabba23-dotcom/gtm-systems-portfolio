import { describe, it, expect } from "vitest";
import { ReliabilityManager } from "@/lib/engine/reliability";
import { EnrichmentResult } from "@/lib/types";

describe("9. Retry Behavior & Exponential Backoff", () => {
  it("retries transient provider timeouts and recovers successfully", async () => {
    let attempts = 0;

    const op = async (): Promise<EnrichmentResult> => {
      attempts++;
      if (attempts < 3) {
        return {
          provider: "mock",
          status: "timeout",
          fieldsFound: [],
          cost: 0.01,
          latencyMs: 50,
          errorCode: "TIMEOUT",
        };
      }
      return {
        provider: "mock",
        status: "success",
        fieldsFound: [{ field: "email", value: "recovered@acme.com", confidence: 0.9 }],
        cost: 0.01,
        latencyMs: 30,
      };
    };

    const result = await ReliabilityManager.executeWithRetry(op, {
      maxRetries: 3,
      initialDelayMs: 5,
    });

    expect(attempts).toBe(3);
    expect(result.status).toBe("success");
    expect(result.fieldsFound[0].value).toBe("recovered@acme.com");
  });

  it("does not repeatedly retry non-transient auth errors", async () => {
    let attempts = 0;

    const op = async (): Promise<EnrichmentResult> => {
      attempts++;
      return {
        provider: "mock",
        status: "auth_error",
        fieldsFound: [],
        cost: 0,
        latencyMs: 10,
        errorCode: "AUTH_ERROR",
      };
    };

    const result = await ReliabilityManager.executeWithRetry(op, {
      maxRetries: 3,
      initialDelayMs: 5,
    });

    expect(attempts).toBe(1); // Immediate failure without retry
    expect(result.status).toBe("auth_error");
  });
});

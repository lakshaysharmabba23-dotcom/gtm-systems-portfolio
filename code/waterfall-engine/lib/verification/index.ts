import {
  VerificationProvider,
  VerificationQuery,
  EmailVerificationResponse,
  VerificationStatus,
} from "../types";

export class MockEmailVerifier implements VerificationProvider {
  readonly id = "mock_verifier";
  readonly name = "MockEmailVerifier (DeliverabilityRadar)";

  async verify(query: VerificationQuery): Promise<EmailVerificationResponse> {
    const start = Date.now();
    const email = query.email.toLowerCase().trim();

    if (query.simulateStatus) {
      return {
        email,
        status: query.simulateStatus,
        provider: this.id,
        confidence: this.getConfidence(query.simulateStatus),
        latencyMs: Date.now() - start + 20,
        verifiedAt: new Date().toISOString(),
      };
    }

    // Deterministic rules based on email syntax and domain patterns
    let status: VerificationStatus = "deliverable";
    let confidence = 0.96;

    if (email.includes("undeliverable") || email.includes("invalid") || email.endsWith("@fake.test")) {
      status = "undeliverable";
      confidence = 0.99;
    } else if (email.includes("catchall") || email.includes("risky") || email.startsWith("info@") || email.startsWith("contact@")) {
      status = "risky";
      confidence = 0.65;
    } else if (email.includes("unknown") || email.length < 5) {
      status = "unknown";
      confidence = 0.40;
    } else {
      status = "deliverable";
      confidence = 0.95;
    }

    return {
      email,
      status,
      provider: this.id,
      confidence,
      latencyMs: Date.now() - start + 18,
      verifiedAt: new Date().toISOString(),
    };
  }

  private getConfidence(status: VerificationStatus): number {
    switch (status) {
      case "deliverable":
        return 0.96;
      case "risky":
        return 0.65;
      case "undeliverable":
        return 0.98;
      default:
        return 0.40;
    }
  }
}

export const defaultVerifier = new MockEmailVerifier();

import { ProviderStatus, EnrichmentResult } from "../types";

export interface RetryOptions {
  maxRetries?: number;
  initialDelayMs?: number;
  backoffFactor?: number;
  onRetry?: (attempt: number, error: string, delayMs: number) => void;
}

export class ReliabilityManager {
  /**
   * Determines if a provider status is transient and eligible for retry.
   */
  static isRetryable(status: ProviderStatus): boolean {
    switch (status) {
      case "rate_limited":
      case "timeout":
      case "provider_error":
        return true;
      case "auth_error":
      case "invalid_input":
      case "no_data":
      case "success":
      default:
        return false;
    }
  }

  /**
   * Executes an asynchronous provider operation with exponential backoff.
   */
  static async executeWithRetry(
    operation: () => Promise<EnrichmentResult>,
    options: RetryOptions = {}
  ): Promise<EnrichmentResult> {
    const maxRetries = options.maxRetries ?? 2;
    let delay = options.initialDelayMs ?? 50;
    const backoffFactor = options.backoffFactor ?? 2;

    let attempt = 0;
    while (true) {
      attempt++;
      try {
        const result = await operation();

        if (this.isRetryable(result.status) && attempt <= maxRetries) {
          if (options.onRetry) {
            options.onRetry(attempt, result.status, delay);
          }
          await new Promise((resolve) => setTimeout(resolve, delay));
          delay *= backoffFactor;
          continue;
        }

        return result;
      } catch (err: any) {
        if (attempt <= maxRetries) {
          if (options.onRetry) {
            options.onRetry(attempt, err.message, delay);
          }
          await new Promise((resolve) => setTimeout(resolve, delay));
          delay *= backoffFactor;
          continue;
        }

        return {
          provider: "unknown",
          status: "provider_error",
          fieldsFound: [],
          cost: 0,
          latencyMs: 0,
          errorCode: "UNHANDLED_EXCEPTION",
          errorMessage: err.message,
        };
      }
    }
  }
}

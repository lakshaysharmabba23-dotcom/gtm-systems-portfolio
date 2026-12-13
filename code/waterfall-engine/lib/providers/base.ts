import {
  EnrichmentProvider,
  EnrichmentQuery,
  EnrichmentResult,
  EnrichmentField,
  ProviderStatus,
} from "../types";

export abstract class BaseEnrichmentProvider implements EnrichmentProvider {
  abstract readonly id: string;
  abstract readonly name: string;
  abstract readonly supportedFields: EnrichmentField[];
  abstract readonly costPerCall: number;
  readonly rateLimitPerMinute: number = 600;

  supportsField(field: EnrichmentField): boolean {
    return this.supportedFields.includes(field);
  }

  abstract enrich(query: EnrichmentQuery): Promise<EnrichmentResult>;

  protected createResult(
    status: ProviderStatus,
    fieldsFound: EnrichmentResult["fieldsFound"],
    cost: number,
    latencyMs: number,
    extra?: Partial<EnrichmentResult>
  ): EnrichmentResult {
    return {
      provider: this.id,
      status,
      fieldsFound,
      cost,
      latencyMs,
      ...extra,
    };
  }
}

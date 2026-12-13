# Provider System & Adapter Architecture

The provider system decouples external vendor APIs from business logic through the `EnrichmentProvider` interface and central `ProviderRegistry`.

---

## 1. Provider Interface

```typescript
export interface EnrichmentProvider {
  readonly id: string;
  readonly name: string;
  readonly supportedFields: EnrichmentField[];
  readonly costPerCall: number;
  readonly rateLimitPerMinute: number;
  supportsField(field: EnrichmentField): boolean;
  enrich(query: EnrichmentQuery): Promise<EnrichmentResult>;
}
```

Every provider returns a normalized `EnrichmentResult`:
```typescript
export interface EnrichmentResult {
  provider: string;
  status: ProviderStatus;
  fieldsFound: EnrichedAttributeResult[];
  cost: number;
  latencyMs: number;
  rawResponse?: Record<string, unknown>;
  errorCode?: string;
  errorMessage?: string;
}
```

---

## 2. Included Mock Providers

The system includes 3 deterministic mock providers designed to simulate real-world vendor specialization:

| Provider | ID | Cost | Latency | Primary Fields | Deterministic Characteristics |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **DataScout** | `mock_a` | $0.01 | ~40-80ms | `email`, `title`, `company_domain` | Cost-effective tier; pattern-based email syntax generator. |
| **FirmographicPulse** | `mock_b` | $0.02 | ~60-110ms | `phone`, `company`, `industry`, `employee_count` | Mid-tier firmographic specialist; direct-dial phone synthesis. |
| **ExecutiveGraph** | `mock_c` | $0.04 | ~70-130ms | `linkedin_url`, `email`, `phone`, `title` | Premium executive crawler; high-confidence LinkedIn handles. |

---

## 3. Real Provider Adapters

The engine includes pre-built live adapters ready for production activation:
- `ApolloProvider` (`lib/providers/real-adapters.ts`): Queries Apollo API `/v1/people/match`. Cost: $0.03.
- `LeadMagicProvider`: Live adapter interface for LeadMagic API. Cost: $0.025.
- `ProspeoProvider`: Live adapter interface for Prospeo API. Cost: $0.02.

### Adding a New Provider
1. Create a class extending `BaseEnrichmentProvider` in `lib/providers/`:
```typescript
import { BaseEnrichmentProvider } from "./base";
import { EnrichmentField, EnrichmentQuery, EnrichmentResult } from "../types";

export class CustomProvider extends BaseEnrichmentProvider {
  readonly id = "custom_vendor";
  readonly name = "Custom Vendor Inc";
  readonly supportedFields: EnrichmentField[] = ["email", "phone"];
  readonly costPerCall = 0.025;

  async enrich(query: EnrichmentQuery): Promise<EnrichmentResult> {
    const start = Date.now();
    // 1. Check API credentials
    // 2. Fetch external vendor
    // 3. Return this.createResult("success", fields, this.costPerCall, Date.now() - start);
  }
}
```
2. Register the provider in `lib/providers/registry.ts`:
```typescript
this.register(new CustomProvider());
```
3. Add the provider ID to your waterfall policies in `waterfall_policies`.

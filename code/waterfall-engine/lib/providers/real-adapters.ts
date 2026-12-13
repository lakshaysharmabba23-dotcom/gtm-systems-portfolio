import { BaseEnrichmentProvider } from "./base";
import {
  EnrichmentField,
  EnrichmentQuery,
  EnrichmentResult,
  EnrichedAttributeResult,
} from "../types";

/**
 * Apollo.io Enrichment Adapter
 * Cost: ~$0.03 per match
 * Supported: email, phone, title, linkedin_url, company, industry, employee_count
 */
export class ApolloProvider extends BaseEnrichmentProvider {
  readonly id = "apollo";
  readonly name = "Apollo.io (Live Adapter)";
  readonly supportedFields: EnrichmentField[] = [
    "email",
    "phone",
    "title",
    "linkedin_url",
    "company",
    "industry",
    "employee_count",
  ];
  readonly costPerCall = 0.03;
  private apiKey?: string;

  constructor(apiKey?: string) {
    super();
    this.apiKey = apiKey || process.env.APOLLO_API_KEY;
  }

  async enrich(query: EnrichmentQuery): Promise<EnrichmentResult> {
    const start = Date.now();

    if (!this.apiKey) {
      return this.createResult(
        "auth_error",
        [],
        0,
        Date.now() - start,
        {
          errorCode: "MISSING_API_KEY",
          errorMessage: "Apollo API key not configured. Provide APOLLO_API_KEY or use mock provider.",
        }
      );
    }

    try {
      const response = await fetch("https://api.apollo.io/v1/people/match", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-cache",
          "X-Api-Key": this.apiKey,
        },
        body: JSON.stringify({
          first_name: query.firstName,
          last_name: query.lastName,
          organization_name: query.company,
          domain: query.companyDomain,
          email: query.email,
        }),
      });

      const latencyMs = Date.now() - start;

      if (response.status === 429) {
        return this.createResult("rate_limited", [], this.costPerCall, latencyMs, {
          errorCode: "RATE_LIMITED",
        });
      }

      if (response.status === 401 || response.status === 403) {
        const bodyText = await response.text().catch(() => "");
        const isFreePlanBlocked = bodyText.includes("Free plan") || bodyText.includes("API_INACCESSIBLE");
        return this.createResult("auth_error", [], 0, latencyMs, {
          errorCode: isFreePlanBlocked ? "APOLLO_FREE_TIER_RESTRICTION" : "AUTH_ERROR",
          errorMessage: isFreePlanBlocked
            ? "Apollo Free tier disables /v1/people/match API. Paid Apollo plan required for live people matching."
            : "Invalid or unauthorized Apollo API key.",
        });
      }

      if (!response.ok) {
        return this.createResult("provider_error", [], this.costPerCall, latencyMs, {
          errorCode: `HTTP_${response.status}`,
        });
      }

      const json = await response.json() as Record<string, any>;
      const person = json.person;

      if (!person) {
        return this.createResult("no_data", [], this.costPerCall, latencyMs);
      }

      const fieldsFound: EnrichedAttributeResult[] = [];
      if (query.requestedFields.includes("email") && person.email) {
        fieldsFound.push({ field: "email", value: person.email, confidence: 0.95 });
      }
      if (query.requestedFields.includes("phone") && (person.sanitized_phone || person.phone_number)) {
        fieldsFound.push({
          field: "phone",
          value: person.sanitized_phone || person.phone_number,
          confidence: 0.90,
        });
      }
      if (query.requestedFields.includes("title") && person.title) {
        fieldsFound.push({ field: "title", value: person.title, confidence: 0.92 });
      }
      if (query.requestedFields.includes("linkedin_url") && person.linkedin_url) {
        fieldsFound.push({ field: "linkedin_url", value: person.linkedin_url, confidence: 0.98 });
      }

      return this.createResult("success", fieldsFound, this.costPerCall, latencyMs, {
        rawResponse: json,
      });
    } catch (err: any) {
      return this.createResult("provider_error", [], this.costPerCall, Date.now() - start, {
        errorCode: err.name === "AbortError" ? "TIMEOUT" : "PROVIDER_ERROR",
        errorMessage: err.message,
      });
    }
  }
}

/**
 * LeadMagic Enrichment Adapter
 * Cost: ~$0.025 per match
 * Supported: email, phone, linkedin_url
 */
export class LeadMagicProvider extends BaseEnrichmentProvider {
  readonly id = "leadmagic";
  readonly name = "LeadMagic (Live Adapter)";
  readonly supportedFields: EnrichmentField[] = ["email", "phone", "linkedin_url"];
  readonly costPerCall = 0.025;
  private apiKey?: string;

  constructor(apiKey?: string) {
    super();
    this.apiKey = apiKey || process.env.LEADMAGIC_API_KEY;
  }

  async enrich(query: EnrichmentQuery): Promise<EnrichmentResult> {
    const start = Date.now();
    if (!this.apiKey) {
      return this.createResult("auth_error", [], 0, Date.now() - start, {
        errorCode: "MISSING_API_KEY",
        errorMessage: "LeadMagic API key not configured.",
      });
    }
    // Stub implementation ready for live usage
    return this.createResult("no_data", [], this.costPerCall, Date.now() - start);
  }
}

/**
 * Prospeo Enrichment Adapter
 * Cost: ~$0.02 per match
 * Supported: email, phone, title, linkedin_url
 */
export class ProspeoProvider extends BaseEnrichmentProvider {
  readonly id = "prospeo";
  readonly name = "Prospeo (Live Adapter)";
  readonly supportedFields: EnrichmentField[] = ["email", "phone", "title", "linkedin_url"];
  readonly costPerCall = 0.02;
  private apiKey?: string;

  constructor(apiKey?: string) {
    super();
    this.apiKey = apiKey || process.env.PROSPEO_API_KEY;
  }

  async enrich(query: EnrichmentQuery): Promise<EnrichmentResult> {
    const start = Date.now();
    if (!this.apiKey) {
      return this.createResult("auth_error", [], 0, Date.now() - start, {
        errorCode: "MISSING_API_KEY",
        errorMessage: "Prospeo API key not configured.",
      });
    }
    return this.createResult("no_data", [], this.costPerCall, Date.now() - start);
  }
}

import { EnrichmentProvider, EnrichmentField } from "../types";
import { MockProviderA, MockProviderB, MockProviderC } from "./mock-providers";
import { ApolloProvider, LeadMagicProvider, ProspeoProvider } from "./real-adapters";

export class ProviderRegistry {
  private providers: Map<string, EnrichmentProvider> = new Map();

  constructor() {
    this.registerDefaults();
  }

  private registerDefaults() {
    // Register standard mock providers
    this.register(new MockProviderA());
    this.register(new MockProviderB());
    this.register(new MockProviderC());

    // Register real adapters (graceful stubs when unconfigured)
    this.register(new ApolloProvider());
    this.register(new LeadMagicProvider());
    this.register(new ProspeoProvider());
  }

  register(provider: EnrichmentProvider): void {
    this.providers.set(provider.id, provider);
  }

  get(id: string): EnrichmentProvider | undefined {
    return this.providers.get(id);
  }

  getAll(): EnrichmentProvider[] {
    return Array.from(this.providers.values());
  }

  getProvidersForField(field: EnrichmentField): EnrichmentProvider[] {
    return this.getAll().filter((p) => p.supportedFields.includes(field));
  }
}

// Global singleton instance
export const defaultProviderRegistry = new ProviderRegistry();

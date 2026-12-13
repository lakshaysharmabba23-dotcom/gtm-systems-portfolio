import {
  Company,
  Contact,
  ContactAttribute,
  WaterfallPolicy,
  EnrichmentRun,
  EnrichmentRunItem,
  ProviderRequest,
  VerificationResult,
  EnrichmentField,
} from "../types";

export interface DashboardMetrics {
  totalContacts: number;
  successfullyEnriched: number;
  partialEnriched: number;
  failedContacts: number;
  cacheHits: number;
  providerCalls: number;
  apiCallsAvoided: number;
  totalCost: number;
  costAvoided: number;
  averageCostPerContact: number;
  providerStats: Array<{
    provider: string;
    totalRequests: number;
    successRate: number;
    avgLatencyMs: number;
    totalCost: number;
    fieldsFoundCount: number;
  }>;
}

export interface IEnrichmentRepository {
  // Companies
  getCompanyByDomain(domain: string): Promise<Company | null>;
  saveCompany(company: Omit<Company, "id" | "created_at" | "updated_at">): Promise<Company>;

  // Contacts
  getContactById(id: string): Promise<Contact | null>;
  getContacts(limit?: number, offset?: number): Promise<{ contacts: Contact[]; total: number }>;
  saveContact(contact: Partial<Contact>): Promise<Contact>;
  saveContactsBatch(contacts: Array<Partial<Contact>>): Promise<Contact[]>;

  // Contact Attributes (Cache & Provenance)
  getContactAttributes(contactId: string): Promise<ContactAttribute[]>;
  getCachedAttributes(contactId: string, fields: EnrichmentField[], asOfDate?: Date): Promise<ContactAttribute[]>;
  saveContactAttributes(attributes: Array<Omit<ContactAttribute, "id" | "created_at" | "updated_at">>): Promise<ContactAttribute[]>;

  // Waterfall Policies
  getWaterfallPolicies(): Promise<WaterfallPolicy[]>;
  getWaterfallPolicyById(id: string): Promise<WaterfallPolicy | null>;
  getDefaultWaterfallPolicy(): Promise<WaterfallPolicy>;
  saveWaterfallPolicy(policy: Omit<WaterfallPolicy, "id" | "created_at" | "updated_at">): Promise<WaterfallPolicy>;

  // Enrichment Runs
  getEnrichmentRuns(limit?: number): Promise<EnrichmentRun[]>;
  getEnrichmentRunById(id: string): Promise<EnrichmentRun | null>;
  createEnrichmentRun(run: Omit<EnrichmentRun, "id" | "created_at" | "updated_at">): Promise<EnrichmentRun>;
  updateEnrichmentRun(id: string, updates: Partial<EnrichmentRun>): Promise<EnrichmentRun>;

  // Run Items
  getEnrichmentRunItems(runId: string): Promise<EnrichmentRunItem[]>;
  saveEnrichmentRunItem(item: Omit<EnrichmentRunItem, "id" | "created_at" | "updated_at">): Promise<EnrichmentRunItem>;
  updateEnrichmentRunItem(id: string, updates: Partial<EnrichmentRunItem>): Promise<EnrichmentRunItem>;

  // Provider Requests (Audit & Observability)
  logProviderRequest(req: Omit<ProviderRequest, "id" | "created_at">): Promise<ProviderRequest>;
  getProviderRequests(filter?: { runId?: string; contactId?: string }): Promise<ProviderRequest[]>;

  // Verification Results
  saveVerificationResult(result: Omit<VerificationResult, "id" | "verified_at">): Promise<VerificationResult>;
  getVerificationResults(contactId: string): Promise<VerificationResult[]>;

  // Dashboard Aggregates
  getDashboardMetrics(): Promise<DashboardMetrics>;

  // Reset/Clear (Useful for tests)
  clear(): Promise<void>;
}

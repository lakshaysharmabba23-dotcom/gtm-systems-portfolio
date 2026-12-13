import fs from "fs";
import path from "path";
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
import { IEnrichmentRepository, DashboardMetrics } from "./types";

const STATE_FILE = path.join(process.cwd(), "data", "local-state.json");
const IS_TEST = process.env.NODE_ENV === "test" || process.env.VITEST === "true";

export class MemoryEnrichmentRepository implements IEnrichmentRepository {
  private companies: Map<string, Company> = new Map();
  private contacts: Map<string, Contact> = new Map();
  private contactAttributes: Map<string, ContactAttribute[]> = new Map();
  private waterfallPolicies: Map<string, WaterfallPolicy> = new Map();
  private enrichmentRuns: Map<string, EnrichmentRun> = new Map();
  private runItems: Map<string, EnrichmentRunItem> = new Map();
  private providerRequests: ProviderRequest[] = [];
  private verificationResults: VerificationResult[] = [];

  constructor() {
    this.seedDefaultPolicy();
    if (!IS_TEST) {
      this.loadFromFile();
    }
  }

  private loadFromFile() {
    if (IS_TEST) return;
    try {
      if (fs.existsSync(STATE_FILE)) {
        const raw = fs.readFileSync(STATE_FILE, "utf-8");
        const data = JSON.parse(raw);
        if (data.companies) this.companies = new Map(data.companies);
        if (data.contacts) this.contacts = new Map(data.contacts);
        if (data.contactAttributes) this.contactAttributes = new Map(data.contactAttributes);
        if (data.waterfallPolicies) this.waterfallPolicies = new Map(data.waterfallPolicies);
        if (data.enrichmentRuns) this.enrichmentRuns = new Map(data.enrichmentRuns);
        if (data.runItems) this.runItems = new Map(data.runItems);
        if (data.providerRequests) this.providerRequests = data.providerRequests;
        if (data.verificationResults) this.verificationResults = data.verificationResults;
      }
    } catch {
      // Ignore initial read error
    }
  }

  private saveToFile() {
    if (IS_TEST) return;
    try {
      const data = {
        companies: Array.from(this.companies.entries()),
        contacts: Array.from(this.contacts.entries()),
        contactAttributes: Array.from(this.contactAttributes.entries()),
        waterfallPolicies: Array.from(this.waterfallPolicies.entries()),
        enrichmentRuns: Array.from(this.enrichmentRuns.entries()),
        runItems: Array.from(this.runItems.entries()),
        providerRequests: this.providerRequests,
        verificationResults: this.verificationResults,
      };
      fs.writeFileSync(STATE_FILE, JSON.stringify(data, null, 2), "utf-8");
    } catch {
      // Ignore background write error
    }
  }

  private seedDefaultPolicy() {
    const defaultPolicy: WaterfallPolicy = {
      id: "policy-default",
      name: "Standard GTM Waterfall",
      description: "Optimized waterfall prioritizing cost-effective discovery before premium providers",
      rules: {
        email: ["mock_a", "mock_b", "mock_c"],
        phone: ["mock_b", "mock_c"],
        title: ["mock_a", "mock_b"],
        linkedin_url: ["mock_a", "mock_c"],
        company: ["mock_b", "mock_a"],
        company_domain: ["mock_a", "mock_b"],
        industry: ["mock_b", "mock_c"],
        employee_count: ["mock_b", "mock_c"],
      },
      is_default: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    this.waterfallPolicies.set(defaultPolicy.id, defaultPolicy);
  }

  async clear(): Promise<void> {
    this.companies.clear();
    this.contacts.clear();
    this.contactAttributes.clear();
    this.waterfallPolicies.clear();
    this.enrichmentRuns.clear();
    this.runItems.clear();
    this.providerRequests = [];
    this.verificationResults = [];
    this.seedDefaultPolicy();
    this.saveToFile();
  }

  // Companies
  async getCompanyByDomain(domain: string): Promise<Company | null> {
    this.loadFromFile();
    for (const company of this.companies.values()) {
      if (company.domain.toLowerCase() === domain.toLowerCase()) {
        return company;
      }
    }
    return null;
  }

  async saveCompany(companyData: Omit<Company, "id" | "created_at" | "updated_at">): Promise<Company> {
    const existing = await this.getCompanyByDomain(companyData.domain);
    const now = new Date().toISOString();
    if (existing) {
      const updated: Company = {
        ...existing,
        ...companyData,
        updated_at: now,
      };
      this.companies.set(existing.id, updated);
      this.saveToFile();
      return updated;
    }
    const newCompany: Company = {
      ...companyData,
      id: `comp-${Math.random().toString(36).substring(2, 11)}`,
      created_at: now,
      updated_at: now,
    };
    this.companies.set(newCompany.id, newCompany);
    this.saveToFile();
    return newCompany;
  }

  // Contacts
  async getContactById(id: string): Promise<Contact | null> {
    this.loadFromFile();
    return this.contacts.get(id) || null;
  }

  async getContacts(limit = 100, offset = 0): Promise<{ contacts: Contact[]; total: number }> {
    this.loadFromFile();
    const all = Array.from(this.contacts.values());
    const paginated = all.slice(offset, offset + limit);
    return { contacts: paginated, total: all.length };
  }

  async saveContact(contactData: Partial<Contact>): Promise<Contact> {
    const now = new Date().toISOString();
    if (contactData.id && this.contacts.has(contactData.id)) {
      const existing = this.contacts.get(contactData.id)!;
      const updated: Contact = {
        ...existing,
        ...contactData,
        updated_at: now,
      };
      this.contacts.set(existing.id, updated);
      this.saveToFile();
      return updated;
    }

    // Deduplication: Match existing contact by email or (name + domain/company)
    if (!contactData.id) {
      for (const existing of this.contacts.values()) {
        const emailMatch =
          contactData.email &&
          existing.email &&
          contactData.email.toLowerCase() === existing.email.toLowerCase();

        const nameMatch =
          contactData.first_name &&
          contactData.last_name &&
          existing.first_name &&
          existing.last_name &&
          contactData.first_name.toLowerCase() === existing.first_name.toLowerCase() &&
          contactData.last_name.toLowerCase() === existing.last_name.toLowerCase();

        const domainOrCompMatch =
          nameMatch &&
          ((contactData.company_domain && existing.company_domain && contactData.company_domain.toLowerCase() === existing.company_domain.toLowerCase()) ||
           (contactData.company && existing.company && contactData.company.toLowerCase() === existing.company.toLowerCase()) ||
           (!contactData.company && !contactData.company_domain));

        if (emailMatch || domainOrCompMatch) {
          const updated: Contact = {
            ...existing,
            ...contactData,
            id: existing.id,
            updated_at: now,
          };
          this.contacts.set(existing.id, updated);
          this.saveToFile();
          return updated;
        }
      }
    }

    const newContact: Contact = {
      id: contactData.id || `cont-${Math.random().toString(36).substring(2, 11)}`,
      company_id: contactData.company_id ?? null,
      first_name: contactData.first_name ?? null,
      last_name: contactData.last_name ?? null,
      company: contactData.company ?? null,
      company_domain: contactData.company_domain ?? null,
      email: contactData.email ?? null,
      phone: contactData.phone ?? null,
      title: contactData.title ?? null,
      linkedin_url: contactData.linkedin_url ?? null,
      created_at: now,
      updated_at: now,
    };
    this.contacts.set(newContact.id, newContact);
    this.saveToFile();
    return newContact;
  }

  async saveContactsBatch(contactsData: Array<Partial<Contact>>): Promise<Contact[]> {
    const results: Contact[] = [];
    for (const c of contactsData) {
      results.push(await this.saveContact(c));
    }
    this.saveToFile();
    return results;
  }

  // Contact Attributes
  async getContactAttributes(contactId: string): Promise<ContactAttribute[]> {
    this.loadFromFile();
    return this.contactAttributes.get(contactId) || [];
  }

  async getCachedAttributes(
    contactId: string,
    fields: EnrichmentField[],
    asOfDate = new Date()
  ): Promise<ContactAttribute[]> {
    this.loadFromFile();
    const all = this.contactAttributes.get(contactId) || [];
    const fieldsSet = new Set<string>(fields);

    return all.filter((attr) => {
      if (!fieldsSet.has(attr.field)) return false;
      if (attr.expires_at) {
        const expiry = new Date(attr.expires_at);
        if (expiry <= asOfDate) return false;
      }
      return true;
    });
  }

  async saveContactAttributes(
    attributes: Array<Omit<ContactAttribute, "id" | "created_at" | "updated_at">>
  ): Promise<ContactAttribute[]> {
    const now = new Date().toISOString();
    const saved: ContactAttribute[] = [];

    for (const attr of attributes) {
      // Keyed by field alone: a contact has exactly one *current* value per
      // field. Matching on (field, source) let a field whose winning
      // provider changed across runs (e.g. a fresher cache refresh, or a
      // higher-confidence candidate winning the merge) pile up as a second
      // row instead of replacing the stale one — so the same field could
      // show two different values/confidences on the contact at once.
      const currentList = this.contactAttributes.get(attr.contact_id) || [];
      const existingIndex = currentList.findIndex((a) => a.field === attr.field);

      let record: ContactAttribute;
      if (existingIndex >= 0) {
        record = {
          ...currentList[existingIndex],
          ...attr,
          updated_at: now,
        };
        currentList[existingIndex] = record;
      } else {
        record = {
          ...attr,
          id: `attr-${Math.random().toString(36).substring(2, 11)}`,
          created_at: now,
          updated_at: now,
        };
        currentList.push(record);
      }
      this.contactAttributes.set(attr.contact_id, currentList);
      saved.push(record);
    }

    this.saveToFile();
    return saved;
  }

  // Policies
  async getWaterfallPolicies(): Promise<WaterfallPolicy[]> {
    this.loadFromFile();
    return Array.from(this.waterfallPolicies.values());
  }

  async getWaterfallPolicyById(id: string): Promise<WaterfallPolicy | null> {
    this.loadFromFile();
    return this.waterfallPolicies.get(id) || null;
  }

  async getDefaultWaterfallPolicy(): Promise<WaterfallPolicy> {
    this.loadFromFile();
    for (const p of this.waterfallPolicies.values()) {
      if (p.is_default) return p;
    }
    return Array.from(this.waterfallPolicies.values())[0];
  }

  async saveWaterfallPolicy(
    policyData: Omit<WaterfallPolicy, "id" | "created_at" | "updated_at">
  ): Promise<WaterfallPolicy> {
    const now = new Date().toISOString();
    const newPolicy: WaterfallPolicy = {
      ...policyData,
      id: `policy-${Math.random().toString(36).substring(2, 11)}`,
      created_at: now,
      updated_at: now,
    };
    if (newPolicy.is_default) {
      for (const p of this.waterfallPolicies.values()) {
        p.is_default = false;
      }
    }
    this.waterfallPolicies.set(newPolicy.id, newPolicy);
    this.saveToFile();
    return newPolicy;
  }

  // Runs
  async getEnrichmentRuns(limit = 20): Promise<EnrichmentRun[]> {
    this.loadFromFile();
    const runs = Array.from(this.enrichmentRuns.values()).sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
    return runs.slice(0, limit);
  }

  async getEnrichmentRunById(id: string): Promise<EnrichmentRun | null> {
    this.loadFromFile();
    return this.enrichmentRuns.get(id) || null;
  }

  async createEnrichmentRun(
    runData: Omit<EnrichmentRun, "id" | "created_at" | "updated_at">
  ): Promise<EnrichmentRun> {
    const now = new Date().toISOString();
    const run: EnrichmentRun = {
      ...runData,
      id: `run-${Math.random().toString(36).substring(2, 11)}`,
      created_at: now,
      updated_at: now,
    };
    this.enrichmentRuns.set(run.id, run);
    this.saveToFile();
    return run;
  }

  async updateEnrichmentRun(id: string, updates: Partial<EnrichmentRun>): Promise<EnrichmentRun> {
    this.loadFromFile();
    const existing = this.enrichmentRuns.get(id);
    if (!existing) throw new Error(`Run ${id} not found`);
    const updated: EnrichmentRun = {
      ...existing,
      ...updates,
      updated_at: new Date().toISOString(),
    };
    this.enrichmentRuns.set(id, updated);
    this.saveToFile();
    return updated;
  }

  // Run Items
  async getEnrichmentRunItems(runId: string): Promise<EnrichmentRunItem[]> {
    this.loadFromFile();
    return Array.from(this.runItems.values()).filter((item) => item.run_id === runId);
  }

  async saveEnrichmentRunItem(
    itemData: Omit<EnrichmentRunItem, "id" | "created_at" | "updated_at">
  ): Promise<EnrichmentRunItem> {
    const now = new Date().toISOString();
    const item: EnrichmentRunItem = {
      ...itemData,
      id: `item-${Math.random().toString(36).substring(2, 11)}`,
      created_at: now,
      updated_at: now,
    };
    this.runItems.set(item.id, item);
    this.saveToFile();
    return item;
  }

  async updateEnrichmentRunItem(
    id: string,
    updates: Partial<EnrichmentRunItem>
  ): Promise<EnrichmentRunItem> {
    this.loadFromFile();
    const existing = this.runItems.get(id);
    if (!existing) throw new Error(`RunItem ${id} not found`);
    const updated: EnrichmentRunItem = {
      ...existing,
      ...updates,
      updated_at: new Date().toISOString(),
    };
    this.runItems.set(id, updated);
    this.saveToFile();
    return updated;
  }

  // Provider Requests
  async logProviderRequest(
    reqData: Omit<ProviderRequest, "id" | "created_at">
  ): Promise<ProviderRequest> {
    const req: ProviderRequest = {
      ...reqData,
      id: `req-${Math.random().toString(36).substring(2, 11)}`,
      created_at: new Date().toISOString(),
    };
    this.providerRequests.push(req);
    this.saveToFile();
    return req;
  }

  async getProviderRequests(filter?: {
    runId?: string;
    contactId?: string;
  }): Promise<ProviderRequest[]> {
    this.loadFromFile();
    return this.providerRequests.filter((r) => {
      if (filter?.runId && r.run_id !== filter.runId) return false;
      if (filter?.contactId && r.contact_id !== filter.contactId) return false;
      return true;
    });
  }

  // Verification
  async saveVerificationResult(
    resultData: Omit<VerificationResult, "id" | "verified_at">
  ): Promise<VerificationResult> {
    const res: VerificationResult = {
      ...resultData,
      id: `ver-${Math.random().toString(36).substring(2, 11)}`,
      verified_at: new Date().toISOString(),
    };
    this.verificationResults.push(res);
    this.saveToFile();
    return res;
  }

  async getVerificationResults(contactId: string): Promise<VerificationResult[]> {
    this.loadFromFile();
    return this.verificationResults.filter((v) => v.contact_id === contactId);
  }

  // Dashboard Aggregates
  async getDashboardMetrics(): Promise<DashboardMetrics> {
    this.loadFromFile();
    let totalContacts = this.contacts.size;
    let successfullyEnriched = 0;
    let partialEnriched = 0;
    let failedContacts = 0;
    let cacheHits = 0;
    let totalCost = 0;

    for (const item of this.runItems.values()) {
      if (item.status === "success") successfullyEnriched++;
      else if (item.status === "partial") partialEnriched++;
      else if (item.status === "failed") failedContacts++;

      if (item.cache_hit) cacheHits++;
      totalCost += Number(item.total_cost || 0);
    }

    const providerCalls = this.providerRequests.length;
    let apiCallsAvoided = 0;
    let costAvoided = 0;
    for (const run of this.enrichmentRuns.values()) {
      apiCallsAvoided += run.api_calls_avoided || 0;
      costAvoided += Number(run.cost_avoided || 0);
    }

    const avgCostPerContact =
      totalContacts > 0 ? Number((totalCost / totalContacts).toFixed(4)) : 0;

    const providerMap = new Map<
      string,
      { requests: number; success: number; latencyTotal: number; costTotal: number; fieldsCount: number }
    >();

    for (const req of this.providerRequests) {
      const entry = providerMap.get(req.provider) || {
        requests: 0,
        success: 0,
        latencyTotal: 0,
        costTotal: 0,
        fieldsCount: 0,
      };
      entry.requests += 1;
      if (req.status === "success") entry.success += 1;
      entry.latencyTotal += req.latency_ms;
      entry.costTotal += Number(req.cost);
      entry.fieldsCount += req.fields_returned.length;
      providerMap.set(req.provider, entry);
    }

    const providerStats = Array.from(providerMap.entries()).map(([provider, data]) => ({
      provider,
      totalRequests: data.requests,
      successRate: data.requests > 0 ? Number((data.success / data.requests).toFixed(2)) : 0,
      avgLatencyMs: data.requests > 0 ? Math.round(data.latencyTotal / data.requests) : 0,
      totalCost: Number(data.costTotal.toFixed(4)),
      fieldsFoundCount: data.fieldsCount,
    }));

    return {
      totalContacts,
      successfullyEnriched,
      partialEnriched,
      failedContacts,
      cacheHits,
      providerCalls,
      apiCallsAvoided,
      totalCost: Number(totalCost.toFixed(4)),
      costAvoided: Number(costAvoided.toFixed(4)),
      averageCostPerContact: avgCostPerContact,
      providerStats,
    };
  }
}

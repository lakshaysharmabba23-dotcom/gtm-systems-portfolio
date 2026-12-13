import { createClient, SupabaseClient } from "@supabase/supabase-js";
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

export class SupabaseEnrichmentRepository implements IEnrichmentRepository {
  private client: SupabaseClient;

  constructor(supabaseUrl: string, supabaseServiceKey: string) {
    this.client = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { persistSession: false },
    });
  }

  async clear(): Promise<void> {
    await this.client.from("provider_requests").delete().neq("id", "00000000-0000-0000-0000-000000000000");
    await this.client.from("verification_results").delete().neq("id", "00000000-0000-0000-0000-000000000000");
    await this.client.from("contact_attributes").delete().neq("id", "00000000-0000-0000-0000-000000000000");
    await this.client.from("enrichment_run_items").delete().neq("id", "00000000-0000-0000-0000-000000000000");
    await this.client.from("enrichment_runs").delete().neq("id", "00000000-0000-0000-0000-000000000000");
    await this.client.from("contacts").delete().neq("id", "00000000-0000-0000-0000-000000000000");
    await this.client.from("companies").delete().neq("id", "00000000-0000-0000-0000-000000000000");
  }

  // Companies
  async getCompanyByDomain(domain: string): Promise<Company | null> {
    const { data } = await this.client
      .from("companies")
      .select("*")
      .ilike("domain", domain)
      .maybeSingle();
    return data;
  }

  async saveCompany(companyData: Omit<Company, "id" | "created_at" | "updated_at">): Promise<Company> {
    const existing = await this.getCompanyByDomain(companyData.domain);
    if (existing) {
      const { data, error } = await this.client
        .from("companies")
        .update({ ...companyData, updated_at: new Date().toISOString() })
        .eq("id", existing.id)
        .select()
        .single();
      if (error) throw error;
      return data;
    }
    const { data, error } = await this.client
      .from("companies")
      .insert(companyData)
      .select()
      .single();
    if (error) throw error;
    return data;
  }

  // Contacts
  async getContactById(id: string): Promise<Contact | null> {
    const { data } = await this.client.from("contacts").select("*").eq("id", id).maybeSingle();
    return data;
  }

  async getContacts(limit = 100, offset = 0): Promise<{ contacts: Contact[]; total: number }> {
    const { data, count, error } = await this.client
      .from("contacts")
      .select("*", { count: "exact" })
      .order("created_at", { ascending: false })
      .range(offset, offset + limit - 1);
    if (error) throw error;
    return { contacts: data || [], total: count || 0 };
  }

  async saveContact(contactData: Partial<Contact>): Promise<Contact> {
    if (contactData.id) {
      const { data, error } = await this.client
        .from("contacts")
        .update({ ...contactData, updated_at: new Date().toISOString() })
        .eq("id", contactData.id)
        .select()
        .single();
      if (error) throw error;
      return data;
    }
    const { data, error } = await this.client
      .from("contacts")
      .insert(contactData)
      .select()
      .single();
    if (error) throw error;
    return data;
  }

  async saveContactsBatch(contactsData: Array<Partial<Contact>>): Promise<Contact[]> {
    const { data, error } = await this.client.from("contacts").insert(contactsData).select();
    if (error) throw error;
    return data || [];
  }

  // Contact Attributes (Cache & Provenance)
  async getContactAttributes(contactId: string): Promise<ContactAttribute[]> {
    const { data } = await this.client
      .from("contact_attributes")
      .select("*")
      .eq("contact_id", contactId);
    return data || [];
  }

  async getCachedAttributes(
    contactId: string,
    fields: EnrichmentField[],
    asOfDate = new Date()
  ): Promise<ContactAttribute[]> {
    const query = this.client
      .from("contact_attributes")
      .select("*")
      .eq("contact_id", contactId)
      .in("field", fields);

    const { data, error } = await query;
    if (error) throw error;

    return (data || []).filter((attr) => {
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
    // One current row per (contact, field) — not per (contact, field, source).
    // Otherwise a field whose winning provider changes between runs leaves
    // the old source's row behind instead of replacing it.
    const { data, error } = await this.client
      .from("contact_attributes")
      .upsert(attributes, { onConflict: "contact_id,field" })
      .select();
    if (error) throw error;
    return data || [];
  }

  // Policies
  async getWaterfallPolicies(): Promise<WaterfallPolicy[]> {
    const { data } = await this.client.from("waterfall_policies").select("*");
    return data || [];
  }

  async getWaterfallPolicyById(id: string): Promise<WaterfallPolicy | null> {
    const { data } = await this.client.from("waterfall_policies").select("*").eq("id", id).maybeSingle();
    return data;
  }

  async getDefaultWaterfallPolicy(): Promise<WaterfallPolicy> {
    const { data } = await this.client
      .from("waterfall_policies")
      .select("*")
      .eq("is_default", true)
      .maybeSingle();
    if (data) return data;
    const { data: first } = await this.client.from("waterfall_policies").select("*").limit(1).single();
    return first;
  }

  async saveWaterfallPolicy(
    policyData: Omit<WaterfallPolicy, "id" | "created_at" | "updated_at">
  ): Promise<WaterfallPolicy> {
    if (policyData.is_default) {
      await this.client.from("waterfall_policies").update({ is_default: false }).neq("id", "00000000-0000-0000-0000-000000000000");
    }
    const { data, error } = await this.client.from("waterfall_policies").insert(policyData).select().single();
    if (error) throw error;
    return data;
  }

  // Runs
  async getEnrichmentRuns(limit = 20): Promise<EnrichmentRun[]> {
    const { data } = await this.client
      .from("enrichment_runs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(limit);
    return data || [];
  }

  async getEnrichmentRunById(id: string): Promise<EnrichmentRun | null> {
    const { data } = await this.client.from("enrichment_runs").select("*").eq("id", id).maybeSingle();
    return data;
  }

  async createEnrichmentRun(
    runData: Omit<EnrichmentRun, "id" | "created_at" | "updated_at">
  ): Promise<EnrichmentRun> {
    const { data, error } = await this.client.from("enrichment_runs").insert(runData).select().single();
    if (error) throw error;
    return data;
  }

  async updateEnrichmentRun(id: string, updates: Partial<EnrichmentRun>): Promise<EnrichmentRun> {
    const { data, error } = await this.client
      .from("enrichment_runs")
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq("id", id)
      .select()
      .single();
    if (error) throw error;
    return data;
  }

  // Run Items
  async getEnrichmentRunItems(runId: string): Promise<EnrichmentRunItem[]> {
    const { data } = await this.client
      .from("enrichment_run_items")
      .select("*")
      .eq("run_id", runId);
    return data || [];
  }

  async saveEnrichmentRunItem(
    itemData: Omit<EnrichmentRunItem, "id" | "created_at" | "updated_at">
  ): Promise<EnrichmentRunItem> {
    const { data, error } = await this.client
      .from("enrichment_run_items")
      .insert(itemData)
      .select()
      .single();
    if (error) throw error;
    return data;
  }

  async updateEnrichmentRunItem(
    id: string,
    updates: Partial<EnrichmentRunItem>
  ): Promise<EnrichmentRunItem> {
    const { data, error } = await this.client
      .from("enrichment_run_items")
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq("id", id)
      .select()
      .single();
    if (error) throw error;
    return data;
  }

  // Provider Requests
  async logProviderRequest(
    reqData: Omit<ProviderRequest, "id" | "created_at">
  ): Promise<ProviderRequest> {
    const { data, error } = await this.client.from("provider_requests").insert(reqData).select().single();
    if (error) throw error;
    return data;
  }

  async getProviderRequests(filter?: {
    runId?: string;
    contactId?: string;
  }): Promise<ProviderRequest[]> {
    let query = this.client.from("provider_requests").select("*").order("created_at", { ascending: false });
    if (filter?.runId) query = query.eq("run_id", filter.runId);
    if (filter?.contactId) query = query.eq("contact_id", filter.contactId);
    const { data } = await query;
    return data || [];
  }

  // Verification
  async saveVerificationResult(
    resultData: Omit<VerificationResult, "id" | "verified_at">
  ): Promise<VerificationResult> {
    const { data, error } = await this.client
      .from("verification_results")
      .insert(resultData)
      .select()
      .single();
    if (error) throw error;
    return data;
  }

  async getVerificationResults(contactId: string): Promise<VerificationResult[]> {
    const { data } = await this.client
      .from("verification_results")
      .select("*")
      .eq("contact_id", contactId)
      .order("verified_at", { ascending: false });
    return data || [];
  }

  // Dashboard Aggregates
  async getDashboardMetrics(): Promise<DashboardMetrics> {
    const { count: totalContacts } = await this.client
      .from("contacts")
      .select("*", { count: "exact", head: true });

    const { data: runs } = await this.client.from("enrichment_runs").select("*");
    const { data: runItems } = await this.client.from("enrichment_run_items").select("*");
    const { data: requests } = await this.client.from("provider_requests").select("*");

    let successfullyEnriched = 0;
    let partialEnriched = 0;
    let failedContacts = 0;
    let cacheHits = 0;
    let totalCost = 0;

    for (const item of runItems || []) {
      if (item.status === "success") successfullyEnriched++;
      else if (item.status === "partial") partialEnriched++;
      else if (item.status === "failed") failedContacts++;

      if (item.cache_hit) cacheHits++;
      totalCost += Number(item.total_cost || 0);
    }

    let apiCallsAvoided = 0;
    let costAvoided = 0;
    for (const run of runs || []) {
      apiCallsAvoided += run.api_calls_avoided || 0;
      costAvoided += Number(run.cost_avoided || 0);
    }

    const providerMap = new Map<
      string,
      { requests: number; success: number; latencyTotal: number; costTotal: number; fieldsCount: number }
    >();

    for (const req of requests || []) {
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
      entry.fieldsCount += req.fields_returned?.length || 0;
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

    const total = totalContacts || 0;
    const avgCostPerContact = total > 0 ? Number((totalCost / total).toFixed(4)) : 0;

    return {
      totalContacts: total,
      successfullyEnriched,
      partialEnriched,
      failedContacts,
      cacheHits,
      providerCalls: requests?.length || 0,
      apiCallsAvoided,
      totalCost: Number(totalCost.toFixed(4)),
      costAvoided: Number(costAvoided.toFixed(4)),
      averageCostPerContact: avgCostPerContact,
      providerStats,
    };
  }
}

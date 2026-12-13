import {
  Contact,
  EnrichmentRun,
  EnrichmentField,
  WaterfallPolicy,
  RunItemStatus,
  ContactInput,
} from "../types";
import { IEnrichmentRepository } from "../db/types";
import { WaterfallEngine, WaterfallExecutionResult } from "./waterfall";

export interface BatchRunConfig {
  name: string;
  policyId?: string;
  requiredFields: EnrichmentField[];
  contacts: (ContactInput & { id?: string })[];
  maxBudget?: number;
  maxCostPerContact?: number;
  batchSize?: number;
  concurrency?: number;
  onProgress?: (progress: {
    processed: number;
    total: number;
    currentCost: number;
  }) => void;
}

export class BatchEnrichmentRunner {
  constructor(
    private repository: IEnrichmentRepository,
    private engine: WaterfallEngine
  ) {}

  /**
   * 1. startEnrichmentRun
   * Initializes run record and prepares batch items
   */
  async startEnrichmentRun(config: BatchRunConfig): Promise<{
    run: EnrichmentRun;
    policy: WaterfallPolicy;
    savedContacts: Contact[];
  }> {
    let policy: WaterfallPolicy | null = null;
    if (config.policyId) {
      policy = await this.repository.getWaterfallPolicyById(config.policyId);
    }
    if (!policy) {
      policy = await this.repository.getDefaultWaterfallPolicy();
    }

    const savedContacts = await this.repository.saveContactsBatch(
      config.contacts.map((c) => ({
        id: c.id,
        first_name: c.first_name,
        last_name: c.last_name,
        company: c.company,
        company_domain: c.company_domain,
        email: c.email,
        phone: c.phone,
        title: c.title,
        linkedin_url: c.linkedin_url,
      }))
    );

    const run = await this.repository.createEnrichmentRun({
      name: config.name,
      status: "processing",
      waterfall_policy_id: policy.id,
      total_contacts: savedContacts.length,
      processed_contacts: 0,
      successful_contacts: 0,
      partial_contacts: 0,
      failed_contacts: 0,
      cache_hits: 0,
      provider_calls: 0,
      api_calls_avoided: 0,
      total_cost: 0,
      cost_avoided: 0,
      max_budget: config.maxBudget ?? null,
      max_cost_per_contact: config.maxCostPerContact ?? null,
      started_at: new Date().toISOString(),
      completed_at: null,
    });

    return { run, policy, savedContacts };
  }

  /**
   * 2. enrichContact
   * Executes waterfall enrichment for a single contact record
   */
  async enrichContact(
    contact: Contact,
    requiredFields: EnrichmentField[],
    policy: WaterfallPolicy,
    options: {
      runId: string;
      maxCostPerContact?: number;
      currentRunCost: number;
      maxRunBudget?: number;
    }
  ): Promise<WaterfallExecutionResult> {
    return this.engine.processContact(contact, requiredFields, policy, options);
  }

  /**
   * 3. processEnrichmentBatch
   * Processes a slice of contacts with controlled concurrency
   */
  async processEnrichmentBatch(
    runId: string,
    contacts: Contact[],
    requiredFields: EnrichmentField[],
    policy: WaterfallPolicy,
    budgetConfig: {
      maxCostPerContact?: number;
      maxRunBudget?: number;
      getCurrentCost: () => number;
      addCost: (cost: number) => void;
    },
    concurrency = 5
  ): Promise<WaterfallExecutionResult[]> {
    const results: WaterfallExecutionResult[] = [];
    const queue = [...contacts];

    const worker = async () => {
      while (queue.length > 0) {
        const contact = queue.shift();
        if (!contact) break;

        const currentCost = budgetConfig.getCurrentCost();
        if (budgetConfig.maxRunBudget && currentCost >= budgetConfig.maxRunBudget) {
          const item = await this.repository.saveEnrichmentRunItem({
            run_id: runId,
            contact_id: contact.id,
            status: "failed",
            fields_requested: requiredFields,
            fields_enriched: [],
            total_cost: 0,
            cache_hit: false,
            error_message: "Run budget exceeded.",
          });
          results.push({
            contactId: contact.id,
            contact,
            status: "budget_exceeded",
            fieldsRequested: requiredFields,
            fieldsEnriched: [],
            fieldsFromCache: [],
            cacheHit: false,
            totalCost: 0,
            costAvoided: 0,
            apiCallsAvoided: 0,
            providerRequests: [],
            attributes: [],
            errorMessage: "Run budget exceeded",
          });
          continue;
        }

        const res = await this.enrichContact(contact, requiredFields, policy, {
          runId,
          maxCostPerContact: budgetConfig.maxCostPerContact,
          currentRunCost: currentCost,
          maxRunBudget: budgetConfig.maxRunBudget,
        });

        budgetConfig.addCost(res.totalCost);

        let itemStatus: RunItemStatus = "failed";
        if (res.status === "success") itemStatus = "success";
        else if (res.status === "partial") itemStatus = "partial";
        else if (res.status === "cached") itemStatus = "cached";

        await this.repository.saveEnrichmentRunItem({
          run_id: runId,
          contact_id: contact.id,
          status: itemStatus,
          fields_requested: res.fieldsRequested,
          fields_enriched: res.fieldsEnriched,
          total_cost: res.totalCost,
          cache_hit: res.cacheHit,
          error_message: res.errorMessage || null,
        });

        results.push(res);
      }
    };

    const workers = Array.from({ length: Math.min(concurrency, contacts.length) }, () => worker());
    await Promise.all(workers);

    return results;
  }

  /**
   * 4. finalizeRun
   * Computes run metrics and sets completed status
   */
  async finalizeRun(
    runId: string,
    results: WaterfallExecutionResult[]
  ): Promise<EnrichmentRun> {
    let successful = 0;
    let partial = 0;
    let failed = 0;
    let cacheHits = 0;
    let providerCalls = 0;
    let apiCallsAvoided = 0;
    let totalCost = 0;
    let costAvoided = 0;

    for (const r of results) {
      if (r.status === "success" || r.status === "cached") successful++;
      else if (r.status === "partial") partial++;
      else failed++;

      if (r.cacheHit) cacheHits++;
      providerCalls += r.providerRequests.length;
      apiCallsAvoided += r.apiCallsAvoided;
      totalCost += r.totalCost;
      costAvoided += r.costAvoided;
    }

    const updated = await this.repository.updateEnrichmentRun(runId, {
      status: "completed",
      processed_contacts: results.length,
      successful_contacts: successful,
      partial_contacts: partial,
      failed_contacts: failed,
      cache_hits: cacheHits,
      provider_calls: providerCalls,
      api_calls_avoided: apiCallsAvoided,
      total_cost: Number(totalCost.toFixed(4)),
      cost_avoided: Number(costAvoided.toFixed(4)),
      completed_at: new Date().toISOString(),
    });

    return updated;
  }

  /**
   * End-to-end execution of a full batch run
   */
  async executeFullRun(config: BatchRunConfig): Promise<{
    run: EnrichmentRun;
    results: WaterfallExecutionResult[];
  }> {
    const { run, policy, savedContacts } = await this.startEnrichmentRun(config);

    const batchSize = config.batchSize ?? 50;
    const allResults: WaterfallExecutionResult[] = [];
    let runningCost = 0;

    const budgetController = {
      maxCostPerContact: config.maxCostPerContact,
      maxRunBudget: config.maxBudget,
      getCurrentCost: () => runningCost,
      addCost: (cost: number) => {
        runningCost += cost;
      },
    };

    for (let i = 0; i < savedContacts.length; i += batchSize) {
      const batch = savedContacts.slice(i, i + batchSize);
      const batchResults = await this.processEnrichmentBatch(
        run.id,
        batch,
        config.requiredFields,
        policy,
        budgetController,
        config.concurrency ?? 5
      );
      allResults.push(...batchResults);

      if (config.onProgress) {
        config.onProgress({
          processed: allResults.length,
          total: savedContacts.length,
          currentCost: runningCost,
        });
      }
    }

    const finalized = await this.finalizeRun(run.id, allResults);
    return { run: finalized, results: allResults };
  }
}

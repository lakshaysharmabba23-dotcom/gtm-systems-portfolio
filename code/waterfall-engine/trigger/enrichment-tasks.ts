import { task } from "@trigger.dev/sdk";
import { getRepository } from "../lib/db";
import { defaultProviderRegistry } from "../lib/providers/registry";
import { defaultVerifier } from "../lib/verification";
import { WaterfallEngine } from "../lib/engine/waterfall";
import { BatchEnrichmentRunner, BatchRunConfig } from "../lib/engine/batch-runner";
import {
  Contact,
  EnrichmentField,
  EnrichmentQuery,
  EnrichmentResult,
  EmailVerificationResponse,
  WaterfallPolicy,
} from "../lib/types";

/**
 * 1. startEnrichmentRun
 * Initializes a run, sets up records, and orchestrates batch execution.
 */
export const startEnrichmentRunTask = task({
  id: "start-enrichment-run",
  run: async (payload: BatchRunConfig) => {
    const repo = getRepository();
    const engine = new WaterfallEngine(repo, defaultProviderRegistry, defaultVerifier);
    const runner = new BatchEnrichmentRunner(repo, engine);

    const { run, policy, savedContacts } = await runner.startEnrichmentRun(payload);

    const batchSize = payload.batchSize ?? 50;
    const allResults = [];
    let runningCost = 0;

    const budgetController = {
      maxCostPerContact: payload.maxCostPerContact,
      maxRunBudget: payload.maxBudget,
      getCurrentCost: () => runningCost,
      addCost: (cost: number) => {
        runningCost += cost;
      },
    };

    for (let i = 0; i < savedContacts.length; i += batchSize) {
      const batch = savedContacts.slice(i, i + batchSize);
      const batchResults = await runner.processEnrichmentBatch(
        run.id,
        batch,
        payload.requiredFields,
        policy,
        budgetController,
        payload.concurrency ?? 5
      );
      allResults.push(...batchResults);
    }

    const finalized = await runner.finalizeRun(run.id, allResults);
    return {
      runId: finalized.id,
      status: finalized.status,
      totalContacts: finalized.total_contacts,
      processed: finalized.processed_contacts,
      totalCost: finalized.total_cost,
      costAvoided: finalized.cost_avoided,
    };
  },
});

/**
 * 2. processEnrichmentBatch
 * Task for processing an isolated batch slice of contacts.
 */
export const processEnrichmentBatchTask = task({
  id: "process-enrichment-batch",
  run: async (payload: {
    runId: string;
    contacts: Contact[];
    requiredFields: EnrichmentField[];
    policy: WaterfallPolicy;
    maxCostPerContact?: number;
    maxRunBudget?: number;
  }) => {
    const repo = getRepository();
    const engine = new WaterfallEngine(repo, defaultProviderRegistry, defaultVerifier);
    const runner = new BatchEnrichmentRunner(repo, engine);

    let runningCost = 0;
    const budgetController = {
      maxCostPerContact: payload.maxCostPerContact,
      maxRunBudget: payload.maxRunBudget,
      getCurrentCost: () => runningCost,
      addCost: (c: number) => {
        runningCost += c;
      },
    };

    const results = await runner.processEnrichmentBatch(
      payload.runId,
      payload.contacts,
      payload.requiredFields,
      payload.policy,
      budgetController,
      5
    );

    return {
      runId: payload.runId,
      batchSize: payload.contacts.length,
      resultsCount: results.length,
    };
  },
});

/**
 * 3. enrichContact
 * Task for executing single-contact waterfall enrichment.
 */
export const enrichContactTask = task({
  id: "enrich-contact",
  run: async (payload: {
    contact: Contact;
    requiredFields: EnrichmentField[];
    policy: WaterfallPolicy;
    runId?: string;
    maxCostPerContact?: number;
    currentRunCost?: number;
    maxRunBudget?: number;
  }) => {
    const repo = getRepository();
    const engine = new WaterfallEngine(repo, defaultProviderRegistry, defaultVerifier);

    const result = await engine.processContact(
      payload.contact,
      payload.requiredFields,
      payload.policy,
      {
        runId: payload.runId,
        maxCostPerContact: payload.maxCostPerContact,
        currentRunCost: payload.currentRunCost ?? 0,
        maxRunBudget: payload.maxRunBudget,
      }
    );

    return result;
  },
});

/**
 * 4. callProvider
 * Isolated provider invocation task with error tracking.
 */
export const callProviderTask = task({
  id: "call-provider",
  run: async (payload: {
    providerId: string;
    query: EnrichmentQuery;
  }): Promise<EnrichmentResult> => {
    const provider = defaultProviderRegistry.get(payload.providerId);
    if (!provider) {
      throw new Error(`Provider ${payload.providerId} not found in registry`);
    }
    return provider.enrich(payload.query);
  },
});

/**
 * 5. verifyEmail
 * Dispatches email to verification provider.
 */
export const verifyEmailTask = task({
  id: "verify-email",
  run: async (payload: { email: string }): Promise<EmailVerificationResponse> => {
    return defaultVerifier.verify({ email: payload.email });
  },
});

/**
 * 6. finalizeRun
 * Finalizes run record and computes summary aggregates.
 */
export const finalizeRunTask = task({
  id: "finalize-run",
  run: async (payload: { runId: string }) => {
    const repo = getRepository();
    const run = await repo.getEnrichmentRunById(payload.runId);
    if (!run) throw new Error(`Run ${payload.runId} not found`);

    const items = await repo.getEnrichmentRunItems(payload.runId);
    let successful = 0;
    let partial = 0;
    let failed = 0;
    let cacheHits = 0;

    for (const item of items) {
      if (item.status === "success" || item.status === "cached") successful++;
      else if (item.status === "partial") partial++;
      else failed++;
      if (item.cache_hit) cacheHits++;
    }

    return repo.updateEnrichmentRun(payload.runId, {
      status: "completed",
      processed_contacts: items.length,
      successful_contacts: successful,
      partial_contacts: partial,
      failed_contacts: failed,
      cache_hits: cacheHits,
      completed_at: new Date().toISOString(),
    });
  },
});

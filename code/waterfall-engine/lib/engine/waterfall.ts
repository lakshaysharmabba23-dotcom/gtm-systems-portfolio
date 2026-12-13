import {
  Contact,
  ContactAttribute,
  EnrichmentField,
  EnrichmentQuery,
  EnrichmentResult,
  EnrichedAttributeResult,
  WaterfallPolicy,
  ProviderRequest,
  VerificationResult,
  ProviderStatus,
} from "../types";
import { IEnrichmentRepository } from "../db/types";
import { ProviderRegistry, defaultProviderRegistry } from "../providers/registry";
import { ResultMerger, FieldCandidate } from "./merger";
import { ReliabilityManager } from "./reliability";
import { VerificationProvider } from "../types";
import { defaultVerifier } from "../verification";

export interface WaterfallOptions {
  runId?: string;
  maxCostPerContact?: number;
  currentRunCost?: number;
  maxRunBudget?: number;
  skipCache?: boolean;
  verifyEmails?: boolean;
  testSeed?: string;
  simulateStatus?: ProviderStatus;
}

export interface WaterfallExecutionResult {
  contactId: string;
  contact: Contact;
  status: "success" | "partial" | "failed" | "cached" | "budget_exceeded" | "invalid_input";
  fieldsRequested: EnrichmentField[];
  fieldsEnriched: EnrichmentField[];
  fieldsFromCache: EnrichmentField[];
  cacheHit: boolean;
  totalCost: number;
  costAvoided: number;
  apiCallsAvoided: number;
  providerRequests: ProviderRequest[];
  verificationResult?: VerificationResult | null;
  attributes: ContactAttribute[];
  errorMessage?: string;
}

export class WaterfallEngine {
  constructor(
    private repository: IEnrichmentRepository,
    private registry: ProviderRegistry = defaultProviderRegistry,
    private verifier: VerificationProvider = defaultVerifier
  ) {}

  async processContact(
    contact: Contact,
    requiredFields: EnrichmentField[],
    policy: WaterfallPolicy,
    options: WaterfallOptions = {}
  ): Promise<WaterfallExecutionResult> {
    const runId = options.runId;
    let accumulatedCost = 0;
    let costAvoided = 0;
    let apiCallsAvoided = 0;
    const providerRequests: ProviderRequest[] = [];
    const fieldsRequested = [...requiredFields];
    const fieldsEnriched = new Set<EnrichmentField>();
    const fieldsFromCache = new Set<EnrichmentField>();

    // 1. Validation check for completely malformed inputs
    const hasAnyIdentity =
      Boolean(contact.first_name || contact.last_name) ||
      Boolean(contact.email) ||
      Boolean(contact.linkedin_url) ||
      Boolean(contact.company || contact.company_domain);

    if (!hasAnyIdentity) {
      return {
        contactId: contact.id,
        contact,
        status: "invalid_input",
        fieldsRequested,
        fieldsEnriched: [],
        fieldsFromCache: [],
        cacheHit: false,
        totalCost: 0,
        costAvoided: 0,
        apiCallsAvoided: 0,
        providerRequests: [],
        attributes: [],
        errorMessage: "Contact lacks all identity fields (no name, email, company, domain, or linkedin).",
      };
    }

    // 2. Cache Lookup
    let cachedAttributes: ContactAttribute[] = [];
    if (!options.skipCache) {
      cachedAttributes = await this.repository.getCachedAttributes(
        contact.id,
        requiredFields,
        new Date()
      );
    }

    // Map cached attributes
    const currentAttributeMap = new Map<string, FieldCandidate>();
    for (const attr of cachedAttributes) {
      currentAttributeMap.set(attr.field, {
        field: attr.field,
        value: attr.value,
        source: attr.source,
        confidence: Number(attr.confidence),
        verified: attr.verified,
        updatedAt: attr.updated_at,
        metadata: (attr.metadata as Record<string, unknown>) || {},
      });
      fieldsFromCache.add(attr.field as EnrichmentField);
      fieldsEnriched.add(attr.field as EnrichmentField);
    }

    // 2b. Pre-seed any non-empty input attributes already provided on the contact record.
    // A field only counts as genuine, trustworthy "input" the first time it's ever seen.
    // Once a provider has produced a value for a field (even one that later expired out
    // of the TTL cache, or was skipped via skipCache), that value must never be silently
    // re-labeled as 100%-confidence "input" — that would launder a machine guess into
    // looking like the user typed it in themselves. Instead it's left missing so the
    // normal cache/waterfall path re-resolves it honestly.
    const everMachineDerivedFields = new Set(
      (await this.repository.getContactAttributes(contact.id))
        .filter((attr) => attr.source !== "input")
        .map((attr) => attr.field)
    );

    const inputAttributes: Array<{ field: EnrichmentField; value?: string | null }> = [
      { field: "email", value: contact.email },
      { field: "phone", value: contact.phone },
      { field: "title", value: contact.title },
      { field: "linkedin_url", value: contact.linkedin_url },
      { field: "company", value: contact.company },
      { field: "company_domain", value: contact.company_domain },
    ];

    for (const item of inputAttributes) {
      if (item.value && item.value.trim().length > 0) {
        if (!currentAttributeMap.has(item.field) && !everMachineDerivedFields.has(item.field)) {
          currentAttributeMap.set(item.field, {
            field: item.field,
            value: item.value.trim(),
            source: "input",
            confidence: 1.0,
            verified: false,
            updatedAt: new Date().toISOString(),
          });
          fieldsEnriched.add(item.field);
          costAvoided += 0.015;
          apiCallsAvoided += 1;
        }
      }
    }

    // Determine missing fields
    let missingFields = requiredFields.filter((f) => !fieldsEnriched.has(f));

    // If all fields are cached, early return with zero cost!
    if (missingFields.length === 0) {
      // Estimate avoided cost based on default provider pricing
      costAvoided = requiredFields.length * 0.015;
      apiCallsAvoided = requiredFields.length;

      return {
        contactId: contact.id,
        contact,
        status: "cached",
        fieldsRequested,
        fieldsEnriched: Array.from(fieldsEnriched),
        fieldsFromCache: Array.from(fieldsFromCache),
        cacheHit: true,
        totalCost: 0,
        costAvoided,
        apiCallsAvoided,
        providerRequests: [],
        attributes: cachedAttributes,
      };
    }

    // Cost Avoided from partial cache hits
    if (fieldsFromCache.size > 0) {
      costAvoided += fieldsFromCache.size * 0.015;
      apiCallsAvoided += fieldsFromCache.size;
    }

    // 3. Field-Level Waterfall Routing
    // Collect candidate providers per missing field in priority order
    // We want to avoid calling the same provider multiple times sequentially if it handles multiple missing fields
    let budgetExceeded = false;

    // Track providers already called in this contact run
    const calledProviders = new Set<string>();

    while (missingFields.length > 0) {
      // Find the next provider that can service at least one missing field
      let candidateProviderId: string | null = null;
      let candidateFields: EnrichmentField[] = [];

      // Check each missing field's policy priority
      for (const field of missingFields) {
        const providerOrder = policy.rules[field] || [];
        for (const provId of providerOrder) {
          if (!calledProviders.has(provId)) {
            const provider = this.registry.get(provId);
            if (provider && provider.supportsField(field)) {
              candidateProviderId = provId;
              break;
            }
          }
        }
        if (candidateProviderId) break;
      }

      // If no more uncalled providers exist in policy for any missing field, waterfall is exhausted
      if (!candidateProviderId) {
        break;
      }

      const provider = this.registry.get(candidateProviderId)!;
      calledProviders.add(candidateProviderId);

      // Determine which missing fields this provider supports
      candidateFields = missingFields.filter((f) => provider.supportsField(f));
      if (candidateFields.length === 0) continue;

      // Budget guardrail check
      const nextCost = provider.costPerCall;
      if (
        options.maxCostPerContact &&
        accumulatedCost + nextCost > options.maxCostPerContact
      ) {
        budgetExceeded = true;
        break;
      }

      if (
        options.maxRunBudget &&
        options.currentRunCost !== undefined &&
        options.currentRunCost + accumulatedCost + nextCost > options.maxRunBudget
      ) {
        budgetExceeded = true;
        break;
      }

      // Execute Provider with Reliability (Retry & Latency tracking)
      const query: EnrichmentQuery = {
        contactId: contact.id,
        firstName: contact.first_name,
        lastName: contact.last_name,
        company: contact.company,
        companyDomain: contact.company_domain,
        email: contact.email,
        linkedinUrl: contact.linkedin_url,
        requestedFields: candidateFields,
        testSeed: options.testSeed,
        simulateStatus: options.simulateStatus,
      };

      const result: EnrichmentResult = await ReliabilityManager.executeWithRetry(
        () => provider.enrich(query),
        { maxRetries: 2, initialDelayMs: 20 }
      );

      accumulatedCost += result.cost;

      // Log provider request to repository for observability & cost tracking
      const loggedReq = await this.repository.logProviderRequest({
        run_id: runId,
        contact_id: contact.id,
        provider: provider.id,
        operation: `enrich_${candidateFields.join("_")}`,
        fields_requested: candidateFields,
        fields_returned: result.fieldsFound.map((f) => f.field),
        status: result.status,
        cost: result.cost,
        latency_ms: result.latencyMs,
        error_code: result.errorCode || null,
      });
      providerRequests.push(loggedReq);

      // Handle provider error cases
      if (result.status === "auth_error") {
        // Stop retrying this provider
        continue;
      }

      // If provider found fields, merge them deterministically
      if (result.fieldsFound.length > 0) {
        const candidates: FieldCandidate[] = result.fieldsFound.map((f) => ({
          field: f.field,
          value: f.value,
          source: provider.id,
          confidence: f.confidence,
          verified: f.verified ?? false,
          updatedAt: new Date().toISOString(),
        }));

        const existingList = Array.from(currentAttributeMap.values()).map((c) => ({
          id: "",
          contact_id: contact.id,
          field: c.field,
          value: c.value,
          source: c.source,
          confidence: c.confidence,
          verified: c.verified ?? false,
          created_at: c.updatedAt || new Date().toISOString(),
          updated_at: c.updatedAt || new Date().toISOString(),
        }));

        const { updatedAttributes } = ResultMerger.mergeAttributes(existingList, candidates);

        for (const [f, val] of updatedAttributes.entries()) {
          currentAttributeMap.set(f, val);
          fieldsEnriched.add(f as EnrichmentField);
        }

        // Recalculate remaining missing fields
        missingFields = requiredFields.filter((f) => !fieldsEnriched.has(f));
      }
    }

    // 4. Email Verification Tier
    let verificationRecord: VerificationResult | null = null;
    const emailCandidate = currentAttributeMap.get("email");

    if (
      emailCandidate &&
      options.verifyEmails !== false &&
      (!emailCandidate.verified || emailCandidate.source !== "cache")
    ) {
      // A low-confidence value never came from a real match in the first
      // place (e.g. a pattern-guessed "first.last@domain" email) — a
      // deliverability check can only tell us the mailbox looks plausible,
      // never that this is actually the right person. It must not be
      // allowed to launder a guess into a "verified" result.
      const wasLowConfidenceGuess = emailCandidate.confidence < 0.5 && !emailCandidate.verified;

      const verRes = await this.verifier.verify({
        contactId: contact.id,
        email: emailCandidate.value,
      });

      verificationRecord = await this.repository.saveVerificationResult({
        contact_id: contact.id,
        email: verRes.email,
        status: verRes.status,
        provider: verRes.provider,
        confidence: verRes.confidence,
      });

      // Update email attribute verified status & confidence
      emailCandidate.verified = verRes.status === "deliverable" && !wasLowConfidenceGuess;
      if (verRes.status === "undeliverable") {
        emailCandidate.confidence = 0.10;
      } else if (verRes.status === "deliverable" && !wasLowConfidenceGuess) {
        emailCandidate.confidence = Math.max(emailCandidate.confidence, verRes.confidence);
      }
      currentAttributeMap.set("email", emailCandidate);
    }

    // 5. Persist Contact & Flexible Attributes
    const now = new Date();
    const expiryDate = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000); // 60 days TTL

    const attributesToSave = Array.from(currentAttributeMap.values()).map((c) => ({
      contact_id: contact.id,
      field: c.field,
      value: c.value,
      source: c.source,
      confidence: c.confidence,
      verified: c.verified ?? false,
      metadata: c.metadata || null,
      expires_at: expiryDate.toISOString(),
    }));

    const savedAttributes = await this.repository.saveContactAttributes(attributesToSave);

    // Update top-level contact fields
    const updatedContactFields: Partial<Contact> = {
      email: currentAttributeMap.get("email")?.value ?? contact.email,
      phone: currentAttributeMap.get("phone")?.value ?? contact.phone,
      title: currentAttributeMap.get("title")?.value ?? contact.title,
      linkedin_url: currentAttributeMap.get("linkedin_url")?.value ?? contact.linkedin_url,
      company: currentAttributeMap.get("company")?.value ?? contact.company,
      company_domain: currentAttributeMap.get("company_domain")?.value ?? contact.company_domain,
    };

    const finalContact = await this.repository.saveContact({
      ...contact,
      ...updatedContactFields,
    });

    // 6. Compute Final Run Item Status
    let status: WaterfallExecutionResult["status"] = "failed";
    if (budgetExceeded) {
      status = "budget_exceeded";
    } else if (missingFields.length === 0) {
      status = fieldsFromCache.size === requiredFields.length ? "cached" : "success";
    } else if (fieldsEnriched.size > 0) {
      status = "partial";
    }

    return {
      contactId: contact.id,
      contact: finalContact,
      status,
      fieldsRequested,
      fieldsEnriched: Array.from(fieldsEnriched),
      fieldsFromCache: Array.from(fieldsFromCache),
      cacheHit: fieldsFromCache.size > 0,
      totalCost: Number(accumulatedCost.toFixed(4)),
      costAvoided: Number(costAvoided.toFixed(4)),
      apiCallsAvoided,
      providerRequests,
      verificationResult: verificationRecord,
      attributes: savedAttributes,
      errorMessage: budgetExceeded ? "Budget limit reached before all fields were satisfied." : undefined,
    };
  }
}

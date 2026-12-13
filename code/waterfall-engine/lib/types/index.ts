import { z } from "zod";

// ============================================================================
// ENRICHMENT FIELD ENUMS & SCHEMAS
// ============================================================================

export const EnrichmentFieldSchema = z.enum([
  "email",
  "phone",
  "title",
  "linkedin_url",
  "company",
  "company_domain",
  "industry",
  "employee_count",
]);

export type EnrichmentField = z.infer<typeof EnrichmentFieldSchema>;

export const ALL_ENRICHMENT_FIELDS: EnrichmentField[] = [
  "email",
  "phone",
  "title",
  "linkedin_url",
  "company",
  "company_domain",
  "industry",
  "employee_count",
];

// ============================================================================
// STATUS ENUMS
// ============================================================================

export const ProviderStatusSchema = z.enum([
  "success",
  "no_data",
  "rate_limited",
  "timeout",
  "auth_error",
  "provider_error",
  "invalid_input",
]);
export type ProviderStatus = z.infer<typeof ProviderStatusSchema>;

export const VerificationStatusSchema = z.enum([
  "deliverable",
  "risky",
  "undeliverable",
  "unknown",
]);
export type VerificationStatus = z.infer<typeof VerificationStatusSchema>;

export const RunStatusSchema = z.enum([
  "pending",
  "processing",
  "completed",
  "failed",
  "budget_exceeded",
]);
export type RunStatus = z.infer<typeof RunStatusSchema>;

export const RunItemStatusSchema = z.enum([
  "pending",
  "success",
  "partial",
  "failed",
  "cached",
]);
export type RunItemStatus = z.infer<typeof RunItemStatusSchema>;

// ============================================================================
// DOMAIN MODELS
// ============================================================================

export interface Company {
  id: string;
  domain: string;
  name: string;
  industry?: string | null;
  employee_count?: number | null;
  linkedin_url?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Contact {
  id: string;
  company_id?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  company?: string | null;
  company_domain?: string | null;
  email?: string | null;
  phone?: string | null;
  title?: string | null;
  linkedin_url?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ContactAttribute {
  id: string;
  contact_id: string;
  field: EnrichmentField | string;
  value: string;
  source: string; // e.g. 'provider_a', 'manual', 'cache'
  confidence: number; // 0.00 to 1.00
  verified: boolean;
  metadata?: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
  expires_at?: string | null;
}

export interface WaterfallPolicy {
  id: string;
  name: string;
  description?: string | null;
  rules: Record<string, string[]>; // field -> array of provider IDs in priority order
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

export interface EnrichmentRun {
  id: string;
  name: string;
  status: RunStatus;
  waterfall_policy_id?: string | null;
  total_contacts: number;
  processed_contacts: number;
  successful_contacts: number;
  partial_contacts: number;
  failed_contacts: number;
  cache_hits: number;
  provider_calls: number;
  api_calls_avoided: number;
  total_cost: number;
  cost_avoided: number;
  max_budget?: number | null;
  max_cost_per_contact?: number | null;
  started_at?: string | null;
  completed_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface EnrichmentRunItem {
  id: string;
  run_id: string;
  contact_id: string;
  status: RunItemStatus;
  fields_requested: string[];
  fields_enriched: string[];
  total_cost: number;
  cache_hit: boolean;
  error_message?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProviderRequest {
  id: string;
  run_id?: string | null;
  contact_id?: string | null;
  provider: string;
  operation: string;
  fields_requested: string[];
  fields_returned: string[];
  status: ProviderStatus;
  cost: number;
  latency_ms: number;
  error_code?: string | null;
  created_at: string;
}

export interface VerificationResult {
  id: string;
  contact_id: string;
  email: string;
  status: VerificationStatus;
  provider: string;
  confidence: number;
  verified_at: string;
}

// ============================================================================
// PROVIDER ABSTRACTION INTERFACES
// ============================================================================

export interface EnrichmentQuery {
  contactId?: string;
  firstName?: string | null;
  lastName?: string | null;
  company?: string | null;
  companyDomain?: string | null;
  email?: string | null;
  linkedinUrl?: string | null;
  requestedFields: EnrichmentField[];
  testSeed?: string;
  simulateStatus?: ProviderStatus;
}

export interface EnrichedAttributeResult {
  field: EnrichmentField;
  value: string;
  confidence: number; // 0.0 - 1.0
  verified?: boolean;
}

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

export interface EnrichmentProvider {
  readonly id: string;
  readonly name: string;
  readonly supportedFields: EnrichmentField[];
  readonly costPerCall: number;
  readonly rateLimitPerMinute: number;
  supportsField(field: EnrichmentField): boolean;
  enrich(query: EnrichmentQuery): Promise<EnrichmentResult>;
}

// ============================================================================
// VERIFICATION PROVIDER INTERFACE
// ============================================================================

export interface VerificationQuery {
  contactId?: string;
  email: string;
  simulateStatus?: VerificationStatus;
}

export interface EmailVerificationResponse {
  email: string;
  status: VerificationStatus;
  provider: string;
  confidence: number;
  latencyMs: number;
  verifiedAt: string;
}

export interface VerificationProvider {
  readonly id: string;
  readonly name: string;
  verify(query: VerificationQuery): Promise<EmailVerificationResponse>;
}

// ============================================================================
// ZOD VALIDATORS FOR INPUT & CSV INGESTION
// ============================================================================

export const ContactInputSchema = z.object({
  first_name: z.string().trim().optional().nullable(),
  last_name: z.string().trim().optional().nullable(),
  company: z.string().trim().optional().nullable(),
  company_domain: z.string().trim().toLowerCase().optional().nullable(),
  email: z.string().trim().toLowerCase().email().optional().nullable().or(z.literal("")),
  phone: z.string().trim().optional().nullable(),
  title: z.string().trim().optional().nullable(),
  linkedin_url: z.string().trim().url().optional().nullable().or(z.literal("")),
});

export type ContactInput = z.infer<typeof ContactInputSchema>;

export const WaterfallPolicyRuleSchema = z.record(
  z.string(),
  z.array(z.string()).min(1)
);

export const CreateWaterfallPolicySchema = z.object({
  name: z.string().min(2),
  description: z.string().optional().nullable(),
  rules: WaterfallPolicyRuleSchema,
  is_default: z.boolean().default(false),
});

export const StartRunSchema = z.object({
  name: z.string().min(2),
  waterfall_policy_id: z.string().optional().nullable(),
  required_fields: z.array(EnrichmentFieldSchema).min(1),
  contacts: z.array(ContactInputSchema).min(1),
  max_budget: z.number().positive().optional().nullable(),
  max_cost_per_contact: z.number().positive().optional().nullable(),
});

export type StartRunInput = z.infer<typeof StartRunSchema>;
